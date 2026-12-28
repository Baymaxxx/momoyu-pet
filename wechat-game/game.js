/**
 * 《合成大摸鱼》微信小游戏主入口
 * 直接复用 src/play-merge-cat/core 打包产物 dist-core/index.js，实现 H5 与微信小游戏 100% 同源
 */
const core = require('./dist-core/index.js');
const {
  shareChallengeCard,
  navigateToCatMiniProgram,
  adSlots,
  createWxSoundAdapter,
} = require('./adapters/wxPlatform.js');
const {
  computeHudAndStageLayout,
  computeSettlementLayout,
} = require('./adapters/layout.js');

const {
  DEFAULT_BOARD,
  MergeCatEngine,
  MergeCatRenderer,
  POSTER_WIDTH,
  POSTER_HEIGHT,
  renderRankPoster,
  SEASIDE_PALETTE,
  getTierSpec,
} = core;

const sysInfo = wx.getSystemInfoSync();
const screenWidth = sysInfo.windowWidth;
const screenHeight = sysInfo.windowHeight;
const dpr = Math.min(2, sysInfo.pixelRatio || 1);

// 读取微信右上角原生胶囊位置（带降级兜底），确保 HUD 排在胶囊下方安全区
let menuRect = null;
try {
  if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
    menuRect = wx.getMenuButtonBoundingClientRect();
  }
} catch (_e) {
  menuRect = null;
}

const layout = computeHudAndStageLayout({
  screenWidth,
  screenHeight,
  statusBarHeight: sysInfo.statusBarHeight || 20,
  menuRect,
  boardWidth: DEFAULT_BOARD.width,
  boardHeight: DEFAULT_BOARD.height,
});

const { hudTextY, stageScale, stageW, stageX, stageY } = layout;

const canvas = wx.createCanvas();
canvas.width = Math.round(screenWidth * dpr);
canvas.height = Math.round(screenHeight * dpr);
const ctx = canvas.getContext('2d');

function drawRoundRect(c, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

function loadWxSprite(relPath) {
  return new Promise((resolve) => {
    const img = wx.createImage();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = relPath;
  });
}

const sprites = { black: null, calico: null, ragdoll: null };
const sound = createWxSoundAdapter();
const renderer = new MergeCatRenderer(sprites);

let bestScore = 0;
try {
  bestScore = Number(wx.getStorageSync('momoyu_merge_cat_best_v1')) || 0;
} catch (_e) {
  bestScore = 0;
}

let showSettlement = false;
let latestSnapshot = null;
let settlementLayout = computeSettlementLayout({
  screenWidth,
  screenHeight,
  hasRedeemCode: false,
});

function refreshSettlementLayout(snap) {
  settlementLayout = computeSettlementLayout({
    screenWidth,
    screenHeight,
    hasRedeemCode: Boolean(snap && snap.redeemCode),
  });
}

const engine = new MergeCatEngine({
  board: DEFAULT_BOARD,
  sound,
  initialBestScore: bestScore,
  callbacks: {
    onSnapshotChange(snap) {
      latestSnapshot = snap;
      if (snap.bestScore > bestScore) {
        bestScore = snap.bestScore;
        try {
          wx.setStorageSync('momoyu_merge_cat_best_v1', bestScore);
        } catch (_e) {}
      }
    },
    onGameOver(snap) {
      latestSnapshot = snap;
      refreshSettlementLayout(snap);
      showSettlement = true;
      adSlots.showBanner();
    },
  },
});
latestSnapshot = engine.getSnapshot();

if (typeof wx.showShareMenu === 'function') {
  wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
}
if (typeof wx.onShareAppMessage === 'function') {
  wx.onShareAppMessage(() => {
    const snap = engine.getSnapshot();
    return shareChallengeCard({
      score: snap.score,
      rankTitle: snap.rank.title,
      maxTierName: snap.maxTierName,
    });
  });
}

function hitRect(rect, px, py) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

/** 离屏 Canvas 渲染 900×1200 今日摸鱼段位证并保存至相册 */
function saveRankPosterToAlbum() {
  const off = wx.createCanvas();
  off.width = POSTER_WIDTH;
  off.height = POSTER_HEIGHT;
  const octx = off.getContext('2d');
  renderRankPoster(octx, engine.getSnapshot(), sprites);
  off.toTempFilePath({
    fileType: 'png',
    success(res) {
      wx.saveImageToPhotosAlbum({
        filePath: res.tempFilePath,
        success() {
          wx.showToast({ title: '段位证已存相册', icon: 'success' });
        },
        fail() {
          wx.showToast({ title: '请允许相册权限后重试', icon: 'none' });
        },
      });
    },
    fail() {
      wx.showToast({ title: '海报导出失败', icon: 'none' });
    },
  });
}

function screenToBoardX(clientX) {
  return ((clientX - stageX) / stageW) * DEFAULT_BOARD.width;
}

let isTouchingStage = false;
wx.onTouchStart((e) => {
  const touch = e.touches && e.touches[0];
  if (!touch) return;
  const px = touch.clientX;
  const py = touch.clientY;

  if (showSettlement) {
    const btns = settlementLayout.buttons;
    if (hitRect(btns.share, px, py)) {
      const snap = engine.getSnapshot();
      shareChallengeCard({
        score: snap.score,
        rankTitle: snap.rank.title,
        maxTierName: snap.maxTierName,
      });
    } else if (hitRect(btns.savePoster, px, py)) {
      saveRankPosterToAlbum();
    } else if (hitRect(btns.restart, px, py)) {
      showSettlement = false;
      adSlots.hideBanner();
      engine.reset();
    } else if (hitRect(btns.miniProgram, px, py)) {
      navigateToCatMiniProgram({ score: engine.score });
    }
    return;
  }

  isTouchingStage = true;
  engine.setAimX(screenToBoardX(px));
});

wx.onTouchMove((e) => {
  if (!isTouchingStage || showSettlement) return;
  const touch = e.touches && e.touches[0];
  if (!touch) return;
  engine.setAimX(screenToBoardX(touch.clientX));
});

wx.onTouchEnd((e) => {
  if (!isTouchingStage || showSettlement) return;
  isTouchingStage = false;
  const touch = e.changedTouches && e.changedTouches[0];
  if (touch) {
    engine.dropCurrent(screenToBoardX(touch.clientX));
  } else {
    engine.dropCurrent();
  }
});

function drawHud() {
  const snap = latestSnapshot || engine.getSnapshot();
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.font = '800 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`得分 ${snap.score}`, stageX + 4, hudTextY);

  ctx.textAlign = 'center';
  ctx.font = '700 14px sans-serif';
  ctx.fillStyle = SEASIDE_PALETTE.pineInk;
  ctx.fillText(`最高 ${snap.bestScore}`, screenWidth * 0.5, hudTextY);

  const nextSpec = getTierSpec(snap.nextTier);
  ctx.textAlign = 'right';
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.fillText(`下一颗：${nextSpec.name}`, stageX + stageW - 4, hudTextY);
}

function drawSettlementOverlay() {
  const snap = latestSnapshot || engine.getSnapshot();
  refreshSettlementLayout(snap);
  const { card, textY, buttons } = settlementLayout;

  ctx.save();
  ctx.fillStyle = 'rgba(36, 37, 55, 0.72)';
  ctx.fillRect(0, 0, screenWidth, screenHeight);

  // 圆角粗墨结算主卡片（4 颗按钮全部完整包裹在卡片内）
  drawRoundRect(ctx, card.x, card.y, card.w, card.h, 22);
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.fill();
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 21px sans-serif';
  ctx.fillText('今日摸鱼段位证', screenWidth * 0.5, textY.title);

  ctx.fillStyle = snap.rank.accentColor;
  ctx.font = '800 17px sans-serif';
  ctx.fillText(snap.rank.title, screenWidth * 0.5, textY.rank);

  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.font = '700 15px sans-serif';
  ctx.fillText(`得分 ${snap.score} · 最高合成：${snap.maxTierName}`, screenWidth * 0.5, textY.score);
  ctx.fillStyle = SEASIDE_PALETTE.pineInk;
  ctx.font = '700 14px sans-serif';
  ctx.fillText(`击败全网 ${snap.rank.beatPercent}% 摸鱼搭子`, screenWidth * 0.5, textY.beat);

  if (snap.redeemCode) {
    ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
    ctx.font = '800 14px sans-serif';
    ctx.fillText(
      `限定配饰（${snap.redeemCode.accessoryName}）：${snap.redeemCode.code}`,
      screenWidth * 0.5,
      textY.redeem,
    );
  }

  const drawBtn = (rect, bg, fg, label) => {
    drawRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = SEASIDE_PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = '800 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5);
  };

  drawBtn(buttons.share, SEASIDE_PALETTE.arcadeGold, SEASIDE_PALETTE.ink, '发群挑衅摸鱼搭子');
  drawBtn(buttons.savePoster, SEASIDE_PALETTE.mintGreen, SEASIDE_PALETTE.mintDeep, '保存 900×1200 段位证');
  drawBtn(buttons.restart, SEASIDE_PALETTE.warmPaperBright, SEASIDE_PALETTE.ink, '再来一局');
  drawBtn(buttons.miniProgram, SEASIDE_PALETTE.ink, SEASIDE_PALETTE.warmPaperBright, '去「桌角有只猫」领同款活猫');
  ctx.restore();
}

Promise.all([
  loadWxSprite('trio-avatars/black.webp'),
  loadWxSprite('trio-avatars/calico.webp'),
  loadWxSprite('trio-avatars/ragdoll.webp'),
]).then(([black, calico, ragdoll]) => {
  sprites.black = black;
  sprites.calico = calico;
  sprites.ragdoll = ragdoll;
  renderer.setSprites(sprites);
});

let lastTs = Date.now();
function loop() {
  const now = Date.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;

  engine.step(dt);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bgGrad = ctx.createLinearGradient(0, 0, 0, screenHeight);
  bgGrad.addColorStop(0, SEASIDE_PALETTE.skyTop);
  bgGrad.addColorStop(0.55, SEASIDE_PALETTE.skyBottom);
  bgGrad.addColorStop(1, SEASIDE_PALETTE.warmPaper);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, screenWidth, screenHeight);

  drawHud();

  ctx.save();
  ctx.translate(stageX, stageY);
  ctx.scale(stageScale, stageScale);
  renderer.render(ctx, engine);
  ctx.restore();

  if (showSettlement) {
    drawSettlementOverlay();
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
