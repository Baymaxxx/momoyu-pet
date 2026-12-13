import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { renderCatPortraitSvg } from './catIcons';
import { loadProgression, resolveFriendDisplayName } from './progression';
import {
  loadSavedDesktopMail,
  PET_MAIL_EVENT,
  PET_MAIL_STORAGE_KEY,
  publishDesktopMail,
} from '../plugins/desktopPresenceBridge';
import type { CatHostMailItem } from '../plugins/types';

interface QuickFriendInfo {
  id: string;
  name: string;
  breed: string;
  mood?: string;
  dnd?: boolean;
  todayInteractions?: number;
  unread?: number;
  muted?: boolean;
}

interface SocialSummaryPayload {
  signedIn?: boolean;
  friendCount?: number;
  quickFriends?: QuickFriendInfo[];
}

export interface DesktopDockController {
  notifyPointerInside: () => void;
  notifyPointerLeave: () => void;
  refreshAlias: () => void;
}

export async function initDesktopDock(): Promise<DesktopDockController> {
  const dockEl = document.getElementById('momoyu-desktop-dock') as HTMLDivElement | null;
  const pokeBtn = document.getElementById('dock-btn-poke') as HTMLButtonElement | null;
  const dotEl = document.getElementById('dock-friend-dot') as HTMLSpanElement | null;
  const labelEl = document.getElementById('dock-friend-label') as HTMLSpanElement | null;
  const catsBtn = document.getElementById('dock-btn-cats') as HTMLButtonElement | null;
  const friendsBtn = document.getElementById('dock-btn-friends') as HTMLButtonElement | null;
  const mailBtn = document.getElementById('dock-btn-mail') as HTMLButtonElement | null;

  let topFriend: QuickFriendInfo | null = null;
  let pendingMail: CatHostMailItem | null = loadSavedDesktopMail();
  let signedIn = false;
  let hideTimer: number | null = null;
  let dockHovered = false;
  let pokeToggle = 0;

  const showDock = () => {
    if (!dockEl) return;
    dockEl.classList.add('is-visible');
    if (hideTimer !== null) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!dockHovered) dockEl.classList.remove('is-visible');
    }, 1800);
  };

  const scheduleHide = () => {
    if (!dockEl) return;
    if (hideTimer !== null) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!dockHovered) dockEl.classList.remove('is-visible');
    }, 850);
  };

  const renderFriendButton = () => {
    const active = topFriend;
    const prog = loadProgression();
    if (dotEl) {
      if (active) {
        dotEl.innerHTML = renderCatPortraitSvg(active.breed, 16, 'none');
        dotEl.style.background = 'transparent';
        dotEl.classList.remove('is-empty');
      } else {
        dotEl.innerHTML = renderCatPortraitSvg('orange-tabby', 16, 'none');
        dotEl.style.background = 'transparent';
        dotEl.classList.remove('is-empty');
      }
    }
    if (labelEl) {
      if (active) {
        const displayName = resolveFriendDisplayName(prog, active.id, active.name);
        const shortName = displayName.length > 5 ? `${displayName.slice(0, 5)}…` : displayName;
        labelEl.textContent = `戳${shortName}`;
      } else {
        labelEl.textContent = signedIn ? '加搭子' : '找搭子';
      }
    }
    if (pokeBtn) {
      const displayName = active ? resolveFriendDisplayName(prog, active.id, active.name) : '';
      pokeBtn.title = active
        ? `一键派小猫去「${displayName}」桌面串门捣蛋`
        : '打开工位搭子面板，添加好友或和小橘官猫互动';
    }
  };

  const applySummary = (s: SocialSummaryPayload | null | undefined) => {
    signedIn = Boolean(s?.signedIn);
    const list = Array.isArray(s?.quickFriends) ? s.quickFriends : [];
    const active = list.find((f) => !f.dnd && !f.muted) ?? list[0] ?? null;
    topFriend = active;
    renderFriendButton();
  };

  if (dockEl) {
    const stop = (e: Event) => e.stopPropagation();
    dockEl.addEventListener('mousedown', stop);
    dockEl.addEventListener('pointerdown', stop);
    dockEl.addEventListener('mouseenter', () => {
      dockHovered = true;
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      dockEl.classList.add('is-visible');
    });
    dockEl.addEventListener('mouseleave', () => {
      dockHovered = false;
      scheduleHide();
    });
  }

  pokeBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!topFriend) {
      void invoke('open_companion_panel', { tab: 'friends', peerId: null, pinned: true }).catch(() => {});
      return;
    }
    const target = topFriend;
    const prog = loadProgression();
    const displayName = resolveFriendDisplayName(prog, target.id, target.name);
    const kinds = ['mischief', 'peek', 'offer'] as const;
    const kind = kinds[pokeToggle % kinds.length];
    pokeToggle += 1;
    if (labelEl) labelEl.textContent = kind === 'offer' ? '已投喂!' : kind === 'peek' ? '去偷瞄!' : '去捣蛋!';
    pokeBtn.disabled = true;
    void invoke('social_rpc', {
      operation: 'send',
      payload: {
        petId: target.id,
        peerName: displayName,
        peerBreed: target.breed,
        kind,
        body: '',
        clientId: crypto.randomUUID(),
      },
    })
      .catch(() => {})
      .finally(() => {
        window.setTimeout(() => {
          pokeBtn.disabled = false;
          renderFriendButton();
        }, 900);
      });
  });

  const renderMailButton = () => {
    if (!mailBtn) return;
    if (pendingMail?.pluginId) {
      mailBtn.classList.remove('hidden');
      mailBtn.textContent = '拆新信';
      mailBtn.title = `${pendingMail.title || '收到新明信片'} · 点击查看`;
    } else {
      mailBtn.classList.add('hidden');
    }
  };
  renderMailButton();

  mailBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const pid = pendingMail?.pluginId || 'travel-frog';
    pendingMail = null;
    renderMailButton();
    void publishDesktopMail(null);
    void invoke('open_companion_panel', { tab: `plugin:${pid}`, peerId: null, pinned: true }).catch(() => {});
  });

  catsBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void invoke('open_companion_panel', { tab: 'cats', peerId: null, pinned: true }).catch(() => {});
  });

  friendsBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void invoke('open_companion_panel', {
      tab: topFriend ? 'room' : 'friends',
      peerId: topFriend?.id ?? null,
      pinned: true,
    }).catch(() => {});
  });

  try {
    await listen<SocialSummaryPayload>('momoyu-social-summary', (ev) => {
      applySummary(ev.payload);
    });
  } catch {
    // non-Tauri preview
  }

  window.addEventListener('storage', (ev) => {
    if (ev.key === PET_MAIL_STORAGE_KEY) {
      pendingMail = loadSavedDesktopMail();
      renderMailButton();
    }
  });

  try {
    await listen<CatHostMailItem | null>(PET_MAIL_EVENT, (ev) => {
      pendingMail = ev.payload && ev.payload.pluginId ? ev.payload : null;
      renderMailButton();
    });
  } catch {
    // non-Tauri preview
  }

  try {
    await listen('momoyu-progression-updated', () => {
      renderFriendButton();
    });
  } catch {
    // non-Tauri preview
  }

  try {
    const initial = await invoke<SocialSummaryPayload>('get_social_summary');
    applySummary(initial);
  } catch {
    renderFriendButton();
  }

  return {
    notifyPointerInside: showDock,
    notifyPointerLeave: scheduleHide,
    refreshAlias: renderFriendButton,
  };
}
