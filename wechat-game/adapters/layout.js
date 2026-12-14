/**
 * 微信小游戏竖屏 HUD 胶囊安全区与流式结算卡片布局计算（纯函数，便于单测验证）
 */

function computeHudAndStageLayout({
  screenWidth,
  screenHeight,
  statusBarHeight = 20,
  menuRect = null,
  boardWidth = 420,
  boardHeight = 580,
}) {
  const menuBottom = menuRect && typeof menuRect.bottom === 'number' ? menuRect.bottom : 0;
  const hudTop = Math.max(menuBottom + 14, (statusBarHeight || 20) + 48);
  const hudHeight = 28;
  const hudTextY = hudTop + hudHeight * 0.5;
  const stageTop = hudTop + hudHeight + 8;
  const footerReserve = 24;
  const availW = Math.max(200, screenWidth - 20);
  const availH = Math.max(240, screenHeight - stageTop - footerReserve);
  const stageScale = Math.min(availW / boardWidth, availH / boardHeight);
  const stageW = boardWidth * stageScale;
  const stageH = boardHeight * stageScale;
  const stageX = (screenWidth - stageW) * 0.5;
  const stageY = stageTop + (availH - stageH) * 0.5;

  return {
    hudTop,
    hudHeight,
    hudTextY,
    stageTop,
    stageScale,
    stageW,
    stageH,
    stageX,
    stageY,
  };
}

function computeSettlementLayout({
  screenWidth,
  screenHeight,
  hasRedeemCode = false,
  bannerReserve = 64,
}) {
  const padX = 18;
  const padTop = 22;
  const padBottom = 18;
  const cardW = Math.min(344, screenWidth - 28);
  const btnW = cardW - padX * 2;
  const compact = screenHeight < 700;
  const btnH = compact ? 38 : 42;
  const btnGap = compact ? 8 : 10;

  const titleOffset = padTop + 12;
  const rankOffset = titleOffset + (compact ? 30 : 34);
  const scoreOffset = rankOffset + (compact ? 26 : 30);
  const beatOffset = scoreOffset + (compact ? 22 : 26);
  const redeemOffset = hasRedeemCode ? beatOffset + (compact ? 26 : 30) : beatOffset;
  const firstBtnOffset = redeemOffset + (hasRedeemCode ? (compact ? 22 : 26) : (compact ? 18 : 22));

  const buttonsTotalH = btnH * 4 + btnGap * 3;
  const cardH = firstBtnOffset + buttonsTotalH + padBottom;
  const usableHeight = Math.max(cardH + 16, screenHeight - bannerReserve);
  const cardX = Math.round((screenWidth - cardW) * 0.5);
  const cardY = Math.max(12, Math.round((usableHeight - cardH) * 0.5));

  const btnX = cardX + padX;
  const btnY0 = cardY + firstBtnOffset;

  const buttons = {
    share: { x: btnX, y: btnY0, w: btnW, h: btnH },
    savePoster: { x: btnX, y: btnY0 + (btnH + btnGap) * 1, w: btnW, h: btnH },
    restart: { x: btnX, y: btnY0 + (btnH + btnGap) * 2, w: btnW, h: btnH },
    miniProgram: { x: btnX, y: btnY0 + (btnH + btnGap) * 3, w: btnW, h: btnH },
  };

  return {
    card: { x: cardX, y: cardY, w: cardW, h: cardH },
    bannerReserve,
    textY: {
      title: cardY + titleOffset,
      rank: cardY + rankOffset,
      score: cardY + scoreOffset,
      beat: cardY + beatOffset,
      redeem: cardY + redeemOffset,
    },
    buttons,
  };
}

module.exports = {
  computeHudAndStageLayout,
  computeSettlementLayout,
};
