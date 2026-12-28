#!/usr/bin/env node
/**
 * Unit & structural regression tests for Wave 1 Track C:
 * Toolbox「AI 编程搭子」(Claude Code / Cursor / Codex CLI):
 * - Registry registration, lazy chunk isolation, and zero eager companionMain import
 * - 4-state live demo stage (working / waiting / error / done) & presentation guard handling
 * - Quiet-while-working toggle (default on, persisted via plugin KV, silences working alerts)
 * - Zero-risk explicit confirmation flow for Apply & Revert + config preview + copy fallback
 * - UI craft invariants (scoped styles, semantic font tokens, no dashed borders, XSS escaping)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import { createRequire } from 'node:module';
import postcss from 'postcss';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

let moduleCounter = 0;

async function loadTsModule(relPath, tauriStubCode) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: ['safari13', 'chrome90'],
    loader: { '.webp': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri-api',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub-tauri',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-tauri' }, () => ({
            contents:
              tauriStubCode ||
              'export const invoke = async (cmd, args) => { if (globalThis.__MOCK_INVOKE__) return globalThis.__MOCK_INVOKE__(cmd, args); return null; }; export const listen = async () => () => {}; export const emit = async () => {};',
            loader: 'js',
          }));
        },
      },
    ],
  });
  assert.equal(res.outputFiles.length, 1, `${relPath} must emit a single self-contained chunk`);
  const code = `${res.outputFiles[0].text}\n//# sourceURL=${path.basename(relPath)}-${++moduleCounter}.js`;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

/** Lightweight DOM harness matching selector queries used by aiCompanionPlugin.ts */
function createMiniDomContainer() {
  const listeners = new Map();
  let html = '';

  function collectNodes(selector) {
    const attrMatch = selector.match(/^\[([a-z0-9-]+)\]$/i);
    if (attrMatch) {
      const attrName = attrMatch[1];
      const camel = attrName.replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      const re = new RegExp(`${attrName}="([^"]*)"`, 'g');
      const out = [];
      let m;
      while ((m = re.exec(html)) !== null) {
        const val = m[1];
        const key = `${selector}:${val}`;
        const node = {
          dataset: { [camel]: val },
          addEventListener(ev, fn) {
            listeners.set(`${key}:${ev}`, fn);
          },
          click() {
            const fn = listeners.get(`${key}:click`);
            if (!fn) throw new Error(`No click listener bound for ${key}`);
            return fn();
          },
        };
        out.push(node);
      }
      return out;
    }
    return [];
  }

  return {
    get innerHTML() {
      return html;
    },
    set innerHTML(next) {
      html = String(next);
      listeners.clear();
    },
    querySelector(selector) {
      if (selector.startsWith('#')) {
        const id = selector.slice(1);
        if (!html.includes(`id="${id}"`)) return null;
        return {
          addEventListener(ev, fn) {
            listeners.set(`${selector}:${ev}`, fn);
          },
        };
      }
      return null;
    },
    querySelectorAll(selector) {
      return collectNodes(selector);
    },
    clickId(id) {
      const fn = listeners.get(`#${id}:click`);
      if (!fn) throw new Error(`Missing click handler for #${id}`);
      return fn();
    },
    clickAttr(attrName, value) {
      const fn = listeners.get(`[${attrName}]:${value}:click`);
      if (!fn) throw new Error(`Missing click handler for [${attrName}="${value}"]`);
      return fn();
    },
  };
}

test('ai-companion is registered as a first-class lazy toolbox plugin and never eagerly imported', () => {
  const registrySrc = read('src/plugins/registry.ts');
  const companionSrc = read('src/companionMain.ts');
  const libRs = read('src-tauri/src/lib.rs');

  assert.match(registrySrc, /'ai-companion':\s*\(\)\s*=>\s*import\('\.\/aiCompanion\/aiCompanionPlugin'\)/);
  assert.match(registrySrc, /id:\s*'ai-companion'/);
  assert.match(registrySrc, /name:\s*'AI 编程搭子'/);
  assert.match(registrySrc, /Claude Code \/ Cursor \/ Codex 干活敲键、报错与完工报喜/);

  // Must NOT be eagerly imported in companionMain.ts
  assert.doesNotMatch(companionSrc, /^import .+aiCompanion/m);
  assert.ok(companionSrc.includes("['ai-companion', 'keyboard']"));

  // Rust module & all 4 Tauri commands are registered in lib.rs
  assert.ok(libRs.includes('mod ai_companion_setup;'));
  for (const cmd of [
    'ai_companion_setup::detect_ai_coding_tools',
    'ai_companion_setup::apply_ai_tool_integration',
    'ai_companion_setup::revert_ai_tool_integration',
    'ai_companion_setup::emit_ai_companion_demo',
  ]) {
    assert.ok(libRs.includes(cmd), `Missing Tauri command registration: ${cmd}`);
  }
});

test('model helpers enforce quiet defaults, tool badges, path shortening, and presentation guard policy', async () => {
  const model = await loadTsModule('src/plugins/aiCompanion/model.ts');

  assert.deepEqual(model.normalizeAiCompanionPrefs(null), { quietWhileWorking: true });
  assert.deepEqual(model.normalizeAiCompanionPrefs({ quietWhileWorking: false }), { quietWhileWorking: false });
  assert.equal(model.AI_DEMO_PRESETS.length, 4);
  assert.deepEqual(
    model.AI_DEMO_PRESETS.map((p) => p.state),
    ['working', 'waiting', 'error', 'done'],
  );

  // Quiet-while-working & fullscreen/screen-share guard policy
  assert.equal(model.shouldDeliverAlertSound('working', true, false), false);
  assert.equal(model.shouldDeliverAlertSound('waiting', true, false), true);
  assert.equal(model.shouldDeliverAlertSound('error', true, false), true);
  assert.equal(model.shouldDeliverAlertSound('done', true, false), true);
  for (const st of ['working', 'waiting', 'error', 'done']) {
    assert.equal(model.shouldDeliverAlertSound(st, true, true), false, `guard must silence ${st}`);
    assert.equal(model.shouldDeliverAlertSound(st, false, true), false, `guard must silence ${st}`);
  }

  // Tool status badge labels
  assert.deepEqual(model.resolveToolBadge({ detected: true, connected: true }), { label: '已接入', tone: 'connected' });
  assert.deepEqual(model.resolveToolBadge({ detected: true, connected: false }), { label: '已检测到', tone: 'detected' });
  assert.deepEqual(model.resolveToolBadge({ detected: false, connected: false }), { label: '未安装', tone: 'missing' });

  // Home path shortening
  assert.equal(model.shortenHomePath('/Users/alice/.claude/settings.json'), '~/.claude/settings.json');
  assert.equal(model.shortenHomePath('C:\\Users\\alice\\.cursor\\mcp.json'), '~/.cursor/mcp.json');
  assert.equal(model.shortenHomePath('/Users/alice/.codex/config.toml'), '~/.codex/config.toml');

  // Mock transition apply -> revert
  const initial = model.createBrowserMockTools();
  assert.equal(initial.length, 3);
  const applied = model.applyMockToolTransition(initial, 'claude-code', 'apply');
  assert.equal(applied.result.changed, true);
  assert.equal(applied.nextTools.find((t) => t.id === 'claude-code').connected, true);
  const reverted = model.applyMockToolTransition(applied.nextTools, 'claude-code', 'revert');
  assert.equal(reverted.result.changed, true);
  assert.equal(reverted.nextTools.find((t) => t.id === 'claude-code').connected, false);
});

test('AI companion plugin enforces explicit confirmation before apply/revert, supports 4-state demo, quiet toggle, and XSS escaping', async () => {
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevInvoke = globalThis.__MOCK_INVOKE__;
  const calls = [];
  let toolsState = [
    {
      id: 'claude-code',
      name: 'Claude Code',
      detected: true,
      connected: false,
      configPath: '/Users/<script>/.claude/settings.json',
      previewSnippet: '{"hooks":{"Stop":[{"hooks":[{"command":"momoyu --hook"}]}]}}',
      canAutoApply: true,
      canRevert: false,
      backupExists: false,
      format: 'json',
      detail: '已检测到 Claude Code，可安全合并 Hooks',
    },
    {
      id: 'cursor',
      name: 'Cursor',
      detected: true,
      connected: false,
      configPath: '/Users/alice/.cursor/mcp.json',
      previewSnippet: '{"mcpServers":{"momoyu":{"command":"momoyu","args":["--mcp"]}}}',
      canAutoApply: true,
      canRevert: false,
      backupExists: false,
      format: 'json',
      detail: '已检测到 Cursor，可安全追加 momoyu MCP 条目',
    },
    {
      id: 'codex',
      name: 'Codex CLI',
      detected: false,
      connected: false,
      configPath: '/Users/alice/.codex/config.toml',
      previewSnippet: '# >>> momoyu-ai-companion >>>\n[mcp_servers.momoyu]\n# <<< momoyu-ai-companion <<<',
      canAutoApply: false,
      canRevert: false,
      backupExists: false,
      format: 'toml',
      detail: '未在本机检测到安装目录，也可复制配置片段手动接入',
    },
  ];

  globalThis.window = { __TAURI_INTERNALS__: {} };
  globalThis.__MOCK_INVOKE__ = async (cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === 'detect_ai_coding_tools') return toolsState;
    if (cmd === 'get_presentation_guard_status') return { hiddenByGuard: false, autoHideEnabled: true };
    if (cmd === 'emit_ai_companion_demo') {
      return {
        state: args.state,
        emitted: true,
        suppressedByGuard: false,
        message: `demo:${args.state}`,
      };
    }
    if (cmd === 'apply_ai_tool_integration') {
      toolsState = toolsState.map((t) =>
        t.id === args.toolId ? { ...t, connected: true, canRevert: true, backupExists: true } : t,
      );
      return {
        toolId: args.toolId,
        action: 'apply',
        changed: true,
        backupPath: `${toolsState.find((t) => t.id === args.toolId).configPath}.momoyu.bak`,
        configPath: toolsState.find((t) => t.id === args.toolId).configPath,
        message: '已接入',
        tool: toolsState.find((t) => t.id === args.toolId),
      };
    }
    if (cmd === 'revert_ai_tool_integration') {
      toolsState = toolsState.map((t) =>
        t.id === args.toolId ? { ...t, connected: false, canRevert: false } : t,
      );
      return {
        toolId: args.toolId,
        action: 'revert',
        changed: true,
        backupPath: `${toolsState.find((t) => t.id === args.toolId).configPath}.momoyu.bak`,
        configPath: toolsState.find((t) => t.id === args.toolId).configPath,
        message: '已撤销',
        tool: toolsState.find((t) => t.id === args.toolId),
      };
    }
    return null;
  };

  try {
    const { default: plugin } = await loadTsModule('src/plugins/aiCompanion/aiCompanionPlugin.ts');
    assert.equal(plugin.id, 'ai-companion');
    assert.equal(plugin.renderStatusStrip(), null);

    let savedPrefs = {};
    const toasts = [];
    const sounds = [];
    let backedOut = false;
    const container = createMiniDomContainer();
    const host = {
      pluginId: 'ai-companion',
      storage: {
        load: async () => savedPrefs,
        save: async (val) => {
          savedPrefs = val;
        },
      },
      content: { getPluginData: (fb) => fb },
      ui: {
        requestRerender: () => plugin.renderView(container, host),
        openPluginView() {},
        goBackToToolbox() {
          backedOut = true;
          container.innerHTML = '';
        },
      },
      pet: {
        getContext: () => ({
          breed: 'ragdoll',
          breedName: '布偶',
          petName: '奶盖',
          petId: 'p1',
          collarColor: 'none',
          friendNames: [],
          soundMuted: false,
          isStorePackaged: false,
        }),
        renderCatPortrait: () => '<span class="mock-cat"></span>',
        playSound: (k) => sounds.push(k),
        showToast: (m) => toasts.push(m),
        setPresence: async () => {},
        setDesktopMail: async () => {},
        showDesktopNotice: async () => {},
        awardPoints() {},
        copyOrDownloadBlob: async () => 'copied',
      },
    };

    plugin.renderView(container, host);
    await settle();
    await settle();

    // Initial render: escaped path, quiet switch ON by default, 3 tool cards, 4 demo capsules
    assert.ok(container.innerHTML.includes('AI 编程搭子'));
    assert.ok(container.innerHTML.includes('Claude Code'));
    assert.ok(container.innerHTML.includes('Cursor'));
    assert.ok(container.innerHTML.includes('Codex CLI'));
    assert.ok(container.innerHTML.includes('&lt;script&gt;'));
    assert.equal(container.innerHTML.includes('<script>'), false);
    assert.match(container.innerHTML, /id="sw-ai-quiet-working"[^>]*aria-checked="true"/);

    // 1) Test all 4 demo capsules emit real backend demo command
    for (const st of ['waiting', 'error', 'done', 'working']) {
      await container.clickAttr('data-ai-demo', st);
      await settle();
      assert.ok(container.innerHTML.includes(`data-ai-demo-active="${st}"`), `active demo should be ${st}`);
    }
    const demoCalls = calls.filter((c) => c.cmd === 'emit_ai_companion_demo').map((c) => c.args.state);
    assert.deepEqual(demoCalls, ['waiting', 'error', 'done', 'working']);

    // 2) Preview toggle expands and collapses snippet cleanly
    container.clickAttr('data-ai-toggle-preview', 'cursor');
    assert.ok(container.innerHTML.includes('data-ai-preview-box="cursor"'));
    container.clickAttr('data-ai-toggle-preview', 'cursor');
    assert.equal(container.innerHTML.includes('data-ai-preview-box="cursor"'), false);

    // 3) Zero-risk confirmation: clicking 一键接入 MUST NOT invoke apply_ai_tool_integration yet!
    container.clickAttr('data-ai-prepare-apply', 'claude-code');
    assert.equal(calls.some((c) => c.cmd === 'apply_ai_tool_integration'), false);
    assert.ok(container.innerHTML.includes('data-ai-preview-box="claude-code"'), 'preview auto-expands on confirm');
    assert.ok(container.innerHTML.includes('data-ai-confirm-apply="claude-code"'));
    assert.ok(container.innerHTML.includes('.momoyu.bak'));

    // Cancel must dismiss without writing
    container.clickAttr('data-ai-cancel-confirm', '1');
    assert.equal(container.innerHTML.includes('data-ai-confirm-apply'), false);
    assert.equal(calls.some((c) => c.cmd === 'apply_ai_tool_integration'), false);

    // Explicit confirm invokes apply_ai_tool_integration and updates status to 已接入 + 一键撤销
    container.clickAttr('data-ai-prepare-apply', 'claude-code');
    await container.clickAttr('data-ai-confirm-apply', 'claude-code');
    await settle();
    assert.equal(calls.filter((c) => c.cmd === 'apply_ai_tool_integration').length, 1);
    assert.ok(container.innerHTML.includes('已接入 1/3'));
    assert.ok(container.innerHTML.includes('data-ai-prepare-revert="claude-code"'));

    // Explicit revert confirmation invokes revert_ai_tool_integration and restores status
    container.clickAttr('data-ai-prepare-revert', 'claude-code');
    assert.equal(calls.some((c) => c.cmd === 'revert_ai_tool_integration'), false);
    await container.clickAttr('data-ai-confirm-revert', 'claude-code');
    await settle();
    assert.equal(calls.filter((c) => c.cmd === 'revert_ai_tool_integration').length, 1);
    assert.ok(container.innerHTML.includes('本地待命'));
    assert.ok(container.innerHTML.includes('data-ai-prepare-apply="claude-code"'));

    // 4) Toggle quiet-while-working switch persists to storage
    await container.clickId('sw-ai-quiet-working');
    await settle();
    assert.deepEqual(savedPrefs, { quietWhileWorking: false });
    assert.match(container.innerHTML, /id="sw-ai-quiet-working"[^>]*aria-checked="false"/);

    // 5) Back button returns to toolbox and removes scoped styles
    container.clickId('btn-ai-back');
    assert.equal(backedOut, true);
    assert.equal(container.innerHTML, '');
    assert.ok(toasts.length >= 2);
    assert.ok(sounds.length >= 2);
  } finally {
    globalThis.__MOCK_INVOKE__ = prevInvoke;
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete globalThis.window;
  }
});

test('AI companion plugin styles follow Momoyu UI craft rules (semantic font tokens, no dashed borders, no emoji)', async () => {
  const { AI_COMPANION_STYLES } = await loadTsModule('src/plugins/aiCompanion/styles.ts');
  const css = postcss.parse(AI_COMPANION_STYLES);

  css.walkDecls('font-size', (d) => {
    assert.match(d.value, /^var\(--ui-(?:title|body|note|count)\)$/, `Non-token font-size: ${d.value}`);
  });
  css.walkDecls((d) => {
    assert.doesNotMatch(d.value, /\bdashed\b/, `Dashed border not allowed: ${d.prop}: ${d.value}`);
  });

  // Verify Seaside & Starlight theme rules exist
  assert.ok(AI_COMPANION_STYLES.includes(':root[data-momoyu-theme="seaside"]'));
  assert.ok(AI_COMPANION_STYLES.includes(':root[data-momoyu-theme="starlight"]'));

  // Zero raw Emoji or static inline style attributes in plugin sources
  for (const rel of ['src/plugins/aiCompanion/model.ts', 'src/plugins/aiCompanion/aiCompanionPlugin.ts']) {
    const lines = read(rel).split('\n');
    lines.forEach((line, idx) => {
      if (/^\s*(?:\/\/|\*)/.test(line)) return;
      assert.doesNotMatch(line, /\sstyle=["']|\p{Extended_Pictographic}/u, `${rel}:${idx + 1}`);
    });
  }
});
