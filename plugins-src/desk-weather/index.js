/**
 * 摸摸鱼 Momoyu — 纯云端 Layer C 签名插件：窗边小天气 & 穿搭提醒 (`desk-weather` v1.0.0)
 *
 * 无需重装客户端，按需从百宝箱领取：
 * - 实时获取窗边天气（温度、体感、湿度、风速与未来 3 天趋势，基于免 Key Open-Meteo HTTPS）
 * - 支持高频城市一键切换 + 任意中文城市名实时搜索定位
 * - 配套 4 枚日系水彩气象插画与小猫穿衣/带伞暖心提示，首页单行轻展示
 */

const ART = {
  sun: '/plugins/desk-weather/sun.webp',
  cloud: '/plugins/desk-weather/cloud.webp',
  rain: '/plugins/desk-weather/rain.webp',
  snow: '/plugins/desk-weather/snow.webp',
};

const CITY_PRESETS = [
  { name: '北京', lat: 39.9042, lon: 116.4074 },
  { name: '上海', lat: 31.2304, lon: 121.4737 },
  { name: '杭州', lat: 30.2741, lon: 120.1551 },
  { name: '深圳', lat: 22.5431, lon: 114.0579 },
  { name: '广州', lat: 23.1291, lon: 113.2644 },
  { name: '成都', lat: 30.5728, lon: 104.0668 },
  { name: '南京', lat: 32.0603, lon: 118.7969 },
  { name: '武汉', lat: 30.5928, lon: 114.3055 },
];

const DEFAULT_STATE = {
  city: CITY_PRESETS[0],
  cache: null,
  fetchedAt: 0,
};

let state = { ...DEFAULT_STATE };
let loaded = false;
let loadPromise = null;
let refreshing = false;
let searching = false;
let lastErr = '';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));
}

function classifyWmo(code) {
  const c = Number(code);
  if (c === 0) return { label: '晴朗', icon: ART.sun, kind: 'sun' };
  if (c === 1 || c === 2) return { label: '晴间多云', icon: ART.cloud, kind: 'cloud' };
  if (c === 3) return { label: '多云', icon: ART.cloud, kind: 'cloud' };
  if (c === 45 || c === 48) return { label: '薄雾', icon: ART.cloud, kind: 'cloud' };
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return { label: '小雨', icon: ART.rain, kind: 'rain' };
  if (c >= 95) return { label: '雷阵雨', icon: ART.rain, kind: 'rain' };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { label: '飘雪', icon: ART.snow, kind: 'snow' };
  return { label: '微云', icon: ART.cloud, kind: 'cloud' };
}

function buildOutfitTip(temp, kind, wind) {
  if (kind === 'rain') return '窗外有雨，出门别忘带上格纹折伞，小猫替你看家～';
  if (kind === 'snow') return '飘雪天路滑，记得穿暖羽绒和防滑鞋，早点回家烤小鱼干！';
  if (temp <= 5) return '气温偏冷，出门记得扣好厚外套或围巾，工位多喝热水。';
  if (temp <= 15) return wind >= 20 ? '微风带凉意，穿件防风针织或夹克刚刚好。' : '清凉舒适，薄外套加卫衣最适合下班散步！';
  if (temp <= 25) return '窗外温度很宜人，午休记得站起来看看天空透透气。';
  return '天气偏热，记得防晒补水，来杯冰美式续续命吧！';
}

function buildShortTip(temp, kind) {
  if (kind === 'rain') return '记得带伞';
  if (kind === 'snow') return '注意保暖';
  if (temp <= 5) return '添厚外套';
  if (temp <= 15) return '偏凉加衣';
  if (temp <= 25) return '体感舒适';
  return '注意防晒';
}

function formatDayLabel(iso, idx) {
  if (idx === 0) return '今天';
  if (idx === 1) return '明天';
  const parts = String(iso || '').split('-');
  return parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : '后天';
}

async function persist(host) {
  await host.storage.save(state);
}

async function fetchWeather(host, force = false) {
  if (refreshing) return;
  const ageMs = Date.now() - (state.fetchedAt || 0);
  if (!force && state.cache && ageMs < 15 * 60 * 1000) return;

  refreshing = true;
  lastErr = '';
  host.ui.requestRerender();
  try {
    const { lat, lon } = state.city || CITY_PRESETS[0];
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const cur = data?.current || {};
    const daily = data?.daily || {};
    const days = [];
    const times = Array.isArray(daily.time) ? daily.time : [];
    for (let i = 0; i < Math.min(3, times.length); i += 1) {
      days.push({
        date: times[i],
        code: daily.weather_code?.[i] ?? 0,
        tMax: Math.round(Number(daily.temperature_2m_max?.[i] ?? 0)),
        tMin: Math.round(Number(daily.temperature_2m_min?.[i] ?? 0)),
      });
    }
    state.cache = {
      temp: Math.round(Number(cur.temperature_2m ?? 0)),
      feels: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0)),
      humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
      wind: Math.round(Number(cur.wind_speed_10m ?? 0)),
      code: Number(cur.weather_code ?? 0),
      days,
    };
    state.fetchedAt = Date.now();
    await persist(host);
  } catch (err) {
    lastErr = `暂时连不上气象站（${err instanceof Error ? err.message : '网络波动'}）`;
  } finally {
    refreshing = false;
    host.ui.requestRerender();
  }
}

async function searchAndSetCity(host, query) {
  const q = String(query || '').trim();
  if (!q || searching) return;
  searching = true;
  host.ui.requestRerender();
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=zh&format=json`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const hit = data?.results?.[0];
    if (!hit) {
      host.pet.showToast(`没找到城市「${q}」，可以换个全称试试`, true);
      return;
    }
    state.city = {
      name: hit.name || q,
      lat: Number(hit.latitude),
      lon: Number(hit.longitude),
    };
    state.cache = null;
    state.fetchedAt = 0;
    await persist(host);
    host.pet.playSound('boop');
    host.pet.showToast(`已切换窗边城市为「${state.city.name}」`);
    await fetchWeather(host, true);
  } catch {
    host.pet.showToast('城市定位暂时不可用，请稍后重试', true);
  } finally {
    searching = false;
    host.ui.requestRerender();
  }
}

async function ensureLoaded(host) {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const saved = await host.storage.load(DEFAULT_STATE);
    if (saved && typeof saved === 'object') {
      state = {
        ...DEFAULT_STATE,
        ...saved,
        city: saved.city && typeof saved.city.lat === 'number' ? saved.city : CITY_PRESETS[0],
      };
    }
    loaded = true;
    host.ui.requestRerender();
    void fetchWeather(host, false);
  })().finally(() => {
    loadPromise = null;
  });
  return loadPromise;
}

const deskWeatherPlugin = {
  id: 'desk-weather',
  version: '1.0.0',

  renderStatusStrip(host) {
    void ensureLoaded(host);
    const cityName = state.city?.name || '北京';
    const w = state.cache;
    const meta = w ? classifyWmo(w.code) : { label: '查看天气', icon: ART.sun, kind: 'sun' };
    const mainTxt = w ? `${cityName} ${meta.label} ${w.temp}°C` : `${cityName} 正在望窗外…`;
    const ctaTxt = w ? `${buildShortTip(w.temp, meta.kind)} ›` : '点看预报 ›';
    return `
      <div class="cp-plugin-strip" data-open-plugin="desk-weather">
        <div class="cp-plugin-strip-main">
          <span class="cp-plugin-strip-badge" style="display:inline-flex;align-items:center;gap:4px;">
            <img src="${meta.icon}" alt="" width="15" height="15" style="width:15px;height:15px;object-fit:contain;" />
            窗边天气
          </span>
          <strong>${esc(mainTxt)}</strong>
        </div>
        <span class="cp-plugin-strip-cta">${esc(ctaTxt)}</span>
      </div>`;
  },

  bindStatusStrip(container, host) {
    container
      .querySelector('[data-open-plugin="desk-weather"]')
      ?.addEventListener('click', () => host.ui.openPluginView('desk-weather'));
  },

  renderView(container, host) {
    if (!loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:22px 12px;color:var(--cp-ink-2);">小猫正在趴窗台看天气…</div>`;
      void ensureLoaded(host);
      return;
    }

    const cityName = state.city?.name || '北京';
    const w = state.cache;
    const meta = w ? classifyWmo(w.code) : { label: refreshing ? '查询中…' : '待刷新', icon: ART.sun, kind: 'sun' };
    const tip = w ? buildOutfitTip(w.temp, meta.kind, w.wind) : '点一下刷新即可查看当前城市实时窗边天气。';

    container.innerHTML = `
      <div class="cp-room-bar">
        <button type="button" class="cp-back-btn" id="btn-weather-back">‹ 百宝箱</button>
        <button type="button" class="cp-link-btn" id="btn-weather-refresh" style="font-size:11px;">${refreshing ? '刷新中…' : '刷新实况'}</button>
      </div>

      <div class="cp-card" style="gap:9px;border:1.5px solid rgba(228,104,53,0.30);background:linear-gradient(155deg, rgba(228,104,53,0.09), var(--cp-card) 62%);">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="${meta.icon}" alt="${esc(meta.label)}" width="66" height="66" draggable="false" style="width:66px;height:66px;object-fit:contain;flex-shrink:0;" />
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:6px;">
              <strong style="font-size:15px;color:var(--cp-ink);">${esc(cityName)}</strong>
              <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent);">${esc(meta.label)}</span>
            </div>
            <div style="font-size:27px;font-weight:850;color:var(--cp-ink);letter-spacing:-0.02em;line-height:1.15;margin-top:2px;">
              ${w ? `${w.temp}°C` : '--°C'}
            </div>
            <div style="font-size:11px;color:var(--cp-ink-2);margin-top:2px;">
              ${w ? `体感 ${w.feels}°C · 湿度 ${w.humidity}% · 风速 ${w.wind} km/h` : '正在拉取实时气象数据…'}
            </div>
          </div>
        </div>

        <div style="font-size:11px;color:var(--cp-ink-2);line-height:1.5;background:var(--cp-soft);border-radius:10px;padding:7px 9px;">
          ${esc(tip)}
        </div>
        ${lastErr ? `<div style="font-size:10.5px;color:var(--cp-accent);">${esc(lastErr)}</div>` : ''}

        ${
          w && Array.isArray(w.days) && w.days.length > 0
            ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
                 ${w.days
                   .map((d, idx) => {
                     const dm = classifyWmo(d.code);
                     return `
                       <div style="background:var(--cp-soft);border-radius:11px;padding:7px 6px;display:flex;flex-direction:column;align-items:center;gap:3px;">
                         <span style="font-size:10.5px;font-weight:700;color:var(--cp-ink-2);">${formatDayLabel(d.date, idx)}</span>
                         <img src="${dm.icon}" alt="" width="28" height="28" draggable="false" style="width:28px;height:28px;object-fit:contain;" />
                         <span style="font-size:10px;color:var(--cp-ink-3);">${esc(dm.label)}</span>
                         <strong style="font-size:11px;color:var(--cp-ink);">${d.tMin}° ~ ${d.tMax}°</strong>
                       </div>`;
                   })
                   .join('')}
               </div>`
            : ''
        }
      </div>

      <div class="cp-card" style="gap:8px;">
        <div class="cp-sec-head" style="padding:0;"><span>切换窗边城市</span></div>
        <div class="cp-chips">
          ${CITY_PRESETS.map(
            (c) => `<button type="button" class="cp-chip ${cityName === c.name ? 'active' : ''}" data-w-city="${esc(c.name)}">${esc(c.name)}</button>`,
          ).join('')}
        </div>
        <form id="form-w-search" style="display:flex;gap:6px;margin-top:2px;">
          <input class="cp-input" id="inp-w-city" placeholder="输入其他城市名（如：苏州、青岛、东京）" maxlength="20" />
          <button type="submit" class="cp-send-btn" style="padding:0 12px;" ${searching ? 'disabled' : ''}>${searching ? '搜…' : '切换'}</button>
        </form>
      </div>
    `;

    container.querySelector('#btn-weather-back')?.addEventListener('click', () => host.ui.goBackToToolbox());
    container.querySelector('#btn-weather-refresh')?.addEventListener('click', () => void fetchWeather(host, true));
    container.querySelectorAll('[data-w-city]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.getAttribute('data-w-city') || '';
        const found = CITY_PRESETS.find((c) => c.name === name);
        if (!found) return;
        state.city = found;
        state.cache = null;
        state.fetchedAt = 0;
        void persist(host);
        host.pet.playSound('boop');
        void fetchWeather(host, true);
      });
    });
    container.querySelector('#form-w-search')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const inp = container.querySelector('#inp-w-city');
      void searchAndSetCity(host, inp?.value || '');
    });
  },

  async onDisable() {},
};

export default deskWeatherPlugin;
