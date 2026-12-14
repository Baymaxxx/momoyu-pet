"use strict";
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const SEASIDE_PALETTE = {
  skyTop: "#92D7FA",
  skyBottom: "#BDEAFA",
  seaDeep: "#6FC2F0",
  seaFoam: "#E8F9FF",
  warmPaper: "#FFF9EC",
  warmPaperBright: "#FFFDF5",
  pineWood: "#FFE6B3",
  pineWoodMid: "#F5CE87",
  pineWoodDeep: "#D6A05C",
  pineInk: "#653D29",
  ink: "#242537",
  arcadeGold: "#FFCF45",
  coralOrange: "#FF5E34",
  mintGreen: "#A4EFC8",
  mintDeep: "#12613F",
  stickerWhite: "#FFFDF6",
  dangerRed: "#E94B3C",
  // 三猫色板基准（来自 VISUAL_BIBLE.md）
  blackCoat: "#3C3834",
  blackOutline: "#2F2621",
  blackMintEye: "#9FC7A5",
  calicoCream: "#FFFAF3",
  calicoOrange: "#EFB480",
  calicoCocoa: "#775B4A",
  calicoOutline: "#614435",
  ragdollIvory: "#FEFAED",
  ragdollSeal: "#BC9F8B",
  ragdollOutline: "#513E32",
  ragdollBlue: "#6D8DA7"
};
const DEFAULT_BOARD = {
  width: 420,
  height: 580,
  wallLeft: 24,
  wallRight: 396,
  floorY: 548,
  dangerLineY: 118,
  dropY: 56
};
const MERGE_TIERS = [
  {
    level: 1,
    id: "dried-fish",
    name: "小鱼干",
    shortName: "鱼干",
    badge: "1阶",
    radius: 21,
    mass: 1,
    score: 2,
    kind: "dried-fish",
    bgFill: "#FFF3D1",
    bgHighlight: "#FFFDF4",
    ringColor: "#F3C06B",
    outlineColor: "#5B3E2B",
    soundEffect: "drop",
    bubbles: ["咔嚓！开胃小鱼干～"]
  },
  {
    level: 2,
    id: "yarn-ball",
    name: "毛线球",
    shortName: "毛线",
    badge: "2阶",
    radius: 28,
    mass: 1.5,
    score: 6,
    kind: "yarn-ball",
    bgFill: "#FFE0D4",
    bgHighlight: "#FFF4EE",
    ringColor: "#F69987",
    outlineColor: "#5B3E2B",
    soundEffect: "merge",
    bubbles: ["滚呀滚，滚走烦恼～"]
  },
  {
    level: 3,
    id: "keycap",
    name: "机械键帽",
    shortName: "键帽",
    badge: "3阶",
    radius: 36,
    mass: 2.2,
    score: 14,
    kind: "keycap",
    bgFill: "#FFE8B8",
    bgHighlight: "#FFF8E6",
    ringColor: "#FF865B",
    outlineColor: "#242537",
    soundEffect: "thock",
    bubbles: ["哒哒哒，脆响解压！"]
  },
  {
    level: 4,
    id: "cardboard-box",
    name: "快递纸箱",
    shortName: "纸箱",
    badge: "4阶",
    radius: 45,
    mass: 3.1,
    score: 30,
    kind: "cardboard-box",
    bgFill: "#F8DFB4",
    bgHighlight: "#FFF3DC",
    ringColor: "#D6A05C",
    outlineColor: "#5B3E2B",
    soundEffect: "merge",
    bubbles: ["有纸箱就会长出猫！"]
  },
  {
    level: 5,
    id: "heimi",
    name: "黑米",
    shortName: "黑米",
    badge: "5阶",
    radius: 56,
    mass: 4.4,
    score: 65,
    kind: "cat-black",
    species: "black",
    bgFill: "#DFF5EA",
    bgHighlight: "#F4FCF8",
    ringColor: "#9FC7A5",
    outlineColor: "#2F2621",
    soundEffect: "purr",
    bubbles: [
      "收到，先眯一会",
      "精神离职中…",
      "这海风吹得刚好打盹",
      "体面摆烂，从我做起"
    ]
  },
  {
    level: 6,
    id: "huajuan",
    name: "花卷",
    shortName: "花卷",
    badge: "6阶",
    radius: 68,
    mass: 6,
    score: 140,
    kind: "cat-calico",
    species: "calico",
    bgFill: "#FFEAD2",
    bgHighlight: "#FFF8EE",
    ringColor: "#EFB480",
    outlineColor: "#614435",
    soundEffect: "meow",
    bubbles: [
      "戳戳搭子！",
      "今天不想卷！",
      "咪呜！小鱼干交出来！",
      "一起海边晒太阳去！"
    ]
  },
  {
    level: 7,
    id: "naigai",
    name: "奶盖",
    shortName: "奶盖",
    badge: "7阶",
    radius: 82,
    mass: 8.2,
    score: 300,
    kind: "cat-ragdoll",
    species: "ragdoll",
    bgFill: "#E3F2FD",
    bgHighlight: "#F7FBFF",
    ringColor: "#8FB9D8",
    outlineColor: "#513E32",
    soundEffect: "purr",
    bubbles: [
      "贴贴～辛苦啦",
      "摸摸就不累了",
      "呼噜呼噜给你充电～",
      "软乎乎的奶盖来陪你啦"
    ]
  },
  {
    level: 8,
    id: "seaside-emperor",
    name: "海边大猫皇",
    shortName: "大猫皇",
    badge: "终极",
    radius: 96,
    mass: 11.5,
    score: 800,
    kind: "seaside-emperor",
    bgFill: "#FFF0B8",
    bgHighlight: "#FFFCEB",
    ringColor: "#FFCF45",
    outlineColor: "#242537",
    soundEffect: "fanfare",
    bubbles: [
      "三猫合体！海边大猫皇驾到！",
      "海边大猫皇驾到！限定配饰掉落！"
    ]
  }
];
const MAX_TIER_LEVEL = MERGE_TIERS.length;
const SPAWN_MAX_TIER = 4;
function getTierSpec(level) {
  const clamped = Math.max(1, Math.min(MAX_TIER_LEVEL, Math.round(level)));
  return MERGE_TIERS[clamped - 1];
}
const SPAWN_WEIGHTS = [
  { tier: 1, weight: 0.36 },
  { tier: 2, weight: 0.31 },
  { tier: 3, weight: 0.21 },
  { tier: 4, weight: 0.12 }
];
function pickSpawnTier(rng = Math.random) {
  const r = Math.max(0, Math.min(0.999999, rng()));
  let acc = 0;
  for (const item of SPAWN_WEIGHTS) {
    acc += item.weight;
    if (r < acc) return item.tier;
  }
  return 1;
}
const RANK_RULES = [
  {
    id: "emperor",
    minScore: 1800,
    minTier: 8,
    title: "海边大猫皇御用铲屎官",
    subtitle: "黑米、花卷、奶盖全员软垫贴贴认证",
    stamp: "满级猫缘",
    accentColor: "#FF5E34"
  },
  {
    id: "naigai-guardian",
    minScore: 950,
    minTier: 7,
    title: "奶盖贴贴首席呼噜师",
    subtitle: "把软糯奶盖抱在海边桌角慢慢晒太阳",
    stamp: "治愈大师",
    accentColor: "#5B95C4"
  },
  {
    id: "huajuan-buddy",
    minScore: 480,
    minTier: 6,
    title: "花卷反内卷金牌搭子",
    subtitle: "和炸毛花卷一起把今天过得松弛又开心",
    stamp: "元气搭子",
    accentColor: "#E88B4D"
  },
  {
    id: "heimi-master",
    minScore: 200,
    minTier: 5,
    title: "黑米体面摸鱼鉴赏家",
    subtitle: "跟着瞌睡黑米学会了海风午休的艺术",
    stamp: "松弛认证",
    accentColor: "#2E8B63"
  },
  {
    id: "box-collector",
    minScore: 80,
    minTier: 4,
    title: "海边纸箱召唤见习生",
    subtitle: "纸箱已经摆好，黑米正在赶来躺平的路上",
    stamp: "萌新撸猫",
    accentColor: "#C5853E"
  },
  {
    id: "fish-starter",
    minScore: 0,
    minTier: 1,
    title: "小鱼干投喂实习猫奴",
    subtitle: "每一颗小鱼干都是遇见三猫的开始",
    stamp: "初来乍到",
    accentColor: "#7A5B47"
  }
];
function evaluateRank(score, maxTier) {
  const matched = RANK_RULES.find((rule) => score >= rule.minScore || maxTier >= rule.minTier) || RANK_RULES[RANK_RULES.length - 1];
  const scoreFactor = 1 - Math.exp(-Math.max(0, score) / 720);
  const tierBonus = Math.max(0, maxTier - 1) * 0.035;
  const rawPct = Math.round(Math.min(99, Math.max(18, 18 + scoreFactor * 66 + tierBonus * 100)));
  return {
    id: matched.id,
    title: matched.title,
    subtitle: matched.subtitle,
    stamp: matched.stamp,
    beatPercent: rawPct,
    accentColor: matched.accentColor
  };
}
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CHECK_SALT = 23155;
const SEASIDE_ACCESSORIES = [
  { id: "sunglasses", prefix: "S", name: "海边小墨镜" },
  { id: "shell-clip", prefix: "B", name: "贝壳发卡" },
  { id: "mini-ring", prefix: "R", name: "迷你泳圈" }
];
const PREFIX_MAP = new Map(
  SEASIDE_ACCESSORIES.map((item) => [item.prefix, item])
);
function charIndex(ch) {
  return ALPHABET.indexOf(ch);
}
function computeCheckChars(payload4) {
  let h1 = CHECK_SALT;
  let h2 = 12745;
  for (let i = 0; i < payload4.length; i++) {
    const idx = charIndex(payload4[i]);
    h1 = (h1 * 33 ^ idx + 17 * (i + 1)) & 65535;
    h2 = h2 * 29 + (idx * 13 + 7 * (i + 3)) & 65535;
  }
  const c1 = ALPHABET[(h1 ^ h1 >> 5) & 31];
  const c2 = ALPHABET[(h2 ^ h2 >> 5) & 31];
  return c1 + c2;
}
function generateRedeemCode(options) {
  const rng = options.rng ?? Math.random;
  const spec = (options.accessoryId ? SEASIDE_ACCESSORIES.find((item) => item.id === options.accessoryId) : void 0) || SEASIDE_ACCESSORIES[Math.floor(Math.max(0, Math.min(0.999999, rng())) * SEASIDE_ACCESSORIES.length)];
  let body = "";
  for (let i = 0; i < 3; i++) {
    const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * ALPHABET.length);
    body += ALPHABET[idx];
  }
  const payload4 = spec.prefix + body;
  const code = payload4 + computeCheckChars(payload4);
  return {
    code,
    accessoryId: spec.id,
    accessoryName: spec.name,
    triggerTier: options.triggerTier,
    triggerTierName: options.triggerTierName
  };
}
function verifyRedeemCode(rawCode) {
  const normalized = String(rawCode || "").trim().toUpperCase().replace(/[\s-]+/g, "");
  if (normalized.length !== 6) {
    return { valid: false, normalizedCode: normalized, reason: "兑换码长度须为 6 位" };
  }
  for (let i = 0; i < 6; i++) {
    if (charIndex(normalized[i]) < 0) {
      return { valid: false, normalizedCode: normalized, reason: "包含无效字符" };
    }
  }
  const spec = PREFIX_MAP.get(normalized[0]);
  if (!spec) {
    return { valid: false, normalizedCode: normalized, reason: "未知的海边配饰类别" };
  }
  const expectedCheck = computeCheckChars(normalized.slice(0, 4));
  if (normalized.slice(4) !== expectedCheck) {
    return { valid: false, normalizedCode: normalized, reason: "校验位不匹配" };
  }
  return {
    valid: true,
    normalizedCode: normalized,
    accessoryId: spec.id,
    accessoryName: spec.name
  };
}
function createNoopSoundAdapter() {
  let muted = false;
  return {
    play(_effect, _intensity) {
    },
    setMuted(next) {
      muted = Boolean(next);
    },
    isMuted() {
      return muted;
    }
  };
}
const DEFAULT_PHYSICS_CONFIG = {
  gravity: 1360,
  restitution: 0.16,
  wallRestitution: 0.22,
  floorFriction: 0.9,
  linearDamping: 0.996,
  angularDamping: 0.94,
  subSteps: 3,
  solverIterations: 6,
  dangerDuration: 1.9,
  spawnGraceSeconds: 1.15
};
function createPhysicsBody(id, tier, x, y, options) {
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
    scaleX: pop ? 1.24 : 1,
    scaleY: pop ? 0.78 : 1,
    scaleVelX: 0,
    scaleVelY: 0,
    age: 0,
    spawnGrace: options?.spawnGrace ?? DEFAULT_PHYSICS_CONFIG.spawnGraceSeconds,
    dangerTime: 0,
    mergedFlag: false,
    flashTimer: pop ? 0.26 : 0
  };
}
function applySquashImpulse(body, strength) {
  const clamped = Math.max(0.04, Math.min(0.28, strength));
  body.scaleX = Math.min(1.3, body.scaleX + clamped);
  body.scaleY = Math.max(0.72, body.scaleY - clamped * 0.9);
}
function updateSquashSpring(body, dt) {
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
function stepPhysicsWorld(bodies, rawDt, board = DEFAULT_BOARD, config = DEFAULT_PHYSICS_CONFIG) {
  const dt = Math.min(0.05, Math.max(1e-3, rawDt));
  const subDt = dt / config.subSteps;
  const merges = [];
  let wallImpactSpeed = 0;
  for (let s = 0; s < config.subSteps; s++) {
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
    for (let iter = 0; iter < config.solverIterations; iter++) {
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
          if (a.tier === b.tier && a.tier < MAX_TIER_LEVEL) {
            a.mergedFlag = true;
            b.mergedFlag = true;
            merges.push({
              a,
              b,
              nextTier: a.tier + 1,
              midX: (a.x + b.x) * 0.5,
              midY: (a.y + b.y) * 0.5
            });
            break;
          }
          const dist = Math.sqrt(distSq) || 1e-4;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          const invMassA = 1 / a.mass;
          const invMassB = 1 / b.mass;
          const invMassSum = invMassA + invMassB;
          const correction = overlap / invMassSum * 0.82;
          a.x -= nx * correction * invMassA;
          a.y -= ny * correction * invMassA;
          b.x += nx * correction * invMassB;
          b.y += ny * correction * invMassB;
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const jImpulse = -(1 + config.restitution) * velAlongNormal / invMassSum;
            const ix = jImpulse * nx;
            const iy = jImpulse * ny;
            a.vx -= ix * invMassA;
            a.vy -= iy * invMassA;
            b.vx += ix * invMassB;
            b.vy += iy * invMassB;
            const tx = -ny;
            const ty = nx;
            const vt = rvx * tx + rvy * ty;
            const frictionImpulse = -vt * 0.14 / invMassSum;
            a.vx -= frictionImpulse * tx * invMassA;
            a.vy -= frictionImpulse * ty * invMassA;
            b.vx += frictionImpulse * tx * invMassB;
            b.vy += frictionImpulse * ty * invMassB;
            a.angularVelocity += vt * 4e-3 / Math.max(18, a.radius);
            b.angularVelocity -= vt * 4e-3 / Math.max(18, b.radius);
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
  let maxDangerRatio = 0;
  let overflowed = false;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.mergedFlag) continue;
    updateSquashSpring(b, dt);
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
    wallImpactSpeed
  };
}
const DROP_COOLDOWN_SECONDS = 0.36;
const COMBO_WINDOW_SECONDS = 1.6;
const REDEEM_TRIGGER_TIER = 7;
class MergeCatEngine {
  constructor(options = {}) {
    __publicField(this, "board");
    __publicField(this, "sound");
    __publicField(this, "rng");
    __publicField(this, "callbacks");
    __publicField(this, "bodies", []);
    __publicField(this, "particles", []);
    __publicField(this, "floatingTexts", []);
    __publicField(this, "bubbles", []);
    __publicField(this, "phase", "playing");
    __publicField(this, "score", 0);
    __publicField(this, "bestScore", 0);
    __publicField(this, "maxTier", 1);
    __publicField(this, "currentTier", 1);
    __publicField(this, "nextTier", 2);
    __publicField(this, "aimX");
    __publicField(this, "dropCooldown", 0);
    __publicField(this, "combo", 0);
    __publicField(this, "maxCombo", 0);
    __publicField(this, "comboTimer", 0);
    __publicField(this, "mergeCount", 0);
    __publicField(this, "dropCount", 0);
    __publicField(this, "dangerRatio", 0);
    __publicField(this, "shakeTimer", 0);
    __publicField(this, "shakeMagnitude", 0);
    __publicField(this, "elapsedTime", 0);
    __publicField(this, "redeemCode", null);
    __publicField(this, "unlockedSet", /* @__PURE__ */ new Set([1]));
    __publicField(this, "nextBodyId", 1);
    __publicField(this, "nextBubbleId", 1);
    __publicField(this, "bubbleCursor", 0);
    this.board = options.board ?? DEFAULT_BOARD;
    this.sound = options.sound ?? createNoopSoundAdapter();
    this.rng = options.rng ?? Math.random;
    this.callbacks = options.callbacks ?? {};
    this.bestScore = Math.max(0, Math.floor(options.initialBestScore ?? 0));
    this.aimX = (this.board.wallLeft + this.board.wallRight) * 0.5;
    this.reset();
  }
  setSoundAdapter(adapter) {
    this.sound = adapter;
  }
  reset() {
    this.bodies = [];
    this.particles = [];
    this.floatingTexts = [];
    this.bubbles = [];
    this.phase = "playing";
    this.score = 0;
    this.maxTier = 1;
    this.currentTier = pickSpawnTier(this.rng);
    this.nextTier = pickSpawnTier(this.rng);
    this.aimX = (this.board.wallLeft + this.board.wallRight) * 0.5;
    this.dropCooldown = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.mergeCount = 0;
    this.dropCount = 0;
    this.dangerRatio = 0;
    this.shakeTimer = 0;
    this.shakeMagnitude = 0;
    this.redeemCode = null;
    this.unlockedSet = /* @__PURE__ */ new Set([this.currentTier]);
    this.maxTier = this.currentTier;
    this.emitSnapshot();
  }
  /** 将输入逻辑 X 坐标约束在当前待投放球可容纳的合法墙内区间 */
  setAimX(rawX) {
    const spec = getTierSpec(this.currentTier);
    const minX = this.board.wallLeft + spec.radius + 2;
    const maxX = this.board.wallRight - spec.radius - 2;
    this.aimX = Math.max(minX, Math.min(maxX, rawX));
    return this.aimX;
  }
  moveAimBy(deltaX) {
    return this.setAimX(this.aimX + deltaX);
  }
  canDrop() {
    return this.phase === "playing" && this.dropCooldown <= 0;
  }
  /** 投放当前待掉落的球 */
  dropCurrent(x) {
    if (!this.canDrop()) return null;
    if (typeof x === "number" && Number.isFinite(x)) {
      this.setAimX(x);
    }
    const tier = this.currentTier;
    const body = createPhysicsBody(this.nextBodyId++, tier, this.aimX, this.board.dropY, {
      vx: (this.rng() - 0.5) * 8,
      vy: 42
    });
    this.bodies.push(body);
    this.dropCount += 1;
    this.dropCooldown = DROP_COOLDOWN_SECONDS;
    this.unlockedSet.add(tier);
    if (tier > this.maxTier) this.maxTier = tier;
    this.currentTier = this.nextTier;
    this.nextTier = pickSpawnTier(this.rng);
    this.setAimX(this.aimX);
    this.sound.play("drop", 0.8);
    this.emitSnapshot();
    return body;
  }
  /**
   * 仅用于测试/演示注入指定阶数球体（仍完整参与真实物理与合并规则）
   */
  spawnTierAt(tier, x, y, options) {
    const clampedTier = Math.max(1, Math.min(MAX_TIER_LEVEL, Math.round(tier)));
    const spec = getTierSpec(clampedTier);
    const safeX = Math.max(this.board.wallLeft + spec.radius + 1, Math.min(this.board.wallRight - spec.radius - 1, x));
    const safeY = Math.max(this.board.dropY, Math.min(this.board.floorY - spec.radius, y));
    const body = createPhysicsBody(this.nextBodyId++, clampedTier, safeX, safeY, {
      vx: options?.vx ?? 0,
      vy: options?.vy ?? 0,
      spawnGrace: options?.spawnGrace ?? 0.9
    });
    this.bodies.push(body);
    this.unlockedSet.add(clampedTier);
    if (clampedTier > this.maxTier) this.maxTier = clampedTier;
    this.emitSnapshot();
    return body;
  }
  /** 单帧推进物理、合并升级、粒子与气泡动画 */
  step(rawDt) {
    const dt = Math.min(0.05, Math.max(1e-3, rawDt));
    this.elapsedTime += dt;
    if (this.dropCooldown > 0) {
      this.dropCooldown = Math.max(0, this.dropCooldown - dt);
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeMagnitude = 0;
    }
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateBubbles(dt);
    if (this.phase !== "playing") {
      return [];
    }
    const result = stepPhysicsWorld(this.bodies, dt, this.board);
    this.dangerRatio = result.maxDangerRatio;
    const mergeEvents = [];
    if (result.merges.length > 0) {
      this.bodies = this.bodies.filter((b) => !b.mergedFlag);
      for (const pair of result.merges) {
        const nextSpec = getTierSpec(pair.nextTier);
        const safeX = Math.max(
          this.board.wallLeft + nextSpec.radius + 1,
          Math.min(this.board.wallRight - nextSpec.radius - 1, pair.midX)
        );
        const safeY = Math.min(this.board.floorY - nextSpec.radius, pair.midY);
        const mergedBody = createPhysicsBody(this.nextBodyId++, nextSpec.level, safeX, safeY, {
          vx: (pair.a.vx + pair.b.vx) * 0.25,
          vy: Math.min(-95, (pair.a.vy + pair.b.vy) * 0.25 - 65),
          spawnGrace: 0.55,
          popSquash: true
        });
        this.bodies.push(mergedBody);
        this.combo += 1;
        this.comboTimer = COMBO_WINDOW_SECONDS;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.mergeCount += 1;
        const comboMultiplier = 1 + Math.min(1.5, (this.combo - 1) * 0.25);
        const scoreGain = Math.round(nextSpec.score * comboMultiplier);
        this.score += scoreGain;
        if (this.score > this.bestScore) this.bestScore = this.score;
        this.unlockedSet.add(nextSpec.level);
        if (nextSpec.level > this.maxTier) {
          this.maxTier = nextSpec.level;
        }
        let firstUnlockRedeem = false;
        if (nextSpec.level >= REDEEM_TRIGGER_TIER && !this.redeemCode) {
          this.redeemCode = generateRedeemCode({
            triggerTier: nextSpec.level,
            triggerTierName: nextSpec.name,
            rng: this.rng
          });
          firstUnlockRedeem = true;
        }
        this.sound.play(nextSpec.soundEffect, Math.min(1.3, 0.75 + nextSpec.level * 0.08));
        this.spawnMergeEffects(nextSpec.level, safeX, safeY, scoreGain);
        if (nextSpec.level >= 5) {
          this.pushBubble(nextSpec.name, nextSpec.bubbles, nextSpec.ringColor, safeX, safeY - nextSpec.radius - 10);
          this.triggerShake(nextSpec.level === 8 ? 8 : nextSpec.level >= 7 ? 5 : 3, nextSpec.level === 8 ? 0.35 : 0.18);
        } else if (this.combo >= 3) {
          this.triggerShake(2.5, 0.12);
        }
        const evt = {
          newBodyId: mergedBody.id,
          tier: nextSpec.level,
          x: safeX,
          y: safeY,
          scoreGain,
          combo: this.combo,
          firstUnlockRedeem
        };
        mergeEvents.push(evt);
        const snap = this.getSnapshot();
        this.callbacks.onMerge?.(evt, snap);
        if (firstUnlockRedeem && this.redeemCode) {
          this.callbacks.onRedeemUnlocked?.(this.redeemCode, snap);
        }
      }
      this.emitSnapshot();
    }
    if (result.overflowed) {
      this.finishGame();
    }
    return mergeEvents;
  }
  /** 主动结算或物理溢出结算 */
  finishGame() {
    if (this.phase === "gameover") return this.getSnapshot();
    this.phase = "gameover";
    this.dangerRatio = 1;
    this.sound.play("gameover", 1);
    const snap = this.getSnapshot();
    this.callbacks.onSnapshotChange?.(snap);
    this.callbacks.onGameOver?.(snap);
    return snap;
  }
  getSnapshot() {
    const rank = evaluateRank(this.score, this.maxTier);
    const maxSpec = getTierSpec(this.maxTier);
    const activeBubble = this.bubbles.length > 0 ? this.bubbles[this.bubbles.length - 1] : null;
    return {
      phase: this.phase,
      score: this.score,
      bestScore: this.bestScore,
      maxTier: this.maxTier,
      maxTierName: maxSpec.name,
      currentTier: this.currentTier,
      nextTier: this.nextTier,
      combo: this.combo,
      maxCombo: this.maxCombo,
      mergeCount: this.mergeCount,
      dropCount: this.dropCount,
      dangerRatio: this.dangerRatio,
      redeemCode: this.redeemCode,
      rank,
      unlockedTiers: Array.from(this.unlockedSet).sort((a, b) => a - b),
      activeBubble
    };
  }
  emitSnapshot() {
    this.callbacks.onSnapshotChange?.(this.getSnapshot());
  }
  triggerShake(magnitude, duration) {
    if (magnitude >= this.shakeMagnitude) {
      this.shakeMagnitude = magnitude;
      this.shakeTimer = Math.max(this.shakeTimer, duration);
    }
  }
  pushBubble(speaker, lines, accentColor, x, y) {
    if (!lines.length) return;
    const text = lines[this.bubbleCursor % lines.length];
    this.bubbleCursor += 1;
    this.bubbles.push({
      id: this.nextBubbleId++,
      speaker,
      text,
      accentColor,
      x: Math.max(this.board.wallLeft + 74, Math.min(this.board.wallRight - 74, x)),
      y: Math.max(this.board.dangerLineY + 12, Math.min(this.board.floorY - 96, y)),
      life: 0,
      maxLife: 2.35
    });
    if (this.bubbles.length > 2) {
      this.bubbles.shift();
    }
  }
  spawnMergeEffects(tier, x, y, scoreGain) {
    const spec = getTierSpec(tier);
    this.particles.push({
      kind: "ring",
      x,
      y,
      vx: 0,
      vy: 0,
      size: spec.radius * 0.72,
      color: spec.ringColor,
      alpha: 0.9,
      life: 0,
      maxLife: 0.42,
      rotation: 0,
      vRot: 0
    });
    const comboLabel = this.combo >= 2 ? ` ×${this.combo}` : "";
    this.floatingTexts.push({
      text: `+${scoreGain}${comboLabel}`,
      x,
      y: y - spec.radius * 0.45,
      vy: -56,
      color: tier >= 7 ? SEASIDE_PALETTE.arcadeGold : SEASIDE_PALETTE.warmPaperBright,
      strokeColor: SEASIDE_PALETTE.ink,
      fontSize: tier >= 7 ? 24 : tier >= 5 ? 20 : 16,
      life: 0,
      maxLife: 0.95
    });
    const count = tier === 8 ? 34 : tier === 7 ? 20 : tier >= 5 ? 14 : 9;
    const palette = tier === 8 ? ["#FFCF45", "#FF5E34", "#A4EFC8", "#92D7FA", "#FFB5C8"] : tier === 7 ? ["#F69987", "#FFB5C8", "#92D7FA", "#FFF9EC"] : tier === 6 ? ["#EFB480", "#FFCF45", "#FF5E34", "#FFF9EC"] : tier === 5 ? ["#A4EFC8", "#9FC7A5", "#FFCF45", "#FFF9EC"] : [spec.ringColor, SEASIDE_PALETTE.arcadeGold, SEASIDE_PALETTE.warmPaperBright];
    for (let i = 0; i < count; i++) {
      const angle = Math.PI * 2 * i / count + (this.rng() - 0.5) * 0.4;
      const speed = (tier === 8 ? 175 : 95) + this.rng() * (tier >= 7 ? 145 : 85);
      const kind = tier === 7 ? i % 2 === 0 ? "heart" : "star" : tier === 8 ? i % 3 === 0 ? "star" : i % 3 === 1 ? "heart" : "spark" : i % 2 === 0 ? "spark" : "bubble";
      this.particles.push({
        kind,
        x: x + Math.cos(angle) * spec.radius * 0.25,
        y: y + Math.sin(angle) * spec.radius * 0.25,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (tier >= 7 ? 65 : 28),
        size: kind === "heart" ? 8 + this.rng() * 6 : 4 + this.rng() * 5,
        color: palette[i % palette.length],
        strokeColor: SEASIDE_PALETTE.ink,
        alpha: 1,
        life: 0,
        maxLife: (tier === 8 ? 0.95 : 0.65) + this.rng() * 0.35,
        rotation: this.rng() * Math.PI * 2,
        vRot: (this.rng() - 0.5) * 6
      });
    }
  }
  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const progress = p.life / p.maxLife;
      if (p.kind === "ring") {
        p.size += dt * 155;
        p.alpha = 1 - progress;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.kind === "heart" ? 90 : 280) * dt;
        p.vx *= 0.97;
        p.rotation += p.vRot * dt;
        p.alpha = 1 - progress * progress;
      }
    }
  }
  updateFloatingTexts(dt) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }
  updateBubbles(dt) {
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.bubbles.splice(i, 1);
      }
    }
  }
}
function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
function isSpriteReady(img) {
  if (!img) return false;
  if (typeof img.complete === "boolean" && !img.complete) return false;
  return img.width > 0 && img.height > 0;
}
function drawStarPath(ctx, cx, cy, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
function drawHeartPath(ctx, cx, cy, size) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.45);
  ctx.bezierCurveTo(cx - size * 1.1, cy - size * 0.25, cx - size * 0.65, cy - size * 1.15, cx, cy - size * 0.4);
  ctx.bezierCurveTo(cx + size * 0.65, cy - size * 1.15, cx + size * 1.1, cy - size * 0.25, cx, cy + size * 0.45);
  ctx.closePath();
}
function drawTierToken(ctx, tier, radius, sprites, options) {
  const spec = getTierSpec(tier);
  const strokeW = Math.max(2.2, Math.min(4.6, radius * 0.082));
  const time = options?.time ?? 0;
  const grad = ctx.createRadialGradient(
    -radius * 0.3,
    -radius * 0.35,
    radius * 0.12,
    0,
    0,
    radius
  );
  grad.addColorStop(0, spec.bgHighlight);
  grad.addColorStop(0.74, spec.bgFill);
  grad.addColorStop(1, spec.ringColor);
  ctx.beginPath();
  ctx.arc(0, 0, radius - strokeW * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  if (spec.kind === "dried-fish") {
    drawDriedFish(ctx, radius);
  } else if (spec.kind === "yarn-ball") {
    drawYarnBall(ctx, radius);
  } else if (spec.kind === "keycap") {
    drawKeycap(ctx, radius);
  } else if (spec.kind === "cardboard-box") {
    drawCardboardBox(ctx, radius);
  } else if (spec.kind === "seaside-emperor") {
    drawSeasideEmperor(ctx, radius, sprites, time);
  } else if (spec.species) {
    drawCatPortraitBall(ctx, radius, spec, sprites[spec.species]);
  }
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.ellipse(-radius * 0.34, -radius * 0.42, radius * 0.22, radius * 0.11, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, radius - strokeW * 0.45, 0, Math.PI * 2);
  ctx.lineWidth = strokeW;
  ctx.strokeStyle = spec.outlineColor;
  ctx.stroke();
  if (options?.flashAlpha && options.flashAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.65, options.flashAlpha);
    ctx.fillStyle = "#FFFDF5";
    ctx.beginPath();
    ctx.arc(0, 0, radius - strokeW * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
function drawDriedFish(ctx, r) {
  ctx.save();
  ctx.rotate(-0.32);
  ctx.beginPath();
  ctx.moveTo(r * 0.26, 0);
  ctx.lineTo(r * 0.62, -r * 0.34);
  ctx.quadraticCurveTo(r * 0.48, 0, r * 0.62, r * 0.34);
  ctx.closePath();
  ctx.fillStyle = "#E59A4B";
  ctx.fill();
  ctx.lineWidth = Math.max(1.8, r * 0.1);
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#5B3E2B";
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-r * 0.06, 0, r * 0.48, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#F6BC6A";
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-r * 0.08, -r * 0.06, r * 0.3, Math.PI * 1.1, Math.PI * 1.9);
  ctx.strokeStyle = "#C97A32";
  ctx.lineWidth = Math.max(1.6, r * 0.09);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.05, Math.max(1.8, r * 0.085), 0, Math.PI * 2);
  ctx.fillStyle = "#242537";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-r * 0.12, r * 0.02, r * 0.13, -0.5, 0.9);
  ctx.strokeStyle = "#5B3E2B";
  ctx.lineWidth = Math.max(1.4, r * 0.075);
  ctx.stroke();
  ctx.restore();
}
function drawYarnBall(ctx, r) {
  ctx.save();
  const coreR = r * 0.6;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.fillStyle = "#FF8D78";
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.085);
  ctx.strokeStyle = "#5B3E2B";
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, coreR - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = "#FFE0D4";
  ctx.lineWidth = Math.max(1.8, r * 0.08);
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(coreR * 0.55, i * coreR * 0.42, coreR * 0.92, Math.PI * 0.65, Math.PI * 1.38);
    ctx.stroke();
  }
  ctx.strokeStyle = "#D95D48";
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(-coreR * 0.55, i * coreR * 0.5, coreR * 0.9, -0.45, 0.45);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(coreR * 0.72, coreR * 0.45);
  ctx.quadraticCurveTo(r * 0.78, r * 0.52, r * 0.66, r * 0.18);
  ctx.strokeStyle = "#5B3E2B";
  ctx.lineWidth = Math.max(2, r * 0.085);
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}
function drawKeycap(ctx, r) {
  ctx.save();
  const w = r * 1.18;
  const h = r * 1.02;
  const x = -w * 0.5;
  const y = -h * 0.48;
  drawRoundedRectPath(ctx, x, y + h * 0.12, w, h * 0.92, r * 0.24);
  ctx.fillStyle = "#D9552B";
  ctx.fill();
  ctx.lineWidth = Math.max(2.2, r * 0.075);
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  drawRoundedRectPath(ctx, x + w * 0.08, y, w * 0.84, h * 0.76, r * 0.2);
  ctx.fillStyle = "#FF7D4D";
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.lineWidth = Math.max(2.2, r * 0.085);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(w * 0.18, y + h * 0.24);
  ctx.lineTo(w * 0.18, y + h * 0.44);
  ctx.lineTo(-w * 0.16, y + h * 0.44);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-w * 0.07, y + h * 0.34);
  ctx.lineTo(-w * 0.18, y + h * 0.44);
  ctx.lineTo(-w * 0.07, y + h * 0.54);
  ctx.stroke();
  ctx.restore();
}
function drawCardboardBox(ctx, r) {
  ctx.save();
  const w = r * 1.18;
  const h = r * 0.96;
  const x = -w * 0.5;
  const y = -h * 0.42;
  drawRoundedRectPath(ctx, x, y, w, h, r * 0.16);
  ctx.fillStyle = "#E5B273";
  ctx.fill();
  ctx.lineWidth = Math.max(2.4, r * 0.068);
  ctx.strokeStyle = "#5B3E2B";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.24);
  ctx.lineTo(x + w, y + h * 0.24);
  ctx.stroke();
  drawRoundedRectPath(ctx, -w * 0.15, y - h * 0.06, w * 0.3, h * 0.46, r * 0.06);
  ctx.fillStyle = "#FFF2CC";
  ctx.fill();
  ctx.lineWidth = Math.max(1.8, r * 0.05);
  ctx.strokeStyle = "#8A5E3B";
  ctx.stroke();
  ctx.fillStyle = "#8A5E3B";
  ctx.beginPath();
  ctx.ellipse(0, y + h * 0.68, r * 0.15, r * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  const toes = [
    [-0.14, 0.52],
    [-0.05, 0.47],
    [0.05, 0.47],
    [0.14, 0.52]
  ];
  for (const [tx, ty] of toes) {
    ctx.beginPath();
    ctx.arc(r * tx, y + h * ty, r * 0.048, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function drawCatPortraitBall(ctx, r, spec, sprite) {
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = SEASIDE_PALETTE.stickerWhite;
  ctx.fill();
  if (isSpriteReady(sprite)) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.clip();
    const size = r * 1.72;
    ctx.drawImage(sprite, -size * 0.5, -size * 0.48, size, size);
    ctx.restore();
  } else {
    ctx.fillStyle = spec.outlineColor;
    ctx.font = `700 ${Math.round(r * 0.34)}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(spec.name, 0, 0);
  }
  if (spec.level === 7) {
    ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
    drawStarPath(ctx, r * 0.54, -r * 0.52, r * 0.14, r * 0.06);
    ctx.fill();
    ctx.fillStyle = "#FFB5C8";
    drawHeartPath(ctx, -r * 0.56, -r * 0.48, r * 0.13);
    ctx.fill();
  }
}
function drawSeasideEmperor(ctx, r, sprites, time) {
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFDF4";
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, -r * 0.86, 0, r * 0.86);
  sky.addColorStop(0, "#9ADBF9");
  sky.addColorStop(0.62, "#D7F3FF");
  sky.addColorStop(1, "#FFE6B3");
  ctx.fillStyle = sky;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.beginPath();
  ctx.ellipse(0, r * 0.56, r * 0.78, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#FF9C7A";
  ctx.fill();
  ctx.lineWidth = Math.max(2.4, r * 0.04);
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, r * 0.52, r * 0.62, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#FFF7E0";
  ctx.fill();
  const sideSize = r * 0.94;
  const centerSize = r * 1.02;
  if (isSpriteReady(sprites.black)) {
    ctx.drawImage(sprites.black, -r * 0.86, -r * 0.24, sideSize, sideSize);
  }
  if (isSpriteReady(sprites.calico)) {
    ctx.drawImage(sprites.calico, -r * 0.08, -r * 0.24, sideSize, sideSize);
  }
  if (isSpriteReady(sprites.ragdoll)) {
    ctx.drawImage(sprites.ragdoll, -centerSize * 0.5, -r * 0.44, centerSize, centerSize);
  }
  ctx.restore();
  ctx.save();
  const crownY = -r * 0.62 + Math.sin(time * 3.5) * 1.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, crownY + r * 0.14);
  ctx.lineTo(-r * 0.34, crownY - r * 0.14);
  ctx.lineTo(-r * 0.12, crownY);
  ctx.lineTo(0, crownY - r * 0.22);
  ctx.lineTo(r * 0.12, crownY);
  ctx.lineTo(r * 0.34, crownY - r * 0.14);
  ctx.lineTo(r * 0.28, crownY + r * 0.14);
  ctx.closePath();
  ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
  ctx.fill();
  ctx.lineWidth = Math.max(2.2, r * 0.04);
  ctx.lineJoin = "round";
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  ctx.restore();
  const starAngles = [0.25, 2.35, 3.9, 5.5];
  for (let i = 0; i < starAngles.length; i++) {
    const a = starAngles[i] + time * 0.45;
    const sx = Math.cos(a) * r * 0.78;
    const sy = Math.sin(a) * r * 0.78;
    ctx.fillStyle = i % 2 === 0 ? SEASIDE_PALETTE.arcadeGold : "#FFFFFF";
    drawStarPath(ctx, sx, sy, r * 0.11, r * 0.05);
    ctx.fill();
  }
}
class MergeCatRenderer {
  constructor(sprites = {}) {
    __publicField(this, "sprites");
    this.sprites = sprites;
  }
  setSprites(sprites) {
    this.sprites = sprites;
  }
  render(ctx, engine) {
    const { board } = engine;
    const time = engine.elapsedTime;
    ctx.save();
    ctx.clearRect(0, 0, board.width, board.height);
    if (engine.shakeTimer > 0 && engine.shakeMagnitude > 0) {
      const mag = engine.shakeMagnitude * Math.min(1, engine.shakeTimer / 0.2);
      const sx = Math.sin(time * 55) * mag;
      const sy = Math.cos(time * 47) * mag * 0.7;
      ctx.translate(sx, sy);
    }
    this.drawSeasideBackground(ctx, engine);
    this.drawContainerBack(ctx, engine);
    this.drawDangerLine(ctx, engine);
    this.drawAimPreview(ctx, engine);
    this.drawBodies(ctx, engine);
    this.drawContainerFront(ctx, engine);
    this.drawParticles(ctx, engine.particles);
    this.drawFloatingTexts(ctx, engine.floatingTexts);
    this.drawBubbles(ctx, engine.bubbles, board);
    ctx.restore();
  }
  drawSeasideBackground(ctx, engine) {
    const { board } = engine;
    const t = engine.elapsedTime;
    const sky = ctx.createLinearGradient(0, 0, 0, board.height);
    sky.addColorStop(0, SEASIDE_PALETTE.skyTop);
    sky.addColorStop(0.58, SEASIDE_PALETTE.skyBottom);
    sky.addColorStop(0.76, "#D9F5FF");
    sky.addColorStop(1, "#F6E9CE");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, board.width, board.height);
    ctx.fillStyle = "rgba(255, 253, 245, 0.88)";
    this.drawCloud(ctx, (68 + t * 6) % (board.width + 90) - 45, 42, 0.92);
    this.drawCloud(ctx, (280 + t * 4) % (board.width + 100) - 50, 74, 0.72);
    const seaY = board.height - 134;
    ctx.fillStyle = SEASIDE_PALETTE.seaDeep;
    ctx.fillRect(0, seaY, board.width, 76);
    ctx.fillStyle = SEASIDE_PALETTE.seaFoam;
    ctx.beginPath();
    ctx.moveTo(0, seaY + 12);
    for (let x = 0; x <= board.width; x += 28) {
      const waveY = seaY + 6 + Math.sin(x * 0.04 + t * 2.2) * 3.5;
      ctx.lineTo(x, waveY);
    }
    ctx.lineTo(board.width, seaY + 18);
    ctx.lineTo(0, seaY + 18);
    ctx.closePath();
    ctx.fill();
    const deskY = board.floorY - 8;
    const deskGrad = ctx.createLinearGradient(0, deskY, 0, board.height);
    deskGrad.addColorStop(0, SEASIDE_PALETTE.pineWood);
    deskGrad.addColorStop(1, SEASIDE_PALETTE.pineWoodMid);
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, deskY, board.width, board.height - deskY);
    ctx.strokeStyle = SEASIDE_PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, deskY);
    ctx.lineTo(board.width, deskY);
    ctx.stroke();
  }
  drawCloud(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.arc(cx - 18 * s, cy + 4 * s, 14 * s, 0, Math.PI * 2);
    ctx.arc(cx, cy - 4 * s, 19 * s, 0, Math.PI * 2);
    ctx.arc(cx + 20 * s, cy + 4 * s, 14 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  drawContainerBack(ctx, engine) {
    const { board } = engine;
    const boxX = board.wallLeft;
    const boxY = board.dangerLineY - 12;
    const boxW = board.wallRight - board.wallLeft;
    const boxH = board.floorY - boxY;
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 16);
    ctx.fillStyle = "rgba(255, 249, 236, 0.84)";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(101, 61, 41, 0.055)";
    ctx.lineWidth = 1;
    for (let x = boxX + 24; x < board.wallRight; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, boxY);
      ctx.lineTo(x, board.floorY);
      ctx.stroke();
    }
    for (let y = boxY + 24; y < board.floorY; y += 24) {
      ctx.beginPath();
      ctx.moveTo(boxX, y);
      ctx.lineTo(board.wallRight, y);
      ctx.stroke();
    }
    ctx.restore();
  }
  drawDangerLine(ctx, engine) {
    const { board, dangerRatio } = engine;
    const isWarn = dangerRatio > 0.04;
    const pulse = isWarn ? 0.55 + Math.sin(engine.elapsedTime * 12) * 0.45 : 0.42;
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = isWarn ? 3 : 2;
    ctx.strokeStyle = isWarn ? `rgba(233, 75, 60, ${pulse.toFixed(2)})` : "rgba(101, 61, 41, 0.28)";
    ctx.beginPath();
    ctx.moveTo(board.wallLeft + 8, board.dangerLineY);
    ctx.lineTo(board.wallRight - 8, board.dangerLineY);
    ctx.stroke();
    ctx.setLineDash([]);
    if (isWarn) {
      const labelW = 114;
      const lx = board.wallRight - labelW - 10;
      const ly = board.dangerLineY - 26;
      drawRoundedRectPath(ctx, lx, ly, labelW, 20, 10);
      ctx.fillStyle = SEASIDE_PALETTE.dangerRed;
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = '700 11px "PingFang SC", "Hiragino Sans GB", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`要满出来啦 ${Math.round(dangerRatio * 100)}%`, lx + labelW * 0.5, ly + 10.5);
    }
    ctx.restore();
  }
  drawAimPreview(ctx, engine) {
    if (engine.phase !== "playing") return;
    const spec = getTierSpec(engine.currentTier);
    const x = engine.aimX;
    const y = engine.board.dropY;
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = "rgba(36, 37, 55, 0.25)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + spec.radius + 4);
    ctx.lineTo(x, engine.board.floorY - 6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.save();
    const bob = Math.sin(engine.elapsedTime * 4.2) * 2.2;
    const readyScale = engine.canDrop() ? 1 : 0.72;
    ctx.globalAlpha = engine.canDrop() ? 1 : 0.48;
    ctx.translate(x, y + bob);
    ctx.scale(readyScale, readyScale);
    drawTierToken(ctx, engine.currentTier, spec.radius, this.sprites, {
      time: engine.elapsedTime
    });
    ctx.restore();
  }
  drawBodies(ctx, engine) {
    for (let i = 0; i < engine.bodies.length; i++) {
      const b = engine.bodies[i];
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.scale(b.scaleX, b.scaleY);
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = SEASIDE_PALETTE.ink;
      ctx.beginPath();
      ctx.arc(2, 4, b.radius * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawTierToken(ctx, b.tier, b.radius, this.sprites, {
        flashAlpha: b.flashTimer > 0 ? b.flashTimer / 0.26 : 0,
        time: engine.elapsedTime
      });
      ctx.restore();
    }
  }
  drawContainerFront(ctx, engine) {
    const { board } = engine;
    const wallW = 10;
    const topY = board.dangerLineY - 14;
    const h = board.floorY - topY + 8;
    drawRoundedRectPath(ctx, board.wallLeft - wallW, topY, wallW, h, 5);
    ctx.fillStyle = SEASIDE_PALETTE.pineWoodMid;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = SEASIDE_PALETTE.ink;
    ctx.stroke();
    drawRoundedRectPath(ctx, board.wallRight, topY, wallW, h, 5);
    ctx.fillStyle = SEASIDE_PALETTE.pineWoodMid;
    ctx.fill();
    ctx.stroke();
    drawRoundedRectPath(ctx, board.wallLeft - wallW - 2, board.floorY, board.wallRight - board.wallLeft + wallW * 2 + 4, 14, 7);
    ctx.fillStyle = SEASIDE_PALETTE.pineWoodDeep;
    ctx.fill();
    ctx.stroke();
  }
  drawParticles(ctx, particles) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      if (p.kind === "ring") {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.stroke();
      } else if (p.kind === "heart") {
        drawHeartPath(ctx, 0, 0, p.size);
        ctx.fillStyle = p.color;
        ctx.fill();
        if (p.strokeColor) {
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = p.strokeColor;
          ctx.stroke();
        }
      } else if (p.kind === "star") {
        drawStarPath(ctx, 0, 0, p.size, p.size * 0.45);
        ctx.fillStyle = p.color;
        ctx.fill();
        if (p.strokeColor) {
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = p.strokeColor;
          ctx.stroke();
        }
      } else if (p.kind === "bubble") {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#FFFFFF";
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      }
      ctx.restore();
    }
  }
  drawFloatingTexts(ctx, texts) {
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      const alpha = 1 - Math.pow(ft.life / ft.maxLife, 1.8);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `800 ${ft.fontSize}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4.5;
      ctx.lineJoin = "round";
      ctx.strokeStyle = ft.strokeColor;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
  drawBubbles(ctx, bubbles, board) {
    const innerPad = 8;
    const maxBoxW = Math.max(120, board.wallRight - board.wallLeft - innerPad * 2);
    const padLeft = 24;
    const padRight = 14;
    const maxTextW = maxBoxW - padLeft - padRight;
    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      const enter = Math.min(1, b.life / 0.16);
      const exit = b.life > b.maxLife - 0.35 ? Math.max(0, (b.maxLife - b.life) / 0.35) : 1;
      const alpha = enter * exit;
      const lift = (1 - enter) * 10;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 13px "PingFang SC", "Hiragino Sans GB", sans-serif';
      const label = `${b.speaker}：${b.text}`;
      const textWidth = Math.min(maxTextW, ctx.measureText(label).width);
      const boxW = Math.min(maxBoxW, Math.ceil(textWidth) + padLeft + padRight);
      const boxH = 32;
      const minBx = board.wallLeft + innerPad;
      const maxBx = board.wallRight - boxW - innerPad;
      const bx = Math.max(minBx, Math.min(maxBx, b.x - boxW * 0.5));
      const by = Math.max(18, b.y - boxH + lift - i * 38);
      drawRoundedRectPath(ctx, bx + 2, by + 3, boxW, boxH, 16);
      ctx.fillStyle = "rgba(36, 37, 55, 0.16)";
      ctx.fill();
      drawRoundedRectPath(ctx, bx, by, boxW, boxH, 16);
      ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = SEASIDE_PALETTE.ink;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx + 13, by + boxH * 0.5, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = b.accentColor;
      ctx.fill();
      ctx.fillStyle = SEASIDE_PALETTE.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + padLeft, by + boxH * 0.5 + 0.5, boxW - padLeft - padRight);
      ctx.restore();
    }
  }
}
const VERSION_SPECS = [
  { version: 1, totalData: 16, ecPerBlock: 10, groups: [{ count: 1, dataCodewords: 16 }], alignments: [] },
  { version: 2, totalData: 28, ecPerBlock: 16, groups: [{ count: 1, dataCodewords: 28 }], alignments: [6, 18] },
  { version: 3, totalData: 44, ecPerBlock: 26, groups: [{ count: 1, dataCodewords: 44 }], alignments: [6, 22] },
  { version: 4, totalData: 64, ecPerBlock: 18, groups: [{ count: 2, dataCodewords: 32 }], alignments: [6, 26] },
  { version: 5, totalData: 86, ecPerBlock: 24, groups: [{ count: 2, dataCodewords: 43 }], alignments: [6, 30] },
  { version: 6, totalData: 108, ecPerBlock: 16, groups: [{ count: 4, dataCodewords: 27 }], alignments: [6, 34] },
  { version: 7, totalData: 124, ecPerBlock: 18, groups: [{ count: 4, dataCodewords: 31 }], alignments: [6, 22, 38] },
  {
    version: 8,
    totalData: 154,
    ecPerBlock: 22,
    groups: [
      { count: 2, dataCodewords: 38 },
      { count: 2, dataCodewords: 39 }
    ],
    alignments: [6, 24, 42]
  },
  {
    version: 9,
    totalData: 182,
    ecPerBlock: 22,
    groups: [
      { count: 3, dataCodewords: 36 },
      { count: 2, dataCodewords: 37 }
    ],
    alignments: [6, 26, 46]
  },
  {
    version: 10,
    totalData: 216,
    ecPerBlock: 26,
    groups: [
      { count: 4, dataCodewords: 43 },
      { count: 1, dataCodewords: 44 }
    ],
    alignments: [6, 28, 50]
  }
];
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 285;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();
function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}
function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}
function rsComputeEcc(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}
function encodeFormatBits(mask) {
  const data = 0 << 3 | mask & 7;
  let rem = data << 10;
  for (let bit = 14; bit >= 10; bit--) {
    if (rem & 1 << bit) {
      rem ^= 1335 << bit - 10;
    }
  }
  return (data << 10 | rem) ^ 21522;
}
function encodeVersionBits(version) {
  let rem = version << 12;
  for (let bit = 17; bit >= 12; bit--) {
    if (rem & 1 << bit) {
      rem ^= 7973 << bit - 12;
    }
  }
  return version << 12 | rem;
}
function chooseVersion(byteLen) {
  for (const spec of VERSION_SPECS) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const totalBits = 4 + countBits + byteLen * 8;
    if (totalBits <= spec.totalData * 8) {
      return spec;
    }
  }
  return VERSION_SPECS[VERSION_SPECS.length - 1];
}
function buildCodewords(bytes, spec) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push(val >>> i & 1);
    }
  };
  const countBits = spec.version <= 9 ? 8 : 16;
  const maxBytes = Math.floor((spec.totalData * 8 - 4 - countBits) / 8);
  const payload = bytes.length > maxBytes ? bytes.subarray(0, maxBytes) : bytes;
  pushBits(4, 4);
  pushBits(payload.length, countBits);
  for (let i = 0; i < payload.length; i++) {
    pushBits(payload[i], 8);
  }
  const capBits = spec.totalData * 8;
  const term = Math.min(4, capBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const dataCw = new Uint8Array(spec.totalData);
  const nBytes = bits.length / 8;
  for (let i = 0; i < nBytes; i++) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = b << 1 | bits[i * 8 + k];
    dataCw[i] = b;
  }
  const pads = [236, 17];
  for (let i = nBytes, p = 0; i < spec.totalData; i++, p++) {
    dataCw[i] = pads[p & 1];
  }
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const g of spec.groups) {
    for (let i = 0; i < g.count; i++) {
      const blk = dataCw.subarray(offset, offset + g.dataCodewords);
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeEcc(blk, spec.ecPerBlock));
      offset += g.dataCodewords;
    }
  }
  const out = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      out.push(ec[i]);
    }
  }
  return new Uint8Array(out);
}
function maskBit(mask, r, c) {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return r * c % 2 + r * c % 3 === 0;
    case 6:
      return (r * c % 2 + r * c % 3) % 2 === 0;
    default:
      return ((r + c) % 2 + r * c % 3) % 2 === 0;
  }
}
function evaluatePenalty(m) {
  const n = m.length;
  let score = 0;
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (m[r][c] === m[r][c - 1]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (m[r][c] === m[r - 1][c]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  const isPatA = (get, start) => get(start) && !get(start + 1) && get(start + 2) && get(start + 3) && get(start + 4) && !get(start + 5) && get(start + 6) && !get(start + 7) && !get(start + 8) && !get(start + 9) && !get(start + 10);
  const isPatB = (get, start) => !get(start) && !get(start + 1) && !get(start + 2) && !get(start + 3) && get(start + 4) && !get(start + 5) && get(start + 6) && get(start + 7) && get(start + 8) && !get(start + 9) && get(start + 10);
  for (let r = 0; r < n; r++) {
    const row = (i) => m[r][i];
    for (let c = 0; c <= n - 11; c++) {
      if (isPatA(row, c) || isPatB(row, c)) score += 40;
    }
  }
  for (let c = 0; c < n; c++) {
    const col = (i) => m[i][c];
    for (let r = 0; r <= n - 11; r++) {
      if (isPatA(col, r) || isPatB(col, r)) score += 40;
    }
  }
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (m[r][c]) dark++;
    }
  }
  const pct = dark * 100 / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}
function encodeQrMatrix(text) {
  const utf8 = new TextEncoder().encode(text);
  const spec = chooseVersion(utf8.length);
  const size = 17 + spec.version * 4;
  const codewords = buildCodewords(utf8, spec);
  const isFunc = Array.from({ length: size }, () => Array(size).fill(false));
  const base = Array.from({ length: size }, () => Array(size).fill(false));
  const setFunc = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    isFunc[r][c] = true;
    base[r][c] = dark;
  };
  const drawFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = tr + dr;
        const c = tc + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }
  const al = spec.alignments;
  for (let i = 0; i < al.length; i++) {
    for (let j = 0; j < al.length; j++) {
      const cr = al[i];
      const cc = al[j];
      if (i === 0 && j === 0 || i === 0 && j === al.length - 1 || i === al.length - 1 && j === 0) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);
  if (spec.version >= 7) {
    const vBits = encodeVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const dark = (vBits >>> i & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + i % 3;
      setFunc(a, b, dark);
      setFunc(b, a, dark);
    }
  }
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = (codewords[bitIdx >>> 3] >>> 7 - (bitIdx & 7) & 1) === 1;
        }
        base[r][c] = dark;
        bitIdx++;
      }
    }
    upward = !upward;
  }
  let bestModules = base;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    const trial = base.map(
      (row, r) => row.map((val, c) => isFunc[r][c] ? val : val !== maskBit(mask, r, c))
    );
    const fmt = encodeFormatBits(mask);
    for (let i = 0; i <= 5; i++) trial[8][i] = (fmt >>> 14 - i & 1) === 1;
    trial[8][7] = (fmt >>> 8 & 1) === 1;
    trial[8][8] = (fmt >>> 7 & 1) === 1;
    trial[7][8] = (fmt >>> 6 & 1) === 1;
    for (let i = 0; i <= 5; i++) trial[5 - i][8] = (fmt >>> 5 - i & 1) === 1;
    for (let i = 0; i < 7; i++) trial[size - 1 - i][8] = (fmt >>> 14 - i & 1) === 1;
    for (let i = 0; i < 8; i++) trial[8][size - 8 + i] = (fmt >>> 7 - i & 1) === 1;
    const score = evaluatePenalty(trial);
    if (score < bestScore) {
      bestScore = score;
      bestModules = trial;
    }
  }
  return { size, version: spec.version, modules: bestModules };
}
const POSTER_WIDTH = 900;
const POSTER_HEIGHT = 1200;
const POSTER_QR_URL = "https://momoyu.dianmm.site/play/";
function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}
function isReady(img) {
  if (!img) return false;
  if (typeof img.complete === "boolean" && !img.complete) return false;
  return img.width > 0 && img.height > 0;
}
function renderRankPoster(ctx, snapshot, sprites, options) {
  const W = POSTER_WIDTH;
  const H = POSTER_HEIGHT;
  const rank = snapshot.rank;
  const maxSpec = getTierSpec(snapshot.maxTier);
  const dateText = options?.dateLabel || formatTodayLabel();
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, SEASIDE_PALETTE.skyTop);
  bg.addColorStop(0.32, SEASIDE_PALETTE.skyBottom);
  bg.addColorStop(0.5, SEASIDE_PALETTE.warmPaper);
  bg.addColorStop(1, "#F8E7C8");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255, 253, 245, 0.85)";
  drawCloud(ctx, 130, 92, 1.8);
  drawCloud(ctx, 760, 126, 1.5);
  const cardX = 48;
  const cardY = 48;
  const cardW = W - 96;
  const cardH = H - 96;
  roundRect(ctx, cardX + 10, cardY + 12, cardW, cardH, 34);
  ctx.fillStyle = "rgba(36, 37, 55, 0.16)";
  ctx.fill();
  roundRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  ctx.save();
  roundRect(ctx, cardX + 3, cardY + 3, cardW - 6, 224, 30);
  ctx.clip();
  const topGrad = ctx.createLinearGradient(0, cardY, 0, cardY + 224);
  topGrad.addColorStop(0, SEASIDE_PALETTE.skyTop);
  topGrad.addColorStop(1, "#DCF5FF");
  ctx.fillStyle = topGrad;
  ctx.fillRect(cardX, cardY, cardW, 224);
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + 224);
  for (let x = cardX; x <= cardX + cardW; x += 48) {
    ctx.quadraticCurveTo(x + 24, cardY + 194, x + 48, cardY + 216);
  }
  ctx.lineTo(cardX + cardW, cardY + 230);
  ctx.lineTo(cardX, cardY + 230);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  roundRect(ctx, W * 0.5 - 156, cardY + 34, 312, 42, 21);
  ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.font = '800 22px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("摸摸鱼 · 合成大摸鱼", W * 0.5, cardY + 56);
  ctx.font = '900 54px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.fillText("今日摸鱼段位证", W * 0.5, cardY + 132);
  ctx.font = '600 21px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillStyle = SEASIDE_PALETTE.pineInk;
  ctx.fillText(`海边工位签发 · ${dateText}`, W * 0.5, cardY + 182);
  const stageY = cardY + 232;
  const stageH = 264;
  roundRect(ctx, cardX + 38, stageY, cardW - 76, stageH, 28);
  const stageGrad = ctx.createLinearGradient(0, stageY, 0, stageY + stageH);
  stageGrad.addColorStop(0, "#EAF8FF");
  stageGrad.addColorStop(0.66, "#FFF7E4");
  stageGrad.addColorStop(1, SEASIDE_PALETTE.pineWood);
  ctx.fillStyle = stageGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  drawPosterCat(ctx, sprites.black, W * 0.5 - 196, stageY + 138, 174, "黑米", "#DFF5EA");
  drawPosterCat(ctx, sprites.ragdoll, W * 0.5, stageY + 124, 198, "奶盖", "#E3F2FD");
  drawPosterCat(ctx, sprites.calico, W * 0.5 + 196, stageY + 138, 174, "花卷", "#FFEAD2");
  ctx.save();
  ctx.translate(cardX + cardW - 102, stageY + 58);
  drawTierToken(ctx, snapshot.maxTier, 42, sprites, { time: 0 });
  ctx.restore();
  const rankY = stageY + stageH + 46;
  ctx.fillStyle = rank.accentColor;
  ctx.font = '900 42px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(rank.title, W * 0.5, rankY);
  ctx.fillStyle = SEASIDE_PALETTE.pineInk;
  ctx.font = '600 22px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText(rank.subtitle, W * 0.5, rankY + 42);
  const statY = rankY + 76;
  const statGap = 18;
  const statW = (cardW - 76 - statGap * 2) / 3;
  const statH = 128;
  drawStatCard(ctx, cardX + 38, statY, statW, statH, "本局得分", `${snapshot.score}`, SEASIDE_PALETTE.arcadeGold);
  drawStatCard(
    ctx,
    cardX + 38 + statW + statGap,
    statY,
    statW,
    statH,
    "最高合成",
    maxSpec.name,
    SEASIDE_PALETTE.mintGreen
  );
  drawStatCard(
    ctx,
    cardX + 38 + (statW + statGap) * 2,
    statY,
    statW,
    statH,
    "击败摸鱼搭子",
    `${rank.beatPercent}%`,
    "#FFD8C9"
  );
  drawStamp(ctx, cardX + cardW - 118, rankY + 12, rank.stamp);
  const codeBoxY = statY + statH + 22;
  const codeBoxH = 140;
  roundRect(ctx, cardX + 38, codeBoxY, cardW - 76, codeBoxH, 24);
  if (snapshot.redeemCode) {
    ctx.fillStyle = "#FFF3CC";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = SEASIDE_PALETTE.coralOrange;
    ctx.stroke();
    drawGiftVectorIcon(ctx, cardX + 68, codeBoxY + 32, 24);
    ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
    ctx.font = '800 22px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `已掉落限定海边配饰 · ${snapshot.redeemCode.accessoryName}`,
      cardX + 100,
      codeBoxY + 44
    );
    roundRect(ctx, cardX + 68, codeBoxY + 66, 268, 54, 16);
    ctx.fillStyle = SEASIDE_PALETTE.ink;
    ctx.fill();
    ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
    ctx.font = '900 34px "Menlo", "Monaco", monospace';
    ctx.textAlign = "center";
    ctx.fillText(snapshot.redeemCode.code, cardX + 68 + 134, codeBoxY + 95);
    ctx.fillStyle = SEASIDE_PALETTE.pineInk;
    ctx.font = '600 20px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("回桌面端伴侣面板即可佩戴", cardX + 356, codeBoxY + 84);
    ctx.fillText("给你的黑米 / 花卷 / 奶盖戴上", cardX + 356, codeBoxY + 112);
  } else {
    ctx.fillStyle = "#F6F1E5";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = "#B89B7A";
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = SEASIDE_PALETTE.pineInk;
    ctx.font = '800 24px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("再合成一步「奶盖」或「海边大猫皇」", W * 0.5, codeBoxY + 52);
    ctx.font = '600 20px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.fillStyle = "#82634F";
    ctx.fillText("即可掉落 6 位限定海边配饰兑换码（小墨镜 / 贝壳发卡 / 迷你泳圈）", W * 0.5, codeBoxY + 94);
  }
  const footH = 128;
  const footY = cardY + cardH - footH - 28;
  const footX = cardX + 38;
  const footW = cardW - 76;
  roundRect(ctx, footX, footY, footW, footH, 22);
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.fill();
  const textLeft = footX + 32;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.font = '800 24px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText("想把它养在电脑桌角？去官网领同款活猫", textLeft, footY + 38);
  ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
  ctx.font = '800 23px "Menlo", "PingFang SC", sans-serif';
  ctx.fillText("momoyu.dianmm.site", textLeft, footY + 74);
  ctx.fillStyle = "#BDEAFA";
  ctx.font = '600 17px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText("扫码直接来玩《合成大摸鱼》· 0 下载秒开", textLeft, footY + 104);
  const qrBoxSize = 108;
  const qrBoxX = footX + footW - qrBoxSize - 16;
  const qrBoxY = footY + Math.round((footH - qrBoxSize) * 0.5);
  drawPosterQrCode(ctx, POSTER_QR_URL, qrBoxX, qrBoxY, qrBoxSize);
  ctx.restore();
}
function drawPosterCat(ctx, sprite, cx, cy, size, name, haloColor) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy - 6, size * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = haloColor;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  if (isReady(sprite)) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy - 6, size * 0.45, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sprite, cx - size * 0.48, cy - size * 0.52, size * 0.96, size * 0.96);
    ctx.restore();
  }
  roundRect(ctx, cx - 44, cy + size * 0.34, 88, 30, 15);
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.font = '800 18px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, cx, cy + size * 0.34 + 16);
  ctx.restore();
}
function drawStatCard(ctx, x, y, w, h, label, value, badgeBg) {
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = "#FFFDF7";
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  roundRect(ctx, x + 16, y + 14, w - 32, 32, 16);
  ctx.fillStyle = badgeBg;
  ctx.fill();
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.font = '700 18px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w * 0.5, y + 31);
  const fontSize = value.length >= 5 ? 30 : 38;
  ctx.font = `900 ${fontSize}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.fillText(value, x + w * 0.5, y + 88);
}
function drawStamp(ctx, cx, cy, text) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.18);
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 94, 52, 0.12)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = SEASIDE_PALETTE.coralOrange;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
  ctx.font = '900 17px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 1);
  ctx.restore();
}
function drawGiftVectorIcon(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2.4;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  roundRect(ctx, 2, size * 0.36, size - 4, size * 0.6, 4);
  ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
  ctx.fill();
  ctx.stroke();
  roundRect(ctx, 0, size * 0.2, size, size * 0.22, 3);
  ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.2);
  ctx.lineTo(size * 0.5, size * 0.96);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(size * 0.34, size * 0.12, size * 0.16, size * 0.1, -0.35, 0, Math.PI * 2);
  ctx.ellipse(size * 0.66, size * 0.12, size * 0.16, size * 0.1, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
function drawPosterQrCode(ctx, url, x, y, boxSize) {
  const qr = encodeQrMatrix(url);
  roundRect(ctx, x, y, boxSize, boxSize, 12);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  const quietModules = 2;
  const totalModules = qr.size + quietModules * 2;
  const cell = Math.floor(boxSize / totalModules);
  const drawSize = cell * qr.size;
  const startX = Math.round(x + (boxSize - drawSize) * 0.5);
  const startY = Math.round(y + (boxSize - drawSize) * 0.5);
  ctx.fillStyle = "#111111";
  for (let r = 0; r < qr.size; r++) {
    const row = qr.modules[r];
    for (let c = 0; c < qr.size; c++) {
      if (row[c]) {
        ctx.fillRect(startX + c * cell, startY + r * cell, cell, cell);
      }
    }
  }
}
function drawCloud(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.arc(cx - 22 * s, cy + 5 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(cx, cy - 5 * s, 24 * s, 0, Math.PI * 2);
  ctx.arc(cx + 24 * s, cy + 5 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
}
function formatTodayLabel() {
  const now = /* @__PURE__ */ new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}.${m}.${d}`;
}
exports.DEFAULT_BOARD = DEFAULT_BOARD;
exports.DEFAULT_PHYSICS_CONFIG = DEFAULT_PHYSICS_CONFIG;
exports.MAX_TIER_LEVEL = MAX_TIER_LEVEL;
exports.MERGE_TIERS = MERGE_TIERS;
exports.MergeCatEngine = MergeCatEngine;
exports.MergeCatRenderer = MergeCatRenderer;
exports.POSTER_HEIGHT = POSTER_HEIGHT;
exports.POSTER_QR_URL = POSTER_QR_URL;
exports.POSTER_WIDTH = POSTER_WIDTH;
exports.SEASIDE_ACCESSORIES = SEASIDE_ACCESSORIES;
exports.SEASIDE_PALETTE = SEASIDE_PALETTE;
exports.SPAWN_MAX_TIER = SPAWN_MAX_TIER;
exports.applySquashImpulse = applySquashImpulse;
exports.createNoopSoundAdapter = createNoopSoundAdapter;
exports.createPhysicsBody = createPhysicsBody;
exports.drawTierToken = drawTierToken;
exports.evaluateRank = evaluateRank;
exports.generateRedeemCode = generateRedeemCode;
exports.getTierSpec = getTierSpec;
exports.pickSpawnTier = pickSpawnTier;
exports.renderRankPoster = renderRankPoster;
exports.stepPhysicsWorld = stepPhysicsWorld;
exports.verifyRedeemCode = verifyRedeemCode;
