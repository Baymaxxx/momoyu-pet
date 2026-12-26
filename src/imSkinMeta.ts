export type ChatStyle = 'regular' | 'blue' | 'green';
export interface ChatAppearance {
  style: ChatStyle;
  maskNames: boolean;
}

const STYLE = 'momoyu_chat_style_v2';
const MASK = 'momoyu_chat_mask_v2';

export function isChatStyle(value: unknown): value is ChatStyle {
  return value === 'regular' || value === 'blue' || value === 'green';
}

export function loadChatAppearance(): ChatAppearance {
  try {
    const style = window.localStorage.getItem(STYLE);
    return { style: isChatStyle(style) ? style : 'regular', maskNames: window.localStorage.getItem(MASK) === '1' };
  } catch {
    return { style: 'regular', maskNames: false };
  }
}

export function saveChatAppearance(value: ChatAppearance): void {
  try {
    window.localStorage.setItem(STYLE, value.style);
    window.localStorage.setItem(MASK, value.maskNames ? '1' : '0');
  } catch { /* The caller retains the in-memory preference for this window. */ }
}

export function chatDisplayName(id: string, raw: string, kind: 'dm' | 'group', masked: boolean): string {
  if (!masked) return raw;
  // Stable short aliases, independent of a user's name, local remark or list order.
  let code = 0;
  for (let i = 0; i < id.length; i++) code = (Math.imul(code, 31) + id.charCodeAt(i)) >>> 0;
  const suffix = code.toString(36).toUpperCase().padStart(4, '0').slice(-4);
  return (kind === 'dm' ? '搭子 ' : '群聊 ') + suffix;
}
