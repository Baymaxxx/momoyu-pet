export interface RoomFurnitureItem {
  id: string;
  type: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
}

export interface RoomState {
  schemaVersion: number;
  presetId: string;
  title: string;
  roomW: number;
  roomH: number;
  door: { wall: 'top' | 'right' | 'bottom' | 'left'; offsetM: number; widthM: number; swingDir: string };
  window: { wall: 'top' | 'right' | 'bottom' | 'left'; offsetM: number; widthM: number };
  items: RoomFurnitureItem[];
  cat: { visible: boolean; breed: 'black' | 'ragdoll' | 'calico'; x: number; y: number };
  selectedId: string | null;
  showSignature: boolean;
}

export interface RoomEvalResult {
  ok: boolean;
  areaSqm: number;
  usedArea: number;
  freeRatioPct: number;
  doorConflictIds: Set<string>;
  overlapIds: Set<string>;
  narrowIds: Set<string>;
  warnings: Array<{ level: string; kind: string; itemIds: string[]; gapCm?: number; text: string }>;
  minWalkAisleCm: number | null;
  summaryText: string;
}

export interface RoomViewportTransform {
  originX: number;
  originY: number;
  pxPerM: number;
  roomPxW: number;
  roomPxH: number;
  evalRes: RoomEvalResult;
}

export const APPROVED_WAVE2_BREEDS: Array<{ id: 'black' | 'ragdoll' | 'calico'; name: string; shortName: string; badge: string }>;
export const FURNITURE_CATALOG: Array<{ type: string; name: string; shortName: string; w: number; h: number; group: string }>;
export const ROOM_PRESETS: Array<{ id: string; label: string; subtitle: string; roomW: number; roomH: number }>;
export const CAT_LENGTH_M: number;
export const GRID_SNAP_M: number;

export function lockToApprovedBreed(breedId?: string, fallback?: string): 'black' | 'ragdoll' | 'calico';
export function createRoomPreset(presetId?: string): RoomState;
export function normalizeRoomState(raw: unknown): RoomState;
export function evaluateRoomLayout(room: RoomState): RoomEvalResult;
export function addFurnitureItem(room: RoomState, catalogType: string): RoomState;
export function rotateFurnitureItem(room: RoomState, itemId: string): RoomState;
export function snapM(v: number, step?: number): number;
export function renderRoomInteractiveCanvas(
  canvas: HTMLCanvasElement,
  room: RoomState,
  opts?: { compact?: boolean; catArtMap?: Record<string, string>; catImageSrc?: string },
): Promise<RoomViewportTransform | null>;
export function renderRoomBlueprintExportCanvas(
  canvas: HTMLCanvasElement,
  room: RoomState,
  opts?: { catArtMap?: Record<string, string>; catImageSrc?: string },
): Promise<void>;
export function exportRoomBlueprintPngBlob(
  room: RoomState,
  opts?: { catArtMap?: Record<string, string>; catImageSrc?: string },
): Promise<Blob>;
export function todayStamp(d?: Date): string;
