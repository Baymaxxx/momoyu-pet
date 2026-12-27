export const CURSOR_ID = 'cat-cursor';
export const loadCatCursor = () => import('./catCursor/catCursorPlugin');

export function isWindowsCursorPlatform(platform?: string): boolean {
  const value = platform ?? (typeof navigator !== 'undefined' ? navigator.platform : '');
  return /^Win/i.test(value || '');
}

export function cursorScope(): 'system' | 'macos' | null {
  if (typeof window === 'undefined') return null;
  const isTauri = '__TAURI_INTERNALS__' in window;
  const isMockPreview =
    !isTauri && new URLSearchParams(window.location?.search).get('mockTauri') === '1';
  if (!isTauri && !isMockPreview) return null;
  if (isWindowsCursorPlatform()) return 'system';
  if (/^Mac/i.test(navigator.platform)) return 'macos';
  return isMockPreview ? 'macos' : null;
}
