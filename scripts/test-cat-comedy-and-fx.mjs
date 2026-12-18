#!/usr/bin/env node
/**
 * 活猫喜剧交互、纯 Foley 音效、键盘 4 套 RGB 流光/连击星、节假日自动限定头饰与公开 API 综合验收测试
 * 运行方式：/opt/homebrew/bin/node --experimental-strip-types --test scripts/test-cat-comedy-and-fx.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  CatComedyStateMachine,
  COMEDY_CONSTANTS,
  decideMultiKeyLimb,
} from '../src/catComedyState.ts';
import {
  drawHolidayHeadwear2D,
  HOLIDAY_HEADWEAR_CATALOG,
  readHolidayOverrideFromSearch,
  resolveActiveHolidayHeadwear,
  shouldRenderHolidayHeadwear,
} from '../src/holidayHeadwear2d.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
}

function makeMockCanvasCtx() {
  const ops = [];
  const grad = { addColorStop() {} };
  return {
    ops,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    save() { ops.push('save'); },
    restore() { ops.push('restore'); },
    translate() { ops.push('translate'); },
    rotate() { ops.push('rotate'); },
    scale() { ops.push('scale'); },
    beginPath() { ops.push('beginPath'); },
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() { ops.push('arc'); },
    ellipse() { ops.push('ellipse'); },
    fill() { ops.push('fill'); },
    stroke() { ops.push('stroke'); },
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
  };
}

test('#1 Hunting Mode: rapid pointer reversals (>=3 in 450ms) or high speed triggers hunting; suppressed during typing/drag', () => {
  const sm = new CatComedyStateMachine();
  let t = 1000;

  // Gentle single-direction drift must NOT trigger hunting
  for (let i = 0; i < 6; i++) {
    t += 60;
    const r = sm.recordPointerMove(0.02, 0.005, t);
    assert.equal(r.triggered, false);
  }
  assert.equal(sm.isHuntingActive(t), false);

  // Rapid horizontal back-and-forth (>=3 reversals within 450ms) triggers hunting!
  const dxs = [0.06, -0.07, 0.06, -0.07, 0.06];
  let triggeredAny = false;
  for (let i = 0; i < dxs.length; i++) {
    t += 55;
    const r = sm.recordPointerMove(dxs[i], 0.002, t);
    if (r.triggered) triggeredAny = true;
  }
  assert.equal(triggeredAny, true, 'rapid reversals must trigger hunting mode');
  assert.equal(sm.isHuntingActive(t), true);
  assert.ok(sm.getHuntingTarget(t) >= 0.75);

  // Expires cleanly after HUNT_DURATION_MS
  assert.equal(sm.isHuntingActive(t + COMEDY_CONSTANTS.HUNT_DURATION_MS + 10), false);

  // Suppressed flag prevents hunting trigger
  const rSup = sm.recordPointerMove(0.35, 0, t + 3000, { suppressed: true });
  assert.equal(rSup.triggered, false);
  assert.equal(sm.isHuntingActive(t + 3000), false);

  // Demo trigger works immediately
  sm.triggerHuntingDemo(t + 4000, 3200);
  assert.equal(sm.isHuntingActive(t + 4500), true);
  assert.equal(sm.getHuntingTarget(t + 4500), 1.0);
});

test('#1 Shake Rage 4-stage ladder: horizontal shake -> Stage 1/2/3 -> land Stage 4 sulk -> 3 head pets forgive & 45s timeout', () => {
  const sm = new CatComedyStateMachine();
  let t = 5000;

  // Pure vertical shake returns dizzy_vertical without escalating horizontal rage
  const vertVels = [1.8, -1.8, 1.8, -1.8];
  let sawVertDizzy = false;
  for (const vy of vertVels) {
    t += 120;
    if (sm.recordDragVelocity(0.1, vy, t) === 'dizzy_vertical') sawVertDizzy = true;
  }
  assert.equal(sawVertDizzy, true, 'pure vertical jiggle should yield dizzy_vertical');
  assert.equal(sm.getShakeRageStage(), 0);

  // Horizontal狂甩 reversal ladder: 2 -> Stage 1, 4 -> Stage 2, 6 -> Stage 3
  assert.equal(sm.onDragStart(t), null);
  const dirs = [1, -1, 1, -1, 1, -1, 1];
  const events = [];
  for (const d of dirs) {
    t += 140;
    const ev = sm.recordDragVelocity(d * 2.1, 0.1, t);
    if (ev) events.push(ev);
  }
  assert.deepEqual(events, ['stage1', 'stage2', 'stage3']);
  assert.equal(sm.getShakeRageStage(), 3);
  assert.equal(sm.isDraggingOrSulking(true), true);

  // Release from Stage 3 -> Stage 4 sulk back!
  t += 100;
  assert.equal(sm.onDragEnd(t), 'sulk_enter');
  assert.equal(sm.getShakeRageStage(), 4);
  assert.equal(sm.isSulking(), true);
  assert.equal(sm.getSulkPeekDeg(), 0);

  // Sloppy typing while sulking yields ±18px offset & 0.45 impulseScale
  const sloppy = sm.computeSloppyKeyOutcome(65, t + 100);
  assert.ok(Math.abs(sloppy.offsetX) <= 18.01);
  assert.ok(Math.abs(sloppy.offsetY) <= 7.01);
  assert.equal(sloppy.impulseScale, 0.45);

  // Re-dragging while sulking NEVER clears rage — escalates back to Stage 3!
  t += 200;
  assert.equal(sm.onDragStart(t), 'stage3');
  assert.equal(sm.getShakeRageStage(), 3);
  t += 120;
  assert.equal(sm.onDragEnd(t), 'sulk_enter');
  assert.equal(sm.getShakeRageStage(), 4);

  // 3 head pets with debounce: pet #1 -> 18 deg, pet #2 -> 42 deg, pet #3 -> forgive back to Stage 0!
  t += 500;
  const p1 = sm.applyHeadPet(t, 'tap');
  assert.equal(p1.handled, true);
  assert.equal(p1.event, 'forgive_1');
  assert.equal(sm.getSulkPeekDeg(), 18);

  // Immediate double-tap within 350ms debounce is absorbed without incrementing
  const p1Dup = sm.applyHeadPet(t + 120, 'tap');
  assert.equal(p1Dup.handled, true);
  assert.equal(p1Dup.event, null);
  assert.equal(sm.getSulkForgiveCount(), 1);

  // Stroke pet #2 -> 42 deg tsundere side-eye
  t += 600;
  const p2 = sm.applyHeadPet(t, 'stroke');
  assert.equal(p2.event, 'forgive_2');
  assert.equal(sm.getSulkPeekDeg(), 42);

  // Tap pet #3 -> forgive!
  t += 450;
  const p3 = sm.applyHeadPet(t, 'tap');
  assert.equal(p3.event, 'forgive_3');
  assert.equal(sm.getShakeRageStage(), 0);
  assert.equal(sm.isSulking(), false);

  // 45s sulk auto-timeout anti-softlock
  t += 1000;
  assert.equal(sm.triggerStageDemo(4, t), 'sulk_enter');
  assert.equal(sm.step(t + 44_500, false), null);
  assert.equal(sm.getShakeRageStage(), 4);
  assert.equal(sm.step(t + 45_000, false), 'sulk_timeout');
  assert.equal(sm.getShakeRageStage(), 0);
});

test('#1 Multi-key comedy limb routing: 1-2 front paws, 3rd key hind paw, 4th+ key tail whip, preserving custom/edge compatibility', () => {
  const base = {
    tailKeyMode: 'smart',
    isCustomOrEdgeTailKey: false,
    tailHidden: false,
    frontHeldCount: 0,
    hindHeldCount: 0,
    tailHeldCount: 0,
    activelyMousing: false,
    rightFrontBusy: false,
    isEnterBurstTail: false,
  };

  // 1st & 2nd simultaneous keys -> front paws
  assert.equal(decideMultiKeyLimb({ ...base, frontHeldCount: 0 }), 'front');
  assert.equal(decideMultiKeyLimb({ ...base, frontHeldCount: 1 }), 'front');

  // 3rd simultaneous key -> raised hind paw!
  assert.equal(decideMultiKeyLimb({ ...base, frontHeldCount: 2 }), 'hind_paw');

  // 4th simultaneous key -> tail whip slap!
  assert.equal(decideMultiKeyLimb({ ...base, frontHeldCount: 2, hindHeldCount: 1 }), 'tail_whip');

  // Custom / edge explicit tail key preserved
  assert.equal(
    decideMultiKeyLimb({ ...base, tailKeyMode: 'custom', isCustomOrEdgeTailKey: true }),
    'tail_normal',
  );
  assert.equal(
    decideMultiKeyLimb({ ...base, tailKeyMode: 'edge', isCustomOrEdgeTailKey: true }),
    'tail_normal',
  );

  // tailKeyMode === 'off' never invokes tail, still allows 3rd key hind paw
  assert.equal(decideMultiKeyLimb({ ...base, tailKeyMode: 'off', frontHeldCount: 2 }), 'hind_paw');
  assert.equal(
    decideMultiKeyLimb({ ...base, tailKeyMode: 'off', frontHeldCount: 2, hindHeldCount: 1 }),
    'front',
  );

  // Enter flourish after burst still triggers tail_normal
  assert.equal(decideMultiKeyLimb({ ...base, isEnterBurstTail: true }), 'tail_normal');
});

test('#5 Keyboard RGB modes & Typing Combo >= 15 stars (silent defaults, milestones, gap reset)', () => {
  const sm = new CatComedyStateMachine();
  assert.equal(sm.getKeyboardRgbMode(), 'off');
  assert.equal(sm.isComboStarsEnabled(), false);

  let t = 1000;
  // Disabled by default: even 20 rapid keys emit 0 stars
  for (let i = 1; i <= 20; i++) {
    t += 120;
    const r = sm.recordTypingCombo(t);
    assert.equal(r.count, i);
    assert.equal(r.emitStars, false);
  }

  // Gap > 1800ms resets combo to 1
  sm.setComboStarsEnabled(true);
  t += 2200;
  let res = sm.recordTypingCombo(t);
  assert.equal(res.count, 1);
  assert.equal(res.emitStars, false);

  for (let i = 2; i <= 14; i++) {
    t += 150;
    res = sm.recordTypingCombo(t);
    assert.equal(res.emitStars, false);
  }

  // 15th key emits gentle star
  t += 150;
  res = sm.recordTypingCombo(t);
  assert.equal(res.count, 15);
  assert.equal(res.emitStars, true);
  assert.equal(res.starCount, 1);
  assert.equal(res.milestone, false);

  // Advance to 30th key -> milestone boosted 2 stars
  for (let i = 16; i <= 30; i++) {
    t += 140;
    res = sm.recordTypingCombo(t);
  }
  assert.equal(res.count, 30);
  assert.equal(res.milestone, true);
  assert.equal(res.starCount, 2);

  // All 4 RGB modes accepted
  for (const m of ['off', 'warm', 'cyber', 'starlight']) {
    sm.setKeyboardRgbMode(m);
    assert.equal(sm.getKeyboardRgbMode(), m);
  }
});

test('#6 Holiday headwear 2026-2028 solar+lunar calendar, URL override, priority yielding, and 2D vector drawing', () => {
  assert.equal(HOLIDAY_HEADWEAR_CATALOG.length, 6);

  // Solar + lunar exact dates across 2026-2028
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 0, 1)), 'new-year');
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 0, 3)), 'new-year');
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 0, 4)), null);
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 1, 14)), 'valentine');
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 1, 16)), 'spring-festival'); // 2026 除夕
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 1, 23)), 'spring-festival'); // 2026 初七
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 1, 24)), null);
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 5, 19)), 'dragon-boat'); // 2026 端午
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 8, 25)), 'mid-autumn'); // 2026 中秋
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 11, 24)), 'christmas');
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 11, 26)), 'christmas');
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 11, 27)), null);

  assert.equal(resolveActiveHolidayHeadwear(new Date(2027, 1, 6)), 'spring-festival'); // 2027 除夕
  assert.equal(resolveActiveHolidayHeadwear(new Date(2027, 1, 13)), 'spring-festival'); // 2027 初七
  assert.equal(resolveActiveHolidayHeadwear(new Date(2027, 1, 14)), 'valentine');
  assert.equal(resolveActiveHolidayHeadwear(new Date(2027, 5, 9)), 'dragon-boat'); // 2027 端午
  assert.equal(resolveActiveHolidayHeadwear(new Date(2027, 8, 15)), 'mid-autumn'); // 2027 中秋

  assert.equal(resolveActiveHolidayHeadwear(new Date(2028, 0, 25)), 'spring-festival'); // 2028 除夕
  assert.equal(resolveActiveHolidayHeadwear(new Date(2028, 1, 1)), 'spring-festival'); // 2028 初七
  assert.equal(resolveActiveHolidayHeadwear(new Date(2028, 4, 28)), 'dragon-boat'); // 2028 端午
  assert.equal(resolveActiveHolidayHeadwear(new Date(2028, 9, 3)), 'mid-autumn'); // 2028 中秋

  // URL & explicit override
  assert.equal(readHolidayOverrideFromSearch('?mode=2d&holiday=spring-festival'), 'spring-festival');
  assert.equal(readHolidayOverrideFromSearch('?holiday=xmas'), 'christmas');
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 3, 10), 'mid-autumn'), 'mid-autumn');
  assert.equal(resolveActiveHolidayHeadwear(new Date(2026, 0, 1), 'off'), null);

  // Strict yielding priority: presenceAway > goldenCrown > santaHat > hasUserHeadTop > holidayHeadwear
  const basePrio = {
    enabled: true,
    activeHoliday: 'spring-festival',
    presenceAway: false,
    goldenCrown: false,
    santaHat: false,
    hasUserHeadTop: false,
  };
  assert.equal(shouldRenderHolidayHeadwear(basePrio), true);
  assert.equal(shouldRenderHolidayHeadwear({ ...basePrio, enabled: false }), false);
  assert.equal(shouldRenderHolidayHeadwear({ ...basePrio, presenceAway: true }), false);
  assert.equal(shouldRenderHolidayHeadwear({ ...basePrio, goldenCrown: true }), false);
  assert.equal(shouldRenderHolidayHeadwear({ ...basePrio, santaHat: true }), false);
  assert.equal(shouldRenderHolidayHeadwear({ ...basePrio, hasUserHeadTop: true }), false);

  // Draw all 6 holiday vector headwear cleanly onto mock 2D context
  for (const item of HOLIDAY_HEADWEAR_CATALOG) {
    const ctx = makeMockCanvasCtx();
    drawHolidayHeadwear2D(ctx, item.id, 210, 62, 0.05, 1.2, 1.0);
    assert.ok(ctx.ops.includes('fill'), `${item.id} must paint vector shapes`);
  }

  // Must not pull in heavy 90KB wardrobeAccessories
  const holidaySrc = readRepoFile('src/holidayHeadwear2d.ts');
  assert.equal(holidaySrc.includes('wardrobeAccessories'), false);
});

test('Audio Foley purity, CatEngine public API surface, kbCacheCanvas safety & Safari 13-15 audit', () => {
  const audioSrc = readRepoFile('src/audio.ts');
  for (const fn of [
    'playHmphPuff',
    'playSteamHiss',
    'playCatHiss',
    'playTailWhipSlap',
    'playTsunderePurrChirp',
  ]) {
    assert.ok(audioSrc.includes(`public ${fn}()`), `src/audio.ts must implement ${fn}()`);
    const idx = audioSrc.indexOf(`public ${fn}()`);
    const slice = audioSrc.slice(idx, idx + 1800);
    assert.ok(slice.includes('this.getReadyContext()'), `${fn} must respect getReadyContext()`);
    assert.ok(slice.includes('this.getMasterOutput(ctx)'), `${fn} must route to getMasterOutput(ctx)`);
    assert.ok(slice.includes('.disconnect()'), `${fn} must disconnect nodes in onended`);
  }

  const engineSrc = readRepoFile('src/catEngine.ts');
  const requiredPublicMethods = [
    'setKeyboardRgbMode(',
    'setComboStarsEnabled(',
    'setHolidayHeadwearEnabled(',
    'setHolidayHeadwearOverride(',
    'setHasUserHeadTop(',
    'setExternalHeadphonesOverride(',
    'setExternalSunglassesOverride(',
    'pulseMusicStageBeat(',
    'triggerHuntingDemo(',
    'triggerShakeRageDemo(',
    'triggerForgiveHeadPet(',
    'triggerMultiKeyDemo(',
    'triggerHydrateReminderPose(',
    'cancelHydrateReminderPose(',
    'isBeingPetted(',
    'isDraggingOrSulking(',
    'getComedyDebugState(',
  ];
  for (const sig of requiredPublicMethods) {
    assert.ok(engineSrc.includes(`public ${sig}`), `KuroCatEngine must expose public ${sig}`);
  }

  // kbCacheKey must NOT include kbRgbPhase (never rebuild offscreen kbCacheCanvas per frame!)
  const kbKeyMatch = engineSrc.match(/const nextKey = `[^`]+`;/);
  assert.ok(kbKeyMatch, 'kbCacheCanvas nextKey must exist');
  assert.equal(kbKeyMatch[0].includes('kbRgbPhase'), false, 'kbCacheKey must never depend on kbRgbPhase');
  assert.equal(kbKeyMatch[0].includes('keyboardRgbMode'), false, 'kbCacheKey must never depend on keyboardRgbMode');

  // Hunting boba eyes must cover both builtin drawEyes and drawCustomEyes
  assert.ok(
    engineSrc.split('const bobaR = Math.max(').length - 1 >= 2,
    'boba hunting eyes must be wired in both drawEyes and drawCustomEyes',
  );

  // Safari 13-15 syntax static audit on all owned new/modified modules
  const forbidden = [
    ['Object.hasOwn', /\bObject\.hasOwn\b/],
    ['.at(', /\.at\s*\(/],
    ['Array.prototype.findLast', /\.findLast(Index)?\s*\(/],
    ['Array immutable copy methods', /\.(toSorted|toReversed|toSpliced)\s*\(/],
    ['String.prototype.replaceAll', /\.replaceAll\s*\(/],
    ['structuredClone', /\bstructuredClone\b/],
    ['crypto.randomUUID', /\.randomUUID\b/],
    ['OffscreenCanvas', /\bOffscreenCanvas\b/],
    ['createImageBitmap', /\bcreateImageBitmap\b/],
    ['ctx.roundRect', /\bctx\.roundRect\s*\(/],
  ];
  const ownedFiles = [
    'src/catComedyState.ts',
    'src/holidayHeadwear2d.ts',
    'src/emotion2d/index.ts',
    'src/emotion2d/emotionDramaState.ts',
    'src/emotion2d/emotionDramaRenderer.ts',
    'src/emotion2d/emotionDramaAudio.ts',
    'src/emotionPreviewMain.ts',
  ];
  const violations = [];
  for (const rel of ownedFiles) {
    const lines = readRepoFile(rel).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      for (const [label, re] of forbidden) {
        if (re.test(lines[i])) {
          violations.push(`${rel}:${i + 1} [${label}] ${lines[i].trim()}`);
        }
      }
    }
  }
  // Also audit all added lines in modified engine/audio files for Safari 13-15 safety
  const engineDiff = execSync(
    'git diff HEAD -- src/catEngine.ts src/catEngine3d.ts src/audio.ts',
    { cwd: repoRoot, encoding: 'utf8' },
  );
  const diffLines = engineDiff.split(/\r?\n/);
  for (let i = 0; i < diffLines.length; i++) {
    const line = diffLines[i];
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    const code = line.slice(1);
    for (const [label, re] of forbidden) {
      if (re.test(code)) {
        violations.push(`diff:${i + 1} [${label}] ${code.trim()}`);
      }
    }
  }
  assert.deepEqual(violations, []);

  // Ownership purity guard: strictly 0 changes in forbidden files
  const forbiddenDiff = execSync(
    'git diff HEAD -- src/main.ts src/companionMain.ts src/companion.css src/pet.css src/plugins src/social src-tauri package.json package-lock.json',
    { cwd: repoRoot, encoding: 'utf8' },
  ).trim();
  assert.equal(forbiddenDiff, '', 'must never touch forbidden files owned by other parallel authors');
});
