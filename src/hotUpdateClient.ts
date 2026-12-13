import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export interface HotUpdateStatus {
  isStorePackaged: boolean;
  webOtaAllowed: boolean;
  nativeVersion: string;
  activeWebVersion: string | null;
  stagedWebVersion: string | null;
  pendingVerification: boolean;
  contentPackVersion: string | null;
  lastCheckedAt: number | null;
  lastError: string | null;
  lastRolledBackFrom: string | null;
}

export interface HotContentBanner {
  id: string;
  badge: string;
  title: string;
  body: string;
  ctaLabel?: string;
  ctaAction?: string;
}

export interface HotTravelDestination {
  id: string;
  city: string;
  title: string;
  caption: string;
  souvenir: string;
}

export interface HotContentPack {
  packVersion: string;
  updatedAt: string;
  banner?: HotContentBanner | null;
  extraQuickReplies: string[];
  travelDestinations: HotTravelDestination[];
  storeProductId?: string | null;
}

export interface HotUpdateReadyEvent {
  bundleVersion: string;
  notes: string;
}

/**
 * Called after first render succeeds in main / companion WebViews.
 * Clears the 2-strike rollback guard for any newly activated hot web bundle.
 */
export async function confirmHotUpdateHealthy(): Promise<HotUpdateStatus | null> {
  try {
    return await invoke<HotUpdateStatus>('hot_update_confirm_healthy');
  } catch {
    return null;
  }
}

export async function getHotUpdateStatus(): Promise<HotUpdateStatus | null> {
  try {
    return await invoke<HotUpdateStatus>('hot_update_status');
  } catch {
    return null;
  }
}

export async function getHotContentPack(): Promise<HotContentPack | null> {
  try {
    return await invoke<HotContentPack | null>('hot_update_get_content_pack');
  } catch {
    return null;
  }
}

export async function checkHotUpdateNow(): Promise<HotUpdateStatus | null> {
  try {
    return await invoke<HotUpdateStatus>('hot_update_check_now');
  } catch {
    return null;
  }
}

export async function applyHotUpdateNow(): Promise<HotUpdateStatus | null> {
  try {
    return await invoke<HotUpdateStatus>('hot_update_apply_now');
  } catch {
    return null;
  }
}

export async function onHotUpdateReady(
  handler: (ev: HotUpdateReadyEvent) => void,
): Promise<UnlistenFn | null> {
  try {
    return await listen<HotUpdateReadyEvent>('momoyu-hot-update-ready', (ev) => {
      if (ev.payload) handler(ev.payload);
    });
  } catch {
    return null;
  }
}

export async function onHotContentPackUpdated(
  handler: (pack: HotContentPack) => void,
): Promise<UnlistenFn | null> {
  try {
    return await listen<HotContentPack>('momoyu-content-pack-updated', (ev) => {
      if (ev.payload) handler(ev.payload);
    });
  } catch {
    return null;
  }
}
