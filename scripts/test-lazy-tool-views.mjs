#!/usr/bin/env node
import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import { build } from 'esbuild';

// Give each fixture a fresh module so runtime state is isolated without exposing test hooks.
let instance = 0;
async function mount(name, initial = {}, pet = {}) {
  const result = await build({
    entryPoints: ['src/plugins/' + name + 'Plugin.ts'],
    target: ['safari13', 'chrome90'], format: 'esm', platform: 'browser',
    bundle: true, write: false, loader: { '.webp': 'dataurl' },
    plugins: [{
      name: 'skip-desktop-portrait-canvas',
      setup(builder) {
        builder.onLoad({ filter: /liveCatAvatar\.ts$/ }, () => ({
          contents: 'export const renderLiveCatPortraitDataUrl = () => "data:image/png;base64,";',
        }));
      },
    }],
  });
  assert.equal(result.outputFiles.length, 1, 'A standalone plugin must not need a separate style file');
  const code = result.outputFiles[0].text + '\n//# sourceURL=' + name + '-' + (++instance) + '.js';
  const { default: plugin } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  const nodes = new Map();
  function node(key) {
    if (!nodes.has(key)) nodes.set(key, {
      dataset: {},
      addEventListener(event, listener) { this[event] = listener; },
    });
    return nodes.get(key);
  }
  let saved = initial;
  const body = {
    innerHTML: '', querySelector: node,
    querySelectorAll: selector => selector === '[data-travel-tab]'
      ? [Object.assign(node('album'), { dataset: { travelTab: 'album' } })] : [],
  };
  const render = () => plugin.renderView(body, host);
  const host = {
    storage: { load: async () => saved, save: async value => { saved = value; } },
    content: { getPluginData: fallback => fallback },
    ui: { requestRerender: render, goBackToToolbox() { body.innerHTML = ''; } },
    pet: {
      getContext: () => ({ breed: 'black', friendNames: [] }), playSound() {}, showToast() {},
      renderCatPortrait: () => '', setDesktopMail: async () => {}, setPresence: async () => {},
      ...pet,
    },
  };
  render();
  await settle();
  return {
    node, render, html: () => body.innerHTML, saved: () => saved,
    strip: () => plugin.renderStatusStrip(host), disable: () => plugin.onDisable(host),
  };
}

test('四个道具视图独立分包，样式不累积，返回百宝箱后随界面一并移除', async () => {
  const tools = { focusTimer: 'focus', lunchWheel: 'lunch', deskMusicStage: 'music', travelFrog: 'travel' };
  for (const [name, id] of Object.entries(tools)) {
    const view = await mount(name);
    view.render();
    const html = view.html();
    assert.equal(html.match(/<style>/g)?.length, 1, name);
    assert.equal(html.match(/class="cp-btn primary/g)?.length, 1, name);
    assert.equal(/\sstyle=|font-size:\s*\d|\p{Extended_Pictographic}/u.test(html), false, name);
    assert.ok(html.includes('stroke-width="1.75"'), name);
    assert.equal(view.strip(), null);
    view.node('#btn-' + id + '-back').click();
    assert.equal(view.html(), '');
    await view.disable();
  }
});

test('番茄钟计杯、计时和收起道具时的停止逻辑保持可用', async () => {
  const view = await mount('focusTimer');
  await view.node('#btn-water-add').click();
  assert.equal(view.saved().waterCups, 1);
  view.node('#btn-focus-25').click();
  await settle();
  assert.equal(view.saved().durationSec, 1500);
  assert.match(view.strip(), /番茄专注/);
  assert.ok(view.html().includes('id="btn-focus-stop"'));
  await view.disable();
  assert.equal(view.saved().mode, 'idle');
  assert.equal(view.strip(), null);
});

test('午餐自定义店名按文本展示，删除与划掉是独立按钮', async () => {
  const view = await mount('lunchWheel');
  const value = '一家很长的店名"><b>本店';
  view.node('#cp-lunch-add-input').value = value;
  view.node('#cp-lunch-add-form').submit({ preventDefault() {} });
  assert.equal(view.saved().customItems.workday[0], value);
  const html = view.html();
  assert.ok(html.includes('&quot;&gt;&lt;b&gt;'));
  assert.equal(html.includes('<b>本店'), false);
  assert.ok(/<\/button>\s*<button[^>]+data-lunch-del=/.test(html));
  await view.disable();
});

test('旅行收件人可选第六位搭子，空信箱重绘不循环请求，手动刷新仍可用', async () => {
  let requests = 0;
  const peers = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: '<b>搭子' + i }));
  const view = await mount('travelFrog', {}, {
    getContext: () => ({ breed: 'black', friendNames: [], friendPeers: peers }),
    fetchCoopPostcards: async () => { requests++; return []; },
  });
  assert.ok(view.html().includes('&lt;b&gt;搭子5'));
  assert.equal(view.html().includes('<b>搭子5'), false);
  const peer = view.node('#travel-peer');
  peer.value = '5';
  peer.change();
  assert.equal(view.saved().selectedTargetPeerId, '5');
  view.node('album').click();
  await settle();
  view.render();
  assert.equal(requests, 1);
  view.node('#btn-travel-sync').click();
  await settle();
  assert.equal(requests, 2);
  await view.disable();
});

test('已有旅程恢复倒计时，明信片文字不串入标签，收起清除桌面状态', async () => {
  const presence = [];
  const mails = [];
  const result = await mount('travelFrog', {
    activeTrip: {
      destination: { city: '海边' }, returnAt: Date.now() + 60000,
      snack: '饭团', gear: '小伞',
    },
    postcards: [{
      id: 'one', city: '海边', title: '海浪', caption: '<b>晚安</b>', imageUrl: 'invalid" hidden="1',
    }],
  }, {
    setPresence: async value => { presence.push(value); },
    setDesktopMail: async value => { mails.push(value); },
  });
  assert.equal(presence[0].mode, 'away');
  assert.match(result.strip(), /cp-travel-strip-clock/);
  assert.ok(result.html().includes('cp-travel-detail-clock'));
  result.node('album').click();
  assert.ok(result.html().includes('&lt;b&gt;晚安&lt;/b&gt;'));
  assert.equal(result.html().includes('hidden="1"'), false);
  await result.disable();
  assert.equal(result.saved().activeTrip, null);
  assert.equal(result.strip(), null);
  assert.deepEqual(mails, [null]);
  assert.equal(presence[1], null);
});
