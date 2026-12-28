import './style.css';
import type { KuroCatEngine } from '../catEngine';
import type { GuestCatStage } from '../social/guestCatStage';
import { playWarmAtelierSound } from '../social/warmSound';
import { home, nextLevel, rank, seconds } from './scoring';
import { icon } from '../landing-astra/icons';
import { seaside } from '../landing-astra/scene';
import {
  classifyDownloadTarget,
  initWebAnalytics,
  trackBadgeShare,
  startChallenge,
  trackDemoAction,
  trackMobileCopyLink,
  trackDownloadClick,
} from '../analytics/webAnalytics';

initWebAnalytics({ pagePath: '/' });

const heroMilestones = new Set<string>();
function trackHeroOnce(action: string, extra: Record<string, string | number | boolean> = {}) {
  if (heroMilestones.has(action)) return;
  heroMilestones.add(action);
  trackDemoAction('hero', action, extra);
}

const inboundHomeSrc = (new URLSearchParams(location.search).get('src') || '')
  .trim()
  .replace(/[^A-Za-z0-9._-]+/g, '')
  .slice(0, 48);

function trackHomeDownload(target: string, placement: string) {
  trackDownloadClick(
    target,
    placement,
    inboundHomeSrc ? { src: inboundHomeSrc, utm_source: inboundHomeSrc } : {},
  );
}

if (inboundHomeSrc) {
  document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    const rawHref = anchor.getAttribute('href') || '';
    if (
      !rawHref ||
      rawHref.startsWith('#') ||
      rawHref.startsWith('mailto:') ||
      rawHref.startsWith('javascript:') ||
      /\.(dmg|zip|exe)$/i.test(rawHref)
    ) {
      return;
    }
    try {
      const parsed = new URL(rawHref, window.location.href);
      if (parsed.origin !== window.location.origin) return;
      parsed.searchParams.set('src', inboundHomeSrc);
      anchor.href = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      // ignore invalid href
    }
  });
}

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const on = (id: string, action: () => void) => (el(id).onclick = action);
document.querySelectorAll<HTMLElement>('[data-art]').forEach((i) => (i.innerHTML = icon(i.dataset.art!)));

const coarsePointer = matchMedia('(pointer: coarse)').matches;
const mobile =
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (coarsePointer && innerWidth < 760) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const touch = mobile || coarsePointer;
const quick = el('quick');
const downloads = document.querySelector<HTMLElement>('.downloads')!;
if (mobile) {
  el('quickCopy').hidden = el('copyUrl').hidden = false;
  quick.querySelector('i')!.innerHTML = icon('card');
  downloads.hidden = true;
  el('windowsExe').hidden = true;
  const winStoreApp = document.getElementById('winStoreApp');
  if (winStoreApp) winStoreApp.hidden = true;
  const winCliRow = document.getElementById('winCliRow');
  if (winCliRow) winCliRow.hidden = true;
} else {
  const isMac = /Macintosh|Mac OS X/i.test(navigator.userAgent);
  const winStore = el<HTMLAnchorElement>('winStore');
  const winZip = el<HTMLAnchorElement>('windows');
  const macBtn = el<HTMLAnchorElement>('mac');
  const primaryRow = document.getElementById('downloadsPrimary') ?? downloads;
  const secondaryRow = document.getElementById('downloadsSecondary');
  const altLabel = document.getElementById('downloadsAltLabel');
  const primary = isMac ? macBtn : winStore;
  const secondary = isMac ? winStore : macBtn;
  primary.classList.add('gold');
  if (secondaryRow) {
    if (isMac) {
      primaryRow.replaceChildren(macBtn);
      if (altLabel) altLabel.textContent = 'Windows 用户：';
      secondaryRow.append(winStore, winZip);
    } else {
      primaryRow.replaceChildren(winStore, winZip);
      if (altLabel) altLabel.textContent = 'macOS 用户：';
      secondaryRow.append(macBtn);
    }
    secondaryRow.hidden = false;
  } else {
    primaryRow.prepend(primary);
  }
  if (!isMac) {
    const cliMoreList = document.getElementById('cliMoreList');
    if (cliMoreList) {
      const winItems = Array.from(cliMoreList.querySelectorAll<HTMLElement>('[data-cli-os="win"]'));
      winItems.reverse().forEach((item) => cliMoreList.prepend(item));
    }
  }
  const mainLink = document.createElement('a');
  mainLink.href = primary.href;
  if (!isMac) {
    mainLink.target = '_blank';
    mainLink.rel = 'noopener noreferrer';
  }
  const platform = document.createElement('b');
  platform.textContent = isMac ? 'macOS 版' : '微软商店版';
  mainLink.append(
    platform,
    isMac ? '（v0.6.8 · Apple 官方公证 0 拦截）' : '（v0.6.7.0 · 0 蓝框直装）',
  );
  mainLink.addEventListener('click', () => {
    trackHomeDownload(isMac ? 'mac_dmg' : 'ms_store', 'hero');
  });
  const otherLink = document.createElement('a');
  otherLink.href = secondary.href;
  if (isMac) {
    otherLink.target = '_blank';
    otherLink.rel = 'noopener noreferrer';
  }
  otherLink.textContent = isMac ? 'Windows 微软商店' : 'macOS 版';
  otherLink.addEventListener('click', () => {
    trackHomeDownload(isMac ? 'ms_store' : 'mac_dmg', 'hero');
  });
  quick.append(mainLink, otherLink);
}

// Track static download / GitHub CTA clicks across header and #get section without altering DOM
document.querySelector<HTMLAnchorElement>('header .topGet')?.addEventListener('click', () => {
  trackHomeDownload('anchor_get', 'hero');
});
document.querySelector<HTMLAnchorElement>('header .git')?.addEventListener('click', () => {
  trackHomeDownload('github', 'hero');
});
el<HTMLAnchorElement>('mac').addEventListener('click', () => {
  trackHomeDownload('mac_dmg', 'footer');
});
el<HTMLAnchorElement>('winStore').addEventListener('click', () => {
  trackHomeDownload('ms_store', 'footer');
});
document.getElementById('winStoreApp')?.addEventListener('click', () => {
  trackHomeDownload('ms_store', 'footer');
});
el<HTMLAnchorElement>('windows').addEventListener('click', () => {
  trackHomeDownload('win_zip', 'footer');
});
el<HTMLAnchorElement>('windowsExe').addEventListener('click', () => {
  trackHomeDownload('win_exe', 'footer');
});
document.querySelectorAll<HTMLAnchorElement>('#get .links a, footer a').forEach((a) => {
  if (a.id === 'windowsExe' || a.id === 'winStoreApp') return;
  const href = a.getAttribute('href') || '';
  if (href.includes('github.com')) {
    a.addEventListener('click', () => {
      trackHomeDownload(classifyDownloadTarget(href, 'github'), 'footer');
    });
  }
});

const tools = [
  ['', 'photo', '压图 & 防盗水印', '考公/报销压进 200KB · 加斜纹防盗印', 68],
  ['pdf', 'pdf', 'PDF 工具', '发票 4 合 1 省纸打印 · 合并拆分', 179],
  ['receipt', 'receipt', '创意小票', '生成暖纸小票、领养证'],
  ['card', 'card', '小红书卡片', '一键排版干货知识卡'],
  ['salary', 'salary', '工位算账', '算时薪，晒摸鱼财报'],
  ['room', 'room', '房间模拟器', '按实际尺寸摆家具'],
  ['copybook', 'copybook', '练字帖', '自选文字印 A4 字帖'],
  ['resume', 'resume', '暖纸简历', '生成无水印简历'],
] as const;
el('grid').innerHTML = tools
  .map(([path, art, title, sub, saving]) => {
    const detail = sub.split(' · ').map((part) => `<span>${part}</span>`).join(' · ');
    return `<a href="./tools/${path ? path + '/' : ''}">
      <i>${icon(art)}</i>
      <div><b>${title}</b><small>${detail}</small></div>
      ${saving ? `<strong>省 ¥${saving}/年</strong>` : '<span>↗</span>'}
    </a>`;
  })
  .join('');

type LiveAvatarMod = typeof import('../social/liveCatAvatar');
let liveAvatarModPromise: Promise<LiveAvatarMod> | null = null;
function loadLiveAvatarMod(): Promise<LiveAvatarMod> {
  if (!liveAvatarModPromise) {
    liveAvatarModPromise = import('../social/liveCatAvatar');
  }
  return liveAvatarModPromise;
}

const play = el('play'),
  actor = el('actor'),
  pet = el<HTMLCanvasElement>('pet');
// The idle canvas uses two frames of the same renderer. Scoring and the
// five-second clock run synchronously even while the interactive engine loads.
type Live = typeof import('./liveCat');
let live: Live | undefined;
let engine: KuroCatEngine | undefined;
let loading: Promise<void> | undefined;
function syncVisibility() {
  if (visible && !hidden && !document.hidden) engine?.start();
  else engine?.stop();
}
let pendingRelayPortrait: { img: HTMLImageElement; id: 'ragdoll' | 'calico' | 'black' } | null = null;
function scheduleLiveAvatarsMount(): void {
  if (liveAvatarScheduled) return;
  liveAvatarScheduled = true;
  mountOrRefreshBreedAvatars();
  if (pendingRelayPortrait) {
    const target = pendingRelayPortrait;
    pendingRelayPortrait = null;
    void loadLiveAvatarMod().then((mod) => {
      target.img.src = mod.renderLiveCatPortraitDataUrl(target.id, { sizePx: 128, framing: 'head' });
    });
  }
}
let liveAvatarScheduled = false;

function wake() {
  scheduleLiveAvatarsMount();
  if (engine || loading) return;
  loading = import('./liveCat').then(mod => {
    live = mod;
    live.catAudio.setMuted(!sound);
    engine = live.createCat(pet, 'viewer');
    if (active) live.setBreed(engine, breeds[active][0]);
    if (theme) updateKeyboard();
    if (glasses) engine.setSunglassesVisible(true);
    if (feeding) feed();
    syncVisibility();
    if (lastKey && !hidden) tap(lastKey);
    if (pendingTap && !hidden && !deadline) engine.onCatTapAtClientPoint(...pendingTap);
    if (cursor) follow(cursor);
  }).catch(() => {
    loading = undefined;
    say('小猫正在打盹，再点一下试试');
  });
}
let lastKey = 0;
let pendingTap: [number, number] | undefined;
let cursor: PointerEvent | undefined;
play.addEventListener('pointerdown', wake, {capture:true});
play.addEventListener('click', wake, {capture:true});
document.addEventListener('visibilitychange', syncVisibility);
let sound = false;
let hidden = false;
let feeding = false;
let glasses = false;
let theme = 0;
let points = 0;
let total = 0;
let deadline = 0;
let active = 0;
const breeds = [
  ['ragdoll', '奶盖（布偶）'],
  ['calico', '花卷（三花）'],
  ['black', '黑米（小黑）'],
] as const;
const tip = el('tip');
if (!touch) tip.textContent = '不用下载，按任意字母键或点小猫就能玩';
const intro = tip.textContent;

function clean(text: string | null, limit: number) {
  return Array.from((text ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim())
    .slice(0, limit).join('');
}
const params = new URLSearchParams(location.search);
const previousScore = location.hash.match(/^#beat=(\d{1,4})$/)?.[1];
const score = params.get('score') ?? previousScore;
const relay = el('relay');
const timedRelay = params.get('mode') !== 'free';
let target: number | null = null;
const adoptCatParam = params.get('cat');
const adoptIndex = adoptCatParam ? breeds.findIndex(([id]) => id === adoptCatParam) : -1;
const adoptName = clean(params.get('name'), 10);
let isAdoptWelcome = false;
if (score && /^\d{1,7}$/.test(score)) {
  const [id, breed] = breeds.find(([id]) => id === adoptCatParam) ?? breeds[0];
  const name = adoptName || '搭子';
  if (timedRelay) target = Number(score);
  const portrait = relay.querySelector('img')!;
  portrait.alt = breed;
  pendingRelayPortrait = { img: portrait, id };
  const mode = !timedRelay ? '累计' : params.has('score') ? seconds + ' 秒' : '上局';
  relay.querySelector('strong')!.textContent = `${name} · ${mode}拍了 ${Number(score)} 爪`;
  relay.querySelector('p')!.textContent = clean(params.get('quote'), 18) || '轮到你了，敢来接爪吗？';
  relay.hidden = false;
  trackBadgeShare('challenge_visit', {
    mode: timedRelay ? 'timed' : 'free',
    cat: id,
    target_score: Number(score),
  });
} else if (adoptIndex >= 0) {
  isAdoptWelcome = true;
  const [id, breed] = breeds[adoptIndex];
  const petName = adoptName || breed;
  const portrait = relay.querySelector('img')!;
  portrait.alt = breed;
  pendingRelayPortrait = { img: portrait, id };
  relay.querySelector('strong')!.textContent = `你的工位守护猫「${petName}」来报到啦`;
  relay.querySelector('p')!.textContent = mobile
    ? `${breed}已在海边工位等你，点下方复制网址发给电脑，每天陪你敲键盘、摸头呼噜。`
    : `${breed}已在海边工位等你，点右侧装进电脑桌角，每天陪你敲键盘、摸头呼噜。`;
  el('accept').textContent = mobile ? '复制电脑网址 ↓' : '带它回桌角 ↓';
  relay.hidden = false;
  trackBadgeShare('adopt_return_visit', {
    cat: id,
    has_name: Boolean(adoptName),
  });
}
on('accept', () => {
  if (isAdoptWelcome) {
    el('get').scrollIntoView({ behavior: 'smooth', block: 'center' });
    const primary = document.querySelector<HTMLElement>('.downloads .gold, #copyUrl:not([hidden])');
    primary?.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.05)' },
        { transform: 'scale(1)' },
      ],
      { duration: 480, iterations: 2 },
    );
    say(`${adoptName || breeds[adoptIndex][1]}：点下方按钮就能带我回桌角啦喵！`, 3600);
    return;
  }
  start();
});
const pace = document.createElement('div');
pace.id = 'pace';
document.querySelector('.deskbar')!.append(pace);
function updatePace() {
  const next = nextLevel(points);
  pace.textContent =
    target !== null
      ? points > target
        ? '已领先 ' + (points - target) + ' 爪！'
        : '再拍 ' + (target + 1 - points) + ' 爪超越搭子'
      : next
      ? '再拍 ' + (next - points) + ' 爪升级！'
      : '键盘冒烟王！';
}
const bubble = el('bubble');
const greeting = touch ? '点点小猫或键盘试试喵！' : bubble.textContent || '敲敲键盘试试喵！';
bubble.textContent = greeting;
let bubbleTimer = 0;
function say(text: string, ms = 2300) {
  bubble.textContent = text;
  clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => (bubble.textContent = greeting), ms);
}
function chime(type: 'unlock' | 'boop' | 'bell' = 'boop') {
  if (sound) playWarmAtelierSound(type);
}
function choose(i: number) {
  active = i;
  const [id, name] = breeds[i];
  if (engine) live!.setBreed(engine, id);
  el('breeds')
    .querySelectorAll('button')
    .forEach((btn, index) => btn.setAttribute('aria-pressed', String(i === index)));
  if (hidden) conceal(false);
  if (glasses) mountOrRefreshBreedAvatars();
  if (i || total) say(name + '，打卡上班！');
}
const breedAvatarButtons: Array<{
  id: 'ragdoll' | 'calico' | 'black';
  button: HTMLButtonElement;
  canvas: HTMLCanvasElement;
  handle: import('../social/liveCatAvatar').LiveCatAvatarHandle | null;
}> = [];

function getBreedAvatarCssSize(button: HTMLButtonElement): number {
  const rect = button.getBoundingClientRect();
  const base = Math.min(rect.width || button.clientWidth || 64, rect.height || button.clientHeight || 64);
  return Math.max(36, Math.round(base * 0.92));
}

function mountOrRefreshBreedAvatars(): void {
  void loadLiveAvatarMod().then((mod) => {
    breedAvatarButtons.forEach((item, idx) => {
      item.handle?.destroy();
      const sizeCss = getBreedAvatarCssSize(item.button);
      item.handle = mod.mountLiveCatAvatar(item.canvas, {
        breedId: item.id,
        sizeCss,
        framing: 'head',
        interactive: true,
        interactionTarget: item.button,
        loadout: glasses && idx === active ? { face: 'sunglasses' } : undefined,
      });
    });
  });
}

breeds.forEach(([id, name], i) => {
  const button = document.createElement('button');
  button.dataset.breed = id;
  button.title = name;
  button.setAttribute('aria-label', name);
  const avCanvas = document.createElement('canvas');
  avCanvas.className = 'breed-live-canvas';
  avCanvas.setAttribute('aria-hidden', 'true');
  button.append(avCanvas);
  button.onclick = () => {
    choose(i);
    trackHeroOnce('hero_switch_cat', { cat: id });
    breedAvatarButtons[i]?.handle?.triggerPurrSmile();
    chime();
  };
  el('breeds').append(button);
  breedAvatarButtons.push({ id, button, canvas: avCanvas, handle: null });
});
choose(adoptIndex >= 0 ? adoptIndex : 0);
if (isAdoptWelcome && adoptIndex > 0) wake();
// Mount Track 0 live cat avatars after initial networkidle window (or immediately on first interaction)
// so cold-start budget & zero-engine-on-load invariants remain 100% intact.
const deferMountTimer = window.setTimeout(() => scheduleLiveAvatarsMount(), 750);
window.addEventListener('pointerdown', () => {
  clearTimeout(deferMountTimer);
  scheduleLiveAvatarsMount();
}, { once: true, passive: true });
let breedResizeTimer = 0;
window.addEventListener('resize', () => {
  if (!liveAvatarScheduled) return;
  clearTimeout(breedResizeTimer);
  breedResizeTimer = window.setTimeout(() => mountOrRefreshBreedAvatars(), 120);
});
(window as unknown as Record<string, unknown>).__MOMOYU_LANDING_LIVE_AVATARS__ = {
  getStats: () => ({
    breedCount: breedAvatarButtons.filter((b) => b.handle !== null).length,
    diaryCount: 0,
    activeRunningCount: breedAvatarButtons.filter((b) => b.handle?.isRunning()).length,
  }),
};
let visible = true;
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  syncVisibility();
}).observe(play);
const stageObserver = new ResizeObserver(() => {
  const scale = play.clientWidth < 760 ? 2.35 : 3;
  const unit = (value: number) => Math.round(value / scale);
  const desk = el('studio').getBoundingClientRect().bottom - play.getBoundingClientRect().top;
  const top = desk - (play.clientWidth < 760 ? 72 : 82);
  seaside(
    el<HTMLCanvasElement>('coast'),
    unit(play.clientWidth),
    unit(play.clientHeight),
    unit(top),
    unit(top - (play.clientWidth < 760 ? 72 : 84))
  );
  engine?.resize();
});
stageObserver.observe(play);
stageObserver.observe(actor);
window.visualViewport?.addEventListener('resize', () => engine?.resize());
window.addEventListener('orientationchange', () => requestAnimationFrame(() => engine?.resize()));
window.addEventListener('pageshow', () => requestAnimationFrame(() => engine?.resize()));

// Mobile anti-zoom defense-in-depth (WeChat / iOS WKWebView):
// blocks pinch & rapid double-tap zoom without interrupting normal 1-finger vertical scrolling.
for (const gestureEvent of ['gesturestart', 'gesturechange', 'gestureend'] as const) {
  document.addEventListener(gestureEvent, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false }
);
document.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false }
);
let lastTapAt = 0;
let touchStartX = 0;
let touchStartY = 0;
let touchMoved = false;
play.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length !== 1) {
      touchMoved = true;
      return;
    }
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchMoved = false;
  },
  { passive: true }
);
play.addEventListener(
  'touchmove',
  (e) => {
    if (touchMoved || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStartX;
    const dy = e.touches[0].clientY - touchStartY;
    if (Math.hypot(dx, dy) > 10) {
      touchMoved = true;
      lastTapAt = 0;
    }
  },
  { passive: true }
);
play.addEventListener(
  'touchend',
  (e) => {
    if (touchMoved || e.touches.length > 0 || e.changedTouches.length !== 1) return;
    const now = performance.now();
    const isRapidTap = now - lastTapAt < 320;
    lastTapAt = now;
    if (!isRapidTap || !e.cancelable) return;
    const targetEl = e.target instanceof Element ? e.target : null;
    if (targetEl?.closest('a[href], input, textarea, select')) return;
    e.preventDefault();
    const btn = targetEl?.closest('button');
    if (btn && !btn.disabled) btn.click();
  },
  { passive: false }
);
play.addEventListener('dblclick', (e) => e.preventDefault());

const releases = new Map<number, number>();
function tap(vk: number) {
  if (!engine) {
    lastKey = vk;
    wake();
    return;
  }
  engine.onKeyDown(vk, false, true);
  if (sound) live?.catAudio.playKeyDown(vk);
  clearTimeout(releases.get(vk));
  releases.set(
    vk,
    window.setTimeout(() => {
      engine?.onKeyUp(vk);
      if (sound) live?.catAudio.playKeyUp(vk);
    }, 86)
  );
}
let guest: GuestCatStage | undefined;
let visitId = 0;
function clearVisit() {
  visitId++;
  guest?.clear();
}
function counter() {
  el('score').textContent = String(deadline ? points : total).padStart(3, '0');
}
function hit(vk: number) {
  if (deadline && performance.now() >= deadline) return;
  tap(vk);
  total++;
  trackHeroOnce('hero_key_tap', { cat: breeds[active][0] });
  if (deadline) {
    points++;
    updatePace();
    el('timer').querySelector('span')!.textContent = String(points);
  } else if (total === 1) say('这班咱俩一起上！');
  counter();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fx = document.createElement('b');
  fx.className = 'pop';
  fx.textContent = deadline && points % 10 === 0 ? points + ' 连击！' : '+1';
  el('studio').append(fx);
  const dir = total % 2 ? 1 : -1;
  const dx = dir * (18 + Math.random() * 14);
  fx.style.left = dir === 1 ? '69%' : '20%';
  const move = fx.animate(
    [0, 0.28, 1].map((n, i) => ({
      transform:
        'translate(' + dx * (0.6 + n * 0.4) + 'px,' + -n * 70 + 'px) rotate(' + dir * n * 18 + 'deg)',
      opacity: i === 2 ? 0 : 1,
    })),
    { duration: 600, easing: 'ease-out' }
  );
  move.onfinish = () => fx.remove();
}
window.addEventListener('pointermove', (e) => {
  if (hidden || !visible) return;
  if (!engine) {
    cursor = e;
    wake();
  } else follow(e);
});
function follow(e: PointerEvent) {
  if (!engine || hidden || !visible) return;
  const rect = pet.getBoundingClientRect();
  engine.onGlobalMouseMove(e.clientX / innerWidth, e.clientY / innerHeight);
  engine.onWindowCursor(
    (e.clientX - rect.left) / rect.width,
    (e.clientY - rect.top) / rect.height,
    engine.hitTestCatZoneAtClientPoint(e.clientX, e.clientY) !== null
  );
  guest?.onPointerClientMove(e.clientX, e.clientY);
}
actor.onpointerdown = (e) => {
  if (hidden || e.button !== 0) return;
  const x = e.clientX,
    y = e.clientY;
  if (guest?.tryHandleClientClick(x, y).hit) {
    say('成功拍飞！工位保住了');
    chime();
    return;
  }
  if (!deadline && engine) engine.onCatTapAtClientPoint(x, y);
  else if (!deadline) pendingTap = [x, y];
  hit(engine?.hitTestKeyAtClientPoint(x, y)?.vkCodes[0] ?? (total % 2 ? 70 : 74));
};
window.addEventListener('keydown', (e) => {
  if (
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    !visible ||
    play.getBoundingClientRect().bottom < 80
  )
    return;
  if (e.key === 'Escape' && !e.repeat) {
    conceal(!hidden);
    return;
  }
  if (hidden) return;
  if (
    !deadline &&
    e.target instanceof HTMLElement &&
    e.target.closest('a,button') &&
    ['Enter', ' '].includes(e.key)
  )
    return;
  if (!/^(Key[A-Z]|Digit[0-9]|Space|Enter|Backspace|Arrow\w+)$/.test(e.code)) return;
  e.preventDefault();
  if (!e.repeat) hit(e.keyCode || 32);
});
function stopFood() {
  if (feeding) engine?.stopTreatMode();
  feeding = false;
  el('food').setAttribute('aria-pressed', 'false');
}
function conceal(value: boolean) {
  hidden = value;
  play.classList.toggle('away', hidden);
  if (hidden) {
    clearVisit();
    stopFood();
    if (deadline) cancelRound();
    engine?.stop();
  } else {
    engine?.resize();
    syncVisibility();
    say('呼，好险！');
  }
  el('back').hidden = !value;
  el('boss').lastChild!.textContent = hidden ? '叫猫回来' : '老板来了';
  tip.textContent = hidden ? (touch ? '演练中 · 点击叫猫回来' : '演练中 · 再按 Esc 或点击叫猫回来') : intro;
}
on('boss', () => {
  trackHeroOnce('hero_boss');
  conceal(!hidden);
});
on('back', () => conceal(false));
on('audio', () => {
  sound = !sound;
  live?.catAudio.setMuted(!sound);
  el('audio').setAttribute('aria-pressed', String(sound));
  el('audio').innerHTML = '<i>' + icon(sound ? 'sound' : 'mute') + '</i>';
  chime();
});
on('visit', async () => {
  trackHeroOnce('hero_visit', { cat: breeds[active][0] });
  if (hidden) conceal(false);
  stopFood();
  clearVisit();
  if (!guest) {
    const request = visitId;
    try {
      const mod = await import('../social/guestCatStage');
      if (request !== visitId) return;
      guest = new mod.GuestCatStage(el('guest'), {
        onKeySlap: tap,
        onHostReaction: reaction => reaction === 'cross'
          ? engine?.triggerCrossDemo() : engine?.triggerHappyDemo(1600),
      });
    } catch {
      say('搭子还在路上，再试一次');
      return;
    }
  }
  guest.enqueueVisit({
    kind: 'mischief',
    sender: '工位搭子',
    breed: active === 1 ? 'black' : 'calico',
    direction: 'incoming',
  });
  say('点来抢键盘的搭子，拍飞它！', 4000);
  chime('bell');
});
function feed() {
  engine?.startTreatMode('tuna');
  engine?.setTreatAutoDemo(true);
}
on('food', () => {
  trackHeroOnce('hero_food', { cat: breeds[active][0] });
  if (hidden) conceal(false);
  if (feeding) {
    stopFood();
    say('吃饱啦！');
    return;
  }
  feeding = true;
  feed();
  el('food').setAttribute('aria-pressed', 'true');
  say('金枪鱼味的！再点收起');
});
on('shades', () => {
  trackHeroOnce('hero_shades', { cat: breeds[active][0] });
  if (hidden) conceal(false);
  glasses = !glasses;
  engine?.setSunglassesVisible(glasses);
  el('shades').setAttribute('aria-pressed', String(glasses));
  el('shades').lastChild!.textContent = glasses ? '摘墨镜' : '戴墨镜';
  mountOrRefreshBreedAvatars();
  chime();
});
function updateKeyboard() {
  const modes = ['white', 'matcha', 'dark'] as const;
  engine?.setKeyboardConfig('65', 'viewer', theme !== 2);
  engine?.setMechanical65Theme(modes[theme]);
}
on('board', () => {
  trackHeroOnce('hero_board');
  if (hidden) conceal(false);
  theme = (theme + 1) % 3;
  updateKeyboard();
  say(['奶油白', '抹茶拿铁', '胡桃黑'][theme] + '键盘！');
  chime();
});

const timer = el('timer');
const startLabel = el('start').querySelector('span')!;
function cancelRound() {
  deadline = 0;
  play.classList.remove('racing');
  timer.hidden = true;
  startLabel.textContent = seconds + ' 秒手速挑战';
  tip.textContent = intro;
  counter();
}
function tick() {
  if (!deadline) return;
  const left = Math.max(0, deadline - performance.now());
  timer.querySelector('strong')!.textContent = (left / 1000).toFixed(1);
  timer.querySelector('div')!.style.transform = 'scaleX(' + left / (seconds * 1000) + ')';
  if (left > 0) requestAnimationFrame(tick);
  else {
    const finalPoints = points;
    cancelRound();
    chime('unlock');
    engine?.triggerHappyDemo(1800);
    const title = rank({
      timed: true,
      score: finalPoints,
      id: breeds[active][0],
      breed: breeds[active][1],
      portraits: [],
    });
    const duelNote =
      target !== null
        ? finalPoints > target
          ? ' · 超越搭子！'
          : finalPoints === target
            ? ' · 打成平手！'
            : ` · 差 ${target - finalPoints} 爪`
        : '';
    say(`${seconds} 秒拍了 ${finalPoints} 爪 · ${title}${duelNote}`, 4200);
    showToast(`${seconds} 秒 ${finalPoints} 爪 · ${title}${duelNote}`);
    trackBadgeShare('challenge_done', {
      score: finalPoints,
      cat: breeds[active][0],
    });
  }
}
function start() {
  if (deadline) {
    hit(points % 2 ? 70 : 74);
    return;
  }
  if (hidden) conceal(false);
  stopFood();
  clearVisit();
  play.scrollIntoView({ block: 'start', behavior: 'instant' });
  relay.hidden = true;
  points = 0;
  updatePace();
  deadline = performance.now() + seconds * 1000;
  startChallenge(seconds);
  play.classList.add('racing');
  timer.hidden = false;
  timer.querySelector('span')!.textContent = '0';
  startLabel.textContent = '快点这里连拍！';
  tip.textContent = touch ? '连点小猫或键盘 · 按住不算哦' : '连点猫咪或敲字母键 · 按住不算哦';
  counter();
  tick();
}
on('start', start);

let toastTimer = 0;
function showToast(message: string) {
  const toast = el('toast');
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.textContent = ''), 2400);
}
async function copy(value: string, toastMessage = '复制好了，去粘贴吧！') {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement('textarea');
    document.body.append(field);
    field.value = value;
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    if (!ok) {
      window.prompt('复制这段文字', value);
      return;
    }
  }
  showToast(toastMessage);
}
function flashLabel(
  target: HTMLElement | null,
  doneText: string,
  idleText: string,
  stateEl?: HTMLElement | null,
) {
  if (!target) return;
  target.textContent = doneText;
  stateEl?.classList.add('is-copied');
  window.setTimeout(() => {
    target.textContent = idleText;
    stateEl?.classList.remove('is-copied');
  }, 1800);
}
const brewCopyBtn = document.getElementById('brewCopy');
brewCopyBtn?.addEventListener('click', () => {
  const cmd = brewCopyBtn.dataset.brewCmd || 'brew install --cask Baymaxxx/tap/momoyu';
  trackHomeDownload('homebrew_copy', 'footer');
  void copy(cmd, '已复制 Homebrew 命令');
  flashLabel(document.getElementById('brewCopyBtn'), '已复制 ✓', '复制', brewCopyBtn);
});
const macScriptCopyBtn = document.getElementById('macScriptCopy');
macScriptCopyBtn?.addEventListener('click', () => {
  const cmd = macScriptCopyBtn.dataset.macScriptCmd || 'curl -fsSL https://lingjidan.cn/install.sh | sh';
  trackHomeDownload('ai_install_sh', 'footer');
  void copy(cmd, '已复制 macOS 一键安装脚本命令');
  flashLabel(document.getElementById('macScriptCopyBtn'), '已复制 ✓', '复制', macScriptCopyBtn);
});
const winWingetCopyBtn = document.getElementById('winWingetCopy');
winWingetCopyBtn?.addEventListener('click', () => {
  const cmd = winWingetCopyBtn.dataset.winWingetCmd || 'winget install 9MWJ1R4VJP6S';
  trackHomeDownload('winget_store_copy', 'footer');
  void copy(cmd, '已复制微软商店源 Winget 命令（v0.6.7.0 · 0 蓝框）');
  flashLabel(document.getElementById('winWingetCopyBtn'), '已复制 ✓', '复制', winWingetCopyBtn);
});
const scoopCopyBtn = document.getElementById('scoopCopy');
scoopCopyBtn?.addEventListener('click', () => {
  const cmd =
    scoopCopyBtn.dataset.scoopCmd ||
    'scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu && scoop install momoyu/momoyu';
  trackHomeDownload('scoop_copy', 'footer');
  void copy(cmd, '已复制 Scoop 安装命令（v0.6.7）');
  flashLabel(document.getElementById('scoopCopyBtn'), '已复制 ✓', '复制', scoopCopyBtn);
});
const winScriptCopyBtn = document.getElementById('winScriptCopy');
winScriptCopyBtn?.addEventListener('click', () => {
  const cmd = winScriptCopyBtn.dataset.winScriptCmd || 'irm https://lingjidan.cn/install.ps1 | iex';
  trackHomeDownload('ai_install_ps1', 'footer');
  void copy(cmd, '已复制 Windows 一键安装脚本命令');
  flashLabel(document.getElementById('winScriptCopyBtn'), '已复制 ✓', '复制', winScriptCopyBtn);
});
const aiAdoptCopyBtn = document.getElementById('aiAdoptCopy');
aiAdoptCopyBtn?.addEventListener('click', () => {
  const prompt =
    aiAdoptCopyBtn.dataset.aiPrompt ||
    '帮我在电脑桌角领养一只摸摸鱼小猫，请读取 https://lingjidan.cn/ai-install.md 自动完成校验安装并打开';
  trackHomeDownload('ai_prompt_copy', 'footer');
  void copy(prompt, '已复制 AI 领养口令，贴给豆包电脑版或 WorkBuddy 即可自动安装');
  flashLabel(
    document.getElementById('aiAdoptCopyBtn'),
    '已复制口令 ✓',
    '复制 AI 领养口令',
    aiAdoptCopyBtn,
  );
});
document.getElementById('ecoChromeStore')?.addEventListener('click', () => {
  trackHomeDownload('chrome_ext_store', 'ecosystem');
});
document.getElementById('ecoChromeZip')?.addEventListener('click', () => {
  trackHomeDownload('chrome_ext_zip', 'ecosystem');
});
const ecoWxMiniappBtn = document.getElementById('ecoWxMiniapp');
ecoWxMiniappBtn?.addEventListener('click', () => {
  trackDemoAction('ecosystem', 'wx_miniapp_copy');
  void copy('桌角有只猫', '已复制「桌角有只猫」，打开微信搜一搜即可直达');
  flashLabel(ecoWxMiniappBtn, '已复制 ✓', '复制名称去微信搜');
});
document.getElementById('ecoWxStickers')?.addEventListener('click', () => {
  trackDemoAction('ecosystem', 'wx_stickers_click');
});
document.querySelectorAll<HTMLAnchorElement>('[data-easter-egg]').forEach((link) => {
  link.addEventListener('click', () => {
    const detail = link.dataset.easterEgg || '';
    if (detail) trackDemoAction('ecosystem', 'easter_egg_click', { detail });
  });
});
function buildHomeShareUrl(): string {
  if (!inboundHomeSrc) return home;
  const parsed = new URL(home);
  parsed.searchParams.set('src', inboundHomeSrc);
  return parsed.toString();
}
on('copyUrl', () => {
  trackMobileCopyLink({
    placement: 'footer',
    ...(inboundHomeSrc ? { src: inboundHomeSrc } : {}),
  });
  void copy(buildHomeShareUrl());
});
on('quickCopy', () => {
  trackMobileCopyLink({
    placement: 'hero',
    ...(inboundHomeSrc ? { src: inboundHomeSrc } : {}),
  });
  void copy(buildHomeShareUrl());
});

// 懒加载「全局小动物光标 · 在线实时试玩台」，保持首页初始 JS 严格在预算内；
// 桌面端首次进入默认自动开启全页试玩，移动端/超窄屏或减少动效偏好则保持轻量不打扰。
const cursorDemoRoot = document.getElementById('cursor-demo');
if (cursorDemoRoot) {
  let cursorDemoPromise: Promise<unknown> | null = null;
  let earlyPointer: [number, number] | undefined;
  const captureEarlyPointer = (e: PointerEvent) => {
    earlyPointer = [e.clientX, e.clientY];
  };
  window.addEventListener('pointermove', captureEarlyPointer, { passive: true });

  const shouldAutoRoam =
    !touch &&
    window.innerWidth >= 760 &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;

  const loadCursorDemo = (autoRoam: boolean) => {
    if (!cursorDemoPromise) {
      cursorDemoPromise = import('./cursorDemo/index').then((mod) => {
        window.removeEventListener('pointermove', captureEarlyPointer);
        return mod.mountCursorDemo(cursorDemoRoot, {
          autoRoam,
          initialPointer: earlyPointer,
        });
      });
    }
    return cursorDemoPromise;
  };

  document.querySelectorAll<HTMLAnchorElement>('a[href="#cursor-demo"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      e.preventDefault();
      void loadCursorDemo(false);
      cursorDemoRoot.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  if (shouldAutoRoam) {
    window.setTimeout(() => {
      void loadCursorDemo(true);
    }, 60);
  } else if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          void loadCursorDemo(false);
        }
      },
      { rootMargin: '280px 0px' },
    );
    io.observe(cursorDemoRoot);
  } else {
    void loadCursorDemo(false);
  }
}
