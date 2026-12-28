import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';
import { encodeQrMatrix } from '../social/qrMatrix';
import { icon } from '../ui/icons';
import type { MomoyuPluginModule } from './types';

const id = 'island-hop';
const cats = { heimi: '黑米', huajuan: '花卷', naigai: '奶盖' };
const moods = { nap: '打着小盹', peek: '探头看你', purr: '眯着眼打呼噜', play_ball: '抱住了毛线球' };
interface IslandCompanionSnapshot {
  cat: keyof typeof cats;
  wardrobeAccessories: { slot: string; id: string; color?: string; accent?: string; x: number; y: number; scale: number }[];
  location: 'on_desktop' | 'hopping_to_phone' | 'on_phone_island' | 'hopping_to_desktop';
  mood: keyof typeof moods;
  todayPets: number;
  updatedAt: number;
  day: string;
}
interface State {
  snapshot: IslandCompanionSnapshot;
  paired: boolean;
  endpoint?: { address: string; pin: string };
  invite?: { code: string; expiresAt: number };
}

let root: HTMLElement | null = null;
let state: State | undefined;
let subscription: Promise<UnlistenFn> | undefined;
let failure: unknown;
const native = () => '__TAURI_INTERNALS__' in window;

function send(action: string): void {
  if (!native()) return;
  void emit('momoyu-tool-action', { pluginId: id, action }).catch((err) => { failure = err; });
}

function paint(view: HTMLElement, { snapshot: pet, paired, endpoint, invite }: State): void {
  const away = pet.location === 'hopping_to_phone' || pet.location === 'on_phone_island';
  const text = (name: string, value: string) => { view.querySelector<HTMLElement>(`[data-${name}]`)!.textContent = value; };
  text('where', `${cats[pet.cat]}在${away ? '手机上' : '桌面上'}${moods[pet.mood]}`);
  text('pets', `今天摸摸头 ${pet.todayPets} 次`);
  const valid = !paired && invite && endpoint && invite.expiresAt > Date.now();
  const canvas = view.querySelector('canvas')!;
  canvas.hidden = !valid;
  if (valid) {
    const payload = `momoyuisland://pair?address=${endpoint.address}&code=${invite.code}&pin=${endpoint.pin}`;
    const qr = encodeQrMatrix(payload);
    canvas.width = canvas.height = (qr.size + 8) * 5;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#2e1d18';
    qr.modules.forEach((row, y) => row.forEach((v, x) => {
      if (v) ctx.fillRect((x + 4) * 5, (y + 4) * 5, 5, 5);
    }));
    text('invite', `${endpoint.address}\n${invite.code} · ${endpoint.pin.slice(0, 8)}`);
  } else {
    text('invite', '');
    canvas.width = 0;
  }
  text('pair', paired ? '小窝连好了' : valid ? '用 iPhone 相机扫一扫' :
    endpoint ? '小窝的暗号过期啦' : '还没找到 Wi-Fi');
  text('hint', paired ? '锁屏时，小猫会跟着你走。解锁就回家。手机在后台时，可以轻点小组件接猫。' :
    valid ? '两边连上同一 Wi-Fi。也可以在手机上填入地址、六位暗号和八位印记。暗号两分钟内有效。' :
      '让手机和电脑连上同一 Wi-Fi，再换个暗号吧。');
  text('renew', paired ? '断开并换暗号' : '换个暗号');
  text('foot', paired ? '收起小窝就会断开，下次打开请重新扫码。' : '还没配对也可以试跳，小猫会在 8 秒后回来。');
  view.querySelector<HTMLButtonElement>('[data-send]')!.disabled = away;
  view.querySelector<HTMLButtonElement>('[data-recall]')!.disabled = !away;
}

const plugin: MomoyuPluginModule = {
  id, version: '1.0.0',
  renderView(container, host) {
    container.innerHTML = `
      <style>
        .island-nest {display:grid;gap:14px;color:var(--cp-ink)}
        .island-nest .cp-card {display:grid;gap:10px;padding:16px;text-align:center;justify-items:center}
        .island-nest .nest-pet {background:var(--cp-accent-soft);color:var(--cp-accent-text)}
        .island-nest .nest-actions {display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
        .island-nest small {font-size:var(--ui-note);line-height:1.65;color:var(--cp-ink-2)}
        .island-nest canvas[hidden] {display:none}
        .island-nest canvas {width:min(170px,100%);height:auto;border-radius:10px}
        .island-nest [data-invite] {font-variant-numeric:tabular-nums;white-space:pre-line;user-select:text;line-height:1.6}
        .island-nest [data-invite]:empty {display:none}
      </style>
      <section class="island-nest">
        <header class="cp-page-head"><h1>跳岛小窝</h1>
          <button type="button" class="cp-back-btn" data-back>${icon('back', 16)}百宝箱</button>
        </header>
        <div class="cp-card nest-pet">
          ${icon('moon', 22)}
          <strong data-where aria-live="polite">小猫正探头看你</strong><small data-pets></small>
          <div class="nest-actions">
            <button class="cp-btn primary" type="button" data-send disabled>送小猫去手机试玩</button>
            <button class="cp-btn" type="button" data-recall disabled>唤回桌面</button>
          </div>
          <small data-foot></small>
        </div>
        <div class="cp-card">
          <strong data-pair>${native() ? '正在找小窝…' : '在电脑上打开摸摸鱼，就能接小猫啦'}</strong>
          <canvas hidden aria-label="手机配对二维码"></canvas>
          <span data-invite></span>
          <small data-hint></small>
          <button type="button" class="cp-link-btn" data-renew></button>
        </div>
      </section>`;
    root = container.querySelector<HTMLElement>('.island-nest')!;
    root.querySelector('[data-back]')!.addEventListener('click', host.ui.goBackToToolbox);
    for (const action of ['send', 'recall', 'renew']) {
      root.querySelector(`[data-${action}]`)!.addEventListener('click', () => send(action));
    }
    if (!native()) return;
    if (state) paint(root, state);
    subscription ??= listen<State>('momoyu-island-state', ({ payload }) => {
      state = payload;
      try {
        if (root?.isConnected) paint(root, payload);
      } catch (err) { failure = err; }
    });
    void subscription.then(() => send('inspect')).catch((err) => { failure = err; });
  },
  onTick() {
    if (failure) {
      const err = failure;
      dispose();
      throw err;
    }
    if (!root?.isConnected) { root = null; return; }
    if (state?.invite && state.invite.expiresAt <= Date.now() && !root.querySelector('canvas')!.hidden) {
      paint(root, state);
    }
  },
  onDisable: dispose,
};

function dispose(): void {
  void subscription?.then((off) => off()).catch(() => {});
  subscription = undefined;
  failure = state = undefined;
  root = null;
}

export default plugin;
