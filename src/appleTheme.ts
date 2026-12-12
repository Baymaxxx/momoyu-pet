import { emit, listen } from '@tauri-apps/api/event';

export type AppleThemePreference = 'auto' | 'light' | 'dark';
export type ResolvedAppleTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'momoyu_apple_theme_v1';
const THEME_EVENT_NAME = 'momoyu-ui-theme-changed';

export function loadAppleThemePreference(): AppleThemePreference {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'auto') {
      return raw;
    }
  } catch {
    // ignore storage failures
  }
  return 'auto';
}

export function resolveAppleTheme(pref: AppleThemePreference): ResolvedAppleTheme {
  if (pref === 'light' || pref === 'dark') return pref;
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
  document.documentElement.dataset.momoyuThemePref = pref;
  document.documentElement.dataset.momoyuTheme = resolved;
  document.documentElement.style.colorScheme = resolved;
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
    if (ev.key === THEME_STORAGE_KEY) {
      syncNow();
    }
  });

  void listen<{ pref?: AppleThemePreference }>(THEME_EVENT_NAME, (ev) => {
    const next = ev.payload?.pref;
    if (next === 'auto' || next === 'light' || next === 'dark') {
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
