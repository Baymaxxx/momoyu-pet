export type DesktopTopOverlayId =
  | 'momoyu-gift-pill'
  | 'momoyu-drop-popover'
  | 'momoyu-onboard-pill'
  | 'momoyu-unread-badge'
  | 'friend-interaction-bubble'
  | 'momoyu-drop-hover-hint'
  | 'momoyu-return-pill'
  | 'momoyu-corner-pin'
  | 'momoyu-sticker-speech';

export interface DesktopTopOverlaySpec {
  readonly id: DesktopTopOverlayId;
  /** Minimum logical window width needed so the pill renders unclipped with comfortable side margins. */
  readonly minStageWidthLog: number;
  /** Baseline expanded height so the first headroom IPC sizes cleanly in one shot even from compact media queries. */
  readonly minHeightPx: number;
  /** Baseline expanded top inset matching CSS `top`. */
  readonly minTopPx: number;
  /** Whether the overlay contains clickable controls and requires Rust `headroom_banner_open` hit-testing. */
  readonly interactive: boolean;
}

export const DESKTOP_TOP_OVERLAY_SPECS: readonly DesktopTopOverlaySpec[] = [
  {
    id: 'momoyu-drop-popover',
    minStageWidthLog: 312,
    minHeightPx: 76,
    minTopPx: 6,
    interactive: true,
  },
  {
    id: 'momoyu-onboard-pill',
    minStageWidthLog: 288,
    minHeightPx: 64,
    minTopPx: 8,
    interactive: true,
  },
  {
    id: 'momoyu-gift-pill',
    minStageWidthLog: 280,
    minHeightPx: 38,
    minTopPx: 10,
    interactive: true,
  },
  {
    id: 'momoyu-unread-badge',
    minStageWidthLog: 220,
    minHeightPx: 30,
    minTopPx: 10,
    interactive: true,
  },
  {
    id: 'friend-interaction-bubble',
    minStageWidthLog: 260,
    minHeightPx: 44,
    minTopPx: 8,
    interactive: true,
  },
  {
    id: 'momoyu-drop-hover-hint',
    minStageWidthLog: 240,
    minHeightPx: 30,
    minTopPx: 10,
    interactive: false,
  },
  {
    id: 'momoyu-return-pill',
    minStageWidthLog: 256,
    minHeightPx: 28,
    minTopPx: 10,
    interactive: false,
  },
  {
    id: 'momoyu-corner-pin',
    minStageWidthLog: 232,
    minHeightPx: 28,
    minTopPx: 10,
    interactive: false,
  },
  {
    id: 'momoyu-sticker-speech',
    minStageWidthLog: 240,
    minHeightPx: 40,
    minTopPx: 8,
    interactive: false,
  },
];

export interface ActiveDesktopTopOverlay {
  readonly id: DesktopTopOverlayId;
  readonly topPx: number;
  readonly heightPx: number;
  readonly minStageWidthLog: number;
  readonly interactive: boolean;
}

export interface DesktopTopOverlayNeedsInput {
  readonly stageWidth: number;
  readonly builtInHeadroomPx: number;
  readonly agentStackHeightPx: number;
  readonly hasAgentOrSanta: boolean;
  readonly santaInteractive: boolean;
  readonly handoverActive: boolean;
  readonly minAgentStageWidthLog: number;
  readonly activeTopOverlays: readonly ActiveDesktopTopOverlay[];
}

export interface DesktopTopOverlayNeedsResult {
  readonly neededHeadroomLog: number;
  readonly neededHorizLog: number;
  readonly visible: boolean;
  readonly headroomBannerOpen: boolean;
}

const DEFAULT_TOP_MARGIN_PX = 6;
const STACK_GAP_PX = 6;
/**
 * Rust `headroom_banner_hit_height_log` always guarantees at least `top_offset_log + 58px` of
 * clickable band from window top. Keeping interactive overlay bottoms within `top_offset_log + 54px`
 * leaves a 4px safety margin so buttons never fall into the click-through zone.
 */
const INTERACTIVE_HIT_BAND_SAFE_PX = 54;

export function computeDesktopTopOverlayNeeds(
  input: DesktopTopOverlayNeedsInput,
): DesktopTopOverlayNeedsResult {
  const stageW = Math.max(1, Number.isFinite(input.stageWidth) ? input.stageWidth : 1);
  const rawAnchorTopPx = input.builtInHeadroomPx + DEFAULT_TOP_MARGIN_PX;

  let maxOverlayBottomPx = 0;
  let maxInteractiveBottomPx = 0;
  let maxRequiredStageW = input.hasAgentOrSanta ? input.minAgentStageWidthLog : 0;
  let anyTopOverlayInteractive = false;

  for (const overlay of input.activeTopOverlays) {
    const topPx = Math.max(0, Number.isFinite(overlay.topPx) ? overlay.topPx : 0);
    const heightPx = Math.max(0, Number.isFinite(overlay.heightPx) ? overlay.heightPx : 0);
    const bottomPx = topPx + heightPx;
    if (bottomPx > maxOverlayBottomPx) {
      maxOverlayBottomPx = bottomPx;
    }
    if (overlay.interactive) {
      anyTopOverlayInteractive = true;
      if (bottomPx > maxInteractiveBottomPx) {
        maxInteractiveBottomPx = bottomPx;
      }
    }
    if (overlay.minStageWidthLog > maxRequiredStageW) {
      maxRequiredStageW = overlay.minStageWidthLog;
    }
  }

  const hasTopOverlay = input.activeTopOverlays.length > 0;
  const visible = input.hasAgentOrSanta || hasTopOverlay;
  const agentStackH = Math.max(0, input.agentStackHeightPx);

  let neededHeadroomLog = 0;
  if (visible) {
    let requiredTopSpacePx = 0;
    if (hasTopOverlay && input.hasAgentOrSanta && agentStackH > 0) {
      requiredTopSpacePx = maxOverlayBottomPx + STACK_GAP_PX + agentStackH;
    } else if (hasTopOverlay) {
      requiredTopSpacePx = maxOverlayBottomPx;
    } else {
      requiredTopSpacePx = agentStackH + DEFAULT_TOP_MARGIN_PX;
    }
    const clearanceHeadroom = Math.max(0, Math.ceil(requiredTopSpacePx - rawAnchorTopPx));
    const interactiveHitHeadroom = anyTopOverlayInteractive
      ? Math.max(0, Math.ceil(maxInteractiveBottomPx - INTERACTIVE_HIT_BAND_SAFE_PX))
      : 0;
    neededHeadroomLog = Math.max(clearanceHeadroom, interactiveHitHeadroom);
  }

  const neededHorizLog =
    visible && !input.handoverActive && maxRequiredStageW > 0
      ? Math.max(0, Math.ceil(maxRequiredStageW - stageW))
      : 0;

  return {
    neededHeadroomLog,
    neededHorizLog,
    visible,
    headroomBannerOpen: input.santaInteractive || anyTopOverlayInteractive,
  };
}
