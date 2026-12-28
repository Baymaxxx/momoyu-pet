import trioBlackUrl from '../assets/trio-avatars/black.webp';
import trioCalicoUrl from '../assets/trio-avatars/calico.webp';
import trioRagdollUrl from '../assets/trio-avatars/ragdoll.webp';

export type OfficialTrioBreed = 'black' | 'calico' | 'ragdoll';

export const OFFICIAL_TRIO_AVATAR_URLS: Readonly<Record<OfficialTrioBreed, string>> = {
  black: trioBlackUrl,
  calico: trioCalicoUrl,
  ragdoll: trioRagdollUrl,
};

/**
 * Maps any breed or character alias onto the official 3-cat roster (黑米 / 花卷 / 奶盖)
 * backed by the Retina Option B portraits composited from src/petPopover/art/*-daily.webp.
 */
export function resolveOfficialTrioBreed(breedId?: string | null): OfficialTrioBreed {
  const key = (breedId || 'ragdoll').trim().toLowerCase();
  if (key === 'black' || key === 'heimi' || key === 'tuxedo') return 'black';
  if (key === 'calico' || key === 'huajuan' || key === 'orange-tabby' || key === 'golden-chinchilla') {
    return 'calico';
  }
  return 'ragdoll';
}

export function getOfficialTrioAvatarUrl(breedId?: string | null): string {
  return OFFICIAL_TRIO_AVATAR_URLS[resolveOfficialTrioBreed(breedId)];
}
