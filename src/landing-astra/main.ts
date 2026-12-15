import './style.css';
import { KuroCatEngine } from '../catEngine';
import { DEFAULT_BUILTIN_CATS } from '../catSkins';
import { catAudio } from '../audio';
import { GuestCatStage } from '../social/guestCatStage';
import { playWarmAtelierSound } from '../social/progression';
import {
  ATELIER_PROP_ART as props,
  ATELIER_TOOL_ART as items,
} from '../social/catIcons';
import { renderLiveCatPortraitDataUrl } from '../social/liveCatAvatar';
import { home, makeCard, rank, type RecordCard } from './card';
import { icon } from './icons';
import { seaside } from './scene';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const on = (id: string, action: () => void) => (el(id).onclick = action);
document.querySelectorAll<HTMLElement>('[data-art]').forEach((i) => (i.innerHTML = icon(i.dataset.art!)));

const tools = [
  ['', 'photo', '压图 & 防盗水印', '把证件照压进 200 KB'],
  ['pdf', 'pdf', 'PDF 工具', '发票 4 合 1、合并拆分'],
  ['receipt', 'receipt', '创意小票', '生成暖纸小票、领养证'],
  ['card', 'card', '小红书卡片', '一键排版干货知识卡'],
  ['salary', 'salary', '工位算账', '算时薪，晒摸鱼财报'],
  ['room', 'room', '房间模拟器', '按实际尺寸摆家具'],
  ['copybook', 'copybook', '练字帖', '自选文字，导出 A4 字帖'],
  ['resume', 'resume', '暖纸简历', '生成无水印简历'],
];
el('grid').innerHTML = tools
  .map(
    ([path, art, title, sub]) =>
      '<a href="../../tools/' +
      (path ? path + '/' : '') +
      '"><i>' +
      icon(art) +
      '</i><div><b>' +
      title +
      '</b><small>' +
      sub +
      '</small></div><span>↗</span></a>'
  )
  .join('');

const postcards = Object.values(
  import.meta.glob<string>('../assets/atelier/postcards/*.webp', {
    eager: true,
    query: '?url',
    import: 'default',
  })
);
const art = (src: string) => '<img loading="lazy" alt="" src="' + src + '">';
document.querySelector('.pals')!.innerHTML =
  art(renderLiveCatPortraitDataUrl('calico', { sizePx: 192, framing: 'head' })) +
  art(props.coffee) +
  art(renderLiveCatPortraitDataUrl('black', { sizePx: 192, framing: 'head' }));
document.querySelector('.helper')!.innerHTML =
  art(items.lamp) +
  art(renderLiveCatPortraitDataUrl('ragdoll', { sizePx: 192, framing: 'head' })) +
  art(props.fish);
const photos = document.querySelector('.photos')!;
photos.innerHTML = art(postcards[0]) + art(postcards[1]) + art(items.backpack);
let city = 1;
on('next', () => {
  city = (city + 1) % postcards.length;
  const front = photos.children[1] as HTMLImageElement;
  (photos.children[0] as HTMLImageElement).src = front.src;
  front.src = postcards[city];
  front.animate(
    [
      { opacity: 0.35, translate: '0 -8px' },
      { opacity: 1, translate: '0 0' },
    ],
    { duration: 320 }
  );
});

const play = el('play'),
  actor = el('actor'),
  pet = el<HTMLCanvasElement>('pet');
const engine = new KuroCatEngine(pet, { embedded: false });
engine.setKeyboardConfig('65', 'viewer', true);
engine.setRenderScale(1.23);
engine.showKeyBubbles = false;
catAudio.setMuted(true);
let sound = false;
let hidden = false;
let feeding = false;
let glasses = false;
let theme = 0;
let points = 0;
let total = 0;
let deadline = 0;
let active = 0;
const breeds = [
  ['ragdoll', '布偶猫'],
  ['calico', '三花猫'],
  ['black', '小黑猫'],
];
const dialog = document.querySelector('dialog')!;
const nickname = el<HTMLInputElement>('name');
const tip = el('tip');
// Only a score travels in the invitation. The nickname stays in the copied message.
const challenge = location.hash.match(/^#beat=(\d{1,4})$/);
const target = challenge ? Number(challenge[1]) : null;
if (target !== null) tip.textContent = '搭子拍了 ' + target + ' 爪，10 秒内超过 TA！';
const intro = tip.textContent;
const pace = document.createElement('div');
pace.id = 'pace';
document.querySelector('.deskbar')!.append(pace);
function updatePace() {
  const next = [12, 35, 65, 100].find((n) => points < n);
  pace.textContent =
    target !== null
      ? points > target
        ? '已领先 ' + (points - target) + ' 爪！'
        : '再拍 ' + (target + 1 - points) + ' 爪超越搭子'
      : next
      ? '再拍 ' + (next - points) + ' 爪升级！'
      : '键盘冒烟王！';
}
const bubble = el('bubble');
const greeting = bubble.textContent;
let bubbleTimer = 0;
function say(text: string, ms = 2300) {
  bubble.textContent = text;
  clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => (bubble.textContent = greeting), ms);
}
function chime(type: 'unlock' | 'boop' | 'bell' = 'boop') {
  if (sound) playWarmAtelierSound(type);
}
function choose(i: number) {
  active = i;
  const [id, name] = breeds[i];
  engine.setCatAppearance(id, DEFAULT_BUILTIN_CATS.find((c) => c.id === id)!);
  el('breeds')
    .querySelectorAll('button')
    .forEach((btn, index) => btn.setAttribute('aria-pressed', String(i === index)));
  if (hidden) conceal(false);
  if (i || total) say(name + '，打卡上班！');
}
breeds.forEach(([id, name], i) => {
  const button = document.createElement('button');
  button.innerHTML =
    '<img src="' + renderLiveCatPortraitDataUrl(id, { sizePx: 160, framing: 'head' }) + '" alt="' + name + '">';
  button.title = name;
  button.onclick = () => {
    choose(i);
    chime();
  };
  el('breeds').append(button);
});
choose(0);
engine.start();
let visible = true;
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible && !hidden) engine.start();
  else engine.stop();
}).observe(play);
new ResizeObserver(() => {
  const scale = play.clientWidth < 760 ? 2.35 : 3;
  const unit = (value: number) => Math.round(value / scale);
  const desk = el('studio').getBoundingClientRect().bottom - play.getBoundingClientRect().top;
  const top = desk - (play.clientWidth < 760 ? 72 : 82);
  seaside(
    el<HTMLCanvasElement>('coast'),
    unit(play.clientWidth),
    unit(play.clientHeight),
    unit(top),
    unit(top - (play.clientWidth < 760 ? 72 : 84))
  );
  engine.resize();
}).observe(play);

const releases = new Map<number, number>();
function tap(vk: number) {
  engine.onKeyDown(vk, false, true);
  if (sound) catAudio.playKeyDown(vk);
  clearTimeout(releases.get(vk));
  releases.set(
    vk,
    window.setTimeout(() => {
      engine.onKeyUp(vk);
      if (sound) catAudio.playKeyUp(vk);
    }, 86)
  );
}
const guest = new GuestCatStage(el('guest'), {
  onKeySlap: tap,
  onHostReaction: (reaction) =>
    reaction === 'cross' ? engine.triggerCrossDemo() : engine.triggerHappyDemo(1600),
});
function counter() {
  el('score').textContent = String(deadline ? points : total).padStart(3, '0');
}
function hit(vk: number) {
  if (deadline && performance.now() >= deadline) return;
  tap(vk);
  total++;
  if (deadline) {
    points++;
    updatePace();
    el('timer').querySelector('span')!.textContent = String(points);
  } else if (total === 1) say('这班咱俩一起上！');
  counter();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fx = document.createElement('b');
  fx.className = 'pop';
  fx.textContent = deadline && points % 10 === 0 ? points + ' 连击！' : '+1';
  el('studio').append(fx);
  const dir = total % 2 ? 1 : -1;
  const dx = dir * (18 + Math.random() * 14);
  fx.style.left = dir === 1 ? '69%' : '20%';
  const move = fx.animate(
    [0, 0.28, 1].map((n, i) => ({
      transform:
        'translate(' + dx * (0.6 + n * 0.4) + 'px,' + -n * 70 + 'px) rotate(' + dir * n * 18 + 'deg)',
      opacity: i === 2 ? 0 : 1,
    })),
    { duration: 600, easing: 'ease-out' }
  );
  move.onfinish = () => fx.remove();
}
window.addEventListener('pointermove', (e) => {
  if (hidden || dialog.open || !visible) return;
  const rect = pet.getBoundingClientRect();
  engine.onGlobalMouseMove(e.clientX / innerWidth, e.clientY / innerHeight);
  engine.onWindowCursor(
    (e.clientX - rect.left) / rect.width,
    (e.clientY - rect.top) / rect.height,
    engine.hitTestCatZoneAtClientPoint(e.clientX, e.clientY) !== null
  );
  guest.onPointerClientMove(e.clientX, e.clientY);
});
actor.onpointerdown = (e) => {
  if (hidden || e.button !== 0) return;
  const x = e.clientX,
    y = e.clientY;
  if (guest.tryHandleClientClick(x, y).hit) {
    say('成功拍飞！工位保住了');
    chime();
    return;
  }
  if (!deadline) engine.onCatTapAtClientPoint(x, y);
  hit(engine.hitTestKeyAtClientPoint(x, y)?.vkCodes[0] ?? (total % 2 ? 70 : 74));
};
window.addEventListener('keydown', (e) => {
  if (
    dialog.open ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    !visible ||
    play.getBoundingClientRect().bottom < 80
  )
    return;
  if (e.key === 'Escape' && !e.repeat) {
    conceal(!hidden);
    return;
  }
  if (hidden) return;
  if (
    !deadline &&
    e.target instanceof HTMLElement &&
    e.target.closest('a,button') &&
    ['Enter', ' '].includes(e.key)
  )
    return;
  if (!/^(Key[A-Z]|Digit[0-9]|Space|Enter|Backspace|Arrow\w+)$/.test(e.code)) return;
  e.preventDefault();
  if (!e.repeat) hit(e.keyCode || 32);
});
function stopFood() {
  if (feeding) engine.stopTreatMode();
  feeding = false;
  el('food').setAttribute('aria-pressed', 'false');
}
function conceal(value: boolean) {
  hidden = value;
  if (hidden) {
    guest.clear();
    stopFood();
    if (deadline) cancelRound();
    engine.stop();
  } else {
    engine.start();
    say('呼，好险！');
  }
  play.classList.toggle('away', hidden);
  el('back').hidden = !value;
  el('boss').lastChild!.textContent = hidden ? '叫猫回来' : '老板来了';
  tip.textContent = hidden ? '演练中 · 再按 Esc 或点击叫猫回来' : intro;
}
on('boss', () => conceal(!hidden));
on('back', () => conceal(false));
on('try', () => conceal(true));
on('audio', () => {
  sound = !sound;
  catAudio.setMuted(!sound);
  el('audio').setAttribute('aria-pressed', String(sound));
  el('audio').innerHTML = '<i>' + icon(sound ? 'sound' : 'mute') + '</i>';
  chime();
});
on('visit', () => {
  if (hidden) conceal(false);
  stopFood();
  guest.clear();
  guest.enqueueVisit({
    kind: 'mischief',
    sender: '工位搭子',
    breed: active === 1 ? 'black' : 'calico',
    direction: 'incoming',
  });
  say('点来抢键盘的搭子，拍飞它！', 4000);
  chime('bell');
});
on('food', () => {
  if (hidden) conceal(false);
  if (feeding) {
    stopFood();
    say('吃饱啦！');
    return;
  }
  feeding = true;
  engine.startTreatMode('tuna');
  engine.setTreatAutoDemo(true);
  el('food').setAttribute('aria-pressed', 'true');
  say('金枪鱼味的！再点收起');
});
on('shades', () => {
  if (hidden) conceal(false);
  glasses = !glasses;
  engine.setSunglassesVisible(glasses);
  el('shades').setAttribute('aria-pressed', String(glasses));
  el('shades').lastChild!.textContent = glasses ? '摘墨镜' : '戴墨镜';
  chime();
});
on('board', () => {
  if (hidden) conceal(false);
  const modes = ['white', 'matcha', 'dark'] as const;
  theme = (theme + 1) % 3;
  engine.setKeyboardConfig('65', 'viewer', theme !== 2);
  engine.setMechanical65Theme(modes[theme]);
  say(['奶油白', '抹茶拿铁', '胡桃黑'][theme] + '键盘！');
  chime();
});

const timer = el('timer');
const startLabel = el('start').querySelector('span')!;
function cancelRound() {
  deadline = 0;
  play.classList.remove('racing');
  timer.hidden = true;
  startLabel.textContent = '10 秒手速挑战';
  tip.textContent = intro;
  counter();
}
function tick() {
  if (!deadline) return;
  const left = Math.max(0, deadline - performance.now());
  timer.querySelector('strong')!.textContent = (left / 1000).toFixed(1);
  timer.querySelector('div')!.style.transform = 'scaleX(' + left / 10000 + ')';
  if (left > 0) requestAnimationFrame(tick);
  else {
    cancelRound();
    chime('unlock');
    showCard(true);
  }
}
function start() {
  if (deadline) {
    hit(points % 2 ? 70 : 74);
    return;
  }
  if (hidden) conceal(false);
  stopFood();
  guest.clear();
  play.scrollIntoView({ block: 'start', behavior: 'instant' });
  points = 0;
  updatePace();
  deadline = performance.now() + 10000;
  play.classList.add('racing');
  timer.hidden = false;
  timer.querySelector('span')!.textContent = '0';
  startLabel.textContent = '快点这里连拍！';
  tip.textContent = '连点猫咪或敲字母键 · 按住不算哦';
  counter();
  tick();
}
on('start', start);
on('again', () => {
  dialog.close();
  start();
});
on('badge', () => showCard(false));
document.querySelector<HTMLButtonElement>('.close')!.onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
let record: RecordCard;
const getName = () => nickname.value.trim() || '匿名打工人';
function draw() {
  const url = makeCard(record, getName());
  el<HTMLImageElement>('print').src = url;
  el<HTMLAnchorElement>('save').href = url;
}
async function showCard(timed: boolean) {
  const portrait = el('breeds').querySelectorAll('img')[active];
  record = { timed, score: timed ? points : total, breed: breeds[active][1], portrait };
  el('summary').textContent = (timed ? '10 秒 ' : '自由敲键 ') + record.score + ' 爪 · ' + rank(record);
  if (timed && target !== null)
    el('summary').textContent +=
      ' · ' + (points > target ? '赢啦！' : points === target ? '平手！' : '差 ' + (target - points) + ' 爪');
  el('again').textContent = timed ? '再来一局 ↻' : '挑战 10 秒手速 →';
  if (!portrait.naturalWidth) await portrait.decode();
  draw();
  dialog.showModal();
  dialog.scrollTop = 0;
}
nickname.oninput = draw;
let toastTimer = 0;
async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement('textarea');
    (dialog.open ? dialog : document.body).append(field);
    field.value = value;
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    if (!ok) {
      window.prompt('复制这段文字', value);
      return;
    }
  }
  const toast = el('toast');
  (dialog.open ? dialog : document.body).append(toast);
  toast.textContent = '复制好了，去粘贴吧！';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.textContent = ''), 2000);
}
on('copyUrl', () => copy(home));
on('copy', () => {
  const url = new URL(location.pathname, home);
  if (record.timed) url.hash = 'beat=' + record.score;
  copy(
    getName() +
      ' 和' +
      record.breed +
      (record.timed ? ' 10 秒拍了' : '一起拍了') +
      record.score +
      ' 爪，喜提「' +
      rank(record) +
      '」！你家猫 10 秒能拍几下？来接爪 👉 ' +
      url.href
  );
});
