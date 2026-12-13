import type { MomoyuPluginHost, MomoyuPluginModule } from './types';

interface TravelDestination {
  id: string;
  city: string;
  title: string;
  caption: string;
  souvenir: string;
  palette?: [string, string];
}

interface TravelTrip {
  destination: TravelDestination;
  snack: string;
  gear: string;
  startedAt: number;
  returnAt: number;
  durationSec: number;
  friendCameo?: string | null;
}

interface TravelPostcard {
  id: string;
  city: string;
  title: string;
  caption: string;
  souvenir: string;
  snack: string;
  gear: string;
  friendCameo?: string | null;
  arrivedAt: number;
  palette: [string, string];
}

interface TravelState {
  loaded: boolean;
  activeTrip: TravelTrip | null;
  selectedSnack: string;
  selectedGear: string;
  selectedDurationSec: number;
  postcards: TravelPostcard[];
  souvenirs: string[];
  totalTrips: number;
}

const DEFAULT_DESTINATIONS: TravelDestination[] = [
  {
    id: 'kyoto-bamboo',
    city: '岚山竹径',
    title: '小猫在竹林茶寮歇脚',
    caption: '帮你带回一片带露水的青竹书签，贴在工位屏边提神。',
    souvenir: '青竹书签',
    palette: ['#e9f0e4', '#5c7c58'],
  },
  {
    id: 'shanghai-wukang',
    city: '梧桐街角',
    title: '秋日暖阳咖啡馆晒太阳',
    caption: '在窗台偷闻了一口肉桂拿铁，顺便给工位寄回一张暖纸明信片。',
    souvenir: '肉桂邮票',
    palette: ['#f8eadc', '#d5743c'],
  },
  {
    id: 'dali-erhai',
    city: '洱海风岸',
    title: '吹着海风发呆看云',
    caption: '提醒你：忙完这阵记得站起来喝口水、远眺 20 秒！',
    souvenir: '海风贝壳',
    palette: ['#e4eff5', '#3d7999'],
  },
  {
    id: 'kamakura-tram',
    city: '海街电车站',
    title: '等一班叮叮当当的绿皮电车',
    caption: '阳光把海面晒成碎金子，我蹲在栏杆上帮你拍了一卷胶片。',
    souvenir: '叮当车票',
    palette: ['#f6ede0', '#cc6b3d'],
  },
  {
    id: 'altay-cabin',
    city: '阿勒泰木屋',
    title: '在松林壁炉旁烤小鱼干',
    caption: '山谷里没有钉钉和会议，只有柴火噼啪响和绵软云朵。',
    souvenir: '松果徽章',
    palette: ['#efe8dc', '#8a5a36'],
  },
];

const SNACKS = [
  { id: '小鱼干饭团', label: '小鱼干饭团', hint: '管饱爱远游' },
  { id: '肉桂可颂', label: '肉桂可颂', hint: '容易偶遇街角咖啡馆' },
  { id: '抹茶铜锣烧', label: '抹茶铜锣烧', hint: '偏爱竹林与茶寮' },
];

const GEARS = [
  { id: '胶片相机', label: '胶片相机', hint: '明信片更有故事感' },
  { id: '折叠小伞', label: '折叠小伞', hint: '阴雨天也能出门' },
  { id: '幸运铃铛', label: '幸运铃铛', hint: '高概率偶遇好友的猫' },
];

const DURATIONS = [
  { sec: 60, label: '1 分钟短途', tag: '即刻试玩' },
  { sec: 30 * 60, label: '30 分钟散步', tag: '轻摸鱼' },
  { sec: 2 * 60 * 60, label: '2 小时采风', tag: '长途手信' },
];

const state: TravelState = {
  loaded: false,
  activeTrip: null,
  selectedSnack: SNACKS[0].id,
  selectedGear: GEARS[0].id,
  selectedDurationSec: 60,
  postcards: [],
  souvenirs: [],
  totalTrips: 0,
};

let loadPromise: Promise<void> | null = null;
let activeSubTab: 'pack' | 'album' = 'pack';

const BACKPACK_SVG = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" style="vertical-align:-2px;flex-shrink:0;"><path d="M5.2 8.2C5.2 5.9 7.1 4.4 10 4.4C12.9 4.4 14.8 5.9 14.8 8.2V15.4C14.8 16.3 14.1 17 13.2 17H6.8C5.9 17 5.2 16.3 5.2 15.4V8.2Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.5"/><path d="M7.6 4.5V3.6A2.4 2.4 0 0 1 12.4 3.6V4.5" stroke="currentColor" stroke-width="1.4"/><rect x="7.2" y="10.8" width="5.6" height="3.4" rx="1.2" stroke="currentColor" stroke-width="1.35"/></svg>`;

function esc(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch),
  );
}

function formatCountdown(returnAt: number): string {
  const sec = Math.max(0, Math.ceil((returnAt - Date.now()) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function resolveDestinations(host: MomoyuPluginHost): TravelDestination[] {
  const pluginData = host.content.getPluginData<{ destinations?: TravelDestination[] }>({});
  const remote = Array.isArray(pluginData?.destinations) ? pluginData.destinations : [];
  if (remote.length === 0) return DEFAULT_DESTINATIONS;
  const merged = new Map<string, TravelDestination>();
  for (const d of DEFAULT_DESTINATIONS) merged.set(d.id, d);
  for (const d of remote) {
    if (d && d.id && d.city) {
      const existing = merged.get(d.id);
      merged.set(d.id, {
        ...d,
        palette: d.palette || existing?.palette || ['#f6ede0', '#d5743c'],
      });
    }
  }
  return Array.from(merged.values());
}

async function ensureStateLoaded(host: MomoyuPluginHost): Promise<void> {
  if (state.loaded) return;
  if (!loadPromise) {
    loadPromise = (async () => {
      const saved = await host.storage.load<Partial<TravelState>>({});
      if (saved && typeof saved === 'object') {
        state.activeTrip = saved.activeTrip ?? null;
        state.selectedSnack = saved.selectedSnack || SNACKS[0].id;
        state.selectedGear = saved.selectedGear || GEARS[0].id;
        state.selectedDurationSec =
          typeof saved.selectedDurationSec === 'number' && saved.selectedDurationSec >= 30
            ? saved.selectedDurationSec
            : 60;
        state.postcards = Array.isArray(saved.postcards) ? saved.postcards.slice(0, 24) : [];
        state.souvenirs = Array.isArray(saved.souvenirs) ? saved.souvenirs : [];
        state.totalTrips = typeof saved.totalTrips === 'number' ? saved.totalTrips : state.postcards.length;
      }
      state.loaded = true;
      if (state.activeTrip) {
        if (Date.now() >= state.activeTrip.returnAt) {
          await completeTrip(host, false);
        } else {
          await syncAwayPresence(host, state.activeTrip);
        }
      }
      host.ui.requestRerender();
    })();
  }
  await loadPromise;
}

async function persist(host: MomoyuPluginHost): Promise<void> {
  await host.storage.save({
    activeTrip: state.activeTrip,
    selectedSnack: state.selectedSnack,
    selectedGear: state.selectedGear,
    selectedDurationSec: state.selectedDurationSec,
    postcards: state.postcards.slice(0, 24),
    souvenirs: state.souvenirs.slice(0, 40),
    totalTrips: state.totalTrips,
  });
}

async function syncAwayPresence(host: MomoyuPluginHost, trip: TravelTrip): Promise<void> {
  await host.pet.setPresence({
    mode: 'away',
    pluginId: 'travel-frog',
    badge: '旅行中',
    title: `去「${trip.destination.city}」采风啦`,
    note: `带着${trip.snack}和${trip.gear}出门摸鱼，带回明信片立刻拍桌喊你～`,
    returnAt: trip.returnAt,
  });
}

async function startTrip(host: MomoyuPluginHost): Promise<void> {
  const pool = resolveDestinations(host);
  const recentIds = new Set(state.postcards.slice(0, 2).map((p) => p.city));
  const candidates = pool.filter((d) => !recentIds.has(d.city));
  const pickList = candidates.length > 0 ? candidates : pool;
  const chosen = pickList[Math.floor(Math.random() * pickList.length)] || DEFAULT_DESTINATIONS[0];

  const ctx = host.pet.getContext();
  const friends = ctx.friendNames.filter(Boolean);
  const cameoChance = state.selectedGear === '幸运铃铛' ? 0.85 : 0.45;
  const friendCameo =
    friends.length > 0 && Math.random() < cameoChance
      ? friends[Math.floor(Math.random() * friends.length)]
      : null;

  const now = Date.now();
  const trip: TravelTrip = {
    destination: chosen,
    snack: state.selectedSnack,
    gear: state.selectedGear,
    startedAt: now,
    returnAt: now + state.selectedDurationSec * 1000,
    durationSec: state.selectedDurationSec,
    friendCameo,
  };
  state.activeTrip = trip;
  await persist(host);
  await syncAwayPresence(host, trip);
  host.pet.playSound('bell');
  host.pet.showToast(`小猫背上「${trip.gear}」出发去${chosen.city}啦！桌面上已贴好暖纸便利贴`);
  host.ui.requestRerender();
}

async function completeTrip(host: MomoyuPluginHost, earlyRecall: boolean): Promise<void> {
  const trip = state.activeTrip;
  if (!trip) return;
  state.activeTrip = null;
  state.totalTrips += 1;

  const cameoLine = trip.friendCameo
    ? `路上刚好偶遇了「${trip.friendCameo}」的小猫，一起晒了会儿太阳！`
    : '';
  const postcard: TravelPostcard = {
    id: `pc_${Date.now()}`,
    city: trip.destination.city,
    title: trip.destination.title,
    caption: cameoLine ? `${trip.destination.caption} ${cameoLine}` : trip.destination.caption,
    souvenir: trip.destination.souvenir,
    snack: trip.snack,
    gear: trip.gear,
    friendCameo: trip.friendCameo,
    arrivedAt: Date.now(),
    palette: trip.destination.palette || ['#f6ede0', '#d5743c'],
  };
  state.postcards.unshift(postcard);
  if (state.postcards.length > 24) state.postcards.length = 24;
  if (!state.souvenirs.includes(postcard.souvenir)) {
    state.souvenirs.unshift(postcard.souvenir);
  }
  await persist(host);
  await host.pet.setPresence(null);
  host.pet.playSound('unlock');
  host.pet.awardPoints(8, `旅行明信片 · ${postcard.city}`);
  activeSubTab = 'album';
  const arriveMsg = earlyRecall
    ? `小猫火速赶回桌面，带回了「${postcard.city}」明信片与『${postcard.souvenir}』！`
    : `📮 你的小猫从「${postcard.city}」旅行归来，带回『${postcard.souvenir}』与暖纸明信片！`;
  host.pet.showToast(arriveMsg);
  void host.pet.showDesktopNotice(arriveMsg, 5200);
  host.ui.requestRerender();
}

async function renderTravelPostcardBlob(
  card: TravelPostcard,
  host: MomoyuPluginHost,
): Promise<Blob> {
  const w = 900;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D 不可用');

  // Warm parchment base
  ctx.fillStyle = '#faf6ef';
  ctx.fillRect(0, 0, w, h);

  // Inner editorial frame
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  // Scenery card header banner
  const [bgLight, accent] = card.palette;
  const grad = ctx.createLinearGradient(54, 54, w - 54, 320);
  grad.addColorStop(0, bgLight);
  grad.addColorStop(1, '#f3e5d3');
  ctx.fillStyle = grad;
  ctx.fillRect(54, 54, w - 108, 250);

  // Decorative warm sun + hills
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.22;
  ctx.beginPath();
  ctx.arc(w - 170, 140, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(54, 304);
  ctx.quadraticCurveTo(280, 190, 520, 275);
  ctx.quadraticCurveTo(700, 215, w - 54, 285);
  ctx.lineTo(w - 54, 304);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Stamp seal
  ctx.save();
  ctx.translate(w - 148, 126);
  ctx.rotate(-0.14);
  ctx.strokeStyle = '#e46835';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(-62, -32, 124, 64);
  ctx.setLineDash([]);
  ctx.fillStyle = '#e46835';
  ctx.font = '700 18px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('摸摸鱼邮戳', 0, -4);
  ctx.font = '600 14px "PingFang SC", sans-serif';
  ctx.fillText(card.city, 0, 19);
  ctx.restore();

  // Headline inside scene
  const petCtx = host.pet.getContext();
  ctx.fillStyle = '#27201b';
  ctx.font = '800 38px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  ctx.fillText(`${card.city} · ${card.title}`, 86, 152);

  ctx.fillStyle = '#6f5f53';
  ctx.font = '600 20px "PingFang SC", sans-serif';
  ctx.fillText(`${petCtx.petName}（${petCtx.breedName}）的工位采风日记`, 86, 198);

  // Souvenir pill
  ctx.fillStyle = '#e46835';
  ctx.fillRect(86, 224, 220, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px "PingFang SC", sans-serif';
  ctx.fillText(`带回手信：${card.souvenir}`, 102, 250);

  // Body caption with line wrap
  ctx.fillStyle = '#27201b';
  ctx.font = '500 24px "PingFang SC", sans-serif';
  const maxChars = 28;
  const lines: string[] = [];
  for (let i = 0; i < card.caption.length; i += maxChars) {
    lines.push(card.caption.slice(i, i + maxChars));
  }
  lines.slice(0, 4).forEach((ln, idx) => {
    ctx.fillText(ln, 76, 370 + idx * 40);
  });

  // Footer meta
  const dateStr = new Date(card.arrivedAt).toLocaleDateString('zh-CN');
  ctx.fillStyle = '#8b7c70';
  ctx.font = '500 17px "PingFang SC", sans-serif';
  ctx.fillText(`行囊：${card.snack} + ${card.gear}   ·   ${dateStr}`, 76, 560);
  ctx.textAlign = 'right';
  ctx.fillText('摸摸鱼 Momoyu · lingjidan.cn', w - 76, 560);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('生成明信片图片失败'));
    }, 'image/png');
  });
}

const travelFrogPlugin: MomoyuPluginModule = {
  id: 'travel-frog',
  version: '1.0.0',

  renderStatusStrip(host) {
    void ensureStateLoaded(host);
    if (!state.activeTrip) return null;
    const left = formatCountdown(state.activeTrip.returnAt);
    return `
      <div class="cp-plugin-strip" data-open-plugin="travel-frog">
        <div class="cp-plugin-strip-main">
          <span class="cp-plugin-strip-badge" style="display:inline-flex;align-items:center;gap:4px;">${BACKPACK_SVG}旅行中</span>
          <strong>${esc(state.activeTrip.destination.city)}</strong>
          <span class="cp-plugin-strip-clock" id="cp-travel-strip-clock">${left}</span>
        </div>
        <span class="cp-plugin-strip-cta">看手账 ›</span>
      </div>`;
  },

  bindStatusStrip(container, host) {
    container
      .querySelector<HTMLElement>('[data-open-plugin="travel-frog"]')
      ?.addEventListener('click', () => host.ui.openPluginView('travel-frog'));
  },

  onTick(host) {
    if (!state.loaded) {
      void ensureStateLoaded(host);
      return;
    }
    if (!state.activeTrip) return;
    if (Date.now() >= state.activeTrip.returnAt) {
      void completeTrip(host, false);
      return;
    }
    const left = formatCountdown(state.activeTrip.returnAt);
    const stripClock = document.getElementById('cp-travel-strip-clock');
    if (stripClock) stripClock.textContent = left;
    const detailClock = document.getElementById('cp-travel-detail-clock');
    if (detailClock) detailClock.textContent = left;
  },

  renderView(container, host) {
    if (!state.loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">正在翻开旅行手账…</div>`;
      void ensureStateLoaded(host);
      return;
    }

    const trip = state.activeTrip;
    const destCount = resolveDestinations(host).length;

    container.innerHTML = `
      <div class="cp-room-bar">
        <button type="button" class="cp-back-btn" id="btn-travel-back">‹ 百宝箱</button>
        <span class="cp-stamp" style="display:inline-flex;align-items:center;gap:4px;">${BACKPACK_SVG} 采风 ${state.totalTrips} 次 · 手信 ${state.souvenirs.length} 件</span>
      </div>

      <div class="cp-mini-seg" style="width:100%;display:grid;grid-template-columns:1fr 1fr;padding:3px;">
        <button type="button" class="${activeSubTab === 'pack' ? 'active' : ''}" data-travel-tab="pack">${trip ? '旅途实况' : '收拾行囊'}</button>
        <button type="button" class="${activeSubTab === 'album' ? 'active' : ''}" data-travel-tab="album">明信片册 (${state.postcards.length})</button>
      </div>

      ${
        activeSubTab === 'pack'
          ? trip
            ? `
              <div class="cp-card" style="gap:10px;border:1.5px solid var(--cp-accent);background:linear-gradient(155deg, rgba(228,104,53,0.10), var(--cp-card));">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent);">正在采风 · 桌面已留便签</span>
                  <strong id="cp-travel-detail-clock" style="font-size:14px;color:var(--cp-accent);font-variant-numeric:tabular-nums;">${formatCountdown(trip.returnAt)}</strong>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  ${host.pet.renderCatPortrait(host.pet.getContext().breed, 44, host.pet.getContext().collarColor)}
                  <div style="min-width:0;flex:1;">
                    <strong style="display:block;font-size:13.5px;">目的地：${esc(trip.destination.city)}</strong>
                    <small style="display:block;font-size:11px;color:var(--cp-ink-2);line-height:1.45;">
                      行囊装了「${esc(trip.snack)}」+「${esc(trip.gear)}」，回来后会拍桌送你明信片与限定手信！
                    </small>
                  </div>
                </div>
                <button type="button" class="cp-btn primary" id="btn-travel-recall" style="width:100%;">摇摇小鱼干 · 立刻唤回并收明信片</button>
              </div>`
            : `
              <div class="cp-card" style="gap:9px;">
                <div class="cp-sec-head" style="padding:0;">
                  <span>1. 塞一份便携点心</span>
                  <span style="font-size:10px;color:var(--cp-ink-3);">云端已热更 ${destCount} 处目的地</span>
                </div>
                <div class="cp-chips">
                  ${SNACKS.map(
                    (s) =>
                      `<button type="button" class="cp-chip ${state.selectedSnack === s.id ? 'active' : ''}" data-pick-snack="${esc(s.id)}" title="${esc(s.hint)}">${esc(s.label)}</button>`,
                  ).join('')}
                </div>

                <div class="cp-sec-head" style="padding:0;margin-top:2px;"><span>2. 挑一件随身小物</span></div>
                <div class="cp-chips">
                  ${GEARS.map(
                    (g) =>
                      `<button type="button" class="cp-chip ${state.selectedGear === g.id ? 'active' : ''}" data-pick-gear="${esc(g.id)}" title="${esc(g.hint)}">${esc(g.label)}</button>`,
                  ).join('')}
                </div>

                <div class="cp-sec-head" style="padding:0;margin-top:2px;"><span>3. 行程节奏</span></div>
                <div class="cp-chips">
                  ${DURATIONS.map(
                    (d) =>
                      `<button type="button" class="cp-chip ${state.selectedDurationSec === d.sec ? 'active' : ''}" data-pick-dur="${d.sec}">${esc(d.label)} · ${esc(d.tag)}</button>`,
                  ).join('')}
                </div>

                <button type="button" class="cp-btn primary" id="btn-travel-go" style="width:100%;margin-top:4px;padding:9px;">
                  ${BACKPACK_SVG}<span>背上行囊 · 放小猫出门旅行</span>
                </button>
              </div>`
          : state.postcards.length === 0
            ? `<div class="cp-card" style="align-items:center;text-align:center;padding:22px 14px;">
                 <strong style="font-size:12.5px;">明信片册还是空的</strong>
                 <small style="font-size:11px;color:var(--cp-ink-2);">先给小猫收拾行囊出门逛一圈（选 1 分钟短途马上就能收到第一张明信片！）</small>
                 <button type="button" class="cp-btn primary" id="btn-go-pack" style="width:100%;">去收拾行囊</button>
               </div>`
            : `
              ${
                state.souvenirs.length > 0
                  ? `<div class="cp-card" style="gap:6px;">
                       <div class="cp-sec-head" style="padding:0;"><span>已带回手信架 (${state.souvenirs.length})</span></div>
                       <div class="cp-chips">
                         ${state.souvenirs.map((sv) => `<span class="cp-breed-pill">✦ ${esc(sv)}</span>`).join('')}
                       </div>
                     </div>`
                  : ''
              }
              ${state.postcards
                .map(
                  (pc) => `
                    <div class="cp-card" style="gap:6px;">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                        <strong style="font-size:12.5px;">${esc(pc.city)} · ${esc(pc.title)}</strong>
                        <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent);">${esc(pc.souvenir)}</span>
                      </div>
                      <small style="font-size:11px;color:var(--cp-ink-2);line-height:1.5;">${esc(pc.caption)}</small>
                      <div style="display:flex;align-items:center;justify-content:space-between;font-size:10px;color:var(--cp-ink-3);">
                        <span>${esc(pc.snack)} · ${esc(pc.gear)}</span>
                        <button type="button" class="cp-link-btn" data-export-pc="${esc(pc.id)}" style="font-size:10.5px;">存明信片 PNG</button>
                      </div>
                    </div>`,
                )
                .join('')}`
      }
    `;

    container.querySelector('#btn-travel-back')?.addEventListener('click', () => host.ui.goBackToToolbox());
    container.querySelectorAll<HTMLButtonElement>('[data-travel-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSubTab = btn.dataset.travelTab === 'album' ? 'album' : 'pack';
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-pick-snack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedSnack = btn.dataset.pickSnack || SNACKS[0].id;
        void persist(host);
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-pick-gear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedGear = btn.dataset.pickGear || GEARS[0].id;
        void persist(host);
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-pick-dur]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedDurationSec = Number(btn.dataset.pickDur || 60);
        void persist(host);
        host.ui.requestRerender();
      });
    });
    container.querySelector('#btn-travel-go')?.addEventListener('click', () => void startTrip(host));
    container.querySelector('#btn-travel-recall')?.addEventListener('click', () => void completeTrip(host, true));
    container.querySelector('#btn-go-pack')?.addEventListener('click', () => {
      activeSubTab = 'pack';
      host.ui.requestRerender();
    });
    container.querySelectorAll<HTMLButtonElement>('[data-export-pc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pc = state.postcards.find((x) => x.id === btn.dataset.exportPc);
        if (!pc) return;
        try {
          const blob = await renderTravelPostcardBlob(pc, host);
          const mode = await host.pet.copyOrDownloadBlob(blob, `momoyu-travel-${pc.id}.png`);
          host.pet.showToast(
            mode === 'copied'
              ? '暖纸旅行明信片已复制到剪贴板，直接 Cmd+V 晒给搭子！'
              : '暖纸旅行明信片 PNG 已保存！',
          );
        } catch (err) {
          host.pet.showToast(`导出明信片失败：${String(err)}`, true);
        }
      });
    });
  },

  async onDisable(host) {
    if (state.activeTrip) {
      state.activeTrip = null;
      await persist(host);
    }
    await host.pet.setPresence(null);
  },
};

export default travelFrogPlugin;
