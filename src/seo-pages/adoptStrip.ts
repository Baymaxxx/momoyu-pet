import {
  classifyDownloadTarget,
  detectWebDevice,
  detectWebOs,
  trackDownloadClick,
} from '../analytics/webAnalytics';

const AI_ADOPT_PROMPT =
  '帮我在电脑桌角领养一只摸摸鱼小猫，请读取 https://lingjidan.cn/ai-install.md 自动完成校验安装并打开';
const MS_STORE_URL = 'https://apps.microsoft.com/detail/9MWJ1R4VJP6S';
const APP_VERSION = '0.6.8';

const STYLE_ID = 'mm-adopt-strip-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.mm-adopt-strip{
  width:min(94%, 920px);
  margin:14px auto 12px;
  padding:14px 16px;
  background:#fffdf7;
  border:2px solid #27201b;
  border-radius:18px;
  box-shadow:0 4px 0 #27201b;
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:space-between;
  gap:12px 16px;
  color:#27201b;
  font-family:'PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,-apple-system,sans-serif;
}
.mm-adopt-strip--compact{
  width:min(94%, 1060px);
  margin:10px auto 6px;
  padding:11px 14px;
}
.mm-adopt-copy{
  display:flex;
  flex-direction:column;
  gap:3px;
  min-width:0;
  flex:1 1 240px;
}
.mm-adopt-eyebrow{
  display:inline-flex;
  align-items:center;
  gap:6px;
  font-size:11.5px;
  font-weight:800;
  color:#b84214;
}
.mm-adopt-title{
  margin:0;
  font-size:15px;
  line-height:1.35;
  font-weight:900;
  color:#27201b;
}
.mm-adopt-sub{
  margin:0;
  font-size:12.5px;
  line-height:1.45;
  color:#594b40;
}
.mm-adopt-actions{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:8px;
}
.mm-adopt-btn{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:6px;
  min-height:44px;
  padding:0 14px;
  border-radius:12px;
  border:2px solid #27201b;
  background:#fff8e7;
  color:#27201b;
  font-size:13px;
  font-weight:800;
  text-decoration:none;
  cursor:pointer;
  box-shadow:0 2px 0 #27201b;
  transition:transform .12s ease, box-shadow .12s ease;
  white-space:nowrap;
}
.mm-adopt-btn:hover{
  transform:translateY(-1px);
  box-shadow:0 3px 0 #27201b;
}
.mm-adopt-btn.is-primary{
  background:#ffd447;
  color:#1f2328;
}
.mm-adopt-btn.is-secondary{
  background:#fffdf7;
}
.mm-adopt-btn svg{
  flex:none;
}
.mm-adopt-feedback{
  font-size:12px;
  font-weight:800;
  color:#14532d;
  width:100%;
  margin:0;
}
@media (max-width: 640px){
  .mm-adopt-strip{
    width:calc(100% - 24px);
    padding:12px 13px;
    border-radius:16px;
  }
  .mm-adopt-actions{
    width:100%;
  }
  .mm-adopt-btn{
    flex:1 1 100%;
    white-space:normal;
    text-align:center;
    padding:8px 12px;
  }
}
`;
  document.head.appendChild(style);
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

const ICON_DOWNLOAD =
  '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3v10"/><path d="m6 9 4 4 4-4"/><path d="M4 16h12"/></svg>';
const ICON_STORE =
  '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/></svg>';
const ICON_SPARK =
  '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.5 11.8 7.5 17 9.5 11.8 11.5 10 16.5 8.2 11.5 3 9.5 8.2 7.5 10 2.5Z"/></svg>';

function mountAdoptStrip(el: HTMLElement): void {
  ensureStyles();
  const pageTag = el.dataset.adoptStrip || 'subpage';
  const baseRaw = el.dataset.downloadBase || 'https://lingjidan.cn/downloads/';
  const base = baseRaw.endsWith('/') ? baseRaw : `${baseRaw}/`;
  const macHref = `${base}Momoyu_${APP_VERSION}_macos.dmg`;
  const winZipHref = `${base}Momoyu_${APP_VERSION}_windows_x64.zip`;

  const os = detectWebOs();
  const device = detectWebDevice();
  const isMac = os === 'macOS';
  const isWin = os === 'Windows';
  const isMobile = device === 'mobile';

  const eyebrow = isMac
    ? 'macOS 免费开源 · Apple 官方公证 0 拦截'
    : isWin
      ? 'Windows 10/11 · 微软商店 0 蓝框直装'
      : 'Mac & Windows 免费开源桌宠 · 0 广告';

  const title =
    pageTag === 'play'
      ? '把同款黑米、花卷、奶盖领回电脑桌角'
      : '领完猫证，顺手把活猫请回电脑桌角';

  const sub = isMac
    ? 'Universal DMG 约 23.8 MB，陪敲键盘摸头呼噜、支持跨屏串门。'
    : isWin
      ? '微软商店 0 蓝框一键获取，也提供约 10.0 MB 免安装便携包。'
      : '支持 Apple 公证 Mac 版与微软商店 0 蓝框 Windows 版，回电脑直接装好。';

  let buttonsHtml = '';
  if (isMac) {
    buttonsHtml = `
      <a class="mm-adopt-btn is-primary" href="${macHref}" data-strip-dl="mac_dmg">${ICON_DOWNLOAD}<span>下载 macOS 公证版（约 23.8 MB）</span></a>
      <button type="button" class="mm-adopt-btn is-secondary" data-strip-ai="1">${ICON_SPARK}<span>复制 AI 领养口令</span></button>
    `;
  } else if (isWin) {
    buttonsHtml = `
      <a class="mm-adopt-btn is-primary" href="${MS_STORE_URL}" target="_blank" rel="noopener noreferrer" data-strip-dl="ms_store">${ICON_STORE}<span>微软商店 0 蓝框一键获取</span></a>
      <a class="mm-adopt-btn is-secondary" href="${winZipHref}" data-strip-dl="win_zip">${ICON_DOWNLOAD}<span>Windows 便携版（约 10.0 MB）</span></a>
      <button type="button" class="mm-adopt-btn is-secondary" data-strip-ai="1">${ICON_SPARK}<span>复制 AI 领养口令</span></button>
    `;
  } else if (isMobile) {
    buttonsHtml = `
      <button type="button" class="mm-adopt-btn is-primary" data-strip-ai="1">${ICON_SPARK}<span>复制 AI 领养口令（发给豆包/WorkBuddy）</span></button>
      <a class="mm-adopt-btn is-secondary" href="../?src=adopt_strip_${pageTag}">${ICON_DOWNLOAD}<span>查看电脑版下载</span></a>
    `;
  } else {
    buttonsHtml = `
      <a class="mm-adopt-btn is-primary" href="${macHref}" data-strip-dl="mac_dmg">${ICON_DOWNLOAD}<span>macOS 版（约 23.8 MB）</span></a>
      <a class="mm-adopt-btn is-secondary" href="${MS_STORE_URL}" target="_blank" rel="noopener noreferrer" data-strip-dl="ms_store">${ICON_STORE}<span>微软商店 0 蓝框</span></a>
      <button type="button" class="mm-adopt-btn is-secondary" data-strip-ai="1">${ICON_SPARK}<span>复制 AI 领养口令</span></button>
    `;
  }

  el.innerHTML = `
    <div class="mm-adopt-copy">
      <span class="mm-adopt-eyebrow">${eyebrow}</span>
      <p class="mm-adopt-title">${title}</p>
      <p class="mm-adopt-sub">${sub}</p>
    </div>
    <div class="mm-adopt-actions">${buttonsHtml}</div>
    <p class="mm-adopt-feedback" role="status" aria-live="polite" hidden></p>
  `;

  const feedback = el.querySelector<HTMLElement>('.mm-adopt-feedback');

  el.querySelectorAll<HTMLAnchorElement>('a[data-strip-dl]').forEach((a) => {
    a.addEventListener('click', () => {
      const target = classifyDownloadTarget(a.href);
      trackDownloadClick(target, `adopt_strip_${pageTag}`);
    });
  });

  const aiBtn = el.querySelector<HTMLButtonElement>('button[data-strip-ai]');
  aiBtn?.addEventListener('click', async () => {
    const ok = await copyText(AI_ADOPT_PROMPT);
    trackDownloadClick('ai_prompt_copy', `adopt_strip_${pageTag}`);
    if (feedback) {
      feedback.hidden = false;
      feedback.textContent = ok
        ? '已复制 AI 领养口令，贴给豆包电脑版或 WorkBuddy 即可自动校验安装'
        : `请手动复制口令：${AI_ADOPT_PROMPT}`;
      window.setTimeout(() => {
        if (feedback) feedback.hidden = true;
      }, 3600);
    }
  });
}

document.querySelectorAll<HTMLElement>('[data-adopt-strip]').forEach(mountAdoptStrip);
