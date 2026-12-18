#!/usr/bin/env node
/**
 * Unit tests for Momoyu 0.6.5-hot.11 "3 Emotion-Value Live-Cat Companion Dramas":
 * - Scene 1 (screen_boop): >=25m continuous typing without petting -> alert -> approach -> closeup
 *   -> pat ripples aligned to paw pad (R3 polish), click nose -> purr hearts, 12s timeout -> sulk -> idle
 * - Scene 2A (offwork_banner): offwork window (default 18:00 -5m..+10m), daily cap 1, slap 3~5 keys, 15s auto-dismiss
 * - Scene 2B (night_lamp): 22:00-04:00 typing, nightly cap 1 (cross-midnight dedup), blanket -> lamp -> yawn, toggle lamp
 * - Scene 3 (fish_sneak): >=5m idle -> sneak -> key/mouse 0.1s caught -> sweep -> pretend (4.0s expose window)
 *   -> expose within 4s vs escaped on timeout
 * - Quiet / paused / fullscreen / privacy / DND suppression gates
 * - Priority preemption: handover duel > live sticker > emotion drama
 * - Global 45m cooldown between natural triggers (preview bypasses cooldown & daily caps)
 * - Layer B purity guard: 0 diff in src-tauri/, package.json, package-lock.json
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadEmotionModule() {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, 'src/emotion2d/index.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = res.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
  };
}

function stepSeconds(ctrl, totalSec, dt = 0.05) {
  const steps = Math.ceil(totalSec / dt);
  for (let i = 0; i < steps; i++) {
    ctrl.step(Math.min(dt, totalSec - i * dt));
  }
}

test('Scene 1: 25m continuous typing triggers screen_boop, nose tap triggers purr, 12s timeout sulks & exits', async () => {
  const mod = await loadEmotionModule();
  let nowMs = new Date(2026, 11, 17, 14, 0, 0).getTime();
  const sounds = [];
  const storage = createMemoryStorage();
  const ctrl = new mod.EmotionDramaController({
    storage,
    now: () => nowMs,
    dateNow: () => new Date(nowMs),
    onSoundCue: (k) => sounds.push(k),
  });

  // Start typing streak
  ctrl.onUserKey('A');
  assert.equal(ctrl.isActive(), false);

  // Advance 24m (not enough)
  for (let m = 1; m <= 24; m++) {
    nowMs += 60_000;
    ctrl.onUserKey('B');
  }
  assert.equal(ctrl.isActive(), false);

  // Advance to 25m -> natural trigger!
  nowMs += 60_000;
  ctrl.onUserKey('C');
  assert.equal(ctrl.isActive(), true);
  assert.equal(ctrl.getActiveDramaId(), 'screen_boop');
  assert.equal(ctrl.getPhase(), 'alert');

  // alert (0.45s) -> approach (0.47s) -> closeup
  stepSeconds(ctrl, 0.5);
  assert.equal(ctrl.getPhase(), 'approach');
  stepSeconds(ctrl, 0.5);
  assert.equal(ctrl.getPhase(), 'closeup');
  assert.ok(sounds.includes('boop'));

  // Verify R3 polish: ripple origin aligned to paw pad center (528, 528), clear of right whiskers
  const snap = ctrl.getSnapshot();
  const ripple = snap.particles.find((p) => p.kind === 'ripple');
  assert.ok(ripple, 'closeup should spawn paw ripple');
  assert.equal(ripple.x, mod.EMOTION_PAW_RIPPLE_X);
  assert.equal(ripple.y, mod.EMOTION_PAW_RIPPLE_Y);
  assert.ok(ripple.x >= 520 && ripple.y >= 520, 'ripple center aligned to paw pad below whiskers');

  // Tap nose -> purr with hearts -> auto returns to idle after 2.8s
  const handled = ctrl.handleLogicalPointerDown(380, 315);
  assert.equal(handled, true);
  assert.equal(ctrl.getPhase(), 'purr');
  assert.ok(sounds.includes('purr'));
  assert.ok(ctrl.getSnapshot().particles.some((p) => p.kind === 'heart'));

  stepSeconds(ctrl, 2.9);
  assert.equal(ctrl.isActive(), false);

  // Preview trigger & 12s no-interaction sulk auto-retreat
  ctrl.trigger('screen_boop', { preview: true });
  stepSeconds(ctrl, 1.0);
  assert.equal(ctrl.getPhase(), 'closeup');
  stepSeconds(ctrl, 12.2);
  assert.equal(ctrl.getPhase(), 'sulk');
  assert.ok(sounds.includes('sulk'));
  stepSeconds(ctrl, 2.0);
  assert.equal(ctrl.isActive(), false);
});

test('Scene 2A: offwork_banner triggers in 18:00 window (once per day), slaps keys, auto-dismisses after 15s', async () => {
  const mod = await loadEmotionModule();
  let nowMs = new Date(2026, 11, 17, 17, 56, 0).getTime();
  const storage = createMemoryStorage();
  const ctrl = new mod.EmotionDramaController({
    storage,
    now: () => nowMs,
    dateNow: () => new Date(nowMs),
  });

  ctrl.onUserKey('Enter');
  assert.equal(ctrl.isActive(), true);
  assert.equal(ctrl.getActiveDramaId(), 'offwork_banner');
  assert.equal(ctrl.getPhase(), 'banner');

  // Typing slaps up to 5 key waves with 3 distinct key bubbles each
  ctrl.onUserKey('Space');
  const snap1 = ctrl.getSnapshot();
  const bubbles = snap1.particles.filter((p) => p.kind === 'keybubble');
  assert.equal(bubbles.length, 3);
  assert.equal(new Set(bubbles.map((b) => b.text)).size, 3, 'slapped key bubbles must be distinct');

  // 15s auto-dismiss
  stepSeconds(ctrl, 15.5);
  assert.equal(ctrl.isActive(), false);

  // Even after 45m cooldown passes, same day offwork cannot naturally trigger twice
  nowMs += 60 * 60 * 1000;
  // Reset time back to 18:02 same day for cap test
  nowMs = new Date(2026, 11, 17, 18, 2, 0).getTime();
  ctrl.updateSettings({ cooldownMs: 0 });
  ctrl.onUserKey('A');
  assert.equal(ctrl.isActive(), false, 'daily offwork cap = 1');
});

test('Scene 2B: night_lamp triggers at 22:00-04:00 (once per night), blanket->lamp->yawn, lamp click toggles', async () => {
  const mod = await loadEmotionModule();
  let nowMs = new Date(2026, 11, 17, 22, 30, 0).getTime();
  const storage = createMemoryStorage();
  const ctrl = new mod.EmotionDramaController({
    storage,
    now: () => nowMs,
    dateNow: () => new Date(nowMs),
  });

  ctrl.onUserKey('K');
  assert.equal(ctrl.isActive(), true);
  assert.equal(ctrl.getActiveDramaId(), 'night_lamp');
  assert.equal(ctrl.getSnapshot().lampOn, false);

  // 0.65s -> blanket deployed & lamp turns on
  stepSeconds(ctrl, 0.7);
  assert.equal(ctrl.getSnapshot().lampOn, true);
  assert.ok(ctrl.getSnapshot().blanketProgress >= 0.99);

  // 1.25s -> yawn triggers
  stepSeconds(ctrl, 0.6);
  assert.ok(ctrl.getSnapshot().s2YawnTimer > 0);

  // Click lamp toggles off
  const handled = ctrl.handleLogicalPointerDown(120, 340);
  assert.equal(handled, true);
  assert.equal(ctrl.getSnapshot().lampOn, false);

  // Cancel & test cross-midnight 01:15 still belongs to same night session -> no duplicate trigger
  ctrl.cancel();
  nowMs = new Date(2026, 11, 18, 1, 15, 0).getTime();
  ctrl.updateSettings({ cooldownMs: 0 });
  ctrl.onUserKey('L');
  assert.equal(ctrl.isActive(), false, 'nightly cap = 1 across midnight');
});

test('Scene 3: 5m idle triggers fish_sneak, input triggers 0.1s caught->sweep->pretend(4s), expose vs timeout escaped', async () => {
  const mod = await loadEmotionModule();
  let nowMs = new Date(2026, 11, 17, 15, 0, 0).getTime();
  const storage = createMemoryStorage();
  const ctrl = new mod.EmotionDramaController({
    storage,
    now: () => nowMs,
    dateNow: () => new Date(nowMs),
  });

  // 4m59s idle -> not yet
  nowMs += 4 * 60 * 1000 + 59_000;
  ctrl.step(0.05);
  assert.equal(ctrl.isActive(), false);

  // 5m01s idle -> sneak!
  nowMs += 2_000;
  ctrl.step(0.05);
  assert.equal(ctrl.isActive(), true);
  assert.equal(ctrl.getActiveDramaId(), 'fish_sneak');
  assert.equal(ctrl.getPhase(), 'sneak');

  // Pointer move during 1.8s sneak grace window must NOT interrupt sneak (prevents companion preview insta-kill)
  assert.ok(ctrl.getSnapshot().s3SneakGraceLeftSec >= 1.6, 'sneak grace window must be >= 1.6s');
  ctrl.onUserPointerActivity();
  assert.equal(ctrl.getPhase(), 'sneak', 'pointer jitter during 1.8s grace window must keep sneak');

  // After 1.8s grace expires -> pointer move triggers 0.1s caught freeze!
  stepSeconds(ctrl, 1.9);
  assert.equal(ctrl.getSnapshot().s3SneakGraceLeftSec, 0);
  ctrl.onUserPointerActivity();
  assert.equal(ctrl.getPhase(), 'caught');

  // 0.12s -> sweep, 0.48s -> pretend with 4.0s expose window
  stepSeconds(ctrl, 0.15);
  assert.equal(ctrl.getPhase(), 'sweep');
  stepSeconds(ctrl, 0.55);
  assert.equal(ctrl.getPhase(), 'pretend');
  assert.ok(ctrl.getSnapshot().s3ExposeLeftSec > 3.5);

  // Tap head within 4s -> exposed shy egg!
  assert.equal(ctrl.handleLogicalPointerDown(380, 260), true);
  assert.equal(ctrl.getPhase(), 'exposed');
  assert.ok(ctrl.getSnapshot().particles.some((p) => p.kind === 'fish'));

  // Now test 4.0s timeout -> escaped!
  ctrl.trigger('fish_sneak', { preview: true, startWithAwayTeaser: false });
  assert.equal(ctrl.getPhase(), 'sneak');
  ctrl.onUserKey('A');
  assert.equal(ctrl.getPhase(), 'caught');
  stepSeconds(ctrl, 0.7);
  assert.equal(ctrl.getPhase(), 'pretend');
  stepSeconds(ctrl, 4.1);
  assert.equal(ctrl.getPhase(), 'escaped');
  stepSeconds(ctrl, 2.3);
  assert.equal(ctrl.isActive(), false);
});

test('Global 45m cooldown, quiet/privacy/fullscreen gates, and priority preemption (handover > sticker > emotion)', async () => {
  const mod = await loadEmotionModule();
  let nowMs = new Date(2026, 11, 17, 15, 0, 0).getTime();
  const storage = createMemoryStorage();
  const ctrl = new mod.EmotionDramaController({
    storage,
    now: () => nowMs,
    dateNow: () => new Date(nowMs),
  });

  // Trigger naturally via 5m idle
  nowMs += 5 * 60 * 1000 + 1000;
  ctrl.step(0.05);
  assert.equal(ctrl.isActive(), true);
  ctrl.cancel();

  // Within 45m cooldown, another natural trigger is blocked
  nowMs += 40 * 60 * 1000;
  assert.equal(ctrl.canNaturalTrigger(nowMs), false);
  // After 45m cooldown, natural trigger allowed again
  nowMs += 6 * 60 * 1000;
  assert.equal(ctrl.canNaturalTrigger(nowMs), true);

  // Quiet / fullscreen / privacy / paused / dnd gates block natural triggers and clear active natural drama
  for (const gateKey of ['quietMode', 'paused', 'fullscreenYielded', 'privacyMode', 'dndMode']) {
    ctrl.trigger('screen_boop', { preview: false });
    assert.equal(ctrl.isActive(), true);
    ctrl.updateGate({ [gateKey]: true });
    assert.equal(ctrl.isActive(), false, `${gateKey} must immediately clear active natural drama`);
    assert.equal(ctrl.canNaturalTrigger(nowMs + 50 * 60 * 1000), false, `${gateKey} must block natural trigger`);
    ctrl.updateGate({ [gateKey]: false });
    nowMs += 50 * 60 * 1000;
  }

  // Higher priority preemption: handoverDuel > liveSticker > emotionDrama (even during preview!)
  ctrl.trigger('offwork_banner', { preview: true });
  assert.equal(ctrl.isActive(), true);
  ctrl.updateGate({ handoverDuelActive: true });
  assert.equal(ctrl.isActive(), false, 'handover duel must preempt emotion drama');
  assert.equal(ctrl.trigger('screen_boop', { preview: true }), false);
  ctrl.updateGate({ handoverDuelActive: false });

  ctrl.trigger('night_lamp', { preview: true });
  assert.equal(ctrl.isActive(), true);
  ctrl.updateGate({ stickerPerfActive: true });
  assert.equal(ctrl.isActive(), false, 'live sticker must preempt emotion drama');
  assert.equal(ctrl.trigger('fish_sneak', { preview: true }), false);
  ctrl.updateGate({ stickerPerfActive: false });
});

test('R1 fixes: transparent viewport bottom-anchor, offwork plugin_kv key, night auto-dismiss, fishing/treat mutex, and accessory catalog purity', async () => {
  const mod = await loadEmotionModule();

  // 1) Transparent desktop viewport anchors S1 tightly to bottom edge and scales S2/S3 ~1.6x bigger than studio
  const vpS1 = mod.computeEmotionViewport(840, 880, {
    backdropMode: 'transparent',
    dramaId: 'screen_boop',
    cssW: 420,
    dpr: 2,
  });
  assert.ok(Math.abs(vpS1.oy + mod.EMOTION_LOGICAL_H * vpS1.scale - 880) < 0.5, 'S1 must touch bottom edge');
  const vpS2 = mod.computeEmotionViewport(840, 880, {
    backdropMode: 'transparent',
    dramaId: 'offwork_banner',
    cssW: 420,
    dpr: 2,
  });
  const vpStudio = mod.computeEmotionViewport(840, 880, { backdropMode: 'studio' });
  assert.ok(vpS2.scale > vpStudio.scale * 1.45, 'transparent desktop S2/S3 scale must be tight and full-bodied');

  // 2) readConfiguredOffworkTime reads real registry fallback key momoyu_plugin_kv_v1_offwork-clock
  const kvStorage = createMemoryStorage({
    'momoyu_plugin_kv_v1_offwork-clock': JSON.stringify({ endHour: 19, endMin: 30 }),
  });
  assert.deepEqual(mod.readConfiguredOffworkTime(kvStorage), { hour: 19, min: 30 });

  // 3) Night lamp non-preview auto-dismisses when leaving 22:00-04:00 or after 30m idle
  let nowMs = new Date(2026, 11, 17, 23, 30, 0).getTime();
  const ctrl = new mod.EmotionDramaController({
    storage: createMemoryStorage(),
    now: () => nowMs,
    dateNow: () => new Date(nowMs),
  });
  ctrl.onUserKey('A');
  assert.equal(ctrl.getActiveDramaId(), 'night_lamp');
  // Move clock to 04:05 -> auto dismiss!
  nowMs = new Date(2026, 11, 18, 4, 5, 0).getTime();
  ctrl.step(0.05);
  assert.equal(ctrl.isActive(), false, 'night_lamp must auto-dismiss after leaving 22:00-04:00');

  // 4) Fishing / treat / cafe / draggingOrSulking mutex preempts active emotion drama immediately
  for (const mutexKey of ['fishingActive', 'treatActive', 'cafeActive', 'draggingOrSulking']) {
    ctrl.trigger('screen_boop', { preview: true });
    assert.equal(ctrl.isActive(), true);
    ctrl.updateGate({ [mutexKey]: true });
    assert.equal(ctrl.isActive(), false, `${mutexKey} must preempt active emotion drama`);
    assert.equal(ctrl.trigger('offwork_banner', { preview: false }), false, `${mutexKey} must block natural trigger`);
    ctrl.updateGate({ [mutexKey]: false });
  }

  // 4b) Audio volume & mute alignment with catAudio volume source
  mod.emotionDramaAudio.bindVolumeSource({
    getExternalSfxVolume: () => 0,
    getMasterVolume: () => 0.55,
    isMuted: () => true,
  });
  assert.equal(mod.emotionDramaAudio.getEffectiveGainScale(), 0, 'muted source must silence drama audio');
  assert.equal(mod.emotionDramaAudio.getEffectiveGainScale(true), 0, 'muted source must silence even forceAllowed');
  mod.emotionDramaAudio.bindVolumeSource({
    getExternalSfxVolume: () => 0.42,
    getMasterVolume: () => 0.42,
    isMuted: () => false,
  });
  assert.ok(Math.abs(mod.emotionDramaAudio.getEffectiveGainScale() - 0.42) < 1e-6);
  mod.emotionDramaAudio.bindVolumeSource(null);

  // 5) Engine wiring: fxAtlasHostOverrideActive mutex, draggingOrSulking gate & audio binding
  const engineSrc = fs.readFileSync(path.join(repoRoot, 'src/catEngine.ts'), 'utf8');
  assert.ok(engineSrc.includes('this.fxAtlasHostOverrideActive'), 'catEngine must gate emotion drama with fxAtlasHostOverrideActive');
  assert.ok(engineSrc.includes('draggingOrSulking: this.isDraggingOrSulking()'), 'catEngine must pass draggingOrSulking gate');
  assert.ok(engineSrc.includes('emotionDramaAudio.bindVolumeSource(catAudio)'), 'catEngine must align emotionDramaAudio with catAudio');

  // If host main.ts has already integrated emotion dramas, verify its full contract too
  const mainSrc = fs.readFileSync(path.join(repoRoot, 'src/main.ts'), 'utf8');
  if (mainSrc.includes('isEmotionDramaActive')) {
    assert.ok(mainSrc.includes("loadPluginKv<{ endHour?: number; endMin?: number } | null>('offwork-clock'"));
    assert.ok(mainSrc.includes('!active3d && engine?.isEmotionDramaActive()'));
  }

  // 6) Renderer includes dedicated drawers for ACCESSORY_CATALOG items without misattributed fallbacks
  const rendererSrc = fs.readFileSync(path.join(repoRoot, 'src/emotion2d/emotionDramaRenderer.ts'), 'utf8');
  for (const fn of [
    'drawSproutAccessory',
    'drawHaloAccessory',
    'drawChefHatAccessory',
    'drawFishClipAccessory',
    'drawPixelShades',
    'drawHeartBlushAccessory',
  ]) {
    assert.ok(rendererSrc.includes(`function ${fn}`), `renderer must implement ${fn}`);
  }
});

test('Layer B hot-update purity: 0 diff in src-tauri/, package.json, package-lock.json & settings UI contract', () => {
  const diffOut = execSync(
    'git diff origin/main -- src-tauri/ package.json package-lock.json',
    { cwd: repoRoot, encoding: 'utf8' },
  ).trim();
  assert.equal(diffOut, '', 'Layer B hot update must have 0 lines changed in src-tauri/, package.json, package-lock.json');

  // When companion settings UI has integrated emotion dramas, verify all 4 controls exist
  const companionSrc = fs.readFileSync(path.join(repoRoot, 'src/companionMain.ts'), 'utf8');
  if (companionSrc.includes('sw-emotion-dramas') || companionSrc.includes('btn-demo-emotion-')) {
    assert.ok(companionSrc.includes('id="sw-emotion-dramas"'), 'companion settings must include master toggle');
    assert.ok(companionSrc.includes('id="btn-demo-emotion-boop"'), 'companion settings must include screen_boop demo button');
    assert.ok(companionSrc.includes('id="btn-demo-emotion-work"'), 'companion settings must include offwork&night demo button');
    assert.ok(companionSrc.includes('id="btn-demo-emotion-sneak"'), 'companion settings must include fish_sneak demo button');
  }
});
