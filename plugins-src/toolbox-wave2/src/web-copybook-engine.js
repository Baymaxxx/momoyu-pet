export {
  COPYBOOK_MARGIN_MM,
  COPYBOOK_MODES,
  COPYBOOK_SAMPLES,
  DENSITY_LEVELS,
  ENGLISH_LINE_PALETTES,
  GRID_COLOR_PRESETS,
  TRACE_OPACITY_LEVELS,
  buildCopybookPages,
  createDefaultCopybookState,
  normalizeCopybookState,
} from './copybook-studio/copybookModel.js';
export {
  exportCopybookA4PdfBlob,
  exportCopybookA4PdfBytes,
  renderCopybookPageToCanvas,
} from './copybook-studio/copybookRenderer.js';
export { todayStamp } from '../../toolbox-wave1/src/shared/canvasKit.js';
