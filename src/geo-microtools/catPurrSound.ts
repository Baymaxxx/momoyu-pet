import './catPurrSound.css';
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
import { CatPurrAudioEngine } from './purrEngine';

const SRC_TAG = 'geo_purr';
initWebAnalytics({ pagePath: '/cat-purr-sound/' });

mountSeasideCanvas(document.getElementById('geoCoast') as HTMLCanvasElement | null);
bindStaticCatArts();
bindDownloadAttribution(SRC_TAG);

const showToast = createToast(document.getElementById('geoToast'));
const engine = new CatPurrAudioEngine();

let currentCat: CatId = 'black';
let oceanOn = true;
let timerMinutes = 0; // 0 表示一直陪伴
let remainingSec = 0;
let timerInterval = 0;

// DOM 引用
const purrStage = document.getElementById('purrStage') as HTMLElement;
const statusText = document.getElementById('statusText') as HTMLElement;
const freqLabel = document.getElementById('freqLabel') as HTMLElement;
const stageCatImg = document.getElementById('stageCatImg') as HTMLImageElement;
const stageCatTitle = document.getElementById('stageCatTitle') as HTMLElement;
const stageCatDesc = document.getElementById('stageCatDesc') as HTMLElement;
const playToggleBtn = document.getElementById('playToggleBtn') as HTMLButtonElement;
const playBtnText = document.getElementById('playBtnText') as HTMLElement;
const playIcon = document.getElementById('playIcon') as HTMLElement;

const voiceGrid = document.getElementById('voiceGrid') as HTMLElement;
const volumeSlider = document.getElementById('volumeSlider') as HTMLInputElement;
const volumeVal = document.getElementById('volumeVal') as HTMLElement;
const oceanToggleBtn = document.getElementById('oceanToggleBtn') as HTMLButtonElement;
const oceanTogglePill = document.getElementById('oceanTogglePill') as HTMLElement;
const timerButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-timer-min]'));
const countdownText = document.getElementById('countdownText') as HTMLElement;
const copyDesktopBtn = document.getElementById('copyDesktopBtn') as HTMLButtonElement | null;

// 构建三猫音色切换卡（使用真实完整立绘）
const voiceCards: Record<CatId, HTMLButtonElement> = {} as Record<CatId, HTMLButtonElement>;
CAT_ORDER.forEach((id) => {
  const cat = CATS[id];
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'voice-card';
  card.dataset.voiceCat = id;
  card.setAttribute('aria-pressed', String(id === currentCat));

  const img = document.createElement('img');
  img.src = cat.art;
  img.alt = cat.fullTitle;
  img.decoding = 'async';

  const body = document.createElement('div');
  body.className = 'voice-card-body';

  const title = document.createElement('strong');
  title.textContent = cat.fullTitle;

  const style = document.createElement('span');
  style.textContent = cat.purrStyle;

  const freq = document.createElement('small');
  freq.textContent = cat.purrFreqLabel;

  body.append(title, style, freq);
  card.append(img, body);

  card.addEventListener('click', () => {
    selectCat(id);
  });

  voiceCards[id] = card;
  voiceGrid.appendChild(card);
});

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateCountdownUI() {
  if (timerMinutes === 0) {
    countdownText.textContent = engine.isPlaying()
      ? '定时状态：一直陪伴中，随时可手动暂停'
      : '定时状态：一直陪伴（不自动关闭）';
    return;
  }
  if (engine.isPlaying()) {
    countdownText.textContent = `剩余陪伴倒计时：${formatCountdown(remainingSec)}（到点自动淡出）`;
  } else {
    countdownText.textContent = `已设定 ${timerMinutes} 分钟后自动淡出关闭`;
  }
}

function stopTimerLoop() {
  if (timerInterval) {
    window.clearInterval(timerInterval);
    timerInterval = 0;
  }
}

function startTimerLoop() {
  stopTimerLoop();
  if (timerMinutes <= 0) {
    updateCountdownUI();
    return;
  }
  if (remainingSec <= 0) {
    remainingSec = timerMinutes * 60;
  }
  updateCountdownUI();
  timerInterval = window.setInterval(() => {
    if (!engine.isPlaying()) {
      stopTimerLoop();
      return;
    }
    remainingSec = Math.max(0, remainingSec - 1);
    updateCountdownUI();
    if (remainingSec <= 0) {
      pausePurr(true);
    }
  }, 1000);
}

function syncPlayUI() {
  const playing = engine.isPlaying();
  const cat = CATS[currentCat];
  purrStage.classList.toggle('is-playing', playing);
  purrStage.dataset.playing = playing ? 'true' : 'false';
  playToggleBtn.classList.toggle('is-playing', playing);
  playToggleBtn.setAttribute('aria-pressed', String(playing));

  if (playing) {
    statusText.textContent = `${cat.name}正在呼噜陪伴中`;
    playBtnText.textContent = '暂停呼噜陪伴';
    playIcon.innerHTML =
      '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="2.5" y="2" width="4" height="12" rx="1"/><rect x="9.5" y="2" width="4" height="12" rx="1"/></svg>';
  } else {
    statusText.textContent = `${cat.name}安静趴在桌角等你点开`;
    playBtnText.textContent = `开始听${cat.name}呼噜`;
    playIcon.innerHTML =
      '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M4 2.5l9.5 5.5L4 13.5V2.5z"/></svg>';
  }
  updateCountdownUI();
}

async function startPurr() {
  await engine.start();
  if (timerMinutes > 0 && remainingSec <= 0) {
    remainingSec = timerMinutes * 60;
  }
  startTimerLoop();
  syncPlayUI();
  trackWebEvent('web_engage', { action: 'purr_play', cat: currentCat, ocean: oceanOn, src: SRC_TAG });
}

function pausePurr(fromTimer = false) {
  engine.stop();
  stopTimerLoop();
  syncPlayUI();
  if (fromTimer) {
    showToast('定时时间到，小猫轻轻收起呼噜声音，祝你好梦或休息愉快');
  }
}

function selectCat(id: CatId, initial = false) {
  currentCat = id;
  const cat = CATS[id];
  engine.setCat(id);
  purrStage.style.setProperty('--breath-sec', `${engine.getBreathCycleSec(id)}s`);

  if (!initial) {
    stageCatImg.classList.add('switching');
    window.setTimeout(() => {
      stageCatImg.src = cat.art;
      stageCatImg.alt = `${cat.fullTitle}呼噜陪伴立绘`;
      stageCatImg.classList.remove('switching');
    }, 110);
  } else {
    stageCatImg.src = cat.art;
    stageCatImg.alt = `${cat.fullTitle}呼噜陪伴立绘`;
  }

  stageCatTitle.textContent = `${cat.fullTitle} · ${cat.purrStyle}`;
  stageCatDesc.textContent = cat.purrDesc;
  freqLabel.textContent = cat.purrFreqLabel;

  CAT_ORDER.forEach((cid) => {
    const active = cid === id;
    voiceCards[cid].classList.toggle('active', active);
    voiceCards[cid].setAttribute('aria-pressed', String(active));
  });

  syncPlayUI();
  if (!initial) {
    trackWebEvent('web_engage', { action: 'purr_switch_cat', cat: id, src: SRC_TAG });
  }
}

playToggleBtn.addEventListener('click', () => {
  if (engine.isPlaying()) {
    pausePurr(false);
  } else {
    void startPurr();
  }
});

volumeSlider.addEventListener('input', () => {
  const pct = Number(volumeSlider.value);
  volumeVal.textContent = `${pct}%`;
  engine.setVolume(pct / 100);
});

oceanToggleBtn.addEventListener('click', () => {
  oceanOn = !oceanOn;
  engine.setOceanEnabled(oceanOn);
  oceanToggleBtn.setAttribute('aria-pressed', String(oceanOn));
  oceanTogglePill.textContent = oceanOn ? '已开启' : '已关闭';
  showToast(oceanOn ? '已叠加上轻柔海风与远浪氛围' : '已切换为纯粹猫咪呼噜声');
});

timerButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mins = Number(btn.dataset.timerMin) || 0;
    timerMinutes = mins;
    remainingSec = mins * 60;
    timerButtons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    if (engine.isPlaying()) {
      startTimerLoop();
    } else {
      updateCountdownUI();
    }
  });
});

bindCopyDesktopLink(copyDesktopBtn, () => currentCat, SRC_TAG, showToast);

window.addEventListener('beforeunload', () => {
  engine.dispose();
});

// 初始化默认状态（黑米 · 低沉慵懒呼噜）
selectCat('black', true);
volumeVal.textContent = `${volumeSlider.value}%`;
engine.setVolume(Number(volumeSlider.value) / 100);
engine.setOceanEnabled(oceanOn);
