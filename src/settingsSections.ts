export type SettingsCardId = 'general' | 'version' | 'passport' | 'obs';

export type SettingsCollapsibleSectionId = 'passport' | 'obs';

export interface SettingsCollapsibleState {
  passport: boolean;
  obs: boolean;
}

/**
 * Canonical vertical order of cards inside the Companion Settings view:
 * 1. General everyday settings (theme, sound, pin, autostart, meeting hide, hotkeys, scale)
 * 2. Version & manual update card
 * 3. Cat passport backup code (collapsed by default, above OBS widget)
 * 4. OBS live streaming widget (collapsed by default, always at the very bottom)
 */
export const SETTINGS_CARD_ORDER: readonly SettingsCardId[] = [
  'general',
  'version',
  'passport',
  'obs',
] as const;

export function createDefaultSettingsCollapsibleState(): SettingsCollapsibleState {
  return {
    passport: false,
    obs: false,
  };
}

export function toggleSettingsCollapsibleSection(
  state: SettingsCollapsibleState,
  id: SettingsCollapsibleSectionId,
): SettingsCollapsibleState {
  return {
    ...state,
    [id]: !state[id],
  };
}

export interface SettingsCollapsibleMeta {
  id: SettingsCollapsibleSectionId;
  cardId: string;
  toggleId: string;
  panelId: string;
  title: string;
  hint: string;
  badgeText: string;
  badgeTone: 'muted' | 'green';
}

export function buildSettingsCollapsibleMeta(
  id: SettingsCollapsibleSectionId,
  opts: {
    obsEnabled?: boolean;
    obsAspect?: '16x9' | '9x16';
  } = {},
): SettingsCollapsibleMeta {
  if (id === 'passport') {
    return {
      id: 'passport',
      cardId: 'cp-settings-passport-card',
      toggleId: 'btn-toggle-settings-passport',
      panelId: 'cp-settings-passport-body',
      title: '小猫护照备份码',
      hint: '换电脑 10 秒无缝漫游，免注册同步',
      badgeText: '换机漫游',
      badgeTone: 'muted',
    };
  }

  const isObsOn = Boolean(opts.obsEnabled);
  const aspectLabel = opts.obsAspect === '9x16' ? '竖屏 9:16' : '横屏 16:9';
  return {
    id: 'obs',
    cardId: 'cp-settings-obs-card',
    toggleId: 'btn-toggle-settings-obs',
    panelId: 'cp-settings-obs-body',
    title: '直播挂件（OBS 透明源）',
    hint: isObsOn ? `透明底同步中 · ${aspectLabel}` : '主播按需启用，平时关闭不占资源',
    badgeText: isObsOn ? '已开启' : '按需启用',
    badgeTone: isObsOn ? 'green' : 'muted',
  };
}
