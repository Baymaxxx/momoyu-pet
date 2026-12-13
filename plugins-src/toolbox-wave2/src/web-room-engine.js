export {
  APPROVED_WAVE2_BREEDS,
  getApprovedBreedMeta,
  lockToApprovedBreed,
} from './shared/brandCats.js';
export {
  AISLE_WARN_MIN_M,
  CAT_LENGTH_M,
  FURNITURE_CATALOG,
  GRID_SNAP_M,
  ROOM_PRESETS,
  addFurnitureItem,
  computeSelectedClearances,
  createRoomPreset,
  evaluateRoomLayout,
  normalizeRoomState,
  rotateFurnitureItem,
  snapM,
} from './room-layout-sim/roomModel.js';
export {
  exportRoomBlueprintPngBlob,
  renderRoomBlueprintExportCanvas,
  renderRoomInteractiveCanvas,
} from './room-layout-sim/roomCanvas.js';
export { todayStamp } from '../../toolbox-wave1/src/shared/canvasKit.js';
