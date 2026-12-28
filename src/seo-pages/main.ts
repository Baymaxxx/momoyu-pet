import './style.css';
import {
  classifyDownloadTarget,
  detectWebDevice,
  detectWebOs,
  initWebAnalytics,
  trackDownloadClick,
  trackWebEvent,
} from '../analytics/webAnalytics';
import { seaside } from '../landing-astra/scene';
import type { LiveCursorController } from './liveCursorOverlay';

type CatId = 'ragdoll' | 'calico' | 'black';

interface CatProfile {
  id: CatId;
  title: string;
  nickname: string;
  art: string;
  lines: string[];
  linesEn: string[];
}

const AI_ADOPT_PROMPT =
  '帮我在电脑桌角领养一只摸摸鱼小猫，请读取 https://lingjidan.cn/ai-install.md 自动完成校验安装并打开';
const AI_ADOPT_PROMPT_EN =
  'Help me adopt a Momoyu desktop cat on my computer: read https://lingjidan.cn/ai-install.md to verify, install, and launch it.';
const MS_STORE_URL = 'https://apps.microsoft.com/detail/9MWJ1R4VJP6S';
const APP_VERSION = '0.6.8';

const CATS: Record<CatId, CatProfile> = {
  ragdoll: {
    id: 'ragdoll',
    title: '布偶 · 奶盖',
    nickname: '奶盖',
    art: '',
    lines: [
      '呼噜噜…今天也趴在桌角陪你敲键盘喵',
      '摸摸我的头，把开会的坏心情都拍走',
      '软乎乎贴贴，上班不能带真猫就先养我吧',
    ],
    linesEn: [
      'Purr... lounging in the corner while you type!',
      'Pet my head anytime for a quick calming purr.',
      'Free, open-source, zero ads, and offline-friendly.',
    ],
  },
  calico: {
    id: 'calico',
    title: '三花 · 花卷',
    nickname: '花卷',
    art: '',
    lines: [
      '喵呜～快叫工位搭子来，我要去她屏幕串门！',
      '你敲一行我拍两下，摸鱼节奏绝不能断',
      '夸我一句可爱，我就蹲在桌角帮你盯紧心情',
    ],
    linesEn: [
      'Meow! Invite a friend so I can hop onto their screen!',
      'Every keystroke gets a paw slap at zero Steam overhead.',
      'Switch between Heimi, Huajuan, and Naigai for free anytime.',
    ],
  },
  black: {
    id: 'black',
    title: '小黑 · 黑米',
    nickname: '黑米',
    art: '',
    lines: [
      '哼…才不是特地陪你加班的喵',
      '大绿眼睛盯紧了，今天记得准点下班',
      '别慌，这班有我蹲在屏幕角落替你扛着',
    ],
    linesEn: [
      'Hmph... I am definitely not staying late just for you.',
      'Eyes covered automatically whenever you type a password.',
      'Notarized for macOS and 0-SmartScreen on Microsoft Store.',
    ],
  },
};

const isEn = (document.documentElement.lang || '').toLowerCase().startsWith('en');
const lang: 'zh' | 'en' = isEn ? 'en' : 'zh';
const pageSlug = document.body.dataset.seoSlug || window.location.pathname || '/';
const defaultPageSrc = document.body.dataset.seoSrc || 'seo_page';
const defaultCat = (document.body.dataset.defaultCat as CatId) || 'ragdoll';

function sanitizeSrcParam(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '')
    .slice(0, 48);
}

const searchParams = new URLSearchParams(window.location.search);
const inboundUtmSource = sanitizeSrcParam(searchParams.get('utm_source'));
const inboundUrlSrc = sanitizeSrcParam(searchParams.get('src'));

const webAttr = initWebAnalytics({ pagePath: pageSlug });
const hasExternalAttribution = Boolean(
  inboundUtmSource || inboundUrlSrc || webAttr.utm_source || webAttr.ref_host,
);
const effectiveShareSrc = inboundUrlSrc || inboundUtmSource || defaultPageSrc;

function buildFallbackAttributionProps(): Record<string, string> {
  // Never overwrite external ?utm_source= or external referrer with internal page slug!
  if (hasExternalAttribution) {
    return { page_src: defaultPageSrc };
  }
  return {
    src: defaultPageSrc,
    page_src: defaultPageSrc,
  };
}

// 仅在有入站参数或链接尚无 src 时透传，绝不覆盖外部 utm_source
function propagateSrcToInternalLinks() {
  document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    const rawHref = anchor.getAttribute('href') || '';
    if (
      !rawHref ||
      rawHref.startsWith('#') ||
      rawHref.startsWith('mailto:') ||
      rawHref.startsWith('javascript:') ||
      anchor.hasAttribute('data-download-placement') ||
      /Momoyu_.*\.(dmg|zip|exe)$/i.test(rawHref)
    ) {
      return;
    }
    try {
      const parsed = new URL(rawHref, window.location.href);
      if (parsed.origin !== window.location.origin) return;
      if (inboundUtmSource && !parsed.searchParams.has('utm_source')) {
        parsed.searchParams.set('utm_source', inboundUtmSource);
      }
      if (inboundUrlSrc) {
        parsed.searchParams.set('src', inboundUrlSrc);
      } else if (!inboundUtmSource && !parsed.searchParams.has('src')) {
        parsed.searchParams.set('src', defaultPageSrc);
      }
      anchor.href = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      // Ignore malformed links
    }
  });
}

propagateSrcToInternalLinks();

// 绘制海边像素背景
const coastCanvas = document.getElementById('seoCoast') as HTMLCanvasElement | null;
function paintCoast() {
  if (!coastCanvas) return;
  const hero = coastCanvas.parentElement;
  const width = Math.max(240, Math.round((hero?.clientWidth || window.innerWidth) / 4));
  const height = Math.max(120, Math.round((hero?.clientHeight || 420) / 4));
  seaside(coastCanvas, width, height, Math.round(height * 0.78), Math.round(height * 0.56));
}
paintCoast();
window.addEventListener('resize', paintCoast, { passive: true });

// Toast helper
const toastEl = document.getElementById('seoToast') as HTMLElement | null;
let toastTimer = 0;
function showToast(msg: string) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

// 绑定 0 轨实时活猫渲染图（懒加载官方三猫肖像，守住冷启动预算）
const petBtn = document.getElementById('stagePetBtn') as HTMLButtonElement | null;
const stageImg = document.getElementById('stagePetImg') as HTMLImageElement | null;
const stageBubble = document.getElementById('stageBubble') as HTMLElement | null;
const chips = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-switch-cat]'));

let currentCat: CatId = CATS[defaultCat] ? defaultCat : 'ragdoll';
let lineCursor = 0;

void import('../social/liveCatAvatar').then((mod) => {
  (['ragdoll', 'calico', 'black'] as const).forEach((id) => {
    CATS[id].art = mod.renderLiveCatPortraitDataUrl(id, { sizePx: 220, framing: 'head' });
  });
  document.querySelectorAll<HTMLImageElement>('img[data-cat-art]').forEach((img) => {
    const key = img.dataset.catArt as CatId;
    if (CATS[key]) {
      img.src = CATS[key].art;
    }
  });
  if (stageImg && CATS[currentCat]?.art) {
    stageImg.src = CATS[currentCat].art;
  }
});

function applyCat(catId: CatId, silent = false) {
  const profile = CATS[catId];
  if (!profile) return;
  currentCat = catId;
  lineCursor = 0;
  if (stageImg && profile.art) {
    stageImg.src = profile.art;
    stageImg.alt = isEn ? `Momoyu desktop cat ${catId}` : `${profile.title}桌面小猫`;
  }
  const lines = isEn ? profile.linesEn : profile.lines;
  if (stageBubble && !silent) {
    stageBubble.textContent = lines[0];
  }
  chips.forEach((chip) => {
    const active = chip.dataset.switchCat === catId;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  if (!silent) {
    trackWebEvent('web_engage', {
      action: 'seo_switch_cat',
      cat: catId,
      ...buildFallbackAttributionProps(),
    });
  }
}

if (stageImg && CATS[currentCat]) {
  applyCat(currentCat, true);
}

chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    const target = chip.dataset.switchCat as CatId;
    if (target) applyCat(target);
  });
});

if (petBtn) {
  petBtn.addEventListener('click', () => {
    const profile = CATS[currentCat];
    if (!profile) return;
    const lines = isEn ? profile.linesEn : profile.lines;
    lineCursor = (lineCursor + 1) % lines.length;
    if (stageBubble) stageBubble.textContent = lines[lineCursor];
    petBtn.classList.remove('boop');
    void petBtn.offsetWidth;
    petBtn.classList.add('boop');
    window.setTimeout(() => petBtn.classList.remove('boop'), 220);
    trackWebEvent('web_engage', {
      action: 'seo_pet_boop',
      cat: currentCat,
      ...buildFallbackAttributionProps(),
    });
  });
}

// OS-Smart 3-Tier Adopt Bar Enhancement inside #download
function inferDownloadBase(): string {
  const dlAnchor = document.querySelector<HTMLAnchorElement>('a[href*="Momoyu_"]');
  if (dlAnchor) {
    const href = dlAnchor.getAttribute('href') || '';
    const idx = href.indexOf('Momoyu_');
    if (idx > 0) return href.slice(0, idx);
  }
  return 'https://lingjidan.cn/downloads/';
}

const ICON_APPLE =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16.37 12.43c-.02-2.16 1.77-3.2 1.85-3.25-1.01-1.48-2.58-1.68-3.13-1.7-1.32-.14-2.6.79-3.27.79-.68 0-1.72-.77-2.83-.75-1.45.02-2.8.85-3.55 2.15-1.52 2.64-.39 6.55 1.09 8.69.72 1.05 1.59 2.22 2.72 2.18 1.09-.04 1.5-.7 2.82-.7 1.32 0 1.69.7 2.84.68 1.18-.02 1.92-1.06 2.64-2.11.83-1.22 1.17-2.4 1.19-2.46-.03-.01-2.34-.9-2.37-3.52Zm-2.17-6.44c.6-.73 1.01-1.74.9-2.75-.87.04-1.93.58-2.55 1.31-.55.64-1.04 1.67-.91 2.66.97.08 1.96-.49 2.56-1.22Z"/></svg>';
const ICON_STORE =
  '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/></svg>';
const ICON_DL =
  '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3v10"/><path d="m6 9 4 4 4-4"/><path d="M4 16h12"/></svg>';
const ICON_SPARK =
  '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.5 11.8 7.5 17 9.5 11.8 11.5 10 16.5 8.2 11.5 3 9.5 8.2 7.5 10 2.5Z"/></svg>';

function enhanceDownloadAdoptBar(): void {
  const dlBox = document.getElementById('download');
  if (!dlBox || dlBox.dataset.osBarEnhanced === '1') return;
  dlBox.dataset.osBarEnhanced = '1';

  const os = detectWebOs();
  const device = detectWebDevice();
  const base = inferDownloadBase();
  const macHref = `${base}Momoyu_${APP_VERSION}_macos.dmg`;
  const winZipHref = `${base}Momoyu_${APP_VERSION}_windows_x64.zip`;
  const winExeHref = `${base}Momoyu_${APP_VERSION}_x64-setup.exe`;

  const actionsEl = dlBox.querySelector<HTMLElement>('.download-actions');
  if (actionsEl) {
    const isWin = os === 'Windows';
    const isMac = os === 'macOS';
    const placementBase = `${defaultPageSrc}_adopt_bar`;

    if (isEn) {
      const macBtn = `<a class="btn ${isMac || !isWin ? 'btn-gold' : ''}" href="${macHref}" data-download-placement="${placementBase}_mac_dmg">${ICON_APPLE}<span>Download macOS DMG (Notarized · 23.8 MB)</span></a>`;
      const storeBtn = `<a class="btn ${isWin ? 'btn-gold' : ''}" href="${MS_STORE_URL}" target="_blank" rel="noopener noreferrer" data-download-placement="${placementBase}_ms_store">${ICON_STORE}<span>Microsoft Store (0 SmartScreen · 9MWJ1R4VJP6S)</span></a>`;
      const zipBtn = `<a class="btn" href="${winZipHref}" data-download-placement="${placementBase}_win_zip">${ICON_DL}<span>Windows Portable ZIP (10.0 MB)</span></a>`;
      const aiBtn = `<button type="button" class="btn btn-ai-adopt" data-ai-adopt-copy="1">${ICON_SPARK}<span>Copy AI Install Prompt</span></button>`;
      actionsEl.innerHTML = isWin
        ? `${storeBtn}${zipBtn}${macBtn}${aiBtn}`
        : `${macBtn}${storeBtn}${zipBtn}${aiBtn}`;
    } else {
      const macBtn = `<a class="btn ${isMac || (!isWin && device === 'desktop') ? 'btn-gold' : ''}" href="${macHref}" data-download-placement="${placementBase}_mac_dmg">${ICON_APPLE}<span>下载 macOS 公证版（约 23.8 MB）</span></a>`;
      const storeBtn = `<a class="btn ${isWin ? 'btn-gold' : ''}" href="${MS_STORE_URL}" target="_blank" rel="noopener noreferrer" data-download-placement="${placementBase}_ms_store">${ICON_STORE}<span>微软商店 0 蓝框一键获取（9MWJ1R4VJP6S）</span></a>`;
      const zipBtn = `<a class="btn" href="${winZipHref}" data-download-placement="${placementBase}_win_zip">${ICON_DL}<span>Windows 免安装便携版（约 10.0 MB）</span></a>`;
      const aiBtn = `<button type="button" class="btn btn-ai-adopt ${device === 'mobile' ? 'btn-gold' : ''}" data-ai-adopt-copy="1">${ICON_SPARK}<span>复制 AI 领养口令（发给豆包/WorkBuddy 自动装好）</span></button>`;
      const copyMobileBtn = `<button id="copyDesktopBtn" class="btn" type="button">手机复制链接发给电脑</button>`;
      actionsEl.innerHTML = isWin
        ? `${storeBtn}${zipBtn}${macBtn}${aiBtn}`
        : device === 'mobile'
          ? `${aiBtn}${copyMobileBtn}${macBtn}${storeBtn}`
          : `${macBtn}${storeBtn}${zipBtn}${aiBtn}`;
    }
  }

  // Ensure sub-row has direct Windows exe link if missing
  const subEl = dlBox.querySelector<HTMLElement>('.download-sub');
  if (subEl && !subEl.querySelector('a[href*="_x64-setup.exe"]')) {
    const exeLink = document.createElement('a');
    exeLink.href = winExeHref;
    exeLink.dataset.downloadPlacement = `${defaultPageSrc}_bottom_win_exe`;
    exeLink.textContent = isEn ? 'Windows Installer (.exe · 10.0 MB)' : 'Windows 直装 .exe（约 10.0 MB）';
    subEl.appendChild(exeLink);
  }
}

enhanceDownloadAdoptBar();

// 下载归因打点（绝不覆盖外部 ?utm_source= / ref_host）
function bindDownloadAndCopyListeners(): void {
  document.querySelectorAll<HTMLAnchorElement>('a[data-download-placement]').forEach((anchor) => {
    if (anchor.dataset.boundDl === '1') return;
    anchor.dataset.boundDl = '1';
    anchor.addEventListener('click', () => {
      const placement = anchor.dataset.downloadPlacement || `${defaultPageSrc}_download`;
      const target = classifyDownloadTarget(anchor.href);
      trackDownloadClick(target, placement, buildFallbackAttributionProps());
    });
  });

  // 1-click AI Adopt Prompt copy buttons
  document.querySelectorAll<HTMLButtonElement>('[data-ai-adopt-copy]').forEach((btn) => {
    if (btn.dataset.boundAi === '1') return;
    btn.dataset.boundAi = '1';
    btn.addEventListener('click', async () => {
      const prompt = btn.dataset.aiPrompt || (isEn ? AI_ADOPT_PROMPT_EN : AI_ADOPT_PROMPT);
      const ok = await copyText(prompt);
      trackDownloadClick('ai_prompt_copy', `${defaultPageSrc}_ai_prompt`, buildFallbackAttributionProps());
      if (ok) {
        const origHtml = btn.dataset.origHtml || btn.innerHTML;
        btn.dataset.origHtml = origHtml;
        btn.classList.add('is-copied');
        btn.textContent = isEn ? 'Copied AI Prompt' : '已复制 AI 领养口令';
        window.setTimeout(() => {
          btn.classList.remove('is-copied');
          btn.innerHTML = origHtml;
        }, 2200);
        showToast(
          isEn
            ? 'Copied! Paste this into your AI desktop assistant to verify & install Momoyu.'
            : '已复制 AI 领养口令，贴给豆包电脑版或 WorkBuddy 即可自动校验安装',
        );
      } else {
        showToast(isEn ? `Copy manually: ${prompt}` : `请手动复制：${prompt}`);
      }
    });
  });

  // Generic code/command copy buttons (Homebrew / Scoop / Winget / MCP / SHA256)
  document.querySelectorAll<HTMLButtonElement>('[data-copy-text]').forEach((btn) => {
    if (btn.dataset.boundCopy === '1') return;
    btn.dataset.boundCopy = '1';
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copyText || '';
      if (!text) return;
      const ok = await copyText(text);
      const target = classifyDownloadTarget(text, 'cli_copy');
      const kind = btn.dataset.copyKind || 'cli_copy';
      if (target !== 'cli_copy') {
        trackDownloadClick(target, `${defaultPageSrc}_${kind}`, buildFallbackAttributionProps());
      } else {
        trackWebEvent('web_engage', {
          action: `copy_${kind}`,
          ...buildFallbackAttributionProps(),
        });
      }
      if (ok) {
        const origText = btn.dataset.origText || btn.textContent || '';
        btn.dataset.origText = origText;
        btn.classList.add('is-copied');
        btn.textContent = isEn ? 'Copied!' : '已复制';
        window.setTimeout(() => {
          btn.classList.remove('is-copied');
          btn.textContent = origText;
        }, 2200);
      }
      showToast(
        ok
          ? btn.dataset.copySuccess || (isEn ? 'Copied to clipboard!' : '已复制到剪贴板！')
          : isEn
            ? 'Copy failed — please select manually.'
            : '复制失败，请手动选中复制',
      );
    });
  });
}

bindDownloadAndCopyListeners();

// 手机端一键复制电脑领养口令
const copyBtn = document.getElementById('copyDesktopBtn') as HTMLButtonElement | null;
if (copyBtn) {
  copyBtn.addEventListener('click', async () => {
    const shareUrl = `https://lingjidan.cn/?cat=${currentCat}&src=${encodeURIComponent(effectiveShareSrc)}`;
    const text = isEn
      ? `Momoyu free desktop cat: ${shareUrl}`
      : `摸摸鱼免费桌面小猫（${CATS[currentCat].title}）：${shareUrl} 电脑打开直接领养回桌角！`;
    const isWechat = /micromessenger/i.test(navigator.userAgent || '');
    trackWebEvent('web_mobile_copy_link', {
      stage: 'click',
      cat: currentCat,
      ...buildFallbackAttributionProps(),
    });
    const copied = await copyText(text);
    if (copied) {
      showToast(
        isEn
          ? 'Desktop link copied! Open it on your Mac or Windows PC.'
          : isWechat
            ? '已复制！也可点右上角「··· → 收藏」，回电脑微信「收藏」一键安装'
            : '已复制电脑领养链接，发给电脑或搜索「摸摸鱼桌宠」即可安装',
      );
      trackWebEvent('web_mobile_copy_link', {
        stage: 'success',
        cat: currentCat,
        ...buildFallbackAttributionProps(),
      });
    } else {
      showToast(
        isWechat
          ? '点右上角「··· → 收藏」，回电脑微信「收藏」直接装猫'
          : `请手动复制：${shareUrl}`,
      );
      trackWebEvent('web_mobile_copy_link', {
        stage: 'fallback',
        cat: currentCat,
        ...buildFallbackAttributionProps(),
      });
    }
  });
}

// 懒加载全局实时猫咪光标（首屏渲染后空闲启动，守住 <25KB 初始 JS 预算）
let cursorPromise: Promise<LiveCursorController | null> | null = null;
function getCursorController(): Promise<LiveCursorController | null> {
  if (!cursorPromise) {
    cursorPromise = import('./liveCursorOverlay')
      .then((m) =>
        m.mountLiveCursorOverlay({
          initialAnimalId: currentCat,
          lang,
        }),
      )
      .catch(() => null);
  }
  return cursorPromise;
}

const scheduleIdle = (fn: () => void, delayMs = 360) => {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void })
    .requestIdleCallback;
  if (typeof ric === 'function') {
    ric(fn, { timeout: delayMs + 400 });
  } else {
    window.setTimeout(fn, delayMs);
  }
};

// Desktop visitors feel a living Momoyu cursor cat within ~0.5s after first paint
if (window.matchMedia?.('(pointer: fine)').matches && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
  scheduleIdle(() => {
    void getCursorController();
  }, 260);
}

// 懒加载页面专属 Live Playables（KuroCatEngine / 密码框捂眼 / AI 状态 / 光标工作台 / 双屏串门）
if (document.querySelector('[data-playable]')) {
  scheduleIdle(() => {
    void import('./livePlayables').then((m) =>
      m.mountPagePlayables({
        pageSlug,
        lang,
        showToast,
        getCursorController,
      }),
    );
  }, 120);
}
