import type { CatSkinConfig } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';
import type { GroupMember, GroupSummary } from './groupChatApi';
import { normalizeLiveLoadout, renderLiveCatPortraitDataUrl, resolveLiveCatSkin } from './liveCatAvatar';

export interface GroupCollageSlot {
  cx: number;
  cy: number;
  r: number;
}

export type GroupAvatarThemeMode = 'light' | 'dark' | 'seaside';

/**
 * Picks up to 3 members for the group collage in deterministic order:
 * owner first, then earliest joined members, avoiding jarring shuffles.
 */
export function pickGroupCollageMembers(
  members: readonly GroupMember[],
  ownerPetId?: string,
): GroupMember[] {
  if (!Array.isArray(members) || members.length === 0) return [];
  const sorted = [...members].sort((a, b) => {
    const aOwner = a.role === 'owner' || (ownerPetId && a.petId === ownerPetId) ? 0 : 1;
    const bOwner = b.role === 'owner' || (ownerPetId && b.petId === ownerPetId) ? 0 : 1;
    if (aOwner !== bOwner) return aOwner - bOwner;
    const ja = Number(a.joinedAt || 0);
    const jb = Number(b.joinedAt || 0);
    if (ja !== jb) return ja - jb;
    return a.petId.localeCompare(b.petId);
  });
  return sorted.slice(0, 3);
}

/**
 * Exact 1/2/3 cat collage geometry based on the 42×42 design coordinate system.
 */
export function getGroupCollageSlots(count: number, sizeCss = 42): GroupCollageSlot[] {
  const s = sizeCss / 42;
  if (count <= 1) {
    return [{ cx: 21 * s, cy: 21 * s, r: 17 * s }];
  }
  if (count === 2) {
    return [
      { cx: 14.5 * s, cy: 14.5 * s, r: 11.5 * s },
      { cx: 27.5 * s, cy: 27.5 * s, r: 11.5 * s },
    ];
  }
  return [
    { cx: 21 * s, cy: 13 * s, r: 10.5 * s },
    { cx: 12.5 * s, cy: 28 * s, r: 10.5 * s },
    { cx: 29.5 * s, cy: 28 * s, r: 10.5 * s },
  ];
}

export function isDarkCoatMember(member: Pick<GroupMember, 'breed' | 'skin'>): boolean {
  const breed = (member.breed || '').trim().toLowerCase();
  if (breed === 'black' || breed === 'tuxedo') return true;
  const fur = member.skin?.furColor;
  if (typeof fur === 'string' && /^#[0-9a-f]{6}$/i.test(fur.trim())) {
    const hex = fur.trim().slice(1);
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum < 72;
  }
  return false;
}

export function detectGroupAvatarThemeMode(): GroupAvatarThemeMode {
  if (typeof document === 'undefined') return 'light';
  const root = document.documentElement;
  const theme = (root.dataset.momoyuTheme || 'light').trim().toLowerCase();
  if (theme === 'seaside') return 'seaside';
  if (root.dataset.momoyuDark === '1' || theme === 'dark' || theme === 'midnight' || theme === 'forest') {
    return 'dark';
  }
  return 'light';
}

export function buildGroupAvatarCacheKey(
  members: readonly GroupMember[],
  themeMode: GroupAvatarThemeMode,
  sizeCss = 42,
): string {
  const parts = members.slice(0, 3).map((m) => {
    const acc = m.accessories || {};
    const skinSig = m.skin
      ? `${m.skin.id || ''}:${m.skin.furColor || ''}:${m.skin.faceShape || ''}:${m.skin.rightEyeColorTop || ''}`
      : '';
    const accSig = `${acc.headTop || ''}|${acc.face || ''}|${acc.neck || ''}|${acc.headset ? '1' : '0'}`;
    return `${m.petId}@${m.breed || 'ragdoll'}#${skinSig}#${accSig}`;
  });
  return `${themeMode}:${sizeCss}:${parts.join(',')}`;
}

const LOADED_PORTRAIT_IMG_CACHE = new Map<string, HTMLImageElement>();
const MAX_IMG_CACHE = 72;

function loadPortraitImage(dataUrl: string): Promise<HTMLImageElement | null> {
  if (!dataUrl) return Promise.resolve(null);
  const cached = LOADED_PORTRAIT_IMG_CACHE.get(dataUrl);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (LOADED_PORTRAIT_IMG_CACHE.size >= MAX_IMG_CACHE) {
        const first = LOADED_PORTRAIT_IMG_CACHE.keys().next().value;
        if (first) LOADED_PORTRAIT_IMG_CACHE.delete(first);
      }
      LOADED_PORTRAIT_IMG_CACHE.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function resolveMemberSkinOverride(
  member: GroupMember,
  customSkins?: readonly CatSkinConfig[] | null,
): CatSkinConfig {
  const base = resolveLiveCatSkin(member.breed, customSkins);
  if (member.skin && typeof member.skin === 'object') {
    return { ...base, ...member.skin };
  }
  return base;
}

function readCssColorVar(varName: string, fallback: string): string {
  if (typeof document === 'undefined' || typeof window === 'undefined') return fallback;
  try {
    const val = window.getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    return val || fallback;
  } catch {
    return fallback;
  }
}

/**
 * Renders a crisp DPR-aware 1/2/3 live-cat collage onto a single canvas with zero active rAF loops.
 */
export async function renderGroupCollageCanvas(
  canvas: HTMLCanvasElement,
  members: readonly GroupMember[],
  opts: {
    ownerPetId?: string;
    sizeCss?: number;
    customSkins?: readonly CatSkinConfig[] | null;
    myPetId?: string;
    myLoadout?: Partial<AccessoryLoadout> | null;
  } = {},
): Promise<void> {
  const sizeCss = Math.max(28, Math.round(opts.sizeCss || 42));
  const themeMode = detectGroupAvatarThemeMode();
  const picked = pickGroupCollageMembers(members, opts.ownerPetId);
  const effectiveMembers: GroupMember[] = picked.length > 0
    ? picked
    : [
        {
          petId: 'fallback',
          name: '奶盖',
          breed: 'ragdoll',
          skin: null,
          accessories: {},
          role: 'owner',
          online: true,
          joinedAt: 0,
        },
      ];

  const resolvedMembers = effectiveMembers.map((m) => {
    if (opts.myPetId && m.petId === opts.myPetId && opts.myLoadout) {
      return { ...m, accessories: { ...m.accessories, ...opts.myLoadout } };
    }
    return m;
  });

  const cacheKey = buildGroupAvatarCacheKey(resolvedMembers, themeMode, sizeCss);
  if (canvas.dataset.collageKey === cacheKey && canvas.dataset.collageReady === '1') {
    return;
  }
  canvas.dataset.collageKey = cacheKey;

  const dpr = Math.max(2, typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2);
  const phys = Math.round(sizeCss * dpr);
  if (canvas.width !== phys || canvas.height !== phys) {
    canvas.width = phys;
    canvas.height = phys;
  }
  canvas.style.width = `${sizeCss}px`;
  canvas.style.height = `${sizeCss}px`;

  // Generate synchronous Track 0 transparent PNG data URLs for each cat
  const dataUrls = resolvedMembers.map((m) => {
    const skin = resolveMemberSkinOverride(m, opts.customSkins);
    const loadout = normalizeLiveLoadout(m.accessories);
    return renderLiveCatPortraitDataUrl(m.breed, {
      sizePx: 128,
      framing: 'head',
      skin,
      customSkins: opts.customSkins,
      loadout,
    });
  });

  const images = await Promise.all(dataUrls.map((u) => loadPortraitImage(u)));

  // Guard against stale async draw after DOM update
  if (canvas.dataset.collageKey !== cacheKey) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, sizeCss, sizeCss);

  const slots = getGroupCollageSlots(resolvedMembers.length, sizeCss);
  const ringColor =
    themeMode === 'seaside'
      ? '#242537'
      : readCssColorVar('--cp-card', themeMode === 'dark' ? '#27211d' : '#ffffff');
  const ringWidth = themeMode === 'seaside' ? 1.2 : 1.5;

  resolvedMembers.forEach((member, idx) => {
    const slot = slots[idx];
    if (!slot) return;
    const isDarkCoat = isDarkCoatMember(member);

    // 1. Circular warm backing disc (with mandatory dark-coat backlight in dark themes)
    ctx.save();
    ctx.beginPath();
    ctx.arc(slot.cx, slot.cy, slot.r, 0, Math.PI * 2);
    ctx.closePath();

    if (themeMode === 'dark') {
      ctx.fillStyle = isDarkCoat ? 'rgba(255, 238, 214, 0.34)' : 'rgba(255, 240, 222, 0.24)';
    } else if (themeMode === 'seaside') {
      ctx.fillStyle = isDarkCoat ? '#fff7d6' : 'rgba(255, 255, 255, 0.94)';
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    }
    ctx.fill();

    // Extra soft radial glow behind dark-coat cats in dark themes so ears & green eyes stay crisp
    if (themeMode === 'dark' && isDarkCoat) {
      const grad = ctx.createRadialGradient(slot.cx, slot.cy, 0, slot.cx, slot.cy, slot.r);
      grad.addColorStop(0, 'rgba(255, 242, 220, 0.32)');
      grad.addColorStop(1, 'rgba(255, 234, 206, 0.08)');
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // 2. Clip to circle and draw Track 0 live cat portrait (4% top headroom to preserve ears)
    ctx.clip();
    const img = images[idx];
    if (img) {
      const drawSize = slot.r * 2.08;
      const topMargin = slot.r * 0.08;
      ctx.drawImage(
        img,
        slot.cx - drawSize / 2,
        slot.cy - drawSize / 2 + topMargin,
        drawSize,
        drawSize,
      );
    }
    ctx.restore();

    // 3. Crisp separator ring around each member badge
    ctx.save();
    ctx.beginPath();
    ctx.arc(slot.cx, slot.cy, slot.r, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = ringWidth;
    ctx.stroke();
    ctx.restore();
  });

  ctx.restore();
  canvas.dataset.collageReady = '1';
  canvas.dataset.memberCount = String(resolvedMembers.length);
}

export function renderGroupAvatarPlaceholderHtml(group: Pick<GroupSummary, 'id' | 'memberCount'>, sizeCss = 42): string {
  const safeId = String(group.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return `<span class="cp-group-avatar" data-group-collage="${safeId}" style="width:${sizeCss}px;height:${sizeCss}px;" aria-hidden="true"><canvas class="cp-group-avatar-canvas" width="${sizeCss * 2}" height="${sizeCss * 2}" style="width:${sizeCss}px;height:${sizeCss}px;"></canvas></span>`;
}

export function hydrateGroupAvatars(
  root: ParentNode,
  groups: readonly GroupSummary[],
  opts: {
    customSkins?: readonly CatSkinConfig[] | null;
    myPetId?: string;
    myLoadout?: Partial<AccessoryLoadout> | null;
  } = {},
): void {
  const groupMap = new Map<string, GroupSummary>();
  for (const g of groups) {
    groupMap.set(g.id, g);
  }
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-group-collage]'));
  for (const el of nodes) {
    const gid = el.dataset.groupCollage || '';
    const group = groupMap.get(gid);
    const canvas = el.querySelector<HTMLCanvasElement>('canvas.cp-group-avatar-canvas');
    if (!group || !canvas) continue;
    void renderGroupCollageCanvas(canvas, group.previewMembers, {
      ownerPetId: group.ownerPetId,
      sizeCss: 42,
      customSkins: opts.customSkins,
      myPetId: opts.myPetId,
      myLoadout: opts.myLoadout,
    });
  }
}
