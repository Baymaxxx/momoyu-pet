#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function loadTsModule(relPath) {
  const abs = path.join(rootDir, relPath);
  const src = fs.readFileSync(abs, 'utf8');
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const dataUrl = `data:text/javascript;base64,${Buffer.from(outputText, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

async function main() {
  // Load opsMoodPack.ts (replace hotUpdateClient import with stub so pure logic runs in Node)
  const opsSrc = fs
    .readFileSync(path.join(rootDir, 'src/social/opsMoodPack.ts'), 'utf8')
    .replace(
      /import \{[\s\S]*?\} from '\.\.\/hotUpdateClient';/,
      'const getHotContentPack = async () => null; const onHotContentPackUpdated = async () => null;',
    );
  const opsJs = ts.transpileModule(opsSrc, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const ops = await import(`data:text/javascript;base64,${Buffer.from(opsJs, 'utf8').toString('base64')}`);

  // 1) Quiet Mode full silence (Q3 + Q5 + V02)
  const friEvening = new Date('2026-12-18T17:05:00'); // Friday 17:05
  assert.equal(
    ops.shouldTriggerCloudHeart({ quietMode: true, delta: 5, nowMs: Date.now(), lastTriggeredAt: 0 }),
    false,
    'quietMode must block cloud-pet hearts',
  );
  const touchQuiet = ops.evaluateTouchNoteTrigger({
    quietMode: true,
    nowMs: friEvening.getTime(),
    randomVal: 0.01,
    state: { dateKey: '2026-12-18', countToday: 0, lastShownAt: 0 },
  });
  assert.equal(touchQuiet.show, false, 'quietMode must block head-touch notes');
  assert.equal(
    ops.shouldRenderWeeklyFoldBar({ now: friEvening, quietMode: true }),
    false,
    'quietMode must block Friday weekly fold bar',
  );

  // 2) Cloud heart cooldown (>= 45s merge)
  const t0 = 1_700_000_000_000;
  assert.equal(ops.shouldTriggerCloudHeart({ quietMode: false, delta: 1, nowMs: t0, lastTriggeredAt: 0 }), true);
  assert.equal(
    ops.shouldTriggerCloudHeart({ quietMode: false, delta: 3, nowMs: t0 + 30_000, lastTriggeredAt: t0 }),
    false,
    'cloud heart must merge within 45s cooldown',
  );
  assert.equal(
    ops.shouldTriggerCloudHeart({ quietMode: false, delta: 2, nowMs: t0 + 46_000, lastTriggeredAt: t0 }),
    true,
  );

  // 3) Weekly fold bar time window (Mon-Fri 16:59 zero render vs Fri 17:05 / Sat / Sun render)
  assert.equal(ops.shouldRenderWeeklyFoldBar({ now: new Date('2026-12-14T10:00:00'), quietMode: false }), false, 'Mon');
  assert.equal(ops.shouldRenderWeeklyFoldBar({ now: new Date('2026-12-17T23:59:00'), quietMode: false }), false, 'Thu');
  assert.equal(ops.shouldRenderWeeklyFoldBar({ now: new Date('2026-12-18T16:59:59'), quietMode: false }), false, 'Fri 16:59');
  assert.equal(ops.shouldRenderWeeklyFoldBar({ now: new Date('2026-12-18T17:00:00'), quietMode: false }), true, 'Fri 17:00');
  assert.equal(ops.shouldRenderWeeklyFoldBar({ now: new Date('2026-12-18T17:05:00'), quietMode: false }), true, 'Fri 17:05');
  assert.equal(ops.shouldRenderWeeklyFoldBar({ now: new Date('2026-12-19T12:00:00'), quietMode: false }), true, 'Sat');
  assert.equal(ops.shouldRenderWeeklyFoldBar({ now: new Date('2026-12-20T23:59:00'), quietMode: false }), true, 'Sun');
  // Dismissed for current week -> zero render
  const wk = ops.getIsoWeekKey(friEvening);
  assert.equal(
    ops.shouldRenderWeeklyFoldBar({ now: friEvening, quietMode: false, dismissedWeekKey: wk }),
    false,
    'dismissed week must not re-render',
  );
  // Mutually exclusive with autostart nudge
  assert.equal(
    ops.shouldRenderWeeklyFoldBar({ now: friEvening, quietMode: false, autostartNudgeVisible: true }),
    false,
    'weekly fold bar must yield when autostart nudge is visible',
  );

  // 4) Touch note low-frequency gate (<=25%, >=15m cooldown, <=6/day, <=14 chars truncation)
  const gate0 = { dateKey: '2026-12-18', countToday: 0, lastShownAt: 0 };
  const missProb = ops.evaluateTouchNoteTrigger({
    quietMode: false,
    nowMs: friEvening.getTime(),
    randomVal: 0.30,
    state: gate0,
  });
  assert.equal(missProb.show, false, 'random > 0.25 must not show');

  const hit1 = ops.evaluateTouchNoteTrigger({
    quietMode: false,
    nowMs: friEvening.getTime(),
    randomVal: 0.20,
    state: gate0,
  });
  assert.equal(hit1.show, true);
  assert.ok(hit1.quote && hit1.quote.length <= 14, 'touch quote must be <= 14 chars');

  const hitCooldown = ops.evaluateTouchNoteTrigger({
    quietMode: false,
    nowMs: friEvening.getTime() + 10 * 60 * 1000,
    randomVal: 0.05,
    state: hit1.nextState,
  });
  assert.equal(hitCooldown.show, false, 'must enforce >=15m cooldown');

  const hitDailyCap = ops.evaluateTouchNoteTrigger({
    quietMode: false,
    nowMs: friEvening.getTime() + 2 * 60 * 60 * 1000,
    randomVal: 0.05,
    state: { dateKey: '2026-12-18', countToday: 6, lastShownAt: friEvening.getTime() },
  });
  assert.equal(hitDailyCap.show, false, 'must enforce <=6/day cap');

  // Truncation protection on overlong ops-mood-pack.json fields
  const normalized = ops.normalizeOpsMoodPack({
    seasonalAccessories: [
      { id: 'winter-scarf', name: '超长名字冬至暖围巾测试', slot: 'neck', badge: '限时免费', enabled: true },
    ],
    petTouchQuotes: {
      fridayEvening: ['这是一句非常非常非常非常长的测试文案必须被安全截断到十四个字以内'],
    },
    weeklyCardTemplate: {
      headline: '这是一段超过十四个字的周报主标题测试文本',
      subline: '这是一段超过十八个字的周报副标题测试文本内容展示',
      stampText: '超过六个字的邮戳文本',
    },
  });
  assert.equal(normalized.seasonalAccessories[0].name.length, 6);
  assert.equal(normalized.seasonalAccessories[0].badge.length, 2);
  assert.equal(normalized.petTouchQuotes.fridayEvening[0].length, 14);
  assert.equal(normalized.weeklyCardTemplate.headline.length, 14);
  assert.equal(normalized.weeklyCardTemplate.subline.length, 18);
  assert.equal(normalized.weeklyCardTemplate.stampText.length, 6);

  // 5) Validate public/ops-mood-pack.json has all 4 seasonal accessories
  const diskPack = JSON.parse(fs.readFileSync(path.join(rootDir, 'public/ops-mood-pack.json'), 'utf8'));
  const normDisk = ops.normalizeOpsMoodPack(diskPack);
  assert.deepEqual(
    normDisk.seasonalAccessories.map((a) => a.id),
    ['winter-scarf', 'xmas-antlers', 'monday-coffee', 'friday-shades'],
  );

  // 6) Verify catSquareData sanitizer strips customParts2D / customSticker / dataUrl / unknown keys
  const sqSrc = fs
    .readFileSync(path.join(rootDir, 'src/social/catSquareData.ts'), 'utf8')
    .replace(/import \{ BUILTIN_WEB_CATS \} from '\.\.\/builtinCats';/, 'const BUILTIN_WEB_CATS = [{ id: "ragdoll", name: "布偶猫", furColor: "#f6f0e6", eyeColorTop: "#244b8f" }];');
  const sqJs = ts.transpileModule(sqSrc, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const sq = await import(`data:text/javascript;base64,${Buffer.from(sqJs, 'utf8').toString('base64')}`);

  const sanitized = sq.sanitizeSquareRecipe({
    petName: '自由昵称泄露',
    customParts2D: { head: { croppedDataUrl: 'data:image/png;base64,xxx' } },
    skin: { furColor: '#f6f0e6', evilField: 'hack', outlineColor: 'javascript:alert(1)' },
    accessories: {
      neck: 'winter-scarf',
      headTop: 'unknown-injected-id',
      customSticker: { dataUrl: 'data:image/png;base64,yyy' },
      deskProp: 'monday-coffee',
    },
  });
  assert.equal('petName' in sanitized, false);
  assert.equal('customParts2D' in sanitized, false);
  assert.equal(sanitized.skin.furColor, '#f6f0e6');
  assert.equal('evilField' in sanitized.skin, false);
  assert.equal('outlineColor' in sanitized.skin, false);
  assert.equal(sanitized.accessories.neck, 'winter-scarf');
  assert.equal(sanitized.accessories.deskProp, 'monday-coffee');
  assert.equal('headTop' in sanitized.accessories, false);
  assert.equal('customSticker' in sanitized.accessories, false);

  // 7) Verify zero forbidden geek words in new user-facing source files (V05)
  const forbiddenWords = ['Ed25519', 'Schema', 'Layer A', '热更', '冷启动', '防刷', '哈希', 'localStorage', 'src=cat_test'];
  const uiFiles = [
    'momoyu-web/square/index.html',
    'src/cat-square/main.ts',
    'src/social/companionSquareView.ts',
  ];
  for (const rel of uiFiles) {
    const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    // Check string literals / HTML text only (strip comments)
    const stripped = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const word of forbiddenWords) {
      assert.equal(stripped.includes(word), false, `forbidden geek word "${word}" found in ${rel}`);
    }
  }

  console.log('PASS: test-phase2-quiet-ops (quietMode, weekly window, touch note gate, seasonal gifts, recipe sanitizer, zero geek words)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
