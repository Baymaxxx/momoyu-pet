/**
 * 《合成大摸鱼》轻量 2D 刚体圆形物理引擎（严格零 DOM 依赖）
 * - 子步积分 + 多轮冲量与位置约束迭代，保证 60fps 稳定堆叠无抖动
 * - 支持碰撞挤压回弹（squash & stretch）与顶部红线宽限溢出检测
 */
import { DEFAULT_BOARD, getTierSpec, MAX_TIER_LEVEL } from './tiers.ts';
import type { BoardDimensions, PhysicsBody } from './types.ts';

export interface MergePair {
  readonly a: PhysicsBody;
  readonly b: PhysicsBody;
  readonly nextTier: number;
  readonly midX: number;
  readonly midY: number;
}

export interface PhysicsStepResult {
  readonly merges: MergePair[];
  readonly maxDangerRatio: number;
  readonly overflowed: boolean;
  readonly wallImpactSpeed: number;
}

export interface PhysicsConfig {
  readonly gravity: number;
  readonly restitution: number;
  readonly wallRestitution: number;
  readonly floorFriction: number;
  readonly linearDamping: number;
  readonly angularDamping: number;
  readonly subSteps: number;
  readonly solverIterations: number;
  readonly dangerDuration: number;
  readonly spawnGraceSeconds: number;
}

export const DEFAULT_PHYSICS_CONFIG: PhysicsConfig = {
  gravity: 1360,
  restitution: 0.16,
  wallRestitution: 0.22,
  floorFriction: 0.9,
  linearDamping: 0.996,
  angularDamping: 0.94,
  subSteps: 3,
  solverIterations: 6,
  dangerDuration: 1.9,
  spawnGraceSeconds: 1.15,
};

export function createPhysicsBody(
  id: number,
  tier: number,
  x: number,
  y: number,
  options?: { vx?: number; vy?: number; spawnGrace?: number; popSquash?: boolean },
): PhysicsBody {
  const spec = getTierSpec(tier);
  const pop = options?.popSquash ?? false;
  return {
    id,
    tier: spec.level,
    x,
    y,
    vx: options?.vx ?? 0,
    vy: options?.vy ?? 0,
    radius: spec.radius,
    mass: spec.mass,
    angle: 0,
    angularVelocity: 0,
    scaleX: pop ? 1.24 : 1.0,
    scaleY: pop ? 0.78 : 1.0,
    scaleVelX: 0,
    scaleVelY: 0,
    age: 0,
    spawnGrace: options?.spawnGrace ?? DEFAULT_PHYSICS_CONFIG.spawnGraceSeconds,
    dangerTime: 0,
    mergedFlag: false,
    flashTimer: pop ? 0.26 : 0,
  };
}

/** 触发一次柔和的挤压形变冲量（squash & stretch） */
export function applySquashImpulse(body: PhysicsBody, strength: number): void {
  const clamped = Math.max(0.04, Math.min(0.28, strength));
  body.scaleX = Math.min(1.3, body.scaleX + clamped);
  body.scaleY = Math.max(0.72, body.scaleY - clamped * 0.9);
}

/** 更新弹性形变弹簧（每帧回弹至 1.0） */
function updateSquashSpring(body: PhysicsBody, dt: number): void {
  const stiffness = 210;
  const damping = 16;

  const ax = (1 - body.scaleX) * stiffness - body.scaleVelX * damping;
  const ay = (1 - body.scaleY) * stiffness - body.scaleVelY * damping;
  body.scaleVelX += ax * dt;
  body.scaleVelY += ay * dt;
  body.scaleX = Math.max(0.7, Math.min(1.34, body.scaleX + body.scaleVelX * dt));
  body.scaleY = Math.max(0.7, Math.min(1.34, body.scaleY + body.scaleVelY * dt));

  if (body.flashTimer > 0) {
    body.flashTimer = Math.max(0, body.flashTimer - dt);
  }
}

/** 单帧物理推进（dt 单位为秒，自动限幅防止后台切回穿模） */
export function stepPhysicsWorld(
  bodies: PhysicsBody[],
  rawDt: number,
  board: BoardDimensions = DEFAULT_BOARD,
  config: PhysicsConfig = DEFAULT_PHYSICS_CONFIG,
): PhysicsStepResult {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const subDt = dt / config.subSteps;
  const merges: MergePair[] = [];
  let wallImpactSpeed = 0;

  for (let s = 0; s < config.subSteps; s++) {
    // 1. 重力积分与位置推进
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.mergedFlag) continue;
      b.age += subDt;
      if (b.spawnGrace > 0) {
        b.spawnGrace = Math.max(0, b.spawnGrace - subDt);
      }

      b.vy += config.gravity * subDt;
      b.vx *= config.linearDamping;
      b.vy *= config.linearDamping;

      // 速度上限保护，杜绝高速穿透
      const maxSpeed = 1280;
      const speedSq = b.vx * b.vx + b.vy * b.vy;
      if (speedSq > maxSpeed * maxSpeed) {
        const inv = maxSpeed / Math.sqrt(speedSq);
        b.vx *= inv;
        b.vy *= inv;
      }

      b.x += b.vx * subDt;
      b.y += b.vy * subDt;
      b.angle += b.angularVelocity * subDt;
      b.angularVelocity *= config.angularDamping;
    }

    // 2. 多轮约束求解：边界 + 圆与圆碰撞
    for (let iter = 0; iter < config.solverIterations; iter++) {
      // 2a. 墙壁与地板约束
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.mergedFlag) continue;

        const minX = board.wallLeft + b.radius;
        const maxX = board.wallRight - b.radius;
        const maxY = board.floorY - b.radius;

        if (b.x < minX) {
          b.x = minX;
          if (b.vx < 0) {
            const impact = Math.abs(b.vx);
            if (impact > wallImpactSpeed) wallImpactSpeed = impact;
            if (iter === 0 && impact > 140) applySquashImpulse(b, impact / 1800);
            b.vx = -b.vx * config.wallRestitution;
          }
        } else if (b.x > maxX) {
          b.x = maxX;
          if (b.vx > 0) {
            const impact = Math.abs(b.vx);
            if (impact > wallImpactSpeed) wallImpactSpeed = impact;
            if (iter === 0 && impact > 140) applySquashImpulse(b, impact / 1800);
            b.vx = -b.vx * config.wallRestitution;
          }
        }

        if (b.y > maxY) {
          b.y = maxY;
          if (b.vy > 0) {
            const impact = Math.abs(b.vy);
            if (impact > wallImpactSpeed) wallImpactSpeed = impact;
            if (iter === 0 && impact > 130) {
              applySquashImpulse(b, impact / 1550);
            }
            b.vy = -b.vy * config.restitution;
            if (Math.abs(b.vy) < 28) b.vy = 0;
            b.vx *= config.floorFriction;
            b.angularVelocity = b.vx / Math.max(12, b.radius);
          }
        }
      }

      // 2b. 圆与圆碰撞检测与冲量求解
      const count = bodies.length;
      for (let i = 0; i < count; i++) {
        const a = bodies[i];
        if (a.mergedFlag) continue;

        for (let j = i + 1; j < count; j++) {
          const b = bodies[j];
          if (b.mergedFlag) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dy * dy;

          if (distSq >= minDist * minDist) continue;

          // 同阶触发合成（8 阶为最高阶，不再合成）
          if (a.tier === b.tier && a.tier < MAX_TIER_LEVEL) {
            a.mergedFlag = true;
            b.mergedFlag = true;
            merges.push({
              a,
              b,
              nextTier: a.tier + 1,
              midX: (a.x + b.x) * 0.5,
              midY: (a.y + b.y) * 0.5,
            });
            break;
          }

          const dist = Math.sqrt(distSq) || 0.0001;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;

          // 位置修正（按质量倒数分配）
          const invMassA = 1 / a.mass;
          const invMassB = 1 / b.mass;
          const invMassSum = invMassA + invMassB;
          const correction = (overlap / invMassSum) * 0.82;

          a.x -= nx * correction * invMassA;
          a.y -= ny * correction * invMassA;
          b.x += nx * correction * invMassB;
          b.y += ny * correction * invMassB;

          // 相对速度冲量
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const jImpulse = (-(1 + config.restitution) * velAlongNormal) / invMassSum;
            const ix = jImpulse * nx;
            const iy = jImpulse * ny;

            a.vx -= ix * invMassA;
            a.vy -= iy * invMassA;
            b.vx += ix * invMassB;
            b.vy += iy * invMassB;

            // 切向轻摩擦与滚动角速度
            const tx = -ny;
            const ty = nx;
            const vt = rvx * tx + rvy * ty;
            const frictionImpulse = (-vt * 0.14) / invMassSum;
            a.vx -= frictionImpulse * tx * invMassA;
            a.vy -= frictionImpulse * ty * invMassA;
            b.vx += frictionImpulse * tx * invMassB;
            b.vy += frictionImpulse * ty * invMassB;

            a.angularVelocity += (vt * 0.004) / Math.max(18, a.radius);
            b.angularVelocity -= (vt * 0.004) / Math.max(18, b.radius);

            if (iter === 0 && Math.abs(velAlongNormal) > 150) {
              const squash = Math.abs(velAlongNormal) / 2100;
              applySquashImpulse(a, squash);
              applySquashImpulse(b, squash);
            }
          }
        }
      }
    }
  }

  // 3. 挤压形变回弹 + 顶部红线宽限倒计时检查
  let maxDangerRatio = 0;
  let overflowed = false;

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.mergedFlag) continue;

    updateSquashSpring(b, dt);

    // 微小抖动休眠阈值，防止静止堆叠时无限颤动
    if (Math.abs(b.vx) < 3.5 && Math.abs(b.vy) < 3.5 && b.y >= board.floorY - b.radius - 2) {
      b.vx *= 0.7;
      b.vy *= 0.7;
    }

    const topEdge = b.y - b.radius;
    if (b.spawnGrace <= 0 && topEdge < board.dangerLineY) {
      b.dangerTime += dt;
      const ratio = Math.min(1, b.dangerTime / config.dangerDuration);
      if (ratio > maxDangerRatio) maxDangerRatio = ratio;
      if (b.dangerTime >= config.dangerDuration) {
        overflowed = true;
      }
    } else if (b.dangerTime > 0) {
      b.dangerTime = Math.max(0, b.dangerTime - dt * 2.2);
      const ratio = Math.min(1, b.dangerTime / config.dangerDuration);
      if (ratio > maxDangerRatio) maxDangerRatio = ratio;
    }
  }

  return {
    merges,
    maxDangerRatio,
    overflowed,
    wallImpactSpeed,
  };
}
