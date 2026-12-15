import './catAgeSign.css';
import { initWebAnalytics, trackWebEvent } from '../analytics/webAnalytics';
import {
  bindCopyDesktopLink,
  bindDownloadAttribution,
  bindStaticCatArts,
  CAT_ORDER,
  CATS,
  createToast,
  mountSeasideCanvas,
  type CatId,
} from './cats';
import {
  calculateCatAge,
  drawPolaroidSign,
  getSeasideBlessing,
  PERSONALITY_TAGS,
  QUICK_NAMES,
} from './polaroidCard';

const SRC_TAG = 'geo_catage';
initWebAnalytics({ pagePath: '/cat-age-sign/' });

mountSeasideCanvas(document.getElementById('geoCoast') as HTMLCanvasElement | null);
bindStaticCatArts();
bindDownloadAttribution(SRC_TAG);

const showToast = createToast(document.getElementById('geoToast'));

// 状态
let months = 18; // 默认 1 岁 6 个月
let inputMode: 'months' | 'ym' = 'months';
let selectedCat: CatId = 'ragdoll';
let catName = '小泡芙';
let selectedTags: string[] = ['键盘守护神', '呼噜发动机'];
let blessingVariant = 0;

// 预加载三猫真实立绘 Image 对象用于 Canvas 绘制
const portraitImages: Record<CatId, HTMLImageElement> = {
  black: new Image(),
  calico: new Image(),
  ragdoll: new Image(),
};

for (const id of CAT_ORDER) {
  const img = portraitImages[id];
  img.crossOrigin = 'anonymous';
  img.src = CATS[id].art;
  img.addEventListener('load', () => {
    if (id === selectedCat) renderAll();
  });
}

// DOM 引用
const humanAgeNum = document.getElementById('humanAgeNum') as HTMLElement;
const stagePeriodEl = document.getElementById('stagePeriod') as HTMLElement;
const stageTitleEl = document.getElementById('stageTitle') as HTMLElement;
const stageDescEl = document.getElementById('stageDesc') as HTMLElement;

const modeMonthsBtn = document.getElementById('modeMonthsBtn') as HTMLButtonElement;
const modeYmBtn = document.getElementById('modeYmBtn') as HTMLButtonElement;
const monthsPanel = document.getElementById('monthsPanel') as HTMLElement;
const ymPanel = document.getElementById('ymPanel') as HTMLElement;

const monthsSlider = document.getElementById('monthsSlider') as HTMLInputElement;
const monthsValueText = document.getElementById('monthsValueText') as HTMLElement;
const yearsInput = document.getElementById('yearsInput') as HTMLInputElement;
const remMonthsInput = document.getElementById('remMonthsInput') as HTMLInputElement;

const catNameInput = document.getElementById('catNameInput') as HTMLInputElement;
const quickNameRow = document.getElementById('quickNameRow') as HTMLElement;
const catPicker = document.getElementById('catPicker') as HTMLElement;
const tagPicker = document.getElementById('tagPicker') as HTMLElement;
const tagCountHint = document.getElementById('tagCountHint') as HTMLElement;

const polaroidCanvas = document.getElementById('polaroidCanvas') as HTMLCanvasElement;
const shuffleBlessingBtn = document.getElementById('shuffleBlessingBtn') as HTMLButtonElement;
const downloadPolaroidBtn = document.getElementById('downloadPolaroidBtn') as HTMLButtonElement;
const copyDesktopBtn = document.getElementById('copyDesktopBtn') as HTMLButtonElement | null;

// 构建快捷猫名按钮
QUICK_NAMES.forEach((name) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip-btn';
  btn.textContent = name;
  btn.addEventListener('click', () => {
    catName = name;
    catNameInput.value = name;
    renderAll();
  });
  quickNameRow.appendChild(btn);
});

// 构建三猫选择卡片（使用真实完整立绘）
const catButtons: Record<CatId, HTMLButtonElement> = {} as Record<CatId, HTMLButtonElement>;
CAT_ORDER.forEach((id) => {
  const cat = CATS[id];
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cat-option';
  btn.dataset.catId = id;
  btn.setAttribute('aria-pressed', id === selectedCat ? 'true' : 'false');

  const img = document.createElement('img');
  img.src = cat.art;
  img.alt = cat.fullTitle;
  img.decoding = 'async';

  const title = document.createElement('strong');
  title.textContent = cat.shortLabel;

  const sub = document.createElement('span');
  sub.textContent = cat.vibe;

  btn.append(img, title, sub);
  btn.addEventListener('click', () => {
    selectedCat = id;
    renderAll();
    trackWebEvent('web_engage', { action: 'age_switch_cat', cat: id, src: SRC_TAG });
  });
  catButtons[id] = btn;
  catPicker.appendChild(btn);
});

// 构建性格标签多选按钮（1–3个）
const tagButtons = new Map<string, HTMLButtonElement>();
PERSONALITY_TAGS.forEach((tag) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip-btn';
  btn.textContent = tag;
  btn.addEventListener('click', () => {
    const idx = selectedTags.indexOf(tag);
    if (idx >= 0) {
      if (selectedTags.length === 1) {
        showToast('至少保留 1 个性格标签，签面会更好看喵');
        return;
      }
      selectedTags.splice(idx, 1);
    } else {
      if (selectedTags.length >= 3) {
        showToast('最多可选 3 个性格标签，先取消一个再换新标签');
        return;
      }
      selectedTags.push(tag);
    }
    renderAll();
  });
  tagButtons.set(tag, btn);
  tagPicker.appendChild(btn);
});

// 模式切换
function setInputMode(mode: 'months' | 'ym') {
  inputMode = mode;
  modeMonthsBtn.classList.toggle('active', mode === 'months');
  modeYmBtn.classList.toggle('active', mode === 'ym');
  modeMonthsBtn.setAttribute('aria-pressed', String(mode === 'months'));
  modeYmBtn.setAttribute('aria-pressed', String(mode === 'ym'));
  monthsPanel.classList.toggle('hidden', mode !== 'months');
  ymPanel.classList.toggle('hidden', mode !== 'ym');
}

modeMonthsBtn.addEventListener('click', () => setInputMode('months'));
modeYmBtn.addEventListener('click', () => setInputMode('ym'));

// 滑块与步进
function setMonths(next: number) {
  months = Math.max(1, Math.min(240, Math.round(next)));
  renderAll();
}

monthsSlider.addEventListener('input', () => {
  setMonths(Number(monthsSlider.value));
});

document.querySelectorAll<HTMLButtonElement>('[data-age-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const val = Number(btn.dataset.agePreset);
    if (Number.isFinite(val)) setMonths(val);
  });
});

function syncFromYmInputs() {
  const y = Math.max(0, Math.min(20, Math.floor(Number(yearsInput.value) || 0)));
  const m = Math.max(0, Math.min(11, Math.floor(Number(remMonthsInput.value) || 0)));
  const total = Math.max(1, Math.min(240, y * 12 + m));
  setMonths(total);
}

yearsInput.addEventListener('input', syncFromYmInputs);
remMonthsInput.addEventListener('input', syncFromYmInputs);

catNameInput.value = catName;
catNameInput.addEventListener('input', () => {
  catName = catNameInput.value.slice(0, 8);
  renderAll();
});

shuffleBlessingBtn.addEventListener('click', () => {
  blessingVariant += 1;
  renderAll();
});

downloadPolaroidBtn.addEventListener('click', () => {
  renderAll();
  const dataUrl = polaroidCanvas.toDataURL('image/png');
  const link = document.createElement('a');
  const safeName = (catName.trim() || CATS[selectedCat].name).replace(/[\\/:*?"<>|]/g, '');
  link.download = `摸摸鱼海边性格签-${safeName}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('已保存 3:4 摸摸鱼海边拍立得性格签 PNG');
  trackWebEvent('web_engage', {
    action: 'age_download_polaroid',
    cat: selectedCat,
    months,
    src: SRC_TAG,
  });
});

bindCopyDesktopLink(copyDesktopBtn, () => selectedCat, SRC_TAG, showToast);

function renderAll() {
  const age = calculateCatAge(months);
  const blessing = getSeasideBlessing(months, blessingVariant);

  humanAgeNum.textContent = age.humanDisplay;
  stagePeriodEl.textContent = age.stagePeriod;
  stageTitleEl.textContent = `${catName.trim() || CATS[selectedCat].name} · ${age.stageTitle}`;
  stageDescEl.textContent = `${age.ageDisplay}的小猫，相当于人类 ${age.humanDisplay}。${blessing}`;

  monthsSlider.value = String(age.months);
  monthsValueText.textContent = `${age.months} 个月（${age.ageDisplay}）`;

  if (document.activeElement !== yearsInput) {
    yearsInput.value = String(age.yearsPart);
  }
  if (document.activeElement !== remMonthsInput) {
    remMonthsInput.value = String(age.monthsPart);
  }

  CAT_ORDER.forEach((id) => {
    const active = id === selectedCat;
    catButtons[id].classList.toggle('active', active);
    catButtons[id].setAttribute('aria-pressed', String(active));
  });

  tagButtons.forEach((btn, tag) => {
    const active = selectedTags.includes(tag);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  tagCountHint.textContent = `已选 ${selectedTags.length} / 3 个`;

  drawPolaroidSign(polaroidCanvas, {
    cat: CATS[selectedCat],
    portrait: portraitImages[selectedCat],
    catName,
    age,
    tags: selectedTags,
    blessing,
  });
}

setInputMode('months');
renderAll();
