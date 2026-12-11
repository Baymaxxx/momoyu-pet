import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { applyPetInteraction, type PetInteractionTarget } from '../petInteraction';

export interface FriendInteractionEvent {
  kind: 'wave' | 'highfive' | 'offer' | string;
  sender: string;
}

export interface FriendStageOptions {
  getTarget: () => { target: PetInteractionTarget | null; is3d: boolean };
  isPrivacyActive: () => boolean;
  onAudioFeedback?: (kind: string) => void;
  onCustomPlay?: (kind: string) => boolean;
}

const ACTION_COPY: Record<string, { emoji: string; verb: string; emotion: string; durationMs: number }> = {
  wave: {
    emoji: '👋',
    verb: '向你的小猫招了招手',
    emotion: 'happy',
    durationMs: 3200,
  },
  highfive: {
    emoji: '🐾',
    verb: '和你的小猫隔空击掌！',
    emotion: 'chin',
    durationMs: 3400,
  },
  offer: {
    emoji: '🐟',
    verb: '投喂了一条小鱼干！',
    emotion: 'happy',
    durationMs: 3600,
  },
};

export async function initPetFriendStage(opts: FriendStageOptions): Promise<void> {
  const bubble = document.getElementById('friend-interaction-bubble');
  const iconEl = document.getElementById('friend-bubble-icon');
  const textEl = document.getElementById('friend-bubble-text');
  const closeBtn = document.getElementById('btn-friend-bubble-close');
  let hideTimer: number | null = null;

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

  await listen<FriendInteractionEvent>('momoyu-friend-interaction', (ev) => {
    const payload = ev.payload;
    if (!payload || opts.isPrivacyActive()) return;

    const meta = ACTION_COPY[payload.kind] || {
      emoji: '🐾',
      verb: '向你的小猫打了招呼',
      emotion: 'happy',
      durationMs: 3000,
    };
    const sender = (payload.sender || '好友小猫').trim();

    const handledCustom = opts.onCustomPlay?.(payload.kind) ?? false;
    if (!handledCustom) {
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
      hideTimer = window.setTimeout(hideBubble, 4800);
    }
  });
}
