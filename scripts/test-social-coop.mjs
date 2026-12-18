#!/usr/bin/env node
/**
 * Unit & integration tests for Momoyu #3 Social Coop features:
 * - src/social/coopProtocol.ts (cat_stack & gift_box zero-width wire framing, fallback, sticker orthogonality)
 * - src/social/partnerGiftBox.ts (1000-key ticket math, bonus tickets, 12-item catalog cross-check, persistence)
 * - src/social/blindBoxVisit.ts (remote fetch, 2.4s timeout/offline fallback, self/recent dedup, 60s visit payload)
 * - src/social/guestCatStage.ts (cat_stack parabola/headroom geometry, tap bounce, click slip-wobble, snapshot)
 * - src/social/dualPolaroid.ts (900x1200 3:4 layout, warm/seaside themes, stack/side-by-side poses, export paths)
 * - src/social/petFriendStage.ts (coop decode integration, gift try-on & polaroid capture actions, zero pinned:true)
 * - Static Safari 13-15 compatibility & geek-jargon audit across all 6 touched social modules.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    banner: { js: 'globalThis.__viteGlobStub = () => ({});' },
    define: { 'import.meta.glob': 'globalThis.__viteGlobStub' },
    loader: { '.webp': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri-and-vite-url',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub-tauri',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-tauri' }, () => ({
            contents:
              'export const invoke = async () => null; export const listen = async () => () => {}; export const emit = async () => {};',
            loader: 'js',
          }));
          build.onResolve({ filter: /\?url$/ }, (args) => ({
            path: args.path,
            namespace: 'stub-url',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-url' }, (args) => ({
            contents: `export default ${JSON.stringify(`stub://${args.path}`)};`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

function createMemoryStorage() {
  const map = new Map();
  return {
    map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

function makeFakeCanvasContext() {
  const texts = [];
  let fillRectCount = 0;
  let drawImageCount = 0;
  const ctx = {
    canvas: null,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    arcTo() {},
    ellipse() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    rect() {},
    clip() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    clearRect() {},
    fillRect() {
      fillRectCount += 1;
    },
    strokeRect() {},
    drawImage() {
      drawImageCount += 1;
    },
    fillText(str) {
      texts.push(String(str));
    },
    measureText(str) {
      return { width: String(str).length * 12 };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    _stats: () => ({ texts, fillRectCount, drawImageCount }),
  };
  return ctx;
}

function makeFakeCanvas(w = 360, h = 360) {
  const ctx = makeFakeCanvasContext();
  const classSet = new Set(['hidden']);
  const canvas = {
    width: w,
    height: h,
    style: {},
    dataset: {},
    parentElement: { clientWidth: w, clientHeight: h },
    classList: {
      add(c) {
        classSet.add(c);
      },
      remove(c) {
        classSet.delete(c);
      },
      contains(c) {
        return classSet.has(c);
      },
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: w, height: h, right: w, bottom: h };
    },
    getContext() {
      ctx.canvas = canvas;
      return ctx;
    },
    toDataURL() {
      return `data:image/png;base64,FAKE_${canvas.width}x${canvas.height}`;
    },
    toBlob(cb) {
      cb(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }));
    },
    _ctx: ctx,
  };
  return canvas;
}

test('coopProtocol: encodes/decodes cat_stack & gift_box with clean fallback and zero conflict with stickerProtocol', async () => {
  const coop = await loadTsModule('src/social/coopProtocol.ts');
  const sticker = await loadTsModule('src/stickers/stickerProtocol.ts');

  // 1. cat_stack without mood
  const stackWire = coop.encodeCoopMessage({ v: 1, t: 'cat_stack' });
  assert.equal(stackWire.kind, 'whisper');
  assert.ok(stackWire.fallbackText.startsWith('[双猫叠叠乐] '));
  assert.equal(stackWire.body.includes('{'), false, 'must never leak raw JSON to legacy clients');
  assert.ok(stackWire.body.length < 140, `cat_stack wire body should stay compact, got ${stackWire.body.length}`);
  assert.equal(coop.isCoopWireMessage(stackWire.kind, stackWire.body), true);

  const decodedStack = coop.decodeCoopMessage(stackWire.kind, stackWire.body);
  assert.ok(decodedStack);
  assert.equal(decodedStack.t, 'cat_stack');
  assert.equal(decodedStack.v, 1);
  assert.equal(decodedStack.mood, undefined);
  assert.equal(decodedStack.fallbackText, stackWire.fallbackText);

  // 2. cat_stack with Chinese mood
  const stackMoodWire = coop.encodeCoopMessage({ v: 1, t: 'cat_stack', mood: '准点下班' });
  const decodedMood = coop.decodeCoopMessage('whisper', stackMoodWire.body);
  assert.ok(decodedMood && decodedMood.t === 'cat_stack');
  assert.equal(decodedMood.mood, '准点下班');
  assert.match(decodedMood.fallbackText, /准点下班/);

  // Stripped zero-width still decodes cat_stack gracefully from readable fallback
  const strippedStack = coop.stripCoopWireMarker(stackMoodWire.body);
  assert.equal(strippedStack, stackMoodWire.fallbackText);
  const decodedPlainStack = coop.decodeCoopMessage('whisper', strippedStack);
  assert.ok(decodedPlainStack && decodedPlainStack.t === 'cat_stack');
  assert.equal(decodedPlainStack.mood, '准点下班');

  // 3. gift_box round-trip across all rarities and slots
  const samples = [
    { itemId: 'sprout', itemName: '幸运小发芽', rarity: 'common', slot: 'headTop' },
    { itemId: 'friday-shades', itemName: '周五摸鱼小墨镜', rarity: 'rare', slot: 'face' },
    { itemId: 'winter-scarf', itemName: '冬至暖围巾', rarity: 'rare', slot: 'neck' },
    { itemId: 'xmas-antlers', itemName: '圣诞小鹿角', rarity: 'epic', slot: 'headTop' },
  ];
  for (const s of samples) {
    const wire = coop.encodeCoopMessage({ v: 1, t: 'gift_box', ...s });
    assert.equal(wire.kind, 'whisper');
    assert.equal(wire.body.includes('{'), false);
    assert.ok(wire.fallbackText.includes(`「${s.itemName}」`));
    assert.ok(wire.body.length < 150, `gift_box wire body should stay compact, got ${wire.body.length}`);

    const decoded = coop.decodeCoopMessage(wire.kind, wire.body);
    assert.ok(decoded && decoded.t === 'gift_box');
    assert.equal(decoded.itemId, s.itemId);
    assert.equal(decoded.itemName, s.itemName);
    assert.equal(decoded.rarity, s.rarity);
    assert.equal(decoded.slot, s.slot);
    assert.equal(decoded.fallbackText, wire.fallbackText);

    // Must never false-positive as a sticker
    assert.equal(sticker.decodeStickerMessage(wire.kind, wire.body), null);
  }

  // 4. Orthogonality with stickerProtocol and regular whispers
  assert.equal(sticker.decodeStickerMessage(stackWire.kind, stackWire.body), null);
  const stickerWire = sticker.encodeStickerWireMessage('12');
  assert.equal(coop.decodeCoopMessage(stickerWire.kind, stickerWire.body), null);
  assert.equal(coop.isCoopWireMessage('whisper', '喝杯冰美式歇五分钟？'), false);
});

test('partnerGiftBox: 1000-key ticket accounting, bonus tickets, persistence isolation & 12-item catalog integrity', async () => {
  const giftMod = await loadTsModule('src/social/partnerGiftBox.ts');
  const coop = await loadTsModule('src/social/coopProtocol.ts');

  // 1. Verify all 12 pool items exist in real ACCESSORY_CATALOG with matching slots AND 2D rendering support
  assert.equal(giftMod.PARTNER_GIFT_POOL.length, 12);
  const wardrobeSrc = fs.readFileSync(path.join(repoRoot, 'src/wardrobeAccessories.ts'), 'utf8');
  const catalogBlock = wardrobeSrc.slice(
    wardrobeSrc.indexOf('export const ACCESSORY_CATALOG'),
    wardrobeSrc.indexOf('export function getAccessoryMeta'),
  );
  const catalogMap = new Map();
  const entryRe = /id:\s*'([^']+)'[\s\S]{0,120}?slot:\s*'(headTop|face|neck)'/g;
  let m;
  while ((m = entryRe.exec(catalogBlock)) !== null) {
    catalogMap.set(m[1], m[2]);
  }
  const seenGiftIds = new Set();
  for (const item of giftMod.PARTNER_GIFT_POOL) {
    assert.equal(seenGiftIds.has(item.itemId), false, `duplicate gift id ${item.itemId}`);
    seenGiftIds.add(item.itemId);
    assert.ok(catalogMap.has(item.itemId), `gift itemId "${item.itemId}" missing from ACCESSORY_CATALOG`);
    assert.equal(
      catalogMap.get(item.itemId),
      item.slot,
      `gift "${item.itemId}" slot mismatch with ACCESSORY_CATALOG`,
    );
    // Ensure 2D drawer handles this id
    const draw2dSection = wardrobeSrc.slice(wardrobeSrc.indexOf('2D Canvas Vector & Sticker Overlay'));
    assert.ok(
      draw2dSection.includes(`'${item.itemId}'`),
      `gift "${item.itemId}" must be rendered in 2D accessory layer`,
    );
  }

  // 2. Ticket math & persistence isolation (never mutates momoyu_solo_rewards_v2)
  const storage = createMemoryStorage();
  storage.setItem('momoyu_solo_rewards_v2', JSON.stringify({ version: 2, totalKeys: 2450, pendingBoxes: [] }));

  const p0 = giftMod.getPartnerGiftProgress(999, { storage });
  assert.equal(p0.availableTickets, 0);
  assert.equal(p0.keysToNextTicket, 1);

  const p2 = giftMod.getPartnerGiftProgress(2450, { storage });
  assert.equal(p2.earnedTickets, 2);
  assert.equal(p2.availableTickets, 2);
  assert.equal(p2.inCycleKeys, 450);

  const spend1 = giftMod.spendTicketAndRollGift(2450, '奶糖三花', {
    storage,
    rng: () => 0.92, // epic tier
    now: 1700000000000,
  });
  assert.equal(spend1.ok, true);
  assert.ok(spend1.gift);
  assert.equal(spend1.gift.rarity, 'epic');
  assert.equal(spend1.progress.spentTickets, 1);
  assert.equal(spend1.progress.availableTickets, 1);
  assert.ok(spend1.wireMessage);

  // Wire message decodes cleanly back to the rolled gift
  const decoded = coop.decodeCoopMessage(spend1.wireMessage.kind, spend1.wireMessage.body);
  assert.ok(decoded && decoded.t === 'gift_box');
  assert.equal(decoded.itemId, spend1.gift.itemId);
  assert.equal(decoded.slot, spend1.gift.slot);

  const spend2 = giftMod.spendTicketAndRollGift(2450, '煤球工友', {
    storage,
    rng: () => 0.2, // common tier
    now: 1700000001000,
  });
  assert.equal(spend2.ok, true);
  assert.equal(spend2.progress.availableTickets, 0);

  // Third spend rejected when 0 tickets left
  const spend3 = giftMod.spendTicketAndRollGift(2450, '煤球工友', { storage });
  assert.equal(spend3.ok, false);
  assert.equal(spend3.reason, 'no_ticket');

  // Bonus ticket injection enables preview / testing roll
  giftMod.grantPartnerGiftBonusTickets(1, storage);
  const spendBonus = giftMod.spendTicketAndRollGift(2450, '海盐布偶', {
    storage,
    rng: () => 0.65,
    now: 1700000002000,
  });
  assert.equal(spendBonus.ok, true);
  assert.equal(spendBonus.progress.availableTickets, 0);

  // soloRewards key untouched!
  assert.equal(
    storage.getItem('momoyu_solo_rewards_v2'),
    JSON.stringify({ version: 2, totalKeys: 2450, pendingBoxes: [] }),
  );
  assert.ok(storage.getItem(giftMod.PARTNER_GIFT_STORAGE_KEY));

  // 3. Receive + list + mark tried on
  const rec = giftMod.recordReceivedPartnerGift(
    {
      senderName: '云朵布偶',
      senderId: 'PET_CLOUD',
      itemId: 'beret',
      itemName: '法式奶油贝雷帽',
      rarity: 'rare',
      slot: 'headTop',
    },
    { storage, now: 1700000005000 },
  );
  assert.equal(rec.triedOn, false);
  const listBefore = giftMod.listReceivedPartnerGifts({ storage });
  assert.equal(listBefore.length, 1);
  assert.equal(listBefore[0].itemId, 'beret');
  assert.equal(giftMod.markReceivedPartnerGiftTriedOn(rec.id, { storage }), true);
  assert.equal(giftMod.listReceivedPartnerGifts({ storage })[0].triedOn, true);
});

test('blindBoxVisit: remote draw, self & recent dedup, 2.4s timeout/offline official fallback, 60s visit payload', async () => {
  const bb = await loadTsModule('src/social/blindBoxVisit.ts');
  assert.equal(bb.OFFICIAL_BLINDBOX_FALLBACK.length, 12);

  const storage = createMemoryStorage();

  // 1. Timeout / offline automatically falls back to official 12 showcase cats
  const offlineRes = await bb.drawBlindBoxVisitor({
    storage,
    timeoutMs: 60,
    rng: () => 0.0,
    fetcher: () => new Promise(() => {}), // hangs forever -> triggers timeout fallback
  });
  assert.equal(offlineRes.fromRemote, false);
  assert.equal(offlineRes.visitor.isOfficial, true);
  assert.equal(offlineRes.visitor.visitDurationMs, 60_000);
  assert.ok(offlineRes.visitor.moodLabel.length > 0);
  assert.equal(bb.getRecentBlindBoxHistory({ storage }).length, 1);

  // 2. Remote list draw excludes self (myCatId & myFriendCode) and avoids recently drawn cats
  const storage2 = createMemoryStorage();
  const remoteCats = [
    {
      id: 'my-own-cat',
      displayName: '我自己的布偶 · #0001',
      breed: 'ragdoll',
      recipe: { skin: {}, accessories: {} },
      moodId: 'waiting_friday',
      petCount: 10,
      friendCode: 'MY-SELF-01',
      isOfficial: false,
      createdAt: 1000,
    },
    {
      id: 'cat-a',
      displayName: '海盐布偶 · #1001',
      breed: 'ragdoll',
      recipe: { skin: {}, accessories: { headTop: 'beret' } },
      moodId: 'coffee_saved',
      petCount: 22,
      friendCode: 'MMY-AAAA',
      isOfficial: false,
      createdAt: 2000,
    },
    {
      id: 'cat-b',
      displayName: '三花甜妹 · #1002',
      breed: 'calico',
      recipe: { skin: {}, accessories: { face: 'friday-shades' } },
      moodId: 'no_burnout',
      petCount: 30,
      friendCode: null,
      isOfficial: false,
      createdAt: 3000,
    },
    {
      id: 'cat-c',
      displayName: '煤球工友 · #1003',
      breed: 'black',
      recipe: { skin: {}, accessories: { neck: 'winter-scarf' } },
      moodId: 'almost_offwork',
      petCount: 18,
      friendCode: 'MMY-CCCC',
      isOfficial: false,
      createdAt: 4000,
    },
  ];
  const mockFetcher = async () => ({ items: remoteCats, fromRemote: true });

  const drawnIds = [];
  for (let i = 0; i < 3; i += 1) {
    const res = await bb.drawBlindBoxVisitor({
      storage: storage2,
      myCatId: 'my-own-cat',
      myFriendCode: 'MY-SELF-01',
      fetcher: mockFetcher,
      rng: () => 0.0,
      now: 1700000000000 + i * 1000,
    });
    assert.notEqual(res.visitor.id, 'my-own-cat', 'must never draw self cat');
    assert.equal(res.fromRemote, true);
    drawnIds.push(res.visitor.id);
  }
  assert.equal(new Set(drawnIds).size, 3, '3 consecutive draws must visit 3 distinct cats without repeat');

  // 4th draw relaxes cleanly without repeating the immediately previous cat
  const fourth = await bb.drawBlindBoxVisitor({
    storage: storage2,
    myCatId: 'my-own-cat',
    fetcher: mockFetcher,
    rng: () => 0.0,
  });
  assert.notEqual(fourth.visitor.id, drawnIds[2], 'relaxed draw must still avoid immediate back-to-back repeat');

  const visitPayload = bb.buildBlindBoxVisitPayload(fourth.visitor, 'cat_stack');
  assert.equal(visitPayload.kind, 'cat_stack');
  assert.equal(visitPayload.durationMs, 60_000);
  assert.equal(visitPayload.senderId, `blindbox:${fourth.visitor.id}`);
  assert.equal(bb.canAddBlindBoxFriend({ friendCode: 'MMY-AAAA' }), true);
  assert.equal(bb.canAddBlindBoxFriend({ friendCode: null }), false);
});

test('GuestCatStage: cat_stack headroom safety across canvas sizes, outgoing mirror, click wobble & dual snapshot', async () => {
  const stageMod = await loadTsModule('src/social/guestCatStage.ts');

  assert.equal(stageMod.resolveGuestVisitKind('cat_stack'), 'cat_stack');
  assert.ok(stageMod.getVisitDurationMs('cat_stack', 'incoming') >= 10000);
  assert.ok(stageMod.getVisitDurationMs('cat_stack', 'outgoing') >= 10000);

  // Geometry headroom check across tiny to large canvases & all animation phases
  const sizes = [
    [120, 120, 0.55],
    [252, 264, 0.7],
    [360, 360, 1.0],
    [420, 440, 1.15],
  ];
  for (const [w, h, scale] of sizes) {
    for (const elapsedMs of [0, 350, 700, 1200, 5000, 13600]) {
      const pose = stageMod.computeCatStackPose({
        w,
        h,
        scale,
        elapsedMs,
        durationMs: 14000,
        now: 1000 + elapsedMs,
        bounceElapsedMs: elapsedMs === 5000 ? 90 : undefined,
        wobbleElapsedMs: elapsedMs === 5000 ? 400 : undefined,
      });
      assert.ok(
        pose.topMostY >= 0,
        `cat_stack topMostY=${pose.topMostY} clipped top edge on ${w}x${h} @ ${elapsedMs}ms`,
      );
      assert.ok(pose.badgeY >= 12, `cat_stack badgeY=${pose.badgeY} clipped top edge on ${w}x${h}`);
      if (elapsedMs === 5000) {
        assert.equal(pose.wobbling, true);
      }
    }
  }

  // Live GuestCatStage instance check (incoming playVisit, outgoing mirror, tap bounce, click slip-wobble)
  const prevWin = globalThis.window;
  let rafCb = null;
  globalThis.window = {
    devicePixelRatio: 1,
    requestAnimationFrame(cb) {
      rafCb = cb;
      return 1;
    },
    cancelAnimationFrame() {
      rafCb = null;
    },
  };
  try {
    const canvas = makeFakeCanvas(360, 360);
    const hostReactions = [];
    const stage = new stageMod.GuestCatStage(canvas, {
      onHostReaction: (r) => hostReactions.push(r),
    });

    assert.equal(stage.getActiveDualCatSnapshot().active, false);

    stage.playVisit({
      kind: 'cat_stack',
      sender: '奶糖三花',
      breed: 'calico',
      direction: 'incoming',
      durationMs: 60_000,
    });
    const snap = stage.getActiveDualCatSnapshot();
    assert.equal(snap.active, true);
    assert.equal(snap.kind, 'cat_stack');
    assert.equal(snap.isStacked, true);
    assert.equal(snap.guestBreed, 'calico');
    assert.equal(snap.guestName, '奶糖三花');
    assert.ok(snap.remainingMs > 50_000);

    // Step one frame so lastGuestCenterX/Y is populated
    if (rafCb) rafCb();
    stage.notifyHostKeyTap();

    // Outgoing mirror visit also enters stacked mode
    stage.playOutgoingMirrorVisit({
      kind: 'cat_stack',
      targetName: '煤球工友',
      targetBreed: 'black',
    });
    const outSnap = stage.getActiveDualCatSnapshot();
    assert.equal(outSnap.active, true);
    assert.equal(outSnap.isStacked, true);
    assert.equal(outSnap.direction, 'outgoing');
    assert.equal(outSnap.guestBreed, 'black');
    if (rafCb) rafCb();

    // Clicking the stacked guest cat triggers hilarious slip-wobble without dismissing the visit
    const clickHit = stage.tryHandleClientClick(stage.lastGuestCenterX, stage.lastGuestCenterY);
    assert.equal(clickHit.hit, true);
    assert.equal(clickHit.kind, 'cat_stack');
    assert.equal(clickHit.wobbleTriggered, true);
    assert.equal(stage.getActiveDualCatSnapshot().active, true);
    assert.ok(hostReactions.includes('curious'));
    stage.clear();
  } finally {
    globalThis.window = prevWin;
  }
});

test('dualPolaroid: strict 900x1200 (3:4), warm & seaside themes, side_by_side & cat_stack poses, and export paths', async () => {
  const pol = await loadTsModule('src/social/dualPolaroid.ts');

  assert.equal(pol.DUAL_POLAROID_WIDTH, 900);
  assert.equal(pol.DUAL_POLAROID_HEIGHT, 1200);

  // Verify layout geometry invariants
  const stackLayout = pol.computeDualPolaroidLayout('cat_stack');
  assert.equal(stackLayout.width / stackLayout.height, 0.75);
  assert.ok(
    stackLayout.guestBox.y >= stackLayout.photoWindow.y + 20,
    'stacked guest cat must stay cleanly inside photo window top edge',
  );
  assert.ok(
    stackLayout.guestBox.y < stackLayout.hostBox.y,
    'stacked guest cat must sit above host cat',
  );

  const sideLayout = pol.computeDualPolaroidLayout('side_by_side');
  assert.ok(
    sideLayout.hostBox.x + sideLayout.hostBox.w <= sideLayout.guestBox.x + 24,
    'side-by-side cats should sit horizontally beside each other without overlapping faces',
  );

  // Mock document for canvas creation in Node
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  let downloadedHref = '';
  let downloadedName = '';
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') return makeFakeCanvas(900, 1200);
      if (tag === 'a') {
        return {
          href: '',
          download: '',
          rel: '',
          click() {
            downloadedHref = this.href;
            downloadedName = this.download;
          },
          remove() {},
        };
      }
      throw new Error(`Unexpected tag ${tag}`);
    },
    body: { appendChild() {} },
  };
  globalThis.window = {};

  try {
    const fakeLoader = async () => ({ width: 256, height: 256, naturalWidth: 256, naturalHeight: 256 });
    const fakePortrait = (spec) => `data:image/png;base64,CAT_${spec.breedId}`;

    // 1. Warm + side_by_side
    const warmCanvas = await pol.renderDualCatPolaroidCanvas({
      host: { breedId: 'ragdoll', name: '糯米团' },
      guest: { breedId: 'calico', name: '奶糖三花' },
      theme: 'warm',
      pose: 'side_by_side',
      moodLabel: '默默等周五',
      imageLoader: fakeLoader,
      portraitRenderer: fakePortrait,
    });
    assert.equal(warmCanvas.width, 900);
    assert.equal(warmCanvas.height, 1200);
    const warmStats = warmCanvas._ctx._stats();
    assert.ok(warmStats.fillRectCount > 100, 'real QR code & backdrop should draw modules');
    assert.ok(warmStats.drawImageCount >= 2, 'should draw both host & guest portraits');
    assert.ok(warmStats.texts.some((t) => t.includes('摸摸鱼 · 工位双猫留念')));
    assert.ok(warmStats.texts.some((t) => t.includes('糯米团')));
    assert.ok(warmStats.texts.some((t) => t.includes('奶糖三花')));

    // 2. Seaside + cat_stack
    const seaCanvas = await pol.renderDualCatPolaroidCanvas({
      host: { breedId: 'black', name: '黑米' },
      guest: { breedId: 'ragdoll', name: '海盐布偶' },
      theme: 'seaside',
      pose: 'cat_stack',
      imageLoader: fakeLoader,
      portraitRenderer: fakePortrait,
    });
    assert.equal(seaCanvas.width, 900);
    assert.equal(seaCanvas.height, 1200);
    assert.ok(seaCanvas._ctx._stats().texts.some((t) => t.includes('叠叠乐')));

    // 3. Live stage canvas overlay mode
    const liveCanvas = makeFakeCanvas(420, 440);
    const overlayCanvas = await pol.renderDualCatPolaroidCanvas({
      host: { breedId: 'black', name: '黑米' },
      guest: { breedId: 'calico', name: '三花' },
      theme: 'warm',
      pose: 'cat_stack',
      liveStageCanvas: liveCanvas,
    });
    assert.equal(overlayCanvas.width, 900);
    assert.equal(overlayCanvas.height, 1200);
    assert.ok(overlayCanvas._ctx._stats().drawImageCount >= 1);

    // 4. Tauri export save & copy + browser download fallback
    const invoked = [];
    const saveRes = await pol.exportDualCatPolaroidPng({
      host: { breedId: 'ragdoll', name: '糯米团' },
      guest: { breedId: 'black', name: '煤球' },
      action: 'save',
      filename: 'test-dual.png',
      imageLoader: fakeLoader,
      portraitRenderer: fakePortrait,
      invokeCommand: async (cmd, args) => {
        invoked.push({ cmd, args });
        return '/tmp/test-dual.png';
      },
    });
    assert.equal(saveRes.mode, 'tauri_save');
    assert.equal(saveRes.path, '/tmp/test-dual.png');
    assert.equal(invoked[0].cmd, 'skill_save_png');

    const copyRes = await pol.exportDualCatPolaroidPng({
      host: { breedId: 'ragdoll', name: '糯米团' },
      guest: { breedId: 'black', name: '煤球' },
      action: 'copy',
      imageLoader: fakeLoader,
      portraitRenderer: fakePortrait,
      invokeCommand: async (cmd, args) => {
        invoked.push({ cmd, args });
        return true;
      },
    });
    assert.equal(copyRes.mode, 'tauri_copy');
    assert.equal(invoked[1].cmd, 'skill_copy_png');

    const browserRes = await pol.exportDualCatPolaroidPng({
      host: { breedId: 'ragdoll', name: '糯米团' },
      guest: { breedId: 'black', name: '煤球' },
      action: 'save',
      filename: 'browser-dual.png',
      imageLoader: fakeLoader,
      portraitRenderer: fakePortrait,
    });
    assert.equal(browserRes.mode, 'browser_download');
    assert.equal(downloadedName, 'browser-dual.png');
    assert.ok(downloadedHref.startsWith('data:image/png;base64,'));
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }
});

test('petFriendStage: decodes cat_stack & gift_box wires, exposes polaroid capture & gift try-on, zero pinned:true', async () => {
  const coop = await loadTsModule('src/social/coopProtocol.ts');
  const giftMod = await loadTsModule('src/social/partnerGiftBox.ts');
  const bb = await loadTsModule('src/social/blindBoxVisit.ts');
  const stageSrc = fs.readFileSync(path.join(repoRoot, 'src/social/petFriendStage.ts'), 'utf8');
  assert.doesNotMatch(stageSrc, /pinned:\s*true/, 'petFriendStage.ts must never contain pinned:true');

  // Lightweight DOM harness to test petFriendStage integration end-to-end
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLocalStorage = globalThis.localStorage;
  const storage = createMemoryStorage();
  const makeEl = (tag = 'div') => {
    const classes = new Set();
    const listeners = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      type: '',
      textContent: '',
      innerHTML: '',
      offsetWidth: 100,
      children,
      classList: {
        add(c) {
          classes.add(c);
        },
        remove(c) {
          classes.delete(c);
        },
        contains(c) {
          return classes.has(c);
        },
      },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      appendChild(child) {
        children.push(child);
        return child;
      },
      querySelectorAll() {
        return [];
      },
      click() {
        const list = listeners.get('click') || [];
        list.forEach((fn) => fn({ stopPropagation() {} }));
      },
    };
    return el;
  };

  const bubble = makeEl('div');
  bubble.classList.add('hidden');
  const iconEl = makeEl('div');
  const textEl = makeEl('div');
  const actionsEl = makeEl('div');
  const closeBtn = makeEl('button');
  const unreadBadge = makeEl('button');
  unreadBadge.classList.add('hidden');
  const unreadCountEl = makeEl('span');
  const guestCanvas = makeFakeCanvas(360, 360);

  const elementsById = {
    'friend-interaction-bubble': bubble,
    'friend-bubble-icon': iconEl,
    'friend-bubble-text': textEl,
    'friend-bubble-actions': actionsEl,
    'btn-friend-bubble-close': closeBtn,
    'momoyu-unread-badge': unreadBadge,
    'momoyu-unread-count': unreadCountEl,
    'guest-cat-canvas': guestCanvas,
  };

  globalThis.localStorage = storage;
  globalThis.document = {
    getElementById(id) {
      return elementsById[id] || null;
    },
    createElement(tag) {
      return makeEl(tag);
    },
  };
  globalThis.window = {
    localStorage: storage,
    devicePixelRatio: 1,
    setTimeout() {
      return 1;
    },
    clearTimeout() {},
    requestAnimationFrame() {
      return 1;
    },
    cancelAnimationFrame() {},
    addEventListener() {},
    dispatchEvent() {},
  };

  try {
    const pfs = await loadTsModule('src/social/petFriendStage.ts');
    const capturedSnapshots = [];
    const triedOnGifts = [];
    const ctrl = await pfs.initPetFriendStage({
      getTarget: () => ({ target: null, is3d: false }),
      isPrivacyActive: () => false,
      onCaptureDualPolaroid: (snap) => capturedSnapshots.push(snap),
      onTryEquipPartnerGift: (gift) => {
        triedOnGifts.push(gift);
      },
    });

    // 1. Incoming cat_stack wire over kind:'whisper'
    const stackWire = coop.encodeCoopMessage({ v: 1, t: 'cat_stack', mood: '陪你冲刺' });
    ctrl.triggerVisit({
      kind: stackWire.kind,
      sender: '海盐布偶',
      senderId: 'PET_SALT',
      breed: 'ragdoll',
      body: stackWire.body,
    });
    assert.match(textEl.textContent, /叠叠乐/);
    assert.equal(ctrl.getActiveDualCatSnapshot().isStacked, true);
    const snapBtn = actionsEl.children.find((b) => b.textContent.includes('合影'));
    assert.ok(snapBtn, 'cat_stack bubble must include 📷 合影 button');
    snapBtn.click();
    assert.equal(capturedSnapshots.length, 1);
    assert.equal(capturedSnapshots[0].isStacked, true);
    assert.equal(capturedSnapshots[0].guestBreed, 'ragdoll');

    // 2. Incoming gift_box wire over kind:'whisper'
    const giftWire = coop.encodeCoopMessage({
      v: 1,
      t: 'gift_box',
      itemId: 'straw-hat',
      itemName: '夏日海风草帽',
      rarity: 'rare',
      slot: 'headTop',
    });
    ctrl.triggerVisit({
      kind: giftWire.kind,
      sender: '奶糖三花',
      senderId: 'PET_CALICO',
      breed: 'calico',
      body: giftWire.body,
    });
    assert.match(textEl.textContent, /夏日海风草帽/);
    const received = giftMod.listReceivedPartnerGifts({ storage });
    assert.equal(received.length, 1);
    assert.equal(received[0].itemId, 'straw-hat');

    const tryBtn = actionsEl.children.find((b) => b.textContent === '试戴');
    assert.ok(tryBtn, 'gift_box bubble must include 试戴 button');
    const hugBtn = actionsEl.children.find((b) => b.textContent === '回礼贴贴');
    assert.ok(hugBtn, 'gift_box bubble must include 回礼贴贴 button');
    tryBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(triedOnGifts.length, 1);
    assert.equal(triedOnGifts[0].itemId, 'straw-hat');
    assert.equal(giftMod.listReceivedPartnerGifts({ storage })[0].triedOn, true);

    // 3. Blind box one-click visit
    ctrl.triggerBlindBoxVisit(bb.OFFICIAL_BLINDBOX_FALLBACK[0], 'cat_stack');
    const bbSnap = ctrl.getActiveDualCatSnapshot();
    assert.equal(bbSnap.active, true);
    assert.equal(bbSnap.isStacked, true);
    assert.ok(bbSnap.remainingMs > 50_000);
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.localStorage = prevLocalStorage;
  }
});

test('static audit: Safari 13-15 syntax compatibility & zero forbidden geek words across social coop modules', () => {
  const targetFiles = [
    'src/social/coopProtocol.ts',
    'src/social/partnerGiftBox.ts',
    'src/social/blindBoxVisit.ts',
    'src/social/dualPolaroid.ts',
    'src/social/guestCatStage.ts',
    'src/social/petFriendStage.ts',
  ];

  const forbiddenApis = [
    ['Object.hasOwn', /\bObject\.hasOwn\b/],
    ['.at(', /\.at\s*\(/],
    ['Array.prototype.findLast', /\.findLast(Index)?\s*\(/],
    ['Array immutable copy methods', /\.(toSorted|toReversed|toSpliced)\s*\(/],
    ['Array.prototype.with', /\.with\s*\(/],
    ['Object/Map.groupBy', /\.groupBy\s*\(/],
    ['Promise.any', /\bPromise\.any\b/],
    ['Promise.withResolvers', /\bPromise\.withResolvers\b/],
    ['String.prototype.replaceAll', /\.replaceAll\s*\(/],
    ['structuredClone', /\bstructuredClone\b/],
    ['crypto.randomUUID', /\.randomUUID\b/],
    ['AbortSignal.timeout/any', /\bAbortSignal\.(timeout|any)\b/],
    ['OffscreenCanvas', /\bOffscreenCanvas\b/],
    ['createImageBitmap', /\bcreateImageBitmap\b/],
    ['ctx.roundRect', /\bctx\.roundRect\s*\(/],
    ['ctx.reset', /\bctx\.reset\s*\(/],
    ['RegExp lookbehind', /\(\?<[=!]/],
  ];

  const violations = [];
  for (const rel of targetFiles) {
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const lines = src.split(/\r?\n/);
    for (const [label, re] of forbiddenApis) {
      lines.forEach((line, idx) => {
        // Ignore comments when checking syntax APIs
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        if (re.test(line)) {
          violations.push(`${rel}:${idx + 1} uses unsupported Safari 13-15 API [${label}]: ${trimmed}`);
        }
      });
    }
  }
  assert.deepEqual(violations, []);

  // Ensure new user-facing string literals avoid geek jargon
  const forbiddenUiWords = ['Ed25519', 'Schema', 'Layer A', 'Layer B', 'Layer C', 'OTA', 'SHA-256', '热更', '冷启动', '防刷', '哈希'];
  for (const rel of ['src/social/coopProtocol.ts', 'src/social/partnerGiftBox.ts', 'src/social/blindBoxVisit.ts', 'src/social/dualPolaroid.ts']) {
    const raw = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const noComments = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const word of forbiddenUiWords) {
      assert.equal(noComments.includes(word), false, `forbidden geek word "${word}" in ${rel}`);
    }
  }
});
