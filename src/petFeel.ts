/**
 * Wave 1-B · Tactile & Micro-Physics Feel Module (`src/petFeel.ts`)
 *
 * Pure-function + lightweight state-machine primitives for:
 * 1. Second-order damped spring squash & stretch (`PetSquashSpring`)
 * 2. Gentle bounded pointer gaze tracking with zero idle RAF spin (`GentleGazeController`)
 * 3. Safe macOS Force Touch trackpad purr haptic bridge (`triggerCatHaptic`, `getHapticCapabilities`)
 */

import { invoke } from '@tauri-apps/api/core';

export type CatHapticPattern = 'purr_short' | 'purr_long' | 'boop';

export interface HapticCapabilities {
  supported: boolean;
  enabled: boolean;
}

export type PetSpringImpulseKind = 'pet' | 'chin' | 'boop' | 'feed';

export interface PetSpringConfig {
  stiffness: number;
  damping: number;
  maxDeform: number;
  maxOffsetY: number;
  settleEpsPos: number;
  settleEpsVel: number;
}

export interface PetSpringOutput {
  scaleX: number;
  scaleY: number;
  offsetY: number;
  value: number;
  velocity: number;
  settled: boolean;
}

export interface PetFeelPreferences {
  reducedMotion?: boolean;
  quietMode?: boolean;
}

export interface GentleGazeInput {
  pointerX: number;
  pointerY: number;
  headX: number;
  headY: number;
  radius?: number;
  farRadius?: number;
  maxOffsetX?: number;
  maxOffsetY?: number;
  enabled: boolean;
  sleeping: boolean;
  dozing: boolean;
  reducedMotion: boolean;
  pointerActive: boolean;
  quietMode?: boolean;
}

export interface GentleGazeTarget {
  x: number;
  y: number;
  active: boolean;
}

export interface GentleGazeState {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  settled: boolean;
}

export const DEFAULT_PET_SPRING_CONFIG: PetSpringConfig = {
  stiffness: 240,
  damping: 16.5,
  maxDeform: 0.16,
  maxOffsetY: 8.5,
  settleEpsPos: 0.0006,
  settleEpsVel: 0.0025,
};

export const PET_SPRING_IMPULSES: Record<
  PetSpringImpulseKind,
  { velocity: number; directPush: number }
> = {
  pet: { velocity: 1.55, directPush: 0.052 },
  chin: { velocity: -1.1, directPush: -0.032 },
  boop: { velocity: 2.0, directPush: 0.062 },
  feed: { velocity: 1.2, directPush: 0.038 },
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Pure second-order damped harmonic oscillator step (semi-implicit Euler with sub-stepping
 * for unconditional framerate independence).
 */
export function stepDampedSpring(
  value: number,
  velocity: number,
  dtSec: number,
  config: PetSpringConfig = DEFAULT_PET_SPRING_CONFIG,
): { value: number; velocity: number; settled: boolean } {
  const safeDt = clamp(dtSec, 0, 0.05);
  if (safeDt <= 0) {
    const settled =
      Math.abs(value) <= config.settleEpsPos && Math.abs(velocity) <= config.settleEpsVel;
    return settled
      ? { value: 0, velocity: 0, settled: true }
      : { value, velocity, settled: false };
  }

  const maxStep = 1 / 120;
  const steps = Math.max(1, Math.ceil(safeDt / maxStep));
  const h = safeDt / steps;
  let x = Number.isFinite(value) ? value : 0;
  let v = Number.isFinite(velocity) ? velocity : 0;

  for (let i = 0; i < steps; i++) {
    const acc = -config.stiffness * x - config.damping * v;
    v += acc * h;
    x += v * h;
  }

  // Hard safety clamp so extreme dt spikes never distort the cat.
  x = clamp(x, -config.maxDeform * 1.4, config.maxDeform * 1.4);
  v = clamp(v, -6.5, 6.5);

  if (Math.abs(x) <= config.settleEpsPos && Math.abs(v) <= config.settleEpsVel) {
    return { value: 0, velocity: 0, settled: true };
  }
  return { value: x, velocity: v, settled: false };
}

/**
 * Maps spring displacement `value` into volume-preserving squash & stretch transform values.
 */
export function springValueToTransform(
  value: number,
  velocity: number,
  settled: boolean,
  config: PetSpringConfig = DEFAULT_PET_SPRING_CONFIG,
): PetSpringOutput {
  if (settled || Math.abs(value) <= 1e-6) {
    return { scaleX: 1, scaleY: 1, offsetY: 0, value: 0, velocity: 0, settled: true };
  }
  const v = clamp(value, -config.maxDeform, config.maxDeform);
  const scaleX = clamp(1 + v, 1 - config.maxDeform, 1 + config.maxDeform);
  const scaleY = clamp(1 / (1 + v * 0.92), 1 - config.maxDeform, 1 + config.maxDeform);
  const offsetY = v * config.maxOffsetY;
  return { scaleX, scaleY, offsetY, value: v, velocity, settled: false };
}

export class PetSquashSpring {
  private value = 0;
  private velocity = 0;
  private settled = true;
  private reducedMotion = false;
  private quietMode = false;
  private readonly config: PetSpringConfig;

  constructor(config: Partial<PetSpringConfig> = {}) {
    this.config = { ...DEFAULT_PET_SPRING_CONFIG, ...config };
  }

  public setPreferences(prefs: PetFeelPreferences): void {
    if (typeof prefs.reducedMotion === 'boolean') {
      this.reducedMotion = prefs.reducedMotion;
      if (this.reducedMotion) {
        this.reset();
      }
    }
    if (typeof prefs.quietMode === 'boolean') {
      this.quietMode = prefs.quietMode;
    }
  }

  public isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  public isQuietMode(): boolean {
    return this.quietMode;
  }

  public isSettled(): boolean {
    return this.reducedMotion || this.settled;
  }

  public reset(): void {
    this.value = 0;
    this.velocity = 0;
    this.settled = true;
  }

  public kick(kind: PetSpringImpulseKind, intensity = 1): void {
    if (this.reducedMotion) {
      this.reset();
      return;
    }
    const spec = PET_SPRING_IMPULSES[kind];
    if (!spec) return;
    const scale = clamp(intensity, 0.1, 1.5) * (this.quietMode ? 0.42 : 1.0);
    this.value = clamp(
      this.value + spec.directPush * scale,
      -this.config.maxDeform,
      this.config.maxDeform,
    );
    this.velocity = clamp(this.velocity + spec.velocity * scale, -4.2, 4.2);
    this.settled = false;
  }

  public step(dtSec: number): PetSpringOutput {
    if (this.reducedMotion) {
      this.reset();
      return springValueToTransform(0, 0, true, this.config);
    }
    if (this.settled) {
      return springValueToTransform(0, 0, true, this.config);
    }
    const next = stepDampedSpring(this.value, this.velocity, dtSec, this.config);
    this.value = next.value;
    this.velocity = next.velocity;
    this.settled = next.settled;
    return springValueToTransform(this.value, this.velocity, this.settled, this.config);
  }

  public sample(): PetSpringOutput {
    if (this.reducedMotion || this.settled) {
      return springValueToTransform(0, 0, true, this.config);
    }
    return springValueToTransform(this.value, this.velocity, false, this.config);
  }
}

export function createPetSquashSpring(config?: Partial<PetSpringConfig>): PetSquashSpring {
  return new PetSquashSpring(config);
}

/**
 * Pure calculation for gentle bounded pupil gaze target based on pointer coordinates
 * relative to the cat head. Smoothly decays back to `(0, 0)` when sleeping, dozing,
 * reduced motion is enabled, or pointer moves far away.
 */
export function computeGentleGazeTarget(input: GentleGazeInput): GentleGazeTarget {
  if (
    !input.enabled ||
    input.sleeping ||
    input.dozing ||
    input.reducedMotion ||
    !input.pointerActive
  ) {
    return { x: 0, y: 0, active: false };
  }

  const radius = Math.max(1e-3, input.radius ?? 220);
  const farRadius = Math.max(radius * 1.4, input.farRadius ?? 620);
  const maxOffsetX = Math.max(0, input.maxOffsetX ?? 0.42);
  const maxOffsetY = Math.max(0, input.maxOffsetY ?? 0.32);

  const dx = input.pointerX - input.headX;
  const dy = input.pointerY - input.headY;
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < 1e-4) {
    return { x: 0, y: 0, active: true };
  }

  // Smooth falloff to center when the cursor moves far away from the cat.
  const falloffStart = radius * 1.35;
  const falloff =
    dist <= falloffStart ? 1 : dist >= farRadius ? 0 : 1 - smoothstep(falloffStart, farRadius, dist);
  if (falloff <= 1e-4) {
    return { x: 0, y: 0, active: false };
  }

  const quietGain = input.quietMode ? 0.55 : 1.0;
  const mag = Math.tanh(dist / radius) * falloff * quietGain;
  const ux = dx / dist;
  const uy = dy / dist;

  return {
    x: clamp(ux * mag * maxOffsetX, -maxOffsetX, maxOffsetX),
    y: clamp(uy * mag * maxOffsetY, -maxOffsetY, maxOffsetY),
    active: true,
  };
}

export class GentleGazeController {
  private x = 0;
  private y = 0;
  private targetX = 0;
  private targetY = 0;
  private settled = true;
  private reducedMotion = false;
  private readonly lerpRate: number;
  private readonly settleEps: number;

  constructor(opts: { lerpRate?: number; settleEps?: number } = {}) {
    this.lerpRate = Math.max(1, opts.lerpRate ?? 10.5);
    this.settleEps = Math.max(1e-5, opts.settleEps ?? 0.001);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = Boolean(reduced);
    if (this.reducedMotion) {
      this.reset();
    }
  }

  public reset(): void {
    this.x = 0;
    this.y = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.settled = true;
  }

  public updateTarget(input: GentleGazeInput): GentleGazeTarget {
    const next = computeGentleGazeTarget({
      ...input,
      reducedMotion: this.reducedMotion || input.reducedMotion,
    });
    if (this.reducedMotion || input.reducedMotion) {
      this.reset();
      return { x: 0, y: 0, active: false };
    }
    this.targetX = next.x;
    this.targetY = next.y;
    if (
      Math.abs(this.targetX - this.x) > this.settleEps ||
      Math.abs(this.targetY - this.y) > this.settleEps
    ) {
      this.settled = false;
    }
    return next;
  }

  public step(dtSec: number): GentleGazeState {
    if (this.reducedMotion) {
      this.reset();
      return this.snapshot();
    }
    if (this.settled) {
      return this.snapshot();
    }
    const safeDt = clamp(dtSec, 0, 0.05);
    const alpha = safeDt > 0 ? 1 - Math.exp(-this.lerpRate * safeDt) : 0;
    this.x += (this.targetX - this.x) * alpha;
    this.y += (this.targetY - this.y) * alpha;

    if (
      Math.abs(this.targetX - this.x) <= this.settleEps &&
      Math.abs(this.targetY - this.y) <= this.settleEps
    ) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.settled = true;
    }
    return this.snapshot();
  }

  public isSettled(): boolean {
    return this.reducedMotion || this.settled;
  }

  public needsFrame(): boolean {
    return !this.isSettled();
  }

  public snapshot(): GentleGazeState {
    return {
      x: this.x,
      y: this.y,
      targetX: this.targetX,
      targetY: this.targetY,
      settled: this.settled,
    };
  }
}

export function createGentleGazeController(opts?: {
  lerpRate?: number;
  settleEps?: number;
}): GentleGazeController {
  return new GentleGazeController(opts);
}

// ---- Haptic Runtime Policy & Safe Tauri IPC Bridge ----

export interface HapticGuardInput {
  enabled: boolean;
  supported: boolean;
  quietMode: boolean;
  isUserInteraction: boolean;
  isTestPreview?: boolean;
}

/**
 * Product guardrail:
 * - Only active user interactions with the cat may trigger haptics (never typing or timers).
 * - Works even when sound is muted (haptics are silent).
 * - Controlled strictly by `hapticPurrEnabled` and restrained by "安静养猫" (`quietMode`).
 */
export function shouldTriggerPetHaptic(input: HapticGuardInput): boolean {
  if (!input.isUserInteraction) return false;
  if (!input.supported || !input.enabled) return false;
  if (input.quietMode && !input.isTestPreview) return false;
  return true;
}

/**
 * Settings UI conditional visibility: shown ONLY on platforms supporting Force Touch haptics (macOS).
 */
export function resolveHapticSettingVisibility(
  capabilities: HapticCapabilities | null | undefined,
): boolean {
  return Boolean(capabilities?.supported);
}

let cachedReducedMotionMql: MediaQueryList | null | undefined = undefined;

function getReducedMotionMediaQuery(): MediaQueryList | null {
  if (cachedReducedMotionMql !== undefined) return cachedReducedMotionMql;
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      cachedReducedMotionMql = window.matchMedia('(prefers-reduced-motion: reduce)');
      return cachedReducedMotionMql;
    }
  } catch {
    // Ignore non-DOM or restricted environments.
  }
  cachedReducedMotionMql = null;
  return null;
}

export function detectPrefersReducedMotion(): boolean {
  try {
    return getReducedMotionMediaQuery()?.matches === true;
  } catch {
    return false;
  }
}

export function subscribePrefersReducedMotion(
  listener: (reduced: boolean) => void,
): () => void {
  const mql = getReducedMotionMediaQuery();
  if (!mql) return () => {};
  const handler = (ev: MediaQueryListEvent) => {
    listener(Boolean(ev.matches));
  };
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }
  if (typeof mql.addListener === 'function') {
    mql.addListener(handler);
    return () => mql.removeListener(handler);
  }
  return () => {};
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function isMacUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac/i.test(navigator.platform || navigator.userAgent || '');
}

const CLIENT_HAPTIC_MIN_GAP_MS: Record<CatHapticPattern, number> = {
  purr_short: 340,
  purr_long: 600,
  boop: 140,
};

const hapticRuntime = {
  enabled: true,
  supported: isMacUserAgent(),
  quietMode: false,
  lastTriggeredAt: {
    purr_short: -10000,
    purr_long: -10000,
    boop: -10000,
  } as Record<CatHapticPattern, number>,
};

export function setPetHapticRuntimeConfig(patch: {
  enabled?: boolean;
  supported?: boolean;
  quietMode?: boolean;
}): void {
  if (typeof patch.enabled === 'boolean') hapticRuntime.enabled = patch.enabled;
  if (typeof patch.supported === 'boolean') hapticRuntime.supported = patch.supported;
  if (typeof patch.quietMode === 'boolean') hapticRuntime.quietMode = patch.quietMode;
}

export function getPetHapticRuntimeConfig(): {
  enabled: boolean;
  supported: boolean;
  quietMode: boolean;
} {
  return {
    enabled: hapticRuntime.enabled,
    supported: hapticRuntime.supported,
    quietMode: hapticRuntime.quietMode,
  };
}

export async function getHapticCapabilities(): Promise<HapticCapabilities> {
  if (isTauriRuntime()) {
    try {
      const caps = await invoke<HapticCapabilities>('get_haptic_capabilities');
      if (caps && typeof caps.supported === 'boolean' && typeof caps.enabled === 'boolean') {
        hapticRuntime.supported = caps.supported;
        hapticRuntime.enabled = caps.enabled;
        return caps;
      }
    } catch {
      // Graceful fallback when host command is unavailable.
    }
    hapticRuntime.supported = false;
    return { supported: false, enabled: false };
  }

  // Local browser preview (`?mockTauri=1` on macOS or explicit `?haptics=1` preview override).
  try {
    if (typeof window !== 'undefined') {
      const qp = new URLSearchParams(window.location.search);
      const hapticsParam = qp.get('haptics');
      if (hapticsParam === '0') {
        return { supported: false, enabled: false };
      }
      if (hapticsParam === '1' || (qp.get('mockTauri') === '1' && isMacUserAgent())) {
        return { supported: true, enabled: hapticRuntime.enabled };
      }
    }
  } catch {
    // Ignore URL errors in non-DOM test environments.
  }
  return { supported: false, enabled: false };
}

export async function triggerCatHaptic(
  pattern: CatHapticPattern,
  opts: { isUserInteraction?: boolean; isTestPreview?: boolean } = {},
): Promise<boolean> {
  const allowed = shouldTriggerPetHaptic({
    enabled: hapticRuntime.enabled,
    supported: hapticRuntime.supported,
    quietMode: hapticRuntime.quietMode,
    isUserInteraction: opts.isUserInteraction !== false,
    isTestPreview: opts.isTestPreview === true,
  });
  if (!allowed) return false;

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const minGap = CLIENT_HAPTIC_MIN_GAP_MS[pattern] ?? 200;
  if (!opts.isTestPreview && now - hapticRuntime.lastTriggeredAt[pattern] < minGap) {
    return false;
  }
  hapticRuntime.lastTriggeredAt[pattern] = now;

  if (!isTauriRuntime()) {
    return false;
  }
  try {
    const result = await invoke<boolean>('trigger_cat_haptic', { pattern });
    return Boolean(result);
  } catch {
    return false;
  }
}
