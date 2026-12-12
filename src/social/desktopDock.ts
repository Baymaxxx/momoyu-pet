import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getBreedSwatchStyle } from '../appleTheme';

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
}

export async function initDesktopDock(): Promise<DesktopDockController> {
  const dockEl = document.getElementById('momoyu-desktop-dock') as HTMLDivElement | null;
  const pokeBtn = document.getElementById('dock-btn-poke') as HTMLButtonElement | null;
  const dotEl = document.getElementById('dock-friend-dot') as HTMLSpanElement | null;
  const labelEl = document.getElementById('dock-friend-label') as HTMLSpanElement | null;
  const catsBtn = document.getElementById('dock-btn-cats') as HTMLButtonElement | null;
  const friendsBtn = document.getElementById('dock-btn-friends') as HTMLButtonElement | null;

  let topFriend: QuickFriendInfo | null = null;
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

  const applySummary = (s: SocialSummaryPayload | null | undefined) => {
    signedIn = Boolean(s?.signedIn);
    const list = Array.isArray(s?.quickFriends) ? s.quickFriends : [];
    const active = list.find((f) => !f.dnd && !f.muted) ?? list[0] ?? null;
    topFriend = active;
    if (dotEl) {
      if (active) {
        dotEl.style.background = getBreedSwatchStyle(active.breed);
        dotEl.classList.remove('is-empty');
      } else {
        dotEl.style.background = '';
        dotEl.classList.add('is-empty');
      }
    }
    if (labelEl) {
      if (active) {
        const shortName = active.name.length > 4 ? `${active.name.slice(0, 4)}…` : active.name;
        labelEl.textContent = `戳${shortName}`;
      } else {
        labelEl.textContent = signedIn ? '加好友' : '找搭子';
      }
    }
    if (pokeBtn) {
      pokeBtn.title = active
        ? `一键派小猫去「${active.name}」桌面串门捣蛋`
        : '打开好友面板，添加工位搭子';
    }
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
    const kinds = ['mischief', 'peek', 'offer'] as const;
    const kind = kinds[pokeToggle % kinds.length];
    pokeToggle += 1;
    const prevLabel = labelEl?.textContent ?? '';
    if (labelEl) labelEl.textContent = kind === 'offer' ? '已投喂!' : kind === 'peek' ? '去偷瞄!' : '去捣蛋!';
    pokeBtn.disabled = true;
    void invoke('social_rpc', {
      operation: 'send',
      payload: {
        petId: target.id,
        peerName: target.name,
        kind,
        body: '',
        clientId: crypto.randomUUID(),
      },
    })
      .catch(() => {})
      .finally(() => {
        window.setTimeout(() => {
          pokeBtn.disabled = false;
          if (labelEl && prevLabel) labelEl.textContent = prevLabel;
        }, 900);
      });
  });

  catsBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void invoke('open_companion_panel', { tab: 'cats', peerId: null, pinned: true }).catch(() => {});
  });

  friendsBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const targetPeer = topFriend?.id ?? null;
    void invoke('open_companion_panel', {
      tab: targetPeer ? 'room' : 'friends',
      peerId: targetPeer,
      pinned: true,
    }).catch(() => {});
  });

  try {
    const initial = await invoke<SocialSummaryPayload>('social_status');
    applySummary(initial);
  } catch {
    // non-Tauri preview
  }

  try {
    await listen<SocialSummaryPayload>('momoyu-social-summary', (ev) => {
      applySummary(ev.payload);
    });
  } catch {
    // non-Tauri preview
  }

  return {
    notifyPointerInside: showDock,
    notifyPointerLeave: scheduleHide,
  };
}
