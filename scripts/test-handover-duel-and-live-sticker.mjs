#!/usr/bin/env node
/**
 * Stage 1 Automated Unit Tests for Momoyu Item #309:
 * - 24 V2 live-cat sticker performance scripts + legacy 01..16 & prefixed ID compatibility
 * - Live-cat 100% visibility invariant (no .sticker-morph-host-hidden / no .sm-sticker-img)
 * - 3600ms live-cat scheduler (220ms enter + 3000ms perform + 380ms restore), >=700ms hot-swap,
 *   tap extension (+400ms max 1), suppression gate, 0 timer leaks
 * - 5-act handover duel state machine (enter -> duel -> retreat -> settle -> done),
 *   left-entry / right-retreat geometry, camera zoom ~0.80 -> 1.0, cancel & re-entry safety
 * - Independent handover duel audio channel (mute/DND/quiet gating, <=0.50 volume cap,
 *   independent preference keys defaulting to true)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    loader: { '.webp': 'dataurl', '.mp3': 'dataurl', '.json': 'json' },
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
            contents: `export default ${JSON.stringify(args.path)};`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text.replace(/import\.meta\.glob\s*\(/g, '(() => ({}))(');
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

function createFakeClock() {
  let nowMs = 0;
  let nextId = 1;
  const timers = new Map();

  const clock = {
    now: () => nowMs,
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { at: nowMs + Math.max(0, ms), fn });
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
    },
  };

  function advance(deltaMs) {
    const target = nowMs + deltaMs;
    while (true) {
      let earliestId = null;
      let earliest = null;
      for (const [id, entry] of timers.entries()) {
        if (entry.at <= target && (!earliest || entry.at < earliest.at)) {
          earliest = entry;
          earliestId = id;
        }
      }
      if (!earliest || earliestId === null) break;
      timers.delete(earliestId);
      nowMs = earliest.at;
      earliest.fn();
    }
    nowMs = target;
  }

  return { clock, advance, pendingCount: () => timers.size, now: () => nowMs };
}

test('24 V2 sticker performance scripts map 1-to-1 with contract and support legacy 01..16 & prefixed IDs', async () => {
  const mod = await loadTsModule('src/stickers/stickerPerformanceScripts.ts');
  const propsMod = await loadTsModule('src/stickers/stickerPropsSvg.ts');

  assert.equal(mod.STICKER_PERFORMANCE_SCRIPTS.length, 24);

  const expectedTexts = [
    '灵魂已跑', '已读不回', '在改了！', '瞳孔地震', '别cue我', '下班瞬移',
    '就这？', '收到不想干', '原地炸毛', '大脑过载', '婉拒了哈', '优雅摸鱼',
    '谁问你了', '本喵累了', '点赞但高冷', '加钱就行', '前排吃瓜', '踹飞闹钟',
    '搓爪搞事', '暗中观察', '干饭第一', '快去喝水', '好耶！', '明天再说',
  ];

  const validEarPoses = new Set(['normal', 'flat', 'perk', 'droop']);
  const validAnchors = new Set(['head', 'paws', 'mouth', 'back', 'around']);

  for (let i = 1; i <= 24; i += 1) {
    const id = String(i).padStart(2, '0');
    const script = mod.resolveStickerPerformanceScript(id);
    assert.ok(script, `missing script for ${id}`);
    assert.equal(script.id, id);
    assert.equal(script.speechText, expectedTexts[i - 1]);
    assert.ok(validEarPoses.has(script.earPose), `invalid earPose for ${id}`);
    assert.ok(validAnchors.has(script.propAnchor), `invalid propAnchor for ${id}`);
    assert.equal(script.durationMs, 3600);

    const renderedProp = propsMod.renderStickerPropSvg(script);
    assert.equal(renderedProp.propId, script.propId);
    assert.equal(renderedProp.anchor, script.propAnchor);
    assert.ok(renderedProp.svgHtml.includes('<svg'), `expected svg for ${id}`);
  }

  // Legacy 01..16 + prefixed ID + unpadded numeric + legacy V1 label compatibility
  for (let i = 1; i <= 16; i += 1) {
    const padded = String(i).padStart(2, '0');
    assert.equal(mod.resolveStickerPerformanceScript(`momoyu-ip-v1:${padded}`)?.id, padded);
    assert.equal(mod.resolveStickerPerformanceScript(`momoyu-ip-v2:${padded}`)?.id, padded);
    assert.equal(mod.resolveStickerPerformanceScript(String(i))?.id, padded);
  }
  assert.equal(mod.resolveStickerPerformanceScript('v2-24')?.id, '24');
  assert.equal(mod.resolveStickerPerformanceScript('sticker_17')?.id, '17');
  assert.equal(mod.resolveStickerPerformanceScript('收到 不想干')?.id, '01');
  assert.equal(mod.resolveStickerPerformanceScript('unknown-99'), null);
});

test('Live-cat visibility red line: zero .sticker-morph-host-hidden and zero .sm-sticker-img in stage & CSS', () => {
  const stageSrc = fs.readFileSync(path.join(repoRoot, 'src/stickers/stickerMorphStage.ts'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(repoRoot, 'src/pet.css'), 'utf8');

  assert.equal(stageSrc.includes('sticker-morph-host-hidden'), false, 'stage must never hide host cat');
  assert.equal(stageSrc.includes('sm-sticker-img'), false, 'stage must never render static sm-sticker-img');
  assert.ok(stageSrc.includes('setStickerPerformance'), 'stage must drive live engine setStickerPerformance');
  assert.ok(stageSrc.includes('clearStickerPerformance'), 'stage must clear live engine performance on idle');
  assert.ok(stageSrc.includes('sm-speech-bubble'), 'stage must render comic speech bubble');
  assert.ok(stageSrc.includes('renderStickerPropSvg'), 'stage must mount hand-drawn SVG prop layer');

  assert.equal(cssSrc.includes('sticker-morph-host-hidden'), false, 'pet.css must remove host-hidden opacity: 0 rule');
  assert.equal(cssSrc.includes('.sm-sticker-img'), false, 'pet.css must remove static sm-sticker-img rule');
});

test('Live-cat StickerMorphQueueScheduler: 3600ms timeline, >=700ms hot-swap, tap extend, suppression, 0 timer leaks', async () => {
  const logic = await loadTsModule('src/stickers/stickerMorphLogic.ts');
  const { clock, advance, pendingCount } = createFakeClock();
  const events = [];

  assert.equal(logic.MORPH_TIMING.enterMs, 220);
  assert.equal(logic.MORPH_TIMING.performMs, 3000);
  assert.equal(logic.MORPH_TIMING.restoreMs, 380);
  assert.equal(logic.MORPH_TIMING.totalMs, 3600);

  const sched = new logic.StickerMorphQueueScheduler(
    {
      onEnterStart: (r) => events.push(`enter:${r.stickerId}@${clock.now()}`),
      onHotSwap: (r) => events.push(`hotswap:${r.stickerId}@${clock.now()}`),
      onEnterPerform: (r) => events.push(`perform:${r.stickerId}@${clock.now()}`),
      onEnterRestore: (r) => events.push(`restore:${r.stickerId}@${clock.now()}`),
      onIdle: () => events.push(`idle@${clock.now()}`),
    },
    { clock },
  );

  // 1. Exact 3600ms + 400ms tap extend
  sched.enqueue({ stickerId: '09', label: '原地炸毛', motion: 'burn', role: 'self' });
  assert.equal(sched.getPhase(), 'poof-in');
  advance(220);
  assert.equal(sched.getPhase(), 'perform');
  assert.deepEqual(sched.handleTap(), { accepted: true, extended: true });
  assert.deepEqual(sched.handleTap(), { accepted: true, extended: false });
  advance(3400); // 3000 + 400
  assert.equal(sched.getPhase(), 'restore');
  advance(380);
  assert.equal(sched.getPhase(), 'idle');
  assert.equal(sched.getActiveTimerCount(), 0);
  assert.equal(pendingCount(), 0);
  assert.deepEqual(events, [
    'enter:09@0',
    'perform:09@220',
    'restore:09@3620',
    'idle@4000',
  ]);

  // 2. Rapid-fire >=700ms hot-swap with maxPending=2
  events.length = 0;
  for (const id of ['01', '02', '03', '04', '05']) {
    sched.enqueue({ stickerId: id, label: id, motion: 'bounce', role: 'guest' });
  }
  assert.deepEqual(sched.getPending().map((p) => p.stickerId), ['04', '05']);
  advance(699);
  assert.equal(sched.getActive().stickerId, '01');
  advance(1);
  assert.equal(sched.getActive().stickerId, '04');
  assert.equal(sched.getPhase(), 'hot-swap');
  advance(700);
  assert.equal(sched.getActive().stickerId, '05');
  advance(3600);
  assert.equal(sched.getPhase(), 'idle');
  assert.equal(pendingCount(), 0);

  // 3. Suppression policy
  const base = {
    dnd: false,
    quietMode: false,
    privacyActive: false,
    fullscreenYielded: false,
    displaySleeping: false,
  };
  assert.equal(logic.evaluateStickerMorphSuppression({ ...base, quietMode: true, source: 'incoming' }).suppressed, true);
  assert.equal(logic.evaluateStickerMorphSuppression({ ...base, quietMode: true, source: 'manual_replay' }).suppressed, false);
  assert.equal(logic.evaluateStickerMorphSuppression({ ...base, fullscreenYielded: true, source: 'manual_replay' }).suppressed, true);
});

test('HandoverDuel 5-act state machine: timeline, left-entry/right-retreat, zoom ~0.80, cancel & re-entry safety', async () => {
  const hd = await loadTsModule('src/handover2d/index.ts');

  // Verify exact phase boundaries
  assert.equal(hd.resolveHandoverDuelPhase(0.0), 'enter');
  assert.equal(hd.resolveHandoverDuelPhase(0.84), 'enter');
  assert.equal(hd.resolveHandoverDuelPhase(0.85), 'duel');
  assert.equal(hd.resolveHandoverDuelPhase(3.64), 'duel');
  assert.equal(hd.resolveHandoverDuelPhase(3.65), 'retreat');
  assert.equal(hd.resolveHandoverDuelPhase(4.34), 'retreat');
  assert.equal(hd.resolveHandoverDuelPhase(4.35), 'settle');
  assert.equal(hd.resolveHandoverDuelPhase(4.84), 'settle');
  assert.equal(hd.resolveHandoverDuelPhase(4.85), 'done');

  // Geometry & camera zoom invariants
  const fEnter0 = hd.sampleHandoverDuelFrame(0.05);
  assert.ok(fEnter0.incoming.x < -0.5, 'new cat enters from the left');
  assert.equal(fEnter0.incoming.facing, 'right');

  const fDuel = hd.sampleHandoverDuelFrame(2.0);
  assert.equal(fDuel.phase, 'duel');
  assert.ok(fDuel.cameraScale >= 0.77 && fDuel.cameraScale <= 0.83, 'duel zooms smoothly near 0.80');
  assert.ok(fDuel.incoming.bodyArch > 0.85 && fDuel.resident.bodyArch > 0.85, 'both cats arch back');
  assert.equal(fDuel.incoming.earFlat, 1.0);
  assert.equal(fDuel.resident.earFlat, 1.0);
  assert.ok(fDuel.sparkIntensity > 0.4, 'forehead clash sparks active during duel');
  assert.equal(fDuel.shouldTriggerDuelSound, true);

  const fRetreat = hd.sampleHandoverDuelFrame(4.1);
  assert.equal(fRetreat.phase, 'retreat');
  assert.equal(fRetreat.resident.facing, 'right');
  assert.equal(fRetreat.resident.earDroop, 1.0);
  assert.ok(fRetreat.resident.x > 0.5, 'old cat retreats to the right');

  const fDone = hd.sampleHandoverDuelFrame(4.9);
  assert.equal(fDone.phase, 'done');
  assert.equal(fDone.cameraScale, 1.0);
  assert.equal(fDone.incoming.facing, 'front');
  assert.equal(fDone.incoming.x, 0);

  // Runner lifecycle + sound cue firing once + cancel + re-entry safety
  let soundCues = 0;
  const runner = new hd.HandoverDuelRunner({
    onSoundCue: () => {
      soundCues += 1;
    },
  });
  const phases = [];
  let completed = 0;
  const dummySkin = { id: 'black', name: '黑猫' };
  const dummyAcc = { headTop: null, face: null, neck: null, deskProp: null, headset: false };

  runner.start(
    {
      fromSkin: dummySkin,
      toSkin: { id: 'ragdoll', name: '布偶' },
      fromAccessories: dummyAcc,
      toAccessories: dummyAcc,
      playSound: true,
      onPhaseChange: (p) => phases.push(p),
      onComplete: () => {
        completed += 1;
      },
    },
    1000,
  );
  assert.equal(runner.isActive(), true);
  runner.step(1400); // enter
  runner.step(1900); // duel -> sound cue
  runner.step(2500); // still duel -> sound must not double-fire
  runner.step(4800); // retreat
  runner.step(5500); // settle
  runner.step(6000); // done

  assert.deepEqual(phases, ['enter', 'duel', 'retreat', 'settle', 'done']);
  assert.equal(soundCues, 1);
  assert.equal(completed, 1);
  assert.equal(runner.isActive(), false);

  // Re-entry & cancel safety: stale onComplete must never fire
  let staleCompleted = 0;
  let freshCompleted = 0;
  runner.start(
    {
      fromSkin: dummySkin,
      toSkin: dummySkin,
      fromAccessories: dummyAcc,
      toAccessories: dummyAcc,
      playSound: false,
      onComplete: () => {
        staleCompleted += 1;
      },
    },
    10000,
  );
  runner.step(11000);
  // Supersede mid-flight
  runner.start(
    {
      fromSkin: dummySkin,
      toSkin: dummySkin,
      fromAccessories: dummyAcc,
      toAccessories: dummyAcc,
      playSound: false,
      onComplete: () => {
        freshCompleted += 1;
      },
    },
    11200,
  );
  assert.equal(runner.cancel(), true);
  assert.equal(runner.isActive(), false);
  assert.equal(staleCompleted, 0);
  assert.equal(freshCompleted, 0);
});

test('Independent handover duel audio channel: mute/DND/quiet gating, <=0.50 volume cap, and V2 preference defaults', async () => {
  const audioMod = await loadTsModule('src/audio.ts');
  const hd = await loadTsModule('src/handover2d/index.ts');

  // Volume cap strictly <= 0.50
  assert.equal(audioMod.HANDOVER_DUEL_DEFAULT_VOLUME_CAP, 0.5);
  assert.equal(audioMod.computeHandoverDuelGain(0.9, false, true), 0.5);
  assert.equal(audioMod.computeHandoverDuelGain(0.55, false, true), 0.5);
  assert.equal(audioMod.computeHandoverDuelGain(0.32, false, true), 0.32);
  assert.equal(audioMod.computeHandoverDuelGain(0.8, false, true, 0.35), 0.35);
  // Even if caller passes volumeCap > 0.50, hard ceiling stays 0.50
  assert.equal(audioMod.computeHandoverDuelGain(0.95, false, true, 0.9), 0.5);
  // Muted or forceAllowed=false -> strictly 0
  assert.equal(audioMod.computeHandoverDuelGain(0.55, true, true), 0);
  assert.equal(audioMod.computeHandoverDuelGain(0.55, false, false), 0);
  assert.equal(audioMod.computeHandoverDuelGain(0, false, true), 0);

  // Sound gate respects quiet / DND / mute / privacy / fullscreen / sleep
  const clearGate = {
    soundPrefEnabled: true,
    globalMuted: false,
    quietMode: false,
    dnd: false,
    privacyActive: false,
    fullscreenYielded: false,
    displaySleeping: false,
  };
  assert.equal(hd.evaluateHandoverDuelSoundAllowed(clearGate), true);
  for (const blocker of ['globalMuted', 'quietMode', 'dnd', 'privacyActive', 'fullscreenYielded', 'displaySleeping']) {
    assert.equal(
      hd.evaluateHandoverDuelSoundAllowed({ ...clearGate, [blocker]: true }),
      false,
      `duel sound must be blocked when ${blocker}=true`,
    );
  }
  assert.equal(hd.evaluateHandoverDuelSoundAllowed({ ...clearGate, soundPrefEnabled: false }), false);

  // Independent preference keys default to true
  const backing = new Map();
  const fakeStorage = {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => backing.set(k, v),
  };
  assert.equal(hd.CAT_HANDOVER_ANIM_V2_KEY, 'momoyu.catHandoverAnimV2');
  assert.equal(hd.CAT_HANDOVER_SOUND_V2_KEY, 'momoyu.catHandoverSoundV2');
  assert.equal(hd.getCatHandoverAnimV2Enabled(fakeStorage), true);
  assert.equal(hd.getCatHandoverSoundV2Enabled(fakeStorage), true);
  hd.setCatHandoverAnimV2Enabled(false, fakeStorage);
  hd.setCatHandoverSoundV2Enabled(false, fakeStorage);
  assert.equal(hd.getCatHandoverAnimV2Enabled(fakeStorage), false);
  assert.equal(hd.getCatHandoverSoundV2Enabled(fakeStorage), false);
});
