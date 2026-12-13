/**
 * 摸摸鱼百宝箱 P0 实用道具统一暖纸样式与精致小矢量图标
 * 100% 消费 src/companion.css 的 --cp-* CSS 变量，无缝适配明暗双主题，零写死色值。
 */

export const LOCK_SVG_11 = `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true" style="flex-shrink:0;"><rect x="3" y="7" width="10" height="7.5" rx="2.2" stroke="currentColor" stroke-width="1.7"/><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;

export const PAW_DROP_SVG = `<svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true" class="tbx-drop-icon"><rect x="7" y="10" width="28" height="24" rx="5.5" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.2"/><path d="M11 28.5l6.5-6.8 5.2 5.2 4-3.8 5.3 5.4" stroke="var(--cp-ink-2)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15.5" cy="17.5" r="2.2" fill="var(--cp-gold)"/><ellipse cx="33" cy="33" rx="6.2" ry="5" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="2"/><circle cx="27.2" cy="25.8" r="2.2" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.7"/><circle cx="32.8" cy="23.8" r="2.3" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.7"/><circle cx="38.2" cy="26.2" r="2.1" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.7"/></svg>`;

export const PDF_DROP_SVG = `<svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true" class="tbx-drop-icon"><rect x="13" y="8" width="24" height="31" rx="4.5" fill="var(--cp-soft-hover)" stroke="var(--cp-ink-2)" stroke-width="2"/><rect x="9" y="12" width="24" height="30" rx="4.5" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.2"/><path d="M14.5 21h13M14.5 26.5h10M14.5 32h7" stroke="var(--cp-ink-2)" stroke-width="2" stroke-linecap="round"/><path d="M27 7.5c0-1.8 1.5-3 3.2-3s3.2 1.2 3.2 3v7.5c0 1.4-1.1 2.4-2.4 2.4s-2.4-1-2.4-2.4V9.5" stroke="var(--cp-accent)" stroke-width="2.2" stroke-linecap="round"/><rect x="14" y="34" width="14" height="5.5" rx="2" fill="var(--cp-accent-soft)"/></svg>`;

const STYLE_ID = 'momoyu-toolbox-p0-styles';

export const TOOLBOX_P0_CSS = `
.tbx-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
  color: var(--cp-ink);
}
.tbx-root *, .tbx-root *::before, .tbx-root *::after {
  box-sizing: border-box;
}
.tbx-trust-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--cp-green-soft);
  color: var(--cp-green);
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  border: none;
  font-family: inherit;
}
.tbx-mode-bar {
  padding: 3px;
  border-radius: 999px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 3px;
  width: 100%;
}
.tbx-mode-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  padding: 5px 2px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
}
.tbx-mode-btn:hover {
  color: var(--cp-ink);
}
.tbx-mode-btn.active {
  background: var(--cp-card);
  color: var(--cp-ink);
  box-shadow: var(--cp-card-shadow);
}
.tbx-dropzone {
  min-height: 142px;
  border: 1.5px dashed var(--cp-border-strong);
  background: var(--cp-soft);
  border-radius: 15px;
  padding: 16px 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, transform 0.15s ease;
}
.tbx-dropzone:hover {
  border-color: var(--cp-accent);
  background: var(--cp-soft-hover);
}
.tbx-dropzone.dragover {
  border: 2px solid var(--cp-accent);
  background: var(--cp-accent-soft);
}
.tbx-dropzone.dragover .tbx-drop-icon {
  transform: scale(1.06);
}
.tbx-drop-icon {
  transition: transform 0.16s cubic-bezier(0.22, 1.15, 0.36, 1);
}
.tbx-drop-title {
  font-size: 12.5px;
  font-weight: 750;
  color: var(--cp-ink);
  line-height: 1.35;
}
.tbx-drop-sub {
  font-size: 11px;
  color: var(--cp-ink-2);
  line-height: 1.4;
}
.tbx-compact-bar {
  height: 36px;
  border: 1px dashed var(--cp-border-strong);
  background: var(--cp-soft);
  border-radius: 11px;
  padding: 0 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  transition: border-color 0.15s ease, background 0.15s ease;
}
.tbx-compact-bar.dragover {
  border: 1.5px solid var(--cp-accent);
  background: var(--cp-accent-soft);
}
.tbx-compact-add {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink);
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  padding: 4px 2px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  min-width: 0;
  flex: 1;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
}
.tbx-ellipsis-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tbx-chip-sep {
  width: 1px;
  height: 14px;
  background: var(--cp-border-strong);
  margin: 0 2px;
  flex-shrink: 0;
}
.tbx-compact-clear {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  padding: 3px 6px;
  border-radius: 7px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.tbx-compact-clear:hover {
  background: var(--cp-soft-hover);
  color: var(--cp-red);
}
.tbx-card {
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  border-radius: 16px;
  padding: 10px 11px;
  box-shadow: var(--cp-card-shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.tbx-chips-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}
.tbx-chip {
  appearance: none;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  padding: 4px 9px;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.13s ease;
}
.tbx-chip:hover {
  background: var(--cp-soft-hover);
  color: var(--cp-ink);
}
.tbx-chip.active {
  background: var(--cp-accent-soft);
  border-color: var(--cp-accent);
  color: var(--cp-ink);
  font-weight: 750;
}
.tbx-input {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink);
  border-radius: 10px;
  padding: 6px 9px;
  font: inherit;
  font-size: 12px;
  outline: none;
}
.tbx-input:focus {
  border-color: var(--cp-accent);
  background: var(--cp-card);
}
.tbx-input::placeholder {
  color: var(--cp-ink-2);
  opacity: 0.78;
}
.tbx-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 178px;
  overflow-y: auto;
  padding-right: 2px;
}
.tbx-item-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 7px;
  border-radius: 11px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  min-width: 0;
}
.tbx-thumb-36 {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
}
.tbx-item-meta {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tbx-item-name {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--cp-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tbx-item-sub {
  font-size: 10.5px;
  color: var(--cp-ink-2);
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  font-variant-numeric: tabular-nums;
}
.tbx-tag-green {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--cp-green-soft);
  color: var(--cp-green);
  font-size: 10px;
  font-weight: 750;
  white-space: nowrap;
}
.tbx-tag-gold {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--cp-gold-soft);
  color: var(--cp-gold);
  font-size: 10px;
  font-weight: 750;
  white-space: nowrap;
}
.tbx-tag-soft {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  color: var(--cp-ink-2);
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}
.tbx-icon-mini {
  appearance: none;
  border: 1px solid var(--cp-border);
  background: var(--cp-card);
  color: var(--cp-ink-2);
  width: 24px;
  height: 24px;
  border-radius: 7px;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.tbx-icon-mini:hover {
  background: var(--cp-soft-hover);
  color: var(--cp-ink);
}
.tbx-preview-box {
  width: 100%;
  min-height: 120px;
  max-height: 184px;
  border-radius: 12px;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  position: relative;
  padding: 6px;
}
.tbx-preview-canvas {
  max-width: 100%;
  max-height: 170px;
  border-radius: 8px;
  display: block;
  box-shadow: var(--cp-card-shadow);
}
.tbx-order-strip {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 2px 0;
}
.tbx-order-chip {
  flex-shrink: 0;
  width: 64px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  border-radius: 10px;
  padding: 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.tbx-order-chip img {
  width: 54px;
  height: 40px;
  border-radius: 6px;
  object-fit: cover;
  display: block;
}
.tbx-order-acts {
  display: flex;
  gap: 2px;
  width: 100%;
  justify-content: center;
}
.tbx-order-acts button {
  appearance: none;
  border: none;
  background: var(--cp-card);
  color: var(--cp-ink-2);
  width: 16px;
  height: 16px;
  border-radius: 4px;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}
.tbx-order-acts button:hover {
  color: var(--cp-ink);
  background: var(--cp-soft-hover);
}
.tbx-result-banner {
  border-radius: 12px;
  padding: 8px 10px;
  background: var(--cp-green-soft);
  border: 1px solid var(--cp-border);
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.tbx-result-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 750;
  color: var(--cp-ink);
  font-variant-numeric: tabular-nums;
}
.tbx-result-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--cp-card);
  overflow: hidden;
}
.tbx-result-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--cp-green);
  transition: width 0.25s ease;
}
.tbx-notice-warn {
  border-radius: 11px;
  padding: 7px 9px;
  background: var(--cp-gold-soft);
  color: var(--cp-ink);
  font-size: 11px;
  line-height: 1.42;
}
.tbx-notice-err {
  border-radius: 11px;
  padding: 8px 10px;
  background: var(--cp-red-soft);
  color: var(--cp-red);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.45;
}
.tbx-actions-row {
  display: flex;
  gap: 7px;
  width: 100%;
}
.tbx-actions-row .cp-btn {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tbx-actions-row .tbx-btn-grow {
  flex: 1;
  min-width: 0;
}
.tbx-progress-wrap {
  position: relative;
  overflow: hidden;
}
.tbx-progress-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: var(--cp-accent-hover);
  opacity: 0.35;
  transition: width 0.16s ease;
  pointer-events: none;
}
.tbx-page-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
  max-height: 218px;
  overflow-y: auto;
  padding: 2px;
}
.tbx-page-card {
  position: relative;
  border-radius: 11px;
  border: 1.5px solid var(--cp-border);
  background: var(--cp-soft);
  padding: 5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: grab;
  transition: border-color 0.14s ease, opacity 0.14s ease, transform 0.14s ease;
  min-width: 0;
}
.tbx-page-card.selected {
  border-color: var(--cp-accent);
  background: var(--cp-card);
}
.tbx-page-card.dimmed {
  opacity: 0.46;
}
.tbx-page-card.drag-over {
  border-color: var(--cp-accent);
  transform: scale(1.03);
}
.tbx-page-thumb-wrap {
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: 7px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.tbx-page-thumb-wrap img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  transition: transform 0.16s ease;
}
.tbx-page-skel {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--cp-ink-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.tbx-page-num {
  position: absolute;
  top: 4px;
  left: 4px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--cp-ink);
  color: var(--cp-paper);
  font-size: 9.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-variant-numeric: tabular-nums;
}
.tbx-page-check {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: 1.5px solid var(--cp-border-strong);
  background: var(--cp-card);
  color: var(--cp-accent-fg);
  font-size: 10px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.tbx-page-card.selected .tbx-page-check {
  background: var(--cp-accent);
  border-color: var(--cp-accent);
}
.tbx-page-foot {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
}
.tbx-page-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  flex-shrink: 0;
}
.tbx-page-ctrls {
  display: flex;
  gap: 2px;
}
.tbx-page-ctrl {
  appearance: none;
  border: none;
  background: var(--cp-card);
  color: var(--cp-ink-2);
  width: 17px;
  height: 17px;
  border-radius: 5px;
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.tbx-page-ctrl:hover {
  background: var(--cp-soft-hover);
  color: var(--cp-ink);
}
.tbx-link-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  color: var(--cp-ink-2);
}
.tbx-text-links {
  display: inline-flex;
  gap: 7px;
  flex-shrink: 0;
}
.tbx-text-link {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink);
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  padding: 0;
  cursor: pointer;
  white-space: nowrap;
}
.tbx-text-link:hover {
  color: var(--cp-accent);
}
.tbx-subtoggle {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 3px;
  border-radius: 11px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
}
.tbx-subtoggle button {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  padding: 5px 6px;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
}
.tbx-subtoggle button.active {
  background: var(--cp-card);
  color: var(--cp-ink);
  box-shadow: var(--cp-card-shadow);
}
.tbx-wm-preview-wrap {
  position: relative;
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  padding: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 108px;
  max-height: 142px;
  overflow: hidden;
}
.tbx-wm-preview-wrap canvas {
  max-width: 100%;
  max-height: 128px;
  border-radius: 7px;
  box-shadow: var(--cp-card-shadow);
  display: block;
}
.tbx-hint-line {
  font-size: 10.5px;
  color: var(--cp-ink-2);
  line-height: 1.4;
}
`;

export function injectToolboxStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = TOOLBOX_P0_CSS;
  document.head.appendChild(style);
}
