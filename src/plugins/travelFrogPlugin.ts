import postcardKyotoUrl from '../assets/atelier/postcards/kyoto-bamboo.webp';
import postcardWukangUrl from '../assets/atelier/postcards/shanghai-wukang.webp';
import postcardErhaiUrl from '../assets/atelier/postcards/dali-erhai.webp';
import postcardKamakuraUrl from '../assets/atelier/postcards/kamakura-tram.webp';
import postcardAltayUrl from '../assets/atelier/postcards/altay-cabin.webp';
import itemBackpackUrl from '../assets/atelier/items/backpack.webp';
import snackOnigiriUrl from '../assets/atelier/items/snack-onigiri.webp';
import snackCroissantUrl from '../assets/atelier/items/snack-croissant.webp';
import snackDorayakiUrl from '../assets/atelier/items/snack-dorayaki.webp';
import gearCameraUrl from '../assets/atelier/items/gear-camera.webp';
import gearUmbrellaUrl from '../assets/atelier/items/gear-umbrella.webp';
import gearBellUrl from '../assets/atelier/items/gear-bell.webp';
import { renderLiveCatPortraitDataUrl } from '../social/liveCatAvatar';
import { drawRealQrCode } from '../social/posterGenerator';
import type {
  CloudTravelPostcardRecord,
  CoopTravelPostcardPayload,
  MomoyuPluginHost,
  MomoyuPluginModule,
} from './types';

interface TravelDestination {
  id: string;
  city: string;
  title: string;
  caption: string;
  souvenir: string;
  imageUrl?: string;
  palette?: [string, string];
}

const POSTCARD_ART_BY_ID: Record<string, string> = {
  'kyoto-bamboo': postcardKyotoUrl,
  'shanghai-wukang': postcardWukangUrl,
  'dali-erhai': postcardErhaiUrl,
  'kamakura-tram': postcardKamakuraUrl,
  'altay-cabin': postcardAltayUrl,
};

const POSTCARD_ART_BY_CITY: Record<string, string> = {
  岚山竹径: postcardKyotoUrl,
  梧桐街角: postcardWukangUrl,
  洱海风岸: postcardErhaiUrl,
  海街电车站: postcardKamakuraUrl,
  阿勒泰木屋: postcardAltayUrl,
};

function resolvePostcardArtUrl(pc: { destinationId?: string; city?: string; imageUrl?: string }): string {
  if (pc.imageUrl) return pc.imageUrl;
  if (pc.destinationId && POSTCARD_ART_BY_ID[pc.destinationId]) {
    return POSTCARD_ART_BY_ID[pc.destinationId];
  }
  if (pc.city && POSTCARD_ART_BY_CITY[pc.city]) {
    return POSTCARD_ART_BY_CITY[pc.city];
  }
  return postcardWukangUrl;
}

interface TravelTrip {
  destination: TravelDestination;
  snack: string;
  gear: string;
  startedAt: number;
  returnAt: number;
  durationSec: number;
  friendCameoId?: string | null;
  friendCameo?: string | null;
  friendCameoBreed?: string | null;
}

interface TravelPostcard {
  id: string;
  cloudId?: string;
  cloudKind?: 'travel_postcard' | 'travel_reply';
  cloudDirection?: 'incoming' | 'outgoing';
  cloudPeerId?: string;
  cloudSynced?: boolean;
  destinationId?: string;
  city: string;
  title: string;
  caption: string;
  souvenir: string;
  snack: string;
  gear: string;
  myBreed?: string;
  friendCameo?: string | null;
  friendCameoBreed?: string | null;
  arrivedAt: number;
  imageUrl?: string;
  palette: [string, string];
}

interface TravelState {
  loaded: boolean;
  activeTrip: TravelTrip | null;
  selectedSnack: string;
  selectedGear: string;
  selectedDurationSec: number;
  selectedTargetPeerId: string | null;
  postcards: TravelPostcard[];
  souvenirs: string[];
  repliedCloudIds: string[];
  totalTrips: number;
}

const DEFAULT_DESTINATIONS: TravelDestination[] = [
  {
    id: 'kyoto-bamboo',
    city: '岚山竹径',
    title: '竹林茶寮歇脚',
    caption: '竹叶沙沙响得像敲青轴，我蜷在茶寮木檐下打了个盹，顺手夹了一片带露水的青竹书签回来。',
    souvenir: '青竹书签',
    palette: ['#e9f0e4', '#5c7c58'],
  },
  {
    id: 'shanghai-wukang',
    city: '梧桐街角',
    title: '暖阳咖啡馆晒太阳',
    caption: '梧桐树影落满窗台，我偷闻了一口肉桂拿铁，顺便替你在转角邮筒寄回一张暖纸明信片。',
    souvenir: '肉桂邮票',
    palette: ['#f8eadc', '#d5743c'],
  },
  {
    id: 'dali-erhai',
    city: '洱海风岸',
    title: '吹着海风发呆看云',
    caption: '海风把胡须吹得直晃，我蹲在岸边看了一下午云，顺便帮你捡了枚贝壳带回工位。',
    souvenir: '海风贝壳',
    palette: ['#e4eff5', '#3d7999'],
  },
  {
    id: 'kamakura-tram',
    city: '海街电车站',
    title: '等一班绿皮电车',
    caption: '阳光把海面晒成碎金子，我蹲在海边栏杆上听电车叮叮当当，顺手拍了一卷胶片。',
    souvenir: '叮当车票',
    palette: ['#f6ede0', '#cc6b3d'],
  },
  {
    id: 'altay-cabin',
    city: '阿勒泰木屋',
    title: '松林壁炉烤小鱼干',
    caption: '山谷里只有柴火噼啪响和软绵绵的云朵，我烤香了小鱼干，还捡了一枚松果塞进背包。',
    souvenir: '松果徽章',
    palette: ['#efe8dc', '#8a5a36'],
  },
];

const SNACKS = [
  { id: '小鱼干饭团', label: '小鱼干饭团', hint: '管饱爱远游', icon: snackOnigiriUrl },
  { id: '肉桂可颂', label: '肉桂可颂', hint: '偏爱咖啡馆', icon: snackCroissantUrl },
  { id: '抹茶铜锣烧', label: '抹茶铜锣烧', hint: '竹林茶寮缘', icon: snackDorayakiUrl },
];

const GEARS = [
  { id: '胶片相机', label: '胶片相机', hint: '定格好风景', icon: gearCameraUrl },
  { id: '折叠小伞', label: '折叠小伞', hint: '晴雨都能逛', icon: gearUmbrellaUrl },
  { id: '幸运铃铛', label: '幸运铃铛', hint: '易偶遇搭子', icon: gearBellUrl },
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
  selectedTargetPeerId: null,
  postcards: [],
  souvenirs: [],
  repliedCloudIds: [],
  totalTrips: 0,
};

const REPLY_SOUVENIRS = ['桂花糯米团', '海盐焦糖饼', '蜜桃乌龙茶包', '手工猫爪饼干', '暖阳柑橘糖'];
let cloudRecords: CloudTravelPostcardRecord[] = [];
let cloudSyncing = false;
let lastCloudSyncAt = 0;
let replyingCloudId: string | null = null;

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
        state.selectedTargetPeerId =
          typeof saved.selectedTargetPeerId === 'string' && saved.selectedTargetPeerId
            ? saved.selectedTargetPeerId
            : null;
        state.postcards = Array.isArray(saved.postcards) ? saved.postcards.slice(0, 24) : [];
        state.souvenirs = Array.isArray(saved.souvenirs) ? saved.souvenirs : [];
        state.repliedCloudIds = Array.isArray(saved.repliedCloudIds) ? saved.repliedCloudIds.slice(0, 60) : [];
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
    selectedTargetPeerId: state.selectedTargetPeerId,
    postcards: state.postcards.slice(0, 24),
    souvenirs: state.souvenirs.slice(0, 40),
    repliedCloudIds: state.repliedCloudIds.slice(0, 60),
    totalTrips: state.totalTrips,
  });
}

async function syncCloudPostcards(host: MomoyuPluginHost, force = false): Promise<void> {
  if (!host.pet.fetchCoopPostcards || cloudSyncing) return;
  if (!force && Date.now() - lastCloudSyncAt < 8000 && cloudRecords.length > 0) return;
  cloudSyncing = true;
  try {
    const list = await host.pet.fetchCoopPostcards();
    cloudRecords = Array.isArray(list) ? list : [];
    lastCloudSyncAt = Date.now();
  } catch {
    // non-fatal offline
  } finally {
    cloudSyncing = false;
    host.ui.requestRerender();
  }
}

function buildMergedPostcards(host: MomoyuPluginHost): TravelPostcard[] {
  const ctx = host.pet.getContext();
  const seenCardIds = new Set<string>();
  const seenCloudIds = new Set<string>();
  const merged: TravelPostcard[] = [];

  for (const local of state.postcards) {
    if (local.id) seenCardIds.add(local.id);
    if (local.cloudId) seenCloudIds.add(local.cloudId);
    merged.push(local);
  }

  for (const rec of cloudRecords) {
    if (rec.id && seenCloudIds.has(rec.id)) continue;
    if (rec.mine && rec.payload.cardId && seenCardIds.has(rec.payload.cardId)) {
      const existing = merged.find((m) => m.id === rec.payload.cardId);
      if (existing) {
        existing.cloudId = rec.id;
        existing.cloudSynced = true;
        existing.cloudDirection = 'outgoing';
        existing.cloudKind = rec.kind;
        existing.cloudPeerId = rec.to.id;
      }
      continue;
    }
    const peer = rec.mine ? rec.to : rec.from;
    const isReply = rec.kind === 'travel_reply';
    merged.push({
      id: `cloud_${rec.id}`,
      cloudId: rec.id,
      cloudKind: rec.kind,
      cloudDirection: rec.mine ? 'outgoing' : 'incoming',
      cloudPeerId: peer.id,
      cloudSynced: true,
      destinationId: rec.payload.destId || undefined,
      city: rec.payload.city || '梧桐街角',
      title: rec.payload.title || (isReply ? '暖心手信回礼' : '双猫云端联名'),
      caption: rec.payload.diary || `${peer.name}的小猫寄来一张采风明信片！`,
      souvenir: rec.payload.souvenir || '暖心小礼',
      snack: rec.payload.snack || (isReply ? '手信回礼' : '云端采风'),
      gear: rec.payload.gear || '胶片相机',
      myBreed: rec.mine ? ctx.breed || rec.from.breed || 'ragdoll' : rec.from.breed || 'calico',
      friendCameo: peer.name || '工位搭子',
      friendCameoBreed: rec.mine ? peer.breed || 'calico' : ctx.breed || rec.to.breed || 'ragdoll',
      arrivedAt: Date.parse(rec.createdAt) || Date.now(),
      palette: ['#f6ede0', '#d5743c'],
    });
  }

  merged.sort((a, b) => (b.arrivedAt || 0) - (a.arrivedAt || 0));
  return merged;
}

async function sendTravelReplyForCard(host: MomoyuPluginHost, pc: TravelPostcard): Promise<void> {
  if (!pc.cloudId || !pc.cloudPeerId || !host.pet.sendCoopPostcard || replyingCloudId) return;
  replyingCloudId = pc.cloudId;
  host.ui.requestRerender();
  try {
    const ctx = host.pet.getContext();
    const souvenir = REPLY_SOUVENIRS[Math.floor(Math.random() * REPLY_SOUVENIRS.length)];
    const payload: CoopTravelPostcardPayload = {
      v: 1,
      cardId: `reply_${Date.now()}`,
      replyToId: pc.cloudId,
      destId: pc.destinationId || 'shanghai-wukang',
      city: pc.city,
      title: '暖心手信回礼',
      souvenir,
      snack: '工位回礼',
      gear: '幸运铃铛',
      diary: `收到你从「${pc.city}」寄来的联名明信片啦！我家${ctx.petName}回寄了一份「${souvenir}」，愿你摸鱼愉快～`,
      fromName: ctx.petName,
      fromBreed: ctx.breed,
      toName: pc.friendCameo || '工位搭子',
      toBreed: pc.friendCameoBreed || 'calico',
    };
    const res = await host.pet.sendCoopPostcard(pc.cloudPeerId, 'travel_reply', payload);
    if (res?.id) {
      if (!state.repliedCloudIds.includes(pc.cloudId)) {
        state.repliedCloudIds.unshift(pc.cloudId);
        await persist(host);
      }
      host.pet.playSound('unlock');
      host.pet.awardPoints(5, `回寄手信 · ${souvenir}`);
      host.pet.showToast(`已给「${pc.friendCameo || '搭子'}」回寄「${souvenir}」，对方桌面与小程序都会收到！`);
      void syncCloudPostcards(host, true);
    } else {
      host.pet.showToast('手信回礼发送失败，请确认你们仍是好友且网络正常', true);
    }
  } finally {
    replyingCloudId = null;
    host.ui.requestRerender();
  }
}

async function syncAwayPresence(host: MomoyuPluginHost, trip: TravelTrip): Promise<void> {
  await host.pet.setPresence({
    mode: 'away',
    pluginId: 'travel-frog',
    badge: '旅行中',
    title: `去「${trip.destination.city}」采风啦`,
    note: `背着${trip.snack}和${trip.gear}采风中，带回明信片立刻拍桌喊你～`,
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
  const peers =
    ctx.friendPeers && ctx.friendPeers.length > 0
      ? ctx.friendPeers.filter((p) => Boolean(p?.name))
      : ctx.friendNames.filter(Boolean).map((name) => ({ id: '', name, breed: 'calico' }));
  const explicitPeer = state.selectedTargetPeerId
    ? peers.find((p) => p.id === state.selectedTargetPeerId) || null
    : null;
  const cameoChance = state.selectedGear === '幸运铃铛' ? 0.85 : 0.45;
  const pickedPeer =
    explicitPeer ||
    (peers.length > 0 && Math.random() < cameoChance
      ? peers[Math.floor(Math.random() * peers.length)]
      : null);
  const friendCameoId = pickedPeer?.id || null;
  const friendCameo = pickedPeer ? pickedPeer.name : null;
  const friendCameoBreed = pickedPeer ? pickedPeer.breed : null;

  const now = Date.now();
  const trip: TravelTrip = {
    destination: chosen,
    snack: state.selectedSnack,
    gear: state.selectedGear,
    startedAt: now,
    returnAt: now + state.selectedDurationSec * 1000,
    durationSec: state.selectedDurationSec,
    friendCameoId,
    friendCameo,
    friendCameoBreed,
  };
  state.activeTrip = trip;
  await persist(host);
  await host.pet.setDesktopMail(null);
  await syncAwayPresence(host, trip);
  host.pet.playSound('bell');
  host.pet.showToast(`小猫戴上小草帽去${chosen.city}悠闲采风啦！寄回明信片立刻喊你`);
  host.ui.requestRerender();
}

async function completeTrip(host: MomoyuPluginHost, earlyRecall: boolean): Promise<void> {
  const trip = state.activeTrip;
  if (!trip) return;
  state.activeTrip = null;
  state.totalTrips += 1;

  const petCtx = host.pet.getContext();
  const cameoLine = trip.friendCameo
    ? `路上刚好偶遇了「${trip.friendCameo}」的小猫，一起晒了会儿太阳！`
    : '';
  const postcard: TravelPostcard = {
    id: `pc_${Date.now()}`,
    destinationId: trip.destination.id,
    city: trip.destination.city,
    title: trip.destination.title,
    caption: cameoLine ? `${trip.destination.caption} ${cameoLine}` : trip.destination.caption,
    souvenir: trip.destination.souvenir,
    snack: trip.snack,
    gear: trip.gear,
    myBreed: petCtx.breed || 'ragdoll',
    friendCameo: trip.friendCameo,
    friendCameoBreed: trip.friendCameoBreed,
    arrivedAt: Date.now(),
    imageUrl: trip.destination.imageUrl,
    palette: trip.destination.palette || ['#f6ede0', '#d5743c'],
  };
  state.postcards.unshift(postcard);
  if (state.postcards.length > 24) state.postcards.length = 24;
  if (!state.souvenirs.includes(postcard.souvenir)) {
    state.souvenirs.unshift(postcard.souvenir);
  }
  await persist(host);
  await host.pet.setPresence(null);
  // Drop a wobbling red-wax-seal envelope next to the desktop keyboard when returning naturally
  if (!earlyRecall) {
    await host.pet.setDesktopMail({
      pluginId: 'travel-frog',
      title: `收到「${postcard.city}」明信片`,
      subtitle: postcard.city,
    });
  } else {
    await host.pet.setDesktopMail(null);
  }
  host.pet.playSound('unlock');
  host.pet.awardPoints(8, `旅行明信片 · ${postcard.city}`);
  activeSubTab = 'album';
  const arriveMsg = earlyRecall
    ? `小猫火速赶回桌面，带回「${postcard.city}」明信片与「${postcard.souvenir}」！`
    : `小猫从「${postcard.city}」采风归来，带回「${postcard.souvenir}」与暖纸明信片！`;
  host.pet.showToast(arriveMsg);
  void host.pet.showDesktopNotice(arriveMsg, 5200);
  host.ui.requestRerender();

  // Real cloud co-op delivery: send signed/structured postcard to friend's desktop & WeChat Mini-Program!
  if (trip.friendCameoId && host.pet.sendCoopPostcard) {
    const cloudPayload: CoopTravelPostcardPayload = {
      v: 1,
      cardId: postcard.id,
      destId: postcard.destinationId || 'shanghai-wukang',
      city: postcard.city,
      title: postcard.title,
      souvenir: postcard.souvenir,
      snack: postcard.snack,
      gear: postcard.gear,
      diary: postcard.caption,
      fromName: petCtx.petName,
      fromBreed: petCtx.breed || 'ragdoll',
      toName: trip.friendCameo || '工位搭子',
      toBreed: trip.friendCameoBreed || 'calico',
    };
    void host.pet
      .sendCoopPostcard(trip.friendCameoId, 'travel_postcard', cloudPayload)
      .then(async (res) => {
        if (res?.id) {
          postcard.cloudId = res.id;
          postcard.cloudSynced = true;
          postcard.cloudDirection = 'outgoing';
          postcard.cloudKind = 'travel_postcard';
          postcard.cloudPeerId = trip.friendCameoId || undefined;
          await persist(host);
          host.pet.showToast(`联名明信片已同步寄往「${trip.friendCameo}」的桌面与「晃晃神」小程序！`);
          host.ui.requestRerender();
        }
      });
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function renderTravelPostcardBlob(
  card: TravelPostcard,
  host: MomoyuPluginHost,
): Promise<Blob> {
  const w = 900;
  const h = 680;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D 不可用');

  // Warm parchment stationery base
  ctx.fillStyle = '#faf6ef';
  ctx.fillRect(0, 0, w, h);

  // Subtle editorial border
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Full real watercolor postcard artwork framed at top (804 × 404)
  const artX = 48;
  const artY = 48;
  const artW = w - 96;
  const artH = 404;
  const artImg = await loadImageElement(resolvePostcardArtUrl(card));

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(artX, artY, artW, artH, 16);
  ctx.clip();
  if (artImg) {
    const scale = Math.max(artW / artImg.naturalWidth, artH / artImg.naturalHeight);
    const dw = artImg.naturalWidth * scale;
    const dh = artImg.naturalHeight * scale;
    ctx.drawImage(artImg, artX + (artW - dw) / 2, artY + (artH - dh) / 2, dw, dh);
  } else {
    const [bgLight] = card.palette;
    ctx.fillStyle = bgLight || '#f3e5d3';
    ctx.fillRect(artX, artY, artW, artH);
  }
  // Subtle bottom scrim for title legibility
  const scrim = ctx.createLinearGradient(0, artY + artH - 110, 0, artY + artH);
  scrim.addColorStop(0, 'rgba(30, 20, 12, 0)');
  scrim.addColorStop(1, 'rgba(30, 20, 12, 0.62)');
  ctx.fillStyle = scrim;
  ctx.fillRect(artX, artY + artH - 110, artW, 110);
  ctx.restore();

  // Headline on bottom-left of artwork + breed-specific watercolor cat corner medallions
  const petCtx = host.pet.getContext();
  ctx.fillStyle = '#fffdf9';
  ctx.font = '800 32px "PingFang SC", "Microsoft YaHei UI", sans-serif';
  ctx.fillText(`${card.city} · ${card.title}`, artX + 26, artY + artH - 44);
  ctx.fillStyle = 'rgba(255, 250, 242, 0.88)';
  ctx.font = '600 17px "PingFang SC", sans-serif';
  ctx.fillText(`${petCtx.petName}（${petCtx.breedName}）的采风明信片`, artX + 26, artY + artH - 18);

  const myBreedId = card.myBreed || petCtx.breed || 'ragdoll';
  const myCatImg = await loadImageElement(renderLiveCatPortraitDataUrl(myBreedId, { sizePx: 192, framing: 'head' }));
  const friendCatImg = card.friendCameo
    ? await loadImageElement(
        renderLiveCatPortraitDataUrl(card.friendCameoBreed || 'calico', { sizePx: 192, framing: 'head' }),
      )
    : null;
  const drawStampAvatar = (im: HTMLImageElement | null, cx: number, cy: number, r: number) => {
    if (!im) return;
    ctx.save();
    ctx.fillStyle = '#faf6ef';
    ctx.strokeStyle = '#fffdf9';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(im, cx - r * 0.84, cy - r * 0.84, r * 1.68, r * 1.68);
    ctx.restore();
  };
  if (friendCatImg) {
    drawStampAvatar(friendCatImg, artX + artW - 102, artY + artH - 48, 32);
  }
  drawStampAvatar(myCatImg, artX + artW - 50, artY + artH - 48, 34);

  // Tilted warm-paper red-ink postmark seal on top-right of artwork
  ctx.save();
  ctx.translate(artX + artW - 88, artY + 52);
  ctx.rotate(-0.11);
  ctx.fillStyle = 'rgba(250, 246, 239, 0.90)';
  ctx.beginPath();
  ctx.roundRect(-64, -28, 128, 56, 8);
  ctx.fill();
  ctx.strokeStyle = '#d95729';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#c94b1e';
  ctx.font = '700 16px "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('摸摸鱼邮戳', 0, -4);
  ctx.fillStyle = '#6d5c4e';
  ctx.font = '600 13px "PingFang SC", sans-serif';
  ctx.fillText(card.city, 0, 17);
  ctx.restore();

  // Diary prose below artwork (leave room on right for scannable QR stamp)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201b';
  ctx.font = '500 21px "PingFang SC", sans-serif';
  const maxChars = 28;
  const lines: string[] = [];
  for (let i = 0; i < card.caption.length; i += maxChars) {
    lines.push(card.caption.slice(i, i + maxChars));
  }
  lines.slice(0, 3).forEach((ln, idx) => {
    ctx.fillText(ln, 54, 498 + idx * 35);
  });

  // Footer souvenir + date + signature
  const dateStr = new Date(card.arrivedAt).toLocaleDateString('zh-CN');
  ctx.fillStyle = '#e46835';
  ctx.font = '700 17px "PingFang SC", sans-serif';
  ctx.fillText(`手信 · ${card.souvenir}`, 54, 626);
  ctx.fillStyle = '#8b7c70';
  ctx.font = '500 15px "PingFang SC", sans-serif';
  ctx.fillText(`行囊：${card.snack} + ${card.gear} · ${dateStr} · lingjidan.cn`, 212, 626);

  // Scannable miniature QR code stamp on bottom-right so Xiaohongshu viewers can scan & adopt!
  drawRealQrCode(ctx, w - 154, 486, 106, 'https://lingjidan.cn/');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8b7c70';
  ctx.font = '600 12px "PingFang SC", sans-serif';
  ctx.fillText('扫码领养同款猫', w - 101, 612);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('生成明信片图片失败'));
    }, 'image/png');
  });
}

function renderPostcardArtworkHtml(pc: TravelPostcard, fallbackBreed: string): string {
  const artUrl = resolvePostcardArtUrl(pc);
  const myBreed = pc.myBreed || fallbackBreed || 'ragdoll';
  const myCatSrc = renderLiveCatPortraitDataUrl(myBreed, { sizePx: 128, framing: 'head' });
  const friendCatSrc = pc.friendCameo
    ? renderLiveCatPortraitDataUrl(pc.friendCameoBreed || 'calico', { sizePx: 128, framing: 'head' })
    : '';
  return `
    <div class="cp-postcard-photo-wrap">
      <img class="cp-postcard-photo" src="${artUrl}" alt="${esc(pc.city)}" loading="lazy" draggable="false" />
      <div class="cp-postcard-postmark">摸摸鱼邮戳<small>${esc(pc.city)}</small></div>
      <div class="cp-postcard-cat-stamps" title="本张明信片的寄信小猫">
        ${
          friendCatSrc
            ? `<span class="cp-postcard-cat-dot friend"><img src="${friendCatSrc}" alt="" draggable="false" /></span>`
            : ''
        }
        <span class="cp-postcard-cat-dot"><img src="${myCatSrc}" alt="" draggable="false" /></span>
      </div>
      <div class="cp-postcard-scrim">
        <span class="cp-postcard-title">${esc(pc.city)} · ${esc(pc.title)}</span>
      </div>
    </div>`;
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

    try {
      if (window.localStorage.getItem('momoyu_travel_open_album') === '1') {
        window.localStorage.removeItem('momoyu_travel_open_album');
        activeSubTab = 'album';
      }
    } catch {}

    const trip = state.activeTrip;
    const destCount = resolveDestinations(host).length;
    const petCtx = host.pet.getContext();
    const currentBreed = petCtx.breed || 'ragdoll';
    const realPeers = (petCtx.friendPeers || []).filter((p) => Boolean(p?.id && p.id !== '__coach__'));
    const allPostcards = buildMergedPostcards(host);
    if (!trip && activeSubTab === 'album') {
      void host.pet.setDesktopMail(null);
      void syncCloudPostcards(host, false);
    }

    container.innerHTML = `
      <div class="cp-room-bar">
        <button type="button" class="cp-back-btn" id="btn-travel-back">‹ 百宝箱</button>
        <span class="cp-stamp" style="display:inline-flex;align-items:center;gap:4px;">${BACKPACK_SVG} 采风 ${state.totalTrips} 次 · 明信片 ${allPostcards.length} 张</span>
      </div>

      <div class="cp-mini-seg" style="width:100%;display:grid;grid-template-columns:1fr 1fr;padding:3px;">
        <button type="button" class="${activeSubTab === 'pack' ? 'active' : ''}" data-travel-tab="pack">${trip ? '旅途实况' : '收拾行囊'}</button>
        <button type="button" class="${activeSubTab === 'album' ? 'active' : ''}" data-travel-tab="album">明信片册 (${allPostcards.length})</button>
      </div>

      ${
        activeSubTab === 'pack'
          ? trip
            ? `
              <div class="cp-card cp-travel-live-card">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent-text);">正在采风 · 桌面已留便签</span>
                  <strong id="cp-travel-detail-clock" style="font-size:14px;color:var(--cp-accent-text);font-variant-numeric:tabular-nums;">${formatCountdown(trip.returnAt)}</strong>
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
                  <span style="font-size:10px;color:var(--cp-ink-3);">已收录 ${destCount} 处采风地</span>
                </div>
                <div class="cp-pack-grid">
                  ${SNACKS.map(
                    (s) => `
                      <button type="button" class="cp-pack-tile ${state.selectedSnack === s.id ? 'active' : ''}" data-pick-snack="${esc(s.id)}" title="${esc(s.hint)}">
                        <span class="cp-pack-tile-art"><img src="${s.icon}" alt="" draggable="false" /></span>
                        <strong>${esc(s.label)}</strong>
                        <small>${esc(s.hint)}</small>
                      </button>`,
                  ).join('')}
                </div>

                <div class="cp-sec-head" style="padding:0;margin-top:2px;"><span>2. 挑一件随身小物</span></div>
                <div class="cp-pack-grid">
                  ${GEARS.map(
                    (g) => `
                      <button type="button" class="cp-pack-tile ${state.selectedGear === g.id ? 'active' : ''}" data-pick-gear="${esc(g.id)}" title="${esc(g.hint)}">
                        <span class="cp-pack-tile-art"><img src="${g.icon}" alt="" draggable="false" /></span>
                        <strong>${esc(g.label)}</strong>
                        <small>${esc(g.hint)}</small>
                      </button>`,
                  ).join('')}
                </div>

                <div class="cp-sec-head" style="padding:0;margin-top:2px;"><span>3. 行程节奏</span></div>
                <div class="cp-mini-seg" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);padding:3px;">
                  ${DURATIONS.map(
                    (d) =>
                      `<button type="button" class="${state.selectedDurationSec === d.sec ? 'active' : ''}" data-pick-dur="${d.sec}" title="${esc(d.tag)}">${esc(d.label)}</button>`,
                  ).join('')}
                </div>

                ${
                  realPeers.length > 0
                    ? `<div class="cp-sec-head" style="padding:0;margin-top:2px;">
                         <span>4. 联名寄信搭子</span>
                         <span style="font-size:10px;color:var(--cp-ink-3);">归来自动寄往对方桌面与小程序</span>
                       </div>
                       <div class="cp-chips" style="gap:5px;">
                         <button type="button" class="cp-chip ${!state.selectedTargetPeerId ? 'active' : ''}" data-pick-peer="">随缘偶遇</button>
                         ${realPeers
                           .slice(0, 5)
                           .map(
                             (p) =>
                               `<button type="button" class="cp-chip ${state.selectedTargetPeerId === p.id ? 'active' : ''}" data-pick-peer="${esc(p.id)}">寄给 ${esc(p.name)}</button>`,
                           )
                           .join('')}
                       </div>`
                    : ''
                }

                <button type="button" class="cp-btn primary" id="btn-travel-go" style="width:100%;margin-top:4px;padding:8px 10px;">
                  <img src="${itemBackpackUrl}" alt="" width="18" height="18" style="width:18px;height:18px;object-fit:contain;filter:brightness(1.06);" />
                  <span>背上行囊 · 放小猫出门旅行</span>
                </button>
              </div>`
          : allPostcards.length === 0
            ? `<div class="cp-card" style="align-items:center;text-align:center;padding:22px 14px;">
                 <img src="${itemBackpackUrl}" alt="" width="56" height="56" style="width:56px;height:56px;object-fit:contain;" />
                 <strong style="font-size:12.5px;">明信片册还是空的</strong>
                 <small style="font-size:11px;color:var(--cp-ink-2);">先给小猫收拾行囊出门逛一圈（选 1 分钟短途马上就能收到第一张明信片！）</small>
                 <button type="button" class="cp-btn primary" id="btn-go-pack" style="width:100%;">去收拾行囊</button>
               </div>`
            : `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:0 2px;font-size:10.5px;color:var(--cp-ink-3);">
                <span>云端联名明信片与「晃晃神」小程序实时同步</span>
                <button type="button" class="cp-link-btn" id="btn-travel-sync" style="font-size:10.5px;">${cloudSyncing ? '同步中…' : '刷新信箱'}</button>
              </div>
              ${allPostcards
                .map((pc) => {
                  const isIncoming = pc.cloudDirection === 'incoming';
                  const isReply = pc.cloudKind === 'travel_reply';
                  const alreadyReplied = Boolean(pc.cloudId && state.repliedCloudIds.includes(pc.cloudId));
                  const canReply = Boolean(isIncoming && !isReply && pc.cloudId && pc.cloudPeerId && host.pet.sendCoopPostcard);
                  const badgeText = isIncoming
                    ? isReply
                      ? `来自「${pc.friendCameo || '搭子'}」的手信回礼`
                      : `云端联名 · 来自「${pc.friendCameo || '搭子'}」`
                    : pc.cloudSynced
                      ? `已云端寄给「${pc.friendCameo || '搭子'}」`
                      : '';
                  return `
                    <div class="cp-card cp-postcard-item">
                      ${renderPostcardArtworkHtml(pc, currentBreed)}
                      <div class="cp-postcard-body">
                        ${
                          badgeText
                            ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:2px;">
                                 <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent-text);font-weight:700;">${esc(badgeText)}</span>
                               </div>`
                            : ''
                        }
                        <small style="font-size:11px;color:var(--cp-ink);line-height:1.52;">${esc(pc.caption)}</small>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10px;color:var(--cp-ink-3);flex-wrap:wrap;">
                          <span style="display:inline-flex;align-items:center;gap:5px;min-width:0;">
                            <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent-text);">手信 · ${esc(pc.souvenir)}</span>
                            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(pc.snack)}</span>
                          </span>
                          <span style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0;">
                            ${
                              canReply
                                ? alreadyReplied
                                  ? `<span style="color:var(--cp-ink-3);">已回礼 ✓</span>`
                                  : `<button type="button" class="cp-link-btn" data-reply-pc="${esc(pc.id)}" style="font-size:10.5px;color:var(--cp-accent);font-weight:700;">${replyingCloudId === pc.cloudId ? '寄送中…' : '寄回手信回礼'}</button>`
                                : ''
                            }
                            <button type="button" class="cp-link-btn" data-export-pc="${esc(pc.id)}" style="font-size:10.5px;">存高清明信片</button>
                          </span>
                        </div>
                      </div>
                    </div>`;
                })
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
    container.querySelectorAll<HTMLButtonElement>('[data-pick-peer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedTargetPeerId = btn.dataset.pickPeer || null;
        void persist(host);
        host.ui.requestRerender();
      });
    });
    container.querySelector('#btn-travel-go')?.addEventListener('click', () => void startTrip(host));
    container.querySelector('#btn-travel-recall')?.addEventListener('click', () => void completeTrip(host, true));
    container.querySelector('#btn-travel-sync')?.addEventListener('click', () => void syncCloudPostcards(host, true));
    container.querySelector('#btn-go-pack')?.addEventListener('click', () => {
      activeSubTab = 'pack';
      host.ui.requestRerender();
    });
    container.querySelectorAll<HTMLButtonElement>('[data-reply-pc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pc = allPostcards.find((x) => x.id === btn.dataset.replyPc);
        if (pc) void sendTravelReplyForCard(host, pc);
      });
    });
    container.querySelectorAll<HTMLButtonElement>('[data-export-pc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pc = allPostcards.find((x) => x.id === btn.dataset.exportPc);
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
    await host.pet.setDesktopMail(null);
  },
};

export default travelFrogPlugin;
