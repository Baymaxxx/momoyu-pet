'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const ALLOWED_MODES = new Set(['wechat_group', 'wecom_live']);
const ALLOWED_CATEGORIES = new Set(['hat', 'bug', 'buddy']);
const ALLOWED_SOURCES = new Set(['desktop_panel', 'web_join', 'web_cat', 'web_play', 'web_footer']);
const ALLOWED_WISH_STATUSES = new Set(['unread', 'read', 'planned', 'done']);
const ALLOWED_QR_SLOTS = new Set(['group', 'keeper']);

const SAFE_QR_FILENAME_RE = /^(group|keeper)-v\d+-[a-f0-9]{8,16}\.(png|jpg|webp)$/;
const MAX_QR_BYTES = 2 * 1024 * 1024;
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const WISH_10M_LIMIT = 3;
const WISH_10M_WINDOW_MS = 10 * 60 * 1000;
const WISH_DAILY_LIMIT = 10;
const WISH_MIN_ELAPSED_MS = 1200;
const WISH_RATE_LIMIT_MSG = '小猫的信箱刚刚装满啦，歇几分钟再来投吧～';
const ADMIN_COOKIE_NAME = 'momoyu_join_admin';

const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  mode: 'wechat_group',
  groupName: '摸摸鱼 · 桌角养猫搭子 1 群',
  badgeText: '人工定时换新中',
  qrImageUrl: '',
  expiresAt: null,
  isFull: false,
  notice: '进群发一句「我的猫叫XX」，马上领工位搭子解锁降噪耳机',
  keeperWechatId: '',
  keeperQrImageUrl: '',
  keeperNote: '添加猫管家微信，备注「桌角小猫」马上拉你进新群',
});

const SQLITE_PY_RUNNER = `
import json, sqlite3, sys

db_path = sys.argv[1]
payload = json.loads(sys.stdin.read())
conn = sqlite3.connect(db_path, timeout=5.0)
conn.row_factory = sqlite3.Row
conn.execute('PRAGMA journal_mode=WAL;')
conn.execute('PRAGMA synchronous=NORMAL;')
conn.execute('PRAGMA foreign_keys=ON;')

results = []
try:
    with conn:
        for op in payload.get('ops', []):
            sql = op['sql']
            params = op.get('params', [])
            mode = op.get('mode', 'run')
            cur = conn.execute(sql, params)
            if mode == 'all':
                results.append([dict(r) for r in cur.fetchall()])
            elif mode == 'get':
                row = cur.fetchone()
                results.append(dict(row) if row is not None else None)
            else:
                results.append({'changes': cur.rowcount, 'lastInsertRowid': cur.lastrowid})
finally:
    conn.close()

sys.stdout.write(json.dumps(results, ensure_ascii=False))
`;

function sha256Hex(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function safeEqualSecret(a, b) {
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

function formatBeijingIso(ms) {
  const d = new Date(ms + 8 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+08:00`
  );
}

function formatBeijingDayKey(ms) {
  const d = new Date(ms + 8 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

function nextBeijingMidnightMs(ms) {
  const bjMs = ms + 8 * 3600 * 1000;
  const dayMs = 24 * 3600 * 1000;
  const nextBjMidnight = (Math.floor(bjMs / dayMs) + 1) * dayMs;
  return nextBjMidnight - 8 * 3600 * 1000;
}

function cleanSingleLineText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(cleaned).slice(0, maxLen).join('');
}

function cleanMultiLineText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  const normalized = raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  return Array.from(normalized).slice(0, maxLen).join('');
}

function charLen(str) {
  return Array.from(String(str || '')).length;
}

function detectImageMagic(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function isSafeQrFilename(name) {
  if (typeof name !== 'string' || !name) return false;
  if (name.includes('/') || name.includes('\\') || name.includes('..') || name.includes('\0')) return false;
  return SAFE_QR_FILENAME_RE.test(name);
}

function sanitizeImageUrlField(raw) {
  if (raw === null || raw === undefined) return '';
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return '';
  if (s.startsWith('/api/community/qr/')) {
    const file = s.slice('/api/community/qr/'.length);
    return isSafeQrFilename(file) ? s : null;
  }
  if (/^https:\/\/[a-z0-9.-]+\/[^\s"'<>]+$/i.test(s) && s.length <= 512) {
    return s;
  }
  return null;
}

function parseCookies(cookieHeader) {
  const out = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function parseMultipartFormData(bodyBuf, contentType) {
  const m = String(contentType || '').match(/boundary=(?:"([^"]+)"|([^\s;]+))/i);
  if (!m) return null;
  const boundary = m[1] || m[2];
  if (!boundary) return null;
  const delim = Buffer.from(`--${boundary}`);
  const fields = {};
  const files = {};

  let offset = bodyBuf.indexOf(delim);
  while (offset !== -1) {
    offset += delim.length;
    if (bodyBuf[offset] === 0x2d && bodyBuf[offset + 1] === 0x2d) break; // -- closing
    if (bodyBuf[offset] === 0x0d && bodyBuf[offset + 1] === 0x0a) offset += 2;
    else if (bodyBuf[offset] === 0x0a) offset += 1;

    const nextIdx = bodyBuf.indexOf(delim, offset);
    if (nextIdx === -1) break;

    let partEnd = nextIdx;
    if (partEnd >= 2 && bodyBuf[partEnd - 2] === 0x0d && bodyBuf[partEnd - 1] === 0x0a) partEnd -= 2;
    else if (partEnd >= 1 && bodyBuf[partEnd - 1] === 0x0a) partEnd -= 1;

    const part = bodyBuf.subarray(offset, partEnd);
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    const sepLen = headerEnd !== -1 ? 4 : 2;
    const realHeaderEnd = headerEnd !== -1 ? headerEnd : part.indexOf(Buffer.from('\n\n'));
    if (realHeaderEnd !== -1) {
      const headerStr = part.subarray(0, realHeaderEnd).toString('utf8');
      const dataBuf = part.subarray(realHeaderEnd + sepLen);
      const disp = headerStr.match(/content-disposition:[^\r\n]*?name="([^"]+)"(?:[^\r\n]*?filename="([^"]*)")?/i);
      if (disp) {
        const fieldName = disp[1];
        const fileName = disp[2];
        if (fileName !== undefined) {
          files[fieldName] = { filename: fileName, buffer: Buffer.from(dataBuf) };
        } else {
          fields[fieldName] = dataBuf.toString('utf8').trim();
        }
      }
    }
    offset = nextIdx;
  }
  return { fields, files };
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Create a lightweight SQLite backend (preferring node:sqlite, then python3 sqlite3,
 * finally atomic JSON file fallback if neither SQLite runtime is available).
 */
function createPersistenceAdapter(dbPath, nowFn) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  // 1) Try native node:sqlite (Node 22.5+)
  try {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON;');
    const adapter = {
      engine: 'node:sqlite',
      batch(ops) {
        db.exec('BEGIN');
        try {
          const out = ops.map((op) => {
            const stmt = db.prepare(op.sql);
            const params = op.params || [];
            if (op.mode === 'all') return stmt.all(...params);
            if (op.mode === 'get') return stmt.get(...params) ?? null;
            const info = stmt.run(...params);
            return { changes: Number(info.changes || 0), lastInsertRowid: Number(info.lastInsertRowid || 0) };
          });
          db.exec('COMMIT');
          return out;
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch {}
          throw err;
        }
      },
      close() {
        try { db.close(); } catch {}
      },
    };
    initSqliteSchema(adapter, nowFn);
    return adapter;
  } catch {}

  // 2) Try system python3 built-in sqlite3 (parameterized SQL over stdin/stdout JSON)
  try {
    execFileSync('python3', ['-c', 'import sqlite3'], { stdio: 'ignore', timeout: 3000 });
    const adapter = {
      engine: 'python3:sqlite3',
      batch(ops) {
        const raw = execFileSync('python3', ['-c', SQLITE_PY_RUNNER, dbPath], {
          input: JSON.stringify({ ops }),
          encoding: 'utf8',
          timeout: 8000,
          maxBuffer: 8 * 1024 * 1024,
        });
        return JSON.parse(raw || '[]');
      },
      close() {},
    };
    initSqliteSchema(adapter, nowFn);
    return adapter;
  } catch {}

  // 3) Fallback: atomic JSON file store (still persistent across restarts)
  const jsonPath = dbPath.replace(/\.sqlite$/i, '.json');
  return createAtomicJsonFallback(jsonPath, nowFn);
}

function initSqliteSchema(adapter, nowFn) {
  const nowIso = formatBeijingIso(nowFn());
  adapter.batch([
    {
      sql: `CREATE TABLE IF NOT EXISTS community_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        version INTEGER NOT NULL DEFAULT 1,
        mode TEXT NOT NULL DEFAULT 'wechat_group',
        group_name TEXT NOT NULL,
        badge_text TEXT NOT NULL,
        qr_image_url TEXT NOT NULL DEFAULT '',
        expires_at TEXT,
        is_full INTEGER NOT NULL DEFAULT 0,
        notice TEXT NOT NULL DEFAULT '',
        keeper_wechat_id TEXT NOT NULL DEFAULT '',
        keeper_qr_image_url TEXT NOT NULL DEFAULT '',
        keeper_note TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      )`,
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS community_wishes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        receipt_code TEXT NOT NULL,
        category TEXT NOT NULL,
        content TEXT NOT NULL,
        contact TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'web_join',
        client_version TEXT,
        client_os TEXT,
        status TEXT NOT NULL DEFAULT 'unread',
        admin_note TEXT NOT NULL DEFAULT '',
        ip_hash TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
    },
    {
      sql: `CREATE INDEX IF NOT EXISTS idx_wishes_created ON community_wishes(created_at DESC)`,
    },
    {
      sql: `CREATE INDEX IF NOT EXISTS idx_wishes_cat_status ON community_wishes(category, status)`,
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS community_qr_files (
        filename TEXT PRIMARY KEY,
        slot TEXT NOT NULL,
        mime TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        version INTEGER NOT NULL,
        created_at TEXT NOT NULL
      )`,
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS community_rate_limits (
        bucket_key TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0,
        reset_at INTEGER NOT NULL
      )`,
    },
    {
      sql: `INSERT OR IGNORE INTO community_config (
        id, version, mode, group_name, badge_text, qr_image_url, expires_at,
        is_full, notice, keeper_wechat_id, keeper_qr_image_url, keeper_note, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        DEFAULT_CONFIG.version,
        DEFAULT_CONFIG.mode,
        DEFAULT_CONFIG.groupName,
        DEFAULT_CONFIG.badgeText,
        DEFAULT_CONFIG.qrImageUrl,
        DEFAULT_CONFIG.expiresAt,
        DEFAULT_CONFIG.isFull ? 1 : 0,
        DEFAULT_CONFIG.notice,
        DEFAULT_CONFIG.keeperWechatId,
        DEFAULT_CONFIG.keeperQrImageUrl,
        DEFAULT_CONFIG.keeperNote,
        nowIso,
      ],
    },
  ]);
}

function createAtomicJsonFallback(jsonPath, nowFn) {
  function loadState() {
    try {
      const raw = fs.readFileSync(jsonPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && parsed.config) return parsed;
    } catch {}
    const initial = {
      config: { ...DEFAULT_CONFIG, updatedAt: formatBeijingIso(nowFn()) },
      wishes: [],
      nextWishId: 1,
      qrFiles: [],
      rateLimits: {},
    };
    saveState(initial);
    return initial;
  }
  function saveState(state) {
    fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
    const tmp = `${jsonPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, jsonPath);
  }
  return { engine: 'json-fallback', loadState, saveState, close() {} };
}

function mapConfigRow(row) {
  return {
    version: Number(row.version) || 1,
    mode: ALLOWED_MODES.has(row.mode) ? row.mode : 'wechat_group',
    groupName: String(row.group_name ?? DEFAULT_CONFIG.groupName),
    badgeText: String(row.badge_text ?? DEFAULT_CONFIG.badgeText),
    qrImageUrl: String(row.qr_image_url ?? ''),
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    isFull: Boolean(Number(row.is_full)),
    notice: String(row.notice ?? ''),
    keeperWechatId: String(row.keeper_wechat_id ?? ''),
    keeperQrImageUrl: String(row.keeper_qr_image_url ?? ''),
    keeperNote: String(row.keeper_note ?? DEFAULT_CONFIG.keeperNote),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapWishRow(row) {
  const hasMeta = Boolean(row.client_version || row.client_os);
  return {
    id: Number(row.id),
    receiptCode: String(row.receipt_code || ''),
    category: String(row.category || 'hat'),
    content: String(row.content || ''),
    contact: String(row.contact || ''),
    source: String(row.source || 'web_join'),
    clientMeta: hasMeta
      ? {
          version: String(row.client_version || ''),
          os: String(row.client_os || ''),
        }
      : null,
    status: String(row.status || 'unread'),
    adminNote: String(row.admin_note || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function resolveAdminPasswordFromEnv(explicitPassword) {
  if (typeof explicitPassword === 'string' && explicitPassword.trim()) {
    return explicitPassword.trim();
  }
  if (typeof process.env.MOMOYU_JOIN_ADMIN_PASSWORD === 'string' && process.env.MOMOYU_JOIN_ADMIN_PASSWORD.trim()) {
    return process.env.MOMOYU_JOIN_ADMIN_PASSWORD.trim();
  }
  const filePath = process.env.MOMOYU_JOIN_ADMIN_PASSWORD_FILE?.trim();
  if (filePath && fs.existsSync(filePath)) {
    const v = fs.readFileSync(filePath, 'utf8').trim();
    if (v) return v;
  }
  return '';
}

function createCommunityService(options = {}) {
  const nowFn = typeof options.nowFn === 'function' ? options.nowFn : () => Date.now();
  const dataDir = path.resolve(
    options.dataDir ||
      process.env.MOMOYU_COMMUNITY_DATA_DIR ||
      path.join(process.cwd(), '.cache', 'community-data'),
  );
  const qrDir = path.resolve(options.qrDir || path.join(dataDir, 'qr'));
  fs.mkdirSync(qrDir, { recursive: true });

  const dbPath = path.join(dataDir, 'community.sqlite');
  const adapter = createPersistenceAdapter(dbPath, nowFn);
  const isSql = adapter.engine !== 'json-fallback';
  const salt = String(options.salt || process.env.ANALYTICS_IP_SALT || 'momoyu-community-default-salt-32bytes');
  const getAdminPassword = () => resolveAdminPasswordFromEnv(options.adminPassword);

  const sessions = new Map();
  let configCache = null;

  function ipHashOf(rawIp) {
    const clean = String(rawIp || 'unknown').trim().replace(/^::ffff:(?=\d+\.)/i, '');
    return sha256Hex(`community-ip:${salt}:${clean}`).slice(0, 24);
  }

  function getConfig() {
    if (configCache) return { ...configCache };
    if (isSql) {
      const [row] = adapter.batch([{ sql: 'SELECT * FROM community_config WHERE id = 1', mode: 'get' }]);
      configCache = row ? mapConfigRow(row) : { ...DEFAULT_CONFIG, updatedAt: formatBeijingIso(nowFn()) };
    } else {
      const state = adapter.loadState();
      configCache = { ...DEFAULT_CONFIG, ...state.config };
    }
    return { ...configCache };
  }

  function saveConfig(nextCfg) {
    if (isSql) {
      adapter.batch([
        {
          sql: `UPDATE community_config SET
            version = ?, mode = ?, group_name = ?, badge_text = ?, qr_image_url = ?,
            expires_at = ?, is_full = ?, notice = ?, keeper_wechat_id = ?,
            keeper_qr_image_url = ?, keeper_note = ?, updated_at = ?
            WHERE id = 1`,
          params: [
            nextCfg.version,
            nextCfg.mode,
            nextCfg.groupName,
            nextCfg.badgeText,
            nextCfg.qrImageUrl,
            nextCfg.expiresAt,
            nextCfg.isFull ? 1 : 0,
            nextCfg.notice,
            nextCfg.keeperWechatId,
            nextCfg.keeperQrImageUrl,
            nextCfg.keeperNote,
            nextCfg.updatedAt,
          ],
        },
      ]);
    } else {
      const state = adapter.loadState();
      state.config = nextCfg;
      adapter.saveState(state);
    }
    configCache = { ...nextCfg };
    return { ...configCache };
  }

  function readBucket(bucketKey) {
    if (isSql) {
      const [row] = adapter.batch([
        { sql: 'SELECT bucket_key, count, reset_at FROM community_rate_limits WHERE bucket_key = ?', params: [bucketKey], mode: 'get' },
      ]);
      return row ? { count: Number(row.count), resetAt: Number(row.reset_at) } : null;
    }
    const state = adapter.loadState();
    return state.rateLimits[bucketKey] || null;
  }

  function writeBucket(bucketKey, count, resetAt) {
    if (isSql) {
      adapter.batch([
        {
          sql: `INSERT INTO community_rate_limits (bucket_key, count, reset_at) VALUES (?, ?, ?)
                ON CONFLICT(bucket_key) DO UPDATE SET count = excluded.count, reset_at = excluded.reset_at`,
          params: [bucketKey, count, resetAt],
        },
      ]);
    } else {
      const state = adapter.loadState();
      state.rateLimits[bucketKey] = { count, resetAt };
      adapter.saveState(state);
    }
  }

  function deleteBucket(bucketKey) {
    if (isSql) {
      adapter.batch([{ sql: 'DELETE FROM community_rate_limits WHERE bucket_key = ?', params: [bucketKey] }]);
    } else {
      const state = adapter.loadState();
      delete state.rateLimits[bucketKey];
      adapter.saveState(state);
    }
  }

  function pruneExpiredSessions() {
    const now = nowFn();
    for (const [k, v] of sessions) {
      if (v.expiresAt <= now) sessions.delete(k);
    }
  }

  function authenticateRequest(req) {
    pruneExpiredSessions();
    const candidates = [];
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string') {
      const m = authHeader.match(/^Bearer ([a-f0-9]{64})$/i);
      if (m) candidates.push(m[1].toLowerCase());
    }
    const cookies = parseCookies(req.headers.cookie);
    if (typeof cookies[ADMIN_COOKIE_NAME] === 'string' && /^[a-f0-9]{64}$/i.test(cookies[ADMIN_COOKIE_NAME])) {
      candidates.push(cookies[ADMIN_COOKIE_NAME].toLowerCase());
    }
    const now = nowFn();
    for (const token of candidates) {
      const rec = sessions.get(sha256Hex(token));
      if (rec && rec.expiresAt > now) {
        return { ok: true, tokenHash: sha256Hex(token), expiresAt: rec.expiresAt };
      }
    }
    return { ok: false };
  }

  function login(body, rawIp) {
    const configuredPassword = getAdminPassword();
    if (!configuredPassword) {
      return {
        status: 503,
        body: { ok: false, message: '站长后台口令尚未配置，请先在服务端设置环境变量' },
      };
    }

    const now = nowFn();
    const lockKey = `login_fail:${ipHashOf(rawIp)}`;
    const bucket = readBucket(lockKey);
    if (bucket && bucket.count >= LOGIN_MAX_FAILS && bucket.resetAt > now) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      const mins = Math.max(1, Math.ceil(retryAfterSec / 60));
      return {
        status: 429,
        body: {
          ok: false,
          locked: true,
          retryAfterSec,
          message: `口令连续输错 ${LOGIN_MAX_FAILS} 次，已暂时锁定，请 ${mins} 分钟后再试`,
        },
      };
    }

    const provided = typeof body?.password === 'string' ? body.password.trim() : '';
    if (!provided || !safeEqualSecret(provided, configuredPassword)) {
      const activeFails = bucket && bucket.resetAt > now ? bucket.count : 0;
      const nextFails = activeFails + 1;
      const nextReset = now + LOGIN_LOCK_MS;
      writeBucket(lockKey, nextFails, nextReset);
      if (nextFails >= LOGIN_MAX_FAILS) {
        return {
          status: 429,
          body: {
            ok: false,
            locked: true,
            retryAfterSec: Math.ceil(LOGIN_LOCK_MS / 1000),
            message: `口令连续输错 ${LOGIN_MAX_FAILS} 次，已锁定 15 分钟`,
          },
        };
      }
      return {
        status: 401,
        body: {
          ok: false,
          remainingAttempts: LOGIN_MAX_FAILS - nextFails,
          message: `口令不正确（还可再试 ${LOGIN_MAX_FAILS - nextFails} 次）`,
        },
      };
    }

    deleteBucket(lockKey);
    const token = randomBytes(32).toString('hex');
    const expiresAt = now + SESSION_TTL_MS;
    if (sessions.size >= 200) pruneExpiredSessions();
    sessions.set(sha256Hex(token), { expiresAt });
    return {
      status: 200,
      token,
      body: {
        ok: true,
        token,
        expiresAt: formatBeijingIso(expiresAt),
      },
    };
  }

  function logout(req) {
    const auth = authenticateRequest(req);
    if (auth.ok && auth.tokenHash) {
      sessions.delete(auth.tokenHash);
    }
    return { status: 200, body: { ok: true } };
  }

  function updateConfig(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { status: 400, body: { ok: false, message: '配置格式不正确' } };
    }
    const cur = getConfig();
    const next = { ...cur };

    if (body.mode !== undefined) {
      if (typeof body.mode !== 'string' || !ALLOWED_MODES.has(body.mode)) {
        return { status: 400, body: { ok: false, message: '不支持的群码模式' } };
      }
      next.mode = body.mode;
    }

    if (body.groupName !== undefined) {
      const gn = cleanSingleLineText(body.groupName, 60);
      if (!gn) return { status: 400, body: { ok: false, message: '群名称不能为空' } };
      next.groupName = gn;
    }

    if (body.badgeText !== undefined) {
      next.badgeText = cleanSingleLineText(body.badgeText, 30);
    } else if (body.mode === 'wecom_live' && cur.mode !== 'wecom_live') {
      next.badgeText = '永久活码 · 满 200 人自动换新群';
    } else if (body.mode === 'wechat_group' && cur.mode !== 'wechat_group') {
      next.badgeText = '人工定时换新中';
    }

    if (body.expiresAt !== undefined) {
      if (body.expiresAt === null || body.expiresAt === '') {
        next.expiresAt = null;
      } else if (typeof body.expiresAt === 'string') {
        const ts = Date.parse(body.expiresAt);
        if (!Number.isFinite(ts)) {
          return { status: 400, body: { ok: false, message: '到期时间格式无效' } };
        }
        next.expiresAt = formatBeijingIso(ts);
      } else {
        return { status: 400, body: { ok: false, message: '到期时间格式无效' } };
      }
    }

    if (body.isFull !== undefined) {
      next.isFull = Boolean(body.isFull);
    }

    if (body.notice !== undefined) {
      next.notice = cleanSingleLineText(body.notice, 160);
    }

    if (body.keeperWechatId !== undefined) {
      next.keeperWechatId = cleanSingleLineText(body.keeperWechatId, 50);
    }

    if (body.keeperNote !== undefined) {
      next.keeperNote = cleanSingleLineText(body.keeperNote, 140);
    }

    if (body.qrImageUrl !== undefined) {
      const sanitized = sanitizeImageUrlField(body.qrImageUrl);
      if (sanitized === null) return { status: 400, body: { ok: false, message: '群二维码地址不合法' } };
      next.qrImageUrl = sanitized;
    }

    if (body.keeperQrImageUrl !== undefined) {
      const sanitized = sanitizeImageUrlField(body.keeperQrImageUrl);
      if (sanitized === null) return { status: 400, body: { ok: false, message: '猫管家二维码地址不合法' } };
      next.keeperQrImageUrl = sanitized;
    }

    next.version = cur.version + 1;
    next.updatedAt = formatBeijingIso(nowFn());

    const saved = saveConfig(next);
    return { status: 200, body: { ok: true, config: saved } };
  }

  function uploadQr({ slot, buffer }) {
    const cleanSlot = typeof slot === 'string' ? slot.trim() : '';
    if (!ALLOWED_QR_SLOTS.has(cleanSlot)) {
      return { status: 400, body: { ok: false, message: 'slot 必须为 group 或 keeper' } };
    }
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      return { status: 400, body: { ok: false, message: '请先选择二维码图片文件' } };
    }
    if (buffer.length > MAX_QR_BYTES) {
      return { status: 413, body: { ok: false, message: '二维码图片不能超过 2MB' } };
    }
    const magic = detectImageMagic(buffer);
    if (!magic) {
      return { status: 400, body: { ok: false, message: '仅支持 PNG、JPEG 或 WebP 格式的真实图片' } };
    }

    const cur = getConfig();
    const nextVersion = cur.version + 1;
    const randHex = randomBytes(4).toString('hex');
    const filename = `${cleanSlot}-v${nextVersion}-${randHex}.${magic.ext}`;
    const targetPath = path.resolve(qrDir, filename);
    if (!targetPath.startsWith(qrDir + path.sep)) {
      return { status: 400, body: { ok: false, message: '非法目标路径' } };
    }

    fs.mkdirSync(qrDir, { recursive: true });
    fs.writeFileSync(targetPath, buffer);

    const nowIso = formatBeijingIso(nowFn());
    if (isSql) {
      adapter.batch([
        {
          sql: 'INSERT INTO community_qr_files (filename, slot, mime, size_bytes, version, created_at) VALUES (?, ?, ?, ?, ?, ?)',
          params: [filename, cleanSlot, magic.mime, buffer.length, nextVersion, nowIso],
        },
      ]);
    } else {
      const state = adapter.loadState();
      state.qrFiles.push({ filename, slot: cleanSlot, mime: magic.mime, sizeBytes: buffer.length, version: nextVersion, createdAt: nowIso });
      adapter.saveState(state);
    }

    const urlPath = `/api/community/qr/${filename}`;
    const nextCfg = {
      ...cur,
      version: nextVersion,
      updatedAt: nowIso,
      ...(cleanSlot === 'group' ? { qrImageUrl: urlPath } : { keeperQrImageUrl: urlPath }),
    };
    const saved = saveConfig(nextCfg);
    return {
      status: 200,
      body: {
        ok: true,
        slot: cleanSlot,
        filename,
        url: urlPath,
        mime: magic.mime,
        sizeBytes: buffer.length,
        version: nextVersion,
        config: saved,
      },
    };
  }

  function resolveQrFile(rawFilename) {
    let decoded = '';
    try {
      decoded = decodeURIComponent(String(rawFilename || ''));
    } catch {
      return { ok: false, status: 400 };
    }
    if (!isSafeQrFilename(decoded)) {
      return { ok: false, status: 400 };
    }
    const full = path.resolve(qrDir, decoded);
    if (!full.startsWith(qrDir + path.sep)) {
      return { ok: false, status: 400 };
    }
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      return { ok: false, status: 404 };
    }
    const ext = path.extname(decoded).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.jpg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'application/octet-stream';
    return { ok: true, filePath: full, mime };
  }

  function submitWish(body, rawIp) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { status: 400, body: { ok: false, message: '请求格式不正确' } };
    }

    const now = nowFn();
    const dayKey = formatBeijingDayKey(now);

    // Honeypot: silently discard spam bot submissions without writing to DB
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return {
        status: 200,
        body: {
          ok: true,
          receiptCode: `W-${dayKey}-00`,
          accepted: true,
        },
      };
    }

    // Minimal dwell-time check to filter instant scripts
    if (body.elapsedMs !== undefined && body.elapsedMs !== null) {
      const elapsed = Number(body.elapsedMs);
      if (!Number.isFinite(elapsed) || elapsed < WISH_MIN_ELAPSED_MS) {
        return {
          status: 400,
          body: { ok: false, message: '小纸条写得太快啦，再停留一秒确认一下再投吧～' },
        };
      }
    }

    const category = typeof body.category === 'string' ? body.category.trim() : '';
    if (!ALLOWED_CATEGORIES.has(category)) {
      return { status: 400, body: { ok: false, message: '请选择纸条类型（许愿新帽子 / 报小毛病 / 找搭子）' } };
    }

    const content = cleanMultiLineText(body.content, 305);
    const contentLength = charLen(content);
    if (contentLength < 4 || contentLength > 300) {
      return { status: 400, body: { ok: false, message: '小纸条内容请控制在 4～300 字之间哦' } };
    }

    const contact = body.contact ? cleanSingleLineText(body.contact, 65) : '';
    if (charLen(contact) > 60) {
      return { status: 400, body: { ok: false, message: '联系方式最多 60 字哦' } };
    }

    const rawSource = typeof body.source === 'string' ? body.source.trim() : 'web_join';
    const source = ALLOWED_SOURCES.has(rawSource) ? rawSource : 'web_join';

    let clientVersion = null;
    let clientOs = null;
    if (body.clientMeta && typeof body.clientMeta === 'object' && !Array.isArray(body.clientMeta)) {
      const v = cleanSingleLineText(body.clientMeta.version, 32);
      const o = cleanSingleLineText(body.clientMeta.os, 32);
      if (v || o) {
        clientVersion = v || null;
        clientOs = o || null;
      }
    }

    // Per-IP rate limiting: max 3 per 10 minutes, max 10 per Beijing calendar day
    const ipHash = ipHashOf(rawIp);
    const tenMinKey = `wish10m:${ipHash}`;
    const dailyKey = `wishday:${dayKey}:${ipHash}`;

    const tenMinBucket = readBucket(tenMinKey);
    const tenMinCount = tenMinBucket && tenMinBucket.resetAt > now ? tenMinBucket.count : 0;
    const dailyBucket = readBucket(dailyKey);
    const dailyCount = dailyBucket && dailyBucket.resetAt > now ? dailyBucket.count : 0;

    if (tenMinCount >= WISH_10M_LIMIT || dailyCount >= WISH_DAILY_LIMIT) {
      return {
        status: 429,
        body: { ok: false, rateLimited: true, message: WISH_RATE_LIMIT_MSG },
      };
    }

    writeBucket(
      tenMinKey,
      tenMinCount + 1,
      tenMinBucket && tenMinBucket.resetAt > now ? tenMinBucket.resetAt : now + WISH_10M_WINDOW_MS,
    );
    writeBucket(
      dailyKey,
      dailyCount + 1,
      dailyBucket && dailyBucket.resetAt > now ? dailyBucket.resetAt : nextBeijingMidnightMs(now),
    );

    const nowIso = formatBeijingIso(now);
    let receiptCode = '';
    if (isSql) {
      const [countRow] = adapter.batch([
        { sql: "SELECT COUNT(*) AS cnt FROM community_wishes WHERE receipt_code LIKE ?", params: [`W-${dayKey}-%`], mode: 'get' },
      ]);
      const seq = Number(countRow?.cnt || 0) + 1;
      receiptCode = `W-${dayKey}-${String(seq).padStart(2, '0')}`;
      adapter.batch([
        {
          sql: `INSERT INTO community_wishes (
            receipt_code, category, content, contact, source, client_version, client_os,
            status, admin_note, ip_hash, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'unread', '', ?, ?, ?)`,
          params: [receiptCode, category, content, contact, source, clientVersion, clientOs, ipHash, nowIso, nowIso],
        },
      ]);
    } else {
      const state = adapter.loadState();
      const todaySeq = state.wishes.filter((w) => String(w.receiptCode || '').startsWith(`W-${dayKey}-`)).length + 1;
      receiptCode = `W-${dayKey}-${String(todaySeq).padStart(2, '0')}`;
      state.wishes.unshift({
        id: state.nextWishId++,
        receiptCode,
        category,
        content,
        contact,
        source,
        clientMeta: clientVersion || clientOs ? { version: clientVersion || '', os: clientOs || '' } : null,
        status: 'unread',
        adminNote: '',
        ipHash,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      adapter.saveState(state);
    }

    return {
      status: 201,
      body: {
        ok: true,
        receiptCode,
        category,
      },
    };
  }

  function listWishes(query = {}) {
    const category = typeof query.category === 'string' && ALLOWED_CATEGORIES.has(query.category) ? query.category : 'all';
    const status = typeof query.status === 'string' && ALLOWED_WISH_STATUSES.has(query.status) ? query.status : 'all';
    const q = cleanSingleLineText(query.q || '', 60);
    const page = Math.max(1, Math.min(1000, Number.parseInt(String(query.page || '1'), 10) || 1));
    const pageSize = Math.max(1, Math.min(100, Number.parseInt(String(query.pageSize || '20'), 10) || 20));
    const offset = (page - 1) * pageSize;

    if (isSql) {
      const clauses = [];
      const params = [];
      if (category !== 'all') {
        clauses.push('category = ?');
        params.push(category);
      }
      if (status !== 'all') {
        clauses.push('status = ?');
        params.push(status);
      }
      if (q) {
        const like = `%${q}%`;
        clauses.push('(content LIKE ? OR contact LIKE ? OR receipt_code LIKE ? OR admin_note LIKE ?)');
        params.push(like, like, like, like);
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const [totalRow, rows, countRows] = adapter.batch([
        { sql: `SELECT COUNT(*) AS cnt FROM community_wishes ${where}`, params, mode: 'get' },
        {
          sql: `SELECT * FROM community_wishes ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
          params: [...params, pageSize, offset],
          mode: 'all',
        },
        {
          sql: `SELECT
            COUNT(*) AS total_all,
            SUM(CASE WHEN status = 'unread' THEN 1 ELSE 0 END) AS unread_cnt,
            SUM(CASE WHEN category = 'hat' THEN 1 ELSE 0 END) AS hat_cnt,
            SUM(CASE WHEN category = 'bug' THEN 1 ELSE 0 END) AS bug_cnt,
            SUM(CASE WHEN category = 'buddy' THEN 1 ELSE 0 END) AS buddy_cnt
            FROM community_wishes`,
          mode: 'get',
        },
      ]);
      return {
        status: 200,
        body: {
          ok: true,
          items: rows.map(mapWishRow),
          total: Number(totalRow?.cnt || 0),
          page,
          pageSize,
          counts: {
            all: Number(countRows?.total_all || 0),
            unread: Number(countRows?.unread_cnt || 0),
            hat: Number(countRows?.hat_cnt || 0),
            bug: Number(countRows?.bug_cnt || 0),
            buddy: Number(countRows?.buddy_cnt || 0),
          },
        },
      };
    }

    const state = adapter.loadState();
    const all = state.wishes || [];
    const ql = q.toLowerCase();
    const filtered = all.filter((w) => {
      if (category !== 'all' && w.category !== category) return false;
      if (status !== 'all' && w.status !== status) return false;
      if (ql) {
        const hay = `${w.content} ${w.contact} ${w.receiptCode} ${w.adminNote}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
    const paged = filtered.slice(offset, offset + pageSize).map(({ ipHash: _ignored, ...rest }) => rest);
    return {
      status: 200,
      body: {
        ok: true,
        items: paged,
        total: filtered.length,
        page,
        pageSize,
        counts: {
          all: all.length,
          unread: all.filter((w) => w.status === 'unread').length,
          hat: all.filter((w) => w.category === 'hat').length,
          bug: all.filter((w) => w.category === 'bug').length,
          buddy: all.filter((w) => w.category === 'buddy').length,
        },
      },
    };
  }

  function updateWish(idRaw, body) {
    const id = Number.parseInt(String(idRaw || ''), 10);
    if (!Number.isInteger(id) || id <= 0) {
      return { status: 400, body: { ok: false, message: '无效的许愿编号' } };
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { status: 400, body: { ok: false, message: '请求格式不正确' } };
    }

    const hasStatus = body.status !== undefined;
    const hasNote = body.adminNote !== undefined;
    if (!hasStatus && !hasNote) {
      return { status: 400, body: { ok: false, message: '缺少要更新的字段' } };
    }

    let nextStatus = null;
    if (hasStatus) {
      if (typeof body.status !== 'string' || !ALLOWED_WISH_STATUSES.has(body.status)) {
        return { status: 400, body: { ok: false, message: '状态值仅支持 unread / read / planned / done' } };
      }
      nextStatus = body.status;
    }

    let nextNote = null;
    if (hasNote) {
      nextNote = cleanMultiLineText(String(body.adminNote ?? ''), 200);
    }

    const nowIso = formatBeijingIso(nowFn());

    if (isSql) {
      const [existing] = adapter.batch([{ sql: 'SELECT * FROM community_wishes WHERE id = ?', params: [id], mode: 'get' }]);
      if (!existing) return { status: 404, body: { ok: false, message: '未找到该条许愿纸条' } };
      const finalStatus = nextStatus ?? existing.status;
      const finalNote = nextNote ?? existing.admin_note;
      adapter.batch([
        {
          sql: 'UPDATE community_wishes SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?',
          params: [finalStatus, finalNote, nowIso, id],
        },
      ]);
      const [updated] = adapter.batch([{ sql: 'SELECT * FROM community_wishes WHERE id = ?', params: [id], mode: 'get' }]);
      return { status: 200, body: { ok: true, item: mapWishRow(updated) } };
    }

    const state = adapter.loadState();
    const target = state.wishes.find((w) => w.id === id);
    if (!target) return { status: 404, body: { ok: false, message: '未找到该条许愿纸条' } };
    if (nextStatus !== null) target.status = nextStatus;
    if (nextNote !== null) target.adminNote = nextNote;
    target.updatedAt = nowIso;
    adapter.saveState(state);
    const { ipHash: _ignored, ...safeItem } = target;
    return { status: 200, body: { ok: true, item: safeItem } };
  }

  function buildSetCookieHeader(token, isHttps) {
    const parts = [
      `${ADMIN_COOKIE_NAME}=${token}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    ];
    if (isHttps) parts.push('Secure');
    return parts.join('; ');
  }

  function buildClearCookieHeader(isHttps) {
    const parts = [
      `${ADMIN_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      'Max-Age=0',
    ];
    if (isHttps) parts.push('Secure');
    return parts.join('; ');
  }

  return {
    engine: adapter.engine,
    dataDir,
    qrDir,
    dbPath,
    getConfig,
    updateConfig,
    uploadQr,
    resolveQrFile,
    submitWish,
    listWishes,
    updateWish,
    login,
    logout,
    authenticateRequest,
    buildSetCookieHeader,
    buildClearCookieHeader,
    close() {
      adapter.close();
    },
  };
}

module.exports = {
  createCommunityService,
  detectImageMagic,
  isSafeQrFilename,
  parseMultipartFormData,
  escapeHtml,
  DEFAULT_CONFIG,
  WISH_RATE_LIMIT_MSG,
  ADMIN_COOKIE_NAME,
};
