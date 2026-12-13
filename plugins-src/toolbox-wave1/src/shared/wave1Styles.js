/**
 * 第 1 波百宝箱 Layer C 插件共享奶油暖纸窄窗样式（strict 344px 适配 + 明暗双主题 --cp-* 变量）
 */

const STYLE_ID = 'momoyu-wave1-plugin-styles';

export function injectWave1Styles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.cp-body:has(.w1-shell) {
  overflow: hidden !important;
  padding-bottom: 0 !important;
}
.w1-root {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--cp-ink);
  font-size: 12px;
}
.w1-shell {
  height: 100%;
  min-height: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--cp-ink);
  font-size: 12px;
}
.w1-scroll-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 12px;
  padding-right: 1px;
}
.w1-scroll-body::-webkit-scrollbar {
  width: 4px;
}
.w1-scroll-body::-webkit-scrollbar-thumb {
  background: var(--cp-scroll, rgba(114, 86, 56, 0.22));
  border-radius: 999px;
}
.w1-nowrap {
  white-space: nowrap !important;
  flex-shrink: 0 !important;
}
.w1-trust-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(44, 143, 93, 0.12);
  color: #1f6f46;
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
}
[data-momoyu-theme="dark"] .w1-trust-pill,
[data-momoyu-theme="midnight"] .w1-trust-pill,
[data-momoyu-theme="forest"] .w1-trust-pill {
  color: #6ce0a2;
  background: rgba(69, 196, 134, 0.16);
}
.w1-trust-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #2c8f5d;
  flex-shrink: 0;
}
.w1-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 12px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
}
.w1-tabs.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.w1-tabs.cols-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.w1-tab {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-2);
  padding: 5px 4px;
  border-radius: 9px;
  font: inherit;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms ease, color 140ms ease;
}
.w1-tab.active {
  background: var(--cp-card);
  color: var(--cp-ink);
  box-shadow: 0 2px 6px rgba(62, 40, 18, 0.08);
}
.w1-input,
.w1-textarea,
.w1-select {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink);
  border-radius: 10px;
  padding: 6px 9px;
  font: inherit;
  font-size: 12px;
  line-height: 1.45;
  outline: none;
  transition: border-color 140ms ease, background 140ms ease;
}
.w1-input:focus,
.w1-textarea:focus,
.w1-select:focus {
  border-color: var(--cp-accent);
  background: var(--cp-card);
}
.w1-textarea {
  resize: vertical;
  min-height: 92px;
}
.w1-field-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.w1-field-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--cp-ink-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.w1-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.w1-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.w1-preview-wrap {
  width: 100%;
  border-radius: 14px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  padding: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.w1-preview-canvas {
  width: 100%;
  max-width: 170px;
  aspect-ratio: 3 / 4;
  border-radius: 10px;
  display: block;
  box-shadow: 0 8px 20px rgba(62, 40, 18, 0.10);
  background: #faf6ef;
}
.w1-act-bar {
  flex-shrink: 0;
  display: flex;
  gap: 6px;
  width: 100%;
  padding: 8px 0 9px;
  background: var(--cp-paper, #faf6ef);
  border-top: 1px solid var(--cp-border-strong);
}
.w1-act-bar .cp-btn {
  flex: 1;
  min-width: 0;
}
.w1-task-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 11px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  transition: border-color 140ms ease, background 140ms ease;
}
.w1-task-row.done {
  border-color: rgba(228, 104, 53, 0.34);
  background: rgba(228, 104, 53, 0.08);
}
.w1-check-btn {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  border: 1.5px solid var(--cp-border-strong);
  background: var(--cp-card);
  color: transparent;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  cursor: pointer;
  padding: 0;
  transition: all 140ms ease;
}
.w1-task-row.done .w1-check-btn {
  background: var(--cp-accent);
  border-color: var(--cp-accent);
  color: #ffffff;
}
.w1-task-main {
  flex: 1;
  min-width: 0;
}
.w1-task-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--cp-ink);
  word-break: break-word;
}
.w1-task-row.done .w1-task-title {
  text-decoration: line-through;
  opacity: 0.72;
}
.w1-task-meta {
  font-size: 10.5px;
  color: var(--cp-ink-2);
  margin-top: 1px;
}
.w1-icon-del {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-ink-3, var(--cp-ink-2));
  width: 22px;
  height: 22px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  flex-shrink: 0;
}
.w1-icon-del:hover {
  background: rgba(114, 86, 56, 0.12);
  color: var(--cp-ink);
}
.w1-ten-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 5px;
}
.w1-ten-cell {
  appearance: none;
  border: 1px dashed var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  border-radius: 10px;
  padding: 6px 2px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font: inherit;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 140ms ease;
}
.w1-ten-cell.stamped {
  border-style: solid;
  border-color: rgba(228, 104, 53, 0.45);
  background: rgba(228, 104, 53, 0.12);
  color: #b84417;
}
.w1-matrix-36 {
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  gap: 4px;
}
.w1-m36-dot {
  appearance: none;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  height: 24px;
  border-radius: 6px;
  font: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  padding: 0;
}
.w1-m36-dot.active {
  border-color: var(--cp-accent);
  box-shadow: 0 0 0 1.5px rgba(228, 104, 53, 0.25);
  color: var(--cp-ink);
}
.w1-m36-dot.lv1 { background: rgba(228, 104, 53, 0.16); color: #9a3914; }
.w1-m36-dot.lv2 { background: rgba(228, 104, 53, 0.36); color: #6e260c; }
.w1-m36-dot.lv3 { background: #e46835; color: #ffffff; border-color: #e46835; }
.w1-item-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 72px 22px;
  gap: 4px;
  align-items: center;
}
.w1-swatch-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.w1-swatch-grid-4 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.w1-swatch-grid-4 .w1-swatch {
  justify-content: center;
  padding: 5px 8px;
  font-size: 11px;
}
.w1-swatch {
  appearance: none;
  border: 1.5px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink);
  border-radius: 999px;
  padding: 3px 7px;
  font: inherit;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.w1-swatch.active {
  border-color: var(--cp-accent);
  background: var(--cp-card);
  color: var(--cp-accent);
}
.w1-swatch-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid rgba(114, 86, 56, 0.28);
  flex-shrink: 0;
}
.w1-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 6px;
}
.w1-pager-txt {
  font-size: 11px;
  font-weight: 700;
  color: var(--cp-ink-2);
  font-variant-numeric: tabular-nums;
}
`;
  document.head.appendChild(style);
}
