/**
 * 摸摸鱼通用 `host.dropzone` 桌面接爪浮窗 + 桌面小礼盒气泡 + 剪贴板一键压图宿主控制器
 *
 * 严格遵循 growth-retention-design-spec.md 第 3.1 / 3.3 / 3.4 节：
 * - `host.dropzone` 与插件完全解耦：Rust 仅发通用拖放元数据，路由表在前端插件协议层声明；
 * - 接爪浮窗死锁主窗顶部 `top: 6px; width: 296px; max-height: 92px`（距猫耳 >= 20px，0 遮猫脸/键盘）；
 * - 桌面小礼盒气泡死锁 `top: 10px; max-width: 248px; height: 38px`，12s 自动收进红点；
 * - `clipboard_compress` 懒加载纯离线压图引擎（启动 0 内存），且严守密码框静默跳过红线。
 */
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { FEATURE_FLAGS, isToolboxPluginVisible } from '../featureFlags';
import {
  loadSoloRewards,
  openGiftBoxInState,
  saveSoloRewards,
  type PendingGiftBox,
} from '../social/soloRewards';
import { recordToolboxSavingsOp } from '../social/savingsLedger';
import { markAutostartNudgeEligible } from '../social/soloRewards';
import { loadProgression, playWarmAtelierSound, saveProgression } from '../social/progression';

export const PLUGIN_PENDING_DROP_KEY = 'momoyu_pending_drop_job_v1';
export const CAT_NEST_STASH_KEY = 'momoyu_cat_nest_stash_v1';
export const SOLO_GIFT_UPDATED_EVENT = 'momoyu-solo-gift-updated';

export interface HostDropFileEntry {
  token: string;
  name: string;
  size: number;
  ext: string;
  kind: 'image' | 'pdf' | 'other' | string;
}

export interface HostDropBatchPayload {
  batchId: string;
  files: HostDropFileEntry[];
  skippedCount?: number;
}

export interface PendingDropJob {
  batchId: string;
  pluginId: string;
  actionId: string;
  files: HostDropFileEntry[];
  createdAt: number;
}

export interface DropzoneActionSpec {
  id: string;
  pluginId: string;
  label: string; // <= 6 chars per Spec 3.4
  primary?: boolean;
}

export function resolveDropzoneCategory(files: HostDropFileEntry[]): 'image' | 'pdf' | 'other' {
  if (!files || files.length === 0) return 'other';
  const allImg = files.every((f) => f.kind === 'image');
  if (allImg) return 'image';
  const allPdf = files.every((f) => f.kind === 'pdf');
  if (allPdf) return 'pdf';
  return 'other';
}

export function getDropzoneActionsForFiles(files: HostDropFileEntry[]): DropzoneActionSpec[] {
  const cat = resolveDropzoneCategory(files);
  if (cat === 'image') {
    return [
      { id: 'target200k', pluginId: 'cat-image-studio', label: '压进200KB', primary: true },
      { id: 'watermark', pluginId: 'cat-image-studio', label: '证件水印' },
      { id: 'idcardA4', pluginId: 'cat-image-studio', label: '拼A4' },
    ];
  }
  if (cat === 'pdf') {
    return [
      { id: 'nup4', pluginId: 'paper-pdf-workshop', label: '发票4合1', primary: true },
      { id: 'merge', pluginId: 'paper-pdf-workshop', label: '合并PDF' },
      { id: 'split', pluginId: 'paper-pdf-workshop', label: '拆页' },
    ];
  }
  return [
    { id: 'stash', pluginId: 'stash', label: '暂存猫窝', primary: true },
    { id: 'cancel', pluginId: 'cancel', label: '取消' },
  ];
}

export function getVisibleDropzoneActionsForFiles(files: HostDropFileEntry[]): DropzoneActionSpec[] {
  return getDropzoneActionsForFiles(files).filter(
    (act) => act.pluginId === 'stash' || act.pluginId === 'cancel' || isToolboxPluginVisible(act.pluginId),
  );
}

function fmtSizeShort(bytes: number): string {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`;
  return `${(n / (1024 * 1024)).toFixed(1)}MB`;
}

export function formatDropSummary(files: HostDropFileEntry[]): string {
  const cat = resolveDropzoneCategory(files);
  const totalBytes = files.reduce((s, f) => s + (Number(f.size) || 0), 0);
  if (cat === 'image') {
    return `已接住 ${files.length} 张图 · ${fmtSizeShort(totalBytes)}`;
  }
  if (cat === 'pdf') {
    return `已接住 ${files.length} 份 PDF · ${fmtSizeShort(totalBytes)}`;
  }
  return `已接住 ${files.length} 个文件 · ${fmtSizeShort(totalBytes)}`;
}

// Browser-preview in-memory fallback when running outside Tauri
const browserDropMemory = new Map<string, Uint8Array>();

export async function readDroppedFileToBrowserFile(entry: HostDropFileEntry): Promise<File> {
  const mem = browserDropMemory.get(entry.token);
  if (mem) {
    return new File([mem as BlobPart], entry.name, {
      type: entry.kind === 'pdf' ? 'application/pdf' : `image/${entry.ext === 'jpg' ? 'jpeg' : entry.ext || 'png'}`,
    });
  }
  const raw = await invoke<ArrayBuffer | number[] | Uint8Array>('host_dropzone_read_file', {
    token: entry.token,
  });
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  const mime =
    entry.kind === 'pdf'
      ? 'application/pdf'
      : entry.ext === 'jpg' || entry.ext === 'jpeg'
        ? 'image/jpeg'
        : entry.ext === 'webp'
          ? 'image/webp'
          : 'image/png';
  return new File([bytes as BlobPart], entry.name, { type: mime });
}

export function stashFilesToCatNest(files: HostDropFileEntry[]): number {
  try {
    const raw = window.localStorage.getItem(CAT_NEST_STASH_KEY);
    const prev = raw ? (JSON.parse(raw) as Array<{ name: string; size: number; savedAt: number }>) : [];
    const next = [
      ...prev,
      ...files.map((f) => ({ name: f.name, size: f.size, savedAt: Date.now() })),
    ].slice(-20);
    window.localStorage.setItem(CAT_NEST_STASH_KEY, JSON.stringify(next));
    return next.length;
  } catch {
    return files.length;
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

let clipboardCompressBusy = false;

/**
 * One-tap offline clipboard image compression (lazy-loads image engine only when triggered,
 * 0 startup RAM, respects password-field privacy guard).
 */
export async function runClipboardImageCompress(opts: {
  onNotify: (text: string, durationMs?: number) => void;
  onCatHappy?: () => void;
  isMuted?: () => boolean;
}): Promise<{ ok: boolean; reason?: string }> {
  if (clipboardCompressBusy) return { ok: false, reason: 'busy' };
  clipboardCompressBusy = true;
  try {
    const payload = await invoke<{
      mime: string;
      dataBase64: string;
      originalBytes: number;
    }>('clipboard_read_image');

    const rawBytes = base64ToUint8(payload.dataBase64);
    const mod = await import('../tools/imageEngine.bundle');
    const worker = mod.createToolboxImageWorkerClient();
    try {
      const res = await worker.run<{
        results: Array<{ bytes: Uint8Array; mime: string; outputBytes: number; originalBytes: number }>;
      }>('batchCompress', {
        inputs: [
          {
            id: 'clip-1',
            name: 'clipboard.png',
            mime: payload.mime || 'image/png',
            bytes: rawBytes,
          },
        ],
        wasmUrl: '/plugins/cat-image-studio/webp_enc.wasm',
        options: { preset: 'target200k', maxBytes: 200 * 1024 },
      });
      const first = res.results?.[0];
      if (!first || !first.bytes?.byteLength) {
        opts.onNotify('剪贴板图片压图未产出结果，请重试', 3000);
        return { ok: false, reason: 'empty_result' };
      }
      await invoke('clipboard_write_image', {
        mime: first.mime || 'image/jpeg',
        dataBase64: uint8ToBase64(first.bytes),
      });
      const saved = Math.max(0, payload.originalBytes - first.outputBytes);
      recordToolboxSavingsOp('image', 1, saved);
      markAutostartNudgeEligible();
      playWarmAtelierSound('bell', opts.isMuted?.());
      opts.onCatHappy?.();
      opts.onNotify(
        `剪贴板图已压小：${fmtSizeShort(payload.originalBytes)} → ${fmtSizeShort(first.outputBytes)}，直接粘贴！`,
        4200,
      );
      return { ok: true };
    } finally {
      worker.dispose();
    }
  } catch (err) {
    const msg = String(err || '');
    if (msg.includes('password_field_protected')) {
      // Privacy redline: silently ignore in password boxes!
      return { ok: false, reason: 'password_field_protected' };
    }
    if (msg.includes('no_image')) {
      opts.onNotify('剪贴板里还没有图片哦，先截张图再按快捷键', 2800);
      return { ok: false, reason: 'no_image' };
    }
    opts.onNotify(`剪贴板压图失败：${msg.slice(0, 48)}`, 3200);
    return { ok: false, reason: msg };
  } finally {
    clipboardCompressBusy = false;
  }
}

export interface DesktopDropzoneGiftController {
  showGiftBox: (box: PendingGiftBox) => void;
  showTransientBubble: (text: string, durationMs?: number, iconUrl?: string) => void;
  showDropPopoverForBatch: (batch: HostDropBatchPayload) => void;
  dismissDropPopover: () => void;
  tryHandleClick: (clientX: number, clientY: number) => boolean;
}

export async function initDesktopDropzoneAndGiftHost(opts: {
  onOpenPluginWithDrop: (job: PendingDropJob) => void;
  onDropHoverChange?: (hovering: boolean) => void;
  onOverlayVisibilityChange?: () => void;
  onCatHappy?: () => void;
  onGiftOpened?: (label: string) => void;
  onPresentationGuardChange?: (hidden: boolean, reason: string) => void;
  isMuted?: () => boolean;
}): Promise<DesktopDropzoneGiftController> {
  const dropHaloEl = document.getElementById('momoyu-drop-halo');
  const dropHoverHintEl = document.getElementById('momoyu-drop-hover-hint');
  const dropPopoverEl = document.getElementById('momoyu-drop-popover');
  const dropSummaryEl = document.getElementById('momoyu-drop-summary');
  const dropActionsEl = document.getElementById('momoyu-drop-actions');
  const dropCloseBtn = document.getElementById('btn-momoyu-drop-close');

  const giftPillEl = document.getElementById('momoyu-gift-pill');
  const giftTextEl = document.getElementById('momoyu-gift-text');
  const giftOpenBtn = document.getElementById('btn-momoyu-gift-open');
  const giftCloseBtn = document.getElementById('btn-momoyu-gift-close');
  const giftSparksEl = document.getElementById('momoyu-gift-sparks');

  const returnPillEl = document.getElementById('momoyu-return-pill');
  const cornerPinEl = document.getElementById('momoyu-corner-pin');
  const CORNER_PIN_KEY = 'momoyu_plugin_corner_pin_v1';

  let activeBatch: HostDropBatchPayload | null = null;
  let activeGiftBox: PendingGiftBox | null = null;
  let giftAutoHideTimer: number | null = null;
  let returnTimer: number | null = null;
  let cornerPinText = '';

  const readCornerPinText = (): string => {
    try {
      const raw = window.localStorage.getItem(CORNER_PIN_KEY);
      if (!raw) return '';
      const parsed = JSON.parse(raw) as { text?: string } | null;
      return typeof parsed?.text === 'string' ? parsed.text.trim().slice(0, 16) : '';
    } catch {
      return '';
    }
  };

  const notifyOverlayChange = () => {
    opts.onOverlayVisibilityChange?.();
  };

  const syncCornerPinVisibility = () => {
    if (!cornerPinEl) {
      notifyOverlayChange();
      return;
    }
    const yieldToOther =
      Boolean(activeBatch) ||
      Boolean(giftPillEl && !giftPillEl.classList.contains('hidden')) ||
      Boolean(returnPillEl && !returnPillEl.classList.contains('hidden')) ||
      Boolean(dropHoverHintEl && !dropHoverHintEl.classList.contains('hidden'));
    if (!cornerPinText || yieldToOther) {
      cornerPinEl.classList.add('hidden');
      notifyOverlayChange();
      return;
    }
    cornerPinEl.textContent = cornerPinText;
    cornerPinEl.classList.remove('hidden');
    notifyOverlayChange();
  };

  cornerPinText = readCornerPinText();
  syncCornerPinVisibility();

  const setDropHover = (active: boolean) => {
    dropHaloEl?.classList.toggle('hidden', !active);
    dropHoverHintEl?.classList.toggle('hidden', !active);
    syncCornerPinVisibility();
    opts.onDropHoverChange?.(active);
  };

  const dismissDropPopover = () => {
    const prevBatch = activeBatch;
    activeBatch = null;
    dropPopoverEl?.classList.add('hidden');
    if (dropActionsEl) dropActionsEl.innerHTML = '';
    syncCornerPinVisibility();
    if (prevBatch) {
      void invoke('host_dropzone_clear_batch', { batchId: prevBatch.batchId }).catch(() => {});
    }
  };

  const showTransientBubble = (text: string, durationMs = 2400, iconUrl?: string) => {
    if (!returnPillEl) return;
    returnPillEl.textContent = '';
    if (iconUrl) {
      const img = document.createElement('img');
      img.className = 'momoyu-signal-ic';
      img.src = iconUrl;
      img.alt = '';
      img.width = 15;
      img.height = 15;
      img.draggable = false;
      returnPillEl.appendChild(img);
      const span = document.createElement('span');
      span.className = 'momoyu-signal-txt';
      span.textContent = text;
      returnPillEl.appendChild(span);
    } else {
      returnPillEl.textContent = text;
    }
    returnPillEl.classList.remove('hidden');
    syncCornerPinVisibility();
    if (returnTimer !== null) window.clearTimeout(returnTimer);
    returnTimer = window.setTimeout(() => {
      returnPillEl.classList.add('hidden');
      returnTimer = null;
      syncCornerPinVisibility();
    }, durationMs);
  };

  const showDropPopoverForBatch = (batch: HostDropBatchPayload) => {
    if (!batch.files?.length || !dropPopoverEl || !dropSummaryEl || !dropActionsEl) return;
    const actions = getVisibleDropzoneActionsForFiles(batch.files);
    if (!actions.some((act) => act.pluginId !== 'cancel')) {
      if (batch.batchId) {
        void invoke('host_dropzone_clear_batch', { batchId: batch.batchId }).catch(() => {});
      }
      return;
    }
    activeBatch = batch;
    // Hide gift pill & corner pin temporarily so top safety band never double-stacks
    giftPillEl?.classList.add('hidden');
    syncCornerPinVisibility();

    dropSummaryEl.textContent = formatDropSummary(batch.files);
    dropActionsEl.innerHTML = actions
      .map(
        (act) =>
          `<button type="button" class="dz-act-btn ${act.primary ? 'primary' : ''}" data-dz-act="${act.id}" data-dz-plugin="${act.pluginId}">${act.label}</button>`,
      )
      .join('');
    dropPopoverEl.classList.remove('hidden');
    notifyOverlayChange();
    // Keep wide-open sparkling expectant eyes while waiting for user's drop action click
    opts.onDropHoverChange?.(true);
    playWarmAtelierSound('boop', opts.isMuted?.());

    dropActionsEl.querySelectorAll<HTMLButtonElement>('[data-dz-act]').forEach((btn) => {
      btn.addEventListener('mousedown', (ev) => ev.stopPropagation());
      btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const actId = btn.dataset.dzAct || '';
        const pluginId = btn.dataset.dzPlugin || '';
        const batchSnapshot = activeBatch;
        activeBatch = null;
        dropPopoverEl.classList.add('hidden');
        dropActionsEl.innerHTML = '';
        syncCornerPinVisibility();

        if (!batchSnapshot || actId === 'cancel') {
          if (batchSnapshot) {
            void invoke('host_dropzone_clear_batch', { batchId: batchSnapshot.batchId }).catch(() => {});
          }
          return;
        }
        if (actId === 'stash') {
          const total = stashFilesToCatNest(batchSnapshot.files);
          void invoke('host_dropzone_clear_batch', { batchId: batchSnapshot.batchId }).catch(() => {});
          playWarmAtelierSound('bell', opts.isMuted?.());
          showTransientBubble(`已暂存猫窝（共 ${total} 条记录）`, 2600);
          return;
        }
        const job: PendingDropJob = {
          batchId: batchSnapshot.batchId,
          pluginId,
          actionId: actId,
          files: batchSnapshot.files,
          createdAt: Date.now(),
        };
        try {
          window.localStorage.setItem(PLUGIN_PENDING_DROP_KEY, JSON.stringify(job));
        } catch {}
        opts.onCatHappy?.();
        opts.onOpenPluginWithDrop(job);
      });
    });
  };

  if (dropCloseBtn) {
    dropCloseBtn.addEventListener('mousedown', (ev) => ev.stopPropagation());
    dropCloseBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    dropCloseBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      dismissDropPopover();
    });
  }
  if (dropPopoverEl) {
    dropPopoverEl.addEventListener('mousedown', (ev) => ev.stopPropagation());
    dropPopoverEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  }

  // Gift Box Pill (Spec 3.1: top:10px, max-w:248px, h:38px, 12s auto-fade into panel red dot)
  const hideGiftPill = () => {
    if (giftAutoHideTimer !== null) {
      window.clearTimeout(giftAutoHideTimer);
      giftAutoHideTimer = null;
    }
    giftPillEl?.classList.add('hidden');
    giftPillEl?.classList.remove('is-revealed');
    syncCornerPinVisibility();
  };

  const showGiftBox = (_box: PendingGiftBox) => {
    // 桌面活猫绝对静默红线：0 红点、0 弹窗、0 强制气泡；所有海边贝壳盲盒均收进伴侣面板拆开
    hideGiftPill();
  };

  const triggerSparks = () => {
    if (!giftSparksEl) return;
    giftSparksEl.classList.remove('hidden');
    giftSparksEl.classList.remove('play');
    void giftSparksEl.offsetWidth;
    giftSparksEl.classList.add('play');
    window.setTimeout(() => {
      giftSparksEl.classList.add('hidden');
      giftSparksEl.classList.remove('play');
    }, 450);
  };

  if (giftOpenBtn) {
    giftOpenBtn.addEventListener('mousedown', (ev) => ev.stopPropagation());
    giftOpenBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    giftOpenBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const s = loadSoloRewards();
      const res = openGiftBoxInState(s, activeGiftBox?.id);
      if (!res.opened) {
        hideGiftPill();
        return;
      }
      saveSoloRewards(s);
      if (res.stampPointsAwarded > 0) {
        const prog = loadProgression();
        prog.score += res.stampPointsAwarded;
        saveProgression(prog);
      }
      activeGiftBox = null;
      triggerSparks();
      opts.onCatHappy?.();
      playWarmAtelierSound('unlock', opts.isMuted?.());

      const label = res.reward
        ? `获得「${res.reward.name}」· 去试戴`
        : `全套已集齐 · 邮票积分 +${res.stampPointsAwarded}`;
      if (giftTextEl) giftTextEl.textContent = label;
      giftOpenBtn.classList.add('hidden');
      giftPillEl?.classList.add('is-revealed');
      notifyOverlayChange();
      opts.onGiftOpened?.(label);

      if (giftAutoHideTimer !== null) window.clearTimeout(giftAutoHideTimer);
      giftAutoHideTimer = window.setTimeout(() => {
        hideGiftPill();
      }, 3000);
    });
  }

  if (giftCloseBtn) {
    giftCloseBtn.addEventListener('mousedown', (ev) => ev.stopPropagation());
    giftCloseBtn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    giftCloseBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      hideGiftPill();
    });
  }
  if (giftPillEl) {
    giftPillEl.addEventListener('mousedown', (ev) => ev.stopPropagation());
    giftPillEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeBatch) {
      dismissDropPopover();
    }
  });

  // HTML5 drag-drop fallback for browser preview / QA testing outside Tauri
  window.addEventListener('dragover', (e) => {
    if ('__TAURI_INTERNALS__' in window) return;
    e.preventDefault();
    setDropHover(true);
  });
  window.addEventListener('dragleave', () => {
    if ('__TAURI_INTERNALS__' in window) return;
    setDropHover(false);
  });
  window.addEventListener('drop', async (e) => {
    if ('__TAURI_INTERNALS__' in window) return;
    e.preventDefault();
    setDropHover(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length === 0) return;
    const batchId = `web-drop-${Date.now()}`;
    const entries: HostDropFileEntry[] = [];
    for (let i = 0; i < files.length; i += 1) {
      const f = files[i];
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      const kind = ext === 'pdf' ? 'pdf' : f.type.startsWith('image/') ? 'image' : 'other';
      const token = `${batchId}-${i}`;
      browserDropMemory.set(token, new Uint8Array(await f.arrayBuffer()));
      entries.push({ token, name: f.name, size: f.size, ext, kind });
    }
    showDropPopoverForBatch({ batchId, files: entries });
  });

  window.addEventListener('storage', (ev) => {
    if (ev.key === CORNER_PIN_KEY) {
      cornerPinText = readCornerPinText();
      syncCornerPinVisibility();
    }
  });
  window.addEventListener('momoyu-corner-pin-local', () => {
    cornerPinText = readCornerPinText();
    syncCornerPinVisibility();
  });

  // Tauri native events
  try {
    await listen<{ active?: boolean }>('momoyu-host-drop-hover', (ev) => {
      setDropHover(Boolean(ev.payload?.active));
    });
    await listen<HostDropBatchPayload>('momoyu-host-drop-files', (ev) => {
      setDropHover(false);
      if (ev.payload?.files?.length) {
        showDropPopoverForBatch(ev.payload);
      }
    });
    await listen<{ hidden?: boolean; reason?: string }>('momoyu-presentation-guard', (ev) => {
      const hidden = ev.payload?.hidden !== false;
      const reason = String(ev.payload?.reason || '');
      opts.onPresentationGuardChange?.(hidden, reason);
    });
    await listen<{ reason?: string }>('momoyu-presentation-returned', (ev) => {
      const reason = String(ev.payload?.reason || '');
      opts.onPresentationGuardChange?.(false, reason);
      const line =
        reason === 'meeting_share' ? '老板走啦？我回来陪你啦' : '投屏结束，我回来陪你啦';
      showTransientBubble(line, reason === 'meeting_share' ? 2600 : 1800);
      opts.onCatHappy?.();
    });
    await listen('momoyu-clipboard-compress-trigger', () => {
      if (!FEATURE_FLAGS.settingsClipboardCompress) return;
      void runClipboardImageCompress({
        onNotify: (msg, ms) => showTransientBubble(msg, ms || 3600),
        onCatHappy: opts.onCatHappy,
        isMuted: opts.isMuted,
      });
    });
    // SOLO_GIFT_UPDATED_EVENT 不再在桌面活猫侧触发任何悬浮气泡，所有贝壳开盒收进伴侣面板
    await listen<PendingGiftBox>(SOLO_GIFT_UPDATED_EVENT, () => {
      hideGiftPill();
    });
  } catch {
    // browser preview
  }

  return {
    showGiftBox,
    showTransientBubble,
    showDropPopoverForBatch,
    dismissDropPopover,
    tryHandleClick: (clientX: number, clientY: number) => {
      for (const el of [dropPopoverEl, giftPillEl]) {
        if (!el || el.classList.contains('hidden')) continue;
        const r = el.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          return true;
        }
      }
      return false;
    },
  };
}
