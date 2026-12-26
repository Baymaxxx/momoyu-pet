/**
 * 摸摸鱼（Momoyu）集中式前端 Feature Flags（只隐藏入口，保留全部底层逻辑与用户数据）。
 * 规格基线：2026-12-16 08:32 最新修订版（精确隐藏 42 项：前端 31 项 + 托盘/窗口 11 项）。
 * 后续想恢复任意能力时，只需在此处切换对应开关即可一键恢复。
 */

export type CompanionViewId =
  | 'friends'
  | 'square'
  | 'cursor'
  | 'room'
  | 'group-room'
  | 'cats'
  | 'stamps'
  | 'add'
  | 'settings'
  | 'toolbox'
  | 'plugin';

/** 明确保留展示的 5 款百宝箱精选插件（按序展示）。 */
export const VISIBLE_TOOLBOX_PLUGIN_IDS = [
  'travel-frog',
  'offwork-clock',
  'workday-money-drawer',
  'lunch-wheel',
  'desk-weather',
] as const;

/** 拍板先隐藏的 8 款百宝箱插件（底层模块、KV 与数据均保留不删）。 */
export const HIDDEN_TOOLBOX_PLUGIN_IDS = [
  'cat-habit-rpg',
  'cat-image-studio',
  'paper-pdf-workshop',
  'warm-receipt-maker',
  'warm-card-studio',
  'room-layout-sim',
  'focus-timer',
  'desk-calendar',
] as const;

const HIDDEN_TOOLBOX_PLUGIN_SET = new Set<string>(HIDDEN_TOOLBOX_PLUGIN_IDS);

export const FEATURE_FLAGS = {
  // === A. 伴侣面板 · 顶栏与底栏 ===
  /** #1 顶栏 12 位随机 ID 与「双击猫可唤出」说明（#header-status-line） */
  headerStatusLine: false,
  /** #2 顶栏「置顶窗口」图钉按钮（#btn-header-pin） */
  headerPinButton: false,
  /** #3 顶部「开机自动叫醒小猫」引导横条（#cp-autostart-nudge） */
  autostartNudge: false,
  /** #4 顶部「周五~周日暖纸周报」折叠横条（#cp-weekly-fold） */
  weeklyFoldBar: false,
  /** #5 底部 24px「本地静默陪伴 · 0 打扰 0 上传」信任条（#cp-trust-strip） */
  trustStrip: false,
  /** 版本、检查更新、退出统一移入设置 */
  footerBar: false,

  // === B. 伴侣面板 · 一级主 Tab（极简 3 栏：搭子 / 我的猫 / 百宝箱；广场迁入百宝箱） ===
  /** 一级 Tab「广场」（#tab-btn-square）已迁入「百宝箱」置顶入口 */
  squareTopTab: false,
  /** 按 08:31 修订保留：一级 Tab「百宝箱」（#tab-btn-toolbox） */
  toolboxTab: true,

  // === C. Tab 1 · 搭子与串门聊天室（3 项隐藏） ===
  /** #6 小猫快讯（热更运营横幅） */
  friendsHotBanner: false,
  /** #7 新手陪练「小橘官猫」 */
  friendsCoachCat: false,
  /** #8 「身边没人养猫？来猫友群领一个搭子」横条（#btn-friends-community-entry） */
  friendsCommunityEntry: false,
  /** 明确保留：设置页里的「猫友群 & 小猫许愿箱」（#btn-settings-community-entry） */
  settingsCommunityEntry: true,

  // === D. Tab 2 · 猫猫广场（3 项隐藏） ===
  /** #9 广场「网页版 ↗」外链按钮 */
  squareWebLink: false,
  /** #10 广场猫卡「官方样板」徽章 */
  squareOfficialBadge: false,
  /** #11 广场猫卡灰色「安静晒猫」占位按钮（隐藏后剩余 2 按钮自动 2 列均分） */
  squareQuietPlaceholder: false,

  // === E. Tab 3 · 百宝箱顶部噪音框架（4 项隐藏）+ 其余 8 款插件（8 项隐藏） ===
  /** #12 百宝箱搜索框 & 拖拽「整理排序」 */
  toolboxSearchAndArrange: false,
  /** #13 百宝箱 5 枚分类胶囊 */
  toolboxCategoryPills: false,
  /** #14 百宝箱「剪贴板秒压提示条」 */
  toolboxClipboardTip: false,
  /** #15 百宝箱「桌宠动态状态条」 */
  toolboxStatusStrips: false,
  /** #16-#23 隐藏其余 8 款插件（仅展示 5 款精选） */
  restrictToolboxToFeaturedPlugins: true,

  // === F. Tab 4 · 我的猫 & 贝壳阵营（6 项隐藏） ===
  /** #24 档案卡内 4 枚能力标签（collectCatCapabilities 展示区） */
  catProfileCapabilities: false,
  /** #25 桌搭：猫咪身材 3 档（修长 / 幼猫 / 圆润） */
  catBodyPresetSelector: false,
  /** #26 「海边贝壳礼盒 · 三猫阵营 & 9 项邮票」入口卡 */
  catShellGrowthEntry: false,
  /** #27 二级页：海边贝壳盲盒 + 3 合 1 熔炉 + 保底 */
  shellLootBoxPage: false,
  /** #28 二级页：三猫极轻周阵营赛 & 战报卡 */
  catFactionsPage: false,
  /** #29 二级页：9 项成长邮票墙（同时禁用 stamps 路由入口） */
  growthStampsPage: false,

  // === G. 设置页（2 项隐藏） ===
  /** #30 剪贴板一键压图（办公，含「立即压」与快捷键设置行，后台静默不触发） */
  settingsClipboardCompress: false,
  /** #31 直播源复制在高级设置中独立开放，不开启原生采集窗口 */
  settingsObsCard: true,

  // === I. 桌面端独立窗口入口（与 Rust 端 feature_flags.rs 保持一致） ===
  /** #41 历史独立衣橱（wardrobe.html） */
  legacyWardrobeWindow: false,
  /** #42 OBS 直播透明源（obs.html） */
  obsWindow: false,
} as const;

export function isToolboxPluginVisible(pluginId: string | null | undefined): boolean {
  if (!pluginId) return false;
  if (!FEATURE_FLAGS.restrictToolboxToFeaturedPlugins) return true;
  return !HIDDEN_TOOLBOX_PLUGIN_SET.has(pluginId);
}

export function filterVisibleToolboxPlugins<T extends { id: string }>(items: readonly T[]): T[] {
  if (!FEATURE_FLAGS.restrictToolboxToFeaturedPlugins) return [...items];
  return items.filter((item) => isToolboxPluginVisible(item.id));
}

export function getVisibleEnabledPluginIds(enabledIds: readonly string[]): string[] {
  return enabledIds.filter((id) => isToolboxPluginVisible(id));
}

export function isStampsRouteEnabled(): boolean {
  return (
    FEATURE_FLAGS.growthStampsPage ||
    FEATURE_FLAGS.shellLootBoxPage ||
    FEATURE_FLAGS.catFactionsPage
  );
}

/**
 * 路由安全回落：
 * - `stamps` 被隐藏时自动安全回落到 `cats`
 * - `toolbox` 被隐藏时自动安全回落到 `friends`
 * - `plugin` 指向被隐藏插件（或空 ID）时安全回落到 `toolbox`（若 toolbox 也隐藏则回落到 `friends`）
 */
export function resolveSafeCompanionView(
  view: string | null | undefined,
  pluginId?: string | null,
): CompanionViewId {
  const safeToolboxFallback: CompanionViewId = FEATURE_FLAGS.toolboxTab ? 'toolbox' : 'friends';
  if (view === 'stamps') {
    return isStampsRouteEnabled() ? 'stamps' : 'cats';
  }
  if (view === 'toolbox') {
    return safeToolboxFallback;
  }
  if (view === 'plugin') {
    if (!FEATURE_FLAGS.toolboxTab) return 'friends';
    return isToolboxPluginVisible(pluginId) ? 'plugin' : 'toolbox';
  }
  if (
    view === 'friends' ||
    view === 'square' ||
    view === 'cursor' ||
    view === 'room' ||
    view === 'group-room' ||
    view === 'cats' ||
    view === 'add' ||
    view === 'settings'
  ) {
    return view;
  }
  return 'friends';
}
