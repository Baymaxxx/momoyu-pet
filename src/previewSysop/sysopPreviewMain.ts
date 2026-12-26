import './sysopPreview.css';
import { KuroCatEngine } from '../catEngine';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from '../catSkins';
import { drawAccessories2D } from '../wardrobeAccessories';
import { CatCursorLinkController } from './catCursorLink';
import { TrashSweepFoleyAudio } from './foleyAudio';
import { TrashSweepActionController } from './trashSweepAction';
import { SystemReactionController } from '../systemReactionController';
import type { SystemReactionOp } from '../systemReactionCore';
import {
  buildPreviewLoadout,
  type PreviewAccessoryId,
  type PreviewCatId,
  type TrashSweepMode,
} from './types';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

function getCatSkin(id: PreviewCatId): CatSkinConfig {
  return DEFAULT_BUILTIN_CATS.find((c) => c.id === id) ?? DEFAULT_BUILTIN_CATS[0];
}

function bootstrapSysopTrashPreview(): void {
  const stageEl = byId<HTMLDivElement>('sp-stage');
  const catAnchorEl = byId<HTMLDivElement>('sp-cat-anchor');
  const catMotionWrap = byId<HTMLDivElement>('sp-cat-motion-wrap');
  const catCanvas = byId<HTMLCanvasElement>('sp-cat-canvas');
  const fxCanvas = byId<HTMLCanvasElement>('sp-fx-canvas');
  const cursorCanvas = byId<HTMLCanvasElement>('sp-cursor-canvas');
  const closeupCardEl = byId<HTMLElement>('sp-cursor-closeup');
  const closeupCanvas = byId<HTMLCanvasElement>('sp-cursor-closeup-canvas');
  const closeupStateEl = byId<HTMLSpanElement>('sp-closeup-state');
  const bubbleEl = byId<HTMLDivElement>('sp-cat-bubble');
  const statusChip = byId<HTMLSpanElement>('sp-status-chip');
  const rateChip = byId<HTMLSpanElement>('sp-rate-chip');

  const trashBtn = byId<HTMLButtonElement>('sp-trash-btn');
  const trashBadge = byId<HTMLSpanElement>('sp-trash-badge');
  const trashHint = byId<HTMLSpanElement>('sp-trash-hint');

  const catSeg = byId<HTMLDivElement>('sp-cat-seg');
  const accSeg = byId<HTMLDivElement>('sp-acc-seg');
  const sfxToggle = byId<HTMLButtonElement>('sp-sfx-toggle');
  const sfxLabel = byId<HTMLSpanElement>('sp-sfx-label');

  const btnNormal = byId<HTMLButtonElement>('sp-btn-normal');
  const btnBulk = byId<HTMLButtonElement>('sp-btn-bulk');
  const btnSlow = byId<HTMLButtonElement>('sp-btn-slow');
  const btnCursor = byId<HTMLButtonElement>('sp-btn-cursor');
  const btnRefill = byId<HTMLButtonElement>('sp-btn-refill');
  const roadmapEl = byId<HTMLDetailsElement>('sp-roadmap');
  const roadmapChevron = roadmapEl.querySelector<HTMLSpanElement>('.sp-roadmap-chevron');

  const fxCtx = fxCanvas.getContext('2d');
  if (!fxCtx) throw new Error('Stage FX 2D context unavailable');

  let currentCat: PreviewCatId = 'black';
  let currentAcc: PreviewAccessoryId = 'none';
  let fileCount = 4;
  let slowMode = false;
  let cursorLinkOn = true;
  let bubbleTimer: number | null = null;
  let lastTouchDevice = false;

  const audio = new TrashSweepFoleyAudio();
  const cursorLink = new CatCursorLinkController(cursorCanvas, closeupCanvas, (status) => {
    closeupStateEl.textContent = status.label;
    closeupCardEl.classList.toggle('is-active', status.active);
  });

  // 初始化真实 KuroCatEngine 2D 程序化弹簧活猫
  const engine = new KuroCatEngine(catCanvas, {
    embedded: true,
    allowDeepSleepFreeze: false,
  });
  engine.setRenderScale(0.95);
  engine.setMouseVisible(false);
  engine.showKeyBubbles = false;
  engine.setHolidayHeadwearEnabled(false);
  engine.setEyeGazeMode('window');

  // 常态桌面采用极简柔和接触影（精准贴合 catBaseY 脚底），隐藏机械键盘杂物，与大扫除零跳变衔接
  engine.setCustomDeskDeck({
    hideSidePeripherals: true,
    suppressKeyBubbles: true,
    drawDeck: (deck) => {
      const { ctx, cx, cy } = deck;
      const footShadowY = cy - 30;
      ctx.save();
      const shadowGrad = ctx.createRadialGradient(cx, footShadowY, 8, cx, footShadowY, 114);
      shadowGrad.addColorStop(0, 'rgba(72, 48, 28, 0.16)');
      shadowGrad.addColorStop(0.65, 'rgba(72, 48, 28, 0.06)');
      shadowGrad.addColorStop(1, 'rgba(72, 48, 28, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, footShadowY, 112, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  });

  // 常态下通过原生 drawAccessories2D 绘制三猫穿戴配饰（渔夫帽 / 酷墨镜 / 蝴蝶结）
  engine.onRenderFishingCatOverlay = (ctx) => {
    if (currentAcc === 'none') return;
    drawAccessories2D(ctx, engine, buildPreviewLoadout(currentAcc), performance.now() / 1000, false, true);
  };
  engine.onAfterRender = () => {
    if (sweepAction.isActive() || sysopBench.isActive()) return;
    if (currentAcc === 'none') return;
    const ctx = catCanvas.getContext('2d');
    if (!ctx) return;
    drawAccessories2D(ctx, engine, buildPreviewLoadout(currentAcc), performance.now() / 1000, false, false);
  };

  const getStageSize = () => ({
    width: Math.max(1, stageEl.clientWidth),
    height: Math.max(1, stageEl.clientHeight),
  });

  const getCatStageRect = () => {
    const sRect = stageEl.getBoundingClientRect();
    const cRect = catAnchorEl.getBoundingClientRect();
    return {
      left: cRect.left - sRect.left,
      top: cRect.top - sRect.top,
      width: cRect.width,
      height: cRect.height,
    };
  };

  const getTrashStageCenter = () => {
    const sRect = stageEl.getBoundingClientRect();
    const tRect = trashBtn.getBoundingClientRect();
    return {
      x: tRect.left - sRect.left + tRect.width * 0.5,
      y: tRect.top - sRect.top + tRect.height * 0.42,
    };
  };

  const showBubble = (text: string | null) => {
    if (bubbleTimer !== null) {
      window.clearTimeout(bubbleTimer);
      bubbleTimer = null;
    }
    if (!text) {
      bubbleEl.classList.remove('is-visible');
      bubbleEl.textContent = '';
      return;
    }
    bubbleEl.textContent = text;
    bubbleEl.classList.add('is-visible');
    bubbleTimer = window.setTimeout(() => {
      bubbleEl.classList.remove('is-visible');
      bubbleTimer = null;
    }, 1450);
  };

  const syncTrashUi = () => {
    trashBtn.classList.toggle('is-empty', fileCount <= 0);
    trashBtn.classList.toggle('is-bulk', fileCount >= 10);
    if (fileCount <= 0) {
      trashBadge.textContent = '已清空';
      trashHint.textContent = '点我装满再清';
    } else if (fileCount >= 10) {
      trashBadge.textContent = `${fileCount} 个文件`;
      trashHint.textContent = '点我狂风清空';
    } else {
      trashBadge.textContent = `${fileCount} 个文件`;
      trashHint.textContent = '点我清空';
    }
    if (!sweepAction.isActive() && !sysopBench.isActive()) {
      statusChip.textContent = fileCount <= 0 ? '已清空 · 干净清爽' : `待命中 · ${fileCount} 个文件`;
      statusChip.classList.remove('is-active');
    }
  };

  const sweepAction = new TrashSweepActionController(engine, audio, {
    getLoadout: () => buildPreviewLoadout(currentAcc),
    getStageSize,
    getCatStageRect,
    getTrashStageCenter,
    onBubble: (text) => showBubble(text),
    onStatusChange: (label, active) => {
      const compact = window.innerWidth <= 680;
      const displayLabel = compact
        ? label.replace('狂风大扫除中…（×12 彩蛋）', '狂风扫除 ×12').replace('抄小扫帚大扫除中…', '大扫除中…')
        : label;
      statusChip.textContent = displayLabel;
      statusChip.classList.toggle('is-active', active);
    },
    onStageMotion: (m) => {
      catMotionWrap.style.transform = `translate3d(${m.catShiftX.toFixed(1)}px, 0, 0) rotate(${m.catLeanDeg.toFixed(2)}deg) scale(${m.catScaleX.toFixed(3)}, ${m.catScaleY.toFixed(3)})`;
      if (Math.abs(m.stageShakeX) > 0.05 || Math.abs(m.stageShakeY) > 0.05) {
        stageEl.style.transform = `translate3d(${m.stageShakeX.toFixed(2)}px, ${m.stageShakeY.toFixed(2)}px, 0)`;
      } else {
        stageEl.style.transform = '';
      }
    },
    onTrashEmptied: () => {
      fileCount = 0;
      trashBtn.classList.remove('is-shaking');
      void trashBtn.offsetWidth;
      trashBtn.classList.add('is-shaking');
      syncTrashUi();
    },
    onComplete: () => {
      syncTrashUi();
    },
  });

  const sysopBench = new SystemReactionController({
    getEngine2D: () => engine,
    audioGates: {
      isMuted: () => !audio.isEnabled(),
      getVolume: () => 0.8,
    },
    onBubble: (text) => showBubble(text),
    onComplete: () => {
      syncActiveOpButtons(null);
      syncTrashUi();
    },
  });

  const applyCat = (id: PreviewCatId) => {
    currentCat = id;
    // 切换猫咪时立即清掉上一只猫的残留气泡，并同步正在运行的大扫除角色
    showBubble(null);
    sweepAction.setCat(id);
    sysopBench.onCatChanged(id);
    engine.setCatAppearance(id, getCatSkin(id));
    cursorLink.setCat(id);
    for (const btn of catSeg.querySelectorAll<HTMLButtonElement>('[data-cat]')) {
      const on = btn.dataset.cat === id;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }
  };

  const applyAccessory = (acc: PreviewAccessoryId) => {
    currentAcc = acc;
    for (const btn of accSeg.querySelectorAll<HTMLButtonElement>('[data-acc]')) {
      const on = btn.dataset.acc === acc;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    }
    engine.renderOnce();
  };

  const applySlowMode = (on: boolean) => {
    slowMode = on;
    const rate = on ? 0.5 : 1.0;
    sweepAction.setPlaybackRate(rate);
    sysopBench.setPlaybackRate(rate);
    cursorLink.setPlaybackRate(rate);
    btnSlow.classList.toggle('is-on', on);
    btnSlow.setAttribute('aria-pressed', String(on));
    btnSlow.textContent = on ? '🐢 0.5x 慢放：开' : '🐢 0.5x 慢放细看';
    rateChip.classList.toggle('hidden', !on);
  };

  const syncCursorModeUi = () => {
    const compact = window.innerWidth <= 680;
    btnCursor.classList.toggle('is-on', cursorLinkOn);
    btnCursor.setAttribute('aria-pressed', String(cursorLinkOn));
    btnCursor.textContent = cursorLinkOn
      ? compact
        ? '🖱️ 光标联动：开'
        : '🖱️ 光标联动：开 · 全页+特写'
      : '🖱️ 光标联动：关';
    cursorLink.setEnabled(cursorLinkOn);
    closeupCardEl.classList.toggle('is-hidden', !cursorLinkOn);
    document.body.classList.toggle('has-global-cat-cursor', cursorLinkOn && !lastTouchDevice && !compact);
  };

  const triggerSweep = (mode: TrashSweepMode) => {
    audio.unlock();
    sysopBench.cancel();
    syncActiveOpButtons(null);
    if (mode === 'bulk') {
      fileCount = Math.max(12, fileCount);
    } else if (fileCount <= 0) {
      fileCount = 4;
    } else if (fileCount >= 10) {
      fileCount = 4;
    }
    syncTrashUi();

    if (cursorLinkOn) {
      cursorLink.triggerTrashReaction(mode);
    }

    sweepAction.trigger(mode, currentCat, fileCount);
  };

  // ===== 控件事件绑定 =====
  for (const btn of catSeg.querySelectorAll<HTMLButtonElement>('[data-cat]')) {
    btn.addEventListener('click', () => {
      audio.unlock();
      applyCat((btn.dataset.cat as PreviewCatId) || 'black');
    });
  }

  for (const btn of accSeg.querySelectorAll<HTMLButtonElement>('[data-acc]')) {
    btn.addEventListener('click', () => {
      audio.unlock();
      applyAccessory((btn.dataset.acc as PreviewAccessoryId) || 'none');
    });
  }

  sfxToggle.addEventListener('click', () => {
    audio.unlock();
    const next = !audio.isEnabled();
    audio.setEnabled(next);
    sfxToggle.classList.toggle('is-on', next);
    sfxToggle.setAttribute('aria-pressed', String(next));
    sfxLabel.textContent = next ? '纯拟音 开' : '静音哑剧';
  });

  trashBtn.addEventListener('click', () => {
    const mode: TrashSweepMode = fileCount >= 10 ? 'bulk' : 'normal';
    triggerSweep(mode);
  });

  btnNormal.addEventListener('click', () => {
    triggerSweep('normal');
  });

  btnBulk.addEventListener('click', () => {
    triggerSweep('bulk');
  });

  btnSlow.addEventListener('click', () => {
    applySlowMode(!slowMode);
  });

  btnCursor.addEventListener('click', () => {
    cursorLinkOn = !cursorLinkOn;
    syncCursorModeUi();
  });

  const allOpsBar = document.getElementById('sp-all-ops-bar');
  const syncActiveOpButtons = (op: SystemReactionOp | null, count = 1) => {
    if (!allOpsBar) return;
    for (const btn of allOpsBar.querySelectorAll<HTMLButtonElement>('[data-sysop]')) {
      const btnOp = btn.dataset.sysop;
      const btnCount = Number(btn.dataset.count || '1') || 1;
      const matched = op !== null && btnOp === op && (op !== 'file_copy' || (btnCount >= 3) === (count >= 3));
      btn.classList.toggle('is-on', matched);
    }
  };

  const OP_STATUS_LABELS: Record<SystemReactionOp, string> = {
    trash_empty: '抄小扫帚大扫除',
    file_copy: '复制文件',
    file_cut: '剪切文件',
    file_paste: '粘贴文件',
    file_trash: '刨猫砂删文件',
    file_delete_perm: '一爪拍飞彻删',
    screenshot: '截图摆 Pose',
    save_burst: '连按保存盖章',
    undo_burst: '连按撤回旋涡',
  };

  const triggerSysop = (op: SystemReactionOp, count = 1, label?: string) => {
    audio.unlock();
    sysopBench.unlockAudio();
    if (op === 'trash_empty') {
      syncActiveOpButtons(null);
      triggerSweep(count >= 10 ? 'bulk' : 'normal');
      return true;
    }
    sweepAction.cancel(false);
    sysopBench.cancel();
    const ok = sysopBench.trigger(
      { op, count, source: 'preview_bench', ts: Date.now() },
      { bypassCooldown: true, forceBubble: true },
    );
    if (ok) {
      if (op === 'file_trash') {
        fileCount = Math.min(24, fileCount + Math.max(1, count));
        trashBtn.classList.remove('is-refill-pop');
        void trashBtn.offsetWidth;
        trashBtn.classList.add('is-refill-pop');
        syncTrashUi();
      }
      const compact = window.innerWidth <= 680;
      const defaultZh =
        op === 'file_copy' && count >= 3 ? `批量复制 ×${count}` : (OP_STATUS_LABELS[op] ?? '动作');
      const cleanLabel = (label || defaultZh).replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').trim();
      statusChip.textContent = compact ? `${cleanLabel}…` : `${cleanLabel}中…`;
      statusChip.classList.add('is-active');
      syncActiveOpButtons(op, count);
      if (cursorLinkOn) {
        cursorLink.triggerSystemReaction(op, count);
      }
    }
    return ok;
  };

  if (allOpsBar) {
    for (const btn of allOpsBar.querySelectorAll<HTMLButtonElement>('[data-sysop]')) {
      btn.addEventListener('click', () => {
        const op = btn.dataset.sysop as SystemReactionOp | undefined;
        if (!op) return;
        const count = Number(btn.dataset.count || '1') || 1;
        triggerSysop(op, count, btn.textContent?.trim());
      });
    }
  }

  btnRefill.addEventListener('click', () => {
    audio.unlock();
    fileCount = Math.min(24, fileCount + 3);
    audio.playDropPaper();
    const trashPt = getTrashStageCenter();
    sweepAction.spawnRefillPaper(trashPt.x, trashPt.y);
    trashBtn.classList.remove('is-refill-pop');
    void trashBtn.offsetWidth;
    trashBtn.classList.add('is-refill-pop');
    syncTrashUi();
  });

  roadmapEl.addEventListener('toggle', () => {
    if (roadmapChevron) {
      roadmapChevron.textContent = roadmapEl.open ? '收起' : '展开';
    }
  });

  // ===== 全页面级指针监听：桌面端光标小猫平滑跟随任意按钮与舞台 + 活猫视线跟随 =====
  const handleViewportPointer = (clientX: number, clientY: number) => {
    const compact = window.innerWidth <= 680;
    if (compact) {
      document.body.classList.remove('has-global-cat-cursor');
      cursorLink.onPointerLeave();
    } else {
      lastTouchDevice = false;
      document.body.classList.toggle('has-global-cat-cursor', cursorLinkOn);
      cursorLink.onPointerMove(clientX, clientY, false);
    }

    // 将视口坐标映射到舞台归一化区间喂给 KuroCatEngine，大猫眼睛跟着光标看
    const rect = stageEl.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    engine.onGlobalMouseMove(nx, ny);
  };

  window.addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'touch') {
      lastTouchDevice = true;
      document.body.classList.remove('has-global-cat-cursor');
      cursorLink.onPointerLeave();
      return;
    }
    handleViewportPointer(ev.clientX, ev.clientY);
  });

  window.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'touch') {
      lastTouchDevice = true;
      document.body.classList.remove('has-global-cat-cursor');
      cursorLink.onPointerLeave();
      return;
    }
    handleViewportPointer(ev.clientX, ev.clientY);
    cursorLink.onPointerDown(false);
  });

  document.addEventListener('mouseleave', () => {
    cursorLink.onPointerLeave();
  });

  // ===== 画布自适配尺寸与 60fps 主前景动画循环 =====
  const syncOverlayCanvasSize = () => {
    const { width, height } = getStageSize();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(width * dpr);
    const bh = Math.round(height * dpr);
    if (fxCanvas.width !== bw || fxCanvas.height !== bh) {
      fxCanvas.width = bw;
      fxCanvas.height = bh;
    }
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cursorLink.resizeGlobal(window.innerWidth, window.innerHeight);
    cursorLink.resizeCloseup(
      Math.max(1, closeupCanvas.clientWidth || 224),
      Math.max(1, closeupCanvas.clientHeight || 140),
    );
    if (window.innerWidth <= 680) {
      cursorLink.onPointerLeave();
    }
    syncCursorModeUi();
    engine.resize();
  };

  syncOverlayCanvasSize();
  window.addEventListener('resize', syncOverlayCanvasSize);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => syncOverlayCanvasSize());
    ro.observe(stageEl);
    ro.observe(closeupCanvas);
  }

  let lastFrameMs = performance.now();
  const loop = (nowMs: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    const { width, height } = getStageSize();
    sweepAction.stepAndRenderStageFx(fxCtx, width, height, dt);
    cursorLink.stepAndRender(dt, nowMs);
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);

  // 启动活猫并初始化默认状态
  engine.start();
  applyCat('black');
  applyAccessory('none');
  applySlowMode(false);
  syncCursorModeUi();
  syncTrashUi();

  // 轻量验收调试句柄（便于 Tabbit 实机核验不同关键帧、全页光标坐标与特写窗间距）
  (window as unknown as Record<string, unknown>).__SYSOP_PREVIEW__ = {
    getState: () => ({
      cat: currentCat,
      accessory: currentAcc,
      fileCount,
      slowMode,
      cursorLinkOn,
      sfxEnabled: audio.isEnabled(),
      active: sweepAction.isActive() || sysopBench.isActive(),
      activeOp: sweepAction.isActive() ? 'trash_empty' : sysopBench.getActiveOp(),
      cursorReactionActive: cursorLink.isReactionActive(),
      cursorReactionOp: cursorLink.getReactionOp(),
      bubbleVisible: bubbleEl.classList.contains('is-visible'),
      bubbleText: bubbleEl.textContent,
    }),
    getLayoutMetrics: () => {
      const closeupRect = closeupCardEl.getBoundingClientRect();
      const badgeRect = trashBadge.getBoundingClientRect();
      const trashRect = trashBtn.getBoundingClientRect();
      return {
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        scrollH: document.documentElement.scrollHeight,
        clientH: document.documentElement.clientHeight,
        closeupBottom: Math.round(closeupRect.bottom),
        trashBadgeTop: Math.round(badgeRect.top),
        trashTop: Math.round(trashRect.top),
        closeupToTrashBadgeGapPx: Math.round(badgeRect.top - closeupRect.bottom),
        closeupToTrashTopGapPx: Math.round(trashRect.top - closeupRect.bottom),
      };
    },
    setCat: (id: PreviewCatId) => applyCat(id),
    setAccessory: (acc: PreviewAccessoryId) => applyAccessory(acc),
    setSlow: (on: boolean) => applySlowMode(on),
    trigger: (mode: TrashSweepMode) => triggerSweep(mode),
    triggerOp: (op: SystemReactionOp, count = 1) => triggerSysop(op, count),
    setPointerViewport: (x: number, y: number) => {
      handleViewportPointer(x, y);
    },
  };
}

bootstrapSysopTrashPreview();
