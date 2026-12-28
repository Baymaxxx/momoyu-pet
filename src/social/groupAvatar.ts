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
 * Non-occluding 1/2/3 cat mosaic geometry based on the 42×42 design coordinate system.
 * Every cell has strict positive separation (zero face occlusion across all member counts).
 */
export function getGroupCollageSlots(count: number, sizeCss = 42): GroupCollageSlot[] {
  const s = sizeCss / 42;
  if (count <= 1) {
    return [{ cx: 21 * s, cy: 21 * s, r: 17.5 * s }];
  }
  if (count === 2) {
    return [
      { cx: 11.25 * s, cy: 21 * s, r: 9.25 * s },
      { cx: 30.75 * s, cy: 21 * s, r: 9.25 * s },
    ];
  }
  return [
    { cx: 21 * s, cy: 11 * s, r: 9 * s },
    { cx: 11 * s, cy: 30.5 * s, r: 9 * s },
    { cx: 31 * s, cy: 30.5 * s, r: 9 * s },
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
  if (
    root.dataset.momoyuDark === '1' ||
    theme === 'dark' ||
    theme === 'starlight' ||
    theme === 'walnut' ||
    theme === 'midnight' ||
    theme === 'forest'
  ) {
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

/**
 * Renders a crisp DPR-aware 1/2/3 non-occluding official trio mosaic onto a single canvas with zero active rAF loops.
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

  // Resolve official Option B Retina trio portrait URLs for each member
  const dataUrls = resolvedMembers.map((m) => {
    const skin = resolveMemberSkinOverride(m, opts.customSkins);
    const loadout = normalizeLiveLoadout(m.accessories);
    return renderLiveCatPortraitDataUrl(m.breed, {
      sizePx: 128,
      framing: 'portrait',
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
  const cellBg =
    themeMode === 'dark'
      ? 'rgba(255, 255, 255, 0.08)'
      : themeMode === 'seaside'
        ? 'rgba(255, 254, 247, 0.72)'
        : 'rgba(255, 255, 255, 0.78)';

  const traceRoundedRect = (
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    rad: number,
  ) => {
    const rr = Math.min(rad, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  };

  resolvedMembers.forEach((_member, idx) => {
    const slot = slots[idx];
    if (!slot) return;
    const cellSize = slot.r * 2;
    const cellX = slot.cx - slot.r;
    const cellY = slot.cy - slot.r;
    const cellRadius = Math.max(3, slot.r * 0.42);

    // Single subtle rounded mosaic cell inside the unified group avatar container (no overlapping discs or thick rings)
    ctx.save();
    traceRoundedRect(ctx, cellX, cellY, cellSize, cellSize, cellRadius);
    ctx.fillStyle = cellBg;
    ctx.fill();
    ctx.clip();

    const img = images[idx];
    if (img) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const drawSize = cellSize * 1.04;
      ctx.drawImage(
        img,
        slot.cx - drawSize / 2,
        slot.cy - drawSize / 2,
        drawSize,
        drawSize,
      );
    }
    ctx.restore();
  });

  ctx.restore();
  canvas.dataset.collageReady = '1';
  canvas.dataset.avatarRenderer = 'official-trio';
  canvas.dataset.memberCount = String(resolvedMembers.length);
}

export function renderGroupAvatarPlaceholderHtml(group: Pick<GroupSummary, 'id' | 'memberCount'>, sizeCss = 36): string {
  const safeId = String(group.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const size = Math.max(28, Math.round(sizeCss || 42));
  return `<span class="cp-group-avatar" data-group-collage="${safeId}" data-size="${size}" aria-hidden="true"><canvas class="cp-group-avatar-canvas" width="${size}" height="${size}"></canvas></span>`;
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
      sizeCss: Number(el.dataset.size) || 42,
      customSkins: opts.customSkins,
      myPetId: opts.myPetId,
      myLoadout: opts.myLoadout,
    });
  }
}
