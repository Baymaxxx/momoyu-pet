import { KuroCatEngine, DEFAULT_AGILITY_TUNING } from './catEngine';
import { DEFAULT_BUILTIN_CATS } from './catSkins';
import { catAudio } from './audio';
import { GuestCatStage } from './social/guestCatStage';
import {
  ATELIER_PROP_ART,
  ATELIER_STAMP_ART,
  ATELIER_TOOL_ART,
  renderCatPortraitSvg,
} from './social/catIcons';
import { LiveCatAvatarScope, renderLiveCatPortraitDataUrl } from './social/liveCatAvatar';
import postcardKyotoUrl from './assets/atelier/postcards/kyoto-bamboo.webp';
import postcardWukangUrl from './assets/atelier/postcards/shanghai-wukang.webp';
import postcardErhaiUrl from './assets/atelier/postcards/dali-erhai.webp';
import postcardKamakuraUrl from './assets/atelier/postcards/kamakura-tram.webp';
import postcardAltayUrl from './assets/atelier/postcards/altay-cabin.webp';
import { playWarmAtelierSound } from './social/progression';

const canvas = document.getElementById('pet-canvas') as HTMLCanvasElement;
const guestCanvas = document.getElementById('guest-cat-canvas') as HTMLCanvasElement;
const stage = document.getElementById('web-pet-stage') as HTMLDivElement;
const bubble = document.getElementById('friend-interaction-bubble') as HTMLDivElement;
const bubbleIcon = document.getElementById('friend-bubble-icon') as HTMLSpanElement;
const bubbleText = document.getElementById('friend-bubble-text') as HTMLSpanElement;

// Optional Microsoft Store Product ID (12-char ID, e.g. '9N...').
// Once filled in after Store certification, Windows primary CTA automatically upgrades to 1-click Store install (0 yellow shield, 0 blue box).
const MICROSOFT_STORE_PRODUCT_ID: string | null = null;

// Render watercolor brand mark + postcard gallery + stamp teaser strip
(function renderAtelierShowcase() {
  const brandImg = document.getElementById('brand-cat-img') as HTMLImageElement | null;
  if (brandImg) brandImg.src = renderLiveCatPortraitDataUrl('ragdoll', { sizePx: 128, framing: 'head' });

  const pcStrip = document.getElementById('landing-postcard-strip');
  if (pcStrip) {
    const cards = [
      { img: postcardKyotoUrl, city: '岚山竹径', sub: '青竹书签 · 竹林茶寮歇脚' },
      { img: postcardWukangUrl, city: '梧桐街角', sub: '肉桂邮票 · 暖阳咖啡馆' },
      { img: postcardErhaiUrl, city: '洱海风岸', sub: '海风贝壳 · 看云发呆' },
      { img: postcardKamakuraUrl, city: '海街电车站', sub: '叮当车票 · 胶片抓拍' },
      { img: postcardAltayUrl, city: '阿勒泰木屋', sub: '松果徽章 · 壁炉烤鱼干' },
    ];
    pcStrip.innerHTML = cards
      .map(
        (c) => `
      <article class="pc-tile">
        <img src="${c.img}" alt="${c.city}" loading="lazy" draggable="false" />
        <div class="pc-tile-meta">
          <strong>${c.city}</strong>
          <span>${c.sub}</span>
        </div>
      </article>`,
      )
      .join('');
  }

  const stampStrip = document.getElementById('landing-stamp-strip');
  if (stampStrip) {
    const icons = [
      { src: ATELIER_TOOL_ART.backpack, alt: '旅行小背包' },
      { src: ATELIER_PROP_ART.envelope, alt: '红腊印明信片信封' },
      { src: ATELIER_STAMP_ART.headphones, alt: '工位降噪耳机' },
      { src: ATELIER_STAMP_ART.kb_matcha, alt: '抹茶拿铁键盘' },
      { src: ATELIER_STAMP_ART.move_coffee, alt: '递冰美式续命' },
      { src: ATELIER_STAMP_ART.gold_stamp, alt: '终身摸鱼合伙人金章' },
    ];
    stampStrip.innerHTML = icons
      .map((ic) => `<img src="${ic.src}" alt="${ic.alt}" title="${ic.alt}" draggable="false" />`)
      .join('');
  }
})();

// Smart OS highlight + Mobile handoff card + Store 1-click readiness
(function setupPlatformCta() {
  const ua = navigator.userAgent || '';
  const isMobile = /iPhone|iPad|Android|Mobile/i.test(ua);
  const mobileCard = document.getElementById('mobile-handoff');
  const macBtn = document.getElementById('btn-dl-mac') as HTMLAnchorElement | null;
  const winBtn = document.getElementById('btn-dl-win') as HTMLAnchorElement | null;
  const winChannelNote = document.getElementById('win-channel-note');
  const osHint = document.getElementById('os-hint');
  const drawer = document.getElementById('install-drawer');
  const drawerTitle = document.getElementById('install-drawer-title');
  const stepsMac = document.getElementById('install-steps-mac');
  const stepsWin = document.getElementById('install-steps-win');

  if (MICROSOFT_STORE_PRODUCT_ID && winBtn) {
    winBtn.href = `https://apps.microsoft.com/detail/${MICROSOFT_STORE_PRODUCT_ID}?mode=mini`;
    winBtn.removeAttribute('download');
    winBtn.target = '_blank';
    winBtn.rel = 'noreferrer';
    winBtn.textContent = '微软商店一键安装（0 拦截）';
    if (winChannelNote) {
      winChannelNote.textContent = '微软官方数字签名 · 0 拦截一键直装 · 自动静默更新';
    }
  }

  const showStepsFor = (os: 'mac' | 'win') => {
    drawer?.classList.remove('hidden');
    if (os === 'win') {
      stepsWin?.classList.remove('hidden');
      stepsMac?.classList.add('hidden');
      if (drawerTitle) {
        drawerTitle.textContent = MICROSOFT_STORE_PRODUCT_ID
          ? '正在唤起微软商店 · 点「获取」一步装好'
          : 'Windows 安装包已开始高速下载 · 30 秒极简上手';
      }
    } else {
      stepsMac?.classList.remove('hidden');
      stepsWin?.classList.add('hidden');
      if (drawerTitle) drawerTitle.textContent = 'macOS 安装包已开始高速下载 · 30 秒极简上手';
    }
  };

  if (isMobile && mobileCard) {
    mobileCard.classList.remove('hidden');
  } else if (/Win/i.test(ua)) {
    winBtn?.classList.add('btn-primary');
    macBtn?.classList.remove('btn-primary');
    if (osHint) {
      osHint.textContent = MICROSOFT_STORE_PRODUCT_ID
        ? '已为你优先推荐微软商店一键安装（微软官方签名 · 0 黄盾 0 蓝框 · 无需注册）'
        : '已为你优先推荐 Windows 高速直连版（约 4.5 MB 半秒下完 · 免管理员权限 · 装一次支持热更新）';
    }
  } else if (/Mac/i.test(ua)) {
    if (osHint) osHint.textContent = '已为你优先推荐 macOS 高速直连版（约 8.3 MB · 装一次支持热更新 · 无需注册）';
  }

  macBtn?.addEventListener('click', () => showStepsFor('mac'));
  winBtn?.addEventListener('click', () => showStepsFor('win'));
  document.getElementById('btn-close-install')?.addEventListener('click', () => {
    drawer?.classList.add('hidden');
  });

  document.getElementById('btn-copy-site-url')?.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const url = window.location.origin.includes('lingjidan.cn') ? 'https://lingjidan.cn/' : window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      btn.textContent = '已复制网址！粘贴发给电脑微信即可下载 ✓';
    } catch {
      btn.textContent = `请复制：${url}`;
    }
  });
})();

const engine = new KuroCatEngine(canvas, { embedded: false });
engine.setAgilityTuning({ ...DEFAULT_AGILITY_TUNING });
engine.setKeyboardConfig('65', 'cat', true);
engine.showKeyBubbles = true;
engine.setCatAppearance('ragdoll', DEFAULT_BUILTIN_CATS.find((c) => c.id === 'ragdoll') ?? null);
engine.setRenderScale(1.0);
engine.start();

function applyBreed(breedId: string): void {
  const found = DEFAULT_BUILTIN_CATS.find((c) => c.id === breedId) ?? null;
  engine.setCatAppearance(breedId, found);
}

let bubbleTimer: number | null = null;
function showBubble(breed: string, text: string): void {
  bubbleIcon.innerHTML = renderCatPortraitSvg(breed, 20, 'none');
  const scope = new LiveCatAvatarScope();
  scope.hydrate(bubbleIcon, () => ({ interactive: false, framing: 'head' }));
  bubbleText.textContent = text;
  bubble.classList.remove('hidden');
  if (bubbleTimer !== null) window.clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => bubble.classList.add('hidden'), 4800);
}

const guestStage = new GuestCatStage(guestCanvas, {
  onKeySlap: (vk) => {
    try {
      catAudio.playKeyDown(vk, 0);
    } catch {}
    engine.onKeyDown(vk, false, false, true);
    window.setTimeout(() => engine.onKeyUp(vk), 85);
  },
  onHostReaction: (reaction) => {
    if (reaction === 'cross') engine.triggerCrossDemo();
    else if (reaction === 'curious') engine.triggerCuriousDemo(3000);
    else if (reaction === 'chin') engine.triggerChinScratchDemo(2600);
    else engine.triggerHappyDemo(2600);
  },
});

let treatOn = false;
function mapCodeToVk(e: KeyboardEvent): number {
  if (e.code === 'Space') return 0x20;
  if (e.code === 'Enter') return 0x0d;
  if (e.code === 'Backspace') return 0x08;
  const ch = e.key.toUpperCase();
  if (ch.length === 1 && ((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9'))) {
    return ch.charCodeAt(0);
  }
  return e.keyCode || 0;
}

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  const vk = mapCodeToVk(e);
  if (!vk) return;
  if (!e.repeat) {
    try {
      catAudio.playKeyDown(vk, 0);
    } catch {}
  }
  engine.onKeyDown(vk, e.repeat, false);
});

window.addEventListener('keyup', (e) => {
  const vk = mapCodeToVk(e);
  if (!vk) return;
  try {
    catAudio.playKeyUp(vk, 0);
  } catch {}
  engine.onKeyUp(vk);
});

window.addEventListener('pointermove', (e) => {
  const nx = e.clientX / Math.max(1, window.innerWidth);
  const ny = e.clientY / Math.max(1, window.innerHeight);
  engine.onGlobalMouseMove(nx, ny);
  guestStage.onPointerClientMove(e.clientX, e.clientY);
  const rect = canvas.getBoundingClientRect();
  if (rect.width > 4 && rect.height > 4) {
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const inside = relX >= 0 && relX <= 1 && relY >= 0 && relY <= 1;
    engine.onWindowCursor(relX, relY, inside && engine.hitTestCatZoneAtClientPoint(e.clientX, e.clientY) !== null);
    if (treatOn) engine.setTreatPointer(e.clientX, e.clientY, (e.buttons & 1) === 1);
  }
});

stage.addEventListener('pointerdown', (e) => {
  const hitGuest = guestStage.tryHandleClientClick(e.clientX, e.clientY);
  if (hitGuest.hit) {
    playWarmAtelierSound('boop');
    showBubble('calico', '命中！你直接一爪把来访捣蛋的搭子猫拍飞反击啦！');
    return;
  }
  if (treatOn) {
    engine.setTreatPointer(e.clientX, e.clientY, true);
    return;
  }
  engine.onCatTapAtClientPoint(e.clientX, e.clientY);
  playWarmAtelierSound('bell');
});

window.addEventListener('pointerup', (e) => {
  if (treatOn) engine.setTreatPointer(e.clientX, e.clientY, false);
});

// Breed switcher
document.querySelectorAll<HTMLButtonElement>('#breed-bar [data-breed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.breed || 'ragdoll';
    applyBreed(id);
    playWarmAtelierSound('bell');
    document.querySelectorAll('#breed-bar [data-breed]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

let visitIdx = 0;
const visits = [
  { kind: 'mischief', sender: '工位搭子', breed: 'calico', text: '三花猫钻上来抢拍键盘！直接用鼠标点它脑袋拍飞' },
  { kind: 'offer', sender: '工位搭子', breed: 'orange-tabby', text: '大橘猫叼来小鱼干贴贴投喂！点它蹭蹭回礼' },
  { kind: 'peek', sender: '工位搭子', breed: 'black', text: '小黑猫从屏边探头偷瞄你！点它当场抓包' },
];

document.getElementById('btn-demo-visit')?.addEventListener('click', () => {
  const v = visits[visitIdx % visits.length];
  visitIdx += 1;
  playWarmAtelierSound('bell');
  guestStage.enqueueVisit({ kind: v.kind, sender: v.sender, breed: v.breed, direction: 'incoming' });
  showBubble(v.breed, v.text);
});

const kbModes: Array<'white' | 'dark' | 'matcha'> = ['white', 'dark', 'matcha'];
let kbIdx = 0;
document.getElementById('btn-demo-kb')?.addEventListener('click', (ev) => {
  kbIdx = (kbIdx + 1) % kbModes.length;
  const m = kbModes[kbIdx];
  engine.setKeyboardConfig('65', 'cat', m !== 'dark');
  engine.setMechanical65Theme(m);
  const label = m === 'dark' ? '深空胡桃黑 65' : m === 'matcha' ? '抹茶拿铁 65' : '奶油白 65';
  (ev.currentTarget as HTMLButtonElement).textContent = `键盘：${label}`;
  showBubble('ragdoll', `已切换为「${label}」机械键盘！`);
});

let glassesOn = false;
document.getElementById('btn-demo-glasses')?.addEventListener('click', (ev) => {
  glassesOn = !glassesOn;
  engine.setSunglassesVisible(glassesOn);
  playWarmAtelierSound('boop');
  (ev.currentTarget as HTMLButtonElement).textContent = glassesOn ? '摘下小墨镜' : '试戴小墨镜';
});

document.getElementById('btn-demo-treat')?.addEventListener('click', () => {
  treatOn = !treatOn;
  if (treatOn) {
    engine.startTreatMode('tuna');
    engine.setTreatAutoDemo(true);
    showBubble('ragdoll', '已投喂金枪鱼小鱼干猫条，看它抱着吃！');
  } else {
    engine.stopTreatMode();
  }
});
