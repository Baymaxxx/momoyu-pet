import { emit, listen } from '@tauri-apps/api/event';
import { ATELIER_PROP_ART } from '../social/catIcons';
import type { CatHostMailItem, CatHostPresence } from './types';

export const PET_PRESENCE_EVENT = 'momoyu-pet-presence';
export const PET_PRESENCE_STORAGE_KEY = 'momoyu_pet_presence_v1';
export const PET_MAIL_EVENT = 'momoyu-pet-mail';
export const PET_MAIL_STORAGE_KEY = 'momoyu_pet_mail_v1';
export const PLUGIN_DESKTOP_NOTICE_EVENT = 'momoyu-plugin-desktop-notice';
export const PLUGIN_OPEN_PANEL_EVENT = 'momoyu-open-plugin-view';
export const PLUGIN_PENDING_OPEN_KEY = 'momoyu_pending_open_plugin_v1';

export function loadSavedPresence(): CatHostPresence | null {
  try {
    const raw = window.localStorage.getItem(PET_PRESENCE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CatHostPresence;
    if (!parsed || typeof parsed !== 'object' || parsed.mode !== 'away') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function publishCatPresence(presence: CatHostPresence | null): Promise<void> {
  const normalized: CatHostPresence | null =
    presence && presence.mode === 'away'
      ? { ...presence, updatedAt: Date.now() }
      : null;
  try {
    if (normalized) {
      window.localStorage.setItem(PET_PRESENCE_STORAGE_KEY, JSON.stringify(normalized));
    } else {
      window.localStorage.removeItem(PET_PRESENCE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  try {
    await emit(PET_PRESENCE_EVENT, normalized);
  } catch {
    // browser preview mode
  }
}

export function loadSavedDesktopMail(): CatHostMailItem | null {
  try {
    const raw = window.localStorage.getItem(PET_MAIL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CatHostMailItem;
    if (!parsed || typeof parsed !== 'object' || !parsed.pluginId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function publishDesktopMail(mail: CatHostMailItem | null): Promise<void> {
  const normalized: CatHostMailItem | null =
    mail && mail.pluginId
      ? { ...mail, createdAt: mail.createdAt || Date.now() }
      : null;
  try {
    if (normalized) {
      window.localStorage.setItem(PET_MAIL_STORAGE_KEY, JSON.stringify(normalized));
    } else {
      window.localStorage.removeItem(PET_MAIL_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  try {
    await emit(PET_MAIL_EVENT, normalized);
  } catch {
    // browser preview mode
  }
}

function formatShortRemaining(returnAt?: number): string {
  if (!returnAt) return '采风中';
  const leftSec = Math.max(0, Math.ceil((returnAt - Date.now()) / 1000));
  if (leftSec <= 0) return '刚回家';
  const h = Math.floor(leftSec / 3600);
  const m = Math.floor((leftSec % 3600) / 60);
  if (h > 0) return `采风中 · ${h}小时${m > 0 ? `${m}分` : ''}`;
  if (m > 0) return `采风中 · ${m}分`;
  return `采风中 · ${leftSec}秒`;
}

export interface DesktopPresenceController {
  isAway: () => boolean;
  getPresence: () => CatHostPresence | null;
  getMail: () => CatHostMailItem | null;
  tryHandleClick: (clientX: number, clientY: number) => boolean;
}

/**
 * Generic Desktop Cat Presence & Mail Envelope Host (used by `src/main.ts`).
 * - Away Sticky Note: any plugin can temporarily send the cat away and leave a warm sticky note.
 * - Arrival Wax-Seal Envelope: any plugin can drop a gently wobbling red-wax-seal envelope next
 *   to the keyboard (e.g. when a travel postcard arrives) for an unmistakable tactile reveal!
 */
export async function initDesktopPresenceHost(opts: {
  onOpenPlugin: (pluginId: string) => void;
  onPresenceChange?: (away: boolean, presence: CatHostPresence | null) => void;
  onPluginNotice?: (text: string, durationMs?: number) => void;
}): Promise<DesktopPresenceController> {
  const stageEl = document.getElementById('pet-stage');
  const cardEl = document.getElementById('momoyu-away-note') as HTMLElement | null;
  const timerEl = document.getElementById('momoyu-away-timer');

  const mailEl = document.getElementById('momoyu-mail-envelope') as HTMLButtonElement | null;
  const mailImgEl = document.getElementById('momoyu-mail-img') as HTMLImageElement | null;
  const mailTitleEl = document.getElementById('momoyu-mail-label');

  if (mailImgEl && !mailImgEl.src) {
    mailImgEl.src = ATELIER_PROP_ART.envelope;
  }

  let current: CatHostPresence | null = loadSavedPresence();
  let currentMail: CatHostMailItem | null = loadSavedDesktopMail();
  let tickId: number | null = null;
  let lastOpenClickAt = 0;

  const triggerOpenNote = () => {
    const now = performance.now();
    if (now - lastOpenClickAt < 450) return;
    lastOpenClickAt = now;
    const pid = current?.pluginId || 'travel-frog';
    opts.onOpenPlugin(pid);
  };

  const triggerOpenMail = () => {
    const now = performance.now();
    if (now - lastOpenClickAt < 450) return;
    lastOpenClickAt = now;
    const pid = currentMail?.pluginId || 'travel-frog';
    currentMail = null;
    renderMail();
    void publishDesktopMail(null);
    opts.onOpenPlugin(pid);
  };

  const renderMail = () => {
    if (!mailEl) return;
    const show = Boolean(currentMail && (!current || current.mode !== 'away'));
    if (!show || !currentMail) {
      mailEl.classList.add('hidden');
      return;
    }
    if (mailImgEl) mailImgEl.src = ATELIER_PROP_ART.envelope;
    if (mailTitleEl) {
      mailTitleEl.textContent = currentMail.subtitle
        ? `拆「${currentMail.subtitle}」来信`
        : currentMail.title || '拆新明信片';
    }
    mailEl.title = `${currentMail.title || '收到新来信'} · 点击打开`;
    mailEl.classList.remove('hidden');
  };

  const renderNote = () => {
    const away = Boolean(current && current.mode === 'away');
    if (stageEl) {
      stageEl.classList.toggle('pet-is-away', away);
    }
    opts.onPresenceChange?.(away, away ? current : null);
    renderMail();
    if (!cardEl) return;
    if (!away || !current) {
      cardEl.classList.add('hidden');
      if (tickId !== null) {
        window.clearInterval(tickId);
        tickId = null;
      }
      return;
    }

    if (timerEl) timerEl.textContent = formatShortRemaining(current.returnAt);
    cardEl.title = `${current.title || '小猫悠闲采风中'} · 点击查看旅行手账`;
    cardEl.classList.remove('hidden');

    if (tickId === null) {
      tickId = window.setInterval(() => {
        if (!current || current.mode !== 'away') {
          if (tickId !== null) {
            window.clearInterval(tickId);
            tickId = null;
          }
          return;
        }
        if (timerEl) timerEl.textContent = formatShortRemaining(current.returnAt);
      }, 1000);
    }
  };

  if (cardEl) {
    cardEl.addEventListener('mousedown', (ev) => ev.stopPropagation());
    cardEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    cardEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      triggerOpenNote();
    });
  }

  if (mailEl) {
    mailEl.addEventListener('mousedown', (ev) => ev.stopPropagation());
    mailEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    mailEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      triggerOpenMail();
    });
  }

  renderNote();

  window.addEventListener('storage', (ev) => {
    if (ev.key === PET_PRESENCE_STORAGE_KEY) {
      current = loadSavedPresence();
      renderNote();
    } else if (ev.key === PET_MAIL_STORAGE_KEY) {
      currentMail = loadSavedDesktopMail();
      renderMail();
    }
  });

  try {
    await listen<CatHostPresence | null>(PET_PRESENCE_EVENT, (ev) => {
      const next = ev.payload;
      // A brief window transition is independent of a saved away note or travel.
      if (next?.presentation === 'hop') {
        void import('./hopPresence').then(({ animateHop }) => animateHop(stageEl, next.mode))
          .catch(async () => {
            const { invoke } = await import('@tauri-apps/api/core');
            await invoke('plugin_report_fault', { pluginId: next.pluginId, reason: '小猫跳了一半，先回家啦' });
          }).catch(() => {});
        return;
      }
      current = next && next.mode === 'away' ? next : null;
      renderNote();
    });
    await listen<CatHostMailItem | null>(PET_MAIL_EVENT, (ev) => {
      const next = ev.payload;
      currentMail = next && next.pluginId ? next : null;
      renderMail();
    });
    await listen<{ text?: string; durationMs?: number }>(PLUGIN_DESKTOP_NOTICE_EVENT, (ev) => {
      const text = ev.payload?.text;
      if (text && opts.onPluginNotice) {
        opts.onPluginNotice(text, ev.payload?.durationMs);
      }
    });
  } catch {
    // browser preview
  }

  return {
    isAway: () => Boolean(current && current.mode === 'away'),
    getPresence: () => current,
    getMail: () => currentMail,
    tryHandleClick: (clientX: number, clientY: number) => {
      if (current && current.mode === 'away' && cardEl && !cardEl.classList.contains('hidden')) {
        const opacity = Number.parseFloat(window.getComputedStyle(cardEl).opacity || '0');
        if (opacity > 0.2) {
          const rect = cardEl.getBoundingClientRect();
          if (
            clientX >= rect.left &&
            clientX <= rect.right &&
            clientY >= rect.top &&
            clientY <= rect.bottom
          ) {
            triggerOpenNote();
            return true;
          }
        }
      }
      if (currentMail && mailEl && !mailEl.classList.contains('hidden')) {
        const rect = mailEl.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          triggerOpenMail();
          return true;
        }
      }
      return false;
    },
  };
}
