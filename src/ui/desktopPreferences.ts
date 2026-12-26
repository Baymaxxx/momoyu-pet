import { icon } from './icons';

// These keys belong to the existing native AppSettings. Never send raw form values
// back to Rust: percentages, numeric FPS and booleans use different wire types.
const options = {
  keyboardLayout: { '65': '65 键', '98': '98 键', '108': '108 键', macbook: 'MacBook' },
  keyboardOrientation: { cat: '面向猫咪', viewer: '面向自己' },
  tabletMode: { auto: '自动', mouse: '只用鼠标', tablet: '常开' },
  gamepadMode: { auto: '自动', on: '常开', off: '关闭' },
  headphoneMode: { off: '关闭', auto: '游戏时佩戴', on: '常戴' },
  eyeGazeMode: { screen: '整个屏幕', window: '桌宠窗口' },
  hoverFadeMode: { off: '关闭', ctrl: '按住修饰键', locked: '穿透锁定时' },
  tailKeyMode: { smart: '智能', edge: '边缘按键', custom: '自选按键', off: '关闭' },
  fpsCap: { auto: '自动', full: '60 帧', eco: '30 帧' },
  language: {
    auto: '跟随系统', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', 'en-US': 'English',
    'ja-JP': '日本語', 'ko-KR': '한국어', 'es-ES': 'Español', 'pt-BR': 'Português',
    'ru-RU': 'Русский', 'de-DE': 'Deutsch',
  },
};

const toggles = [
  'soundMuted', 'soundEnabled', 'idlePurrEnabled', 'laoWuHandover', 'trackpadEnabled',
  'showKeyBubbles', 'privacyPasswordGuard', 'yieldOnFullscreen',
] as const;

type Choice = keyof typeof options;
type Toggle = typeof toggles[number];
type Level = 'soundVolume' | 'opacity';
type Key = Choice | Toggle | Level;
export type DesktopPreferences = Partial<Record<Exclude<Choice, 'fpsCap'>, string> &
  Record<Toggle, boolean> & Record<Level | 'fpsCap', number>>;

const fps = { auto: 0, full: 60, eco: 30 } as const;
const keys: Key[] = [...Object.keys(options) as Choice[], ...toggles, 'opacity', 'soundVolume'];
const has = (map: object, key: string) => Object.prototype.hasOwnProperty.call(map, key);

export function desktopPreferencesChanged(a: DesktopPreferences, b: DesktopPreferences): boolean {
  return keys.some(k => a[k] !== b[k]);
}

export function desktopPreferencePatch(key: string, value: string): DesktopPreferences | null {
  if (key === 'opacity' || key === 'soundVolume') {
    const number = Number(value);
    if (!value.trim() || !Number.isInteger(number) || number < (key === 'opacity' ? 20 : 0) || number > 100) return null;
    return { [key]: number / 100 };
  }
  if (toggles.some(k => k === key)) {
    return value === 'true' || value === 'false' ? { [key]: value === 'true' } : null;
  }
  if (!has(options, key) || !has(options[key as Choice], value)) return null;
  return key === 'fpsCap' ? { fpsCap: fps[value as keyof typeof fps] } : { [key]: value };
}

export function renderDesktopPreferences(
  settings: DesktopPreferences, previous: HTMLElement, platform: { mac: boolean; windows: boolean; cat: boolean },
): string {
  const select = (key: Choice, label: string) => {
    const current = key === 'fpsCap'
      ? settings.fpsCap === 60 ? 'full' : settings.fpsCap === 30 ? 'eco' : 'auto'
      : settings[key] ?? (key === 'hoverFadeMode' ? 'ctrl' : '');
    return `<label class="cp-ctrl-row"><span>${label}</span><span class="cp-native-choice">
      <select data-desktop-pref="${key}" aria-label="${label}">
        ${Object.entries(options[key]).map(([id, text]) => {
          const name = key === 'hoverFadeMode' && id === 'ctrl' ? (platform.mac ? '按住 Control' : '按住 Ctrl') : text;
          return `<option value="${id}"${id === current ? ' selected' : ''}>${name}</option>`;
        }).join('')}
      </select>${icon('down', 14)}
    </span></label>`;
  };
  const toggle = (key: Toggle, label: string, fallback = false) =>
    `<div class="cp-ctrl-row"><span>${label}</span>
      <button type="button" class="cp-switch ${(settings[key] ?? fallback) ? 'on' : ''}" data-desktop-pref="${key}"></button>
    </div>`;
  const range = (key: Level, label: string, min: number, fallback: number) => {
    const pct = Math.round((settings[key] ?? fallback) * 100);
    return `<label class="cp-ctrl-row cp-pref-range"><span>${label}</span>
      <input type="range" data-desktop-pref="${key}" aria-label="${label}" min="${min}" max="100" value="${pct}">
      <output>${pct}%</output></label>`;
  };
  const group = (id: string, title: string, rows: string) =>
    `<details class="cp-settings-block cp-device-details" id="${id}" ${previous.querySelector('#' + id + '[open]') ? 'open' : ''}>
      <summary>${title}${icon('down', 16)}</summary><div>${rows}</div>
    </details>`;
  return group('pref-input', '键盘与外设', [
    select('keyboardLayout', '键盘布局'),
    select('keyboardOrientation', '按键朝向'),
    toggle('showKeyBubbles', '按键气泡', true),
    toggle('privacyPasswordGuard', '密码输入保护', true),
    platform.mac ? toggle('trackpadEnabled', '触控板') : '',
    platform.cat ? select('tabletMode', '数位板') + select('gamepadMode', '游戏手柄') : '',
    platform.cat ? select('tailKeyMode', '尾巴按键') +
      `<button class="cp-link-btn" type="button" id="btn-tail-keys">在桌面选择按键${icon('next',14)}</button>` : '',
  ].join('')) + group('pref-audio', '声音与动作', [
    toggle('soundMuted', '全部静音'),
    range('soundVolume', '总音量', 0, .55),
    toggle('soundEnabled', '互动叫声'),
    platform.cat ? toggle('idlePurrEnabled', '空闲时打呼噜') : '',
    toggle('laoWuHandover', '换班动画'),
    platform.cat ? select('eyeGazeMode', '视线跟随') + select('headphoneMode', '游戏耳机') : '',
  ].join('')) + group('pref-window', '窗口与性能', [
    range('opacity', '不透明度', 20, 1),
    toggle('yieldOnFullscreen', '全屏时自动退让', true),
    select('hoverFadeMode', '悬停淡出'),
    select('fpsCap', '帧率上限'),
    select('language', '桌宠与托盘语言'),
    `<button type="button" class="cp-link-btn" id="btn-reset-position">还原桌宠位置</button>`,
    platform.windows ? `<button type="button" class="cp-link-btn" id="btn-desktop-shortcut">创建桌面快捷方式</button>
      <button type="button" class="cp-link-btn" id="btn-restart-admin" hidden>以管理员身份重启</button>` : '',
  ].join(''));
}

export function bindDesktopPreferences(root: HTMLElement, update: (patch: DesktopPreferences) => void): void {
  for (const input of root.querySelectorAll<HTMLSelectElement | HTMLInputElement | HTMLButtonElement>('[data-desktop-pref]')) {
    if (input instanceof HTMLInputElement) {
      input.oninput = () => {
        const output = input.parentElement?.querySelector('output');
        if (output) output.textContent = input.value + '%';
      };
    }
    const toggle = input instanceof HTMLButtonElement;
    input.addEventListener(toggle ? 'click' : 'change', () => {
      const value = toggle ? String(!input.classList.contains('on')) : input.value;
      const patch = desktopPreferencePatch(input.dataset.desktopPref || '', value);
      if (!patch) return;
      if (toggle) {
        input.classList.toggle('on', value === 'true');
        input.setAttribute('aria-checked', value);
      }
      update(patch);
    });
  }
}
