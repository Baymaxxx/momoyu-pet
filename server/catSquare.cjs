'use strict';

const { createHash, randomBytes } = require('node:crypto');

const ALLOWED_BREEDS = new Set(['ragdoll', 'calico', 'black']);

const ALLOWED_MOOD_IDS = new Set([
  'waiting_friday',
  'no_burnout',
  'typing_hard',
  'need_pet',
  'cozy_fish',
  'coffee_saved',
  'almost_offwork',
  'quiet_focus',
  'nap_time',
  'payday_wish',
  'rainy_desk',
  'weekend_loading',
]);

const ALLOWED_ACCESSORY_IDS = new Set([
  'winter-scarf',
  'xmas-antlers',
  'monday-coffee',
  'friday-shades',
  'witch-hat',
  'beret',
  'sprout',
  'halo',
  'straw-hat',
  'fish-clip',
  'chef-hat',
  'santa-hat',
  'crown',
  'sunglasses',
  'round-glasses',
  'heart-blush',
  'red-bowtie',
  'bell-collar',
  'gold-chain',
  'scarf',
]);

const ALLOWED_TOP_LEVEL_KEYS = new Set(['breed', 'recipe', 'moodId', 'friendCode']);
const ALLOWED_RECIPE_KEYS = new Set(['skin', 'accessories']);
const ALLOWED_SKIN_COLOR_KEYS = new Set([
  'furColor',
  'furSecondaryColor',
  'outlineColor',
  'maskColor',
  'bellyBibColor',
  'calicoPatchColor',
  'earOuterColor',
  'earInnerColor',
  'eyeColorTop',
  'eyeColorBottom',
  'rightEyeColorTop',
  'rightEyeColorBottom',
  'pupilColor',
  'blushColor',
]);
const ALLOWED_SKIN_ENUMS = {
  pattern: new Set(['solid', 'bicolor', 'tuxedo', 'tabby', 'calico', 'siamese', 'shaded']),
  faceShape: new Set(['round', 'square', 'wide', 'fox', 'oval', 'yuumi']),
  earShape: new Set(['cat', 'round', 'tall', 'small', 'wide', 'folded', 'floppy', 'none']),
  pupilShape: new Set(['oval', 'round', 'slit', 'dot', 'star']),
  noseShape: new Set(['cat', 'round', 'wide', 'small', 'none']),
  mouthShape: new Set(['w', 'smile', 'flat', 'blep', 'none']),
  eyeCatchlightStyle: new Set(['none', 'single', 'double', 'star']),
};
const ALLOWED_SKIN_NUMBERS = {
  headWidth: [0.78, 1.32],
  eyeScale: [0.55, 1.45],
  bodyChubbiness: [0.8, 1.25],
};
const ALLOWED_SKIN_BOOLEANS = new Set(['eyeCatchlight', 'blushAlways']);
const ALLOWED_ACC_KEYS = new Set([
  'headTop',
  'headTopColor',
  'headTopAccent',
  'face',
  'neck',
  'neckColor',
  'neckAccent',
  'deskProp',
  'headset',
]);

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const RGBA_COLOR_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/;
const FRIEND_CODE_RE = /^[A-Z0-9-]{4,20}$/;
const UNSAFE_TEXT_RE = /<|>|https?:\/\/|data:image|javascript:|www\./i;

const DISPLAY_PREFIXES = {
  ragdoll: ['布偶小团', '海盐布偶', '云朵布偶', '蓝莓布偶', '棉花布偶'],
  calico: ['三花甜妹', '奶糖三花', '桃桃三花', '栗子三花', '橘汽三花'],
  black: ['小黑工友', '煤球工友', '墨墨小黑', '夜宵小黑', '闪电小黑'],
};

const BASE_TS = 1765641600000;
const OFFICIAL_CATS = [
  {
    id: 'official-01',
    displayName: '海盐布偶 · #01',
    breed: 'ragdoll',
    recipe: {
      skin: { furColor: '#f6f0e6', maskColor: '#9a897d', eyeColorTop: '#244b8f', eyeColorBottom: '#92d6ff', eyeCatchlightStyle: 'double' },
      accessories: { neck: 'winter-scarf' },
    },
    moodId: 'waiting_friday',
    petCount: 128,
    friendCode: 'MMY-0101',
    isOfficial: true,
    createdAt: BASE_TS + 12000,
  },
  {
    id: 'official-02',
    displayName: '奶糖三花 · #02',
    breed: 'calico',
    recipe: {
      skin: { furColor: '#fcfaf5', maskColor: '#ea9446', calicoPatchColor: '#4a3c35', eyeColorTop: '#b86b14', eyeColorBottom: '#ffd369', pupilShape: 'round' },
      accessories: { face: 'friday-shades' },
    },
    moodId: 'almost_offwork',
    petCount: 114,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 11000,
  },
  {
    id: 'official-03',
    displayName: '煤球工友 · #03',
    breed: 'black',
    recipe: {
      skin: { furColor: '#1d1a18', earInnerColor: '#f2b8c0', eyeColorTop: '#d89b1c', eyeColorBottom: '#ffe46b', eyeCatchlightStyle: 'double' },
      accessories: { deskProp: 'monday-coffee' },
    },
    moodId: 'coffee_saved',
    petCount: 109,
    friendCode: 'MMY-0303',
    isOfficial: true,
    createdAt: BASE_TS + 10000,
  },
  {
    id: 'official-04',
    displayName: '云朵布偶 · #04',
    breed: 'ragdoll',
    recipe: {
      skin: { furColor: '#faf4ea', maskColor: '#a69386', eyeColorTop: '#2f6ea8', eyeColorBottom: '#a6e3ff', eyeCatchlightStyle: 'star', headWidth: 1.06 },
      accessories: { headTop: 'xmas-antlers' },
    },
    moodId: 'need_pet',
    petCount: 96,
    friendCode: 'MMY-0404',
    isOfficial: true,
    createdAt: BASE_TS + 9000,
  },
  {
    id: 'official-05',
    displayName: '橘子汽水三花 · #05',
    breed: 'calico',
    recipe: {
      skin: { furColor: '#faf5ec', maskColor: '#ee9b48', calicoPatchColor: '#3f3834', faceShape: 'round', eyeColorTop: '#3e7f3a', eyeColorBottom: '#b8e878' },
      accessories: { headTop: 'sprout' },
    },
    moodId: 'no_burnout',
    petCount: 92,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 8000,
  },
  {
    id: 'official-06',
    displayName: '墨墨总监 · #06',
    breed: 'black',
    recipe: {
      skin: { furColor: '#242326', eyeColorTop: '#d4b838', eyeColorBottom: '#fff08a', pupilShape: 'slit' },
      accessories: { face: 'round-glasses', neck: 'bell-collar' },
    },
    moodId: 'typing_hard',
    petCount: 88,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 7000,
  },
  {
    id: 'official-07',
    displayName: '蓝莓布偶 · #07',
    breed: 'ragdoll',
    recipe: {
      skin: { furColor: '#f6f0e6', earShape: 'folded', eyeColorTop: '#245ab8', eyeColorBottom: '#96dcff', rightEyeColorTop: '#c27a1a', rightEyeColorBottom: '#ffd966' },
      accessories: { headTop: 'beret', headTopColor: '#e4d2b4', headTopAccent: '#e46835' },
    },
    moodId: 'cozy_fish',
    petCount: 83,
    friendCode: 'MMY-0707',
    isOfficial: true,
    createdAt: BASE_TS + 6000,
  },
  {
    id: 'official-08',
    displayName: '桃桃三花 · #08',
    breed: 'calico',
    recipe: {
      skin: { furColor: '#fdf8f0', blushAlways: true, blushColor: '#f79ab0', eyeColorTop: '#c47122', eyeColorBottom: '#ffc86e' },
      accessories: { face: 'heart-blush' },
    },
    moodId: 'payday_wish',
    petCount: 79,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 5000,
  },
  {
    id: 'official-09',
    displayName: '夜宵小黑 · #09',
    breed: 'black',
    recipe: {
      skin: { furColor: '#1a1816', earShape: 'cat', eyeColorTop: '#8cc830', eyeColorBottom: '#dcf668', eyeCatchlightStyle: 'double' },
      accessories: { neck: 'red-bowtie' },
    },
    moodId: 'quiet_focus',
    petCount: 74,
    friendCode: 'MMY-0909',
    isOfficial: true,
    createdAt: BASE_TS + 4000,
  },
  {
    id: 'official-10',
    displayName: '棉花布偶 · #10',
    breed: 'ragdoll',
    recipe: {
      skin: { furColor: '#f6f0e6', earShape: 'round', eyeColorTop: '#3276b8', eyeColorBottom: '#a8e4ff' },
      accessories: { headTop: 'fish-clip' },
    },
    moodId: 'nap_time',
    petCount: 68,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 3000,
  },
  {
    id: 'official-11',
    displayName: '栗子三花 · #11',
    breed: 'calico',
    recipe: {
      skin: { furColor: '#f5ead8', eyeColorTop: '#7a5230', eyeColorBottom: '#d8a674', mouthShape: 'smile' },
      accessories: { headTop: 'straw-hat' },
    },
    moodId: 'rainy_desk',
    petCount: 64,
    friendCode: 'MMY-1111',
    isOfficial: true,
    createdAt: BASE_TS + 2000,
  },
  {
    id: 'official-12',
    displayName: '闪电小黑 · #12',
    breed: 'black',
    recipe: {
      skin: { furColor: '#1b1817', earShape: 'wide', eyeColorTop: '#d49418', eyeColorBottom: '#ffe066', eyeCatchlightStyle: 'star' },
      accessories: { headset: true },
    },
    moodId: 'weekend_loading',
    petCount: 61,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 1000,
  },
];

function isSafeColor(val) {
  return typeof val === 'string' && (HEX_COLOR_RE.test(val.trim()) || RGBA_COLOR_RE.test(val.trim()));
}

function validateSquarePublishPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'invalid payload' };
  }
  const rawJson = JSON.stringify(body);
  if (rawJson.length > 4096) {
    return { ok: false, error: 'payload too large' };
  }
  if (UNSAFE_TEXT_RE.test(rawJson)) {
    return { ok: false, error: 'unsafe text or custom image rejected' };
  }

  for (const key of Object.keys(body)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
      return { ok: false, error: `unknown field: ${key}` };
    }
  }

  if (typeof body.breed !== 'string' || !ALLOWED_BREEDS.has(body.breed)) {
    return { ok: false, error: 'unsupported breed' };
  }
  if (typeof body.moodId !== 'string' || !ALLOWED_MOOD_IDS.has(body.moodId)) {
    return { ok: false, error: 'unsupported moodId' };
  }

  let friendCode = null;
  if (body.friendCode !== undefined && body.friendCode !== null && body.friendCode !== '') {
    if (typeof body.friendCode !== 'string') {
      return { ok: false, error: 'invalid friendCode' };
    }
    const cleanCode = body.friendCode.trim().toUpperCase();
    if (!FRIEND_CODE_RE.test(cleanCode)) {
      return { ok: false, error: 'invalid friendCode format' };
    }
    friendCode = cleanCode;
  }

  const cleanRecipe = { skin: {}, accessories: {} };
  if (body.recipe !== undefined) {
    if (!body.recipe || typeof body.recipe !== 'object' || Array.isArray(body.recipe)) {
      return { ok: false, error: 'invalid recipe' };
    }
    for (const key of Object.keys(body.recipe)) {
      if (!ALLOWED_RECIPE_KEYS.has(key)) {
        return { ok: false, error: `unknown recipe field: ${key}` };
      }
    }
    if (body.recipe.skin !== undefined) {
      if (!body.recipe.skin || typeof body.recipe.skin !== 'object' || Array.isArray(body.recipe.skin)) {
        return { ok: false, error: 'invalid recipe.skin' };
      }
      for (const [k, v] of Object.entries(body.recipe.skin)) {
        if (ALLOWED_SKIN_COLOR_KEYS.has(k)) {
          if (!isSafeColor(v)) return { ok: false, error: `invalid color: ${k}` };
          cleanRecipe.skin[k] = v.trim();
        } else if (ALLOWED_SKIN_ENUMS[k]) {
          if (typeof v !== 'string' || !ALLOWED_SKIN_ENUMS[k].has(v)) {
            return { ok: false, error: `invalid enum: ${k}` };
          }
          cleanRecipe.skin[k] = v;
        } else if (ALLOWED_SKIN_NUMBERS[k]) {
          const [lo, hi] = ALLOWED_SKIN_NUMBERS[k];
          if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) {
            return { ok: false, error: `invalid number: ${k}` };
          }
          cleanRecipe.skin[k] = v;
        } else if (ALLOWED_SKIN_BOOLEANS.has(k)) {
          if (typeof v !== 'boolean') return { ok: false, error: `invalid boolean: ${k}` };
          cleanRecipe.skin[k] = v;
        } else {
          return { ok: false, error: `unknown skin field: ${k}` };
        }
      }
    }
    if (body.recipe.accessories !== undefined) {
      if (!body.recipe.accessories || typeof body.recipe.accessories !== 'object' || Array.isArray(body.recipe.accessories)) {
        return { ok: false, error: 'invalid recipe.accessories' };
      }
      for (const [k, v] of Object.entries(body.recipe.accessories)) {
        if (!ALLOWED_ACC_KEYS.has(k)) {
          return { ok: false, error: `unknown accessory field: ${k}` };
        }
        if (k === 'headset') {
          if (typeof v !== 'boolean') return { ok: false, error: 'invalid headset' };
          cleanRecipe.accessories.headset = v;
        } else if (k === 'headTopColor' || k === 'headTopAccent' || k === 'neckColor' || k === 'neckAccent') {
          if (v !== undefined && v !== null) {
            if (!isSafeColor(v)) return { ok: false, error: `invalid accessory color: ${k}` };
            cleanRecipe.accessories[k] = v.trim();
          }
        } else {
          if (v === null) {
            cleanRecipe.accessories[k] = null;
          } else if (typeof v === 'string' && ALLOWED_ACCESSORY_IDS.has(v)) {
            cleanRecipe.accessories[k] = v;
          } else {
            return { ok: false, error: `unsupported accessory id: ${k}` };
          }
        }
      }
    }
  }

  return {
    ok: true,
    value: {
      breed: body.breed,
      moodId: body.moodId,
      recipe: cleanRecipe,
      friendCode,
    },
  };
}

function createCatSquareService({ salt = 'momoyu-square-default-salt-32-chars', allow } = {}) {
  const officialPets = new Map(OFFICIAL_CATS.map((c) => [c.id, c.petCount]));
  const userEntries = new Map(); // id -> entry
  const petCooldown = new Map(); // hash(salt+ip+device+catId) -> timestamp
  let seq = 1000;

  function hashKey(input) {
    return createHash('sha256').update(`${salt}:${input}`).digest('hex');
  }

  function makeDisplayName(breed) {
    seq += 1;
    const list = DISPLAY_PREFIXES[breed] || DISPLAY_PREFIXES.ragdoll;
    const prefix = list[seq % list.length];
    const num = String((seq * 37 + 123) % 10000).padStart(4, '0');
    return `${prefix} · #${num}`;
  }

  function list({ sort = 'popular', breed = 'all' } = {}) {
    const cleanBreed = ALLOWED_BREEDS.has(breed) ? breed : 'all';
    const cleanSort = sort === 'latest' ? 'latest' : 'popular';
    const all = [
      ...Array.from(userEntries.values()).map((e) => ({
        id: e.id,
        displayName: e.displayName,
        breed: e.breed,
        recipe: e.recipe,
        moodId: e.moodId,
        petCount: e.petCount,
        friendCode: e.friendCode,
        isOfficial: false,
        createdAt: e.createdAt,
      })),
      ...OFFICIAL_CATS.map((c) => ({
        ...c,
        petCount: officialPets.get(c.id) ?? c.petCount,
      })),
    ];
    const filtered = all.filter((item) => cleanBreed === 'all' || item.breed === cleanBreed);
    filtered.sort((a, b) => {
      if (cleanSort === 'latest') {
        if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt;
        return b.petCount - a.petCount;
      }
      if (b.petCount !== a.petCount) return b.petCount - a.petCount;
      return b.createdAt - a.createdAt;
    });
    return {
      ok: true,
      sort: cleanSort,
      breed: cleanBreed,
      total: filtered.length,
      items: filtered.slice(0, 60),
    };
  }

  function publish(body, clientKey) {
    if (allow && !allow(`sq:pub:${hashKey(clientKey).slice(0, 20)}`, 10, 60_000)) {
      return { status: 429, body: { ok: false, message: 'too many publish requests' } };
    }
    const validated = validateSquarePublishPayload(body);
    if (!validated.ok) {
      return { status: 400, body: { ok: false, message: validated.error } };
    }
    const id = `cat_${randomBytes(8).toString('hex')}`;
    const deleteToken = randomBytes(24).toString('hex');
    const displayName = makeDisplayName(validated.value.breed);
    const entry = {
      id,
      displayName,
      breed: validated.value.breed,
      recipe: validated.value.recipe,
      moodId: validated.value.moodId,
      petCount: 1,
      friendCode: validated.value.friendCode,
      isOfficial: false,
      createdAt: Date.now(),
      deleteTokenHash: hashKey(deleteToken),
    };
    if (userEntries.size >= 500) {
      const oldestKey = userEntries.keys().next().value;
      if (oldestKey) userEntries.delete(oldestKey);
    }
    userEntries.set(id, entry);
    return {
      status: 201,
      body: {
        ok: true,
        item: {
          id: entry.id,
          displayName: entry.displayName,
          breed: entry.breed,
          recipe: entry.recipe,
          moodId: entry.moodId,
          petCount: entry.petCount,
          friendCode: entry.friendCode,
          isOfficial: false,
          createdAt: entry.createdAt,
        },
        deleteToken,
      },
    };
  }

  function pet(body, clientKey) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { status: 400, body: { ok: false, message: 'invalid payload' } };
    }
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim().slice(0, 64) : '';
    if (!id || !/^[a-zA-Z0-9_-]{3,40}$/.test(id)) {
      return { status: 400, body: { ok: false, message: 'invalid cat id' } };
    }
    const existsOfficial = officialPets.has(id);
    const userEntry = userEntries.get(id);
    if (!existsOfficial && !userEntry) {
      return { status: 404, body: { ok: false, message: 'cat not found' } };
    }

    const bucketHash = hashKey(`${clientKey}|${deviceId}|${id}`).slice(0, 24);
    const now = Date.now();
    const lastAt = petCooldown.get(bucketHash) || 0;
    if (now - lastAt < 10_000) {
      const current = existsOfficial ? officialPets.get(id) : userEntry.petCount;
      return {
        status: 429,
        body: { ok: false, rateLimited: true, petCount: current, message: '小猫呼噜累啦，稍后再吸' },
      };
    }
    if (petCooldown.size >= 10_000) {
      for (const [k, ts] of petCooldown) {
        if (now - ts >= 10_000) petCooldown.delete(k);
      }
      if (petCooldown.size >= 10_000) petCooldown.clear();
    }
    petCooldown.set(bucketHash, now);

    if (existsOfficial) {
      const next = (officialPets.get(id) || 0) + 1;
      officialPets.set(id, next);
      return { status: 200, body: { ok: true, id, petCount: next } };
    }
    userEntry.petCount += 1;
    return { status: 200, body: { ok: true, id, petCount: userEntry.petCount } };
  }

  function unpublish(body, headerToken) {
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const token =
      (typeof body?.deleteToken === 'string' && body.deleteToken.trim()) ||
      (typeof headerToken === 'string' && headerToken.trim()) ||
      '';
    if (!id || !token) {
      return { status: 400, body: { ok: false, message: 'id and deleteToken required' } };
    }
    const entry = userEntries.get(id);
    if (!entry) {
      return { status: 404, body: { ok: false, message: 'cat not found' } };
    }
    if (hashKey(token) !== entry.deleteTokenHash) {
      return { status: 403, body: { ok: false, message: 'invalid deleteToken' } };
    }
    userEntries.delete(id);
    return { status: 200, body: { ok: true, deleted: true, id } };
  }

  return { list, publish, pet, unpublish };
}

module.exports = {
  OFFICIAL_CATS,
  ALLOWED_BREEDS,
  ALLOWED_MOOD_IDS,
  ALLOWED_ACCESSORY_IDS,
  validateSquarePublishPayload,
  createCatSquareService,
};
