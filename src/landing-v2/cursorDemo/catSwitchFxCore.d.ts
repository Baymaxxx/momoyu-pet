export type SwitchCatId = 'black' | 'calico' | 'ragdoll' | 'orange-tabby' | 'tuxedo' | 'siamese';
export type ConcreteSwitchEffectId = 'box_shove' | 'pancake_drop' | 'smoke_poof' | 'yarn_roll' | 'star_flash';
export type SwitchEffectPref = 'random' | ConcreteSwitchEffectId;
export type SwitchPoseMode = 'normal' | 'nap' | 'peek';
export type SwitchAccessorySlot = 'sunglasses' | 'scarf';

export interface SwitchCatMeta {
  id: SwitchCatId;
  name: string;
  subtitle: string;
  tagline: string;
  cursorAnimalId: string | null;
  isOfficialTrio: boolean;
}

export interface ConcreteSwitchEffectMeta {
  id: ConcreteSwitchEffectId;
  label: string;
  badge: string;
  durationMs: number;
  hint: string;
  enterBubble: string;
}

export interface SwitchFxState {
  currentCatId: SwitchCatId;
  fromCatId: SwitchCatId;
  toCatId: SwitchCatId;
  effectPref: SwitchEffectPref;
  activeEffectId: ConcreteSwitchEffectId;
  animating: boolean;
  elapsedMs: number;
  durationMs: number;
  progress: number;
  switchCount: number;
  accessories: {
    sunglasses: boolean;
    scarf: boolean;
  };
  poseMode: SwitchPoseMode;
  bubbleText: string;
  statusText: string;
}

export declare const SWITCH_CATS: readonly SwitchCatMeta[];
export declare const CONCRETE_SWITCH_EFFECTS: readonly ConcreteSwitchEffectMeta[];
export declare const SWITCH_EFFECT_OPTIONS: readonly { id: SwitchEffectPref; label: string; hint: string }[];

export declare function getSwitchCatMeta(id: string): SwitchCatMeta;
export declare function getSwitchEffectMeta(id: string): ConcreteSwitchEffectMeta;
export declare function normalizeSwitchCatId(raw: string): SwitchCatId;
export declare function createSwitchFxState(initialCatId?: string): SwitchFxState;
export declare function setSwitchEffectPref(state: SwitchFxState, pref: SwitchEffectPref): SwitchFxState;
export declare function resolveConcreteEffect(
  pref?: SwitchEffectPref,
  lastEffectId?: string,
  rng?: () => number,
): ConcreteSwitchEffectId;
export declare function pickNextSwitchCatId(currentCatId: SwitchCatId): SwitchCatId;
export declare function triggerCatSwitch(
  state: SwitchFxState,
  targetCatId?: string,
  explicitEffect?: SwitchEffectPref,
  rng?: () => number,
): {
  fromCatId: SwitchCatId;
  toCatId: SwitchCatId;
  effectId: ConcreteSwitchEffectId;
  cursorAnimalId: string | null;
};
export declare function stepSwitchFx(state: SwitchFxState, dtMs: number): SwitchFxState;
export declare function toggleSwitchAccessory(state: SwitchFxState, slot: SwitchAccessorySlot): boolean;
export declare function setSwitchPoseMode(state: SwitchFxState, mode: SwitchPoseMode): SwitchPoseMode;
