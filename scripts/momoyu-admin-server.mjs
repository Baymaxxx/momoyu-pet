#!/usr/bin/env node
/**
 * 摸摸鱼 Momoyu 运营数据与灰度白名单管理后台（零 LLM 推理、本机安全签发）
 *
 * 启动方式：
 *   node scripts/momoyu-admin-server.mjs
 *
 * 环境变量（均可选，单测可全量隔离覆盖）：
 *   MOMOYU_ADMIN_PORT                   监听端口（默认 8798；单测可传 0 随机端口）
 *   MOMOYU_ADMIN_ROLLOUT_FILE           灰度配置路径（默认 <repo>/config/rollout-config.json）
 *   MOMOYU_ADMIN_DIRECTORY_FILE         白名单备注簿路径（默认 ~/.config/momoyu-hot-update/whitelist-directory.json，0600 仓库外）
 *   MOMOYU_ADMIN_HISTORY_DIR            发布快照归档目录（默认 <repo>/.cache/rollout-history）
 *   MOMOYU_ADMIN_ANALYTICS_CACHE_DIR    运营数据共享缓存目录（默认 ~/.local/state/ops-health，与 8797 共享）
 *   MOMOYU_ADMIN_SITE_MIRROR_DIR        本地三源镜像目录（默认 ~/.cache/momoyu-site-mirror）
 *   MOMOYU_HOT_OUTPUT_DIR               热更签发输出目录（默认 <repo>/dist-hot-update）
 *   MOMOYU_ADMIN_DEPLOY_SCRIPT          三源同步脚本路径（默认 ~/.orca/scripts/momoyu-hot-deploy-fast.sh）
 *   MOMOYU_ADMIN_ORIGINS_SCRIPT         三源巡检脚本路径（默认 ~/.orca/scripts/momoyu-3origin-ops.py）
 *   MOMOYU_ADMIN_LIVE_CONTENT_PACK_URL  现网 content-pack.json URL（默认上海主源）
 *   MOMOYU_ADMIN_COMMUNITY_UPSTREAM     活码/许愿箱上游基址（默认 https://www.dianmm.site/black-cat）
 */
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..');
const UI_DIR = path.join(__dirname, 'admin-ui');

const ANALYTICS_TTL_SEC = 300;
const ORIGINS_TTL_SEC = 60;
const MAX_JSON_BODY_BYTES = 512 * 1024;
const MAX_UPLOAD_BODY_BYTES = 4 * 1024 * 1024;
const DEFAULT_SALT = '2026-12-19';
const DEFAULT_WHITELIST_PET_ID = '42123CA90150';

export const ROLLOUT_FEATURE_KEYS = Object.freeze([
  'comedy_v1',
  'music_stage',
  'photo_studio',
  'social_coop_v1',
  'desk_fx_v1',
  'emotion_dramas_v1',
]);

export const DEFAULT_FEATURE_META = Object.freeze({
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
});

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const PROXY_ENV_KEYS = [
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'all_proxy',
  'no_proxy',
];

// ============================================================================
// Pure Rollout Bucketing & Schema Helpers (100% aligned with src/rollout.ts)
// ============================================================================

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

export function clampPercent(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.max(0, Math.min(100, n));
  return Math.round(clamped * 100) / 100;
}

export function computeRolloutBucket(featureKey, salt, stableId) {
  const cleanId = normalizeId(stableId);
  if (!cleanId) return null;
  const input = `${String(featureKey)}:${String(salt)}:${cleanId}`;
  return fnv1a32(input) % 10000;
}

export function evaluateRolloutFlag(flagKey, config, identity = {}) {
  const petId = normalizeId(identity?.petId);
  const anonId = normalizeId(identity?.anonId);
  const stableId = petId || anonId;
  const rule = config?.features?.[flagKey];

  if (!rule || typeof rule !== 'object') {
    return {
      flagKey,
      hit: false,
      reason: 'unconfigured',
      bucket: null,
      threshold: 0,
      stableId,
      salt: '',
      percent: 0,
    };
  }

  const salt = String(rule.salt || config?.defaultSalt || DEFAULT_SALT);
  const percent = clampPercent(rule.percent);
  const threshold = Math.round(percent * 100);
  const bucket = stableId ? computeRolloutBucket(flagKey, salt, stableId) : null;

  const denyPets = new Set((Array.isArray(rule.denyPetIds) ? rule.denyPetIds : []).map(normalizeId).filter(Boolean));
  const denyAnons = new Set((Array.isArray(rule.denyAnonIds) ? rule.denyAnonIds : []).map(normalizeId).filter(Boolean));
  const allowPets = new Set((Array.isArray(rule.allowPetIds) ? rule.allowPetIds : []).map(normalizeId).filter(Boolean));
  const allowAnons = new Set((Array.isArray(rule.allowAnonIds) ? rule.allowAnonIds : []).map(normalizeId).filter(Boolean));

  const base = { flagKey, bucket, threshold, stableId, salt, percent };

  if (rule.killSwitch || !rule.enabled) {
    return { ...base, hit: false, reason: 'kill_switch' };
  }
  if ((petId && denyPets.has(petId)) || (anonId && denyAnons.has(anonId))) {
    return { ...base, hit: false, reason: 'denied' };
  }
  if (petId && allowPets.has(petId)) {
    return { ...base, hit: true, reason: 'allow_pet_id' };
  }
  if (anonId && allowAnons.has(anonId)) {
    return { ...base, hit: true, reason: 'allow_anon_id' };
  }
  if (percent >= 100) {
    return { ...base, hit: true, reason: 'full_rollout' };
  }
  if (percent <= 0) {
    return { ...base, hit: false, reason: 'zero_percent' };
  }
  if (!stableId || bucket === null) {
    return { ...base, hit: false, reason: 'no_identity' };
  }
  return {
    ...base,
    hit: bucket < threshold,
    reason: bucket < threshold ? 'percent_hit' : 'percent_miss',
  };
}

export function createDefaultRolloutConfig(nowIso = new Date().toISOString()) {
  const features = {};
  for (const key of ROLLOUT_FEATURE_KEYS) {
    features[key] = {
      label: DEFAULT_FEATURE_META[key].label,
      enabled: true,
      killSwitch: false,
      percent: 0,
      salt: DEFAULT_SALT,
      allowPetIds: [DEFAULT_WHITELIST_PET_ID],
      allowAnonIds: [],
      denyPetIds: [],
    };
  }
  return {
    schemaVersion: 1,
    rolloutRevision: 1,
    updatedAt: nowIso,
    defaultSalt: DEFAULT_SALT,
    features,
  };
}

function sanitizeIdList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const id = normalizeId(raw);
    if (!id || !/^[A-Z0-9_-]{4,64}$/.test(id)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function sanitizeSalt(raw, fallback = DEFAULT_SALT) {
  const s = String(raw ?? '').trim();
  if (!s || !/^[A-Za-z0-9._-]{1,48}$/.test(s)) return fallback;
  return s;
}

/**
 * Strictly sanitize rollout config so ONLY whitelisted anonymous rule fields
 * can ever enter config/rollout-config.json (never personal notes/names/directory).
 */
export function sanitizeRolloutConfig(input, existing = null) {
  const base = createDefaultRolloutConfig();
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const defaultSalt = sanitizeSalt(src.defaultSalt, existing?.defaultSalt || base.defaultSalt);
  const revRaw = Number.parseInt(String(src.rolloutRevision ?? existing?.rolloutRevision ?? 1), 10);
  const rolloutRevision = Number.isInteger(revRaw) && revRaw >= 1 ? revRaw : 1;
  const updatedAt =
    typeof src.updatedAt === 'string' && !Number.isNaN(Date.parse(src.updatedAt))
      ? src.updatedAt
      : new Date().toISOString();

  const srcFeatures = src.features && typeof src.features === 'object' && !Array.isArray(src.features)
    ? src.features
    : {};

  const features = {};
  for (const key of ROLLOUT_FEATURE_KEYS) {
    const rawRule = srcFeatures[key] && typeof srcFeatures[key] === 'object' ? srcFeatures[key] : {};
    const prevRule = existing?.features?.[key] || base.features[key];
    const meta = DEFAULT_FEATURE_META[key];
    const killSwitch = Boolean(rawRule.killSwitch);
    const enabled = rawRule.enabled === undefined ? Boolean(prevRule.enabled) : Boolean(rawRule.enabled);
    const percent = killSwitch ? 0 : clampPercent(rawRule.percent === undefined ? prevRule.percent : rawRule.percent);
    const rule = {
      label: typeof rawRule.label === 'string' && rawRule.label.trim() ? rawRule.label.trim().slice(0, 80) : meta.label,
      enabled,
      killSwitch,
      percent,
      salt: sanitizeSalt(rawRule.salt, defaultSalt),
      allowPetIds: rawRule.allowPetIds !== undefined ? sanitizeIdList(rawRule.allowPetIds) : [...prevRule.allowPetIds],
      allowAnonIds: rawRule.allowAnonIds !== undefined ? sanitizeIdList(rawRule.allowAnonIds) : [...prevRule.allowAnonIds],
      denyPetIds: rawRule.denyPetIds !== undefined ? sanitizeIdList(rawRule.denyPetIds) : [...prevRule.denyPetIds],
    };
    if (Array.isArray(rawRule.denyAnonIds) && rawRule.denyAnonIds.length > 0) {
      const cleanedDenyAnons = sanitizeIdList(rawRule.denyAnonIds);
      if (cleanedDenyAnons.length > 0) rule.denyAnonIds = cleanedDenyAnons;
    }
    if (typeof rawRule.minAppVersion === 'string' && /^[0-9]+\.[0-9]+\.[0-9]+$/.test(rawRule.minAppVersion.trim())) {
      rule.minAppVersion = rawRule.minAppVersion.trim();
    }
    features[key] = rule;
  }

  return {
    schemaVersion: 1,
    rolloutRevision,
    updatedAt,
    defaultSalt,
    features,
  };
}

export function diffRolloutConfigs(liveRollout, draftRollout) {
  const diffs = [];
  let hasDiff = false;
  const liveFeatures = liveRollout && typeof liveRollout === 'object' && liveRollout.features ? liveRollout.features : {};
  const draftFeatures = draftRollout && typeof draftRollout === 'object' && draftRollout.features ? draftRollout.features : {};

  for (const key of ROLLOUT_FEATURE_KEYS) {
    const live = liveFeatures[key] || null;
    const draft = draftFeatures[key] || null;
    const label = draft?.label || live?.label || DEFAULT_FEATURE_META[key]?.label || key;
    if (!live && draft) {
      hasDiff = true;
      diffs.push({
        key,
        label,
        status: 'added',
        changes: [
          { field: 'enabled', live: null, draft: draft.enabled },
          { field: 'killSwitch', live: null, draft: draft.killSwitch },
          { field: 'percent', live: null, draft: draft.percent },
          { field: 'allowPetIds', live: [], draft: draft.allowPetIds || [] },
          { field: 'allowAnonIds', live: [], draft: draft.allowAnonIds || [] },
          { field: 'denyPetIds', live: [], draft: draft.denyPetIds || [] },
        ],
      });
      continue;
    }
    if (live && !draft) {
      hasDiff = true;
      diffs.push({ key, label, status: 'removed', changes: [] });
      continue;
    }
    const fields = ['enabled', 'killSwitch', 'percent', 'salt', 'allowPetIds', 'allowAnonIds', 'denyPetIds'];
    const changes = [];
    for (const f of fields) {
      const a = live?.[f];
      const b = draft?.[f];
      if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) {
        changes.push({ field: f, live: a ?? null, draft: b ?? null });
      }
    }
    if (changes.length > 0) {
      hasDiff = true;
      diffs.push({ key, label, status: 'changed', changes });
    } else {
      diffs.push({ key, label, status: 'unchanged', changes: [] });
    }
  }
  return { hasDiff, diffs };
}

// ============================================================================
// Version & Utility Helpers
// ============================================================================

export function compareDotVersions(a, b) {
  const pa = String(a || '').split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x));
  const pb = String(b || '').split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x));
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (typeof va === 'number' && typeof vb === 'number') {
      if (va !== vb) return va > vb ? 1 : -1;
    } else {
      const sa = String(va);
      const sb = String(vb);
      if (sa !== sb) return sa > sb ? 1 : -1;
    }
  }
  return 0;
}

export function formatShanghaiParts(date = new Date()) {
  const sh = new Date(date.getTime() + 8 * 3600 * 1000);
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  const y = sh.getUTCFullYear();
  const m = pad(sh.getUTCMonth() + 1);
  const d = pad(sh.getUTCDate());
  const hh = pad(sh.getUTCHours());
  const mm = pad(sh.getUTCMinutes());
  const ss = pad(sh.getUTCSeconds());
  return {
    y,
    m,
    d,
    hh,
    mm,
    ss,
    dateDot: `${y}.${m}.${d}`,
    dateDash: `${y}-${m}-${d}`,
    timeCompact: `${hh}${mm}${ss}`,
    text: `${y}-${m}-${d} ${hh}:${mm}:${ss}`,
  };
}

export function generateNextPackVersion(knownVersions = [], now = new Date()) {
  const parts = formatShanghaiParts(now);
  let candidate = `${parts.dateDot}.${parts.timeCompact}`;
  const validKnown = knownVersions
    .map((v) => String(v || '').trim())
    .filter((v) => /^[0-9]+(?:\.[0-9]+)+$/.test(v));

  let maxKnown = '';
  for (const v of validKnown) {
    if (!maxKnown || compareDotVersions(v, maxKnown) > 0) {
      maxKnown = v;
    }
  }
  if (maxKnown && compareDotVersions(candidate, maxKnown) <= 0) {
    const segs = maxKnown.split('.');
    const last = Number.parseInt(segs[segs.length - 1], 10);
    if (Number.isFinite(last)) {
      segs[segs.length - 1] = String(last + 1);
      candidate = segs.join('.');
    } else {
      candidate = `${maxKnown}.1`;
    }
  }
  return candidate;
}

export function redactSensitiveText(raw) {
  let text = String(raw ?? '');
  text = text.replace(
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    '[REDACTED_PRIVATE_KEY]',
  );
  text = text.replace(/(Authorization:\s*Bearer\s+)[^\s\r\n"']+/gi, '$1[REDACTED]');
  text = text.replace(/(Bearer\s+)[A-Za-z0-9._-]{16,}/g, '$1[REDACTED]');
  text = text.replace(/("password"\s*:\s*")[^"]*(")/gi, '$1[REDACTED]$2');
  text = text.replace(/(MOMOYU_JOIN_ADMIN_PASSWORD\s*=\s*)[^\s\r\n]+/gi, '$1[REDACTED]');
  return text;
}

function cleanChildEnv(extra = {}) {
  const env = { ...process.env };
  for (const k of PROXY_ENV_KEYS) {
    delete env[k];
  }
  return { ...env, ...extra };
}

function atomicWriteFile(filePath, content, mode = null) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: mode === 0o600 ? 0o700 : 0o755 });
  }
  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.tmp.${process.pid}.${crypto.randomBytes(6).toString('hex')}`,
  );
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', ...(mode !== null ? { mode } : {}) });
  if (mode !== null) {
    try {
      fs.chmodSync(tmpPath, mode);
    } catch {}
  }
  fs.renameSync(tmpPath, filePath);
  if (mode !== null) {
    try {
      fs.chmodSync(filePath, mode);
    } catch {}
  }
}

function execFileAsync(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    execFile(
      cmd,
      args,
      {
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
        env: cleanChildEnv(opts.env || {}),
        cwd: opts.cwd,
        timeout: opts.timeout ?? 60000,
      },
      (err, stdout, stderr) => {
        const durationMs = Date.now() - started;
        let code = 0;
        if (err) {
          code = typeof err.code === 'number' ? err.code : 1;
        }
        resolve({
          ok: !err,
          code,
          durationMs,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
          errorMessage: err ? String(err.message || err) : '',
        });
      },
    );
  });
}

/**
 * Proxy-free direct HTTP/HTTPS request using Node native http/https modules
 * (never consults HTTP_PROXY/HTTPS_PROXY environment variables).
 */
export function directHttpRequest(rawUrl, options = {}) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch (err) {
      reject(new Error(`Invalid URL: ${rawUrl}`));
      return;
    }
    const isHttps = parsed.protocol === 'https:';
    if (!isHttps && parsed.protocol !== 'http:') {
      reject(new Error(`Unsupported protocol: ${parsed.protocol}`));
      return;
    }
    const transport = isHttps ? https : http;
    const reqHeaders = { ...(options.headers || {}) };
    const bodyBuf =
      options.body === undefined || options.body === null
        ? null
        : Buffer.isBuffer(options.body)
          ? options.body
          : Buffer.from(String(options.body), 'utf8');
    if (bodyBuf && !reqHeaders['content-length'] && !reqHeaders['Content-Length']) {
      reqHeaders['Content-Length'] = String(bodyBuf.length);
    }

    const req = transport.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method: options.method || 'GET',
        headers: reqHeaders,
        timeout: options.timeoutMs || 15000,
      },
      (res) => {
        const chunks = [];
        let total = 0;
        const maxResp = options.maxResponseBytes || 8 * 1024 * 1024;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > maxResp) {
            res.destroy(new Error('Upstream response exceeded max size'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode || 502,
            headers: res.headers || {},
            body: Buffer.concat(chunks),
          });
        });
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Upstream timeout (${options.timeoutMs || 15000}ms)`));
    });
    req.on('error', (err) => reject(err));
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

// ============================================================================
// Controlled Community Proxy Path Whitelist
// ============================================================================

export function isAllowedCommunityProxyPath(method, pathname) {
  const m = String(method || '').toUpperCase();
  const p = String(pathname || '');
  if (p.includes('..') || p.includes('\\') || p.includes('\0') || /%2e/i.test(p) || /%2f/i.test(p)) {
    return false;
  }
  if (m === 'GET' && p === '/api/community/config') return true;
  if (m === 'GET' && /^\/api\/community\/qr\/[a-zA-Z0-9._-]{1,120}$/.test(p)) return true;
  if (m === 'POST' && p === '/api/community/admin/login') return true;
  if (m === 'POST' && p === '/api/community/admin/logout') return true;
  if (m === 'GET' && p === '/api/community/admin/session') return true;
  if (m === 'GET' && p === '/api/community/admin/config') return true;
  if (m === 'PUT' && p === '/api/community/admin/config') return true;
  if (m === 'POST' && p === '/api/community/admin/upload-qr') return true;
  if (m === 'GET' && p === '/api/community/admin/wishes') return true;
  if (m === 'PATCH' && /^\/api\/community\/admin\/wishes\/\d{1,10}$/.test(p)) return true;
  return false;
}

// ============================================================================
// Security Helpers (Host, Origin, Timing-Safe CSRF)
// ============================================================================

function timingSafeMatch(expected, actual) {
  if (typeof expected !== 'string' || typeof actual !== 'string' || !expected || !actual) {
    return false;
  }
  const bufA = Buffer.from(expected, 'utf8');
  const bufB = Buffer.from(actual, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAllowedHostHeader(hostHeader, port) {
  if (typeof hostHeader !== 'string') return false;
  const h = hostHeader.trim().toLowerCase();
  if (!h) return false;
  const allowed = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  if (port === 80) {
    allowed.add('127.0.0.1');
    allowed.add('localhost');
  }
  return allowed.has(h);
}

function isAllowedOriginHeader(originHeader, port) {
  if (typeof originHeader !== 'string') return false;
  const o = originHeader.trim().toLowerCase();
  const allowed = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
  if (port === 80) {
    allowed.add('http://127.0.0.1');
    allowed.add('http://localhost');
  }
  return allowed.has(o);
}

function readRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error(`请求体超出上限 (${maxBytes} B)`), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', (err) => reject(err));
  });
}

async function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  const buf = await readRequestBody(req, maxBytes);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw Object.assign(new Error('JSON 请求体格式非法'), { statusCode: 400 });
  }
}

function baseSecurityHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    ...extra,
  };
}

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(
    status,
    baseSecurityHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': String(Buffer.byteLength(payload)),
      ...extraHeaders,
    }),
  );
  res.end(payload);
}

function decodeContentPackEnvelope(rawText) {
  const env = JSON.parse(rawText);
  if (!env || typeof env !== 'object' || typeof env.payloadBase64 !== 'string') {
    throw new Error('content-pack.json 缺少 payloadBase64 信封字段');
  }
  const decodedStr = Buffer.from(env.payloadBase64, 'base64').toString('utf8');
  const payload = JSON.parse(decodedStr);
  return {
    envelope: env,
    payload,
    sha256: crypto.createHash('sha256').update(rawText, 'utf8').digest('hex'),
  };
}

// ============================================================================
// Admin Server Factory
// ============================================================================

export function createAdminServer(options = {}) {
  const repoRoot = path.resolve(options.repoRoot || DEFAULT_REPO_ROOT);
  const bindHost = '127.0.0.1';
  const requestedPort =
    options.port !== undefined
      ? Number(options.port)
      : process.env.MOMOYU_ADMIN_PORT !== undefined
        ? Number(process.env.MOMOYU_ADMIN_PORT)
        : 8798;

  const rolloutFile = path.resolve(
    options.rolloutFile || process.env.MOMOYU_ADMIN_ROLLOUT_FILE || path.join(repoRoot, 'config', 'rollout-config.json'),
  );
  const directoryFile = path.resolve(
    options.directoryFile ||
      process.env.MOMOYU_ADMIN_DIRECTORY_FILE ||
      path.join(os.homedir(), '.config', 'momoyu-hot-update', 'whitelist-directory.json'),
  );
  const historyDir = path.resolve(
    options.historyDir || process.env.MOMOYU_ADMIN_HISTORY_DIR || path.join(repoRoot, '.cache', 'rollout-history'),
  );
  const analyticsCacheDir = path.resolve(
    options.analyticsCacheDir ||
      process.env.MOMOYU_ADMIN_ANALYTICS_CACHE_DIR ||
      path.join(os.homedir(), '.local', 'state', 'ops-health'),
  );
  const siteMirrorDir = path.resolve(
    options.siteMirrorDir ||
      process.env.MOMOYU_ADMIN_SITE_MIRROR_DIR ||
      path.join(os.homedir(), '.cache', 'momoyu-site-mirror'),
  );
  const hotUpdateOutDir = path.resolve(
    options.hotUpdateOutDir || process.env.MOMOYU_HOT_OUTPUT_DIR || path.join(repoRoot, 'dist-hot-update'),
  );
  const deployScriptPath = path.resolve(
    options.deployScriptPath ||
      process.env.MOMOYU_ADMIN_DEPLOY_SCRIPT ||
      path.join(os.homedir(), '.orca', 'scripts', 'momoyu-hot-deploy-fast.sh'),
  );
  const originsOpsScriptPath = path.resolve(
    options.originsOpsScriptPath ||
      process.env.MOMOYU_ADMIN_ORIGINS_SCRIPT ||
      path.join(os.homedir(), '.orca', 'scripts', 'momoyu-3origin-ops.py'),
  );
  const liveContentPackUrl = String(
    options.liveContentPackUrl ||
      process.env.MOMOYU_ADMIN_LIVE_CONTENT_PACK_URL ||
      'https://www.dianmm.site/momoyu/hot-update/content-pack.json',
  );
  const communityUpstreamBase = String(
    options.communityUpstreamBase ||
      process.env.MOMOYU_ADMIN_COMMUNITY_UPSTREAM ||
      'https://www.dianmm.site/black-cat',
  ).replace(/\/+$/, '');

  const csrfToken = options.csrfToken || crypto.randomBytes(32).toString('hex');
  const startedAtMs = Date.now();
  let actualPort = requestedPort;

  // Caches & Concurrency Locks
  const analyticsMemCache = new Map();
  const inFlightAnalytics = new Map();
  const originsMemCache = new Map();
  const inFlightOrigins = new Map();
  let publishInProgress = false;

  // --------------------------------------------------------------------------
  // Storage Helpers (Rollout Config, Off-Repo Whitelist Directory, History)
  // --------------------------------------------------------------------------

  function readRolloutConfig() {
    if (!fs.existsSync(rolloutFile)) {
      return {
        fileExists: false,
        config: createDefaultRolloutConfig(),
      };
    }
    const raw = fs.readFileSync(rolloutFile, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      fileExists: true,
      config: sanitizeRolloutConfig(parsed),
    };
  }

  function saveRolloutConfig(nextInput) {
    const existing = fs.existsSync(rolloutFile) ? readRolloutConfig().config : null;
    const sanitized = sanitizeRolloutConfig(nextInput, existing);
    const prevRev = existing ? Number(existing.rolloutRevision || 0) : 0;
    sanitized.rolloutRevision = Math.max(prevRev, Number(sanitized.rolloutRevision || 0)) + 1;
    sanitized.updatedAt = new Date().toISOString();
    atomicWriteFile(rolloutFile, JSON.stringify(sanitized, null, 2) + '\n');
    return sanitized;
  }

  function createSeedDirectory() {
    return {
      entries: [
        {
          id: DEFAULT_WHITELIST_PET_ID,
          kind: 'pet',
          note: '主测试机',
          group: '核心内测',
          addedAt: new Date().toISOString(),
        },
      ],
    };
  }

  function sanitizeDirectory(input) {
    const rawEntries = Array.isArray(input?.entries) ? input.entries : [];
    const seen = new Set();
    const entries = [];
    for (const item of rawEntries) {
      if (!item || typeof item !== 'object') continue;
      const id = normalizeId(item.id);
      if (!id || !/^[A-Z0-9_-]{4,64}$/.test(id)) continue;
      const kind = item.kind === 'anon' ? 'anon' : 'pet';
      const dedupeKey = `${kind}:${id}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      entries.push({
        id,
        kind,
        note: String(item.note ?? '').trim().slice(0, 80),
        group: String(item.group ?? '').trim().slice(0, 40) || '内测成员',
        addedAt:
          typeof item.addedAt === 'string' && !Number.isNaN(Date.parse(item.addedAt))
            ? item.addedAt
            : new Date().toISOString(),
      });
    }
    return { entries };
  }

  function readDirectory() {
    if (!fs.existsSync(directoryFile)) {
      return { seeded: true, fileExists: false, directory: createSeedDirectory() };
    }
    try {
      const raw = fs.readFileSync(directoryFile, 'utf8');
      const parsed = JSON.parse(raw);
      return { seeded: false, fileExists: true, directory: sanitizeDirectory(parsed) };
    } catch {
      return { seeded: true, fileExists: false, directory: createSeedDirectory() };
    }
  }

  function saveDirectory(nextInput) {
    const clean = sanitizeDirectory(nextInput);
    atomicWriteFile(directoryFile, JSON.stringify(clean, null, 2) + '\n', 0o600);
    return clean;
  }

  function listHistorySnapshots() {
    if (!fs.existsSync(historyDir)) return [];
    const files = fs
      .readdirSync(historyDir)
      .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
      .sort()
      .reverse()
      .slice(0, 50);

    const items = [];
    for (const f of files) {
      try {
        const snap = JSON.parse(fs.readFileSync(path.join(historyDir, f), 'utf8'));
        items.push({
          id: snap.id || f.replace(/\.json$/, ''),
          createdAt: snap.createdAt || '',
          packVersion: snap.packVersion || '',
          rolloutRevision: snap.rolloutRevision || 0,
          dryRun: Boolean(snap.dryRun),
          status: snap.status || 'saved',
          contentPackSha256: snap.contentPackSha256 || '',
          note: snap.note || '',
          featureSummary: Object.fromEntries(
            ROLLOUT_FEATURE_KEYS.map((k) => {
              const r = snap.config?.features?.[k];
              return [
                k,
                r
                  ? {
                      enabled: Boolean(r.enabled),
                      killSwitch: Boolean(r.killSwitch),
                      percent: clampPercent(r.percent),
                      allowCount: (r.allowPetIds?.length || 0) + (r.allowAnonIds?.length || 0),
                    }
                  : null,
              ];
            }),
          ),
        });
      } catch {}
    }
    return items;
  }

  function saveHistorySnapshot(snapshot) {
    fs.mkdirSync(historyDir, { recursive: true });
    const safeId = String(snapshot.id).replace(/[^A-Za-z0-9._-]/g, '_');
    const cleanSnap = {
      id: safeId,
      createdAt: snapshot.createdAt || new Date().toISOString(),
      packVersion: snapshot.packVersion || '',
      rolloutRevision: snapshot.rolloutRevision || 0,
      dryRun: Boolean(snapshot.dryRun),
      status: snapshot.status || 'pending',
      contentPackSha256: snapshot.contentPackSha256 || '',
      note: String(snapshot.note || '').slice(0, 120),
      config: sanitizeRolloutConfig(snapshot.config),
    };
    atomicWriteFile(path.join(historyDir, `${safeId}.json`), JSON.stringify(cleanSnap, null, 2) + '\n');
    return cleanSnap;
  }

  function loadHistorySnapshot(snapshotId) {
    if (typeof snapshotId !== 'string' || !/^[A-Za-z0-9._-]{4,120}$/.test(snapshotId) || snapshotId.includes('..')) {
      return null;
    }
    const fp = path.join(historyDir, `${snapshotId}.json`);
    if (!fs.existsSync(fp)) return null;
    try {
      const snap = JSON.parse(fs.readFileSync(fp, 'utf8'));
      return {
        ...snap,
        config: sanitizeRolloutConfig(snap.config),
      };
    } catch {
      return null;
    }
  }

  // --------------------------------------------------------------------------
  // Tab 1: Analytics Loader (Shared Cache with 8797 + Concurrency Lock)
  // --------------------------------------------------------------------------

  function normalizeDays(raw) {
    const n = Number.parseInt(String(raw ?? '7'), 10);
    if (n === 1 || n === 7 || n === 30) return n;
    return 7;
  }

  function analyticsCachePath(days) {
    if (days === 1) return path.join(analyticsCacheDir, 'momoyu-analytics-latest-1d.json');
    if (days === 30) return path.join(analyticsCacheDir, 'momoyu-analytics-latest-30d.json');
    return path.join(analyticsCacheDir, 'momoyu-analytics-latest.json');
  }

  function readAnalyticsDiskCache(days) {
    const fp = analyticsCachePath(days);
    if (!fs.existsSync(fp)) return null;
    try {
      const stat = fs.statSync(fp);
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      // Support 8797 envelope format { ok, days, fetchedAt, fetchedAtText, cacheTtlSec, report }
      if (parsed && typeof parsed === 'object' && parsed.report && typeof parsed.report === 'object') {
        const reportDays = Number(parsed.report.windowDays || parsed.days || days);
        if (reportDays !== days) return null;
        const fetchedAt = Number(parsed.fetchedAt) || Math.floor(stat.mtimeMs);
        return {
          envelope: {
            ok: true,
            days,
            fetchedAt,
            fetchedAtText: parsed.fetchedAtText || formatShanghaiParts(new Date(fetchedAt)).text,
            cacheTtlSec: Number(parsed.cacheTtlSec) || ANALYTICS_TTL_SEC,
            report: parsed.report,
          },
          ageSec: Math.max(0, Math.floor((Date.now() - fetchedAt) / 1000)),
        };
      }
      // Fallback: raw analytics-report.mjs output
      if (parsed && typeof parsed === 'object' && parsed.webFunnel && parsed.desktopFunnel) {
        const fetchedAt = Math.floor(stat.mtimeMs);
        return {
          envelope: {
            ok: true,
            days,
            fetchedAt,
            fetchedAtText: formatShanghaiParts(new Date(fetchedAt)).text,
            cacheTtlSec: ANALYTICS_TTL_SEC,
            report: parsed,
          },
          ageSec: Math.max(0, Math.floor((Date.now() - fetchedAt) / 1000)),
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  const runAnalyticsReport =
    options.runAnalyticsReport ||
    (async (days) => {
      const scriptPath = path.join(repoRoot, 'scripts', 'analytics-report.mjs');
      const res = await execFileAsync(process.execPath, [scriptPath, String(days), '--json'], {
        cwd: repoRoot,
        timeout: 30000,
      });
      if (!res.ok || !res.stdout.trim()) {
        throw new Error(redactSensitiveText(res.stderr || res.errorMessage || 'analytics-report 执行失败'));
      }
      const parsed = JSON.parse(res.stdout.trim());
      if (!parsed || typeof parsed !== 'object' || !parsed.webFunnel) {
        throw new Error('analytics-report 返回结构异常');
      }
      return parsed;
    });

  async function refreshAnalytics(days) {
    if (inFlightAnalytics.has(days)) {
      return inFlightAnalytics.get(days);
    }
    const p = (async () => {
      const report = await runAnalyticsReport(days);
      const nowMs = Date.now();
      const envelope = {
        ok: true,
        days,
        fetchedAt: nowMs,
        fetchedAtText: formatShanghaiParts(new Date(nowMs)).text,
        cacheTtlSec: ANALYTICS_TTL_SEC,
        report,
      };
      analyticsMemCache.set(days, { envelope, cachedAtMs: nowMs });
      try {
        atomicWriteFile(analyticsCachePath(days), JSON.stringify(envelope));
      } catch {}
      return { ...envelope, source: 'live-refresh', ageSec: 0, stale: false };
    })();
    inFlightAnalytics.set(days, p);
    try {
      return await p;
    } finally {
      inFlightAnalytics.delete(days);
    }
  }

  async function loadAnalytics(days, force = false) {
    const safeDays = normalizeDays(days);
    const nowMs = Date.now();

    if (!force) {
      const mem = analyticsMemCache.get(safeDays);
      if (mem) {
        const ageSec = Math.max(0, Math.floor((nowMs - mem.cachedAtMs) / 1000));
        if (ageSec < ANALYTICS_TTL_SEC) {
          return { ...mem.envelope, source: 'mem-cache', ageSec, stale: false };
        }
      }
      const disk = readAnalyticsDiskCache(safeDays);
      if (disk && disk.ageSec < ANALYTICS_TTL_SEC) {
        analyticsMemCache.set(safeDays, { envelope: disk.envelope, cachedAtMs: disk.envelope.fetchedAt });
        return { ...disk.envelope, source: 'disk-cache', ageSec: disk.ageSec, stale: false };
      }
    }

    try {
      return await refreshAnalytics(safeDays);
    } catch (err) {
      const fallback = analyticsMemCache.get(safeDays)?.envelope || readAnalyticsDiskCache(safeDays)?.envelope;
      if (fallback) {
        const ageSec = Math.max(0, Math.floor((Date.now() - fallback.fetchedAt) / 1000));
        return {
          ...fallback,
          source: 'stale-cache',
          ageSec,
          stale: true,
          warning: redactSensitiveText(err?.message || '实时刷新失败，已回退展示最近缓存'),
        };
      }
      throw err;
    }
  }

  // --------------------------------------------------------------------------
  // Tab 2: Live Diff & Local Safe Sign + 3-Origin Publish Orchestration
  // --------------------------------------------------------------------------

  const fetchLiveContentPack =
    options.fetchLiveContentPack ||
    (async () => {
      const res = await directHttpRequest(liveContentPackUrl, {
        method: 'GET',
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
        timeoutMs: 12000,
      });
      if (res.status !== 200) {
        throw new Error(`拉取现网 content-pack.json 失败: HTTP ${res.status}`);
      }
      return decodeContentPackEnvelope(res.body.toString('utf8'));
    });

  function readLocalContentPackVersion() {
    const fp = path.join(hotUpdateOutDir, 'content-pack.json');
    if (!fs.existsSync(fp)) return '';
    try {
      const { payload } = decodeContentPackEnvelope(fs.readFileSync(fp, 'utf8'));
      return String(payload?.packVersion || '');
    } catch {
      return '';
    }
  }

  const runPublishContentPack =
    options.runPublishContentPack ||
    (async ({ packVersion }) => {
      const scriptPath = path.join(repoRoot, 'scripts', 'publish-hot-update.mjs');
      const args = [scriptPath, '--content-only', '--skip-plugins', '--pack-version', packVersion];
      const defaultRolloutPath = path.resolve(repoRoot, 'config', 'rollout-config.json');
      if (path.resolve(rolloutFile) !== defaultRolloutPath) {
        args.push('--rollout-file', rolloutFile);
      }
      const res = await execFileAsync(process.execPath, args, {
        cwd: repoRoot,
        timeout: 60000,
        env: { MOMOYU_HOT_OUTPUT_DIR: hotUpdateOutDir },
      });
      return {
        ok: res.ok,
        code: res.code,
        durationMs: res.durationMs,
        output: redactSensitiveText([res.stdout, res.stderr, res.errorMessage].filter(Boolean).join('\n').trim()),
      };
    });

  const runDeployFast =
    options.runDeployFast ||
    (async ({ backupTag = 'rollout', skipTarball = true, dryRun = false }) => {
      const args = ['--backup-tag', backupTag];
      if (skipTarball) args.push('--skip-tarball');
      if (dryRun) args.push('--dry-run');
      const res = await execFileAsync(deployScriptPath, args, {
        cwd: repoRoot,
        timeout: 180000,
      });
      return {
        ok: res.ok,
        code: res.code,
        durationMs: res.durationMs,
        output: redactSensitiveText([res.stdout, res.stderr, res.errorMessage].filter(Boolean).join('\n').trim()),
      };
    });

  // --------------------------------------------------------------------------
  // Tab 3: Three-Origin Health & Dual-Sig Verification
  // --------------------------------------------------------------------------

  const runOriginsVerify =
    options.runOriginsVerify ||
    (async (mode) => {
      const args = [originsOpsScriptPath, 'verify', '--json-only'];
      if (mode !== 'full') args.push('--skip-tarball');
      const res = await execFileAsync('python3', args, {
        cwd: repoRoot,
        timeout: mode === 'full' ? 120000 : 30000,
      });
      const text = res.stdout.trim();
      if (!text) {
        throw new Error(redactSensitiveText(res.stderr || res.errorMessage || '三源巡检脚本无输出'));
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new Error(`三源巡检输出非 JSON: ${redactSensitiveText(text.slice(0, 300))}`);
      }
    });

  async function verifyOrigins(mode = 'fast', force = false) {
    const safeMode = mode === 'full' ? 'full' : 'fast';
    const nowMs = Date.now();

    if (!force) {
      const mem = originsMemCache.get(safeMode);
      if (mem) {
        const ageSec = Math.max(0, Math.floor((nowMs - mem.cachedAtMs) / 1000));
        if (ageSec < ORIGINS_TTL_SEC) {
          return { ok: true, mode: safeMode, cached: true, ageSec, report: mem.report };
        }
      }
    }

    if (inFlightOrigins.has(safeMode)) {
      return inFlightOrigins.get(safeMode);
    }

    const p = (async () => {
      const report = await runOriginsVerify(safeMode);
      originsMemCache.set(safeMode, { report, cachedAtMs: Date.now() });
      return { ok: true, mode: safeMode, cached: false, ageSec: 0, report };
    })();
    inFlightOrigins.set(safeMode, p);
    try {
      return await p;
    } finally {
      inFlightOrigins.delete(safeMode);
    }
  }

  // --------------------------------------------------------------------------
  // Publish Pipeline (used by /api/rollout/publish & /api/rollout/rollback)
  // --------------------------------------------------------------------------

  async function executeRolloutPublish({ configInput = null, dryRun = false, requestedPackVersion = '', note = '' }) {
    if (publishInProgress) {
      throw Object.assign(new Error('已有签发/同步任务正在执行，请稍候完成后再试'), { statusCode: 409 });
    }
    publishInProgress = true;
    const steps = [];
    let snapshot = null;
    try {
      // 1) Save or read current draft
      let config;
      if (configInput) {
        config = saveRolloutConfig(configInput);
        steps.push({ name: '保存灰度草稿', ok: true, durationMs: 1, output: `rolloutRevision=${config.rolloutRevision}` });
      } else {
        const loaded = readRolloutConfig();
        config = loaded.fileExists ? loaded.config : saveRolloutConfig(loaded.config);
        steps.push({ name: '读取灰度配置', ok: true, durationMs: 1, output: `rolloutRevision=${config.rolloutRevision}` });
      }

      // 2) Compute strictly increasing packVersion (> live and > local)
      const knownVersions = [];
      const localVer = readLocalContentPackVersion();
      if (localVer) knownVersions.push(localVer);
      let liveVer = '';
      try {
        const live = await fetchLiveContentPack();
        liveVer = String(live.payload?.packVersion || '');
        if (liveVer) knownVersions.push(liveVer);
      } catch (err) {
        steps.push({
          name: '查询现网 packVersion（非阻塞）',
          ok: true,
          durationMs: 0,
          output: `未获取到现网版本，改用时间戳自增（${redactSensitiveText(err?.message || '')}）`,
        });
      }

      let packVersion = '';
      if (requestedPackVersion && /^[a-zA-Z0-9][\w.-]{0,47}$/.test(requestedPackVersion) && !requestedPackVersion.endsWith('.')) {
        if (liveVer && compareDotVersions(requestedPackVersion, liveVer) <= 0) {
          throw Object.assign(
            new Error(`指定 packVersion (${requestedPackVersion}) 必须严格大于现网版本 (${liveVer})`),
            { statusCode: 400 },
          );
        }
        packVersion = requestedPackVersion;
      } else {
        packVersion = generateNextPackVersion(knownVersions);
      }

      // 3) Archive snapshot before publishing
      const ts = formatShanghaiParts();
      const snapId = `${ts.dateDash.replace(/-/g, '')}-${ts.timeCompact}-rev${config.rolloutRevision}-${dryRun ? 'dry' : 'live'}`;
      snapshot = saveHistorySnapshot({
        id: snapId,
        packVersion,
        rolloutRevision: config.rolloutRevision,
        dryRun,
        status: dryRun ? 'dry-run' : 'publishing',
        note,
        config,
      });
      steps.push({ name: '归档回滚快照', ok: true, durationMs: 1, output: `snapshotId=${snapshot.id} packVersion=${packVersion}` });

      // 4) Local Ed25519 signing via publish-hot-update.mjs --content-only --skip-plugins
      const signRes = await runPublishContentPack({ rolloutFile, packVersion, hotUpdateOutDir });
      steps.push({
        name: '本机 Ed25519 签发 content-pack.json',
        ok: signRes.ok,
        durationMs: signRes.durationMs,
        output: signRes.output,
      });
      if (!signRes.ok) {
        saveHistorySnapshot({ ...snapshot, status: 'sign-failed' });
        return {
          ok: false,
          dryRun,
          packVersion,
          rolloutRevision: config.rolloutRevision,
          snapshotId: snapshot.id,
          contentPackSha256: '',
          steps,
          verifyReport: null,
        };
      }

      const generatedPath = path.join(hotUpdateOutDir, 'content-pack.json');
      let contentPackSha256 = '';
      if (fs.existsSync(generatedPath)) {
        const rawPack = fs.readFileSync(generatedPath, 'utf8');
        contentPackSha256 = crypto.createHash('sha256').update(rawPack, 'utf8').digest('hex');
      }

      // 5) Copy to local mirror (skip mutating real mirror on dryRun unless isolated)
      const mirrorPackPath = path.join(siteMirrorDir, 'hot-update', 'content-pack.json');
      if (!dryRun) {
        if (!fs.existsSync(generatedPath)) {
          throw new Error(`签发产物缺失: ${path.basename(generatedPath)}`);
        }
        fs.mkdirSync(path.dirname(mirrorPackPath), { recursive: true });
        atomicWriteFile(mirrorPackPath, fs.readFileSync(generatedPath, 'utf8'));
        steps.push({
          name: '同步产物至本地三源镜像',
          ok: true,
          durationMs: 2,
          output: `SHA-256: ${contentPackSha256.slice(0, 16)}…`,
        });
      } else {
        steps.push({
          name: '镜像拷贝（演练模式跳过写入）',
          ok: true,
          durationMs: 0,
          output: `dry-run 保护：未覆写本地镜像；新签发 SHA-256=${contentPackSha256 ? contentPackSha256.slice(0, 16) + '…' : 'N/A'}`,
        });
      }

      // 6) Invoke momoyu-hot-deploy-fast.sh --backup-tag rollout --skip-tarball [--dry-run]
      const deployRes = await runDeployFast({ backupTag: 'rollout', skipTarball: true, dryRun });
      steps.push({
        name: dryRun ? '三源同步演练 (--dry-run)' : '三源并发同步与验签上线',
        ok: deployRes.ok,
        durationMs: deployRes.durationMs,
        output: deployRes.output,
      });

      // 7) Post-publish fast 3-origin verification (only on real publish when deploy succeeded)
      let verifyReport = null;
      if (!dryRun && deployRes.ok) {
        try {
          const v = await verifyOrigins('fast', true);
          verifyReport = v.report;
          steps.push({
            name: '上线后三源一致性与 Ed25519 验签核验',
            ok: Boolean(verifyReport?.ok),
            durationMs: Math.round((verifyReport?.durationSec || 0) * 1000),
            output: verifyReport?.ok
              ? `三源 PASS（content-pack=${verifyReport?.signedEnvelopes?.['/hot-update/content-pack.json']?.shanghai?.version || packVersion}）`
              : `核验发现异常: ${(verifyReport?.issues || []).join('; ')}`,
          });
        } catch (err) {
          steps.push({
            name: '上线后三源核验',
            ok: false,
            durationMs: 0,
            output: redactSensitiveText(err?.message || '核验失败'),
          });
        }
      }

      const finalOk = steps.every((s) => s.ok);
      saveHistorySnapshot({
        ...snapshot,
        status: dryRun ? (finalOk ? 'dry-run-ok' : 'dry-run-failed') : finalOk ? 'published' : 'deploy-failed',
        contentPackSha256,
      });

      return {
        ok: finalOk,
        dryRun,
        packVersion,
        rolloutRevision: config.rolloutRevision,
        snapshotId: snapshot.id,
        contentPackSha256,
        steps,
        verifyReport,
      };
    } finally {
      publishInProgress = false;
    }
  }

  // --------------------------------------------------------------------------
  // Tab 4: Controlled Reverse Proxy (/api/community/*)
  // --------------------------------------------------------------------------

  const proxyCommunityRequest =
    options.proxyCommunityRequest ||
    (async ({ method, pathname, search, headers, bodyBuf }) => {
      const targetUrl = `${communityUpstreamBase}${pathname}${search || ''}`;
      const fwdHeaders = { Accept: headers.accept || 'application/json' };
      if (typeof headers.authorization === 'string' && /^Bearer\s+[A-Za-z0-9._-]{8,256}$/.test(headers.authorization.trim())) {
        fwdHeaders.Authorization = headers.authorization.trim();
      }
      if (headers['content-type']) {
        fwdHeaders['Content-Type'] = String(headers['content-type']);
      }
      return directHttpRequest(targetUrl, {
        method,
        headers: fwdHeaders,
        body: bodyBuf && bodyBuf.length > 0 ? bodyBuf : null,
        timeoutMs: 15000,
      });
    });

  async function handleCommunityProxy(req, res, urlObj) {
    const method = String(req.method || 'GET').toUpperCase();
    const pathname = urlObj.pathname;
    if (!isAllowedCommunityProxyPath(method, pathname)) {
      return sendJson(res, 403, {
        ok: false,
        error: 'PROXY_PATH_FORBIDDEN',
        message: '不允许访问该上游代理路径',
      });
    }

    // Only allow safe query parameters for wishes listing
    let safeSearch = '';
    if (method === 'GET' && pathname === '/api/community/admin/wishes') {
      const allowedParams = ['category', 'status', 'q', 'page', 'pageSize'];
      const filtered = new URLSearchParams();
      for (const k of allowedParams) {
        const val = urlObj.searchParams.get(k);
        if (val !== null) filtered.set(k, val);
      }
      const qs = filtered.toString();
      if (qs) safeSearch = `?${qs}`;
    }

    const maxBytes = pathname === '/api/community/admin/upload-qr' ? MAX_UPLOAD_BODY_BYTES : MAX_JSON_BODY_BYTES;
    const bodyBuf = WRITE_METHODS.has(method) ? await readRequestBody(req, maxBytes) : null;

    let upstream;
    try {
      upstream = await proxyCommunityRequest({
        method,
        pathname,
        search: safeSearch,
        headers: req.headers,
        bodyBuf,
      });
    } catch (err) {
      return sendJson(res, 502, {
        ok: false,
        error: 'UPSTREAM_UNAVAILABLE',
        message: `连接上海社群网关失败: ${redactSensitiveText(err?.message || 'network error')}`,
      });
    }

    const contentType = String(upstream.headers['content-type'] || 'application/octet-stream');
    const outHeaders = baseSecurityHeaders({
      'Content-Type': contentType,
      'Cache-Control': pathname.startsWith('/api/community/qr/') ? 'private, max-age=60' : 'no-store',
      'Content-Length': String(upstream.body.length),
    });
    res.writeHead(upstream.status || 502, outHeaders);
    res.end(upstream.body);
  }

  // --------------------------------------------------------------------------
  // Static Assets (index.html with CSRF meta, styles.css, app.js)
  // --------------------------------------------------------------------------

  function serveHtmlIndex(res) {
    const htmlPath = path.join(UI_DIR, 'index.html');
    let html = fs.readFileSync(htmlPath, 'utf8');
    const metaTag = `<meta name="momoyu-admin-csrf" content="${csrfToken}">`;
    if (html.includes('<!--MOMOYU_ADMIN_CSRF_META-->')) {
      html = html.replace('<!--MOMOYU_ADMIN_CSRF_META-->', metaTag);
    } else if (html.includes('</head>')) {
      html = html.replace('</head>', `  ${metaTag}\n</head>`);
    } else {
      html = `${metaTag}\n${html}`;
    }
    const buf = Buffer.from(html, 'utf8');
    res.writeHead(
      200,
      baseSecurityHeaders({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        'Content-Length': String(buf.length),
      }),
    );
    res.end(buf);
  }

  function serveStaticAsset(res, filename, contentType) {
    const filePath = path.join(UI_DIR, filename);
    const buf = fs.readFileSync(filePath);
    res.writeHead(
      200,
      baseSecurityHeaders({
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
        'Content-Length': String(buf.length),
      }),
    );
    res.end(buf);
  }

  // --------------------------------------------------------------------------
  // Request Router & Security Middleware
  // --------------------------------------------------------------------------

  const server = http.createServer(async (req, res) => {
    try {
      const method = String(req.method || 'GET').toUpperCase();
      const portForCheck = server.address()?.port ?? actualPort;

      // 1) DNS Rebinding defense: strict Host check on ALL requests
      if (!isAllowedHostHeader(req.headers.host, portForCheck)) {
        return sendJson(res, 403, {
          ok: false,
          error: 'INVALID_HOST',
          message: '拒绝非本机 Host 请求（防 DNS Rebinding）',
        });
      }

      // 2) Reject cross-origin OPTIONS preflight & bad Origin headers
      if (method === 'OPTIONS') {
        return sendJson(res, 403, { ok: false, error: 'CORS_DISABLED', message: '本机后台不允许跨站预检请求' });
      }
      if (Object.prototype.hasOwnProperty.call(req.headers, 'origin')) {
        if (!isAllowedOriginHeader(req.headers.origin, portForCheck)) {
          return sendJson(res, 403, {
            ok: false,
            error: 'INVALID_ORIGIN',
            message: '拒绝非本机 Origin 请求',
          });
        }
      }

      // 3) Strict timing-safe CSRF check on ALL write methods
      if (WRITE_METHODS.has(method)) {
        const headerToken = req.headers['x-admin-csrf'];
        if (!timingSafeMatch(csrfToken, typeof headerToken === 'string' ? headerToken.trim() : '')) {
          return sendJson(res, 403, {
            ok: false,
            error: 'CSRF_FORBIDDEN',
            message: '缺少或无效的 X-Admin-CSRF 令牌',
          });
        }
      }

      const urlObj = new URL(req.url || '/', `http://127.0.0.1:${portForCheck}`);
      const pathname = urlObj.pathname;

      // Static UI routes
      if (method === 'GET' && pathname === '/favicon.ico') {
        res.writeHead(204, baseSecurityHeaders({ 'Cache-Control': 'max-age=86400' }));
        res.end();
        return;
      }
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        return serveHtmlIndex(res);
      }
      if (method === 'GET' && (pathname === '/styles.css' || pathname === '/admin-ui/styles.css')) {
        return serveStaticAsset(res, 'styles.css', 'text/css; charset=utf-8');
      }
      if (method === 'GET' && (pathname === '/app.js' || pathname === '/admin-ui/app.js')) {
        return serveStaticAsset(res, 'app.js', 'application/javascript; charset=utf-8');
      }

      // Health check
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'momoyu-admin',
          host: bindHost,
          port: portForCheck,
          pid: process.pid,
          uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
          now: formatShanghaiParts().text,
          rolloutFileExists: fs.existsSync(rolloutFile),
          directoryFileExists: fs.existsSync(directoryFile),
          publishInProgress,
        });
      }

      // Tab 1: Analytics
      if (method === 'GET' && pathname === '/api/analytics') {
        const days = normalizeDays(urlObj.searchParams.get('days'));
        const force = urlObj.searchParams.get('force') === '1' || urlObj.searchParams.get('force') === 'true';
        try {
          const data = await loadAnalytics(days, force);
          return sendJson(res, 200, data);
        } catch (err) {
          return sendJson(res, 502, {
            ok: false,
            error: 'ANALYTICS_FAILED',
            message: redactSensitiveText(err?.message || '拉取运营数据失败'),
          });
        }
      }

      // Tab 2: Rollout config
      if (method === 'GET' && pathname === '/api/rollout') {
        const { fileExists, config } = readRolloutConfig();
        return sendJson(res, 200, {
          ok: true,
          fileExists,
          featureOrder: ROLLOUT_FEATURE_KEYS,
          featureMeta: DEFAULT_FEATURE_META,
          config,
        });
      }
      if (method === 'PUT' && pathname === '/api/rollout') {
        const body = await readJsonBody(req);
        const payload = body && body.config && typeof body.config === 'object' ? body.config : body;
        const saved = saveRolloutConfig(payload);
        return sendJson(res, 200, {
          ok: true,
          config: saved,
        });
      }

      // Tab 2: Off-repo Whitelist Directory (0600)
      if (method === 'GET' && pathname === '/api/rollout/directory') {
        const result = readDirectory();
        return sendJson(res, 200, {
          ok: true,
          seeded: result.seeded,
          fileExists: result.fileExists,
          entries: result.directory.entries,
        });
      }
      if (method === 'PUT' && pathname === '/api/rollout/directory') {
        const body = await readJsonBody(req);
        const saved = saveDirectory(body);
        return sendJson(res, 200, {
          ok: true,
          entries: saved.entries,
        });
      }
      if (method === 'POST' && pathname === '/api/rollout/directory/entry') {
        const body = await readJsonBody(req);
        const id = normalizeId(body.id);
        if (!id || !/^[A-Z0-9_-]{4,64}$/.test(id)) {
          return sendJson(res, 400, { ok: false, message: 'ID 格式非法（需 4-64 位字母/数字/下划线/短横线）' });
        }
        const kind = body.kind === 'anon' ? 'anon' : 'pet';
        const { directory } = readDirectory();
        const existingIdx = directory.entries.findIndex((e) => e.id === id && e.kind === kind);
        const entry = {
          id,
          kind,
          note: String(body.note ?? '').trim().slice(0, 80),
          group: String(body.group ?? '').trim().slice(0, 40) || '内测成员',
          addedAt: existingIdx >= 0 ? directory.entries[existingIdx].addedAt : new Date().toISOString(),
        };
        const nextEntries = [...directory.entries];
        if (existingIdx >= 0) nextEntries[existingIdx] = entry;
        else nextEntries.unshift(entry);
        const saved = saveDirectory({ entries: nextEntries });
        return sendJson(res, 200, { ok: true, entry, entries: saved.entries });
      }
      if (method === 'DELETE' && pathname === '/api/rollout/directory/entry') {
        const id = normalizeId(urlObj.searchParams.get('id'));
        const kind = urlObj.searchParams.get('kind') === 'anon' ? 'anon' : 'pet';
        const { directory } = readDirectory();
        const nextEntries = directory.entries.filter((e) => !(e.id === id && e.kind === kind));
        const saved = saveDirectory({ entries: nextEntries });
        return sendJson(res, 200, { ok: true, entries: saved.entries });
      }

      // Tab 2: Deterministic Bucket Simulator
      if ((method === 'GET' || method === 'POST') && pathname === '/api/rollout/simulate') {
        let petId = '';
        let anonId = '';
        let config = readRolloutConfig().config;
        if (method === 'POST') {
          const body = await readJsonBody(req);
          petId = normalizeId(body.petId);
          anonId = normalizeId(body.anonId);
          if (body.config && typeof body.config === 'object') {
            config = sanitizeRolloutConfig(body.config, config);
          }
        } else {
          petId = normalizeId(urlObj.searchParams.get('petId'));
          anonId = normalizeId(urlObj.searchParams.get('anonId'));
        }
        const identity = { petId, anonId, stableId: petId || anonId };
        const results = {};
        for (const key of ROLLOUT_FEATURE_KEYS) {
          const decision = evaluateRolloutFlag(key, config, identity);
          const rule = config.features[key];
          results[key] = {
            ...decision,
            label: rule?.label || DEFAULT_FEATURE_META[key]?.label || key,
            enabled: Boolean(rule?.enabled),
            killSwitch: Boolean(rule?.killSwitch),
          };
        }
        return sendJson(res, 200, {
          ok: true,
          identity,
          rolloutRevision: config.rolloutRevision,
          results,
        });
      }

      // Tab 2: Live Diff against https://www.dianmm.site/momoyu/hot-update/content-pack.json
      if (method === 'GET' && pathname === '/api/rollout/live-diff') {
        const { config: draft } = readRolloutConfig();
        try {
          const live = await fetchLiveContentPack();
          const livePayload = live.payload || {};
          const livePackVersion = String(livePayload.packVersion || '');
          const liveUpdatedAt = String(livePayload.updatedAt || '');
          const liveRollout = livePayload?.pluginData?.rollout || null;
          const { hasDiff, diffs } = diffRolloutConfigs(liveRollout, draft);
          const localVer = readLocalContentPackVersion();
          const suggestedNextPackVersion = generateNextPackVersion([livePackVersion, localVer]);
          return sendJson(res, 200, {
            ok: true,
            livePackVersion,
            liveUpdatedAt,
            liveSha256: live.sha256,
            liveHasRollout: Boolean(liveRollout),
            liveRollout,
            draftRollout: draft,
            suggestedNextPackVersion,
            hasDiff,
            diffs,
          });
        } catch (err) {
          return sendJson(res, 502, {
            ok: false,
            error: 'LIVE_FETCH_FAILED',
            message: redactSensitiveText(err?.message || '拉取现网 content-pack.json 失败'),
          });
        }
      }

      // Tab 2: Local Safe Sign + 3-Origin Publish
      if (method === 'POST' && pathname === '/api/rollout/publish') {
        const body = await readJsonBody(req);
        const result = await executeRolloutPublish({
          configInput: body.config && typeof body.config === 'object' ? body.config : null,
          dryRun: Boolean(body.dryRun),
          requestedPackVersion: typeof body.packVersion === 'string' ? body.packVersion.trim() : '',
          note: typeof body.note === 'string' ? body.note.trim() : '',
        });
        return sendJson(res, result.ok ? 200 : 500, result);
      }

      // Tab 2: History & Rollback
      if (method === 'GET' && pathname === '/api/rollout/history') {
        return sendJson(res, 200, {
          ok: true,
          items: listHistorySnapshots(),
        });
      }
      if (method === 'POST' && pathname === '/api/rollout/rollback') {
        const body = await readJsonBody(req);
        const snap = loadHistorySnapshot(body.snapshotId);
        if (!snap) {
          return sendJson(res, 404, { ok: false, message: '未找到指定回滚快照' });
        }
        if (body.publish) {
          const pub = await executeRolloutPublish({
            configInput: snap.config,
            dryRun: Boolean(body.dryRun),
            note: `rollback from ${snap.id}`,
          });
          return sendJson(res, pub.ok ? 200 : 500, {
            ok: pub.ok,
            restoredFrom: snap.id,
            config: readRolloutConfig().config,
            publishResult: pub,
          });
        }
        const saved = saveRolloutConfig(snap.config);
        return sendJson(res, 200, {
          ok: true,
          restoredFrom: snap.id,
          config: saved,
        });
      }

      // Tab 3: Three-Origin Health & Dual-Sig Verification
      if (method === 'GET' && pathname === '/api/origins/verify') {
        const mode = urlObj.searchParams.get('mode') === 'full' ? 'full' : 'fast';
        const force = urlObj.searchParams.get('force') === '1' || urlObj.searchParams.get('force') === 'true';
        try {
          const data = await verifyOrigins(mode, force);
          return sendJson(res, 200, data);
        } catch (err) {
          return sendJson(res, 502, {
            ok: false,
            error: 'ORIGINS_VERIFY_FAILED',
            message: redactSensitiveText(err?.message || '三源健康巡检失败'),
          });
        }
      }

      // Tab 4: Controlled Reverse Proxy (/api/community/*)
      if (pathname.startsWith('/api/community/')) {
        return await handleCommunityProxy(req, res, urlObj);
      }

      return sendJson(res, 404, { ok: false, error: 'NOT_FOUND', message: `未知路径: ${pathname}` });
    } catch (err) {
      const status = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
      return sendJson(res, status, {
        ok: false,
        error: status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_ERROR',
        message: redactSensitiveText(err?.message || '服务内部错误'),
      });
    }
  });

  async function start() {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(requestedPort, bindHost, () => {
        server.removeListener('error', reject);
        actualPort = server.address().port;
        resolve();
      });
    });
    return {
      host: bindHost,
      port: actualPort,
      url: `http://${bindHost}:${actualPort}`,
    };
  }

  async function stop() {
    await new Promise((resolve) => {
      server.close(() => resolve());
    });
  }

  return {
    server,
    start,
    stop,
    getCsrfToken: () => csrfToken,
    getPort: () => server.address()?.port ?? actualPort,
    paths: {
      rolloutFile,
      directoryFile,
      historyDir,
      analyticsCacheDir,
      siteMirrorDir,
      hotUpdateOutDir,
    },
  };
}

// CLI Entrypoint
const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const app = createAdminServer();
  app
    .start()
    .then(({ url }) => {
      console.log(`[momoyu-admin] 已启动（零 LLM 推理 · 仅本机回环 · CSRF 保护）`);
      console.log(`[momoyu-admin] 访问地址: ${url}`);
    })
    .catch((err) => {
      console.error('[momoyu-admin] 启动失败:', redactSensitiveText(err?.message || err));
      process.exit(1);
    });
}
