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

test('Right-click exposes six stage actions and double-click keeps direct panel access', () => {
  const mainSrc = fs.readFileSync(path.join(repoRoot, 'src/main.ts'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(repoRoot, 'src/pet.css'), 'utf8');
  const indexSrc = fs.readFileSync(path.join(repoRoot, 'src/handover2d/index.ts'), 'utf8');

  assert.equal(
    fs.existsSync(path.join(repoRoot, 'src/handover2d/desktopQuickMenu.ts')),
    false,
    'desktopQuickMenu.ts must be completely removed',
  );
  assert.equal(mainSrc.includes('desktopQuickMenu'), false, 'src/main.ts must not reference desktopQuickMenu');
  assert.equal(mainSrc.includes('openDesktopQuickMenuAt'), false, 'src/main.ts must not call openDesktopQuickMenuAt');
  assert.equal(cssSrc.includes('desktop-quick-menu'), false, 'src/pet.css must not keep .desktop-quick-menu styles');
  assert.equal(indexSrc.includes('desktopQuickMenu'), false, 'src/handover2d/index.ts must not export desktopQuickMenu');

  const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
  const strip = html.match(/<nav id="context-menu"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(strip, 'one strip mounted in the desktop document');
  assert.deepEqual([...strip.matchAll(/data-action="([^"]+)"/g)].map(match => match[1]), [
    'panel', 'feed-treat', 'toggle-mute', 'toggle-lock', 'studio', 'settings',
  ]);
  assert.equal((strip.match(/<button/g) || []).length, 6);
  assert.doesNotMatch(strip, /\p{Extended_Pictographic}/u);
  assert.doesNotMatch(html, /context-menu-tpl|copy-mcp|toggle-autostart-admin/);
  const rightClick = mainSrc.slice(mainSrc.indexOf("petStageEl?.addEventListener('contextmenu'"),
    mainSrc.indexOf("menuEl.addEventListener('contextmenu'"));
  assert.match(rightClick, /openContextMenu\(\)/);
  assert.doesNotMatch(rightClick, /openDesktopWindow|open_companion_panel|open_context_menu/);
  assert.match(mainSrc, /const handleCanvasDblClick[\s\S]*?openDesktopWindow\('panel'\)/);
  assert.match(mainSrc, /listen\('kuro-win7-contextmenu'[\s\S]*?openContextMenu\(\)/);
  assert.doesNotMatch(mainSrc, /invoke\('set_menu_open'/, 'closing shortcuts must not clear the companion window flag');
});

test('HandoverDuel 5-stage 6.80s state machine: exact Clack-Clack timing, fixed keyboard scale 1.0, 3/4 turns, cancel & re-entry safety', async () => {
  const hd = await loadTsModule('src/handover2d/index.ts');

  // Verify exact 6.80s 5-stage boundaries aligned with 42-frame 4fps reference
  assert.equal(hd.HANDOVER_DUEL_TIMING.totalSec, 6.8);
  assert.equal(hd.HANDOVER_DUEL_TIMING.duelCameraScale, 1.0);
  assert.equal(hd.resolveHandoverDuelPhase(0.0), 'enter');
  assert.equal(hd.resolveHandoverDuelPhase(1.24), 'enter');
  assert.equal(hd.resolveHandoverDuelPhase(1.25), 'stance');
  assert.equal(hd.resolveHandoverDuelPhase(1.89), 'stance');
  assert.equal(hd.resolveHandoverDuelPhase(1.9), 'duel');
  assert.equal(hd.resolveHandoverDuelPhase(4.69), 'duel');
  assert.equal(hd.resolveHandoverDuelPhase(4.7), 'retreat');
  assert.equal(hd.resolveHandoverDuelPhase(5.94), 'retreat');
  assert.equal(hd.resolveHandoverDuelPhase(5.95), 'settle');
  assert.equal(hd.resolveHandoverDuelPhase(6.79), 'settle');
  assert.equal(hd.resolveHandoverDuelPhase(6.8), 'done');

  // Stage 1: New cat walks cleanly from left edge (opacity 1, clipped by canvas), old cat seated & glances left
  const fEnter0 = hd.sampleHandoverDuelFrame(0.05);
  assert.ok(fEnter0.incoming.x < -1.0, 'new cat enters from beyond left canvas edge');
  assert.equal(fEnter0.incoming.facing, 'right');
  assert.equal(fEnter0.incoming.opacity, 1);
  assert.equal(fEnter0.resident.facing, 'front');
  assert.equal(fEnter0.resident.turnBlend, 0);
  assert.equal(fEnter0.cameraScale, 1.0);

  const fEnterGlance = hd.sampleHandoverDuelFrame(1.1);
  assert.ok(fEnterGlance.resident.gazeX < -0.8, 'seated old cat glances left toward newcomer');
  assert.ok(fEnterGlance.incoming.x < -0.7, 'new cat stops cleanly outside seated old cat with zero overlap');

  // Stage 2: Old cat executes smooth 3/4 turn & both cats rise into high arch
  const fStanceMid = hd.sampleHandoverDuelFrame(1.5);
  assert.equal(fStanceMid.phase, 'stance');
  assert.ok(fStanceMid.resident.turnBlend > 0.2 && fStanceMid.resident.turnBlend < 0.99, 'smooth 3/4 turn transition');
  assert.equal(fStanceMid.cameraScale, 1.0);

  // Stage 3: Golden 2.80s forehead-to-forehead standoff + aligned audio cue
  const fDuel = hd.sampleHandoverDuelFrame(3.1);
  assert.equal(fDuel.phase, 'duel');
  assert.equal(fDuel.cameraScale, 1.0, 'keyboard and mouse stay rock-solid at scale 1.0');
  assert.ok(fDuel.incoming.bodyArch > 0.9 && fDuel.resident.bodyArch > 0.9, 'both cats arch back high');
  assert.ok(fDuel.incoming.headDrop > 0.9 && fDuel.resident.headDrop > 0.9, 'both cats drop heads low');
  assert.equal(fDuel.incoming.earFlat, 1.0);
  assert.equal(fDuel.resident.earFlat, 1.0);
  assert.ok(fDuel.sparkIntensity > 0.4, 'subtle tension lines active during duel');
  assert.equal(fDuel.shouldTriggerDuelSound, true);

  // Stage 4: Old cat relents, passes through symmetric front-facing turnBlend ~0 (zero cardboard flip!) & walks off right edge
  const fRetreatTurnZero = hd.sampleHandoverDuelFrame(4.94);
  assert.equal(fRetreatTurnZero.phase, 'retreat');
  assert.equal(fRetreatTurnZero.resident.sitAmount, 0, 'standing turnaround stays upright');
  assert.ok(fRetreatTurnZero.resident.turnBlend < 0.05, 'turnaround crosses 0 symmetrically with 0px flip jump');

  const fRetreatWalk = hd.sampleHandoverDuelFrame(5.55);
  assert.equal(fRetreatWalk.phase, 'retreat');
  assert.equal(fRetreatWalk.resident.facing, 'right');
  assert.ok(fRetreatWalk.resident.x > 0.85, 'old cat walks off toward right canvas border');
  assert.equal(fRetreatWalk.incoming.facing, 'right');

  // Stage 5: New cat trots to center & smoothly sits into 1:1 front seated pose (sitAmount -> 1, turnBlend -> 0)
  const fSettleSit = hd.sampleHandoverDuelFrame(6.6);
  assert.equal(fSettleSit.phase, 'settle');
  assert.ok(fSettleSit.incoming.turnBlend > 0.05 && fSettleSit.incoming.turnBlend < 0.9, 'smooth 3/4 sit turn');
  assert.ok(fSettleSit.incoming.sitAmount > 0.3 && fSettleSit.incoming.sitAmount < 0.99, 'smooth sit posture convergence');

  const fDone = hd.sampleHandoverDuelFrame(6.85);
  assert.equal(fDone.phase, 'done');
  assert.equal(fDone.cameraScale, 1.0);
  assert.equal(fDone.incoming.facing, 'front');
  assert.equal(fDone.incoming.turnBlend, 0);
  assert.equal(fDone.incoming.sitAmount, 1);
  assert.equal(fDone.incoming.x, 0);

  // Runner lifecycle + playbackRate + sound cue firing once + cancel + re-entry safety
  let soundCues = 0;
  const runner = new hd.HandoverDuelRunner({
    onSoundCue: () => {
      soundCues += 1;
    },
  });
  const phases = [];
  let completed = 0;
  const dummySkin = { id: 'siamese', name: '暹罗猫' };
  const dummyAcc = { headTop: null, face: null, neck: null, deskProp: null, headset: false };

  runner.start(
    {
      fromSkin: dummySkin,
      toSkin: { id: 'orange-tabby', name: '大橘猫' },
      fromAccessories: dummyAcc,
      toAccessories: dummyAcc,
      playSound: true,
      playbackRate: 1.0,
      onPhaseChange: (p) => phases.push(p),
      onComplete: () => {
        completed += 1;
      },
    },
    1000,
  );
  assert.equal(runner.isActive(), true);
  runner.step(1600); // enter (0.60s)
  runner.step(2500); // stance (1.50s)
  runner.step(3100); // duel (2.10s) -> sound cue
  runner.step(4600); // still duel (3.60s) -> sound must not double-fire
  runner.step(6100); // retreat (5.10s)
  runner.step(7200); // settle (6.20s)
  runner.step(8000); // done (7.00s)

  assert.deepEqual(phases, ['enter', 'stance', 'duel', 'retreat', 'settle', 'done']);
  assert.equal(soundCues, 1);
  assert.equal(completed, 1);
  assert.equal(runner.isActive(), false);

  // Slow-motion playbackRate (0.5x) advances elapsed time at half speed
  runner.start(
    {
      fromSkin: dummySkin,
      toSkin: dummySkin,
      fromAccessories: dummyAcc,
      toAccessories: dummyAcc,
      playSound: false,
      playbackRate: 0.5,
    },
    20000,
  );
  runner.step(24000); // 4.0s wall time * 0.5 = 2.0s elapsed -> duel
  assert.equal(runner.getPhase(), 'duel');
  assert.ok(Math.abs(runner.getElapsedSec() - 2.0) < 0.01);
  runner.cancel();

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
    30000,
  );
  runner.step(31000);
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
    31200,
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
