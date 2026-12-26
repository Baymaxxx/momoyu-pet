import { invoke } from '@tauri-apps/api/core';
import { emit } from '@tauri-apps/api/event';
import type { PluginSystemSnapshot } from '../../hotUpdateClient';
import { CURSOR_ID, cursorScope } from '../windowEffects';

export type CursorStudioPage = 'playground' | 'look' | 'mechanism' | 'settings';

export async function openCursorStudio(page: CursorStudioPage = 'playground'): Promise<void> {
  if (cursorScope() !== 'macos') return;
  await emit('momoyu-tool-action', {
    pluginId: CURSOR_ID,
    action: 'open-studio',
    page,
  });
}

export function renderCursorSwitch(snapshot: PluginSystemSnapshot, busy: boolean): string {
  const scope = cursorScope();
  if (!scope) return '';
  const fault = snapshot.faulted[CURSOR_ID];
  const on = snapshot.enabled.includes(CURSOR_ID) && !fault;
  const hint = fault
    ? `已暂停（${fault}），点击重试`
    : scope === 'macos'
      ? '9 款贴纸小动物 · 默认 50% · ⌃⌥⌘P 暂停 · ⌃⌥⌘K 退出恢复'
      : '系统箭头和使用它的窗口游戏';

  const studioRow = scope === 'macos'
    ? `<div class="cp-ctrl-row" id="cat-cursor-studio-row">
    <div class="cp-ctrl-copy">
      <strong>光标试玩台与外观</strong>
      <small>9 款小动物 · 大小 25%–150% · 16 动作骨骼</small>
    </div>
    <button type="button" class="cp-btn primary" id="btn-open-cursor-studio" style="height:28px;padding:0 12px;font-size:12px;white-space:nowrap;" ${busy ? 'disabled' : ''}>打开试玩台</button>
  </div>`
    : '';

  const voiceRow = on
    ? `<div class="cp-ctrl-row" id="cat-cursor-voice">
    <div class="cp-ctrl-copy">
      <strong>调音量时喵一声</strong>
      <small>跟随系统输出，静音时不响</small>
    </div>
    <button type="button" class="cp-switch" id="sw-cat-voice" role="switch" aria-label="调音量时喵一声" disabled></button>
  </div>`
    : '';

  return `<section class="cp-settings-block" id="cp-settings-cursor-card">
    <div class="cp-ctrl-row" id="cat-cursor-row">
      <div class="cp-ctrl-copy">
        <strong>全局猫咪光标</strong>
        <small id="cat-cursor-scope">${hint}</small>
      </div>
      <button type="button" class="cp-switch ${on ? 'on' : ''}" id="sw-cat-cursor" role="switch"
        aria-label="全局猫咪光标" aria-checked="${on}" aria-describedby="cat-cursor-scope" ${busy ? 'disabled' : ''}></button>
    </div>
    ${studioRow}
    ${voiceRow}
  </section>`;
}

export function bindCursorStudio(onError: (reason: string) => void): void {
  const button = document.querySelector<HTMLButtonElement>('#btn-open-cursor-studio');
  if (!button) return;
  button.onclick = async () => {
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

export function bindCursorVoice(onError: (reason: string) => void): void {
  const button = document.querySelector<HTMLButtonElement>('#sw-cat-voice');
  if (!button) return;
  const pluginId = CURSOR_ID;
  function paint(on: boolean): void {
    button!.classList.toggle('on', on);
    button!.setAttribute('aria-checked', String(on));
    button!.disabled = false;
  }
  void invoke<{ voice?: boolean } | null>('plugin_kv_get', { pluginId }).then(data => {
    paint(data?.voice !== false);
    button.onclick = async () => {
      const voice = button.getAttribute('aria-checked') !== 'true';
      button.disabled = true;
      try {
        await invoke('plugin_kv_set', { pluginId, value: { ...data, voice } });
        paint(voice);
      } catch (e) {
        button.disabled = false;
        onError(String(e));
      }
    };
  }).catch(e => onError(String(e)));
}
