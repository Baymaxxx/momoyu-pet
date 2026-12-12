import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { applyPetInteraction, type PetInteractionTarget } from '../petInteraction';
import { GuestCatStage } from './guestCatStage';

export interface FriendInteractionEvent {
  kind:
    | 'wave'
    | 'highfive'
    | 'offer'
    | 'peek'
    | 'mischief'
    | 'sync_typing'
    | 'whisper'
    | 'counter_slap'
    | 'counter_caught'
    | 'counter_hug'
    | string;
  sender: string;
  senderId?: string;
  breed?: string;
  body?: string;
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
  peek: { emoji: '👀', verb: '正探头偷瞄你的屏幕！', emotion: 'curious', durationMs: 3600 },
  mischief: { emoji: '😈', verb: '钻上来抢拍你的键盘！', emotion: 'cross', durationMs: 3800 },
  sync_typing: { emoji: '⚡', verb: '邀你双猫同频摸鱼！', emotion: 'happy', durationMs: 4200 },
  offer: { emoji: '🐟', verb: '叼来小鱼干贴贴投喂！', emotion: 'chin', durationMs: 4000 },
  wave: { emoji: '👋', verb: '串门向你的小猫招手', emotion: 'happy', durationMs: 3200 },
  highfive: { emoji: '🐾', verb: '蹦过来和你隔空击掌！', emotion: 'chin', durationMs: 3600 },
  whisper: { emoji: '💬', verb: '发来桌面悄悄话', emotion: 'curious', durationMs: 3400 },
  counter_slap: { emoji: '💥', verb: '一巴掌反拍回来了！', emotion: 'cross', durationMs: 3600 },
  counter_caught: { emoji: '😳', verb: '当场把你抓包啦！', emotion: 'curious', durationMs: 3400 },
  counter_hug: { emoji: '💕', verb: '回礼贴贴蹭了蹭脸！', emotion: 'chin', durationMs: 3800 },
};

export interface OutgoingInteractionEvent {
  kind: string;
  targetName?: string;
  targetId?: string;
  body?: string;
}

export interface FriendStageController {
  triggerVisit: (payload: FriendInteractionEvent) => void;
  triggerOutgoing: (payload: OutgoingInteractionEvent) => void;
  onPointerMove: (clientX: number, clientY: number) => void;
  setLocalDnd: (dnd: boolean) => void;
}

interface CounterActionDef {
  label: string;
  secondary?: boolean;
  onClick: () => void;
}

export async function initPetFriendStage(opts: FriendStageOptions): Promise<FriendStageController> {
  const bubble = document.getElementById('friend-interaction-bubble');
  const iconEl = document.getElementById('friend-bubble-icon');
  const textEl = document.getElementById('friend-bubble-text');
  const actionsEl = document.getElementById('friend-bubble-actions');
  const closeBtn = document.getElementById('btn-friend-bubble-close');
  const guestCanvas = document.getElementById('guest-cat-canvas') as HTMLCanvasElement | null;
  let hideTimer: number | null = null;
  let lastSenderId: string | null = null;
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
    if (actionsEl) {
      actionsEl.innerHTML = '';
      actionsEl.classList.add('hidden');
    }
  };

  if (closeBtn) {
    closeBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      hideBubble();
    });
  }

  if (bubble) {
    const stop = (ev: Event) => ev.stopPropagation();
    bubble.addEventListener('mousedown', stop);
    bubble.addEventListener('pointerdown', stop);
    bubble.addEventListener('click', () => {
      const peerId = lastSenderId;
      hideBubble();
      void invoke('open_companion_panel', {
        tab: peerId ? 'room' : 'friends',
        peerId,
        pinned: true,
      }).catch(() => {});
    });
  }

  const sendCounterMove = (peerId: string, peerName: string, kind: string, body = '') => {
    hideBubble();
    void invoke('social_rpc', {
      operation: 'send',
      payload: {
        petId: peerId,
        peerName,
        kind,
        body,
        clientId: crypto.randomUUID(),
      },
    }).catch(() => {});
  };

  const renderBubble = (emoji: string, text: string, durationMs: number, actions: CounterActionDef[] = []) => {
    if (!bubble || !iconEl || !textEl) return;
    iconEl.textContent = emoji;
    textEl.textContent = text;
    if (actionsEl) {
      actionsEl.innerHTML = '';
      if (actions.length > 0) {
        actions.forEach((act) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = act.secondary ? 'friend-bubble-act-btn secondary' : 'friend-bubble-act-btn';
          btn.textContent = act.label;
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            act.onClick();
          });
          actionsEl.appendChild(btn);
        });
        actionsEl.classList.remove('hidden');
      } else {
        actionsEl.classList.add('hidden');
      }
    }
    bubble.classList.remove('hidden');
    bubble.classList.remove('pop-in');
    void bubble.offsetWidth;
    bubble.classList.add('pop-in');
    if (hideTimer !== null) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(hideBubble, durationMs);
  };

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
    const senderId = payload.senderId?.trim() || null;
    lastSenderId = senderId;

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

    const actions: CounterActionDef[] = [];
    if (senderId && !payload.preview) {
      if (payload.kind === 'mischief' || payload.kind === 'counter_slap') {
        actions.push({
          label: '⚡ 反拍',
          onClick: () => sendCounterMove(senderId, sender, 'counter_slap'),
        });
        actions.push({
          label: '🐟 和解',
          secondary: true,
          onClick: () => sendCounterMove(senderId, sender, 'offer'),
        });
      } else if (payload.kind === 'peek') {
        actions.push({
          label: '👀 抓到你了!',
          onClick: () => sendCounterMove(senderId, sender, 'counter_caught'),
        });
      } else if (payload.kind === 'offer') {
        actions.push({
          label: '💕 贴贴回礼',
          onClick: () => sendCounterMove(senderId, sender, 'counter_hug'),
        });
      } else if (payload.kind === 'sync_typing') {
        actions.push({
          label: '⚡ 同频开打',
          onClick: () => sendCounterMove(senderId, sender, 'sync_typing'),
        });
      } else if (payload.kind === 'whisper') {
        actions.push({
          label: '👍 收到',
          onClick: () => sendCounterMove(senderId, sender, 'whisper', '收到啦！'),
        });
        actions.push({
          label: '💬 回复',
          secondary: true,
          onClick: () => {
            hideBubble();
            void invoke('open_companion_panel', { tab: 'room', peerId: senderId, pinned: true }).catch(() => {});
          },
        });
      }
    }

    const whisperBody = payload.kind === 'whisper' && payload.body ? payload.body.trim().slice(0, 36) : '';
    const line = whisperBody ? `「${sender}」：${whisperBody}` : `「${sender}」${meta.verb}`;
    renderBubble(meta.emoji, line, actions.length > 0 ? 7200 : 5200, actions);
  };

  const OUTGOING_COPY: Record<
    string,
    { emoji: string; verb: string; emotion: 'happy' | 'curious' | 'chin'; slaps: number[] }
  > = {
    peek: { emoji: '👀', verb: '探头去抓包啦', emotion: 'curious', slaps: [0x46] },
    mischief: { emoji: '😈', verb: '溜去抢拍对方键盘！', emotion: 'happy', slaps: [0x41, 0x4b, 0x53, 0x4c] },
    sync_typing: {
      emoji: '⚡',
      verb: '开启双猫同频摸鱼！',
      emotion: 'happy',
      slaps: [0x41, 0x4a, 0x53, 0x4b, 0x44, 0x4c],
    },
    highfive: { emoji: '🐾', verb: '隔空击掌！', emotion: 'chin', slaps: [0x20, 0x48] },
    offer: { emoji: '🐟', verb: '叼起小鱼干飞奔投喂！', emotion: 'chin', slaps: [0x46, 0x4a] },
    wave: { emoji: '👋', verb: '开心地招了招手', emotion: 'happy', slaps: [0x48] },
    whisper: { emoji: '💬', verb: '桌面气泡已飘过去', emotion: 'happy', slaps: [0x46] },
    counter_slap: { emoji: '💥', verb: '一巴掌反拍回去！', emotion: 'happy', slaps: [0x41, 0x4b, 0x20] },
    counter_caught: { emoji: '👀', verb: '把对方当场抓包！', emotion: 'curious', slaps: [0x46, 0x4a] },
    counter_hug: { emoji: '💕', verb: '贴贴蹭脸回礼！', emotion: 'chin', slaps: [0x48] },
  };

  const triggerOutgoing = (payload: OutgoingInteractionEvent) => {
    if (!payload || opts.isPrivacyActive()) return;
    const meta = OUTGOING_COPY[payload.kind] || {
      emoji: '🐾',
      verb: '出发去串门啦',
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
        (payload.kind === 'wave' || payload.kind === 'peek' || payload.kind === 'whisper') &&
        typeof target.callCatByName === 'function'
      ) {
        target.callCatByName();
      }
    }
    meta.slaps.forEach((vk, i) => {
      window.setTimeout(() => opts.onGuestKeySlap?.(vk), i * 110);
    });
    guestStage?.playOutgoingBurst(payload.kind);
    opts.onAudioFeedback?.(payload.kind);

    const text =
      payload.kind === 'whisper' && payload.body
        ? `飘往「${targetName}」：${payload.body.trim().slice(0, 22)}`
        : `发往「${targetName}」· ${meta.verb}`;
    renderBubble(meta.emoji, text, 3600, []);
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

  try {
    await listen<FriendInteractionEvent>('momoyu-preview-friend-visit', (ev) => {
      triggerVisit({
        kind: ev.payload?.kind || 'mischief',
        sender: ev.payload?.sender || '工位搭子',
        breed: ev.payload?.breed || 'black',
        preview: true,
      });
    });
  } catch {
    // non-Tauri browser preview
  }

  return {
    triggerVisit,
    triggerOutgoing,
    onPointerMove: (clientX: number, clientY: number) => guestStage?.onPointerClientMove(clientX, clientY),
    setLocalDnd: (dnd: boolean) => {
      localDnd = dnd;
      if (localDnd) {
        guestStage?.clear();
        hideBubble();
      }
    },
  };
}
