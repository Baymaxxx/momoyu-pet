export const INVITE_PAGE = 'https://lingjidan.cn/invite/';

// Older native shells and historical share links can still supply momoyu.dianmm.site or www.dianmm.site.
export function canonicalInvite(raw: string): string {
  return raw.replace(
    /^https:\/\/(?:(?:www\.)?lingjidan\.cn|momoyu\.dianmm\.site|www\.dianmm\.site\/(?:momoyu|black-cat))\/invite\/?(?=[?#]|$)/i,
    INVITE_PAGE,
  );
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

/**
 * Formats a canonical invite URL into 1-2 clean display lines for the 900x1200 postcard canvas.
 * Preserves the invite fragment/token instead of chopping arbitrarily at a fixed prefix.
 */
export function formatPostcardInviteLines(raw: string, maxCharsPerLine = 36): string[] {
  const safe = posterInvite((raw || INVITE_PAGE).trim() || INVITE_PAGE);
  let printable = safe;
  try {
    const u = new URL(safe);
    // Strip cosmetic preview query params (b/n) on printed postcard when a real invite token or query exists,
    // avoiding noisy percent-encoded CJK strings on the printed paper card while keeping the link functional.
    if (u.hash || u.searchParams.has('invite') || u.searchParams.has('token')) {
      u.searchParams.delete('n');
      u.searchParams.delete('b');
      printable = u.href;
    }
  } catch {}
  const display = printable.replace(/^https?:\/\//i, '');
  if (display.length <= maxCharsPerLine) return [display];

  const maxTotal = maxCharsPerLine * 2;
  let compact = display;
  if (compact.length > maxTotal) {
    const hashIdx = compact.indexOf('#');
    if (hashIdx > 0) {
      const prefix = compact.slice(0, Math.min(hashIdx, maxCharsPerLine));
      const suffixBudget = Math.max(8, maxTotal - prefix.length - 1);
      const suffix = compact.slice(compact.length - suffixBudget);
      compact = `${prefix}…${suffix}`;
    } else {
      const headLen = Math.ceil((maxTotal - 1) * 0.6);
      const tailLen = maxTotal - 1 - headLen;
      compact = `${compact.slice(0, headLen)}…${compact.slice(compact.length - tailLen)}`;
    }
  }

  // Prefer breaking neatly at #, ?, or / near the first line boundary
  let splitAt = maxCharsPerLine;
  const breakWindow = compact.slice(Math.max(12, maxCharsPerLine - 10), maxCharsPerLine + 1);
  const breakMatch = breakWindow.match(/[/?#&][^/?#&]*$/);
  if (breakMatch && breakMatch.index !== undefined) {
    const candidate = Math.max(12, maxCharsPerLine - 10) + breakMatch.index;
    if (compact.length - candidate <= maxCharsPerLine) {
      splitAt = candidate;
    }
  }
  const line1 = compact.slice(0, splitAt);
  const line2 = compact.slice(splitAt);
  return line2 ? [line1, line2] : [line1];
}

/**
 * Builds a ready-to-paste companion share message that always carries the full invite URL.
 */
export function buildInvitePostcardShareText(opts: {
  petName?: string;
  inviteUrl: string;
  petId?: string;
}): string {
  const name = (opts.petName || '摸摸鱼').trim().slice(0, 14) || '摸摸鱼';
  const url = canonicalInvite((opts.inviteUrl || INVITE_PAGE).trim() || INVITE_PAGE);
  const petId = (opts.petId || '').trim();
  const hasRealId = Boolean(petId && petId !== '正在生成…' && petId !== 'MOMOYU');
  const lines = [
    `「${name}」喊你来做摸摸鱼工位搭子，互加双方都能领降噪耳机！`,
    `邀请链接：${url}`,
  ];
  if (hasRealId) {
    lines.push(`也可在摸摸鱼内输入搭子 ID：${petId}`);
  }
  return lines.join('\n');
}
