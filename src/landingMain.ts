import { KuroCatEngine, DEFAULT_AGILITY_TUNING } from './catEngine';
import { DEFAULT_BUILTIN_CATS } from './catSkins';
import { catAudio } from './audio';
import { GuestCatStage } from './social/guestCatStage';

const canvas = document.getElementById('pet-canvas') as HTMLCanvasElement;
const guestCanvas = document.getElementById('guest-cat-canvas') as HTMLCanvasElement;
const stage = document.getElementById('web-pet-stage') as HTMLDivElement;
const bubble = document.getElementById('friend-interaction-bubble') as HTMLDivElement;
const bubbleIcon = document.getElementById('friend-bubble-icon') as HTMLSpanElement;
const bubbleText = document.getElementById('friend-bubble-text') as HTMLSpanElement;

// Highlight user's current OS download CTA
(function highlightOsDownload() {
  const ua = navigator.userAgent || '';
  const macBtn = document.getElementById('btn-dl-mac');
  const winBtn = document.getElementById('btn-dl-win');
  const osHint = document.getElementById('os-hint');
  if (/Win/i.test(ua)) {
    winBtn?.classList.remove('btn-secondary');
    winBtn?.classList.add('btn-primary', 'featured-os');
    macBtn?.classList.remove('btn-primary', 'featured-os');
    macBtn?.classList.add('btn-secondary');
    if (osHint) osHint.textContent = '已为你优先推荐 Windows 10/11 安装包（约 6 MB）';
  } else if (/Mac/i.test(ua)) {
    macBtn?.classList.add('featured-os');
    if (osHint) osHint.textContent = '已为你优先推荐 macOS 通用安装包（约 7 MB）';
  }
})();

const engine = new KuroCatEngine(canvas, { embedded: false });
engine.setAgilityTuning({ ...DEFAULT_AGILITY_TUNING });
engine.setKeyboardLayout('65');
engine.setWhiteKeyboard(true);
engine.setKeyboardOrientation('cat');
engine.setShowKeyBubbles(true);
engine.setCatBreed('ragdoll');
engine.setScale(1.0);
engine.start();

function applyBreed(breedId: string): void {
  const found = DEFAULT_BUILTIN_CATS.find((c) => c.id === breedId);
  if (breedId === 'ragdoll' || breedId === 'black') {
    engine.setCustomSkin(null);
    engine.setCatBreed(breedId);
  } else if (found) {
    engine.setCustomSkin(found);
  }
}

let bubbleTimer: number | null = null;
function showBubble(icon: string, text: string): void {
  bubbleIcon.textContent = icon;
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
  if (treatOn) {
    engine.setTreatPointer(e.clientX, e.clientY, true);
    return;
  }
  engine.onCatTapAtClientPoint(e.clientX, e.clientY);
});

window.addEventListener('pointerup', (e) => {
  if (treatOn) engine.setTreatPointer(e.clientX, e.clientY, false);
});

document.querySelectorAll<HTMLButtonElement>('#breed-bar [data-breed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const b = btn.dataset.breed || 'ragdoll';
    document.querySelectorAll<HTMLButtonElement>('#breed-bar [data-breed]').forEach((x) => {
      x.classList.toggle('active', x === btn);
    });
    applyBreed(b);
    btn.blur();
  });
});

const visitDemos = [
  { kind: 'mischief', breed: 'calico', sender: '摸鱼王·三花', icon: '😈', text: '「摸鱼王·三花」溜过来抢拍你的键盘捣蛋！' },
  { kind: 'peek', breed: 'black', sender: '工位搭子·小黑', icon: '👀', text: '「工位搭子·小黑」从屏边探头偷瞄你！' },
  { kind: 'highfive', breed: 'tuxedo', sender: '贴贴怪·奶牛', icon: '🐾', text: '「贴贴怪·奶牛」蹦过来和你的小猫击掌！' },
  { kind: 'offer', breed: 'orange-tabby', sender: '大橘猫友', icon: '🐟', text: '「大橘猫友」叼来一条小鱼干贴贴投喂！' },
  { kind: 'sync_typing', breed: 'siamese', sender: '卷王·暹罗', icon: '⚡', text: '「卷王·暹罗」钻进来陪你同频狂打摸鱼！' },
];
let demoIdx = 0;

document.getElementById('btn-demo-visit')?.addEventListener('click', (ev) => {
  (ev.currentTarget as HTMLElement).blur();
  const d = visitDemos[demoIdx % visitDemos.length];
  demoIdx += 1;
  guestStage.enqueueVisit({ kind: d.kind, sender: d.sender, breed: d.breed });
  showBubble(d.icon, d.text);
});

document.getElementById('btn-demo-burst')?.addEventListener('click', (ev) => {
  (ev.currentTarget as HTMLElement).blur();
  if (treatOn) {
    treatOn = false;
    engine.stopTreatMode();
  }
  const vks = [0x41, 0x53, 0x44, 0x46, 0x4a, 0x4b, 0x4c, 0x20, 0x0d, 0x51, 0x57, 0x45];
  for (let i = 0; i < 18; i++) {
    const vk = vks[i % vks.length];
    window.setTimeout(() => {
      try {
        catAudio.playKeyDown(vk, 0);
      } catch {}
      engine.onKeyDown(vk, false, false);
      window.setTimeout(() => engine.onKeyUp(vk), 55);
    }, i * 65);
  }
});

document.getElementById('btn-demo-curious')?.addEventListener('click', (ev) => {
  (ev.currentTarget as HTMLElement).blur();
  engine.triggerCuriousDemo(3400);
});

document.getElementById('btn-demo-treat')?.addEventListener('click', (ev) => {
  (ev.currentTarget as HTMLElement).blur();
  if (treatOn) {
    treatOn = false;
    engine.stopTreatMode();
  } else {
    treatOn = true;
    engine.startTreatMode('tuna');
  }
});

// Gentle welcome burst 700ms after landing so visitors immediately feel the live cat!
window.setTimeout(() => {
  for (let i = 0; i < 5; i++) {
    const vk = [0x44, 0x4a, 0x4b, 0x46, 0x20][i];
    window.setTimeout(() => {
      engine.onKeyDown(vk, false, false, true);
      window.setTimeout(() => engine.onKeyUp(vk), 65);
    }, i * 95);
  }
}, 700);
