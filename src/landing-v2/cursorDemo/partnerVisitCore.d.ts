export interface VisitBreedMeta {
  id: 'black' | 'calico' | 'ragdoll' | 'orange-tabby';
  name: string;
  subtitle: string;
  os: 'macOS' | 'Windows';
  cursorAnimalId: string;
}

export type PartnerVisitMode =
  | 'idle'
  | 'visiting'
  | 'coffee'
  | 'treat'
  | 'mischief'
  | 'slapped'
  | 'sync';

export type PartnerVisitAction =
  | 'invite'
  | 'dispatch'
  | 'coffee'
  | 'treat'
  | 'mischief'
  | 'sync';

export interface PartnerVisitState {
  hostBreed: VisitBreedMeta['id'];
  partnerBreed: VisitBreedMeta['id'];
  hostOs: 'macOS' | 'Windows';
  partnerOs: 'macOS' | 'Windows';
  direction: 'incoming' | 'outgoing';
  mode: PartnerVisitMode;
  modeElapsedMs: number;
  modeDurationMs: number;
  mischiefActive: boolean;
  slapCount: number;
  coffeeCount: number;
  treatCount: number;
  visitCount: number;
  syncActive: boolean;
  syncCombo: number;
  syncBestCombo: number;
  syncRemainingMs: number;
  syncHitSeq: number;
  hostBubble: string;
  partnerBubble: string;
  statusText: string;
}

export declare const VISIT_BREEDS: readonly VisitBreedMeta[];
export declare const VISIT_SYNC_DURATION_MS: number;

export declare function getVisitBreedMeta(id: string): VisitBreedMeta;
export declare function normalizeVisitBreed(raw: string): VisitBreedMeta['id'];
export declare function createPartnerVisitState(hostBreed?: string, partnerBreed?: string): PartnerVisitState;
export declare function setVisitHostBreed(state: PartnerVisitState, breedId: string): PartnerVisitState;
export declare function selectVisitPartner(state: PartnerVisitState, breedId: string): PartnerVisitState;
export declare function triggerVisitAction(
  state: PartnerVisitState,
  action: PartnerVisitAction,
): { action: PartnerVisitAction; ok: boolean; count?: number; mischiefActive?: boolean; syncActive?: boolean };
export declare function slapMischiefCat(state: PartnerVisitState): { hit: boolean; slapCount: number };
export declare function hitSyncCombo(state: PartnerVisitState): {
  combo: number;
  bestCombo: number;
  milestone: boolean;
};
export declare function stepPartnerVisit(state: PartnerVisitState, dtMs: number): PartnerVisitState;
