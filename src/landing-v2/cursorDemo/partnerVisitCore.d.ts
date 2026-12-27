export type VisitBreedId = 'black' | 'calico' | 'ragdoll' | 'orange-tabby';
export type PartnerVisitMode = 'idle' | 'visiting' | 'coffee' | 'treat' | 'mischief' | 'slapped' | 'sync';
export type PartnerVisitAction = 'invite' | 'dispatch' | 'coffee' | 'treat' | 'mischief' | 'sync';

export interface VisitBreedMeta {
  id: VisitBreedId;
  name: string;
  subtitle: string;
  os: 'macOS' | 'Windows';
  cursorAnimalId: string;
}

export interface VisitQuickPhrase {
  id: string;
  label: string;
  hostLine: string;
  partnerLine: string;
  reaction: 'happy' | 'chin' | 'cross';
  stickerSlot: number;
}

export interface PartnerVisitState {
  hostBreed: VisitBreedId;
  partnerBreed: VisitBreedId;
  hostOs: string;
  partnerOs: string;
  direction: 'incoming' | 'outgoing';
  mode: PartnerVisitMode;
  modeElapsedMs: number;
  modeDurationMs: number;
  mischiefActive: boolean;
  slapPeekBack: boolean;
  slapCount: number;
  coffeeCount: number;
  treatCount: number;
  visitCount: number;
  phraseCount: number;
  lastPhraseId: string | null;
  syncActive: boolean;
  syncCombo: number;
  syncBestCombo: number;
  partnerSyncScore: number;
  partnerSyncAccumMs: number;
  syncRemainingMs: number;
  syncHitSeq: number;
  syncWinner: 'host' | 'partner' | 'tie' | null;
  hostBubble: string;
  partnerBubble: string;
  statusText: string;
}

export declare const VISIT_BREEDS: VisitBreedMeta[];
export declare const VISIT_SYNC_DURATION_MS: number;
export declare const VISIT_QUICK_PHRASES: VisitQuickPhrase[];

export declare function getVisitBreedMeta(id: string): VisitBreedMeta;
export declare function normalizeVisitBreed(raw: string): VisitBreedId;
export declare function createPartnerVisitState(hostBreed?: string, partnerBreed?: string): PartnerVisitState;
export declare function setVisitHostBreed(state: PartnerVisitState, breedId: string): PartnerVisitState;
export declare function selectVisitPartner(state: PartnerVisitState, breedId: string): PartnerVisitState;
export declare function sendVisitPhrase(state: PartnerVisitState, phraseId: string): VisitQuickPhrase;
export declare function triggerVisitAction(
  state: PartnerVisitState,
  action: PartnerVisitAction,
): { action: string; ok: boolean; count?: number; mischiefActive?: boolean; syncActive?: boolean };
export declare function slapMischiefCat(state: PartnerVisitState): { hit: boolean; slapCount: number };
export declare function hitSyncCombo(state: PartnerVisitState): {
  combo: number;
  bestCombo: number;
  partnerScore: number;
  milestone: boolean;
};
export declare function stepPartnerVisit(state: PartnerVisitState, dtMs: number): PartnerVisitState;
