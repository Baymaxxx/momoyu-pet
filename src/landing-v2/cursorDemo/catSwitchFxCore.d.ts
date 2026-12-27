export type SwitchCatId = 'black' | 'calico' | 'ragdoll' | 'orange-tabby' | 'tuxedo' | 'siamese';

export type ConcreteSwitchEffectId =
  | 'box_shove'
  | 'pancake_drop'
  | 'handover-flat-black-calico'
  | 'handover-flat-ragdoll-black';

export type SwitchEffectPref = 'random' | ConcreteSwitchEffectId;
export type SwitchAccessorySlot = 'sunglasses' | 'headphones' | 'scarf';
export type SwitchKeyboardTheme = 'white' | 'matcha' | 'dark';
export type SwitchPoseMode = 'normal' | 'nap' | 'peek';

export interface SwitchCatMeta {
  id: SwitchCatId;
  name: string;
  subtitle: string;
  tagline: string;
  cursorAnimalId: string | null;
  isOfficialTrio: boolean;
  greetLine: string;
}

export interface SwitchEffectMeta {
  id: ConcreteSwitchEffectId;
  kind: 'comedy_gag' | 'atlas_pack';
  packId: string | null;
  featuredPair: [SwitchCatId, SwitchCatId] | null;
  winnerCatId: SwitchCatId | null;
  label: string;
  shortLabel: string;
  badge: string;
  durationMs: number;
  sfxFile: string;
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
  loadingFx: boolean;
  elapsedMs: number;
  durationMs: number;
  progress: number;
  switchCount: number;
  accessories: {
    sunglasses: boolean;
    headphones: boolean;
    scarf: boolean;
  };
  keyboardTheme: SwitchKeyboardTheme;
  poseMode: SwitchPoseMode;
  bubbleText: string;
  statusText: string;
}

export declare const SWITCH_CATS: SwitchCatMeta[];
export declare const CONCRETE_SWITCH_EFFECTS: SwitchEffectMeta[];
export declare const SWITCH_EFFECT_OPTIONS: Array<{
  id: SwitchEffectPref;
  label: string;
  hint: string;
}>;
export declare const SWITCH_KEYBOARD_THEMES: Array<{
  id: SwitchKeyboardTheme;
  label: string;
}>;

export declare function getSwitchCatMeta(id: string): SwitchCatMeta;
export declare function getSwitchEffectMeta(id: string): SwitchEffectMeta;
export declare function normalizeSwitchCatId(raw: string): SwitchCatId;
export declare function createSwitchFxState(initialCatId?: string): SwitchFxState;
export declare function setSwitchEffectPref(state: SwitchFxState, pref: SwitchEffectPref): SwitchFxState;
export declare function resolveConcreteEffect(
  pref: SwitchEffectPref | undefined,
  lastEffectId: ConcreteSwitchEffectId | undefined,
  fromCatId?: string,
  toCatId?: string,
  rng?: () => number,
): ConcreteSwitchEffectId;
export declare function pickNextSwitchCatId(currentCatId: string): SwitchCatId;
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
export declare function finishSwitchFx(state: SwitchFxState): SwitchFxState;
export declare function stepSwitchFx(state: SwitchFxState, dtMs: number): SwitchFxState;
export declare function toggleSwitchAccessory(state: SwitchFxState, slot: SwitchAccessorySlot): boolean;
export declare function cycleSwitchKeyboardTheme(state: SwitchFxState): SwitchKeyboardTheme;
export declare function setSwitchPoseMode(state: SwitchFxState, mode: SwitchPoseMode): SwitchPoseMode;
