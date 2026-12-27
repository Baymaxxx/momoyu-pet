import {
  createInitialDeskState,
  emptyTrashInState,
  findDropTarget,
  moveFileIntoContainer,
  popFileOutOfContainer,
  refillTrashInState,
  type DeskItem,
  type DeskState,
} from './desktopDeskCore.js';

export interface DeskReactionEvent {
  action: 'folder-open' | 'file-open' | 'drop-folder' | 'drop-trash' | 'trash-empty' | 'pop-out' | 'drag-start' | 'reset';
  bubble: string;
  clip: 'left' | 'right' | 'both' | 'purr' | 'roll' | 'meow';
  sound?: 'meow' | 'purr';
  stagePoint?: [number, number];
}

export interface DesktopDeskCallbacks {
  onReact: (evt: DeskReactionEvent) => void;
  onDragStateChange: (dragging: boolean, item?: DeskItem) => void;
  onUnlockSound: () => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function renderItemSvg(item: DeskItem): string {
  if (item.kind === 'folder') {
    const back = item.tone === 'sky' ? '#8fd8ff' : '#f4b733';
    const front = item.tone === 'sky' ? '#c8eeff' : '#ffda6b';
    const paper = '#fffdf7';
    return `
      <svg class="cd-desk-svg cd-desk-svg-folder" viewBox="0 0 68 58" aria-hidden="true">
        <path class="cd-folder-back" d="M7 13C7 9.7 9.7 7 13 7H27.5C29.4 7 31.2 7.9 32.3 9.5L34.4 12.5H55C58.3 12.5 61 15.2 61 18.5V46C61 49.3 58.3 52 55 52H13C9.7 52 7 49.3 7 46V13Z" fill="${back}" stroke="#242537" stroke-width="2.6" stroke-linejoin="round"/>
        <rect class="cd-folder-sheet" x="14" y="15" width="40" height="14" rx="4" fill="${paper}" stroke="#242537" stroke-width="2"/>
        <path class="cd-folder-front" d="M5.5 22.5C5.5 19.8 7.7 17.6 10.4 17.6H57.6C60.3 17.6 62.5 19.8 62.5 22.5L60.2 46.8C59.9 49.8 57.4 52 54.4 52H13.6C10.6 52 8.1 49.8 7.8 46.8L5.5 22.5Z" fill="${front}" stroke="#242537" stroke-width="2.6" stroke-linejoin="round"/>
        <circle cx="24" cy="35" r="2.2" fill="#242537"/>
        <circle cx="44" cy="35" r="2.2" fill="#242537"/>
        <path d="M31 37.5C32.4 39.2 35.6 39.2 37 37.5" fill="none" stroke="#242537" stroke-width="2.1" stroke-linecap="round"/>
      </svg>`;
  }
  if (item.kind === 'trash') {
    const empty = item.children.length === 0;
    return `
      <svg class="cd-desk-svg cd-desk-svg-trash" viewBox="0 0 64 62" aria-hidden="true">
        <g class="cd-trash-lid">
          <path d="M24 12.5C24 10.3 25.8 8.5 28 8.5H36C38.2 8.5 40 10.3 40 12.5V15H24V12.5Z" fill="#fffdf6" stroke="#242537" stroke-width="2.5"/>
          <rect x="12" y="14.5" width="40" height="6.5" rx="3.2" fill="#ffd86b" stroke="#242537" stroke-width="2.5"/>
        </g>
        ${
          empty
            ? ''
            : `<g class="cd-trash-scraps">
                 <circle cx="25" cy="14" r="5" fill="#fffdf6" stroke="#242537" stroke-width="2"/>
                 <circle cx="37" cy="13.5" r="5.5" fill="#ffe8c2" stroke="#242537" stroke-width="2"/>
               </g>`
        }
        <path d="M16.5 21H47.5L44.2 50.6C43.9 53.1 41.8 55 39.3 55H24.7C22.2 55 20.1 53.1 19.8 50.6L16.5 21Z" fill="${empty ? '#f6f2e7' : '#fff7dc'}" stroke="#242537" stroke-width="2.6" stroke-linejoin="round"/>
        <line x1="25.5" y1="28" x2="26.8" y2="47" stroke="#242537" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="32" y1="28" x2="32" y2="47" stroke="#242537" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="38.5" y1="28" x2="37.2" y2="47" stroke="#242537" stroke-width="2.3" stroke-linecap="round"/>
      </svg>`;
  }

  const isImage = item.fileType === 'image';
  const accent = isImage ? '#ffb88c' : '#ffcf45';
  return `
    <svg class="cd-desk-svg cd-desk-svg-file" viewBox="0 0 58 62" aria-hidden="true">
      <path d="M12 8.5C12 6.6 13.6 5 15.5 5H36.5L47 15.5V51.5C47 53.4 45.4 55 43.5 55H15.5C13.6 55 12 53.4 12 51.5V8.5Z" fill="#fffdf7" stroke="#242537" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M36 5.5V15.5H46.5" fill="${accent}" stroke="#242537" stroke-width="2.4" stroke-linejoin="round"/>
      ${
        isImage
          ? `<rect x="18" y="23" width="23" height="19" rx="4" fill="#ffe5c4" stroke="#242537" stroke-width="2"/>
             <circle cx="24.5" cy="29" r="2.4" fill="#ff6b3d"/>
             <path d="M19.5 39L26 32.5L31 37L34.5 33.5L39.5 39" fill="none" stroke="#242537" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
          : `<line x1="18.5" y1="24" x2="38.5" y2="24" stroke="#242537" stroke-width="2.4" stroke-linecap="round"/>
             <line x1="18.5" y1="32.5" x2="39.5" y2="32.5" stroke="#242537" stroke-width="2.4" stroke-linecap="round"/>
             <line x1="18.5" y1="41" x2="32.5" y2="41" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>`
      }
    </svg>`;
}

export class DesktopDeskController {
  private readonly stageEl: HTMLElement;
  private readonly layerEl: HTMLDivElement;
  private readonly popoverEl: HTMLDivElement;
  private readonly burstEl: HTMLDivElement;
  private readonly dropHintEl: HTMLDivElement;
  private readonly callbacks: DesktopDeskCallbacks;
  private state: DeskState = createInitialDeskState();

  private activeDrag: {
    itemId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startNx: number;
    startNy: number;
    moved: boolean;
    dropTargetId: string | null;
  } | null = null;

  private readonly handleWindowMove: (e: PointerEvent) => void;
  private readonly handleWindowUp: (e: PointerEvent) => void;

  constructor(stageEl: HTMLElement, callbacks: DesktopDeskCallbacks) {
    this.stageEl = stageEl;
    this.callbacks = callbacks;

    this.layerEl = document.createElement('div');
    this.layerEl.className = 'cd-desk-layer';
    this.layerEl.setAttribute('aria-label', '桌面文件夹与互动小物件');

    this.popoverEl = document.createElement('div');
    this.popoverEl.className = 'cd-desk-popover';
    this.popoverEl.hidden = true;

    this.burstEl = document.createElement('div');
    this.burstEl.className = 'cd-desk-burst';
    this.burstEl.setAttribute('aria-hidden', 'true');

    this.dropHintEl = document.createElement('div');
    this.dropHintEl.className = 'cd-drop-hint';
    this.dropHintEl.hidden = true;

    this.stageEl.append(this.layerEl, this.popoverEl, this.burstEl, this.dropHintEl);

    this.handleWindowMove = (e) => this.onPointerMove(e);
    this.handleWindowUp = (e) => this.onPointerUp(e);
    window.addEventListener('pointermove', this.handleWindowMove);
    window.addEventListener('pointerup', this.handleWindowUp);
    window.addEventListener('pointercancel', this.handleWindowUp);

    this.stageEl.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.cd-desk-item, .cd-desk-popover')) {
        if (this.state.openItemId) {
          this.state.openItemId = null;
          this.renderPopover();
        }
      }
    });

    this.renderItems();
  }

  public getStateSummary() {
    return {
      openItemId: this.state.openItemId,
      items: this.state.items.map((item) => ({
        id: item.id,
        kind: item.kind,
        title: item.title,
        nx: Number(item.nx.toFixed(3)),
        ny: Number(item.ny.toFixed(3)),
        childCount: item.children.length,
        children: item.children.map((c) => c.title),
      })),
    };
  }

  public getInterestingTargets(): Array<[number, number]> {
    const w = this.stageEl.clientWidth || 720;
    const h = this.stageEl.clientHeight || 430;
    return this.state.items
      .filter((i) => i.kind === 'folder' || i.kind === 'trash')
      .map((i) => [i.nx * w, i.ny * h]);
  }

  public isDragging(): boolean {
    return Boolean(this.activeDrag?.moved);
  }

  public cancelDrag(): void {
    if (!this.activeDrag) return;
    this.activeDrag = null;
    this.dropHintEl.hidden = true;
    this.callbacks.onDragStateChange(false);
    this.renderItems();
  }

  public reset(): void {
    this.cancelDrag();
    this.state = createInitialDeskState();
    this.renderItems();
    this.renderPopover();
    this.callbacks.onReact({
      action: 'reset',
      bubble: '桌面整理好啦！',
      clip: 'purr',
      sound: 'purr',
    });
  }

  public openItemById(id: string | null): void {
    if (!id) {
      this.state.openItemId = null;
      this.renderPopover();
      return;
    }
    const item = this.state.items.find((i) => i.id === id);
    if (!item) return;
    this.toggleItemPopover(item);
  }

  public emptyTrash(): number {
    const trash = this.state.items.find((i) => i.kind === 'trash');
    const { emptiedCount } = emptyTrashInState(this.state);
    if (emptiedCount <= 0) return 0;
    this.renderItems();
    this.renderPopover();
    if (trash) {
      const pt = this.itemStagePoint(trash);
      this.spawnBurst(pt[0], pt[1], 'trash');
      this.pulseItem(trash.id, 'is-shaking');
      this.callbacks.onReact({
        action: 'trash-empty',
        bubble: emptiedCount >= 3 ? '呼～全扫干净啦！' : '桌角清爽啦！',
        clip: 'roll',
        sound: 'meow',
        stagePoint: pt,
      });
    }
    return emptiedCount;
  }

  public destroy(): void {
    window.removeEventListener('pointermove', this.handleWindowMove);
    window.removeEventListener('pointerup', this.handleWindowUp);
    window.removeEventListener('pointercancel', this.handleWindowUp);
    this.layerEl.remove();
    this.popoverEl.remove();
    this.burstEl.remove();
    this.dropHintEl.remove();
  }

  private itemStagePoint(item: DeskItem): [number, number] {
    const w = Math.max(120, this.stageEl.clientWidth || 720);
    const h = Math.max(120, this.stageEl.clientHeight || 430);
    return [item.nx * w, item.ny * h];
  }

  private renderItems(): void {
    this.layerEl.innerHTML = '';
    for (const item of this.state.items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cd-desk-item is-${item.kind} tone-${item.tone}`;
      if (this.state.openItemId === item.id) btn.classList.add('is-open');
      if (this.activeDrag?.itemId === item.id && this.activeDrag.moved) btn.classList.add('is-dragging');
      if (this.activeDrag?.dropTargetId === item.id) btn.classList.add('is-drop-target');
      btn.dataset.deskId = item.id;
      btn.dataset.deskKind = item.kind;
      btn.style.left = `${(item.nx * 100).toFixed(2)}%`;
      btn.style.top = `${(item.ny * 100).toFixed(2)}%`;
      btn.setAttribute(
        'aria-label',
        item.kind === 'folder'
          ? `${item.title}文件夹，内有 ${item.children.length} 个物件，可拖拽或点击打开`
          : item.kind === 'trash'
            ? `废纸篓，内有 ${item.children.length} 个物件，可拖入或点击清空`
            : `${item.title}，可拖拽放入文件夹或点击查看`,
      );

      const badgeHtml =
        item.kind === 'folder' || item.kind === 'trash'
          ? `<span class="cd-desk-badge${item.children.length === 0 ? ' is-empty' : ''}">${item.children.length}</span>`
          : '';

      btn.innerHTML = `
        <span class="cd-desk-icon-box">
          ${renderItemSvg(item)}
          ${badgeHtml}
        </span>
        <span class="cd-desk-label">${item.title}</span>
      `;

      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        this.callbacks.onUnlockSound();
        this.activeDrag = {
          itemId: item.id,
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startNx: item.nx,
          startNy: item.ny,
          moved: false,
          dropTargetId: null,
        };
      });

      this.layerEl.append(btn);
    }
  }

  private onPointerMove(e: PointerEvent): void {
    const drag = this.activeDrag;
    if (!drag || e.pointerId !== drag.pointerId) return;

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;

    const item = this.state.items.find((i) => i.id === drag.itemId);
    if (!item) return;

    if (!drag.moved) {
      drag.moved = true;
      if (this.state.openItemId === item.id) {
        this.state.openItemId = null;
        this.renderPopover();
      }
      this.callbacks.onDragStateChange(true, item);
      this.callbacks.onReact({
        action: 'drag-start',
        bubble: item.kind === 'file' ? '抱走去藏哪儿？' : '搬家搬家！',
        clip: 'left',
        stagePoint: this.itemStagePoint(item),
      });
    }

    const rect = this.stageEl.getBoundingClientRect();
    const w = Math.max(120, rect.width);
    const h = Math.max(120, rect.height);
    const padX = 46 / w;
    const padTop = 44 / h;
    const padBottom = 64 / h;

    item.nx = clamp(drag.startNx + dx / w, padX, 1 - padX);
    item.ny = clamp(drag.startNy + dy / h, padTop, 1 - padBottom);

    const dropTarget = findDropTarget(
      this.state.items,
      item.id,
      item.nx * w,
      item.ny * h,
      w,
      h,
      62,
    );
    drag.dropTargetId = dropTarget ? dropTarget.id : null;

    if (dropTarget) {
      this.dropHintEl.hidden = false;
      this.dropHintEl.textContent =
        dropTarget.kind === 'trash'
          ? `松手丢进「${dropTarget.title}」`
          : `松手收进「${dropTarget.title}」`;
      this.dropHintEl.style.left = `${(dropTarget.nx * 100).toFixed(2)}%`;
      this.dropHintEl.style.top = `${Math.max(10, dropTarget.ny * 100 - 15).toFixed(2)}%`;
    } else {
      this.dropHintEl.hidden = true;
    }

    this.syncDraggedDom(item, drag.dropTargetId);
  }

  private syncDraggedDom(draggedItem: DeskItem, dropTargetId: string | null): void {
    const nodes = this.layerEl.querySelectorAll<HTMLElement>('.cd-desk-item');
    for (const node of nodes) {
      const id = node.dataset.deskId;
      if (id === draggedItem.id) {
        node.style.left = `${(draggedItem.nx * 100).toFixed(2)}%`;
        node.style.top = `${(draggedItem.ny * 100).toFixed(2)}%`;
        node.classList.add('is-dragging');
      }
      node.classList.toggle('is-drop-target', Boolean(dropTargetId && id === dropTargetId));
    }
  }

  private onPointerUp(e: PointerEvent): void {
    const drag = this.activeDrag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    this.activeDrag = null;
    this.dropHintEl.hidden = true;

    const item = this.state.items.find((i) => i.id === drag.itemId);
    if (!item) {
      this.callbacks.onDragStateChange(false);
      this.renderItems();
      return;
    }

    if (!drag.moved) {
      this.toggleItemPopover(item);
      return;
    }

    this.callbacks.onDragStateChange(false);

    if (drag.dropTargetId) {
      const res = moveFileIntoContainer(this.state, item.id, drag.dropTargetId);
      if (res.ok && res.container) {
        this.renderItems();
        this.renderPopover();
        const pt = this.itemStagePoint(res.container);
        this.pulseItem(res.container.id, 'is-bouncing');
        if (res.container.kind === 'trash') {
          this.spawnBurst(pt[0], pt[1], 'trash');
          this.callbacks.onReact({
            action: 'drop-trash',
            bubble: '沙沙埋进废纸篓～',
            clip: 'right',
            sound: 'meow',
            stagePoint: pt,
          });
        } else {
          this.spawnBurst(pt[0], pt[1], 'folder');
          this.callbacks.onReact({
            action: 'drop-folder',
            bubble:
              res.container.id === 'folder-snacks'
                ? '藏进小鱼干夹啦！'
                : `收进「${res.container.title}」咯！`,
            clip: 'purr',
            sound: 'purr',
            stagePoint: pt,
          });
        }
        return;
      }
    }

    this.renderItems();
  }

  private toggleItemPopover(item: DeskItem): void {
    const opening = this.state.openItemId !== item.id;
    this.state.openItemId = opening ? item.id : null;
    this.renderItems();
    this.renderPopover();

    if (!opening) return;

    const pt = this.itemStagePoint(item);
    if (item.kind === 'folder') {
      this.callbacks.onReact({
        action: 'folder-open',
        bubble:
          item.id === 'folder-snacks'
            ? '闻到小鱼干味啦！'
            : '看看拍了什么好图～',
        clip: 'meow',
        sound: 'meow',
        stagePoint: pt,
      });
    } else if (item.kind === 'trash') {
      this.callbacks.onReact({
        action: 'folder-open',
        bubble: item.children.length > 0 ? '要帮我扫干净吗？' : '空空如也超清爽～',
        clip: 'left',
        stagePoint: pt,
      });
    } else {
      this.callbacks.onReact({
        action: 'file-open',
        bubble: '拖进文件夹试试看～',
        clip: 'left',
        stagePoint: pt,
      });
    }
  }

  private renderPopover(): void {
    const item = this.state.items.find((i) => i.id === this.state.openItemId);
    if (!item) {
      this.popoverEl.hidden = true;
      this.popoverEl.innerHTML = '';
      return;
    }

    const w = Math.max(260, this.stageEl.clientWidth || 720);
    const h = Math.max(240, this.stageEl.clientHeight || 430);
    const cardW = Math.min(276, w - 28);
    const anchorX = item.nx * w;
    const anchorY = item.ny * h;
    const preferRight = anchorX < w * 0.56;
    const left = clamp(preferRight ? anchorX + 54 : anchorX - cardW - 54, 14, Math.max(14, w - cardW - 14));
    const top = clamp(anchorY - 70, 14, Math.max(14, h - 228));

    this.popoverEl.style.width = `${cardW}px`;
    this.popoverEl.style.left = `${Math.round(left)}px`;
    this.popoverEl.style.top = `${Math.round(top)}px`;
    this.popoverEl.hidden = false;

    if (item.kind === 'file') {
      this.popoverEl.innerHTML = `
        <div class="cd-pop-head">
          <strong>${item.fileType === 'image' ? '🖼️' : '📝'} ${item.title}</strong>
          <button type="button" class="cd-pop-close" aria-label="关闭预览">×</button>
        </div>
        <div class="cd-pop-note">${(item.preview || '').replace(/\n/g, '<br />')}</div>
        <div class="cd-pop-foot">按住桌面图标可拖进文件夹或废纸篓</div>
      `;
    } else if (item.kind === 'folder') {
      const rows =
        item.children.length > 0
          ? item.children
              .map(
                (child) => `
              <li class="cd-pop-row">
                <div class="cd-pop-row-copy">
                  <b>${child.fileType === 'image' ? '🖼️' : '📄'} ${child.title}</b>
                  <small>${child.preview}</small>
                </div>
                <button type="button" class="cd-pop-out" data-pop-child="${child.id}">放到桌面</button>
              </li>`,
              )
              .join('')
          : `<li class="cd-pop-empty">文件夹空啦，拖一个桌面文件进来吧！</li>`;

      this.popoverEl.innerHTML = `
        <div class="cd-pop-head">
          <strong>📁 ${item.title} <span class="cd-pop-count">${item.children.length}</span></strong>
          <button type="button" class="cd-pop-close" aria-label="关闭文件夹">×</button>
        </div>
        <ul class="cd-pop-list">${rows}</ul>
        <div class="cd-pop-foot">支持把桌面文件直接拖入收纳</div>
      `;
    } else {
      const rows =
        item.children.length > 0
          ? item.children
              .map(
                (child) => `
              <li class="cd-pop-row">
                <div class="cd-pop-row-copy">
                  <b>${child.fileType === 'image' ? '🖼️' : '📄'} ${child.title}</b>
                  <small>${child.preview}</small>
                </div>
                <button type="button" class="cd-pop-out" data-pop-child="${child.id}">捡回桌面</button>
              </li>`,
              )
              .join('')
          : `<li class="cd-pop-empty">废纸篓已经干干净净啦 ✨</li>`;

      const actionBtn =
        item.children.length > 0
          ? `<button type="button" class="cd-pop-action is-gold" data-trash-empty="1">🧹 清空废纸篓</button>`
          : `<button type="button" class="cd-pop-action" data-trash-refill="1">放回两张废纸再扫</button>`;

      this.popoverEl.innerHTML = `
        <div class="cd-pop-head">
          <strong>🗑️ ${item.title} <span class="cd-pop-count">${item.children.length}</span></strong>
          <button type="button" class="cd-pop-close" aria-label="关闭废纸篓">×</button>
        </div>
        <ul class="cd-pop-list">${rows}</ul>
        <div class="cd-pop-actions">${actionBtn}</div>
      `;
    }

    this.popoverEl.querySelector<HTMLButtonElement>('.cd-pop-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.state.openItemId = null;
      this.renderItems();
      this.renderPopover();
    });

    this.popoverEl.querySelectorAll<HTMLButtonElement>('[data-pop-child]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onUnlockSound();
        const childId = btn.dataset.popChild!;
        const res = popFileOutOfContainer(this.state, item.id, childId);
        if (res.ok && res.popped) {
          this.renderItems();
          this.renderPopover();
          const pt = this.itemStagePoint(res.popped);
          this.pulseItem(res.popped.id, 'is-bouncing');
          this.callbacks.onReact({
            action: 'pop-out',
            bubble: '掏到桌面啦！',
            clip: 'right',
            stagePoint: pt,
          });
        }
      });
    });

    this.popoverEl.querySelector<HTMLButtonElement>('[data-trash-empty]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUnlockSound();
      this.emptyTrash();
    });

    this.popoverEl.querySelector<HTMLButtonElement>('[data-trash-refill]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUnlockSound();
      const res = refillTrashInState(this.state);
      if (res.refilled) {
        this.renderItems();
        this.renderPopover();
        this.callbacks.onReact({
          action: 'reset',
          bubble: '又装满废纸啦，随时开扫！',
          clip: 'left',
          stagePoint: this.itemStagePoint(item),
        });
      }
    });
  }

  private pulseItem(id: string, cls: string): void {
    const el = this.layerEl.querySelector<HTMLElement>(`[data-desk-id="${id}"]`);
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  private spawnBurst(x: number, y: number, kind: 'folder' | 'trash'): void {
    const symbols = kind === 'trash' ? ['✨', '🧻', '⭐', '💨', '✨'] : ['✨', '💛', '⭐', '🐾'];
    for (let i = 0; i < symbols.length; i++) {
      const p = document.createElement('span');
      p.className = 'cd-burst-chip';
      p.textContent = symbols[i];
      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      const angle = (Math.PI * 2 * i) / symbols.length - Math.PI / 2;
      const dist = 34 + (i % 2) * 18;
      p.style.setProperty('--bx', `${Math.round(Math.cos(angle) * dist)}px`);
      p.style.setProperty('--by', `${Math.round(Math.sin(angle) * dist - 14)}px`);
      this.burstEl.append(p);
      window.setTimeout(() => p.remove(), 680);
    }
  }
}
