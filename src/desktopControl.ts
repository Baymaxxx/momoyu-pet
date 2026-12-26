import { icon, type IconName } from './ui/icons';

/** Strip decorations from translated controls only, never from chat content. */
export function cleanStageLabel(text: string): string {
  return text.replace(/[\u231b\u26a0\u2713\u2715\u2728\ufe0f\u{1f300}-\u{1faff}]/gu, '').trim();
}

/** Counters refresh frequently. Keep the SVG and only replace changed text. */
export function setStageControl(el: HTMLElement, glyph: IconName, text = ''): void {
  if (el.dataset.stageGlyph !== glyph) {
    el.innerHTML = icon(glyph, 14);
    el.dataset.stageGlyph = glyph;
  }
  const label = cleanStageLabel(text);
  const caption = label ? ' ' + label : '';
  if (el.textContent !== caption) {
    if (el.lastChild?.nodeType === Node.TEXT_NODE) el.lastChild.nodeValue = caption;
    else if (caption) el.appendChild(document.createTextNode(caption));
  }
}
