import {
  SQUARE_BREED_LABELS,
  SQUARE_MOOD_MAP,
  SQUARE_MOOD_PRESETS,
  generateSquareDisplayName,
  isSquareBreed,
  sanitizeSquareRecipe,
  summarizeSquareAccessories,
  type SquareBreedId,
  type SquareCatCard,
  type SquareRecipe,
} from './catSquareData';
import {
  fetchSquareList,
  getFallbackSquareList,
  loadMyPublishedCat,
  petSquareCat,
  publishCatToSquare,
  unpublishCatFromSquare,
  type PublishedSquareRecord,
} from './catSquareApi';
import { mountSquareCatStage, type SquareCatStageHandle } from './squareCatCanvas';
import { FEATURE_FLAGS } from '../featureFlags';

export interface CompanionSquareHost {
  container: HTMLElement;
  getCurrentBreed: () => string;
  getCurrentRecipe: () => SquareRecipe;
  getMyFriendCode: () => string | null;
  onApplyTryOn: (card: SquareCatCard) => Promise<void>;
  onPassCard: (friendCode: string, displayName: string) => void;
  onOpenExternal: (url: string) => void;
  showToast: (msg: string, isError?: boolean) => void;
}

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const HEART_SVG =
  '<svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor" aria-hidden="true">' +
  '<path d="M8 13.7C7.7 13.7 7.4 13.6 7.2 13.4C4.2 10.9 2 8.9 2 6.2C2 4.1 3.6 2.5 5.6 2.5C6.7 2.5 7.5 3 8 3.8C8.5 3 9.3 2.5 10.4 2.5C12.4 2.5 14 4.1 14 6.2C14 8.9 11.8 10.9 8.8 13.4C8.6 13.6 8.3 13.7 8 13.7Z"/>' +
  '</svg>';

const EXT_SVG =
  '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M6 3h7v7"/><path d="M13 3L6 10"/><path d="M12 10v3H3V4h3"/>' +
  '</svg>';

export class CompanionSquareController {
  private sort: 'popular' | 'latest' = 'popular';
  private breed: 'all' | SquareBreedId = 'all';
  private items: SquareCatCard[] = [];
  private pettedIds = new Set<string>();
  private mountedStages: SquareCatStageHandle[] = [];
  private drawerStage: SquareCatStageHandle | null = null;
  private drawerMode: 'none' | 'publish' | 'manage' = 'none';
  private selectedMoodId = SQUARE_MOOD_PRESETS[0].id;
  private allowFriendCard = false;
  private host: CompanionSquareHost | null = null;
  private renderSeq = 0;

  public unmountStages(): void {
    for (const h of this.mountedStages) {
      try {
        h.destroy();
      } catch {}
    }
    this.mountedStages = [];
    if (this.drawerStage) {
      try {
        this.drawerStage.destroy();
      } catch {}
      this.drawerStage = null;
    }
  }

  public async render(host: CompanionSquareHost): Promise<void> {
    this.host = host;
    const seq = ++this.renderSeq;
    // Immediately render cached/official cats so panel never shows blank
    this.items = getFallbackSquareList({ sort: this.sort, breed: this.breed });
    this.paint();

    const remote = await fetchSquareList({ sort: this.sort, breed: this.breed, timeoutMs: 2200 });
    if (seq !== this.renderSeq) return;
    if (remote.items.length > 0) {
      this.items = remote.items;
      this.paint();
    }
  }

  private paint(): void {
    const host = this.host;
    if (!host) return;
    this.unmountStages();

    const published = loadMyPublishedCat();
    const myCardInList = published ? this.items.find((c) => c.id === published.item.id) : null;
    const myDisplayRecord: PublishedSquareRecord | null = published
      ? {
          ...published,
          item: myCardInList || published.item,
        }
      : null;

    const toolbarHtml = `
      <div class="cp-sq-toolbar">
        <div class="cp-sq-top-row">
          <div class="cp-mini-seg" role="group" aria-label="排序">
            <button type="button" class="cp-mini-seg-btn ${this.sort === 'popular' ? 'active' : ''}" data-sq-sort="popular">人气</button>
            <button type="button" class="cp-mini-seg-btn ${this.sort === 'latest' ? 'active' : ''}" data-sq-sort="latest">最新</button>
          </div>
          ${
            myDisplayRecord
              ? `<button type="button" class="cp-sq-pub-btn is-published" id="btn-sq-manage">已晒出 · 管理</button>`
              : `<button type="button" class="cp-sq-pub-btn" id="btn-sq-publish">晒我的猫</button>`
          }
        </div>
        <div class="cp-sq-filter-row">
          <div class="cp-sq-breed-pills" role="group" aria-label="按花色筛选">
            <button type="button" class="cp-sq-pill ${this.breed === 'all' ? 'active' : ''}" data-sq-breed="all">全部</button>
            <button type="button" class="cp-sq-pill ${this.breed === 'ragdoll' ? 'active' : ''}" data-sq-breed="ragdoll">布偶</button>
            <button type="button" class="cp-sq-pill ${this.breed === 'calico' ? 'active' : ''}" data-sq-breed="calico">三花</button>
            <button type="button" class="cp-sq-pill ${this.breed === 'black' ? 'active' : ''}" data-sq-breed="black">小黑</button>
          </div>
          ${
            FEATURE_FLAGS.squareWebLink
              ? `<button type="button" class="cp-sq-ext-btn" id="btn-sq-open-web" title="在浏览器打开网页版广场" aria-label="在浏览器打开网页版广场">
                   ${EXT_SVG}
                 </button>`
              : ''
          }
        </div>
      </div>
    `;

    const cardsHtml = this.items
      .map((card, idx) => {
        const mood = SQUARE_MOOD_MAP.get(card.moodId) || SQUARE_MOOD_PRESETS[0];
        const breedLabel = SQUARE_BREED_LABELS[card.breed] || '布偶';
        const accSummary = summarizeSquareAccessories(card.recipe);
        const petted = this.pettedIds.has(card.id);
        const canPass = Boolean(card.friendCode);
        return `
          <article class="cp-sq-card" data-sq-card-id="${esc(card.id)}">
            <div class="cp-sq-card-top">
              <div class="cp-sq-stage ${card.breed === 'black' ? 'is-black-cat' : ''}" data-sq-stage-idx="${idx}">
                <canvas class="cp-sq-canvas" width="152" height="152" data-sq-canvas-idx="${idx}"></canvas>
              </div>
              <div class="cp-sq-meta">
                <div class="cp-sq-name-row">
                  <strong class="cp-sq-name">${esc(card.displayName)}</strong>
                  <span class="cp-sq-breed-tag">${esc(breedLabel)}</span>
                </div>
                <div class="cp-sq-mood-row">
                  <span class="cp-sq-mood" style="--mood-bg:${mood.bg};--mood-fg:${mood.fg};--mood-dark-bg:${mood.darkBg};--mood-dark-fg:${mood.darkFg};">${esc(mood.label)}</span>
                  ${FEATURE_FLAGS.squareOfficialBadge && card.isOfficial ? '<span class="cp-sq-official-tag">官方样板</span>' : ''}
                </div>
                <div class="cp-sq-acc">${esc(accSummary)}</div>
                <div class="cp-sq-purr" data-sq-count-id="${esc(card.id)}">
                  <span class="cp-sq-heart-ic">${HEART_SVG}</span>
                  <span class="cp-sq-count-num">${card.petCount}</span> 次云吸
                </div>
              </div>
            </div>
            <div class="cp-sq-actions ${canPass || FEATURE_FLAGS.squareQuietPlaceholder ? '' : 'cols-2'}">
              <button type="button" class="cp-sq-act pet ${petted ? 'is-petted' : ''}" data-sq-pet="${esc(card.id)}">
                ${HEART_SVG}<span>${petted ? '已云吸' : '云吸 +1'}</span>
              </button>
              <button type="button" class="cp-sq-act tryon" data-sq-tryon="${esc(card.id)}">穿同款</button>
              ${
                canPass || FEATURE_FLAGS.squareQuietPlaceholder
                  ? `<button type="button" class="cp-sq-act pass ${canPass ? '' : 'is-disabled'}" data-sq-pass="${esc(card.id)}" ${canPass ? '' : 'disabled'}>
                       ${canPass ? '递名片' : '安静晒猫'}
                     </button>`
                  : ''
              }
            </div>
          </article>
        `;
      })
      .join('');

    const drawerHtml = this.buildDrawerHtml(myDisplayRecord);

    host.container.innerHTML = `
      <div class="cp-sq-wrap" id="cp-sq-wrap">
        ${toolbarHtml}
        <div class="cp-sq-list" id="cp-sq-list">
          ${cardsHtml}
        </div>
        ${drawerHtml}
      </div>
    `;

    // Mount 76x76 1:1 compact 2D cat stages
    const stageHandles = new Map<string, SquareCatStageHandle>();
    host.container.querySelectorAll<HTMLCanvasElement>('[data-sq-canvas-idx]').forEach((canvas) => {
      const idx = Number(canvas.dataset.sqCanvasIdx);
      const card = this.items[idx];
      if (!card) return;
      const handle = mountSquareCatStage(canvas, card, { mode: 'compact', sizeCss: 76 });
      this.mountedStages.push(handle);
      stageHandles.set(card.id, handle);
      const stageBox = canvas.parentElement;
      stageBox?.addEventListener('mouseenter', () => handle.triggerPurrSmile());
      stageBox?.addEventListener('click', () => {
        handle.triggerPurrSmile();
        this.spawnStageHeart(stageBox);
      });
    });

    // Bind toolbar events
    host.container.querySelectorAll<HTMLButtonElement>('[data-sq-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.sqSort === 'latest' ? 'latest' : 'popular';
        if (next === this.sort) return;
        this.sort = next;
        void this.render(host);
      });
    });

    host.container.querySelectorAll<HTMLButtonElement>('[data-sq-breed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.sqBreed || 'all';
        const next = val === 'ragdoll' || val === 'calico' || val === 'black' ? val : 'all';
        if (next === this.breed) return;
        this.breed = next;
        void this.render(host);
      });
    });

    document.getElementById('btn-sq-open-web')?.addEventListener('click', () => {
      host.onOpenExternal('https://momoyu.dianmm.site/square/');
    });

    document.getElementById('btn-sq-publish')?.addEventListener('click', () => {
      this.drawerMode = 'publish';
      this.allowFriendCard = false; // Q2/Q3: always default OFF
      this.paint();
    });

    document.getElementById('btn-sq-manage')?.addEventListener('click', () => {
      this.drawerMode = 'manage';
      this.paint();
    });

    // Bind card actions
    host.container.querySelectorAll<HTMLButtonElement>('[data-sq-pet]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.sqPet || '';
        const card = this.items.find((c) => c.id === id);
        if (!card) return;
        const stage = stageHandles.get(id);
        stage?.triggerPurrSmile();
        const cardEl = btn.closest('.cp-sq-card');
        const stageBox = cardEl?.querySelector<HTMLElement>('.cp-sq-stage');
        if (stageBox) this.spawnStageHeart(stageBox);

        const res = await petSquareCat(id, card.petCount);
        if (res.rateLimited) {
          host.showToast(res.message || '小猫呼噜累啦，稍后再吸');
          return;
        }
        card.petCount = res.petCount;
        this.pettedIds.add(id);
        btn.classList.add('is-petted');
        btn.innerHTML = `${HEART_SVG}<span>已云吸</span>`;
        const numEl = cardEl?.querySelector<HTMLElement>('.cp-sq-count-num');
        if (numEl) {
          numEl.textContent = String(card.petCount);
          numEl.classList.remove('is-pop');
          void numEl.offsetWidth;
          numEl.classList.add('is-pop');
        }
      });
    });

    host.container.querySelectorAll<HTMLButtonElement>('[data-sq-tryon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sqTryon || '';
        const card = this.items.find((c) => c.id === id);
        if (!card) return;
        void host.onApplyTryOn(card);
      });
    });

    host.container.querySelectorAll<HTMLButtonElement>('[data-sq-pass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sqPass || '';
        const card = this.items.find((c) => c.id === id);
        if (!card || !card.friendCode) return;
        host.onPassCard(card.friendCode, card.displayName);
      });
    });

    this.bindDrawerEvents(myDisplayRecord);
  }

  private spawnStageHeart(stageBox: HTMLElement): void {
    const h = document.createElement('span');
    h.className = 'cp-sq-float-heart';
    h.setAttribute('aria-hidden', 'true');
    h.innerHTML = HEART_SVG;
    stageBox.appendChild(h);
    window.setTimeout(() => h.remove(), 920);
  }

  private resolvePublishBreed(): { breed: SquareBreedId; mappedFromOther: boolean } {
    const raw = this.host?.getCurrentBreed() || 'ragdoll';
    if (isSquareBreed(raw)) return { breed: raw, mappedFromOther: false };
    return { breed: 'ragdoll', mappedFromOther: true };
  }

  private buildDrawerHtml(myRecord: PublishedSquareRecord | null): string {
    if (this.drawerMode === 'none') return '';

    if (this.drawerMode === 'manage' && myRecord) {
      const mood = SQUARE_MOOD_MAP.get(myRecord.item.moodId) || SQUARE_MOOD_PRESETS[0];
      return `
        <div class="cp-sq-drawer-mask" id="cp-sq-drawer-mask">
          <div class="cp-sq-drawer" role="dialog" aria-label="管理已晒出的小猫">
            <div class="cp-sq-drawer-head">
              <strong>已晒出 · 我的小猫</strong>
              <button type="button" class="cp-sq-drawer-close" id="btn-sq-drawer-close" aria-label="关闭">×</button>
            </div>
            <div class="cp-sq-drawer-preview">
              <div class="cp-sq-drawer-stage ${myRecord.item.breed === 'black' ? 'is-black-cat' : ''}">
                <canvas id="cp-sq-drawer-canvas" width="144" height="144"></canvas>
              </div>
              <div class="cp-sq-drawer-info">
                <strong>${esc(myRecord.item.displayName)}</strong>
                <span class="cp-sq-mood" style="--mood-bg:${mood.bg};--mood-fg:${mood.fg};--mood-dark-bg:${mood.darkBg};--mood-dark-fg:${mood.darkFg};">${esc(mood.label)}</span>
                <small>累计收获 ${myRecord.item.petCount} 次云吸</small>
                <small>${myRecord.item.friendCode ? '已公开工位搭子串门码' : '仅安静晒猫（未公开串门码）'}</small>
              </div>
            </div>
            <div class="cp-sq-drawer-foot">
              <button type="button" class="cp-btn" id="btn-sq-manage-close">关闭</button>
              <button type="button" class="cp-btn danger" id="btn-sq-unpublish">一键下架</button>
            </div>
          </div>
        </div>
      `;
    }

    const { breed, mappedFromOther } = this.resolvePublishBreed();
    const previewName = generateSquareDisplayName(breed, 428);
    return `
      <div class="cp-sq-drawer-mask" id="cp-sq-drawer-mask">
        <div class="cp-sq-drawer" role="dialog" aria-label="把小猫放到广场晒一晒">
          <div class="cp-sq-drawer-head">
            <strong>晒我的小猫</strong>
            <button type="button" class="cp-sq-drawer-close" id="btn-sq-drawer-close" aria-label="关闭">×</button>
          </div>
          <div class="cp-sq-drawer-preview">
            <div class="cp-sq-drawer-stage ${breed === 'black' ? 'is-black-cat' : ''}">
              <canvas id="cp-sq-drawer-canvas" width="144" height="144"></canvas>
            </div>
            <div class="cp-sq-drawer-info">
              <strong>${esc(previewName)}</strong>
              <small>仅同步猫猫外观配方，不上传本地文字与照片</small>
              ${
                mappedFromOther
                  ? '<small class="cp-sq-warn-note">当前广场首批仅开放布偶 / 三花 / 小黑，已为你切换布偶底毛出镜</small>'
                  : ''
              }
            </div>
          </div>

          <div class="cp-sq-drawer-sec">
            <div class="cp-sq-drawer-label">选一个今日情绪胶囊</div>
            <div class="cp-sq-mood-grid">
              ${SQUARE_MOOD_PRESETS.map(
                (m) => `
                  <button type="button" class="cp-sq-mood-opt ${this.selectedMoodId === m.id ? 'active' : ''}" data-pick-mood="${esc(m.id)}">
                    ${esc(m.label)}
                  </button>`,
              ).join('')}
            </div>
          </div>

          <div class="cp-ctrl-row cp-sq-drawer-toggle">
            <div>
              <div style="font-size:11.5px;font-weight:700;color:var(--cp-ink);">欢迎工位搭子串门</div>
              <div style="font-size:10px;color:var(--cp-ink-3);">默认关闭，开启后才显示递名片按钮</div>
            </div>
            <button type="button" class="cp-switch ${this.allowFriendCard ? 'on' : ''}" id="sw-sq-allow-friend" aria-pressed="${this.allowFriendCard}"></button>
          </div>

          <div class="cp-sq-drawer-foot">
            <button type="button" class="cp-btn" id="btn-sq-cancel-pub">取消</button>
            <button type="button" class="cp-btn primary" id="btn-sq-confirm-pub">放到广场晒一晒</button>
          </div>
        </div>
      </div>
    `;
  }

  private bindDrawerEvents(myRecord: PublishedSquareRecord | null): void {
    const host = this.host;
    if (!host || this.drawerMode === 'none') return;

    const canvas = document.getElementById('cp-sq-drawer-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      if (this.drawerMode === 'manage' && myRecord) {
        this.drawerStage = mountSquareCatStage(canvas, myRecord.item, { mode: 'compact', sizeCss: 72 });
      } else {
        const { breed } = this.resolvePublishBreed();
        const recipe = sanitizeSquareRecipe(host.getCurrentRecipe());
        this.drawerStage = mountSquareCatStage(
          canvas,
          { breed, recipe, displayName: generateSquareDisplayName(breed, 428) },
          { mode: 'compact', sizeCss: 72 },
        );
      }
    }

    const closeDrawer = () => {
      this.drawerMode = 'none';
      this.paint();
    };

    document.getElementById('btn-sq-drawer-close')?.addEventListener('click', closeDrawer);
    document.getElementById('btn-sq-cancel-pub')?.addEventListener('click', closeDrawer);
    document.getElementById('btn-sq-manage-close')?.addEventListener('click', closeDrawer);
    document.getElementById('cp-sq-drawer-mask')?.addEventListener('click', (ev) => {
      if (ev.target === ev.currentTarget) closeDrawer();
    });

    host.container.querySelectorAll<HTMLButtonElement>('[data-pick-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.pickMood || '';
        if (!SQUARE_MOOD_MAP.has(id)) return;
        this.selectedMoodId = id;
        host.container.querySelectorAll<HTMLButtonElement>('[data-pick-mood]').forEach((b) => {
          b.classList.toggle('active', b.dataset.pickMood === id);
        });
      });
    });

    document.getElementById('sw-sq-allow-friend')?.addEventListener('click', (ev) => {
      this.allowFriendCard = !this.allowFriendCard;
      const btn = ev.currentTarget as HTMLButtonElement;
      btn.classList.toggle('on', this.allowFriendCard);
      btn.setAttribute('aria-pressed', String(this.allowFriendCard));
    });

    document.getElementById('btn-sq-confirm-pub')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-sq-confirm-pub') as HTMLButtonElement | null;
      if (btn) btn.disabled = true;
      const { breed } = this.resolvePublishBreed();
      const recipe = sanitizeSquareRecipe(host.getCurrentRecipe());
      const friendCode = this.allowFriendCard ? host.getMyFriendCode() : null;
      const res = await publishCatToSquare({
        breed,
        recipe,
        moodId: this.selectedMoodId,
        friendCode,
      });
      if (!res.ok || !res.record) {
        if (btn) btn.disabled = false;
        host.showToast(res.error || '暂时未能晒出，请稍后再试', true);
        return;
      }
      this.drawerMode = 'none';
      this.sort = 'latest';
      this.items = [res.record.item, ...this.items.filter((c) => c.id !== res.record!.item.id)];
      host.showToast('已放到广场晒一晒，随时可一键下架');
      this.paint();
    });

    document.getElementById('btn-sq-unpublish')?.addEventListener('click', async () => {
      if (!myRecord) return;
      await unpublishCatFromSquare(myRecord);
      this.drawerMode = 'none';
      this.items = this.items.filter((c) => c.id !== myRecord.item.id);
      host.showToast('已从广场撤回，小猫回到私密工位');
      this.paint();
    });
  }
}
