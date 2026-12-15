import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('tauri.conf.json and tauri.linux.conf.json default alwaysOnTop to false', () => {
  for (const rel of ['src-tauri/tauri.conf.json', 'src-tauri/tauri.linux.conf.json']) {
    const conf = JSON.parse(readText(rel));
    const mainWin = conf.app?.windows?.find((w) => w.label === 'main');
    assert.ok(mainWin, `${rel} should define main window`);
    assert.equal(mainWin.alwaysOnTop, false, `${rel} main window alwaysOnTop should be false`);
  }
});

test('src/main.ts initial settings enforce all 8 quiet defaults and keep showKeyBubbles=true', () => {
  const src = readText('src/main.ts');
  const match = src.match(/let settings: AppSettings = \{([\s\S]*?)\n\};/);
  assert.ok(match, 'src/main.ts should define initial settings object');
  const block = match[1];

  const expectedEntries = [
    ['alwaysOnTop', 'false'],
    ['yieldOnFullscreen', 'true'],
    ['showKeyBubbles', 'true'],
    ['soundEnabled', 'false'],
    ['typingSoundEnabled', 'false'],
    ['soundVolume', '0.55'],
    ['expressionHotkeys', 'false'],
    ['pauseHotkey', "''"],
    ['laoWuHandover', 'false'],
    ['hoverFadeMode', "'ctrl'"],
  ];
  for (const [key, val] of expectedEntries) {
    const re = new RegExp(`\\b${key}:\\s*${val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')},`);
    assert.match(block, re, `src/main.ts initial settings.${key} should be ${val}`);
  }
});

test('src/audio.ts defaults cat sound off at 0.55 volume and isolates typing sounds from cat SFX', () => {
  const src = readText('src/audio.ts');
  assert.match(src, /private enabled = false;/);
  assert.match(src, /private typingSoundEnabled = false;/);
  assert.match(src, /private masterVolume = 0\.55;/);
  assert.match(src, /if \(!this\.enabled \|\| this\.isEffectivelyMuted\(\)\) return null;/);
  assert.match(src, /if \(!this\.typingSoundEnabled \|\| this\.isEffectivelyMuted\(\)\) return null;/);
});

test('src/companionMain.ts defaults quiet settings and renders empty hotkey as 已关闭', () => {
  const src = readText('src/companionMain.ts');
  const match = src.match(/let settings: AppSettings = \{([\s\S]*?)\n\};/);
  assert.ok(match, 'src/companionMain.ts should define initial settings object');
  const block = match[1];

  assert.match(block, /\balwaysOnTop:\s*false\b/);
  assert.match(block, /\btypingSoundEnabled:\s*false\b/);
  assert.match(block, /\bbossHotkey:\s*'Ctrl\+Shift\+H'/);
  assert.match(block, /\bclipboardCompressHotkey:\s*''/);

  // Clicking typing sound switch must never turn on cat meow soundEnabled
  const toggleMatch = src.match(/sw-typing-sound[\s\S]{0,400}applySettingsPatch\(\{([^}]+)\}\)/);
  assert.ok(toggleMatch, 'sw-typing-sound handler should patch settings');
  assert.doesNotMatch(toggleMatch[1], /soundEnabled/);

  // Explicit empty string must not fall back to Ctrl+Shift+M
  assert.match(src, /spec !== undefined \? spec : fallback/);
  assert.match(src, /formatShortcutDisplay\(settings\.clipboardCompressHotkey,\s*''\)/);
});

test('src/wardrobeMain.ts defaults laoWuHandover to false', () => {
  const src = readText('src/wardrobeMain.ts');
  assert.match(src, /laoWuHandover:\s*false,/);
});
