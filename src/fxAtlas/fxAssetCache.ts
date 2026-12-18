import type {
  FxCatalogV1,
  FxDrawableImage,
  FxPackEntry,
} from './types';
import type { StorageLike } from './fxPreferences';

export const DEFAULT_FX_CDN_BASE = 'https://momoyu.dianmm.site/fx-packs/v1/';
export const FX_LEGACY_CACHE_STORAGE_NAMES = [
  'momoyu-fx-packs-v1',
  'momoyu-fx-packs-v2',
] as const;
export const FX_CACHE_STORAGE_NAME = 'momoyu-fx-packs-v3';
export const FX_LEGACY_LRU_INDEX_KEYS = [
  'momoyu_fx_cache_lru_v1',
  'momoyu_fx_cache_lru_v2',
] as const;
export const FX_LRU_INDEX_KEY = 'momoyu_fx_cache_lru_v3';
export const FX_MAX_CACHE_BYTES = 40 * 1024 * 1024; // 40 MiB LRU cap
export const FX_DEFAULT_TIMEOUT_MS = 300;
export const FX_BITMAP_RELEASE_GRACE_MS = 3000;
export const FX_IDLE_PREWARM_DELAY_MS = 8000;

export interface FxLruRecord {
  url: string;
  bytes: number;
  lastUsedAt: number;
}

export interface CacheLike {
  match(request: string): Promise<Response | undefined>;
  put(request: string, response: Response): Promise<void>;
  delete(request: string): Promise<boolean>;
}

export interface CacheStorageLike {
  open(cacheName: string): Promise<CacheLike>;
  delete?(cacheName: string): Promise<boolean>;
}

export interface FxAssetCacheDeps {
  baseUrl?: string;
  maxCacheBytes?: number;
  defaultTimeoutMs?: number;
  releaseGraceMs?: number;
  fetchImpl?: typeof fetch;
  cachesImpl?: CacheStorageLike | null;
  storageImpl?: StorageLike | null;
  createImageBitmapImpl?: (blob: Blob) => Promise<FxDrawableImage>;
  nowImpl?: () => number;
  setTimeoutImpl?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeoutImpl?: (id: ReturnType<typeof setTimeout>) => void;
}

export interface FxBitmapLoadResult {
  ok: boolean;
  bitmap: FxDrawableImage | null;
  fromCache: boolean;
  reason?: 'timeout' | 'network' | 'decode' | 'aborted';
}

export interface FxAudioLoadResult {
  ok: boolean;
  arrayBuffer: ArrayBuffer | null;
  blobUrl: string | null;
  fromCache: boolean;
  reason?: 'timeout' | 'network' | 'aborted';
}

interface ActiveBitmapSlot {
  packId: string;
  bitmap: FxDrawableImage;
  releaseTimer: ReturnType<typeof setTimeout> | null;
}

function normalizeBaseUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_FX_CDN_BASE;
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

function appendQueryParam(url: string, key: string, value: string): string {
  if (!url || /^(data:|blob:)/i.test(url)) return url;
  const hashIdx = url.indexOf('#');
  const base = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}${hash}`;
}

function hasQueryParam(url: string, key: string): boolean {
  const qIdx = url.indexOf('?');
  if (qIdx < 0) return false;
  const hashIdx = url.indexOf('#', qIdx);
  const query = hashIdx >= 0 ? url.slice(qIdx + 1, hashIdx) : url.slice(qIdx + 1);
  return new URLSearchParams(query).has(key);
}

function normalizeRelAssetPath(raw: string): string {
  return (raw || '').trim().replace(/^\.\//, '').replace(/[?#].*$/, '');
}

export function resolveInitialFxBaseUrl(defaultBase = DEFAULT_FX_CDN_BASE): string {
  if (typeof window !== 'undefined' && window.location?.search) {
    try {
      const params = new URLSearchParams(window.location.search);
      const override = params.get('fxBaseUrl');
      if (override && override.trim()) {
        return normalizeBaseUrl(override);
      }
    } catch {
      // ignore invalid URL search
    }
  }
  return normalizeBaseUrl(defaultBase);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

function defaultCaches(): CacheStorageLike | null {
  try {
    if (typeof caches !== 'undefined' && typeof caches.open === 'function') {
      return caches as unknown as CacheStorageLike;
    }
  } catch {
    // ignore
  }
  return null;
}

function closeDrawableIfSupported(img: FxDrawableImage | null | undefined): void {
  if (!img) return;
  const maybeClose = (img as { close?: () => void }).close;
  if (typeof maybeClose === 'function') {
    try {
      maybeClose.call(img);
    } catch {
      // ignore already closed ImageBitmap
    }
  }
}

async function defaultDecodeBlobToDrawable(blob: Blob): Promise<FxDrawableImage> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(blob);
  }
  if (typeof Image !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = 'async';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image decode failed'));
        img.src = objectUrl;
      });
      return img;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
  throw new Error('No image decoder available in current environment');
}

export class FxAssetCache {
  private baseUrl: string;
  private readonly maxCacheBytes: number;
  private readonly defaultTimeoutMs: number;
  private readonly releaseGraceMs: number;
  private readonly fetchImpl: typeof fetch | null;
  private readonly cachesImpl: CacheStorageLike | null;
  private readonly storageImpl: StorageLike | null;
  private readonly decodeImpl: (blob: Blob) => Promise<FxDrawableImage>;
  private readonly nowImpl: () => number;
  private readonly setTimeoutImpl: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  private readonly clearTimeoutImpl: (id: ReturnType<typeof setTimeout>) => void;

  private cachePromise: Promise<CacheLike | null> | null = null;
  private legacyCachesPurged = false;
  private memoryFallbackCache = new Map<string, { bytes: Uint8Array; contentType: string }>();
  private lruIndex = new Map<string, FxLruRecord>();
  private activeBitmaps = new Map<string, ActiveBitmapSlot>();
  private catalog: FxCatalogV1 | null = null;
  private catalogPromise: Promise<FxCatalogV1 | null> | null = null;
  private prewarmTimer: ReturnType<typeof setTimeout> | null = null;
  private audioBlobUrls = new Map<string, string>();

  constructor(deps: FxAssetCacheDeps = {}) {
    this.baseUrl = deps.baseUrl ? normalizeBaseUrl(deps.baseUrl) : resolveInitialFxBaseUrl();
    this.maxCacheBytes = deps.maxCacheBytes ?? FX_MAX_CACHE_BYTES;
    this.defaultTimeoutMs = deps.defaultTimeoutMs ?? FX_DEFAULT_TIMEOUT_MS;
    this.releaseGraceMs = deps.releaseGraceMs ?? FX_BITMAP_RELEASE_GRACE_MS;
    this.fetchImpl = deps.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.cachesImpl = deps.cachesImpl !== undefined ? deps.cachesImpl : defaultCaches();
    this.storageImpl = deps.storageImpl !== undefined ? deps.storageImpl : defaultStorage();
    this.decodeImpl = deps.createImageBitmapImpl ?? defaultDecodeBlobToDrawable;
    this.nowImpl = deps.nowImpl ?? (() => Date.now());
    this.setTimeoutImpl = deps.setTimeoutImpl ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimeoutImpl = deps.clearTimeoutImpl ?? ((id) => clearTimeout(id));
    this.loadLruIndex();
    this.purgeLegacyCaches();
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public setBaseUrl(nextBaseUrl: string): void {
    const normalized = normalizeBaseUrl(nextBaseUrl);
    if (normalized !== this.baseUrl) {
      this.baseUrl = normalized;
      this.catalog = null;
      this.catalogPromise = null;
    }
  }

  public resolveAssetUrl(filePath: string, explicitSha256?: string | null): string {
    const raw = (filePath || '').trim();
    if (!raw) return '';
    const resolved = /^(https?:|data:|blob:|\/)/i.test(raw)
      ? raw
      : `${this.baseUrl}${raw.replace(/^\.\//, '')}`;
    if (/^(data:|blob:)/i.test(resolved) || hasQueryParam(resolved, 'v')) {
      return resolved;
    }
    const sha256 = this.lookupAssetSha256(raw, explicitSha256);
    if (sha256) {
      return appendQueryParam(resolved, 'v', sha256.slice(0, 12));
    }
    return resolved;
  }

  private lookupAssetSha256(filePath: string, explicitSha256?: string | null): string | null {
    const direct = (explicitSha256 || '').trim();
    if (direct) return direct;
    const cat = this.catalog;
    if (!cat) return null;
    const target = normalizeRelAssetPath(filePath);
    if (!target) return null;

    if (Array.isArray(cat.packs)) {
      for (const pack of cat.packs) {
        const rel = normalizeRelAssetPath(pack.atlasFile);
        if (rel && (rel === target || target.endsWith(`/${rel}`))) {
          const sha = (pack.sha256 || '').trim();
          if (sha) return sha;
        }
      }
    }

    if (Array.isArray(cat.audio)) {
      for (const item of cat.audio) {
        const rel = normalizeRelAssetPath(item.file);
        if (rel && (rel === target || target.endsWith(`/${rel}`))) {
          const sha = (item.sha256 || '').trim();
          if (sha) return sha;
        }
      }
    }

    if (cat.comedyGags) {
      const found = this.findSha256InObject(cat.comedyGags, target);
      if (found) return found;
    }

    return null;
  }

  private findSha256InObject(node: unknown, target: string): string | null {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const res = this.findSha256InObject(item, target);
        if (res) return res;
      }
      return null;
    }
    const obj = node as Record<string, unknown>;
    const candidateFile =
      typeof obj.file === 'string'
        ? obj.file
        : typeof obj.atlasFile === 'string'
          ? obj.atlasFile
          : typeof obj.path === 'string'
            ? obj.path
            : null;
    if (candidateFile && typeof obj.sha256 === 'string' && obj.sha256.trim()) {
      const rel = normalizeRelAssetPath(candidateFile);
      if (rel && (rel === target || target.endsWith(`/${rel}`))) {
        return obj.sha256.trim();
      }
    }
    if (
      typeof obj.sfxFile === 'string' &&
      typeof obj.sfxSha256 === 'string' &&
      obj.sfxSha256.trim()
    ) {
      const rel = normalizeRelAssetPath(obj.sfxFile);
      if (rel && (rel === target || target.endsWith(`/${rel}`))) {
        return obj.sfxSha256.trim();
      }
    }
    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') {
        const res = this.findSha256InObject(val, target);
        if (res) return res;
      }
    }
    return null;
  }

  public setCatalog(catalog: FxCatalogV1): void {
    this.catalog = catalog;
    if (catalog.baseUrl) {
      this.baseUrl = normalizeBaseUrl(catalog.baseUrl);
    }
  }

  public getCatalog(): FxCatalogV1 | null {
    return this.catalog;
  }

  public async loadCatalog(timeoutMs = 1800): Promise<FxCatalogV1 | null> {
    if (this.catalog) return this.catalog;
    if (this.catalogPromise) return this.catalogPromise;

    const baseUrl = this.resolveAssetUrl('fx-catalog.v1.json');
    const networkUrl = appendQueryParam(baseUrl, 't', String(this.nowImpl()));
    this.catalogPromise = (async () => {
      const parseCatalog = (bytes: Uint8Array): FxCatalogV1 | null => {
        try {
          const text = new TextDecoder().decode(bytes);
          const parsed = JSON.parse(text) as FxCatalogV1;
          if (parsed && parsed.schemaVersion === 1 && Array.isArray(parsed.packs)) {
            return parsed;
          }
        } catch {
          // ignore malformed catalog
        }
        return null;
      };

      // Always fetch fresh catalog from network first (bypass HTTP & CDN cache)
      const res = await this.fetchBytesWithTimeout(networkUrl, timeoutMs, undefined, {
        cache: 'no-store',
      });
      const cache = await this.openCache();
      if (res.ok && res.bytes) {
        const parsed = parseCatalog(res.bytes);
        if (parsed) {
          this.catalog = parsed;
          // Persist latest valid catalog into v2 Cache Storage for offline fallback only
          if (cache && typeof Response !== 'undefined') {
            try {
              await cache.put(
                baseUrl,
                new Response(toArrayBuffer(res.bytes), {
                  status: 200,
                  headers: { 'Content-Type': 'application/json' },
                }),
              );
            } catch {
              // ignore cache write failure
            }
          }
          return parsed;
        }
      }

      // Offline / timeout fallback: read last known catalog from v2 Cache Storage
      if (cache) {
        try {
          const cached = await cache.match(baseUrl);
          if (cached) {
            const bytes = new Uint8Array(await cached.arrayBuffer());
            const parsed = parseCatalog(bytes);
            if (parsed) {
              this.catalog = parsed;
              return parsed;
            }
          }
        } catch {
          // ignore cache read failure
        }
      }

      return null;
    })();

    const result = await this.catalogPromise;
    if (!result) {
      this.catalogPromise = null;
    }
    return result;
  }

  public getActiveBitmapPackId(slotKey = 'main'): string | null {
    return this.activeBitmaps.get(slotKey)?.packId ?? null;
  }

  public getLruStats(): { count: number; totalBytes: number; urls: string[] } {
    let totalBytes = 0;
    const urls: string[] = [];
    for (const rec of this.lruIndex.values()) {
      totalBytes += rec.bytes;
      urls.push(rec.url);
    }
    return { count: this.lruIndex.size, totalBytes, urls };
  }

  /**
   * Loads an atlas pack as a single-active ImageBitmap.
   * Switching to a new packId immediately closes the previous ImageBitmap
   * to keep V8/GPU memory strictly under the 40 MiB desktop cap.
   */
  public async loadPackBitmap(
    entry: FxPackEntry,
    opts: { timeoutMs?: number; signal?: AbortSignal; slotKey?: string } = {},
  ): Promise<FxBitmapLoadResult> {
    const slotKey = opts.slotKey || 'main';
    const existing = this.activeBitmaps.get(slotKey);
    // Reuse active bitmap if same packId is still hot within the 3s grace window
    if (existing && existing.packId === entry.packId) {
      if (existing.releaseTimer !== null) {
        this.clearTimeoutImpl(existing.releaseTimer);
        existing.releaseTimer = null;
      }
      return { ok: true, bitmap: existing.bitmap, fromCache: true };
    }

    const url = this.resolveAssetUrl(entry.atlasFile, entry.sha256);
    if (!url) {
      return { ok: false, bitmap: null, fromCache: false, reason: 'network' };
    }

    const timeoutMs = opts.timeoutMs ?? this.defaultTimeoutMs;
    const asset = await this.getOrFetchAsset(url, 'image/webp', timeoutMs, opts.signal);
    if (!asset.ok || !asset.bytes) {
      return {
        ok: false,
        bitmap: null,
        fromCache: asset.fromCache,
        reason: asset.reason ?? 'network',
      };
    }

    try {
      const blob = new Blob([toArrayBuffer(asset.bytes)], { type: asset.contentType || 'image/webp' });
      const bitmap = await this.decodeImpl(blob);
      // Enforce single-active ImageBitmap policy per slotKey: close previous active bitmap immediately
      this.releaseActiveBitmapNow(slotKey);
      this.activeBitmaps.set(slotKey, {
        packId: entry.packId,
        bitmap,
        releaseTimer: null,
      });
      return { ok: true, bitmap, fromCache: asset.fromCache };
    } catch {
      return { ok: false, bitmap: null, fromCache: asset.fromCache, reason: 'decode' };
    }
  }

  /**
   * Schedules automatic ImageBitmap.close() 3 seconds after playback finishes.
   */
  public scheduleReleaseAfterPlay(packId: string, graceMs = this.releaseGraceMs): void {
    for (const [slotKey, active] of this.activeBitmaps.entries()) {
      if (active.packId !== packId) continue;
      if (active.releaseTimer !== null) {
        this.clearTimeoutImpl(active.releaseTimer);
        active.releaseTimer = null;
      }
      active.releaseTimer = this.setTimeoutImpl(() => {
        const cur = this.activeBitmaps.get(slotKey);
        if (cur && cur.packId === packId) {
          this.releaseActiveBitmapNow(slotKey);
        }
      }, Math.max(0, graceMs));
    }
  }

  public releaseActiveBitmapNow(slotKey?: string): void {
    if (slotKey) {
      const active = this.activeBitmaps.get(slotKey);
      if (!active) return;
      if (active.releaseTimer !== null) {
        this.clearTimeoutImpl(active.releaseTimer);
        active.releaseTimer = null;
      }
      closeDrawableIfSupported(active.bitmap);
      this.activeBitmaps.delete(slotKey);
      return;
    }
    for (const key of Array.from(this.activeBitmaps.keys())) {
      this.releaseActiveBitmapNow(key);
    }
  }

  public async loadAudio(
    sfxFile: string | null | undefined,
    opts: { timeoutMs?: number; signal?: AbortSignal; sha256?: string } = {},
  ): Promise<FxAudioLoadResult> {
    if (!sfxFile) {
      return { ok: false, arrayBuffer: null, blobUrl: null, fromCache: false, reason: 'network' };
    }
    const url = this.resolveAssetUrl(sfxFile, opts.sha256);
    if (!url) {
      return { ok: false, arrayBuffer: null, blobUrl: null, fromCache: false, reason: 'network' };
    }
    const timeoutMs = opts.timeoutMs ?? Math.max(this.defaultTimeoutMs, 600);
    const asset = await this.getOrFetchAsset(url, 'audio/mpeg', timeoutMs, opts.signal);
    if (!asset.ok || !asset.bytes) {
      return {
        ok: false,
        arrayBuffer: null,
        blobUrl: null,
        fromCache: asset.fromCache,
        reason: asset.reason ?? 'network',
      };
    }

    const arrayBuffer = toArrayBuffer(asset.bytes);

    let blobUrl: string | null = this.audioBlobUrls.get(url) ?? null;
    if (!blobUrl && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        blobUrl = URL.createObjectURL(new Blob([arrayBuffer], { type: asset.contentType || 'audio/mpeg' }));
        this.audioBlobUrls.set(url, blobUrl);
      } catch {
        blobUrl = null;
      }
    }

    return {
      ok: true,
      arrayBuffer,
      blobUrl,
      fromCache: asset.fromCache,
    };
  }

  /**
   * Loads any standalone image asset (e.g. Comedy v3 single-frame WebP or 8-frame gag atlas)
   * through v3 Web Cache Storage with ?v=<sha256_12> cache-busting.
   * Caller owns lifecycle of the returned ImageBitmap / HTMLImageElement.
   */
  public async loadImageAsset(
    filePath: string,
    opts: { timeoutMs?: number; signal?: AbortSignal; sha256?: string } = {},
  ): Promise<FxBitmapLoadResult> {
    const url = this.resolveAssetUrl(filePath, opts.sha256);
    if (!url) {
      return { ok: false, bitmap: null, fromCache: false, reason: 'network' };
    }
    const timeoutMs = opts.timeoutMs ?? Math.max(this.defaultTimeoutMs, 1500);
    const asset = await this.getOrFetchAsset(url, 'image/webp', timeoutMs, opts.signal);
    if (!asset.ok || !asset.bytes) {
      return {
        ok: false,
        bitmap: null,
        fromCache: asset.fromCache,
        reason: asset.reason ?? 'network',
      };
    }
    try {
      const blob = new Blob([toArrayBuffer(asset.bytes)], { type: asset.contentType || 'image/webp' });
      const bitmap = await this.decodeImpl(blob);
      return { ok: true, bitmap, fromCache: asset.fromCache };
    } catch {
      return { ok: false, bitmap: null, fromCache: asset.fromCache, reason: 'decode' };
    }
  }

  /**
   * L0 8-second idle prewarm: warms up current cat handover + top 3 visit packs
   * into Cache Storage without decoding ImageBitmaps (zero GPU/V8 heap pressure).
   */
  public scheduleIdlePrewarm(
    packIds: string[],
    delayMs = FX_IDLE_PREWARM_DELAY_MS,
  ): void {
    if (this.prewarmTimer !== null) {
      this.clearTimeoutImpl(this.prewarmTimer);
      this.prewarmTimer = null;
    }
    const uniqueIds = Array.from(new Set(packIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;

    const run = () => {
      this.prewarmTimer = null;
      const startWork = () => {
        void this.prewarmPacks(uniqueIds);
      };
      if (typeof window !== 'undefined' && typeof (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback === 'function') {
        (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(
          startWork,
          { timeout: 4000 },
        );
      } else {
        startWork();
      }
    };

    this.prewarmTimer = this.setTimeoutImpl(run, Math.max(0, delayMs));
  }

  public async prewarmPacks(packIds: string[]): Promise<number> {
    const catalog = await this.loadCatalog(2000);
    if (!catalog) return 0;
    let warmed = 0;
    for (const id of packIds) {
      const entry = catalog.packs.find((p) => p.packId === id);
      if (!entry) continue;
      const atlasUrl = this.resolveAssetUrl(entry.atlasFile, entry.sha256);
      const res = await this.getOrFetchAsset(atlasUrl, 'image/webp', 4500);
      if (res.ok) warmed += 1;
      if (entry.sfxFile) {
        const sfxUrl = this.resolveAssetUrl(entry.sfxFile);
        await this.getOrFetchAsset(sfxUrl, 'audio/mpeg', 2500);
      }
    }
    return warmed;
  }

  public dispose(): void {
    if (this.prewarmTimer !== null) {
      this.clearTimeoutImpl(this.prewarmTimer);
      this.prewarmTimer = null;
    }
    this.releaseActiveBitmapNow();
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      for (const blobUrl of this.audioBlobUrls.values()) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
      }
    }
    this.audioBlobUrls.clear();
  }

  // ---- Internal Cache Storage + 40MB LRU Manager ----

  private purgeLegacyCaches(): void {
    if (this.legacyCachesPurged) return;
    this.legacyCachesPurged = true;
    if (this.cachesImpl && typeof this.cachesImpl.delete === 'function') {
      for (const legacyName of FX_LEGACY_CACHE_STORAGE_NAMES) {
        try {
          void Promise.resolve(this.cachesImpl.delete(legacyName)).catch(() => {});
        } catch {
          // ignore legacy cache cleanup failure
        }
      }
    }
    if (this.storageImpl && typeof this.storageImpl.removeItem === 'function') {
      for (const legacyKey of FX_LEGACY_LRU_INDEX_KEYS) {
        try {
          this.storageImpl.removeItem(legacyKey);
        } catch {
          // ignore
        }
      }
    }
  }

  private async openCache(): Promise<CacheLike | null> {
    if (!this.cachesImpl) return null;
    this.purgeLegacyCaches();
    if (!this.cachePromise) {
      this.cachePromise = this.cachesImpl
        .open(FX_CACHE_STORAGE_NAME)
        .catch(() => null);
    }
    return this.cachePromise;
  }

  private async getOrFetchAsset(
    url: string,
    defaultContentType: string,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<{
    ok: boolean;
    bytes: Uint8Array | null;
    contentType: string;
    fromCache: boolean;
    reason?: 'timeout' | 'network' | 'aborted';
  }> {
    // 1. Try Web Cache Storage first (bypasses WebView2 --disk-cache-size=1MB!)
    const cache = await this.openCache();
    if (cache) {
      try {
        const cached = await cache.match(url);
        if (cached) {
          const buf = await cached.arrayBuffer();
          const bytes = new Uint8Array(buf);
          const contentType = cached.headers.get('content-type') || defaultContentType;
          this.touchLru(url, bytes.byteLength);
          return { ok: true, bytes, contentType, fromCache: true };
        }
      } catch {
        // fall through to network
      }
    } else {
      const mem = this.memoryFallbackCache.get(url);
      if (mem) {
        this.touchLru(url, mem.bytes.byteLength);
        return { ok: true, bytes: mem.bytes, contentType: mem.contentType, fromCache: true };
      }
    }

    // 2. Network fetch with strict timeout (default 300ms for instant fallback)
    const fetched = await this.fetchBytesWithTimeout(url, timeoutMs, signal);
    if (!fetched.ok || !fetched.bytes) {
      return {
        ok: false,
        bytes: null,
        contentType: defaultContentType,
        fromCache: false,
        reason: fetched.reason ?? 'network',
      };
    }

    const contentType = fetched.contentType || defaultContentType;
    await this.putAssetWithLru(url, fetched.bytes, contentType, cache);

    return {
      ok: true,
      bytes: fetched.bytes,
      contentType,
      fromCache: false,
    };
  }

  private async fetchBytesWithTimeout(
    url: string,
    timeoutMs: number,
    externalSignal?: AbortSignal,
    extraInit?: RequestInit,
  ): Promise<{
    ok: boolean;
    bytes: Uint8Array | null;
    contentType: string | null;
    reason?: 'timeout' | 'network' | 'aborted';
  }> {
    if (!this.fetchImpl) {
      return { ok: false, bytes: null, contentType: null, reason: 'network' };
    }
    if (externalSignal?.aborted) {
      return { ok: false, bytes: null, contentType: null, reason: 'aborted' };
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const onExternalAbort = () => controller?.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    const timeoutPromise = new Promise<{
      ok: false;
      bytes: null;
      contentType: null;
      reason: 'timeout';
    }>((resolve) => {
      timer = this.setTimeoutImpl(() => {
        timedOut = true;
        controller?.abort();
        resolve({ ok: false, bytes: null, contentType: null, reason: 'timeout' });
      }, Math.max(1, timeoutMs));
    });

    const fetchPromise = (async () => {
      try {
        const resp = await this.fetchImpl!(url, {
          ...extraInit,
          signal: controller?.signal,
          mode: 'cors',
          credentials: 'omit',
        });
        if (!resp.ok) {
          return { ok: false, bytes: null, contentType: null, reason: 'network' as const };
        }
        const buf = await resp.arrayBuffer();
        return {
          ok: true,
          bytes: new Uint8Array(buf),
          contentType: resp.headers?.get?.('content-type') ?? null,
        };
      } catch {
        if (timedOut) {
          return { ok: false, bytes: null, contentType: null, reason: 'timeout' as const };
        }
        if (externalSignal?.aborted) {
          return { ok: false, bytes: null, contentType: null, reason: 'aborted' as const };
        }
        return { ok: false, bytes: null, contentType: null, reason: 'network' as const };
      }
    })();

    try {
      return await Promise.race([fetchPromise, timeoutPromise]);
    } finally {
      if (timer !== null) this.clearTimeoutImpl(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  private async putAssetWithLru(
    url: string,
    bytes: Uint8Array,
    contentType: string,
    cache: CacheLike | null,
  ): Promise<void> {
    const size = bytes.byteLength;
    this.lruIndex.set(url, {
      url,
      bytes: size,
      lastUsedAt: this.nowImpl(),
    });

    if (cache && typeof Response !== 'undefined') {
      try {
        const resp = new Response(toArrayBuffer(bytes), {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(size),
          },
        });
        await cache.put(url, resp);
      } catch {
        // ignore quota errors
      }
    } else {
      this.memoryFallbackCache.set(url, { bytes, contentType });
    }

    await this.evictIfOverQuota(cache, url);
    this.saveLruIndex();
  }

  private async evictIfOverQuota(cache: CacheLike | null, protectedUrl: string): Promise<void> {
    let total = 0;
    for (const rec of this.lruIndex.values()) {
      total += rec.bytes;
    }
    if (total <= this.maxCacheBytes) return;

    const candidates = Array.from(this.lruIndex.values())
      .filter((r) => r.url !== protectedUrl)
      .sort((a, b) => a.lastUsedAt - b.lastUsedAt);

    for (const victim of candidates) {
      if (total <= this.maxCacheBytes) break;
      this.lruIndex.delete(victim.url);
      this.memoryFallbackCache.delete(victim.url);
      total -= victim.bytes;
      if (cache) {
        try {
          await cache.delete(victim.url);
        } catch {
          // ignore
        }
      }
    }
  }

  private touchLru(url: string, bytes: number): void {
    const existing = this.lruIndex.get(url);
    this.lruIndex.set(url, {
      url,
      bytes: bytes > 0 ? bytes : existing?.bytes ?? 0,
      lastUsedAt: this.nowImpl(),
    });
    this.saveLruIndex();
  }

  private loadLruIndex(): void {
    if (!this.storageImpl) return;
    try {
      const raw = this.storageImpl.getItem(FX_LRU_INDEX_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as FxLruRecord[];
      if (!Array.isArray(parsed)) return;
      for (const rec of parsed) {
        if (rec && typeof rec.url === 'string' && Number.isFinite(rec.bytes)) {
          this.lruIndex.set(rec.url, {
            url: rec.url,
            bytes: Math.max(0, Number(rec.bytes)),
            lastUsedAt: Number(rec.lastUsedAt) || 0,
          });
        }
      }
    } catch {
      // ignore corrupted index
    }
  }

  private saveLruIndex(): void {
    if (!this.storageImpl) return;
    try {
      const list = Array.from(this.lruIndex.values());
      this.storageImpl.setItem(FX_LRU_INDEX_KEY, JSON.stringify(list));
    } catch {
      // ignore storage quota errors
    }
  }
}

// ---- Catalog Pack Resolution Helpers ----

const HERO_CAT_IDS = new Set(['black', 'ragdoll', 'calico']);

export function normalizeActorId(breedId?: string | null): string {
  const raw = (breedId || 'black').trim().toLowerCase();
  if (HERO_CAT_IDS.has(raw)) return raw;
  return 'white-base';
}

/**
 * Resolves the victorious cat actor for a handover pack so the winner always matches toBreedId.
 */
export function resolveHandoverPackWinner(pack: FxPackEntry): string {
  const id = pack.packId.toLowerCase();
  if (id.includes('handover-flat-ragdoll-black')) return 'ragdoll';
  if (id.includes('handover-flat-black-calico')) return 'black';
  return normalizeActorId(pack.actors[0] || 'black');
}

export function selectHandoverPack(
  catalog: FxCatalogV1 | null,
  fromBreedId: string,
  toBreedId: string,
): FxPackEntry | null {
  if (!catalog || catalog.packs.length === 0) return null;
  const handovers = catalog.packs.filter(
    (p) => p.category === 'handover' && (p.style as string) !== 'felt',
  );
  if (handovers.length === 0) return null;

  const fromActor = normalizeActorId(fromBreedId);
  const toActor = normalizeActorId(toBreedId);

  const winnerMatched = handovers.filter((p) => resolveHandoverPackWinner(p) === toActor);
  if (winnerMatched.length === 0) return null;

  const exactPair = winnerMatched.find((p) => p.actors.includes(fromActor));
  if (exactPair) return exactPair;

  return winnerMatched[0] ?? null;
}

export function isDualCatPack(pack: FxPackEntry | null | undefined): boolean {
  return Boolean(pack && Array.isArray(pack.actors) && pack.actors.length >= 2);
}

function dualCatActorsMatch(pack: FxPackEntry, hostActor: string, guestActor: string): boolean {
  if (!isDualCatPack(pack)) return true;
  if (hostActor === guestActor) return false;
  const set = new Set(pack.actors.map((a) => normalizeActorId(a)));
  return set.size >= 2 && set.has(hostActor) && set.has(guestActor);
}

export function selectVisitPack(
  catalog: FxCatalogV1 | null,
  kind: string,
  actorBreedId: string,
  hostBreedId?: string,
): FxPackEntry | null {
  if (!catalog || catalog.packs.length === 0) return null;
  const k = (kind || '').trim().toLowerCase();
  const actor = normalizeActorId(actorBreedId);
  const hostActor = hostBreedId ? normalizeActorId(hostBreedId) : null;

  const actionToken =
    k === 'counter_slap'
      ? 'slap'
      : k === 'coffee'
        ? 'coffee'
        : k === 'fireworks'
          ? 'fireworks'
          : k === 'mischief'
            ? 'mischief'
            : k === 'offer' || k === 'counter_hug'
              ? 'offer'
              : k === 'peek' || k === 'counter_caught'
                ? 'peek'
                : k;

  // Strictly 2D unified: never select legacy felt packs
  const visits = catalog.packs.filter(
    (p) => p.category === 'visit' && (p.style as string) !== 'felt',
  );
  if (visits.length === 0) return null;

  const byAction = visits.filter((p) => p.packId.toLowerCase().includes(actionToken));
  if (byAction.length === 0) return null;

  // Dual-cat panoramic packs (actors.length >= 2) are ONLY eligible when {hostBreed, guestBreed}
  // strictly match pack.actors (prevents host cat face-swapping when host is ragdoll or same breed)
  const castEligible = byAction.filter((p) => {
    if (!isDualCatPack(p)) return true;
    if (!hostActor) return true;
    return dualCatActorsMatch(p, hostActor, actor);
  });
  if (castEligible.length === 0) return null;

  // Exact actor match (e.g. visit-slap-black)
  const actorMatch = castEligible.find((p) => p.actors.includes(actor));
  if (actorMatch) return actorMatch;

  // Tier 2 white-base fallback for non-hero cats
  const whiteBase = castEligible.find(
    (p) => p.packId.includes('white-base') || p.actors.includes('white-base'),
  );
  if (whiteBase) return whiteBase;

  return castEligible[0] ?? null;
}

export function selectPropPack(
  catalog: FxCatalogV1 | null,
  propKind: 'iced-coffee' | 'fireworks' | 'pomodoro' | 'impact-pow' | string,
): FxPackEntry | null {
  if (!catalog || catalog.packs.length === 0) return null;
  const token = propKind.trim().toLowerCase();
  return (
    catalog.packs.find(
      (p) => p.category === 'prop' && p.packId.toLowerCase().includes(token),
    ) ?? null
  );
}

let sharedCacheSingleton: FxAssetCache | null = null;

export function getSharedFxAssetCache(): FxAssetCache {
  if (!sharedCacheSingleton) {
    sharedCacheSingleton = new FxAssetCache();
  }
  return sharedCacheSingleton;
}
