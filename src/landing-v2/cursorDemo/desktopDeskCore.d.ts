export type DeskItemKind = 'folder' | 'file' | 'trash';
export type DeskFileType = 'note' | 'image';
export type DeskTone = 'gold' | 'sky' | 'cream' | 'peach' | 'ink';

export interface DeskChildFile {
  id: string;
  title: string;
  fileType: DeskFileType;
  tone: DeskTone;
  preview: string;
}

export interface DeskItem {
  id: string;
  kind: DeskItemKind;
  title: string;
  tone: DeskTone;
  nx: number;
  ny: number;
  fileType?: DeskFileType;
  preview?: string;
  children: DeskChildFile[];
}

export interface DeskState {
  openItemId: string | null;
  items: DeskItem[];
}

export declare function createInitialDeskState(): DeskState;
export declare function canAcceptDrop(draggedItem: DeskItem | undefined, targetItem: DeskItem | undefined): boolean;
export declare function findDropTarget(
  items: DeskItem[],
  draggedId: string,
  px: number,
  py: number,
  stageW: number,
  stageH: number,
  hitRadius?: number,
): DeskItem | null;
export declare function moveFileIntoContainer(
  state: DeskState,
  fileId: string,
  containerId: string,
): { ok: boolean; movedFile?: DeskItem; container?: DeskItem; state: DeskState };
export declare function popFileOutOfContainer(
  state: DeskState,
  containerId: string,
  childId: string,
): { ok: boolean; popped?: DeskItem; container?: DeskItem; state: DeskState };
export declare function emptyTrashInState(state: DeskState): { emptiedCount: number; state: DeskState };
export declare function refillTrashInState(state: DeskState): { refilled: boolean; state: DeskState };
