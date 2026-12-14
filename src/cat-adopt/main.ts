import './style.css';
import { initWebAnalytics, trackBadgeShare, trackWebEvent } from '../analytics/webAnalytics';
import { seaside } from '../landing-astra/scene';
import ragdollArt from '../assets/atelier/cats/ragdoll.webp';
import calicoArt from '../assets/atelier/cats/calico.webp';
import blackArt from '../assets/atelier/cats/black.webp';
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
    name: '布偶猫',
    trait: '软糯黏人',
    art: ragdollArt,
    purrLines: [
      '呼噜噜…今天也在认真上班喵',
      '被你摸头啦，打工人电量 +100%',
      '键盘敲累了？先把脑袋借你靠一下',
      '软乎乎贴贴，坏心情全部拍飞！',
    ],
  },
  {
    id: 'calico',
    name: '三花猫',
    trait: '机灵话痨',
    art: calicoArt,
    purrLines: [
      '喵呜～再坚持一下就到饭点啦！',
      '快去叫工位搭子，我要去她屏幕串门',
      '呼噜呼噜，夸我可爱我就帮你盯老板',
      '摸一下不够，再多摸两下喵！',
    ],
  },
  {
    id: 'black',
    name: '小黑猫',
    trait: '高冷护主',
    art: blackArt,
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
const certImg = el<HTMLImageElement>('certImg');
const downloadCert = el<HTMLAnchorElement>('downloadCert');
const toastEl = el<HTMLDivElement>('toast');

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
  const params = new URLSearchParams({
    cat: breed.id,
    name: currentCatName(),
    src: 'cat_test',
  });
  return `https://momoyu.dianmm.site/?${params.toString()}`;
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
  desktopAdoptLink.href = `../?cat=${encodeURIComponent(breed.id)}&name=${encodeURIComponent(name)}&src=cat_test`;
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

function selectBreed(idx: number, announce = true) {
  selectedIndex = idx;
  const breed = BREEDS[idx];
  catImg.src = breed.art;
  catImg.alt = breed.name;
  breedBadge.textContent = `${breed.name} · ${breed.trait}`;
  if (announce) {
    catBubble.textContent = breed.purrLines[0];
  }
  breedPicker.querySelectorAll<HTMLButtonElement>('.breed-card').forEach((btn, i) => {
    btn.setAttribute('aria-checked', String(i === idx));
  });
  syncDerivedUi();
}

// 渲染三猫选择器
BREEDS.forEach((b, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'breed-card';
  btn.setAttribute('role', 'radio');
  btn.setAttribute('aria-checked', String(idx === 0));
  btn.innerHTML = `<img src="${b.art}" alt="${b.name}" decoding="async" /><b>${b.name}</b><span>${b.trait}</span>`;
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
const urlParams = new URLSearchParams(location.search);
const initCatParam = urlParams.get('cat');
const initBreedIdx = BREEDS.findIndex((b) => b.id === initCatParam);
const initNameParam = cleanText(urlParams.get('name') || '', 8);

catNameInput.value = initNameParam || FUNNY_NAMES[0];
catMottoInput.value = MOTTOS[0];
highlightChips(nameChips, catNameInput.value);
highlightChips(mottoChips, catMottoInput.value);
selectBreed(initBreedIdx >= 0 ? initBreedIdx : 0, false);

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
  const origText = generateBtn.textContent;
  generateBtn.textContent = '正在盖章生成养猫证…';
  try {
    const breed = BREEDS[selectedIndex];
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
    if (typeof certDialog.showModal === 'function') {
      certDialog.showModal();
    } else {
      certDialog.setAttribute('open', '');
    }
    trackBadgeShare('cat_cert_generate', { cat: breed.id, theme: cardTheme, purrs });
  } catch {
    showToast('生成遇到一点小波动，请再点一次试试');
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = origText;
  }
});

downloadCert.addEventListener('click', () => {
  trackBadgeShare('save_card', { cat: BREEDS[selectedIndex].id, page: 'cat_adopt', theme: cardTheme });
  showToast('养猫证已开始保存，发群 @ 搭子一起领猫吧！');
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

// 一键复制专属领养口令（兼容微信内置浏览器）
async function copyHandoverToken(placement: string) {
  const msg = buildHandoverMessage();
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
  trackWebEvent('web_mobile_copy_link', {
    cat: BREEDS[selectedIndex].id,
    placement,
  });
  if (copied) {
    showToast(`已复制！快发给微信「文件传输助手」，明天电脑点开领养「${currentCatName()}」`);
  } else {
    showToast('请长按上方虚线框里的领养口令复制发给电脑～');
  }
}

el<HTMLButtonElement>('copyTokenBtn').addEventListener('click', () => {
  void copyHandoverToken('cat_adopt_footer');
});

el<HTMLButtonElement>('copyFromDialog').addEventListener('click', () => {
  void copyHandoverToken('cat_adopt_dialog');
});
