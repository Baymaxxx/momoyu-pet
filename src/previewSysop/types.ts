import { createEmptyLoadout, type AccessoryLoadout } from '../wardrobeTypes';

export type PreviewCatId = 'black' | 'calico' | 'ragdoll';

export type PreviewAccessoryId = 'none' | 'bucket-hat' | 'friday-shades' | 'red-bowtie';

export type TrashSweepMode = 'normal' | 'bulk';

export interface CatPersonalityProfile {
  id: PreviewCatId;
  name: string;
  normalBubble: string;
  bulkBubble: string;
  /** 收尾性格微动作标签：黑米高冷昂首眯眼，花卷得意歪头晃耳，奶盖软糯呼气甩尾 */
  finisherStyle: 'cool' | 'playful' | 'soft';
  /** 猫咪光标在 cats.png 精灵图中的行组索引（每组 48 帧） */
  cursorRowGroup: 0 | 1 | 2;
}

export const CAT_PROFILES: Record<PreviewCatId, CatPersonalityProfile> = {
  black: {
    id: 'black',
    name: '黑米',
    normalBubble: '干净了。',
    bulkBubble: '全清了。',
    finisherStyle: 'cool',
    cursorRowGroup: 0,
  },
  calico: {
    id: 'calico',
    name: '花卷',
    normalBubble: '统统退散！',
    bulkBubble: '爽翻啦！',
    finisherStyle: 'playful',
    cursorRowGroup: 1,
  },
  ragdoll: {
    id: 'ragdoll',
    name: '奶盖',
    normalBubble: '呼～清爽啦',
    bulkBubble: '哇全空啦～',
    finisherStyle: 'soft',
    cursorRowGroup: 2,
  },
};

export function buildPreviewLoadout(accessoryId: PreviewAccessoryId): AccessoryLoadout {
  const base = createEmptyLoadout();
  switch (accessoryId) {
    case 'bucket-hat':
      return { ...base, headTop: 'bucket-hat' };
    case 'friday-shades':
      return { ...base, face: 'friday-shades' };
    case 'red-bowtie':
      return { ...base, neck: 'red-bowtie' };
    case 'none':
    default:
      return base;
  }
}

export interface TrashSweepTriggerPayload {
  mode: TrashSweepMode;
  catId: PreviewCatId;
  fileCount: number;
  /** 废纸篓中心在舞台坐标系中的位置，用于纸团与微尘飞出起点 */
  trashOrigin: { x: number; y: number };
  /** 慢放倍率，默认 1.0，慢放细看为 0.5 */
  playbackRate: number;
}
