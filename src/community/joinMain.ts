import './join.css';
import { initWebAnalytics } from '../analytics/webAnalytics';
import envelopeUrl from '../assets/atelier/props/envelope.webp';
import pawUrl from '../assets/atelier/props/paw.webp';
import fishUrl from '../assets/atelier/props/fish.webp';
import headsetUrl from '../../public/shell-loot/e02_sunset_cat_headset.webp';
import beretUrl from '../../public/shell-loot/r01_caramel_beret.webp';
import hairpinUrl from '../../public/shell-loot/c02_fish_hairpin.webp';
import {
  WISH_CATEGORY_META,
  copyPlainText,
  deriveCommunityDisplayState,
  escapeHtml,
  fetchCommunityConfig,
  formatExpiryHeadline,
  resolveCommunityAssetUrl,
  submitCommunityWish,
  type CommunityConfig,
  type WishCategory,
  type WishSource,
} from './api';

const ASSETS: Record<
  'ragdoll' | 'calico' | 'black' | 'envelope' | 'paw' | 'fish' | 'headset' | 'beret' | 'hairpin',
  string
> = {
  ragdoll: '',
  calico: '',
  black: '',
  envelope: envelopeUrl,
  paw: pawUrl,
  fish: fishUrl,
  headset: headsetUrl,
  beret: beretUrl,
  hairpin: hairpinUrl,
};

const liveCatsReady = import('../social/liveCatAvatar')
  .then((mod) => {
    ASSETS.ragdoll = mod.renderLiveCatPortraitDataUrl('ragdoll', { sizePx: 192, framing: 'head' });
    ASSETS.calico = mod.renderLiveCatPortraitDataUrl('calico', { sizePx: 192, framing: 'head' });
    ASSETS.black = mod.renderLiveCatPortraitDataUrl('black', { sizePx: 192, framing: 'head' });
    document.querySelectorAll<HTMLImageElement>('img[data-asset]').forEach((img) => {
      const key = img.dataset.asset as keyof typeof ASSETS | undefined;
      if (key && ASSETS[key]) {
        img.src = ASSETS[key];
      }
    });
    const helperImg = document.getElementById('wishHelperCatImg') as HTMLImageElement | null;
    if (helperImg && helperImg.dataset.catKey) {
      const k = helperImg.dataset.catKey as 'ragdoll' | 'calico' | 'black';
      if (ASSETS[k]) helperImg.src = ASSETS[k];
    }
  })
  .catch(() => {});

let activeTab: 'join' | 'wish' = 'join';
let activeCategory: WishCategory = 'hat';
let currentConfig: CommunityConfig | null = null;
let currentApiBase = '';
let fallbackDrawerOpen = false;
let wishOpenedAt = Date.now();
let submittingWish = false;
let toastTimer: number | null = null;

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

function showToast(msg: string): void {
  const box = el<HTMLDivElement>('toast');
  box.textContent = msg;
  box.classList.add('show');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => box.classList.remove('show'), 2600);
}

function hydrateStaticAssets(): void {
  document.querySelectorAll<HTMLImageElement>('img[data-asset]').forEach((img) => {
    const key = img.dataset.asset as keyof typeof ASSETS | undefined;
    if (key && ASSETS[key]) {
      img.src = ASSETS[key];
    }
  });
}

function resolveWishSource(): WishSource {
  try {
    const src = new URLSearchParams(window.location.search).get('src') || '';
    if (src === 'web_cat' || src === 'web_play' || src === 'web_footer' || src === 'desktop_panel') {
      return src;
    }
  } catch {}
  return 'web_join';
}

function switchTab(next: 'join' | 'wish', updateHash = true): void {
  activeTab = next;
  const joinPanel = el<HTMLElement>('panel-join');
  const wishPanel = el<HTMLElement>('panel-wish');
  joinPanel.classList.toggle('hidden', next !== 'join');
  wishPanel.classList.toggle('hidden', next !== 'wish');

  document.querySelectorAll<HTMLButtonElement>('[data-mode-tab]').forEach((btn) => {
    const isActive = btn.dataset.modeTab === next;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  if (next === 'wish') {
    wishOpenedAt = Date.now();
  }

  if (updateHash) {
    const targetHash = next === 'wish' ? '#wish' : '';
    if (window.location.hash !== targetHash) {
      history.replaceState(null, '', targetHash || window.location.pathname + window.location.search);
    }
  }
}

function renderKeeperFallbackHtml(cfg: CommunityConfig, apiBase: string, primaryMode: boolean): string {
  const keeperId = cfg.keeperWechatId.trim();
  const keeperQr = resolveCommunityAssetUrl(cfg.keeperQrImageUrl, apiBase);
  const note = cfg.keeperNote.trim() || '添加猫管家微信，备注「桌角小猫」马上拉你进新群';

  return `
    <div class="keeper-box">
      ${primaryMode ? '<span class="keeper-stamp">本批群已满 200 人 / 群码更新中</span>' : ''}
      <h3>直接加猫管家微信，秒拉进最新猫友群</h3>
      <p class="keeper-note">${escapeHtml(note)}</p>
      ${
        keeperId
          ? `<div class="keeper-id-bar">
               <div>
                 <span class="keeper-id-label">猫管家微信号</span>
                 <strong class="keeper-id-val" id="keeperWechatVal">${escapeHtml(keeperId)}</strong>
               </div>
               <button type="button" class="btn-primary" id="btnCopyKeeperWechat" data-copy-keeper="${escapeHtml(keeperId)}">
                 一键复制微信号
               </button>
             </div>`
          : ''
      }
      ${
        keeperQr
          ? `<div class="keeper-qr-wrap">
               <img class="qr-img" src="${escapeHtml(keeperQr)}" alt="猫管家微信好友二维码" />
             </div>
             <p class="keeper-qr-caption">微信内长按识别好友码 · 备注「桌角小猫」马上拉群</p>`
          : ''
      }
      ${
        !keeperId && !keeperQr
          ? `<p class="keeper-note">猫管家正在整理最新群码，先去小猫许愿箱留个爪印，新群开放立刻叫你～</p>`
          : ''
      }
      <div class="keeper-actions">
        <button type="button" class="btn-secondary" data-jump-wish="1">
          顺便去小猫许愿箱留个爪印 →
        </button>
      </div>
    </div>
  `;
}

function renderQrCardState(cfg: CommunityConfig, apiBase: string): void {
  const card = el<HTMLElement>('qrStateMount');
  const summary = deriveCommunityDisplayState(cfg);
  const groupQrUrl = resolveCommunityAssetUrl(cfg.qrImageUrl, apiBase);
  const groupName = cfg.groupName || '摸摸鱼 · 桌角养猫搭子 1 群';
  const notice = cfg.notice || '进群发一句「我的猫叫XX」，马上领工位搭子解锁降噪耳机';

  if (summary.state === 'preparing') {
    card.innerHTML = `
      <div class="status-badge preparing">
        <span class="status-pulse"></span>
        <span>桌角养猫搭子 1 群筹备开放中</span>
      </div>
      <h2 class="qr-group-title">${escapeHtml(groupName)}</h2>
      <div class="preparing-box">
        <div class="preparing-art">
          <img src="${ASSETS.envelope}" alt="暖纸火漆猫爪信封" />
        </div>
        <h3>第一批桌角养猫搭子群正在布置中～</h3>
        <p>猫管家正在打扫群聊小房间，准备好了就会把入群活码挂在这里。先去小猫许愿箱留个爪印，建好后第一时间悄悄喊你！</p>
        <button type="button" class="btn-primary" style="width:100%;" data-jump-wish="1">
          先去小猫许愿箱留个爪印 →
        </button>
      </div>
    `;
    bindQrCardEvents();
    return;
  }

  if (summary.state === 'fallback') {
    card.innerHTML = `
      <div class="status-badge fallback">
        <span class="status-pulse"></span>
        <span>${cfg.isFull ? '当前批次已满 200 人 · 猫管家直拉新群' : '群码换新中 · 猫管家直拉新群'}</span>
      </div>
      <h2 class="qr-group-title">${escapeHtml(groupName)}</h2>
      <div class="qr-notice-note">${escapeHtml(notice)}</div>
      ${renderKeeperFallbackHtml(cfg, apiBase, true)}
    `;
    bindQrCardEvents();
    return;
  }

  const isWecom = summary.state === 'wecom_live';
  const badgeClass = isWecom ? 'wecom' : 'live';
  const badgeLabel = isWecom
    ? '永久活码 · 满 200 人自动换新群'
    : cfg.badgeText || '人工定时换新中';

  card.innerHTML = `
    <div class="status-badge ${badgeClass}">
      <span class="status-pulse"></span>
      <span>${escapeHtml(badgeLabel)}</span>
    </div>
    <h2 class="qr-group-title">${escapeHtml(groupName)}</h2>
    <div class="qr-notice-note">${escapeHtml(notice)}</div>

    <div class="qr-box-wrap">
      <img class="qr-img" src="${escapeHtml(groupQrUrl)}" alt="${escapeHtml(groupName)}入群二维码" />
    </div>

    <p class="qr-scan-tip">微信内长按识别二维码 · 电脑请用手机微信扫一扫</p>

    ${
      isWecom
        ? `<div class="qr-countdown-row">
             <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
             <span>永久活码 · 满 200 人自动换新群 · 永不过期</span>
           </div>`
        : `<div class="qr-countdown-row">
             <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
             <span>${escapeHtml(formatExpiryHeadline(cfg))}</span>
           </div>`
    }

    <button type="button" class="fallback-trigger" id="btnToggleFallback" aria-expanded="${fallbackDrawerOpen ? 'true' : 'false'}">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      <span>二维码过期 / 进不去？直接加猫管家微信</span>
    </button>

    <div class="fallback-drawer ${fallbackDrawerOpen ? '' : 'hidden'}" id="fallbackDrawer">
      ${renderKeeperFallbackHtml(cfg, apiBase, false)}
    </div>
  `;

  bindQrCardEvents();
}

function renderOfflineCard(message: string): void {
  const card = el<HTMLElement>('qrStateMount');
  card.innerHTML = `
    <div class="status-badge preparing">
      <span class="status-pulse"></span>
      <span>稍等一下下</span>
    </div>
    <h2 class="qr-group-title">摸摸鱼 · 桌角养猫搭子群</h2>
    <div class="offline-box">
      <p>${escapeHtml(message)}</p>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="btn-primary" id="btnRetryConfig">重新加载群码</button>
        <button type="button" class="btn-secondary" data-jump-wish="1">去小猫许愿箱</button>
      </div>
    </div>
  `;
  bindQrCardEvents();
}

function bindQrCardEvents(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-copy-keeper]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const wx = btn.dataset.copyKeeper || '';
      const ok = await copyPlainText(wx);
      if (ok) {
        btn.textContent = '已复制，去微信粘贴 ✓';
        showToast(`已复制猫管家微信号「${wx}」，去微信添加备注「桌角小猫」即可`);
        window.setTimeout(() => {
          btn.textContent = '一键复制微信号';
        }, 2400);
      } else {
        showToast(`请手动复制微信号：${wx}`);
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-jump-wish]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab('wish');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  const toggleBtn = document.getElementById('btnToggleFallback');
  const drawer = document.getElementById('fallbackDrawer');
  if (toggleBtn && drawer) {
    toggleBtn.addEventListener('click', () => {
      fallbackDrawerOpen = !fallbackDrawerOpen;
      drawer.classList.toggle('hidden', !fallbackDrawerOpen);
      toggleBtn.setAttribute('aria-expanded', fallbackDrawerOpen ? 'true' : 'false');
    });
  }

  const retryBtn = document.getElementById('btnRetryConfig');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => void loadConfig());
  }
}

async function loadConfig(): Promise<void> {
  const card = el<HTMLElement>('qrStateMount');
  card.innerHTML = `<div class="loading-skeleton">正在拉取最新猫友群活码…</div>`;
  const res = await fetchCommunityConfig();
  if (!res.ok) {
    renderOfflineCard(res.message);
    return;
  }
  currentConfig = res.config;
  currentApiBase = res.apiBase;
  renderQrCardState(currentConfig, currentApiBase);
}

function renderWishCategoryUI(cat: WishCategory): void {
  activeCategory = cat;
  const meta = WISH_CATEGORY_META[cat];
  document.querySelectorAll<HTMLButtonElement>('[data-wish-cat]').forEach((btn) => {
    const active = btn.dataset.wishCat === cat;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  });

  const helperImg = el<HTMLImageElement>('wishHelperCatImg');
  helperImg.dataset.catKey = meta.catKey;
  if (ASSETS[meta.catKey]) {
    helperImg.src = ASSETS[meta.catKey];
  } else {
    void liveCatsReady.then(() => {
      if (ASSETS[meta.catKey]) helperImg.src = ASSETS[meta.catKey];
    });
  }
  el<HTMLElement>('wishHelperName').textContent = meta.helperName;
  el<HTMLElement>('wishHelperTip').textContent = meta.helperTip;
  el<HTMLTextAreaElement>('wishContent').placeholder = meta.placeholder;

  const promptsEl = el<HTMLDivElement>('wishQuickPrompts');
  promptsEl.innerHTML = meta.prompts
    .map((text) => `<button type="button" class="prompt-chip" data-prompt="${escapeHtml(text)}">+ ${escapeHtml(text)}</button>`)
    .join('');

  promptsEl.querySelectorAll<HTMLButtonElement>('[data-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ta = el<HTMLTextAreaElement>('wishContent');
      const phrase = btn.dataset.prompt || '';
      const cur = ta.value.trim();
      const next = cur ? `${cur}，${phrase}` : `想要一个${phrase}！`;
      ta.value = Array.from(next).slice(0, 300).join('');
      updateWishCharCount();
      ta.focus();
    });
  });
}

function updateWishCharCount(): void {
  const ta = el<HTMLTextAreaElement>('wishContent');
  const len = Array.from(ta.value).length;
  el<HTMLElement>('wishCharCount').textContent = `${len} / 300`;
}

function showWishError(msg: string | null): void {
  const box = el<HTMLDivElement>('wishErrorBox');
  if (!msg) {
    box.classList.add('hidden');
    box.textContent = '';
    return;
  }
  box.textContent = msg;
  box.classList.remove('hidden');
}

async function handleWishSubmit(e: Event): Promise<void> {
  e.preventDefault();
  if (submittingWish) return;
  showWishError(null);

  const content = el<HTMLTextAreaElement>('wishContent').value.trim();
  const contact = el<HTMLInputElement>('wishContact').value.trim();
  const website = el<HTMLInputElement>('wishWebsiteHp').value;
  const charCount = Array.from(content).length;

  if (charCount < 4) {
    showWishError('再多写几个字吧，至少 4 个字小猫才看得懂哦～');
    return;
  }
  if (charCount > 300) {
    showWishError('小纸条最多写 300 字哦');
    return;
  }

  submittingWish = true;
  const btn = el<HTMLButtonElement>('wishSubmitBtn');
  btn.disabled = true;
  btn.textContent = '正在封口投递…';

  try {
    const elapsedMs = Math.max(0, Date.now() - wishOpenedAt);
    const res = await submitCommunityWish({
      category: activeCategory,
      content,
      contact,
      source: resolveWishSource(),
      clientMeta: null,
      website,
      elapsedMs,
    });

    if (!res.ok) {
      showWishError(res.message);
      return;
    }

    el<HTMLElement>('receiptCode').textContent = `回执 #${res.receiptCode} · 已私密入箱`;
    el<HTMLElement>('wishFormSection').classList.add('hidden');
    el<HTMLElement>('wishReceiptSection').classList.remove('hidden');
    el<HTMLTextAreaElement>('wishContent').value = '';
    updateWishCharCount();
    showToast('猫管家盖章收下你的小纸条啦！');
  } finally {
    submittingWish = false;
    btn.disabled = false;
    btn.textContent = '封口并投递给猫管家';
  }
}

function initAntiZoomGuard(): void {
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      if (e.target instanceof Element && e.target.closest('button,input,textarea,a,label')) {
        lastTouchEnd = 0;
        return;
      }
      const now = Date.now();
      if (now - lastTouchEnd <= 300) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    },
    { passive: false },
  );
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}

function init(): void {
  hydrateStaticAssets();
  initAntiZoomGuard();

  document.querySelectorAll<HTMLButtonElement>('[data-mode-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.modeTab === 'wish' ? 'wish' : 'join';
      switchTab(target);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-wish-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.wishCat as WishCategory;
      if (cat && WISH_CATEGORY_META[cat]) renderWishCategoryUI(cat);
    });
  });

  el<HTMLTextAreaElement>('wishContent').addEventListener('input', updateWishCharCount);
  el<HTMLFormElement>('wishForm').addEventListener('submit', (e) => void handleWishSubmit(e));

  el<HTMLButtonElement>('wishAnotherBtn').addEventListener('click', () => {
    el<HTMLElement>('wishReceiptSection').classList.add('hidden');
    el<HTMLElement>('wishFormSection').classList.remove('hidden');
    wishOpenedAt = Date.now();
    showWishError(null);
  });

  el<HTMLButtonElement>('receiptBackJoinBtn').addEventListener('click', () => {
    switchTab('join');
  });

  const miniappBtn = document.getElementById('btnMiniappGuide');
  if (miniappBtn) {
    miniappBtn.addEventListener('click', async () => {
      await copyPlainText('桌角有只猫');
      showToast('已复制小程序名「桌角有只猫」，打开微信搜一搜就能云吸猫～');
    });
  }

  const syncTabFromUrl = () => {
    const hash = window.location.hash.toLowerCase();
    const qTab = new URLSearchParams(window.location.search).get('tab');
    if (hash === '#wish' || qTab === 'wish') {
      switchTab('wish', false);
    } else {
      switchTab('join', false);
    }
  };

  window.addEventListener('hashchange', syncTabFromUrl);
  renderWishCategoryUI('hat');
  updateWishCharCount();
  syncTabFromUrl();
  initWebAnalytics({ pagePath: '/join/' });
  void loadConfig();
}

init();
