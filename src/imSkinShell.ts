import { icon } from './ui/icons';
import { hydrateGroupAvatars, renderGroupAvatarPlaceholderHtml } from './social/groupAvatar';
import type { GroupSummary } from './social/groupChatApi';
import { renderCatPortraitSvg } from './social/catIcons';
import { LiveCatAvatarScope } from './social/liveCatAvatar';

export interface Conversation {
  id: string;
  title: string;
  preview: string;
  breed?: string;
  unread: number;
  group?: GroupSummary;
  selected: boolean;
}

// This list lives inside the conversation workspace. It never owns app navigation or window chrome.
export class ConversationList {
  private readonly avatars = new LiveCatAvatarScope();
  private filter = '';
  private lastList = '';

  constructor(private readonly root: HTMLElement) {}

  hide(): void {
    if (this.root.hidden) return;
    this.avatars.disposeAll();
    this.root.textContent = '';
    this.root.hidden = true;
    this.lastList = '';
    this.filter = '';
  }

  show(items: Conversation[], open: (item: Conversation) => void, onInvite?: () => void): void {
    const signature = JSON.stringify(items);
    if (signature === this.lastList && !this.root.hidden) return;
    this.lastList = signature;
    this.root.hidden = false;
    this.avatars.disposeAll();
    const wasSearching = this.root.querySelector('input') === document.activeElement;
    const top = this.root.querySelector('.chat-list')?.scrollTop || 0;
    this.root.innerHTML = `
      <label class="chat-search">${icon('search', 16)}
        <input type="search" aria-label="搜索会话" placeholder="搜索会话" autocomplete="off">
      </label>
      <div class="chat-list"></div>
      <p class="cp-center-note" hidden>找不到匹配的会话</p>
      ${onInvite ? `<div class="cp-invite-banner-card">
        <div class="cp-invite-banner-copy">
          <strong>双猫桌面串门</strong>
          <small>发邀请明信片，两猫探头</small>
        </div>
        <button type="button" class="cp-btn" id="btn-conv-invite">发邀请卡</button>
      </div>` : ''}`;
    if (onInvite) {
      this.root.querySelector<HTMLButtonElement>('#btn-conv-invite')?.addEventListener('click', onInvite);
    }
    const list = this.root.querySelector<HTMLElement>('.chat-list')!;
    const groups: GroupSummary[] = [];
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chat-contact';
      if (item.selected) btn.setAttribute('aria-current', 'true');
      if (item.group) groups.push(item.group);
      btn.innerHTML = `
        ${item.group ? renderGroupAvatarPlaceholderHtml(item.group, 36) : renderCatPortraitSvg(item.breed, 36, 'none')}
        <span class="chat-contact-copy"><strong></strong><small></small></span>`;
      btn.querySelector('strong')!.textContent = item.title;
      btn.querySelector('small')!.textContent = item.preview;
      if (item.unread > 0 && !item.selected) {
        const dot = document.createElement('span');
        dot.className = 'cp-tab-dot';
        dot.textContent = item.unread > 99 ? '99+' : String(item.unread);
        btn.appendChild(dot);
      }
      btn.addEventListener('click', () => { if (!item.selected) open(item); });
      list.appendChild(btn);
    }
    this.avatars.hydrate(list, () => ({ framing: 'portrait' }));
    hydrateGroupAvatars(list, groups);
    const input = this.root.querySelector('input')!;
    const filterList = () => {
      this.filter = input.value;
      const query = this.filter.trim().toLowerCase();
      let count = 0;
      items.forEach((item, i) => {
        const visible = item.title.toLowerCase().includes(query);
        (list.children[i] as HTMLElement).hidden = !visible;
        if (visible) count++;
      });
      this.root.querySelector('p')!.hidden = count > 0;
    };
    input.value = this.filter;
    input.addEventListener('input', filterList);
    filterList();
    if (wasSearching) input.focus();
    list.scrollTop = top;
  }
}
