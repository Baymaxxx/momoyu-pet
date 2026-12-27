import { strict as assert } from 'node:assert';
import test from 'node:test';
import { build } from 'esbuild';

// Exercise the actual foreground path. A simulation tick alone cannot
// prove that a pose has made it into a rendered frame.
function renderContext(onArm = () => {}) {
  const noop = () => {};
  const ctx = new Proxy({}, { get: (t, k) => t[k] ?? noop });
  return {
    ctx, drawArm: onArm, leftShoulder: { x: 145, y: 236 }, rightShoulder: { x: 275, y: 236 },
    headX: 210, headY: 138, catCenterX: 210, catBaseY: 320, logicalW: 420,
  };
}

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

test('queued monitor cooldown starts at local receipt, while playback and priority use the live state', async () => {
  const { SystemReactionCoordinator } = await loadCore();
  const ops = ['file_copy', 'file_cut', 'file_paste', 'file_trash', 'file_delete_perm', 'screenshot', 'trash_empty'];
  for (const op of ops) {
    let blocked = true;
    const c = new SystemReactionCoordinator({ isBlocked: () => blocked });
    const input = { op, ts: 999999 };
    assert.equal(c.tryTrigger(input, 1366, { receivedAtMs: 0 }).reason, 'blocked_by_higher_priority');
    blocked = false;
    const first = c.tryTrigger(input, 1366, { receivedAtMs: 0 });
    assert.equal(first.reaction.startedAtMs, 1366);
    c.finishActive();
    const cooldown = ['trash_empty', 'screenshot'].includes(op) ? 3000 : 2500;
    assert.equal(c.tryTrigger(input, cooldown + 200, { receivedAtMs: cooldown - 1 }).reason, 'cooldown');
    assert.ok(c.tryTrigger(input, cooldown + 201, { receivedAtMs: cooldown }).accepted);
  }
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
      const rc = renderContext();
      for (let i = 0; i < frames; ++i) {
        assert.ok(hook.step(1 / 60));
        hook.drawForeground(rc);
      }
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

test('OS batches draw each pose before replacement, discard stale work and never replay after cancellation', async () => {
  const out = await build({
    entryPoints: ['src/systemReactionController.ts'], bundle: true, format: 'esm',
    write: false, platform: 'node', loader: { '.mp3': 'empty' },
  });
  const { SystemReactionController } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const oldWindow = globalThis.window;
  const oldPerformance = globalThis.performance;
  let now = 0;
  globalThis.window = { setTimeout, clearTimeout };
  globalThis.performance = { now: () => now };
  const ops = ['file_copy', 'file_cut', 'file_paste', 'file_trash', 'file_delete_perm', 'screenshot', 'trash_empty'];
  try {
    for (const mode of ['all', 'eco30', 'blocked', 'disabled', 'cat', 'exit', 'orderOut', 'stall']) {
      let hook, busy = false;
      const drawn = new Map();
      let repaints = 0;
      const engine = {
        setSystemReactionHook(h) { hook = h; }, isBusyForSystemReaction: () => busy,
        renderOnce() { assert.equal(hook, null); ++repaints; },
      };
      const c = new SystemReactionController({ getEngine2D: () => engine });
      c.onCatChanged('black');
      const rc = renderContext((side, ...coordinates) => {
        assert.ok(coordinates.every(Number.isFinite));
        if (side === 'left') drawn.set(c.getActiveOp(), 1 + (drawn.get(c.getActiveOp()) || 0));
      });
      for (const op of ops) {
        assert.ok(c.trigger({ op, count: 12 }));
        for (let n = 0; n < 50; n++) assert.equal(c.trigger({ op }), false);
      }
      assert.equal(c.getActiveOp(), 'file_copy');
      for (let i = 0; i < 12; i++) hook.step(1 / 30);
      assert.equal(c.getActiveOp(), 'file_copy', 'steps without painting cannot consume the first pose');
      if (mode === 'cat') c.onCatChanged('calico');
      if (mode === 'disabled') { c.setEnabled(false); c.setEnabled(true); }
      if (mode === 'exit') c.cancel();
      if (mode === 'orderOut') {
        c.onPageHidden();
        c.onPageHidden();
        assert.equal(repaints, 1, 'clear the last pixels once before suspension');
        assert.equal(c.pending.length, 0);
      }
      if (mode === 'stall') now += 3000;
      if (mode === 'blocked') busy = true;
      const fps = mode === 'eco30' ? 30 : 60;
      for (let i = 0; i < 330 && hook; ++i) {
        now += 1000 / fps;
        hook.step(1 / fps);
        hook?.drawForeground(rc);
      }
      assert.equal(c.isActive(), false, mode);
      if (mode === 'all' || mode === 'eco30') {
        assert.deepEqual([...drawn.keys()], ops);
        // Under pressure require complete, painted beats AND bound the
        // seventh start. The final pair retains its uncompressed timing.
        const expected = fps === 60 ? [12, 12, 12, 17, 12, 17] : [6, 6, 6, 9, 6, 9];
        assert.deepEqual([...drawn.values()].slice(0, 6), expected);
        assert.ok(expected.reduce((a, b) => a + b) / fps <= 1.4);
        assert.ok(drawn.get('trash_empty') > 1.7 * fps);
      } else if (mode === 'stall') {
        assert.deepEqual([...drawn.keys()], ['file_copy']);
      } else {
        assert.equal(drawn.size, 0, mode);
      }
      c.cancel();
    }

    // Monitor payload timestamps are not the local monotonic clock. At
    // 3.9s between inputs the late slots used to miss every other batch.
    for (const order of [ops, [...ops].reverse()]) {
      let hook;
      const engine = { setSystemReactionHook(h) { hook = h; }, isBusyForSystemReaction: () => false };
      const c = new SystemReactionController({ getEngine2D: () => engine });
      const rc = renderContext();
      for (let round = 0; round < 8; ++round) {
        const start = round * 3900;
        now = start;
        for (const op of order) assert.ok(c.trigger({ op, ts: 1, count: 12 }), op + ' round ' + round);
        const painted = [];
        for (let frame = 1; frame < 234; ++frame) {
          now = start + frame * 1000 / 60;
          hook?.step(1 / 60);
          hook?.drawForeground(rc);
          const op = c.getActiveOp();
          if (op && op !== painted.at(-1)) {
            painted.push(op);
            assert.ok(frame <= 85, 'seventh must start within the existing frame budget');
          }
        }
        assert.deepEqual(painted, order);
        assert.equal(c.isActive(), false);
      }
      c.cancel();
    }

    // No backlog: every predecessor still earns its full 280/400 ms.
    for (const op of ops) {
      let hook;
      const engine = { setSystemReactionHook(h) { hook = h; }, isBusyForSystemReaction: () => false };
      const c = new SystemReactionController({ getEngine2D: () => engine });
      const successor = op === 'file_copy' ? 'file_cut' : 'file_copy';
      assert.ok(c.trigger({ op }));
      assert.ok(c.trigger({ op: successor }));
      const rc = renderContext();
      for (let i = 0; i < (op === 'file_trash' ? 24 : 17); ++i) {
        now += 1000 / 60;
        hook.step(1 / 60);
        hook.drawForeground(rc);
        assert.equal(c.getActiveOp(), op);
      }
      now += 1000 / 60;
      hook.step(1 / 60);
      assert.equal(c.getActiveOp(), successor);
      c.cancel();
    }
  } finally {
    globalThis.performance = oldPerformance;
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});

test('new silent poses and cancellation remove old captions even during a natural fade', async () => {
  const { SystemReactionCoordinator } = await loadCore();
  const changes = [];
  const c = new SystemReactionCoordinator({
    isBlocked: () => false, random01: () => 1,
    onBubbleChange: (text, fade) => changes.push([text, fade]),
  });
  c.tryTrigger({ op: 'file_delete_perm' }, 0);
  assert.ok(changes.at(-1)[0]);
  c.clearBubble(true);
  assert.deepEqual(changes.at(-1), [null, true]);
  c.tryTrigger({ op: 'screenshot' }, 300, { replacePresented: true });
  assert.deepEqual(changes.at(-1), [null, false]);
  c.cancel();
  assert.deepEqual(changes.at(-1), [null, false]);
});
