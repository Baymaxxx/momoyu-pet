import './style.css';
import { initWebAnalytics, trackBadgeShare, trackWebEvent } from '../analytics/webAnalytics';
import { seaside } from '../landing-astra/scene';
import {
  buildAdoptHandoverUrl,
  buildDesktopAdoptHref,
  getSrcWelcomeCopy,
  resolveInitialBreedId,
  sanitizeAdoptSrc,
} from './attribution';
import { detectCatBrowserEnv, getMobileCrossDeviceGuide } from './handoverUx';
import type { AdoptBreedId, AdoptCardTheme } from './card';

initWebAnalytics({ pagePath: '/cat/' });

interface BreedSpec {
  id: AdoptBreedId;
  name: string;
  trait: string;
  art: string;
  purrLines: string[];
}

const BREEDS: BreedSpec[] = [
  {
    id: 'ragdoll',
    name: '奶盖（布偶猫）',
    trait: '温柔治愈派',
    art: '',
    purrLines: [
      '呼噜噜…今天也在认真陪你喵',
      '被你摸头啦，奶盖给你呼噜充电 +100%',
      '键盘敲累了？先把脑袋借你靠一下',
      '软乎乎贴贴，坏心情全部拍飞！',
    ],
  },
  {
    id: 'calico',
    name: '花卷（三花猫）',
    trait: '搞事社牛派',
    art: '',
    purrLines: [
      '喵呜～再坚持一下就到饭点啦！',
      '快去叫工位搭子，我要去她屏幕串门',
      '呼噜呼噜，夸我可爱我就帮你盯老板',
      '摸一下不够，再多摸两下喵！',
    ],
  },
  {
    id: 'black',
    name: '黑米（小黑猫）',
    trait: '体面摆烂派',
    art: '',
    purrLines: [
      '哼…才不是因为喜欢才呼噜的喵',
      '别怕，这班有我蹲桌角替你扛着',
      '大绿眼睛盯紧了，今天准点下班！',
      '勉强让你再摸一下脑门吧，呼噜～',
    ],
  },
];

const FUNNY_NAMES = [
  '冰美式',
  '准点下班',
  '摸鱼大王',
  '小鱼干',
  '年终奖',
  '旺财本喵',
];

const MOTTOS = [
  '在公司不能养真猫，只好在桌角偷偷养你',
  '开会别慌，桌角有猫陪我一起敲键盘',
  '工资照领，猫猫照撸，心情绝不内耗',
  '今天也在认真上班，全靠小猫呼噜续命',
  '欢迎工位搭子来串门，摸头免费喵',
  '不开心就戳戳猫头，烦恼立刻拍飞',
];

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const stageWrap = el<HTMLDivElement>('stageWrap');
const stageCoast = el<HTMLCanvasElement>('stageCoast');
const catBubble = el<HTMLDivElement>('catBubble');
const petBtn = el<HTMLButtonElement>('petBtn');
const catImg = el<HTMLImageElement>('catImg');
const tapHint = el<HTMLSpanElement>('tapHint');
const particles = el<HTMLDivElement>('particles');
const breedBadge = el<HTMLSpanElement>('breedBadge');
const purrCountEl = el<HTMLElement>('purrCount');
const breedPicker = el<HTMLDivElement>('breedPicker');
const srcWelcomeEl = document.getElementById('srcWelcome') as HTMLParagraphElement | null;
const heroGenerateBtn = document.getElementById('heroGenerateBtn') as HTMLButtonElement | null;
const heroCopyTokenBtn = document.getElementById('heroCopyTokenBtn') as HTMLButtonElement | null;

const catNameInput = el<HTMLInputElement>('catName');
const nameChips = el<HTMLDivElement>('nameChips');
const catMottoInput = el<HTMLInputElement>('catMotto');
const mottoChips = el<HTMLDivElement>('mottoChips');
const handoverName = el<HTMLElement>('handoverName');
const handoverBreed = el<HTMLElement>('handoverBreed');
const tokenPreview = el<HTMLDivElement>('tokenPreview');
const desktopAdoptLink = el<HTMLAnchorElement>('desktopAdoptLink');

const soundToggle = el<HTMLButtonElement>('soundToggle');
const soundLabel = el<HTMLSpanElement>('soundLabel');
const certDialog = el<HTMLDialogElement>('certDialog');
const certPreviewWrap = document.getElementById('certPreviewWrap') as HTMLDivElement | null;
const certImg = el<HTMLImageElement>('certImg');
const downloadCert = el<HTMLAnchorElement>('downloadCert');
const certSaveFallbackTip = document.getElementById('certSaveFallbackTip') as HTMLDivElement | null;
const certMobileBridgeTip = document.getElementById('certMobileBridgeTip') as HTMLDivElement | null;
const mobileBridgeTip = document.getElementById('mobileBridgeTip') as HTMLDivElement | null;
const mobileBridgeBadge = document.getElementById('mobileBridgeBadge') as HTMLSpanElement | null;
const mobileBridgeHeadline = document.getElementById('mobileBridgeHeadline') as HTMLParagraphElement | null;
const mobileBridgeSub = document.getElementById('mobileBridgeSub') as HTMLParagraphElement | null;
const copyFallbackTip = document.getElementById('copyFallbackTip') as HTMLDivElement | null;
const badgeExportFallbackTip = document.getElementById('badgeExportFallbackTip') as HTMLDivElement | null;
const toastEl = el<HTMLDivElement>('toast');

const browserEnv = detectCatBrowserEnv(
  navigator.userAgent || '',
  typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0,
  window.innerWidth || 1280,
);
const mobileGuide = getMobileCrossDeviceGuide(browserEnv);

// 轻量化 Web Audio 暖呼噜声（零外部 mp3 依赖，仅用户点击触发）
let audioCtx: AudioContext | null = null;
let soundOn = true;

function playPurrSound() {
  if (!soundOn) return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const now = audioCtx.currentTime;

    // 温柔低频呼噜震动 + 轻快猫铃
    const osc = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(142, now + 0.14);
    lfo.frequency.setValueAtTime(26, now);
    lfoGain.gain.setValueAtTime(18, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.24);
    lfo.stop(now + 0.24);

    const bell = audioCtx.createOscillator();
    const bellGain = audioCtx.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(660, now + 0.02);
    bell.frequency.exponentialRampToValueAtTime(880, now + 0.11);
    bellGain.gain.setValueAtTime(0.001, now + 0.02);
    bellGain.gain.linearRampToValueAtTime(0.045, now + 0.04);
    bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    bell.connect(bellGain);
    bellGain.connect(audioCtx.destination);
    bell.start(now + 0.02);
    bell.stop(now + 0.18);
  } catch {
    // 静音降级，不影响任何交互
  }
}

soundToggle.addEventListener('click', () => {
  soundOn = !soundOn;
  soundToggle.setAttribute('aria-pressed', String(soundOn));
  soundLabel.textContent = soundOn ? '呼噜声' : '已静音';
});

// 绘制海边背景画布（切到海边晴空主题时显现）
seaside(stageCoast, 260, 168, 168, 114);

let selectedIndex = 0;
let nameIdx = 0;
let mottoIdx = 0;
let purrs = 0;
let cardTheme: AdoptCardTheme = 'paper';
let toastTimer = 0;
const serial = `MMY-${String(Math.floor(1000 + Math.random() * 9000))}`;
const urlParams = new URLSearchParams(location.search);
const rawUrlSrc = urlParams.get('src');
const inboundSrc = sanitizeAdoptSrc(rawUrlSrc);

if (mobileGuide && mobileBridgeTip) {
  mobileBridgeTip.hidden = false;
  mobileBridgeTip.dataset.mode = mobileGuide.mode;
  if (mobileBridgeBadge) mobileBridgeBadge.textContent = mobileGuide.badge;
  if (mobileBridgeHeadline) mobileBridgeHeadline.textContent = mobileGuide.headline;
  if (mobileBridgeSub) mobileBridgeSub.textContent = mobileGuide.subtext;
}
if (mobileGuide && certMobileBridgeTip) {
  certMobileBridgeTip.hidden = false;
  certMobileBridgeTip.dataset.mode = mobileGuide.mode;
  certMobileBridgeTip.textContent = mobileGuide.compactText;
}

// 外部带入 ?src= 时，完整透传到页内站内跳转链接
if (rawUrlSrc && rawUrlSrc.trim()) {
  document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    if (anchor.id === 'desktopAdoptLink' || anchor.id === 'downloadCert') return;
    const rawHref = anchor.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) return;
    try {
      const parsed = new URL(rawHref, window.location.href);
      if (parsed.origin !== window.location.origin) return;
      parsed.searchParams.set('src', inboundSrc);
      anchor.href = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {}
  });
}

// 首屏立即渲染 Track 0 完整活猫三品种立绘（不依赖切到「自家猫工牌」Tab）
let breedArtsPromise: Promise<void> | null = null;
function ensureBreedArtsReady(): Promise<void> {
  if (!breedArtsPromise) {
    breedArtsPromise = import('../social/liveCatAvatar')
      .then((mod) => {
        BREEDS.forEach((b) => {
          b.art = mod.renderLiveCatPortraitDataUrl(b.id, { sizePx: 320, framing: 'none' });
        });
        document.querySelectorAll<HTMLImageElement>('img[data-adopt-breed]').forEach((img) => {
          const id = img.dataset.adoptBreed;
          const found = BREEDS.find((b) => b.id === id);
          if (found?.art) img.src = found.art;
        });
        if (BREEDS[selectedIndex]?.art) {
          catImg.src = BREEDS[selectedIndex].art;
        }
      })
      .catch(() => {
        // 静默降级
      });
  }
  return breedArtsPromise;
}

function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function cleanText(raw: string, limit: number): string {
  return Array.from(raw.replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, limit).join('');
}

function currentCatName(): string {
  return cleanText(catNameInput.value, 8) || FUNNY_NAMES[0];
}

function currentMotto(): string {
  return cleanText(catMottoInput.value, 24) || MOTTOS[0];
}

function buildAdoptUrl(): string {
  const breed = BREEDS[selectedIndex];
  return buildAdoptHandoverUrl({
    breedId: breed.id,
    catName: currentCatName(),
    src: inboundSrc,
  });
}

function buildHandoverMessage(): string {
  const breed = BREEDS[selectedIndex];
  const name = currentCatName();
  const url = buildAdoptUrl();
  return `我领养了一只工位守护猫「${name}」（${breed.name}）！明天到公司用电脑点开直接带回桌角：\n${url}`;
}

function syncDerivedUi() {
  const breed = BREEDS[selectedIndex];
  const name = currentCatName();
  handoverName.textContent = name;
  handoverBreed.textContent = breed.name;
  tokenPreview.textContent = buildHandoverMessage();
  desktopAdoptLink.href = buildDesktopAdoptHref({
    breedId: breed.id,
    catName: name,
    src: inboundSrc,
  });
}

function spawnHearts() {
  const colors = ['#e46835', '#ffcf46', '#ff8266'];
  for (let i = 0; i < 3; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.classList.add('heart-pop');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute(
      'd',
      'M12 21s-7-4.5-9.2-8.7C1 9 2.8 5 6.4 5c2.2 0 3.7 1.2 4.6 2.6C11.9 6.2 13.4 5 15.6 5 19.2 5 21 9 19.2 12.3 17 16.5 12 21 12 21z',
    );
    path.setAttribute('fill', colors[i % colors.length]);
    path.setAttribute('stroke', '#27201b');
    path.setAttribute('stroke-width', '2');
    svg.appendChild(path);

    const spread = (i - 1) * 44 + (Math.random() * 26 - 13);
    svg.style.setProperty('--x0', `${spread * 0.25}px`);
    svg.style.setProperty('--y0', '0px');
    svg.style.setProperty('--x1', `${spread}px`);
    svg.style.setProperty('--y1', `${-76 - Math.random() * 34}px`);
    svg.style.setProperty('--r0', `${(Math.random() - 0.5) * 20}deg`);
    svg.style.setProperty('--r1', `${(Math.random() - 0.5) * 34}deg`);
    particles.appendChild(svg);
    window.setTimeout(() => svg.remove(), 900);
  }
}

const TRANSPARENT_PLACEHOLDER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1'/%3E";

function selectBreed(idx: number, announce = true) {
  selectedIndex = idx;
  const breed = BREEDS[idx];
  catImg.src = breed.art || TRANSPARENT_PLACEHOLDER;
  catImg.alt = breed.name;
  breedBadge.textContent = `${breed.name} · ${breed.trait}`;
  if (announce) {
    catBubble.textContent = breed.purrLines[0];
  }
  breedPicker.querySelectorAll<HTMLButtonElement>('.breed-card').forEach((btn, i) => {
    btn.setAttribute('aria-checked', String(i === idx));
  });
  if (srcWelcomeEl) {
    const welcomeCopy = getSrcWelcomeCopy(inboundSrc, breed.id);
    if (welcomeCopy) {
      srcWelcomeEl.textContent = welcomeCopy;
      srcWelcomeEl.hidden = false;
    } else {
      srcWelcomeEl.hidden = true;
    }
  }
  syncDerivedUi();
}

// 渲染三猫选择器
BREEDS.forEach((b, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'breed-card';
  btn.setAttribute('role', 'radio');
  btn.setAttribute('aria-checked', String(idx === 0));
  btn.innerHTML = `<img data-adopt-breed="${b.id}" src="${b.art || TRANSPARENT_PLACEHOLDER}" alt="${b.name}" decoding="async" /><b>${b.name}</b><span>${b.trait}</span>`;
  btn.addEventListener('click', () => {
    selectBreed(idx);
    playPurrSound();
    spawnHearts();
  });
  breedPicker.appendChild(btn);
});

// 渲染高梗推荐猫名
FUNNY_NAMES.forEach((n, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip-btn';
  btn.textContent = n;
  btn.addEventListener('click', () => {
    nameIdx = idx;
    catNameInput.value = n;
    highlightChips(nameChips, n);
    syncDerivedUi();
  });
  nameChips.appendChild(btn);
});

// 渲染快捷工位宣言
MOTTOS.forEach((m, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip-btn';
  btn.textContent = m;
  btn.addEventListener('click', () => {
    mottoIdx = idx;
    catMottoInput.value = m;
    highlightChips(mottoChips, m);
  });
  mottoChips.appendChild(btn);
});

function highlightChips(container: HTMLElement, value: string) {
  container.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.textContent === value);
  });
}

// 默认值 & URL 参数预填
const initCatParam = urlParams.get('cat');
const initBreedId = resolveInitialBreedId(initCatParam, inboundSrc);
const initBreedIdx = BREEDS.findIndex((b) => b.id === initBreedId);
const initNameParam = cleanText(urlParams.get('name') || '', 8);

catNameInput.value = initNameParam || FUNNY_NAMES[0];
catMottoInput.value = MOTTOS[0];
highlightChips(nameChips, catNameInput.value);
highlightChips(mottoChips, catMottoInput.value);
selectBreed(initBreedIdx >= 0 ? initBreedIdx : 0, false);
void ensureBreedArtsReady();

catNameInput.addEventListener('input', () => {
  highlightChips(nameChips, catNameInput.value.trim());
  syncDerivedUi();
});
catMottoInput.addEventListener('input', () => {
  highlightChips(mottoChips, catMottoInput.value.trim());
});

el<HTMLButtonElement>('shuffleName').addEventListener('click', () => {
  nameIdx = (nameIdx + 1) % FUNNY_NAMES.length;
  catNameInput.value = FUNNY_NAMES[nameIdx];
  highlightChips(nameChips, catNameInput.value);
  syncDerivedUi();
});

el<HTMLButtonElement>('shuffleMotto').addEventListener('click', () => {
  mottoIdx = (mottoIdx + 1) % MOTTOS.length;
  catMottoInput.value = MOTTOS[mottoIdx];
  highlightChips(mottoChips, catMottoInput.value);
});

// 戳猫头呼噜冒爱心
let boopTimer = 0;
petBtn.addEventListener('click', () => {
  purrs += 1;
  purrCountEl.textContent = String(purrs);
  const breed = BREEDS[selectedIndex];
  catBubble.textContent = breed.purrLines[(purrs - 1) % breed.purrLines.length];
  tapHint.textContent = purrs >= 5 ? '呼噜超满足～' : '再戳一下喵';
  petBtn.classList.remove('boop');
  void petBtn.offsetWidth;
  petBtn.classList.add('boop');
  clearTimeout(boopTimer);
  boopTimer = window.setTimeout(() => petBtn.classList.remove('boop'), 170);
  playPurrSound();
  spawnHearts();
  if (purrs === 1 || purrs === 5) {
    trackBadgeShare('cat_pet_purr', { cat: breed.id, purrs });
  }
});

// 双底色切换
document.querySelectorAll<HTMLButtonElement>('[data-card-theme]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextTheme = btn.dataset.cardTheme as AdoptCardTheme;
    cardTheme = nextTheme;
    stageWrap.dataset.theme = nextTheme;
    document.querySelectorAll<HTMLButtonElement>('[data-card-theme]').forEach((b) => {
      const active = b.dataset.cardTheme === nextTheme;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  });
});

// 懒加载 Canvas 生成高清 3:4 工位养猫证 PNG
const generateBtn = el<HTMLButtonElement>('generateBtn');
generateBtn.addEventListener('click', async () => {
  generateBtn.disabled = true;
  if (heroGenerateBtn) heroGenerateBtn.disabled = true;
  const origText = generateBtn.textContent;
  const origHeroText = heroGenerateBtn?.textContent ?? null;
  generateBtn.textContent = '正在盖章生成养猫证…';
  if (heroGenerateBtn) heroGenerateBtn.textContent = '正在盖章生成…';
  try {
    await ensureBreedArtsReady();
    const breed = BREEDS[selectedIndex];
    if (breed.art && catImg.src !== breed.art) {
      catImg.src = breed.art;
    }
    if (!catImg.complete || catImg.naturalWidth === 0) {
      await catImg.decode().catch(() => {});
    }
    const { renderAdoptCertificate } = await import('./card');
    const today = new Date();
    const adoptedDate = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
    const dataUrl = renderAdoptCertificate({
      breedId: breed.id,
      breedName: breed.name,
      trait: breed.trait,
      catName: currentCatName(),
      motto: currentMotto(),
      purrs,
      theme: cardTheme,
      portrait: catImg,
      serial,
      adoptedDate,
    });
    certImg.src = dataUrl;
    downloadCert.href = dataUrl;
    downloadCert.download = `工位养猫证-${currentCatName()}.png`;
    if (certSaveFallbackTip) {
      certSaveFallbackTip.hidden = true;
      certSaveFallbackTip.textContent = '';
    }
    if (browserEnv.isInAppWebView) {
      downloadCert.textContent = '长按上方养猫证图片保存';
    } else {
      downloadCert.textContent = '保存养猫证 PNG';
    }
    if (typeof certDialog.showModal === 'function') {
      certDialog.showModal();
    } else {
      certDialog.setAttribute('open', '');
    }
    trackBadgeShare('cat_cert_generate', {
      cat: breed.id,
      theme: cardTheme,
      purrs,
      src: inboundSrc,
      browser: browserEnv.browser,
    });
  } catch {
    showToast('生成遇到一点小波动，请再点一次试试');
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = origText;
    if (heroGenerateBtn) {
      heroGenerateBtn.disabled = false;
      if (origHeroText !== null) heroGenerateBtn.textContent = origHeroText;
    }
  }
});

heroGenerateBtn?.addEventListener('click', () => {
  generateBtn.click();
});

heroCopyTokenBtn?.addEventListener('click', () => {
  void copyHandoverToken('cat_adopt_hero');
});

function showCertSaveFallback(reason: string) {
  if (certSaveFallbackTip) {
    certSaveFallbackTip.hidden = false;
    certSaveFallbackTip.textContent = browserEnv.isWechat
      ? '微信内置浏览器不支持直接下载图片：请长按上方养猫证 → 保存到相册；也可点右上角「··· → 收藏」回电脑一键接猫。'
      : browserEnv.isXiaohongshu
        ? '小红书内置浏览器不支持直接下载图片：请长按上方养猫证保存，或直接截图留存，回电脑搜「摸摸鱼桌宠」接猫。'
        : '当前浏览器限制直接保存图片：请长按或右键上方养猫证图片 → 另存为图片。';
  }
  if (certPreviewWrap) {
    certPreviewWrap.classList.remove('pulse-hint');
    void certPreviewWrap.offsetWidth;
    certPreviewWrap.classList.add('pulse-hint');
  }
  trackBadgeShare('save_card_fallback', {
    cat: BREEDS[selectedIndex].id,
    page: 'cat_adopt',
    theme: cardTheme,
    browser: browserEnv.browser,
    reason,
    src: inboundSrc,
  });
  showToast('请长按上方养猫证图片即可保存到相册！');
}

downloadCert.addEventListener('click', (e) => {
  const catId = BREEDS[selectedIndex].id;
  const baseProps = {
    cat: catId,
    page: 'cat_adopt',
    theme: cardTheme,
    browser: browserEnv.browser,
    src: inboundSrc,
  };
  trackBadgeShare('save_card_click', baseProps);
  const href = downloadCert.getAttribute('href') || '';
  if (!href.startsWith('data:image/')) {
    e.preventDefault();
    showCertSaveFallback('empty_data_url');
    return;
  }
  if (browserEnv.isInAppWebView) {
    e.preventDefault();
    showCertSaveFallback('inapp_webview');
    return;
  }
  try {
    if (!('download' in HTMLAnchorElement.prototype)) {
      e.preventDefault();
      showCertSaveFallback('download_attr_unsupported');
      return;
    }
    trackBadgeShare('save_card_success', baseProps);
    trackBadgeShare('save_card', baseProps);
    showToast('养猫证已开始保存，发群 @ 搭子一起领猫吧！');
  } catch {
    e.preventDefault();
    showCertSaveFallback('download_error');
  }
});

el<HTMLButtonElement>('closeDialog').addEventListener('click', () => {
  if (typeof certDialog.close === 'function') certDialog.close();
  else certDialog.removeAttribute('open');
});
certDialog.addEventListener('click', (e) => {
  if (e.target === certDialog) {
    if (typeof certDialog.close === 'function') certDialog.close();
    else certDialog.removeAttribute('open');
  }
});

function highlightTokenBoxForManualCopy() {
  tokenPreview.classList.remove('pulse-hint');
  void tokenPreview.offsetWidth;
  tokenPreview.classList.add('pulse-hint');
  try {
    const sel = window.getSelection();
    if (sel && document.createRange) {
      const range = document.createRange();
      range.selectNodeContents(tokenPreview);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  } catch {}
}

// 一键复制专属领养口令（兼容微信 / 小红书内置浏览器优雅降级与分段匿名埋点）
async function copyHandoverToken(placement: string) {
  const msg = buildHandoverMessage();
  const catId = BREEDS[selectedIndex].id;
  const baseProps = {
    cat: catId,
    placement,
    browser: browserEnv.browser,
    src: inboundSrc,
  };
  trackWebEvent('web_mobile_copy_link', { ...baseProps, stage: 'click' });

  let copied = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(msg);
      copied = true;
    }
  } catch {}
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = msg;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, msg.length);
      copied = document.execCommand('copy');
      ta.remove();
    } catch {}
  }

  if (copied) {
    if (copyFallbackTip) copyFallbackTip.hidden = true;
    trackWebEvent('web_mobile_copy_link', { ...baseProps, stage: 'success' });
    showToast(
      browserEnv.isWechat
        ? `已复制！也可点右上角「··· → 收藏」，回电脑微信「收藏」直接接走「${currentCatName()}」`
        : `已复制电脑领养链接！回电脑打开即可带走「${currentCatName()}」`,
    );
  } else {
    trackWebEvent('web_mobile_copy_link', {
      ...baseProps,
      stage: 'fallback',
      reason: browserEnv.isInAppWebView ? 'inapp_clipboard_blocked' : 'clipboard_unavailable',
    });
    highlightTokenBoxForManualCopy();
    if (copyFallbackTip) {
      copyFallbackTip.hidden = false;
      copyFallbackTip.textContent = browserEnv.isWechat
        ? '当前微信页面限制自动复制：推荐直接点右上角「··· → 收藏」，回电脑微信「收藏」一键装猫；或长按上方虚线框手动复制。'
        : '当前浏览器限制自动复制：已为你标亮上方领养口令，长按复制，或直接截图回电脑搜「摸摸鱼桌宠」。';
    }
    if (placement === 'cat_adopt_hero') {
      tokenPreview.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast(
        browserEnv.isWechat
          ? '点右上角「··· → 收藏」回电脑接猫，或长按下方口令复制'
          : '已定位到领养口令，长按复制或截图回电脑搜「摸摸鱼桌宠」',
      );
    } else {
      showToast(
        browserEnv.isWechat
          ? '点右上角「··· → 收藏」回电脑接猫，或长按上方口令复制'
          : '请长按上方虚线框手动复制，或截图回电脑搜「摸摸鱼桌宠」',
      );
    }
  }
}

el<HTMLButtonElement>('copyTokenBtn').addEventListener('click', () => {
  void copyHandoverToken('cat_adopt_footer');
});

el<HTMLButtonElement>('copyFromDialog').addEventListener('click', () => {
  void copyHandoverToken('cat_adopt_dialog');
});

// ─── 双 Tab 切换 + 「自家猫海边工牌 / 透明挂件」懒加载工作台 ────────────────────
const tabAdoptBtn = document.getElementById('tabAdopt') as HTMLButtonElement | null;
const tabBadgeBtn = document.getElementById('tabBadge') as HTMLButtonElement | null;
const panelAdopt = document.getElementById('panelAdopt') as HTMLDivElement | null;
const panelBadge = document.getElementById('panelBadge') as HTMLDivElement | null;

let badgeStudioInited = false;
let badgeModulePromise: Promise<typeof import('./badgeStudio')> | null = null;
function loadBadgeModule() {
  if (!badgeModulePromise) {
    badgeModulePromise = import('./badgeStudio');
  }
  return badgeModulePromise;
}

function initBadgeStudio(): void {
  if (badgeStudioInited) return;
  badgeStudioInited = true;

  const photoInput = document.getElementById('badgePhotoInput') as HTMLInputElement | null;
  const uploadLabel = document.getElementById('badgeUploadLabel') as HTMLSpanElement | null;
  const sampleBtn = document.getElementById('badgeSampleBtn') as HTMLButtonElement | null;
  const nameInput = document.getElementById('badgeCatName') as HTMLInputElement | null;
  const dateInput = document.getElementById('badgeDate') as HTMLInputElement | null;
  const mottoInput = document.getElementById('badgeMotto') as HTMLInputElement | null;
  const chkCrown = document.getElementById('chkBadgeCrown') as HTMLInputElement | null;
  const chkCn = document.getElementById('chkBadgeCn') as HTMLInputElement | null;
  const zoomInput = document.getElementById('badgeZoom') as HTMLInputElement | null;
  const zoomVal = document.getElementById('badgeZoomVal') as HTMLSpanElement | null;
  const previewStage = document.getElementById('badgePreviewStage') as HTMLDivElement | null;
  const previewImg = document.getElementById('badgePreviewImg') as HTMLImageElement | null;
  const exportPosterBtn = document.getElementById('exportPosterBtn') as HTMLButtonElement | null;
  const exportPendantBtn = document.getElementById('exportPendantBtn') as HTMLButtonElement | null;

  const sampleArts = [
    { name: '奶盖样例', id: 'ragdoll' as const, src: '' },
    { name: '花卷样例', id: 'calico' as const, src: '' },
    { name: '黑米样例', id: 'black' as const, src: '' },
  ];
  let sampleIdx = 0;
  let activeTemplate: 'polaroid' | 'shell' | 'starlight' = 'polaroid';
  let previewMode: 'poster' | 'pendant-dark' | 'pendant-light' = 'poster';
  let currentPhotoImg = new Image();
  currentPhotoImg.crossOrigin = 'anonymous';
  let renderSeq = 0;

  const setPhotoSrc = (src: string, label?: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      currentPhotoImg = img;
      if (label && uploadLabel) uploadLabel.textContent = label;
      void rerenderPreview();
    };
    img.src = src;
  };

  const readInput = () => ({
    photo: currentPhotoImg,
    catName: cleanText(nameInput?.value || '', 10) || '咪宝',
    motto: cleanText(mottoInput?.value || '', 26) || '今日已呼噜，准点下班喵',
    dateText: cleanText(dateInput?.value || '', 20),
    template: activeTemplate,
    useCrown: Boolean(chkCrown?.checked),
    useCnBadge: Boolean(chkCn?.checked),
    photoZoom: Number(zoomInput?.value || 1.05) || 1.05,
  });

  const rerenderPreview = async () => {
    const seq = ++renderSeq;
    try {
      const mod = await loadBadgeModule();
      const input = readInput();
      const canvas =
        previewMode === 'poster'
          ? await mod.renderCatBadgePoster900x1200(input)
          : await mod.renderTransparentPendant512(input);
      if (seq !== renderSeq || !previewImg) return;
      previewImg.src = canvas.toDataURL('image/png');
      if (previewStage) {
        previewStage.className = `badge-preview-stage mode-${previewMode}`;
      }
    } catch {
      // ignore transient decode issues
    }
  };

  const triggerDownload = (canvas: HTMLCanvasElement, filename: string, kind: 'poster' | 'pendant'): boolean => {
    const url = canvas.toDataURL('image/png');
    if (previewImg) {
      previewImg.src = url;
    }
    if (browserEnv.isInAppWebView || !('download' in HTMLAnchorElement.prototype)) {
      if (badgeExportFallbackTip) {
        badgeExportFallbackTip.hidden = false;
        badgeExportFallbackTip.textContent =
          kind === 'poster'
            ? '当前内置浏览器不支持直接下载文件：上方预览已切换为高清 3:4 晒图卡，请长按图片保存到相册。'
            : '当前内置浏览器不支持直接下载透明 PNG：上方预览已切换为 512 挂件图，建议长按保存或回电脑端导出。';
      }
      if (previewStage) {
        previewStage.classList.remove('pulse-hint');
        void previewStage.offsetWidth;
        previewStage.classList.add('pulse-hint');
      }
      return false;
    }
    if (badgeExportFallbackTip) badgeExportFallbackTip.hidden = true;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  };

  photoInput?.addEventListener('change', () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoSrc(reader.result, `已加载本机照片：${file.name}（0 上传）`);
        showToast('已在本机加载猫咪照片，可直接微调并导出！');
      }
    };
    reader.readAsDataURL(file);
  });

  sampleBtn?.addEventListener('click', () => {
    sampleIdx = (sampleIdx + 1) % sampleArts.length;
    const sample = sampleArts[sampleIdx];
    setPhotoSrc(sample.src, `当前：${sample.name}（点此换自家猫照）`);
    showToast(`已切换试玩样例：${sample.name}`);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-badge-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = btn.dataset.badgeTpl as 'polaroid' | 'shell' | 'starlight';
      if (!tpl) return;
      activeTemplate = tpl;
      document.querySelectorAll<HTMLButtonElement>('[data-badge-tpl]').forEach((b) => {
        const active = b.dataset.badgeTpl === tpl;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      void rerenderPreview();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-preview-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.previewMode as 'poster' | 'pendant-dark' | 'pendant-light';
      if (!mode) return;
      previewMode = mode;
      document.querySelectorAll<HTMLButtonElement>('[data-preview-mode]').forEach((b) => {
        const active = b.dataset.previewMode === mode;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      void rerenderPreview();
    });
  });

  [nameInput, dateInput, mottoInput].forEach((inp) => {
    inp?.addEventListener('input', () => void rerenderPreview());
  });
  [chkCrown, chkCn].forEach((chk) => {
    chk?.addEventListener('change', () => void rerenderPreview());
  });
  zoomInput?.addEventListener('input', () => {
    if (zoomVal && zoomInput) zoomVal.textContent = `${Number(zoomInput.value).toFixed(2)}×`;
    void rerenderPreview();
  });

  exportPosterBtn?.addEventListener('click', async () => {
    if (!exportPosterBtn) return;
    exportPosterBtn.disabled = true;
    const input = readInput();
    trackBadgeShare('cat_badge_poster_click', {
      template: input.template,
      browser: browserEnv.browser,
      src: inboundSrc,
    });
    try {
      const mod = await loadBadgeModule();
      const canvas = await mod.renderCatBadgePoster900x1200(input);
      const ok = triggerDownload(canvas, `自家猫海边工牌-${input.catName}-900x1200.png`, 'poster');
      if (ok) {
        trackBadgeShare('cat_badge_poster_export', {
          template: input.template,
          browser: browserEnv.browser,
          src: inboundSrc,
        });
        showToast('已导出 900×1200 晒图卡 PNG！');
      } else {
        trackBadgeShare('cat_badge_poster_fallback', {
          template: input.template,
          browser: browserEnv.browser,
          reason: 'inapp_webview',
          src: inboundSrc,
        });
        showToast('请长按上方高清预览图保存到相册！');
      }
    } catch {
      trackBadgeShare('cat_badge_poster_fallback', {
        template: input.template,
        browser: browserEnv.browser,
        reason: 'render_error',
        src: inboundSrc,
      });
      showToast('导出遇到一点波动，请重试或长按上方预览图保存');
    } finally {
      exportPosterBtn.disabled = false;
    }
  });

  exportPendantBtn?.addEventListener('click', async () => {
    if (!exportPendantBtn) return;
    exportPendantBtn.disabled = true;
    const input = readInput();
    trackBadgeShare('cat_badge_pendant_click', {
      template: input.template,
      browser: browserEnv.browser,
      src: inboundSrc,
    });
    try {
      const mod = await loadBadgeModule();
      const canvas = await mod.renderTransparentPendant512(input);
      const ok = triggerDownload(canvas, `自家猫透明挂件-${input.catName}-512x512.png`, 'pendant');
      if (ok) {
        trackBadgeShare('cat_badge_pendant_export', {
          template: input.template,
          browser: browserEnv.browser,
          src: inboundSrc,
        });
        showToast('已导出 512×512 真透明底挂件 PNG，可直接导入摸摸鱼桌面端！');
      } else {
        trackBadgeShare('cat_badge_pendant_fallback', {
          template: input.template,
          browser: browserEnv.browser,
          reason: 'inapp_webview',
          src: inboundSrc,
        });
        showToast('内置浏览器限制直接下载，请长按上方预览图或回电脑导出！');
      }
    } catch {
      trackBadgeShare('cat_badge_pendant_fallback', {
        template: input.template,
        browser: browserEnv.browser,
        reason: 'render_error',
        src: inboundSrc,
      });
      showToast('导出遇到一点波动，请重试或回电脑端导出');
    } finally {
      exportPendantBtn.disabled = false;
    }
  });

  // 初始载入默认试玩样例猫图，确保开屏即见完整效果
  void ensureBreedArtsReady().then(() => {
    sampleArts.forEach((s) => {
      s.src = BREEDS.find((b) => b.id === s.id)?.art || '';
    });
    if (sampleArts[0].src) {
      setPhotoSrc(sampleArts[0].src, '当前：奶盖样例（点此换自家猫照）');
    }
  });
}

function switchCatPageTab(tab: 'adopt' | 'badge', syncUrl = true): void {
  const isBadge = tab === 'badge';
  tabAdoptBtn?.classList.toggle('active', !isBadge);
  tabAdoptBtn?.setAttribute('aria-selected', String(!isBadge));
  tabBadgeBtn?.classList.toggle('active', isBadge);
  tabBadgeBtn?.setAttribute('aria-selected', String(isBadge));
  if (panelAdopt) {
    panelAdopt.classList.toggle('active', !isBadge);
    panelAdopt.hidden = isBadge;
  }
  if (panelBadge) {
    panelBadge.classList.toggle('active', isBadge);
    panelBadge.hidden = !isBadge;
  }
  if (isBadge) {
    initBadgeStudio();
  }
  if (syncUrl && typeof history !== 'undefined' && history.replaceState) {
    const next = new URL(window.location.href);
    if (isBadge) next.searchParams.set('tab', 'badge');
    else next.searchParams.delete('tab');
    history.replaceState(null, '', next.toString());
  }
}

tabAdoptBtn?.addEventListener('click', () => switchCatPageTab('adopt'));
tabBadgeBtn?.addEventListener('click', () => switchCatPageTab('badge'));

if (urlParams.get('tab') === 'badge') {
  switchCatPageTab('badge', false);
}
