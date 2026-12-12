import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { applyPetInteraction, type PetInteractionTarget } from '../petInteraction';
import { GuestCatStage } from './guestCatStage';

export interface FriendInteractionEvent {
  kind: 'wave' | 'highfive' | 'offer' | 'peek' | 'mischief' | 'sync_typing' | string;
  sender: string;
  senderId?: string;
  breed?: string;
  preview?: boolean;
}

export interface FriendStageOptions {
  getTarget: () => { target: PetInteractionTarget | null; is3d: boolean };
  isPrivacyActive: () => boolean;
  onAudioFeedback?: (kind: string) => void;
  onCustomPlay?: (kind: string) => boolean;
  onGuestKeySlap?: (vk: number) => void;
}

const ACTION_COPY: Record<string, { emoji: string; verb: string; emotion: string; durationMs: number }> = {
  peek: {
    emoji: '👀',
    verb: '从屏边探头偷瞄你！',
    emotion: 'curious',
    durationMs: 3600,
  },
  mischief: {
    emoji: '😈',
    verb: '溜过来抢拍你的键盘捣蛋！',
    emotion: 'cross',
    durationMs: 3800,
  },
  sync_typing: {
    emoji: '⚡',
    verb: '钻进来陪你同频狂打摸鱼！',
    emotion: 'happy',
    durationMs: 4200,
  },
  wave: {
    emoji: '👋',
    verb: '串门向你的小猫招了招手',
    emotion: 'happy',
    durationMs: 3200,
  },
  highfive: {
    emoji: '🐾',
    verb: '蹦过来和你的小猫击掌！',
    emotion: 'chin',
    durationMs: 3600,
  },
  offer: {
    emoji: '🐟',
    verb: '叼来一条小鱼干贴贴投喂！',
    emotion: 'chin',
    durationMs: 4000,
  },
};

export interface OutgoingInteractionEvent {
  kind: 'wave' | 'highfive' | 'offer' | 'peek' | 'mischief' | 'sync_typing' | string;
  targetName?: string;
  targetId?: string;
}

export interface FriendStageController {
  triggerVisit: (payload: FriendInteractionEvent) => void;
  triggerOutgoing: (payload: OutgoingInteractionEvent) => void;
  onPointerMove: (clientX: number, clientY: number) => void;
  setLocalDnd: (dnd: boolean) => void;
}

export async function initPetFriendStage(opts: FriendStageOptions): Promise<FriendStageController> {
  const bubble = document.getElementById('friend-interaction-bubble');
  const iconEl = document.getElementById('friend-bubble-icon');
  const textEl = document.getElementById('friend-bubble-text');
  const closeBtn = document.getElementById('btn-friend-bubble-close');
  const guestCanvas = document.getElementById('guest-cat-canvas') as HTMLCanvasElement | null;
  let hideTimer: number | null = null;
  let localDnd = (() => {
    try {
      return window.localStorage.getItem('momoyu_social_dnd') === '1';
    } catch {
      return false;
    }
  })();

  const guestStage = guestCanvas
    ? new GuestCatStage(guestCanvas, {
        onKeySlap: (vk) => opts.onGuestKeySlap?.(vk),
        onHostReaction: (reaction) => {
          const { target, is3d } = opts.getTarget();
          if (!target) return;
          applyPetInteraction(target, is3d, {
            kind: 'emotion',
            emotion: reaction,
            source: 'desktop',
            durationMs: 3200,
          });
        },
      })
    : null;

  const hideBubble = () => {
    if (hideTimer !== null) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (bubble) {
      bubble.classList.add('hidden');
      bubble.classList.remove('pop-in');
    }
  };

  if (closeBtn) {
    closeBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      hideBubble();
    });
  }

  if (bubble) {
    bubble.addEventListener('click', () => {
      hideBubble();
      void invoke('open_friends_window').catch(() => {});
    });
  }

  const triggerVisit = (payload: FriendInteractionEvent) => {
    if (!payload || opts.isPrivacyActive()) return;
    if (localDnd && !payload.preview) return;

    const meta = ACTION_COPY[payload.kind] || {
      emoji: '🐾',
      verb: '来你的桌面串门啦',
      emotion: 'happy',
      durationMs: 3200,
    };
    const sender = (payload.sender || '好友小猫').trim();

    if (guestStage) {
      guestStage.enqueueVisit({
        kind: payload.kind,
        sender,
        breed: payload.breed,
      });
    }

    const handledCustom = opts.onCustomPlay?.(payload.kind) ?? false;
    if (!handledCustom && !guestStage) {
      const { target, is3d } = opts.getTarget();
      if (target) {
        applyPetInteraction(target, is3d, {
          kind: 'emotion',
          emotion: meta.emotion,
          source: 'desktop',
          durationMs: meta.durationMs,
        });
        if (payload.kind === 'wave' && typeof target.callCatByName === 'function') {
          target.callCatByName();
        }
      }
    }

    opts.onAudioFeedback?.(payload.kind);

    if (bubble && iconEl && textEl) {
      iconEl.textContent = meta.emoji;
      textEl.textContent = `「${sender}」${meta.verb}`;
      bubble.classList.remove('hidden');
      bubble.classList.remove('pop-in');
      void bubble.offsetWidth;
      bubble.classList.add('pop-in');
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(hideBubble, 5200);
    }
  };

  const OUTGOING_COPY: Record<
    string,
    { emoji: string; verb: string; emotion: 'happy' | 'curious' | 'chin'; slaps: number[] }
  > = {
    peek: { emoji: '👀', verb: '探头去偷瞄对方桌面啦', emotion: 'curious', slaps: [0x46] },
    mischief: { emoji: '😈', verb: '溜去抢拍对方键盘捣蛋！', emotion: 'happy', slaps: [0x41, 0x4b, 0x53, 0x4c] },
    sync_typing: {
      emoji: '⚡',
      verb: '已开启同频摸鱼连击！',
      emotion: 'happy',
      slaps: [0x41, 0x4a, 0x53, 0x4b, 0x44, 0x4c],
    },
    highfive: { emoji: '🐾', verb: '伸爪向对方隔空击掌！', emotion: 'chin', slaps: [0x20, 0x48] },
    offer: { emoji: '🐟', verb: '叼起小鱼干飞奔投喂！', emotion: 'chin', slaps: [0x46, 0x4a] },
    wave: { emoji: '👋', verb: '开心地向对方招了招手', emotion: 'happy', slaps: [0x48] },
  };

  const triggerOutgoing = (payload: OutgoingInteractionEvent) => {
    if (!payload || opts.isPrivacyActive()) return;
    const meta = OUTGOING_COPY[payload.kind] || {
      emoji: '🐾',
      verb: '出发去好友桌面串门啦',
      emotion: 'happy' as const,
      slaps: [0x46],
    };
    const targetName = (payload.targetName || '好友').trim();

    const { target, is3d } = opts.getTarget();
    if (target) {
      applyPetInteraction(target, is3d, {
        kind: 'emotion',
        emotion: meta.emotion,
        source: 'desktop',
        durationMs: 2600,
      });
      if (
        (payload.kind === 'wave' || payload.kind === 'peek') &&
        typeof target.callCatByName === 'function'
      ) {
        target.callCatByName();
      }
    }
    meta.slaps.forEach((vk, i) => {
      window.setTimeout(() => opts.onGuestKeySlap?.(vk), i * 115);
    });
    guestStage?.playOutgoingBurst(payload.kind);
    opts.onAudioFeedback?.(payload.kind);

    if (bubble && iconEl && textEl) {
      iconEl.textContent = meta.emoji;
      textEl.textContent = `发往「${targetName}」· ${meta.verb}`;
      bubble.classList.remove('hidden');
      bubble.classList.remove('pop-in');
      void bubble.offsetWidth;
      bubble.classList.add('pop-in');
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(hideBubble, 3600);
    }
  };

  try {
    await listen<FriendInteractionEvent>('momoyu-friend-interaction', (ev) => {
      triggerVisit(ev.payload);
    });
  } catch {
    // non-Tauri browser preview
  }

  try {
    await listen<OutgoingInteractionEvent>('momoyu-social-outgoing', (ev) => {
      triggerOutgoing(ev.payload);
    });
  } catch {
    // non-Tauri browser preview
  }

  try {
    await listen<{ dnd: boolean }>('momoyu-social-dnd-changed', (ev) => {
      localDnd = Boolean(ev.payload?.dnd);
      if (localDnd) {
        guestStage?.clear();
        hideBubble();
      }
    });
  } catch {
    // non-Tauri browser preview
  }

  return {
    triggerVisit,
    triggerOutgoing,
    onPointerMove: (cx, cy) => guestStage?.onPointerClientMove(cx, cy),
    setLocalDnd: (dnd) => {
      localDnd = dnd;
      if (dnd) {
        guestStage?.clear();
        hideBubble();
      }
    },
  };
}
