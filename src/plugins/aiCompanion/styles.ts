// Scoped styles owned by the「AI 编程搭子」plugin view so leaving the workspace removes them cleanly.
export const AI_COMPANION_STYLES = `
  .ai-comp-tool {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding-bottom: 6px;
  }
  .ai-comp-tool *,
  .ai-comp-tool *::before,
  .ai-comp-tool *::after {
    box-sizing: border-box;
  }
  .ai-comp-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }
  .ai-comp-title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .ai-comp-title-wrap h1 {
    margin: 0;
    font-size: var(--ui-title);
    font-weight: 700;
    color: var(--cp-ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ai-comp-summary-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: var(--ui-count);
    font-weight: 600;
    background: var(--glass-soft);
    color: var(--cp-ink-2);
    flex-shrink: 0;
  }
  .ai-comp-summary-pill.is-live {
    background: var(--cp-green-soft);
    color: var(--cp-green);
  }

  /* 1) 4-State Live Demo Stage */
  .ai-demo-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border-radius: var(--ui-radius);
    background: var(--glass-elev);
    border: 1px solid var(--glass-line);
    box-shadow: var(--cp-card-shadow);
    min-width: 0;
  }
  .ai-demo-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }
  .ai-demo-head strong {
    font-size: var(--ui-body);
    font-weight: 700;
    color: var(--cp-ink);
  }
  .ai-demo-head span {
    font-size: var(--ui-count);
    color: var(--cp-ink-2);
  }
  .ai-stage-preview {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 12px;
    border-radius: 13px;
    background: var(--glass-soft);
    border: 1px solid var(--glass-line);
    min-width: 0;
  }
  .ai-stage-cat {
    width: 48px;
    height: 48px;
    border-radius: 14px;
    background: var(--cp-card);
    border: 1px solid var(--cp-border);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: var(--cp-ink);
  }
  .ai-stage-bubble-col {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
    flex: 1;
  }
  .ai-sim-bubble {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    align-self: flex-start;
    padding: 5px 10px;
    border-radius: 999px;
    background: var(--cp-card);
    border: 1px solid var(--cp-border-strong);
    color: var(--cp-ink);
    font-size: var(--ui-note);
    font-weight: 600;
    box-shadow: 0 2px 8px rgba(15, 23, 42, .06);
    min-width: 0;
  }
  .ai-sim-bubble-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--glass-ico-blue-fg);
  }
  .ai-sim-bubble[data-tone="working"] .ai-sim-bubble-dot { background: var(--glass-ico-blue-fg); }
  .ai-sim-bubble[data-tone="waiting"] .ai-sim-bubble-dot { background: var(--glass-amber-solid); }
  .ai-sim-bubble[data-tone="error"] .ai-sim-bubble-dot { background: var(--cp-red); }
  .ai-sim-bubble[data-tone="done"] .ai-sim-bubble-dot { background: var(--cp-green); }

  .ai-sim-bubble[data-tone="waiting"] {
    border-color: var(--glass-amber-solid);
  }
  .ai-sim-bubble[data-tone="error"] {
    border-color: var(--cp-red);
  }
  .ai-sim-bubble[data-tone="done"] {
    border-color: var(--cp-green);
  }
  .ai-sim-source {
    font-size: var(--ui-count);
    color: var(--cp-ink-2);
    font-weight: 600;
    flex-shrink: 0;
  }
  .ai-sim-text {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ai-stage-hint {
    margin: 0;
    font-size: var(--ui-note);
    color: var(--cp-ink-2);
    line-height: 1.4;
  }
  .ai-demo-pills {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px;
    width: 100%;
  }
  .ai-demo-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-height: 34px;
    padding: 6px 8px;
    border-radius: 999px;
    border: 1px solid var(--cp-border);
    background: var(--cp-card);
    color: var(--cp-ink);
    font-size: var(--ui-note);
    font-weight: 600;
    cursor: pointer;
    transition: transform var(--ui-press), background-color 140ms ease, border-color 140ms ease;
    white-space: nowrap;
    min-width: 0;
  }
  .ai-demo-pill:hover {
    background: var(--glass-elev-hover);
    border-color: var(--cp-border-strong);
  }
  .ai-demo-pill:active {
    transform: scale(.97);
  }
  .ai-demo-pill.is-active {
    background: var(--cp-accent);
    color: var(--cp-accent-fg);
    border-color: transparent;
  }
  .ai-guard-banner {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 10px;
    border-radius: var(--ui-control);
    background: var(--cp-gold-soft);
    color: var(--cp-gold);
    font-size: var(--ui-note);
    line-height: 1.4;
  }

  /* 2) AI Tools Integration Cards */
  .ai-sec-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 2px;
  }
  .ai-sec-head h2 {
    margin: 0;
    font-size: var(--ui-note);
    font-weight: 700;
    color: var(--cp-ink-2);
  }
  .ai-tools-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }
  .ai-tool-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: var(--ui-radius);
    background: var(--glass-elev);
    border: 1px solid var(--glass-line);
    box-shadow: var(--cp-card-shadow);
    min-width: 0;
  }
  .ai-tool-card.is-connected {
    border-color: var(--cp-green);
  }
  .ai-tool-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }
  .ai-tool-ident {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1;
  }
  .ai-tool-name-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    min-width: 0;
  }
  .ai-tool-name-row strong {
    font-size: var(--ui-body);
    font-weight: 700;
    color: var(--cp-ink);
  }
  .ai-status-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: var(--ui-count);
    font-weight: 600;
    flex-shrink: 0;
  }
  .ai-status-badge[data-tone="connected"] {
    background: var(--cp-green-soft);
    color: var(--cp-green);
  }
  .ai-status-badge[data-tone="manual"] {
    background: var(--cp-gold-soft);
    color: var(--cp-gold);
  }
  .ai-status-badge[data-tone="detected"] {
    background: var(--cp-gold-soft);
    color: var(--cp-gold);
  }
  .ai-status-badge[data-tone="missing"] {
    background: var(--glass-soft);
    color: var(--cp-ink-2);
  }
  .ai-cap-tag {
    display: inline-flex;
    align-items: center;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: var(--ui-count);
    font-weight: 600;
    border: 1px solid var(--cp-border);
    background: var(--cp-soft);
    color: var(--cp-ink-2);
    flex-shrink: 0;
  }
  .ai-cap-tag[data-cap="lifecycle"] {
    color: var(--cp-accent-text);
    background: var(--cp-accent-soft);
    border-color: transparent;
  }
  .ai-tool-path {
    font-size: var(--ui-count);
    color: var(--cp-ink-2);
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    overflow-wrap: anywhere;
    line-height: 1.38;
  }
  .ai-tool-detail {
    margin: 0;
    font-size: var(--ui-note);
    color: var(--cp-ink-2);
    line-height: 1.42;
  }

  /* Collapsible preview */
  .ai-preview-toggle {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    align-self: flex-start;
    padding: 3px 0;
    background: transparent;
    border: 0;
    color: var(--cp-accent-text);
    font-size: var(--ui-note);
    font-weight: 600;
    cursor: pointer;
  }
  .ai-preview-toggle:hover {
    text-decoration: underline;
  }
  .ai-preview-box {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
  }
  .ai-code-block {
    margin: 0;
    padding: 9px 10px;
    border-radius: var(--ui-control);
    background: var(--cp-soft);
    border: 1px solid var(--cp-border);
    color: var(--cp-ink);
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: var(--ui-count);
    line-height: 1.48;
    overflow-x: hidden;
    max-width: 100%;
    max-height: 220px;
    overflow-y: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .ai-safety-note {
    display: flex;
    align-items: flex-start;
    gap: 5px;
    font-size: var(--ui-count);
    color: var(--cp-ink-2);
    line-height: 1.4;
  }
  .ai-safety-note svg {
    flex-shrink: 0;
    margin-top: 2px;
  }

  /* Explicit confirmation bar */
  .ai-confirm-box {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border-radius: var(--ui-control);
    background: var(--cp-accent-soft);
    border: 1px solid var(--cp-border-strong);
  }
  .ai-confirm-text {
    margin: 0;
    font-size: var(--ui-note);
    color: var(--cp-ink);
    line-height: 1.42;
    overflow-wrap: anywhere;
  }
  .ai-confirm-acts {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .ai-confirm-acts .cp-btn {
    min-height: 32px;
    padding: 5px 12px;
    font-size: var(--ui-note);
  }

  /* Card bottom action row */
  .ai-tool-acts {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
    padding-top: 2px;
  }
  .ai-tool-acts .cp-btn {
    min-height: 33px;
    padding: 5px 11px;
    font-size: var(--ui-note);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
  }
  .ai-tool-acts .ai-btn-main {
    flex: 1 1 116px;
  }
  .ai-tool-acts .ai-btn-copy {
    flex: 0 1 auto;
  }

  /* 3) Quiet Mode Toggle Card */
  .ai-quiet-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px;
    border-radius: var(--ui-radius);
    background: var(--glass-elev);
    border: 1px solid var(--glass-line);
    box-shadow: var(--cp-card-shadow);
  }
  .ai-quiet-copy {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    flex: 1;
  }
  .ai-quiet-copy strong {
    font-size: var(--ui-body);
    font-weight: 600;
    color: var(--cp-ink);
    line-height: 1.38;
  }
  .ai-quiet-copy small {
    font-size: var(--ui-note);
    color: var(--cp-ink-2);
    line-height: 1.4;
  }

  /* Wide screen (720px+) refinement */
  @media (min-width: 560px) {
    .ai-comp-tool {
      max-width: 660px;
      margin: 0 auto;
      gap: 14px;
    }
    .ai-demo-pills {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .ai-tool-card {
      padding: 14px;
    }
    .ai-tool-acts .ai-btn-main {
      flex: 0 0 auto;
      min-width: 124px;
    }
  }

  /* Standard Dark theme legibility refinement */
  :root[data-momoyu-theme="dark"] .ai-code-block {
    background: rgba(12, 16, 28, .72);
    border-color: rgba(255, 255, 255, .14);
    color: #eef2ff;
  }
  :root[data-momoyu-theme="dark"] .ai-tool-acts .cp-btn:disabled {
    opacity: .72;
    color: rgba(226, 232, 240, .78);
    border-color: rgba(255, 255, 255, .18);
  }

  /* Seaside handcrafted thick-border theme harmony */
  :root[data-momoyu-theme="seaside"] .ai-demo-card,
  :root[data-momoyu-theme="seaside"] .ai-tool-card,
  :root[data-momoyu-theme="seaside"] .ai-quiet-card {
    background: var(--cp-card);
    border: 0;
    box-shadow: var(--cp-card-shadow);
  }
  :root[data-momoyu-theme="seaside"] .ai-stage-preview {
    background: var(--cp-soft);
    border: 1.5px solid var(--cp-ink);
  }
  :root[data-momoyu-theme="seaside"] .ai-demo-pill {
    border: 1.5px solid var(--cp-ink);
    box-shadow: 0 1.5px 0 var(--cp-ink);
  }
  :root[data-momoyu-theme="seaside"] .ai-demo-pill.is-active {
    background: var(--sea-gold);
    color: var(--cp-ink);
    border-color: var(--cp-ink);
    box-shadow: var(--sea-key);
  }
  :root[data-momoyu-theme="seaside"] .ai-cap-tag {
    border: 1.5px solid var(--cp-ink);
    background: var(--cp-soft);
    color: var(--cp-ink);
  }
  :root[data-momoyu-theme="seaside"] .ai-cap-tag[data-cap="lifecycle"] {
    background: #ffedaa;
    color: var(--cp-ink);
    border-color: var(--cp-ink);
  }
  :root[data-momoyu-theme="seaside"] .ai-code-block {
    border: 1.5px solid var(--cp-ink);
  }
  :root[data-momoyu-theme="seaside"] .ai-confirm-box {
    border: 1.5px solid var(--cp-ink);
    background: #ffedaa;
  }
  :root[data-momoyu-theme="seaside"] .ai-tool-acts .cp-btn {
    border: 1.5px solid var(--cp-ink);
    background: var(--cp-card);
    color: var(--cp-ink);
    box-shadow: 0 1.5px 0 var(--cp-ink);
  }
  :root[data-momoyu-theme="seaside"] .ai-tool-acts .cp-btn.primary {
    background: var(--sea-gold);
    color: var(--cp-ink);
    border-color: var(--cp-ink);
    box-shadow: var(--sea-key);
  }
  :root[data-momoyu-theme="seaside"] .ai-tool-acts .cp-btn:disabled {
    opacity: 1;
    background: #ebe5d8;
    color: #4a4338;
    border: 1.5px solid rgba(36, 32, 26, .48);
    box-shadow: none;
    cursor: not-allowed;
  }

  /* Starlight dark tactile theme harmony */
  :root[data-momoyu-theme="starlight"] .ai-demo-card,
  :root[data-momoyu-theme="starlight"] .ai-tool-card,
  :root[data-momoyu-theme="starlight"] .ai-quiet-card {
    background: var(--cp-card);
    border: 1px solid rgba(176, 198, 248, .26);
    box-shadow: var(--star-card-shadow);
  }
  :root[data-momoyu-theme="starlight"] .ai-tool-card.is-connected {
    border-color: var(--cp-green);
  }
  :root[data-momoyu-theme="starlight"] .ai-stage-preview {
    background: #141b30;
    border: 1.5px solid var(--star-outline);
  }
  :root[data-momoyu-theme="starlight"] .ai-demo-pill {
    background: #232d4e;
    border: 1.5px solid var(--star-outline);
    box-shadow: 0 1.5px 0 var(--star-outline);
    color: var(--cp-ink);
  }
  :root[data-momoyu-theme="starlight"] .ai-demo-pill.is-active {
    background: var(--star-gold);
    color: #14192b;
    border-color: var(--star-outline);
    box-shadow: var(--star-key);
  }
  :root[data-momoyu-theme="starlight"] .ai-cap-tag {
    background: #1b2442;
    border-color: rgba(176, 198, 248, .28);
    color: #dbe6ff;
  }
  :root[data-momoyu-theme="starlight"] .ai-cap-tag[data-cap="lifecycle"] {
    background: rgba(255, 211, 90, .18);
    color: var(--star-gold);
    border-color: rgba(255, 211, 90, .42);
  }
  :root[data-momoyu-theme="starlight"] .ai-code-block {
    background: #0f1426;
    border: 1px solid rgba(176, 198, 248, .24);
    color: #e6ecf8;
  }
  :root[data-momoyu-theme="starlight"] .ai-confirm-box {
    background: #263052;
    border: 1.5px solid var(--star-gold);
  }
  :root[data-momoyu-theme="starlight"] .ai-tool-acts .cp-btn:disabled {
    opacity: .72;
    color: #b4c3e8;
    border-color: rgba(176, 198, 248, .26);
  }
`;
