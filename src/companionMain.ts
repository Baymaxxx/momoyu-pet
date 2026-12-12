import './companion.css';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import {
  getBreedLabelZh,
  initAppleTheme,
  loadAppleThemePreference,
  saveAndBroadcastAppleTheme,
  type AppleThemePreference,
} from './appleTheme';
import {
  AGILITY_EVENT_NAME,
  DEFAULT_AGILITY_TUNING,
  LEGACY_AGILITY_TUNING,
  loadSavedAgilityTuning,
  saveAgilityTuning,
  type CatAgilityTuning,
} from './catEngine';

interface AppSettings {
  x?: number | null;
  y?: number | null;
  scale: number;
  alwaysOnTop: boolean;
  yieldOnFullscreen?: boolean;
  soundEnabled: boolean;
  typingSoundEnabled?: boolean;
  soundMuted?: boolean;
  autostart: boolean;
  catBreed: string;
  whiteKeyboard?: boolean;
  renderMode?: '2d' | '3d';
  collarColor?: 'none' | 'red' | 'blue' | 'pink' | 'green';
  [key: string]: unknown;
}

interface SocialSummary {
  configured: boolean;
  signedIn: boolean;
  serviceUrl: string;
  inviteUrl: string;
  pendingInvite: string | null;
  petId: string | null;
  petName: string | null;
  mood?: string | null;
  dnd: boolean;
  unreadCount: number;
  incomingRequests: number;
  friendCount: number;
}

interface ContactCard {
  id: string;
  name: string;
  breed?: string;
  mood?: string;
  dnd?: boolean;
  lastSeenAt?: string;
  todayInteractions?: number;
  friend: boolean;
  muted?: boolean;
  unread?: number;
  incoming?: boolean;
  outgoing?: boolean;
}

interface HomePayload {
  profile: { id: string; name: string; breed?: string; mood?: string; dnd: boolean };
  contacts: ContactCard[];
  requests: ContactCard[];
  blocked: ContactCard[];
  invites: Array<{ id: string; expiresAt: string; used: boolean; revoked: boolean }>;
}

interface ChatMessage {
  id: string;
  mine: boolean;
  body: string;
  kind: string;
  createdAt: string;
}

interface CatCatalogItem {
  id: string;
  name: string;
  tag: string;
  fur: string;
  ear: string;
  ear2?: string;
  mask?: string;
  bib?: string;
  eye: string;
  dark: boolean;
}

const CAT_CATALOG: CatCatalogItem[] = [
  {
    id: 'ragdoll',
    name: '布偶猫',
    tag: '甜美蓝眼',
    fur: '#fbf7ef',
    ear: '#8d7d70',
    mask: '#968579',
    eye: '#4aa8ff',
    dark: false,
  },
  {
    id: 'calico',
    name: '三花猫',
    tag: '戏精甜妹',
    fur: '#fcfaf5',
    ear: '#ea9446',
    ear2: '#333136',
    eye: '#6cc24a',
    dark: false,
  },
  {
    id: 'black',
    name: '小黑猫',
    tag: '绿眼机灵',
    fur: '#1c1d22',
    ear: '#1c1d22',
    eye: '#b8e828',
    dark: true,
  },
  {
    id: 'orange-tabby',
    name: '大橘猫',
    tag: '干饭话痨',
    fur: '#f2a452',
    ear: '#d97a26',
    eye: '#f5b82e',
    dark: false,
  },
  {
    id: 'tuxedo',
    name: '奶牛猫',
    tag: '拆家喜剧',
    fur: '#1f2228',
    ear: '#1f2228',
    bib: '#faf9f5',
    eye: '#86d947',
    dark: true,
  },
  {
    id: 'siamese',
    name: '暹罗猫',
    tag: '挖煤高冷',
    fur: '#f1e7d8',
    ear: '#46352a',
    mask: '#594437',
    eye: '#45b6fe',
    dark: false,
  },
];

const SLIM_PRESET: CatAgilityTuning = {
  slimFactor: 0.78,
  eyeLiveliness: 1.35,
  bodyAgility: 1.32,
  catchlightAlways: true,
};

function renderMiniCatSvg(breedId: string | undefined, size = 44): string {
  const key = (breedId || 'ragdoll').trim().toLowerCase();
  const c = CAT_CATALOG.find((x) => x.id === key) ?? CAT_CATALOG[0];
  const stroke = c.dark ? '#444854' : '#584e48';
  const earR = c.ear2 || c.ear;
  const h = Math.round(size * 0.9);
  return `<svg width="${size}" height="${h}" viewBox="0 0 64 58" aria-hidden="true">
    <path d="M16 25 L12 7 L28 17 Z" fill="${c.ear}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M48 25 L52 7 L36 17 Z" fill="${earR}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="32" cy="34" rx="20" ry="17" fill="${c.fur}" stroke="${stroke}" stroke-width="2"/>
    ${c.mask ? `<ellipse cx="23" cy="33" rx="6.5" ry="5" fill="${c.mask}" opacity="0.52"/><ellipse cx="41" cy="33" rx="6.5" ry="5" fill="${c.mask}" opacity="0.52"/>` : ''}
    ${c.bib ? `<ellipse cx="32" cy="44" rx="10" ry="6" fill="${c.bib}"/>` : ''}
    <circle cx="24" cy="33" r="4.5" fill="${c.eye}"/>
    <circle cx="40" cy="33" r="4.5" fill="${c.eye}"/>
    <circle cx="25" cy="33" r="2.2" fill="#111"/>
    <circle cx="41" cy="33" r="2.2" fill="#111"/>
    <circle cx="23.3" cy="31.5" r="1.2" fill="#fff"/>
    <circle cx="39.3" cy="31.5" r="1.2" fill="#fff"/>
    <circle cx="32" cy="38.5" r="1.6" fill="${c.dark ? '#f2a1ad' : '#ec6e80'}"/>
  </svg>`;
}

const el = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const isTauriEnv = (): boolean =>
  typeof window !== 'undefined' &&
  ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

const inTauri = isTauriEnv();

let settings: AppSettings = {
  scale: 1,
  alwaysOnTop: true,
  yieldOnFullscreen: false,
  soundEnabled: true,
  typingSoundEnabled: true,
  soundMuted: false,
  autostart: false,
  catBreed: 'ragdoll',
  whiteKeyboard: true,
  renderMode: '2d',
  collarColor: 'none',
};

let agilityTuning: CatAgilityTuning = loadSavedAgilityTuning();
let activeView: 'friends' | 'room' | 'add' | 'cats' | 'prefs' = 'friends';
let prevTopTab: 'friends' | 'cats' = 'friends';
let pinned = false;
let connected = false;
let home: HomePayload | null = null;
let activePeer: ContactCard | null = null;
let messages: ChatMessage[] = [];
let toastTimer: number | null = null;
let settingsPatchSeq = 0;
let previewCycleIdx = 0;
let refreshingHome = false;
let lastHomeFetchAt = 0;
let lastSummarySig = '';

function showToast(text: string, isError = false, ms = 2600): void {
  const node = el('cp-toast');
  node.textContent = text;
  node.classList.toggle('error', isError);
  node.classList.toggle('hidden', !text);
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  if (text && ms > 0) {
    toastTimer = window.setTimeout(() => node.classList.add('hidden'), ms);
  }
}

function errorMessage(err: unknown): string {
  const raw =
    typeof err === 'string'
      ? err
      : (err as { message?: string })?.message || '操作失败，请重试';
  return raw.replace(/^Error:\s*/i, '').trim() || '操作失败，请重试';
}

function isOnlineRecently(lastSeenAt?: string, dnd?: boolean): boolean {
  if (dnd) return false;
  if (!lastSeenAt) return true;
  const ts = Date.parse(lastSeenAt);
  if (!Number.isFinite(ts)) return true;
  return Date.now() - ts <= 10 * 60 * 1000;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatEventText(kind: string, mine: boolean): string {
  switch (kind) {
    case 'peek':
      return mine ? '👀 探头偷瞄了对方一下' : '👀 从屏边探头偷瞄了你';
    case 'mischief':
      return mine ? '😈 溜上对方桌面抢拍键盘捣蛋' : '😈 溜过来抢拍你的键盘捣蛋';
    case 'sync_typing':
      return mine ? '⚡ 发起了双猫同频摸鱼' : '⚡ 邀你开启双猫同频摸鱼';
    case 'offer':
      return mine ? '🐟 叼去小鱼干贴贴投喂' : '🐟 叼来小鱼干贴贴投喂';
    case 'counter_slap':
      return mine ? '💥 一巴掌反拍回去！' : '💥 朝你一巴掌反拍回来了！';
    case 'counter_caught':
      return mine ? '👀 当场抓包了对方偷瞄！' : '😳 偷瞄被对方当场抓包啦！';
    case 'counter_hug':
      return mine ? '💕 贴贴蹭脸回礼啦' : '💕 向你贴贴蹭脸回礼啦';
    case 'highfive':
      return '🐾 完成了隔空击掌';
    case 'wave':
      return '👋 串门招了招手';
    default:
      return '🐾 串门互动了一次';
  }
}

function switchView(next: 'friends' | 'room' | 'add' | 'cats' | 'prefs'): void {
  activeView = next;
  const viewIds: Record<typeof next, string> = {
    friends: 'view-friends',
    room: 'view-room',
    add: 'view-add',
    cats: 'view-cats',
    prefs: 'view-prefs',
  };
  (Object.keys(viewIds) as Array<keyof typeof viewIds>).forEach((k) => {
    el(viewIds[k]).classList.toggle('hidden', k !== next);
  });
  const topLevel = next === 'friends' || next === 'cats';
  el('cp-tabs').classList.toggle('hidden', !topLevel);
  el('btn-prefs').classList.toggle('active', next === 'prefs');
  if (topLevel) {
    prevTopTab = next;
    document.querySelectorAll<HTMLButtonElement>('#cp-tabs .cp-tab').forEach((btn) => {
      const active = btn.dataset.tab === next;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }
  el('cp-body').scrollTop = 0;
}

function syncHeaderUI(): void {
  const breed = settings.catBreed || 'ragdoll';
  el('cp-header-swatch').innerHTML = renderMiniCatSvg(breed, 24);
  el('cp-header-title').textContent = `摸摸鱼 · ${getBreedLabelZh(breed)}`;

  const sub = el('cp-header-sub');
  if (connected && home?.profile?.id) {
    sub.textContent = `ID ${home.profile.id} · ${home.profile.dnd ? '免打扰' : '在线'}`;
  } else if (connected) {
    sub.textContent = '好友已连接';
  } else {
    sub.textContent = '单机陪伴模式 · 点好友可联机';
  }

  const muted = Boolean(settings.soundMuted);
  const muteBtn = el('btn-mute');
  muteBtn.classList.toggle('active', muted);
  muteBtn.querySelector('.ic-vol-on')?.classList.toggle('hidden', muted);
  muteBtn.querySelector('.ic-vol-off')?.classList.toggle('hidden', !muted);

  const pinBtn = el('btn-pin');
  pinBtn.classList.toggle('active', pinned);
  pinBtn.setAttribute('aria-pressed', pinned ? 'true' : 'false');
}

function renderCatGallery(): void {
  const root = el('cat-gallery');
  root.innerHTML = '';
  const current = (settings.catBreed || 'ragdoll').toLowerCase();
  CAT_CATALOG.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cp-cat-card' + (cat.id === current ? ' active' : '');
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', cat.id === current ? 'true' : 'false');
    btn.innerHTML = `${renderMiniCatSvg(cat.id, 38)}<strong>${cat.name}</strong><small>${cat.tag}</small>`;
    btn.onclick = () => {
      if (settings.catBreed === cat.id) return;
      void applySettingsPatch({ catBreed: cat.id, renderMode: '2d' });
      showToast(`✨ 已切换为「${cat.name}」，好友桌面同步更新`);
    };
    root.appendChild(btn);
  });
}

function syncCatsCustomizationUI(): void {
  renderCatGallery();
  const presetKey =
    Math.abs(agilityTuning.slimFactor - 0.78) < 0.02
      ? 'slim'
      : agilityTuning.slimFactor >= 0.96
        ? 'legacy'
        : 'balanced';
  document.querySelectorAll<HTMLButtonElement>('#seg-slim button').forEach((b) => {
    b.classList.toggle('active', b.dataset.preset === presetKey);
  });
  const kbKey = settings.whiteKeyboard === false ? 'dark' : 'white';
  document.querySelectorAll<HTMLButtonElement>('#seg-kb button').forEach((b) => {
    b.classList.toggle('active', b.dataset.kb === kbKey);
  });
  const collar = settings.collarColor || 'none';
  document.querySelectorAll<HTMLButtonElement>('#collar-dots button').forEach((b) => {
    b.classList.toggle('active', b.dataset.collar === collar);
  });
}

function syncPrefsUI(): void {
  el('sw-top').setAttribute('aria-checked', settings.alwaysOnTop ? 'true' : 'false');
  el('sw-fullscreen').setAttribute('aria-checked', settings.yieldOnFullscreen ? 'true' : 'false');
  const soundOn = Boolean(settings.soundEnabled || settings.typingSoundEnabled);
  el('sw-sound').setAttribute('aria-checked', soundOn ? 'true' : 'false');
  el('sw-autostart').setAttribute('aria-checked', settings.autostart ? 'true' : 'false');

  const s = Number(settings.scale || 1);
  const scaleBucket = s <= 0.8 ? '0.68' : s >= 1.15 ? '1.28' : '1';
  document.querySelectorAll<HTMLButtonElement>('#pref-scale-seg button').forEach((b) => {
    b.classList.toggle('active', b.dataset.scale === scaleBucket);
  });

  el('btn-delete-account').classList.toggle('hidden', !connected);
}

async function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  const seq = ++settingsPatchSeq;
  settings = { ...settings, ...patch };
  syncHeaderUI();
  syncCatsCustomizationUI();
  syncPrefsUI();
  if (!inTauri) return;
  try {
    const updated = await invoke<AppSettings>('update_settings', { patch: settings });
    if (seq !== settingsPatchSeq) return;
    settings = { ...settings, ...updated };
    syncHeaderUI();
    syncCatsCustomizationUI();
    syncPrefsUI();
  } catch (err) {
    showToast(errorMessage(err), true);
  }
}

function renderFriendsHub(): void {
  const welcomeCard = el('friends-welcome-card');
  const offlineCard = el('friends-offline-card');
  const connectedWrap = el('friends-connected-wrap');

  if (!connected || !home) {
    connectedWrap.classList.add('hidden');
    return;
  }
  welcomeCard.classList.add('hidden');
  offlineCard.classList.add('hidden');
  connectedWrap.classList.remove('hidden');

  const myMood = home.profile.dnd ? '🌙 免打扰' : home.profile.mood || '🐟 摸鱼中';
  document.querySelectorAll<HTMLButtonElement>('#mood-grid .cp-mood-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mood === myMood);
  });

  const incomingReqs = home.requests.filter((r) => r.incoming).length;
  const totalUnread = home.contacts.reduce((acc, c) => acc + (c.unread || 0), 0);
  const badgeSum = incomingReqs + totalUnread;

  const tabBadge = el('tab-friends-badge');
  tabBadge.textContent = String(badgeSum > 99 ? '99+' : badgeSum);
  tabBadge.classList.toggle('hidden', badgeSum <= 0);

  const reqBadge = el('add-req-badge');
  reqBadge.textContent = String(incomingReqs);
  reqBadge.classList.toggle('hidden', incomingReqs <= 0);

  const friendsOnly = home.contacts.filter((c) => c.friend);
  el('friends-count-label').textContent = `工位搭子 · ${friendsOnly.length} 位`;

  const listEl = el('friends-list');
  listEl.innerHTML = '';
  el('friends-empty-card').classList.toggle('hidden', friendsOnly.length > 0);

  friendsOnly.forEach((c) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'cp-friend-card' + (c.dnd ? ' is-dnd' : '');
    const online = isOnlineRecently(c.lastSeenAt, c.dnd);
    const moodStr = c.dnd ? '🌙 开会免打扰' : c.mood || '🐟 摸鱼中';
    const streak = c.todayInteractions || 0;
    const unread = c.unread || 0;

    card.innerHTML = `
      <span class="cp-friend-left">
        <span class="cp-friend-ava">
          ${renderMiniCatSvg(c.breed, 26)}
          <span class="cp-online-dot ${online ? '' : 'off'}"></span>
        </span>
        <span class="cp-friend-info">
          <span class="cp-friend-name-row">
            <strong></strong>
            ${streak > 0 ? `<span class="cp-streak-pill">🔥 互串 ${streak}</span>` : ''}
          </span>
          <span class="cp-friend-sub"></span>
        </span>
      </span>
      <span class="cp-friend-right">
        ${unread > 0 ? `<span class="cp-unread-pill">${unread}</span>` : ''}
        <span class="cp-go-pill">串门 ›</span>
      </span>
    `;
    const nameNode = card.querySelector('.cp-friend-name-row strong');
    if (nameNode) nameNode.textContent = c.name;
    const subNode = card.querySelector('.cp-friend-sub');
    if (subNode) subNode.textContent = `${getBreedLabelZh(c.breed)} · ${moodStr}`;
    card.onclick = () => void openFriendRoom(c);
    listEl.appendChild(card);
  });

  // Render requests inside Add view
  const reqCard = el('requests-card');
  const reqList = el('requests-list');
  reqCard.classList.toggle('hidden', home.requests.length === 0);
  reqList.innerHTML = '';
  home.requests.forEach((req) => {
    const row = document.createElement('div');
    row.className = 'cp-req-item';
    const left = document.createElement('span');
    left.textContent = `${req.name}（${getBreedLabelZh(req.breed)} · ${req.id}）`;
    const acts = document.createElement('div');
    acts.className = 'cp-req-acts';
    if (req.incoming) {
      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'cp-link-pill';
      okBtn.textContent = '接受';
      okBtn.onclick = () =>
        void runSocialAction(async () => {
          await socialRpc('accept', { petId: req.id });
          await refreshHome(true);
          showToast(`已与「${req.name}」成为宠物好友！`);
        });
      const noBtn = document.createElement('button');
      noBtn.type = 'button';
      noBtn.className = 'cp-soft-btn';
      noBtn.textContent = '忽略';
      noBtn.onclick = () =>
        void runSocialAction(async () => {
          await socialRpc('reject', { petId: req.id });
          await refreshHome(true);
        });
      acts.append(okBtn, noBtn);
    } else {
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'cp-soft-btn';
      cancelBtn.textContent = '撤回';
      cancelBtn.onclick = () =>
        void runSocialAction(async () => {
          await socialRpc('cancel', { petId: req.id });
          await refreshHome(true);
        });
      acts.append(cancelBtn);
    }
    row.append(left, acts);
    reqList.appendChild(row);
  });

  const renameInput = el<HTMLInputElement>('rename-input');
  if (document.activeElement !== renameInput) {
    renameInput.value = home.profile.name || '摸摸鱼';
  }
}

function renderRoomHeader(): void {
  if (!activePeer) return;
  const fresh = home?.contacts.find((c) => c.id === activePeer?.id) ?? activePeer;
  activePeer = fresh;
  el('room-peer-ava').innerHTML = renderMiniCatSvg(fresh.breed, 24);
  el('room-peer-name').textContent = fresh.name;
  const moodText = fresh.dnd ? '🌙 开会免打扰' : fresh.mood || '🐟 摸鱼中';
  el('room-peer-sub').textContent = `${getBreedLabelZh(fresh.breed)} · ${moodText}`;
  el('room-streak-pill').textContent = `🔥 今日互串 ${fresh.todayInteractions || 0} 次`;
  el('room-peer-live').textContent = fresh.dnd ? '🌙 免打扰' : '● 实时';
  el('btn-room-mute').textContent = fresh.muted ? '恢复来访提醒' : '静音来访提醒';
}

function renderRoomMessages(): void {
  const box = el('room-messages');
  box.innerHTML = '';
  if (messages.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'cp-msg event';
    empty.textContent = '点上方 4 个互动或发句桌面悄悄话开场吧！';
    box.appendChild(empty);
    return;
  }
  messages.slice(-30).forEach((m) => {
    const isTextLike = m.kind === 'text' || m.kind === 'whisper';
    const item = document.createElement('div');
    item.className = isTextLike
      ? `cp-msg${m.mine ? ' mine' : ''}`
      : 'cp-msg event';
    const span = document.createElement('span');
    span.textContent = isTextLike ? m.body : formatEventText(m.kind, m.mine);
    const time = document.createElement('time');
    time.textContent = formatTime(m.createdAt);
    item.append(span, time);
    box.appendChild(item);
  });
  box.scrollTop = box.scrollHeight;
}

async function openFriendRoom(peer: ContactCard): Promise<void> {
  activePeer = peer;
  messages = [];
  switchView('room');
  renderRoomHeader();
  renderRoomMessages();
  if (!inTauri) return;
  try {
    const res = await socialRpc<{ messages: ChatMessage[] }>('history', { petId: peer.id });
    if (activePeer?.id !== peer.id) return;
    messages = Array.isArray(res?.messages) ? res.messages : [];
    renderRoomMessages();
    const lastId = messages[messages.length - 1]?.id;
    if (lastId) {
      void socialRpc('read', { petId: peer.id, through: lastId }).catch(() => {});
    }
  } catch (err) {
    showToast(errorMessage(err), true);
  }
}

async function socialRpc<T = unknown>(
  operation: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  return invoke<T>('social_rpc', { operation, payload });
}

async function runSocialAction(fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    showToast(errorMessage(err), true);
  }
}

async function sendToActivePeer(kind: string, body = ''): Promise<void> {
  if (!activePeer) return;
  const peer = activePeer;
  const cleanBody = body.trim();
  if ((kind === 'whisper' || kind === 'text') && !cleanBody) return;

  // Optimistic local append for snappy Apple responsiveness
  const optimistic: ChatMessage = {
    id: `opt-${Date.now()}`,
    mine: true,
    body: cleanBody,
    kind,
    createdAt: new Date().toISOString(),
  };
  messages.push(optimistic);
  renderRoomMessages();

  if (!inTauri) {
    showToast(kind === 'whisper' ? `💬 气泡已飘往「${peer.name}」` : `🐾 互动已发往「${peer.name}」`);
    return;
  }
  try {
    await socialRpc('send', {
      petId: peer.id,
      peerName: peer.name,
      kind,
      body: cleanBody,
      clientId: crypto.randomUUID(),
    });
    const hist = await socialRpc<{ messages: ChatMessage[] }>('history', { petId: peer.id });
    if (activePeer?.id === peer.id && Array.isArray(hist?.messages)) {
      messages = hist.messages;
      renderRoomMessages();
    }
    void refreshHome(false);
  } catch (err) {
    showToast(errorMessage(err), true);
  }
}

async function refreshHome(showErrors = false, force = false): Promise<void> {
  if (!inTauri) {
    // Rich browser preview data for visual QA
    connected = true;
    home = {
      profile: { id: '42123CA90150', name: '摸摸鱼', breed: settings.catBreed, mood: '🐟 摸鱼中', dnd: false },
      contacts: [
        {
          id: '156246CCCF8D',
          name: '摸摸鱼 Win',
          breed: 'ragdoll',
          mood: '🔥 写代码',
          dnd: false,
          todayInteractions: 6,
          friend: true,
          unread: 1,
        },
        {
          id: '88219AF4401E',
          name: '隔壁阿橘',
          breed: 'orange-tabby',
          mood: '☕ 喝奶茶',
          dnd: false,
          todayInteractions: 3,
          friend: true,
          unread: 0,
        },
      ],
      requests: [],
      blocked: [],
      invites: [],
    };
    syncHeaderUI();
    renderFriendsHub();
    syncPrefsUI();
    return;
  }

  const now = Date.now();
  if (refreshingHome) return;
  if (!force && now - lastHomeFetchAt < 4500 && home !== null) return;
  refreshingHome = true;

  try {
    const status = await invoke<SocialSummary>('social_status');
    if (!status.signedIn) {
      connected = false;
      home = null;
      el('friends-welcome-card').classList.remove('hidden');
      el('friends-offline-card').classList.add('hidden');
      el('friends-connected-wrap').classList.add('hidden');
      syncHeaderUI();
      syncPrefsUI();
      return;
    }
    const nextHome = await socialRpc<HomePayload>('home', {});
    lastHomeFetchAt = Date.now();
    connected = true;
    home = nextHome;
    syncHeaderUI();
    renderFriendsHub();
    syncPrefsUI();
    if (activeView === 'room' && activePeer) {
      renderRoomHeader();
    }
  } catch (err) {
    // Only replace an already-loaded home view on explicit user retry; transient poll hiccups stay quiet.
    if (!home || showErrors) {
      connected = false;
      el('friends-welcome-card').classList.add('hidden');
      el('friends-connected-wrap').classList.add('hidden');
      el('friends-offline-card').classList.remove('hidden');
      el('friends-offline-reason').textContent = errorMessage(err);
      syncHeaderUI();
    }
    if (showErrors) showToast(errorMessage(err), true);
  } finally {
    refreshingHome = false;
  }
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

function bindEvents(): void {
  // Tabs
  document.querySelectorAll<HTMLButtonElement>('#cp-tabs .cp-tab').forEach((btn) => {
    btn.onclick = () => {
      const t = btn.dataset.tab === 'cats' ? 'cats' : 'friends';
      switchView(t);
    };
  });

  // Header controls
  el('btn-copy-my-id').onclick = () => {
    const id = home?.profile?.id;
    if (!id) {
      switchView('friends');
      return;
    }
    void copyText(id).then(() => showToast(`已复制宠物 ID：${id}`));
  };

  el('btn-mute').onclick = () => {
    void applySettingsPatch({ soundMuted: !settings.soundMuted });
  };

  el('btn-pin').onclick = () => {
    pinned = !pinned;
    syncHeaderUI();
    if (inTauri) {
      void invoke('set_companion_pinned', { pinned }).catch(() => {});
    }
    showToast(pinned ? '📌 已固定面板在桌面' : '已取消固定（点击外部自动收起）', false, 1800);
  };

  el('btn-prefs').onclick = () => {
    switchView(activeView === 'prefs' ? prevTopTab : 'prefs');
  };

  el('btn-close').onclick = () => {
    if (inTauri) {
      void invoke('close_context_menu').catch(() => {});
    }
  };

  // Back buttons
  el('btn-room-back').onclick = () => switchView('friends');
  el('btn-add-back').onclick = () => switchView('friends');
  el('btn-prefs-back').onclick = () => switchView(prevTopTab);
  el('btn-open-add').onclick = () => switchView('add');
  el('btn-empty-add').onclick = () => switchView('add');

  // Enable / Retry social
  el('btn-enable-social').onclick = () =>
    void runSocialAction(async () => {
      const btn = el<HTMLButtonElement>('btn-enable-social');
      btn.disabled = true;
      const name = el<HTMLInputElement>('welcome-name-input').value.trim() || '摸摸鱼';
      try {
        await invoke('social_connect', { initialName: name });
        await refreshHome(true, true);
        showToast('🎉 已开启跨桌面好友身份！');
      } finally {
        btn.disabled = false;
      }
    });

  el('btn-retry-social').onclick = () => void refreshHome(true, true);

  // Mood status selector
  document.querySelectorAll<HTMLButtonElement>('#mood-grid .cp-mood-chip').forEach((btn) => {
    btn.onclick = () => {
      const mood = btn.dataset.mood || '🐟 摸鱼中';
      const dnd = btn.dataset.dnd === '1';
      document.querySelectorAll<HTMLButtonElement>('#mood-grid .cp-mood-chip').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      try {
        window.localStorage.setItem('momoyu_social_dnd', dnd ? '1' : '0');
      } catch {}
      if (inTauri) {
        void emit('momoyu-social-dnd-changed', { dnd }).catch(() => {});
      void runSocialAction(async () => {
        await socialRpc('profile', { mood, dnd });
        await refreshHome(false, true);
        showToast(dnd ? '🌙 已开启开会免打扰' : `状态已同步：${mood}`, false, 1800);
      });
      } else {
        showToast(`状态已更新：${mood}`, false, 1800);
      }
    };
  });

  // 4 Signature Moves
  document.querySelectorAll<HTMLButtonElement>('#room-moves-grid .cp-move-tile').forEach((btn) => {
    btn.onclick = () => {
      const kind = btn.dataset.move;
      if (kind) void sendToActivePeer(kind);
    };
  });

  // Quick Whisper Phrases
  document.querySelectorAll<HTMLButtonElement>('.cp-phrase-strip button').forEach((btn) => {
    btn.onclick = () => {
      const phrase = btn.dataset.phrase;
      if (phrase) void sendToActivePeer('whisper', phrase);
    };
  });

  // Whisper Composer + Windows IME typing tap bridge!
  const msgInput = el<HTMLInputElement>('room-message-input');
  let lastTapAt = 0;
  const pulseTyping = (vkHint?: number) => {
    if (!inTauri) return;
    const now = performance.now();
    if (now - lastTapAt < 55) return;
    lastTapAt = now;
    void invoke('emit_friends_typing_tap', {
      vk: typeof vkHint === 'number' ? vkHint : null,
    }).catch(() => {});
  };
  msgInput.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === 'Shift' || ev.key === 'CapsLock') return;
    const code = typeof ev.keyCode === 'number' && ev.keyCode > 0 && ev.keyCode < 229 ? ev.keyCode : undefined;
    pulseTyping(code);
  });
  msgInput.addEventListener('input', () => pulseTyping());

  el<HTMLFormElement>('room-compose-form').onsubmit = (ev) => {
    ev.preventDefault();
    const text = msgInput.value.trim();
    if (!text) return;
    msgInput.value = '';
    void sendToActivePeer('whisper', text);
  };

  // Room More Actions
  el('btn-room-mute').onclick = () => {
    el<HTMLDetailsElement>('room-more-menu').open = false;
    if (!activePeer) return;
    const peer = activePeer;
    void runSocialAction(async () => {
      await socialRpc('mute', { petId: peer.id, muted: !peer.muted });
      await refreshHome(false);
      renderRoomHeader();
      showToast(!peer.muted ? '已静音该好友的来访提醒' : '已恢复该好友来访提醒');
    });
  };
  el('btn-room-remove').onclick = () => {
    el<HTMLDetailsElement>('room-more-menu').open = false;
    if (!activePeer || !confirm(`确定解除与「${activePeer.name}」的好友关系？`)) return;
    const id = activePeer.id;
    void runSocialAction(async () => {
      await socialRpc('remove', { petId: id });
      activePeer = null;
      await refreshHome(false);
      switchView('friends');
      showToast('已解除好友关系');
    });
  };
  el('btn-room-block').onclick = () => {
    el<HTMLDetailsElement>('room-more-menu').open = false;
    if (!activePeer || !confirm(`确定拉黑「${activePeer.name}」？`)) return;
    const id = activePeer.id;
    void runSocialAction(async () => {
      await socialRpc('block', { petId: id });
      activePeer = null;
      await refreshHome(false);
      switchView('friends');
      showToast('已拉黑该账号');
    });
  };

  // Lookup & Add Friend
  el<HTMLFormElement>('lookup-form').onsubmit = (ev) => {
    ev.preventDefault();
    const rawId = el<HTMLInputElement>('lookup-id-input').value.trim().toUpperCase();
    if (!rawId) return;
    void runSocialAction(async () => {
      const card = await socialRpc<ContactCard>('lookup', { petId: rawId });
      const resBox = el('lookup-result');
      resBox.innerHTML = '';
      const info = document.createElement('span');
      info.textContent = `${card.name}（${getBreedLabelZh(card.breed)} · ${card.id}）`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cp-link-pill';
      if (card.friend) {
        btn.textContent = '去串门';
        btn.onclick = () => void openFriendRoom(card);
      } else if (card.incoming) {
        btn.textContent = '接受申请';
        btn.onclick = () =>
          void runSocialAction(async () => {
            await socialRpc('accept', { petId: card.id });
            await refreshHome(false);
            resBox.classList.add('hidden');
            showToast(`已添加「${card.name}」为好友！`);
          });
      } else {
        btn.textContent = card.outgoing ? '已发送' : '加好友';
        btn.disabled = Boolean(card.outgoing);
        btn.onclick = () =>
          void runSocialAction(async () => {
            await socialRpc('request', { petId: card.id });
            await refreshHome(false);
            btn.textContent = '已发送';
            btn.disabled = true;
            showToast(`已向「${card.name}」发出好友申请`);
          });
      }
      resBox.append(info, btn);
      resBox.classList.remove('hidden');
    });
  };

  // Create Invite Link
  el('btn-create-invite').onclick = () =>
    void runSocialAction(async () => {
      const res = await socialRpc<{ link?: string; token?: string }>('invite', {});
      const link = res.link || res.token || '';
      if (!link) return;
      el<HTMLInputElement>('invite-link-output').value = link;
      el('invite-link-box').classList.remove('hidden');
      await copyText(link);
      showToast('🔗 邀请链接已生成并复制，发给好友即可互加！');
    });

  el('btn-copy-invite').onclick = () => {
    const val = el<HTMLInputElement>('invite-link-output').value;
    if (val) void copyText(val).then(() => showToast('邀请链接已复制'));
  };

  el<HTMLFormElement>('redeem-form').onsubmit = (ev) => {
    ev.preventDefault();
    const raw = el<HTMLInputElement>('redeem-input').value.trim();
    if (!raw) return;
    const match = raw.match(/[a-f0-9]{64}/i);
    if (!match) {
      showToast('未识别到有效邀请码，请完整粘贴邀请链接', true);
      return;
    }
    void runSocialAction(async () => {
      const card = await socialRpc<ContactCard>('redeem', { token: match[0].toLowerCase() });
      el<HTMLInputElement>('redeem-input').value = '';
      await refreshHome(false);
      showToast(`🎉 已与「${card.name}」成为宠物好友！`);
      void openFriendRoom({ ...card, friend: true });
    });
  };

  el<HTMLFormElement>('rename-form').onsubmit = (ev) => {
    ev.preventDefault();
    const name = el<HTMLInputElement>('rename-input').value.trim();
    if (!name) return;
    void runSocialAction(async () => {
      await socialRpc('profile', { name });
      await refreshHome(false);
      showToast(`昵称已更新为「${name}」`);
    });
  };

  // Cats Customization
  document.querySelectorAll<HTMLButtonElement>('#seg-slim button').forEach((btn) => {
    btn.onclick = () => {
      const key = btn.dataset.preset;
      agilityTuning =
        key === 'slim'
          ? { ...SLIM_PRESET }
          : key === 'legacy'
            ? { ...LEGACY_AGILITY_TUNING }
            : { ...DEFAULT_AGILITY_TUNING };
      saveAgilityTuning(agilityTuning);
      syncCatsCustomizationUI();
      if (inTauri) {
        void emit(AGILITY_EVENT_NAME, agilityTuning).catch(() => {});
      }
    };
  });

  document.querySelectorAll<HTMLButtonElement>('#seg-kb button').forEach((btn) => {
    btn.onclick = () => {
      void applySettingsPatch({ whiteKeyboard: btn.dataset.kb !== 'dark' });
    };
  });

  document.querySelectorAll<HTMLButtonElement>('#collar-dots button').forEach((btn) => {
    btn.onclick = () => {
      const collar = (btn.dataset.collar || 'none') as AppSettings['collarColor'];
      void applySettingsPatch({ collarColor: collar });
    };
  });

  el('btn-feed-treat').onclick = () => {
    if (inTauri) {
      void invoke('fishing_command_from_menu', {
        cmd: { action: 'feed-treat', flavor: 'salmon' },
      }).catch(() => {});
    }
    showToast('🐟 已投喂小鱼干猫条，小猫开心呼噜中～', false, 2000);
  };

  // Preferences (6 clean toggles)
  document.querySelectorAll<HTMLButtonElement>('#pref-theme-seg button').forEach((btn) => {
    btn.onclick = () => {
      const pref = (btn.dataset.theme || 'auto') as AppleThemePreference;
      saveAndBroadcastAppleTheme(pref);
      document.querySelectorAll<HTMLButtonElement>('#pref-theme-seg button').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    };
  });

  el('sw-top').onclick = () => void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
  el('sw-fullscreen').onclick = () =>
    void applySettingsPatch({ yieldOnFullscreen: !settings.yieldOnFullscreen });
  el('sw-sound').onclick = () => {
    const next = !(settings.soundEnabled || settings.typingSoundEnabled);
    void applySettingsPatch({ soundEnabled: next, typingSoundEnabled: next });
  };
  el('sw-autostart').onclick = () => {
    const next = !settings.autostart;
    settings.autostart = next;
    syncPrefsUI();
    if (inTauri) {
      void invoke<AppSettings>('set_autostart_mode', { autostart: next, autostartAdmin: false })
        .then((u) => {
          settings = { ...settings, ...u };
          syncPrefsUI();
        })
        .catch(() => syncPrefsUI());
    }
  };

  document.querySelectorAll<HTMLButtonElement>('#pref-scale-seg button').forEach((btn) => {
    btn.onclick = () => {
      const scale = Number(btn.dataset.scale || '1');
      void applySettingsPatch({ scale });
    };
  });

  el('btn-reset-pos').onclick = () => {
    if (inTauri) void invoke('reset_position').catch(() => {});
    showToast('已将小猫重置到右下角', false, 1800);
  };

  el('btn-preview-visit').onclick = () => {
    const demos = [
      { kind: 'mischief', sender: '工位搭子·小黑', breed: 'black' },
      { kind: 'peek', sender: '摸鱼王·三花', breed: 'calico' },
      { kind: 'offer', sender: '干饭王·大橘', breed: 'orange-tabby' },
      { kind: 'sync_typing', sender: '熬夜搭子·暹罗', breed: 'siamese' },
    ];
    const demo = demos[previewCycleIdx % demos.length];
    previewCycleIdx += 1;
    if (inTauri) {
      void emit('momoyu-preview-friend-visit', demo).catch(() => {});
    }
    showToast(`👀 正在桌面演示「${demo.sender}」来访`);
  };

  el('btn-mac-diag').onclick = () => {
    if (inTauri) {
      void invoke('close_context_menu').catch(() => {});
      void invoke('diagnose_macos_input').catch(() => {});
    }
  };

  el('btn-delete-account').onclick = () => {
    if (!confirm('确定永久注销当前宠物好友账号？好友关系与服务端记录会被彻底清除，本机猫咪设置保留。')) {
      return;
    }
    void runSocialAction(async () => {
      await invoke('social_delete_account');
      connected = false;
      home = null;
      activePeer = null;
      await refreshHome(false);
      switchView('friends');
      showToast('好友账号已永久注销');
    });
  };

  el('btn-quit').onclick = () => {
    if (inTauri) void invoke('quit_app').catch(() => {});
  };
}

async function init(): Promise<void> {
  const syncThemeButtons = (pref: AppleThemePreference) => {
    document.querySelectorAll<HTMLButtonElement>('#pref-theme-seg button').forEach((b) => {
      b.classList.toggle('active', b.dataset.theme === pref);
    });
  };
  initAppleTheme((pref) => syncThemeButtons(pref));
  syncThemeButtons(loadAppleThemePreference());

  bindEvents();

  if (inTauri) {
    try {
      const [loaded, ver, admin] = await Promise.all([
        invoke<AppSettings>('get_settings').catch(() => null),
        invoke<string>('get_app_version').catch(() => '0.3.0'),
        invoke<{ macInputDiag?: boolean }>('get_admin_status').catch(() => ({ macInputDiag: false })),
      ]);
      if (loaded) settings = { ...settings, ...loaded };
      el('cp-version-label').textContent = `摸摸鱼 v${ver || '0.3.0'}`;
      if (admin?.macInputDiag) {
        el('btn-mac-diag').classList.remove('hidden');
      }
    } catch {}

    try {
      await listen<{ tab?: string; peerId?: string | null; pinned?: boolean }>(
        'momoyu-companion-nav',
        (ev) => {
          const p = ev.payload;
          if (!p) return;
          if (typeof p.pinned === 'boolean') {
            pinned = p.pinned;
            syncHeaderUI();
          }
          if (p.tab === 'cats') {
            switchView('cats');
          } else if (p.tab === 'prefs') {
            switchView('prefs');
          } else if (p.tab === 'room' && p.peerId && home) {
            const peer = home.contacts.find((c) => c.id === p.peerId);
            if (peer) void openFriendRoom(peer);
            else switchView('friends');
          } else {
            switchView('friends');
            void refreshHome(false, false);
          }
        },
      );
      await listen<boolean>('momoyu-companion-pin-state', (ev) => {
        pinned = Boolean(ev.payload);
        syncHeaderUI();
      });
      await listen<SocialSummary>('momoyu-social-summary', (ev) => {
        const s = ev.payload;
        if (!s) return;
        // Avoid calling home() in a feedback loop! Only refresh when social counters actually changed.
        const sig = `${s.signedIn}:${s.friendCount}:${s.unreadCount}:${s.incomingRequests}:${s.dnd}:${s.mood || ''}`;
        if (sig !== lastSummarySig) {
          lastSummarySig = sig;
          void refreshHome(false, false);
        }
      });
      await listen('kuro-menu-opened', () => {
        void refreshHome(false, false);
      });
    } catch {}
  }

  syncHeaderUI();
  syncCatsCustomizationUI();
  syncPrefsUI();
  await refreshHome(false);
}

void init();
