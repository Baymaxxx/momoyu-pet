// Released shells open a bare cat-studio.html and emit a null payload on reuse.
const key = 'momoyu.studio.requestedTab';

export function rememberStudioTab(tab: string): void {
  try {
    localStorage.setItem(key, JSON.stringify({ tab, at: Date.now() }));
  } catch { /* Newer shells also forward the request directly. */ }
}

export function consumeStudioTab(): 'coat' | 'wear' | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    localStorage.removeItem(key);
    const { tab, at } = JSON.parse(raw);
    const age = Date.now() - at;
    if (age >= 0 && age < 15000 && (tab === 'wear' || tab === 'coat')) return tab;
  } catch { /* Storage may be unavailable. Use the normal studio default. */ }
  return null;
}
