#!/usr/bin/env node
/**
 * Wave 1 · Track B automated tests:
 * - Second-order damped spring squash & stretch convergence & safe bounds
 * - `prefers-reduced-motion` zeroing for both spring and gaze
 * - Quiet mode restraint & active-user-only haptic guard
 * - Gentle gaze offset clamping, far-pointer falloff, sleep/doze re-centering, zero idle RAF spin
 * - macOS-only settings row conditional visibility & structural wiring checks
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'stub-tauri',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents:
              'export const invoke = async () => true; export const listen = async () => () => {};',
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

const petFeel = await loadTsModule('src/petFeel.ts');

test('damped spring produces soft squash-stretch on pet/boop/chin/feed and converges to exact 1.0', () => {
  const spring = petFeel.createPetSquashSpring();
  assert.equal(spring.isSettled(), true);
  assert.deepEqual(spring.sample(), {
    scaleX: 1,
    scaleY: 1,
    offsetY: 0,
    value: 0,
    velocity: 0,
    settled: true,
  });

  // Head pet squashes slightly wider & lower
  spring.kick('pet');
  assert.equal(spring.isSettled(), false);
  const peak = spring.step(1 / 60);
  assert.ok(peak.scaleX > 1.01 && peak.scaleX <= 1.18, `expected soft squash scaleX, got ${peak.scaleX}`);
  assert.ok(peak.scaleY < 0.99 && peak.scaleY >= 0.84, `expected soft squash scaleY, got ${peak.scaleY}`);
  assert.ok(peak.offsetY > 0, `expected positive downward offsetY, got ${peak.offsetY}`);

  // Simulate 2.5 seconds at 60Hz -> must smoothly converge back to exact 1.0 & settle
  let last = peak;
  for (let i = 0; i < 150; i++) {
    last = spring.step(1 / 60);
    assert.ok(last.scaleX >= 0.82 && last.scaleX <= 1.18, 'scaleX stays safely bounded');
    assert.ok(last.scaleY >= 0.82 && last.scaleY <= 1.18, 'scaleY stays safely bounded');
  }
  assert.equal(last.settled, true);
  assert.equal(spring.isSettled(), true);
  assert.equal(last.scaleX, 1);
  assert.equal(last.scaleY, 1);
  assert.equal(last.offsetY, 0);

  // Chin scratch gently stretches upward
  spring.kick('chin');
  const chinSample = spring.step(1 / 60);
  assert.ok(chinSample.scaleX < 1 && chinSample.scaleY > 1 && chinSample.offsetY < 0);

  // Rapid spam stays bounded (never clips/explodes)
  for (let i = 0; i < 20; i++) {
    spring.kick('boop', 1.5);
    const out = spring.step(1 / 60);
    assert.ok(out.scaleX >= 0.84 && out.scaleX <= 1.16, `clamped scaleX=${out.scaleX}`);
    assert.ok(out.scaleY >= 0.84 && out.scaleY <= 1.16, `clamped scaleY=${out.scaleY}`);
  }
});

test('prefers-reduced-motion zeroes spring and gaze immediately and prevents motion', () => {
  const spring = petFeel.createPetSquashSpring();
  spring.kick('boop');
  assert.equal(spring.isSettled(), false);

  spring.setPreferences({ reducedMotion: true });
  assert.equal(spring.isSettled(), true);
  assert.equal(spring.sample().scaleX, 1);
  assert.equal(spring.sample().scaleY, 1);
  assert.equal(spring.sample().offsetY, 0);

  // Subsequent kicks under reduced-motion remain zeroed
  spring.kick('pet');
  spring.kick('feed');
  const after = spring.step(1 / 60);
  assert.equal(after.settled, true);
  assert.equal(after.scaleX, 1);
  assert.equal(after.scaleY, 1);
  assert.equal(after.offsetY, 0);

  // Gentle gaze under reduced-motion stays at (0, 0) and needs no RAF frame
  const gaze = petFeel.createGentleGazeController();
  gaze.setReducedMotion(true);
  const tgt = gaze.updateTarget({
    pointerX: 300,
    pointerY: 180,
    headX: 210,
    headY: 160,
    enabled: true,
    sleeping: false,
    dozing: false,
    reducedMotion: true,
    pointerActive: true,
  });
  assert.deepEqual(tgt, { x: 0, y: 0, active: false });
  assert.equal(gaze.isSettled(), true);
  assert.equal(gaze.needsFrame(), false);
});

test('gentle gaze clamps pupil offset, falls off when far, re-centers on sleep/doze, and does not spin idle RAF', () => {
  const gaze = petFeel.createGentleGazeController({ lerpRate: 12, settleEps: 0.001 });
  assert.equal(gaze.isSettled(), true);
  assert.equal(gaze.needsFrame(), false);

  // Near pointer produces bounded offset toward pointer
  const nearTarget = gaze.updateTarget({
    pointerX: 320,
    pointerY: 120,
    headX: 210,
    headY: 160,
    radius: 140,
    farRadius: 380,
    maxOffsetX: 0.32,
    maxOffsetY: 0.24,
    enabled: true,
    sleeping: false,
    dozing: false,
    reducedMotion: false,
    pointerActive: true,
  });
  assert.equal(nearTarget.active, true);
  assert.ok(nearTarget.x > 0 && nearTarget.x <= 0.32, `nearTarget.x=${nearTarget.x}`);
  assert.ok(nearTarget.y < 0 && nearTarget.y >= -0.24, `nearTarget.y=${nearTarget.y}`);
  assert.equal(gaze.needsFrame(), true);

  let state = gaze.snapshot();
  for (let i = 0; i < 80; i++) {
    state = gaze.step(1 / 60);
  }
  assert.equal(state.settled, true);
  assert.equal(gaze.needsFrame(), false, 'once converged to steady target, zero extra RAF needed');

  // Far pointer smoothly returns to (0, 0)
  const farTarget = petFeel.computeGentleGazeTarget({
    pointerX: 1200,
    pointerY: 900,
    headX: 210,
    headY: 160,
    radius: 140,
    farRadius: 380,
    maxOffsetX: 0.32,
    maxOffsetY: 0.24,
    enabled: true,
    sleeping: false,
    dozing: false,
    reducedMotion: false,
    pointerActive: true,
  });
  assert.deepEqual(farTarget, { x: 0, y: 0, active: false });

  // Sleeping or dozing re-centers smoothly and settles cleanly with needsFrame() === false
  gaze.updateTarget({
    pointerX: 320,
    pointerY: 120,
    headX: 210,
    headY: 160,
    enabled: true,
    sleeping: true,
    dozing: false,
    reducedMotion: false,
    pointerActive: true,
  });
  for (let i = 0; i < 80; i++) {
    state = gaze.step(1 / 60);
  }
  assert.equal(state.x, 0);
  assert.equal(state.y, 0);
  assert.equal(state.settled, true);
  assert.equal(gaze.needsFrame(), false);

  // Dozing also targets exact (0, 0)
  const dozeTarget = petFeel.computeGentleGazeTarget({
    pointerX: 280,
    pointerY: 140,
    headX: 210,
    headY: 160,
    enabled: true,
    sleeping: false,
    dozing: true,
    reducedMotion: false,
    pointerActive: true,
  });
  assert.deepEqual(dozeTarget, { x: 0, y: 0, active: false });
});

test('quiet mode attenuates spring and restrains haptics while active-user guard blocks background triggers', () => {
  const normal = petFeel.createPetSquashSpring();
  const quiet = petFeel.createPetSquashSpring();
  quiet.setPreferences({ quietMode: true });

  normal.kick('pet');
  quiet.kick('pet');
  const normalStep = normal.step(1 / 60);
  const quietStep = quiet.step(1 / 60);
  assert.ok(
    Math.abs(quietStep.scaleX - 1) < Math.abs(normalStep.scaleX - 1),
    'quiet mode should visibly soften spring bounce',
  );

  // Haptic guard rules
  assert.equal(
    petFeel.shouldTriggerPetHaptic({
      enabled: true,
      supported: true,
      quietMode: false,
      isUserInteraction: true,
    }),
    true,
  );
  // Typing / background timer / auto animation (isUserInteraction: false) NEVER vibrates
  assert.equal(
    petFeel.shouldTriggerPetHaptic({
      enabled: true,
      supported: true,
      quietMode: false,
      isUserInteraction: false,
    }),
    false,
  );
  // Disabled switch -> 0 triggers
  assert.equal(
    petFeel.shouldTriggerPetHaptic({
      enabled: false,
      supported: true,
      quietMode: false,
      isUserInteraction: true,
    }),
    false,
  );
  // Quiet mode suppresses passive desktop haptic bursts, allows explicit settings "试摸一下" preview
  assert.equal(
    petFeel.shouldTriggerPetHaptic({
      enabled: true,
      supported: true,
      quietMode: true,
      isUserInteraction: true,
    }),
    false,
  );
  assert.equal(
    petFeel.shouldTriggerPetHaptic({
      enabled: true,
      supported: true,
      quietMode: true,
      isUserInteraction: true,
      isTestPreview: true,
    }),
    true,
  );
});

test('settings haptic row visibility is macOS-only (supported === true)', () => {
  assert.equal(petFeel.resolveHapticSettingVisibility({ supported: true, enabled: true }), true);
  assert.equal(petFeel.resolveHapticSettingVisibility({ supported: true, enabled: false }), true);
  assert.equal(petFeel.resolveHapticSettingVisibility({ supported: false, enabled: false }), false);
  assert.equal(petFeel.resolveHapticSettingVisibility(null), false);
});

test('structural wiring covers Rust commands, settings 1-row UI, popover pet haptic, and 2D/3D engines', () => {
  const configRs = read('src-tauri/src/config.rs');
  assert.match(configRs, /#\[serde\(default = "default_true"\)\]\s+pub haptic_purr_enabled: bool/);

  const libRs = read('src-tauri/src/lib.rs');
  assert.match(libRs, /mod haptics;/);
  assert.match(libRs, /fn trigger_cat_haptic\(/);
  assert.match(libRs, /fn get_haptic_capabilities\(/);
  assert.match(libRs, /trigger_cat_haptic,\s+get_haptic_capabilities,/);

  const companion = read('src/companionMain.ts');
  assert.match(companion, /resolveHapticSettingVisibility\(hapticCapabilities\)/);
  assert.match(companion, /id="row-haptic-purr"/);
  assert.match(companion, /触控板呼噜反馈/);
  assert.match(companion, /摸头或喂猫条时，触控板发出细腻微震动/);
  assert.match(companion, /id="btn-test-haptic-purr"[^>]*>试摸一下<\/button>/);
  assert.match(companion, /id="sw-haptic-purr"/);

  const popover = read('src/petPopover/view.ts');
  assert.match(popover, /triggerCatHaptic\('purr_short'\)/);

  const engine2d = read('src/catEngine.ts');
  assert.match(engine2d, /createPetSquashSpring\(\)/);
  assert.match(engine2d, /createGentleGazeController\(\)/);
  assert.match(engine2d, /triggerCatHaptic\('purr_short'\)/);
  assert.match(engine2d, /triggerCatHaptic\('purr_long'\)/);
  assert.match(engine2d, /triggerCatHaptic\('boop'\)/);

  const engine3d = read('src/catEngine3d.ts');
  assert.match(engine3d, /createPetSquashSpring\(\)/);
  assert.match(engine3d, /createGentleGazeController\(\)/);
  assert.match(engine3d, /triggerCatHaptic\('purr_short'\)/);
  assert.match(engine3d, /triggerCatHaptic\('purr_long'\)/);
  assert.match(engine3d, /triggerCatHaptic\('boop'\)/);
});

test('QA regression: P0-1, P0-2, P1-1..P1-5, and P2-1..P2-3 invariants hold', async () => {
  // P0-1: macOS AppKit NSHapticFeedbackPerformanceTimeNow === 1 (not DrawCompleted = 2)
  const hapticsRs = read('src-tauri/src/haptics.rs');
  assert.match(hapticsRs, /pub const PERFORMANCE_TIME_NOW: usize = 1;/);
  // P1-1: non-macOS non-test dead_code isolation
  assert.match(hapticsRs, /#\[cfg\(any\(target_os = "macos", test\)\)\][\s\S]{0,120}pub enum NativeFeedbackPattern/);
  assert.match(hapticsRs, /#\[cfg\(any\(target_os = "macos", test\)\)\][\s\S]{0,120}pub enum HapticPattern/);
  // P1-2: run_on_main_thread failure silently drops (no dispatch_async_f fallback) & Exit cancels in-flight threads
  assert.doesNotMatch(hapticsRs, /\.is_err\(\)\s*\{\s*macos_native::perform_feedback_safe/);
  const libRs = read('src-tauri/src/lib.rs');
  assert.match(
    libRs,
    /tauri::RunEvent::Exit \| tauri::RunEvent::ExitRequested[\s\S]{0,120}haptics::sync_enabled\(false\);/,
  );

  // P0-2: applyPetInteraction defaults allowHaptics=false so remote friend visits & OBS never vibrate,
  // and outer pet/tap cases never duplicate engine triggerCatHaptic calls
  const petInteractionSrc = read('src/petInteraction.ts');
  const outerPetIdx = petInteractionSrc.lastIndexOf("case 'pet':");
  assert.ok(outerPetIdx > 0, 'outer case pet should exist');
  assert.doesNotMatch(petInteractionSrc.slice(outerPetIdx), /triggerCatHaptic/);

  const invoked = [];
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, 'src/petInteraction.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'spy-tauri',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: `export const invoke = async (cmd, payload) => { globalThis.__QA_HAPTIC_CALLS__?.push({ cmd, payload }); return true; };`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  globalThis.__QA_HAPTIC_CALLS__ = invoked;
  globalThis.window = { __TAURI_INTERNALS__: {} };
  const prevNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
    configurable: true,
    enumerable: true,
    writable: true,
  });
  try {
    const mod = await import(
      `data:text/javascript;base64,${Buffer.from(res.outputFiles[0].text, 'utf8').toString('base64')}`,
    );
    const noopTarget = {
      triggerHappyDemo() {},
      triggerCrossDemo() {},
      triggerBoopDemo() {},
      triggerChinScratchDemo() {},
      triggerDizzyDemo() {},
      triggerSleepDemo() {},
      triggerCuriousDemo() {},
      triggerWakeDemo() {},
      applyRemotePet() {},
      applyRemoteTap() {},
      triggerFeelSpring() {},
      setDragging() {},
      updateDragVelocity() {},
    };
    // Remote friend visit uses source: 'desktop' WITHOUT allowHaptics -> MUST emit 0 haptics
    mod.applyPetInteraction(noopTarget, false, { kind: 'emotion', emotion: 'happy', source: 'desktop' });
    mod.applyPetInteraction(noopTarget, false, { kind: 'emotion', emotion: 'boop', source: 'desktop' });
    // Direct pet/tap via applyPetInteraction does NOT duplicate triggerCatHaptic
    mod.applyPetInteraction(noopTarget, false, { kind: 'pet', zone: 'head' });
    mod.applyPetInteraction(noopTarget, false, { kind: 'tap', zone: 'nose' });
    assert.equal(invoked.length, 0, `passive/remote or duplicate calls must not vibrate: ${JSON.stringify(invoked)}`);
    // Explicit active local interaction with allowHaptics: true triggers once
    mod.applyPetInteraction(
      noopTarget,
      false,
      { kind: 'emotion', emotion: 'boop', source: 'menu' },
      { allowHaptics: true },
    );
    assert.equal(invoked.length, 1);
    assert.deepEqual(invoked[0], { cmd: 'trigger_cat_haptic', payload: { pattern: 'boop' } });
  } finally {
    delete globalThis.__QA_HAPTIC_CALLS__;
    delete globalThis.window;
    if (prevNavigatorDesc) {
      Object.defineProperty(globalThis, 'navigator', prevNavigatorDesc);
    } else {
      delete globalThis.navigator;
    }
  }

  // P1-3: petPopover syncs quietMode, listens to momoyu-quiet-mode-updated, and idle dismiss does not vibrate
  const popover = read('src/petPopover/view.ts');
  assert.match(popover, /quietMode:\s*getQuietCatMode\(\)/);
  assert.match(popover, /listen<\{ enabled\?: boolean \}>\('momoyu-quiet-mode-updated'/);
  assert.match(popover, /cat\.onclick = \(\) => \{\s*if \(pose === 'idle'\) \{\s*void dismiss\(\);/);

  // P1-4: 3D busy includes !this.petFeelSpring.isSettled() & peek restores catRoot.scale.setScalar(0.90)
  const engine3d = read('src/catEngine3d.ts');
  assert.match(engine3d, /this\.agentThinking \|\|\s*!this\.petFeelSpring\.isSettled\(\)/);
  assert.match(engine3d, /if \(peek > 0\.004\) \{\s*if \(!this\.isHandoverActive\(\)\) \{\s*this\.catRoot\.scale\.setScalar\(0\.90\);/);

  // P1-5: no per-frame detectPrefersReducedMotion() in 2D/3D engines; main.ts subscribes to MediaQueryList change
  const engine2d = read('src/catEngine.ts');
  assert.doesNotMatch(engine2d, /detectPrefersReducedMotion\(\)/);
  assert.doesNotMatch(engine3d, /detectPrefersReducedMotion\(\)/);
  const mainTs = read('src/main.ts');
  assert.match(mainTs, /subscribePrefersReducedMotion\(/);

  // P2-1: explicit aria-label preserved / closest('.cp-ctrl-row') lookup
  const companion = read('src/companionMain.ts');
  assert.match(companion, /toggle\.getAttribute\('aria-label'\)\?\.trim\(\)/);
  assert.match(companion, /toggle\.closest\('\.cp-ctrl-row'\)/);

  // P2-2: .cp-haptic-test-btn has subtle border & background surface
  const prefsCss = read('src/ui/companion/preferences.css');
  assert.match(prefsCss, /\.cp-haptic-test-btn\s*\{[\s\S]*border:\s*1px solid/);

  // P2-3: __MOMOYU_PET_FEEL__ gated behind import.meta.env.DEV
  assert.match(mainTs, /if \(import\.meta\.env\.DEV\) \{\s*\(window as unknown as Record<string, unknown>\)\.__MOMOYU_PET_FEEL__/);
});
