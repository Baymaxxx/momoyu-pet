// Shared fx-packs/v1 runtime for landing playables (same-origin /fx-packs/v1/ first, CORS CDN failover)
import {
  DEFAULT_FX_CDN_BASES,
  FxAssetCache,
  FX_CATALOG_DEFAULT_TIMEOUT_MS,
} from '../../fxAtlas/fxAssetCache';
import type { FxCatalogV1 } from '../../fxAtlas/types';

export function resolveLandingFxBaseUrls(): string[] {
  const list: string[] = [];
  if (typeof window !== 'undefined' && window.location) {
    try {
      const params = new URLSearchParams(window.location.search);
      const override = params.get('fxBaseUrl')?.trim();
      if (override) {
        list.push(override.endsWith('/') ? override : `${override}/`);
      }
    } catch {
      // ignore invalid search string
    }
    const origin = window.location.origin;
    if (origin && /^https?:\/\//i.test(origin)) {
      list.push(`${origin}/fx-packs/v1/`);
    }
  }
  for (const fallback of DEFAULT_FX_CDN_BASES) {
    list.push(fallback);
  }
  return Array.from(new Set(list));
}

let sharedLandingFxCache: FxAssetCache | null = null;
let catalogPrewarmPromise: Promise<FxCatalogV1 | null> | null = null;

export function getLandingFxCache(): FxAssetCache {
  if (!sharedLandingFxCache) {
    sharedLandingFxCache = new FxAssetCache({
      baseUrls: resolveLandingFxBaseUrls(),
      defaultTimeoutMs: 3200,
    });
  }
  return sharedLandingFxCache;
}

export function loadLandingFxCatalog(timeoutMs = FX_CATALOG_DEFAULT_TIMEOUT_MS): Promise<FxCatalogV1 | null> {
  const cache = getLandingFxCache();
  if (cache.getCatalog()) return Promise.resolve(cache.getCatalog());
  if (!catalogPrewarmPromise) {
    catalogPrewarmPromise = cache.loadCatalog(timeoutMs).then((cat) => {
      if (!cat) {
        catalogPrewarmPromise = null;
      }
      return cat;
    });
  }
  return catalogPrewarmPromise;
}

let prewarmStarted = false;

export function prewarmLandingFxPacks(): void {
  if (prewarmStarted) return;
  prewarmStarted = true;
  const cache = getLandingFxCache();
  cache.scheduleIdlePrewarm(
    [
      'visit-mischief-calico',
      'visit-slap-black',
      'visit-offer-calico',
      'visit-peek-calico',
      'fx-prop-iced-coffee',
      'fx-prop-impact-pow',
      'fx-prop-fireworks',
    ],
    220,
  );
}
