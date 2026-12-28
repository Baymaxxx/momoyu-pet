import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import { build } from 'esbuild';

async function bundle(entry) {
  const result = await build({
    entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'browser',
    plugins: [{
      name: 'desktop-events',
      setup(builder) {
        builder.onResolve({ filter: /^@tauri-apps\/api\/event$/ }, () => ({ path: 'events', namespace: 'mock' }));
        builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
          contents: 'export const { listen, emit } = window.events',
        }));
      },
    }],
  });
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
}

test('the desktop keeps both entry points lazy, with no default companion strip', () => {
  const registry = readFileSync('src/plugins/registry.ts', 'utf8');
  assert.match(registry, /'island-hop': \(\) => import\('\.\/islandHopPlugin'\)/);
  assert.match(registry, /id: 'island-hop',[\s\S]{0,100}useSwitch: true/);
  const bridge = readFileSync('src/plugins/desktopPresenceBridge.ts', 'utf8');
  assert.match(bridge, /presentation === 'hop'[\s\S]{0,45}import\('\.\/hopPresence'\)/);
  for (const file of ['index.html', 'menu.html', 'src/main.ts']) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /island-hop|islandHopPlugin|跳岛小窝/);
  }
});

test('a claimed nest draws a private invite, receives phone feedback and releases its listener', async () => {
  let receive;
  const actions = [];
  globalThis.window = { __TAURI_INTERNALS__: {}, events: {
    async listen(event, fn) {
      assert.equal(event, 'momoyu-island-state');
      receive = fn;
      return () => { receive = undefined; };
    },
    async emit(event, msg) {
      assert.equal(event, 'momoyu-tool-action');
      assert.equal(msg.pluginId, 'island-hop');
      actions.push(msg.action);
    },
  } };
  const { default: tool } = await bundle('src/plugins/islandHopPlugin.ts');
  assert.equal(receive, undefined);
  assert.equal(tool.renderStatusStrip, undefined);
  let pixels = 0;
  const nodes = new Map();
  const node = key => {
    if (!nodes.has(key)) nodes.set(key, {
      isConnected: true,
      querySelector: node,
      addEventListener(name, cb) { this[name] = cb; },
      getContext() { return { fillRect() { pixels++; } }; },
    });
    return nodes.get(key);
  };
  const panel = node('panel');
  const host = { ui: { goBackToToolbox() {} } };
  tool.renderView(panel, host);
  await settle();
  assert.match(panel.innerHTML, /送小猫去手机试玩/);
  assert.match(panel.innerHTML, /唤回桌面/);
  const snapshot = { cat: 'naigai', mood: 'peek', location: 'on_desktop', todayPets: 0 };
  const endpoint = { address: '192.168.10.12:50000', pin: 'fa'.repeat(32) };
  const invite = { code: '087312', expiresAt: Date.now() + 120_000 };
  receive({ payload: { snapshot, endpoint, invite, paired: false } });
  assert.ok(pixels > 300);
  assert.equal(node('canvas').hidden, false);
  assert.match(node('[data-invite]').textContent, /087312/);
  node('[data-send]').click();
  receive({ payload: { paired: true, snapshot: { ...snapshot, location: 'on_phone_island', mood: 'purr', todayPets: 1 } } });
  assert.equal(node('canvas').hidden, true);
  assert.equal(node('[data-invite]').textContent, '');
  assert.match(node('[data-where]').textContent, /奶盖.*呼噜/);
  assert.match(node('[data-pets]').textContent, /1 次/);
  assert.equal(node('[data-recall]').disabled, false);
  node('[data-recall]').click();
  node('[data-renew]').click();
  assert.deepEqual(actions, ['inspect', 'send', 'recall', 'renew']);
  tool.onDisable(host);
  await settle();
  assert.equal(receive, undefined);
});

test('recall cancels a departing animation, with a reduced motion option', async () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const { animateHop } = await bundle('src/plugins/hopPresence.ts');
  let cancelled = false;
  const stage = { animate(frames, options) {
    assert.equal(frames.length, 2);
    assert.equal(options.direction, cancelled ? 'reverse' : 'normal');
    return { cancel() { cancelled = true; } };
  } };
  animateHop(stage, 'away');
  animateHop(stage, 'normal');
  assert.ok(cancelled);
});
