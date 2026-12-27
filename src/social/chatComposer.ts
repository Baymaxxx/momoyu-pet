/**
 * Shared WeChat-desktop-style multi-line chat composer helpers.
 * Keeps Enter-to-send, Shift/Ctrl/Cmd+Enter newline, IME composition guards,
 * and post-send reset behavior identical across group chat, DM room, and split preview.
 */

export interface ComposerKeyEventLike {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

export function isImeComposingKey(e: ComposerKeyEventLike, composingFlag = false): boolean {
  return Boolean(e.isComposing || e.keyCode === 229 || composingFlag);
}

/**
 * Plain Enter (no Shift/Ctrl/Meta/Alt, not in IME composition) submits the message.
 */
export function isPlainEnterSend(e: ComposerKeyEventLike, composingFlag = false): boolean {
  if (isImeComposingKey(e, composingFlag)) return false;
  return (
    e.key === 'Enter' &&
    !e.shiftKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  );
}

/**
 * Ctrl+Enter / Cmd+Enter explicitly inserts a newline (in addition to native Shift+Enter).
 */
export function isModEnterNewline(e: ComposerKeyEventLike, composingFlag = false): boolean {
  if (isImeComposingKey(e, composingFlag)) return false;
  return (
    e.key === 'Enter' &&
    Boolean(e.ctrlKey || e.metaKey) &&
    !e.altKey
  );
}

/**
 * Inserts a newline at the textarea's current selection range while respecting maxLength.
 */
export function insertNewlineAtCaret(
  el: Pick<HTMLTextAreaElement, 'value' | 'selectionStart' | 'selectionEnd' | 'maxLength' | 'setSelectionRange'>,
): boolean {
  const value = el.value ?? '';
  const start = el.selectionStart ?? value.length;
  const end = el.selectionEnd ?? value.length;
  const maxLength = typeof el.maxLength === 'number' && el.maxLength > 0 ? el.maxLength : Infinity;
  const nextLen = value.length - (end - start) + 1;
  if (nextLen > maxLength) return false;
  el.value = `${value.slice(0, start)}\n${value.slice(end)}`;
  const nextCaret = start + 1;
  el.setSelectionRange(nextCaret, nextCaret);
  return true;
}

/**
 * Resets a textarea after sending while preserving focus when requested.
 */
export function resetComposerAfterSend(
  el: Pick<HTMLTextAreaElement, 'value' | 'scrollTop' | 'focus'> | null | undefined,
  keepFocus = true,
): void {
  if (!el) return;
  el.value = '';
  el.scrollTop = 0;
  if (keepFocus) {
    el.focus();
  }
}
