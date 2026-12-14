/**
 * 《合成大摸鱼》8 阶合成链、海边工位色板与三猫官方定名配置
 * 官方定名唯一锁定：黑米（小黑）、花卷（三花）、奶盖（布偶）
 */
import type { BoardDimensions, RankInfo, TierSpec } from './types.ts';

/** 与官网「像素海边工位」1:1 同源色板 */
export const SEASIDE_PALETTE = {
  skyTop: '#92D7FA',
  skyBottom: '#BDEAFA',
  seaDeep: '#6FC2F0',
  seaFoam: '#E8F9FF',
  warmPaper: '#FFF9EC',
  warmPaperBright: '#FFFDF5',
  pineWood: '#FFE6B3',
  pineWoodMid: '#F5CE87',
  pineWoodDeep: '#D6A05C',
  pineInk: '#653D29',
  ink: '#242537',
  arcadeGold: '#FFCF45',
  coralOrange: '#FF5E34',
  mintGreen: '#A4EFC8',
  mintDeep: '#12613F',
  stickerWhite: '#FFFDF6',
  dangerRed: '#E94B3C',
  // 三猫色板基准（来自 VISUAL_BIBLE.md）
  blackCoat: '#3C3834',
  blackOutline: '#2F2621',
  blackMintEye: '#9FC7A5',
  calicoCream: '#FFFAF3',
  calicoOrange: '#EFB480',
  calicoCocoa: '#775B4A',
  calicoOutline: '#614435',
  ragdollIvory: '#FEFAED',
  ragdollSeal: '#BC9F8B',
  ragdollOutline: '#513E32',
  ragdollBlue: '#6D8DA7',
} as const;

/** 标准逻辑画布尺寸（9:12.5 竖屏比例，桌面与手机等比缩放） */
export const DEFAULT_BOARD: BoardDimensions = {
  width: 420,
  height: 580,
  wallLeft: 24,
  wallRight: 396,
  floorY: 548,
  dangerLineY: 118,
  dropY: 56,
};

/** 8 阶合成链（半径递增，总宽度 372px，最大 8 阶直径 192px 可稳稳堆叠） */
export const MERGE_TIERS: readonly TierSpec[] = [
  {
    level: 1,
    id: 'dried-fish',
    name: '小鱼干',
    shortName: '鱼干',
    badge: '1阶',
    radius: 21,
    mass: 1.0,
    score: 2,
    kind: 'dried-fish',
    bgFill: '#FFF3D1',
    bgHighlight: '#FFFDF4',
    ringColor: '#F3C06B',
    outlineColor: '#5B3E2B',
    soundEffect: 'drop',
    bubbles: ['咔嚓！开胃小鱼干～'],
  },
  {
    level: 2,
    id: 'yarn-ball',
    name: '毛线球',
    shortName: '毛线',
    badge: '2阶',
    radius: 28,
    mass: 1.5,
    score: 6,
    kind: 'yarn-ball',
    bgFill: '#FFE0D4',
    bgHighlight: '#FFF4EE',
    ringColor: '#F69987',
    outlineColor: '#5B3E2B',
    soundEffect: 'merge',
    bubbles: ['滚呀滚，滚走烦恼～'],
  },
  {
    level: 3,
    id: 'keycap',
    name: '机械键帽',
    shortName: '键帽',
    badge: '3阶',
    radius: 36,
    mass: 2.2,
    score: 14,
    kind: 'keycap',
    bgFill: '#FFE8B8',
    bgHighlight: '#FFF8E6',
    ringColor: '#FF865B',
    outlineColor: '#242537',
    soundEffect: 'thock',
    bubbles: ['哒哒哒，脆响解压！'],
  },
  {
    level: 4,
    id: 'cardboard-box',
    name: '快递纸箱',
    shortName: '纸箱',
    badge: '4阶',
    radius: 45,
    mass: 3.1,
    score: 30,
    kind: 'cardboard-box',
    bgFill: '#F8DFB4',
    bgHighlight: '#FFF3DC',
    ringColor: '#D6A05C',
    outlineColor: '#5B3E2B',
    soundEffect: 'merge',
    bubbles: ['有纸箱就会长出猫！'],
  },
  {
    level: 5,
    id: 'heimi',
    name: '黑米',
    shortName: '黑米',
    badge: '5阶',
    radius: 56,
    mass: 4.4,
    score: 65,
    kind: 'cat-black',
    species: 'black',
    bgFill: '#DFF5EA',
    bgHighlight: '#F4FCF8',
    ringColor: '#9FC7A5',
    outlineColor: '#2F2621',
    soundEffect: 'purr',
    bubbles: [
      '收到，先眯一会',
      '精神离职中…',
      '这海风吹得刚好打盹',
      '体面摆烂，从我做起',
    ],
  },
  {
    level: 6,
    id: 'huajuan',
    name: '花卷',
    shortName: '花卷',
    badge: '6阶',
    radius: 68,
    mass: 6.0,
    score: 140,
    kind: 'cat-calico',
    species: 'calico',
    bgFill: '#FFEAD2',
    bgHighlight: '#FFF8EE',
    ringColor: '#EFB480',
    outlineColor: '#614435',
    soundEffect: 'meow',
    bubbles: [
      '戳戳搭子！',
      '今天不想卷！',
      '咪呜！小鱼干交出来！',
      '一起海边晒太阳去！',
    ],
  },
  {
    level: 7,
    id: 'naigai',
    name: '奶盖',
    shortName: '奶盖',
    badge: '7阶',
    radius: 82,
    mass: 8.2,
    score: 300,
    kind: 'cat-ragdoll',
    species: 'ragdoll',
    bgFill: '#E3F2FD',
    bgHighlight: '#F7FBFF',
    ringColor: '#8FB9D8',
    outlineColor: '#513E32',
    soundEffect: 'purr',
    bubbles: [
      '贴贴～辛苦啦',
      '摸摸就不累了',
      '呼噜呼噜给你充电～',
      '软乎乎的奶盖来陪你啦',
    ],
  },
  {
    level: 8,
    id: 'seaside-emperor',
    name: '海边大猫皇',
    shortName: '大猫皇',
    badge: '终极',
    radius: 96,
    mass: 11.5,
    score: 800,
    kind: 'seaside-emperor',
    bgFill: '#FFF0B8',
    bgHighlight: '#FFFCEB',
    ringColor: '#FFCF45',
    outlineColor: '#242537',
    soundEffect: 'fanfare',
    bubbles: [
      '黑米×花卷×奶盖三猫合体！海边大猫皇驾到！',
      '恭喜登顶！三猫软垫全家福送你海边限定礼！',
    ],
  },
] as const;

export const MAX_TIER_LEVEL = MERGE_TIERS.length;
/** 投放球仅在 1~4 阶随机（小鱼干、毛线球、机械键帽、快递纸箱），保证合成爽感 */
export const SPAWN_MAX_TIER = 4;

export function getTierSpec(level: number): TierSpec {
  const clamped = Math.max(1, Math.min(MAX_TIER_LEVEL, Math.round(level)));
  return MERGE_TIERS[clamped - 1];
}

/** 权重抽球：越低阶概率略高，保持节奏轻快 */
const SPAWN_WEIGHTS: readonly { tier: number; weight: number }[] = [
  { tier: 1, weight: 0.36 },
  { tier: 2, weight: 0.31 },
  { tier: 3, weight: 0.21 },
  { tier: 4, weight: 0.12 },
];

export function pickSpawnTier(rng: () => number = Math.random): number {
  const r = Math.max(0, Math.min(0.999999, rng()));
  let acc = 0;
  for (const item of SPAWN_WEIGHTS) {
    acc += item.weight;
    if (r < acc) return item.tier;
  }
  return 1;
}

/** 结算段位体系（100% 纯爱猫情绪价值） */
interface RankRule {
  readonly id: string;
  readonly minScore: number;
  readonly minTier: number;
  readonly title: string;
  readonly subtitle: string;
  readonly stamp: string;
  readonly accentColor: string;
}

const RANK_RULES: readonly RankRule[] = [
  {
    id: 'emperor',
    minScore: 1800,
    minTier: 8,
    title: '海边大猫皇御用铲屎官',
    subtitle: '黑米、花卷、奶盖全员软垫贴贴认证',
    stamp: '满级猫缘',
    accentColor: '#FF5E34',
  },
  {
    id: 'naigai-guardian',
    minScore: 950,
    minTier: 7,
    title: '奶盖贴贴首席呼噜师',
    subtitle: '把软糯奶盖抱在海边桌角慢慢晒太阳',
    stamp: '治愈大师',
    accentColor: '#5B95C4',
  },
  {
    id: 'huajuan-buddy',
    minScore: 480,
    minTier: 6,
    title: '花卷反内卷金牌搭子',
    subtitle: '和炸毛花卷一起把今天过得松弛又开心',
    stamp: '元气搭子',
    accentColor: '#E88B4D',
  },
  {
    id: 'heimi-master',
    minScore: 200,
    minTier: 5,
    title: '黑米体面摸鱼鉴赏家',
    subtitle: '跟着瞌睡黑米学会了海风午休的艺术',
    stamp: '松弛认证',
    accentColor: '#2E8B63',
  },
  {
    id: 'box-collector',
    minScore: 80,
    minTier: 4,
    title: '海边纸箱召唤见习生',
    subtitle: '纸箱已经摆好，黑米正在赶来躺平的路上',
    stamp: '萌新撸猫',
    accentColor: '#C5853E',
  },
  {
    id: 'fish-starter',
    minScore: 0,
    minTier: 1,
    title: '小鱼干投喂实习猫奴',
    subtitle: '每一颗小鱼干都是遇见三猫的开始',
    stamp: '初来乍到',
    accentColor: '#7A5B47',
  },
];

export function evaluateRank(score: number, maxTier: number): RankInfo {
  const matched =
    RANK_RULES.find((rule) => score >= rule.minScore || maxTier >= rule.minTier) ||
    RANK_RULES[RANK_RULES.length - 1];

  // 平滑计算「击败全网摸鱼搭子百分比」，范围 18% ~ 99%
  const scoreFactor = 1 - Math.exp(-Math.max(0, score) / 720);
  const tierBonus = Math.max(0, maxTier - 1) * 0.035;
  const rawPct = Math.round(Math.min(99, Math.max(18, 18 + scoreFactor * 66 + tierBonus * 100)));

  return {
    id: matched.id,
    title: matched.title,
    subtitle: matched.subtitle,
    stamp: matched.stamp,
    beatPercent: rawPct,
    accentColor: matched.accentColor,
  };
}
