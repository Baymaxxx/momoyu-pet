import { getStickerMetaById, getStickerMetaByLabel, type StickerMetaEntry } from './stickerMeta';

export type FaceExprType =
  | 'hollow'        // 放空/灵魂出窍
  | 'deadpan'       // 冷漠死鱼眼/高冷
  | 'frantic'       // 狂敲键盘/焦急
  | 'wide_shock'    // 巨瞳地震/震惊
  | 'cool_shades'   // 墨镜耍酷
  | 'smug'          // 轻蔑/斜睨/得意/坏笑
  | 'angry_puff'    // 炸毛/怒气
  | 'dizzy_spiral'  // 旋转蚊香眼/过载
  | 'cozy_bliss'    // 弯月眯眼/惬意
  | 'sparkle_star'; // 星眼/发财眼/干饭/好耶

export type EarPoseType = 'normal' | 'flat' | 'perk' | 'droop';

export type BodyAnimType =
  | 'slump_float'   // 瘫平放空
  | 'hold_sign'     // 单爪举牌
  | 'mash_keys'     // 高频狂敲键盘
  | 'quake_zoom'    // 瞳孔震颤前倾
  | 'cross_arms'    // 双爪胸前打叉
  | 'dash_sprint'   // 前倾冲刺
  | 'tilt_chin'     // 歪头托腮轻晃
  | 'flat_pancake'  // 压扁成猫饼+颤抖竖大拇指
  | 'puff_shake'    // 炸毛膨胀高频抖
  | 'steam_bob'     // 过载冒烟晃动
  | 'polite_wave'   // 优雅偏头连摆手
  | 'sip_sway'      // 端拿铁惬意摇摆
  | 'cover_mouth'   // 翻白眼捂嘴叹气
  | 'facepalm_lean' // 歪身扶额
  | 'cool_thumb'    // 淡定不动比迷你赞
  | 'hug_treasure'  // 双爪紧抱元宝微抖
  | 'eat_melon'     // 前倾捧西瓜咔嚓吃瓜
  | 'kick_alarm'    // 后仰猛蹬飞踢
  | 'rub_paws'      // 鬼祟快速搓爪
  | 'peek_hide'     // 下缩藏键盘后偷瞄
  | 'fork_hop'      // 叼鱼干举叉欢快小跳
  | 'lift_cup'      // 双爪高举水杯摇晃
  | 'double_jump'   // 原地二段高跳比耶
  | 'toss_papers';  // 得意甩尾向后抛纸

export type PropId =
  | 'ghost_soul'
  | 'read_no_reply_sign'
  | 'sweat_blur_keys'
  | 'cat_strip_treat'
  | 'cool_sunglasses'
  | 'offwork_backpack'
  | 'smug_chin_spark'
  | 'tremble_thumb'
  | 'fur_lightning'
  | 'overload_steam'
  | 'polite_decline_wave'
  | 'warm_latte_cup'
  | 'sigh_puff'
  | 'mini_rain_cloud'
  | 'tiny_gold_thumb'
  | 'gold_fish_ingot'
  | 'watermelon_slice'
  | 'flying_alarm_clock'
  | 'mischief_sparks'
  | 'peek_keyboard_edge'
  | 'fish_and_fork'
  | 'giant_straw_cup'
  | 'victory_confetti'
  | 'flying_work_papers';

export type PropAnchor = 'head' | 'paws' | 'mouth' | 'back' | 'around';

export type ParticleKind =
  | 'soul_wisp'
  | 'sigh_cloud'
  | 'sweat_burst'
  | 'shock_lines'
  | 'cool_glint'
  | 'speed_lines'
  | 'smug_dots'
  | 'mini_thumb_stars'
  | 'lightning_zaps'
  | 'steam_puffs'
  | 'gentle_petals'
  | 'coffee_steam'
  | 'eye_roll_puff'
  | 'rain_drops'
  | 'gold_sparkles'
  | 'coin_sparkles'
  | 'melon_crunch'
  | 'impact_stars'
  | 'purple_sparks'
  | 'peek_glint'
  | 'food_hearts'
  | 'water_droplets'
  | 'confetti_stars'
  | 'paper_flutter';

export interface StickerPerformanceScript {
  id: string;
  faceExpr: FaceExprType;
  earPose: EarPoseType;
  bodyAnim: BodyAnimType;
  propId: PropId;
  propAnchor: PropAnchor;
  speechText: string;
  accentColor: string;
  particles: ParticleKind;
  durationMs: number;
}

export const DEFAULT_STICKER_PERFORMANCE_DURATION_MS = 3600;

export const STICKER_PERFORMANCE_SCRIPTS: readonly StickerPerformanceScript[] = [
  {
    id: '01',
    faceExpr: 'hollow',
    earPose: 'droop',
    bodyAnim: 'slump_float',
    propId: 'ghost_soul',
    propAnchor: 'head',
    speechText: '灵魂已跑',
    accentColor: '#8FB8E8',
    particles: 'soul_wisp',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '02',
    faceExpr: 'deadpan',
    earPose: 'flat',
    bodyAnim: 'hold_sign',
    propId: 'read_no_reply_sign',
    propAnchor: 'paws',
    speechText: '已读不回',
    accentColor: '#A99C8E',
    particles: 'sigh_cloud',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '03',
    faceExpr: 'frantic',
    earPose: 'perk',
    bodyAnim: 'mash_keys',
    propId: 'sweat_blur_keys',
    propAnchor: 'paws',
    speechText: '在改了！',
    accentColor: '#FF8C42',
    particles: 'sweat_burst',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '04',
    faceExpr: 'wide_shock',
    earPose: 'perk',
    bodyAnim: 'quake_zoom',
    propId: 'cat_strip_treat',
    propAnchor: 'around',
    speechText: '瞳孔地震',
    accentColor: '#FF7A59',
    particles: 'shock_lines',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '05',
    faceExpr: 'cool_shades',
    earPose: 'normal',
    bodyAnim: 'cross_arms',
    propId: 'cool_sunglasses',
    propAnchor: 'head',
    speechText: '别cue我',
    accentColor: '#4E5D78',
    particles: 'cool_glint',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '06',
    faceExpr: 'sparkle_star',
    earPose: 'perk',
    bodyAnim: 'dash_sprint',
    propId: 'offwork_backpack',
    propAnchor: 'back',
    speechText: '下班瞬移',
    accentColor: '#FF9248',
    particles: 'speed_lines',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '07',
    faceExpr: 'smug',
    earPose: 'normal',
    bodyAnim: 'tilt_chin',
    propId: 'smug_chin_spark',
    propAnchor: 'paws',
    speechText: '就这？',
    accentColor: '#C59B6D',
    particles: 'smug_dots',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '08',
    faceExpr: 'deadpan',
    earPose: 'droop',
    bodyAnim: 'flat_pancake',
    propId: 'tremble_thumb',
    propAnchor: 'paws',
    speechText: '收到不想干',
    accentColor: '#D6A46E',
    particles: 'mini_thumb_stars',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '09',
    faceExpr: 'angry_puff',
    earPose: 'flat',
    bodyAnim: 'puff_shake',
    propId: 'fur_lightning',
    propAnchor: 'around',
    speechText: '原地炸毛',
    accentColor: '#FF6B4A',
    particles: 'lightning_zaps',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '10',
    faceExpr: 'dizzy_spiral',
    earPose: 'droop',
    bodyAnim: 'steam_bob',
    propId: 'overload_steam',
    propAnchor: 'head',
    speechText: '大脑过载',
    accentColor: '#FF7D6B',
    particles: 'steam_puffs',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '11',
    faceExpr: 'cozy_bliss',
    earPose: 'normal',
    bodyAnim: 'polite_wave',
    propId: 'polite_decline_wave',
    propAnchor: 'paws',
    speechText: '婉拒了哈',
    accentColor: '#E59BB0',
    particles: 'gentle_petals',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '12',
    faceExpr: 'cozy_bliss',
    earPose: 'normal',
    bodyAnim: 'sip_sway',
    propId: 'warm_latte_cup',
    propAnchor: 'paws',
    speechText: '优雅摸鱼',
    accentColor: '#C98A5B',
    particles: 'coffee_steam',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '13',
    faceExpr: 'smug',
    earPose: 'flat',
    bodyAnim: 'cover_mouth',
    propId: 'sigh_puff',
    propAnchor: 'mouth',
    speechText: '谁问你了',
    accentColor: '#B59AA6',
    particles: 'eye_roll_puff',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '14',
    faceExpr: 'hollow',
    earPose: 'droop',
    bodyAnim: 'facepalm_lean',
    propId: 'mini_rain_cloud',
    propAnchor: 'head',
    speechText: '本喵累了',
    accentColor: '#8CA0B8',
    particles: 'rain_drops',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '15',
    faceExpr: 'deadpan',
    earPose: 'normal',
    bodyAnim: 'cool_thumb',
    propId: 'tiny_gold_thumb',
    propAnchor: 'paws',
    speechText: '点赞但高冷',
    accentColor: '#F2BF4E',
    particles: 'gold_sparkles',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '16',
    faceExpr: 'sparkle_star',
    earPose: 'perk',
    bodyAnim: 'hug_treasure',
    propId: 'gold_fish_ingot',
    propAnchor: 'paws',
    speechText: '加钱就行',
    accentColor: '#F5B82E',
    particles: 'coin_sparkles',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '17',
    faceExpr: 'cozy_bliss',
    earPose: 'perk',
    bodyAnim: 'eat_melon',
    propId: 'watermelon_slice',
    propAnchor: 'mouth',
    speechText: '前排吃瓜',
    accentColor: '#F25C54',
    particles: 'melon_crunch',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '18',
    faceExpr: 'angry_puff',
    earPose: 'flat',
    bodyAnim: 'kick_alarm',
    propId: 'flying_alarm_clock',
    propAnchor: 'around',
    speechText: '踹飞闹钟',
    accentColor: '#EF5350',
    particles: 'impact_stars',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '19',
    faceExpr: 'smug',
    earPose: 'perk',
    bodyAnim: 'rub_paws',
    propId: 'mischief_sparks',
    propAnchor: 'paws',
    speechText: '搓爪搞事',
    accentColor: '#9C6ADE',
    particles: 'purple_sparks',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '20',
    faceExpr: 'cozy_bliss',
    earPose: 'perk',
    bodyAnim: 'peek_hide',
    propId: 'peek_keyboard_edge',
    propAnchor: 'around',
    speechText: '暗中观察',
    accentColor: '#242537',
    particles: 'peek_glint',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '21',
    faceExpr: 'sparkle_star',
    earPose: 'perk',
    bodyAnim: 'fork_hop',
    propId: 'fish_and_fork',
    propAnchor: 'mouth',
    speechText: '干饭第一',
    accentColor: '#FF9E44',
    particles: 'food_hearts',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '22',
    faceExpr: 'cozy_bliss',
    earPose: 'perk',
    bodyAnim: 'lift_cup',
    propId: 'giant_straw_cup',
    propAnchor: 'paws',
    speechText: '快去喝水',
    accentColor: '#5BB6E5',
    particles: 'water_droplets',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '23',
    faceExpr: 'sparkle_star',
    earPose: 'perk',
    bodyAnim: 'double_jump',
    propId: 'victory_confetti',
    propAnchor: 'around',
    speechText: '好耶！',
    accentColor: '#FFCF45',
    particles: 'confetti_stars',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
  {
    id: '24',
    faceExpr: 'smug',
    earPose: 'normal',
    bodyAnim: 'toss_papers',
    propId: 'flying_work_papers',
    propAnchor: 'back',
    speechText: '明天再说',
    accentColor: '#8FB2C9',
    particles: 'paper_flutter',
    durationMs: DEFAULT_STICKER_PERFORMANCE_DURATION_MS,
  },
] as const;

const SCRIPT_BY_ID = new Map<string, StickerPerformanceScript>(
  STICKER_PERFORMANCE_SCRIPTS.map((script) => [script.id, script]),
);

/**
 * Normalize sticker IDs from V2 (`01`..`24`), legacy V1 (`01`..`16`),
 * prefixed forms (`momoyu-ip-v2:01`, `momoyu-ip-v1:07`, `sticker-09`, `v2_12`, `3`),
 * or label strings into a canonical V2 `StickerPerformanceScript`.
 */
export function normalizeStickerScriptId(rawId: string | null | undefined): string | null {
  if (!rawId) return null;
  const trimmed = String(rawId).trim();
  if (!trimmed) return null;

  if (SCRIPT_BY_ID.has(trimmed)) return trimmed;

  // Handle prefixed forms like "momoyu-ip-v2:01", "momoyu-ip-v1/05", "v2-12", "sticker_03", "7"
  const tailMatch = trimmed.match(/(?:^|[:/_-])(\d{1,2})$/);
  if (tailMatch) {
    const num = Number(tailMatch[1]);
    if (Number.isInteger(num) && num >= 1 && num <= 24) {
      const padded = String(num).padStart(2, '0');
      if (SCRIPT_BY_ID.has(padded)) return padded;
    }
  }

  // Fallback to meta lookup by id or label (including legacy V1 labels)
  const meta: StickerMetaEntry | null =
    getStickerMetaById(trimmed) ?? getStickerMetaByLabel(trimmed);
  if (meta && SCRIPT_BY_ID.has(meta.id)) {
    return meta.id;
  }

  return null;
}

export function resolveStickerPerformanceScript(
  id: string | null | undefined,
): StickerPerformanceScript | null {
  const normalized = normalizeStickerScriptId(id);
  if (!normalized) return null;
  return SCRIPT_BY_ID.get(normalized) ?? null;
}
