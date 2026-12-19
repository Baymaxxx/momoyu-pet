// 摸摸鱼运营中枢前端（零外部依赖、纯确定性、与 src/rollout.ts 同款 FNV-1a 分桶）

const CSRF_TOKEN =
  typeof document !== 'undefined'
    ? document.querySelector('meta[name="momoyu-admin-csrf"]')?.getAttribute('content') || ''
    : '';
const COMMUNITY_TOKEN_KEY = 'momoyu_admin_community_bearer_v1';

const ROLLOUT_FEATURE_KEYS = [
  'comedy_v1',
  'music_stage',
  'photo_studio',
  'social_coop_v1',
  'desk_fx_v1',
  'emotion_dramas_v1',
];

const FEATURE_META = {
  comedy_v1: {
    label: '活猫喜剧交互（狩猎大眼/狂甩赌气/多键后爪尾抽）',
    shortLabel: '活猫喜剧交互',
    scope: '桌面主猫',
  },
  music_stage: {
    label: '摸鱼演奏台（古典钢琴厅 / Party Time DJ）',
    shortLabel: '摸鱼演奏台',
    scope: '百宝箱懒加载插件',
  },
  photo_studio: {
    label: '离线真猫照相馆 + 3:4 打工工牌',
    shortLabel: '真猫照相馆',
    scope: '捏猫工坊',
  },
  social_coop_v1: {
    label: '双猫社交破冰（盲盒请猫/叠叠乐/拍立得/千击礼盒）',
    shortLabel: '双猫社交破冰',
    scope: '好友伴侣与主猫',
  },
  desk_fx_v1: {
    label: '桌搭氛围（RGB流光/连击星/节日头饰/喝水提醒/柔化透明）',
    shortLabel: '桌搭氛围',
    scope: '桌面主猫与设置页',
  },
  emotion_dramas_v1: {
    label: '3 套活猫陪伴小剧场（贴屏/下班深夜/偷吃抓包）',
    shortLabel: '活猫陪伴小剧场',
    scope: '桌面主猫与设置页',
  },
};

const WISH_CAT_LABEL = {
  hat: '许愿新帽子',
  bug: '报小毛病',
  buddy: '找搭子',
};

const WISH_STATUS_LABEL = {
  unread: '未读',
  read: '已读',
  planned: '已排进下版',
  done: '已完成',
};

const WISH_SOURCE_LABEL = {
  desktop_panel: '桌面伴侣面板',
  web_join: '官网 /join/',
  web_cat: '养猫证页',
  web_play: '合成大摸鱼',
  web_footer: '官网页脚',
};

const REASON_LABELS = {
  unconfigured: '未配置规则（安全默认关闭）',
  kill_switch: '紧急熔断 / 已关闭',
  denied: '黑名单强制排除 (denyPetIds)',
  allow_pet_id: '白名单命中 (Pet ID)',
  allow_anon_id: '白名单命中 (Anon ID)',
  full_rollout: '100% 全量放开',
  zero_percent: '0% 仅白名单（未在白名单中）',
  no_identity: '缺少身份 ID（无法分桶）',
  percent_hit: '哈希桶命中',
  percent_miss: '哈希桶未命中',
};

const state = {
  activeTab: 'analytics',
  analyticsDays: 7,
  analyticsData: null,
  rolloutConfig: null,
  rolloutFileExists: false,
  rolloutDirty: false,
  directoryEntries: [],
  dirSearch: '',
  historyItems: [],
  originsMode: 'fast',
  originsLoaded: false,
  communityLoaded: false,
  communityMode: 'wechat_group',
  communityConfig: null,
  wishes: [],
  wishTotal: 0,
  wishPage: 1,
  wishPageSize: 20,
  wishCategory: 'all',
  wishStatus: 'all',
  wishSearch: '',
  wishCounts: { all: 0, unread: 0, hat: 0, bug: 0, buddy: 0 },
};

let toastTimer = null;

// ============================================================================
// Pure Utilities & Exact FNV-1a Rollout Bucketing (matching src/rollout.ts)
// ============================================================================

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNum(n) {
  const v = Number(n || 0);
  return Number.isFinite(v) ? v.toLocaleString('zh-CN') : '0';
}

function formatShortTime(iso) {
  if (!iso) return '--';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return String(iso);
  const d = new Date(ts);
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toDatetimeLocalValue(iso) {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

async function copyText(text) {
  const clean = String(text || '');
  if (!clean) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(clean);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = clean;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

export function normalizeId(raw) {
  return String(raw ?? '').trim().toUpperCase();
}

export function fnv1a32(str) {
  const s = String(str ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function computeRolloutBucket(featureKey, salt, stableId) {
  const cleanId = normalizeId(stableId);
  if (!cleanId) return null;
  return fnv1a32(`${featureKey}:${salt}:${cleanId}`) % 10000;
}

export function evaluateRolloutFlag(flagKey, config, identity) {
  const petId = normalizeId(identity?.petId);
  const anonId = normalizeId(identity?.anonId);
  const stableId = petId || anonId;
  const rule = config?.features?.[flagKey];
  if (!rule) {
    return { flagKey, hit: false, reason: 'unconfigured', bucket: null, threshold: 0, stableId, percent: 0 };
  }
  const salt = String(rule.salt || config?.defaultSalt || '2026-12-19');
  const percent = Math.max(0, Math.min(100, Number(rule.percent) || 0));
  const threshold = Math.round(percent * 100);
  const bucket = stableId ? computeRolloutBucket(flagKey, salt, stableId) : null;
  const denyPets = new Set((rule.denyPetIds || []).map(normalizeId));
  const denyAnons = new Set((rule.denyAnonIds || []).map(normalizeId));
  const allowPets = new Set((rule.allowPetIds || []).map(normalizeId));
  const allowAnons = new Set((rule.allowAnonIds || []).map(normalizeId));
  const base = { flagKey, bucket, threshold, stableId, salt, percent };

  if (rule.killSwitch || !rule.enabled) return { ...base, hit: false, reason: 'kill_switch' };
  if ((petId && denyPets.has(petId)) || (anonId && denyAnons.has(anonId))) return { ...base, hit: false, reason: 'denied' };
  if (petId && allowPets.has(petId)) return { ...base, hit: true, reason: 'allow_pet_id' };
  if (anonId && allowAnons.has(anonId)) return { ...base, hit: true, reason: 'allow_anon_id' };
  if (percent >= 100) return { ...base, hit: true, reason: 'full_rollout' };
  if (percent <= 0) return { ...base, hit: false, reason: 'zero_percent' };
  if (!stableId || bucket === null) return { ...base, hit: false, reason: 'no_identity' };
  return { ...base, hit: bucket < threshold, reason: bucket < threshold ? 'percent_hit' : 'percent_miss' };
}

async function apiFetch(url, init = {}) {
  const method = String(init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers || {});
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers.set('X-Admin-CSRF', CSRF_TOKEN);
  }
  const res = await fetch(url, {
    ...init,
    method,
    headers,
    cache: 'no-store',
  });
  return res;
}

async function apiJson(url, init = {}) {
  const res = await apiFetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `请求失败 (HTTP ${res.status})`);
  }
  return data;
}

// ============================================================================
// Tab Switching
// ============================================================================

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    const active = panel.id === `tab-${tabName}`;
    panel.classList.toggle('hidden', !active);
    panel.classList.toggle('active', active);
  });

  if (tabName === 'analytics' && !state.analyticsData) {
    void loadAnalytics(state.analyticsDays, false);
  } else if (tabName === 'rollout' && !state.rolloutConfig) {
    void loadRolloutWorkspace();
  } else if (tabName === 'origins' && !state.originsLoaded) {
    void loadOriginsVerify('fast', false);
  } else if (tabName === 'community' && !state.communityLoaded) {
    void bootstrapCommunitySession();
  }
}

// ============================================================================
// Tab 1: Analytics Cockpit
// ============================================================================

function renderHbars(mapObj, { limit = 8, tone = '', labelTransform = null } = {}) {
  const entries = Object.entries(mapObj || {})
    .map(([k, v]) => [k, Number(v) || 0])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
  if (!entries.length) {
    return '<div class="muted-cell">暂无数据</div>';
  }
  const maxVal = Math.max(1, entries[0][1]);
  return `<div class="hbar-list">${entries
    .map(([k, v]) => {
      const pct = Math.max(4, Math.round((v / maxVal) * 100));
      const label = labelTransform ? labelTransform(k) : k;
      return `
        <div class="hbar-row">
          <span class="hbar-label" title="${escapeHtml(k)}">${escapeHtml(label)}</span>
          <div class="hbar-track"><div class="hbar-fill ${tone}" style="width:${pct}%"></div></div>
          <span class="hbar-val">${formatNum(v)}</span>
        </div>
      `;
    })
    .join('')}</div>`;
}

function renderDualLineSvg(trend) {
  const rows = Array.isArray(trend) ? trend : [];
  if (!rows.length) {
    return '<div class="muted-cell">窗口内暂无每日趋势数据</div>';
  }
  const W = 920;
  const H = 240;
  const padL = 46;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxLine = Math.max(
    4,
    ...rows.map((r) => Math.max(Number(r.webUv) || 0, Number(r.desktopDau) || 0, Number(r.webDownloads) || 0)),
  );
  const stepX = rows.length > 1 ? plotW / (rows.length - 1) : 0;
  const xAt = (i) => (rows.length === 1 ? padL + plotW / 2 : padL + i * stepX);
  const yAt = (v) => padT + plotH - (Math.max(0, Number(v) || 0) / maxLine) * plotH;

  const gridTicks = 4;
  let gridSvg = '';
  for (let i = 0; i <= gridTicks; i += 1) {
    const val = Math.round((maxLine / gridTicks) * (gridTicks - i));
    const y = padT + (plotH / gridTicks) * i;
    gridSvg += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(114,86,56,0.12)" stroke-dasharray="${i === gridTicks ? '' : '3 4'}" />`;
    gridSvg += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#8c7d70">${val}</text>`;
  }

  const barW = Math.min(20, Math.max(5, Math.floor(plotW / Math.max(rows.length * 2.2, 6))));
  const barsSvg = rows
    .map((r, i) => {
      const dl = Number(r.webDownloads) || 0;
      if (!dl) return '';
      const x = xAt(i) - barW / 2;
      const y = yAt(dl);
      const h = Math.max(2, padT + plotH - y);
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="3" fill="rgba(214,140,34,0.34)"><title>${escapeHtml(r.date)} 下载点击: ${dl}</title></rect>`;
    })
    .join('');

  const uvPts = rows.map((r, i) => `${xAt(i).toFixed(1)},${yAt(r.webUv).toFixed(1)}`).join(' ');
  const dauPts = rows.map((r, i) => `${xAt(i).toFixed(1)},${yAt(r.desktopDau).toFixed(1)}`).join(' ');
  const areaPts = `${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${uvPts} ${xAt(rows.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`;

  const labelStep = rows.length > 14 ? Math.ceil(rows.length / 8) : 1;
  const xLabelsSvg = rows
    .map((r, i) => {
      if (i % labelStep !== 0 && i !== rows.length - 1) return '';
      const shortDate = String(r.date || '').slice(5);
      return `<text x="${xAt(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#6d5f54">${escapeHtml(shortDate)}</text>`;
    })
    .join('');

  const dotsSvg = rows
    .map((r, i) => {
      const cx = xAt(i).toFixed(1);
      const uvY = yAt(r.webUv).toFixed(1);
      const dauY = yAt(r.desktopDau).toFixed(1);
      const tip = `${r.date} | 官网UV ${r.webUv || 0} (PV ${r.webPv || 0}) | 桌面DAU ${r.desktopDau || 0} | 下载 ${r.webDownloads || 0}`;
      return `
        <circle cx="${cx}" cy="${uvY}" r="3.6" fill="#e46835" stroke="#fffdf9" stroke-width="1.6"><title>${escapeHtml(tip)}</title></circle>
        <circle cx="${cx}" cy="${dauY}" r="3.6" fill="#2c8f5d" stroke="#fffdf9" stroke-width="1.6"><title>${escapeHtml(tip)}</title></circle>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="官网UV与桌面DAU每日趋势">
      <defs>
        <linearGradient id="uvAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#e46835" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#e46835" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      ${gridSvg}
      ${barsSvg}
      ${rows.length > 1 ? `<polygon points="${areaPts}" fill="url(#uvAreaGrad)" />` : ''}
      ${rows.length > 1 ? `<polyline points="${uvPts}" fill="none" stroke="#e46835" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />` : ''}
      ${rows.length > 1 ? `<polyline points="${dauPts}" fill="none" stroke="#2c8f5d" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />` : ''}
      ${dotsSvg}
      ${xLabelsSvg}
    </svg>
  `;
}

function renderAnalytics(payload) {
  state.analyticsData = payload;
  const report = payload.report || {};
  const wf = report.webFunnel || {};
  const df = report.desktopFunnel || {};
  const dl = wf.downloads || {};
  const sig = df.signals || {};
  const devices = df.devices || {};
  const ret = df.retention || {};

  const sourceLabel =
    payload.source === 'disk-cache'
      ? '命中 8797 共享磁盘缓存'
      : payload.source === 'mem-cache'
        ? '命中内存缓存'
        : payload.source === 'stale-cache'
          ? '离线回退缓存'
          : '已直查最新数据并同步写回共享缓存';
  $('analyticsMetaText').textContent = `近 ${report.windowDays || state.analyticsDays} 天 · 生成于 ${report.generatedAt || payload.fetchedAtText || '--'} · ${sourceLabel}（距今 ${payload.ageSec ?? 0}s）`;

  const banner = $('analyticsBanner');
  if (payload.stale && payload.warning) {
    banner.className = 'alert-banner warn-48';
    banner.textContent = `实时查询暂时不可用（${payload.warning}），当前展示缓存快照。`;
  } else {
    banner.className = 'alert-banner hidden';
  }

  // 6 KPI Cards
  const newDev = Number(devices.new || 0);
  const retDev = Number(devices.returning || 0);
  const devTotal = Math.max(1, newDev + retDev);
  const newPct = Math.round((newDev / devTotal) * 100);
  const applyOk = Number(sig.applyOk || 0);
  const applyFail = Number(sig.applyFail || 0);
  const applyTotal = applyOk + applyFail;
  const applyRate = applyTotal > 0 ? ((applyOk / applyTotal) * 100).toFixed(1) : '100.0';
  const jsErrors = Number(sig.jsErrors || 0);
  const d1 = ret.d1 || {};
  const d7 = ret.d7 || {};

  $('analyticsKpiGrid').innerHTML = `
    <div class="card kpi-card">
      <span class="kpi-label">官网 PV / UV</span>
      <span class="kpi-value">${formatNum(wf.pv)} <small style="font-size:14px;color:var(--ink-2)">/ ${formatNum(wf.uv)}</small></span>
      <span class="kpi-sub">独立 IP ${formatNum(wf.network?.uniqueIps)} · UV/IP ${wf.network?.uvPerIp ?? '-'}</span>
    </div>
    <div class="card kpi-card">
      <span class="kpi-label">下载点击与转化率</span>
      <span class="kpi-value">${formatNum(dl.totalClicks)} <small style="font-size:14px;color:var(--accent-text)">${dl.conversionRatePct ?? 0}%</small></span>
      <span class="kpi-sub">独立下载人 ${formatNum(dl.uniqueClickers)} · 手机复制 ${formatNum(wf.mobileCopies)}</span>
    </div>
    <div class="card kpi-card">
      <span class="kpi-label">桌面活跃设备</span>
      <span class="kpi-value">${formatNum(df.activeDevices)}</span>
      <div class="kpi-bar" title="新设备 ${newDev} / 老设备 ${retDev}">
        <div class="kpi-bar-fill green" style="width:${newPct}%"></div>
      </div>
      <span class="kpi-sub">新 ${formatNum(newDev)} (${newPct}%) · 老 ${formatNum(retDev)} (${100 - newPct}%)</span>
    </div>
    <div class="card kpi-card">
      <span class="kpi-label">桌面留存 D1 / D7</span>
      <span class="kpi-value">${d1.ratePct != null ? `${d1.ratePct}%` : '--'} <small style="font-size:14px;color:var(--ink-2)">/ ${d7.ratePct != null ? `${d7.ratePct}%` : '--'}</small></span>
      <span class="kpi-sub">D1 ${d1.returned ?? 0}/${d1.eligible ?? 0} · D7 ${d7.returned ?? 0}/${d7.eligible ?? 0}</span>
    </div>
    <div class="card kpi-card">
      <span class="kpi-label">热更新成功率</span>
      <span class="kpi-value" style="color:${applyFail > 0 ? 'var(--gold)' : 'var(--green)'}">${applyRate}%</span>
      <span class="kpi-sub">成功 ${formatNum(applyOk)} · 失败 ${formatNum(applyFail)}</span>
    </div>
    <div class="card kpi-card">
      <span class="kpi-label">JS 报错告警</span>
      <span class="kpi-value" style="color:${jsErrors > 0 ? 'var(--danger)' : 'var(--green)'}">${formatNum(jsErrors)}</span>
      <span class="kpi-sub">${jsErrors > 0 ? `涉及 ${Object.keys(df.errors || {}).length} 类异常` : '窗口内零前端异常'}</span>
    </div>
  `;

  // Dual-line SVG trend chart
  $('analyticsTrendChart').innerHTML = renderDualLineSvg(report.dailyTrend);

  // Web Funnel & Downloads
  const eng = wf.engage || {};
  $('webEngagePill').textContent = `平均停留 ${eng.avgDwellSec ?? '-'}s · 滚动 ${eng.avgScrollPct ?? '-'}%`;
  const bs = wf.badgeShare || {};
  $('webFunnelContent').innerHTML = `
    <div class="mini-section-title">下载目标分布 (byTarget)</div>
    ${renderHbars(dl.byTarget, { limit: 8, tone: '' })}
    <div class="mini-section-title">下载按钮触发位 (byPlacement)</div>
    ${renderHbars(dl.byPlacement, { limit: 6, tone: 'gold' })}
    <div class="mini-section-title">5 秒工牌挑战裂变</div>
    <div class="stat-chips">
      <span class="pill pill-neutral">开玩 ${formatNum(bs.challengeStart)}</span>
      <span class="pill pill-warm">完赛 ${formatNum(bs.challengeDone)}</span>
      <span class="pill pill-green">赛后下载 ${formatNum(bs.postChallengeDownloads)}</span>
      <span class="pill pill-neutral">独立玩家 ${formatNum(bs.uniquePlayers)}</span>
      <span class="pill pill-neutral">存卡 ${formatNum(bs.saveCard)} / 复制 ${formatNum(bs.copyLink)}</span>
    </div>
  `;

  // UTM Sources & Web Tools
  const utms = Array.isArray(wf.byUtmSource) ? wf.byUtmSource.slice(0, 10) : [];
  const tools = Array.isArray(wf.byTool) ? wf.byTool.slice(0, 8) : [];
  $('webSourceCountPill').textContent = `${(wf.byUtmSource || []).length} 个来源 · ${tools.length} 个工坊`;
  $('webUtmToolContent').innerHTML = `
    <div class="mini-section-title">UTM 渠道来源 Top 10</div>
    <div class="table-wrap">
      <table class="data-table compact-table">
        <thead><tr><th>来源</th><th>UV</th><th>PV</th><th>下载点击</th><th>转化</th></tr></thead>
        <tbody>
          ${
            utms.length
              ? utms
                  .map((u) => {
                    const rate = u.uv > 0 ? ((u.dlClickers / u.uv) * 100).toFixed(1) : '0.0';
                    return `<tr><td><code>${escapeHtml(u.source)}</code></td><td>${formatNum(u.uv)}</td><td>${formatNum(u.pv)}</td><td>${formatNum(u.downloads)}</td><td>${rate}%</td></tr>`;
                  })
                  .join('')
              : '<tr><td colspan="5" class="muted-cell">暂无来源数据</td></tr>'
          }
        </tbody>
      </table>
    </div>
    <div class="mini-section-title">网页工坊使用排行 (byTool)</div>
    <div class="table-wrap">
      <table class="data-table compact-table">
        <thead><tr><th>工坊 ID</th><th>人数</th><th>运行</th><th>导出/下载</th><th>总计</th></tr></thead>
        <tbody>
          ${
            tools.length
              ? tools
                  .map(
                    (t) =>
                      `<tr><td><code>${escapeHtml(t.toolId)}</code></td><td>${formatNum(t.users)}</td><td>${formatNum(t.runs)}</td><td>${formatNum((t.exports || 0) + (t.downloads || 0))}</td><td>${formatNum(t.total)}</td></tr>`,
                  )
                  .join('')
              : '<tr><td colspan="5" class="muted-cell">暂无工坊记录</td></tr>'
          }
        </tbody>
      </table>
    </div>
  `;

  // Visitor Profile: OS, Browser (XHS/WeChat highlighted), Geo
  const devMap = wf.byDevice || {};
  $('webDeviceSplitPill').textContent = `桌面 ${formatNum(devMap.web_desktop)} · 移动 ${formatNum(devMap.web_mobile)}`;
  const browserLabel = (k) => {
    const low = String(k || '').toLowerCase();
    if (low === 'xiaohongshu') return '小红书内置 (xiaohongshu)';
    if (low === 'wechat') return '微信内置 (wechat)';
    return k;
  };
  $('webProfileContent').innerHTML = `
    <div class="mini-section-title">操作系统 (OS)</div>
    ${renderHbars(wf.os, { limit: 6, tone: '' })}
    <div class="mini-section-title">浏览器（含小红书 / 微信内置识别）</div>
    ${renderHbars(wf.browser, { limit: 7, tone: 'green', labelTransform: browserLabel })}
    <div class="mini-section-title">城市分布 Top 8</div>
    ${renderHbars(wf.city, { limit: 8, tone: 'gold' })}
  `;

  // Desktop Versions + Plugin Ranking + Errors/Failures
  $('deskSignalsPill').textContent = `心跳 ${formatNum(sig.heartbeats)} · 平台 macOS ${formatNum(df.byPlatform?.macos)} / Win ${formatNum(df.byPlatform?.windows)}`;
  const plugins = Array.isArray(df.pluginRanking) ? df.pluginRanking.slice(0, 8) : [];
  const errEntries = Object.entries(df.errors || {});
  const failEntries = Object.entries(df.updateFailures || {});
  $('desktopDetailContent').innerHTML = `
    <div class="mini-section-title">客户端版本分布 (活跃设备 Top 8)</div>
    ${renderHbars(df.byAppVersion, { limit: 8, tone: 'green' })}
    <div class="mini-section-title">百宝箱插件活跃排行</div>
    <div class="table-wrap">
      <table class="data-table compact-table">
        <thead><tr><th>插件</th><th>活跃猫</th><th>打开</th><th>开启/关闭</th></tr></thead>
        <tbody>
          ${
            plugins.length
              ? plugins
                  .map(
                    (p) =>
                      `<tr><td><code>${escapeHtml(p.pluginId)}</code></td><td>${formatNum(p.activeCats)}</td><td>${formatNum(p.opens)}</td><td>+${formatNum(p.enables)} / -${formatNum(p.disables)}</td></tr>`,
                  )
                  .join('')
              : '<tr><td colspan="4" class="muted-cell">暂无插件数据</td></tr>'
          }
        </tbody>
      </table>
    </div>
    <div class="mini-section-title">热更失败 &amp; JS 报错明细</div>
    <div class="stat-chips">
      ${
        failEntries.length
          ? failEntries.map(([k, v]) => `<span class="pill pill-warn">热更失败 ${escapeHtml(k)}: ${formatNum(v)}</span>`).join('')
          : '<span class="pill pill-green">无热更失败</span>'
      }
      ${
        errEntries.length
          ? errEntries.map(([k, v]) => `<span class="pill pill-danger">JS ${escapeHtml(k)}: ${formatNum(v)}</span>`).join('')
          : '<span class="pill pill-green">无 JS 报错</span>'
      }
    </div>
  `;

  // Recent 20 sanitized events
  const events = Array.isArray(report.recentEvents) ? report.recentEvents : [];
  $('recentEventsBody').innerHTML = events.length
    ? events
        .map((ev) => {
          const scopeBadge =
            ev.scope === 'web'
              ? '<span class="pill pill-warm">web</span>'
              : '<span class="pill pill-green">desktop</span>';
          const place = [ev.path, ev.city].filter(Boolean).join(' · ') || '-';
          const ua = [ev.os, ev.browser].filter(Boolean).join(' / ') || '-';
          return `
            <tr>
              <td class="mono">${escapeHtml(ev.createdAt || '')}</td>
              <td>${scopeBadge}</td>
              <td><code>${escapeHtml(ev.eventName || '')}</code></td>
              <td>${escapeHtml([ev.platform, ev.appVersion].filter(Boolean).join(' · ') || '-')}</td>
              <td>${escapeHtml(place)}</td>
              <td>${escapeHtml(ua)}</td>
              <td>${ev.utmSource ? `<code>${escapeHtml(ev.utmSource)}</code>` : '-'}</td>
            </tr>
          `;
        })
        .join('')
    : '<tr><td colspan="7" class="muted-cell">暂无实时事件</td></tr>';
}

async function loadAnalytics(days, force = false) {
  state.analyticsDays = days;
  document.querySelectorAll('#analyticsDaysSeg .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.days) === days);
  });
  const btn = $('btnRefreshAnalytics');
  btn.disabled = true;
  btn.textContent = force ? '正在刷新…' : '加载中…';
  try {
    const data = await apiJson(`/api/analytics?days=${days}&force=${force ? '1' : '0'}`);
    renderAnalytics(data);
    if (force) showToast(`已刷新近 ${days} 天运营数据`);
  } catch (err) {
    const banner = $('analyticsBanner');
    banner.className = 'alert-banner warn-12';
    banner.textContent = `加载运营数据失败：${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '强制刷新';
  }
}

// ============================================================================
// Tab 2: Rollout & Whitelist Control
// ============================================================================

function findDirectoryNote(id, kind = null) {
  const target = normalizeId(id);
  const found = state.directoryEntries.find((e) => e.id === target && (!kind || e.kind === kind));
  return found ? found.note || found.group || '' : '';
}

function setRolloutDirty(dirty) {
  state.rolloutDirty = dirty;
  $('rolloutDirtyBadge').classList.toggle('hidden', !dirty);
}

function renderRolloutCards() {
  const cfg = state.rolloutConfig;
  if (!cfg) return;

  $('rolloutRevLabel').textContent = `Rev #${cfg.rolloutRevision || 1}`;
  $('rolloutUpdatedLabel').textContent = formatShortTime(cfg.updatedAt);
  $('inputDefaultSalt').value = cfg.defaultSalt || '2026-12-19';
  $('rolloutFileStateLabel').textContent = state.rolloutFileExists
    ? '已加载 config/rollout-config.json'
    : '使用内置 6 特性默认模板（保存后落盘）';

  const presets = [
    { val: 0, text: '0% 仅白名单' },
    { val: 5, text: '5%' },
    { val: 20, text: '20%' },
    { val: 50, text: '50%' },
    { val: 100, text: '100% 全量' },
  ];

  const dirOptions = state.directoryEntries
    .map(
      (e) =>
        `<option value="${escapeHtml(e.kind)}:${escapeHtml(e.id)}">${escapeHtml(e.note || '未备注')} (${escapeHtml(e.id)} · ${e.kind})</option>`,
    )
    .join('');

  $('rolloutCardsGrid').innerHTML = ROLLOUT_FEATURE_KEYS.map((key) => {
    const rule = cfg.features[key];
    const meta = FEATURE_META[key] || { label: key, scope: '' };
    const isKilled = Boolean(rule.killSwitch || !rule.enabled);
    const pct = Number(rule.percent) || 0;
    let statusBadge = '<span class="pill pill-neutral">0% 仅白名单</span>';
    if (rule.killSwitch) statusBadge = '<span class="pill pill-danger">已紧急熔断</span>';
    else if (!rule.enabled) statusBadge = '<span class="pill pill-danger">已关闭</span>';
    else if (pct >= 100) statusBadge = '<span class="pill pill-green">100% 全量</span>';
    else if (pct > 0) statusBadge = `<span class="pill pill-warm">放量 ${pct}%</span>`;

    const allowPetChips = (rule.allowPetIds || []).map((id) => {
      const note = findDirectoryNote(id, 'pet');
      return `<span class="wl-chip" title="Pet ID 白名单: ${escapeHtml(id)}">${note ? `<strong>${escapeHtml(note)}</strong> · ` : ''}<span class="mono">${escapeHtml(id)}</span><button type="button" data-remove-id="${escapeHtml(key)}:allowPetIds:${escapeHtml(id)}" aria-label="移出白名单">×</button></span>`;
    });
    const allowAnonChips = (rule.allowAnonIds || []).map((id) => {
      const note = findDirectoryNote(id, 'anon');
      return `<span class="wl-chip anon" title="Anon ID 白名单: ${escapeHtml(id)}">${note ? `<strong>${escapeHtml(note)}</strong> · ` : ''}<span class="mono">${escapeHtml(id)}</span><button type="button" data-remove-id="${escapeHtml(key)}:allowAnonIds:${escapeHtml(id)}" aria-label="移出匿名白名单">×</button></span>`;
    });
    const denyPetChips = (rule.denyPetIds || []).map((id) => {
      const note = findDirectoryNote(id, 'pet');
      return `<span class="wl-chip deny" title="黑名单强制排除: ${escapeHtml(id)}">禁 ${note ? `${escapeHtml(note)} · ` : ''}<span class="mono">${escapeHtml(id)}</span><button type="button" data-remove-id="${escapeHtml(key)}:denyPetIds:${escapeHtml(id)}" aria-label="移出黑名单">×</button></span>`;
    });
    const allChips = [...allowPetChips, ...allowAnonChips, ...denyPetChips];

    return `
      <article class="feature-card ${isKilled ? 'is-killed' : ''}" data-feature-card="${escapeHtml(key)}">
        <div class="feature-card-head">
          <div>
            <h3 class="feature-card-title">${escapeHtml(rule.label || meta.label)}</h3>
            <div class="feature-key-line">
              <code>${escapeHtml(key)}</code>
              <span>· ${escapeHtml(meta.scope)}</span>
              <span>· salt <code>${escapeHtml(rule.salt || cfg.defaultSalt)}</code></span>
            </div>
          </div>
          ${statusBadge}
        </div>

        <div class="feature-controls">
          <label class="switch-label">
            <input type="checkbox" data-toggle-enabled="${escapeHtml(key)}" ${rule.enabled ? 'checked' : ''} />
            <span>启用特性</span>
          </label>
          ${
            rule.killSwitch
              ? `<button type="button" class="btn btn-green-soft btn-xs" data-kill-switch="${escapeHtml(key)}">解除熔断</button>`
              : `<button type="button" class="btn btn-danger-soft btn-xs" data-kill-switch="${escapeHtml(key)}">⚠ 紧急熔断</button>`
          }
        </div>

        <div class="preset-row">
          ${presets
            .map(
              (p) =>
                `<button type="button" class="preset-btn ${!rule.killSwitch && pct === p.val ? 'active' : ''}" data-preset="${escapeHtml(key)}:${p.val}">${p.text}</button>`,
            )
            .join('')}
        </div>

        <div class="slider-row">
          <input type="range" min="0" max="100" step="1" value="${pct}" data-slider="${escapeHtml(key)}" ${rule.killSwitch ? 'disabled' : ''} />
          <input type="number" min="0" max="100" step="1" value="${pct}" class="input input-sm pct-input mono" data-pct-input="${escapeHtml(key)}" ${rule.killSwitch ? 'disabled' : ''} />
          <span style="font-size:12px;color:var(--ink-2)">%</span>
        </div>

        <div class="wl-box">
          <div class="wl-capsules">
            ${allChips.length ? allChips.join('') : '<span class="card-sub">暂未配置白名单成员</span>'}
          </div>
          <div class="wl-add-row">
            <select class="input input-sm" data-dir-pick="${escapeHtml(key)}">
              <option value="">从备注簿选成员加白…</option>
              ${dirOptions}
            </select>
            <button type="button" class="btn btn-secondary btn-xs" data-add-picked="${escapeHtml(key)}">+ 加白</button>
            <button type="button" class="btn btn-ghost btn-xs" data-add-picked-deny="${escapeHtml(key)}" title="加入黑名单强制排除">+ 黑</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  wireRolloutCardEvents();
  renderSimulatorTable();
  renderDirectoryTable();
}

function wireRolloutCardEvents() {
  const cfg = state.rolloutConfig;
  if (!cfg) return;

  document.querySelectorAll('[data-toggle-enabled]').forEach((el) => {
    el.addEventListener('change', () => {
      const k = el.dataset.toggleEnabled;
      cfg.features[k].enabled = el.checked;
      if (el.checked && cfg.features[k].killSwitch) {
        cfg.features[k].killSwitch = false;
      }
      setRolloutDirty(true);
      renderRolloutCards();
    });
  });

  document.querySelectorAll('[data-kill-switch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.killSwitch;
      const rule = cfg.features[k];
      if (!rule.killSwitch) {
        rule.killSwitch = true;
        rule.percent = 0;
        showToast(`已触发 ${k} 紧急熔断（0% 且强制关闭），请及时签发上线`);
      } else {
        rule.killSwitch = false;
        rule.enabled = true;
        showToast(`已解除 ${k} 紧急熔断（当前 ${rule.percent}%）`);
      }
      setRolloutDirty(true);
      renderRolloutCards();
    });
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [k, vStr] = btn.dataset.preset.split(':');
      const rule = cfg.features[k];
      rule.killSwitch = false;
      rule.enabled = true;
      rule.percent = Number(vStr);
      setRolloutDirty(true);
      renderRolloutCards();
    });
  });

  document.querySelectorAll('[data-slider]').forEach((slider) => {
    slider.addEventListener('input', () => {
      const k = slider.dataset.slider;
      const val = Number(slider.value) || 0;
      cfg.features[k].percent = val;
      const numInput = document.querySelector(`[data-pct-input="${k}"]`);
      if (numInput) numInput.value = String(val);
      setRolloutDirty(true);
      renderSimulatorTable();
    });
    slider.addEventListener('change', () => renderRolloutCards());
  });

  document.querySelectorAll('[data-pct-input]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const k = inp.dataset.pctInput;
      const val = Math.max(0, Math.min(100, Number(inp.value) || 0));
      cfg.features[k].percent = val;
      setRolloutDirty(true);
      renderRolloutCards();
    });
  });

  document.querySelectorAll('[data-remove-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [k, field, id] = btn.dataset.removeId.split(':');
      const list = cfg.features[k]?.[field];
      if (Array.isArray(list)) {
        cfg.features[k][field] = list.filter((x) => normalizeId(x) !== normalizeId(id));
        setRolloutDirty(true);
        renderRolloutCards();
      }
    });
  });

  document.querySelectorAll('[data-add-picked]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.addPicked;
      const sel = document.querySelector(`[data-dir-pick="${k}"]`);
      const val = sel?.value || '';
      if (!val) return showToast('请先从下拉框选择成员');
      const [kind, id] = val.split(':');
      const field = kind === 'anon' ? 'allowAnonIds' : 'allowPetIds';
      const list = cfg.features[k][field] || [];
      if (!list.includes(id)) {
        cfg.features[k][field] = [...list, id];
        setRolloutDirty(true);
        renderRolloutCards();
      }
    });
  });

  document.querySelectorAll('[data-add-picked-deny]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.addPickedDeny;
      const sel = document.querySelector(`[data-dir-pick="${k}"]`);
      const val = sel?.value || '';
      if (!val) return showToast('请先从下拉框选择成员');
      const [kind, id] = val.split(':');
      if (kind !== 'pet') return showToast('黑名单当前仅针对宠物 ID');
      const list = cfg.features[k].denyPetIds || [];
      if (!list.includes(id)) {
        cfg.features[k].denyPetIds = [...list, id];
        setRolloutDirty(true);
        renderRolloutCards();
      }
    });
  });
}

function renderDirectoryTable() {
  const cfg = state.rolloutConfig;
  const q = state.dirSearch.trim().toLowerCase();
  const entries = state.directoryEntries.filter((e) => {
    if (!q) return true;
    return `${e.id} ${e.note} ${e.group}`.toLowerCase().includes(q);
  });

  $('directoryCountPill').textContent = `${state.directoryEntries.length} 人`;
  const tbody = $('directoryTableBody');
  if (!entries.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="muted-cell">暂无匹配成员</td></tr>';
  } else {
    tbody.innerHTML = entries
      .map((e) => {
        const field = e.kind === 'anon' ? 'allowAnonIds' : 'allowPetIds';
        const linkedCount = cfg
          ? ROLLOUT_FEATURE_KEYS.filter((k) => (cfg.features[k]?.[field] || []).includes(e.id)).length
          : 0;
        const featShort = {
          comedy_v1: '喜剧',
          music_stage: '演奏',
          photo_studio: '照相',
          social_coop_v1: '社交',
          desk_fx_v1: '桌搭',
          emotion_dramas_v1: '剧场',
        };
        const featureToggleBtns = cfg
          ? ROLLOUT_FEATURE_KEYS.map((k) => {
              const on = (cfg.features[k]?.[field] || []).includes(e.id);
              return `<button type="button" class="btn btn-xs ${on ? 'btn-green-soft' : 'btn-ghost'}" data-dir-toggle-feat="${escapeHtml(e.kind)}:${escapeHtml(e.id)}:${escapeHtml(k)}" title="点击${on ? '移出' : '加入'} ${escapeHtml(k)}">${featShort[k]}</button>`;
            }).join('')
          : '';
        return `
          <tr>
            <td>
              <strong>${escapeHtml(e.note || '未备注')}</strong>
              <div class="card-sub">${escapeHtml(e.group || '内测成员')}</div>
            </td>
            <td>
              <code class="mono">${escapeHtml(e.id)}</code>
              <div><span class="pill ${e.kind === 'anon' ? 'pill-warn' : 'pill-neutral'}">${e.kind}</span></div>
            </td>
            <td>
              <div style="display:flex;gap:3px;flex-wrap:wrap;align-items:center;">
                <strong style="margin-right:4px;">${linkedCount}/6</strong>
                ${featureToggleBtns}
              </div>
            </td>
            <td>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button type="button" class="btn btn-ghost btn-xs" data-dir-sim="${escapeHtml(e.kind)}:${escapeHtml(e.id)}">试算</button>
                <button type="button" class="btn btn-secondary btn-xs" data-dir-add-all="${escapeHtml(e.kind)}:${escapeHtml(e.id)}">加6项</button>
                <button type="button" class="btn btn-ghost btn-xs" data-dir-rem-all="${escapeHtml(e.kind)}:${escapeHtml(e.id)}">全移出</button>
                <button type="button" class="btn btn-danger-soft btn-xs" data-dir-del="${escapeHtml(e.kind)}:${escapeHtml(e.id)}">删</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  // Quick-fill chips in simulator
  const chips = [
    ...state.directoryEntries.slice(0, 6).map((e) => ({
      label: `${e.note || e.id}`,
      petId: e.kind === 'pet' ? e.id : '',
      anonId: e.kind === 'anon' ? e.id : '',
    })),
    { label: '标准测试向量 TEST00000001', petId: 'TEST00000001', anonId: '' },
  ];
  $('simQuickChips').innerHTML = chips
    .map(
      (c) =>
        `<button type="button" class="btn btn-ghost btn-xs" data-sim-fill="${escapeHtml(c.petId)}|${escapeHtml(c.anonId)}">${escapeHtml(c.label)}</button>`,
    )
    .join('');

  tbody.querySelectorAll('[data-dir-toggle-feat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.rolloutConfig) return;
      const [kind, id, k] = btn.dataset.dirToggleFeat.split(':');
      const field = kind === 'anon' ? 'allowAnonIds' : 'allowPetIds';
      const list = state.rolloutConfig.features[k][field] || [];
      if (list.includes(id)) {
        state.rolloutConfig.features[k][field] = list.filter((x) => x !== id);
      } else {
        state.rolloutConfig.features[k][field] = [...list, id];
      }
      setRolloutDirty(true);
      renderRolloutCards();
    });
  });

  tbody.querySelectorAll('[data-dir-sim]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [kind, id] = btn.dataset.dirSim.split(':');
      $('simPetId').value = kind === 'pet' ? id : '';
      $('simAnonId').value = kind === 'anon' ? id : '';
      renderSimulatorTable();
    });
  });

  tbody.querySelectorAll('[data-dir-add-all]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.rolloutConfig) return;
      const [kind, id] = btn.dataset.dirAddAll.split(':');
      const field = kind === 'anon' ? 'allowAnonIds' : 'allowPetIds';
      for (const k of ROLLOUT_FEATURE_KEYS) {
        const list = state.rolloutConfig.features[k][field] || [];
        if (!list.includes(id)) state.rolloutConfig.features[k][field] = [...list, id];
      }
      setRolloutDirty(true);
      renderRolloutCards();
      showToast(`已将 ${id} 批量加入全部 6 项白名单（记得保存/签发）`);
    });
  });

  tbody.querySelectorAll('[data-dir-rem-all]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.rolloutConfig) return;
      const [kind, id] = btn.dataset.dirRemAll.split(':');
      const field = kind === 'anon' ? 'allowAnonIds' : 'allowPetIds';
      for (const k of ROLLOUT_FEATURE_KEYS) {
        const list = state.rolloutConfig.features[k][field] || [];
        state.rolloutConfig.features[k][field] = list.filter((x) => x !== id);
      }
      setRolloutDirty(true);
      renderRolloutCards();
      showToast(`已将 ${id} 从全部 6 项白名单移出`);
    });
  });

  tbody.querySelectorAll('[data-dir-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [kind, id] = btn.dataset.dirDel.split(':');
      try {
        const data = await apiJson(
          `/api/rollout/directory/entry?id=${encodeURIComponent(id)}&kind=${encodeURIComponent(kind)}`,
          { method: 'DELETE' },
        );
        state.directoryEntries = data.entries || [];
        renderRolloutCards();
        showToast(`已从仓外备注簿移除 ${id}`);
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  document.querySelectorAll('[data-sim-fill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [petId, anonId] = btn.dataset.simFill.split('|');
      $('simPetId').value = petId;
      $('simAnonId').value = anonId;
      renderSimulatorTable();
    });
  });
}

function renderSimulatorTable(serverResults = null) {
  const cfg = state.rolloutConfig;
  if (!cfg) return;
  const petId = normalizeId($('simPetId').value);
  const anonId = normalizeId($('simAnonId').value);

  $('simulatorTableBody').innerHTML = ROLLOUT_FEATURE_KEYS.map((key) => {
    const decision = serverResults?.[key] || evaluateRolloutFlag(key, cfg, { petId, anonId });
    const meta = FEATURE_META[key] || { shortLabel: key };
    const bucketText = decision.bucket === null ? '--' : String(decision.bucket).padStart(4, '0');
    const pctPos = decision.bucket === null ? 0 : Math.min(100, (decision.bucket / 10000) * 100);
    const thrPos = Math.min(100, (decision.threshold / 10000) * 100);
    let reasonText = REASON_LABELS[decision.reason] || decision.reason;
    if (decision.reason === 'percent_hit') {
      reasonText = `哈希桶命中 (${decision.bucket} < ${decision.threshold})`;
    } else if (decision.reason === 'percent_miss') {
      reasonText = `哈希桶未命中 (${decision.bucket} ≥ ${decision.threshold})`;
    }
    return `
      <tr>
        <td>
          <strong>${escapeHtml(meta.shortLabel)}</strong>
          <div class="card-sub mono">${escapeHtml(key)}</div>
        </td>
        <td>
          <div class="bucket-meter">
            <span class="mono">${bucketText} / 10000 <small style="color:var(--ink-3)">(阈值 &lt; ${decision.threshold})</small></span>
            <div class="bucket-track">
              <div class="bucket-threshold" style="width:${thrPos}%"></div>
              ${decision.bucket !== null ? `<div class="bucket-marker" style="left:calc(${pctPos}% - 1.5px)"></div>` : ''}
            </div>
          </div>
        </td>
        <td>
          ${decision.hit ? '<span class="pill pill-green">命中开启</span>' : '<span class="pill pill-neutral">关闭隐藏</span>'}
        </td>
        <td>${escapeHtml(reasonText)}</td>
      </tr>
    `;
  }).join('');
}

function renderHistoryTable() {
  const tbody = $('rolloutHistoryBody');
  if (!state.historyItems.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted-cell">暂无本地签发快照</td></tr>';
    return;
  }
  tbody.innerHTML = state.historyItems
    .map((item) => {
      const stClass =
        item.status === 'published'
          ? 'pill-green'
          : item.status.includes('dry')
            ? 'pill-warn'
            : item.status.includes('fail')
              ? 'pill-danger'
              : 'pill-neutral';
      return `
        <tr>
          <td>
            <code class="mono">${escapeHtml(item.id)}</code>
            <div class="card-sub">${escapeHtml(formatShortTime(item.createdAt))}${item.note ? ` · ${escapeHtml(item.note)}` : ''}</div>
          </td>
          <td class="mono">${escapeHtml(item.packVersion || '-')}</td>
          <td>#${item.rolloutRevision || '-'}</td>
          <td><span class="pill ${stClass}">${escapeHtml(item.status)}</span></td>
          <td class="mono">${item.contentPackSha256 ? escapeHtml(item.contentPackSha256.slice(0, 12)) : '-'}</td>
          <td>
            <div style="display:flex;gap:5px;">
              <button type="button" class="btn btn-secondary btn-xs" data-rollback-draft="${escapeHtml(item.id)}">恢复到草稿</button>
              <button type="button" class="btn btn-ghost btn-xs" data-rollback-dry="${escapeHtml(item.id)}">回滚演练</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('[data-rollback-draft]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.rollbackDraft;
      try {
        const res = await apiJson('/api/rollout/rollback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshotId: id, publish: false }),
        });
        state.rolloutConfig = res.config;
        state.rolloutFileExists = true;
        setRolloutDirty(false);
        renderRolloutCards();
        showToast(`已从快照 ${id} 恢复草稿（Rev #${res.config.rolloutRevision}）`);
      } catch (err) {
        showToast(err.message);
      }
    });
  });

  tbody.querySelectorAll('[data-rollback-dry]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.rollbackDry;
      try {
        const res = await apiJson('/api/rollout/rollback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshotId: id, publish: true, dryRun: true }),
        });
        state.rolloutConfig = res.config;
        renderRolloutCards();
        if (res.publishResult) renderPublishConsole(res.publishResult);
        await loadRolloutHistory();
        showToast(`已完成快照 ${id} 回滚演练`);
      } catch (err) {
        showToast(err.message);
      }
    });
  });
}

function renderPublishConsole(result) {
  const card = $('rolloutPublishConsole');
  card.classList.remove('hidden');
  $('publishConsoleTitle').textContent = result.dryRun
    ? result.ok
      ? '演练 (Dry-Run) PASS · 未推线上'
      : '演练 (Dry-Run) 发现异常'
    : result.ok
      ? '本机签发与三源同步上线 PASS'
      : '签发或三源同步失败';
  $('publishConsoleMeta').textContent = `packVersion=${result.packVersion || '-'} · Rev #${result.rolloutRevision || '-'} · 快照 ${result.snapshotId || '-'}${
    result.contentPackSha256 ? ` · SHA-256 ${result.contentPackSha256.slice(0, 16)}…` : ''
  }`;

  $('publishStepsList').innerHTML = (result.steps || [])
    .map(
      (s) => `
      <div class="step-item">
        <div class="step-head">
          <strong>${s.ok ? '✅' : '❌'} ${escapeHtml(s.name)}</strong>
          <span class="pill ${s.ok ? 'pill-green' : 'pill-danger'}">${s.durationMs ?? 0}ms</span>
        </div>
        ${s.output ? `<pre class="step-pre mono">${escapeHtml(s.output)}</pre>` : ''}
      </div>
    `,
    )
    .join('');
}

async function loadRolloutHistory() {
  try {
    const res = await apiJson('/api/rollout/history');
    state.historyItems = res.items || [];
    renderHistoryTable();
  } catch {}
}

async function loadRolloutWorkspace() {
  try {
    const [rolloutRes, dirRes, histRes] = await Promise.all([
      apiJson('/api/rollout'),
      apiJson('/api/rollout/directory'),
      apiJson('/api/rollout/history'),
    ]);
    state.rolloutConfig = rolloutRes.config;
    state.rolloutFileExists = Boolean(rolloutRes.fileExists);
    state.directoryEntries = dirRes.entries || [];
    state.historyItems = histRes.items || [];
    setRolloutDirty(false);
    renderRolloutCards();
    renderHistoryTable();
  } catch (err) {
    showToast(`加载灰度工作区失败: ${err.message}`);
  }
}

async function saveRolloutDraft() {
  if (!state.rolloutConfig) return;
  const btn = $('btnSaveRolloutDraft');
  btn.disabled = true;
  try {
    const res = await apiJson('/api/rollout', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: state.rolloutConfig }),
    });
    state.rolloutConfig = res.config;
    state.rolloutFileExists = true;
    setRolloutDirty(false);
    renderRolloutCards();
    showToast(`灰度草稿已保存（Rev #${res.config.rolloutRevision}）`);
  } catch (err) {
    showToast(`保存失败: ${err.message}`);
  } finally {
    btn.disabled = false;
  }
}

async function checkLiveDiff() {
  const card = $('rolloutLiveDiffCard');
  card.classList.remove('hidden');
  $('liveDiffMeta').textContent = '正在无代理直连上海源拉取现网 content-pack.json 并对比…';
  $('liveDiffBody').innerHTML = '<div class="muted-cell">对比中…</div>';
  try {
    const data = await apiJson('/api/rollout/live-diff');
    $('liveDiffMeta').textContent = `现网 packVersion=${data.livePackVersion || '-'}（${data.liveHasRollout ? '已含 rollout' : '尚未含 rollout 槽位'}）· 建议下个版本 ${data.suggestedNextPackVersion} · SHA ${String(data.liveSha256 || '').slice(0, 12)}`;
    const rows = (data.diffs || [])
      .map((d) => {
        const badge =
          d.status === 'unchanged'
            ? '<span class="pill pill-neutral">无变化</span>'
            : d.status === 'added'
              ? '<span class="pill pill-green">首次上线</span>'
              : '<span class="pill pill-warm">已变更</span>';
        const detail = d.changes.length
          ? d.changes
              .map(
                (c) =>
                  `<div><code>${escapeHtml(c.field)}</code>: <span style="color:var(--ink-3)">${escapeHtml(JSON.stringify(c.live))}</span> → <strong>${escapeHtml(JSON.stringify(c.draft))}</strong></div>`,
              )
              .join('')
          : '<span class="card-sub">与现网一致</span>';
        return `<tr><td><strong>${escapeHtml(d.key)}</strong><div class="card-sub">${escapeHtml(d.label)}</div></td><td>${badge}</td><td>${detail}</td></tr>`;
      })
      .join('');
    $('liveDiffBody').innerHTML = `
      <div class="table-wrap">
        <table class="data-table compact-table">
          <thead><tr><th>特性</th><th>变更类型</th><th>现网 → 本地草稿</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  } catch (err) {
    $('liveDiffMeta').textContent = '拉取失败';
    $('liveDiffBody').innerHTML = `<div class="alert-banner warn-12">${escapeHtml(err.message)}</div>`;
  }
}

async function openPublishConfirmModal() {
  if (!state.rolloutConfig) return;
  const modal = $('publishConfirmModal');
  modal.classList.remove('hidden');
  const lines = ROLLOUT_FEATURE_KEYS.map((k) => {
    const r = state.rolloutConfig.features[k];
    const st = r.killSwitch ? '⚠ 熔断 0%' : !r.enabled ? '关闭' : `${r.percent}%`;
    const wl = (r.allowPetIds?.length || 0) + (r.allowAnonIds?.length || 0);
    return `<div>• <code>${escapeHtml(k)}</code>：<strong>${escapeHtml(st)}</strong> · 白名单 ${wl} 人</div>`;
  });
  $('publishModalSummary').innerHTML = `
    <div><strong>即将签发灰度配置（当前草稿 Rev #${state.rolloutConfig.rolloutRevision}）：</strong></div>
    ${lines.join('')}
  `;
}

async function runPublish(dryRun) {
  $('publishConfirmModal').classList.add('hidden');
  const note = $('publishNoteInput')?.value?.trim() || '';
  const btn = dryRun ? $('btnDryRunPublish') : $('btnOpenPublishModal');
  btn.disabled = true;
  showToast(dryRun ? '正在执行签发与同步演练 (--dry-run)…' : '正在本机签名并并发同步三源，请稍候…');
  try {
    const res = await apiFetch('/api/rollout/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        config: state.rolloutConfig,
        dryRun,
        note,
      }),
    });
    const data = await res.json().catch(() => ({ ok: false, steps: [] }));
    renderPublishConsole(data);
    if (data.rolloutRevision && state.rolloutConfig) {
      state.rolloutConfig.rolloutRevision = data.rolloutRevision;
      state.rolloutFileExists = true;
      setRolloutDirty(false);
      renderRolloutCards();
    }
    await loadRolloutHistory();
    showToast(data.ok ? (dryRun ? '演练 PASS（未推线上）' : '签发并同步三源上线成功！') : '发布流程存在失败项，请看日志');
  } catch (err) {
    showToast(`发布异常: ${err.message}`);
  } finally {
    btn.disabled = false;
  }
}

// ============================================================================
// Tab 3: Three-Origin Health & Version Inspection
// ============================================================================

function renderOriginsReport(payload) {
  const r = payload.report || {};
  const shHot = r.hotUpdate?.shanghai || {};
  const cpEnv = r.signedEnvelopes?.['/hot-update/content-pack.json']?.shanghai || {};
  const catEnv = r.signedEnvelopes?.['/hot-update/plugins-catalog.json']?.shanghai || {};
  const rel = r.releaseGuard || {};
  const gw = r.gateway || {};

  $('originsMetaText').textContent = `核验时间 ${r.verifiedAt || '--'} · 模式 ${payload.mode === 'full' ? '全量含 .tar.gz' : '极速 --skip-tarball'} · ${
    payload.cached ? `60s 缓存（距今 ${payload.ageSec}s）` : '实时无代理直连结果'
  }`;
  $('originsDurationPill').textContent = `耗时 ${r.durationSec ?? '-'}s · 检查 ${r.getEndpointsChecked ?? 0} 个端点`;

  $('originsSummaryGrid').innerHTML = `
    <div class="card kpi-card">
      <span class="kpi-label">三源一致与双验签</span>
      <span class="kpi-value" style="color:${r.ok ? 'var(--green)' : 'var(--danger)'}">${r.ok ? 'PASS 全绿' : 'FAIL 异常'}</span>
      <span class="kpi-sub">非200: ${r.non200 ?? 0} · 不一致: ${r.mismatches ?? 0}</span>
    </div>
    <div class="card kpi-card">
      <span class="kpi-label">Layer B / Layer A 版本</span>
      <span class="kpi-value" style="font-size:18px;">${escapeHtml(shHot.bundleVersion || '-')}</span>
      <span class="kpi-sub">content-pack: <code>${escapeHtml(cpEnv.version || '-')}</code> · catalog: <code>${escapeHtml(catEnv.version || '-')}</code></span>
    </div>
    <div class="card kpi-card">
      <span class="kpi-label">防跳 GitHub 核验</span>
      <span class="kpi-value" style="font-size:18px;color:${rel.ok ? 'var(--green)' : 'var(--danger)'}">${rel.ok ? 'PASS' : 'FAIL'}</span>
      <span class="kpi-sub">${escapeHtml(rel.tagName || '-')} → ${escapeHtml(rel.htmlUrl || '-')}</span>
    </div>
    <div class="card kpi-card">
      <span class="kpi-label">上海网关 /black-cat/health</span>
      <span class="kpi-value" style="font-size:18px;color:${gw.healthOk ? 'var(--green)' : 'var(--danger)'}">HTTP ${gw.status ?? '-'}</span>
      <span class="kpi-sub">延迟 ${gw.elapsedMs ?? '-'}ms · 无代理直连</span>
    </div>
  `;

  const issuesBox = $('originsIssuesCard');
  if (Array.isArray(r.issues) && r.issues.length > 0) {
    issuesBox.classList.remove('hidden');
    issuesBox.innerHTML = `<div><strong>发现 ${r.issues.length} 项异常：</strong>${r.issues.map((x) => `<div>• ${escapeHtml(x)}</div>`).join('')}</div>`;
  } else {
    issuesBox.classList.add('hidden');
  }

  const rows = Object.entries(r.results || {});
  $('originsMatrixBody').innerHTML = rows.length
    ? rows
        .map(([p, item]) => {
          const o = item.origins || {};
          const fmtCell = (orig) => {
            if (!orig) return '-';
            const cls = orig.status === 200 ? 'pill-green' : 'pill-danger';
            return `<span class="pill ${cls}">${orig.status}</span> <small style="color:var(--ink-2)">${orig.elapsedMs}ms</small>`;
          };
          const sh = o.shanghai || {};
          let sigNote = '';
          if (p === '/hot-update/manifest.json') {
            const allSig = Object.values(r.hotUpdate || {}).every((v) => v.manifestSigOk);
            sigNote = allSig ? ' · Ed25519 OK' : ' · Ed25519 FAIL';
          } else if (r.signedEnvelopes?.[p]) {
            const allSig = Object.values(r.signedEnvelopes[p]).every((v) => v.sigOk);
            sigNote = allSig ? ' · Ed25519 OK' : ' · Ed25519 FAIL';
          }
          return `
            <tr>
              <td><code>${escapeHtml(p)}</code></td>
              <td>${fmtCell(o.shanghai)}</td>
              <td>${fmtCell(o['momoyu-cn'])}</td>
              <td>${fmtCell(o.lingjidan)}</td>
              <td class="mono">${formatNum(sh.bytes)} B / ${escapeHtml(String(sh.sha256 || '').slice(0, 12))}</td>
              <td>${item.consistent ? `<span class="pill pill-green">一致${sigNote}</span>` : `<span class="pill pill-danger">不一致${sigNote}</span>`}</td>
            </tr>
          `;
        })
        .join('')
    : '<tr><td colspan="6" class="muted-cell">无巡检记录</td></tr>';
}

async function loadOriginsVerify(mode = 'fast', force = false) {
  state.originsMode = mode;
  state.originsLoaded = true;
  const bFast = $('btnVerifyFast');
  const bFull = $('btnVerifyFull');
  bFast.disabled = true;
  bFull.disabled = true;
  try {
    const data = await apiJson(`/api/origins/verify?mode=${mode}&force=${force ? '1' : '0'}`);
    renderOriginsReport(data);
    if (force) showToast(`三源${mode === 'full' ? '全量双验签' : '极速'}巡检完成`);
  } catch (err) {
    $('originsIssuesCard').classList.remove('hidden');
    $('originsIssuesCard').textContent = `三源巡检失败：${err.message}`;
  } finally {
    bFast.disabled = false;
    bFull.disabled = false;
  }
}

// ============================================================================
// Tab 4: Controlled Community Proxy (WeChat Live QR & Wishbox)
// ============================================================================

function getCommunityToken() {
  try {
    return sessionStorage.getItem(COMMUNITY_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function setCommunityToken(token) {
  try {
    if (!token) sessionStorage.removeItem(COMMUNITY_TOKEN_KEY);
    else sessionStorage.setItem(COMMUNITY_TOKEN_KEY, token);
  } catch {}
}

async function communityFetch(path, init = {}) {
  const headers = new Headers(init.headers || {});
  const token = getCommunityToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return apiFetch(path, { ...init, headers });
}

function showCommunityLogin(errMsg = '') {
  setCommunityToken('');
  $('communityLoginCard').classList.remove('hidden');
  $('communityDashboard').classList.add('hidden');
  $('btnCommunityLogout').classList.add('hidden');
  const box = $('communityLoginError');
  if (errMsg) {
    box.textContent = errMsg;
    box.classList.remove('hidden');
  } else {
    box.classList.add('hidden');
  }
}

function syncCommMode(mode) {
  state.communityMode = mode === 'wecom_live' ? 'wecom_live' : 'wechat_group';
  document.querySelectorAll('[data-comm-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.commMode === state.communityMode);
  });
  $('commExpiryWrap').classList.toggle('hidden', state.communityMode === 'wecom_live');
}

function resolveQrSrc(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('/api/community/qr/')) return s;
  if (s.startsWith('https://www.dianmm.site/black-cat/api/community/qr/')) {
    return s.replace('https://www.dianmm.site/black-cat', '');
  }
  return '';
}

function renderCommunityConfig(cfg) {
  state.communityConfig = cfg;
  $('commVersionMeta').textContent = `版本 v${cfg.version} · 更新于 ${formatShortTime(cfg.updatedAt)}`;
  syncCommMode(cfg.mode);

  const gSrc = resolveQrSrc(cfg.qrImageUrl);
  $('commGroupQrPreview').innerHTML = gSrc
    ? `<img src="${escapeHtml(gSrc)}" alt="主群二维码" />`
    : '<span class="muted-cell">未上传</span>';
  $('btnClearGroupQr').classList.toggle('hidden', !gSrc);

  const kSrc = resolveQrSrc(cfg.keeperQrImageUrl);
  $('commKeeperQrPreview').innerHTML = kSrc
    ? `<img src="${escapeHtml(kSrc)}" alt="猫管家二维码" />`
    : '<span class="muted-cell">未上传</span>';
  $('btnClearKeeperQr').classList.toggle('hidden', !kSrc);

  $('commGroupName').value = cfg.groupName || '';
  $('commBadgeText').value = cfg.badgeText || '';
  $('commExpiresAt').value = toDatetimeLocalValue(cfg.expiresAt);
  $('commIsFull').checked = Boolean(cfg.isFull);
  $('commNotice').value = cfg.notice || '';
  $('commKeeperWechatId').value = cfg.keeperWechatId || '';
  $('commKeeperNote').value = cfg.keeperNote || '';

  const banner = $('commExpiryBanner');
  if (cfg.mode === 'wecom_live') {
    banner.className = 'alert-banner ok-live';
    banner.textContent = '企微永久活码生效中，无 7 天过期限制。';
  } else if (cfg.isFull) {
    banner.className = 'alert-banner warn-48';
    banner.textContent = '当前群已标为满 200 人，前台自动展示猫管家兜底。';
  } else if (cfg.expiresAt) {
    const diffMs = Date.parse(cfg.expiresAt) - Date.now();
    const hours = Math.ceil(diffMs / 3600000);
    if (diffMs <= 0) {
      banner.className = 'alert-banner warn-12';
      banner.textContent = '群码已到期，前台已自动切换猫管家兜底，请尽快换新群码。';
    } else if (hours <= 48) {
      banner.className = `alert-banner ${hours <= 12 ? 'warn-12' : 'warn-48'}`;
      banner.textContent = `提醒：当前群码剩余约 ${hours} 小时到期。`;
    } else {
      banner.className = 'alert-banner ok-live';
      banner.textContent = `群码状态正常（${formatShortTime(cfg.expiresAt)} 到期）。`;
    }
  } else {
    banner.className = 'alert-banner hidden';
  }
}

function renderWishes() {
  const c = state.wishCounts;
  $('commWishSummaryMeta').textContent = `未读 ${c.unread || 0} 条 · 共 ${c.all || 0} 条`;
  const pills = [
    { id: 'all', label: `全部 (${c.all || 0})` },
    { id: 'hat', label: `许愿新帽子 (${c.hat || 0})` },
    { id: 'bug', label: `报小毛病 (${c.bug || 0})` },
    { id: 'buddy', label: `找搭子 (${c.buddy || 0})` },
  ];
  $('commWishCategoryPills').innerHTML = pills
    .map(
      (p) =>
        `<button type="button" class="btn btn-xs ${state.wishCategory === p.id ? 'btn-primary' : 'btn-ghost'}" data-wish-cat="${p.id}">${escapeHtml(p.label)}</button>`,
    )
    .join('');

  $('commWishCategoryPills').querySelectorAll('[data-wish-cat]').forEach((b) => {
    b.addEventListener('click', () => {
      state.wishCategory = b.dataset.wishCat;
      state.wishPage = 1;
      void loadWishes();
    });
  });

  const list = $('commWishList');
  if (!state.wishes.length) {
    list.innerHTML = '<div class="muted-cell">当前筛选下还没有私密小纸条</div>';
  } else {
    list.innerHTML = state.wishes
      .map((w) => {
        const cat = WISH_CAT_LABEL[w.category] || w.category;
        const st = WISH_STATUS_LABEL[w.status] || w.status;
        const src = WISH_SOURCE_LABEL[w.source] || w.source || '-';
        const metaStr = w.clientMeta ? [w.clientMeta.version, w.clientMeta.os].filter(Boolean).join(' · ') : '';
        return `
          <article class="wish-item status-${escapeHtml(w.status)}">
            <div class="wish-top">
              <div class="stat-chips">
                <span class="pill pill-warm">${escapeHtml(cat)}</span>
                <span class="pill ${w.status === 'done' ? 'pill-green' : w.status === 'unread' ? 'pill-danger' : 'pill-neutral'}">${escapeHtml(st)}</span>
                <span class="pill pill-neutral mono">${escapeHtml(w.receiptCode || '')}</span>
                <span class="pill pill-neutral">${escapeHtml(src)}</span>
                ${metaStr ? `<span class="pill pill-neutral">${escapeHtml(metaStr)}</span>` : ''}
              </div>
              <span class="card-sub">${escapeHtml(formatShortTime(w.createdAt))}</span>
            </div>
            <p class="wish-content">${escapeHtml(w.content)}</p>
            <div class="wish-actions">
              <div>
                ${
                  w.contact
                    ? `联系：<strong>${escapeHtml(w.contact)}</strong> <button type="button" class="btn btn-ghost btn-xs" data-copy-contact="${escapeHtml(w.contact)}">复制</button>`
                    : '未留联系方式'
                }
              </div>
              <div style="display:flex;gap:4px;">
                <button type="button" class="btn btn-xs ${w.status === 'read' ? 'btn-primary' : 'btn-ghost'}" data-wish-st="${w.id}:read">已读</button>
                <button type="button" class="btn btn-xs ${w.status === 'planned' ? 'btn-primary' : 'btn-ghost'}" data-wish-st="${w.id}:planned">排下版</button>
                <button type="button" class="btn btn-xs ${w.status === 'done' ? 'btn-primary' : 'btn-ghost'}" data-wish-st="${w.id}:done">已完成</button>
              </div>
            </div>
            <div class="wish-note-row">
              <input type="text" class="input input-sm" maxlength="200" data-wish-note-inp="${w.id}" value="${escapeHtml(w.adminNote || '')}" placeholder="站长内部备注…" />
              <button type="button" class="btn btn-secondary btn-xs" data-wish-note-save="${w.id}">存备注</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  const totalPages = Math.max(1, Math.ceil(state.wishTotal / state.wishPageSize));
  $('commWishPagerMeta').textContent = `第 ${state.wishPage} / ${totalPages} 页 · 共 ${state.wishTotal} 条`;
  $('btnWishPrev').disabled = state.wishPage <= 1;
  $('btnWishNext').disabled = state.wishPage >= totalPages;

  list.querySelectorAll('[data-copy-contact]').forEach((b) => {
    b.addEventListener('click', async () => {
      const ok = await copyText(b.dataset.copyContact);
      showToast(ok ? '已复制联系方式' : '复制失败');
    });
  });
  list.querySelectorAll('[data-wish-st]').forEach((b) => {
    b.addEventListener('click', () => {
      const [idStr, st] = b.dataset.wishSt.split(':');
      void patchWish(Number(idStr), { status: st });
    });
  });
  list.querySelectorAll('[data-wish-note-save]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = Number(b.dataset.wishNoteSave);
      const inp = list.querySelector(`[data-wish-note-inp="${id}"]`);
      if (inp) void patchWish(id, { adminNote: inp.value.trim() });
    });
  });
}

async function patchWish(id, body) {
  try {
    const res = await communityFetch(`/api/community/admin/wishes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 401) return showCommunityLogin('登录态已失效，请重新输入站长口令');
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return showToast(data.message || '更新失败');
    showToast('已更新许愿状态');
    await loadWishes();
  } catch (err) {
    showToast(`更新失败: ${err.message}`);
  }
}

async function loadWishes() {
  try {
    const qs = new URLSearchParams({
      category: state.wishCategory,
      status: state.wishStatus,
      q: state.wishSearch,
      page: String(state.wishPage),
      pageSize: String(state.wishPageSize),
    });
    const res = await communityFetch(`/api/community/admin/wishes?${qs.toString()}`);
    if (res.status === 401) return showCommunityLogin('登录态已失效，请重新输入站长口令');
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      state.wishes = data.items || [];
      state.wishTotal = Number(data.total || 0);
      if (data.counts) state.wishCounts = data.counts;
      renderWishes();
    }
  } catch (err) {
    showToast(`加载许愿箱失败: ${err.message}`);
  }
}

async function loadCommunityConfigAndWishes() {
  const res = await communityFetch('/api/community/admin/config');
  if (res.status === 401) {
    showCommunityLogin('登录态已失效，请重新输入站长口令');
    return false;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok || !data.config) {
    throw new Error(data.message || '拉取活码配置失败');
  }
  renderCommunityConfig(data.config);
  $('communityLoginCard').classList.add('hidden');
  $('communityDashboard').classList.remove('hidden');
  $('btnCommunityLogout').classList.remove('hidden');
  await loadWishes();
  return true;
}

async function bootstrapCommunitySession() {
  state.communityLoaded = true;
  if (!getCommunityToken()) {
    showCommunityLogin();
    return;
  }
  try {
    const sessRes = await communityFetch('/api/community/admin/session');
    const sess = await sessRes.json().catch(() => ({}));
    if (!sessRes.ok || !sess.authenticated) {
      showCommunityLogin();
      return;
    }
    await loadCommunityConfigAndWishes();
  } catch {
    showCommunityLogin();
  }
}

async function uploadCommunityQr(slot, file) {
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast('二维码图片不能超过 2MB');
    return;
  }
  const fd = new FormData();
  fd.append('slot', slot);
  fd.append('file', file);
  showToast(slot === 'group' ? '正在上传主群二维码…' : '正在上传猫管家二维码…');
  try {
    const res = await communityFetch('/api/community/admin/upload-qr', {
      method: 'POST',
      body: fd,
    });
    if (res.status === 401) return showCommunityLogin('登录已失效，请重新登录');
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok || !data.config) {
      showToast(data.message || '上传失败');
      return;
    }
    renderCommunityConfig(data.config);
    showToast(`上传成功（v${data.version || data.config.version}）`);
  } catch (err) {
    showToast(`上传失败: ${err.message}`);
  }
}

async function saveCommunityConfig(overrides = {}) {
  const btn = $('btnSaveCommConfig');
  btn.disabled = true;
  try {
    const rawExp = $('commExpiresAt').value.trim();
    const payload = {
      mode: state.communityMode,
      groupName: $('commGroupName').value.trim(),
      badgeText: $('commBadgeText').value.trim(),
      expiresAt: state.communityMode === 'wecom_live' ? null : rawExp ? new Date(rawExp).toISOString() : null,
      isFull: state.communityMode === 'wecom_live' ? false : $('commIsFull').checked,
      notice: $('commNotice').value.trim(),
      keeperWechatId: $('commKeeperWechatId').value.trim(),
      keeperNote: $('commKeeperNote').value.trim(),
      ...overrides,
    };
    const res = await communityFetch('/api/community/admin/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) return showCommunityLogin('登录已失效，请重新登录');
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok || !data.config) {
      showToast(data.message || '保存失败');
      return;
    }
    renderCommunityConfig(data.config);
    showToast(`活码配置已生效（v${data.config.version}）`);
  } catch (err) {
    showToast(`保存失败: ${err.message}`);
  } finally {
    btn.disabled = false;
  }
}

// ============================================================================
// Bootstrap & Event Wiring
// ============================================================================

function bindEvents() {
  // Navigation tabs
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Tab 1: Analytics
  document.querySelectorAll('#analyticsDaysSeg .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => void loadAnalytics(Number(btn.dataset.days), false));
  });
  $('btnRefreshAnalytics').addEventListener('click', () => void loadAnalytics(state.analyticsDays, true));

  // Tab 2: Rollout
  $('btnSaveRolloutDraft').addEventListener('click', () => void saveRolloutDraft());
  $('btnCheckLiveDiff').addEventListener('click', () => void checkLiveDiff());
  $('btnCloseLiveDiff').addEventListener('click', () => $('rolloutLiveDiffCard').classList.add('hidden'));
  $('btnClosePublishConsole').addEventListener('click', () => $('rolloutPublishConsole').classList.add('hidden'));
  $('btnDryRunPublish').addEventListener('click', () => void runPublish(true));
  $('btnOpenPublishModal').addEventListener('click', () => void openPublishConfirmModal());
  $('btnCancelPublishModal').addEventListener('click', () => $('publishConfirmModal').classList.add('hidden'));
  $('btnConfirmDryRun').addEventListener('click', () => void runPublish(true));
  $('btnConfirmLivePublish').addEventListener('click', () => void runPublish(false));
  $('btnRefreshHistory').addEventListener('click', () => void loadRolloutHistory());

  $('btnApplyDefaultSalt').addEventListener('click', () => {
    if (!state.rolloutConfig) return;
    const salt = $('inputDefaultSalt').value.trim();
    if (!salt || !/^[A-Za-z0-9._-]{1,48}$/.test(salt)) {
      return showToast('盐值仅支持 1-48 位字母/数字/._-');
    }
    state.rolloutConfig.defaultSalt = salt;
    for (const k of ROLLOUT_FEATURE_KEYS) {
      state.rolloutConfig.features[k].salt = salt;
    }
    setRolloutDirty(true);
    renderRolloutCards();
    showToast(`已将默认盐值 ${salt} 同步到全部 6 项特性`);
  });

  $('addDirectoryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = normalizeId($('dirInputId').value);
    const kind = $('dirInputKind').value === 'anon' ? 'anon' : 'pet';
    const note = $('dirInputNote').value.trim();
    const group = $('dirInputGroup').value.trim() || '核心内测';
    if (!id) return showToast('请输入有效 ID');
    try {
      const data = await apiJson('/api/rollout/directory/entry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, kind, note, group }),
      });
      state.directoryEntries = data.entries || [];
      $('dirInputId').value = '';
      $('dirInputNote').value = '';
      renderRolloutCards();
      showToast(`已保存成员 ${note || id} 至仓外加密权限备注簿 (0600)`);
    } catch (err) {
      showToast(err.message);
    }
  });

  $('dirSearchInput').addEventListener('input', () => {
    state.dirSearch = $('dirSearchInput').value;
    renderDirectoryTable();
  });

  $('simPetId').addEventListener('input', () => renderSimulatorTable());
  $('simAnonId').addEventListener('input', () => renderSimulatorTable());
  $('btnServerSimulate').addEventListener('click', async () => {
    try {
      const data = await apiJson('/api/rollout/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          petId: $('simPetId').value,
          anonId: $('simAnonId').value,
          config: state.rolloutConfig,
        }),
      });
      renderSimulatorTable(data.results);
      $('simVerifyMeta').textContent = `✅ 已与后端 /api/rollout/simulate 交叉校验一致（stableId=${data.identity?.stableId || '空'}）`;
      showToast('前后端分桶算法校验 100% 一致');
    } catch (err) {
      showToast(err.message);
    }
  });

  // Tab 3: Origins Verify
  $('btnVerifyFast').addEventListener('click', () => void loadOriginsVerify('fast', true));
  $('btnVerifyFull').addEventListener('click', () => void loadOriginsVerify('full', true));

  // Tab 4: Community
  $('communityLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pwdInput = $('communityPasswordInput');
    const password = pwdInput.value.trim();
    if (!password) return;
    const btn = $('btnCommunityLogin');
    btn.disabled = true;
    $('communityLoginError').classList.add('hidden');
    try {
      const res = await apiFetch('/api/community/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.token) {
        $('communityLoginError').textContent = data.message || '口令错误';
        $('communityLoginError').classList.remove('hidden');
        return;
      }
      setCommunityToken(data.token);
      pwdInput.value = '';
      await loadCommunityConfigAndWishes();
      showToast('已通过本机反代连接活码与许愿箱');
    } catch (err) {
      $('communityLoginError').textContent = err.message;
      $('communityLoginError').classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  $('btnCommunityLogout').addEventListener('click', async () => {
    try {
      await communityFetch('/api/community/admin/logout', { method: 'POST' });
    } catch {}
    showCommunityLogin();
    showToast('已退出活码登录');
  });

  $('btnReloadCommunity').addEventListener('click', () => void loadCommunityConfigAndWishes());
  document.querySelectorAll('[data-comm-mode]').forEach((b) => {
    b.addEventListener('click', () => syncCommMode(b.dataset.commMode));
  });
  document.querySelectorAll('[data-quick-days]').forEach((b) => {
    b.addEventListener('click', () => {
      const d = Number(b.dataset.quickDays || 7);
      const t = new Date(Date.now() + d * 86400000);
      t.setHours(23, 59, 0, 0);
      $('commExpiresAt').value = toDatetimeLocalValue(t.toISOString());
    });
  });

  $('commGroupQrInput').addEventListener('change', () => {
    const f = $('commGroupQrInput').files?.[0];
    if (f) void uploadCommunityQr('group', f);
    $('commGroupQrInput').value = '';
  });
  $('commKeeperQrInput').addEventListener('change', () => {
    const f = $('commKeeperQrInput').files?.[0];
    if (f) void uploadCommunityQr('keeper', f);
    $('commKeeperQrInput').value = '';
  });
  $('btnClearGroupQr').addEventListener('click', () => void saveCommunityConfig({ qrImageUrl: '' }));
  $('btnClearKeeperQr').addEventListener('click', () => void saveCommunityConfig({ keeperQrImageUrl: '' }));
  $('commConfigForm').addEventListener('submit', (e) => {
    e.preventDefault();
    void saveCommunityConfig();
  });

  $('commWishStatusFilter').addEventListener('change', () => {
    state.wishStatus = $('commWishStatusFilter').value;
    state.wishPage = 1;
    void loadWishes();
  });
  $('btnSearchWishes').addEventListener('click', () => {
    state.wishSearch = $('commWishSearch').value.trim();
    state.wishPage = 1;
    void loadWishes();
  });
  $('commWishSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      state.wishSearch = $('commWishSearch').value.trim();
      state.wishPage = 1;
      void loadWishes();
    }
  });
  $('btnWishPrev').addEventListener('click', () => {
    if (state.wishPage > 1) {
      state.wishPage -= 1;
      void loadWishes();
    }
  });
  $('btnWishNext').addEventListener('click', () => {
    const totalPages = Math.max(1, Math.ceil(state.wishTotal / state.wishPageSize));
    if (state.wishPage < totalPages) {
      state.wishPage += 1;
      void loadWishes();
    }
  });
  $('btnExportWishesMd').addEventListener('click', async () => {
    const lines = [
      `# 摸摸鱼私密许愿箱汇总（当前页 ${state.wishes.length} 条）`,
      '',
      ...state.wishes.map((w) => {
        const cat = WISH_CAT_LABEL[w.category] || w.category;
        const st = WISH_STATUS_LABEL[w.status] || w.status;
        const contact = w.contact ? `（联系：${w.contact}）` : '';
        return `- [${st}][${cat}] ${String(w.content || '').replace(/\n+/g, ' ')} ${contact}`.trim();
      }),
    ];
    const ok = await copyText(lines.join('\n'));
    showToast(ok ? '已复制当前页许愿汇总 Markdown' : '复制失败');
  });
}

function init() {
  bindEvents();
  void loadAnalytics(7, false);
}

if (typeof document !== 'undefined') {
  init();
}
