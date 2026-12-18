import './emotionPreview.css';
import { KuroCatEngine } from './catEngine';
import { DEFAULT_BUILTIN_CATS } from './catSkins';
import { emotionDramaAudio, type EmotionDramaId, type EmotionDramaSnapshot } from './emotion2d';
import { createEmptyLoadout, type AccessoryLoadout } from './wardrobeTypes';

type PreviewAccKey = 'none' | 'bucket' | 'sunglasses' | 'bow';

const INSIGHTS: Record<
  1 | 2 | 3,
  { title: string; cost: string; why1: string; why2: string }
> = {
  1: {
    title: '方案 1 · 贴屏大头杀求摸头',
    cost: '真实 KuroCatEngine · 0.6.5-hot.11',
    why1: '<strong>桌面触发条件：</strong>连续活跃敲键累计 ≥ 25 分钟且期间未摸猫自然触发；12 秒无互动委屈轻哼自动退回，绝不永久挡屏。',
    why2: '<strong>活猫本体演绎：</strong>完整继承全部品种毛色与衣橱配饰，酷墨镜大头杀自动上推架额头，拍玻璃水波纹圆心精准对齐肉垫中心。',
  },
  2: {
    title: '方案 2 · 下班拉横幅 & 深夜暖灯陪护',
    cost: '真实 KuroCatEngine · 0.6.5-hot.11',
    why1: '<strong>A 幕下班催走：</strong>复用下班倒计时设定（默认 18:00 前 5 分钟或准点，每日 1 次），双臂高举红横幅并拍飞前 3~5 颗按键气泡。',
    why2: '<strong>B 幕深夜陪护：</strong>本地时间 22:00–04:00 仍在敲键触发（每晚 1 次），拖毯按亮暖黄小台灯配椭圆贴边暖逆光，点台灯可开关暖灯。',
  },
  3: {
    title: '方案 3 · 偷吃小鱼干 0.1 秒抓包装写周报',
    cost: '真实 KuroCatEngine · 0.6.5-hot.11',
    why1: '<strong>真实闲置触发：</strong>电脑无键鼠操作持续闲置 ≥ 5 分钟进入鬼祟偷吃态，动鼠标或敲任意键 0.1 秒定格惊吓、扫屑藏袋装写周报。',
    why2: '<strong>4 秒戳穿彩蛋：</strong>装写周报开启 4 秒戳穿窗，点猫头立刻触发双爪捂脸害羞摇晃 + 撒小鱼干笑哭彩蛋，超时则暗喜蒙混过关。',
  },
};

function buildAccessoryLoadout(acc: PreviewAccKey): AccessoryLoadout {
  const base = createEmptyLoadout();
  if (acc === 'bucket') {
    return { ...base, headTop: 'bucket-hat' };
  }
  if (acc === 'sunglasses') {
    return { ...base, face: 'friday-shades' };
  }
  if (acc === 'bow') {
    return { ...base, headTop: 'bow' };
  }
  return base;
}

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

function bootstrapEmotionPreview(): void {
  const canvasWrap = byId<HTMLDivElement>('canvasWrap');
  const canvas = byId<HTMLCanvasElement>('catCanvas');
  const stageBadge = byId<HTMLSpanElement>('stageBadge');
  const stageHint = byId<HTMLSpanElement>('stageHint');
  const countdownPill = byId<HTMLDivElement>('countdownPill');
  const btnPrimary = byId<HTMLButtonElement>('btnPrimary');
  const btnSecondary = byId<HTMLButtonElement>('btnSecondary');
  const btnSound = byId<HTMLButtonElement>('btnSound');
  const soundLabel = byId<HTMLSpanElement>('soundLabel');
  const insightDetails = document.getElementById('insightDetails') as HTMLDetailsElement | null;
  if (insightDetails) {
    insightDetails.open = window.innerWidth >= 900;
  }
  const insightTitle = byId<HTMLHeadingElement>('insightTitle');
  const costTag = byId<HTMLSpanElement>('costTag');
  const insightWhy1 = byId<HTMLParagraphElement>('insightWhy1');
  const insightWhy2 = byId<HTMLParagraphElement>('insightWhy2');

  let activeScene: 1 | 2 | 3 = 1;
  let activeScene2Mode: 'offwork' | 'night' = 'offwork';
  let activeCatId = 'black';
  let activeAcc: PreviewAccKey = 'none';
  let soundEnabled = false;
  let currentBackdropMode: 'studio' | 'transparent' = 'studio';

  const engine = new KuroCatEngine(canvas);
  engine.setEmotionBackdropMode(currentBackdropMode, { portraitBoost: 1.24, verticalBias: 0.62 });
  engine.onEmotionSoundCue = (kind) => {
    if (soundEnabled) {
      emotionDramaAudio.play(kind, { forceAllowed: true });
    }
  };

  function applyCatAndAccessories(withCelebration: boolean): void {
    const skin = DEFAULT_BUILTIN_CATS.find((c) => c.id === activeCatId) ?? DEFAULT_BUILTIN_CATS[0];
    engine.setCatAppearance(skin.id, skin);
    engine.setEmotionDramaAccessories(buildAccessoryLoadout(activeAcc));
    if (withCelebration) {
      engine.triggerEmotionEarTwitch();
    }
  }

  function syncCanvasBackingSize(): void {
    const cssW = Math.max(240, canvasWrap.clientWidth);
    const cssH = Math.max(240, canvasWrap.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const physW = Math.round(cssW * dpr);
    const physH = Math.round(cssH * dpr);
    if (canvas.width !== physW || canvas.height !== physH) {
      canvas.width = physW;
      canvas.height = physH;
    }
    engine.setEmotionBackdropMode(currentBackdropMode, {
      portraitBoost: cssW < cssH ? 1.24 : 1.0,
      verticalBias: cssW < cssH ? 0.62 : 0.5,
    });
  }

  function updateHudFromSnapshot(snap: EmotionDramaSnapshot): void {
    const info = INSIGHTS[activeScene];
    insightTitle.textContent = info.title;
    costTag.textContent = info.cost;
    insightWhy1.innerHTML = info.why1;
    insightWhy2.innerHTML = info.why2;

    if (activeScene === 1) {
      if (snap.phase === 'alert' || snap.phase === 'approach') {
        stageBadge.textContent = '幕 1 · 警觉停爪逼近';
        stageHint.textContent = '小猫正一步步靠近屏幕…';
        btnPrimary.textContent = '马上贴屏拍玻璃';
        btnSecondary.textContent = '点鼻头摸摸它';
      } else if (snap.phase === 'closeup') {
        stageBadge.textContent = '幕 2 · 大脸贴屏拍玻璃';
        stageHint.textContent = '快点屏幕上的猫鼻头！';
        btnPrimary.textContent = '再拍两下玻璃';
        btnSecondary.textContent = '点鼻头摸摸它';
      } else if (snap.phase === 'purr') {
        stageBadge.textContent = '幕 3 · 害羞弹回呼噜';
        stageHint.textContent = '小猫满足地冒出柔光爱心';
        btnPrimary.textContent = '再看一次大头杀';
        btnSecondary.textContent = '继续摸摸头';
      } else {
        stageBadge.textContent = '方案 1 · 贴屏求摸头';
        stageHint.textContent = '点按钮召唤大头杀';
        btnPrimary.textContent = '触发贴屏大头杀';
        btnSecondary.textContent = '摸摸猫鼻头';
      }
    } else if (activeScene === 2) {
      if (activeScene2Mode === 'offwork') {
        stageBadge.textContent = 'A 幕 · 双爪举横幅催下班';
        stageHint.textContent = '点「再敲两行」看小猫拍飞';
        btnPrimary.textContent = '再敲两行（看拍飞）';
        btnSecondary.textContent = '切深夜陪加班模式';
      } else {
        stageBadge.textContent = 'B 幕 · 深夜叼毯点暖灯';
        stageHint.textContent = '点小猫打哈欠 · 点台灯可开关';
        btnPrimary.textContent = '逗它打个小哈欠';
        btnSecondary.textContent = '切准点下班模式';
      }
    } else {
      if (snap.phase === 'away') {
        stageBadge.textContent = '前戏 · 假装离开偷瞄中';
        stageHint.textContent = '3 秒后自动掏出小鱼干';
        btnPrimary.textContent = '跳过倒计时直接偷吃';
        btnSecondary.textContent = '直接演示抓包';
      } else if (snap.phase === 'sneak') {
        stageBadge.textContent = '幕 1 · 鬼祟狂炫小鱼干';
        stageHint.textContent = '轻触画面或点按钮 0.1 秒抓包！';
        btnPrimary.textContent = '立刻抓包！';
        btnSecondary.textContent = '再多偷吃两口';
      } else if (snap.phase === 'caught' || snap.phase === 'sweep') {
        stageBadge.textContent = '幕 2 · 0.1 秒定格扫屑藏袋！';
        stageHint.textContent = '耳朵炸成飞机耳，手忙脚乱…';
        btnPrimary.textContent = '戳穿它！';
        btnSecondary.textContent = '重演假装离开';
      } else if (snap.phase === 'pretend') {
        stageBadge.textContent = '幕 2 · 心虚装写周报';
        stageHint.textContent = '4 秒内点猫头戳穿触发彩蛋！';
        btnPrimary.textContent = '点猫头戳穿它！';
        btnSecondary.textContent = '再假装离开一次';
      } else if (snap.phase === 'escaped') {
        stageBadge.textContent = '彩蛋 · 擦汗蒙混过关';
        stageHint.textContent = '超过 4 秒没戳穿，它逃过一劫';
        btnPrimary.textContent = '再假装离开抓它';
        btnSecondary.textContent = '直接让它偷吃';
      } else {
        stageBadge.textContent = '幕 3 · 戳穿捂脸害羞彩蛋';
        stageHint.textContent = '双臂捂脸羞耻摇晃撒小鱼干';
        btnPrimary.textContent = '再假装离开一次';
        btnSecondary.textContent = '再逗它一下';
      }
    }

    if (activeScene === 3 && snap.phase === 'away' && snap.s3AwayLeftSec > 0) {
      countdownPill.textContent = `假装离开倒计时 ${Math.ceil(snap.s3AwayLeftSec)} 秒 · 小猫正在偷瞄…`;
      countdownPill.classList.remove('is-hidden', 'is-urgent');
    } else if (activeScene === 3 && snap.phase === 'pretend' && snap.s3ExposeLeftSec > 0) {
      countdownPill.textContent = `快点猫头戳穿它！(${snap.s3ExposeLeftSec.toFixed(1)}s)`;
      countdownPill.classList.remove('is-hidden');
      countdownPill.classList.add('is-urgent');
    } else {
      countdownPill.classList.add('is-hidden');
      countdownPill.classList.remove('is-urgent');
    }
  }

  function switchScene(num: 1 | 2 | 3, opts?: { scene2Mode?: 'offwork' | 'night'; startWithAwayTeaser?: boolean }): void {
    activeScene = num;
    document.querySelectorAll<HTMLButtonElement>('.scene-tab').forEach((btn) => {
      const isAct = Number(btn.dataset.scene) === num;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });

    if (num === 1) {
      engine.triggerEmotionDrama('screen_boop', { preview: true, holdInPreview: true });
    } else if (num === 2) {
      activeScene2Mode = opts?.scene2Mode ?? 'offwork';
      const id: EmotionDramaId = activeScene2Mode === 'night' ? 'night_lamp' : 'offwork_banner';
      engine.triggerEmotionDrama(id, { preview: true, holdInPreview: true });
    } else {
      engine.triggerEmotionDrama('fish_sneak', {
        preview: true,
        startWithAwayTeaser: opts?.startWithAwayTeaser ?? true,
        holdInPreview: true,
      });
    }
    updateHudFromSnapshot(engine.getEmotionDramaSnapshot());
  }

  engine.onEmotionStateChange = (snap) => {
    updateHudFromSnapshot(snap);
  };

  // Sync live countdown pills at 15Hz while active
  window.setInterval(() => {
    const snap = engine.getEmotionDramaSnapshot();
    if (snap.active) {
      updateHudFromSnapshot(snap);
    }
  }, 66);

  // Sync details open state on viewport breakpoint change
  window.addEventListener('resize', () => {
    if (insightDetails && window.innerWidth >= 900) {
      insightDetails.open = true;
    }
  });

  document.querySelectorAll<HTMLButtonElement>('.scene-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const n = Number(btn.dataset.scene);
      if (n === 1 || n === 2 || n === 3) {
        switchScene(n);
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#catSelector .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCatId = btn.dataset.cat || 'black';
      document.querySelectorAll('#catSelector .chip').forEach((c) => c.classList.toggle('is-active', c === btn));
      applyCatAndAccessories(true);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#accSelector .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAcc = (btn.dataset.acc as PreviewAccKey) || 'none';
      document.querySelectorAll('#accSelector .chip').forEach((c) => c.classList.toggle('is-active', c === btn));
      applyCatAndAccessories(true);
    });
  });

  btnPrimary.addEventListener('click', () => {
    const snap = engine.getEmotionDramaSnapshot();
    if (activeScene === 1) {
      if (snap.phase === 'closeup') {
        engine.patEmotionGlassOnce();
      } else {
        engine.triggerEmotionDrama('screen_boop', { preview: true, holdInPreview: true });
      }
    } else if (activeScene === 2) {
      if (activeScene2Mode === 'offwork') {
        engine.slapEmotionOffworkKey();
      } else {
        engine.yawnEmotionNight();
      }
    } else {
      if (snap.phase === 'away') {
        engine.sneakEmotionFish();
      } else if (snap.phase === 'sneak') {
        engine.catchEmotionFish();
      } else if (snap.phase === 'caught' || snap.phase === 'sweep' || snap.phase === 'pretend') {
        engine.exposeEmotionFish();
      } else {
        switchScene(3, { startWithAwayTeaser: true });
      }
    }
  });

  btnSecondary.addEventListener('click', () => {
    const snap = engine.getEmotionDramaSnapshot();
    if (activeScene === 1) {
      engine.petEmotionScene1();
    } else if (activeScene === 2) {
      switchScene(2, { scene2Mode: activeScene2Mode === 'offwork' ? 'night' : 'offwork' });
    } else {
      if (snap.phase === 'away') {
        engine.catchEmotionFish();
      } else if (snap.phase === 'sneak') {
        engine.sneakEmotionFish();
      } else if (snap.phase === 'exposed') {
        engine.exposeEmotionFish();
      } else if (snap.phase === 'escaped') {
        engine.sneakEmotionFish();
      } else {
        switchScene(3, { startWithAwayTeaser: true });
      }
    }
  });

  btnSound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    btnSound.setAttribute('aria-pressed', String(soundEnabled));
    soundLabel.textContent = soundEnabled ? '拟声开' : '拟声关';
    const w1 = document.getElementById('soundWave1');
    const w2 = document.getElementById('soundWave2');
    if (w1) w1.style.opacity = soundEnabled ? '1' : '0.2';
    if (w2) w2.style.opacity = soundEnabled ? '1' : '0.2';
    if (soundEnabled) emotionDramaAudio.play('boop', { forceAllowed: true });
  });

  canvas.addEventListener('pointerdown', (ev) => {
    engine.handleEmotionPointerDown(ev.clientX, ev.clientY);
  });

  let lastMoveX: number | null = null;
  canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const snap = engine.getEmotionDramaSnapshot();
    if (activeScene === 3 && snap.phase === 'sneak') {
      if (lastMoveX !== null && Math.abs(ev.clientX - lastMoveX) > 36) {
        engine.catchEmotionFish();
      }
      lastMoveX = ev.clientX;
    } else {
      lastMoveX = ev.clientX;
    }
  });

  // 移动端三层防缩放（跳过交互按钮与 summary 元素，遵循 de5dc5f 规范）
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300 && e.touches.length === 0) {
        const target = e.target as HTMLElement | null;
        if (target && !target.closest('button, summary, a, input') && target.closest('.canvas-wrap')) {
          e.preventDefault();
        }
      }
      lastTouchEnd = now;
    },
    { passive: false },
  );

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => syncCanvasBackingSize()).observe(canvasWrap);
  }
  window.addEventListener('resize', syncCanvasBackingSize);

  // 启动真实 KuroCatEngine
  syncCanvasBackingSize();
  applyCatAndAccessories(false);
  engine.start();
  switchScene(1);

  // 暴露可控句柄用于 Playwright 全状态精准核验
  (window as unknown as Record<string, unknown>).__momoyuEmotionPreview = {
    engine,
    setCat(catId: string) {
      activeCatId = catId;
      document.querySelectorAll<HTMLButtonElement>('#catSelector .chip').forEach((c) => {
        c.classList.toggle('is-active', c.dataset.cat === catId);
      });
      applyCatAndAccessories(false);
    },
    setAccessory(acc: PreviewAccKey) {
      activeAcc = acc;
      document.querySelectorAll<HTMLButtonElement>('#accSelector .chip').forEach((c) => {
        c.classList.toggle('is-active', c.dataset.acc === acc);
      });
      applyCatAndAccessories(false);
    },
    switchScene,
    setBackdropMode(mode: 'studio' | 'transparent') {
      currentBackdropMode = mode;
      engine.setEmotionBackdropMode(mode);
    },
    getSnapshot: () => engine.getEmotionDramaSnapshot(),
  };
}

bootstrapEmotionPreview();
