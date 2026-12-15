/**
 * 《合成大摸鱼》官网 /play/ Web 壳入口
 * - 加载仓内高清三猫原图（黑米/花卷/奶盖）
 * - 绑定 PC 鼠标/键盘与手机触屏按住拖动、松手投放
 * - 接入零外部依赖的 webAnalytics 埋点
 * - 结算生成 900×1200「今日摸鱼段位证」PNG + 6 位海边配饰兑换码
 */
import './play.css';
import blackUrl from '../../assets/atelier/cats/black.webp';
import calicoUrl from '../../assets/atelier/cats/calico.webp';
import ragdollUrl from '../../assets/atelier/cats/ragdoll.webp';
import { initWebAnalytics, trackBadgeShare, trackWebEvent } from '../../analytics/webAnalytics.ts';
import {
  DEFAULT_BOARD,
  drawTierToken,
  getTierSpec,
  MERGE_TIERS,
  MergeCatEngine,
  MergeCatRenderer,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  renderRankPoster,
  type AccessoryKind,
  type Canvas2DContextLike,
  type GameSnapshot,
  type SpriteAtlas,
} from '../core/index.ts';
import { createWebSoundAdapter } from './webAudio.ts';

const ACCESSORY_SVG_MAP: Record<AccessoryKind, string> = {
  sunglasses:
    '<svg class="line-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#242537" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10h20"/><rect x="3" y="10" width="7" height="5" rx="2" fill="#FFCF45"/><rect x="14" y="10" width="7" height="5" rx="2" fill="#FFCF45"/><path d="M10 12h4"/></svg>',
  'shell-clip':
    '<svg class="line-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#242537" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16a8 8 0 0 1 16 0Z" fill="#FFE6B3"/><path d="M12 8v8M8.5 9.5L11 16M15.5 9.5L13 16"/><path d="M8 16h8v2.5a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 18.5Z" fill="#FFCF45"/></svg>',
  'mini-ring':
    '<svg class="line-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#242537" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8" fill="#FF8D78"/><circle cx="12" cy="12" r="3.5" fill="#FFFDF5"/><path d="M12 4v4.5M12 15.5V20M4 12h4.5M15.5 12H20"/></svg>',
};

function installZoomGuard(): void {
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });

  // 300ms 快速双击防缩放保护（不阻断单指拖拽与正常交互）
  let lastTouchEndAt = 0;
  document.addEventListener(
    'touchend',
    (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouchEndAt <= 300 && e.touches.length === 0) {
        const target = e.target as HTMLElement | null;
        if (target && !target.closest('button, a, input, textarea')) {
          e.preventDefault();
        }
      }
      lastTouchEndAt = now;
    },
    { passive: false },
  );
}

const BEST_SCORE_KEY = 'momoyu_merge_cat_best_v1';

function readBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_KEY, String(Math.max(0, Math.floor(score))));
  } catch {}
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
    img.src = src;
  });
}

function drawMiniToken(canvas: HTMLCanvasElement, tier: number, sprites: SpriteAtlas): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = canvas.clientWidth || Number(canvas.getAttribute('width')) || 40;
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  drawTierToken(ctx as unknown as Canvas2DContextLike, tier, size * 0.44, sprites, { time: 0 });
  ctx.restore();
}

async function bootstrap(): Promise<void> {
  // 匿名访问埋点（零外部依赖，离线自动静默）
  initWebAnalytics({ pagePath: '/play/', toolId: 'play-merge-cat' });
  installZoomGuard();

  const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const brandAvatar = document.getElementById('brandAvatar') as HTMLImageElement | null;
  if (brandAvatar) brandAvatar.src = ragdollUrl;

  const scoreEl = document.getElementById('scoreVal');
  const bestEl = document.getElementById('bestVal');
  const mobileScoreEl = document.getElementById('mobileScoreVal');
  const mobileBestEl = document.getElementById('mobileBestVal');
  const nextNameEl = document.getElementById('nextTierName');
  const nextCanvasDesktop = document.getElementById('nextCanvasDesktop') as HTMLCanvasElement | null;
  const nextCanvasMobile = document.getElementById('nextCanvasMobile') as HTMLCanvasElement | null;
  const chainGrid = document.getElementById('chainGrid');
  const mobileChainBar = document.getElementById('mobileChainBar');
  const soundBtn = document.getElementById('soundBtn') as HTMLButtonElement | null;
  const soundBtnText = document.getElementById('soundBtnText');
  const restartBtn = document.getElementById('restartBtn');
  const finishNowBtn = document.getElementById('finishNowBtn');
  const topRestartBtn = document.getElementById('topRestartBtn');
  const mobileFinishBtn = document.getElementById('mobileFinishBtn');
  const mobileRedeemBtn = document.getElementById('mobileRedeemBtn') as HTMLButtonElement | null;
  const mobileRedeemLabel = document.getElementById('mobileRedeemLabel');
  const mobileRedeemCode = document.getElementById('mobileRedeemCode');
  const stageToast = document.getElementById('stageToast');
  const redeemMini = document.getElementById('redeemMini');
  const redeemMiniCode = document.getElementById('redeemMiniCode');

  // 结算弹窗元素
  const modalBackdrop = document.getElementById('settlementModal');
  const modalClose = document.getElementById('modalClose');
  const posterPreviewWrap = document.getElementById('posterPreviewWrap');
  const downloadPosterBtn = document.getElementById('downloadPosterBtn') as HTMLAnchorElement | null;
  const playAgainBtn = document.getElementById('playAgainBtn');
  const redeemCard = document.getElementById('redeemCard');
  const redeemAccessoryIcon = document.getElementById('redeemAccessoryIcon');
  const redeemAccessoryTitle = document.getElementById('redeemAccessoryTitle');
  const redeemCodeText = document.getElementById('redeemCodeText');
  const copyRedeemBtn = document.getElementById('copyRedeemBtn') as HTMLButtonElement | null;

  const sound = createWebSoundAdapter();
  const sprites: SpriteAtlas = {};
  const renderer = new MergeCatRenderer(sprites);

  let toastTimer = 0;
  function showToast(msg: string): void {
    if (!stageToast) return;
    stageToast.textContent = msg;
    stageToast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      stageToast.classList.remove('show');
    }, 2400);
  }

  // 构建桌面 8 阶图鉴与手机底部 8 阶进化条
  const desktopChainNodes = new Map<number, { root: HTMLElement; canvas: HTMLCanvasElement }>();
  const mobileChainNodes = new Map<number, { root: HTMLElement; canvas: HTMLCanvasElement }>();

  for (const spec of MERGE_TIERS) {
    if (chainGrid) {
      const item = document.createElement('div');
      item.className = 'chain-item';
      item.dataset.tier = String(spec.level);
      const c = document.createElement('canvas');
      c.width = 40;
      c.height = 40;
      const lbl = document.createElement('span');
      lbl.className = 'chain-label';
      lbl.textContent = spec.name;
      item.appendChild(c);
      item.appendChild(lbl);
      chainGrid.appendChild(item);
      desktopChainNodes.set(spec.level, { root: item, canvas: c });
    }
    if (mobileChainBar) {
      const mItem = document.createElement('div');
      mItem.className = 'm-chain-node';
      mItem.dataset.tier = String(spec.level);
      const mc = document.createElement('canvas');
      mc.width = 30;
      mc.height = 30;
      const ml = document.createElement('span');
      ml.textContent = spec.shortName;
      mItem.appendChild(mc);
      mItem.appendChild(ml);
      mobileChainBar.appendChild(mItem);
      mobileChainNodes.set(spec.level, { root: mItem, canvas: mc });
    }
  }

  function redrawAllTierIcons(): void {
    for (const spec of MERGE_TIERS) {
      const d = desktopChainNodes.get(spec.level);
      if (d) drawMiniToken(d.canvas, spec.level, sprites);
      const m = mobileChainNodes.get(spec.level);
      if (m) drawMiniToken(m.canvas, spec.level, sprites);
    }
    updateNextPreview(engine.nextTier);
  }

  function updateNextPreview(tier: number): void {
    const spec = getTierSpec(tier);
    if (nextNameEl) nextNameEl.textContent = spec.name;
    if (nextCanvasDesktop) drawMiniToken(nextCanvasDesktop, tier, sprites);
    if (nextCanvasMobile) drawMiniToken(nextCanvasMobile, tier, sprites);
  }

  function renderPosterDataUrl(snapshot: GameSnapshot): string {
    const off = document.createElement('canvas');
    off.width = POSTER_WIDTH;
    off.height = POSTER_HEIGHT;
    const octx = off.getContext('2d');
    if (octx) {
      renderRankPoster(octx as unknown as Canvas2DContextLike, snapshot, sprites);
    }
    return off.toDataURL('image/png');
  }

  function openSettlementModal(snapshot: GameSnapshot): void {
    const dataUrl = renderPosterDataUrl(snapshot);
    if (posterPreviewWrap) {
      let img = document.getElementById('posterImg') as HTMLImageElement | null;
      if (!img) {
        img = document.createElement('img');
        img.id = 'posterImg';
        posterPreviewWrap.replaceChildren(img);
      }
      img.src = dataUrl;
      img.alt = `今日摸鱼段位证 · ${snapshot.rank.title}`;
    }
    if (downloadPosterBtn) {
      downloadPosterBtn.href = dataUrl;
      downloadPosterBtn.download = `momoyu-rank-${snapshot.score}.png`;
    }
    if (redeemCard && snapshot.redeemCode) {
      redeemCard.classList.add('show');
      if (redeemAccessoryIcon) {
        redeemAccessoryIcon.innerHTML = ACCESSORY_SVG_MAP[snapshot.redeemCode.accessoryId] || '';
      }
      if (redeemAccessoryTitle) {
        redeemAccessoryTitle.textContent = `配饰·${snapshot.redeemCode.accessoryName}`;
      }
      if (redeemCodeText) {
        redeemCodeText.textContent = snapshot.redeemCode.code;
      }
    } else if (redeemCard) {
      redeemCard.classList.remove('show');
    }
    modalBackdrop?.classList.add('open');
    trackBadgeShare('play_merge_settlement', {
      score: snapshot.score,
      max_tier: snapshot.maxTier,
      has_redeem: Boolean(snapshot.redeemCode),
    });
  }

  function closeSettlementModal(): void {
    modalBackdrop?.classList.remove('open');
  }

  function syncHud(snapshot: GameSnapshot): void {
    const scoreStr = String(snapshot.score);
    const bestStr = String(snapshot.bestScore);
    if (scoreEl) scoreEl.textContent = scoreStr;
    if (bestEl) bestEl.textContent = bestStr;
    if (mobileScoreEl) mobileScoreEl.textContent = scoreStr;
    if (mobileBestEl) mobileBestEl.textContent = bestStr;
    saveBestScore(snapshot.bestScore);
    updateNextPreview(snapshot.nextTier);

    const unlocked = new Set(snapshot.unlockedTiers);
    for (const spec of MERGE_TIERS) {
      const isUnlocked = unlocked.has(spec.level);
      const isLatest = spec.level === snapshot.maxTier;
      const d = desktopChainNodes.get(spec.level);
      if (d) {
        d.root.classList.toggle('unlocked', isUnlocked);
        d.root.classList.toggle('latest', isLatest);
      }
      const m = mobileChainNodes.get(spec.level);
      if (m) {
        m.root.classList.toggle('unlocked', isUnlocked);
      }
    }

    if (redeemMini && redeemMiniCode) {
      if (snapshot.redeemCode) {
        redeemMini.classList.add('show');
        redeemMiniCode.textContent = snapshot.redeemCode.code;
      } else {
        redeemMini.classList.remove('show');
      }
    }

    if (mobileRedeemBtn && mobileRedeemLabel && mobileRedeemCode) {
      if (snapshot.redeemCode) {
        mobileRedeemBtn.disabled = false;
        mobileRedeemBtn.classList.add('unlocked');
        mobileRedeemLabel.textContent = snapshot.redeemCode.accessoryName;
        mobileRedeemCode.textContent = snapshot.redeemCode.code;
      } else {
        mobileRedeemBtn.disabled = true;
        mobileRedeemBtn.classList.remove('unlocked');
        mobileRedeemLabel.textContent = '合出奶盖掉海边配饰码';
        mobileRedeemCode.textContent = '';
      }
    }
  }

  let hasTrackedStart = false;
  const engine = new MergeCatEngine({
    board: DEFAULT_BOARD,
    sound,
    initialBestScore: readBestScore(),
    callbacks: {
      onSnapshotChange: (snap) => syncHud(snap),
      onRedeemUnlocked: (redeem) => {
        showToast(`掉落限定配饰「${redeem.accessoryName}」兑换码 ${redeem.code}`);
      },
      onGameOver: (snap) => {
        openSettlementModal(snap);
      },
    },
  });

  // 同步加载三猫 512×512 高清原图
  const [blackImg, calicoImg, ragdollImg] = await Promise.all([
    loadImage(blackUrl),
    loadImage(calicoUrl),
    loadImage(ragdollUrl),
  ]);
  sprites.black = blackImg;
  sprites.calico = calicoImg;
  sprites.ragdoll = ragdollImg;
  renderer.setSprites(sprites);
  redrawAllTierIcons();

  // 画布 DPR 适配
  function resizeCanvas(): void {
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(DEFAULT_BOARD.width * dpr);
    canvas.height = Math.round(DEFAULT_BOARD.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', () => {
    resizeCanvas();
    redrawAllTierIcons();
  });

  // 指针坐标转换到逻辑坐标系
  function clientToBoardX(clientX: number): number {
    if (!canvas) return engine.aimX;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return engine.aimX;
    return ((clientX - rect.left) / rect.width) * DEFAULT_BOARD.width;
  }

  function triggerDropAt(boardX?: number): void {
    if (!hasTrackedStart) {
      hasTrackedStart = true;
      trackWebEvent('web_challenge_start', { game: 'merge-cat' });
    }
    engine.dropCurrent(boardX);
  }

  let activePointerId: number | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (engine.phase !== 'playing') return;
    e.preventDefault();
    activePointerId = e.pointerId;
    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    }
    engine.setAimX(clientToBoardX(e.clientX));
  });

  canvas.addEventListener('pointermove', (e) => {
    if (engine.phase !== 'playing') return;
    if (e.pointerType === 'mouse' || activePointerId === e.pointerId) {
      engine.setAimX(clientToBoardX(e.clientX));
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (activePointerId !== e.pointerId) return;
    e.preventDefault();
    const x = clientToBoardX(e.clientX);
    activePointerId = null;
    triggerDropAt(x);
  });

  canvas.addEventListener('pointercancel', () => {
    activePointerId = null;
  });

  // PC 键盘控制（方向键 / A / D 移动，空格 / Enter 投放）
  window.addEventListener('keydown', (e) => {
    if (modalBackdrop?.classList.contains('open')) {
      if (e.key === 'Escape') closeSettlementModal();
      return;
    }
    if (engine.phase !== 'playing') return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      engine.moveAimBy(-18);
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      engine.moveAimBy(18);
    } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      triggerDropAt();
    }
  });

  // 静音开关
  soundBtn?.addEventListener('click', () => {
    const nextMuted = !sound.isMuted();
    sound.setMuted(nextMuted);
    soundBtn.classList.toggle('muted', nextMuted);
    soundBtn.setAttribute('aria-pressed', String(!nextMuted));
    if (soundBtnText) soundBtnText.textContent = nextMuted ? '已静音' : '音效开';
  });

  function restartGame(): void {
    closeSettlementModal();
    hasTrackedStart = false;
    engine.reset();
    showToast('新的一局开始啦，快把黑米、花卷、奶盖合出来～');
  }

  restartBtn?.addEventListener('click', restartGame);
  topRestartBtn?.addEventListener('click', restartGame);
  playAgainBtn?.addEventListener('click', restartGame);
  finishNowBtn?.addEventListener('click', () => {
    engine.finishGame();
  });
  mobileFinishBtn?.addEventListener('click', () => {
    engine.finishGame();
  });
  modalClose?.addEventListener('click', closeSettlementModal);
  modalBackdrop?.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeSettlementModal();
  });

  async function copyRedeemCode(button?: HTMLButtonElement | null): Promise<void> {
    const code = engine.redeemCode?.code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      if (button) {
        button.textContent = '已复制';
        window.setTimeout(() => {
          button.textContent = '复制';
        }, 1800);
      }
      showToast(`已复制兑换码 ${code}，回桌面端伴侣面板佩戴`);
    } catch {
      showToast(`请手动复制兑换码：${code}`);
    }
  }

  copyRedeemBtn?.addEventListener('click', () => {
    copyRedeemCode(copyRedeemBtn);
  });
  mobileRedeemBtn?.addEventListener('click', () => {
    copyRedeemCode(null);
  });

  // 暴露轻量调试与验证句柄（不影响正常交互，便于自动化验证）
  (window as unknown as Record<string, unknown>).__MOMOYU_PLAY__ = {
    engine,
    getSnapshot: () => engine.getSnapshot(),
    renderPosterDataUrl: () => renderPosterDataUrl(engine.getSnapshot()),
  };

  // 60fps 主循环
  let lastTime = performance.now();
  function frame(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    engine.step(dt);
    renderer.render(ctx as unknown as Canvas2DContextLike, engine);
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
}

bootstrap();
