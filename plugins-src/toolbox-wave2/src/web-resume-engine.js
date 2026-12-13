export {
  RESUME_TEMPLATES,
  createCampusResumePreset,
  createExperiencedResumePreset,
  normalizeResumeState,
} from './resume-studio/resumeModel.js';
export {
  computeAutoFitCompactLevel,
  exportResumeA4PdfBlob,
  exportResumeA4PdfBytes,
  layoutResumeOnA4,
  renderResumeA4Canvas,
} from './resume-studio/resumeRenderer.js';
export { todayStamp } from '../../toolbox-wave1/src/shared/canvasKit.js';
