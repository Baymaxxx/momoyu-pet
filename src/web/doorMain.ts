import { initWebAnalytics, trackDemoAction, trackDownloadClick, trackMobileCopyLink } from '../analytics/webAnalytics';
import { calendar, doorFromPath, doors, memo, type Door } from './door';
import black from '../petPopover/art/black-sleep.webp';
import calico from '../petPopover/art/calico-sleep.webp';
import ragdoll from '../petPopover/art/ragdoll-sleep.webp';

const get = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const note = get('output');
const manual = get<HTMLTextAreaElement>('textarea');

async function copy(text: string, success: string) {
  manual.value = text;
  manual.hidden = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    manual.hidden = false;
    manual.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    if (!copied) {
      note.textContent = '请长按或选中下方文字，手动复制。';
      return false;
    }
    manual.hidden = true;
  }
  note.textContent = success;
  return true;
}

function saveReminder(code: Door) {
  trackDemoAction('door', 'calendar_click');
  const file = new Blob([calendar(code)], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  // Let iOS hand text/calendar to its system viewer.
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    link.target = '_blank';
    link.rel = 'noopener';
  } else {
    link.download = 'momoyu-' + code + '.ics';
  }
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  note.textContent = '请在日历中确认添加。如未打开，请用系统浏览器重试。';
}

function welcome(code: Door) {
  const { device, os } = initWebAnalytics({ door: code, pagePath: '/' + code });
  const mobile = device === 'mobile' || /MicroMessenger|XiaoHongShu|REDapp/i.test(navigator.userAgent);
  const name = doors[code];
  const cat = get<HTMLImageElement>('#cat');
  cat.src = { 黑米: black, 花卷: calico, 奶盖: ragdoll }[name];
  cat.alt = name;
  get('#keeper').textContent = name + ' 在替你保管';
  get('#code').textContent = '#' + code;
  get<HTMLAnchorElement>('#home').href = '/?src=door_' + code;
  if (mobile) {
    get('#mobile').hidden = false;
    get('#copy').onclick = async () => {
      trackDemoAction('door', 'memo_click');
      const ok = await copy(memo(code), '备忘已复制，去微信「文件传输助手」粘贴发送吧。');
      if (ok) trackMobileCopyLink({ placement: 'door_memo' });
      else trackDemoAction('door', 'memo_manual');
    };
    get('#calendar').onclick = () => saveReminder(code);
  } else {
    get('#desktop').hidden = false;
    for (const [selector, system, target] of [['#mac', 'macOS', 'mac_dmg'], ['#win', 'Windows', 'win_exe']]) {
      const link = get<HTMLAnchorElement>(selector);
      link.hidden = (os === 'macOS' || os === 'Windows') && os !== system;
      link.onclick = () => {
        trackDownloadClick(target, 'door');
        void copy(code, '门牌已复制。打开「搭子」，粘贴对方的完整邀请链接即可配对。');
      };
    }
  }
  get('article').hidden = false;
}

const code = doorFromPath(location.pathname);
if (code) welcome(code);
else location.replace('/');
