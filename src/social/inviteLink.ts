export const INVITE_PAGE = 'https://momoyu.dianmm.site/invite/';

// Older native shells can still supply the original landing page.
export function canonicalInvite(raw: string): string {
  return raw.replace(/^https:\/\/(?:(?:www\.)?lingjidan\.cn|www\.dianmm\.site\/(?:momoyu|black-cat))\/invite\/?(?=[?#]|$)/i, INVITE_PAGE);
}

// Version 10-M has 213 bytes available. Never truncate the fragment.
export function posterInvite(raw: string): string {
  const link = canonicalInvite(raw);
  if (new TextEncoder().encode(link).length <= 213) return link;
  const url = new URL(link);
  url.searchParams.delete('n');
  if (url.href.length > 213) url.searchParams.delete('b');
  return url.href;
}
