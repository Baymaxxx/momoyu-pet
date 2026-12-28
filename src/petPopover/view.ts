import './view.css';
import { invoke } from '@tauri-apps/api/core';
import { listen, emitTo } from '@tauri-apps/api/event';
import { resolveCatFaction } from '../social/catFactions';
import { getQuietCatMode, setQuietCatMode } from '../social/opsMoodPack';
import { scaleToSliderPct, sliderPctToScale } from '../petScale';
import { getHapticCapabilities, setPetHapticRuntimeConfig, triggerCatHaptic } from '../petFeel';
import type { Action, Pose, Reply } from './actions';
import { hitRows } from './hitRows';
import { afterPaint, type Still } from './handoff';

const { session, barTop, right, bottom } = (window as unknown as {
  petAnchor: {session: number; barTop: number; right: number; bottom: number}
}).petAnchor;

interface Preferences {
  catBreed: string;
  scale: number;
  soundMuted: boolean;
  soundVolume: number;
  followMouse: boolean;
  hapticPurrEnabled?: boolean;
}
const root = document.querySelector('main')!;
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const cat = $('#cat');
const range = $('#size') as HTMLInputElement;
const asset = (name: string) => new URL(`./art/${name}.webp`, import.meta.url).href;
const dismiss = () => invoke('pet_popover_close', { session });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let pose: Pose = 'idle';
let follow = false;
let request = 0;
let revision = 0;
let resizeFrame = 0;
let pointerX = 0,
  pointerY = 0;
let dragging = false;
let saving = 0;
let writes = Promise.resolve();

function save(change: { sound: boolean } | { followMouse: boolean } | { scale: number }) {
  saving++;
  writes = writes
    .then(async () => {
      try {
        await invoke('pet_popover_change', { change, session });
      } catch {
        $('#error').hidden = false;
      } finally {
        saving--;
        if (!saving) sync(await invoke<Preferences>('get_settings'));
      }
    })
    .catch(() => void dismiss());
}

function measure() {
  const peek = $('#daily').hidden;
  const playing = !peek && (pose === 'ball' || !!holding);
  const paper = peek ? [$('#prefs')] : playing ? [$('.bar')] : [$('#bubble'), $('.bar')];
  const density = Math.min(3, Math.max(1, devicePixelRatio));
  const rows = hitRows(playing ? null : cat, paper, density);
  return invoke('pet_popover_bounds', { rows, density, session });
}

function gaze() {
  const live = follow && !reduced.matches && pose === 'idle';
  cat.style.setProperty('--dx', (live ? pointerX * 5 : 0) + 'px');
  cat.style.setProperty('--dy', (live ? pointerY * 4 : 0) + 'px');
}

const prompts = { idle: '陪我玩会儿？', pet: '再摸一下～', ball: '接住啦！', sleep: '轻点叫醒我' };
function act(pose: Pose) {
  void emitTo('main', 'pet-popover-action', { session, request: ++request, pose }).catch(dismiss);
}

let holding: HTMLImageElement | undefined;
let preparing = 0;
async function hold(still: Still) {
  if (still.session !== session || still.revision <= Math.max(revision, preparing)) return;
  preparing = still.revision;
  const img = new Image();
  img.src = still.png;
  try {
    await img.decode();
  } catch {
    if (preparing === still.revision) void dismiss();
    return;
  }
  if (preparing !== still.revision) return;
  Object.assign(img.style, {
    position:'fixed', pointerEvents:'none', opacity:still.opacity,
    right:right + still.right + 'px', bottom:bottom + still.bottom + 'px',
    width:still.width + 'px', height:still.height + 'px',
  });
  holding?.remove();
  holding = img;
  document.body.prepend(img);
  root.classList.add('holding');
  void measure().catch(dismiss);
  afterPaint(() => {
    if (holding === img && preparing === still.revision) {
      void emitTo('main', 'pet-popover-held', {session, revision:preparing}).catch(dismiss);
    }
  });
}

function display(state: Reply) {
  if (state.session !== session || state.revision <= revision || state.revision < preparing) return;
  revision = state.revision;
  preparing = 0;
  const wasHolding = !!holding;
  holding?.remove();
  holding = undefined;
  root.classList.remove('holding');
  if (pose !== state.pose) {
    for (const animation of $('[data-act=ball] img').getAnimations()) animation.cancel();
  }
  if (state.contact && !reduced.matches) {
    $('[data-act=ball] img').animate(
      [{ transform: 'translateY(-9px) rotate(' + (state.contact === 'left' ? -9 : 9) + 'deg)' },
        { transform: 'none' }], {duration: 180, easing: 'ease-out'});
  }
  if (pose === state.pose && !wasHolding) return;
  pose = state.pose;
  root.dataset.pose = pose;
  $('#bubble').textContent = prompts[pose];
  cat.setAttribute('aria-label', pose === 'idle' ? '收起快捷操作' : pose === 'sleep' ? '叫醒猫咪' : '结束动作');
  document.querySelectorAll<HTMLButtonElement>('[data-act]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.act === pose));
  });
  gaze();
  void measure().catch(dismiss);
}
function fit() {
  const fit = Math.min(innerWidth / 424, innerHeight / 604) * 0.38;
  root.style.setProperty('--fit', String(fit));
  root.style.setProperty('--bar-top', (barTop - innerHeight / 2) / fit + 700 + 'px');
}
function preview(value: number) {
  range.value = String(value);
  $('output').textContent = value + '%';
  root.style.setProperty('--pct', value + '%');
  root.style.setProperty('--preview', String(1 + (value - 60) / 360));
}
function sync(settings: Preferences) {
  if (saving) return;
  follow = settings.followMouse;
  setPetHapticRuntimeConfig({
    enabled: settings.hapticPurrEnabled !== false,
    quietMode: getQuietCatMode(),
  });
  gaze();
  const silent = settings.soundVolume <= 0.001;
  $('#sound').setAttribute('aria-checked', String(!settings.soundMuted && !silent));
  ($('#sound') as HTMLButtonElement).disabled = silent;
  $('#sound').title = silent ? '音量为零，请在伴侣面板调节' : '总声音，保留叫声和键盘声偏好';
  $('#zero').hidden = !silent;
  $('#follow').setAttribute('aria-checked', String(settings.followMouse));
  if (!dragging) preview(scaleToSliderPct(settings.scale));
  if (!root.hidden) void measure().catch(dismiss);
}
function character(coat: string, peek: boolean) {
  const pose = coat + (peek ? '-peek' : '-daily');
  const offsets = peek
    ? [
        [145, 211],
        [287, 223],
        [18, 265],
        [360, 267],
      ]
    : [
        [163, 219],
        [262, 171],
        [59, 342],
        [258, 340],
      ];
  function layer(name: string, left = 0, top = 0) {
    const img = new Image();
    img.alt = '';
    img.draggable = false;
    img.src = asset(pose + name);
    img.className = name.slice(1, 4);
    img.style.left = left + 'px';
    img.style.top = top + 'px';
    return img;
  }
  const parts = [layer(''), ...offsets.map(([x, y], i) => layer((i < 2 ? '-eye' : '-paw') + (i % 2), x, y))];
  return parts;
}
async function setup() {
  const [settings] = await Promise.all([
    invoke<Preferences>('get_settings'),
    getHapticCapabilities().catch(() => null),
  ]);
  setPetHapticRuntimeConfig({
    enabled: settings.hapticPurrEnabled !== false,
    quietMode: getQuietCatMode(),
  });
  const coat = resolveCatFaction(settings.catBreed);
  root.dataset.coat = coat;
  const portraits = [character(coat, false), character(coat, true)];
  let openAfterStop = false;
  const icons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-act]')).map((button) => {
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      openAfterStop = false;
      const action = button.dataset.act as Action;
      if (action === 'pet') {
        void triggerCatHaptic('purr_short');
      } else {
        void triggerCatHaptic('boop');
      }
      act(action);
    };
    const icon = button.querySelector('img')!;
    icon.src = asset(coat + '-' + button.dataset.act);
    icon.draggable = false;
    return icon;
  });
  function screen(peek: boolean) {
    if (peek && pose !== 'idle') act('idle');
    root.dataset.screen = peek ? 'preferences' : 'daily';
    $('#daily').hidden = peek;
    $('#prefs').hidden = !peek;
    cat.replaceChildren(...portraits[Number(peek)]);
    if (!root.hidden) void measure().catch(dismiss);
  }
  $('#gear').onclick = () => {
    if (pose === 'ball' || preparing) {
      openAfterStop = true;
      act('idle');
    } else screen(true);
  };
  $('#back').onclick = () => screen(false);
  cat.onclick = () => {
    if (pose === 'idle') {
      void dismiss();
    } else {
      void triggerCatHaptic('boop');
      act('idle');
    }
  };
  $('#bubble').onclick = () => {
    if (pose === 'idle') {
      void triggerCatHaptic('purr_short');
      act('pet');
    } else {
      void triggerCatHaptic('boop');
      act('idle');
    }
  };
  for (const selector of ['#sound', '#follow']) {
    const button = $(selector);
    button.onclick = () => {
      const on = button.getAttribute('aria-checked') !== 'true';
      button.setAttribute('aria-checked', String(on));
      if (selector === '#sound') save({ sound: on });
      else {
        follow = on;
        gaze();
        save({ followMouse: on });
      }
    };
  }
  document.onpointermove = (ev) => {
    pointerX = (ev.clientX / innerWidth - 0.5) * 2;
    pointerY = (ev.clientY / innerHeight - 0.5) * 2;
    if (pose === 'idle') gaze();
  };
  document.oncontextmenu = (ev) => {
    ev.preventDefault();
    void dismiss();
  };
  document.onkeydown = (ev) => {
    if (ev.key === 'Escape') void dismiss();
  };
  document.onpointerdown = (ev) => {
    if (!(ev.target as Element).closest('button,#prefs,.bar')) void dismiss();
  };
  range.onpointerdown = () => {
    dragging = true;
  };
  range.onpointerup = range.onpointercancel = () => {
    dragging = false;
  };
  range.oninput = () => {
    preview(range.valueAsNumber);
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => void measure().catch(dismiss));
  };
  range.onchange = () => save({ scale: sliderPctToScale(range.valueAsNumber) });
  const off = await listen<Preferences>('kuro-settings', (ev) => {
    if (ev.payload.catBreed !== settings.catBreed) void dismiss();
    else sync(ev.payload);
  });
  const offQuiet = await listen<{ enabled?: boolean }>('momoyu-quiet-mode-updated', (ev) => {
    const enabled = Boolean(ev.payload?.enabled);
    setQuietCatMode(enabled);
    setPetHapticRuntimeConfig({ quietMode: enabled });
  });
  const offStill = await listen<Still>('pet-popover-still', ev => void hold(ev.payload).catch(dismiss));
  const offState = await listen<Reply>('pet-popover-state', ev => {
    display(ev.payload);
    if (openAfterStop && pose === 'idle' && !preparing) {
      openAfterStop = false;
      screen(true);
    }
  });
  window.addEventListener(
    'pagehide',
    () => {
      cancelAnimationFrame(resizeFrame);
      preparing = 0;
      offStill();
      offState();
      offQuiet();
      off();
    },
    { once: true },
  );
  await Promise.all([...icons, ...portraits.flat()].map((img) => img.decode()));
  window.onresize = () => {
    fit();
    void measure().catch(dismiss);
  };
  fit();
  screen(false);
  sync(await invoke<Preferences>('get_settings'));
  root.hidden = false;
  await measure();
  await invoke('pet_popover_ready', { session });
}
setup().catch((error) => {
  console.error(error);
  void dismiss();
});
