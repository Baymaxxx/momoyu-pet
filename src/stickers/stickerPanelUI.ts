import {
  filterStickersByCategory,
  getStickerById,
  STICKER_CATALOG,
  type BuiltinStickerFilter,
  type StickerCatalogEntry,
} from './stickerCatalog';
import { STICKER_ICONS } from './stickerIcons';
import {
  COLLECTION_NAME_SUGGESTIONS,
  createCollection,
  deleteCollection,
  isStickerCollectedAnywhere,
  isStickerFavorited,
  loadStickerState,
  MAX_COLLECTION_NAME_LEN,
  moveStickerInCollection,
  recordRecentSticker,
  removeStickerFromCollection,
  renameCollection,
  saveStickerState,
  toggleFavoriteSticker,
  toggleStickerInCollection,
  type StickerCollection,
  type StickerStoreState,
} from './stickerStore';

export type StickerTabId = 'favorites' | 'all' | 'heimi' | 'huajuan' | 'naigai' | `col:${string}`;

export interface StickerPopoverState {
  open: boolean;
  activeTab: StickerTabId;
  mode: 'picker' | 'manage';
  editingCollectionId: string | null;
  renamingCollectionId: string | null;
  confirmDeleteCollectionId: string | null;
  collectMenuStickerId: string | null;
  collectMenuAnchor: 'chat' | 'popover';
}

export function createInitialStickerPopoverState(): StickerPopoverState {
  return {
    open: false,
    activeTab: 'all',
    mode: 'picker',
    editingCollectionId: null,
    renamingCollectionId: null,
    confirmDeleteCollectionId: null,
    collectMenuStickerId: null,
    collectMenuAnchor: 'popover',
  };
}

function esc(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch),
  );
}

export interface StickerPanelCallbacks {
  onSendSticker: (sticker: StickerCatalogEntry, keepOpen: boolean) => void;
  onToast: (msg: string, isError?: boolean) => void;
  onStateMutated?: () => void;
}

export class CompanionStickerController {
  private store: StickerStoreState = loadStickerState();
  private ui: StickerPopoverState = createInitialStickerPopoverState();
  private hostEl: HTMLElement | null = null;
  private triggerBtnEl: HTMLButtonElement | null = null;
  private callbacks: StickerPanelCallbacks;
  private docListenersBound = false;

  constructor(callbacks: StickerPanelCallbacks) {
    this.callbacks = callbacks;
  }

  getStore(): StickerStoreState {
    return this.store;
  }

  getUiState(): StickerPopoverState {
    return this.ui;
  }

  isOpen(): boolean {
    return this.ui.open;
  }

  isCollected(stickerId: string): boolean {
    return isStickerCollectedAnywhere(this.store, stickerId);
  }

  isFavorited(stickerId: string): boolean {
    return isStickerFavorited(this.store, stickerId);
  }

  reloadFromStorage(): void {
    this.store = loadStickerState();
    this.reconcileActiveTab();
  }

  recordSent(stickerId: string): void {
    this.store = saveStickerState(recordRecentSticker(this.store, stickerId));
    if (this.ui.open) {
      this.render();
    }
  }

  mount(hostEl: HTMLElement | null, triggerBtnEl: HTMLButtonElement | null): void {
    this.hostEl = hostEl;
    this.triggerBtnEl = triggerBtnEl;
    this.reconcileActiveTab();
    this.bindGlobalDismiss();

    if (this.triggerBtnEl) {
      this.triggerBtnEl.onclick = (ev) => {
        ev.stopPropagation();
        this.toggle();
      };
    }

    this.syncTriggerButton();
    this.render();
  }

  toggle(): void {
    if (this.ui.open) {
      this.close();
    } else {
      this.open();
    }
  }

  open(tab?: StickerTabId): void {
    this.store = loadStickerState();
    if (tab) {
      this.ui.activeTab = tab;
    }
    this.ui.open = true;
    this.ui.mode = 'picker';
    this.ui.editingCollectionId = null;
    this.ui.renamingCollectionId = null;
    this.ui.confirmDeleteCollectionId = null;
    this.ui.collectMenuStickerId = null;
    this.reconcileActiveTab();
    this.syncTriggerButton();
    this.render();
  }

  openManager(collectionId: string | null = null): void {
    this.store = loadStickerState();
    this.ui.open = true;
    this.ui.mode = 'manage';
    this.ui.editingCollectionId = collectionId;
    this.ui.renamingCollectionId = null;
    this.ui.confirmDeleteCollectionId = null;
    this.ui.collectMenuStickerId = null;
    this.syncTriggerButton();
    this.render();
  }

  close(): void {
    if (!this.ui.open && !this.ui.collectMenuStickerId) return;
    this.ui.open = false;
    this.ui.mode = 'picker';
    this.ui.editingCollectionId = null;
    this.ui.renamingCollectionId = null;
    this.ui.confirmDeleteCollectionId = null;
    this.ui.collectMenuStickerId = null;
    this.syncTriggerButton();
    this.render();
  }

  closeCollectMenu(): void {
    if (!this.ui.collectMenuStickerId) return;
    this.ui.collectMenuStickerId = null;
    this.render();
  }

  /**
   * Called from chat bubble hover pill "收藏" button:
   * - If user has >= 1 custom collections, opens the lightweight multi-select collection picker.
   * - Otherwise toggles built-in "我的收藏" in one click.
   */
  handleChatCollectClick(stickerId: string): void {
    this.store = loadStickerState();
    if (this.store.collections.length > 0) {
      this.openCollectMenu(stickerId, 'chat');
      return;
    }
    const res = toggleFavoriteSticker(this.store, stickerId);
    this.store = saveStickerState(res.state);
    this.callbacks.onToast(res.added ? '已收进「我的收藏」' : '已移出「我的收藏」');
    this.callbacks.onStateMutated?.();
    if (this.ui.open) this.render();
  }

  openCollectMenu(stickerId: string, anchor: 'chat' | 'popover' = 'popover'): void {
    this.store = loadStickerState();
    this.ui.collectMenuStickerId = stickerId;
    this.ui.collectMenuAnchor = anchor;
    this.render();
  }

  private reconcileActiveTab(): void {
    if (this.ui.activeTab.startsWith('col:')) {
      const colId = this.ui.activeTab.slice(4);
      if (!this.store.collections.some((c) => c.id === colId)) {
        this.ui.activeTab = 'all';
      }
    }
    if (
      this.ui.editingCollectionId &&
      !this.store.collections.some((c) => c.id === this.ui.editingCollectionId)
    ) {
      this.ui.editingCollectionId = null;
    }
  }

  private bindGlobalDismiss(): void {
    if (this.docListenersBound) return;
    this.docListenersBound = true;

    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      if (this.ui.collectMenuStickerId) {
        ev.preventDefault();
        this.closeCollectMenu();
        return;
      }
      if (this.ui.open) {
        ev.preventDefault();
        this.close();
      }
    });

    document.addEventListener('pointerdown', (ev) => {
      if (!this.ui.open && !this.ui.collectMenuStickerId) return;
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (this.hostEl && this.hostEl.contains(target)) return;
      if (this.triggerBtnEl && this.triggerBtnEl.contains(target)) return;
      if (target.closest('[data-sticker-collect]')) return;
      this.close();
    });
  }

  private syncTriggerButton(): void {
    if (!this.triggerBtnEl) return;
    this.triggerBtnEl.classList.toggle('active', this.ui.open);
    this.triggerBtnEl.setAttribute('aria-expanded', String(this.ui.open));
  }

  private getStickersForActiveTab(): StickerCatalogEntry[] {
    const tab = this.ui.activeTab;
    if (tab === 'favorites') {
      return this.store.favorites
        .map((id) => getStickerById(id))
        .filter((item): item is StickerCatalogEntry => Boolean(item));
    }
    if (tab.startsWith('col:')) {
      const colId = tab.slice(4);
      const col = this.store.collections.find((c) => c.id === colId);
      if (!col) return [];
      return col.stickerIds
        .map((id) => getStickerById(id))
        .filter((item): item is StickerCatalogEntry => Boolean(item));
    }
    return filterStickersByCategory(tab as BuiltinStickerFilter);
  }

  render(): void {
    if (!this.hostEl) return;

    const showPopover = this.ui.open;
    const showCollectMenu = Boolean(this.ui.collectMenuStickerId);

    if (!showPopover && !showCollectMenu) {
      this.hostEl.innerHTML = '';
      this.hostEl.classList.add('hidden');
      return;
    }

    this.hostEl.classList.remove('hidden');
    let html = '';

    if (showPopover) {
      html += `<div class="cp-sticker-popover" id="cp-sticker-popover" role="dialog" aria-label="搭子表情包面板">
        ${this.ui.mode === 'manage' ? this.renderManagerHtml() : this.renderPickerHtml()}
      </div>`;
    }

    if (showCollectMenu && this.ui.collectMenuStickerId) {
      html += this.renderCollectMenuHtml(this.ui.collectMenuStickerId);
    }

    this.hostEl.innerHTML = html;
    this.bindPopoverEvents();
  }

  private renderPickerHtml(): string {
    const favCount = this.store.favorites.length;
    const stickers = this.getStickersForActiveTab();
    const recentItems = this.store.recentIds
      .map((id) => getStickerById(id))
      .filter((item): item is StickerCatalogEntry => Boolean(item));
    const activeCustomCol: StickerCollection | null = this.ui.activeTab.startsWith('col:')
      ? this.store.collections.find((c) => c.id === this.ui.activeTab.slice(4)) ?? null
      : null;

    const builtinTabs: Array<{ id: StickerTabId; label: string; isFav?: boolean }> = [
      { id: 'favorites', label: favCount > 0 ? `收藏 ${favCount}` : '收藏', isFav: true },
      { id: 'all', label: '全部' },
      { id: 'heimi', label: '黑米' },
      { id: 'huajuan', label: '花卷' },
      { id: 'naigai', label: '奶盖' },
    ];

    const tabsHtml = [
      ...builtinTabs.map(
        (t) => `<button type="button" class="cp-st-tab ${this.ui.activeTab === t.id ? 'active' : ''}" data-st-tab="${t.id}">
          ${t.isFav ? `<span class="cp-st-tab-ic">${STICKER_ICONS.starOutline}</span>` : ''}
          <span>${esc(t.label)}</span>
        </button>`,
      ),
      ...this.store.collections.map(
        (col) => `<button type="button" class="cp-st-tab ${this.ui.activeTab === `col:${col.id}` ? 'active' : ''}" data-st-tab="col:${esc(col.id)}" title="${esc(col.name)}（${col.stickerIds.length}枚）">
          <span>${esc(col.name)}</span>
        </button>`,
      ),
    ].join('');

    let gridBodyHtml = '';
    if (stickers.length === 0) {
      if (this.ui.activeTab === 'favorites') {
        gridBodyHtml = `<div class="cp-st-empty">
          <div class="cp-st-empty-art">${STICKER_ICONS.emptyStarArt}</div>
          <p class="cp-st-empty-text">点表情右上角星星，或悬停聊天表情即可收进这里</p>
        </div>`;
      } else if (activeCustomCol) {
        gridBodyHtml = `<div class="cp-st-empty">
          <div class="cp-st-empty-art">${STICKER_ICONS.emptyStarArt}</div>
          <p class="cp-st-empty-text">合集「${esc(activeCustomCol.name)}」还没有表情</p>
          <button type="button" class="cp-st-empty-btn" data-st-edit-col="${esc(activeCustomCol.id)}">挑选表情加入</button>
        </div>`;
      }
    } else {
      gridBodyHtml = `<div class="cp-st-grid" role="grid" aria-label="表情列表">
        ${stickers
          .map((s) => {
            const faved = isStickerFavorited(this.store, s.id);
            return `<div class="cp-sticker-cell" data-st-send="${s.id}" role="button" tabindex="0" title="${esc(s.label)}" aria-label="${esc(s.label)}">
              <img class="cp-sticker-thumb" src="${s.url}" alt="${esc(s.label)}" width="60" height="60" draggable="false" />
              <button type="button" class="cp-sticker-star-btn ${faved ? 'is-faved' : ''}" data-st-fav="${s.id}" title="${faved ? '移出我的收藏' : '加入我的收藏'}" aria-label="${faved ? '移出我的收藏' : '加入我的收藏'}">${faved ? STICKER_ICONS.starFilled : STICKER_ICONS.starOutline}</button>
            </div>`;
          })
          .join('')}
      </div>`;
    }

    const customColBarHtml = activeCustomCol
      ? `<div class="cp-st-col-bar">
          <span class="cp-st-col-meta">${esc(activeCustomCol.name)} · ${activeCustomCol.stickerIds.length} 枚</span>
          <button type="button" class="cp-st-col-manage-btn" data-st-edit-col="${esc(activeCustomCol.id)}">${STICKER_ICONS.sliders}<span>管理</span></button>
        </div>`
      : '';

    const recentHtml =
      recentItems.length > 0
        ? `<div class="cp-st-recent-bar" id="cp-st-recent-bar">
            <span class="cp-st-recent-label">最近</span>
            <div class="cp-st-recent-list">
              ${recentItems
                .map(
                  (s) => `<button type="button" class="cp-st-recent-btn" data-st-send="${s.id}" title="${esc(s.label)}" aria-label="最近使用：${esc(s.label)}">
                    <img src="${s.url}" alt="${esc(s.label)}" width="30" height="30" draggable="false" />
                  </button>`,
                )
                .join('')}
            </div>
          </div>`
        : '';

    return `
      <div class="cp-st-head">
        <div class="cp-st-tabs" role="tablist" aria-label="表情分类">${tabsHtml}</div>
        <button type="button" class="cp-st-add-btn" id="btn-sticker-manage-open" title="新建与管理收藏合集" aria-label="新建与管理收藏合集">${STICKER_ICONS.plus}</button>
      </div>
      ${customColBarHtml}
      <div class="cp-st-body">${gridBodyHtml}</div>
      ${recentHtml}
    `;
  }

  private renderManagerHtml(): string {
    const editingCol = this.ui.editingCollectionId
      ? this.store.collections.find((c) => c.id === this.ui.editingCollectionId) ?? null
      : null;

    if (editingCol) {
      return this.renderCollectionEditorHtml(editingCol);
    }

    const suggestionsHtml = COLLECTION_NAME_SUGGESTIONS.map(
      (name) => `<button type="button" class="cp-st-idea-pill" data-st-idea="${esc(name)}">${esc(name)}</button>`,
    ).join('');

    const listHtml =
      this.store.collections.length === 0
        ? `<div class="cp-st-mgr-empty">还没有自建合集，点上方灵感胶囊或输入名字建一个吧</div>`
        : `<div class="cp-st-mgr-list">
            ${this.store.collections
              .map((col) => {
                const confirming = this.ui.confirmDeleteCollectionId === col.id;
                return `<div class="cp-st-mgr-row">
                  <button type="button" class="cp-st-mgr-name-btn" data-st-edit-col="${esc(col.id)}">
                    <strong>${esc(col.name)}</strong>
                    <span>${col.stickerIds.length} 枚</span>
                  </button>
                  <div class="cp-st-mgr-acts">
                    ${
                      confirming
                        ? `<span class="cp-st-del-confirm">确认删除？</span>
                           <button type="button" class="cp-st-mini-btn danger" data-st-del-yes="${esc(col.id)}">删</button>
                           <button type="button" class="cp-st-mini-btn" data-st-del-no="1">留</button>`
                        : `<button type="button" class="cp-st-mini-btn" data-st-edit-col="${esc(col.id)}">编排</button>
                           <button type="button" class="cp-st-icon-btn danger" data-st-del-ask="${esc(col.id)}" title="删除合集" aria-label="删除合集">${STICKER_ICONS.trash}</button>`
                    }
                  </div>
                </div>`;
              })
              .join('')}
          </div>`;

    return `
      <div class="cp-st-mgr-head">
        <button type="button" class="cp-st-back-btn" id="btn-st-mgr-back">‹ 返回表情</button>
        <span class="cp-st-mgr-title">收藏合集</span>
      </div>
      <div class="cp-st-mgr-body">
        <form class="cp-st-create-form" id="cp-st-create-form">
          <input class="cp-st-name-input" id="cp-st-new-name" maxlength="${MAX_COLLECTION_NAME_LEN}" placeholder="新建合集（最多 8 字）" autocomplete="off" />
          <button type="submit" class="cp-st-create-btn">新建</button>
        </form>
        <div class="cp-st-ideas">
          <span class="cp-st-ideas-lbl">灵感</span>
          ${suggestionsHtml}
        </div>
        ${listHtml}
      </div>
    `;
  }

  private renderCollectionEditorHtml(col: StickerCollection): string {
    const isRenaming = this.ui.renamingCollectionId === col.id;
    const isConfirmingDel = this.ui.confirmDeleteCollectionId === col.id;
    const selectedSet = new Set(col.stickerIds);

    const orderedStripHtml =
      col.stickerIds.length > 0
        ? `<div class="cp-st-order-strip" aria-label="合集内排序">
            ${col.stickerIds
              .map((id, idx) => {
                const s = getStickerById(id);
                if (!s) return '';
                return `<div class="cp-st-order-item" title="${esc(s.label)}">
                  <img src="${s.url}" alt="${esc(s.label)}" width="28" height="28" draggable="false" />
                  <div class="cp-st-order-ctrls">
                    <button type="button" class="cp-st-ord-btn" data-st-move-left="${s.id}" ${idx === 0 ? 'disabled' : ''} title="前移" aria-label="前移">${STICKER_ICONS.arrowLeft}</button>
                    <button type="button" class="cp-st-ord-btn" data-st-move-right="${s.id}" ${idx === col.stickerIds.length - 1 ? 'disabled' : ''} title="后移" aria-label="后移">${STICKER_ICONS.arrowRight}</button>
                    <button type="button" class="cp-st-ord-btn danger" data-st-col-remove="${s.id}" title="移出" aria-label="移出">${STICKER_ICONS.close}</button>
                  </div>
                </div>`;
              })
              .join('')}
          </div>`
        : `<div class="cp-st-order-hint">点下方表情即可勾选加入「${esc(col.name)}」</div>`;

    const checkGridHtml = STICKER_CATALOG.map((s) => {
      const checked = selectedSet.has(s.id);
      return `<button type="button" class="cp-st-pick-cell ${checked ? 'is-checked' : ''}" data-st-col-toggle="${s.id}" title="${esc(s.label)}" aria-label="${esc(s.label)}" aria-pressed="${checked}">
        <img src="${s.url}" alt="${esc(s.label)}" width="48" height="48" draggable="false" />
        <span class="cp-st-pick-check">${checked ? STICKER_ICONS.check : ''}</span>
      </button>`;
    }).join('');

    return `
      <div class="cp-st-mgr-head">
        <button type="button" class="cp-st-back-btn" id="btn-st-mgr-back">‹ 返回表情</button>
        <div class="cp-st-edit-title-wrap">
          ${
            isRenaming
              ? `<input class="cp-st-rename-input" id="cp-st-rename-input" value="${esc(col.name)}" maxlength="${MAX_COLLECTION_NAME_LEN}" />
                 <button type="button" class="cp-st-mini-btn primary" id="btn-st-rename-save">存</button>`
              : `<strong class="cp-st-edit-name">${esc(col.name)}</strong>
                 <button type="button" class="cp-st-icon-btn" id="btn-st-rename-start" title="重命名" aria-label="重命名">${STICKER_ICONS.pencil}</button>`
          }
        </div>
        <div class="cp-st-edit-right">
          ${
            isConfirmingDel
              ? `<span class="cp-st-del-confirm">确认删除？</span>
                 <button type="button" class="cp-st-mini-btn danger" data-st-del-yes="${esc(col.id)}">删</button>
                 <button type="button" class="cp-st-mini-btn" data-st-del-no="1">留</button>`
              : `<button type="button" class="cp-st-icon-btn danger" data-st-del-ask="${esc(col.id)}" title="删除合集" aria-label="删除合集">${STICKER_ICONS.trash}</button>`
          }
        </div>
      </div>
      <div class="cp-st-mgr-body cp-st-editor-body">
        ${orderedStripHtml}
        <div class="cp-st-pick-grid" role="group" aria-label="勾选加入合集">${checkGridHtml}</div>
      </div>
    `;
  }

  private renderCollectMenuHtml(stickerId: string): string {
    const entry = getStickerById(stickerId);
    if (!entry) return '';
    const faved = isStickerFavorited(this.store, stickerId);

    const rowsHtml = [
      `<button type="button" class="cp-st-collect-row ${faved ? 'is-checked' : ''}" data-st-cm-fav="${stickerId}" role="menuitemcheckbox" aria-checked="${faved}">
        <span class="cp-st-cm-box">${faved ? STICKER_ICONS.check : ''}</span>
        <span class="cp-st-cm-name">我的收藏</span>
        <span class="cp-st-cm-count">${this.store.favorites.length}</span>
      </button>`,
      ...this.store.collections.map((col) => {
        const has = col.stickerIds.includes(stickerId);
        return `<button type="button" class="cp-st-collect-row ${has ? 'is-checked' : ''}" data-st-cm-col="${esc(col.id)}" data-st-cm-sid="${stickerId}" role="menuitemcheckbox" aria-checked="${has}">
          <span class="cp-st-cm-box">${has ? STICKER_ICONS.check : ''}</span>
          <span class="cp-st-cm-name">${esc(col.name)}</span>
          <span class="cp-st-cm-count">${col.stickerIds.length}</span>
        </button>`;
      }),
    ].join('');

    return `<div class="cp-sticker-collect-menu anchor-${this.ui.collectMenuAnchor}" id="cp-sticker-collect-menu" role="menu" aria-label="收进合集">
      <div class="cp-st-cm-head">
        <img class="cp-st-cm-thumb" src="${entry.url}" alt="${esc(entry.label)}" width="24" height="24" draggable="false" />
        <span class="cp-st-cm-title">收进合集</span>
        <button type="button" class="cp-st-cm-close" id="btn-st-cm-close" aria-label="关闭">${STICKER_ICONS.close}</button>
      </div>
      <div class="cp-st-cm-list">${rowsHtml}</div>
      <button type="button" class="cp-st-cm-new" id="btn-st-cm-new">${STICKER_ICONS.plus}<span>管理 / 新建合集</span></button>
    </div>`;
  }

  private bindPopoverEvents(): void {
    if (!this.hostEl) return;

    // Tabs
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.stTab as StickerTabId;
        if (!nextTab) return;
        this.ui.activeTab = nextTab;
        this.ui.collectMenuStickerId = null;
        this.render();
      });
    });

    // Open manager (+)
    this.hostEl.querySelector('#btn-sticker-manage-open')?.addEventListener('click', () => {
      this.openManager(null);
    });

    // Back to picker
    this.hostEl.querySelector('#btn-st-mgr-back')?.addEventListener('click', () => {
      this.ui.mode = 'picker';
      this.ui.editingCollectionId = null;
      this.ui.renamingCollectionId = null;
      this.ui.confirmDeleteCollectionId = null;
      this.reconcileActiveTab();
      this.render();
    });

    // Send sticker (cell or recent strip)
    this.hostEl.querySelectorAll<HTMLElement>('[data-st-send]').forEach((el) => {
      const sendNow = (shiftKey: boolean) => {
        const id = el.dataset.stSend;
        if (!id) return;
        const entry = getStickerById(id);
        if (!entry) return;
        this.store = saveStickerState(recordRecentSticker(this.store, entry.id));
        const keepOpen = Boolean(shiftKey);
        if (!keepOpen) {
          this.ui.open = false;
          this.ui.collectMenuStickerId = null;
          this.syncTriggerButton();
        }
        this.callbacks.onSendSticker(entry, keepOpen);
        this.render();
      };

      el.addEventListener('click', (ev) => {
        const target = ev.target as HTMLElement | null;
        if (target?.closest('[data-st-fav]')) return;
        sendNow(ev.shiftKey);
      });
      el.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          sendNow(ev.shiftKey);
        }
      });
      // Right click -> open "收进合集" multi-select popover
      el.addEventListener('contextmenu', (ev) => {
        const id = el.dataset.stSend;
        if (!id) return;
        ev.preventDefault();
        this.openCollectMenu(id, 'popover');
      });
    });

    // Star favorite toggle inside grid cell
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-fav]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.dataset.stFav;
        if (!id) return;
        const res = toggleFavoriteSticker(this.store, id);
        this.store = saveStickerState(res.state);
        this.callbacks.onToast(res.added ? '已收进「我的收藏」' : '已移出「我的收藏」');
        this.callbacks.onStateMutated?.();
        this.render();
      });
    });

    // Inspiration pills
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-idea]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = this.hostEl?.querySelector<HTMLInputElement>('#cp-st-new-name');
        if (inp) {
          inp.value = btn.dataset.stIdea || '';
          inp.focus();
        }
      });
    });

    // Create collection form
    this.hostEl.querySelector<HTMLFormElement>('#cp-st-create-form')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const inp = this.hostEl?.querySelector<HTMLInputElement>('#cp-st-new-name');
      const raw = inp?.value || '';
      const res = createCollection(this.store, raw);
      if (!res.collection) {
        this.callbacks.onToast(res.error || '请输入合集名称', true);
        return;
      }
      this.store = saveStickerState(res.state);
      this.ui.editingCollectionId = res.collection.id;
      this.ui.activeTab = `col:${res.collection.id}`;
      this.callbacks.onToast(`已新建合集「${res.collection.name}」`);
      this.callbacks.onStateMutated?.();
      this.render();
    });

    // Edit specific collection
    this.hostEl.querySelectorAll<HTMLElement>('[data-st-edit-col]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const colId = btn.dataset.stEditCol || null;
        if (!colId) return;
        this.ui.mode = 'manage';
        this.ui.editingCollectionId = colId;
        this.ui.renamingCollectionId = null;
        this.ui.confirmDeleteCollectionId = null;
        this.render();
      });
    });

    // Inline delete two-step confirmation (NEVER window.confirm!)
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-del-ask]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.ui.confirmDeleteCollectionId = btn.dataset.stDelAsk || null;
        this.render();
      });
    });
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-del-no]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.ui.confirmDeleteCollectionId = null;
        this.render();
      });
    });
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-del-yes]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const colId = btn.dataset.stDelYes;
        if (!colId) return;
        const target = this.store.collections.find((c) => c.id === colId);
        const res = deleteCollection(this.store, colId);
        this.store = saveStickerState(res.state);
        this.ui.confirmDeleteCollectionId = null;
        if (this.ui.editingCollectionId === colId) {
          this.ui.editingCollectionId = null;
        }
        this.reconcileActiveTab();
        if (target) {
          this.callbacks.onToast(`已删除合集「${target.name}」`);
        }
        this.callbacks.onStateMutated?.();
        this.render();
      });
    });

    // Inline rename
    this.hostEl.querySelector('#btn-st-rename-start')?.addEventListener('click', () => {
      if (!this.ui.editingCollectionId) return;
      this.ui.renamingCollectionId = this.ui.editingCollectionId;
      this.render();
      const inp = this.hostEl?.querySelector<HTMLInputElement>('#cp-st-rename-input');
      inp?.focus();
      inp?.select();
    });
    const commitRename = () => {
      if (!this.ui.editingCollectionId) return;
      const inp = this.hostEl?.querySelector<HTMLInputElement>('#cp-st-rename-input');
      const res = renameCollection(this.store, this.ui.editingCollectionId, inp?.value || '');
      if (!res.ok) {
        this.callbacks.onToast(res.error || '名称无效', true);
        return;
      }
      this.store = saveStickerState(res.state);
      this.ui.renamingCollectionId = null;
      this.callbacks.onToast('已更新合集名称');
      this.callbacks.onStateMutated?.();
      this.render();
    };
    this.hostEl.querySelector('#btn-st-rename-save')?.addEventListener('click', commitRename);
    this.hostEl.querySelector<HTMLInputElement>('#cp-st-rename-input')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        commitRename();
      } else if (ev.key === 'Escape') {
        ev.stopPropagation();
        this.ui.renamingCollectionId = null;
        this.render();
      }
    });

    // Toggle sticker membership in collection editor
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-col-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.stColToggle;
        if (!sid || !this.ui.editingCollectionId) return;
        const res = toggleStickerInCollection(this.store, this.ui.editingCollectionId, sid);
        this.store = saveStickerState(res.state);
        this.callbacks.onStateMutated?.();
        this.render();
      });
    });

    // Reorder / quick remove inside collection editor
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-move-left]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.stMoveLeft;
        if (!sid || !this.ui.editingCollectionId) return;
        this.store = saveStickerState(
          moveStickerInCollection(this.store, this.ui.editingCollectionId, sid, -1),
        );
        this.callbacks.onStateMutated?.();
        this.render();
      });
    });
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-move-right]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.stMoveRight;
        if (!sid || !this.ui.editingCollectionId) return;
        this.store = saveStickerState(
          moveStickerInCollection(this.store, this.ui.editingCollectionId, sid, 1),
        );
        this.callbacks.onStateMutated?.();
        this.render();
      });
    });
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-col-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.stColRemove;
        if (!sid || !this.ui.editingCollectionId) return;
        this.store = saveStickerState(
          removeStickerFromCollection(this.store, this.ui.editingCollectionId, sid),
        );
        this.callbacks.onStateMutated?.();
        this.render();
      });
    });

    // Multi-select "收进合集" mini popover
    this.hostEl.querySelector('#btn-st-cm-close')?.addEventListener('click', () => {
      this.closeCollectMenu();
    });
    this.hostEl.querySelector('#btn-st-cm-new')?.addEventListener('click', () => {
      this.openManager(null);
    });
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-cm-fav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.stCmFav;
        if (!sid) return;
        const res = toggleFavoriteSticker(this.store, sid);
        this.store = saveStickerState(res.state);
        this.callbacks.onToast(res.added ? '已收进「我的收藏」' : '已移出「我的收藏」');
        this.callbacks.onStateMutated?.();
        this.render();
      });
    });
    this.hostEl.querySelectorAll<HTMLButtonElement>('[data-st-cm-col]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const colId = btn.dataset.stCmCol;
        const sid = btn.dataset.stCmSid;
        if (!colId || !sid) return;
        const col = this.store.collections.find((c) => c.id === colId);
        const res = toggleStickerInCollection(this.store, colId, sid);
        this.store = saveStickerState(res.state);
        if (col) {
          this.callbacks.onToast(res.added ? `已收进「${col.name}」` : `已移出「${col.name}」`);
        }
        this.callbacks.onStateMutated?.();
        this.render();
      });
    });
  }
}
