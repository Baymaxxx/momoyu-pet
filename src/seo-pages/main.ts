import './style.css';
import {
  classifyDownloadTarget,
  initWebAnalytics,
  trackDownloadClick,
  trackWebEvent,
} from '../analytics/webAnalytics';
import { seaside } from '../landing-astra/scene';

type CatId = 'ragdoll' | 'calico' | 'black';

interface CatProfile {
  id: CatId;
  title: string;
  nickname: string;
  art: string;
  lines: string[];
}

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
  },
};

const pageSlug = document.body.dataset.seoSlug || '/';
const pageSrc = document.body.dataset.seoSrc || 'seo_page';
const defaultCat = (document.body.dataset.defaultCat as CatId) || 'ragdoll';

initWebAnalytics({ pagePath: pageSlug });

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

// 绑定 0 轨实时活猫渲染图（懒加载活猫引擎，严格守住落地页冷启动预算）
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

// 舞台互动：点击猫头轻弹跳 + 切换猫语
const petBtn = document.getElementById('stagePetBtn') as HTMLButtonElement | null;
const stageImg = document.getElementById('stagePetImg') as HTMLImageElement | null;
const stageBubble = document.getElementById('stageBubble') as HTMLElement | null;
const chips = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-switch-cat]'));

let currentCat: CatId = CATS[defaultCat] ? defaultCat : 'ragdoll';
let lineCursor = 0;

function applyCat(catId: CatId, silent = false) {
  const profile = CATS[catId];
  if (!profile) return;
  currentCat = catId;
  lineCursor = 0;
  if (stageImg) {
    stageImg.src = profile.art;
    stageImg.alt = `${profile.title}桌面小猫`;
  }
  if (stageBubble) {
    stageBubble.textContent = profile.lines[0];
  }
  chips.forEach((chip) => {
    const active = chip.dataset.switchCat === catId;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  if (!silent) {
    trackWebEvent('web_engage', { action: 'seo_switch_cat', cat: catId, src: pageSrc });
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
    lineCursor = (lineCursor + 1) % profile.lines.length;
    if (stageBubble) stageBubble.textContent = profile.lines[lineCursor];
    petBtn.classList.remove('boop');
    void petBtn.offsetWidth;
    petBtn.classList.add('boop');
    window.setTimeout(() => petBtn.classList.remove('boop'), 220);
    trackWebEvent('web_engage', { action: 'seo_pet_boop', cat: currentCat, src: pageSrc });
  });
}

// 下载归因打点（强制附带当前 SEO 落地页专属 src）
document.querySelectorAll<HTMLAnchorElement>('a[data-download-placement]').forEach((anchor) => {
  anchor.addEventListener('click', () => {
    const placement = anchor.dataset.downloadPlacement || 'seo_download';
    const target = classifyDownloadTarget(anchor.href);
    trackDownloadClick(target, placement, {
      src: pageSrc,
      utm_source: pageSrc,
    });
  });
});

// 手机端一键复制电脑领养口令
const toastEl = document.getElementById('seoToast') as HTMLElement | null;
let toastTimer = 0;
function showToast(msg: string) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2400);
}

const copyBtn = document.getElementById('copyDesktopBtn') as HTMLButtonElement | null;
if (copyBtn) {
  copyBtn.addEventListener('click', async () => {
    const shareUrl = `https://momoyu.dianmm.site/?cat=${currentCat}&src=${pageSrc}`;
    const text = `摸摸鱼免费桌面小猫（${CATS[currentCat].title}）：${shareUrl} 电脑打开直接领养回桌角！`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制电脑领养链接，发给微信「文件传输助手」即可安装');
    } catch {
      showToast(`请手动复制：${shareUrl}`);
    }
    trackWebEvent('web_mobile_copy_link', { src: pageSrc, cat: currentCat });
  });
}
