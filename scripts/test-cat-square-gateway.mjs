#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { startGateway } = require('../server/gateway.cjs');
const { OFFICIAL_CATS, validateSquarePublishPayload } = require('../server/catSquare.cjs');

async function main() {
  // 1) Official 12 showcase cats: strictly 4 ragdoll + 4 calico + 4 black, alternating
  assert.equal(OFFICIAL_CATS.length, 12, 'must have 12 official showcase cats');
  const breedCounts = { ragdoll: 0, calico: 0, black: 0 };
  const expectedCycle = ['ragdoll', 'calico', 'black'];
  const moodSet = new Set();
  OFFICIAL_CATS.forEach((cat, idx) => {
    assert.ok(cat.breed in breedCounts, `forbidden breed in official cats: ${cat.breed}`);
    assert.equal(cat.breed, expectedCycle[idx % 3], `official cat #${idx + 1} must follow ragdoll->calico->black cycle`);
    breedCounts[cat.breed] += 1;
    moodSet.add(cat.moodId);
  });
  assert.deepEqual(breedCounts, { ragdoll: 4, calico: 4, black: 4 });
  assert.equal(moodSet.size, 12, 'official 12 cats should cover all 12 whitelisted moods');

  // 2) Unit-level strict schema validation tests
  assert.equal(
    validateSquarePublishPayload({
      breed: 'ragdoll',
      moodId: 'waiting_friday',
      recipe: { skin: { furColor: '#f6f0e6' }, accessories: { neck: 'winter-scarf' } },
    }).ok,
    true,
  );
  // Reject unknown fields / free text / petName
  assert.equal(
    validateSquarePublishPayload({
      breed: 'ragdoll',
      moodId: 'waiting_friday',
      petName: '广告微信12345',
    }).ok,
    false,
  );
  // Reject custom image dataUrl / customParts2D / customSticker
  assert.equal(
    validateSquarePublishPayload({
      breed: 'calico',
      moodId: 'no_burnout',
      recipe: { customParts2D: { head: { croppedDataUrl: 'data:image/png;base64,AAAA' } } },
    }).ok,
    false,
  );
  assert.equal(
    validateSquarePublishPayload({
      breed: 'calico',
      moodId: 'no_burnout',
      recipe: { accessories: { customSticker: { dataUrl: 'data:image/png;base64,AAAA' } } },
    }).ok,
    false,
  );
  // Reject non-three-breed cats (orange-tabby / tuxedo / siamese)
  for (const forbidden of ['orange-tabby', 'tuxedo', 'siamese']) {
    assert.equal(
      validateSquarePublishPayload({ breed: forbidden, moodId: 'waiting_friday' }).ok,
      false,
      `should reject ${forbidden}`,
    );
  }
  // Reject non-whitelisted moodId
  assert.equal(
    validateSquarePublishPayload({ breed: 'black', moodId: 'custom_free_text' }).ok,
    false,
  );
  // Reject HTML / external URL injection
  assert.equal(
    validateSquarePublishPayload({
      breed: 'black',
      moodId: 'quiet_focus',
      friendCode: '<script>alert(1)</script>',
    }).ok,
    false,
  );
  assert.equal(
    validateSquarePublishPayload({
      breed: 'black',
      moodId: 'quiet_focus',
      friendCode: 'https://evil.example',
    }).ok,
    false,
  );

  // 3) Live HTTP gateway end-to-end test (no Postgres required for square routes)
  const gw = await startGateway({
    pool: null,
    port: 0,
    host: '127.0.0.1',
    salt: 'test-salt-for-momoyu-cat-square-phase2-32bytes',
  });

  try {
    // GET /black-cat/square/list
    const listRes = await fetch(`${gw.url}/black-cat/square/list?sort=popular&breed=all`, {
      headers: { Origin: 'https://momoyu.dianmm.site' },
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.headers.get('access-control-allow-origin'), 'https://momoyu.dianmm.site');
    const listData = await listRes.json();
    assert.equal(listData.ok, true);
    assert.equal(listData.items.length, 12);

    // Filter by breed
    const blackRes = await fetch(`${gw.url}/black-cat/square/list?breed=black`);
    const blackData = await blackRes.json();
    assert.equal(blackData.items.length, 4);
    assert.ok(blackData.items.every((c) => c.breed === 'black'));

    // Reject malicious publish via HTTP
    const badRes = await fetch(`${gw.url}/black-cat/square/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        breed: 'ragdoll',
        moodId: 'waiting_friday',
        petName: 'free-text-injected',
      }),
    });
    assert.equal(badRes.status, 400);

    // Valid publish
    const pubRes = await fetch(`${gw.url}/black-cat/square/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        breed: 'ragdoll',
        moodId: 'cozy_fish',
        recipe: {
          skin: { furColor: '#f6f0e6', eyeColorTop: '#244b8f' },
          accessories: { neck: 'winter-scarf', deskProp: 'monday-coffee' },
        },
        friendCode: 'MMY-8899',
      }),
    });
    assert.equal(pubRes.status, 201);
    const pubData = await pubRes.json();
    assert.equal(pubData.ok, true);
    assert.ok(pubData.item.id.startsWith('cat_'));
    assert.ok(pubData.deleteToken.length >= 32);
    assert.match(pubData.item.displayName, /布偶.*#\d{4}/);
    assert.equal(pubData.item.friendCode, 'MMY-8899');

    // Verify published cat appears at top of latest list
    const latestRes = await fetch(`${gw.url}/black-cat/square/list?sort=latest`);
    const latestData = await latestRes.json();
    assert.equal(latestData.items[0].id, pubData.item.id);

    // Cloud-pet +1 and anti-spam cooldown (429 on immediate repeat from same device/IP)
    const pet1 = await fetch(`${gw.url}/black-cat/square/pet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pubData.item.id, deviceId: 'dev_test_001' }),
    });
    assert.equal(pet1.status, 200);
    const pet1Data = await pet1.json();
    assert.equal(pet1Data.petCount, 2);

    const pet2 = await fetch(`${gw.url}/black-cat/square/pet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pubData.item.id, deviceId: 'dev_test_001' }),
    });
    assert.equal(pet2.status, 429);
    const pet2Data = await pet2.json();
    assert.equal(pet2Data.rateLimited, true);

    // Wrong delete token -> 403
    const delBad = await fetch(`${gw.url}/black-cat/square/publish`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pubData.item.id, deleteToken: 'wrong-token' }),
    });
    assert.equal(delBad.status, 403);

    // Correct delete token -> 200 and removed from list
    const delOk = await fetch(`${gw.url}/black-cat/square/publish`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'X-Square-Token': pubData.deleteToken },
      body: JSON.stringify({ id: pubData.item.id }),
    });
    assert.equal(delOk.status, 200);
    const afterDel = await (await fetch(`${gw.url}/black-cat/square/list`)).json();
    assert.equal(afterDel.items.some((c) => c.id === pubData.item.id), false);
    assert.equal(afterDel.items.length, 12);

    console.log('PASS: test-cat-square-gateway (schema, ICP compliance, anti-spam, publish/delete)');
  } finally {
    await gw.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
