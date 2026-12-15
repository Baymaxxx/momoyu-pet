/**
 * Warm-line SVG icons exclusively for the Partner Sticker Picker,
 * Collection Manager, Chat Bubble Actions, and Desktop Morph Stage.
 * Hard red line: ZERO system color emojis anywhere.
 */

export const STICKER_ICONS = {
  /** Cute 2px warm-line cat-smile icon for #btn-sticker-picker */
  catFace: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10.5V5.4a.9.9 0 0 1 1.5-.65L9.6 7.5a9.4 9.4 0 0 1 4.8 0l3.1-2.75a.9.9 0 0 1 1.5.65v5.1c1.2 1.4 1.8 3.1 1.8 4.8 0 3.7-3.9 6.2-8.8 6.2s-8.8-2.5-8.8-6.2c0-1.7.6-3.4 1.8-4.8Z"/><circle cx="9.2" cy="13.2" r="1" fill="currentColor" stroke="none"/><circle cx="14.8" cy="13.2" r="1" fill="currentColor" stroke="none"/><path d="M10.2 16.2c.65.65 1.25.85 1.8.85s1.15-.2 1.8-.85"/></svg>`,

  /** Warm-line star outline (unfavorited) */
  starOutline: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.65 5.36 5.92.86-4.28 4.18 1.01 5.9L12 16.72 6.7 19.5l1.01-5.9-4.28-4.18 5.92-.86L12 3.2Z"/></svg>`,

  /** Warm-gold solid star (favorited) */
  starFilled: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.65 5.36 5.92.86-4.28 4.18 1.01 5.9L12 16.72 6.7 19.5l1.01-5.9-4.28-4.18 5.92-.86L12 3.2Z"/></svg>`,

  /** Large empty-state warm-line star illustration */
  emptyStarArt: `<svg width="34" height="34" viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="var(--cp-soft)" stroke="var(--cp-border-strong)" stroke-width="1.5" stroke-dasharray="3 3"/><path d="M20 9.5l2.8 5.65 6.23.9-4.51 4.4 1.06 6.2L20 23.72l-5.58 2.93 1.06-6.2-4.51-4.4 6.23-.9L20 9.5Z" fill="var(--cp-gold-soft)" stroke="var(--cp-gold)" stroke-width="1.9" stroke-linejoin="round"/><path d="M31.5 9.5v3M30 11h3" stroke="var(--cp-accent)" stroke-width="1.6" stroke-linecap="round"/><circle cx="9.5" cy="11.5" r="1.4" fill="var(--cp-gold)"/></svg>`,

  /** Sparkle icon for "再看变身" */
  sparkle: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9L12 3Z"/><path d="M19 3.5v3M17.5 5h3" stroke-width="1.8"/></svg>`,

  /** Plus icon for "+ 新建合集" */
  plus: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,

  /** Checkmark icon for multi-select checkboxes */
  check: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.8"/></svg>`,

  /** Sliders / Manage icon */
  sliders: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.2" fill="var(--cp-card)"/><circle cx="15" cy="17" r="2.2" fill="var(--cp-card)"/></svg>`,

  /** Trash icon for collection delete */
  trash: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9.5 7V4.8c0-.5.4-.8.9-.8h3.2c.5 0 .9.3.9.8V7M7 7l.9 12.1c.1.8.7 1.4 1.5 1.4h5.2c.8 0 1.4-.6 1.5-1.4L17 7"/></svg>`,

  /** Pencil icon for inline rename */
  pencil: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.2 4.8l4 4L9 19H5v-4L15.2 4.8Z"/></svg>`,

  /** Left arrow for reorder */
  arrowLeft: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6.5L9 12l5.5 5.5"/></svg>`,

  /** Right arrow for reorder */
  arrowRight: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6.5L15 12l-5.5 5.5"/></svg>`,

  /** Small close X */
  close: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
} as const;
