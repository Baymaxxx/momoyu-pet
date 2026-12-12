import './friends.css';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getBreedLabelZh, getBreedSwatchStyle, initAppleTheme } from '../appleTheme';

initAppleTheme();

interface SocialSummary {
  configured: boolean;
  signedIn: boolean;
  serviceUrl: string;
  inviteUrl: string;
  pendingInvite: string | null;
  petId: string | null;
  petName: string | null;
  dnd: boolean;
  unreadCount: number;
  incomingRequests: number;
  friendCount: number;
}

interface ContactCard {
  id: string;
  name: string;
  breed?: string;
  friend: boolean;
  muted?: boolean;
  unread?: number;
  incoming?: boolean;
  outgoing?: boolean;
}

interface InviteItem {
  id: string;
  expiresAt: string;
  used: boolean;
  revoked: boolean;
}

interface HomePayload {
  profile: { id: string; name: string; dnd: boolean };
  contacts: ContactCard[];
  requests: ContactCard[];
  blocked: ContactCard[];
  invites: InviteItem[];
}

interface ChatMessage {
  id: string;
  mine: boolean;
  body: string;
  kind: 'text' | 'wave' | 'highfive' | 'offer' | string;
  createdAt: string;
}

interface PendingSend {
  peer: string;
  kind: string;
  body: string;
  clientId: string;
}

const el = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const show = (id: string, visible: boolean) => {
  const node = document.getElementById(id);
  if (node) node.hidden = !visible;
};

const setStatus = (text: string, isError = false) => {
  const node = el('status');
  node.textContent = text;
  node.hidden = !text;
  node.classList.toggle('error', isError);
};

const errorText = (error: unknown): string => {
  const raw =
    typeof error === 'string'
      ? error
      : (error as { message?: string })?.message || '操作失败，请重试。';
  return raw.replace(/^Error:\s*/i, '').trim() || '操作失败，请重试。';
};

let home: HomePayload | null = null;
let activePeer: ContactCard | null = null;
let previewToken: string | null = null;
let messageList: ChatMessage[] = [];
let failedMessage: PendingSend | null = null;
let view: 'chat' | 'requests' | 'invite' | 'profile' = 'chat';
let syncing = false;
let loadingMessages = false;
let connected = false;
let sending = false;
let lastHomeSnapshot = '';
let readThrough = '0';

async function socialStatus(): Promise<SocialSummary> {
  return invoke<SocialSummary>('social_status');
}

async function socialConnect(initialName?: string): Promise<unknown> {
  return invoke('social_connect', { initialName: initialName || null });
}

async function socialRpc<T = unknown>(
  operation: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  return invoke<T>('social_rpc', { operation, payload });
}

function makeButton(label: string, onClick: () => void, className = 'btn-soft'): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = label;
  btn.onclick = onClick;
  return btn;
}

function makePara(text: string, className = 'muted'): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = className;
  p.textContent = text;
  return p;
}

function makeRow(label: string, buttons: HTMLButtonElement[]): HTMLDivElement {
  const line = document.createElement('div');
  line.className = 'row';
  const text = document.createElement('span');
  text.textContent = label;
  const actions = document.createElement('div');
  actions.append(...buttons);
  line.append(text, actions);
  return line;
}

async function attempt(work: () => Promise<void>) {
  setStatus('');
  try {
    await work();
  } catch (err) {
    setStatus(errorText(err), true);
  }
}

function setView(next: 'chat' | 'requests' | 'invite' | 'profile') {
  view = next;
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((item) => {
    const selected = item.dataset.view === view;
    item.setAttribute('aria-current', selected ? 'page' : 'false');
    if (item.dataset.view) {
      show(item.dataset.view, selected);
    }
  });
  if (view === 'chat' && activePeer) {
    void readMessages().catch(() => {});
  }
}

document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((item) => {
  item.onclick = () => {
    const target = item.dataset.view as 'chat' | 'requests' | 'invite' | 'profile';
    if (target) setView(target);
  };
});

function formatInteractionText(msg: ChatMessage): string {
  switch (msg.kind) {
    case 'peek':
      return '👀 探出屏幕边偷瞄了对方一下';
    case 'mischief':
      return '😈 溜上对方桌面抢拍键盘捣蛋';
    case 'sync_typing':
      return '⚡ 发起同频摸鱼连击';
    case 'wave':
      return '👋 串门向对方招了招手';
    case 'highfive':
      return '🐾 与对方完成了隔空击掌';
    case 'offer':
      return '🐟 叼去一条香喷喷的小鱼干贴贴投喂';
    default:
      return msg.body;
  }
}

function renderHome(force = false) {
  if (!home) return;
  const snap = JSON.stringify(home);
  if (!force && snap === lastHomeSnapshot) return;
  lastHomeSnapshot = snap;

  el('identity').textContent = `${home.profile.name} · ${home.profile.id}`;
  const nameInput = el<HTMLInputElement>('profile-name');
  if (document.activeElement !== nameInput) {
    nameInput.value = home.profile.name;
  }
  el<HTMLInputElement>('dnd').checked = Boolean(home.profile.dnd);

  const totalUnread = home.contacts.reduce((sum, c) => sum + (c.unread || 0), 0);
  const unreadBadge = el('nav-unread-badge');
  unreadBadge.hidden = totalUnread === 0;
  unreadBadge.textContent = totalUnread > 99 ? '99+' : String(totalUnread);

  const incomingCount = home.requests.filter((r) => r.incoming).length;
  const reqBadge = el('nav-req-badge');
  reqBadge.hidden = incomingCount === 0;
  reqBadge.textContent = incomingCount > 99 ? '99+' : String(incomingCount);

  if (activePeer) {
    const updated = home.contacts.find((c) => c.id === activePeer?.id);
    activePeer = updated || { ...activePeer, friend: false };
    renderConversation();
  } else if (view === 'chat' && home.contacts.length > 0) {
    const firstFriend = home.contacts.find((c) => c.friend) || home.contacts[0];
    if (firstFriend) {
      openConversation(firstFriend);
      return;
    }
  }

  const contactNodes = home.contacts.map((contact) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'contact';
    item.dataset.id = contact.id;
    item.setAttribute('aria-current', String(contact.id === activePeer?.id));
    item.onclick = () => openConversation(contact);

    const left = document.createElement('div');
    left.className = 'contact-left';

    const dot = document.createElement('span');
    dot.className = 'breed-dot';
    dot.setAttribute('style', getBreedSwatchStyle(contact.breed));
    dot.setAttribute('aria-hidden', 'true');

    const textWrap = document.createElement('div');
    textWrap.className = 'contact-text';
    const nameEl = document.createElement('span');
    nameEl.className = 'contact-name';
    nameEl.textContent = contact.name;
    const subEl = document.createElement('span');
    subEl.className = 'contact-sub';
    subEl.textContent = contact.friend ? getBreedLabelZh(contact.breed) : '历史会话';
    textWrap.append(nameEl, subEl);
    left.append(dot, textWrap);
    item.append(left);

    if (contact.unread) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = contact.unread > 99 ? '99+' : String(contact.unread);
      item.append(badge);
    }
    return item;
  });
  el('contacts').replaceChildren(
    ...(contactNodes.length ? contactNodes : [makePara('还没有好友会话')]),
  );

  const reqNodes = home.requests.map((card) =>
    makeRow(
      `${card.name} · ${card.id}`,
      card.incoming
        ? [
            makeButton('接受', () => void mutate('accept', card, '已成为好友。'), 'btn-primary'),
            makeButton('拒绝', () => void mutate('reject', card, '已拒绝申请。')),
            makeButton('拉黑', () => void mutate('block', card, '已拉黑对方。'), 'btn-danger'),
          ]
        : [makeButton('撤回', () => void mutate('cancel', card, '已撤回好友申请。'))],
    ),
  );
  el('request-list').replaceChildren(
    ...(reqNodes.length ? reqNodes : [makePara('暂无待处理的好友申请')]),
  );

  const blockedNodes = home.blocked.map((card) =>
    makeRow(`${card.name} · ${card.id}`, [
      makeButton('解除拉黑', () => void mutate('unblock', card, '已解除拉黑。')),
    ]),
  );
  el('block-list').replaceChildren(
    ...(blockedNodes.length ? blockedNodes : [makePara('暂无拉黑记录')]),
  );

  const inviteNodes = home.invites.map((item) => {
    const expiry = new Date(item.expiresAt);
    const expired = expiry <= new Date();
    const state = item.used
      ? '已使用'
      : item.revoked
        ? '已撤销'
        : expired
          ? '已过期'
          : `有效至 ${expiry.toLocaleDateString()}`;
    return makeRow(
      state,
      item.used || item.revoked || expired
        ? []
        : [
            makeButton(
              '撤销',
              () =>
                void attempt(async () => {
                  await socialRpc('revoke', { id: item.id });
                  if (el('new-link').dataset.invite === item.id) show('invite-result', false);
                  await refresh(true);
                  setStatus('邀请已撤销。');
                }),
              'btn-ghost',
            ),
          ],
    );
  });
  el('invite-list').replaceChildren(
    ...(inviteNodes.length ? inviteNodes : [makePara('还没有发出的邀请')]),
  );
}

async function refresh(force = false) {
  if (syncing || !connected) return;
  syncing = true;
  try {
    home = await socialRpc<HomePayload>('home');
    renderHome(force);
    if (view === 'chat' && activePeer) {
      await readMessages();
    }
  } finally {
    syncing = false;
  }
}

function showWorkspaceUi(summary: SocialSummary) {
  const pill = el('conn-pill');
  pill.textContent = '已连接';
  pill.classList.add('online');
  el('profile-service-url').textContent = summary.serviceUrl;
  show('welcome-card', false);
  show('offline', false);
  show('workspace', true);
  show('copy-id', true);
  show('btn-refresh', true);
}

async function connectAndLoad(initialName?: string) {
  const summary = await socialStatus();
  el('service-node-hint').textContent = `当前好友节点：${summary.serviceUrl}`;
  await socialConnect(initialName);
  connected = true;
  await refresh(true);
  showWorkspaceUi(summary);
  if (summary.pendingInvite) {
    await loadInvite(summary.pendingInvite);
  }
}

async function boot() {
  setStatus('');
  try {
    const summary = await socialStatus();
    el('service-node-hint').textContent = `当前好友节点：${summary.serviceUrl}`;
    el('profile-service-url').textContent = summary.serviceUrl;
    if (summary.signedIn) {
      await connectAndLoad();
    } else {
      connected = false;
      el('conn-pill').textContent = '未开启';
      el('conn-pill').classList.remove('online');
      el('identity').textContent = '尚未创建本机宠物好友身份';
      show('workspace', false);
      show('offline', false);
      show('copy-id', false);
      show('btn-refresh', false);
      show('welcome-card', true);
    }
  } catch (err) {
    connected = false;
    el('conn-pill').textContent = '离线';
    el('conn-pill').classList.remove('online');
    el('identity').textContent = '好友服务未连接';
    el('offline-reason').textContent = errorText(err);
    show('welcome-card', false);
    show('workspace', false);
    show('offline', true);
    setStatus(errorText(err), true);
  }
}

el<HTMLButtonElement>('enable-friend-account').onclick = () => {
  const btn = el<HTMLButtonElement>('enable-friend-account');
  btn.disabled = true;
  void attempt(async () => {
    const initName = el<HTMLInputElement>('initial-name').value.trim() || '摸摸鱼';
    await connectAndLoad(initName);
    setStatus('宠物好友身份已开启！可以复制 ID 或生成邀请链接加好友了。');
  }).finally(() => {
    btn.disabled = false;
  });
};

el('retry').onclick = () => void boot();
el('btn-refresh').onclick = () => void attempt(() => refresh(true));
el('copy-id').onclick = () =>
  void attempt(async () => {
    if (!home) return;
    await navigator.clipboard.writeText(home.profile.id);
    setStatus(`已复制宠物 ID：${home.profile.id}`);
  });

async function mutate(
  operation: string,
  card: ContactCard,
  notice: string,
  extra: Record<string, unknown> = {},
) {
  await attempt(async () => {
    await socialRpc(operation, { petId: card.id, ...extra });
    await refresh(true);
    if (['request', 'accept', 'block'].includes(operation)) {
      show('search-result', false);
    }
    setStatus(notice);
  });
}

el<HTMLFormElement>('lookup').onsubmit = (ev) => {
  ev.preventDefault();
  show('search-result', false);
  void attempt(async () => {
    const petId = el<HTMLInputElement>('pet-id').value.trim();
    const card = await socialRpc<ContactCard>('lookup', { petId });
    const actionBtn = card.friend
      ? makeButton('打开会话', () => openConversation(card), 'btn-primary')
      : card.incoming
        ? makeButton('同意并添加', () => void mutate('accept', card, '已成为好友。'), 'btn-primary')
        : card.outgoing
          ? makeButton('撤回申请', () => void mutate('cancel', card, '已撤回好友申请。'))
          : makeButton('发送好友申请', () => void mutate('request', card, '好友申请已发送。'), 'btn-primary');
    el('search-result').replaceChildren(makePara(`${card.name} · ${card.id}`, ''), actionBtn);
    show('search-result', true);
  });
};

function renderConversation() {
  if (!activePeer) return;
  el('peer-name').textContent = activePeer.name;
  el('peer-id-label').textContent = `${getBreedLabelZh(activePeer.breed)} · ${activePeer.id}`;
  const dot = document.getElementById('peer-breed-dot');
  if (dot) dot.setAttribute('style', getBreedSwatchStyle(activePeer.breed));
  show('compose', activePeer.friend);
  show('read-only', !activePeer.friend);
  show('retry-send', Boolean(failedMessage && failedMessage.peer === activePeer.id && activePeer.friend));

  const details = el<HTMLDetailsElement>('actions');
  if (details.open) return;
  const card = activePeer;
  const items: HTMLButtonElement[] = [
    makeButton('举报', () => {
      details.open = false;
      show('report-form', true);
      el<HTMLInputElement>('report-reason').focus();
    }),
  ];
  if (card.friend) {
    items.unshift(
      makeButton(card.muted ? '取消静音' : '静音此好友', () => {
        details.open = false;
        void mutate('mute', card, '静音设置已保存。', { muted: !card.muted });
      }),
      makeButton('删除好友', () => {
        details.open = false;
        if (confirm('删除后，双方将无法发送新消息或互动。确定删除吗？')) {
          void mutate('remove', card, '已删除好友。');
        }
      }),
      makeButton('拉黑对方', () => {
        details.open = false;
        if (confirm('拉黑后，对方不能再给你发消息、互动或邀请。确定拉黑吗？')) {
          void mutate('block', card, '已拉黑对方。');
        }
      }),
    );
  } else {
    items.unshift(
      makeButton('隐藏会话', () => {
        details.open = false;
        void attempt(async () => {
          await socialRpc('hide', { petId: card.id });
          if (activePeer?.id === card.id) {
            activePeer = null;
            failedMessage = null;
            show('conversation', false);
            show('no-chat', true);
          }
          await refresh(true);
        });
      }),
    );
  }
  el('peer-actions').replaceChildren(...items);
}

function openConversation(card: ContactCard) {
  if (activePeer?.id === card.id) {
    setView('chat');
    return;
  }
  activePeer = card;
  messageList = [];
  readThrough = '0';
  loadingMessages = false;
  el<HTMLDetailsElement>('actions').open = false;
  show('report-form', false);
  el<HTMLInputElement>('message').value = '';
  show('no-chat', false);
  show('conversation', true);
  show('older', false);
  el('messages').replaceChildren();
  renderConversation();
  renderHome(true);
  setView('chat');
}

function buildMessageNode(msg: ChatMessage): HTMLDivElement {
  const block = document.createElement('div');
  const isInteraction = msg.kind !== 'text';
  block.className = `message${msg.mine ? ' mine' : ''}${isInteraction ? ' interaction' : ''}`;
  block.dataset.id = msg.id;

  const text = document.createElement('div');
  text.textContent = formatInteractionText(msg);

  const time = document.createElement('time');
  time.dateTime = msg.createdAt;
  time.textContent = new Date(msg.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  block.append(text, time);
  return block;
}

async function readMessages(opts: { older?: boolean } = {}) {
  const card = activePeer;
  if (!card || loadingMessages) return;
  loadingMessages = true;
  const list = el('messages');
  const params: Record<string, unknown> = { petId: card.id };
  if (opts.older && messageList.length) {
    params.before = messageList[0].id;
  } else if (messageList.length) {
    params.after = messageList[messageList.length - 1].id;
  }
  try {
    const page = await socialRpc<{ friend: boolean; messages: ChatMessage[] }>('history', params);
    if (activePeer?.id !== card.id) return;
    activePeer.friend = page.friend;
    renderConversation();

    const incoming = page.messages || [];
    if (opts.older) {
      const prevHeight = list.scrollHeight;
      list.prepend(...incoming.map(buildMessageNode));
      messageList.unshift(...incoming);
      list.scrollTop = list.scrollHeight - prevHeight;
      show('older', incoming.length === 100);
    } else if (incoming.length) {
      const follow = list.scrollHeight - list.scrollTop - list.clientHeight < 110;
      list.append(...incoming.map(buildMessageNode));
      messageList.push(...incoming);
      if (follow || incoming.some((m) => m.mine)) {
        list.scrollTop = list.scrollHeight;
      }
      if (!params.after) {
        show('older', incoming.length === 100);
      }
    }

    const latest = messageList[messageList.length - 1]?.id;
    if (latest && readThrough !== latest && view === 'chat' && !document.hidden) {
      await socialRpc('read', { petId: card.id, through: latest });
      if (activePeer?.id === card.id) readThrough = latest;
    }
  } finally {
    if (activePeer?.id === card.id) loadingMessages = false;
  }
}

el('older').onclick = () => void attempt(() => readMessages({ older: true }));
el('close-report').onclick = () => show('report-form', false);
el<HTMLFormElement>('report-form').onsubmit = (ev) => {
  ev.preventDefault();
  const card = activePeer;
  if (!card) return;
  void attempt(async () => {
    const reason = el<HTMLInputElement>('report-reason').value.trim();
    await socialRpc('report', { petId: card.id, reason });
    el<HTMLInputElement>('report-reason').value = '';
    show('report-form', false);
    setStatus('举报已提交。');
  });
};

async function sendMessage(data: PendingSend) {
  if (sending || !data.peer) return;
  sending = true;
  setStatus('正在发送…');
  const controls = [
    ...Array.from(el('compose').querySelectorAll<HTMLButtonElement>('button')),
    el<HTMLButtonElement>('retry-send'),
  ];
  controls.forEach((c) => {
    c.disabled = true;
  });
  try {
    await socialRpc('send', {
      petId: data.peer,
      peerName: activePeer?.id === data.peer ? activePeer.name : '',
      kind: data.kind,
      body: data.body,
      clientId: data.clientId,
    });
    failedMessage = null;
    const msgInput = el<HTMLInputElement>('message');
    if (activePeer?.id === data.peer && msgInput.value.trim() === data.body) {
      msgInput.value = '';
    }
    setStatus(data.kind === 'text' ? '已发送。' : '隔空互动已发往对方桌面！');
    await refresh(true).catch(() => {});
  } catch (err) {
    failedMessage = data;
    setStatus(errorText(err), true);
  } finally {
    sending = false;
    controls.forEach((c) => {
      c.disabled = false;
    });
    renderConversation();
  }
}

el<HTMLFormElement>('compose').onsubmit = (ev) => {
  ev.preventDefault();
  const body = el<HTMLInputElement>('message').value.trim();
  if (body && activePeer) {
    void sendMessage({
      peer: activePeer.id,
      kind: 'text',
      body,
      clientId: crypto.randomUUID(),
    });
  }
};

// Ensure typing inside the Friends chat box (including Windows Chinese IME & remote desktop
// Unicode commits) ALWAYS animates the desktop cat's paws, deduplicated against global hooks.
const msgInputEl = el<HTMLInputElement>('message');
let lastTapPulseAt = 0;
const pulseFriendsTyping = (vkHint?: number) => {
  const now = performance.now();
  if (now - lastTapPulseAt < 55) return;
  lastTapPulseAt = now;
  void invoke('emit_friends_typing_tap', { vk: typeof vkHint === 'number' ? vkHint : null }).catch(() => {});
};
msgInputEl.addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (ev.key === 'Shift' || ev.key === 'CapsLock') return;
  const code = typeof ev.keyCode === 'number' && ev.keyCode > 0 && ev.keyCode < 229 ? ev.keyCode : undefined;
  pulseFriendsTyping(code);
});
msgInputEl.addEventListener('input', () => {
  pulseFriendsTyping();
});

document.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((btn) => {
  btn.onclick = () => {
    if (!activePeer || !btn.dataset.kind) return;
    void sendMessage({
      peer: activePeer.id,
      kind: btn.dataset.kind,
      body: '',
      clientId: crypto.randomUUID(),
    });
  };
});

el('retry-send').onclick = () => {
  if (failedMessage) void sendMessage(failedMessage);
};

el('create-invite').onclick = () =>
  void attempt(async () => {
    const res = await socialRpc<{ id: string; link: string; token: string }>('invite');
    const input = el<HTMLInputElement>('new-link');
    input.value = res.link || res.token;
    input.dataset.invite = res.id;
    show('invite-result', true);
    await refresh(true);
    setStatus('邀请链接已生成，复制发给朋友即可。');
  });

el('copy-link').onclick = () =>
  void attempt(async () => {
    const val = el<HTMLInputElement>('new-link').value;
    await navigator.clipboard.writeText(val);
    setStatus('邀请链接已复制到剪贴板。');
  });

async function loadInvite(rawToken: string) {
  setView('invite');
  show('invite-preview', false);
  previewToken = null;
  const input = el<HTMLInputElement>('invite-text');
  input.value = rawToken;
  const card = await socialRpc<ContactCard>('preview', { token: rawToken });
  if (input.value !== rawToken) return;
  previewToken = rawToken;
  el('inviter').textContent = `「${card.name}」（${card.id}）邀请你成为宠物好友。`;
  show('invite-preview', true);
}

el<HTMLInputElement>('invite-text').oninput = () => {
  previewToken = null;
  show('invite-preview', false);
};

el<HTMLFormElement>('invite-form').onsubmit = (ev) => {
  ev.preventDefault();
  const raw = el<HTMLInputElement>('invite-text').value.trim();
  if (raw) void attempt(() => loadInvite(raw));
};

el('cancel-invite').onclick = () =>
  void attempt(async () => {
    await invoke('social_dismiss_invite');
    previewToken = null;
    show('invite-preview', false);
    el<HTMLInputElement>('invite-text').value = '';
  });

el('redeem').onclick = () =>
  void attempt(async () => {
    if (!previewToken) return;
    const card = await socialRpc<ContactCard>('redeem', { token: previewToken });
    previewToken = null;
    show('invite-preview', false);
    el<HTMLInputElement>('invite-text').value = '';
    await refresh(true);
    openConversation({ ...card, friend: true });
    setStatus(`已与「${card.name}」成为宠物好友！`);
  });

el<HTMLFormElement>('profile-form').onsubmit = (ev) => {
  ev.preventDefault();
  void attempt(async () => {
    const name = el<HTMLInputElement>('profile-name').value.trim();
    await socialRpc('profile', { name });
    await refresh(true);
    setStatus('宠物昵称已保存。');
  });
};

el<HTMLInputElement>('dnd').onchange = () => {
  const checkbox = el<HTMLInputElement>('dnd');
  const next = checkbox.checked;
  void attempt(async () => {
    try {
      await socialRpc('profile', { dnd: next });
      await refresh(true);
      setStatus(next ? '已开启全局免打扰。' : '已关闭全局免打扰。');
    } catch (err) {
      checkbox.checked = !next;
      throw err;
    }
  });
};

el<HTMLButtonElement>('erase-friend-account').onclick = () => {
  const btn = el<HTMLButtonElement>('erase-friend-account');
  if (
    !connected ||
    btn.disabled ||
    !confirm(
      '永久注销当前宠物好友账号？\n\n好友关系、邀请记录和双方服务端聊天记录将被永久删除，本机桌宠外观设置会保留。',
    )
  ) {
    return;
  }
  btn.disabled = true;
  void attempt(async () => {
    const res = await invoke<{ deleted?: boolean }>('social_delete_account');
    if (!res?.deleted) throw new Error('未收到服务端注销确认。');
    connected = false;
    home = null;
    activePeer = null;
    messageList = [];
    lastHomeSnapshot = '';
    await boot();
    setStatus('宠物好友账号已永久注销。');
  }).finally(() => {
    btn.disabled = false;
  });
};

void listen<string>('momoyu-invite-received', (ev) => {
  if (ev.payload && connected) {
    void attempt(() => loadInvite(ev.payload));
  }
});

setInterval(() => {
  if (!document.hidden && connected) {
    void refresh().catch(() => {});
  }
}, 2500);

window.addEventListener('focus', () => {
  if (connected) void refresh().catch(() => {});
});

void boot();
