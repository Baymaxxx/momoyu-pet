const http = require('node:http');
const fs = require('node:fs');
const { createHash, randomBytes } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { Pool, Client } = require('pg');
const { createCatSquareService } = require('./catSquare.cjs');
const { createCommunityService, parseMultipartFormData } = require('./community.cjs');
const { createGroupChatService } = require('./groupChat.cjs');

const hash = value => createHash('sha256').update(value).digest('hex');
const lifetime = 900;
const { isIP, BlockList } = require('node:net');
const regions = new (require('ip2region').default)();
const internal = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0',8], ['10.0.0.0',8], ['127.0.0.0',8], ['100.64.0.0',10],
  ['169.254.0.0',16], ['172.16.0.0',12], ['192.168.0.0',16],
  ['::',127], ['fc00::',7], ['fe80::',10],
]) internal.addSubnet(network, prefix, isIP(network) === 6 ? 'ipv6' : 'ipv4');

function loadSalt() {
  const salt = process.env.ANALYTICS_IP_SALT?.trim() ||
    fs.readFileSync('/run/secrets/analytics-ip-salt','utf8').trim();
  if (salt.length < 32) throw new Error('Missing analytics salt');
  return salt;
}

function profile(address, salt) {
  const ip = String(address).trim().replace(/^::ffff:(?=\d+\.)/i, '');
  const family = isIP(ip);
  const result = {country:'unknown', province:'unknown', city:'unknown'};
  if (!family) return result;
  result.ip_hash = hash(salt + ip).slice(0,12);
  if (internal.check(ip, family === 6 ? 'ipv6' : 'ipv4')) {
    result.country = 'local';
    return result;
  }
  try {
    const geo = regions.search(ip);
    for (const field of ['country','province','city']) {
      if (geo[field] && geo[field] !== '0') result[field] = geo[field];
    }
  } catch {}
  return result;
}

// Never accept client-provided network fields or embedded address literals.
const addressLiteral = /(?:\d{1,3}\.){3}\d{1,3}|(?:[a-f\d]{0,4}:){2}/i;
const reserved = /^(?:ip.*|raw_?ip|client_?ip|country|province|city|__proto__|constructor|prototype)$/i;

const WEB_ANALYTICS_ALLOWED_ORIGINS = new Set([
  'https://momoyu.dianmm.site',
  'https://lingjidan.cn',
  'https://www.lingjidan.cn',
  'https://www.dianmm.site',
  'https://dianmm.site',
]);
const WEB_ANALYTICS_LOCAL_ORIGIN_RE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?$/;
const WEB_ANALYTICS_ALLOWED_EVENTS = new Set([
  'web_pv',
  'web_download_click',
  'web_tool_use',
  'web_badge_share',
  'web_engage',
  'web_challenge_start',
  'web_mobile_copy_link',
  'web_demo_action',
]);
const WEB_ANALYTICS_ALLOWED_PLATFORMS = new Set(['web', 'web_desktop', 'web_mobile']);
const WEB_ANALYTICS_MAX_BATCH = 20;
const WEB_ANALYTICS_MAX_BODY_BYTES = 16_384;
const WEB_ANALYTICS_MAX_PROPS_BYTES = 1024;

// 三猫周阵营只聚合常量（严格白名单、零隐私、防刷上限）
const FACTION_IDS = ['black', 'calico', 'ragdoll'];
const FACTION_ID_SET = new Set(FACTION_IDS);
const FACTION_META = {
  black: { name: '黑米', title: '体面摆烂派' },
  calico: { name: '花卷', title: '搞事社牛派' },
  ragdoll: { name: '奶盖', title: '温柔治愈派' },
};
const FACTION_ALLOWED_KEYS = new Set(['faction', 'delta', 'weekKey']);
const FACTION_WEEK_KEY_RE = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;
const FACTION_MAX_DELTA = 5000;

function validateFactionTickPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'invalid payload' };
  }
  const keys = Object.keys(raw);
  for (const k of keys) {
    if (!FACTION_ALLOWED_KEYS.has(k) || reserved.test(k)) {
      return { ok: false, error: `disallowed field: ${k}` };
    }
  }
  const faction = typeof raw.faction === 'string' ? raw.faction.trim() : '';
  if (!FACTION_ID_SET.has(faction)) {
    return { ok: false, error: 'invalid faction' };
  }
  const weekKey = typeof raw.weekKey === 'string' ? raw.weekKey.trim() : '';
  if (!FACTION_WEEK_KEY_RE.test(weekKey)) {
    return { ok: false, error: 'invalid weekKey' };
  }
  const deltaNum = Number(raw.delta);
  if (!Number.isInteger(deltaNum) || deltaNum < 0 || deltaNum > FACTION_MAX_DELTA) {
    return { ok: false, error: 'invalid delta' };
  }
  return { ok: true, value: { faction, delta: deltaNum, weekKey } };
}

function createFactionWeeklyStore(maxWeeks = 8) {
  const weeks = new Map();
  function ensureWeek(weekKey) {
    let rec = weeks.get(weekKey);
    if (!rec) {
      rec = { black: 0, calico: 0, ragdoll: 0 };
      weeks.set(weekKey, rec);
      if (weeks.size > maxWeeks) {
        const oldest = weeks.keys().next().value;
        if (oldest) weeks.delete(oldest);
      }
    }
    return rec;
  }
  function snapshot(weekKey) {
    const rec = ensureWeek(weekKey);
    const totalKeys = rec.black + rec.calico + rec.ragdoll;
    const sorted = [...FACTION_IDS].sort((a, b) => rec[b] - rec[a]);
    const factions = sorted.map((id, idx) => ({
      id,
      name: FACTION_META[id].name,
      title: FACTION_META[id].title,
      keys: rec[id],
      sharePct: totalKeys > 0 ? Math.round((rec[id] / totalKeys) * 100) : 33,
      rank: idx + 1,
    }));
    return {
      weekKey,
      totalKeys,
      factions,
      leader: factions[0].id,
    };
  }
  function applyTick(rawPayload) {
    const checked = validateFactionTickPayload(rawPayload);
    if (!checked.ok) return checked;
    const { faction, delta, weekKey } = checked.value;
    const rec = ensureWeek(weekKey);
    if (delta > 0) {
      rec[faction] += delta;
    }
    return { ok: true, data: snapshot(weekKey) };
  }
  return { applyTick, snapshot };
}

const COMMUNITY_ALLOWED_ORIGINS = new Set([
  'https://momoyu.dianmm.site',
  'https://lingjidan.cn',
  'https://www.lingjidan.cn',
  'https://www.dianmm.site',
  'https://dianmm.site',
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
]);

function resolveWebAnalyticsCorsOrigin(origin) {
  if (typeof origin !== 'string' || !origin) return null;
  if (WEB_ANALYTICS_ALLOWED_ORIGINS.has(origin) || WEB_ANALYTICS_LOCAL_ORIGIN_RE.test(origin)) {
    return origin;
  }
  return null;
}

function resolveCommunityCorsOrigin(origin) {
  if (typeof origin !== 'string' || !origin) return null;
  if (COMMUNITY_ALLOWED_ORIGINS.has(origin) || WEB_ANALYTICS_LOCAL_ORIGIN_RE.test(origin)) {
    return origin;
  }
  return null;
}

function resolveClientAddress(req, trustedProxy) {
  if (trustedProxy) {
    const headerIp =
      req.headers['x-pet-client-ip'] ||
      String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim();
    if (headerIp) return String(headerIp).trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function attachVisitorProfile(rawProps, address, salt) {
  const cleanProps = sanitizeWebEventProps(rawProps);
  if (cleanProps === null) return null;
  return { ...cleanProps, ...profile(address, salt) };
}

function sanitizeWebEventProps(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  let keys = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (keys >= 20) break;
    if (reserved.test(k)) continue;
    if (!/^[a-zA-Z0-9_]{1,32}$/.test(k)) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string') {
      const clean = v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
      if (addressLiteral.test(clean)) continue;
      if (['ref_host','referrer_host','host'].includes(k) && !/^[a-z0-9.-]{1,64}$/i.test(clean)) continue;
      if (clean) {
        out[k] = clean;
        keys += 1;
      }
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k] = v;
      keys += 1;
    } else if (typeof v === 'boolean') {
      out[k] = v;
      keys += 1;
    }
  }
  if (Buffer.byteLength(JSON.stringify(out), 'utf8') > WEB_ANALYTICS_MAX_PROPS_BYTES) {
    return null;
  }
  return out;
}

async function initDatabase(pool) {
  const migration = await readFile(path.join(__dirname,'schema.sql'),'utf8');
  await pool.query(`
    do $$ begin create role anon; exception when duplicate_object then null; end $$;
    do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
    create schema if not exists auth;
    create table if not exists auth.users(id uuid primary key default gen_random_uuid());
    create or replace function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table if not exists auth.pet_sessions(token_hash text primary key,uid uuid not null references auth.users(id) on delete cascade,
      expires_at timestamptz not null,refresh_hash text not null unique);
  `);
  if (!(await pool.query("select to_regprocedure('public.pet_social(text,jsonb)') is not null as ready")).rows[0].ready)
    await pool.query(migration);
  await pool.query(await readFile(path.join(__dirname,'delete-own-account.sql'),'utf8'));
}

function rateLimiter() {
  const buckets=new Map();
  return (key,limit,period)=>{
    const now=Date.now();
    const bucket=buckets.get(key);
    if(bucket?.until>now)return ++bucket.count<=limit;
    if(buckets.size>=10000){
      for(const [id,value] of buckets)if(value.until<=now)buckets.delete(id);
      if(buckets.size>=10000)return false;
    }
    buckets.set(key,{count:1,until:now+period});
    return true;
  };
}

async function startGateway({
  pool,
  port=0,
  host='127.0.0.1',
  trustedProxy=false,
  download,
  salt=loadSalt(),
  communityDataDir,
  communityAdminPassword,
  communityNowFn,
  groupDataDir,
  groupDbPath,
  groupAuthSecret,
  groupNowFn,
  groupTokenTtlMs,
}) {
  const allow=rateLimiter();
  const catSquare = createCatSquareService({ salt, allow });
  const community = createCommunityService({
    dataDir: communityDataDir,
    adminPassword: communityAdminPassword,
    salt,
    nowFn: communityNowFn,
  });
  const groupChat = createGroupChatService({
    dataDir: groupDataDir,
    dbPath: groupDbPath,
    authSecret: groupAuthSecret,
    nowFn: groupNowFn,
    tokenTtlMs: groupTokenTtlMs,
  });
  const factionStore = createFactionWeeklyStore();
  const waiters = new Map();
  function wakeUser(uid) {
    const set = waiters.get(uid);
    if (!set || !set.size) return;
    waiters.delete(uid);
    for (const fn of set) { try { fn(); } catch {} }
  }
  let listenClient = null;
  let closing = false;
  async function startListener() {
    if (closing || !pool?.options) return;
    try {
      const c = new Client({ password: pool.options.password, connectionTimeoutMillis: 4000 });
      listenClient = c;
      c.on('notification', (msg) => {
        if (msg.channel === 'pet_interaction' && msg.payload) wakeUser(msg.payload);
      });
      c.on('error', () => {
        try { c.end().catch(() => {}); } catch {}
        if (listenClient === c) listenClient = null;
        if (!closing) setTimeout(startListener, 2000);
      });
      await c.connect();
      await c.query('LISTEN pet_interaction'); console.log('LISTEN pet_interaction ready');
    } catch (e) {
      console.error('LISTEN err:', e && e.message);
      if (!closing) setTimeout(startListener, 2500);
    }
  }
  startListener();

  const sessionCache = new Map();
  async function lookupSession(digest) {
    const now = Date.now();
    const cached = sessionCache.get(digest);
    if (cached && cached.until > now) return cached.uid;
    if (cached) sessionCache.delete(digest);
    const row = (await pool.query(
      'select uid, extract(epoch from expires_at)*1000 as exp_ms from auth.pet_sessions where token_hash=$1 and expires_at>now()',
      [digest]
    )).rows[0];
    if (!row) return null;
    const until = Math.min(now + 30_000, Number(row.exp_ms) || (now + 30_000));
    if (sessionCache.size >= 5000) {
      for (const [k, v] of sessionCache) if (v.until <= now) sessionCache.delete(k);
      if (sessionCache.size >= 5000) sessionCache.clear();
    }
    sessionCache.set(digest, { uid: row.uid, until });
    return row.uid;
  }

  async function runPetSocial(uid, operation, payload) {
    const db = await pool.connect();
    try {
      await db.query('begin; set local role authenticated');
      const result = await db.query(
        "with _ctx as materialized (select set_config('request.jwt.claim.sub',$1,true) as sub) select public.pet_social($2,$3::jsonb) as data from _ctx",
        [uid, operation, JSON.stringify(payload || {})]
      );
      await db.query('commit');
      return result.rows[0].data;
    } catch (error) {
      await db.query('rollback');
      throw error;
    } finally {
      db.release();
    }
  }

  async function createSession() {
    const access = randomBytes(32).toString('hex');
    const refresh = randomBytes(32).toString('hex');
    await pool.query(`with identity as (insert into auth.users default values returning id)
      insert into auth.pet_sessions select $1,id,now()+make_interval(secs=>$3),$2 from identity`,[hash(access),hash(refresh),lifetime]);
    return {access_token:access,refresh_token:refresh,expires_in:lifetime};
  }

  async function readBuffer(request, maxBytes = 3_200_000) {
    let bytes = 0;
    const chunks = [];
    for await (const chunk of request) {
      bytes += chunk.length;
      if (bytes > maxBytes) throw Object.assign(Error('request too large'), { status: 413 });
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async function readJson(request, maxBytes = 32_000) {
    let bytes = 0;
    const chunks = [];
    for await (const chunk of request) {
      bytes += chunk.length;
      if (bytes>maxBytes) throw Object.assign(Error('request too large'),{status:413});
      chunks.push(chunk);
    }
    try {
      const body=JSON.parse(Buffer.concat(chunks).toString() || '{}');
      if(!body || typeof body!=='object' || Array.isArray(body))throw Error();
      return body;
    }
    catch {throw Object.assign(Error('invalid JSON'),{status:400});}
  }

  const server = http.createServer({requestTimeout:15000,headersTimeout:10000},async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    function json(value,status=200) {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(value));
    }
    try {
      const url = new URL(req.url,'http://127.0.0.1');
      if (req.method==='GET' && url.pathname==='/health') {
        if (pool) await pool.query('select 1 from auth.pet_sessions limit 1');
        return json({status:'ok',service:'black-cat-friends',communityEngine:community.engine,groupEngine:groupChat.engine});
      }
      const rawUrlPath = String(req.url || '/').split('?')[0];
      const rawCommunitySub = rawUrlPath.replace(/^\/black-cat/, '');
      const communitySubPath = url.pathname.replace(/^\/black-cat/, '');
      if (communitySubPath === '/api/groups' || communitySubPath.startsWith('/api/groups/')) {
        const origin = req.headers.origin;
        if (origin !== undefined) {
          const allowedOrigin = resolveCommunityCorsOrigin(origin);
          if (!allowedOrigin) return json({ ok: false, message: 'origin not allowed' }, 403);
          res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
          res.setHeader('Access-Control-Allow-Credentials', 'true');
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
          res.setHeader('Access-Control-Max-Age', '86400');
        }
        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          return res.end();
        }
        const rawAddress =
          (trustedProxy ? req.headers['x-pet-client-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : null) ||
          req.socket.remoteAddress ||
          'unknown';
        const auth = groupChat.authenticateRequest(req);
        if (!auth.ok) {
          return json({ ok: false, code: auth.code || 'unauthorized', message: auth.message }, auth.status || 401);
        }

        if (communitySubPath === '/api/groups') {
          if (req.method === 'GET') {
            const result = groupChat.listGroups(auth);
            return json(result.body, result.status);
          }
          if (req.method === 'POST') {
            const body = await readJson(req, 16_384);
            const result = groupChat.createGroup(auth, body);
            return json(result.body, result.status);
          }
          return json({ ok: false, message: 'method not allowed' }, 405);
        }

        if (communitySubPath === '/api/groups/profile') {
          if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
          const body = await readJson(req, 8_192);
          const result = groupChat.updateMemberProfile(auth, body);
          return json(result.body, result.status);
        }

        if (communitySubPath === '/api/groups/join-by-code') {
          if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
          const body = await readJson(req, 8_192);
          const result = groupChat.joinByCode(auth, body, String(rawAddress));
          return json(result.body, result.status);
        }

        if (communitySubPath === '/api/groups/events/wait') {
          if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
          const body = await readJson(req, 8_192);
          const result = await groupChat.waitForEvents(auth, body, res);
          if (res.writableEnded || res.destroyed) return;
          return json(result.body, result.status);
        }

        const memberDelMatch = communitySubPath.match(/^\/api\/groups\/([a-zA-Z0-9_-]{3,64})\/members\/([a-zA-Z0-9_-]{2,64})$/);
        if (memberDelMatch) {
          if (req.method !== 'DELETE') return json({ ok: false, message: 'method not allowed' }, 405);
          const result = groupChat.removeMember(auth, memberDelMatch[1], memberDelMatch[2]);
          return json(result.body, result.status);
        }

        const subActionMatch = communitySubPath.match(/^\/api\/groups\/([a-zA-Z0-9_-]{3,64})\/(members|invite|messages|read)$/);
        if (subActionMatch) {
          const [, groupId, action] = subActionMatch;
          if (action === 'members') {
            if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
            const body = await readJson(req, 16_384);
            const result = groupChat.addMembers(auth, groupId, body);
            return json(result.body, result.status);
          }
          if (action === 'invite') {
            if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
            const body = await readJson(req, 4_096);
            const result = groupChat.createOrRefreshInvite(auth, groupId, body);
            return json(result.body, result.status);
          }
          if (action === 'messages') {
            if (req.method === 'GET') {
              const result = groupChat.listMessages(auth, groupId, {
                before: url.searchParams.get('before') || '',
                limit: url.searchParams.get('limit') || '40',
              });
              return json(result.body, result.status);
            }
            if (req.method === 'POST') {
              const body = await readJson(req, 16_384);
              const result = groupChat.sendMessage(auth, groupId, body);
              return json(result.body, result.status);
            }
            return json({ ok: false, message: 'method not allowed' }, 405);
          }
          if (action === 'read') {
            if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
            const body = await readJson(req, 4_096);
            const result = groupChat.markRead(auth, groupId, body);
            return json(result.body, result.status);
          }
        }

        const groupIdMatch = communitySubPath.match(/^\/api\/groups\/([a-zA-Z0-9_-]{3,64})$/);
        if (groupIdMatch) {
          const groupId = groupIdMatch[1];
          if (req.method === 'GET') {
            const result = groupChat.getGroupDetail(auth, groupId);
            return json(result.body, result.status);
          }
          if (req.method === 'PATCH') {
            const body = await readJson(req, 8_192);
            const result = groupChat.updateGroup(auth, groupId, body);
            return json(result.body, result.status);
          }
          return json({ ok: false, message: 'method not allowed' }, 405);
        }

        return json({ ok: false, message: 'not found' }, 404);
      }
      if (communitySubPath.startsWith('/api/community/') || rawCommunitySub.startsWith('/api/community/')) {
        const origin = req.headers.origin;
        if (origin !== undefined) {
          const allowedOrigin = resolveCommunityCorsOrigin(origin);
          if (!allowedOrigin) return json({ ok: false, message: 'origin not allowed' }, 403);
          res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
          res.setHeader('Access-Control-Allow-Credentials', 'true');
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
          res.setHeader('Access-Control-Max-Age', '86400');
        }
        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          return res.end();
        }
        const rawAddress =
          (trustedProxy ? req.headers['x-pet-client-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : null) ||
          req.socket.remoteAddress ||
          'unknown';
        const isHttpsReq =
          req.headers['x-forwarded-proto'] === 'https' ||
          Boolean(req.socket && req.socket.encrypted);

        if (rawCommunitySub.startsWith('/api/community/qr/')) {
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            return json({ ok: false, message: 'method not allowed' }, 405);
          }
          const rawTail = rawCommunitySub.slice('/api/community/qr/'.length);
          if (!rawTail || /(?:^|\/)\.\.(?:\/|$)|%2e|%2f|%5c|\\/i.test(rawTail) || rawTail.includes('/')) {
            return json({ ok: false, message: 'invalid qr filename' }, 400);
          }
          const resolved = community.resolveQrFile(rawTail);
          if (!resolved.ok) {
            return json({ ok: false, message: resolved.status === 404 ? 'not found' : 'invalid qr filename' }, resolved.status);
          }
          const stat = fs.statSync(resolved.filePath);
          res.writeHead(200, {
            'Content-Type': resolved.mime,
            'Content-Length': stat.size,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
            'X-Robots-Tag': 'noindex, nofollow',
          });
          if (req.method === 'HEAD') return res.end();
          const stream = fs.createReadStream(resolved.filePath);
          stream.on('error', () => res.destroy());
          res.on('close', () => stream.destroy());
          stream.pipe(res);
          return;
        }

        if (communitySubPath === '/api/community/config') {
          if (req.method !== 'GET') return json({ ok: false, message: 'method not allowed' }, 405);
          res.setHeader('Cache-Control', 'no-store');
          return json(community.getConfig(), 200);
        }

        if (communitySubPath === '/api/community/wishbox') {
          if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
          const body = await readJson(req, 16_384);
          const result = community.submitWish(body, String(rawAddress));
          return json(result.body, result.status);
        }

        if (communitySubPath === '/api/community/admin/login') {
          if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
          const body = await readJson(req, 4_096);
          const result = community.login(body, String(rawAddress));
          if (result.status === 200 && result.token) {
            res.setHeader('Set-Cookie', community.buildSetCookieHeader(result.token, isHttpsReq));
          }
          return json(result.body, result.status);
        }

        if (communitySubPath === '/api/community/admin/logout') {
          if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
          const result = community.logout(req);
          res.setHeader('Set-Cookie', community.buildClearCookieHeader(isHttpsReq));
          return json(result.body, result.status);
        }

        if (communitySubPath === '/api/community/admin/session') {
          if (req.method !== 'GET') return json({ ok: false, message: 'method not allowed' }, 405);
          const auth = community.authenticateRequest(req);
          return json({ ok: true, authenticated: Boolean(auth.ok) }, 200);
        }

        if (communitySubPath.startsWith('/api/community/admin/')) {
          const auth = community.authenticateRequest(req);
          if (!auth.ok) {
            return json({ ok: false, message: '请先输入站长口令登录' }, 401);
          }

          if (communitySubPath === '/api/community/admin/config') {
            if (req.method === 'GET') {
              return json({ ok: true, config: community.getConfig() }, 200);
            }
            if (req.method === 'PUT') {
              const body = await readJson(req, 16_384);
              const result = community.updateConfig(body);
              return json(result.body, result.status);
            }
            return json({ ok: false, message: 'method not allowed' }, 405);
          }

          if (communitySubPath === '/api/community/admin/upload-qr') {
            if (req.method !== 'POST') return json({ ok: false, message: 'method not allowed' }, 405);
            const contentType = String(req.headers['content-type'] || '');
            let slot = String(url.searchParams.get('slot') || '').trim();
            let fileBuf = null;
            if (contentType.toLowerCase().includes('multipart/form-data')) {
              const rawBuf = await readBuffer(req, 3_200_000);
              const parsed = parseMultipartFormData(rawBuf, contentType);
              if (!parsed) return json({ ok: false, message: 'multipart 格式解析失败' }, 400);
              if (!slot && parsed.fields.slot) slot = parsed.fields.slot;
              const picked = parsed.files.file || Object.values(parsed.files)[0];
              fileBuf = picked?.buffer || null;
            } else {
              const rawBuf = await readBuffer(req, 3_200_000);
              let body;
              try {
                body = JSON.parse(rawBuf.toString('utf8') || '{}');
              } catch {
                return json({ ok: false, message: 'invalid JSON' }, 400);
              }
              if (!slot && typeof body.slot === 'string') slot = body.slot.trim();
              const rawB64 = typeof body.dataUrl === 'string' ? body.dataUrl : typeof body.base64 === 'string' ? body.base64 : '';
              const cleaned = rawB64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
              if (cleaned && /^[A-Za-z0-9+/=]+$/.test(cleaned)) {
                fileBuf = Buffer.from(cleaned, 'base64');
              }
            }
            const result = community.uploadQr({ slot, buffer: fileBuf });
            return json(result.body, result.status);
          }

          if (communitySubPath === '/api/community/admin/wishes') {
            if (req.method !== 'GET') return json({ ok: false, message: 'method not allowed' }, 405);
            const result = community.listWishes({
              category: url.searchParams.get('category') || 'all',
              status: url.searchParams.get('status') || 'all',
              q: url.searchParams.get('q') || '',
              page: url.searchParams.get('page') || '1',
              pageSize: url.searchParams.get('pageSize') || '20',
            });
            return json(result.body, result.status);
          }

          const wishPatchMatch = communitySubPath.match(/^\/api\/community\/admin\/wishes\/(\d+)$/);
          if (wishPatchMatch) {
            if (req.method !== 'PATCH') return json({ ok: false, message: 'method not allowed' }, 405);
            const body = await readJson(req, 8_192);
            const result = community.updateWish(wishPatchMatch[1], body);
            return json(result.body, result.status);
          }

          return json({ ok: false, message: 'not found' }, 404);
        }

        return json({ ok: false, message: 'not found' }, 404);
      }
      if (url.pathname.startsWith('/black-cat/square/') || url.pathname.startsWith('/square/')) {
        const origin = req.headers.origin;
        if (origin !== undefined) {
          const allowedOrigin = resolveWebAnalyticsCorsOrigin(origin);
          if (!allowedOrigin) return json({ message: 'origin not allowed' }, 403);
          res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Square-Token');
          res.setHeader('Access-Control-Max-Age', '86400');
        }
        if (req.method === 'OPTIONS') {
          res.writeHead(204);
          return res.end();
        }
        const subPath = url.pathname.replace(/^\/black-cat/, '');
        const rawAddress = (trustedProxy ? req.headers['x-pet-client-ip'] : null) || req.socket.remoteAddress || 'unknown';
        if (subPath === '/square/list') {
          if (req.method !== 'GET') return json({ message: 'method not allowed' }, 405);
          const sort = url.searchParams.get('sort') || 'popular';
          const breed = url.searchParams.get('breed') || 'all';
          return json(catSquare.list({ sort, breed }), 200);
        }
        if (subPath === '/square/publish') {
          if (req.method === 'POST') {
            const body = await readJson(req, 8_192);
            const result = catSquare.publish(body, String(rawAddress));
            return json(result.body, result.status);
          }
          if (req.method === 'DELETE') {
            const body = await readJson(req, 4_096);
            const headerToken = req.headers['x-square-token'];
            const result = catSquare.unpublish(body, typeof headerToken === 'string' ? headerToken : '');
            return json(result.body, result.status);
          }
          return json({ message: 'method not allowed' }, 405);
        }
        if (subPath === '/square/pet') {
          if (req.method !== 'POST') return json({ message: 'method not allowed' }, 405);
          const body = await readJson(req, 2_048);
          const result = catSquare.pet(body, String(rawAddress));
          return json(result.body, result.status);
        }
        return json({ message: 'not found' }, 404);
      }
      if (url.pathname==='/analytics/web') {
        const origin = req.headers.origin;
        if (origin !== undefined) {
          const allowedOrigin = resolveWebAnalyticsCorsOrigin(origin);
          if (!allowedOrigin) return json({message:'origin not allowed'},403);
          res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.setHeader('Access-Control-Max-Age', '86400');
        }
        if (req.method==='OPTIONS') {
          res.writeHead(204);
          return res.end();
        }
        if (req.method!=='POST') return json({message:'method not allowed'},405);
        const rawAddress=resolveClientAddress(req, trustedProxy);
        const ipBucketKey='wa:'+hash('web-analytics-rl:'+String(rawAddress)).slice(0,24);
        if (!allow(ipBucketKey,60,60000) || !allow('wa:global',3000,60000)) {
          return json({message:'too many requests'},429);
        }
        const body = await readJson(req, WEB_ANALYTICS_MAX_BODY_BYTES);
        const anonId = typeof body.anonId==='string' ? body.anonId.trim() : '';
        if (!/^[a-zA-Z0-9_-]{8,64}$/.test(anonId)) {
          return json({message:'invalid anonId'},400);
        }
        const rawPlatform = typeof body.platform==='string' ? body.platform.trim() : '';
        const platform = WEB_ANALYTICS_ALLOWED_PLATFORMS.has(rawPlatform) ? rawPlatform : 'web';
        if (!Array.isArray(body.events) || body.events.length===0 || body.events.length>WEB_ANALYTICS_MAX_BATCH) {
          return json({message:'invalid events batch'},400);
        }
        const validEvents = [];
        for (const ev of body.events) {
          if (!ev || typeof ev!=='object' || Array.isArray(ev)) continue;
          const evName = typeof ev.name==='string' ? ev.name.trim() : '';
          if (!WEB_ANALYTICS_ALLOWED_EVENTS.has(evName)) continue;
          const enrichedProps = attachVisitorProfile(ev.props, rawAddress, salt);
          if (enrichedProps === null) return json({message:'event props too large'},400);
          validEvents.push({event_name: evName, props: enrichedProps});
        }
        if (validEvents.length===0) {
          return json({message:'no allowed events'},400);
        }
        await pool.query(
          `insert into public.analytics_events (anon_id, event_name, platform, app_version, props)
           select $1, x.event_name, $2, 'web', x.props
           from jsonb_to_recordset($3::jsonb) as x(event_name text, props jsonb)`,
          [anonId, platform, JSON.stringify(validEvents)]
        );
        return json({ok:true,accepted:validEvents.length},200);
      }
      if (url.pathname==='/api/faction-weekly-tick') {
        const origin = req.headers.origin;
        if (origin !== undefined) {
          const allowedOrigin = resolveWebAnalyticsCorsOrigin(origin);
          if (allowedOrigin) {
            res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
            res.setHeader('Vary', 'Origin');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Access-Control-Max-Age', '86400');
          }
        }
        if (req.method==='OPTIONS') {
          res.writeHead(204);
          return res.end();
        }
        const rawAddress=(trustedProxy?req.headers['x-pet-client-ip']:null) || req.socket.remoteAddress || 'unknown';
        const rlKey='fw:'+hash('faction-weekly-rl:'+String(rawAddress)).slice(0,24);
        if (!allow(rlKey,60,60000) || !allow('fw:global',3000,60000)) {
          return json({message:'too many requests'},429);
        }
        if (req.method==='GET') {
          const weekKey = String(url.searchParams.get('weekKey') || '').trim();
          if (!FACTION_WEEK_KEY_RE.test(weekKey)) return json({message:'invalid weekKey'},400);
          return json(factionStore.snapshot(weekKey),200);
        }
        if (req.method!=='POST') return json({message:'method not allowed'},405);
        const body = await readJson(req, 2048);
        const resTick = factionStore.applyTick(body);
        if (!resTick.ok) return json({message:resTick.error},400);
        return json(resTick.data,200);
      }
      if (['GET','HEAD'].includes(req.method) && url.pathname==='/download/' && download) {
        const file=await fs.promises.stat(download).catch(()=>null);
        if(!file?.isFile())return json({message:'download preparing'},503);
        res.writeHead(200,{'Content-Type':'application/x-apple-diskimage','Content-Length':file.size,
          'Content-Disposition':'attachment; filename="'+path.basename(download)+'"'});
        if(req.method==='HEAD')return res.end();
        const stream=fs.createReadStream(download);
        stream.on('error',()=>res.destroy());
        res.on('close',()=>stream.destroy());
        stream.pipe(res);
        return;
      }
      if (['GET','HEAD'].includes(req.method) && ['/support/','/privacy/'].includes(url.pathname)) {
        const file=url.pathname==='/support/'?'support.html':'privacy.html';
        const content=await readFile(path.join(__dirname,'invite',file));
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':content.length,
          'Content-Security-Policy':"default-src 'none'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'"});
        return res.end(req.method==='HEAD'?undefined:content);
      }
      if (req.method==='GET' && ['/invite/','/invite/invite.js','/invite/invite.css'].includes(url.pathname)) {
        const file = url.pathname.split('/').pop() || 'index.html';
        const type = { 'index.html':'text/html', 'invite.js':'text/javascript','invite.css':'text/css' }[file];
        res.writeHead(200,{'Content-Type':type + '; charset=utf-8',
          'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'"});
        res.end(await readFile(path.join(__dirname,'invite',file)));
        return;
      }
      if (req.method!=='POST' || !['/auth/v1/signup','/auth/v1/token','/account/delete','/rest/v1/rpc/pet_social','/rest/v1/rpc/pet_social_wait'].includes(url.pathname))
        return json({message:'not found'},404);
      const address=resolveClientAddress(req, trustedProxy);
      if (!allow('http:'+address,600,60000)) return json({message:'too many requests'},429);
      const body = await readJson(req);
      if (url.pathname==='/account/delete') {
        // A device can delete only the identity that issued its own long-lived session.
        // Returning the same receipt on retry covers a lost response after the commit.
        if (!allow('erase:'+address,20,60000)) return json({message:'too many requests'},429);
        const credential=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/);
        if (!credential || body.confirm!=='delete-my-pet-account') return json({message:'authentication required'},401);
        await pool.query('select auth.delete_own_pet_account($1)',[hash(credential[1])]);
        sessionCache.clear();
        return json({deleted:true});
      }
      if (url.pathname==='/auth/v1/signup') {
        if (!allow('join:'+address,30,3600000) || !allow('join:global',400,3600000)) return json({message:'too many requests'},429);
        return json(await createSession());
      }
      if (url.pathname==='/auth/v1/token' && url.searchParams.get('grant_type')==='refresh_token') {
        if (typeof body.refresh_token!=='string' || !/^[a-f0-9]{64}$/.test(body.refresh_token)) return json({message:'authentication required'},401);
        const access=randomBytes(32).toString('hex');
        const result=await pool.query('update auth.pet_sessions set token_hash=$2,expires_at=now()+make_interval(secs=>$3) where refresh_hash=$1',
          [hash(body.refresh_token),hash(access),lifetime]);
        return result.rowCount ? json({access_token:access,refresh_token:body.refresh_token,expires_in:lifetime})
          : json({message:'authentication required'},401);
      }
      const auth = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/);
      if (!auth) return json({message:'authentication required'},401);
      const digest=hash(auth[1]);
      const uid = await lookupSession(digest);
      if (!uid) return json({message:'authentication required'},401);
      const session = { uid };
      if (url.pathname==='/rest/v1/rpc/pet_social_wait') {
        try {
          const immediate = await runPetSocial(session.uid, 'next_interaction', {});
          if (immediate !== null && immediate !== undefined) return json(immediate);
          const waitMs = Math.max(1000, Math.min(8500, Number(body.timeoutMs) || 7500));
          await new Promise((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              const set = waiters.get(session.uid);
              if (set) { set.delete(finish); if (!set.size) waiters.delete(session.uid); }
              res.off('close', finish);
              resolve();
            };
            const timer = setTimeout(finish, waitMs);
            let set = waiters.get(session.uid);
            if (!set) { set = new Set(); waiters.set(session.uid, set); }
            set.add(finish);
            res.once('close', finish);
          });
          if (res.writableEnded || res.destroyed) return;
          const afterWait = await runPetSocial(session.uid, 'next_interaction', {});
          return json(afterWait ?? null);
        } catch(error) {
          if (error.code==='P0001') return json({message:error.message},400);
          console.error('好友长轮询错误',error.code);
          return json({message:'database error'},500);
        }
      }
      if (url.pathname!=='/rest/v1/rpc/pet_social') return json({message:'not found'},404);
      try {
        const tRpc = performance.now();
        if (body.operation === 'faction_weekly_tick') {
          const resTick = factionStore.applyTick(body.payload || {});
          if (!resTick.ok) return json({message:resTick.error},400);
          return json(resTick.data);
        }
        if (body.operation === 'analytics_batch') {
          if (!Array.isArray(body.payload?.events)) return json({message:'invalid analytics'},400);
          const visitor = profile(address, salt);
          const p = body.payload;
          if (![p.anonId,p.platform,p.appVersion].every(v => v == null ||
              (typeof v === 'string' && !addressLiteral.test(v)))) return json({message:'invalid analytics'},400);
          p.events = p.events.slice(0,30).filter(e => typeof e?.name === 'string' &&
            /^[\w-]{1,64}$/.test(e.name)).map(e => {
              const clean = sanitizeWebEventProps(e.props);
              return { name: e.name, props: { ...(clean || {}), ...visitor } };
            });
        }
        const data = await runPetSocial(session.uid, body.operation, body.payload || {});
        if (body.operation === 'home' && data && typeof data === 'object' && data.profile && data.profile.id) {
          try {
            data.groupAuth = groupChat.issueAuthToken({
              uid: session.uid,
              petId: data.profile.id,
              name: data.profile.name,
              breed: data.profile.breed,
            });
          } catch {}
        }
        res.setHeader('Server-Timing', `db;dur=${(performance.now() - tRpc).toFixed(2)}`);
        return json(data);
      } catch(error) {
        if (error.code==='P0001') return json({message:error.message},400);
        console.error('好友数据库错误',error.code);
        return json({message:'database error'},500);
      }
    } catch(error) {
      if (!res.headersSent) json({message:'request failed'},error.status || 500);
      else res.end();
    }
  });
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  await new Promise((resolve,reject)=>server.listen(port,host,resolve).once('error',reject));
  return {
    url:'http://127.0.0.1:'+server.address().port, pool, community, groupChat,
    close:async()=>{closing=true;community.close();groupChat.close();if(listenClient){try{await listenClient.end();}catch{}}await new Promise(resolve=>server.close(resolve));if(pool?.end)await pool.end();}
  };
}

if (require.main===module) {
  const password=fs.readFileSync('/run/secrets/gateway-password','utf8').trim();
  const pool=new Pool({password,connectionTimeoutMillis:4000,statement_timeout:6000,max:15,min:2,idleTimeoutMillis:60000});
  pool.on('error',error=>console.error('好友数据库连接错误',error.code));
  startGateway({pool,host:'0.0.0.0',port:8080,trustedProxy:true,download:process.env.PET_DOWNLOAD})
    .then(service=>{
      for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>service.close().catch(()=>process.exitCode=1));
      console.log('好友服务已启动');
    }).catch(error=>{console.error(error.code || '启动失败');process.exitCode=1;});
}
module.exports={initDatabase,startGateway,profile,resolveClientAddress,attachVisitorProfile,sanitizeWebEventProps,validateFactionTickPayload,createFactionWeeklyStore,WEB_ANALYTICS_ALLOWED_EVENTS};
