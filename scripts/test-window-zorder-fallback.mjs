import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();

async function loadZOrderFallbackModule() {
  const abs = path.join(ROOT, 'src/windowZOrderFallback.ts');
  let src = fs.readFileSync(abs, 'utf8');
  // Stub Tauri window import so Node test can load the pure TS module directly
  src = src.replace(
    /import\s*\{\s*getCurrentWindow\s*\}\s*from\s*['"]@tauri-apps\/api\/window['"];?/,
    'const getCurrentWindow = () => ({ setAlwaysOnTop: async () => {} });',
  );
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(transpiled, 'utf8').toString('base64')}`;
  return await import(dataUrl);
}

function createFakeClock() {
  let nextId = 1;
  const scheduled = new Map();
  const clearedIds = [];
  const recordedDelays = [];
  return {
    setTimer(fn, ms) {
      const id = nextId++;
      scheduled.set(id, { fn, ms });
      recordedDelays.push(ms);
      return id;
    },
    clearTimer(id) {
      if (scheduled.delete(id)) {
        clearedIds.push(id);
      }
    },
    flushByDelay(ms) {
      for (const [id, entry] of [...scheduled.entries()]) {
        if (entry.ms === ms) {
          scheduled.delete(id);
          entry.fn();
        }
      }
    },
    pendingCount() {
      return scheduled.size;
    },
    clearedIds,
    recordedDelays,
  };
}

test('scheduleSubwindowAlwaysOnTop runs immediately plus 80ms and 280ms retries with latest pinned state', async () => {
  const mod = await loadZOrderFallbackModule();
  const clock = createFakeClock();
  const calls = [];
  let pinned = false;

  const ctrl = mod.createSubwindowZOrderFallback({
    isTauri: () => true,
    setAlwaysOnTop: (val) => {
      calls.push(val);
      return Promise.resolve();
    },
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });

  ctrl.scheduleSubwindowAlwaysOnTop(() => pinned);

  assert.deepEqual(calls, [false], 'should invoke immediately');
  assert.deepEqual(clock.recordedDelays, [80, 280], 'should schedule 80ms and 280ms retries');
  assert.equal(clock.pendingCount(), 2);

  clock.flushByDelay(80);
  assert.deepEqual(calls, [false, false], 'should invoke at 80ms');

  pinned = true;
  clock.flushByDelay(280);
  assert.deepEqual(calls, [false, false, true], 'should read latest pinned state at 280ms');
  assert.equal(clock.pendingCount(), 0);
});

test('consecutive scheduleSubwindowAlwaysOnTop calls clear prior timers to prevent leaks', async () => {
  const mod = await loadZOrderFallbackModule();
  const clock = createFakeClock();
  const calls = [];

  const ctrl = mod.createSubwindowZOrderFallback({
    isTauri: () => true,
    setAlwaysOnTop: (val) => {
      calls.push(val);
      return Promise.resolve();
    },
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });

  ctrl.scheduleSubwindowAlwaysOnTop(() => false);
  assert.equal(clock.pendingCount(), 2);
  assert.equal(clock.clearedIds.length, 0);

  // Trigger again before first wave fires
  ctrl.scheduleSubwindowAlwaysOnTop(() => false);
  assert.equal(clock.clearedIds.length, 2, 'previous 2 pending timers must be cleared');
  assert.equal(clock.pendingCount(), 2, 'only latest 2 timers should remain active');

  clock.flushByDelay(80);
  clock.flushByDelay(280);
  // Immediate call #1 + immediate call #2 + one 80ms + one 280ms = 4 calls total (not 6)
  assert.equal(calls.length, 4);
  assert.equal(clock.pendingCount(), 0);
});

test('non-Tauri runtime safely degrades to no-op without throwing or scheduling timers', async () => {
  const mod = await loadZOrderFallbackModule();
  const clock = createFakeClock();
  let invoked = 0;

  const ctrl = mod.createSubwindowZOrderFallback({
    isTauri: () => false,
    setAlwaysOnTop: () => {
      invoked += 1;
    },
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });

  assert.doesNotThrow(() => {
    ctrl.applySubwindowAlwaysOnTop(false);
    ctrl.scheduleSubwindowAlwaysOnTop(() => false);
  });
  assert.equal(invoked, 0);
  assert.equal(clock.pendingCount(), 0);

  // Also test default exported helpers when window is undefined (Node/browser preview)
  assert.equal(mod.isTauriWindowRuntime(), false);
  assert.doesNotThrow(() => {
    mod.applySubwindowAlwaysOnTop(false);
    mod.scheduleSubwindowAlwaysOnTop(() => false);
    mod.clearScheduledSubwindowAlwaysOnTop();
  });
});

test('rejected or throwing setAlwaysOnTop is swallowed safely', async () => {
  const mod = await loadZOrderFallbackModule();

  const rejectingCtrl = mod.createSubwindowZOrderFallback({
    isTauri: () => true,
    setAlwaysOnTop: () => Promise.reject(new Error('permission denied')),
  });
  assert.doesNotThrow(() => rejectingCtrl.applySubwindowAlwaysOnTop(false));

  const throwingCtrl = mod.createSubwindowZOrderFallback({
    isTauri: () => true,
    setAlwaysOnTop: () => {
      throw new Error('sync boom');
    },
  });
  assert.doesNotThrow(() => throwingCtrl.applySubwindowAlwaysOnTop(false));

  // Flush microtask queue to confirm no unhandledRejection
  await new Promise((r) => setTimeout(r, 10));
});

test('subwindow entrypoints wire windowZOrderFallback hooks properly', () => {
  const companion = fs.readFileSync(path.join(ROOT, 'src/companionMain.ts'), 'utf8');
  assert.match(companion, /from '\.\/windowZOrderFallback'/);
  assert.match(companion, /scheduleSubwindowAlwaysOnTop\(\(\) => companionPinned\)/);
  assert.match(companion, /applySubwindowAlwaysOnTop\(next\)/);
  assert.match(companion, /window\.addEventListener\('blur'[\s\S]*?applySubwindowAlwaysOnTop\(false\)/);
  assert.match(companion, /document\.addEventListener\('visibilitychange'[\s\S]*?applySubwindowAlwaysOnTop\(false\)/);

  const catStudio = fs.readFileSync(path.join(ROOT, 'src/catStudioMain.ts'), 'utf8');
  assert.match(catStudio, /from '\.\/windowZOrderFallback'/);
  assert.match(catStudio, /scheduleSubwindowAlwaysOnTop\(\(\) => false\)/);
  assert.match(catStudio, /applySubwindowAlwaysOnTop\(false\)/);

  const wardrobe = fs.readFileSync(path.join(ROOT, 'src/wardrobeMain.ts'), 'utf8');
  assert.match(wardrobe, /from '\.\/windowZOrderFallback'/);
  assert.match(wardrobe, /scheduleSubwindowAlwaysOnTop\(\(\) => false\)/);
  assert.match(wardrobe, /applySubwindowAlwaysOnTop\(false\)/);
});
