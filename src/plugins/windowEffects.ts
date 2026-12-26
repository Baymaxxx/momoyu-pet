export const CURSOR_ID = 'cat-cursor';
export const loadCatCursor = () => import('./catCursor/catCursorPlugin');

export function cursorScope(): 'system' | 'macos' | null {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return null;
  if (/^Win/i.test(navigator.platform)) return 'system';
  if (/^Mac/i.test(navigator.platform)) return 'macos';
  return null;
}
