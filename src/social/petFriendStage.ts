import { newClientId } from './clientId';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { applyPetInteraction, type PetInteractionTarget } from '../petInteraction';
import {
  GuestCatStage,
  resolveCounterKindForVisit,
  type ActiveDualCatSnapshot,
} from './guestCatStage';
import { decodeCoopMessage, stripCoopWireMarker } from './coopProtocol';
import { isFeatureRolledOut } from '../rollout';
import {
  markReceivedPartnerGiftTriedOn,
  recordReceivedPartnerGift,
  type ReceivedPartnerGiftRecord,
} from './partnerGiftBox';
import {
  buildBlindBoxVisitPayload,
  type BlindBoxCatVisitor,
  type BlindBoxVisitMode,
} from './blindBoxVisit';
import { createEmptyLoadout, type AccessoryLoadout, type WardrobeState } from '../wardrobeTypes';
import type { FxAssetCache, FxAtlasPlayer } from '../fxAtlas';
import { renderCatPortraitSvg } from './catIcons';
import { LiveCatAvatarScope } from './liveCatAvatar';
import { publishDesktopMail, PLUGIN_PENDING_OPEN_KEY } from '../plugins/desktopPresenceBridge';
import {
  awardInteractionPoints,
  getLatestMissedVisit,
  loadProgression,
  playWarmAtelierSound,
  queueMissedVisit,
  resolveFriendDisplayName,
} from './progression';
import { trackEvent } from '../analytics/telemetry';
import { decodeStickerMessage } from '../stickers/stickerProtocol';
import {
  initStickerMorphStage,
  type StickerMorphTriggerPayload,
} from '../stickers/stickerMorphStage';
import { shouldSuppressStickerMorph } from '../stickers/stickerMorphLogic';

export interface FriendInteractionEvent {
  kind:
    | 'wave'
    | 'highfive'
    | 'offer'
    | 'peek'
    | 'mischief'
    | 'sync_typing'
    | 'whisper'
    | 'coffee'
    | 'fireworks'
    | 'pomodoro'
    | 'cat_stack'
    | 'counter_slap'
    | 'counter_caught'
    | 'counter_hug'
    | string;
  sender: string;
  senderId?: string;
  breed?: string;
  body?: string;
  durationMs?: number;
  preview?: boolean;
  replayed?: boolean;
}

export interface FriendStageOptions {
  getTarget: () => { target: PetInteractionTarget | null; is3d: boolean };
  isPrivacyActive: () => boolean;
  isFullscreenYielded?: () => boolean;
  isDisplaySleeping?: () => boolean;
  isQuietMode?: () => boolean;
  isMuted?: () => boolean;
  getAccessoryPresence?: () => {
    hasHeadTopAccessory: boolean;
    hasFaceAccessory: boolean;
  };
  onStickerOverlayLayoutChange?: () => void;
  onAudioFeedback?: (kind: string) => void;
  onCustomPlay?: (kind: string) => boolean;
  onGuestKeySlap?: (vk: number) => void;
  onCaptureDualPolaroid?: (snapshot: ActiveDualCatSnapshot) => void;
  onTryEquipPartnerGift?: (gift: ReceivedPartnerGiftRecord) => void | Promise<void>;
  fxAtlasPlayer?: FxAtlasPlayer | null;
  fxAssetCache?: FxAssetCache | null;
  getHostBreed?: () => string;
  getSkinByBreed?: (breedId: string) => import('../catSkins').CatSkinConfig | null;
  getHostHeadCrownAnchor?: () => { x: number; y: number; unitScale?: number } | null;
  setHostOverride?: (active: boolean) => void;
}

const ACTION_COPY: Record<string, { verb: string; emotion: string; durationMs: number }> = {
  peek: { verb: '来探头偷瞄你啦', emotion: 'curious', durationMs: 4200 },
  mischief: { verb: '钻上键盘捣蛋啦', emotion: 'cross', durationMs: 4600 },
  sync_typing: { verb: '邀你 60s 同频狂打', emotion: 'happy', durationMs: 4800 },
  offer: { verb: '叼来小鱼干贴贴', emotion: 'chin', durationMs: 4600 },
  wave: { verb: '向小猫招了招手', emotion: 'happy', durationMs: 3600 },
  highfive: { verb: '隔空击了个掌！', emotion: 'chin', durationMs: 3800 },
  coffee: { verb: '递来冰美式续命', emotion: 'chin', durationMs: 4600 },
  fireworks: { verb: '一起放暖金烟花！', emotion: 'happy', durationMs: 5000 },
  pomodoro: { verb: '邀你 25m 专注', emotion: 'happy', durationMs: 4800 },
  cat_stack: { verb: '跳到小猫头顶叠叠乐啦！', emotion: 'happy', durationMs: 6200 },
  whisper: { verb: '发来悄悄话', emotion: 'curious', durationMs: 4400 },
  counter_slap: { verb: '一爪反拍回来啦', emotion: 'cross', durationMs: 4000 },
  counter_caught: { verb: '把你当场抓包啦', emotion: 'curious', durationMs: 3800 },
  counter_hug: { verb: '贴贴蹭脸回礼啦', emotion: 'chin', durationMs: 4200 },
  travel_postcard: { verb: '寄来采风明信片！', emotion: 'happy', durationMs: 6200 },
  travel_reply: { verb: '寄来暖心手信回礼', emotion: 'chin', durationMs: 5600 },
};

function parseTravelPayload(raw?: string): {
  city?: string;
  souvenir?: string;
  title?: string;
  diary?: string;
} | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') return obj;
  } catch {}
  return null;
}

export interface OutgoingInteractionEvent {
  kind: string;
  targetName?: string;
  targetId?: string;
  targetBreed?: string;
  myBreed?: string;
  body?: string;
}

export interface FriendStageController {
  triggerVisit: (payload: FriendInteractionEvent) => void;
  triggerOutgoing: (payload: OutgoingInteractionEvent) => void;
  triggerBlindBoxVisit: (visitor: BlindBoxCatVisitor, mode?: BlindBoxVisitMode) => void;
  triggerStickerMorph: (payload: StickerMorphTriggerPayload) => boolean;
  cancelStickerMorph: () => void;
  isStickerMorphActive: () => boolean;
  getActiveDualCatSnapshot: () => ActiveDualCatSnapshot;
  notifyHostKeyTap: () => void;
  showNotice: (breed: string, text: string, actions?: CounterActionDef[], durationMs?: number) => void;
  onPointerMove: (clientX: number, clientY: number) => void;
  onUserActivity: () => void;
  tryHandleClick: (clientX: number, clientY: number) => boolean;
  tryHandleStickerClick: (clientX: number, clientY: number) => boolean;
  tryHandleOverlayClick: (clientX: number, clientY: number) => boolean;
  setLocalDnd: (dnd: boolean) => void;
}

export interface CounterActionDef {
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
  const unreadBadge = document.getElementById('momoyu-unread-badge') as HTMLButtonElement | null;
  const unreadCountEl = document.getElementById('momoyu-unread-count');
  const guestCanvas = document.getElementById('guest-cat-canvas') as HTMLCanvasElement | null;

  let hideTimer: number | null = null;
  let lastSenderId: string | null = null;
  let lastSenderName = '工位搭子';
  let lastSenderBreed = 'calico';
  let lastUserActiveAt = Date.now();
  let localDnd = (() => {
    try {
      return window.localStorage.getItem('momoyu_social_dnd') === '1';
    } catch {
      return false;
    }
  })();

  let cloudUnreadCount = 0;

  const syncUnreadBadge = () => {
    if (!unreadBadge) return;
    const wasHidden = unreadBadge.classList.contains('hidden');
    const localMissed = loadProgression().missedVisits.length;
    const count = Math.max(localMissed, cloudUnreadCount);
    if (count > 0) {
      if (unreadCountEl) unreadCountEl.textContent = count > 9 ? '9+' : String(count);
      unreadBadge.classList.remove('hidden');
    } else {
      unreadBadge.classList.add('hidden');
    }
    const nowHidden = unreadBadge.classList.contains('hidden');
    if (wasHidden !== nowHidden || !nowHidden) {
      opts.onStickerOverlayLayoutChange?.();
    }
  };
  syncUnreadBadge();

  const getSuppressionState = () => ({
    dnd: localDnd,
    quietMode: opts.isQuietMode?.() ?? false,
    privacyActive: opts.isPrivacyActive(),
    fullscreenYielded: opts.isFullscreenYielded?.() ?? false,
    displaySleeping: opts.isDisplaySleeping?.() ?? false,
  });

  const stickerMorphStage = initStickerMorphStage({
    getTarget: () => {
      const res = opts.getTarget();
      return {
        target: res.target as unknown as import('../stickers/stickerMorphStage').StickerPerformanceHost | null,
        is3d: res.is3d,
      };
    },
    getAccessoryPresence: opts.getAccessoryPresence,
    getSuppressionState,
    isMuted: opts.isMuted,
    onOverlayLayoutChange: opts.onStickerOverlayLayoutChange,
  });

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
        fxAtlasPlayer: opts.fxAtlasPlayer ?? null,
        fxAssetCache: opts.fxAssetCache ?? null,
        getHostBreed: opts.getHostBreed,
        getSkinByBreed: opts.getSkinByBreed,
        getHostHeadCrownAnchor: opts.getHostHeadCrownAnchor,
        setHostOverride: opts.setHostOverride,
        isMuted: opts.isMuted,
      })
    : null;

  const bubbleAvatarScope = new LiveCatAvatarScope();

  const hideBubble = () => {
    bubbleAvatarScope.disposeAll();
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
    opts.onStickerOverlayLayoutChange?.();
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
        pinned: false,
      }).catch(() => {});
    });
  }

  if (unreadBadge) {
    const stop = (ev: Event) => ev.stopPropagation();
    unreadBadge.addEventListener('mousedown', stop);
    unreadBadge.addEventListener('pointerdown', stop);
    unreadBadge.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const latest = getLatestMissedVisit();
      let targetPeerId = latest?.senderId || null;
      let targetPeerName = latest?.senderName || '';
      let targetPeerBreed = latest?.breed || 'ragdoll';
      if (!targetPeerId && cloudUnreadCount > 0) {
        try {
          const homeRes = await invoke<{
            contacts?: Array<{ id: string; name?: string; breed?: string; unread?: number }>;
          }>('social_rpc', {
            operation: 'home',
            payload: {},
          });
          const withUnread = (homeRes?.contacts || []).find((c) => Number(c.unread || 0) > 0);
          if (withUnread?.id) {
            targetPeerId = withUnread.id;
            targetPeerName = withUnread.name || '';
            targetPeerBreed = withUnread.breed || 'ragdoll';
          }
        } catch {}
      }
      if (targetPeerId && targetPeerName) {
        try {
          window.localStorage.setItem(
            'momoyu_pending_room_peer_v1',
            JSON.stringify({ id: targetPeerId, name: targetPeerName, breed: targetPeerBreed }),
          );
        } catch {}
      }
      trackEvent('unread_badge_click', { hasPeer: Boolean(targetPeerId) });
      void invoke('open_companion_panel', {
        tab: targetPeerId ? 'room' : 'friends',
        peerId: targetPeerId,
        pinned: false,
      }).catch(() => {});
    });
  }

  window.addEventListener('storage', (ev) => {
    if (ev.key === 'momoyu_v040_progression_v1') {
      syncUnreadBadge();
    }
  });

  const sendCounterMove = (peerId: string, peerName: string, peerBreed: string, kind: string, body = '') => {
    hideBubble();
    const prog = loadProgression();
    const res = awardInteractionPoints(prog, {
      peerId,
      peerDisplayName: resolveFriendDisplayName(prog, peerId, peerName),
      kind: 'counter',
    });
    if (res.newlyUnlocked.length > 0) {
      playWarmAtelierSound('unlock', opts.isMuted?.());
    }
    if (peerId === '__coach__') {
      guestStage?.playOutgoingMirrorVisit({
        kind,
        targetName: '小橘官猫',
        targetBreed: 'orange-tabby',
      });
      renderBubble('orange-tabby', `反击小橘官猫成功！互动值 +${res.awarded}`, 3800, []);
      return;
    }
    void invoke('social_rpc', {
      operation: 'send',
      payload: {
        petId: peerId,
        peerName,
        peerBreed,
        kind,
        body,
        clientId: newClientId(),
      },
    }).catch(() => {});
  };

  const renderBubble = (breedId: string, text: string, durationMs: number, actions: CounterActionDef[] = []) => {
    if (!bubble || !iconEl || !textEl) return;
    bubbleAvatarScope.disposeAll();
    if (bubble) {
      bubble.classList.remove('hidden');
    }
    iconEl.innerHTML = renderCatPortraitSvg(breedId, 18, 'none');
    bubbleAvatarScope.hydrate(iconEl, () => ({ interactive: false, framing: 'head' }));
    textEl.textContent = text;
    opts.onStickerOverlayLayoutChange?.();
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
    bubble.classList.remove('pop-in');
    void bubble.offsetWidth;
    bubble.classList.add('pop-in');
    if (hideTimer !== null) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(hideBubble, durationMs);
  };

  const getCurrentDualCatSnapshot = (fallback?: {
    guestName?: string;
    guestBreed?: string;
    isStacked?: boolean;
  }): ActiveDualCatSnapshot => {
    const live = guestStage?.getActiveDualCatSnapshot();
    if (live && live.active) return live;
    return {
      active: Boolean(fallback?.guestName),
      kind: fallback?.isStacked ? 'cat_stack' : 'wave',
      isStacked: Boolean(fallback?.isStacked),
      direction: 'incoming',
      guestBreed: fallback?.guestBreed || lastSenderBreed || 'calico',
      guestName: fallback?.guestName || lastSenderName || '工位搭子',
      startedAt: Date.now(),
      remainingMs: 0,
    };
  };

  const emitCaptureDualPolaroid = (fallback?: {
    guestName?: string;
    guestBreed?: string;
    isStacked?: boolean;
  }) => {
    const snapshot = getCurrentDualCatSnapshot(fallback);
    if (opts.onCaptureDualPolaroid) {
      opts.onCaptureDualPolaroid(snapshot);
      return;
    }
    try {
      if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('momoyu-capture-dual-polaroid', { detail: snapshot }));
      }
    } catch {}
  };

  const applyPartnerGiftTryOn = async (gift: ReceivedPartnerGiftRecord) => {
    markReceivedPartnerGiftTriedOn(gift.id);
    if (opts.onTryEquipPartnerGift) {
      await opts.onTryEquipPartnerGift(gift);
      renderBubble(gift.senderBreed || lastSenderBreed, `已试戴「${gift.itemName}」啦！`, 3600, [
        {
          label: '📷 合影',
          secondary: true,
          onClick: () =>
            emitCaptureDualPolaroid({
              guestName: gift.senderName,
              guestBreed: gift.senderBreed,
              isStacked: false,
            }),
        },
      ]);
      return;
    }
    let nextLoadout: AccessoryLoadout = createEmptyLoadout();
    try {
      const curState = await invoke<WardrobeState>('get_wardrobe_state');
      if (curState?.activeAccessories) {
        nextLoadout = { ...createEmptyLoadout(), ...curState.activeAccessories };
      }
    } catch {}
    if (gift.slot === 'headTop') nextLoadout.headTop = gift.itemId;
    else if (gift.slot === 'face') nextLoadout.face = gift.itemId;
    else if (gift.slot === 'neck') nextLoadout.neck = gift.itemId;
    try {
      await invoke('set_wardrobe_accessories', { loadout: nextLoadout });
    } catch {}
    renderBubble(gift.senderBreed || lastSenderBreed, `已试戴「${gift.itemName}」啦！`, 3600, [
      {
        label: '📷 合影',
        secondary: true,
        onClick: () =>
          emitCaptureDualPolaroid({
            guestName: gift.senderName,
            guestBreed: gift.senderBreed,
            isStacked: false,
          }),
      },
    ]);
  };

  const triggerVisit = (payload: FriendInteractionEvent) => {
    if (!payload) return;

    const prog = loadProgression();
    const senderId = payload.senderId?.trim() || null;
    const rawSender = (payload.sender || '工位搭子').trim();
    const sender = senderId ? resolveFriendDisplayName(prog, senderId, rawSender) : rawSender;
    const breed = payload.breed || 'calico';

    // Partner Sticker Morph (incoming guest performance)
    const decodedSticker = decodeStickerMessage(payload.kind, payload.body);
    if (decodedSticker) {
      const source = payload.replayed ? 'manual_replay' : 'incoming';
      const suppressed = shouldSuppressStickerMorph({
        ...getSuppressionState(),
        source,
      });
      if (suppressed) {
        if (!payload.preview && !payload.replayed) {
          queueMissedVisit({
            senderId: senderId || '',
            senderName: sender,
            breed,
            kind: payload.kind,
            body: decodedSticker.fallbackText,
          });
          syncUnreadBadge();
        }
        return;
      }
      lastSenderId = senderId;
      lastSenderName = sender;
      lastSenderBreed = breed;
      guestStage?.clear();
      hideBubble();
      stickerMorphStage.trigger({
        stickerId: decodedSticker.id,
        role: 'guest',
        senderName: sender,
        source,
      });
      return;
    }

    // Structured Coop Wire Protocol (`cat_stack` / `gift_box` over `kind: 'whisper'`)
    const socialCoopEnabled = isFeatureRolledOut('social_coop_v1');
    const decodedCoop = decodeCoopMessage(payload.kind, payload.body);
    const cleanedCoopFallback = decodedCoop
      ? stripCoopWireMarker(decodedCoop.fallbackText)
      : '';

    if (opts.isPrivacyActive()) return;

    // Away (>=60s idle) or DND: store into Unread Fish Badge so user NEVER misses a visit!
    const isAway = Date.now() - lastUserActiveAt >= 60_000;
    if (!payload.preview && !payload.replayed && (localDnd || isAway)) {
      if (socialCoopEnabled && decodedCoop && decodedCoop.t === 'gift_box') {
        recordReceivedPartnerGift({
          senderName: sender,
          senderId: senderId || undefined,
          senderBreed: breed,
          itemId: decodedCoop.itemId,
          itemName: decodedCoop.itemName,
          rarity: decodedCoop.rarity,
          slot: decodedCoop.slot,
        });
      }
      queueMissedVisit({
        senderId: senderId || '',
        senderName: sender,
        breed,
        kind: decodedCoop && !socialCoopEnabled ? 'whisper' : payload.kind,
        body: decodedCoop ? cleanedCoopFallback : stripCoopWireMarker(payload.body || ''),
      });
      syncUnreadBadge();
      return;
    }

    if (decodedCoop && socialCoopEnabled) {
      lastSenderId = senderId;
      lastSenderName = sender;
      lastSenderBreed = breed;
      if (stickerMorphStage.isActive()) {
        stickerMorphStage.cancel();
      }

      if (decodedCoop.t === 'cat_stack') {
        if (guestStage) {
          guestStage.playVisit({
            kind: 'cat_stack',
            sender,
            breed,
            direction: 'incoming',
            durationMs: payload.durationMs,
          });
        }
        opts.onAudioFeedback?.('cat_stack');
        playWarmAtelierSound('bell', opts.isMuted?.());
        const stackActions: CounterActionDef[] = [
          {
            label: '📷 合影',
            onClick: () =>
              emitCaptureDualPolaroid({ guestName: sender, guestBreed: breed, isStacked: true }),
          },
        ];
        if (senderId && !payload.preview && !senderId.startsWith('blindbox:')) {
          stackActions.push({
            label: '回礼贴贴',
            secondary: true,
            onClick: () => sendCounterMove(senderId, sender, breed, 'counter_hug'),
          });
        }
        const moodPart = decodedCoop.mood ? `（${decodedCoop.mood}）` : '';
        renderBubble(breed, `${sender}嗖地跳到小猫头顶叠叠乐啦${moodPart}`, 7600, stackActions);
        return;
      }

      if (decodedCoop.t === 'gift_box') {
        const savedGift = recordReceivedPartnerGift({
          senderName: sender,
          senderId: senderId || undefined,
          senderBreed: breed,
          itemId: decodedCoop.itemId,
          itemName: decodedCoop.itemName,
          rarity: decodedCoop.rarity,
          slot: decodedCoop.slot,
        });
        if (guestStage) {
          guestStage.playVisit({
            kind: 'offer',
            sender,
            breed,
            direction: 'incoming',
            durationMs: payload.durationMs,
          });
        }
        opts.onAudioFeedback?.('offer');
        playWarmAtelierSound('unlock', opts.isMuted?.());
        const giftActions: CounterActionDef[] = [
          {
            label: '试戴',
            onClick: () => {
              void applyPartnerGiftTryOn(savedGift);
            },
          },
        ];
        if (senderId && !payload.preview && !senderId.startsWith('blindbox:')) {
          giftActions.push({
            label: '回礼贴贴',
            secondary: true,
            onClick: () => sendCounterMove(senderId, sender, breed, 'counter_hug'),
          });
        }
        giftActions.push({
          label: '📷 合影',
          secondary: true,
          onClick: () =>
            emitCaptureDualPolaroid({ guestName: sender, guestBreed: breed, isStacked: false }),
        });
        renderBubble(
          breed,
          `你的搭子 ${sender} 刚帮你拆出了「${decodedCoop.itemName}」！`,
          8600,
          giftActions,
        );
        return;
      }
    }

    const effectiveVisitKind =
      !socialCoopEnabled && (payload.kind === 'cat_stack' || decodedCoop)
        ? 'whisper'
        : payload.kind;
    const meta = ACTION_COPY[effectiveVisitKind] || {
      verb: '来你的桌面串门啦',
      emotion: 'happy',
      durationMs: 3600,
    };
    lastSenderId = senderId;
    lastSenderName = sender;
    lastSenderBreed = breed;

    const isTravelMail = effectiveVisitKind === 'travel_postcard' || effectiveVisitKind === 'travel_reply';
    const isBlindBoxPeer = Boolean(senderId && senderId.startsWith('blindbox:'));

    // Strict mutual exclusion with #sticker-morph-stage: cancel active sticker before visit stage
    if (!isTravelMail && stickerMorphStage.isActive()) {
      stickerMorphStage.cancel();
    }

    if (guestStage && !isTravelMail) {
      if (effectiveVisitKind === 'cat_stack' || typeof payload.durationMs === 'number') {
        guestStage.playVisit({
          kind: effectiveVisitKind,
          sender,
          breed,
          direction: 'incoming',
          durationMs: payload.durationMs,
        });
      } else {
        guestStage.enqueueVisit({
          kind: effectiveVisitKind,
          sender,
          breed,
          direction: 'incoming',
        });
      }
    }

    const handledCustom = opts.onCustomPlay?.(effectiveVisitKind) ?? false;
    if (!handledCustom && !guestStage) {
      const { target, is3d } = opts.getTarget();
      if (target) {
        applyPetInteraction(target, is3d, {
          kind: 'emotion',
          emotion: meta.emotion,
          source: 'desktop',
          durationMs: meta.durationMs,
        });
        if (effectiveVisitKind === 'wave' && typeof target.callCatByName === 'function') {
          target.callCatByName();
        }
      }
    }

    opts.onAudioFeedback?.(effectiveVisitKind);
    playWarmAtelierSound(effectiveVisitKind === 'mischief' ? 'boop' : 'bell', opts.isMuted?.());

    const travelMeta = isTravelMail ? parseTravelPayload(payload.body) : null;

    if (isTravelMail && !payload.preview) {
      const cityLabel = travelMeta?.city || '远方';
      void publishDesktopMail({
        pluginId: 'travel-frog',
        title:
          payload.kind === 'travel_reply'
            ? `${sender}寄来「${travelMeta?.souvenir || '暖心手信'}」回礼`
            : `${sender}寄来「${cityLabel}」联名明信片`,
        subtitle: payload.kind === 'travel_reply' ? `${sender}回礼` : cityLabel,
      });
      try {
        window.localStorage.setItem('momoyu_travel_open_album', '1');
      } catch {}
    }

    const actions: CounterActionDef[] = [];
    if (senderId && !payload.preview && !isBlindBoxPeer) {
      if (isTravelMail) {
        actions.push({
          label: '去拆明信片',
          onClick: () => {
            hideBubble();
            try {
              window.localStorage.setItem('momoyu_travel_open_album', '1');
              window.localStorage.setItem(PLUGIN_PENDING_OPEN_KEY, 'travel-frog');
            } catch {}
            void invoke('open_companion_panel', { tab: 'plugin:travel-frog', peerId: null, pinned: false }).catch(() => {});
          },
        });
      } else if (payload.kind === 'mischief' || payload.kind === 'counter_slap') {
        actions.push({
          label: '反拍',
          onClick: () => sendCounterMove(senderId, sender, breed, 'counter_slap'),
        });
        actions.push({
          label: '投喂',
          secondary: true,
          onClick: () => sendCounterMove(senderId, sender, breed, 'offer'),
        });
      } else if (payload.kind === 'peek') {
        actions.push({
          label: '抓包',
          onClick: () => sendCounterMove(senderId, sender, breed, 'counter_caught'),
        });
      } else if (payload.kind === 'coffee') {
        actions.push({
          label: '一爪拍飞',
          onClick: () => sendCounterMove(senderId, sender, breed, 'counter_slap'),
        });
        actions.push({
          label: '贴贴回礼',
          secondary: true,
          onClick: () => sendCounterMove(senderId, sender, breed, 'counter_hug'),
        });
      } else if (payload.kind === 'offer') {
        actions.push({
          label: '回礼',
          onClick: () => sendCounterMove(senderId, sender, breed, 'counter_hug'),
        });
      } else if (payload.kind === 'sync_typing') {
        actions.push({
          label: '同频',
          onClick: () => sendCounterMove(senderId, sender, breed, 'sync_typing'),
        });
      } else if (effectiveVisitKind === 'cat_stack') {
        actions.push({
          label: '贴贴',
          onClick: () => sendCounterMove(senderId, sender, breed, 'counter_hug'),
        });
      } else if (effectiveVisitKind === 'whisper') {
        actions.push({
          label: '收到啦',
          onClick: () => sendCounterMove(senderId, sender, breed, 'whisper', '收到啦！'),
        });
        actions.push({
          label: '回复',
          secondary: true,
          onClick: () => {
            hideBubble();
            void invoke('open_companion_panel', { tab: 'room', peerId: senderId, pinned: false }).catch(() => {});
          },
        });
      }
    }

    // 双猫同框期间提供轻巧的「📷 合影」入口，供上层一键拍双猫 3:4 拍立得
    if (socialCoopEnabled && !isTravelMail && guestStage && actions.length < 3) {
      actions.push({
        label: '📷 合影',
        secondary: actions.length > 0,
        onClick: () =>
          emitCaptureDualPolaroid({
            guestName: sender,
            guestBreed: breed,
            isStacked: effectiveVisitKind === 'cat_stack',
          }),
      });
    }

    const rawWhisper = decodedCoop
      ? cleanedCoopFallback
      : stripCoopWireMarker(payload.body || '');
    const whisperBody =
      effectiveVisitKind === 'whisper' && rawWhisper ? rawWhisper.trim().slice(0, 44) : '';
    let line = whisperBody ? `${sender}：${whisperBody}` : `${sender}${meta.verb}`;
    if (payload.kind === 'travel_postcard' && travelMeta?.city) {
      line = `${sender}的小猫寄来「${travelMeta.city}」联名明信片（附手信·${travelMeta.souvenir || '小鱼干'}）`;
    } else if (payload.kind === 'travel_reply') {
      line = `${sender}回礼了「${travelMeta?.souvenir || '暖心手信'}」，快拆信看看！`;
    }
    renderBubble(breed, line, actions.length > 0 ? 7800 : 5400, actions);
  };

  const OUTGOING_COPY: Record<
    string,
    { verb: string; emotion: 'happy' | 'curious' | 'chin'; slaps: number[] }
  > = {
    peek: { verb: '探头抓包已抵达 ✓', emotion: 'curious', slaps: [0x46] },
    mischief: { verb: '溜去抢拍对方键盘 · 已送达 ✓', emotion: 'happy', slaps: [0x41, 0x4b, 0x53, 0x4c] },
    sync_typing: {
      verb: '开启 60s 双猫同频狂打 ✓',
      emotion: 'happy',
      slaps: [0x41, 0x4a, 0x53, 0x4b, 0x44, 0x4c],
    },
    highfive: { verb: '隔空击掌已送达 ✓', emotion: 'chin', slaps: [0x20, 0x48] },
    offer: { verb: '叼起小鱼干飞奔投喂 ✓', emotion: 'chin', slaps: [0x46, 0x4a] },
    coffee: { verb: '递上冰美式续命 ✓', emotion: 'chin', slaps: [0x46, 0x48] },
    fireworks: { verb: '双猫暖金烟花齐放 ✓', emotion: 'happy', slaps: [0x20, 0x4a, 0x4b] },
    pomodoro: { verb: '邀搭子同开 25m 番茄钟 ✓', emotion: 'happy', slaps: [0x46] },
    cat_stack: { verb: '开启双猫叠叠乐 ✓', emotion: 'happy', slaps: [0x20, 0x46] },
    wave: { verb: '开心招手已送达 ✓', emotion: 'happy', slaps: [0x48] },
    whisper: { verb: '悄悄话已飘往桌面 ✓', emotion: 'happy', slaps: [0x46] },
    counter_slap: { verb: '一爪反拍回去啦 ✓', emotion: 'happy', slaps: [0x41, 0x4b, 0x20] },
    counter_caught: { verb: '当场把对方抓包 ✓', emotion: 'curious', slaps: [0x46, 0x4a] },
    counter_hug: { verb: '贴贴蹭脸回礼 ✓', emotion: 'chin', slaps: [0x48] },
    travel_postcard: { verb: '寄出采风联名明信片 ✓', emotion: 'happy', slaps: [0x46] },
    travel_reply: { verb: '寄出暖心手信回礼 ✓', emotion: 'chin', slaps: [0x48] },
  };

  const triggerOutgoing = (payload: OutgoingInteractionEvent) => {
    if (!payload) return;

    // Partner Sticker Morph (outgoing self performance)
    const decodedSticker = decodeStickerMessage(payload.kind, payload.body);
    if (decodedSticker) {
      const suppressed = shouldSuppressStickerMorph({
        ...getSuppressionState(),
        source: 'outgoing',
      });
      if (!suppressed) {
        guestStage?.clear();
        hideBubble();
        stickerMorphStage.trigger({
          stickerId: decodedSticker.id,
          role: 'self',
          source: 'outgoing',
        });
      }
      return;
    }

    if (opts.isPrivacyActive()) return;
    const socialCoopEnabled = isFeatureRolledOut('social_coop_v1');
    const decodedCoop = decodeCoopMessage(payload.kind, payload.body);
    const effectiveKind =
      decodedCoop && socialCoopEnabled
        ? decodedCoop.t === 'cat_stack'
          ? 'cat_stack'
          : 'offer'
        : !socialCoopEnabled && (payload.kind === 'cat_stack' || decodedCoop)
          ? 'whisper'
          : payload.kind;

    const meta = OUTGOING_COPY[effectiveKind] || {
      verb: '出发去串门啦 ✓',
      emotion: 'happy' as const,
      slaps: [0x46],
    };
    const prog = loadProgression();
    const rawTarget = (payload.targetName || '搭子').trim();
    const targetName = payload.targetId
      ? resolveFriendDisplayName(prog, payload.targetId, rawTarget)
      : rawTarget;
    const targetBreed = payload.targetBreed || 'calico';

    const { target, is3d } = opts.getTarget();
    if (target) {
      applyPetInteraction(target, is3d, {
        kind: 'emotion',
        emotion: meta.emotion,
        source: 'desktop',
        durationMs: 2800,
      });
      if (
        (effectiveKind === 'wave' || effectiveKind === 'peek' || effectiveKind === 'whisper') &&
        typeof target.callCatByName === 'function'
      ) {
        target.callCatByName();
      }
    }
    meta.slaps.forEach((vk, i) => {
      window.setTimeout(() => opts.onGuestKeySlap?.(vk), i * 110);
    });

    // Strict mutual exclusion with #sticker-morph-stage
    if (stickerMorphStage.isActive()) {
      stickerMorphStage.cancel();
    }

    // Sender-Side Dual-Cat Mirror Stage: show friend's REAL breed cat reacting inside Remote Desk Portal!
    if (guestStage && effectiveKind !== 'travel_postcard' && effectiveKind !== 'travel_reply') {
      guestStage.playOutgoingMirrorVisit({
        kind: effectiveKind === 'whisper' ? 'wave' : effectiveKind,
        targetName,
        targetBreed,
      });
    }
    opts.onAudioFeedback?.(effectiveKind);
    playWarmAtelierSound(effectiveKind === 'mischief' ? 'boop' : 'bell', opts.isMuted?.());

    const text =
      decodedCoop && socialCoopEnabled
        ? decodedCoop.t === 'cat_stack'
          ? `与 ${targetName} 开启双猫叠叠乐 ✓`
          : `帮 ${targetName} 拆出了「${decodedCoop.itemName}」✓`
        : decodedCoop
          ? stripCoopWireMarker(decodedCoop.fallbackText).trim().slice(0, 44)
          : payload.kind === 'whisper' && payload.body
            ? stripCoopWireMarker(payload.body).trim().slice(0, 44)
            : `发往 ${targetName} · ${meta.verb}`;

    const outgoingActions: CounterActionDef[] =
      socialCoopEnabled && guestStage && effectiveKind !== 'travel_postcard' && effectiveKind !== 'travel_reply'
        ? [
            {
              label: '📷 合影',
              secondary: true,
              onClick: () =>
                emitCaptureDualPolaroid({
                  guestName: targetName,
                  guestBreed: targetBreed,
                  isStacked: effectiveKind === 'cat_stack',
                }),
            },
          ]
        : [];
    renderBubble(payload.myBreed || 'ragdoll', text, outgoingActions.length > 0 ? 5200 : 3800, outgoingActions);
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
        stickerMorphStage.cancel();
        hideBubble();
      }
    });
  } catch {
    // non-Tauri browser preview
  }

  try {
    await listen<StickerMorphTriggerPayload>('momoyu-sticker-morph', (ev) => {
      if (!ev.payload?.stickerId) return;
      guestStage?.clear();
      hideBubble();
      stickerMorphStage.trigger(ev.payload);
    });
  } catch {
    // non-Tauri browser preview
  }

  try {
    await listen<FriendInteractionEvent>('momoyu-preview-friend-visit', (ev) => {
      triggerVisit({
        kind: ev.payload?.kind || 'mischief',
        sender: ev.payload?.sender || '工位搭子',
        senderId: ev.payload?.senderId || '__coach__',
        breed: ev.payload?.breed || 'calico',
        body: ev.payload?.body,
        preview: ev.payload?.preview !== false,
      });
    });
  } catch {
    // non-Tauri browser preview
  }

  try {
    await listen<FriendInteractionEvent>('momoyu-replay-friend-visit', (ev) => {
      if (!ev.payload) return;
      syncUnreadBadge();
      triggerVisit({
        kind: ev.payload.kind || 'wave',
        sender: ev.payload.sender || '工位搭子',
        senderId: ev.payload.senderId,
        breed: ev.payload.breed || 'calico',
        body: ev.payload.body,
        replayed: true,
      });
    });
  } catch {
    // non-Tauri browser preview
  }

  try {
    await listen<{ unreadCount?: number; incomingRequests?: number; dnd?: boolean }>('momoyu-social-summary', (ev) => {
      if (!ev.payload) return;
      cloudUnreadCount = Number(ev.payload.unreadCount || 0) + Number(ev.payload.incomingRequests || 0);
      if (typeof ev.payload.dnd === 'boolean') localDnd = ev.payload.dnd;
      syncUnreadBadge();
    });
  } catch {}

  try {
    const initSum = await invoke<{ unreadCount?: number; incomingRequests?: number; dnd?: boolean }>('social_status');
    if (initSum) {
      cloudUnreadCount = Number(initSum.unreadCount || 0) + Number(initSum.incomingRequests || 0);
      if (typeof initSum.dnd === 'boolean') localDnd = initSum.dnd;
      syncUnreadBadge();
    }
  } catch {}

  try {
    await listen('momoyu-progression-updated', () => {
      syncUnreadBadge();
    });
  } catch {}

  const tryHandleStickerClick = (clientX: number, clientY: number): boolean => {
    return stickerMorphStage.tryHandleClick(clientX, clientY);
  };

  const tryHandleClick = (clientX: number, clientY: number): boolean => {
    if (stickerMorphStage.tryHandleClick(clientX, clientY)) return true;
    if (!guestStage) return false;
    const hit = guestStage.tryHandleClientClick(clientX, clientY);
    if (!hit.hit) return false;
    playWarmAtelierSound('boop', opts.isMuted?.());
    const peerId = lastSenderId;
    const peerName = lastSenderName;
    const peerBreed = lastSenderBreed;
    if (hit.kind === 'cat_stack') {
      renderBubble(peerBreed, `差一点滑下去！${peerName} 嗖地抱稳了小猫头顶～`, 4200, [
        {
          label: '📷 合影',
          secondary: true,
          onClick: () =>
            emitCaptureDualPolaroid({
              guestName: peerName,
              guestBreed: peerBreed,
              isStacked: true,
            }),
        },
      ]);
      return true;
    }
    const counterKind = resolveCounterKindForVisit(hit.kind || 'wave');
    if (peerId && !peerId.startsWith('blindbox:')) {
      sendCounterMove(peerId, peerName, peerBreed, counterKind);
    }
    const line =
      counterKind === 'counter_hug'
        ? `摸了摸来访的 ${peerName}，触发贴贴回礼！`
        : counterKind === 'counter_caught'
          ? `命中！当场把偷瞄的 ${peerName} 抓包啦！`
          : hit.kind === 'coffee'
            ? `POW！一爪把 ${peerName} 递来的冰美式拍飞成流星！`
            : `POW！一爪把捣蛋的 ${peerName} 拍飞成流星！`;
    renderBubble(peerBreed, line, 3600, []);
    return true;
  };

  const tryHandleOverlayClick = (clientX: number, clientY: number): boolean => {
    const hitRect = (el: HTMLElement | null): boolean => {
      if (!el || el.classList.contains('hidden')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    };
    if (unreadBadge && hitRect(unreadBadge)) {
      unreadBadge.click();
      return true;
    }
    if (bubble && hitRect(bubble)) {
      const hitBtn = Array.from(bubble.querySelectorAll<HTMLButtonElement>('button:not(.hidden)')).find((b) => hitRect(b));
      if (hitBtn) {
        hitBtn.click();
      } else {
        bubble.click();
      }
      return true;
    }
    return false;
  };

  const triggerBlindBoxVisit = (visitor: BlindBoxCatVisitor, mode: BlindBoxVisitMode = 'cat_stack') => {
    if (!isFeatureRolledOut('social_coop_v1')) return;
    const visit = buildBlindBoxVisitPayload(visitor, mode);
    triggerVisit({
      kind: visit.kind,
      sender: visit.sender,
      senderId: visit.senderId,
      breed: visit.breed,
      durationMs: visit.durationMs,
      preview: true,
    });
  };

  return {
    triggerVisit,
    triggerOutgoing,
    triggerBlindBoxVisit,
    triggerStickerMorph: (payload) => {
      guestStage?.clear();
      hideBubble();
      return stickerMorphStage.trigger(payload);
    },
    cancelStickerMorph: () => stickerMorphStage.cancel(),
    isStickerMorphActive: () => stickerMorphStage.isActive(),
    getActiveDualCatSnapshot: () => getCurrentDualCatSnapshot(),
    notifyHostKeyTap: () => {
      guestStage?.notifyHostKeyTap();
    },
    showNotice: (breed, text, actions = [], durationMs = 4800) => renderBubble(breed, text, durationMs, actions),
    onPointerMove: (clientX: number, clientY: number) => {
      lastUserActiveAt = Date.now();
      guestStage?.onPointerClientMove(clientX, clientY);
    },
    onUserActivity: () => {
      lastUserActiveAt = Date.now();
    },
    tryHandleClick,
    tryHandleStickerClick,
    tryHandleOverlayClick,
    setLocalDnd: (dnd: boolean) => {
      localDnd = dnd;
      if (localDnd) {
        guestStage?.clear();
        stickerMorphStage.cancel();
        hideBubble();
      }
    },
  };
}
