#!/usr/bin/env node
/**
 * Unit & structural regression tests for Wave 1 Track C:
 * Toolbox「AI 编程搭子」(Claude Code / Cursor / Codex CLI):
 * - Registry registration, toolbox short subtitle (<=14 chars) & category mapping, lazy chunk isolation
 * - P0-1: Real quietWhileWorking ON vs OFF behavioral diff in AgentCompanionController + zero double-sound in Tauri demo
 * - P0-2: Honest Codex manual-connection state (disabled revert, no deadlock)
 * - P0-4: Cursor lifecycle hooks + MCP dual path & honest capability tags (lifecycle vs mcp-only)
 * - P1-2: Code preview wrapping (`pre-wrap` + `overflow-wrap: anywhere`)
 * - P1-4: Main window `kuro-agent-event` boss-key/display-sleep/presentation-guard check
 * - P1-5: Dark, Seaside, Starlight theme rules + UI craft invariants (semantic font tokens, no dashed borders, XSS escaping)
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

async function loadTsModule(relPath, extraPlugins = []) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: ['safari13', 'chrome90'],
    loader: { '.webp': 'dataurl' },
    plugins: [
      ...extraPlugins,
      {
        name: 'stub-tauri-api',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub-tauri',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-tauri' }, () => ({
            contents:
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

/** Minimal fake DOM tree for testing AgentCompanionController real bubble/sound output */
function createFakeElement(tag) {
  const classes = new Set();
  const children = [];
  const el = {
    tagName: tag.toUpperCase(),
    className: '',
    dataset: {},
    textContent: '',
    parentNode: null,
    children,
    classList: {
      add(c) {
        classes.add(c);
        el.className = Array.from(classes).join(' ');
      },
      remove(c) {
        classes.delete(c);
        el.className = Array.from(classes).join(' ');
      },
      contains(c) {
        return classes.has(c);
      },
    },
    append(...nodes) {
      for (const n of nodes) el.appendChild(n);
    },
    appendChild(node) {
      node.parentNode = el;
      children.push(node);
      return node;
    },
    remove() {
      if (el.parentNode) {
        const idx = el.parentNode.children.indexOf(el);
        if (idx >= 0) el.parentNode.children.splice(idx, 1);
        el.parentNode = null;
      }
    },
    querySelector(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : sel;
      for (const c of children) {
        if (c.className.split(/\s+/).includes(cls) || c.classList.contains(cls)) return c;
        const found = c.querySelector(sel);
        if (found) return found;
      }
      return null;
    },
    querySelectorAll(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : sel;
      const out = [];
      for (const c of children) {
        if (c.className.split(/\s+/).includes(cls) || c.classList.contains(cls)) out.push(c);
        out.push(...c.querySelectorAll(sel));
      }
      return out;
    },
  };
  return el;
}

test('ai-companion is registered as a lazy toolbox plugin with concise subtitle, category, and main-window guards', () => {
  const registrySrc = read('src/plugins/registry.ts');
  const toolboxOrderSrc = read('src/plugins/toolboxOrder.ts');
  const companionSrc = read('src/companionMain.ts');
  const mainTs = read('src/main.ts');
  const libRs = read('src-tauri/src/lib.rs');

  assert.match(registrySrc, /'ai-companion':\s*\(\)\s*=>\s*import\('\.\/aiCompanion\/aiCompanionPlugin'\)/);
  assert.match(registrySrc, /id:\s*'ai-companion'/);
  assert.match(registrySrc, /name:\s*'AI 编程搭子'/);
  assert.ok(registrySrc.includes('Claude Code / Cursor 全自动联动，Codex CLI 支持 MCP 模式'));

  // P1-1: Concise <=14 char single-line subtitle & category mapping
  const shortSubMatch = toolboxOrderSrc.match(/'ai-companion':\s*'([^']+)'/);
  assert.ok(shortSubMatch, 'TOOLBOX_SHORT_SUBTITLES must define ai-companion');
  assert.ok(shortSubMatch[1].length <= 14, `short subtitle too long (${shortSubMatch[1].length}): ${shortSubMatch[1]}`);
  assert.match(toolboxOrderSrc, /companion:\s*\[[\s\S]*?'ai-companion'/);

  // Must NOT be eagerly imported in companionMain.ts
  assert.doesNotMatch(companionSrc, /^import .+aiCompanion/m);
  assert.ok(companionSrc.includes("['ai-companion', 'keyboard']"));

  // P1-4: Main window `kuro-agent-event` listener guards fullscreenYielded / displaySleeping / presentationGuardHidden
  assert.match(
    mainTs,
    /listen<AgentCompanionEvent>\('kuro-agent-event',\s*\(ev\)\s*=>\s*\{\s*if\s*\(fullscreenYielded \|\| displaySleeping \|\| presentationGuardHidden\)\s*return;/,
  );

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

test('P0-1: AgentCompanionController produces observable ON vs OFF behavior for quietWhileWorking', async () => {
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const audioNotices = [];
  const fakeWindow = {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (id) => globalThis.clearTimeout(id),
  };
  globalThis.window = fakeWindow;
  globalThis.document = {
    createElement: (tag) => createFakeElement(tag),
  };

  let ctrl = null;
  try {
    const { AgentCompanionController } = await loadTsModule('src/agentCompanion.ts', [
      {
        name: 'stub-audio-and-i18n',
        setup(build) {
          build.onResolve({ filter: /^\.\/audio$/ }, () => ({ path: 'audio', namespace: 'stub-audio' }));
          build.onLoad({ filter: /.*/, namespace: 'stub-audio' }, () => ({
            contents:
              'export const catAudio = { playAgentNotice(kind) { globalThis.__TEST_AUDIO_NOTICES__.push(kind); } };',
            loader: 'js',
          }));
          build.onResolve({ filter: /^\.\/i18n$/ }, () => ({ path: 'i18n', namespace: 'stub-i18n' }));
          build.onLoad({ filter: /.*/, namespace: 'stub-i18n' }, () => ({
            contents: 'export const t = (k) => k;',
            loader: 'js',
          }));
        },
      },
    ]);
    globalThis.__TEST_AUDIO_NOTICES__ = audioNotices;

    const hostEl = createFakeElement('div');
    hostEl.classList.add('hidden');
    let soundAllowed = true;
    let curiousCalls = 0;
    ctrl = new AgentCompanionController({
      bubbleEl: hostEl,
      getTarget: () => ({
        onKeyDown() {},
        onKeyUp() {},
        triggerCuriousDemo() {
          curiousCalls += 1;
        },
        triggerCrossDemo() {},
        triggerSleepDemo() {},
      }),
      is3DTarget: () => false,
      allowSound: () => soundAllowed,
    });

    // 1) quietWhileWorking = ON -> working event arrives with suppressBubble: true, sound: false
    ctrl.handleEvent({
      kind: 'status',
      status: 'working',
      source: 'Claude',
      session: 's1',
      text: '写代码中…',
      autoType: true,
      sound: false,
      suppressBubble: true,
      ttlMs: 10_000,
    });
    assert.equal(ctrl.getStatus(), 'working', 'pet still tracks working state & quiet typing');
    assert.equal(hostEl.children.length, 0, 'quiet ON must suppress working floating bubble');
    assert.equal(hostEl.classList.contains('hidden'), true, 'bubble container stays hidden when quiet ON');
    assert.equal(audioNotices.length, 0, 'quiet ON must emit zero audio');

    // 2) quietWhileWorking = OFF -> working event arrives with suppressBubble: false, sound: true
    ctrl.handleEvent({
      kind: 'status',
      status: 'working',
      source: 'Claude',
      session: 's1',
      text: '写代码中…',
      autoType: true,
      sound: true,
      suppressBubble: false,
      ttlMs: 10_000,
    });
    assert.equal(hostEl.children.length, 1, 'quiet OFF must render lightweight working bubble');
    assert.equal(hostEl.classList.contains('hidden'), false, 'bubble container visible when quiet OFF');
    assert.equal(audioNotices.length, 1, 'quiet OFF respects ev.sound when global audio allowed');

    // 3) Global sound OFF (default quiet setting) prevents audio even on waiting/done
    soundAllowed = false;
    ctrl.handleEvent({
      kind: 'status',
      status: 'waiting',
      source: 'Claude',
      session: 's1',
      text: '等你确认审批',
      sound: true,
      suppressBubble: false,
      ttlMs: 10_000,
    });
    assert.equal(curiousCalls, 1);
    assert.equal(audioNotices.length, 1, 'global mute/soundEnabled=false must suppress waiting sound');
  } finally {
    ctrl?.dispose();
    delete globalThis.__TEST_AUDIO_NOTICES__;
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete globalThis.window;
    if (prevDocument) Object.defineProperty(globalThis, 'document', prevDocument);
    else delete globalThis.document;
  }
});

test('model helpers enforce quiet ON/OFF bubble diff, honest badges, capability tags, and path display', async () => {
  const model = await loadTsModule('src/plugins/aiCompanion/model.ts');

  assert.deepEqual(model.normalizeAiCompanionPrefs(null), { quietWhileWorking: true });
  assert.deepEqual(model.normalizeAiCompanionPrefs({ quietWhileWorking: false }), { quietWhileWorking: false });
  assert.equal(model.AI_DEMO_PRESETS.length, 4);

  // Quiet-while-working ON vs OFF observable bubble policy
  assert.equal(model.shouldShowStatusBubble('working', true, false), false);
  assert.equal(model.shouldShowStatusBubble('working', false, false), true);
  assert.equal(model.shouldShowStatusBubble('waiting', true, false), true);
  assert.equal(model.shouldShowStatusBubble('error', true, false), true);
  assert.equal(model.shouldShowStatusBubble('done', true, false), true);
  assert.equal(model.buildDemoEventPayload('working', true).suppressBubble, true);
  assert.equal(model.buildDemoEventPayload('working', false).suppressBubble, false);

  for (const st of ['working', 'waiting', 'error', 'done']) {
    assert.equal(model.shouldShowStatusBubble(st, false, true), false, `guard must suppress bubble for ${st}`);
    assert.equal(model.shouldDeliverAlertSound(st, true, true), false, `guard must silence ${st}`);
    assert.equal(model.shouldDeliverAlertSound(st, false, true), false, `guard must silence ${st}`);
  }

  // Tool status badge labels (including manual Codex non-revertable state)
  assert.deepEqual(model.resolveToolBadge({ detected: true, connected: true, canRevert: true }), {
    label: '已接入',
    tone: 'connected',
  });
  assert.deepEqual(model.resolveToolBadge({ detected: true, connected: true, canRevert: false }), {
    label: '已手动接入',
    tone: 'manual',
  });
  assert.deepEqual(model.resolveToolBadge({ detected: true, connected: false }), {
    label: '已检测到',
    tone: 'detected',
  });
  assert.deepEqual(model.resolveToolBadge({ detected: false, connected: false }), {
    label: '未安装',
    tone: 'missing',
  });

  // Honest capability tags
  assert.equal(model.resolveToolCapability({ id: 'claude-code' }).mode, 'lifecycle');
  assert.equal(model.resolveToolCapability({ id: 'cursor' }).mode, 'lifecycle');
  assert.equal(model.resolveToolCapability({ id: 'codex' }).mode, 'mcp-only');

  // Cursor dual path & browser mocks include hooks.json + mcp.json
  const initial = model.createBrowserMockTools();
  const cursorMock = initial.find((t) => t.id === 'cursor');
  assert.equal(cursorMock.secondaryConfigPath, '~/.cursor/hooks.json');
  assert.ok(cursorMock.previewSnippet.includes('postToolUse'));
  assert.ok(cursorMock.previewSnippet.includes('mcpServers'));
  assert.equal(
    model.formatToolConfigPathDisplay(cursorMock),
    '~/.cursor/hooks.json + ~/.cursor/mcp.json',
  );
  assert.equal(model.shortenHomePath('/Users/alice/.claude/settings.json'), '~/.claude/settings.json');
  assert.equal(model.shortenHomePath('C:\\Users\\alice\\.cursor\\mcp.json'), '~/.cursor/mcp.json');
  assert.equal(model.shortenHomePath('/Users/alice/.codex/config.toml'), '~/.codex/config.toml');
});

test('AI companion plugin avoids Tauri double-sound, handles manual Codex without revert deadlock, and enforces explicit confirm', async () => {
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
      capabilityMode: 'lifecycle',
      capabilityLabel: '全自动生命周期联动',
      detail: '已检测到 Claude Code，可安全合并生命周期 Hooks',
    },
    {
      id: 'cursor',
      name: 'Cursor',
      detected: true,
      connected: false,
      configPath: '/Users/alice/.cursor/mcp.json',
      secondaryConfigPath: '/Users/alice/.cursor/hooks.json',
      previewSnippet: '// ~/.cursor/hooks.json\n{"version":1,"hooks":{"stop":[{"command":"momoyu --hook --source Cursor"}]}}',
      canAutoApply: true,
      canRevert: false,
      backupExists: false,
      format: 'json',
      capabilityMode: 'lifecycle',
      capabilityLabel: '全自动生命周期联动',
      detail: '已检测到 Cursor，将同时安全合并 hooks.json 与 mcp.json',
    },
    {
      id: 'codex',
      name: 'Codex CLI',
      detected: true,
      connected: true,
      configPath: '/Users/alice/.codex/config.toml',
      previewSnippet: '# >>> momoyu-ai-companion >>>\n[mcp_servers.momoyu]\n# <<< momoyu-ai-companion <<<',
      canAutoApply: false,
      canRevert: false,
      backupExists: false,
      format: 'toml',
      capabilityMode: 'mcp-only',
      capabilityLabel: 'MCP 工具模式',
      detail: '已手动接入（无摸摸鱼标记块，需手动清理 ~/.codex/config.toml）',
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
        backupPath: `${toolsState.find((t) => t.id === args.toolId).configPath}.momoyu.pre-revert.bak`,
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

    // XSS escaping, capability tags, Cursor dual path, and Codex manual non-deadlock UI
    assert.ok(container.innerHTML.includes('&lt;script&gt;'));
    assert.equal(container.innerHTML.includes('<script>'), false);
    assert.ok(container.innerHTML.includes('全自动生命周期联动'));
    assert.ok(container.innerHTML.includes('MCP 工具模式'));
    assert.ok(container.innerHTML.includes('~/.cursor/hooks.json + ~/.cursor/mcp.json'));
    assert.ok(container.innerHTML.includes('已手动接入'));
    assert.ok(container.innerHTML.includes('需手动清理'));
    assert.equal(
      container.innerHTML.includes('data-ai-prepare-revert="codex"'),
      false,
      'manual Codex without marker block must NOT render clickable revert button',
    );

    // P0-1: Clicking ALL 4 demo buttons in Tauri MUST NOT call host.pet.playSound (no double chime / mute bypass)
    for (const st of ['waiting', 'error', 'done', 'working']) {
      await container.clickAttr('data-ai-demo', st);
      await settle();
      assert.ok(container.innerHTML.includes(`data-ai-demo-active="${st}"`));
    }
    assert.equal(
      sounds.length,
      0,
      `Tauri demo must delegate sound exclusively to desktop AgentCompanionController, got ${JSON.stringify(sounds)}`,
    );

    // Explicit confirm flow for Claude Code apply & revert
    container.clickAttr('data-ai-prepare-apply', 'claude-code');
    assert.equal(calls.some((c) => c.cmd === 'apply_ai_tool_integration'), false);
    await container.clickAttr('data-ai-confirm-apply', 'claude-code');
    await settle();
    assert.equal(calls.filter((c) => c.cmd === 'apply_ai_tool_integration').length, 1);

    container.clickAttr('data-ai-prepare-revert', 'claude-code');
    assert.equal(calls.some((c) => c.cmd === 'revert_ai_tool_integration'), false);
    await container.clickAttr('data-ai-confirm-revert', 'claude-code');
    await settle();
    assert.equal(calls.filter((c) => c.cmd === 'revert_ai_tool_integration').length, 1);

    // Quiet toggle persists
    await container.clickId('sw-ai-quiet-working');
    await settle();
    assert.deepEqual(savedPrefs, { quietWhileWorking: false });
    assert.match(container.innerHTML, /id="sw-ai-quiet-working"[^>]*aria-checked="false"/);

    container.clickId('btn-ai-back');
    assert.equal(backedOut, true);
    assert.equal(container.innerHTML, '');
  } finally {
    globalThis.__MOCK_INVOKE__ = prevInvoke;
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete globalThis.window;
  }
});

test('AI companion plugin styles enforce pre-wrap code blocks, high-contrast Seaside disabled buttons, and UI craft rules', async () => {
  const { AI_COMPANION_STYLES } = await loadTsModule('src/plugins/aiCompanion/styles.ts');
  const css = postcss.parse(AI_COMPANION_STYLES);

  css.walkDecls('font-size', (d) => {
    assert.match(d.value, /^var\(--ui-(?:title|body|note|count)\)$/, `Non-token font-size: ${d.value}`);
  });
  css.walkDecls((d) => {
    assert.doesNotMatch(d.value, /\bdashed\b/, `Dashed border not allowed: ${d.prop}: ${d.value}`);
  });

  // P1-2: Code preview block must wrap cleanly with zero horizontal clipping
  let foundPreWrap = false;
  let foundAnywhere = false;
  css.walkRules('.ai-code-block', (rule) => {
    rule.walkDecls('white-space', (d) => {
      if (d.value === 'pre-wrap') foundPreWrap = true;
    });
    rule.walkDecls('overflow-wrap', (d) => {
      if (d.value === 'anywhere') foundAnywhere = true;
    });
  });
  assert.ok(foundPreWrap, '.ai-code-block must use white-space: pre-wrap');
  assert.ok(foundAnywhere, '.ai-code-block must use overflow-wrap: anywhere');

  // P1-5: Dark, Seaside, Starlight theme harmony rules + explicit Seaside disabled button contrast
  assert.ok(AI_COMPANION_STYLES.includes(':root[data-momoyu-theme="dark"]'));
  assert.ok(AI_COMPANION_STYLES.includes(':root[data-momoyu-theme="seaside"]'));
  assert.ok(AI_COMPANION_STYLES.includes(':root[data-momoyu-theme="starlight"]'));
  assert.ok(AI_COMPANION_STYLES.includes(':root[data-momoyu-theme="seaside"] .ai-tool-acts .cp-btn:disabled'));

  // Zero raw Emoji or static inline style attributes in plugin sources
  for (const rel of ['src/plugins/aiCompanion/model.ts', 'src/plugins/aiCompanion/aiCompanionPlugin.ts']) {
    const lines = read(rel).split('\n');
    lines.forEach((line, idx) => {
      if (/^\s*(?:\/\/|\*)/.test(line)) return;
      assert.doesNotMatch(line, /\sstyle=["']|\p{Extended_Pictographic}/u, `${rel}:${idx + 1}`);
    });
  }
});
