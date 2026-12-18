/**
 * 摸摸鱼 2.0 活猫陪伴小剧场（3 套高情绪价值演出）状态机与调度器
 * - 100% 纯前端 Layer B（所有配置持久化至 localStorage，0 改 Rust config.rs）
 * - 方案 1：screen_boop · 贴屏大头杀 · 肉垫拍玻璃求摸头（连续活跃敲键 ≥25m 未摸猫，12s 无互动委屈退回）
 * - 方案 2A：offwork_banner · 下班拉横幅催走（复用下班时间默认 18:00 前 5m 或准点，每日 1 次，前 3~5 键拍飞，15s 自动收起）
 * - 方案 2B：night_lamp · 深夜叼毯点暖灯（22:00–04:00 仍在敲键，每晚 1 次，点台灯可开关暖灯或收起）
 * - 方案 3：fish_sneak · 偷吃小鱼干 0.1 秒抓包装写周报（闲置 ≥5m 偷吃，动键鼠 0.1s 定格→扫屑→装写周报 + 4.0s 戳穿窗）
 * - 防打扰门控：安静养猫 / 暂停 / 全屏退让 / 隐私模式 / 勿扰 绝对静默
 * - 状态互斥优先级：换猫对峙 > 表情包活猫演绎 > 陪伴小剧场
 * - 全局自然触发冷却：默认 45 分钟
 */

import type { EmotionDramaSoundKind } from './emotionDramaAudio';

export type EmotionDramaId = 'screen_boop' | 'offwork_banner' | 'night_lamp' | 'fish_sneak';

export type Scene1Phase = 'alert' | 'approach' | 'closeup' | 'purr' | 'sulk';
export type Scene2OffworkPhase = 'banner';
export type Scene2NightPhase = 'night';
export type Scene3Phase = 'away' | 'sneak' | 'caught' | 'sweep' | 'pretend' | 'exposed' | 'escaped';

export type EmotionDramaPhase =
  | 'idle'
  | Scene1Phase
  | Scene2OffworkPhase
  | Scene2NightPhase
  | Scene3Phase;

export type EmotionParticleKind = 'ripple' | 'heart' | 'keybubble' | 'crumb' | 'fish' | 'star' | 'zzz';

export interface EmotionParticle {
  kind: EmotionParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  alpha: number;
  life: number;
  maxLife: number;
  r: number;
  vr?: number;
  size: number;
  rot: number;
  vrot: number;
  color?: string;
  text?: string;
}

export interface EmotionDramaGateState {
  quietMode: boolean;
  paused: boolean;
  fullscreenYielded: boolean;
  privacyMode: boolean;
  dndMode: boolean;
  handoverDuelActive: boolean;
  stickerPerfActive: boolean;
  fishingActive?: boolean;
  treatActive?: boolean;
  cafeActive?: boolean;
  draggingOrSulking?: boolean;
}

export interface EmotionDramaSettings {
  enabled: boolean;
  cooldownMs: number;
  offworkEndHour: number;
  offworkEndMin: number;
}

export interface EmotionDramaPersistedMeta {
  enabled: boolean;
  lastNaturalTriggerAt: number;
  lastOffworkDate: string;
  lastNightDate: string;
}

export interface EmotionDramaSnapshot {
  active: boolean;
  dramaId: EmotionDramaId | null;
  phase: EmotionDramaPhase;
  isPreview: boolean;
  elapsedSec: number;
  phaseElapsedSec: number;
  bubbleText: string;
  bubbleX: number;
  bubbleY: number;
  pressedKey: number;
  earTwitchTimer: number;
  particles: EmotionParticle[];

  // Scene 1
  s1Zoom: number;
  s1TargetZoom: number;
  s1CloseupLeftSec: number;

  // Scene 2
  s2BannerProgress: number;
  s2SlapTimer: number;
  s2SlapCount: number;
  s2AutoDismissLeftSec: number;
  lampOn: boolean;
  blanketProgress: number;
  s2NightIntro: number;
  s2YawnTimer: number;

  // Scene 3
  s3AwayLeftSec: number;
  s3ExposeLeftSec: number;
  s3SneakGraceLeftSec: number;
  fishBagScale: number;
}

export interface EmotionDramaTriggerOptions {
  preview?: boolean;
  /** Preview convenience: for fish_sneak, whether to start from 3s away teaser (default false on natural, true on preview) */
  startWithAwayTeaser?: boolean;
  /** Preview convenience: keep stage alive without auto-dismissing back to idle unless user acts */
  holdInPreview?: boolean;
}

export interface EmotionDramaStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface EmotionDramaControllerOptions {
  storage?: EmotionDramaStorageLike | null;
  now?: () => number;
  dateNow?: () => Date;
  onSoundCue?: (kind: EmotionDramaSoundKind) => void;
  onStateChange?: (snapshot: EmotionDramaSnapshot) => void;
}

export const EMOTION_DRAMA_STORAGE_KEY = 'momoyu_emotion_dramas_v1';

export const EMOTION_DRAMA_TIMING = {
  /** 方案 1 自然触发：连续活跃敲键 ≥ 25 分钟 */
  S1_TYPING_STREAK_MS: 25 * 60 * 1000,
  /** 连续敲键判定最大断档（3 分钟无敲键则重置连续敲键累计） */
  S1_TYPING_GAP_RESET_MS: 3 * 60 * 1000,
  /** 方案 1 各阶段时长 */
  S1_ALERT_SEC: 0.45,
  S1_APPROACH_SEC: 0.47,
  S1_CLOSEUP_TIMEOUT_SEC: 12.0,
  S1_PURR_SEC: 2.8,
  S1_SULK_SEC: 1.8,
  S1_PAT_INTERVAL_SEC: 1.65,

  /** 方案 2A：下班前 5 分钟 ~ 准点后 10 分钟触发窗 */
  S2_OFFWORK_LEAD_MIN: 5,
  S2_OFFWORK_TRAIL_MIN: 10,
  S2_OFFWORK_AUTO_DISMISS_SEC: 15.0,
  S2_OFFWORK_MAX_SLAPS: 5,

  /** 方案 2B：深夜 22:00 - 04:00 */
  S2_NIGHT_START_HOUR: 22,
  S2_NIGHT_END_HOUR: 4,
  S2_NIGHT_LAMP_DELAY_SEC: 0.62,
  S2_NIGHT_YAWN_DELAY_SEC: 1.18,
  S2_NIGHT_IDLE_YAWN_SEC: 18.0,
  /** 方案 2B 非预览态自动退场兜底：连续 30 分钟无交互平滑收起 */
  S2_NIGHT_IDLE_DISMISS_MS: 30 * 60 * 1000,

  /** 方案 3：无键鼠闲置 ≥ 5 分钟进入偷吃态 */
  S3_IDLE_TRIGGER_MS: 5 * 60 * 1000,
  S3_AWAY_TEASER_SEC: 3.0,
  /** 进入偷吃态后 1.8s 全局鼠标微移防误触宽限期（防止伴侣面板点试演被鼠标余动秒杀） */
  S3_SNEAK_GRACE_SEC: 1.8,
  S3_CAUGHT_FREEZE_SEC: 0.12,
  S3_SWEEP_SEC: 0.48,
  S3_EXPOSE_WINDOW_SEC: 4.0,
  S3_EXPOSED_CELEBRATE_SEC: 3.2,
  S3_ESCAPED_RELIEF_SEC: 2.2,

  /** 全局自然触发冷却：默认 45 分钟 */
  DEFAULT_GLOBAL_COOLDOWN_MS: 45 * 60 * 1000,
} as const;

/**
 * 逻辑参考坐标系（760×620），与 R3 过审母本严格同源。
 * R3 设计总监微优落地：拍玻璃水波纹圆心向右下微移对齐肉垫中心（526, 434），
 * 彻底避开右侧三根银须边缘！
 */
export const EMOTION_LOGICAL_W = 760;
export const EMOTION_LOGICAL_H = 620;
export const EMOTION_PAW_RIPPLE_X = 528;
export const EMOTION_PAW_RIPPLE_Y = 528;

function defaultStorage(): EmotionDramaStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {}
  return null;
}

export function formatLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 深夜归属日期：凌晨 00:00-04:59 归属前一天夜班，避免跨午夜重复触发 */
export function formatNightSessionKey(d: Date): string {
  const shifted = new Date(d.getTime());
  if (shifted.getHours() < 5) {
    shifted.setDate(shifted.getDate() - 1);
  }
  return formatLocalDateKey(shifted);
}

/** 尝试从现有下班倒计时/工位算账 localStorage 复用用户设定的下班时间，默认 18:00 */
export function readConfiguredOffworkTime(storage: EmotionDramaStorageLike | null): {
  hour: number;
  min: number;
} {
  const fallback = { hour: 18, min: 0 };
  if (!storage) return fallback;
  const parseTimeStr = (raw: unknown): { hour: number; min: number } | null => {
    if (typeof raw !== 'string') return null;
    const m = raw.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    if (!m) return null;
    return { hour: Number(m[1]), min: Number(m[2]) };
  };
  try {
    const direct = parseTimeStr(storage.getItem('momoyu_offwork_end_time'));
    if (direct) return direct;
  } catch {}
  const candidateKeys = [
    'momoyu_plugin_kv_v1_offwork-clock',
    'momoyu_plugin_kv_v1_workday-money-drawer',
    'momoyu_offwork_clock_state',
  ];
  for (const key of candidateKeys) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const obj = JSON.parse(raw) as Record<string, unknown>;
      if (typeof obj.endHour === 'number' && typeof obj.endMin === 'number') {
        const h = Math.max(0, Math.min(23, Math.floor(obj.endHour)));
        const min = Math.max(0, Math.min(59, Math.floor(obj.endMin)));
        return { hour: h, min };
      }
      const parsed = parseTimeStr(obj.endTime);
      if (parsed) return parsed;
    } catch {}
  }
  return fallback;
}

export function loadEmotionDramaPersistedMeta(
  storage: EmotionDramaStorageLike | null = defaultStorage(),
): EmotionDramaPersistedMeta {
  const defaults: EmotionDramaPersistedMeta = {
    enabled: true,
    lastNaturalTriggerAt: 0,
    lastOffworkDate: '',
    lastNightDate: '',
  };
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(EMOTION_DRAMA_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<EmotionDramaPersistedMeta>;
    return {
      enabled: parsed.enabled !== false,
      lastNaturalTriggerAt: Number.isFinite(Number(parsed.lastNaturalTriggerAt))
        ? Number(parsed.lastNaturalTriggerAt)
        : 0,
      lastOffworkDate: typeof parsed.lastOffworkDate === 'string' ? parsed.lastOffworkDate : '',
      lastNightDate: typeof parsed.lastNightDate === 'string' ? parsed.lastNightDate : '',
    };
  } catch {
    return defaults;
  }
}

export function saveEmotionDramaPersistedMeta(
  meta: EmotionDramaPersistedMeta,
  storage: EmotionDramaStorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(EMOTION_DRAMA_STORAGE_KEY, JSON.stringify(meta));
  } catch {}
}

export function getEmotionDramasEnabled(
  storage: EmotionDramaStorageLike | null = defaultStorage(),
): boolean {
  return loadEmotionDramaPersistedMeta(storage).enabled;
}

export function setEmotionDramasEnabled(
  enabled: boolean,
  storage: EmotionDramaStorageLike | null = defaultStorage(),
): EmotionDramaPersistedMeta {
  const prev = loadEmotionDramaPersistedMeta(storage);
  const next: EmotionDramaPersistedMeta = { ...prev, enabled: Boolean(enabled) };
  saveEmotionDramaPersistedMeta(next, storage);
  return next;
}

export class EmotionDramaController {
  private readonly storage: EmotionDramaStorageLike | null;
  private readonly nowFn: () => number;
  private readonly dateNowFn: () => Date;
  private readonly onSoundCue?: (kind: EmotionDramaSoundKind) => void;
  private readonly onStateChange?: (snapshot: EmotionDramaSnapshot) => void;

  private meta: EmotionDramaPersistedMeta;
  private settings: EmotionDramaSettings;
  private gate: EmotionDramaGateState = {
    quietMode: false,
    paused: false,
    fullscreenYielded: false,
    privacyMode: false,
    dndMode: false,
    handoverDuelActive: false,
    stickerPerfActive: false,
    fishingActive: false,
    treatActive: false,
    cafeActive: false,
    draggingOrSulking: false,
  };

  // Active drama state
  private dramaId: EmotionDramaId | null = null;
  private phase: EmotionDramaPhase = 'idle';
  private isPreview = false;
  private holdInPreview = false;
  private elapsedSec = 0;
  private phaseElapsedSec = 0;
  private bubbleText = '';
  private bubbleX = EMOTION_LOGICAL_W * 0.5;
  private bubbleY = 82;
  private pressedKey = -1;
  private earTwitchTimer = 0;
  private particles: EmotionParticle[] = [];

  // Scene 1 fields
  private s1Zoom = 0;
  private s1TargetZoom = 0;
  private s1PatCooldown = 0;
  private s1SecondBoopDone = false;
  private s1CloseupLeftSec = 0;

  // Scene 2 fields
  private s2BannerProgress = 0;
  private s2SlapTimer = 0;
  private s2SlapCount = 0;
  private s2AutoDismissLeftSec = 0;
  private lampOn = false;
  private blanketProgress = 0;
  private s2NightIntro = 0;
  private s2NightLampTriggered = false;
  private s2NightYawnTriggered = false;
  private s2YawnTimer = 0;
  private s2NextIdleYawnSec = EMOTION_DRAMA_TIMING.S2_NIGHT_IDLE_YAWN_SEC;

  // Scene 3 fields
  private s3AwayLeftSec = 0;
  private s3ExposeLeftSec = 0;
  private s3SneakGraceLeftSec = 0;
  private fishBagScale = 0;
  private s3CrunchCooldown = 0;

  // Activity tracking for natural triggers
  private lastInputAtMs: number;
  private typingStreakStartMs: number | null = null;
  private lastKeyAtMs = 0;
  private lastPettedAtMs = 0;

  constructor(options: EmotionDramaControllerOptions = {}) {
    this.storage = options.storage !== undefined ? options.storage : defaultStorage();
    this.nowFn = options.now ?? (() => Date.now());
    this.dateNowFn = options.dateNow ?? (() => new Date(this.nowFn()));
    this.onSoundCue = options.onSoundCue;
    this.onStateChange = options.onStateChange;

    this.meta = loadEmotionDramaPersistedMeta(this.storage);
    const offwork = readConfiguredOffworkTime(this.storage);
    this.settings = {
      enabled: this.meta.enabled,
      cooldownMs: EMOTION_DRAMA_TIMING.DEFAULT_GLOBAL_COOLDOWN_MS,
      offworkEndHour: offwork.hour,
      offworkEndMin: offwork.min,
    };
    this.lastInputAtMs = this.nowFn();
  }

  public getSettings(): EmotionDramaSettings {
    return { ...this.settings };
  }

  public updateSettings(patch: Partial<EmotionDramaSettings>): void {
    const prevEnabled = this.settings.enabled;
    this.settings = { ...this.settings, ...patch };
    if (patch.enabled !== undefined && patch.enabled !== prevEnabled) {
      this.meta.enabled = Boolean(patch.enabled);
      saveEmotionDramaPersistedMeta(this.meta, this.storage);
      if (!this.settings.enabled && this.isActive() && !this.isPreview) {
        this.cancel();
      }
    }
  }

  public refreshOffworkTimeFromStorage(): void {
    const offwork = readConfiguredOffworkTime(this.storage);
    this.settings.offworkEndHour = offwork.hour;
    this.settings.offworkEndMin = offwork.min;
  }

  public updateGate(patch: Partial<EmotionDramaGateState>): void {
    this.gate = { ...this.gate, ...patch };
    if (this.isSuppressedByHigherPriority() || this.isSuppressedByQuietGate()) {
      // 高优互斥（换猫对峙 / 表情包演绎）或静默门控到来时，优雅即时清场
      if (this.isActive() && (!this.isPreview || this.isSuppressedByHigherPriority())) {
        this.cancel();
      }
    }
  }

  public isSuppressedByHigherPriority(): boolean {
    return (
      this.gate.handoverDuelActive ||
      this.gate.stickerPerfActive ||
      Boolean(this.gate.fishingActive) ||
      Boolean(this.gate.treatActive) ||
      Boolean(this.gate.cafeActive) ||
      Boolean(this.gate.draggingOrSulking)
    );
  }

  public isSuppressedByQuietGate(): boolean {
    return (
      this.gate.quietMode ||
      this.gate.paused ||
      this.gate.fullscreenYielded ||
      this.gate.privacyMode ||
      this.gate.dndMode
    );
  }

  public canNaturalTrigger(nowMs: number = this.nowFn()): boolean {
    if (!this.settings.enabled) return false;
    if (this.isActive()) return false;
    if (this.isSuppressedByHigherPriority()) return false;
    if (this.isSuppressedByQuietGate()) return false;
    if (
      this.meta.lastNaturalTriggerAt > 0 &&
      nowMs - this.meta.lastNaturalTriggerAt < this.settings.cooldownMs
    ) {
      return false;
    }
    return true;
  }

  public isActive(): boolean {
    return this.dramaId !== null && this.phase !== 'idle';
  }

  public getActiveDramaId(): EmotionDramaId | null {
    return this.dramaId;
  }

  public getPhase(): EmotionDramaPhase {
    return this.phase;
  }

  public getSnapshot(): EmotionDramaSnapshot {
    return {
      active: this.isActive(),
      dramaId: this.dramaId,
      phase: this.phase,
      isPreview: this.isPreview,
      elapsedSec: this.elapsedSec,
      phaseElapsedSec: this.phaseElapsedSec,
      bubbleText: this.bubbleText,
      bubbleX: this.bubbleX,
      bubbleY: this.bubbleY,
      pressedKey: this.pressedKey,
      earTwitchTimer: this.earTwitchTimer,
      particles: this.particles,
      s1Zoom: this.s1Zoom,
      s1TargetZoom: this.s1TargetZoom,
      s1CloseupLeftSec: this.s1CloseupLeftSec,
      s2BannerProgress: this.s2BannerProgress,
      s2SlapTimer: this.s2SlapTimer,
      s2SlapCount: this.s2SlapCount,
      s2AutoDismissLeftSec: this.s2AutoDismissLeftSec,
      lampOn: this.lampOn,
      blanketProgress: this.blanketProgress,
      s2NightIntro: this.s2NightIntro,
      s2YawnTimer: this.s2YawnTimer,
      s3AwayLeftSec: this.s3AwayLeftSec,
      s3ExposeLeftSec: this.s3ExposeLeftSec,
      s3SneakGraceLeftSec: this.s3SneakGraceLeftSec,
      fishBagScale: this.fishBagScale,
    };
  }

  public triggerEarTwitch(): void {
    this.earTwitchTimer = 0.28;
    this.spawnParticles('star', 380, 290, 8, {
      speed: 85,
      upward: 60,
      gravity: 50,
      size: 7,
      color: '#F5B83D',
    });
    this.emitSound('sparkle');
  }

  public cancel(): boolean {
    if (!this.isActive() && this.particles.length === 0) return false;
    this.dramaId = null;
    this.phase = 'idle';
    this.isPreview = false;
    this.holdInPreview = false;
    this.phaseElapsedSec = 0;
    this.bubbleText = '';
    this.pressedKey = -1;
    this.particles = [];
    this.s1Zoom = 0;
    this.s1TargetZoom = 0;
    this.s1CloseupLeftSec = 0;
    this.s2BannerProgress = 0;
    this.s2SlapTimer = 0;
    this.s2SlapCount = 0;
    this.s2AutoDismissLeftSec = 0;
    this.lampOn = false;
    this.blanketProgress = 0;
    this.s2NightIntro = 0;
    this.s2NightLampTriggered = false;
    this.s2NightYawnTriggered = false;
    this.s2YawnTimer = 0;
    this.s3AwayLeftSec = 0;
    this.s3ExposeLeftSec = 0;
    this.s3SneakGraceLeftSec = 0;
    this.fishBagScale = 0;
    this.notifyChange();
    return true;
  }

  public trigger(dramaId: EmotionDramaId, options: EmotionDramaTriggerOptions = {}): boolean {
    const preview = Boolean(options.preview);
    // 高优事件进行中绝不抢占
    if (this.isSuppressedByHigherPriority()) return false;
    // 自然触发受安静/隐私/全屏/冷却门控
    if (!preview && !this.canNaturalTrigger()) return false;

    const nowMs = this.nowFn();
    const nowDate = this.dateNowFn();

    if (!preview) {
      this.meta.lastNaturalTriggerAt = nowMs;
      if (dramaId === 'offwork_banner') {
        this.meta.lastOffworkDate = formatLocalDateKey(nowDate);
      } else if (dramaId === 'night_lamp') {
        this.meta.lastNightDate = formatNightSessionKey(nowDate);
      }
      saveEmotionDramaPersistedMeta(this.meta, this.storage);
    }

    this.dramaId = dramaId;
    this.isPreview = preview;
    this.holdInPreview = Boolean(options.holdInPreview);
    this.phaseElapsedSec = 0;
    this.particles = [];
    this.pressedKey = -1;

    if (dramaId === 'screen_boop') {
      this.phase = 'alert';
      this.s1Zoom = 0;
      this.s1TargetZoom = 0.18;
      this.s1PatCooldown = 0;
      this.s1SecondBoopDone = false;
      this.s1CloseupLeftSec = EMOTION_DRAMA_TIMING.S1_CLOSEUP_TIMEOUT_SEC;
      this.bubbleText = '咦…怎么半天不理我呀？';
      this.bubbleX = 380;
      this.bubbleY = 92;
    } else if (dramaId === 'offwork_banner') {
      this.phase = 'banner';
      this.s2BannerProgress = 0.05;
      this.s2SlapTimer = 0;
      this.s2SlapCount = 0;
      this.s2AutoDismissLeftSec = EMOTION_DRAMA_TIMING.S2_OFFWORK_AUTO_DISMISS_SEC;
      this.bubbleText = '到点啦！带我一起下班！';
      this.bubbleX = 380;
      this.bubbleY = 74;
      this.emitSound('bannerWhoosh');
      // 星星粒子分落于横幅左右两侧上方，避开中央红横幅文字区
      this.spawnParticles('star', 216, 152, 5, { speed: 70, upward: 68, gravity: 72, spread: 26 });
      this.spawnParticles('star', 544, 152, 5, { speed: 70, upward: 68, gravity: 72, spread: 26 });
    } else if (dramaId === 'night_lamp') {
      this.phase = 'night';
      this.lampOn = false;
      this.blanketProgress = 0.02;
      this.s2NightIntro = 0;
      this.s2NightLampTriggered = false;
      this.s2NightYawnTriggered = false;
      this.s2YawnTimer = 0;
      this.s2NextIdleYawnSec = EMOTION_DRAMA_TIMING.S2_NIGHT_IDLE_YAWN_SEC;
      this.bubbleText = '先给你铺上小毯子…';
      this.bubbleX = 390;
      this.bubbleY = 82;
    } else {
      // fish_sneak
      const useTeaser = options.startWithAwayTeaser ?? preview;
      if (useTeaser) {
        this.phase = 'away';
        this.s3AwayLeftSec = EMOTION_DRAMA_TIMING.S3_AWAY_TEASER_SEC;
        this.s3ExposeLeftSec = 0;
        this.fishBagScale = 0;
        this.bubbleText = '主人好像走开了…我先偷偷瞅一眼';
        this.bubbleX = 380;
        this.bubbleY = 86;
      } else {
        this.enterScene3Sneak();
      }
    }

    this.notifyChange();
    return true;
  }

  /** 用户真实敲键通知 */
  public onUserKey(keyLabel?: string): void {
    const nowMs = this.nowFn();
    this.lastInputAtMs = nowMs;

    // 若正在偷吃小鱼干 -> 0.1 秒立刻抓包！
    if (this.dramaId === 'fish_sneak' && this.phase === 'sneak') {
      this.triggerScene3Caught();
      return;
    }

    // 若正在下班拉横幅 -> 啪啪拍飞前 3~5 颗按键气泡！
    if (this.dramaId === 'offwork_banner' && this.phase === 'banner') {
      if (this.s2SlapCount < EMOTION_DRAMA_TIMING.S2_OFFWORK_MAX_SLAPS) {
        this.triggerOffworkKeySlap(keyLabel);
      }
      return;
    }

    // 统计连续活跃敲键时长（用于方案 1 贴屏大头杀）
    if (
      this.typingStreakStartMs === null ||
      nowMs - this.lastKeyAtMs > EMOTION_DRAMA_TIMING.S1_TYPING_GAP_RESET_MS
    ) {
      this.typingStreakStartMs = nowMs;
    }
    this.lastKeyAtMs = nowMs;

    // 评估基于敲键的自然触发（方案 2A 下班 / 方案 2B 深夜 / 方案 1 25 分钟大头杀）
    this.evaluateKeyDrivenNaturalTriggers(nowMs);
  }

  /** 用户真实鼠标移动或点击通知 */
  public onUserPointerActivity(): void {
    const nowMs = this.nowFn();
    this.lastInputAtMs = nowMs;

    if (this.dramaId === 'fish_sneak' && this.phase === 'sneak') {
      // 进入偷吃态的防误触宽限期内（≥1.6s）忽略全局鼠标微移，避免伴侣面板点试演被鼠标余动秒杀
      if (this.s3SneakGraceLeftSec > 0) {
        return;
      }
      this.triggerScene3Caught();
    }
  }

  /** 用户摸了猫（重置方案 1 未摸猫计时） */
  public onUserPettedCat(): void {
    const nowMs = this.nowFn();
    this.lastPettedAtMs = nowMs;
    this.typingStreakStartMs = nowMs;
    if (this.dramaId === 'screen_boop' && (this.phase === 'closeup' || this.phase === 'approach' || this.phase === 'alert')) {
      this.petScene1Cat();
    }
  }

  /**
   * 逻辑坐标系 (760×620) 下的交互点击处理
   * 返回 true 表示此次点击被小剧场消费，不再透传给默认摸猫。
   */
  public handleLogicalPointerDown(lx: number, ly: number): boolean {
    if (!this.isActive()) return false;

    if (this.dramaId === 'screen_boop') {
      if (this.phase === 'closeup' || this.phase === 'approach' || this.phase === 'alert') {
        const dx = lx - 380;
        const dy = ly - 315;
        if (dx * dx + dy * dy <= 180 * 180) {
          this.petScene1Cat();
          return true;
        }
        this.emitSound('boop');
        this.spawnRipple(EMOTION_PAW_RIPPLE_X, EMOTION_PAW_RIPPLE_Y);
        this.bubbleText = '点点我的小鼻头嘛~';
        this.notifyChange();
        return true;
      }
      return false;
    }

    if (this.dramaId === 'offwork_banner') {
      if (this.isPreview) {
        this.triggerOffworkKeySlap();
        return true;
      }
      // 桌面端：点击小猫自然收起横幅
      this.cancel();
      return true;
    }

    if (this.dramaId === 'night_lamp') {
      // 点击左侧台灯区域：切换暖灯开关；若关灯后在桌面端再点猫身可收起陪伴态
      if (lx < 205 && ly > 220 && ly < 480) {
        this.toggleNightLamp();
        return true;
      }
      if (!this.isPreview && !this.lampOn) {
        this.cancel();
        return true;
      }
      this.triggerNightYawn();
      return true;
    }

    if (this.dramaId === 'fish_sneak') {
      if (this.phase === 'away') {
        this.enterScene3Sneak();
        return true;
      }
      if (this.phase === 'sneak') {
        this.triggerScene3Caught();
        return true;
      }
      if (this.phase === 'caught' || this.phase === 'sweep' || this.phase === 'pretend') {
        this.triggerScene3Expose();
        return true;
      }
      if (this.isPreview && (this.phase === 'exposed' || this.phase === 'escaped')) {
        this.trigger('fish_sneak', { preview: true, startWithAwayTeaser: true, holdInPreview: this.holdInPreview });
        return true;
      }
      return false;
    }

    return false;
  }

  /** 方案 1：拍一下玻璃（试演页按钮用） */
  public patGlassOnce(): void {
    if (this.dramaId !== 'screen_boop' || this.phase !== 'closeup') return;
    this.emitSound('boop');
    this.spawnRipple(EMOTION_PAW_RIPPLE_X, EMOTION_PAW_RIPPLE_Y);
    this.bubbleText = '啵啵！快摸摸我的鼻头呀~';
    this.s1CloseupLeftSec = EMOTION_DRAMA_TIMING.S1_CLOSEUP_TIMEOUT_SEC;
    this.notifyChange();
  }

  /** 方案 1：摸鼻头害羞呼噜退回 */
  public petScene1Cat(): void {
    if (this.dramaId !== 'screen_boop') return;
    this.phase = 'purr';
    this.phaseElapsedSec = 0;
    this.s1TargetZoom = 0;
    this.s1CloseupLeftSec = 0;
    this.lastPettedAtMs = this.nowFn();
    this.typingStreakStartMs = this.lastPettedAtMs;
    this.bubbleText = '呼噜噜…算你识相嘛';
    this.bubbleX = 380;
    this.bubbleY = 92;
    this.emitSound('purr');
    this.spawnParticles('heart', 380, 270, 12, {
      speed: 75,
      upward: 115,
      gravity: 20,
      size: 12,
    });
    this.notifyChange();
  }

  /** 方案 2A：拍飞 3 枚互不重叠按键气泡 */
  public triggerOffworkKeySlap(extraKeyLabel?: string): void {
    if (this.dramaId !== 'offwork_banner') return;
    this.s2SlapTimer = 0.44;
    this.s2SlapCount += 1;
    this.s2AutoDismissLeftSec = Math.max(this.s2AutoDismissLeftSec, 6.0);
    const lines = ['明天再改！走啦！', '不准再敲啦！快关电脑！', '带我一起下班！！'];
    this.bubbleText = lines[this.s2SlapCount % lines.length];
    this.bubbleX = 380;
    this.bubbleY = 74;
    this.emitSound('slap');

    const basePool = ['⌘', 'Ctrl', '加班', '回车', '周报'];
    const pool = extraKeyLabel && !basePool.includes(extraKeyLabel)
      ? [extraKeyLabel, ...basePool]
      : [...basePool];
    const chosen = [
      pool[this.s2SlapCount % pool.length],
      pool[(this.s2SlapCount + 2) % pool.length],
      pool[(this.s2SlapCount + 4) % pool.length],
    ];
    const trajectories = [
      { x: 432, y: 378, angle: -0.92, speed: 225 },
      { x: 472, y: 356, angle: -0.52, speed: 205 },
      { x: 510, y: 382, angle: -0.22, speed: 240 },
    ];
    chosen.forEach((txt, idx) => {
      const tr = trajectories[idx];
      this.particles.push({
        kind: 'keybubble',
        x: tr.x,
        y: tr.y,
        vx: Math.cos(tr.angle) * tr.speed,
        vy: Math.sin(tr.angle) * tr.speed - 95,
        gravity: 260,
        alpha: 1,
        life: 1.15,
        maxLife: 1.15,
        r: 12,
        size: 13,
        rot: (idx - 1) * 0.22,
        vrot: (idx - 1) * 2.2,
        text: txt,
      });
    });
    this.notifyChange();
  }

  /** 方案 2B：开关小台灯 */
  public toggleNightLamp(): void {
    if (this.dramaId !== 'night_lamp') return;
    this.lampOn = !this.lampOn;
    this.emitSound('lampClick');
    this.bubbleText = this.lampOn ? '小暖灯亮回来啦，继续陪你~' : '关灯歇两分钟眼睛吧~';
    this.bubbleX = 390;
    this.bubbleY = 82;
    if (this.lampOn) {
      this.spawnParticles('star', 135, 340, 6, {
        speed: 55,
        upward: 65,
        gravity: 35,
        size: 7,
        color: '#FFE08A',
      });
    }
    this.notifyChange();
  }

  /** 方案 2B：轻打小哈欠 */
  public triggerNightYawn(): void {
    if (this.dramaId !== 'night_lamp') return;
    this.s2YawnTimer = 1.9;
    this.s2NextIdleYawnSec = EMOTION_DRAMA_TIMING.S2_NIGHT_IDLE_YAWN_SEC;
    const lines = [
      '忙完这页就睡好不好，我亮灯陪你呀',
      '哈啊…我还醒着呢，陪你写完',
      '盖好小毯子，别着凉呀',
    ];
    const idx = Math.floor(this.elapsedSec) % lines.length;
    this.bubbleText = lines[idx];
    this.bubbleX = 390;
    this.bubbleY = 82;
    this.emitSound('yawn');
    this.spawnParticles('zzz', 462, 206, 3, {
      speed: 22,
      upward: 44,
      gravity: -10,
      size: 17,
    });
    this.notifyChange();
  }

  /** 方案 3：进入鬼祟偷吃态 */
  public enterScene3Sneak(): void {
    this.dramaId = 'fish_sneak';
    this.phase = 'sneak';
    this.phaseElapsedSec = 0;
    this.s3AwayLeftSec = 0;
    this.s3ExposeLeftSec = 0;
    this.s3SneakGraceLeftSec = EMOTION_DRAMA_TIMING.S3_SNEAK_GRACE_SEC;
    this.s3CrunchCooldown = 1.3;
    this.bubbleText = '嘿嘿，主人不在偷吃一口小鱼干~';
    this.bubbleX = 380;
    this.bubbleY = 86;
    this.emitSound('crunch');
    this.spawnParticles('crumb', 402, 344, 7, {
      speed: 95,
      upward: 65,
      gravity: 240,
      size: 3.2,
      spread: 16,
    });
    this.notifyChange();
  }

  /** 方案 3：0.1 秒定格抓包！ */
  public triggerScene3Caught(): void {
    if (this.dramaId !== 'fish_sneak') {
      this.dramaId = 'fish_sneak';
    }
    this.phase = 'caught';
    this.phaseElapsedSec = 0;
    this.s3AwayLeftSec = 0;
    this.s3ExposeLeftSec = 0;
    this.bubbleText = '！！喵？！';
    this.bubbleX = 380;
    this.bubbleY = 80;
    this.emitSound('caught');
    this.spawnParticles('crumb', 430, 355, 8, {
      speed: 125,
      upward: 90,
      gravity: 260,
      size: 3.1,
      spread: 18,
    });
    this.notifyChange();
  }

  /** 方案 3：4 秒戳穿窗内点击猫头触发捂脸害羞彩蛋 */
  public triggerScene3Expose(): void {
    if (this.dramaId !== 'fish_sneak') return;
    this.phase = 'exposed';
    this.phaseElapsedSec = 0;
    this.s3ExposeLeftSec = 0;
    this.bubbleText = '呜呜分你一半行不行！';
    this.bubbleX = 380;
    this.bubbleY = 86;
    this.emitSound('shyGiggle');
    this.spawnParticles('fish', 380, 290, 6, { speed: 115, upward: 150, gravity: 240 });
    this.spawnParticles('star', 380, 260, 10, { speed: 95, upward: 120, gravity: 110 });
    this.notifyChange();
  }

  /** 每帧推进（dt 单位秒），同时驱动闲置自然触发检查（方案 3） */
  public step(dtSec: number): EmotionDramaSnapshot {
    const dt = Math.max(0, Math.min(0.1, Number.isFinite(dtSec) ? dtSec : 0));
    this.elapsedSec += dt;

    if (this.earTwitchTimer > 0) {
      this.earTwitchTimer = Math.max(0, this.earTwitchTimer - dt);
    }

    // 空闲态下检查方案 3（无键鼠闲置 ≥ 5 分钟）
    if (!this.isActive()) {
      this.evaluateIdleNaturalTrigger(this.nowFn());
      this.stepParticles(dt);
      return this.getSnapshot();
    }

    this.phaseElapsedSec += dt;

    if (this.dramaId === 'screen_boop') {
      this.stepScene1(dt);
    } else if (this.dramaId === 'offwork_banner') {
      this.stepScene2Offwork(dt);
    } else if (this.dramaId === 'night_lamp') {
      this.stepScene2Night(dt);
    } else if (this.dramaId === 'fish_sneak') {
      this.stepScene3(dt);
    }

    this.stepParticles(dt);
    return this.getSnapshot();
  }

  private evaluateKeyDrivenNaturalTriggers(nowMs: number): void {
    if (!this.canNaturalTrigger(nowMs)) return;
    const nowDate = this.dateNowFn();
    const todayKey = formatLocalDateKey(nowDate);
    const nightKey = formatNightSessionKey(nowDate);

    // 1. 优先检查方案 2A：下班前 5 分钟 ~ 准点后 10 分钟（每日最多自然触发 1 次）
    if (this.meta.lastOffworkDate !== todayKey) {
      const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
      const targetMins = this.settings.offworkEndHour * 60 + this.settings.offworkEndMin;
      const startMins = targetMins - EMOTION_DRAMA_TIMING.S2_OFFWORK_LEAD_MIN;
      const endMins = targetMins + EMOTION_DRAMA_TIMING.S2_OFFWORK_TRAIL_MIN;
      if (nowMins >= startMins && nowMins <= endMins) {
        this.trigger('offwork_banner', { preview: false });
        return;
      }
    }

    // 2. 检查方案 2B：深夜 22:00–04:00 仍在敲键（每晚最多自然触发 1 次）
    const h = nowDate.getHours();
    const isNightHour =
      h >= EMOTION_DRAMA_TIMING.S2_NIGHT_START_HOUR || h < EMOTION_DRAMA_TIMING.S2_NIGHT_END_HOUR;
    if (isNightHour && this.meta.lastNightDate !== nightKey) {
      this.trigger('night_lamp', { preview: false });
      return;
    }

    // 3. 检查方案 1：连续活跃敲键累计 ≥ 25 分钟且期间未摸猫
    if (
      this.typingStreakStartMs !== null &&
      nowMs - this.typingStreakStartMs >= EMOTION_DRAMA_TIMING.S1_TYPING_STREAK_MS &&
      this.lastPettedAtMs < this.typingStreakStartMs
    ) {
      this.trigger('screen_boop', { preview: false });
    }
  }

  private evaluateIdleNaturalTrigger(nowMs: number): void {
    if (!this.canNaturalTrigger(nowMs)) return;
    if (nowMs - this.lastInputAtMs >= EMOTION_DRAMA_TIMING.S3_IDLE_TRIGGER_MS) {
      this.trigger('fish_sneak', { preview: false, startWithAwayTeaser: false });
    }
  }

  private stepScene1(dt: number): void {
    this.s1Zoom += (this.s1TargetZoom - this.s1Zoom) * Math.min(1, dt * 6.5);

    if (this.phase === 'alert') {
      if (this.phaseElapsedSec >= EMOTION_DRAMA_TIMING.S1_ALERT_SEC) {
        this.phase = 'approach';
        this.phaseElapsedSec = 0;
        this.s1TargetZoom = 0.56;
        this.bubbleText = '哒哒哒…过来看看你在干嘛';
        this.notifyChange();
      }
    } else if (this.phase === 'approach') {
      if (this.phaseElapsedSec >= EMOTION_DRAMA_TIMING.S1_APPROACH_SEC) {
        this.phase = 'closeup';
        this.phaseElapsedSec = 0;
        this.s1TargetZoom = 1;
        this.s1PatCooldown = EMOTION_DRAMA_TIMING.S1_PAT_INTERVAL_SEC;
        this.s1SecondBoopDone = false;
        this.s1CloseupLeftSec = EMOTION_DRAMA_TIMING.S1_CLOSEUP_TIMEOUT_SEC;
        this.bubbleText = '喂，快摸摸我的头！';
        this.bubbleX = 380;
        this.bubbleY = 66;
        this.emitSound('boop');
        this.spawnRipple(EMOTION_PAW_RIPPLE_X, EMOTION_PAW_RIPPLE_Y);
        this.notifyChange();
      }
    } else if (this.phase === 'closeup') {
      if (!this.s1SecondBoopDone && this.phaseElapsedSec >= 0.36) {
        this.s1SecondBoopDone = true;
        this.emitSound('boop');
        this.spawnRipple(EMOTION_PAW_RIPPLE_X, EMOTION_PAW_RIPPLE_Y);
      }
      this.s1PatCooldown -= dt;
      if (this.s1PatCooldown <= 0) {
        this.s1PatCooldown = EMOTION_DRAMA_TIMING.S1_PAT_INTERVAL_SEC;
        this.spawnRipple(EMOTION_PAW_RIPPLE_X, EMOTION_PAW_RIPPLE_Y);
      }
      if (!this.holdInPreview) {
        this.s1CloseupLeftSec = Math.max(0, this.s1CloseupLeftSec - dt);
        if (this.s1CloseupLeftSec <= 0) {
          // 12 秒无互动委屈轻哼自动退回
          this.phase = 'sulk';
          this.phaseElapsedSec = 0;
          this.s1TargetZoom = 0;
          this.bubbleText = '哼…不理我算啦，我回去坐好';
          this.bubbleX = 380;
          this.bubbleY = 92;
          this.emitSound('sulk');
          this.notifyChange();
        }
      }
    } else if (this.phase === 'purr') {
      if (this.phaseElapsedSec >= EMOTION_DRAMA_TIMING.S1_PURR_SEC) {
        if (!this.holdInPreview) {
          this.cancel();
        }
      }
    } else if (this.phase === 'sulk') {
      if (this.phaseElapsedSec >= EMOTION_DRAMA_TIMING.S1_SULK_SEC) {
        this.cancel();
      }
    }
  }

  private stepScene2Offwork(dt: number): void {
    this.s2BannerProgress = Math.min(1, this.s2BannerProgress + dt * 4.5);
    if (this.s2SlapTimer > 0) {
      this.s2SlapTimer = Math.max(0, this.s2SlapTimer - dt);
    }
    if (!this.holdInPreview) {
      this.s2AutoDismissLeftSec = Math.max(0, this.s2AutoDismissLeftSec - dt);
      if (this.s2AutoDismissLeftSec <= 0) {
        this.cancel();
      }
    }
  }

  private stepScene2Night(dt: number): void {
    this.s2NightIntro = Math.min(1.5, this.s2NightIntro + dt);
    this.blanketProgress = Math.min(1, this.s2NightIntro / 0.58);

    if (!this.s2NightLampTriggered && this.s2NightIntro >= EMOTION_DRAMA_TIMING.S2_NIGHT_LAMP_DELAY_SEC) {
      this.s2NightLampTriggered = true;
      this.lampOn = true;
      this.emitSound('lampClick');
      this.bubbleText = '啪嗒！亮着小暖灯陪你呀';
      this.spawnParticles('star', 135, 340, 6, {
        speed: 55,
        upward: 65,
        gravity: 35,
        size: 7,
        color: '#FFE08A',
      });
      this.notifyChange();
    }

    if (!this.s2NightYawnTriggered && this.s2NightIntro >= EMOTION_DRAMA_TIMING.S2_NIGHT_YAWN_DELAY_SEC) {
      this.s2NightYawnTriggered = true;
      this.s2YawnTimer = 1.9;
      this.bubbleText = '忙完这页就睡好不好，我亮灯陪你呀';
      this.emitSound('yawn');
      this.spawnParticles('zzz', 462, 206, 3, {
        speed: 24,
        upward: 46,
        gravity: -8,
        size: 17,
      });
      this.notifyChange();
    }

    if (this.s2YawnTimer > 0) {
      this.s2YawnTimer = Math.max(0, this.s2YawnTimer - dt);
    } else if (this.s2NightYawnTriggered) {
      this.s2NextIdleYawnSec -= dt;
      if (this.s2NextIdleYawnSec <= 0) {
        this.triggerNightYawn();
      }
    }

    // 方案 2B 非预览态自动退场兜底：离开 22:00–04:00 时段或连续 30 分钟无交互平滑收起
    if (!this.isPreview && !this.holdInPreview) {
      const nowMs = this.nowFn();
      const h = this.dateNowFn().getHours();
      const stillNightHour =
        h >= EMOTION_DRAMA_TIMING.S2_NIGHT_START_HOUR ||
        h < EMOTION_DRAMA_TIMING.S2_NIGHT_END_HOUR;
      const idleTooLong = nowMs - this.lastInputAtMs >= EMOTION_DRAMA_TIMING.S2_NIGHT_IDLE_DISMISS_MS;
      if (!stillNightHour || idleTooLong) {
        this.cancel();
      }
    }
  }

  private stepScene3(dt: number): void {
    if (this.phase === 'away') {
      this.s3AwayLeftSec = Math.max(0, this.s3AwayLeftSec - dt);
      if (this.s3AwayLeftSec <= 0) {
        this.enterScene3Sneak();
      }
    }

    const targetBag = this.phase === 'sneak' ? 1 : 0;
    const bagSpeed = this.phase === 'caught' || this.phase === 'sweep' ? 16 : 6;
    this.fishBagScale += (targetBag - this.fishBagScale) * Math.min(1, dt * bagSpeed);

    if (this.phase === 'sneak') {
      if (this.s3SneakGraceLeftSec > 0) {
        this.s3SneakGraceLeftSec = Math.max(0, this.s3SneakGraceLeftSec - dt);
      }
      this.s3CrunchCooldown -= dt;
      if (this.s3CrunchCooldown <= 0) {
        this.s3CrunchCooldown = 1.3;
        this.spawnParticles('crumb', 402, 344, 4, {
          speed: 80,
          upward: 55,
          gravity: 220,
          size: 3.0,
          spread: 14,
        });
      }
    } else if (this.phase === 'caught') {
      if (this.phaseElapsedSec >= EMOTION_DRAMA_TIMING.S3_CAUGHT_FREEZE_SEC) {
        this.phase = 'sweep';
        this.phaseElapsedSec = 0;
        this.bubbleText = '快藏起来快扫干净！！';
        this.emitSound('sweep');
        this.spawnParticles('crumb', 410, 390, 10, {
          angle: -0.4,
          speed: 170,
          upward: 80,
          gravity: 280,
          size: 2.8,
          spread: 36,
        });
        this.notifyChange();
      }
    } else if (this.phase === 'sweep') {
      if (this.phaseElapsedSec >= EMOTION_DRAMA_TIMING.S3_SWEEP_SEC) {
        this.phase = 'pretend';
        this.phaseElapsedSec = 0;
        this.s3ExposeLeftSec = EMOTION_DRAMA_TIMING.S3_EXPOSE_WINDOW_SEC;
        this.bubbleText = '我没偷吃！我在帮你写周报！';
        this.bubbleX = 380;
        this.bubbleY = 86;
        this.emitSound('keyClick');
        this.notifyChange();
      }
    } else if (this.phase === 'pretend') {
      if (Math.random() < dt * 16) {
        this.pressedKey = Math.floor(Math.random() * 26);
      }
      this.s3ExposeLeftSec = Math.max(0, this.s3ExposeLeftSec - dt);
      if (this.s3ExposeLeftSec <= 0) {
        this.phase = 'escaped';
        this.phaseElapsedSec = 0;
        this.pressedKey = -1;
        this.bubbleText = '呼，没被发现！下次小心点';
        this.notifyChange();
      }
    } else if (this.phase === 'exposed') {
      this.pressedKey = -1;
      if (!this.holdInPreview && this.phaseElapsedSec >= EMOTION_DRAMA_TIMING.S3_EXPOSED_CELEBRATE_SEC) {
        this.cancel();
      }
    } else if (this.phase === 'escaped') {
      this.pressedKey = -1;
      if (!this.holdInPreview && this.phaseElapsedSec >= EMOTION_DRAMA_TIMING.S3_ESCAPED_RELIEF_SEC) {
        this.cancel();
      }
    }
  }

  private stepParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ripple') {
        p.r += (p.vr || 100) * dt;
        p.alpha = p.life / p.maxLife;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.rot += p.vrot * dt;
        p.alpha = Math.min(1, p.life / (p.maxLife * 0.45));
      }
    }
  }

  public spawnRipple(x: number, y: number): void {
    this.particles.push({
      kind: 'ripple',
      x,
      y,
      vx: 0,
      vy: 0,
      gravity: 0,
      alpha: 0.9,
      life: 0.65,
      maxLife: 0.65,
      r: 10,
      vr: 106,
      size: 10,
      rot: 0,
      vrot: 0,
    });
  }

  public spawnParticles(
    kind: EmotionParticleKind,
    x: number,
    y: number,
    count: number,
    opts?: {
      angle?: number;
      angleSpread?: number;
      speed?: number;
      spread?: number;
      upward?: number;
      gravity?: number;
      life?: number;
      r?: number;
      size?: number;
      color?: string;
      text?: string;
    },
  ): void {
    for (let i = 0; i < count; i++) {
      const ang =
        opts?.angle !== undefined
          ? opts.angle + (Math.random() - 0.5) * (opts.angleSpread ?? 0.9)
          : Math.random() * Math.PI * 2;
      const spd = opts?.speed
        ? opts.speed * (0.7 + Math.random() * 0.6)
        : 40 + Math.random() * 85;
      const life = opts?.life ?? 0.9 + Math.random() * 0.55;
      this.particles.push({
        kind,
        x: x + (Math.random() - 0.5) * (opts?.spread ?? 24),
        y: y + (Math.random() - 0.5) * (opts?.spread ?? 16),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (opts?.upward ?? 40),
        gravity: opts?.gravity ?? 120,
        alpha: 1,
        life,
        maxLife: life,
        r: opts?.r ?? 8,
        size: opts?.size ?? 9 + Math.random() * 5,
        rot: (Math.random() - 0.5) * 0.5,
        vrot: (Math.random() - 0.5) * 3.6,
        color: opts?.color,
        text: opts?.text,
      });
    }
  }

  private emitSound(kind: EmotionDramaSoundKind): void {
    this.onSoundCue?.(kind);
  }

  private notifyChange(): void {
    this.onStateChange?.(this.getSnapshot());
  }
}
