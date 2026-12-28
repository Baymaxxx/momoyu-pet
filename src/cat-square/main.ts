import './style.css';
import { initWebAnalytics } from '../analytics/webAnalytics';
import {
  SQUARE_BREED_LABELS,
  SQUARE_MOOD_MAP,
  SQUARE_MOOD_PRESETS,
  encodeRecipeQueryParam,
  summarizeSquareAccessories,
  type SquareBreedId,
  type SquareCatCard,
} from '../social/catSquareData';
import {
  fetchSquareList,
  getFallbackSquareList,
  petSquareCat,
} from '../social/catSquareApi';
import { mountSquareCatStage, type SquareCatStageHandle } from '../social/squareCatCanvas';

const HEART_SVG =
  '<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">' +
  '<path d="M8 13.7C7.7 13.7 7.4 13.6 7.2 13.4C4.2 10.9 2 8.9 2 6.2C2 4.1 3.6 2.5 5.6 2.5C6.7 2.5 7.5 3 8 3.8C8.5 3 9.3 2.5 10.4 2.5C12.4 2.5 14 4.1 14 6.2C14 8.9 11.8 10.9 8.8 13.4C8.6 13.6 8.3 13.7 8 13.7Z"/>' +
  '</svg>';

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Prevent accidental double-tap zoom on mobile while keeping smooth single-finger scroll
let lastTouchEndAt = 0;
document.addEventListener(
  'touchend',
  (ev) => {
    const now = Date.now();
    if (now - lastTouchEndAt <= 320) {
      ev.preventDefault();
    }
    lastTouchEndAt = now;
  },
  { passive: false },
);

const gridEl = document.getElementById('sq-grid') as HTMLElement;
const toastEl = document.getElementById('sq-toast') as HTMLElement;
const modalMask = document.getElementById('sq-modal-mask') as HTMLElement;
const breedGroup = document.getElementById('sq-breed-group') as HTMLElement;
const sortGroup = document.getElementById('sq-sort-group') as HTMLElement;

let activeBreed: 'all' | SquareBreedId = 'all';
let activeSort: 'popular' | 'latest' = 'popular';
let currentItems: SquareCatCard[] = [];
const pettedIds = new Set<string>();
let mountedStages: SquareCatStageHandle[] = [];
let modalStage: SquareCatStageHandle | null = null;
let toastTimer: number | null = null;
let renderSeq = 0;

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

function unmountAllStages(): void {
  for (const s of mountedStages) {
    try {
      s.destroy();
    } catch {}
  }
  mountedStages = [];
}

function spawnStageHeart(stageBox: HTMLElement): void {
  const heart = document.createElement('span');
  heart.className = 'sq-float-heart';
  heart.setAttribute('aria-hidden', 'true');
  heart.innerHTML = HEART_SVG;
  stageBox.appendChild(heart);
  window.setTimeout(() => heart.remove(), 950);
}

function updateAllBreedCount(totalAll: number): void {
  const allBtn = breedGroup.querySelector<HTMLButtonElement>('[data-breed="all"]');
  if (allBtn) {
    allBtn.textContent = `全部 (${totalAll})`;
  }
}

function closeModal(): void {
  if (modalStage) {
    try {
      modalStage.destroy();
    } catch {}
    modalStage = null;
  }
  modalMask.classList.add('hidden');
  modalMask.innerHTML = '';
}

function openTryOnModal(card: SquareCatCard): void {
  closeModal();
  const encoded = encodeRecipeQueryParam(card.recipe);
  const adoptHref = `../?breed=${encodeURIComponent(card.breed)}${encoded ? `&recipe=${encodeURIComponent(encoded)}` : ''}`;
  const accSummary = summarizeSquareAccessories(card.recipe);
  const mood = SQUARE_MOOD_MAP.get(card.moodId) || SQUARE_MOOD_PRESETS[0];

  modalMask.innerHTML = `
    <div class="sq-modal">
      <div class="sq-modal-head">
        <strong>领养这只同款小猫</strong>
        <button type="button" class="sq-modal-close" id="btn-sq-modal-close" aria-label="关闭">×</button>
      </div>
      <div class="sq-modal-body">
        <div class="sq-modal-stage">
          <canvas id="sq-modal-canvas" width="224" height="224"></canvas>
        </div>
        <div class="sq-modal-meta">
          <div class="sq-modal-name">${esc(card.displayName)}</div>
          <span class="sq-mood-pill" style="--m-bg:${mood.bg};--m-fg:${mood.fg};">${esc(mood.label)}</span>
          <p class="sq-modal-desc">${esc(accSummary)} · 可在首页试玩并免费下载桌面版</p>
        </div>
      </div>
      <div class="sq-modal-acts">
        <button type="button" class="sq-act-btn" id="btn-sq-copy-link">复制同款链接</button>
        <a class="sq-act-btn is-gold" href="${adoptHref}">去首页领养同款</a>
      </div>
    </div>
  `;
  modalMask.classList.remove('hidden');

  const canvas = document.getElementById('sq-modal-canvas') as HTMLCanvasElement | null;
  if (canvas) {
    modalStage = mountSquareCatStage(canvas, card, { mode: 'animated', sizeCss: 112 });
  }
  document.getElementById('btn-sq-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('btn-sq-copy-link')?.addEventListener('click', async () => {
    const shareUrl = `${window.location.origin}/?breed=${encodeURIComponent(card.breed)}${encoded ? `&recipe=${encodeURIComponent(encoded)}` : ''}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('同款链接已复制，发给好友也能一键试玩！');
    } catch {
      showToast('复制失败，可直接点右侧按钮去首页领养');
    }
  });
}

function openFriendCardModal(card: SquareCatCard): void {
  if (!card.friendCode) return;
  closeModal();
  modalMask.innerHTML = `
    <div class="sq-modal">
      <div class="sq-modal-head">
        <strong>递张名片加个工位搭子</strong>
        <button type="button" class="sq-modal-close" id="btn-sq-modal-close" aria-label="关闭">×</button>
      </div>
      <div class="sq-modal-cardcode">
        <span class="sq-code-label">${esc(card.displayName)} 的串门码</span>
        <strong class="sq-code-val">${esc(card.friendCode)}</strong>
        <p class="sq-modal-desc">打开电脑桌面版摸摸鱼 → 搭子 → 添加搭子，粘贴即可互加串门。</p>
      </div>
      <div class="sq-modal-acts">
        <button type="button" class="sq-act-btn is-gold" id="btn-sq-copy-code">复制串门码</button>
        <a class="sq-act-btn" href="../">下载桌面版摸摸鱼</a>
      </div>
    </div>
  `;
  modalMask.classList.remove('hidden');
  document.getElementById('btn-sq-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('btn-sq-copy-code')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(card.friendCode || '');
      showToast('串门码已复制，打开桌面版粘贴即可互加！');
    } catch {
      showToast(`请手动复制串门码：${card.friendCode}`);
    }
  });
}

modalMask.addEventListener('click', (ev) => {
  if (ev.target === modalMask) closeModal();
});

function renderCards(): void {
  unmountAllStages();
  gridEl.innerHTML = currentItems
    .map((card, idx) => {
      const mood = SQUARE_MOOD_MAP.get(card.moodId) || SQUARE_MOOD_PRESETS[0];
      const breedLabel = SQUARE_BREED_LABELS[card.breed] || '布偶';
      const accSummary = summarizeSquareAccessories(card.recipe);
      const petted = pettedIds.has(card.id);
      const canPass = Boolean(card.friendCode);
      return `
        <article class="sq-card" data-card-id="${esc(card.id)}">
          <div class="sq-card-top">
            <div class="sq-stage" data-stage-idx="${idx}" title="轻戳小猫听呼噜">
              <canvas class="sq-stage-canvas" width="224" height="224" data-canvas-idx="${idx}"></canvas>
            </div>
            <div class="sq-info">
              <div class="sq-name-row">
                <h2 class="sq-name">${esc(card.displayName)}</h2>
                <span class="sq-breed-tag">${esc(breedLabel)}</span>
              </div>
              <div class="sq-mood-row">
                <span class="sq-mood-pill" style="--m-bg:${mood.bg};--m-fg:${mood.fg};">${esc(mood.label)}</span>
                ${card.isOfficial ? '<span class="sq-official-tag">官方样板</span>' : ''}
              </div>
              <div class="sq-acc-line">${esc(accSummary)}</div>
              <div class="sq-purr-line">
                <span class="sq-purr-heart">${HEART_SVG}</span>
                <span class="sq-purr-num" data-count-id="${esc(card.id)}">${card.petCount}</span> 次云吸
              </div>
            </div>
          </div>
          <div class="sq-card-acts">
            <button type="button" class="sq-act-btn sq-act-pet ${petted ? 'is-petted' : ''}" data-pet-id="${esc(card.id)}">
              ${HEART_SVG}<span>${petted ? '已云吸' : '云吸 +1'}</span>
            </button>
            <button type="button" class="sq-act-btn is-gold" data-tryon-id="${esc(card.id)}">穿同款</button>
            <button type="button" class="sq-act-btn ${canPass ? '' : 'is-disabled'}" data-pass-id="${esc(card.id)}" ${canPass ? '' : 'disabled'}>
              ${canPass ? '递名片' : '仅安静晒猫'}
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  const handleMap = new Map<string, SquareCatStageHandle>();
  gridEl.querySelectorAll<HTMLCanvasElement>('[data-canvas-idx]').forEach((canvas) => {
    const idx = Number(canvas.dataset.canvasIdx);
    const card = currentItems[idx];
    if (!card) return;
    const handle = mountSquareCatStage(canvas, card, { mode: 'animated', sizeCss: 112 });
    mountedStages.push(handle);
    handleMap.set(card.id, handle);
    const box = canvas.parentElement;
    box?.addEventListener('click', () => {
      handle.triggerPurrSmile();
      spawnStageHeart(box);
    });
  });

  gridEl.querySelectorAll<HTMLButtonElement>('[data-pet-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.petId || '';
      const card = currentItems.find((c) => c.id === id);
      if (!card) return;
      handleMap.get(id)?.triggerPurrSmile();
      const cardEl = btn.closest('.sq-card');
      const stageBox = cardEl?.querySelector<HTMLElement>('.sq-stage');
      if (stageBox) spawnStageHeart(stageBox);

      const res = await petSquareCat(id, card.petCount);
      if (res.rateLimited) {
        showToast(res.message || '小猫呼噜累啦，稍后再吸');
        return;
      }
      card.petCount = res.petCount;
      pettedIds.add(id);
      btn.classList.add('is-petted');
      btn.innerHTML = `${HEART_SVG}<span>已云吸</span>`;
      const numEl = cardEl?.querySelector<HTMLElement>('.sq-purr-num');
      if (numEl) {
        numEl.textContent = String(card.petCount);
        numEl.classList.remove('is-pop');
        void numEl.offsetWidth;
        numEl.classList.add('is-pop');
      }
    });
  });

  gridEl.querySelectorAll<HTMLButtonElement>('[data-tryon-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.tryonId || '';
      const card = currentItems.find((c) => c.id === id);
      if (card) openTryOnModal(card);
    });
  });

  gridEl.querySelectorAll<HTMLButtonElement>('[data-pass-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.passId || '';
      const card = currentItems.find((c) => c.id === id);
      if (card && card.friendCode) openFriendCardModal(card);
    });
  });
}

async function loadAndRender(): Promise<void> {
  const seq = ++renderSeq;
  currentItems = getFallbackSquareList({ sort: activeSort, breed: activeBreed });
  if (activeBreed === 'all') updateAllBreedCount(currentItems.length);
  renderCards();

  const res = await fetchSquareList({ sort: activeSort, breed: activeBreed, timeoutMs: 2200 });
  if (seq !== renderSeq) return;
  if (res.items.length > 0) {
    currentItems = res.items;
    if (activeBreed === 'all') updateAllBreedCount(currentItems.length);
    renderCards();
  }
}

breedGroup.querySelectorAll<HTMLButtonElement>('[data-breed]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const val = btn.dataset.breed || 'all';
    const next = val === 'ragdoll' || val === 'calico' || val === 'black' ? val : 'all';
    if (next === activeBreed) return;
    activeBreed = next;
    breedGroup.querySelectorAll<HTMLButtonElement>('[data-breed]').forEach((b) => {
      b.classList.toggle('active', b.dataset.breed === activeBreed);
    });
    initWebAnalytics({ pagePath: '/square/' });
void loadAndRender();
  });
});

sortGroup.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.dataset.sort === 'latest' ? 'latest' : 'popular';
    if (next === activeSort) return;
    activeSort = next;
    sortGroup.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach((b) => {
      b.classList.toggle('active', b.dataset.sort === activeSort);
    });
    initWebAnalytics({ pagePath: '/square/' });
void loadAndRender();
  });
});

initWebAnalytics({ pagePath: '/square/' });
void loadAndRender();
