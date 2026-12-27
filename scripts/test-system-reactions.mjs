import { strict as assert } from 'node:assert';
import test from 'node:test';
import { build } from 'esbuild';

async function loadCore() {
  const out = await build({
    entryPoints: ['src/systemReactionCore.ts'],
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'node',
  });
  const code = out.outputFiles[0].text;
  const modUrl = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return import(modUrl);
}

test('priority gating blocks reactions during privacy / treat / rage / drag and restores cleanly', async () => {
  const { SystemReactionCoordinator } = await loadCore();
  let blocked = true;
  const bubbles = [];
  const ctrl = new SystemReactionCoordinator({
    isBlocked: () => blocked,
    onBubbleChange: (t) => bubbles.push(t),
    random01: () => 0.0,
  });

  const denied = ctrl.tryTrigger({ op: 'trash_empty', count: 4 }, 1000);
  assert.equal(denied.accepted, false);
  assert.equal(denied.reason, 'blocked_by_higher_priority');
  assert.equal(bubbles.length, 0);

  blocked = false;
  const ok = ctrl.tryTrigger({ op: 'trash_empty', count: 12 }, 1200);
  assert.equal(ok.accepted, true);
  assert.equal(ok.reaction.bulk, true);
  assert.equal(ok.reaction.durationMs, 2100);
  assert.equal(bubbles[0], '哇全空啦～');
});

test('hot-swap allows file_copy/file_cut -> file_paste and file_trash -> trash_empty while guarding unrelated busy ops', async () => {
  const { SystemReactionCoordinator } = await loadCore();
  const ctrl = new SystemReactionCoordinator({
    isBlocked: () => false,
    random01: () => 0.9,
  });

  const copy = ctrl.tryTrigger({ op: 'file_copy', count: 2 }, 1000);
  assert.equal(copy.accepted, true);

  // Unrelated op while busy -> rejected
  const shot = ctrl.tryTrigger({ op: 'screenshot', count: 1 }, 1200);
  assert.equal(shot.accepted, false);
  assert.equal(shot.reason, 'busy');

  // Hot-swap file_copy -> file_paste -> accepted!
  const paste = ctrl.tryTrigger({ op: 'file_paste', count: 1 }, 1350);
  assert.equal(paste.accepted, true);
  assert.equal(paste.reaction.hotSwappedFrom, 'file_copy');

  // After paste completes (950ms), file_trash -> trash_empty hot-swaps too
  const trash = ctrl.tryTrigger({ op: 'file_trash', count: 3 }, 3000);
  assert.equal(trash.accepted, true);
  const empty = ctrl.tryTrigger({ op: 'trash_empty', count: 5 }, 3300);
  assert.equal(empty.accepted, true);
  assert.equal(empty.reaction.hotSwappedFrom, 'file_trash');
});

test('enforces per-op cooldowns cleanly', async () => {
  const { SystemReactionCoordinator } = await loadCore();
  const ctrl = new SystemReactionCoordinator({
    isBlocked: () => false,
    random01: () => 0.9,
  });

  assert.equal(ctrl.tryTrigger({ op: 'file_copy', count: 1 }, 1000).accepted, true);
  ctrl.finishActive();
  // Within 2500ms cooldown
  const dup = ctrl.tryTrigger({ op: 'file_copy', count: 1 }, 3400);
  assert.equal(dup.accepted, false);
  assert.equal(dup.reason, 'cooldown');
  // Past 2500ms cooldown
  assert.equal(ctrl.tryTrigger({ op: 'file_copy', count: 3 }, 3501).accepted, true);
});

test('detects Cmd/Ctrl+S and Cmd/Ctrl+Z >= 3 hits in 3s with independent 15s cooldown', async () => {
  const { SystemReactionCoordinator } = await loadCore();
  const bubbles = [];
  const ctrl = new SystemReactionCoordinator({
    isBlocked: () => false,
    onBubbleChange: (t) => bubbles.push(t),
  });
  const mods = { cmdOrCtrl: true, alt: false, shift: false };

  // Two hits -> not enough yet
  assert.equal(ctrl.recordGlobalKeyDown(0x53, mods, 1000), null);
  assert.equal(ctrl.recordGlobalKeyDown(0x53, mods, 1600), null);
  // Alt/Shift modifier must be ignored
  assert.equal(ctrl.recordGlobalKeyDown(0x53, { cmdOrCtrl: true, alt: false, shift: true }, 1800), null);
  // Third hit within 3s -> triggers save_burst!
  const saveRes = ctrl.recordGlobalKeyDown(0x53, mods, 2200);
  assert.ok(saveRes?.accepted);
  assert.equal(saveRes.reaction.op, 'save_burst');
  assert.equal(bubbles.at(-1), '存好啦！');

  // Another 3 rapid saves within 15s -> blocked by 15s cooldown
  ctrl.finishActive();
  assert.equal(ctrl.recordGlobalKeyDown(0x53, mods, 5000), null);
  assert.equal(ctrl.recordGlobalKeyDown(0x53, mods, 5200), null);
  const cooled = ctrl.recordGlobalKeyDown(0x53, mods, 5400);
  assert.equal(cooled?.accepted, false);
  assert.equal(cooled?.reason, 'cooldown');

  // Undo burst is independent of save_burst cooldown!
  assert.equal(ctrl.recordGlobalKeyDown(0x5a, mods, 6000), null);
  assert.equal(ctrl.recordGlobalKeyDown(0x5a, mods, 6400), null);
  const undoRes = ctrl.recordGlobalKeyDown(0x5a, mods, 6800);
  assert.ok(undoRes?.accepted);
  assert.equal(undoRes.reaction.op, 'undo_burst');
  assert.equal(bubbles.at(-1), '要不重来？');

  // After 15s, save_burst works again
  ctrl.finishActive();
  assert.equal(ctrl.recordGlobalKeyDown(0x53, mods, 17300), null);
  assert.equal(ctrl.recordGlobalKeyDown(0x53, mods, 17600), null);
  const saveAgain = ctrl.recordGlobalKeyDown(0x53, mods, 17900);
  assert.equal(saveAgain?.accepted, true);
});

test('switching cats immediately clears leftover personality bubble and adapts copy', async () => {
  const { SystemReactionCoordinator, resolveReactionCatId } = await loadCore();
  assert.equal(resolveReactionCatId('black'), 'black');
  assert.equal(resolveReactionCatId('heimi'), 'black');
  assert.equal(resolveReactionCatId('calico'), 'calico');
  assert.equal(resolveReactionCatId('huajuan'), 'calico');
  assert.equal(resolveReactionCatId('ragdoll'), 'ragdoll');
  assert.equal(resolveReactionCatId('custom-user-cat'), 'ragdoll');

  const bubbles = [];
  const ctrl = new SystemReactionCoordinator({
    isBlocked: () => false,
    onBubbleChange: (t) => bubbles.push(t),
    random01: () => 0.0,
  });

  ctrl.onCatChanged('black');
  ctrl.tryTrigger({ op: 'trash_empty', count: 4 }, 1000);
  assert.equal(ctrl.getActiveBubble(), '干净了。');

  // Cat switch MUST immediately clear active bubble!
  ctrl.onCatChanged('calico');
  assert.equal(ctrl.getActiveBubble(), null);
  assert.equal(bubbles.at(-1), null);

  ctrl.finishActive();
  ctrl.tryTrigger({ op: 'trash_empty', count: 12 }, 5000);
  assert.equal(ctrl.getActiveBubble(), '爽翻啦！');

  // Disabling switch clears bubble and blocks further triggers
  ctrl.setEnabled(false);
  assert.equal(ctrl.getActiveBubble(), null);
  assert.equal(ctrl.tryTrigger({ op: 'screenshot', count: 1 }, 9000).accepted, false);
});

test('both clipboard actions yield to paste and trash, while unrelated operations stay blocked', async () => {
  const { SystemReactionCoordinator } = await loadCore();
  for (const first of ['file_copy', 'file_cut']) {
    for (const next of ['file_paste', 'file_trash']) {
      const bubbles = [];
      const c = new SystemReactionCoordinator({
        isBlocked: () => false, onBubbleChange: text => bubbles.push(text), random01: () => 1,
      });
      assert.ok(c.tryTrigger({ op: first }, 0, { forceBubble: true }).accepted);
      assert.equal(c.tryTrigger({ op: 'screenshot' }, 440).reason, 'busy');
      const change = c.tryTrigger({ op: next }, 620);
      assert.equal(change.reaction?.hotSwappedFrom, first, first + ' -> ' + next);
      assert.equal(c.getActiveReaction(625)?.op, next);
      assert.equal(c.getActiveBubble(), null);
      assert.equal(bubbles.at(-1), null);
      assert.equal(c.tryTrigger({ op: next }, 650).reason, 'cooldown');
      assert.equal(c.getActiveReaction(2100), null);
    }
  }
});

test('live controller replaces pose and scheduled Foley once, clears on disable and real breed changes', async () => {
  const out = await build({
    entryPoints: ['src/systemReactionController.ts'], bundle: true, format: 'esm',
    write: false, platform: 'node', loader: { '.mp3': 'empty' },
  });
  const { SystemReactionController } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const oldWindow = globalThis.window;
  const events = [];
  let hook = null;
  let busy = false;
  globalThis.window = { setTimeout, clearTimeout };
  try {
    const engine = { setSystemReactionHook(h) { hook = h; }, isBusyForSystemReaction: () => busy };
    const c = new SystemReactionController({
      getEngine2D: () => engine,
      onCursorReaction: op => events.push('forward ' + op),
    });
    // Observe real cue timing without creating an audio device or playing a sound.
    c.audio = {
      playPaperScoop: cut => events.push(cut ? 'cut' : 'copy'),
      playPaperSlap: () => events.push('paste'),
      playSandDig: i => events.push('dig' + i),
      stopAll: () => events.push('stop'),
    };
    function tick(frames) {
      for (let i = 0; i < frames; ++i) assert.ok(hook.step(1 / 60));
    }
    c.onCatChanged('black');
    assert.ok(c.trigger({ op: 'file_copy' }));
    tick(32);
    assert.ok(c.trigger({ op: 'file_paste' }));
    tick(15);
    assert.equal(c.trigger({ op: 'file_paste' }), false);
    assert.deepEqual(events.slice(-3), ['copy', 'stop', 'paste']);
    c.onCatChanged('black');
    assert.equal(c.getActiveOp(), 'file_paste');
    c.onCatChanged('calico');
    assert.equal(hook, null);
    assert.equal(c.isActive(), false);
    assert.equal(events.at(-1), 'stop');
    busy = true;
    assert.equal(c.trigger({ op: 'file_cut' }), false);
    busy = false;
    assert.ok(c.trigger({ op: 'file_cut' }));
    tick(37);
    assert.ok(c.trigger({ op: 'file_trash' }));
    tick(26);
    assert.deepEqual(events.slice(-3), ['cut', 'stop', 'dig0']);
    c.setEnabled(false);
    assert.equal(hook, null);
    assert.equal(events.at(-1), 'stop');
    assert.equal(c.trigger({ op: 'screenshot' }), false);
    c.setEnabled(true);
    assert.equal(c.isActive(), false);
    assert.ok(!events.some(x => x.startsWith('forward ')), 'native monitor already forwards OS events');
    const mods = { cmdOrCtrl: true, alt: false, shift: false };
    c.onGlobalKeyDown(0x53, mods);
    c.onGlobalKeyDown(0x53, mods);
    c.setEnabled(false);
    c.setEnabled(true);
    assert.equal(c.onGlobalKeyDown(0x53, mods), false);
    c.cancel();
  } finally {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});
