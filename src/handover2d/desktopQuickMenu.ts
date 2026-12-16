import type { CatSkinConfig } from '../catSkins';
import { renderLiveCatPortraitDataUrl } from '../social/liveCatAvatar';

export interface QuickMenuCatItem {
  id: string;
  name: string;
  furColor: string;
  eyeColor: string;
  secondaryColor?: string;
  isDark: boolean;
  builtin: boolean;
}

export interface DesktopQuickMenuOpenOptions {
  clientX: number;
  clientY: number;
  activeCatId: string;
  cats: readonly QuickMenuCatItem[];
  soundEnabled: boolean;
  initialExpanded?: boolean;
  onSelectCat: (catId: string) => void;
  onReplayHandover: () => void;
  onToggleSound: () => boolean;
  onOpenCompanion: () => void;
  onOpenStateChange?: (open: boolean) => void;
}

export interface DesktopQuickMenuController {
  open: (opts: DesktopQuickMenuOpenOptions) => void;
  close: () => void;
  isOpen: () => boolean;
  setExpanded: (expanded: boolean) => void;
  getElement: () => HTMLDivElement | null;
  destroy: () => void;
}

const OFFICIAL_PINNED_ORDER = ['black', 'ragdoll', 'calico'] as const;

export function sortQuickMenuCats(cats: readonly QuickMenuCatItem[]): QuickMenuCatItem[] {
  const rank = (c: QuickMenuCatItem): number => {
    const pinnedIdx = (OFFICIAL_PINNED_ORDER as readonly string[]).indexOf(c.id);
    if (pinnedIdx >= 0) return pinnedIdx;
    if (c.builtin) return 10;
    return 20;
  };
  return [...cats].sort((a, b) => rank(a) - rank(b));
}

export function buildQuickMenuCatsFromSkins(skins: readonly CatSkinConfig[]): QuickMenuCatItem[] {
  const mapped: QuickMenuCatItem[] = skins.map((s) => {
    const fur = s.furColor || (s.id === 'ragdoll' ? '#FBF9F3' : s.id === 'calico' ? '#F4A259' : '#141314');
    const isDark =
      s.id === 'black' ||
      s.id === 'tuxedo' ||
      fur.toLowerCase() === '#141314' ||
      fur.toLowerCase() === '#1a1a1d';
    const eye =
      s.eyeColorTop ||
      (s.id === 'black' ? '#D4F044' : s.id === 'ragdoll' ? '#6BB6FF' : '#9EDB4B');
    return {
      id: s.id,
      name: s.name || s.id,
      furColor: fur,
      eyeColor: eye,
      secondaryColor: s.calicoPatchColor || s.maskColor || undefined,
      isDark,
      builtin: s.builtin !== false,
    };
  });
  return sortQuickMenuCats(mapped);
}

// 100% custom 14x14px linear SVG icons (ZERO system Emoji)
const ICON_PAW = `<svg class="dqm-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="4.5" cy="6" r="1.4"/><circle cx="8" cy="4.4" r="1.4"/><circle cx="11.5" cy="6" r="1.4"/><path d="M4.6 11.4c0-1.9 1.5-3.2 3.4-3.2s3.4 1.3 3.4 3.2c0 1.2-1 2.1-2.2 2.1H6.8c-1.2 0-2.2-.9-2.2-2.1Z"/></svg>`;
const ICON_REPLAY = `<svg class="dqm-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5a5 5 0 1 1 1.4 3.8"/><path d="M3 4.2v3.3h3.3"/></svg>`;
const ICON_SOUND_ON = `<svg class="dqm-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2h2.7l3.3-2.7v9l-3.3-2.7H2.5V6.2Z"/><path d="M11 5.8a3.2 3.2 0 0 1 0 4.4"/><path d="M12.9 4a5.6 5.6 0 0 1 0 8"/></svg>`;
const ICON_SOUND_OFF = `<svg class="dqm-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2h2.7l3.3-2.7v9l-3.3-2.7H2.5V6.2Z"/><path d="M11 6l3 4M14 6l-3 4"/></svg>`;
const ICON_PANEL = `<svg class="dqm-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="2.6" width="11.6" height="10.8" rx="2.4"/><path d="M9.6 2.6v10.8"/></svg>`;
const ICON_CHEVRON = `<svg class="dqm-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 2.6 7.8 6 4.2 9.4"/></svg>`;

const portraitCache = new Map<string, string>();

function getCachedLiveCatPortraitUrl(catId: string): string | null {
  if (portraitCache.has(catId)) return portraitCache.get(catId) ?? null;
  try {
    if (typeof document === 'undefined') return null;
    const url = renderLiveCatPortraitDataUrl(catId, { sizePx: 48, framing: 'head' });
    if (url && url.startsWith('data:image/')) {
      portraitCache.set(catId, url);
      return url;
    }
  } catch {
    // fallback to distinctive breed SVG below
  }
  return null;
}

function renderMiniCatAvatarHtml(cat: QuickMenuCatItem): string {
  const portraitUrl = getCachedLiveCatPortraitUrl(cat.id);
  if (portraitUrl) {
    return `<img class="dqm-cat-avatar${cat.isDark ? ' is-dark-cat' : ''}" src="${portraitUrl}" width="18" height="18" alt="" draggable="false" />`;
  }
  // High-distinction breed SVG fallback (Ragdoll mask, Calico tricolor, Tuxedo split)
  let pattern = '';
  if (cat.id === 'ragdoll') {
    pattern = `<ellipse cx="8" cy="7.5" rx="5.2" ry="3.8" fill="#9A897D"/><path d="M5.5 12.2 8 8.2 10.5 12.2Z" fill="#FBF9F3"/>`;
  } else if (cat.id === 'calico') {
    pattern = `<path d="M8 2a6 6 0 0 0-6 6c0 1.4.5 2.7 1.3 3.7L8 8V2Z" fill="#F29C50"/><path d="M8 2a6 6 0 0 1 6 6c0 1.4-.5 2.7-1.3 3.7L8 8V2Z" fill="#2D2624"/>`;
  } else if (cat.id === 'tuxedo') {
    pattern = `<path d="M4.2 10.8a6 6 0 0 0 7.6 0L8 8.2Z" fill="#FFFDF8"/>`;
  } else if (cat.secondaryColor) {
    pattern = `<path d="M8 2a6 6 0 0 1 6 6 6 6 0 0 1-6 6V2Z" fill="${cat.secondaryColor}"/>`;
  }
  return `<svg class="dqm-cat-avatar${cat.isDark ? ' is-dark-cat' : ''}" width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="${cat.furColor}" stroke="#242537" stroke-width="1.2"/>${pattern}<path d="M4.2 5.2 3.8 2.4 6.2 4.1M11.8 5.2 12.2 2.4 9.8 4.1" fill="${cat.furColor}" stroke="#242537" stroke-width="1.1" stroke-linejoin="round"/><circle cx="5.9" cy="8.2" r="1.25" fill="${cat.eyeColor}"/><circle cx="10.1" cy="8.2" r="1.25" fill="${cat.eyeColor}"/></svg>`;
}

export function clampQuickMenuPosition(
  rawClientX: number,
  rawClientY: number,
  menuWidth: number,
  menuHeight: number,
  viewportW: number,
  viewportH: number,
  pad = 6,
): { x: number; y: number } {
  const maxX = Math.max(pad, viewportW - menuWidth - pad);
  const maxY = Math.max(pad, viewportH - menuHeight - pad);
  const x = Math.max(pad, Math.min(rawClientX, maxX));
  const y = Math.max(pad, Math.min(rawClientY, maxY));
  return { x: Math.round(x), y: Math.round(y) };
}

export function createDesktopQuickMenu(): DesktopQuickMenuController {
  let menuEl: HTMLDivElement | null = null;
  let currentOpts: DesktopQuickMenuOpenOptions | null = null;
  let expanded = false;
  let anchorX = 12;
  let anchorY = 12;
  let openState = false;

  const reposition = (): void => {
    if (!menuEl) return;
    const rect = menuEl.getBoundingClientRect();
    const vw = window.innerWidth || 252;
    const vh = window.innerHeight || 264;
    const { x, y } = clampQuickMenuPosition(
      anchorX,
      anchorY,
      rect.width || 196,
      rect.height || 139,
      vw,
      vh,
      6,
    );
    menuEl.style.left = `${x}px`;
    menuEl.style.top = `${y}px`;
  };

  const close = (): void => {
    if (!openState) return;
    openState = false;
    const prevOpts = currentOpts;
    currentOpts = null;
    if (menuEl) {
      menuEl.classList.add('hidden');
      menuEl.setAttribute('aria-hidden', 'true');
    }
    prevOpts?.onOpenStateChange?.(false);
  };

  const onWindowPointerDown = (ev: MouseEvent) => {
    if (!openState || !menuEl) return;
    if (menuEl.contains(ev.target as Node)) return;
    close();
  };

  const onWindowKeyDown = (ev: KeyboardEvent) => {
    if (!openState) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
    }
  };

  const onWindowBlur = () => {
    if (openState) close();
  };

  const onWindowResize = () => {
    if (openState) reposition();
  };

  const ensureDom = (): HTMLDivElement => {
    if (menuEl) return menuEl;
    menuEl = document.createElement('div');
    menuEl.id = 'momoyu-desktop-quick-menu';
    menuEl.className = 'desktop-quick-menu hidden';
    menuEl.setAttribute('role', 'menu');
    menuEl.setAttribute('aria-hidden', 'true');
    menuEl.addEventListener('mousedown', (ev) => ev.stopPropagation());
    menuEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    menuEl.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    document.body.appendChild(menuEl);

    window.addEventListener('mousedown', onWindowPointerDown, true);
    window.addEventListener('keydown', onWindowKeyDown, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onWindowResize);
    return menuEl;
  };

  const renderMenu = (): void => {
    const el = ensureDom();
    const opts = currentOpts;
    if (!opts) return;

    const soundOn = opts.soundEnabled;
    const cats = sortQuickMenuCats(opts.cats);

    el.innerHTML = '';

    // Item 1: 换猫对峙 (Accordion Trigger)
    const switchRow = document.createElement('button');
    switchRow.type = 'button';
    switchRow.className = `dqm-row dqm-accordion-btn${expanded ? ' is-expanded' : ''}`;
    switchRow.dataset.action = 'toggle-cat-grid';
    switchRow.setAttribute('role', 'menuitem');
    switchRow.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    switchRow.innerHTML = `<span class="dqm-row-left">${ICON_PAW}<span class="dqm-label">换猫对峙</span></span>${ICON_CHEVRON}`;
    switchRow.addEventListener('click', (ev) => {
      ev.stopPropagation();
      setExpanded(!expanded);
    });
    el.appendChild(switchRow);

    // Inline Accordion Drawer: recessed container + 2-col grid + bottom scroll fade
    const drawerWrap = document.createElement('div');
    drawerWrap.className = `cat-quick-grid-wrap${expanded ? '' : ' hidden'}`;

    const drawer = document.createElement('div');
    drawer.className = 'cat-quick-grid';
    drawer.setAttribute('role', 'group');
    drawer.setAttribute('aria-label', '选择要切换的猫');
    for (const cat of cats) {
      const pill = document.createElement('button');
      pill.type = 'button';
      const isCurrent = cat.id === opts.activeCatId;
      pill.className = `dqm-cat-pill${isCurrent ? ' is-active' : ''}`;
      pill.dataset.catId = cat.id;
      pill.title = cat.name;
      pill.innerHTML = `${renderMiniCatAvatarHtml(cat)}<span class="dqm-cat-name"></span>${isCurrent ? '<span class="dqm-active-dot" aria-hidden="true"></span>' : ''}`;
      const nameSpan = pill.querySelector('.dqm-cat-name');
      if (nameSpan) nameSpan.textContent = cat.name;
      pill.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (isCurrent) {
          close();
          return;
        }
        const cb = opts.onSelectCat;
        close();
        cb(cat.id);
      });
      drawer.appendChild(pill);
    }
    const fadeMask = document.createElement('div');
    fadeMask.className = 'cat-quick-grid-fade';
    fadeMask.setAttribute('aria-hidden', 'true');
    drawerWrap.append(drawer, fadeMask);
    el.appendChild(drawerWrap);

    // Item 2: 重演换班动画
    const replayRow = document.createElement('button');
    replayRow.type = 'button';
    replayRow.className = 'dqm-row';
    replayRow.dataset.action = 'replay-handover';
    replayRow.setAttribute('role', 'menuitem');
    replayRow.innerHTML = `<span class="dqm-row-left">${ICON_REPLAY}<span class="dqm-label">重演换班动画</span></span>`;
    replayRow.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const cb = opts.onReplayHandover;
      close();
      cb();
    });
    el.appendChild(replayRow);

    // Item 3: 对峙配音 (in-place toggle without closing menu)
    const soundRow = document.createElement('button');
    soundRow.type = 'button';
    soundRow.className = 'dqm-row';
    soundRow.dataset.action = 'toggle-sound';
    soundRow.setAttribute('role', 'menuitemcheckbox');
    soundRow.setAttribute('aria-checked', soundOn ? 'true' : 'false');
    soundRow.innerHTML = `<span class="dqm-row-left">${soundOn ? ICON_SOUND_ON : ICON_SOUND_OFF}<span class="dqm-label">对峙配音</span></span><span class="dqm-pill${soundOn ? ' is-on' : ' is-off'}">${soundOn ? '开' : '关'}</span>`;
    soundRow.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const nextState = opts.onToggleSound();
      if (currentOpts) {
        currentOpts = { ...currentOpts, soundEnabled: nextState };
        renderMenu();
        reposition();
      }
    });
    el.appendChild(soundRow);

    // Divider
    const divider = document.createElement('div');
    divider.className = 'dqm-divider';
    divider.setAttribute('role', 'separator');
    el.appendChild(divider);

    // Item 4: 打开伴侣面板
    const panelRow = document.createElement('button');
    panelRow.type = 'button';
    panelRow.className = 'dqm-row';
    panelRow.dataset.action = 'open-companion';
    panelRow.setAttribute('role', 'menuitem');
    panelRow.innerHTML = `<span class="dqm-row-left">${ICON_PANEL}<span class="dqm-label">打开伴侣面板</span></span>`;
    panelRow.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const cb = opts.onOpenCompanion;
      close();
      cb();
    });
    el.appendChild(panelRow);
  };

  const setExpanded = (nextExpanded: boolean): void => {
    expanded = Boolean(nextExpanded);
    if (!openState || !menuEl) return;
    const btn = menuEl.querySelector<HTMLButtonElement>('.dqm-accordion-btn');
    const drawerWrap = menuEl.querySelector<HTMLDivElement>('.cat-quick-grid-wrap');
    if (btn) {
      btn.classList.toggle('is-expanded', expanded);
      btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
    if (drawerWrap) {
      drawerWrap.classList.toggle('hidden', !expanded);
    }
    // Re-clamp immediately after accordion expand/collapse!
    reposition();
  };

  const open = (opts: DesktopQuickMenuOpenOptions): void => {
    currentOpts = opts;
    anchorX = opts.clientX;
    anchorY = opts.clientY;
    expanded = Boolean(opts.initialExpanded);
    const el = ensureDom();
    renderMenu();
    el.classList.remove('hidden');
    el.setAttribute('aria-hidden', 'false');
    reposition();
    if (!openState) {
      openState = true;
      opts.onOpenStateChange?.(true);
    }
  };

  const destroy = (): void => {
    close();
    window.removeEventListener('mousedown', onWindowPointerDown, true);
    window.removeEventListener('keydown', onWindowKeyDown, true);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('resize', onWindowResize);
    if (menuEl) {
      menuEl.remove();
      menuEl = null;
    }
  };

  return {
    open,
    close,
    isOpen: () => openState,
    setExpanded,
    getElement: () => menuEl,
    destroy,
  };
}
