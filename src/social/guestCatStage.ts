import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from '../catSkins';
import {
  getSharedFxAssetCache,
  isDualCatPack,
  selectPropPack,
  selectVisitPack,
  type FxAssetCache,
} from '../fxAtlas/fxAssetCache';
import type { FxAtlasPlayer } from '../fxAtlas/fxAtlasPlayer';
import type { FxDrawBox, FxPackEntry, FxZLayer } from '../fxAtlas/types';

export type GuestVisitKind =
  | 'peek'
  | 'mischief'
  | 'sync_typing'
  | 'highfive'
  | 'offer'
  | 'wave'
  | 'coffee'
  | 'fireworks'
  | 'pomodoro'
  | 'cat_stack'
  | 'counter_slap'
  | 'counter_caught'
  | 'counter_hug';

export interface GuestVisitRequest {
  kind: GuestVisitKind | string;
  sender: string;
  breed?: string;
  direction?: 'incoming' | 'outgoing';
  durationMs?: number;
}

export interface ActiveDualCatSnapshot {
  active: boolean;
  kind: GuestVisitKind | null;
  isStacked: boolean;
  direction: 'incoming' | 'outgoing' | null;
  guestBreed: string | null;
  guestName: string | null;
  startedAt: number | null;
  remainingMs: number;
}

export interface CatStackPoseMetrics {
  phase: 'jump_in' | 'stacked' | 'jump_out';
  gx: number;
  gy: number;
  rot: number;
  scaleX: number;
  scaleY: number;
  effScale: number;
  topMostY: number;
  badgeY: number;
  presence: number;
  wobbling: boolean;
}

export interface GuestCatCallbacks {
  onKeySlap?: (vk: number) => void;
  onHostReaction?: (reaction: 'cross' | 'happy' | 'curious' | 'chin') => void;
  fxAtlasPlayer?: FxAtlasPlayer | null;
  fxAssetCache?: FxAssetCache | null;
  getHostBreed?: () => string;
  getSkinByBreed?: (breedId: string) => CatSkinConfig | null;
  getHostHeadCrownAnchor?: () => { x: number; y: number; unitScale?: number } | null;
  setHostOverride?: (active: boolean) => void;
  isMuted?: () => boolean;
}

/**
 * Determines whether a visit pack should take over rendering the host cat
 * (dual-cat panoramic scenes and host-cat counter_slap punches) to prevent
 * double-host / triple-cat stacking artifacts.
 */
export function shouldTakeOverHostForVisitPack(
  pack: FxPackEntry | null | undefined,
  kind: GuestVisitKind,
): boolean {
  if (!pack) return false;
  if (isDualCatPack(pack)) return true;
  if (kind === 'counter_slap' && pack.packId.toLowerCase().startsWith('visit-slap-')) return true;
  return false;
}

/**
 * Determines whether a universal prop overlay should be skipped because the
 * selected visit pack already renders that prop inside its own dual-cat scene.
 */
export function shouldSkipRedundantPropPack(
  visitPack: FxPackEntry | null | undefined,
  propKind: 'iced-coffee' | 'fireworks' | 'pomodoro' | 'impact-pow' | null,
): boolean {
  if (!visitPack || !propKind) return false;
  if (propKind === 'pomodoro' || propKind === 'impact-pow') return false;
  const id = visitPack.packId.toLowerCase();
  if (propKind === 'iced-coffee') {
    return isDualCatPack(visitPack) || id.includes('coffee');
  }
  if (propKind === 'fireworks') {
    return isDualCatPack(visitPack) || id.includes('fireworks');
  }
  return false;
}

/**
 * Resolves a CatSkinConfig for Tier 2 white-base offscreen tinting.
 */
export function resolveSkinForVisitActor(
  breedId: string,
  customResolver?: (breedId: string) => CatSkinConfig | null,
): CatSkinConfig | null {
  if (customResolver) {
    const custom = customResolver(breedId);
    if (custom) return custom;
  }
  const key = (breedId || '').trim().toLowerCase();
  return DEFAULT_BUILTIN_CATS.find((c) => c.id.toLowerCase() === key) ?? null;
}

/**
 * Pure visit kind normalizer covering all 15 Momoyu social interaction kinds.
 * Preserves coffee / fireworks / pomodoro / counter_slap / counter_caught / counter_hug
 * instead of collapsing them back into wave or mischief.
 */
export function resolveGuestVisitKind(raw: string): GuestVisitKind {
  switch ((raw || '').trim().toLowerCase()) {
    case 'peek':
    case 'whisper':
      return 'peek';
    case 'mischief':
      return 'mischief';
    case 'sync_typing':
      return 'sync_typing';
    case 'highfive':
      return 'highfive';
    case 'offer':
      return 'offer';
    case 'coffee':
      return 'coffee';
    case 'fireworks':
      return 'fireworks';
    case 'pomodoro':
      return 'pomodoro';
    case 'cat_stack':
      return 'cat_stack';
    case 'counter_slap':
      return 'counter_slap';
    case 'counter_caught':
      return 'counter_caught';
    case 'counter_hug':
      return 'counter_hug';
    default:
      return 'wave';
  }
}

export const COUNTER_SLAP_DURATION_MS = 1900;

export function getVisitDurationMs(
  kind: GuestVisitKind,
  direction: 'incoming' | 'outgoing' = 'incoming',
): number {
  const durationByKind: Record<GuestVisitKind, number> = {
    peek: direction === 'outgoing' ? 4200 : 5200,
    mischief: direction === 'outgoing' ? 4400 : 5400,
    sync_typing: 5800,
    highfive: 4400,
    offer: direction === 'outgoing' ? 4600 : 5600,
    wave: 4200,
    coffee: direction === 'outgoing' ? 4500 : 5400,
    fireworks: direction === 'outgoing' ? 4800 : 5800,
    pomodoro: 4800,
    cat_stack: direction === 'outgoing' ? 12000 : 14000,
    counter_slap: COUNTER_SLAP_DURATION_MS,
    counter_caught: 2800,
    counter_hug: 3200,
  };
  return durationByKind[kind];
}

export function resolveCounterKindForVisit(
  kind: GuestVisitKind,
): 'counter_slap' | 'counter_caught' | 'counter_hug' {
  if (kind === 'peek') return 'counter_caught';
  if (kind === 'mischief' || kind === 'coffee') return 'counter_slap';
  return 'counter_hug';
}

const VISIT_FALLBACK_SFX: Record<GuestVisitKind, string> = {
  mischief: 'assets/sfx_05_visit_mischief_keys.mp3',
  offer: 'assets/sfx_03_visit_dried_fish.mp3',
  coffee: 'assets/sfx_02_visit_iced_coffee.mp3',
  fireworks: 'assets/sfx_06_visit_fireworks.mp3',
  peek: 'assets/sfx_07_visit_peek_caught.mp3',
  pomodoro: 'assets/sfx_08_visit_pomodoro_hug.mp3',
  cat_stack: 'assets/sfx_08_visit_pomodoro_hug.mp3',
  counter_slap: 'assets/sfx_04_visit_paw_slap.mp3',
  counter_caught: 'assets/sfx_07_visit_peek_caught.mp3',
  counter_hug: 'assets/sfx_08_visit_pomodoro_hug.mp3',
  sync_typing: 'assets/sfx_05_visit_mischief_keys.mp3',
  highfive: 'assets/sfx_04_visit_paw_slap.mp3',
  wave: 'assets/sfx_03_visit_dried_fish.mp3',
};

interface GuestPalette {
  fur: string;
  outline: string;
  earOuter: string;
  earInner: string;
  eyeTop: string;
  eyeBot: string;
  pupil: string;
  nose: string | null;
  mask?: string;
  calicoDark?: string;
  stripe?: string;
  bib?: string;
  paw: string;
  pawPrint: string;
  tail: string;
  tailTip: string;
  isDark: boolean;
}

const GUEST_PALETTES: Record<string, GuestPalette> = {
  ragdoll: {
    fur: '#fbf7ef',
    outline: '#5d5148',
    earOuter: '#8d7d70',
    earInner: '#f1c2c8',
    eyeTop: '#2b67c8',
    eyeBot: '#8bd2ff',
    pupil: '#101624',
    nose: '#ec6e80',
    mask: '#968579',
    paw: '#fcfaf4',
    pawPrint: 'rgba(150, 133, 121, 0.72)',
    tail: '#7c6c5f',
    tailTip: '#5c4e43',
    isDark: false,
  },
  black: {
    fur: '#161518',
    outline: '#2e2d34',
    earOuter: '#161518',
    earInner: '#2a2830',
    eyeTop: '#b8e828',
    eyeBot: '#ecff80',
    pupil: '#0c0c0f',
    nose: null,
    paw: '#161518',
    pawPrint: 'rgba(30, 32, 38, 0.65)',
    tail: '#161518',
    tailTip: '#161518',
    isDark: true,
  },
  calico: {
    fur: '#fcfaf5',
    outline: '#4f4640',
    earOuter: '#3c3634',
    earInner: '#f2bfc4',
    eyeTop: '#5a8f3d',
    eyeBot: '#c9e87c',
    pupil: '#101412',
    nose: '#ef95a2',
    mask: '#ea9446',
    calicoDark: '#3c3634',
    paw: '#fcfaf5',
    pawPrint: 'rgba(234, 148, 70, 0.72)',
    tail: '#3c3634',
    tailTip: '#ea9446',
    isDark: false,
  },
  'orange-tabby': {
    fur: '#f2a452',
    outline: '#6b4322',
    earOuter: '#e38c38',
    earInner: '#f3b9b5',
    eyeTop: '#b86b14',
    eyeBot: '#ffd369',
    pupil: '#141210',
    nose: '#ee8d98',
    stripe: '#b85d19',
    bib: '#fdf6e8',
    paw: '#fdf6e8',
    pawPrint: 'rgba(227, 140, 56, 0.72)',
    tail: '#eb9640',
    tailTip: '#b85d19',
    isDark: false,
  },
  tuxedo: {
    fur: '#1d1f24',
    outline: '#141519',
    earOuter: '#1d1f24',
    earInner: '#dfb6bc',
    eyeTop: '#6db840',
    eyeBot: '#d8f568',
    pupil: '#0e1012',
    nose: '#ee9aa6',
    bib: '#faf9f5',
    paw: '#faf9f5',
    pawPrint: 'rgba(60, 64, 76, 0.68)',
    tail: '#1d1f24',
    tailTip: '#faf9f5',
    isDark: true,
  },
  siamese: {
    fur: '#f3eadb',
    outline: '#4c3b30',
    earOuter: '#3e2e24',
    earInner: '#bfa494',
    eyeTop: '#245ab8',
    eyeBot: '#8ad4ff',
    pupil: '#0e1320',
    nose: '#3c2b22',
    mask: '#4a382c',
    paw: '#3c2c22',
    pawPrint: 'rgba(74, 56, 44, 0.70)',
    tail: '#4a382c',
    tailTip: '#2c2018',
    isDark: false,
  },
  'golden-chinchilla': {
    fur: '#f5cf84',
    outline: '#694a24',
    earOuter: '#dca44a',
    earInner: '#f7c5be',
    eyeTop: '#3e8c38',
    eyeBot: '#a8ea6a',
    pupil: '#131610',
    nose: '#ec8d8c',
    paw: '#fff8e8',
    pawPrint: 'rgba(220, 164, 74, 0.72)',
    tail: '#e5b158',
    tailTip: '#b57b28',
    isDark: false,
  },
  'sakura-mochi': {
    fur: '#fdf0f3',
    outline: '#6d4d54',
    earOuter: '#e7a4b5',
    earInner: '#ffdce5',
    eyeTop: '#3a7ce0',
    eyeBot: '#9cd7ff',
    pupil: '#121826',
    nose: '#f08ea4',
    paw: '#fff9fb',
    pawPrint: 'rgba(231, 164, 181, 0.72)',
    tail: '#e7a4b5',
    tailTip: '#cf7d94',
    isDark: false,
  },
};

interface Particle {
  kind: 'heart' | 'spark' | 'star' | 'note' | 'text' | 'fish' | 'pawprint';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  color: string;
  label?: string;
  born: number;
  life: number;
}

interface ActiveVisit {
  kind: GuestVisitKind;
  direction: 'incoming' | 'outgoing';
  sender: string;
  breed: string;
  palette: GuestPalette;
  startAt: number;
  durationMs: number;
  slapsDone: number;
  reactionFired: boolean;
  highFiveBurstFired: boolean;
  pawPrintsLeft: boolean;
  startledUntil: number;
  comboCount: number;
  atlasDriving: boolean;
  meteorLaunchAt: number | null;
  meteorOriginX: number;
  meteorOriginY: number;
  stackLandedFired: boolean;
  stackBounceAt: number;
  slipWobbleAt: number;
  lastStackBeatAt: number;
}

/**
 * 纯几何计算：计算「双猫叠叠乐」每一帧的抛物线起跳、主猫头顶叠稳呼吸、
 * 敲键 Q 弹微颠与「差点滑下去又抱稳」爆笑摇晃坐标，严格保证任何缩放与画布尺寸下
 * 客猫耳尖与名牌绝不顶穿画布上沿。
 */
export function computeCatStackPose(params: {
  w: number;
  h: number;
  scale: number;
  elapsedMs: number;
  durationMs: number;
  now: number;
  bounceElapsedMs?: number;
  wobbleElapsedMs?: number;
  hostCrown?: { x: number; y: number } | null;
}): CatStackPoseMetrics {
  const { w, h, scale, elapsedMs, durationMs, now, hostCrown } = params;
  const effScale = Math.max(0.42, Math.min(0.96, scale * 0.78));
  const earHeadroom = 42 * effScale;
  const minCenterY = Math.min(h * 0.46, earHeadroom + 24);
  const hasAnchor =
    Boolean(hostCrown) &&
    Number.isFinite(hostCrown?.x) &&
    Number.isFinite(hostCrown?.y) &&
    (hostCrown?.x ?? 0) > 8 &&
    (hostCrown?.y ?? 0) > 8;
  const restX = hasAnchor
    ? Math.max(46 * effScale, Math.min(w - 46 * effScale, hostCrown!.x))
    : w * 0.5;
  const restY = hasAnchor
    ? Math.max(minCenterY, Math.min(h * 0.56, hostCrown!.y - 36 * effScale))
    : Math.max(minCenterY, Math.min(h * 0.36, h * 0.27));

  const jumpInMs = Math.min(980, Math.max(360, durationMs * 0.2));
  const jumpOutMs = Math.min(820, Math.max(320, durationMs * 0.16));
  const remainingMs = Math.max(0, durationMs - elapsedMs);

  const maxSafeArc = Math.max(0, restY - (earHeadroom + 10));
  const arcLift = Math.min(maxSafeArc, 44 * effScale);

  let phase: 'jump_in' | 'stacked' | 'jump_out' = 'stacked';
  let gx = restX;
  let gy = restY;
  let rot = 0;
  let scaleX = 1;
  let scaleY = 1;
  let presence = 1;
  let wobbling = false;

  if (elapsedMs < jumpInMs) {
    phase = 'jump_in';
    const t = clamp01(elapsedMs / jumpInMs);
    const startX = w + 42 * effScale;
    const startY = Math.min(h * 0.62, Math.max(restY + 26 * effScale, h * 0.54));
    const easeX = easeInOutCubic(t);
    gx = startX + (restX - startX) * easeX;
    gy = startY + (restY - startY) * t - Math.sin(t * Math.PI) * arcLift;
    rot = -0.22 * Math.sin(t * Math.PI);
    const stretch = Math.sin(t * Math.PI) * 0.12;
    scaleX = 1 - stretch * 0.55;
    scaleY = 1 + stretch;
    presence = clamp01(t * 1.45);
  } else if (remainingMs < jumpOutMs) {
    phase = 'jump_out';
    const t = clamp01(1 - remainingMs / jumpOutMs);
    const endX = w + 46 * effScale;
    const endY = Math.min(h * 0.60, Math.max(restY + 22 * effScale, h * 0.52));
    gx = restX + (endX - restX) * easeInOutCubic(t);
    gy = restY + (endY - restY) * t - Math.sin(t * Math.PI) * (arcLift * 0.72);
    rot = 0.22 * Math.sin(t * Math.PI);
    presence = clamp01(1 - t * 1.15);
  } else {
    phase = 'stacked';
    const settledMs = elapsedMs - jumpInMs;
    // 落地瞬间柔和 Q 弹压扁回弹
    if (settledMs >= 0 && settledMs < 320) {
      const lt = settledMs / 320;
      const damp = Math.exp(-lt * 4.2) * Math.sin(lt * Math.PI * 1.5);
      scaleX = 1 + damp * 0.14;
      scaleY = 1 - damp * 0.14;
      gy += Math.max(0, damp) * 5 * effScale;
    }

    // 与主猫同步柔和呼吸
    const breathY = Math.sin(now * 0.0055) * 2.2 * effScale;
    gy += breathY;
    rot = Math.sin(now * 0.0038) * 0.035;

    // 敲键 Q 弹微颠
    const bounceMs = params.bounceElapsedMs;
    if (typeof bounceMs === 'number' && bounceMs >= 0 && bounceMs < 280) {
      const bt = bounceMs / 280;
      const hop = Math.sin(bt * Math.PI) * Math.exp(-bt * 1.6);
      gy -= hop * 8.5 * effScale;
      scaleX += (0.5 - bt) * 0.09 * Math.sin(bt * Math.PI);
      scaleY -= (0.5 - bt) * 0.09 * Math.sin(bt * Math.PI);
    }

    // 点击上方叠猫：「差点滑下去又抱稳」的爆笑摇晃小动作
    const wobbleMs = params.wobbleElapsedMs;
    if (typeof wobbleMs === 'number' && wobbleMs >= 0 && wobbleMs < 1350) {
      wobbling = true;
      const wt = wobbleMs / 1350;
      if (wt < 0.45) {
        // 先歪向右侧差点滑落
        const slip = easeInOutCubic(wt / 0.45);
        gx += slip * 22 * effScale;
        gy += slip * 8 * effScale;
        rot += slip * 0.46 + Math.sin(wt * 42) * 0.08;
      } else if (wt < 0.82) {
        // 疯狂左右摆动爪子拉回重心
        const rec = (wt - 0.45) / 0.37;
        const swing = Math.cos(rec * Math.PI * 2.5) * (1 - rec * 0.7);
        gx += (1 - easeInOutCubic(rec)) * 22 * effScale + swing * 8 * effScale;
        gy += (1 - rec) * 6 * effScale - Math.abs(swing) * 3 * effScale;
        rot += swing * 0.34;
      } else {
        // 嗖地抱稳主猫头顶，Q 弹一压松口气
        const hug = (wt - 0.82) / 0.18;
        const squish = Math.sin(hug * Math.PI);
        scaleX += squish * 0.13;
        scaleY -= squish * 0.11;
        gy += squish * 4 * effScale;
      }
    }
  }

  // 严格安全护栏：绝不顶穿画布上沿
  const safeMinGy = earHeadroom + 6;
  if (gy < safeMinGy) {
    gy = safeMinGy;
  }
  const topMostY = gy - earHeadroom;
  const badgeY = Math.max(12, Math.min(h - 14, topMostY - 12));

  return {
    phase,
    gx,
    gy,
    rot,
    scaleX,
    scaleY,
    effScale,
    topMostY,
    badgeY,
    presence,
    wobbling,
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class GuestCatStage {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: GuestCatCallbacks;
  private active: ActiveVisit | null = null;
  private queue: GuestVisitRequest[] = [];
  private particles: Particle[] = [];
  private rafId: number | null = null;
  private pointerX = -999;
  private pointerY = -999;
  private lastGuestCenterX = -999;
  private lastGuestCenterY = -999;
  private fxRequestSeq = 0;
  private hostOverrideOwned = false;

  constructor(canvas: HTMLCanvasElement, callbacks: GuestCatCallbacks = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to create 2D context for guest-cat-canvas');
    this.ctx = ctx;
    this.callbacks = callbacks;
  }

  public onPointerClientMove(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return;
    this.pointerX = clientX - rect.left;
    this.pointerY = clientY - rect.top;
    if (this.active && this.active.kind === 'peek') {
      const dist = Math.hypot(this.pointerX - this.lastGuestCenterX, this.pointerY - this.lastGuestCenterY);
      const now = performance.now();
      if (dist < 46 && now > this.active.startledUntil) {
        this.active.startledUntil = now + 950;
        this.spawnParticle({
          kind: 'text',
          x: this.lastGuestCenterX - 10,
          y: this.lastGuestCenterY - 38,
          vx: -8,
          vy: -26,
          size: 13,
          rot: -0.1,
          color: '#ff6b6b',
          label: '被发现了!',
          born: now,
          life: 900,
        });
        this.callbacks.onHostReaction?.('curious');
      }
    }
  }

  public enqueueVisit(req: GuestVisitRequest): void {
    const normalizedKind = this.normalizeKind(req.kind);
    const item: GuestVisitRequest = {
      kind: normalizedKind,
      sender: (req.sender || '好友小猫').trim().slice(0, 18),
      breed: this.normalizeBreed(req.breed),
      direction: req.direction === 'outgoing' ? 'outgoing' : 'incoming',
      durationMs: req.durationMs,
    };
    if (!this.active) {
      this.startVisit(item);
    } else {
      if (this.queue.length >= 4) this.queue.shift();
      this.queue.push(item);
    }
  }

  /**
   * Immediately plays a guest visit (including `'cat_stack'` dual-cat stacking and 60s blind-box companions).
   */
  public playVisit(req: GuestVisitRequest): void {
    const item: GuestVisitRequest = {
      kind: this.normalizeKind(req.kind),
      sender: (req.sender || '好友小猫').trim().slice(0, 18),
      breed: this.normalizeBreed(req.breed),
      direction: req.direction === 'outgoing' ? 'outgoing' : 'incoming',
      durationMs: req.durationMs,
    };
    this.startVisit(item);
  }

  /**
   * Sender-side Mirror Stage: summons the target friend's real breed cat inside a warm
   * "Remote Desk Portal" right next to your desktop cat so YOU visibly witness your cat
   * pranking, feeding, peeking, stacking, or co-typing with your friend's cat!
   */
  public playOutgoingMirrorVisit(req: {
    kind: GuestVisitKind | string;
    targetName: string;
    targetBreed?: string;
    durationMs?: number;
  }): void {
    const item: GuestVisitRequest = {
      kind: this.normalizeKind(req.kind),
      sender: (req.targetName || '工位搭子').trim().slice(0, 14),
      breed: this.normalizeBreed(req.targetBreed),
      direction: 'outgoing',
      durationMs: req.durationMs,
    };
    // Immediately play the new outgoing mirror show so rapid clicks feel responsive
    this.startVisit(item);
  }

  /**
   * 主猫或客猫敲键时调用：若当前处于双猫叠叠乐态，上方小猫会顺势 Q 弹微颠并飘出暖心星星/爱心。
   */
  public notifyHostKeyTap(): void {
    if (!this.active || this.active.kind !== 'cat_stack') return;
    const now = performance.now();
    this.active.stackBounceAt = now;
    if (now - this.active.lastStackBeatAt >= 260) {
      this.active.lastStackBeatAt = now;
      const isHeart = Math.random() < 0.45;
      this.spawnParticle({
        kind: isHeart ? 'heart' : 'star',
        x: this.lastGuestCenterX + (Math.random() - 0.5) * 30,
        y: Math.max(16, this.lastGuestCenterY - 26),
        vx: (Math.random() - 0.5) * 26,
        vy: -32 - Math.random() * 14,
        size: isHeart ? 9.5 : 8.5,
        rot: (Math.random() - 0.5) * 0.4,
        color: isHeart ? '#ff7d9e' : '#ffcf45',
        born: now,
        life: 900,
      });
    }
  }

  /**
   * 返回当前在场客猫状态快照，供双猫 3:4 拍立得合影一键取景。
   */
  public getActiveDualCatSnapshot(): ActiveDualCatSnapshot {
    if (!this.active) {
      return {
        active: false,
        kind: null,
        isStacked: false,
        direction: null,
        guestBreed: null,
        guestName: null,
        startedAt: null,
        remainingMs: 0,
      };
    }
    const elapsed = Math.max(0, performance.now() - this.active.startAt);
    return {
      active: true,
      kind: this.active.kind,
      isStacked: this.active.kind === 'cat_stack',
      direction: this.active.direction,
      guestBreed: this.active.breed,
      guestName: this.active.sender,
      startedAt: this.active.startAt,
      remainingMs: Math.max(0, Math.round(this.active.durationMs - elapsed)),
    };
  }

  public isActive(): boolean {
    return this.active !== null || this.particles.length > 0;
  }

  /** Direct click hit-test on the active visiting guest cat (click to counter-slap / hug / stack wobble!). */
  public tryHandleClientClick(
    clientX: number,
    clientY: number,
  ): { hit: boolean; kind?: GuestVisitKind; sender?: string; breed?: string; wobbleTriggered?: boolean } {
    if (!this.active) return { hit: false };
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return { hit: false };
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const dist = Math.hypot(lx - this.lastGuestCenterX, ly - this.lastGuestCenterY);
    if (dist > 64) return { hit: false };

    const now = performance.now();
    const { kind, sender, breed } = this.active;

    // 双猫叠叠乐专属点击互动：「差点滑下去又抱稳」的爆笑摇晃小动作！
    if (kind === 'cat_stack') {
      this.active.slipWobbleAt = now;
      this.active.startledUntil = now + 1150;
      const elapsed = now - this.active.startAt;
      this.active.durationMs = Math.max(this.active.durationMs, elapsed + 3600);
      for (let i = 0; i < 6; i += 1) {
        const ang = (i / 6) * Math.PI * 2;
        this.spawnParticle({
          kind: i % 2 === 0 ? 'star' : 'heart',
          x: this.lastGuestCenterX + Math.cos(ang) * 10,
          y: Math.max(18, this.lastGuestCenterY - 12),
          vx: Math.cos(ang) * 44,
          vy: Math.sin(ang) * 32 - 22,
          size: 9.5 + (i % 2) * 2,
          rot: ang * 0.4,
          color: i % 2 === 0 ? '#ffcf45' : '#ff7d9e',
          born: now + i * 35,
          life: 920,
        });
      }
      this.spawnParticle({
        kind: 'text',
        x: Math.min(rect.width - 66, Math.max(66, this.lastGuestCenterX)),
        y: Math.max(22, this.lastGuestCenterY - 40),
        vx: 4,
        vy: -16,
        size: 11.5,
        rot: 0.05,
        color: '#e46835',
        label: '哇呀差点滑下去! 抱稳了!',
        born: now,
        life: 1350,
      });
      this.callbacks.onHostReaction?.('curious');
      return { hit: true, kind, sender, breed, wobbleTriggered: true };
    }

    const counterKind = resolveCounterKindForVisit(kind);
    const labelMap: Record<GuestVisitKind, string> = {
      mischief: 'POW! 一爪拍飞!',
      peek: '抓包定格!',
      offer: '贴贴回礼!',
      sync_typing: '默契击掌!',
      highfive: '击掌回礼!',
      wave: '摇尾回礼!',
      coffee: 'POW! 拍飞冰美式!',
      fireworks: '烟花同庆!',
      pomodoro: '一起专注!',
      cat_stack: '哇呀抱稳啦!',
      counter_slap: '反拍回击!',
      counter_caught: '抓包成功!',
      counter_hug: '双倍贴贴!',
    };
    const isSlapMeteor = counterKind === 'counter_slap';
    const isCaught = counterKind === 'counter_caught';

    for (let i = 0; i < (isSlapMeteor ? 11 : 7); i++) {
      const ang = (i / (isSlapMeteor ? 11 : 7)) * Math.PI * 2;
      this.spawnParticle({
        kind: isSlapMeteor ? (i % 2 === 0 ? 'spark' : 'star') : isCaught ? 'spark' : (i % 2 === 0 ? 'heart' : 'star'),
        x: this.lastGuestCenterX,
        y: this.lastGuestCenterY - 8,
        vx: Math.cos(ang) * (isSlapMeteor ? 78 + i * 6 : 54 + i * 5),
        vy: Math.sin(ang) * (isSlapMeteor ? 62 + i * 5 : 44 + i * 4) - 24,
        size: (isSlapMeteor ? 13 : 11) + (i % 3) * 2,
        rot: ang * 0.3,
        color: isSlapMeteor ? (i % 2 === 0 ? '#ff4d2e' : '#ffd84d') : (i % 2 === 0 ? '#e46835' : '#f0b443'),
        born: now,
        life: isSlapMeteor ? 1050 : 920,
      });
    }
    this.spawnParticle({
      kind: 'text',
      x: this.lastGuestCenterX,
      y: Math.max(26, this.lastGuestCenterY - 46),
      vx: isSlapMeteor ? 18 : 0,
      vy: -24,
      size: isSlapMeteor ? 13 : 11.5,
      rot: isSlapMeteor ? -0.08 : 0,
      color: isSlapMeteor ? '#ff4d2e' : '#e46835',
      label: labelMap[kind] || '贴贴回礼!',
      born: now,
      life: 1250,
    });
    this.callbacks.onHostReaction?.(isSlapMeteor || isCaught ? 'happy' : 'chin');

    if (isSlapMeteor) {
      // Launch guest cat along a meteor parabola off the top-right + play host slap Atlas & POW!
      this.active.kind = 'counter_slap';
      this.active.meteorLaunchAt = now;
      this.active.meteorOriginX = this.lastGuestCenterX;
      this.active.meteorOriginY = this.lastGuestCenterY;
      this.active.atlasDriving = false;
      this.active.durationMs = Math.max(this.active.durationMs, now - this.active.startAt + 960);
      void this.triggerFxAtlasForVisit('counter_slap', this.callbacks.getHostBreed?.() || 'black', 'incoming');
    } else if (isCaught) {
      this.active.kind = 'counter_caught';
      this.active.startledUntil = now + 900;
      const elapsed = now - this.active.startAt;
      this.active.durationMs = Math.min(this.active.durationMs, elapsed + 820);
      void this.triggerFxAtlasForVisit('counter_caught', breed, 'incoming');
    } else {
      const elapsed = now - this.active.startAt;
      this.active.durationMs = Math.min(this.active.durationMs, elapsed + 620);
      this.active.startledUntil = now + 700;
      void this.triggerFxAtlasForVisit('counter_hug', breed, 'incoming');
    }
    return { hit: true, kind, sender, breed };
  }

  /** Plays an energetic outgoing burst on the sender's desktop when sending a friend interaction. */
  public playOutgoingBurst(rawKind: string, opts?: { suppressTextLabel?: boolean }): void {
    const kind = this.normalizeKind(rawKind);
    // Unhide BEFORE measuring bounding rect so a previously display:none canvas gets real dimensions!
    this.canvas.classList.remove('hidden');
    const { w, h } = this.syncCanvasResolution();
    if (w < 8 || h < 8) return;
    const now = performance.now();
    const ox = w * 0.50;
    const oy = h * 0.44;
    const scale = Math.max(0.68, Math.min(1.15, w / 300));
    const count = kind === 'sync_typing' ? 8 : 6;
    for (let i = 0; i < count; i++) {
      const spreadY = (i - (count - 1) / 2) * (13 * scale);
      const delay = i * 70;
      if (kind === 'offer') {
        this.spawnParticle({
          kind: i === 0 || i === 3 ? 'fish' : 'heart',
          x: ox + (i - 2) * 5 * scale,
          y: oy + spreadY * 0.55,
          vx: (32 + i * 7) * scale,
          vy: (-34 + spreadY * 0.45) * scale,
          size: (i === 0 || i === 3 ? 21 : 12 + (i % 3) * 2) * scale,
          rot: i === 0 ? -0.18 : 0.1,
          color: i % 2 === 0 ? '#ff5c8a' : '#ff9f1c',
          born: now + delay,
          life: 1850,
        });
      } else if (kind === 'highfive') {
        this.spawnParticle({
          kind: i % 2 === 0 ? 'star' : 'pawprint',
          x: ox + (i - 2) * 4 * scale,
          y: oy - 6 * scale + spreadY * 0.5,
          vx: (28 + i * 7) * scale,
          vy: (-38 + spreadY * 0.55) * scale,
          size: (i % 2 === 0 ? 13 : 15) * scale,
          rot: (i - 2) * 0.25,
          color: i % 2 === 0 ? '#ffd43b' : '#ff6b9d',
          born: now + delay,
          life: 1750,
        });
      } else if (kind === 'mischief') {
        this.spawnParticle({
          kind: i % 2 === 0 ? 'spark' : 'pawprint',
          x: ox + (i - 2) * 5 * scale,
          y: oy + 6 * scale + spreadY * 0.45,
          vx: (34 + i * 8) * scale,
          vy: (-30 + spreadY * 0.65) * scale,
          size: (13 + (i % 2) * 3) * scale,
          rot: 0.2 * i,
          color: i % 2 === 0 ? '#e46835' : '#f0b443',
          born: now + delay,
          life: 1700,
        });
      } else if (kind === 'sync_typing') {
        this.spawnParticle({
          kind: i % 2 === 0 ? 'note' : 'spark',
          x: ox + (i - 3) * 4 * scale,
          y: oy + spreadY * 0.45,
          vx: (30 + i * 6) * scale,
          vy: (-40 + spreadY * 0.45) * scale,
          size: (14 + (i % 2) * 3) * scale,
          rot: 0,
          color: i % 2 === 0 ? '#e46835' : '#4ba673',
          born: now + delay,
          life: 1800,
        });
      } else {
        this.spawnParticle({
          kind: i % 2 === 0 ? 'heart' : 'star',
          x: ox + (i - 2) * 4 * scale,
          y: oy - 8 * scale + spreadY * 0.5,
          vx: (28 + i * 7) * scale,
          vy: (-36 + spreadY * 0.4) * scale,
          size: (13 + (i % 2) * 2) * scale,
          rot: 0,
          color: kind === 'peek' ? '#e46835' : '#f0b443',
          born: now + delay,
          life: 1750,
        });
      }
    }
    if (!opts?.suppressTextLabel) {
      const labelByRaw: Record<string, string> = {
        peek: '偷偷探头 →',
        mischief: '溜去捣蛋 →',
        sync_typing: '同频连击 →',
        highfive: '隔空击掌 →',
        offer: '送小鱼干 →',
        wave: '招招手 →',
        whisper: '悄悄话 →',
        cat_stack: '双猫叠叠乐 →',
        counter_slap: '反拍回去! →',
        counter_caught: '抓到你啦! →',
        counter_hug: '贴贴回礼 →',
      };
      const rawKey = (rawKind || '').toLowerCase();
      this.spawnParticle({
        kind: 'text',
        x: Math.min(w - 64, ox + 10 * scale),
        y: oy - 30 * scale,
        vx: 14 * scale,
        vy: -18 * scale,
        size: Math.max(10.5, 12.5 * scale),
        rot: 0,
        color: '#e46835',
        label: labelByRaw[rawKey] || labelByRaw[kind] || '出发串门 →',
        born: now,
        life: 1950,
      });
    }
    this.ensureLoop();
  }

  private releaseHostOverride(): void {
    if (!this.hostOverrideOwned) return;
    this.hostOverrideOwned = false;
    this.callbacks.setHostOverride?.(false);
  }

  public clear(): void {
    this.fxRequestSeq += 1;
    this.callbacks.fxAtlasPlayer?.stop('visit');
    this.callbacks.fxAtlasPlayer?.stop('visit-prop');
    this.releaseHostOverride();
    this.active = null;
    this.queue = [];
    this.particles = [];
    this.stopLoop();
    const ctx = this.canvas.getContext('2d');
    if (ctx && this.canvas.width > 0 && this.canvas.height > 0) {
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    this.canvas.classList.add('hidden');
  }

  public getActiveKind(): GuestVisitKind | null {
    return this.active?.kind ?? null;
  }

  private normalizeKind(raw: string): GuestVisitKind {
    return resolveGuestVisitKind(raw);
  }

  private normalizeBreed(raw?: string): string {
    const k = (raw || '').trim().toLowerCase();
    if (k in GUEST_PALETTES) return k;
    return 'black';
  }

  private startVisit(req: GuestVisitRequest): void {
    this.releaseHostOverride();
    this.callbacks.fxAtlasPlayer?.stop('visit');
    this.callbacks.fxAtlasPlayer?.stop('visit-prop');
    const kind = this.normalizeKind(req.kind);
    const breed = this.normalizeBreed(req.breed);
    const direction = req.direction === 'outgoing' ? 'outgoing' : 'incoming';
    const durationMs =
      typeof req.durationMs === 'number' && Number.isFinite(req.durationMs) && req.durationMs >= 1200
        ? Math.round(req.durationMs)
        : getVisitDurationMs(kind, direction);
    const now = performance.now();
    this.active = {
      kind,
      direction,
      sender: req.sender,
      breed,
      palette: GUEST_PALETTES[breed] ?? GUEST_PALETTES.black,
      startAt: now,
      durationMs,
      slapsDone: 0,
      reactionFired: false,
      highFiveBurstFired: false,
      pawPrintsLeft: false,
      startledUntil: -1000,
      comboCount: 0,
      atlasDriving: false,
      meteorLaunchAt: kind === 'counter_slap' && direction === 'incoming' ? now + 280 : null,
      meteorOriginX: 300,
      meteorOriginY: 230,
      stackLandedFired: false,
      stackBounceAt: -10000,
      slipWobbleAt: -10000,
      lastStackBeatAt: 0,
    };
    this.canvas.classList.remove('hidden');
    this.ensureLoop();

    if (direction === 'incoming' && kind !== 'cat_stack') {
      const actorBreed = kind === 'counter_slap' ? (this.callbacks.getHostBreed?.() || 'black') : breed;
      void this.triggerFxAtlasForVisit(kind, actorBreed, direction);
    }
  }

  private async triggerFxAtlasForVisit(
    kind: GuestVisitKind,
    actorBreed: string,
    direction: 'incoming' | 'outgoing',
  ): Promise<void> {
    const player = this.callbacks.fxAtlasPlayer;
    if (!player || direction !== 'incoming') return;
    const cache = this.callbacks.fxAssetCache ?? getSharedFxAssetCache();
    const seq = ++this.fxRequestSeq;
    const muted = Boolean(this.callbacks.isMuted?.());
    const hostBreed = this.callbacks.getHostBreed?.() || 'black';

    try {
      const catalog = cache.getCatalog() ?? (await cache.loadCatalog(300));
      if (seq !== this.fxRequestSeq) return;

      const visitPack = selectVisitPack(catalog, kind, actorBreed, hostBreed);
      const propKind =
        kind === 'coffee'
          ? 'iced-coffee'
          : kind === 'fireworks'
            ? 'fireworks'
            : kind === 'pomodoro'
              ? 'pomodoro'
              : kind === 'counter_slap'
                ? 'impact-pow'
                : null;
      const skipProp = shouldSkipRedundantPropPack(visitPack, propKind);
      const propPack = propKind && !skipProp ? selectPropPack(catalog, propKind) : null;

      let playedMainAtlas = false;
      if (visitPack) {
        const res = await cache.loadPackBitmap(visitPack, { timeoutMs: 300 });
        if (seq !== this.fxRequestSeq) return;
        if (res.ok && res.bitmap) {
          // P0-1: Hide standing 2D host cat + standing 2D accessories during dual-cat scenes or host counter_slap
          const takeOverHost = shouldTakeOverHostForVisitPack(visitPack, kind);
          if (takeOverHost) {
            this.hostOverrideOwned = true;
            this.callbacks.setHostOverride?.(true);
          } else {
            this.releaseHostOverride();
          }

          // P0-1 & P1: Layering & drawBox calibration
          // - Half-body flat coffee slap sits cleanly behind keyboard top edge (zero floating bottom cut)
          // - Single-cat peek / mischief shift slightly right so host cat's long tail never blocks guest face
          let zLayer: FxZLayer = kind === 'peek' ? 'behind-kb' : visitPack.zLayer;
          let drawBoxOverride: Partial<FxDrawBox> | undefined;
          const packIdLower = visitPack.packId.toLowerCase();
          if (packIdLower.includes('visit-flat-coffee-slap')) {
            zLayer = 'behind-kb';
            drawBoxOverride = { bottomY: 636 };
          } else if (packIdLower.startsWith('visit-peek-') || packIdLower.startsWith('visit-mischief-')) {
            drawBoxOverride = {
              cx: Math.max(visitPack.drawBox.cx, 566),
              bottomY: 626,
            };
          }

          // P0-4: Tier 1 short 8-frame clips loop 2~3 beats (~2.4s) with smooth fade-out,
          // and end ActiveVisit cleanly on completion (NEVER fall back to old drawMiniGuestCat mid-visit!)
          const isShortTier1 = !isDualCatPack(visitPack) && visitPack.frameCount <= 12;
          const loopCount = isShortTier1 ? (kind === 'counter_slap' ? 2 : 3) : 1;
          const fadeOutMs = isShortTier1 ? 260 : 0;

          // P0-4: Pass real CatSkinConfig tintSkin for Tier 2 white-base packs (orange-tabby, tuxedo, siamese, etc.)
          const tintSkin = packIdLower.includes('white-base')
            ? resolveSkinForVisitActor(actorBreed, this.callbacks.getSkinByBreed)
            : null;

          player.play({
            slotId: 'visit',
            pack: visitPack,
            bitmap: res.bitmap,
            zLayerOverride: zLayer,
            drawBoxOverride,
            loopCount,
            fadeOutMs,
            tintSkin,
            sfxMuted: muted,
            sfxVolume: 0.62,
            onComplete: () => {
              if (seq !== this.fxRequestSeq) return;
              this.releaseHostOverride();
              if (this.active && this.active.atlasDriving) {
                // End visit cleanly instead of snapping back to old procedural mini-cat
                this.active = null;
              }
            },
          });
          if (this.active && kind !== 'counter_slap') {
            this.active.atlasDriving = true;
            // Extend ActiveVisit lifetime so it never expires before Atlas completes its loops
            const fps = Math.max(1, visitPack.fps || 10);
            const expectedAtlasMs = Math.ceil(((visitPack.frameCount / fps) * 1000) * loopCount) + 450;
            this.active.durationMs = Math.max(this.active.durationMs, expectedAtlasMs);
          }
          playedMainAtlas = true;
        }
      }

      if (propPack) {
        const propRes = await cache.loadPackBitmap(propPack, { timeoutMs: 300, slotKey: 'prop' });
        if (seq !== this.fxRequestSeq) return;
        if (propRes.ok && propRes.bitmap) {
          const propLoopCount = propPack.frameCount <= 12 ? (propKind === 'impact-pow' ? 1 : 3) : 1;
          player.play({
            slotId: 'visit-prop',
            pack: propPack,
            bitmap: propRes.bitmap,
            zLayerOverride: 'front-kb',
            loopCount: propLoopCount,
            fadeOutMs: propLoopCount > 1 ? 220 : 0,
            sfxMuted: muted || playedMainAtlas,
            sfxVolume: 0.58,
          });
        }
      }

      // Play Foley SFX only if declared in catalog (or when no catalog loaded yet) to avoid 404 noise in hybrid preview
      if (!playedMainAtlas && !muted) {
        const availableSfx = catalog
          ? new Set(catalog.packs.map((p) => p.sfxFile).filter((s): s is string => Boolean(s)))
          : null;
        const preferred = visitPack?.sfxFile || propPack?.sfxFile || VISIT_FALLBACK_SFX[kind];
        const sfxToPlay =
          preferred && (!availableSfx || availableSfx.has(preferred))
            ? preferred
            : availableSfx && availableSfx.size > 0
              ? Array.from(availableSfx)[0]
              : null;
        if (sfxToPlay) {
          void player.playSfxViaCache(sfxToPlay, 0.58);
        }
      }
    } catch {
      // Graceful fallback to procedural rendering
    }
  }

  private ensureLoop(): void {
    if (this.rafId !== null) return;
    const tick = () => {
      this.rafId = null;
      this.renderFrame(performance.now());
      if (this.active || this.particles.length > 0) {
        this.rafId = window.requestAnimationFrame(tick);
      } else if (this.queue.length > 0) {
        const next = this.queue.shift()!;
        this.startVisit(next);
      } else {
        this.canvas.classList.add('hidden');
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private spawnParticle(p: Particle): void {
    if (this.particles.length > 48) this.particles.shift();
    this.particles.push(p);
  }

  private syncCanvasResolution(): { w: number; h: number; dpr: number } {
    const rect = this.canvas.getBoundingClientRect();
    const rawW = rect.width || this.canvas.parentElement?.clientWidth || 0;
    const rawH = rect.height || this.canvas.parentElement?.clientHeight || 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (rawW < 4 || rawH < 4) {
      return { w: 0, h: 0, dpr };
    }
    const pw = Math.max(1, Math.round(rawW * dpr));
    const ph = Math.max(1, Math.round(rawH * dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    return { w: rawW, h: rawH, dpr };
  }

  private renderFrame(now: number): void {
    const { w, h, dpr } = this.syncCanvasResolution();
    if (w < 4 || h < 4) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.canvas.width / w, 0, 0, this.canvas.height / h, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Draw persistent pawprints underneath guest cat
    this.drawParticles(ctx, now, true);

    if (this.active) {
      const v = this.active;
      const elapsed = now - v.startAt;
      const u = clamp01(elapsed / v.durationMs);
      const scale = Math.max(0.55, Math.min(1.18, Math.min(w, h) / 360));

      if (u >= 1) {
        this.active = null;
        this.releaseHostOverride();
      } else {
        this.updateAndDrawVisit(ctx, v, u, now, w, h, scale);
      }
    }

    // Draw foreground FX particles (hearts, sparks, combo labels, fish)
    this.drawParticles(ctx, now, false);
    ctx.restore();
  }

  private updateAndDrawVisit(
    ctx: CanvasRenderingContext2D,
    v: ActiveVisit,
    u: number,
    now: number,
    w: number,
    h: number,
    scale: number,
  ): void {
    const enterP = clamp01(u / 0.18);
    const exitP = u > 0.82 ? clamp01((u - 0.82) / 0.18) : 0;
    const presence = easeOutBack(enterP) * (1 - easeInOutCubic(exitP));

    // Anchor nicely in the right-side lane so it frames beside the host cat without covering the host face!
    let gx = w * 0.82;
    let gy = h * 0.56;
    let rot = -0.06;
    let expression: 'normal' | 'happy' | 'cheeky' | 'curious' | 'wink' = 'normal';
    let pawAction: 'idle' | 'wave' | 'slap' | 'highfive' | 'hold_fish' = 'idle';
    let hopY = 0;

    // 双猫叠叠乐演出：收发双方均从侧边画抛物线轻盈叠落到主猫头顶！
    if (v.kind === 'cat_stack') {
      const elapsedMs = Math.max(0, now - v.startAt);
      const bounceElapsed = v.stackBounceAt > 0 ? now - v.stackBounceAt : undefined;
      const wobbleElapsed = v.slipWobbleAt > 0 ? now - v.slipWobbleAt : undefined;
      const hostCrown = this.callbacks.getHostHeadCrownAnchor?.() ?? null;
      const pose = computeCatStackPose({
        w,
        h,
        scale,
        elapsedMs,
        durationMs: v.durationMs,
        now,
        bounceElapsedMs: bounceElapsed,
        wobbleElapsedMs: wobbleElapsed,
        hostCrown,
      });

      gx = pose.gx;
      gy = pose.gy;
      rot = pose.rot;
      expression = pose.wobbling ? 'curious' : pose.phase === 'jump_in' ? 'cheeky' : 'happy';
      pawAction = pose.wobbling ? 'wave' : pose.phase === 'stacked' ? 'idle' : 'wave';

      // 落地瞬间飘暖心小星星/爱心 + 主猫开怀反应
      if (!v.stackLandedFired && pose.phase === 'stacked') {
        v.stackLandedFired = true;
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('happy');
        for (let i = 0; i < 6; i += 1) {
          const ang = -Math.PI * 0.15 - (i / 5) * Math.PI * 0.7;
          this.spawnParticle({
            kind: i % 2 === 0 ? 'star' : 'heart',
            x: gx + Math.cos(ang) * 20 * pose.effScale,
            y: Math.max(18, gy - 10 * pose.effScale),
            vx: Math.cos(ang) * 34,
            vy: Math.sin(ang) * 28 - 14,
            size: (9 + (i % 2) * 2) * pose.effScale,
            rot: ang * 0.2,
            color: i % 2 === 0 ? '#ffcf45' : '#ff7d9e',
            born: now + i * 45,
            life: 980,
          });
        }
        const textRightX = gx + 70 * pose.effScale;
        const textX =
          textRightX <= w - 48
            ? textRightX
            : Math.max(48, gx - 70 * pose.effScale);
        const textY = Math.max(pose.badgeY + 26, gy - 12 * pose.effScale);
        this.spawnParticle({
          kind: 'text',
          x: textX,
          y: textY,
          vx: textRightX <= w - 48 ? 6 : -6,
          vy: -12,
          size: 11,
          rot: 0,
          color: '#e46835',
          label: '双猫叠叠乐!',
          born: now,
          life: 1200,
        });
      }

      // 叠稳后每隔 ~1.7s 客猫跟着节奏轻敲空气 + Q 弹微颠一次
      if (pose.phase === 'stacked' && !pose.wobbling && now - v.lastStackBeatAt >= 1750) {
        v.lastStackBeatAt = now;
        v.stackBounceAt = now;
        const beatKeys = [0x46, 0x4a, 0x20, 0x4b];
        this.callbacks.onKeySlap?.(beatKeys[v.slapsDone % beatKeys.length]);
        v.slapsDone += 1;
        this.spawnParticle({
          kind: v.slapsDone % 2 === 0 ? 'heart' : 'star',
          x: gx + (v.slapsDone % 2 === 0 ? -18 : 18) * pose.effScale,
          y: Math.max(16, pose.topMostY + 4),
          vx: (v.slapsDone % 2 === 0 ? -10 : 10),
          vy: -24,
          size: 8.5 * pose.effScale,
          rot: 0,
          color: v.slapsDone % 2 === 0 ? '#ff7d9e' : '#ffcf45',
          born: now,
          life: 920,
        });
      }

      this.lastGuestCenterX = gx;
      this.lastGuestCenterY = gy;

      // 叠落到主猫头顶的柔和小投影（紧贴客猫脚底）
      if (pose.phase === 'stacked') {
        ctx.save();
        ctx.globalAlpha = 0.24 * pose.presence;
        ctx.fillStyle = '#3b2416';
        ctx.beginPath();
        ctx.ellipse(gx, gy + 44 * pose.effScale, 26 * pose.effScale, 5.5 * pose.effScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = clamp01(pose.presence * 1.15);
      ctx.translate(gx, gy);
      ctx.rotate(rot);
      ctx.scale(pose.effScale * pose.scaleX, pose.effScale * pose.scaleY);
      this.drawMiniGuestCat(ctx, v.palette, v.breed, now, expression, pawAction);
      ctx.restore();

      // 叠放时保留客猫专属小名牌（自动贴近顶猫且严防顶穿画布上沿）
      const stackBadgeAlpha = clamp01(pose.presence * 1.15);
      if (stackBadgeAlpha > 0.06) {
        ctx.save();
        ctx.globalAlpha = stackBadgeAlpha;
        const bx = Math.min(w - 58, Math.max(58, gx));
        const by = Math.max(14, pose.badgeY);
        ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        const label =
          v.direction === 'outgoing'
            ? `${v.sender} · 叠叠乐`
            : `${v.sender} · 叠猫中`;
        const tw = ctx.measureText(label).width;
        const pw = tw + 14;
        const ph = 18;
        ctx.fillStyle = 'rgba(250, 246, 239, 0.96)';
        ctx.strokeStyle = 'rgba(228, 104, 53, 0.62)';
        ctx.lineWidth = 1.1;
        this.roundRect(ctx, bx - pw / 2, by - ph / 2, pw, ph, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#27201b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx, by + 0.5);
        ctx.restore();
      }
      return;
    }

    if (v.direction === 'outgoing') {
      // SENDER-SIDE MIRROR STAGE: show target friend's cat inside a cozy warm portal reacting live!
      const slide = clamp01(presence);
      gx = w + 54 * scale - slide * (w * 0.25 + 48 * scale);
      gy = h * 0.54;
      rot = -0.04;
      expression = 'normal';
      pawAction = 'idle';

      // Draw warm translucent "Remote Desk Portal" card behind target cat
      ctx.save();
      ctx.globalAlpha = slide * 0.92;
      const portalW = 92 * scale;
      const portalH = 104 * scale;
      ctx.fillStyle = 'rgba(250, 246, 239, 0.72)';
      ctx.strokeStyle = 'rgba(228, 104, 53, 0.52)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      this.roundRect(ctx, gx - portalW * 0.5, gy - portalH * 0.56, portalW, portalH, 16 * scale);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      if (v.kind === 'mischief') {
        const hitPhase = u > 0.22 && u < 0.80;
        const jolt = hitPhase ? Math.abs(Math.sin(now * 0.028)) * -9 * scale : 0;
        gy = h * 0.55 + jolt;
        rot = hitPhase ? Math.sin(now * 0.035) * 0.14 : -0.03;
        expression = hitPhase ? 'cheeky' : 'curious';
        pawAction = hitPhase ? 'slap' : 'idle';
        const targetHits = hitPhase ? Math.floor(((u - 0.22) / 0.58) * 4) + 1 : v.slapsDone;
        const keys = [0x46, 0x4a, 0x4b, 0x20];
        while (v.slapsDone < targetHits && v.slapsDone < 4) {
          v.slapsDone += 1;
          this.callbacks.onKeySlap?.(keys[v.slapsDone % keys.length]);
          // Flying mischief pawprint & spark arcing from YOUR cat -> FRIEND's cat!
          this.spawnParticle({
            kind: v.slapsDone % 2 === 0 ? 'spark' : 'pawprint',
            x: w * 0.48,
            y: h * 0.56,
            vx: (gx - w * 0.48) * 2.1,
            vy: -42 * scale,
            size: 13 * scale,
            rot: 0.25,
            color: v.slapsDone % 2 === 0 ? '#e46835' : '#f0b443',
            born: now,
            life: 480,
          });
        }
        if (!v.reactionFired && u > 0.34) {
          v.reactionFired = true;
          this.spawnParticle({
            kind: 'text',
            x: gx,
            y: gy - 68 * scale,
            vx: 0,
            vy: -16,
            size: 11,
            rot: 0.04,
            color: '#e46835',
            label: '别踩我键盘!',
            born: now,
            life: 1350,
          });
        }
      } else if (v.kind === 'offer') {
        const fed = u > 0.36;
        const nuzzle = fed && u < 0.78 ? Math.sin(((u - 0.36) / 0.42) * Math.PI) : 0;
        gy = h * 0.55 - nuzzle * 5 * scale;
        rot = -nuzzle * 0.1;
        expression = fed ? 'happy' : 'curious';
        pawAction = fed ? 'hold_fish' : 'wave';
        // Draw flying fish arcing from YOUR cat -> FRIEND's cat before landing!
        if (u > 0.10 && u <= 0.38) {
          const ft = clamp01((u - 0.10) / 0.28);
          const fx = w * 0.47 + (gx - w * 0.47) * ft;
          const fy = h * 0.54 - Math.sin(ft * Math.PI) * 44 * scale;
          this.drawLittleFish(ctx, fx, fy, 1.08 * scale);
        }
        if (!v.reactionFired && fed) {
          v.reactionFired = true;
          for (let i = 0; i < 4; i++) {
            this.spawnParticle({
              kind: 'heart',
              x: gx + (i - 1.5) * 14 * scale,
              y: gy - 26 * scale,
              vx: (i - 1.5) * 10,
              vy: -28 - i * 4,
              size: 11 * scale,
              rot: 0,
              color: i % 2 === 0 ? '#e46835' : '#ec7a8c',
              born: now + i * 80,
              life: 1150,
            });
          }
          this.spawnParticle({
            kind: 'text',
            x: gx,
            y: gy - 68 * scale,
            vx: 0,
            vy: -14,
            size: 11,
            rot: 0,
            color: '#e46835',
            label: '好香贴贴!',
            born: now,
            life: 1400,
          });
        }
      } else if (v.kind === 'peek') {
        const caught = u > 0.34;
        const hop = caught && u < 0.58 ? Math.sin(((u - 0.34) / 0.24) * Math.PI) * -9 * scale : 0;
        gy = h * 0.54 + hop;
        rot = caught ? 0.08 : -0.05;
        expression = caught ? 'curious' : 'wink';
        pawAction = caught ? 'wave' : 'idle';
        if (!v.reactionFired && caught) {
          v.reactionFired = true;
          this.spawnParticle({
            kind: 'text',
            x: gx,
            y: gy - 68 * scale,
            vx: 0,
            vy: -14,
            size: 11,
            rot: -0.04,
            color: '#e46835',
            label: '被你抓包啦!',
            born: now,
            life: 1350,
          });
        }
      } else if (v.kind === 'coffee') {
        const landed = u > 0.34;
        gy = h * 0.55 - (landed ? Math.sin(now * 0.01) * 4 * scale : 0);
        expression = landed ? 'happy' : 'curious';
        pawAction = landed ? 'hold_fish' : 'wave';
        if (!v.reactionFired && landed) {
          v.reactionFired = true;
          for (let i = 0; i < 5; i++) {
            this.spawnParticle({
              kind: i % 2 === 0 ? 'spark' : 'heart',
              x: gx + (i - 2) * 11 * scale,
              y: gy - 26 * scale,
              vx: (i - 2) * 9,
              vy: -32 - i * 4,
              size: 10 * scale,
              rot: 0,
              color: i % 2 === 0 ? '#a46438' : '#e46835',
              born: now + i * 70,
              life: 1200,
            });
          }
          this.spawnParticle({
            kind: 'text',
            x: gx,
            y: gy - 68 * scale,
            vx: 0,
            vy: -14,
            size: 11,
            rot: 0,
            color: '#e46835',
            label: '冰美式续命成功!',
            born: now,
            life: 1450,
          });
        }
      } else if (v.kind === 'fireworks') {
        gy = h * 0.55 + Math.abs(Math.sin(now * 0.02)) * -7 * scale;
        expression = 'happy';
        pawAction = 'wave';
        if (!v.reactionFired && u > 0.18) {
          v.reactionFired = true;
          const centers = [
            { cx: w * 0.34, cy: h * 0.24, col: '#e46835' },
            { cx: w * 0.68, cy: h * 0.20, col: '#f0b443' },
            { cx: w * 0.52, cy: h * 0.16, col: '#ec7a8c' },
          ];
          centers.forEach((b, bIdx) => {
            for (let k = 0; k < 8; k++) {
              const ang = (k / 8) * Math.PI * 2;
              this.spawnParticle({
                kind: k % 2 === 0 ? 'star' : 'spark',
                x: b.cx,
                y: b.cy,
                vx: Math.cos(ang) * (46 + bIdx * 6),
                vy: Math.sin(ang) * (46 + bIdx * 6),
                size: 10 * scale,
                rot: ang,
                color: b.col,
                born: now + bIdx * 240,
                life: 1100,
              });
            }
          });
          this.spawnParticle({
            kind: 'text',
            x: w * 0.52,
            y: h * 0.28,
            vx: 0,
            vy: -14,
            size: 11.5,
            rot: 0,
            color: '#e46835',
            label: '双猫烟花庆功!',
            born: now + 120,
            life: 1600,
          });
        }
      } else {
        // sync_typing / wave / highfive / pomodoro outgoing mirror
        gy = h * 0.56 + Math.abs(Math.sin(now * 0.02)) * -5 * scale;
        expression = 'happy';
        pawAction = v.kind === 'sync_typing' ? 'slap' : 'wave';
        if (!v.reactionFired && u > 0.28) {
          v.reactionFired = true;
          this.spawnParticle({
            kind: 'text',
            x: gx,
            y: gy - 68 * scale,
            vx: 0,
            vy: -14,
            size: 11,
            rot: 0,
            color: '#e46835',
            label:
              v.kind === 'sync_typing'
                ? '双猫同频冲!'
                : v.kind === 'pomodoro'
                  ? '一起专注 25m!'
                  : '已送到对方桌面 ✓',
            born: now,
            life: 1350,
          });
        }
      }
    } else if (v.kind === 'peek') {
      const startled = now < v.startledUntil ? 1 : 0;
      const slideIn = Math.min(1, presence) + startled * 0.22;
      gx = w + 38 * scale - slideIn * 72 * scale;
      gy = h * 0.44 + Math.sin(now * 0.005) * 2.8 * scale;
      rot = -0.28 + startled * 0.12;
      expression = startled ? 'curious' : 'cheeky';
      pawAction = startled ? 'wave' : 'idle';
      if (!v.reactionFired && u > 0.2) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('curious');
      }
    } else if (v.kind === 'mischief') {
      const slide = clamp01(presence);
      gx = w + 54 * scale - slide * (w * 0.25 + 48 * scale);
      hopY = Math.abs(Math.sin(now * 0.022)) * -7 * scale;
      gy = h * 0.57 + hopY;
      rot = -0.08 + Math.sin(now * 0.025) * 0.08;
      expression = 'cheeky';
      pawAction = 'slap';

      const targetSlaps = u > 0.20 && u < 0.78 ? Math.floor(((u - 0.20) / 0.58) * 6) + 1 : v.slapsDone;
      const mischiefKeys = [0x4a, 0x4b, 0x4c, 0x20, 0x46, 0x44];
      while (v.slapsDone < targetSlaps && v.slapsDone < 6) {
        const vk = mischiefKeys[v.slapsDone % mischiefKeys.length];
        v.slapsDone += 1;
        this.callbacks.onKeySlap?.(vk);
        this.spawnParticle({
          kind: 'spark',
          x: gx - 24 * scale,
          y: gy + 24 * scale,
          vx: -28 - Math.random() * 24,
          vy: -36 - Math.random() * 22,
          size: 7 * scale,
          rot: Math.random() * Math.PI,
          color: '#ff8a3d',
          born: now,
          life: 520,
        });
      }
      if (!v.reactionFired && u > 0.30) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('cross');
        this.spawnParticle({
          kind: 'text',
          x: gx - 24 * scale,
          y: gy - 82 * scale,
          vx: -6,
          vy: -16,
          size: 11.5,
          rot: -0.06,
          color: '#ff6b6b',
          label: '抢键捣蛋!',
          born: now,
          life: 1200,
        });
      }
    } else if (v.kind === 'sync_typing') {
      const slide = clamp01(presence);
      gx = w + 52 * scale - slide * (w * 0.23 + 46 * scale);
      hopY = Math.abs(Math.sin(now * 0.019)) * -5.5 * scale;
      gy = h * 0.58 + hopY;
      rot = -0.04 + Math.sin(now * 0.019) * 0.06;
      expression = 'happy';
      pawAction = 'slap';
      const targetBeat = u > 0.18 && u < 0.80 ? Math.floor(((u - 0.18) / 0.62) * 5) + 1 : v.slapsDone;
      const syncKeys = [0x41, 0x53, 0x44, 0x4a, 0x4b];
      while (v.slapsDone < targetBeat && v.slapsDone < 5) {
        const vk = syncKeys[v.slapsDone % syncKeys.length];
        v.slapsDone += 1;
        v.comboCount += 2;
        this.callbacks.onKeySlap?.(vk);
        this.spawnParticle({
          kind: 'note',
          x: gx - 10 * scale + (Math.random() - 0.5) * 24,
          y: gy - 44 * scale,
          vx: (Math.random() - 0.5) * 18,
          vy: -32,
          size: 13 * scale,
          rot: 0,
          color: '#e46835',
          born: now,
          life: 880,
        });
        if (v.slapsDone === 2 || v.slapsDone === 4) {
          this.spawnParticle({
            kind: 'text',
            x: w * 0.56,
            y: gy - 80 * scale,
            vx: 0,
            vy: -18,
            size: 11.5,
            rot: 0,
            color: '#e46835',
            label: `同频连击 ×${v.comboCount}`,
            born: now,
            life: 1100,
          });
        }
      }
      if (!v.reactionFired && u > 0.22) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('happy');
      }
    } else if (v.kind === 'highfive') {
      const slide = clamp01(presence);
      const lunge = u > 0.34 && u < 0.62 ? Math.sin(((u - 0.34) / 0.28) * Math.PI) : 0;
      gx = w + 52 * scale - slide * (w * 0.24 + 48 * scale) - lunge * 24 * scale;
      gy = h * 0.54 - lunge * 12 * scale;
      rot = -0.05 - lunge * 0.14;
      expression = lunge > 0.4 ? 'happy' : 'curious';
      pawAction = 'highfive';
      if (!v.highFiveBurstFired && u > 0.45) {
        v.highFiveBurstFired = true;
        this.callbacks.onHostReaction?.('chin');
        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * Math.PI * 2;
          this.spawnParticle({
            kind: 'star',
            x: gx - 34 * scale,
            y: gy - 8 * scale,
            vx: Math.cos(ang) * 44,
            vy: Math.sin(ang) * 44 - 10,
            size: 8.5 * scale,
            rot: ang,
            color: i % 2 === 0 ? '#ffd84d' : '#ff8ec6',
            born: now,
            life: 720,
          });
        }
        this.spawnParticle({
          kind: 'text',
          x: gx - 42 * scale,
          y: gy - 78 * scale,
          vx: -4,
          vy: -16,
          size: 11.5,
          rot: -0.04,
          color: '#ffd84d',
          label: '击掌成功!',
          born: now,
          life: 1150,
        });
      }
    } else if (v.kind === 'offer') {
      const slide = clamp01(presence);
      const nuzzle = u > 0.32 && u < 0.66 ? Math.sin(((u - 0.32) / 0.34) * Math.PI) : 0;
      gx = w + 52 * scale - slide * (w * 0.23 + 48 * scale) - nuzzle * 28 * scale;
      gy = h * 0.56 - nuzzle * 4 * scale;
      rot = -0.06 - nuzzle * 0.12;
      expression = nuzzle > 0.25 ? 'happy' : 'normal';
      pawAction = 'hold_fish';
      if (!v.reactionFired && u > 0.38) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('chin');
        for (let i = 0; i < 4; i++) {
          this.spawnParticle({
            kind: 'heart',
            x: gx - 26 * scale + (Math.random() - 0.5) * 28,
            y: gy - 28 * scale - i * 8,
            vx: (Math.random() - 0.5) * 18,
            vy: -26 - i * 6,
            size: 10 * scale,
            rot: 0,
            color: '#ff6e9c',
            born: now + i * 90,
            life: 1150,
          });
        }
        this.spawnParticle({
          kind: 'fish',
          x: gx - 38 * scale,
          y: gy + 16 * scale,
          vx: -14,
          vy: 10,
          size: 15 * scale,
          rot: -0.15,
          color: '#f5b041',
          born: now,
          life: 2400,
        });
      }
      if (!v.pawPrintsLeft && u > 0.78) {
        v.pawPrintsLeft = true;
        for (let i = 0; i < 4; i++) {
          this.spawnParticle({
            kind: 'pawprint',
            x: w * 0.66 + i * 18 * scale,
            y: h * 0.72 + (i % 2 === 0 ? -4 : 5) * scale,
            vx: 0,
            vy: 0,
            size: 8.5 * scale,
            rot: 0.45,
            color: v.palette.pawPrint,
            born: now + i * 110,
            life: 2600,
          });
        }
      }
    } else if (v.kind === 'coffee') {
      // Incoming Iced Coffee delivery (clinking ice cubes + clickable for counter_slap!)
      const slide = clamp01(presence);
      const serve = u > 0.28 && u < 0.72 ? Math.sin(((u - 0.28) / 0.44) * Math.PI) : 0;
      gx = w + 52 * scale - slide * (w * 0.24 + 46 * scale) - serve * 20 * scale;
      gy = h * 0.55 - serve * 6 * scale;
      rot = -0.05 - serve * 0.08;
      expression = serve > 0.2 ? 'happy' : 'curious';
      pawAction = 'wave';

      // Draw crisp iced Americano cup with clinking ice cubes in front of guest cat
      if (!v.atlasDriving && presence > 0.25) {
        const cupX = gx - 34 * scale;
        const cupY = gy + 4 * scale + Math.sin(now * 0.014) * 2.5 * scale;
        ctx.save();
        ctx.translate(cupX, cupY);
        ctx.rotate(-0.08 + Math.sin(now * 0.012) * 0.05);
        // Translucent plastic cup
        ctx.fillStyle = 'rgba(248, 244, 236, 0.92)';
        ctx.strokeStyle = '#3b2b20';
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.moveTo(-11 * scale, -14 * scale);
        ctx.lineTo(11 * scale, -14 * scale);
        ctx.lineTo(8.5 * scale, 14 * scale);
        ctx.lineTo(-8.5 * scale, 14 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Coffee amber gradient fill
        ctx.fillStyle = '#5c3317';
        ctx.beginPath();
        ctx.moveTo(-9.5 * scale, -6 * scale);
        ctx.lineTo(9.5 * scale, -6 * scale);
        ctx.lineTo(7.5 * scale, 12.5 * scale);
        ctx.lineTo(-7.5 * scale, 12.5 * scale);
        ctx.closePath();
        ctx.fill();
        // Floating ice cubes
        ctx.fillStyle = 'rgba(225, 244, 255, 0.82)';
        ctx.fillRect(-5.5 * scale, -4 * scale, 5 * scale, 5 * scale);
        ctx.fillRect(1 * scale, -2 * scale, 4.8 * scale, 4.8 * scale);
        // Straw
        ctx.strokeStyle = '#e46835';
        ctx.lineWidth = 2.4 * scale;
        ctx.beginPath();
        ctx.moveTo(2 * scale, -14 * scale);
        ctx.lineTo(6 * scale, -24 * scale);
        ctx.stroke();
        ctx.restore();
      }

      if (!v.reactionFired && u > 0.34) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('chin');
        this.spawnParticle({
          kind: 'text',
          x: gx - 20 * scale,
          y: gy - 78 * scale,
          vx: -4,
          vy: -16,
          size: 11.5,
          rot: -0.04,
          color: '#6b3e20',
          label: '冰美式续命! (可点拍飞)',
          born: now,
          life: 1450,
        });
      }
    } else if (v.kind === 'fireworks') {
      // Incoming Fireworks celebration (multi-color golden bursts + star rain)
      const slide = clamp01(presence);
      gx = w + 52 * scale - slide * (w * 0.23 + 44 * scale);
      hopY = Math.abs(Math.sin(now * 0.016)) * -6 * scale;
      gy = h * 0.56 + hopY;
      rot = -0.04 + Math.sin(now * 0.016) * 0.06;
      expression = 'happy';
      pawAction = 'wave';

      const targetBursts = u > 0.16 && u < 0.80 ? Math.floor(((u - 0.16) / 0.64) * 4) + 1 : v.slapsDone;
      const burstColors = ['#ffd84d', '#ff6e9c', '#5ce1e6', '#ff9f1c'];
      while (v.slapsDone < targetBursts && v.slapsDone < 4) {
        const idx = v.slapsDone;
        v.slapsDone += 1;
        const bx = w * (0.28 + idx * 0.16);
        const by = h * (0.24 + (idx % 2) * 0.11);
        for (let i = 0; i < 9; i++) {
          const ang = (i / 9) * Math.PI * 2;
          this.spawnParticle({
            kind: i % 2 === 0 ? 'star' : 'spark',
            x: bx,
            y: by,
            vx: Math.cos(ang) * (42 + (i % 3) * 14),
            vy: Math.sin(ang) * (42 + (i % 3) * 14),
            size: (8 + (i % 3) * 2) * scale,
            rot: ang,
            color: burstColors[(idx + i) % burstColors.length],
            born: now,
            life: 950,
          });
        }
      }
      if (!v.reactionFired && u > 0.26) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('happy');
        this.spawnParticle({
          kind: 'text',
          x: w * 0.54,
          y: h * 0.22,
          vx: 0,
          vy: -14,
          size: 12,
          rot: 0,
          color: '#e46835',
          label: '暖金烟花齐放!',
          born: now,
          life: 1500,
        });
      }
    } else if (v.kind === 'pomodoro') {
      // Incoming Pomodoro focus timer buddy (bouncing tomato timer + focus steam)
      const slide = clamp01(presence);
      const bounce = Math.abs(Math.sin(now * 0.012)) * 5 * scale;
      gx = w + 52 * scale - slide * (w * 0.23 + 44 * scale);
      gy = h * 0.56 - bounce;
      rot = -0.03 + Math.sin(now * 0.012) * 0.05;
      expression = 'happy';
      pawAction = 'wave';

      if (!v.atlasDriving && presence > 0.25) {
        const tx = gx - 34 * scale;
        const ty = gy + 6 * scale - bounce * 0.4;
        ctx.save();
        ctx.translate(tx, ty);
        // Cute tomato body
        ctx.fillStyle = '#eb5746';
        ctx.strokeStyle = '#3b241c';
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.arc(0, 0, 12 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Green stem
        ctx.fillStyle = '#4ba673';
        ctx.beginPath();
        ctx.ellipse(0, -11 * scale, 6 * scale, 3 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        // Dial hands
        ctx.strokeStyle = '#fff8ee';
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -6 * scale);
        ctx.moveTo(0, 0);
        ctx.lineTo(5 * scale, 2 * scale);
        ctx.stroke();
        ctx.restore();
      }

      if (!v.reactionFired && u > 0.28) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('happy');
        this.spawnParticle({
          kind: 'text',
          x: gx - 22 * scale,
          y: gy - 78 * scale,
          vx: 0,
          vy: -14,
          size: 11.5,
          rot: 0,
          color: '#d9483b',
          label: '25m 专注番茄!',
          born: now,
          life: 1450,
        });
      }
    } else if (v.kind === 'counter_slap') {
      // Counter-slap meteor launch! Guest cat spins out along a blazing parabola
      const launchAt = v.meteorLaunchAt ?? v.startAt + 220;
      const mt = clamp01((now - launchAt) / 760);
      const ox = v.meteorOriginX || w * 0.74;
      const oy = v.meteorOriginY || h * 0.56;
      gx = ox + mt * (w * 0.52);
      gy = oy - Math.sin(mt * Math.PI * 0.85) * 145 * scale - mt * 75 * scale;
      rot = -0.1 + mt * Math.PI * 3.4;
      expression = 'curious';
      pawAction = 'slap';
      if (mt > 0.05 && mt < 0.92 && Math.random() < 0.65) {
        this.spawnParticle({
          kind: 'star',
          x: gx - 10 * scale,
          y: gy + 6 * scale,
          vx: -28 - Math.random() * 18,
          vy: 14 + Math.random() * 16,
          size: (9 + Math.random() * 4) * scale,
          rot: mt * 4,
          color: Math.random() < 0.5 ? '#ffd84d' : '#ff5a36',
          born: now,
          life: 460,
        });
      }
      if (!v.reactionFired && mt > 0.04) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('happy');
      }
    } else if (v.kind === 'counter_caught') {
      // Caught red-handed! Bristled freeze-frame shake
      const slide = clamp01(presence);
      const jitter = Math.sin(now * 0.065) * 3.5 * scale;
      gx = w + 46 * scale - slide * (w * 0.22 + 44 * scale) + jitter;
      gy = h * 0.50 - 8 * scale;
      rot = -0.18 + Math.sin(now * 0.055) * 0.1;
      expression = 'curious';
      pawAction = 'wave';
      if (!v.reactionFired && u > 0.12) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('curious');
        this.spawnParticle({
          kind: 'text',
          x: gx - 12 * scale,
          y: gy - 72 * scale,
          vx: 0,
          vy: -16,
          size: 13,
          rot: -0.08,
          color: '#ff4d4f',
          label: '?! 当场抓包!',
          born: now,
          life: 1200,
        });
      }
    } else if (v.kind === 'counter_hug') {
      // Warm nuzzle hug return with floating hearts halo
      const slide = clamp01(presence);
      const hug = Math.sin(u * Math.PI);
      gx = w + 52 * scale - slide * (w * 0.25 + 46 * scale) - hug * 24 * scale;
      gy = h * 0.55 - hug * 5 * scale;
      rot = -0.06 - hug * 0.1;
      expression = 'happy';
      pawAction = 'hold_fish';
      if (!v.reactionFired && u > 0.2) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('chin');
        for (let i = 0; i < 5; i++) {
          this.spawnParticle({
            kind: 'heart',
            x: gx - 18 * scale + (i - 2) * 12 * scale,
            y: gy - 32 * scale,
            vx: (i - 2) * 8,
            vy: -26 - i * 4,
            size: 11 * scale,
            rot: 0,
            color: i % 2 === 0 ? '#ff6e9c' : '#e46835',
            born: now + i * 70,
            life: 1150,
          });
        }
      }
    } else {
      // wave
      const slide = clamp01(presence);
      gx = w + 52 * scale - slide * (w * 0.22 + 44 * scale);
      gy = h * 0.56 + Math.sin(now * 0.009) * 3 * scale;
      rot = -0.05;
      expression = u > 0.3 && u < 0.72 ? 'wink' : 'happy';
      pawAction = 'wave';
      if (!v.reactionFired && u > 0.22) {
        v.reactionFired = true;
        this.callbacks.onHostReaction?.('happy');
      }
    }

    this.lastGuestCenterX = gx;
    this.lastGuestCenterY = gy;

    if (!v.atlasDriving) {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(rot);
      ctx.scale(scale, scale);
      this.drawMiniGuestCat(ctx, v.palette, v.breed, now, expression, pawAction);
      ctx.restore();
    }

    // Floating name badge above guest cat
    const badgeAlpha = clamp01(presence * 1.15);
    if (badgeAlpha > 0.06) {
      ctx.save();
      ctx.globalAlpha = badgeAlpha;
      const bx = Math.min(w - 58, Math.max(58, gx - 4 * scale));
      const by = Math.max(20, gy - 54 * scale);
      ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      const label =
        v.direction === 'outgoing'
          ? u < 0.22
            ? `连线 ${v.sender}…`
            : `${v.sender} · 已抵达 ✓`
          : v.sender;
      const tw = ctx.measureText(label).width;
      const pw = tw + 16;
      const ph = 20;
      ctx.fillStyle = 'rgba(250, 246, 239, 0.96)';
      ctx.strokeStyle = 'rgba(228, 104, 53, 0.58)';
      ctx.lineWidth = 1.15;
      this.roundRect(ctx, bx - pw / 2, by - ph / 2, pw, ph, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#27201b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx, by + 0.5);
      ctx.restore();
    }
  }

  private drawMiniGuestCat(
    ctx: CanvasRenderingContext2D,
    p: GuestPalette,
    breed: string,
    now: number,
    expression: 'normal' | 'happy' | 'cheeky' | 'curious' | 'wink',
    pawAction: 'idle' | 'wave' | 'slap' | 'highfive' | 'hold_fish',
  ): void {
    const breath = Math.sin(now * 0.0055) * 1.4;
    const tailWag = Math.sin(now * 0.011) * 10;

    // 1) Animated swaying tail behind right hip
    ctx.save();
    ctx.strokeStyle = p.tail;
    ctx.lineWidth = breed === 'ragdoll' ? 11 : 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(22, 26);
    ctx.quadraticCurveTo(44, 18 + tailWag * 0.4, 42 + tailWag * 0.3, -4 + tailWag);
    ctx.stroke();
    ctx.restore();

    // 2) Sleek slim 2D guest cat torso & head silhouette (facing slightly left toward host!)
    ctx.save();
    const traceBody = () => {
      ctx.beginPath();
      ctx.moveTo(-22, -26 + breath * 0.4);
      ctx.quadraticCurveTo(0, -32 + breath * 0.4, 22, -26 + breath * 0.4);
      ctx.bezierCurveTo(30, -14, 29, 4, 25, 18);
      ctx.bezierCurveTo(28, 34, 24, 46, 12, 48);
      ctx.quadraticCurveTo(0, 50, -14, 48);
      ctx.bezierCurveTo(-26, 46, -29, 32, -25, 16);
      ctx.bezierCurveTo(-29, 2, -29, -14, -22, -26 + breath * 0.4);
      ctx.closePath();
    };
    ctx.fillStyle = p.fur;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = p.isDark ? 1.0 : 1.7;
    traceBody();
    ctx.fill();

    // Coat pattern clipped cleanly inside body
    ctx.save();
    ctx.clip();
    if (breed === 'ragdoll' && p.mask) {
      ctx.fillStyle = p.mask;
      ctx.beginPath();
      ctx.ellipse(0, -16, 26, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.fur;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(-10, -2);
      ctx.lineTo(10, -2);
      ctx.closePath();
      ctx.fill();
    } else if (breed === 'calico' && p.mask && p.calicoDark) {
      ctx.fillStyle = p.mask;
      ctx.beginPath();
      ctx.ellipse(-18, -16, 18, 18, 0.2, 0, Math.PI * 2);
      ctx.ellipse(-20, 22, 16, 20, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.calicoDark;
      ctx.beginPath();
      ctx.ellipse(18, -15, 16, 17, -0.2, 0, Math.PI * 2);
      ctx.ellipse(21, 24, 15, 18, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (breed === 'orange-tabby' && p.stripe) {
      ctx.fillStyle = p.bib || '#fdf6e8';
      ctx.beginPath();
      ctx.ellipse(-2, 26, 14, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = p.stripe;
      ctx.lineWidth = 2.4;
      for (const sx of [-7, 0, 7]) {
        ctx.beginPath();
        ctx.moveTo(sx, -30);
        ctx.lineTo(sx * 0.7, -21);
        ctx.stroke();
      }
    } else if (breed === 'tuxedo' && p.bib) {
      ctx.fillStyle = p.bib;
      ctx.beginPath();
      ctx.ellipse(-2, 24, 13, 24, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (breed === 'siamese' && p.mask) {
      ctx.fillStyle = p.mask;
      ctx.beginPath();
      ctx.ellipse(-2, -10, 17, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (!p.isDark) {
      traceBody();
      ctx.stroke();
    }

    // 3) Pointed perked ears
    const earTwitch = Math.sin(now * 0.015) * 0.05;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * 16, -24 + breath * 0.4);
      ctx.rotate(side * (0.14 + earTwitch));
      ctx.fillStyle = breed === 'calico' && side < 0 ? p.mask || p.earOuter : p.earOuter;
      ctx.beginPath();
      ctx.moveTo(side * -9, 5);
      ctx.quadraticCurveTo(side * -4, -15, side * 2, -16);
      ctx.quadraticCurveTo(side * 9, -8, side * 9, 8);
      ctx.closePath();
      ctx.fill();
      if (!p.isDark) {
        ctx.strokeStyle = p.outline;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = p.earInner;
      ctx.beginPath();
      ctx.moveTo(side * -4.5, 3);
      ctx.quadraticCurveTo(side * -1.5, -8, side * 1.8, -9);
      ctx.quadraticCurveTo(side * 5, -3, side * 4.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4) Expressive glossy eyes looking toward the host cat (leftward)
    const eyeY = -10 + breath * 0.35;
    const eyeXs = [-11, 7];
    for (let i = 0; i < 2; i++) {
      const ex = eyeXs[i];
      ctx.save();
      ctx.translate(ex, eyeY);
      if (expression === 'happy' || (expression === 'wink' && i === 1)) {
        ctx.strokeStyle = p.isDark ? p.eyeTop : '#242228';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-6, 1.5);
        ctx.quadraticCurveTo(0, -4.2, 6, 1.5);
        ctx.stroke();
      } else if (expression === 'cheeky') {
        // Mischievous bright squinted half-lidded eyes!
        const grad = ctx.createLinearGradient(0, -6, 0, 6);
        grad.addColorStop(0, p.eyeTop);
        grad.addColorStop(1, p.eyeBot);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 1, 7.2, 5.2, i === 0 ? 0.14 : -0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.pupil;
        ctx.beginPath();
        ctx.ellipse(-2.0, 1, 3.3, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-3.5, -0.5, 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const isBig = expression === 'curious';
        const rx = isBig ? 8.2 : 7.4;
        const ry = isBig ? 8.0 : 6.8;
        const grad = ctx.createLinearGradient(0, -ry, 0, ry);
        grad.addColorStop(0, p.eyeTop);
        grad.addColorStop(1, p.eyeBot);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.pupil;
        ctx.beginPath();
        ctx.ellipse(-2.0, 0, isBig ? 5.2 : 3.4, isBig ? 5.6 : 5.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(-3.8, -2.0, isBig ? 2.1 : 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(0.4, 2.0, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Pink nose & tiny smile + cheeks
    if (p.nose) {
      ctx.fillStyle = p.nose;
      ctx.beginPath();
      ctx.arc(-2, -2, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3a3234';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, 1.2);
      ctx.quadraticCurveTo(-4, 3.6, -2, 1.0);
      ctx.quadraticCurveTo(0, 3.6, 2, 1.2);
      ctx.stroke();
    }
    if (expression === 'happy' || expression === 'wink') {
      ctx.fillStyle = 'rgba(244, 146, 166, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-15, 0, 4.5, 2.4, 0, 0, Math.PI * 2);
      ctx.ellipse(11, 0, 4.5, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5) Articulated guest paw for Wave / Slap / Highfive / Hold-Fish
    ctx.save();
    ctx.strokeStyle = p.paw;
    ctx.lineCap = 'round';
    ctx.lineWidth = 11;
    if (pawAction === 'wave') {
      const wag = Math.sin(now * 0.022) * 10;
      ctx.beginPath();
      ctx.moveTo(-18, 14);
      ctx.quadraticCurveTo(-34, 4, -36 + wag * 0.5, -14 + Math.abs(wag) * 0.3);
      ctx.stroke();
      if (!p.isDark) {
        ctx.strokeStyle = p.outline;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(-36 + wag * 0.5, -14 + Math.abs(wag) * 0.3, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = p.paw;
        ctx.fill();
        ctx.stroke();
      }
    } else if (pawAction === 'slap') {
      const slam = Math.sin(now * 0.032) * 14;
      ctx.beginPath();
      ctx.moveTo(-18, 16);
      ctx.quadraticCurveTo(-36, 22, -44, 34 + slam);
      ctx.stroke();
      ctx.fillStyle = p.paw;
      ctx.beginPath();
      ctx.ellipse(-44, 34 + slam, 8.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!p.isDark) {
        ctx.strokeStyle = p.outline;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    } else if (pawAction === 'highfive') {
      ctx.beginPath();
      ctx.moveTo(-18, 12);
      ctx.quadraticCurveTo(-34, 0, -40, -10);
      ctx.stroke();
      ctx.fillStyle = p.paw;
      ctx.beginPath();
      ctx.ellipse(-40, -10, 8.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cute pink toe beans facing viewer during high-five!
      ctx.fillStyle = '#f598aa';
      ctx.beginPath();
      ctx.arc(-40, -8.5, 3.0, 0, Math.PI * 2);
      ctx.arc(-43, -12.5, 1.5, 0, Math.PI * 2);
      ctx.arc(-40, -14.0, 1.5, 0, Math.PI * 2);
      ctx.arc(-37, -12.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (pawAction === 'hold_fish') {
      ctx.beginPath();
      ctx.moveTo(-16, 16);
      ctx.quadraticCurveTo(-28, 22, -32, 16);
      ctx.stroke();
      this.drawLittleFish(ctx, -36, 14, 1.0);
    }
    ctx.restore();

    ctx.restore();
  }

  private drawLittleFish(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.fillStyle = '#f5b041';
    ctx.strokeStyle = '#7d4a10';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 5.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(14, -5);
    ctx.lineTo(14, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#221810';
    ctx.beginPath();
    ctx.arc(-5, -1, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, now: number, backgroundOnly: boolean): void {
    const alive: Particle[] = [];
    for (const p of this.particles) {
      const age = now - p.born;
      if (age >= p.life) continue;
      alive.push(p);
      if (age < 0) continue;
      const isBg = p.kind === 'pawprint';
      if (isBg !== backgroundOnly) continue;

      const t = age / p.life;
      const alpha = t < 0.15 ? t / 0.15 : t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
      const x = p.x + p.vx * (age / 1000);
      const y = p.y + p.vy * (age / 1000);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(p.rot);

      if (p.kind === 'heart') {
        ctx.fillStyle = p.color;
        const s = p.size * 0.55;
        ctx.beginPath();
        ctx.moveTo(0, s);
        ctx.bezierCurveTo(-s * 1.4, -s * 0.2, -s * 0.7, -s * 1.3, 0, -s * 0.4);
        ctx.bezierCurveTo(s * 0.7, -s * 1.3, s * 1.4, -s * 0.2, 0, s);
        ctx.fill();
      } else if (p.kind === 'star' || p.kind === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const r = k % 2 === 0 ? p.size : p.size * 0.36;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'note') {
        ctx.fillStyle = p.color;
        ctx.font = `700 ${Math.round(p.size)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♪', 0, 0);
      } else if (p.kind === 'fish') {
        this.drawLittleFish(ctx, 0, 0, p.size / 14);
      } else if (p.kind === 'pawprint') {
        ctx.fillStyle = p.color;
        const r = p.size * 0.42;
        ctx.beginPath();
        ctx.ellipse(0, 1.5, r * 1.2, r * 0.95, 0, 0, Math.PI * 2);
        ctx.arc(-r * 1.1, -r * 0.9, r * 0.48, 0, Math.PI * 2);
        ctx.arc(0, -r * 1.35, r * 0.5, 0, Math.PI * 2);
        ctx.arc(r * 1.1, -r * 0.9, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'text' && p.label) {
        ctx.font = `700 ${p.size}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
        const tw = ctx.measureText(p.label).width;
        ctx.fillStyle = 'rgba(250, 246, 239, 0.96)';
        ctx.strokeStyle = 'rgba(114, 86, 56, 0.24)';
        ctx.lineWidth = 1;
        this.roundRect(ctx, -tw / 2 - 9, -11.5, tw + 18, 23, 11.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.color === '#ffffff' ? '#27201b' : p.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label, 0, 0.5);
      }
      ctx.restore();
    }
    this.particles = alive;
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
