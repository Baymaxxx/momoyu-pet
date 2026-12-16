'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHmac, createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const MAX_GROUP_MEMBERS = 20;
const MAX_GROUPS_PER_USER = 10;
const MAX_MESSAGES_PER_GROUP = 300;
const MAX_GROUP_NAME_LEN = 24;
const MAX_MESSAGE_BODY_LEN = 200;
const MAX_MEMBER_NAME_LEN = 24;
const INVITE_CODE_LEN = 6;
const INVITE_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // Excludes 0, O, 1, I
const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const ONLINE_WINDOW_MS = 45 * 1000;
const MAX_EVENTS_PER_PET = 80;

const JOIN_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const JOIN_RATE_LIMIT_IP_MAX = 8;
const JOIN_RATE_LIMIT_UID_MAX = 8;

const ALLOWED_STICKER_IDS = new Set([
  '01', '02', '03', '04', '05', '06', '07', '08',
  '09', '10', '11', '12', '13', '14', '15', '16',
  '17', '18', '19', '20', '21', '22', '23', '24',
]);

const SIGNAL_CATALOG = Object.freeze({
  take_break: {
    key: 'take_break',
    label: '喊大家歇会',
    format: (name) => `${name} 喊大家伸个懒腰，摸鱼歇五分钟`,
  },
  scatter_fish: {
    key: 'scatter_fish',
    label: '撒一把小鱼干',
    format: (name) => `${name} 往工位撒了一把香喷喷的小鱼干`,
  },
  highfive_cheer: {
    key: 'highfive_cheer',
    label: '碰爪加油',
    format: (name) => `${name} 发起全群碰爪，今天也顺顺利利`,
  },
});

const ALLOWED_BREEDS = new Set([
  'ragdoll',
  'calico',
  'black',
  'orange-tabby',
  'tuxedo',
  'siamese',
  'golden-chinchilla',
  'sakura-mochi',
  'momoyu-custom-cat-2d',
]);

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

function charLen(str) {
  return Array.from(String(str || '')).length;
}

function cleanSingleLineText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(cleaned).slice(0, maxLen).join('');
}

function cleanMessageText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  const normalized = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  return Array.from(normalized).slice(0, maxLen).join('');
}

function sanitizePetId(raw) {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().slice(0, 64);
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(clean)) return '';
  return clean;
}

function sanitizeBreed(raw) {
  if (typeof raw !== 'string') return 'ragdoll';
  const clean = raw.trim().toLowerCase();
  if (ALLOWED_BREEDS.has(clean)) return clean;
  if (/^(momoyu-custom-cat|plaza-)[a-z0-9_-]{1,48}$/.test(clean)) return clean;
  return 'ragdoll';
}

function sanitizeAccessories(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const key of ['headTop', 'face', 'neck', 'deskProp']) {
    const val = raw[key];
    if (typeof val === 'string') {
      const clean = val.trim().slice(0, 48);
      if (/^[a-zA-Z0-9_-]{1,48}$/.test(clean)) {
        out[key] = clean;
      }
    }
  }
  if (raw.headset === true) {
    out.headset = true;
  }
  return out;
}

function sanitizeSkin(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  const allowedStrFields = [
    'id', 'name', 'furColor', 'furShade', 'earInnerColor',
    'eyeColorTop', 'eyeColorBottom', 'rightEyeColorTop', 'rightEyeColorBottom',
    'noseColor', 'pawPadColor', 'faceShape', 'pattern',
  ];
  let count = 0;
  for (const key of allowedStrFields) {
    const val = raw[key];
    if (typeof val === 'string') {
      const clean = val.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48);
      if (clean) {
        out[key] = clean;
        count += 1;
      }
    }
  }
  if (count === 0) return null;
  const json = JSON.stringify(out);
  if (Buffer.byteLength(json, 'utf8') > 1024) return null;
  return out;
}

function parseJsonSafe(raw, fallback) {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function generateInviteCode() {
  const bytes = randomBytes(INVITE_CODE_LEN * 2);
  let out = '';
  for (let i = 0; i < bytes.length && out.length < INVITE_CODE_LEN; i++) {
    // 32 divides 256 evenly -> uniform unbiased index
    out += INVITE_CODE_ALPHABET[bytes[i] & 31];
  }
  return out;
}

function resolveDefaultDataDir() {
  if (process.env.MOMOYU_GROUP_DATA_DIR?.trim()) {
    return process.env.MOMOYU_GROUP_DATA_DIR.trim();
  }
  try {
    if (fs.existsSync('/data') && fs.statSync('/data').isDirectory()) {
      fs.accessSync('/data', fs.constants.W_OK);
      return '/data/momoyu-group-chat';
    }
  } catch {}
  return path.join(os.homedir(), '.momoyu-gateway-data', 'group-chat');
}

function loadOrCreateAuthSecret({ authSecret, secretPath, dataDir }) {
  const fromArg = typeof authSecret === 'string' ? authSecret.trim() : '';
  if (fromArg.length >= 16) return fromArg;

  const fromEnv = typeof process.env.MOMOYU_GROUP_AUTH_SECRET === 'string'
    ? process.env.MOMOYU_GROUP_AUTH_SECRET.trim()
    : '';
  if (fromEnv.length >= 16) return fromEnv;

  let resolvedPath = typeof secretPath === 'string' && secretPath.trim()
    ? secretPath.trim()
    : (process.env.MOMOYU_GROUP_SECRET_PATH?.trim() || '');
  if (!resolvedPath) {
    try {
      if (fs.existsSync('/data') && fs.statSync('/data').isDirectory()) {
        fs.accessSync('/data', fs.constants.W_OK);
        resolvedPath = '/data/group-auth-secret';
      }
    } catch {}
  }
  if (!resolvedPath) {
    resolvedPath = path.join(dataDir, 'group-auth-secret');
  }

  try {
    const existing = fs.readFileSync(resolvedPath, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {}

  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  const generated = randomBytes(32).toString('hex');
  fs.writeFileSync(resolvedPath, generated + '\n', { mode: 0o600 });
  try {
    fs.chmodSync(resolvedPath, 0o600);
  } catch {}
  return generated;
}

function createSqliteAdapter(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  // 1) Native node:sqlite (Node 22.5+, production Shanghai node)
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
            return {
              changes: Number(info.changes || 0),
              lastInsertRowid: Number(info.lastInsertRowid || 0),
            };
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
    initSchema(adapter);
    return adapter;
  } catch {}

  // 2) System python3 built-in sqlite3 (Node 20 local/CI dev parity with real SQLite file)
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
    initSchema(adapter);
    return adapter;
  } catch (err) {
    throw new Error(`No SQLite runtime available (node:sqlite / python3 sqlite3): ${err && err.message}`);
  }
}

function initSchema(adapter) {
  adapter.batch([
    {
      sql: `CREATE TABLE IF NOT EXISTS groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        owner_pet_id TEXT NOT NULL,
        latest_seq INTEGER NOT NULL DEFAULT 0,
        last_message_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS group_members (
        group_id TEXT NOT NULL,
        pet_id TEXT NOT NULL,
        uid TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL DEFAULT '小猫',
        breed TEXT NOT NULL DEFAULT 'ragdoll',
        skin_json TEXT NOT NULL DEFAULT '',
        accessories_json TEXT NOT NULL DEFAULT '{}',
        role TEXT NOT NULL DEFAULT 'member',
        muted INTEGER NOT NULL DEFAULT 0,
        last_read_seq INTEGER NOT NULL DEFAULT 0,
        joined_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        PRIMARY KEY (group_id, pet_id),
        FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
      )`,
    },
    {
      sql: `CREATE INDEX IF NOT EXISTS idx_group_members_pet ON group_members(pet_id)`,
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS group_messages (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        sender_pet_id TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        sender_breed TEXT NOT NULL DEFAULT 'ragdoll',
        sender_skin_json TEXT NOT NULL DEFAULT '',
        sender_accessories_json TEXT NOT NULL DEFAULT '{}',
        kind TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        sticker_id TEXT NOT NULL DEFAULT '',
        signal_key TEXT NOT NULL DEFAULT '',
        mentions_json TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        UNIQUE (group_id, seq),
        FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
      )`,
    },
    {
      sql: `CREATE INDEX IF NOT EXISTS idx_group_messages_group_seq ON group_messages(group_id, seq DESC)`,
    },
    {
      sql: `CREATE TABLE IF NOT EXISTS group_invites (
        code TEXT PRIMARY KEY,
        group_id TEXT NOT NULL,
        created_by_pet_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
      )`,
    },
    {
      sql: `CREATE INDEX IF NOT EXISTS idx_group_invites_group ON group_invites(group_id)`,
    },
  ]);
}

function createGroupChatService(opts = {}) {
  const nowFn = typeof opts.nowFn === 'function' ? opts.nowFn : () => Date.now();
  const tokenTtlMs = Math.max(5_000, Number(opts.tokenTtlMs) || DEFAULT_TOKEN_TTL_MS);
  const explicitDbPath =
    (typeof opts.dbPath === 'string' && opts.dbPath.trim()) ||
    (process.env.MOMOYU_GROUP_DB_PATH && process.env.MOMOYU_GROUP_DB_PATH.trim()) ||
    '';
  const dataDir =
    (typeof opts.dataDir === 'string' && opts.dataDir.trim()) ||
    (explicitDbPath ? path.dirname(explicitDbPath) : resolveDefaultDataDir());
  const dbPath = explicitDbPath || path.join(dataDir, 'group-chat.sqlite');

  const authSecret = loadOrCreateAuthSecret({
    authSecret: opts.authSecret,
    secretPath: opts.secretPath,
    dataDir,
  });

  const adapter = createSqliteAdapter(dbPath);

  // Realtime long-polling waiters & bounded per-pet event ring buffer
  const groupWaiters = new Map(); // petId -> Set<() => void>
  const petEvents = new Map(); // petId -> Array<event>
  let eventCursor = 0;

  // Join-by-code brute-force rate limiter buckets (in-memory, supports fake nowFn in tests)
  const joinRateBuckets = new Map(); // key -> { count, resetAt }

  function checkJoinRateLimit(key, limit) {
    const now = nowFn();
    const cur = joinRateBuckets.get(key);
    if (cur && cur.resetAt > now) {
      cur.count += 1;
      return cur.count <= limit;
    }
    if (joinRateBuckets.size > 10_000) {
      for (const [k, v] of joinRateBuckets) {
        if (v.resetAt <= now) joinRateBuckets.delete(k);
      }
      if (joinRateBuckets.size > 10_000) joinRateBuckets.clear();
    }
    joinRateBuckets.set(key, { count: 1, resetAt: now + JOIN_RATE_LIMIT_WINDOW_MS });
    return true;
  }

  function pushEventsForPets(petIds, eventPayload) {
    if (!Array.isArray(petIds) || petIds.length === 0) return;
    const unique = new Set(petIds.filter(Boolean));
    if (unique.size === 0) return;
    eventCursor += 1;
    const event = {
      cursor: eventCursor,
      at: nowFn(),
      ...eventPayload,
    };
    for (const pid of unique) {
      let queue = petEvents.get(pid);
      if (!queue) {
        queue = [];
        petEvents.set(pid, queue);
      }
      queue.push(event);
      if (queue.length > MAX_EVENTS_PER_PET) {
        queue.splice(0, queue.length - MAX_EVENTS_PER_PET);
      }
      const set = groupWaiters.get(pid);
      if (set && set.size > 0) {
        groupWaiters.delete(pid);
        for (const wake of set) {
          try { wake(); } catch {}
        }
      }
    }
  }

  function getEventsAfter(petId, afterCursor) {
    const queue = petEvents.get(petId);
    if (!queue || queue.length === 0) return [];
    const cur = Number.isFinite(afterCursor) ? afterCursor : 0;
    return queue.filter((ev) => ev.cursor > cur);
  }

  function isPetOnline(petId, lastSeenAt) {
    const activeSet = groupWaiters.get(petId);
    if (activeSet && activeSet.size > 0) return true;
    const now = nowFn();
    return Number(lastSeenAt || 0) > 0 && now - Number(lastSeenAt) <= ONLINE_WINDOW_MS;
  }

  function serializeMemberRow(row) {
    const skin = parseJsonSafe(row.skin_json, null);
    const accessories = parseJsonSafe(row.accessories_json, {});
    return {
      petId: row.pet_id,
      name: row.name || '小猫',
      breed: row.breed || 'ragdoll',
      skin: skin && typeof skin === 'object' ? skin : null,
      accessories: accessories && typeof accessories === 'object' ? accessories : {},
      role: row.role === 'owner' ? 'owner' : 'member',
      online: isPetOnline(row.pet_id, row.last_seen_at),
      joinedAt: Number(row.joined_at || 0),
    };
  }

  function serializeMessageRow(row, callerPetId) {
    const mentions = parseJsonSafe(row.mentions_json, []);
    const skin = parseJsonSafe(row.sender_skin_json, null);
    const accessories = parseJsonSafe(row.sender_accessories_json, {});
    return {
      id: row.id,
      groupId: row.group_id,
      seq: Number(row.seq || 0),
      senderPetId: row.sender_pet_id,
      senderName: row.sender_name || '小猫',
      senderBreed: row.sender_breed || 'ragdoll',
      senderSkin: skin && typeof skin === 'object' ? skin : null,
      senderAccessories: accessories && typeof accessories === 'object' ? accessories : {},
      mine: Boolean(callerPetId && row.sender_pet_id === callerPetId),
      kind: row.kind,
      body: row.body || '',
      stickerId: row.sticker_id || null,
      signalKey: row.signal_key || null,
      mentions: Array.isArray(mentions) ? mentions : [],
      createdAt: Number(row.created_at || 0),
    };
  }

  function issueAuthToken({ uid, petId, name, breed, skin, accessories }) {
    const cleanUid = typeof uid === 'string' ? uid.trim() : '';
    const cleanPetId = sanitizePetId(petId);
    if (!cleanUid || !cleanPetId) {
      throw new Error('Cannot issue groupAuth token without valid uid and petId');
    }
    const now = nowFn();
    const exp = now + tokenTtlMs;
    const payloadObj = { uid: cleanUid, petId: cleanPetId, iat: now, exp };
    const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
    const signingInput = `v1.${payloadB64}`;
    const sigB64 = createHmac('sha256', authSecret).update(signingInput).digest('base64url');
    const token = `${signingInput}.${sigB64}`;

    // Best-effort profile sync for existing group memberships
    if (name || breed || skin || accessories) {
      try {
        syncMemberProfile(cleanPetId, cleanUid, { name, breed, skin, accessories });
      } catch {}
    }

    return {
      token,
      expiresAt: exp,
      petId: cleanPetId,
    };
  }

  function verifyAuthToken(token) {
    if (typeof token !== 'string' || !token) {
      return { ok: false, reason: 'missing' };
    }
    const parts = token.trim().split('.');
    if (parts.length !== 3 || parts[0] !== 'v1') {
      return { ok: false, reason: 'malformed' };
    }
    const [, payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64 || payloadB64.length > 2048 || sigB64.length > 128) {
      return { ok: false, reason: 'malformed' };
    }
    const expectedSig = createHmac('sha256', authSecret).update(`v1.${payloadB64}`).digest();
    let actualSig;
    try {
      actualSig = Buffer.from(sigB64, 'base64url');
    } catch {
      return { ok: false, reason: 'malformed' };
    }
    if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
      return { ok: false, reason: 'invalid_signature' };
    }
    let payload;
    try {
      payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    } catch {
      return { ok: false, reason: 'invalid_payload' };
    }
    const uid = typeof payload?.uid === 'string' ? payload.uid.trim() : '';
    const petId = sanitizePetId(payload?.petId);
    const exp = Number(payload?.exp);
    if (!uid || !petId || !Number.isFinite(exp)) {
      return { ok: false, reason: 'invalid_payload' };
    }
    if (exp <= nowFn()) {
      return { ok: false, reason: 'expired' };
    }
    return { ok: true, uid, petId, exp };
  }

  function authenticateRequest(req) {
    const authHeader = typeof req?.headers?.authorization === 'string' ? req.headers.authorization : '';
    const m = authHeader.match(/^Bearer\s+([^\s]+)$/i);
    if (!m) {
      return { ok: false, status: 401, message: '缺少登录凭据，请刷新后重试' };
    }
    const verified = verifyAuthToken(m[1]);
    if (!verified.ok) {
      return {
        ok: false,
        status: 401,
        code: verified.reason === 'expired' ? 'token_expired' : 'invalid_token',
        message: verified.reason === 'expired' ? '群聊凭据已过期，正在自动续期' : '群聊凭据无效',
      };
    }
    return { ok: true, uid: verified.uid, petId: verified.petId, exp: verified.exp };
  }

  function syncMemberProfile(petId, uid, rawProfile) {
    const now = nowFn();
    const sets = ['last_seen_at = ?'];
    const params = [now];
    if (uid) {
      sets.push('uid = ?');
      params.push(uid);
    }
    if (rawProfile && typeof rawProfile === 'object') {
      const cleanName = cleanSingleLineText(rawProfile.name, MAX_MEMBER_NAME_LEN);
      if (cleanName) {
        sets.push('name = ?');
        params.push(cleanName);
      }
      if (typeof rawProfile.breed === 'string' && rawProfile.breed.trim()) {
        sets.push('breed = ?');
        params.push(sanitizeBreed(rawProfile.breed));
      }
      if (rawProfile.skin !== undefined) {
        const cleanSkin = sanitizeSkin(rawProfile.skin);
        sets.push('skin_json = ?');
        params.push(cleanSkin ? JSON.stringify(cleanSkin) : '');
      }
      if (rawProfile.accessories !== undefined) {
        const cleanAcc = sanitizeAccessories(rawProfile.accessories);
        sets.push('accessories_json = ?');
        params.push(JSON.stringify(cleanAcc));
      }
    }
    params.push(petId);
    adapter.batch([
      {
        sql: `UPDATE group_members SET ${sets.join(', ')} WHERE pet_id = ?`,
        params,
      },
    ]);
  }

  function insertMessageAndPrune({
    groupId,
    senderPetId,
    senderName,
    senderBreed,
    senderSkinJson = '',
    senderAccessoriesJson = '{}',
    kind,
    body = '',
    stickerId = '',
    signalKey = '',
    mentions = [],
  }) {
    const now = nowFn();
    const [groupRow] = adapter.batch([
      { sql: `SELECT latest_seq FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
    ]);
    if (!groupRow) return null;
    const nextSeq = Number(groupRow.latest_seq || 0) + 1;
    const msgId = `gm_${now.toString(36)}_${randomBytes(5).toString('hex')}`;
    const mentionsJson = JSON.stringify(Array.isArray(mentions) ? mentions : []);
    const pruneBeforeSeq = nextSeq - MAX_MESSAGES_PER_GROUP;

    const ops = [
      {
        sql: `INSERT INTO group_messages (
          id, group_id, seq, sender_pet_id, sender_name, sender_breed,
          sender_skin_json, sender_accessories_json, kind, body,
          sticker_id, signal_key, mentions_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          msgId,
          groupId,
          nextSeq,
          senderPetId,
          senderName,
          senderBreed,
          senderSkinJson,
          senderAccessoriesJson,
          kind,
          body,
          stickerId,
          signalKey,
          mentionsJson,
          now,
        ],
      },
      {
        sql: `UPDATE groups SET latest_seq = ?, last_message_at = ?, updated_at = ? WHERE id = ?`,
        params: [nextSeq, now, now, groupId],
      },
    ];
    if (pruneBeforeSeq > 0) {
      ops.push({
        sql: `DELETE FROM group_messages WHERE group_id = ? AND seq <= ?`,
        params: [groupId, pruneBeforeSeq],
      });
    }
    adapter.batch(ops);
    return {
      id: msgId,
      group_id: groupId,
      seq: nextSeq,
      sender_pet_id: senderPetId,
      sender_name: senderName,
      sender_breed: senderBreed,
      sender_skin_json: senderSkinJson,
      sender_accessories_json: senderAccessoriesJson,
      kind,
      body,
      sticker_id: stickerId,
      signal_key: signalKey,
      mentions_json: mentionsJson,
      created_at: now,
    };
  }

  function getGroupMemberRows(groupId) {
    const [rows] = adapter.batch([
      {
        sql: `SELECT * FROM group_members
              WHERE group_id = ?
              ORDER BY CASE WHEN role = 'owner' THEN 0 ELSE 1 END ASC, joined_at ASC, pet_id ASC`,
        params: [groupId],
        mode: 'all',
      },
    ]);
    return rows || [];
  }

  function getActiveInvite(groupId) {
    const now = nowFn();
    const [row] = adapter.batch([
      {
        sql: `SELECT code, created_at, expires_at FROM group_invites
              WHERE group_id = ? AND revoked = 0 AND expires_at > ?
              ORDER BY created_at DESC LIMIT 1`,
        params: [groupId, now],
        mode: 'get',
      },
    ]);
    if (!row) return null;
    return {
      code: row.code,
      createdAt: Number(row.created_at),
      expiresAt: Number(row.expires_at),
    };
  }

  function countUserGroups(petId) {
    const [row] = adapter.batch([
      {
        sql: `SELECT COUNT(*) AS cnt FROM group_members WHERE pet_id = ?`,
        params: [petId],
        mode: 'get',
      },
    ]);
    return Number(row?.cnt || 0);
  }

  function listGroups(auth, profilePatch) {
    syncMemberProfile(auth.petId, auth.uid, profilePatch);
    const [rows] = adapter.batch([
      {
        sql: `SELECT g.id, g.name, g.owner_pet_id, g.latest_seq, g.last_message_at, g.created_at, g.updated_at,
                     m.role AS my_role, m.muted AS my_muted, m.last_read_seq AS my_last_read_seq
              FROM group_members m
              JOIN groups g ON g.id = m.group_id
              WHERE m.pet_id = ?
              ORDER BY g.last_message_at DESC, g.created_at DESC`,
        params: [auth.petId],
        mode: 'all',
      },
    ]);

    const groups = (rows || []).map((g) => {
      const members = getGroupMemberRows(g.id);
      const [lastMsgRow, unreadRows] = adapter.batch([
        {
          sql: `SELECT * FROM group_messages WHERE group_id = ? ORDER BY seq DESC LIMIT 1`,
          params: [g.id],
          mode: 'get',
        },
        {
          sql: `SELECT seq, sender_pet_id, kind, mentions_json FROM group_messages
                WHERE group_id = ? AND seq > ? AND sender_pet_id != ? AND kind != 'system'`,
          params: [g.id, Number(g.my_last_read_seq || 0), auth.petId],
          mode: 'all',
        },
      ]);

      let hasUnreadMention = false;
      for (const u of unreadRows || []) {
        const mentions = parseJsonSafe(u.mentions_json, []);
        if (Array.isArray(mentions) && mentions.includes(auth.petId)) {
          hasUnreadMention = true;
          break;
        }
      }

      return {
        id: g.id,
        name: g.name,
        ownerPetId: g.owner_pet_id,
        myRole: g.my_role === 'owner' ? 'owner' : 'member',
        muted: Number(g.my_muted || 0) === 1,
        memberCount: members.length,
        latestSeq: Number(g.latest_seq || 0),
        lastReadSeq: Number(g.my_last_read_seq || 0),
        unreadCount: (unreadRows || []).length,
        hasUnreadMention,
        previewMembers: members.slice(0, 6).map(serializeMemberRow),
        lastMessage: lastMsgRow ? serializeMessageRow(lastMsgRow, auth.petId) : null,
        lastMessageAt: Number(g.last_message_at || g.created_at || 0),
        createdAt: Number(g.created_at || 0),
        updatedAt: Number(g.updated_at || 0),
      };
    });

    return {
      status: 200,
      body: {
        ok: true,
        groups,
        cursor: eventCursor,
      },
    };
  }

  function createGroup(auth, body) {
    const rawName = cleanSingleLineText(body?.name, MAX_GROUP_NAME_LEN);
    const groupName = rawName || '工位摸鱼小分队';
    if (charLen(groupName) < 1 || charLen(groupName) > MAX_GROUP_NAME_LEN) {
      return { status: 400, body: { ok: false, message: '群名需要 1～24 个字哦' } };
    }

    if (countUserGroups(auth.petId) >= MAX_GROUPS_PER_USER) {
      return {
        status: 400,
        body: { ok: false, code: 'max_groups_reached', message: `最多只能加入 ${MAX_GROUPS_PER_USER} 个小群啦` },
      };
    }

    const myProfile = body?.profile && typeof body.profile === 'object' ? body.profile : {};
    const myName = cleanSingleLineText(myProfile.name, MAX_MEMBER_NAME_LEN) || '小猫';
    const myBreed = sanitizeBreed(myProfile.breed);
    const mySkin = sanitizeSkin(myProfile.skin);
    const myAcc = sanitizeAccessories(myProfile.accessories);

    const candidateMap = new Map();
    if (Array.isArray(body?.members)) {
      for (const item of body.members) {
        if (!item || typeof item !== 'object') continue;
        const pid = sanitizePetId(item.petId || item.id);
        if (!pid || pid === auth.petId || candidateMap.has(pid)) continue;
        candidateMap.set(pid, {
          petId: pid,
          name: cleanSingleLineText(item.name, MAX_MEMBER_NAME_LEN) || '工位搭子',
          breed: sanitizeBreed(item.breed),
          skin: sanitizeSkin(item.skin),
          accessories: sanitizeAccessories(item.accessories),
        });
      }
    }
    if (Array.isArray(body?.memberPetIds)) {
      for (const rawId of body.memberPetIds) {
        const pid = sanitizePetId(rawId);
        if (!pid || pid === auth.petId || candidateMap.has(pid)) continue;
        candidateMap.set(pid, {
          petId: pid,
          name: '工位搭子',
          breed: 'ragdoll',
          skin: null,
          accessories: {},
        });
      }
    }

    const extraMembers = Array.from(candidateMap.values());
    if (extraMembers.length + 1 > MAX_GROUP_MEMBERS) {
      return {
        status: 400,
        body: { ok: false, code: 'group_full', message: `每个小群最多容纳 ${MAX_GROUP_MEMBERS} 只猫哦` },
      };
    }

    // Check invited members' group limit (ignore any member who already hit 10 groups or reject if explicitly requested)
    for (const m of extraMembers) {
      if (countUserGroups(m.petId) >= MAX_GROUPS_PER_USER) {
        return {
          status: 400,
          body: { ok: false, code: 'member_max_groups', message: `「${m.name}」已经加入 ${MAX_GROUPS_PER_USER} 个小群啦` },
        };
      }
    }

    const now = nowFn();
    const groupId = `grp_${now.toString(36)}_${randomBytes(5).toString('hex')}`;
    const ops = [
      {
        sql: `INSERT INTO groups (id, name, owner_pet_id, latest_seq, last_message_at, created_at, updated_at)
              VALUES (?, ?, ?, 0, ?, ?, ?)`,
        params: [groupId, groupName, auth.petId, now, now, now],
      },
      {
        sql: `INSERT INTO group_members (
                group_id, pet_id, uid, name, breed, skin_json, accessories_json,
                role, muted, last_read_seq, joined_at, last_seen_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, 'owner', 0, 0, ?, ?)`,
        params: [
          groupId,
          auth.petId,
          auth.uid,
          myName,
          myBreed,
          mySkin ? JSON.stringify(mySkin) : '',
          JSON.stringify(myAcc),
          now,
          now,
        ],
      },
    ];

    extraMembers.forEach((m) => {
      ops.push({
        sql: `INSERT INTO group_members (
                group_id, pet_id, uid, name, breed, skin_json, accessories_json,
                role, muted, last_read_seq, joined_at, last_seen_at
              ) VALUES (?, ?, '', ?, ?, ?, ?, 'member', 0, 0, ?, 0)`,
        params: [
          groupId,
          m.petId,
          m.name,
          m.breed,
          m.skin ? JSON.stringify(m.skin) : '',
          JSON.stringify(m.accessories),
          now,
        ],
      });
    });

    adapter.batch(ops);

    const welcomeMsg = insertMessageAndPrune({
      groupId,
      senderPetId: auth.petId,
      senderName: myName,
      senderBreed: myBreed,
      kind: 'system',
      body:
        extraMembers.length > 0
          ? `「${groupName}」已建好，${extraMembers.length + 1} 只小猫入座`
          : `「${groupName}」已建好`,
    });

    if (welcomeMsg) {
      adapter.batch([
        {
          sql: `UPDATE group_members SET last_read_seq = ? WHERE group_id = ? AND pet_id = ?`,
          params: [welcomeMsg.seq, groupId, auth.petId],
        },
      ]);
    }

    const allPetIds = [auth.petId, ...extraMembers.map((m) => m.petId)];
    pushEventsForPets(allPetIds, {
      type: 'group_created',
      groupId,
      seq: welcomeMsg?.seq || 0,
    });

    const detail = getGroupDetail(auth, groupId);
    return {
      status: 201,
      body: {
        ok: true,
        group: detail.body.group,
        members: detail.body.members,
        invite: detail.body.invite,
      },
    };
  }

  function getGroupDetail(auth, groupId, profilePatch) {
    syncMemberProfile(auth.petId, auth.uid, profilePatch);
    const [groupRow, myRow] = adapter.batch([
      { sql: `SELECT * FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
      {
        sql: `SELECT * FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, auth.petId],
        mode: 'get',
      },
    ]);
    if (!groupRow || !myRow) {
      return { status: 404, body: { ok: false, message: '这个猫群不存在或你已离开' } };
    }
    const members = getGroupMemberRows(groupId).map(serializeMemberRow);
    const invite = getActiveInvite(groupId);
    return {
      status: 200,
      body: {
        ok: true,
        group: {
          id: groupRow.id,
          name: groupRow.name,
          ownerPetId: groupRow.owner_pet_id,
          myRole: myRow.role === 'owner' ? 'owner' : 'member',
          muted: Number(myRow.muted || 0) === 1,
          memberCount: members.length,
          latestSeq: Number(groupRow.latest_seq || 0),
          lastReadSeq: Number(myRow.last_read_seq || 0),
          lastMessageAt: Number(groupRow.last_message_at || groupRow.created_at || 0),
          createdAt: Number(groupRow.created_at || 0),
          updatedAt: Number(groupRow.updated_at || 0),
        },
        members,
        invite,
      },
    };
  }

  function addMembers(auth, groupId, body) {
    syncMemberProfile(auth.petId, auth.uid, body?.profile);
    const [groupRow, myRow] = adapter.batch([
      { sql: `SELECT * FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
      {
        sql: `SELECT * FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, auth.petId],
        mode: 'get',
      },
    ]);
    if (!groupRow || !myRow) {
      return { status: 403, body: { ok: false, message: '只有群内成员可以拉搭子进群' } };
    }

    const existingRows = getGroupMemberRows(groupId);
    const existingSet = new Set(existingRows.map((r) => r.pet_id));

    const toAdd = [];
    const seen = new Set();
    if (Array.isArray(body?.members)) {
      for (const item of body.members) {
        if (!item || typeof item !== 'object') continue;
        const pid = sanitizePetId(item.petId || item.id);
        if (!pid || existingSet.has(pid) || seen.has(pid)) continue;
        seen.add(pid);
        toAdd.push({
          petId: pid,
          name: cleanSingleLineText(item.name, MAX_MEMBER_NAME_LEN) || '工位搭子',
          breed: sanitizeBreed(item.breed),
          skin: sanitizeSkin(item.skin),
          accessories: sanitizeAccessories(item.accessories),
        });
      }
    }
    if (Array.isArray(body?.memberPetIds)) {
      for (const rawId of body.memberPetIds) {
        const pid = sanitizePetId(rawId);
        if (!pid || existingSet.has(pid) || seen.has(pid)) continue;
        seen.add(pid);
        toAdd.push({
          petId: pid,
          name: '工位搭子',
          breed: 'ragdoll',
          skin: null,
          accessories: {},
        });
      }
    }

    if (toAdd.length === 0) {
      const detail = getGroupDetail(auth, groupId);
      return {
        status: 200,
        body: { ok: true, added: [], group: detail.body.group, members: detail.body.members },
      };
    }

    if (existingRows.length + toAdd.length > MAX_GROUP_MEMBERS) {
      return {
        status: 400,
        body: { ok: false, code: 'group_full', message: `这个小群已经满 ${MAX_GROUP_MEMBERS} 只猫啦` },
      };
    }

    for (const m of toAdd) {
      if (countUserGroups(m.petId) >= MAX_GROUPS_PER_USER) {
        return {
          status: 400,
          body: { ok: false, code: 'member_max_groups', message: `「${m.name}」已经加入 ${MAX_GROUPS_PER_USER} 个小群啦` },
        };
      }
    }

    const now = nowFn();
    const ops = toAdd.map((m) => ({
      sql: `INSERT INTO group_members (
              group_id, pet_id, uid, name, breed, skin_json, accessories_json,
              role, muted, last_read_seq, joined_at, last_seen_at
            ) VALUES (?, ?, '', ?, ?, ?, ?, 'member', 0, ?, ?, 0)`,
      params: [
        groupId,
        m.petId,
        m.name,
        m.breed,
        m.skin ? JSON.stringify(m.skin) : '',
        JSON.stringify(m.accessories),
        Number(groupRow.latest_seq || 0),
        now,
      ],
    }));
    adapter.batch(ops);

    const namesText = toAdd.map((m) => m.name).slice(0, 3).join('、') + (toAdd.length > 3 ? ` 等 ${toAdd.length} 只猫` : '');
    const sysMsg = insertMessageAndPrune({
      groupId,
      senderPetId: auth.petId,
      senderName: myRow.name || '小猫',
      senderBreed: myRow.breed || 'ragdoll',
      kind: 'system',
      body: `${myRow.name || '小猫'} 邀请 ${namesText} 加入了群聊`,
    });

    const allMembers = getGroupMemberRows(groupId);
    pushEventsForPets(
      allMembers.map((r) => r.pet_id),
      {
        type: 'member_joined',
        groupId,
        seq: sysMsg?.seq || Number(groupRow.latest_seq || 0),
        addedPetIds: toAdd.map((m) => m.petId),
      },
    );

    const detail = getGroupDetail(auth, groupId);
    return {
      status: 200,
      body: {
        ok: true,
        added: toAdd.map((m) => m.petId),
        group: detail.body.group,
        members: detail.body.members,
      },
    };
  }

  function createOrRefreshInvite(auth, groupId, body) {
    syncMemberProfile(auth.petId, auth.uid, body?.profile);
    const [groupRow, myRow] = adapter.batch([
      { sql: `SELECT * FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
      {
        sql: `SELECT * FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, auth.petId],
        mode: 'get',
      },
    ]);
    if (!groupRow || !myRow) {
      return { status: 403, body: { ok: false, message: '只有群内成员可以获取群暗号' } };
    }
    const members = getGroupMemberRows(groupId);
    if (members.length >= MAX_GROUP_MEMBERS) {
      return {
        status: 400,
        body: { ok: false, code: 'group_full', message: `群内已满 ${MAX_GROUP_MEMBERS} 只猫啦` },
      };
    }

    const forceRefresh = Boolean(body?.refresh);
    if (!forceRefresh) {
      const existing = getActiveInvite(groupId);
      if (existing) {
        return { status: 200, body: { ok: true, invite: existing } };
      }
    }

    const now = nowFn();
    const expiresAt = now + INVITE_TTL_MS;

    // Revoke previous active invites for this group
    adapter.batch([
      { sql: `UPDATE group_invites SET revoked = 1 WHERE group_id = ? AND revoked = 0`, params: [groupId] },
    ]);

    let code = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = generateInviteCode();
      const [clash] = adapter.batch([
        { sql: `SELECT code FROM group_invites WHERE code = ?`, params: [candidate], mode: 'get' },
      ]);
      if (!clash) {
        code = candidate;
        break;
      }
    }
    if (!code) {
      return { status: 500, body: { ok: false, message: '生成群暗号失败，请再试一次' } };
    }

    adapter.batch([
      {
        sql: `INSERT INTO group_invites (code, group_id, created_by_pet_id, created_at, expires_at, revoked)
              VALUES (?, ?, ?, ?, ?, 0)`,
        params: [code, groupId, auth.petId, now, expiresAt],
      },
    ]);

    return {
      status: 200,
      body: {
        ok: true,
        invite: { code, createdAt: now, expiresAt },
      },
    };
  }

  function joinByCode(auth, body, clientIp) {
    const ipKey = `jbc:ip:${sha256Hex(String(clientIp || 'unknown')).slice(0, 20)}`;
    const uidKey = `jbc:uid:${sha256Hex(auth.uid).slice(0, 20)}`;
    if (
      !checkJoinRateLimit(ipKey, JOIN_RATE_LIMIT_IP_MAX) ||
      !checkJoinRateLimit(uidKey, JOIN_RATE_LIMIT_UID_MAX)
    ) {
      return {
        status: 429,
        body: { ok: false, code: 'rate_limited', message: '输入次数太多啦，稍等 1 分钟再试试' },
      };
    }

    const rawCode = typeof body?.code === 'string' ? body.code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    if (rawCode.length !== INVITE_CODE_LEN || !/^[2-9A-HJ-NP-Z]{6}$/.test(rawCode)) {
      return {
        status: 400,
        body: { ok: false, code: 'invalid_code', message: '这个群暗号不存在或已过期，请让群友重新复制一个' },
      };
    }

    const now = nowFn();
    const [invRow] = adapter.batch([
      { sql: `SELECT * FROM group_invites WHERE code = ?`, params: [rawCode], mode: 'get' },
    ]);
    if (!invRow || Number(invRow.revoked) === 1 || Number(invRow.expires_at) <= now) {
      return {
        status: 404,
        body: { ok: false, code: 'invite_expired', message: '这个群暗号不存在或已过期，请让群友重新复制一个' },
      };
    }

    const groupId = invRow.group_id;
    const [groupRow, existingMember] = adapter.batch([
      { sql: `SELECT * FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
      {
        sql: `SELECT * FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, auth.petId],
        mode: 'get',
      },
    ]);
    if (!groupRow) {
      return {
        status: 404,
        body: { ok: false, code: 'invite_expired', message: '这个群暗号不存在或已过期，请让群友重新复制一个' },
      };
    }

    const myProfile = body?.profile && typeof body.profile === 'object' ? body.profile : {};
    if (existingMember) {
      syncMemberProfile(auth.petId, auth.uid, myProfile);
      const detail = getGroupDetail(auth, groupId);
      return {
        status: 200,
        body: {
          ok: true,
          alreadyMember: true,
          group: detail.body.group,
          members: detail.body.members,
        },
      };
    }

    const members = getGroupMemberRows(groupId);
    if (members.length >= MAX_GROUP_MEMBERS) {
      return {
        status: 400,
        body: { ok: false, code: 'group_full', message: `这个小群已经满 ${MAX_GROUP_MEMBERS} 只猫啦` },
      };
    }

    if (countUserGroups(auth.petId) >= MAX_GROUPS_PER_USER) {
      return {
        status: 400,
        body: { ok: false, code: 'max_groups_reached', message: `最多只能加入 ${MAX_GROUPS_PER_USER} 个小群啦` },
      };
    }

    const myName = cleanSingleLineText(myProfile.name, MAX_MEMBER_NAME_LEN) || '小猫';
    const myBreed = sanitizeBreed(myProfile.breed);
    const mySkin = sanitizeSkin(myProfile.skin);
    const myAcc = sanitizeAccessories(myProfile.accessories);

    adapter.batch([
      {
        sql: `INSERT INTO group_members (
                group_id, pet_id, uid, name, breed, skin_json, accessories_json,
                role, muted, last_read_seq, joined_at, last_seen_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, 'member', 0, ?, ?, ?)`,
        params: [
          groupId,
          auth.petId,
          auth.uid,
          myName,
          myBreed,
          mySkin ? JSON.stringify(mySkin) : '',
          JSON.stringify(myAcc),
          Number(groupRow.latest_seq || 0),
          now,
          now,
        ],
      },
    ]);

    const sysMsg = insertMessageAndPrune({
      groupId,
      senderPetId: auth.petId,
      senderName: myName,
      senderBreed: myBreed,
      kind: 'system',
      body: `${myName} 通过群暗号加入了猫群`,
    });

    if (sysMsg) {
      adapter.batch([
        {
          sql: `UPDATE group_members SET last_read_seq = ? WHERE group_id = ? AND pet_id = ?`,
          params: [sysMsg.seq, groupId, auth.petId],
        },
      ]);
    }

    const updatedMembers = getGroupMemberRows(groupId);
    pushEventsForPets(
      updatedMembers.map((r) => r.pet_id),
      {
        type: 'member_joined',
        groupId,
        seq: sysMsg?.seq || Number(groupRow.latest_seq || 0),
        petId: auth.petId,
      },
    );

    const detail = getGroupDetail(auth, groupId);
    return {
      status: 200,
      body: {
        ok: true,
        alreadyMember: false,
        group: detail.body.group,
        members: detail.body.members,
      },
    };
  }

  function listMessages(auth, groupId, query = {}) {
    const [myRow] = adapter.batch([
      {
        sql: `SELECT * FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, auth.petId],
        mode: 'get',
      },
    ]);
    if (!myRow) {
      return { status: 403, body: { ok: false, message: '你不在当前猫群中' } };
    }

    const limit = Math.max(1, Math.min(80, Number(query.limit) || 40));
    const beforeSeq = query.before !== undefined && query.before !== '' ? Number(query.before) : null;

    let rows;
    if (beforeSeq !== null && Number.isFinite(beforeSeq) && beforeSeq > 0) {
      [rows] = adapter.batch([
        {
          sql: `SELECT * FROM group_messages
                WHERE group_id = ? AND seq < ?
                ORDER BY seq DESC LIMIT ?`,
          params: [groupId, beforeSeq, limit + 1],
          mode: 'all',
        },
      ]);
    } else {
      [rows] = adapter.batch([
        {
          sql: `SELECT * FROM group_messages
                WHERE group_id = ?
                ORDER BY seq DESC LIMIT ?`,
          params: [groupId, limit + 1],
          mode: 'all',
        },
      ]);
    }

    const list = rows || [];
    const hasMore = list.length > limit;
    const page = (hasMore ? list.slice(0, limit) : list).reverse();

    // Enrich sender avatar snapshot with current live member profile when available
    const memberMap = new Map(getGroupMemberRows(groupId).map((m) => [m.pet_id, m]));
    const messages = page.map((r) => {
      const curMember = memberMap.get(r.sender_pet_id);
      const enriched = curMember
        ? {
            ...r,
            sender_name: curMember.name || r.sender_name,
            sender_breed: curMember.breed || r.sender_breed,
            sender_skin_json: curMember.skin_json || r.sender_skin_json,
            sender_accessories_json: curMember.accessories_json || r.sender_accessories_json,
          }
        : r;
      return serializeMessageRow(enriched, auth.petId);
    });

    return {
      status: 200,
      body: {
        ok: true,
        messages,
        hasMore,
      },
    };
  }

  function sendMessage(auth, groupId, body) {
    if (body?.profile && typeof body.profile === 'object') {
      syncMemberProfile(auth.petId, auth.uid, body.profile);
    }
    const [groupRow, members] = adapter.batch([
      { sql: `SELECT * FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
      {
        sql: `SELECT * FROM group_members
              WHERE group_id = ?
              ORDER BY CASE WHEN role = 'owner' THEN 0 ELSE 1 END ASC, joined_at ASC, pet_id ASC`,
        params: [groupId],
        mode: 'all',
      },
    ]);
    const memberList = members || [];
    const myRow = memberList.find((m) => m.pet_id === auth.petId);
    if (!groupRow || !myRow) {
      return { status: 403, body: { ok: false, message: '你不在当前猫群中，无法发送消息' } };
    }

    const kind = typeof body?.kind === 'string' ? body.kind.trim() : 'text';
    const memberIdSet = new Set(memberList.map((m) => m.pet_id));

    let msgBody = '';
    let stickerId = '';
    let signalKey = '';
    let mentions = [];

    if (kind === 'text') {
      msgBody = cleanMessageText(body?.body, MAX_MESSAGE_BODY_LEN);
      if (!msgBody) {
        return { status: 400, body: { ok: false, message: '消息内容不能为空哦' } };
      }
      if (Array.isArray(body?.mentions)) {
        const uniq = new Set();
        for (const rawPid of body.mentions) {
          const pid = sanitizePetId(rawPid);
          if (pid && pid !== auth.petId && memberIdSet.has(pid)) {
            uniq.add(pid);
          }
          if (uniq.size >= MAX_GROUP_MEMBERS) break;
        }
        mentions = Array.from(uniq);
      }
    } else if (kind === 'sticker') {
      const sid = typeof body?.stickerId === 'string' ? body.stickerId.trim() : '';
      if (!ALLOWED_STICKER_IDS.has(sid)) {
        return { status: 400, body: { ok: false, message: '不支持的表情包编号' } };
      }
      stickerId = sid;
      msgBody = cleanSingleLineText(body?.body || '', 64);
    } else if (kind === 'signal') {
      const skey = typeof body?.signalKey === 'string' ? body.signalKey.trim() : '';
      const def = SIGNAL_CATALOG[skey];
      if (!def) {
        return { status: 400, body: { ok: false, message: '不支持的摸鱼信号' } };
      }
      signalKey = def.key;
      msgBody = def.format(myRow.name || '小猫');
    } else {
      return { status: 400, body: { ok: false, message: '不支持的消息类型' } };
    }

    const now = nowFn();
    const nextSeq = Number(groupRow.latest_seq || 0) + 1;
    const msgId = `gm_${now.toString(36)}_${randomBytes(5).toString('hex')}`;
    const mentionsJson = JSON.stringify(mentions);
    const pruneBeforeSeq = nextSeq - MAX_MESSAGES_PER_GROUP;
    const writeOps = [
      {
        sql: `INSERT INTO group_messages (
          id, group_id, seq, sender_pet_id, sender_name, sender_breed,
          sender_skin_json, sender_accessories_json, kind, body,
          sticker_id, signal_key, mentions_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          msgId,
          groupId,
          nextSeq,
          auth.petId,
          myRow.name || '小猫',
          myRow.breed || 'ragdoll',
          myRow.skin_json || '',
          myRow.accessories_json || '{}',
          kind,
          msgBody,
          stickerId,
          signalKey,
          mentionsJson,
          now,
        ],
      },
      {
        sql: `UPDATE groups SET latest_seq = ?, last_message_at = ?, updated_at = ? WHERE id = ?`,
        params: [nextSeq, now, now, groupId],
      },
      {
        sql: `UPDATE group_members SET last_read_seq = MAX(last_read_seq, ?), last_seen_at = ? WHERE group_id = ? AND pet_id = ?`,
        params: [nextSeq, now, groupId, auth.petId],
      },
    ];
    if (pruneBeforeSeq > 0) {
      writeOps.push({
        sql: `DELETE FROM group_messages WHERE group_id = ? AND seq <= ?`,
        params: [groupId, pruneBeforeSeq],
      });
    }
    adapter.batch(writeOps);

    const inserted = {
      id: msgId,
      group_id: groupId,
      seq: nextSeq,
      sender_pet_id: auth.petId,
      sender_name: myRow.name || '小猫',
      sender_breed: myRow.breed || 'ragdoll',
      sender_skin_json: myRow.skin_json || '',
      sender_accessories_json: myRow.accessories_json || '{}',
      kind,
      body: msgBody,
      sticker_id: stickerId,
      signal_key: signalKey,
      mentions_json: mentionsJson,
      created_at: now,
    };

    const serializedForOthers = serializeMessageRow(inserted, '');
    const serializedForSender = serializeMessageRow(inserted, auth.petId);

    pushEventsForPets(
      memberList.map((m) => m.pet_id),
      {
        type: 'message',
        groupId,
        groupName: groupRow.name,
        seq: inserted.seq,
        message: serializedForOthers,
      },
    );

    return {
      status: 201,
      body: {
        ok: true,
        message: serializedForSender,
      },
    };
  }

  function markRead(auth, groupId, body) {
    const [groupRow, myRow] = adapter.batch([
      { sql: `SELECT latest_seq FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
      {
        sql: `SELECT last_read_seq FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, auth.petId],
        mode: 'get',
      },
    ]);
    if (!groupRow || !myRow) {
      return { status: 404, body: { ok: false, message: '这个猫群不存在或你已离开' } };
    }
    const requested = Number(body?.lastReadSeq);
    const targetSeq = Number.isFinite(requested) && requested > 0
      ? Math.min(Number(groupRow.latest_seq || 0), Math.floor(requested))
      : Number(groupRow.latest_seq || 0);
    const nextSeq = Math.max(Number(myRow.last_read_seq || 0), targetSeq);

    adapter.batch([
      {
        sql: `UPDATE group_members SET last_read_seq = ?, last_seen_at = ? WHERE group_id = ? AND pet_id = ?`,
        params: [nextSeq, nowFn(), groupId, auth.petId],
      },
    ]);

    return {
      status: 200,
      body: { ok: true, lastReadSeq: nextSeq },
    };
  }

  function updateGroup(auth, groupId, body) {
    syncMemberProfile(auth.petId, auth.uid, body?.profile);
    const [groupRow, myRow] = adapter.batch([
      { sql: `SELECT * FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
      {
        sql: `SELECT * FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, auth.petId],
        mode: 'get',
      },
    ]);
    if (!groupRow || !myRow) {
      return { status: 404, body: { ok: false, message: '这个猫群不存在或你已离开' } };
    }

    let renamedTo = null;
    if (body && Object.prototype.hasOwnProperty.call(body, 'name')) {
      if (myRow.role !== 'owner') {
        return { status: 403, body: { ok: false, message: '只有群主可以修改群名称哦' } };
      }
      const nextName = cleanSingleLineText(body.name, MAX_GROUP_NAME_LEN);
      if (charLen(nextName) < 1 || charLen(nextName) > MAX_GROUP_NAME_LEN) {
        return { status: 400, body: { ok: false, message: '群名需要 1～24 个字哦' } };
      }
      if (nextName !== groupRow.name) {
        const now = nowFn();
        adapter.batch([
          {
            sql: `UPDATE groups SET name = ?, updated_at = ? WHERE id = ?`,
            params: [nextName, now, groupId],
          },
        ]);
        renamedTo = nextName;
        const sysMsg = insertMessageAndPrune({
          groupId,
          senderPetId: auth.petId,
          senderName: myRow.name || '小猫',
          senderBreed: myRow.breed || 'ragdoll',
          kind: 'system',
          body: `${myRow.name || '群主'} 将群名改为了「${nextName}」`,
        });
        const members = getGroupMemberRows(groupId);
        pushEventsForPets(
          members.map((m) => m.pet_id),
          {
            type: 'group_updated',
            groupId,
            name: nextName,
            seq: sysMsg?.seq || Number(groupRow.latest_seq || 0),
          },
        );
      }
    }

    if (body && typeof body.muted === 'boolean') {
      adapter.batch([
        {
          sql: `UPDATE group_members SET muted = ? WHERE group_id = ? AND pet_id = ?`,
          params: [body.muted ? 1 : 0, groupId, auth.petId],
        },
      ]);
    }

    const detail = getGroupDetail(auth, groupId);
    return {
      status: 200,
      body: {
        ok: true,
        renamedTo,
        group: detail.body.group,
        members: detail.body.members,
      },
    };
  }

  function removeMember(auth, groupId, targetPetIdRaw) {
    const targetPetId = sanitizePetId(targetPetIdRaw);
    if (!targetPetId) {
      return { status: 400, body: { ok: false, message: '无效的成员标识' } };
    }
    const [groupRow, myRow, targetRow] = adapter.batch([
      { sql: `SELECT * FROM groups WHERE id = ?`, params: [groupId], mode: 'get' },
      {
        sql: `SELECT * FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, auth.petId],
        mode: 'get',
      },
      {
        sql: `SELECT * FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, targetPetId],
        mode: 'get',
      },
    ]);
    if (!groupRow || !myRow) {
      return { status: 404, body: { ok: false, message: '这个猫群不存在或你已离开' } };
    }
    if (!targetRow) {
      return { status: 404, body: { ok: false, message: '这位搭子已经不在群里啦' } };
    }

    const isSelfLeave = targetPetId === auth.petId;
    if (!isSelfLeave && myRow.role !== 'owner') {
      return { status: 403, body: { ok: false, message: '只有群主可以移出成员哦' } };
    }

    const allMembers = getGroupMemberRows(groupId);
    const remaining = allMembers.filter((m) => m.pet_id !== targetPetId);

    // Last member leaving -> dissolve group & cascade delete
    if (remaining.length === 0) {
      adapter.batch([
        { sql: `DELETE FROM group_invites WHERE group_id = ?`, params: [groupId] },
        { sql: `DELETE FROM group_messages WHERE group_id = ?`, params: [groupId] },
        { sql: `DELETE FROM group_members WHERE group_id = ?`, params: [groupId] },
        { sql: `DELETE FROM groups WHERE id = ?`, params: [groupId] },
      ]);
      pushEventsForPets([targetPetId], {
        type: 'group_dissolved',
        groupId,
      });
      return {
        status: 200,
        body: { ok: true, dissolved: true, groupId },
      };
    }

    let newOwnerPetId = groupRow.owner_pet_id;
    let systemText = isSelfLeave
      ? `${targetRow.name || '小猫'} 退出了群聊`
      : `${targetRow.name || '小猫'} 已离开群聊`;

    const ops = [
      {
        sql: `DELETE FROM group_members WHERE group_id = ? AND pet_id = ?`,
        params: [groupId, targetPetId],
      },
    ];

    if (targetRow.role === 'owner' || groupRow.owner_pet_id === targetPetId) {
      // Transfer ownership to earliest joined remaining member
      const nextOwner = remaining[0];
      newOwnerPetId = nextOwner.pet_id;
      ops.push(
        {
          sql: `UPDATE group_members SET role = 'owner' WHERE group_id = ? AND pet_id = ?`,
          params: [groupId, nextOwner.pet_id],
        },
        {
          sql: `UPDATE groups SET owner_pet_id = ?, updated_at = ? WHERE id = ?`,
          params: [nextOwner.pet_id, nowFn(), groupId],
        },
      );
      systemText = `${targetRow.name || '群主'} 退出了群聊，群主已顺延给 ${nextOwner.name || '小猫'}`;
    }

    adapter.batch(ops);

    const sysMsg = insertMessageAndPrune({
      groupId,
      senderPetId: auth.petId,
      senderName: myRow.name || '小猫',
      senderBreed: myRow.breed || 'ragdoll',
      kind: 'system',
      body: systemText,
    });

    const affectedPetIds = [...remaining.map((m) => m.pet_id), targetPetId];
    pushEventsForPets(affectedPetIds, {
      type: isSelfLeave ? 'member_left' : 'member_removed',
      groupId,
      petId: targetPetId,
      newOwnerPetId,
      seq: sysMsg?.seq || Number(groupRow.latest_seq || 0),
    });

    return {
      status: 200,
      body: {
        ok: true,
        dissolved: false,
        removedPetId: targetPetId,
        newOwnerPetId,
      },
    };
  }

  async function waitForEvents(auth, body, res) {
    syncMemberProfile(auth.petId, auth.uid, body?.profile);
    const afterCursor = Number(body?.cursor) || 0;
    const immediate = getEventsAfter(auth.petId, afterCursor);
    if (immediate.length > 0) {
      return {
        status: 200,
        body: { ok: true, cursor: eventCursor, events: immediate },
      };
    }

    const waitMs = Math.max(200, Math.min(8500, Number(body?.timeoutMs) || 8500));
    await new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        const set = groupWaiters.get(auth.petId);
        if (set) {
          set.delete(finish);
          if (set.size === 0) groupWaiters.delete(auth.petId);
        }
        if (res && typeof res.off === 'function') {
          res.off('close', finish);
        }
        resolve();
      };
      const timer = setTimeout(finish, waitMs);
      let set = groupWaiters.get(auth.petId);
      if (!set) {
        set = new Set();
        groupWaiters.set(auth.petId, set);
      }
      set.add(finish);
      if (res && typeof res.once === 'function') {
        res.once('close', finish);
      }
    });

    const afterWait = getEventsAfter(auth.petId, afterCursor);
    return {
      status: 200,
      body: { ok: true, cursor: eventCursor, events: afterWait },
    };
  }

  function updateMemberProfile(auth, body) {
    const profile = body?.profile && typeof body.profile === 'object' ? body.profile : body;
    syncMemberProfile(auth.petId, auth.uid, profile);
    const [groupRows] = adapter.batch([
      { sql: `SELECT group_id FROM group_members WHERE pet_id = ?`, params: [auth.petId], mode: 'all' },
    ]);
    for (const row of groupRows || []) {
      const members = getGroupMemberRows(row.group_id);
      pushEventsForPets(
        members.map((m) => m.pet_id).filter((pid) => pid !== auth.petId),
        {
          type: 'member_profile_updated',
          groupId: row.group_id,
          petId: auth.petId,
        },
      );
    }
    return { status: 200, body: { ok: true } };
  }

  function close() {
    for (const set of groupWaiters.values()) {
      for (const wake of set) {
        try { wake(); } catch {}
      }
    }
    groupWaiters.clear();
    adapter.close();
  }

  return {
    engine: adapter.engine,
    dbPath,
    issueAuthToken,
    verifyAuthToken,
    authenticateRequest,
    listGroups,
    createGroup,
    getGroupDetail,
    addMembers,
    createOrRefreshInvite,
    joinByCode,
    listMessages,
    sendMessage,
    markRead,
    updateGroup,
    removeMember,
    updateMemberProfile,
    waitForEvents,
    close,
  };
}

module.exports = {
  createGroupChatService,
  MAX_GROUP_MEMBERS,
  MAX_GROUPS_PER_USER,
  MAX_MESSAGES_PER_GROUP,
  INVITE_CODE_ALPHABET,
  INVITE_TTL_MS,
  ALLOWED_STICKER_IDS,
  SIGNAL_CATALOG,
};
