import './admin.css';
import envelopeUrl from '../assets/atelier/props/envelope.webp';
import {
  WISH_CATEGORY_META,
  WISH_SOURCE_LABEL,
  WISH_STATUS_META,
  copyPlainText,
  escapeHtml,
  formatShortTime,
  resolveCommunityApiBase,
  resolveCommunityAssetUrl,
  type CommunityConfig,
  type CommunityMode,
  type WishRecord,
  type WishStatus,
} from './api';

const TOKEN_SESSION_KEY = 'momoyu_join_admin_bearer_v1';

let adminConfig: CommunityConfig | null = null;
let selectedMode: CommunityMode = 'wechat_group';
let wishes: WishRecord[] = [];
let wishTotal = 0;
let wishPage = 1;
const wishPageSize = 20;
let wishFilterCategory = 'all';
let wishFilterStatus = 'all';
let wishSearchQ = '';
let wishCounts = { all: 0, unread: 0, hat: 0, bug: 0, buddy: 0 };
let toastTimer: number | null = null;

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id}`);
  return node as T;
}

function showToast(msg: string): void {
  const box = el<HTMLDivElement>('toast');
  box.textContent = msg;
  box.classList.add('show');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => box.classList.remove('show'), 2600);
}

function getStoredToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_SESSION_KEY) || '';
  } catch {
    return '';
  }
}

function setStoredToken(token: string | null): void {
  try {
    if (!token) sessionStorage.removeItem(TOKEN_SESSION_KEY);
    else sessionStorage.setItem(TOKEN_SESSION_KEY, token);
  } catch {}
}

async function adminFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const base = resolveCommunityApiBase();
  const headers = new Headers(init.headers || {});
  const token = getStoredToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(`${base}${path}`, {
    ...init,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderExpiryBanner(cfg: CommunityConfig): void {
  const box = el<HTMLDivElement>('expiryBanner');
  if (cfg.mode === 'wecom_live') {
    box.classList.add('hidden');
    return;
  }
  if (cfg.isFull) {
    box.className = 'alert-banner warn-48';
    box.innerHTML = `
      <span>当前群已标为满 200 人，访客正通过猫管家兜底进群，换新群码后请取消满员勾选。</span>
      <button type="button" class="btn-primary" id="btnBannerClearFull" style="min-height:36px;padding:6px 12px;font-size:12.5px;">取消满员勾选</button>
    `;
    const clearBtn = document.getElementById('btnBannerClearFull');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        el<HTMLInputElement>('cfgIsFull').checked = false;
        void saveConfigFromForm({ isFull: false });
      });
    }
    return;
  }
  if (!cfg.expiresAt) {
    box.className = 'alert-banner ok-live';
    box.innerHTML = `<span>当前未设置到期倒计时（配置群码与有效期后会自动在 48h / 12h 前提醒换码）</span>`;
    return;
  }
  const diffMs = Date.parse(cfg.expiresAt) - Date.now();
  const hours = Math.ceil(diffMs / (3600 * 1000));
  if (diffMs <= 0) {
    box.className = 'alert-banner warn-12';
    box.innerHTML = `
      <span>当前「${escapeHtml(cfg.groupName)}」群码已到期，前台已自动切为猫管家微信号兜底态，请上传新群码续期。</span>
      <button type="button" class="btn-primary" id="btnBannerRenew7" style="min-height:36px;padding:6px 12px;font-size:12.5px;">设为 +7 天有效</button>
    `;
  } else if (hours <= 12) {
    box.className = 'alert-banner warn-12';
    box.innerHTML = `
      <span>紧急提醒：当前群码仅剩 ${hours} 小时到期，建议立刻换新群码或切换企微永久活码。</span>
      <button type="button" class="btn-primary" id="btnBannerRenew7" style="min-height:36px;padding:6px 12px;font-size:12.5px;">一键续 7 天</button>
    `;
  } else if (hours <= 48) {
    box.className = 'alert-banner warn-48';
    box.innerHTML = `
      <span>换码提醒：当前群码还剩 ${hours} 小时到期，记得提前上传新群码防止断档。</span>
      <button type="button" class="btn-primary" id="btnBannerRenew7" style="min-height:36px;padding:6px 12px;font-size:12.5px;">一键续 7 天</button>
    `;
  } else {
    const days = Math.ceil(diffMs / (24 * 3600 * 1000));
    box.className = 'alert-banner ok-live';
    box.innerHTML = `<span>群码状态良好：距离到期还剩约 ${days} 天（${escapeHtml(formatShortTime(cfg.expiresAt))} 到期）</span>`;
  }
  const quickBtn = document.getElementById('btnBannerRenew7');
  if (quickBtn) {
    quickBtn.addEventListener('click', () => {
      applyQuickDays(7);
      void saveConfigFromForm();
    });
  }
}

function renderSlotPreview(slot: 'group' | 'keeper', url: string): void {
  const previewEl = el<HTMLDivElement>(slot === 'group' ? 'groupQrPreview' : 'keeperQrPreview');
  const clearBtn = el<HTMLButtonElement>(slot === 'group' ? 'btnClearGroupQr' : 'btnClearKeeperQr');
  const resolved = resolveCommunityAssetUrl(url, resolveCommunityApiBase());
  if (resolved) {
    previewEl.innerHTML = `<img src="${escapeHtml(resolved)}" alt="${slot === 'group' ? '主群二维码' : '猫管家好友二维码'}" />`;
    clearBtn.classList.remove('hidden');
  } else {
    previewEl.innerHTML = `<span class="drop-empty">${
      slot === 'group' ? '暂未上传主群二维码（前台呈现筹备态或管家兜底）' : '可选上传猫管家好友码（供微信长按识别）'
    }</span>`;
    clearBtn.classList.add('hidden');
  }
}

function syncModeButtons(mode: CommunityMode): void {
  selectedMode = mode;
  document.querySelectorAll<HTMLButtonElement>('[data-mode-opt]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.modeOpt === mode);
  });
  const expiryBlock = el<HTMLDivElement>('expiryControlsBlock');
  const fullToggleWrap = el<HTMLLabelElement>('fullToggleWrap');
  const isWecom = mode === 'wecom_live';
  expiryBlock.classList.toggle('hidden', isWecom);
  fullToggleWrap.classList.toggle('hidden', isWecom);
}

function renderConfigForm(cfg: CommunityConfig): void {
  adminConfig = cfg;
  el<HTMLElement>('adminVersionMeta').textContent = `版本 v${cfg.version} · 更新于 ${formatShortTime(cfg.updatedAt)}`;
  syncModeButtons(cfg.mode);
  renderSlotPreview('group', cfg.qrImageUrl);
  renderSlotPreview('keeper', cfg.keeperQrImageUrl);

  el<HTMLInputElement>('cfgGroupName').value = cfg.groupName;
  el<HTMLInputElement>('cfgBadgeText').value = cfg.badgeText;
  el<HTMLInputElement>('cfgExpiresAt').value = toDatetimeLocalValue(cfg.expiresAt);
  el<HTMLInputElement>('cfgIsFull').checked = Boolean(cfg.isFull);
  el<HTMLInputElement>('cfgNotice').value = cfg.notice;
  el<HTMLInputElement>('cfgKeeperWechatId').value = cfg.keeperWechatId;
  el<HTMLInputElement>('cfgKeeperNote').value = cfg.keeperNote;
  el<HTMLPreElement>('cfgJsonPreview').textContent = JSON.stringify(cfg, null, 2);
  renderExpiryBanner(cfg);
}

function applyQuickDays(days: number): void {
  const target = new Date(Date.now() + days * 24 * 3600 * 1000);
  target.setHours(23, 59, 0, 0);
  el<HTMLInputElement>('cfgExpiresAt').value = toDatetimeLocalValue(target.toISOString());
}

async function saveConfigFromForm(extraOverrides: Partial<CommunityConfig> = {}): Promise<void> {
  const btn = el<HTMLButtonElement>('btnSaveConfig');
  btn.disabled = true;
  btn.textContent = '正在保存生效…';
  try {
    const rawExpiry = el<HTMLInputElement>('cfgExpiresAt').value.trim();
    const expiresAt = rawExpiry ? new Date(rawExpiry).toISOString() : null;
    const payload = {
      mode: selectedMode,
      groupName: el<HTMLInputElement>('cfgGroupName').value.trim(),
      badgeText: el<HTMLInputElement>('cfgBadgeText').value.trim(),
      expiresAt: selectedMode === 'wecom_live' ? null : expiresAt,
      isFull: selectedMode === 'wecom_live' ? false : el<HTMLInputElement>('cfgIsFull').checked,
      notice: el<HTMLInputElement>('cfgNotice').value.trim(),
      keeperWechatId: el<HTMLInputElement>('cfgKeeperWechatId').value.trim(),
      keeperNote: el<HTMLInputElement>('cfgKeeperNote').value.trim(),
      ...extraOverrides,
    };

    const res = await adminFetch('/api/community/admin/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      showLoginView('登录已失效，请重新输入站长口令');
      return;
    }
    const data = (await res.json()) as { ok?: boolean; config?: CommunityConfig; message?: string };
    if (!res.ok || !data.ok || !data.config) {
      showToast(data.message || '保存失败，请检查输入');
      return;
    }
    renderConfigForm(data.config);
    showToast(`配置已全网生效（v${data.config.version}）`);
  } catch {
    showToast('网络开小差啦，请稍后再试');
  } finally {
    btn.disabled = false;
    btn.textContent = '保存并立刻全网生效';
  }
}

async function handleQrUpload(slot: 'group' | 'keeper', file: File): Promise<void> {
  if (file.size > 2 * 1024 * 1024) {
    showToast('二维码图片不能超过 2MB');
    return;
  }
  const fd = new FormData();
  fd.append('slot', slot);
  fd.append('file', file);
  showToast(slot === 'group' ? '正在上传新群码…' : '正在上传猫管家好友码…');
  try {
    const res = await adminFetch('/api/community/admin/upload-qr', {
      method: 'POST',
      body: fd,
    });
    if (res.status === 401) {
      showLoginView('登录已失效，请重新输入站长口令');
      return;
    }
    const data = (await res.json()) as { ok?: boolean; config?: CommunityConfig; message?: string; version?: number };
    if (!res.ok || !data.ok || !data.config) {
      showToast(data.message || '上传失败，请确认是 PNG / JPEG / WebP 图片');
      return;
    }
    renderConfigForm(data.config);
    showToast(`上传成功，已切换至版本 v${data.version}`);
  } catch {
    showToast('上传失败，请检查网络连接');
  }
}

function wireDropZone(slot: 'group' | 'keeper'): void {
  const zone = el<HTMLDivElement>(slot === 'group' ? 'groupDropZone' : 'keeperDropZone');
  const input = el<HTMLInputElement>(slot === 'group' ? 'groupFileInput' : 'keeperFileInput');
  const pickBtn = el<HTMLButtonElement>(slot === 'group' ? 'btnPickGroupQr' : 'btnPickKeeperQr');
  const clearBtn = el<HTMLButtonElement>(slot === 'group' ? 'btnClearGroupQr' : 'btnClearKeeperQr');

  pickBtn.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    if (f) void handleQrUpload(slot, f);
    input.value = '';
  });

  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('dragover');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('dragover');
    const f = e.dataTransfer?.files?.[0];
    if (f) void handleQrUpload(slot, f);
  });

  clearBtn.addEventListener('click', () => {
    void saveConfigFromForm(slot === 'group' ? { qrImageUrl: '' } : { keeperQrImageUrl: '' });
  });
}

function renderFilterPills(): void {
  const pills: Array<{ id: string; label: string; count: number }> = [
    { id: 'all', label: '全部', count: wishCounts.all },
    { id: 'hat', label: '许愿新帽子', count: wishCounts.hat },
    { id: 'bug', label: '报小毛病', count: wishCounts.bug },
    { id: 'buddy', label: '找搭子', count: wishCounts.buddy },
  ];
  const wrap = el<HTMLDivElement>('inboxCategoryPills');
  wrap.innerHTML = pills
    .map(
      (p) =>
        `<button type="button" class="btn-chip ${wishFilterCategory === p.id ? 'active' : ''}" data-cat-filter="${p.id}">${escapeHtml(p.label)} (${p.count})</button>`,
    )
    .join('');
  wrap.querySelectorAll<HTMLButtonElement>('[data-cat-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      wishFilterCategory = btn.dataset.catFilter || 'all';
      wishPage = 1;
      void loadWishes();
    });
  });

  el<HTMLElement>('inboxSummaryMeta').textContent = `未读 ${wishCounts.unread} 条 · 共 ${wishCounts.all} 条私密纸条`;
}

function renderWishList(): void {
  const listEl = el<HTMLDivElement>('inboxList');
  if (wishes.length === 0) {
    listEl.innerHTML = `<div class="inbox-empty">当前筛选下还没有小纸条～</div>`;
  } else {
    listEl.innerHTML = wishes
      .map((item) => {
        const catMeta = WISH_CATEGORY_META[item.category] || WISH_CATEGORY_META.hat;
        const statusMeta = WISH_STATUS_META[item.status] || WISH_STATUS_META.unread;
        const srcLabel = WISH_SOURCE_LABEL[item.source] || item.source;
        const clientBadge = item.clientMeta
          ? `<span class="badge client-pill">${escapeHtml([item.clientMeta.version, item.clientMeta.os].filter(Boolean).join(' · '))}</span>`
          : '';
        return `
          <article class="wish-item status-${escapeHtml(item.status)}" data-wish-id="${item.id}">
            <div class="wish-item-top">
              <div class="wish-badges">
                <span class="badge cat-${escapeHtml(item.category)}">${escapeHtml(catMeta.label)}</span>
                <span class="badge st-${escapeHtml(item.status)}">${escapeHtml(statusMeta.label)}</span>
                <span class="badge meta-pill">${escapeHtml(item.receiptCode)}</span>
                <span class="badge meta-pill">${escapeHtml(srcLabel)}</span>
                ${clientBadge}
              </div>
              <span class="wish-time">${escapeHtml(formatShortTime(item.createdAt))}</span>
            </div>
            <p class="wish-text">${escapeHtml(item.content)}</p>
            <div class="wish-foot">
              <div>
                ${
                  item.contact
                    ? `<span>联系：<strong>${escapeHtml(item.contact)}</strong></span>
                       <button type="button" class="op-btn" style="margin-left:6px;min-height:28px;padding:3px 8px;" data-copy-contact="${escapeHtml(item.contact)}">复制</button>`
                    : `<span>未留联系方式</span>`
                }
              </div>
              <div class="wish-ops">
                <button type="button" class="op-btn ${item.status === 'read' ? 'active' : ''}" data-set-status="${item.id}:read">标已读</button>
                <button type="button" class="op-btn ${item.status === 'planned' ? 'active' : ''}" data-set-status="${item.id}:planned">排进下版</button>
                <button type="button" class="op-btn ${item.status === 'done' ? 'active' : ''}" data-set-status="${item.id}:done">已完成</button>
              </div>
            </div>
            <div class="note-row">
              <input type="text" class="input" maxlength="200" data-note-input="${item.id}" value="${escapeHtml(item.adminNote)}" placeholder="站长内部备注（仅自己可见）" />
              <button type="button" class="op-btn" data-save-note="${item.id}">存备注</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  const totalPages = Math.max(1, Math.ceil(wishTotal / wishPageSize));
  el<HTMLElement>('pagerInfo').textContent = `第 ${wishPage} / ${totalPages} 页 · 共 ${wishTotal} 条`;
  el<HTMLButtonElement>('btnPrevPage').disabled = wishPage <= 1;
  el<HTMLButtonElement>('btnNextPage').disabled = wishPage >= totalPages;

  listEl.querySelectorAll<HTMLButtonElement>('[data-copy-contact]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await copyPlainText(btn.dataset.copyContact || '');
      showToast(ok ? '已复制联系方式' : '复制失败，请手动选中');
    });
  });

  listEl.querySelectorAll<HTMLButtonElement>('[data-set-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [idStr, status] = (btn.dataset.setStatus || '').split(':');
      if (idStr && status) void patchWish(Number(idStr), { status: status as WishStatus });
    });
  });

  listEl.querySelectorAll<HTMLButtonElement>('[data-save-note]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.saveNote);
      const input = listEl.querySelector<HTMLInputElement>(`[data-note-input="${id}"]`);
      if (id && input) void patchWish(id, { adminNote: input.value.trim() });
    });
  });
}

async function patchWish(id: number, body: { status?: WishStatus; adminNote?: string }): Promise<void> {
  try {
    const res = await adminFetch(`/api/community/admin/wishes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      showLoginView('登录已失效，请重新输入站长口令');
      return;
    }
    const data = (await res.json()) as { ok?: boolean; message?: string };
    if (!res.ok || !data.ok) {
      showToast(data.message || '更新失败');
      return;
    }
    showToast('已更新许愿状态');
    await loadWishes();
  } catch {
    showToast('更新失败，请检查网络');
  }
}

async function loadWishes(): Promise<void> {
  try {
    const params = new URLSearchParams({
      category: wishFilterCategory,
      status: wishFilterStatus,
      q: wishSearchQ,
      page: String(wishPage),
      pageSize: String(wishPageSize),
    });
    const res = await adminFetch(`/api/community/admin/wishes?${params.toString()}`);
    if (res.status === 401) {
      showLoginView('登录已失效，请重新输入站长口令');
      return;
    }
    const data = (await res.json()) as {
      ok?: boolean;
      items?: WishRecord[];
      total?: number;
      counts?: typeof wishCounts;
    };
    if (res.ok && data.ok) {
      wishes = data.items || [];
      wishTotal = Number(data.total || 0);
      if (data.counts) wishCounts = data.counts;
      renderFilterPills();
      renderWishList();
    }
  } catch {
    showToast('加载许愿收件箱失败');
  }
}

function showLoginView(errMsg?: string): void {
  setStoredToken(null);
  el<HTMLElement>('loginSection').classList.remove('hidden');
  el<HTMLElement>('dashboardSection').classList.add('hidden');
  el<HTMLButtonElement>('btnLogout').classList.add('hidden');
  const errBox = el<HTMLDivElement>('loginErrorBox');
  if (errMsg) {
    errBox.textContent = errMsg;
    errBox.classList.remove('hidden');
  } else {
    errBox.classList.add('hidden');
  }
}

async function showDashboardView(): Promise<void> {
  el<HTMLElement>('loginSection').classList.add('hidden');
  el<HTMLElement>('dashboardSection').classList.remove('hidden');
  el<HTMLButtonElement>('btnLogout').classList.remove('hidden');
  await loadWishes();
}

async function bootstrapSession(): Promise<void> {
  try {
    const sessRes = await adminFetch('/api/community/admin/session');
    if (sessRes.ok) {
      const sessData = (await sessRes.json()) as { authenticated?: boolean };
      if (!sessData.authenticated) {
        showLoginView();
        return;
      }
      const res = await adminFetch('/api/community/admin/config');
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; config?: CommunityConfig };
        if (data.ok && data.config) {
          renderConfigForm(data.config);
          await showDashboardView();
          return;
        }
      }
    }
  } catch {}
  showLoginView();
}

async function handleLoginSubmit(e: Event): Promise<void> {
  e.preventDefault();
  const pwdInput = el<HTMLInputElement>('loginPassword');
  const password = pwdInput.value.trim();
  const errBox = el<HTMLDivElement>('loginErrorBox');
  errBox.classList.add('hidden');
  if (!password) {
    errBox.textContent = '请输入站长口令';
    errBox.classList.remove('hidden');
    return;
  }
  const btn = el<HTMLButtonElement>('btnLoginSubmit');
  btn.disabled = true;
  btn.textContent = '验证口令中…';
  try {
    const res = await adminFetch('/api/community/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; token?: string; message?: string };
    if (!res.ok || !data.ok) {
      errBox.textContent = data.message || '口令不正确';
      errBox.classList.remove('hidden');
      return;
    }
    if (data.token) setStoredToken(data.token);
    pwdInput.value = '';
    const cfgRes = await adminFetch('/api/community/admin/config');
    const cfgData = (await cfgRes.json()) as { ok?: boolean; config?: CommunityConfig };
    if (cfgRes.ok && cfgData.config) {
      renderConfigForm(cfgData.config);
    }
    await showDashboardView();
    showToast('欢迎回来，猫管家！');
  } catch {
    errBox.textContent = '暂时连不上后台服务，请稍后再试';
    errBox.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = '进入站长工作台';
  }
}

function init(): void {
  void import('../social/liveCatAvatar').then((mod) => {
    el<HTMLImageElement>('brandCatImg').src = mod.renderLiveCatPortraitDataUrl('ragdoll', {
      sizePx: 128,
      framing: 'head',
    });
  });
  el<HTMLImageElement>('loginArtImg').src = envelopeUrl;

  el<HTMLFormElement>('loginForm').addEventListener('submit', (e) => void handleLoginSubmit(e));

  el<HTMLButtonElement>('btnLogout').addEventListener('click', async () => {
    try {
      await adminFetch('/api/community/admin/logout', { method: 'POST' });
    } catch {}
    showLoginView();
    showToast('已退出登录');
  });

  document.querySelectorAll<HTMLButtonElement>('[data-mode-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.modeOpt === 'wecom_live' ? 'wecom_live' : 'wechat_group';
      syncModeButtons(m);
      if (m === 'wecom_live') {
        el<HTMLInputElement>('cfgBadgeText').value = '永久活码 · 满 200 人自动换新群';
      } else if (el<HTMLInputElement>('cfgBadgeText').value.includes('永久活码')) {
        el<HTMLInputElement>('cfgBadgeText').value = '人工定时换新中';
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-quick-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const days = Number(btn.dataset.quickDays || '7');
      applyQuickDays(days);
    });
  });

  el<HTMLButtonElement>('btnSaveConfig').addEventListener('click', () => void saveConfigFromForm());
  wireDropZone('group');
  wireDropZone('keeper');

  el<HTMLSelectElement>('inboxStatusSelect').addEventListener('change', () => {
    wishFilterStatus = el<HTMLSelectElement>('inboxStatusSelect').value;
    wishPage = 1;
    void loadWishes();
  });

  el<HTMLButtonElement>('btnSearchWishes').addEventListener('click', () => {
    wishSearchQ = el<HTMLInputElement>('inboxSearchInput').value.trim();
    wishPage = 1;
    void loadWishes();
  });

  el<HTMLInputElement>('inboxSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      wishSearchQ = el<HTMLInputElement>('inboxSearchInput').value.trim();
      wishPage = 1;
      void loadWishes();
    }
  });

  el<HTMLButtonElement>('btnPrevPage').addEventListener('click', () => {
    if (wishPage > 1) {
      wishPage -= 1;
      void loadWishes();
    }
  });

  el<HTMLButtonElement>('btnNextPage').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(wishTotal / wishPageSize));
    if (wishPage < totalPages) {
      wishPage += 1;
      void loadWishes();
    }
  });

  el<HTMLButtonElement>('btnExportMd').addEventListener('click', async () => {
    const lines = [
      `# 摸摸鱼小猫许愿箱汇总（当前筛选 ${wishes.length} 条）`,
      '',
      ...wishes.map((w) => {
        const cat = WISH_CATEGORY_META[w.category]?.label || w.category;
        const st = WISH_STATUS_META[w.status]?.label || w.status;
        const env = w.clientMeta ? ` [${[w.clientMeta.version, w.clientMeta.os].filter(Boolean).join(' · ')}]` : '';
        const contact = w.contact ? `（联系：${w.contact}）` : '';
        return `- [${st}][${cat}]${env} ${w.content.replace(/\n+/g, ' ')} ${contact}`.trim();
      }),
    ];
    const ok = await copyPlainText(lines.join('\n'));
    showToast(ok ? '已复制当前页许愿汇总 Markdown' : '复制失败');
  });

  void bootstrapSession();
}

init();
