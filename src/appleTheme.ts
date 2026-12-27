import { emit, listen } from '@tauri-apps/api/event';

export type AppleThemePreference =
  | 'auto'
  | 'seaside'
  | 'starlight'
  | 'light'
  | 'dark'
  | 'cream'
  | 'walnut'
  | 'matcha'
  | 'sakura'
  | 'mist'
  | 'osmanthus'
  | 'midnight'
  | 'forest';
export type ResolvedAppleTheme =
  | 'seaside'
  | 'starlight'
  | 'light'
  | 'dark'
  | 'cream'
  | 'walnut'
  | 'matcha'
  | 'sakura'
  | 'mist'
  | 'osmanthus'
  | 'midnight'
  | 'forest';

export type ThemeGroupId = 'tactile' | 'glass' | 'palette';

export interface ThemeOptionMeta {
  id: AppleThemePreference;
  label: string;
  subtitle?: string;
  badge?: string;
  paper: string;
  accent: string;
  group: ThemeGroupId;
  isDark?: boolean;
  featured?: boolean;
}

export const MOMOYU_THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: 'seaside',
    label: '海边工位',
    subtitle: '官网同款 · 晴空键帽',
    badge: '官网同款',
    paper: 'linear-gradient(180deg, #92d7fa 0% 48%, #58d9e0 48% 66%, #ffdda2 66% 100%)',
    accent: '#ffcf45',
    group: 'tactile',
    isDark: false,
    featured: true,
  },
  {
    id: 'starlight',
    label: '星夜工位',
    subtitle: '夜空质感 · 月色键帽',
    badge: '质感新款',
    paper: 'linear-gradient(180deg, #121a36 0% 54%, #243563 54% 78%, #14192b 78% 100%)',
    accent: '#f6c445',
    group: 'tactile',
    isDark: true,
    featured: true,
  },
  {
    id: 'light',
    label: '浅色浮光',
    subtitle: '通透毛玻璃',
    paper: '#f7f8fa',
    accent: '#181a20',
    group: 'glass',
    isDark: false,
  },
  {
    id: 'dark',
    label: '深色毛玻璃',
    subtitle: '柔和暗光玻璃',
    paper: '#1a1c23',
    accent: '#f59e0b',
    group: 'glass',
    isDark: true,
  },
  {
    id: 'auto',
    label: '跟随系统',
    subtitle: '随明暗自动切换',
    paper: 'linear-gradient(135deg,#f7f8fa 50%,#1a1c23 50%)',
    accent: '#d97706',
    group: 'glass',
  },
  { id: 'cream', label: '奶油暖纸', paper: '#faf6ef', accent: '#b45309', group: 'palette', isDark: false },
  { id: 'osmanthus', label: '桂花焦糖', paper: '#fbf4e3', accent: '#b86b14', group: 'palette', isDark: false },
  { id: 'matcha', label: '宇治抹茶', paper: '#f1f5ec', accent: '#3b7a57', group: 'palette', isDark: false },
  { id: 'sakura', label: '樱花奶昔', paper: '#fcf2f4', accent: '#c94b6d', group: 'palette', isDark: false },
  { id: 'mist', label: '海盐雾蓝', paper: '#eff4f9', accent: '#2e6b9e', group: 'palette', isDark: false },
  { id: 'walnut', label: '胡桃深炭', paper: '#1d1916', accent: '#f09a5c', group: 'palette', isDark: true },
  { id: 'midnight', label: '静谧墨蓝', paper: '#141b26', accent: '#6fa3f2', group: 'palette', isDark: true },
  { id: 'forest', label: '松烟书房', paper: '#15201b', accent: '#5eb884', group: 'palette', isDark: true },
];

export function getThemesByGroup(group: ThemeGroupId): ThemeOptionMeta[] {
  return MOMOYU_THEME_OPTIONS.filter((opt) => opt.group === group);
}

export function getThemeOptionById(id: AppleThemePreference): ThemeOptionMeta | undefined {
  return MOMOYU_THEME_OPTIONS.find((opt) => opt.id === id);
}

const VALID_THEME_PREFS = new Set<string>(MOMOYU_THEME_OPTIONS.map(theme => theme.id));
const THEME_STORAGE_KEY = 'momoyu_apple_theme_v1';
const THEME_EVENT_NAME = 'momoyu-ui-theme-changed';

// Legacy global chat theme keys are normalized once and never remain as window themes.
export function legacyChatStyle(raw: string | null): 'blue' | 'green' | null {
  if (raw === 'im-blue') return 'blue';
  if (raw === 'im-green') return 'green';
  return null;
}

export function detectHostOsPlatform(): 'mac' | 'win' {
  try {
    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { userAgentData?: { platform?: string } })
      : null;
    const hint = `${nav?.userAgentData?.platform || ''} ${nav?.platform || ''} ${nav?.userAgent || ''}`.toLowerCase();
    if (/\bwin(?:32|64|dows)?\b/.test(hint)) {
      return 'win';
    }
    if (hint.includes('mac') || hint.includes('darwin')) {
      return 'mac';
    }
  } catch {
    // ignore navigator access failures
  }
  return 'mac';
}

export function loadAppleThemePreference(): AppleThemePreference {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    const style = legacyChatStyle(raw);
    if (style) {
      try {
        if (!window.localStorage.getItem('momoyu_chat_style_v2')) {
          window.localStorage.setItem('momoyu_chat_style_v2', style);
        }
        window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
      } catch { /* A read-only storage area still gets a regular window. */ }
      return 'light';
    }
    if (raw && raw.startsWith('im-')) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
      } catch { /* ignore storage failures */ }
      return 'light';
    }
    if (raw && VALID_THEME_PREFS.has(raw)) {
      return raw as AppleThemePreference;
    }
  } catch {
    // ignore storage failures
  }
  return 'auto';
}

export function resolveAppleTheme(pref: AppleThemePreference): ResolvedAppleTheme {
  if (pref !== 'auto' && VALID_THEME_PREFS.has(pref)) {
    return pref as ResolvedAppleTheme;
  }
  try {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore matchMedia errors
  }
  return 'light';
}

export function applyAppleTheme(pref: AppleThemePreference): ResolvedAppleTheme {
  const resolved = resolveAppleTheme(pref);
  const isDark =
    resolved === 'dark' ||
    resolved === 'starlight' ||
    resolved === 'walnut' ||
    resolved === 'midnight' ||
    resolved === 'forest';
  document.documentElement.dataset.momoyuThemePref = pref;
  document.documentElement.dataset.momoyuTheme = resolved;
  document.documentElement.dataset.momoyuDark = isDark ? '1' : '0';
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  return resolved;
}

export function saveAndBroadcastAppleTheme(pref: AppleThemePreference): ResolvedAppleTheme {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // ignore storage failures
  }
  const resolved = applyAppleTheme(pref);
  void emit(THEME_EVENT_NAME, { pref }).catch(() => {});
  return resolved;
}

export function initAppleTheme(onChange?: (pref: AppleThemePreference, resolved: ResolvedAppleTheme) => void): void {
  const syncNow = () => {
    const pref = loadAppleThemePreference();
    const resolved = applyAppleTheme(pref);
    onChange?.(pref, resolved);
  };
  syncNow();

  try {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMq = () => {
      if (loadAppleThemePreference() === 'auto') {
        syncNow();
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onMq);
    } else if (typeof mq.addListener === 'function') {
      mq.addListener(onMq);
    }
  } catch {
    // ignore
  }

  window.addEventListener('storage', (ev) => {
    if (ev.key === THEME_STORAGE_KEY) syncNow();
  });

  void listen<{ pref?: AppleThemePreference }>(THEME_EVENT_NAME, (ev) => {
    const next = ev.payload?.pref;
    if (next && VALID_THEME_PREFS.has(next)) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
    }
    syncNow();
  }).catch(() => {});

}

export function getBreedSwatchStyle(breed?: string): string {
  switch ((breed || 'ragdoll').trim().toLowerCase()) {
    case 'black':
      return 'background:#1e1f24;border-color:rgba(128,128,140,0.35)';
    case 'calico':
      return 'background:conic-gradient(#ea8c38 0 120deg,#26262a 120deg 225deg,#fff8ef 225deg 360deg)';
    case 'orange-tabby':
      return 'background:linear-gradient(135deg,#f59e0b 10%,#fed7aa 90%)';
    case 'tuxedo':
      return 'background:linear-gradient(135deg,#1d1e22 50%,#ffffff 50%)';
    case 'siamese':
      return 'background:radial-gradient(circle,#4a3728 38%,#efe6da 42%)';
    default:
      return 'background:linear-gradient(135deg,#8d7968 44%,#f7f1e8 48%)';
  }
}

export function getBreedLabelZh(breed?: string): string {
  switch ((breed || 'ragdoll').trim().toLowerCase()) {
    case 'black':
      return '小黑猫';
    case 'calico':
      return '三花猫';
    case 'orange-tabby':
      return '大橘猫';
    case 'tuxedo':
      return '奶牛猫';
    case 'siamese':
      return '暹罗猫';
    default:
      return '布偶猫';
  }
}
