/**
 * Double-click & hover quick light reactions (`🐱 👍 ❤️ 😂`) for DM, split DM, and group chat bubbles.
 *
 * Protocol audit:
 * - Neither `pet_social` (DM) nor `server/groupChat.cjs` (Group) defines a `reaction` field or RPC.
 * - Sending fake JSON payloads over text/whisper would leak garbled JSON into legacy clients.
 * - Therefore reactions are persisted cleanly in local storage (`momoyu_chat_reactions_v1`) with
 *   strict zero-garbage protocol safety (never emits text or JSON messages over the wire).
 */

export type ChatReactionKey = 'cat' | 'thumbs' | 'heart' | 'laugh';

export interface ChatReactionOption {
  key: ChatReactionKey;
  emoji: string;
  label: string;
}

export const CHAT_REACTION_OPTIONS: readonly ChatReactionOption[] = [
  { key: 'cat', emoji: '🐱', label: '猫猫点头' },
  { key: 'thumbs', emoji: '👍', label: '赞一个' },
  { key: 'heart', emoji: '❤️', label: '贴贴比心' },
  { key: 'laugh', emoji: '😂', label: '笑出声' },
] as const;

export const CHAT_REACTIONS_STORAGE_KEY = 'momoyu_chat_reactions_v1';
const MAX_STORED_MESSAGE_ENTRIES = 500;

export interface ReactionCountEntry {
  count: number;
  mine: boolean;
}

export interface StoredMessageReactions {
  items: Partial<Record<ChatReactionKey, ReactionCountEntry>>;
  updatedAt: number;
}

export interface ActiveReactionPill {
  key: ChatReactionKey;
  emoji: string;
  label: string;
  count: number;
  mine: boolean;
}

const VALID_KEYS = new Set<string>(CHAT_REACTION_OPTIONS.map((o) => o.key));

export function makeReactionMessageKey(
  scope: 'dm' | 'group',
  conversationId: string,
  messageId: string,
): string {
  return `${scope}:${String(conversationId || 'default')}:${String(messageId || '')}`;
}

function loadStore(): Record<string, StoredMessageReactions> {
  try {
    const raw = window.localStorage.getItem(CHAT_REACTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredMessageReactions>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

function saveStore(store: Record<string, StoredMessageReactions>): void {
  const entries = Object.entries(store)
    .filter(([, v]) => v && v.items && Object.keys(v.items).length > 0)
    .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
    .slice(0, MAX_STORED_MESSAGE_ENTRIES);
  try {
    window.localStorage.setItem(CHAT_REACTIONS_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota failures
  }
}

export function getMessageReactions(messageKey: string): ActiveReactionPill[] {
  if (!messageKey) return [];
  const store = loadStore();
  const rec = store[messageKey];
  if (!rec || !rec.items) return [];
  const pills: ActiveReactionPill[] = [];
  for (const opt of CHAT_REACTION_OPTIONS) {
    const item = rec.items[opt.key];
    if (item && item.count > 0) {
      pills.push({
        key: opt.key,
        emoji: opt.emoji,
        label: opt.label,
        count: Math.floor(item.count),
        mine: Boolean(item.mine),
      });
    }
  }
  return pills;
}

export function toggleMessageReaction(
  messageKey: string,
  reactionKey: ChatReactionKey,
): ActiveReactionPill[] {
  if (!messageKey || !VALID_KEYS.has(reactionKey)) return getMessageReactions(messageKey);
  const store = loadStore();
  const rec: StoredMessageReactions = store[messageKey] ?? { items: {}, updatedAt: Date.now() };
  const prev = rec.items[reactionKey];
  if (prev && prev.mine) {
    const nextCount = Math.max(0, Math.floor(prev.count) - 1);
    if (nextCount === 0) {
      delete rec.items[reactionKey];
    } else {
      rec.items[reactionKey] = { count: nextCount, mine: false };
    }
  } else {
    const nextCount = Math.max(0, Math.floor(prev?.count || 0)) + 1;
    rec.items[reactionKey] = { count: nextCount, mine: true };
  }
  rec.updatedAt = Date.now();
  if (Object.keys(rec.items).length === 0) {
    delete store[messageKey];
  } else {
    store[messageKey] = rec;
  }
  saveStore(store);
  return getMessageReactions(messageKey);
}

export function setMessageReactionSeed(
  messageKey: string,
  reactionKey: ChatReactionKey,
  count: number,
  mine: boolean,
): ActiveReactionPill[] {
  if (!messageKey || !VALID_KEYS.has(reactionKey)) return getMessageReactions(messageKey);
  const store = loadStore();
  const rec: StoredMessageReactions = store[messageKey] ?? { items: {}, updatedAt: Date.now() };
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) {
    delete rec.items[reactionKey];
  } else {
    rec.items[reactionKey] = { count: safeCount, mine: Boolean(mine) };
  }
  rec.updatedAt = Date.now();
  if (Object.keys(rec.items).length === 0) delete store[messageKey];
  else store[messageKey] = rec;
  saveStore(store);
  return getMessageReactions(messageKey);
}

function escAttr(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderReactionPillsHtml(messageKey: string): string {
  const pills = getMessageReactions(messageKey);
  if (pills.length === 0) return '';
  const buttons = pills
    .map(
      (p) =>
        `<button type="button" class="cp-react-pill${p.mine ? ' is-mine' : ''}" data-react-toggle="${p.key}" data-react-msg="${escAttr(messageKey)}" aria-pressed="${p.mine ? 'true' : 'false'}" title="${escAttr(p.label)}"><span>${p.emoji}</span><span class="cp-react-count">${p.count}</span></button>`,
    )
    .join('');
  return `<div class="cp-react-pills" data-react-pills-for="${escAttr(messageKey)}" role="group" aria-label="消息回应">${buttons}</div>`;
}

export function renderReactionTriggerHtml(messageKey: string): string {
  return `<button type="button" class="cp-react-trigger" data-react-open="${escAttr(messageKey)}" aria-label="添加轻回应" title="双击消息或点此轻回应">+</button>`;
}

let activePickerEl: HTMLElement | null = null;
let activePickerContainer: HTMLElement | null = null;
let activePickerKey = '';
let globalDismissWired = false;

export function closeReactionPicker(): void {
  if (activePickerEl) {
    activePickerEl.remove();
    activePickerEl = null;
  }
  if (activePickerContainer) {
    activePickerContainer.classList.remove('has-top-react-room');
    activePickerContainer = null;
  }
  activePickerKey = '';
}

function ensureGlobalDismissListeners(): void {
  if (globalDismissWired || typeof document === 'undefined') return;
  globalDismissWired = true;
  document.addEventListener('pointerdown', (ev) => {
    if (!activePickerEl) return;
    const target = ev.target as HTMLElement | null;
    if (target && (activePickerEl.contains(target) || target.closest('[data-react-open]'))) {
      return;
    }
    closeReactionPicker();
  });
  // Capture phase + preventDefault + stopPropagation ensures Esc closes ONLY the picker
  // and never bubbles down to pop the narrow chat room back to the friends list.
  document.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape' && activePickerEl && activePickerEl.isConnected) {
        ev.preventDefault();
        ev.stopPropagation();
        closeReactionPicker();
      }
    },
    true,
  );
}

function updatePillsInContainer(container: HTMLElement, messageKey: string): void {
  const shell = Array.from(container.querySelectorAll<HTMLElement>('[data-react-shell]')).find(
    (el) => el.dataset.reactShell === messageKey,
  );
  if (!shell) return;
  const existing = shell.querySelector<HTMLElement>('.cp-react-pills');
  const nextHtml = renderReactionPillsHtml(messageKey);
  if (!nextHtml) {
    existing?.remove();
    return;
  }
  const tpl = document.createElement('template');
  tpl.innerHTML = nextHtml;
  const nextEl = tpl.content.firstElementChild as HTMLElement | null;
  if (!nextEl) return;
  if (existing) {
    existing.replaceWith(nextEl);
  } else {
    shell.appendChild(nextEl);
  }
}

export type ReactionPickerPlacement = 'above' | 'below' | 'side-left' | 'side-right' | 'above-headroom';

/**
 * Pure placement planner guaranteeing the 4-emoji reaction picker NEVER overlaps
 * the message text or image body.
 */
export function planReactionPickerPlacement(metrics: {
  isMine: boolean;
  spaceAbove: number;
  spaceBelow: number;
  outerSideSpace: number;
  scrollTop: number;
  minVerticalSpace?: number;
  minSideSpace?: number;
}): { placement: ReactionPickerPlacement; scrollByY: number; needsTopHeadroom: boolean } {
  const minV = metrics.minVerticalSpace ?? 46;
  const minSide = metrics.minSideSpace ?? 148;
  if (metrics.spaceAbove >= minV) {
    return { placement: 'above', scrollByY: 0, needsTopHeadroom: false };
  }
  // If scrolling up slightly reveals >= 48px above the bubble without clipping, scroll gently
  const neededScrollUp = minV + 4 - metrics.spaceAbove;
  if (metrics.scrollTop >= neededScrollUp) {
    return { placement: 'above', scrollByY: -neededScrollUp, needsTopHeadroom: false };
  }
  if (metrics.spaceBelow >= minV) {
    return { placement: 'below', scrollByY: 0, needsTopHeadroom: false };
  }
  // Place cleanly beside the bubble in the open outer margin (zero overlap with bubble/image)
  if (metrics.outerSideSpace >= minSide) {
    return {
      placement: metrics.isMine ? 'side-left' : 'side-right',
      scrollByY: 0,
      needsTopHeadroom: false,
    };
  }
  // Narrow viewport fallback: grant dedicated top headroom above top bubble so picker stays clear
  return { placement: 'above-headroom', scrollByY: 0, needsTopHeadroom: true };
}

export function openReactionPickerForShell(
  container: HTMLElement,
  shell: HTMLElement,
  messageKey: string,
): void {
  ensureGlobalDismissListeners();
  if (activePickerEl && activePickerEl.isConnected && activePickerKey === messageKey) {
    closeReactionPicker();
    return;
  }
  closeReactionPicker();

  const isMine = shell.classList.contains('mine');
  const current = new Map(getMessageReactions(messageKey).map((p) => [p.key, p]));
  const picker = document.createElement('div');
  picker.className = `cp-react-picker${isMine ? ' mine' : ' theirs'}`;
  picker.setAttribute('role', 'toolbar');
  picker.setAttribute('aria-label', '选择轻回应');
  picker.dataset.reactPickerFor = messageKey;

  const containerRect = container.getBoundingClientRect();
  const shellRect = shell.getBoundingClientRect();
  const plan = planReactionPickerPlacement({
    isMine,
    spaceAbove: shellRect.top - containerRect.top,
    spaceBelow: containerRect.bottom - shellRect.bottom,
    outerSideSpace: isMine
      ? shellRect.left - containerRect.left
      : containerRect.right - shellRect.right,
    scrollTop: container.scrollTop || 0,
  });

  if (plan.scrollByY !== 0) {
    container.scrollTop = Math.max(0, (container.scrollTop || 0) + plan.scrollByY);
  }
  if (plan.needsTopHeadroom) {
    container.classList.add('has-top-react-room');
    activePickerContainer = container;
    container.scrollTop = 0;
  }
  if (plan.placement === 'below') {
    picker.classList.add('is-below');
  } else if (plan.placement === 'side-left') {
    picker.classList.add('is-side-left');
  } else if (plan.placement === 'side-right') {
    picker.classList.add('is-side-right');
  }

  picker.innerHTML = CHAT_REACTION_OPTIONS.map((opt) => {
    const active = Boolean(current.get(opt.key)?.mine);
    return `<button type="button" class="cp-react-opt${active ? ' is-active' : ''}" data-react-pick="${opt.key}" aria-label="${escAttr(opt.label)}" title="${escAttr(opt.label)}" aria-pressed="${active ? 'true' : 'false'}">${opt.emoji}</button>`;
  }).join('');

  picker.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-react-pick]');
    if (!btn) return;
    ev.stopPropagation();
    const rKey = btn.dataset.reactPick as ChatReactionKey;
    toggleMessageReaction(messageKey, rKey);
    updatePillsInContainer(container, messageKey);
    closeReactionPicker();
  });

  shell.appendChild(picker);
  activePickerEl = picker;
  activePickerKey = messageKey;
}

/**
 * Wires double-click on bubbles, hover `+` trigger clicks, and existing pill toggles
 * inside a `.cp-chat-box` container via clean event delegation.
 */
export function wireChatReactionsContainer(container: HTMLElement | null): void {
  if (!container || typeof container.addEventListener !== 'function' || container.dataset.reactionsWired === '1') return;
  container.dataset.reactionsWired = '1';
  ensureGlobalDismissListeners();

  container.addEventListener('dblclick', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('button, .cp-react-picker, .cp-react-pills')) return;
    const bubble = target.closest<HTMLElement>('.cp-msg.mine, .cp-msg.theirs');
    if (!bubble) return;
    const shell = bubble.closest<HTMLElement>('[data-react-shell]');
    const messageKey = shell?.dataset.reactShell;
    if (!shell || !messageKey) return;
    ev.preventDefault();
    try {
      window.getSelection?.()?.removeAllRanges();
    } catch {
      // ignore selection API errors
    }
    openReactionPickerForShell(container, shell, messageKey);
  });

  container.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const openBtn = target.closest<HTMLButtonElement>('[data-react-open]');
    if (openBtn) {
      ev.stopPropagation();
      const messageKey = openBtn.dataset.reactOpen || '';
      const shell = openBtn.closest<HTMLElement>('[data-react-shell]');
      if (shell && messageKey) {
        openReactionPickerForShell(container, shell, messageKey);
      }
      return;
    }

    const pillBtn = target.closest<HTMLButtonElement>('[data-react-toggle]');
    if (pillBtn) {
      ev.stopPropagation();
      const messageKey = pillBtn.dataset.reactMsg || '';
      const rKey = pillBtn.dataset.reactToggle as ChatReactionKey;
      if (messageKey && rKey) {
        toggleMessageReaction(messageKey, rKey);
        updatePillsInContainer(container, messageKey);
      }
    }
  });
}
