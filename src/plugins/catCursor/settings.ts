import { emit } from '@tauri-apps/api/event';
import type { PluginSystemSnapshot } from '../../hotUpdateClient';
import { icon } from '../../ui/icons';
import { loadPluginKv, savePluginKv } from '../registry';
import { CURSOR_ID, cursorScope } from '../windowEffects';

export type CursorStudioPage = 'playground' | 'look' | 'mechanism' | 'settings';

export async function openCursorStudio(page: CursorStudioPage = 'playground'): Promise<void> {
  if (cursorScope() !== 'macos') return;
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
  await emit('momoyu-tool-action', {
    pluginId: CURSOR_ID,
    action: 'open-studio',
    page,
  });
}

export function renderCursorSwitch(
  snapshot: PluginSystemSnapshot,
  busy: boolean,
  opts: { omitHeading?: boolean } = {},
): string {
  const scope = cursorScope();
  if (!scope) return '';
  const fault = snapshot.faulted[CURSOR_ID];
  const on = snapshot.enabled.includes(CURSOR_ID) && !fault;
  const hint = fault
    ? scope === 'macos' && fault.includes('macOS 14')
      ? '需要 macOS 14 或更高版本'
      : '光标已暂停，打开开关重试'
    : scope === 'macos'
      ? '9 款小动物 · ⌃⌥⌘P 暂停 / ⌃⌥⌘K 退出'
      : '黑米、花卷或奶盖只替换系统箭头，保留文本和缩放指针，关闭后恢复原指针';

  const studioRow = scope === 'macos' ? `<button type="button" class="cp-ctrl-row cp-cursor-open-row" id="btn-open-cursor-studio" ${busy ? 'disabled' : ''}>
    <span class="cp-ctrl-copy">
      <strong>打开光标试玩台</strong>
      <small>在面板内试滑，前往原生试玩台设置桌面外观</small>
    </span>
    ${icon('next', 14)}
  </button>` : '';

  const voiceRow = on
    ? `<div class="cp-ctrl-row" id="cat-cursor-voice">
    <div class="cp-ctrl-copy">
      <strong>调音量时喵一声</strong>
      <small>按系统音量键触发轻柔猫叫</small>
    </div>
    <button type="button" class="cp-switch" id="sw-cat-voice" role="switch" aria-label="调音量时喵一声" disabled></button>
  </div>`
    : '';

  const heading = opts.omitHeading ? '' : '<h2 class="cp-section-title">全局猫咪光标</h2>\n  ';
  return `${heading}<section class="cp-settings-block" id="cp-settings-cursor-card">
    <div class="cp-ctrl-row" id="cat-cursor-row">
      <div class="cp-ctrl-copy">
        <strong>开启全局猫咪光标</strong>
        <small id="cat-cursor-scope">${hint}</small>
      </div>
      <button type="button" class="cp-switch ${on ? 'on' : ''}" id="sw-cat-cursor" role="switch"
        aria-label="全局猫咪光标" aria-checked="${on}" aria-describedby="cat-cursor-scope" ${busy ? 'disabled' : ''}></button>
    </div>
    ${studioRow}
    ${voiceRow}
  </section>`;
}

export function bindCursorStudio(
  onError: (reason: string) => void,
  onOpenPanel?: () => void,
): void {
  const button = document.querySelector<HTMLButtonElement>('#btn-open-cursor-studio');
  if (!button) return;
  button.onclick = async () => {
    if (onOpenPanel) {
      onOpenPanel();
      return;
    }
    button.disabled = true;
    try {
      await openCursorStudio('playground');
    } catch (e) {
      onError(String(e));
    } finally {
      button.disabled = false;
    }
  };
}

export function bindCursorVoice(
  onError: (reason: string) => void,
  selector = '#sw-cat-voice',
): void {
  const button = document.querySelector<HTMLButtonElement>(selector);
  if (!button) return;
  const pluginId = CURSOR_ID;
  function paint(on: boolean): void {
    button!.classList.toggle('on', on);
    button!.setAttribute('aria-checked', String(on));
    button!.disabled = false;
  }
  void loadPluginKv<{ voice?: boolean } | null>(pluginId, { voice: true }).then(data => {
    paint(data?.voice !== false);
    button.onclick = async () => {
      const voice = button.getAttribute('aria-checked') !== 'true';
      button.disabled = true;
      try {
        await savePluginKv(pluginId, { ...(data || {}), voice });
        paint(voice);
      } catch (e) {
        button.disabled = false;
        onError(String(e));
      }
    };
  }).catch(e => onError(String(e)));
}
