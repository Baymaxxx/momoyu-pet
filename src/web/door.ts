// Only issued, non-secret door labels are public. No profile or invitation lookups.
export const doors = { m01: '黑米', m02: '奶盖', m88: '花卷', c001: '花卷' } as const;
export type Door = keyof typeof doors;

export function doorFromPath(pathname: string): Door | null {
  const code = /^\/([a-z][0-9]{2,3})\/?$/i.exec(pathname)?.[1]?.toLowerCase();
  return code && Object.prototype.hasOwnProperty.call(doors, code) ? code as Door : null;
}

export function memo(code: Door) {
  return `明早到工位电脑浏览器输 lingjidan.cn/${code} 接小猫来桌角串门（免费无弹窗）`;
}

export function nextMorning(now: Date) {
  const date = new Date(now);
  date.setDate(date.getDate() + 1);
  date.setHours(9, 35, 0, 0);
  return date;
}

// RFC 5545 line limit is in UTF-8 octets, including the continuation space.
function fold(line: string) {
  const encoder = new TextEncoder();
  let bytes = 0;
  let result = '';
  for (const char of line) {
    const n = encoder.encode(char).length;
    if (bytes + n > 75) {
      result += '\r\n ';
      bytes = 1;
    }
    result += char;
    bytes += n;
  }
  return result;
}

export function calendar(code: Door, now = new Date()) {
  const url = `https://lingjidan.cn/${code}`;
  const start = nextMorning(now);
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Momoyu//Desk Cat//ZH', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:door-${code}-${stamp(start)}@lingjidan.cn`, `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + 5 * 60000))}`,
    `SUMMARY:到工位接小猫 ${url}`, `DESCRIPTION:在工位电脑浏览器打开 ${url} 接小猫来桌角串门。`,
    `URL:${url}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'TRIGGER:PT0S', 'ACTION:DISPLAY',
    'DESCRIPTION:到工位接小猫', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}
