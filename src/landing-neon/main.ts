import '../ui/portrait.css';
import './styles.css';
import { KuroCatEngine, DEFAULT_AGILITY_TUNING } from '../catEngine';
import { DEFAULT_BUILTIN_CATS } from '../catSkins';
import { catAudio } from '../audio';
import { GuestCatStage } from '../social/guestCatStage';
import {
  ATELIER_PROP_ART,
  ATELIER_STAMP_ART,
  ATELIER_TOOL_ART,
  renderCatPortraitSvg,
} from '../social/catIcons';
import { LiveCatAvatarScope, renderLiveCatPortraitDataUrl } from '../social/liveCatAvatar';
import { playWarmAtelierSound } from '../social/progression';
import postcardKyotoUrl from '../assets/atelier/postcards/kyoto-bamboo.webp';
import postcardWukangUrl from '../assets/atelier/postcards/shanghai-wukang.webp';
import postcardErhaiUrl from '../assets/atelier/postcards/dali-erhai.webp';
import postcardKamakuraUrl from '../assets/atelier/postcards/kamakura-tram.webp';
import postcardAltayUrl from '../assets/atelier/postcards/altay-cabin.webp';
import {
  evaluateSprintRank,
  NEON_BREED_META,
  renderNeonShareCardPng,
  type NeonBreedId,
  type ShareCardStyle,
} from './shareCard';

const SITE_CANONICAL_URL = 'https://momoyu.dianmm.site/';

const POSTCARD_STORIES = [
  {
    id: 'kyoto',
    img: postcardKyotoUrl,
    city: '岚山竹径',
    souvenir: '青竹书签',
    note: '小猫在竹林茶寮歇了半小时脚，替你喝了半碗抹茶，带回一片带着露水的青竹书签。',
  },
  {
    id: 'wukang',
    img: postcardWukangUrl,
    city: '梧桐街角',
    souvenir: '肉桂邮票',
    note: '午后阳光洒在法桐叶影里，小猫蹲在咖啡馆门口晒了二十分钟太阳，顺手盖了枚肉桂邮票。',
  },
  {
    id: 'erhai',
    img: postcardErhaiUrl,
    city: '洱海风岸',
    souvenir: '海风贝壳',
    note: '它坐在湖边吹风发呆，把工位里攒了一周的 KPI 焦虑全吹进了云层里。',
  },
  {
    id: 'kamakura',
    img: postcardKamakuraUrl,
    city: '海街电车站',
    souvenir: '叮当车票',
    note: '绿色电车叮当驶过海平线时，小猫举起胶片机抓拍了一张带海风味道的明信片。',
  },
  {
    id: 'altay',
    img: postcardAltayUrl,
    city: '阿勒泰木屋',
    souvenir: '松果徽章',
    note: '傍晚壁炉噼啪作响，小猫烘暖爪垫、烤香小鱼干，给你寄回一枚带着松香的纪念徽章。',
  },
];

const FUNNY_QUOTES = [
  '表面改需求，实则跟猫贴贴',
  '冰美式已到位，老板请绕行',
  '工资照领，猫猫照撸，主打情绪稳定',
  '欢迎来我工位串门，拍飞概不负责',
  '键盘敲得响，下班跑得快',
  '电脑可以卡，摸鱼节奏不能乱',
  '今日工位已签收一只安静拍键猫',
];

const TAP_VKS = [0x41, 0x53, 0x44, 0x46, 0x4a, 0x4b, 0x4c, 0x51, 0x57, 0x45, 0x52, 0x55, 0x49, 0x4f];

let soundEnabled = true;
let activeBreed: NeonBreedId = 'ragdoll';
let totalTypedKeys = 0;
let bossMode = false;
let treatOn = false;
let glassesOn = false;
let headphonesOn = false;
let kbIdx = 0;
let visitIdx = 0;
let tapVkIdx = 0;

// Share card & 5-second sprint state
let cardBreed: NeonBreedId = 'ragdoll';
let cardStyle: ShareCardStyle = 'license';
let cardQuote = FUNNY_QUOTES[0];
let sprintHits = 0;
let hasTestedSprint = false;
let sprintRunning = false;
let sprintEndTime = 0;
let sprintTickId: number | null = null;
let latestCardDataUrl = '';
let renderSeq = 0;

// DOM refs
const petCanvas = document.getElementById('pet-canvas') as HTMLCanvasElement;
const guestCanvas = document.getElementById('guest-cat-canvas') as HTMLCanvasElement;
const stageEl = document.getElementById('web-pet-stage') as HTMLDivElement;
const bubbleEl = document.getElementById('friend-interaction-bubble') as HTMLDivElement;
const bubbleIconEl = document.getElementById('friend-bubble-icon') as HTMLSpanElement;
const bubbleTextEl = document.getElementById('friend-bubble-text') as HTMLSpanElement;
const keyCounterEl = document.getElementById('live-key-counter') as HTMLSpanElement;
const bossCamoEl = document.getElementById('boss-camouflage') as HTMLDivElement;
const bossBtn = document.getElementById('btn-boss-drill') as HTMLButtonElement;
const bossBtnLabel = document.getElementById('boss-btn-label') as HTMLSpanElement;
const toastEl = document.getElementById('neon-toast') as HTMLDivElement;

let toastTimer: number | null = null;
function showToast(msg: string): void {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 2800);
}

function playSafeSound(kind: 'bell' | 'boop' | 'unlock'): void {
  if (!soundEnabled) return;
  playWarmAtelierSound(kind, false);
}

let bubbleTimer: number | null = null;
function showStageBubble(breed: NeonBreedId, text: string): void {
  bubbleIconEl.innerHTML = renderCatPortraitSvg(breed, 22, 'none');
  const scope = new LiveCatAvatarScope();
  scope.hydrate(bubbleIconEl, () => ({ interactive: false, framing: 'head' }));
  bubbleTextEl.textContent = text;
  bubbleEl.classList.remove('hidden');
  if (bubbleTimer !== null) window.clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => bubbleEl.classList.add('hidden'), 4600);
}

function hydrateArtwork(): void {
  const brandImg = document.getElementById('brand-cat-img') as HTMLImageElement | null;
  if (brandImg) brandImg.src = renderLiveCatPortraitDataUrl('ragdoll', { sizePx: 128, framing: 'head' });

  document.querySelectorAll<HTMLImageElement>('[data-breed-img]').forEach((img) => {
    const id = (img.dataset.breedImg || 'ragdoll') as NeonBreedId;
    const safeId: NeonBreedId = id === 'calico' || id === 'black' ? id : 'ragdoll';
    img.src = renderLiveCatPortraitDataUrl(safeId, { sizePx: 160, framing: 'head' });
  });

  document.querySelectorAll<HTMLImageElement>('[data-prop-img]').forEach((img) => {
    const key = img.dataset.propImg as keyof typeof ATELIER_PROP_ART | undefined;
    if (key && ATELIER_PROP_ART[key]) img.src = ATELIER_PROP_ART[key];
  });

  document.querySelectorAll<HTMLImageElement>('[data-stamp-img]').forEach((img) => {
    const key = img.dataset.stampImg || '';
    if (ATELIER_STAMP_ART[key]) img.src = ATELIER_STAMP_ART[key];
  });

  document.querySelectorAll<HTMLImageElement>('[data-tool-img]').forEach((img) => {
    const key = img.dataset.toolImg as keyof typeof ATELIER_TOOL_ART | undefined;
    if (key && ATELIER_TOOL_ART[key]) img.src = ATELIER_TOOL_ART[key];
  });

  // Render interactive 5-card watercolor postcard deck
  const deck = document.getElementById('postcard-deck');
  const storyTitle = document.getElementById('postcard-story-title');
  const storyBody = document.getElementById('postcard-story-body');
  if (deck) {
    deck.innerHTML = POSTCARD_STORIES.map(
      (pc, idx) => `
      <button type="button" class="pc-card${idx === 0 ? ' active' : ''}" data-pc-idx="${idx}">
        <img src="${pc.img}" alt="${pc.city}水彩明信片" draggable="false" />
        <strong>${pc.city}</strong>
        <span>${pc.souvenir}</span>
      </button>`,
    ).join('');

    deck.querySelectorAll<HTMLButtonElement>('.pc-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.pcIdx || 0);
        const item = POSTCARD_STORIES[idx] || POSTCARD_STORIES[0];
        deck.querySelectorAll('.pc-card').forEach((c) => c.classList.remove('active'));
        btn.classList.add('active');
        if (storyTitle) storyTitle.textContent = `${item.city} · ${item.souvenir}`;
        if (storyBody) storyBody.textContent = item.note;
        playSafeSound('bell');
      });
    });
  }
}

function setupPlatformExperience(): void {
  const ua = navigator.userAgent || '';
  const isMobile = /iPhone|iPad|Android|Mobile/i.test(ua) || window.innerWidth <= 680;
  const mobileStrip = document.getElementById('mobile-strip');
  const macBtn = document.getElementById('btn-dl-mac') as HTMLAnchorElement | null;
  const winBtn = document.getElementById('btn-dl-win') as HTMLAnchorElement | null;
  const macBottom = document.getElementById('btn-dl-mac-bottom') as HTMLAnchorElement | null;
  const winBottom = document.getElementById('btn-dl-win-bottom') as HTMLAnchorElement | null;
  const osNote = document.getElementById('hero-os-note');

  const drawer = document.getElementById('install-drawer');
  const drawerTitle = document.getElementById('install-drawer-title');
  const stepsMac = document.getElementById('install-steps-mac');
  const stepsWin = document.getElementById('install-steps-win');

  if (isMobile && mobileStrip) {
    mobileStrip.classList.remove('hidden');
  } else if (/Win/i.test(ua)) {
    winBtn?.classList.remove('btn-secondary');
    winBtn?.classList.add('btn-primary');
    macBtn?.classList.remove('btn-primary');
    macBtn?.classList.add('btn-secondary');
    winBottom?.classList.remove('btn-secondary');
    winBottom?.classList.add('btn-primary');
    macBottom?.classList.remove('btn-primary');
    macBottom?.classList.add('btn-secondary');
    if (osNote) {
      osNote.innerHTML =
        '已识别你的 Windows 电脑 · 约 4.5 MB 秒下免管理员权限 · <a href="' + __MOMOYU_DOWNLOAD_BASE__ + 'Momoyu_0.6.6_x64-setup.exe" download>.exe 直装版</a> · <a href="https://github.com/Baymaxxx/momoyu-pet" target="_blank" rel="noreferrer">MIT 开源源码</a>';
    }
  }

  const openInstallDrawer = (os: 'mac' | 'win') => {
    drawer?.classList.remove('hidden');
    if (os === 'win') {
      stepsWin?.classList.remove('hidden');
      stepsMac?.classList.add('hidden');
      if (drawerTitle) drawerTitle.textContent = 'Windows 安装包已开始下载（4.5 MB）· 30 秒极简上手';
    } else {
      stepsMac?.classList.remove('hidden');
      stepsWin?.classList.add('hidden');
      if (drawerTitle) drawerTitle.textContent = 'macOS 安装包已开始下载（8.3 MB）· 30 秒极简上手';
    }
    drawer?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  macBtn?.addEventListener('click', () => openInstallDrawer('mac'));
  winBtn?.addEventListener('click', () => openInstallDrawer('win'));
  macBottom?.addEventListener('click', () => openInstallDrawer('mac'));
  winBottom?.addEventListener('click', () => openInstallDrawer('win'));
  document.getElementById('btn-close-install')?.addEventListener('click', () => {
    drawer?.classList.add('hidden');
  });

  const copySiteUrl = async () => {
    const text = `摸摸鱼 Momoyu — 装在电脑桌面的会串门活猫（4.5MB 开源免费），还能免安装白嫖 8 款离线压图/发票4合1神器 👉 ${SITE_CANONICAL_URL}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制网址与介绍，粘贴发给电脑或同事群即可打开');
    } catch {
      showToast(`请手动复制网址：${SITE_CANONICAL_URL}`);
    }
  };

  document.getElementById('btn-copy-site-mobile')?.addEventListener('click', copySiteUrl);
  document.getElementById('btn-copy-share-link')?.addEventListener('click', copySiteUrl);
}

// Initialize real live cat engine + guest buddy stage
const engine = new KuroCatEngine(petCanvas, { embedded: false });
engine.setAgilityTuning({ ...DEFAULT_AGILITY_TUNING });
engine.setKeyboardConfig('65', 'cat', true);
engine.showKeyBubbles = true;
engine.setCatAppearance('ragdoll', DEFAULT_BUILTIN_CATS.find((c) => c.id === 'ragdoll') ?? null);
engine.setRenderScale(1.0);
engine.start();

const guestStage = new GuestCatStage(guestCanvas, {
  onKeySlap: (vk) => {
    if (soundEnabled) {
      try {
        catAudio.playKeyDown(vk, 0);
      } catch {}
    }
    engine.onKeyDown(vk, false, false, true);
    window.setTimeout(() => engine.onKeyUp(vk), 85);
  },
  onHostReaction: (reaction) => {
    if (reaction === 'cross') engine.triggerCrossDemo();
    else if (reaction === 'curious') engine.triggerCuriousDemo(2800);
    else if (reaction === 'chin') engine.triggerChinScratchDemo(2400);
    else engine.triggerHappyDemo(2400);
  },
});

function setMainBreed(breedId: NeonBreedId, syncCard = true): void {
  activeBreed = breedId;
  const found = DEFAULT_BUILTIN_CATS.find((c) => c.id === breedId) ?? null;
  engine.setCatAppearance(breedId, found);
  document.querySelectorAll<HTMLButtonElement>('#breed-bar [data-breed]').forEach((btn) => {
    const active = btn.dataset.breed === breedId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', String(active));
  });
  if (syncCard) {
    setCardBreed(breedId);
  }
}

function triggerSyntheticKeyHit(fromSprint = false): void {
  const vk = TAP_VKS[tapVkIdx % TAP_VKS.length];
  tapVkIdx += 1;
  if (soundEnabled) {
    try {
      catAudio.playKeyDown(vk, 0);
    } catch {}
  }
  if (!bossMode) {
    engine.onKeyDown(vk, false, false, false);
    window.setTimeout(() => {
      engine.onKeyUp(vk);
      if (soundEnabled) {
        try {
          catAudio.playKeyUp(vk, 0);
        } catch {}
      }
    }, 75);
  }
  totalTypedKeys += 1;
  keyCounterEl.textContent = `已拍 ${totalTypedKeys} 键`;

  if (fromSprint && sprintRunning) {
    registerSprintHit();
  }
}

function toggleBossDrill(forceState?: boolean): void {
  const next = typeof forceState === 'boolean' ? forceState : !bossMode;
  bossMode = next;
  stageEl.classList.toggle('is-boss-mode', bossMode);
  bossBtn.classList.toggle('is-active', bossMode);
  bossCamoEl.classList.toggle('hidden', !bossMode);

  if (bossMode) {
    engine.setPeekEdge('right');
    engine.setPrivacyMode(true);
    bossBtnLabel.textContent = '老板走了（点我恢复）';
    showStageBubble(activeBreed, '警报触发！小猫已秒躲到右侧屏边，假装正在核对年度报表');
    playSafeSound('boop');
  } else {
    engine.setPeekEdge('none');
    engine.setPrivacyMode(false);
    engine.triggerHappyDemo(2400);
    bossBtnLabel.textContent = '老板来了（按 Esc 躲猫）';
    showStageBubble(activeBreed, '安全解除！小猫蹦回工位继续陪你敲键盘啦');
    playSafeSound('unlock');
  }
}

function mapKeyToVk(e: KeyboardEvent): number {
  if (e.code === 'Space') return 0x20;
  if (e.code === 'Enter') return 0x0d;
  if (e.code === 'Backspace') return 0x08;
  const ch = e.key.toUpperCase();
  if (ch.length === 1 && ((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9'))) {
    return ch.charCodeAt(0);
  }
  return e.keyCode || 0;
}

// Keyboard wiring: live cat typing + Esc boss drill + 5s speed sprint
window.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null;
  const isTypingField = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

  if (e.key === 'Escape') {
    const modal = document.getElementById('share-modal');
    if (modal && !modal.classList.contains('hidden')) {
      closeShareModal();
      return;
    }
    if (!isTypingField) {
      e.preventDefault();
      toggleBossDrill();
    }
    return;
  }

  if (isTypingField) return;

  if (sprintRunning && !e.repeat) {
    if (e.code === 'Space') e.preventDefault();
    registerSprintHit();
  }

  const vk = mapKeyToVk(e);
  if (!vk) return;
  if (!e.repeat) {
    totalTypedKeys += 1;
    keyCounterEl.textContent = `已拍 ${totalTypedKeys} 键`;
    if (soundEnabled) {
      try {
        catAudio.playKeyDown(vk, 0);
      } catch {}
    }
  }
  if (!bossMode) {
    engine.onKeyDown(vk, e.repeat, false);
  }
});

window.addEventListener('keyup', (e) => {
  const target = e.target as HTMLElement | null;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  const vk = mapKeyToVk(e);
  if (!vk) return;
  if (soundEnabled) {
    try {
      catAudio.playKeyUp(vk, 0);
    } catch {}
  }
  engine.onKeyUp(vk);
});

// Pointer tracking for eyes & petting
window.addEventListener('pointermove', (e) => {
  const nx = e.clientX / Math.max(1, window.innerWidth);
  const ny = e.clientY / Math.max(1, window.innerHeight);
  engine.onGlobalMouseMove(nx, ny);
  guestStage.onPointerClientMove(e.clientX, e.clientY);

  const rect = petCanvas.getBoundingClientRect();
  if (rect.width > 4 && rect.height > 4) {
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const inside = relX >= 0 && relX <= 1 && relY >= 0 && relY <= 1;
    engine.onWindowCursor(
      relX,
      relY,
      inside && engine.hitTestCatZoneAtClientPoint(e.clientX, e.clientY) !== null,
    );
    if (treatOn) engine.setTreatPointer(e.clientX, e.clientY, (e.buttons & 1) === 1);
  }
});

stageEl.addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement | null)?.closest('#btn-tap-key')) return;
  const hitGuest = guestStage.tryHandleClientClick(e.clientX, e.clientY);
  if (hitGuest.hit) {
    playSafeSound('boop');
    showStageBubble('calico', '正中脑门！你一巴掌把来捣蛋的搭子猫拍飞反击啦！');
    return;
  }
  if (bossMode) {
    toggleBossDrill(false);
    return;
  }
  if (treatOn) {
    engine.setTreatPointer(e.clientX, e.clientY, true);
    return;
  }
  engine.onCatTapAtClientPoint(e.clientX, e.clientY);
  playSafeSound('bell');
});

window.addEventListener('pointerup', (e) => {
  if (treatOn) engine.setTreatPointer(e.clientX, e.clientY, false);
});

// Stage controls
document.getElementById('btn-tap-key')?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (bossMode) toggleBossDrill(false);
  triggerSyntheticKeyHit(false);
});

bossBtn.addEventListener('click', () => toggleBossDrill());

document.getElementById('btn-sound-toggle')?.addEventListener('click', (e) => {
  soundEnabled = !soundEnabled;
  const btn = e.currentTarget as HTMLButtonElement;
  btn.setAttribute('aria-pressed', String(soundEnabled));
  const label = document.getElementById('sound-toggle-label');
  if (label) label.textContent = soundEnabled ? '音效开' : '已静音';
  if (soundEnabled) playSafeSound('bell');
});

document.querySelectorAll<HTMLButtonElement>('#breed-bar [data-breed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = (btn.dataset.breed || 'ragdoll') as NeonBreedId;
    setMainBreed(id, true);
    playSafeSound('bell');
    showStageBubble(id, `已请来${NEON_BREED_META[id].name}坐镇你的工位！`);
  });
});

// 仅使用品牌高颜值三强猫种参与串门互动
const MISCHIEF_VISITS: Array<{ kind: 'mischief' | 'peek'; breed: NeonBreedId; text: string }> = [
  { kind: 'mischief', breed: 'calico', text: '同事的三花猫钻上桌面抢键盘啦！快点它脑袋一爪拍飞' },
  { kind: 'peek', breed: 'black', text: '搭子的小黑猫从屏边探头偷瞄你！直接点它当场抓包' },
  { kind: 'mischief', breed: 'ragdoll', text: '隔壁工位的布偶猫溜过来乱按回车！快点它拍回去' },
];

function triggerBuddyMischief(): void {
  if (bossMode) toggleBossDrill(false);
  const v = MISCHIEF_VISITS[visitIdx % MISCHIEF_VISITS.length];
  visitIdx += 1;
  playSafeSound('bell');
  guestStage.enqueueVisit({ kind: v.kind, sender: '工位搭子', breed: v.breed, direction: 'incoming' });
  showStageBubble(v.breed, v.text);
}

document.getElementById('btn-demo-visit')?.addEventListener('click', triggerBuddyMischief);

document.getElementById('btn-jump-play-visit')?.addEventListener('click', () => {
  document.getElementById('playground')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  window.setTimeout(triggerBuddyMischief, 320);
});

document.getElementById('btn-demo-sync')?.addEventListener('click', () => {
  if (bossMode) toggleBossDrill(false);
  const buddyBreed: NeonBreedId = activeBreed === 'calico' ? 'black' : 'calico';
  playSafeSound('unlock');
  guestStage.enqueueVisit({
    kind: 'sync_typing',
    sender: '工位搭子',
    breed: buddyBreed,
    direction: 'incoming',
  });
  showStageBubble(buddyBreed, '双猫同频狂打启动！你敲得越快，两只猫一起飙手速！');
});

document.getElementById('btn-demo-coffee')?.addEventListener('click', () => {
  if (bossMode) toggleBossDrill(false);
  const buddyBreed: NeonBreedId = activeBreed === 'black' ? 'ragdoll' : 'black';
  playSafeSound('bell');
  guestStage.enqueueVisit({
    kind: 'coffee',
    sender: '工位搭子',
    breed: buddyBreed,
    direction: 'incoming',
  });
  showStageBubble(buddyBreed, '工位搭子隔空递来一杯冰美式，午后电量瞬间回满！');
});

document.getElementById('btn-demo-treat')?.addEventListener('click', (e) => {
  if (bossMode) toggleBossDrill(false);
  treatOn = !treatOn;
  const btn = e.currentTarget as HTMLButtonElement;
  btn.classList.toggle('is-on', treatOn);
  if (treatOn) {
    engine.startTreatMode('tuna');
    engine.setTreatAutoDemo(true);
    btn.textContent = '收起猫条';
    playSafeSound('bell');
    showStageBubble(activeBreed, '金枪鱼小鱼干猫条已投喂，看主子抱着炫！');
  } else {
    engine.stopTreatMode();
    btn.textContent = '喂金枪鱼猫条';
  }
});

document.getElementById('btn-demo-glasses')?.addEventListener('click', (e) => {
  glassesOn = !glassesOn;
  engine.setSunglassesVisible(glassesOn);
  const btn = e.currentTarget as HTMLButtonElement;
  btn.classList.toggle('is-on', glassesOn);
  btn.textContent = glassesOn ? '摘下墨镜' : '试戴墨镜';
  playSafeSound('boop');
});

document.getElementById('btn-demo-headphones')?.addEventListener('click', (e) => {
  headphonesOn = !headphonesOn;
  engine.setHeadphones(headphonesOn);
  const btn = e.currentTarget as HTMLButtonElement;
  btn.classList.toggle('is-on', headphonesOn);
  btn.textContent = headphonesOn ? '摘下降噪耳机' : '戴降噪耳机';
  playSafeSound('boop');
});

const KB_THEMES: Array<{ id: 'white' | 'matcha' | 'dark'; label: string }> = [
  { id: 'white', label: '奶油白' },
  { id: 'matcha', label: '抹茶拿铁' },
  { id: 'dark', label: '胡桃深空黑' },
];
document.getElementById('btn-demo-kb')?.addEventListener('click', (e) => {
  kbIdx = (kbIdx + 1) % KB_THEMES.length;
  const theme = KB_THEMES[kbIdx];
  engine.setKeyboardConfig('65', 'cat', theme.id !== 'dark');
  engine.setMechanical65Theme(theme.id);
  (e.currentTarget as HTMLButtonElement).textContent = `键盘：${theme.label}`;
  playSafeSound('bell');
  showStageBubble(activeBreed, `机械键盘已换装「${theme.label}」轴体皮肤！`);
});

// ================= VIRAL 5s SPRINT & 900x1200 SHARE CARD =================
const ownerInput = document.getElementById('input-owner-name') as HTMLInputElement;
const petInput = document.getElementById('input-pet-name') as HTMLInputElement;
const previewImg = document.getElementById('share-card-preview') as HTMLImageElement;
const modalEl = document.getElementById('share-modal') as HTMLDivElement;
const modalImg = document.getElementById('share-modal-img') as HTMLImageElement;
const modalTitle = document.getElementById('share-modal-title') as HTMLElement;
const shareFeedback = document.getElementById('share-feedback') as HTMLParagraphElement;

const sprintTimerEl = document.getElementById('sprint-timer') as HTMLElement;
const sprintHitsEl = document.getElementById('sprint-hits') as HTMLElement;
const sprintRankEl = document.getElementById('sprint-rank') as HTMLElement;
const sprintFillEl = document.getElementById('sprint-progress-fill') as HTMLDivElement;
const sprintPadBtn = document.getElementById('btn-sprint-pad') as HTMLButtonElement;
const sprintPadTitle = document.getElementById('sprint-pad-title') as HTMLElement;
const sprintPadSub = document.getElementById('sprint-pad-sub') as HTMLElement;
const sprintArenaEl = document.getElementById('sprint-arena') as HTMLDivElement;

function getCardPayload() {
  return {
    ownerName: (ownerInput?.value || '').trim() || '工位摸鱼专员',
    petName: (petInput?.value || '').trim() || '奶盖',
    breedId: cardBreed,
    quote: cardQuote,
    sprintHits,
    hasTested: hasTestedSprint,
    style: cardStyle,
    siteUrl: SITE_CANONICAL_URL,
  };
}

async function refreshShareCard(): Promise<void> {
  const mySeq = ++renderSeq;
  const pngUrl = await renderNeonShareCardPng(getCardPayload());
  if (mySeq !== renderSeq || !pngUrl) return;
  latestCardDataUrl = pngUrl;
  if (previewImg) previewImg.src = pngUrl;
  if (modalImg && !modalEl.classList.contains('hidden')) {
    modalImg.src = pngUrl;
  }
}

function setCardBreed(breed: NeonBreedId): void {
  cardBreed = breed;
  document.querySelectorAll<HTMLButtonElement>('#card-breed-picker [data-card-breed]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cardBreed === breed);
  });
  void refreshShareCard();
}

function buildBragCopy(): string {
  const payload = getCardPayload();
  const rank = evaluateSprintRank(payload.sprintHits, payload.hasTested);
  const breedName = NEON_BREED_META[payload.breedId].name;
  if (payload.hasTested && payload.sprintHits > 0) {
    return `我刚在摸摸鱼带着${breedName}「${payload.petName}」5秒狂拍 ${payload.sprintHits} 键，获封【${rank.title}】，打败 ${rank.beatPct}% 工位搭子！不用下载打开就能撸真活猫出 3:4 工位证，还白嫖 8 个离线压图/发票4合1神器，来破我纪录 👉 ${SITE_CANONICAL_URL}`;
  }
  return `刚领了我的专属工位${breedName}「${payload.petName}」许可证！不用下载打开网页就能撸真活猫、按 Esc 演练老板来了秒躲猫，还有 8 款断网可用的免费离线压图/发票4合1神器 👉 ${SITE_CANONICAL_URL}`;
}

function downloadShareCard(): void {
  if (!latestCardDataUrl) return;
  const payload = getCardPayload();
  const link = document.createElement('a');
  const suffix = payload.style === 'receipt' ? '摸鱼小票' : '工位猫证';
  link.download = `摸摸鱼-${payload.petName}-${suffix}.png`;
  link.href = latestCardDataUrl;
  document.body.appendChild(link);
  link.click();
  link.remove();
  playSafeSound('unlock');
  showToast('900×1200 高清 PNG 已保存，发微信群或小红书超清晰');
}

async function copyBragCopy(): Promise<void> {
  const copy = buildBragCopy();
  try {
    await navigator.clipboard.writeText(copy);
    showToast('爆梗战绩文案已复制，快去同事群挑衅搭子吧');
    if (shareFeedback) shareFeedback.textContent = '已复制分享文案，直接粘贴到微信群或小红书即可';
  } catch {
    showToast('复制未自动授权，请手动分享 momoyu.dianmm.site');
  }
}

function openShareModal(customHeadline?: string): void {
  if (latestCardDataUrl) modalImg.src = latestCardDataUrl;
  if (customHeadline) {
    modalTitle.textContent = customHeadline;
  } else {
    modalTitle.textContent =
      cardStyle === 'receipt' ? '你的专属 3:4 摸鱼回执小票已出票' : '你的专属 3:4 工位猫证已印好';
  }
  modalEl.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeShareModal(): void {
  modalEl.classList.add('hidden');
  document.body.style.overflow = '';
}

function finishSprint(): void {
  sprintRunning = false;
  if (sprintTickId !== null) {
    window.clearInterval(sprintTickId);
    sprintTickId = null;
  }
  hasTestedSprint = true;
  sprintTimerEl.textContent = '0.0s';
  sprintFillEl.style.width = '100%';
  sprintPadBtn.classList.remove('is-running');

  const rank = evaluateSprintRank(sprintHits, true);
  sprintRankEl.textContent = rank.title;
  sprintPadTitle.textContent = `5 秒狂拍 ${sprintHits} 键 · 再测一次破纪录`;
  sprintPadSub.textContent = `获封「${rank.title}」，已击败 ${rank.beatPct}% 工位搭子！卡片已刷新`;

  playSafeSound('unlock');
  void refreshShareCard().then(() => {
    openShareModal(`5 秒狂拍 ${sprintHits} 键 · 获封「${rank.title}」`);
  });
}

function registerSprintHit(): void {
  sprintHits += 1;
  sprintHitsEl.textContent = String(sprintHits);
  const liveRank = evaluateSprintRank(sprintHits, true);
  sprintRankEl.textContent = liveRank.title;
  sprintPadBtn.classList.add('is-hit');
  window.setTimeout(() => sprintPadBtn.classList.remove('is-hit'), 70);
}

function startSprint(): void {
  sprintHits = 0;
  sprintRunning = true;
  sprintEndTime = performance.now() + 5000;
  sprintHitsEl.textContent = '0';
  sprintTimerEl.textContent = '5.0s';
  sprintRankEl.textContent = '冲刺中...';
  sprintFillEl.style.width = '0%';
  sprintPadBtn.classList.add('is-running');
  sprintPadTitle.textContent = '狂敲键盘或狂戳这里！别停！';
  sprintPadSub.textContent = '每一次拍击都在带动活猫飙手速...';

  if (bossMode) toggleBossDrill(false);
  playSafeSound('bell');

  if (sprintTickId !== null) window.clearInterval(sprintTickId);
  sprintTickId = window.setInterval(() => {
    const leftMs = Math.max(0, sprintEndTime - performance.now());
    sprintTimerEl.textContent = `${(leftMs / 1000).toFixed(1)}s`;
    sprintFillEl.style.width = `${Math.min(100, ((5000 - leftMs) / 5000) * 100)}%`;
    if (leftMs <= 0) {
      finishSprint();
    }
  }, 50);
}

sprintPadBtn?.addEventListener('click', () => {
  if (!sprintRunning) {
    startSprint();
    triggerSyntheticKeyHit(true);
  } else {
    triggerSyntheticKeyHit(true);
  }
});

// Viral mode tabs (5s sprint vs direct customize)
document.querySelectorAll<HTMLButtonElement>('[data-viral-mode]').forEach((tab) => {
  tab.addEventListener('click', () => {
    const mode = tab.dataset.viralMode;
    document.querySelectorAll<HTMLButtonElement>('[data-viral-mode]').forEach((t) => {
      const isAct = t === tab;
      t.classList.toggle('active', isAct);
      t.setAttribute('aria-selected', String(isAct));
    });
    sprintArenaEl?.classList.toggle('hidden', mode === 'custom');
  });
});

// Form listeners
let inputDebounce: number | null = null;
const scheduleCardRender = () => {
  if (inputDebounce !== null) window.clearTimeout(inputDebounce);
  inputDebounce = window.setTimeout(() => void refreshShareCard(), 120);
};
ownerInput?.addEventListener('input', scheduleCardRender);
petInput?.addEventListener('input', scheduleCardRender);

document.querySelectorAll<HTMLButtonElement>('#card-breed-picker [data-card-breed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = (btn.dataset.cardBreed || 'ragdoll') as NeonBreedId;
    setCardBreed(id);
    setMainBreed(id, false);
    playSafeSound('bell');
  });
});

document.querySelectorAll<HTMLButtonElement>('#quote-chips [data-quote]').forEach((chip) => {
  chip.addEventListener('click', () => {
    cardQuote = chip.dataset.quote || FUNNY_QUOTES[0];
    document.querySelectorAll('#quote-chips .quote-chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    playSafeSound('bell');
    void refreshShareCard();
  });
});

let quoteCycleIdx = 0;
document.getElementById('btn-random-quote')?.addEventListener('click', () => {
  quoteCycleIdx = (quoteCycleIdx + 1) % FUNNY_QUOTES.length;
  cardQuote = FUNNY_QUOTES[quoteCycleIdx];
  document.querySelectorAll<HTMLButtonElement>('#quote-chips .quote-chip').forEach((c) => {
    c.classList.toggle('active', c.dataset.quote === cardQuote);
  });
  playSafeSound('boop');
  void refreshShareCard();
  showToast(`已切换工位宣言：「${cardQuote}」`);
});

document.querySelectorAll<HTMLButtonElement>('#card-style-toggle [data-card-style]').forEach((btn) => {
  btn.addEventListener('click', () => {
    cardStyle = (btn.dataset.cardStyle === 'receipt' ? 'receipt' : 'license') as ShareCardStyle;
    document.querySelectorAll('#card-style-toggle .style-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    playSafeSound('bell');
    void refreshShareCard();
  });
});

document.getElementById('btn-download-card')?.addEventListener('click', downloadShareCard);
document.getElementById('btn-modal-download')?.addEventListener('click', downloadShareCard);
document.getElementById('btn-copy-brag')?.addEventListener('click', () => void copyBragCopy());
document.getElementById('btn-modal-copy-brag')?.addEventListener('click', () => void copyBragCopy());
document.getElementById('btn-open-share-modal')?.addEventListener('click', () => openShareModal());
document.getElementById('btn-close-share-modal')?.addEventListener('click', closeShareModal);
document.getElementById('share-modal-backdrop')?.addEventListener('click', closeShareModal);

// Expose a clean debug hook ONLY for automated E2E verification (read-only/state query)
(window as unknown as { __momoyuNeonReady?: () => Promise<{ cardDataUrl: string }> }).__momoyuNeonReady =
  async () => {
    if (!latestCardDataUrl) await refreshShareCard();
    return { cardDataUrl: latestCardDataUrl };
  };

// Boot!
hydrateArtwork();
setupPlatformExperience();
void refreshShareCard();
