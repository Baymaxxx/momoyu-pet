import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { build } from 'esbuild';
import postcss from 'postcss';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const companion = read('src/companionMain.ts');
const menu = read('menu.html');
const desktop = read('index.html');
const chat = read('src/imThemes.css');
const tokens = read('src/ui/tokens.css');
const files = [
  'src/companion.css', 'src/imThemes.css', 'src/catStudio.css', 'src/wardrobe.css', 'src/pet.css',
  ...readdirSync(new URL('../src/ui/companion/', import.meta.url)).filter(f => f.endsWith('.css'))
    .map(f => 'src/ui/companion/' + f),
];

test('主导航、右上设置与高级项各有唯一入口', () => {
  assert.deepEqual([...menu.matchAll(/data-tab="([^"]+)"/g)].map(m => m[1]), ['friends', 'cats', 'toolbox']);
  assert.equal(menu.match(/id="btn-header-settings"/g)?.length, 1);
  assert.equal(menu.includes('cp-footer'), false);
  const advanced = companion.match(/<details class="cp-advanced"[\s\S]*?<\/details>/)?.[0];
  assert.ok(advanced);
  for (const id of ['sw-start-admin','sw-mcp','copy-hooks','copy-mcp','sw-obs','btn-export-pass','btn-copy-obs-url']) {
    const attr = 'id="' + id + '"';
    assert.ok(advanced.includes(attr), id);
    assert.equal(companion.split(attr).length, 2, id);
  }
  for (const tab of ['wear', 'coat']) assert.ok(companion.includes('data-studio-tab="' + tab + '"'));
  assert.match(companion, /open_cat_studio_window', \{ tab \}/);
  assert.match(companion, /clickThroughLocked: false/);
  assert.match(companion, /tab === 'add'\) activeView = 'add'/);
  assert.match(companion, /tab === 'settings'\) \{\s*if \(activeView === 'cursor' && peekReturnView\(\) === 'settings'\) popSubview\(\);\s*else pushSubview\('settings'\);\s*return;\s*\}\s*viewStack.length = 0;/);
  assert.doesNotMatch(menu, /id="btn-header-cursor"/);
  assert.match(companion, /<button [^>]*id="cp-tb-cursor-card"[^>]*title="\$\{cursorTitle\}" aria-label="\$\{cursorTitle\}"[^>]*><\/button>/);
  assert.match(companion, /activeView === 'cursor' && cursorScope\(\) !== 'macos'\) \{\s*previousView = 'toolbox';\s*activeView = cursorScope\(\) === 'system' \? 'settings' : 'toolbox'/);
  assert.match(companion, /'btn-cursor-back'\)\?\.addEventListener\('click', \(\) => \{\s*popSubview\('toolbox'\);/);
  assert.match(companion, /'#cp-tb-cursor-card'\)\?\.addEventListener\('click', openCursorFromToolbox\)/);
  assert.match(companion, /'#cp-tb-square-card'\)\?\.addEventListener\('click', openSquareFromToolbox\)/);
  assert.doesNotMatch(companion, /btnHeaderCursor|cursorOrigin/);
  assert.match(companion, /listen<AppSettings>\('kuro-settings'/);
});

test('桌面快捷层只有六项，气泡与快捷层共用图标', () => {
  const shortcuts = desktop.match(/<nav id="context-menu"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(shortcuts);
  assert.deepEqual([...shortcuts.matchAll(/data-action="([^"]+)"/g)].map(m=>m[1]),
    ['panel', 'feed-treat', 'toggle-mute', 'toggle-lock', 'studio', 'settings']);
  assert.equal(shortcuts.match(/<button /g)?.length, 6);
  const paths = read('src/ui/icons.ts');
  for (const [, id] of desktop.matchAll(/data-stage-icon="([^"]+)"/g)) {
    assert.ok(paths.includes('  ' + id + ':'), id);
  }
  assert.match(paths, /stroke-width="1\.75" stroke-linecap="round" stroke-linejoin="round"/);
});

test('办公外观仅作用于会话。默认保留昵称和群名，代号独立且稳定', async () => {
  const source = [read('src/imSkinShell.ts'), read('src/imSkinMeta.ts'), chat, menu].join('\n');
  assert.doesNotMatch(source, /云盘|朋友圈|待办|假告警|im-stealth|document\.title/i);
  postcss.parse(chat).walkRules(rule => {
    if (!rule.selector.includes('data-chat-style')) return;
    for (const selector of rule.selectors) assert.ok(selector.includes('.cp-workspace[data-chat-style'), selector);
  });
  assert.match(companion, /const inChat = activeView === 'friends' \|\| room;/);
  assert.match(companion, /else delete workspace\.dataset\.chatStyle/);
  const { outputFiles } = await build({ entryPoints: ['src/imSkinMeta.ts'], format: 'esm', bundle: true, write: false });
  const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
  const storage = new Map();
  globalThis.window = { localStorage: { getItem: key => storage.get(key) ?? null, setItem: (k,v) => storage.set(k,v) } };
  try {
    assert.deepEqual(api.loadChatAppearance(), {style:'regular', maskNames:false});
    for (const style of ['blue','green']) {
      api.saveChatAppearance({style,maskNames:false});
      assert.deepEqual(api.loadChatAppearance(), {style,maskNames:false});
      const name = api.chatDisplayName('id-a','花卷','dm',false);
      assert.equal(name, '花卷');
      assert.equal(api.chatDisplayName('group-a','午饭研究所','group',false),'午饭研究所');
      const alias = api.chatDisplayName('id-a','花卷','dm',true);
      assert.notEqual(alias,name);
      assert.equal(alias,api.chatDisplayName('id-a','新备注','dm',true));
      assert.notEqual(alias,api.chatDisplayName('id-b','花卷','dm',true));
    }
  } finally { delete globalThis.window; }
});

test('核心控件没有 Emoji、静态内联样式和碎字号', () => {
  const sources = ['index.html','menu.html','cat-studio.html','wardrobe.html',
    'src/main.ts','src/companionMain.ts','src/wardrobeMain.ts','src/catStudioMain.ts','src/imSkinShell.ts','src/ui/desktopPreferences.ts',
    'src/social/companionSquareView.ts','src/social/companionCommunitySheet.ts','src/social/groupChatUi.ts',
    'src/stickers/stickerPanelUI.ts','src/social/petFriendStage.ts','src/desktopControl.ts',
    ...['deskMusicStage','lunchWheel','focusTimer','travelFrog'].map(id=>'src/plugins/'+id+'Plugin.ts')];
  for (const file of sources) {
    const lines = read(file).split('\n');
    lines.forEach((line,i)=>{
      if (/^\s*(?:\/\/|\*)/.test(line)) return;
      assert.doesNotMatch(line, /\sstyle=["']|\p{Extended_Pictographic}/u, file+':'+(i+1));
    });
  }
  for (const file of files) {
    const css = postcss.parse(read(file));
    css.walkDecls('font-size', d => assert.match(d.value, /^var\(--ui-(?:title|body|note|count)\)$/, file));
    css.walkDecls(d => assert.doesNotMatch(d.value, /\bdashed\b/, file));
  }
  for (const key of ['title','body','note','count']) assert.ok(tokens.includes('--ui-'+key+':'));
  for (const file of ['src/companion.css','src/catStudio.css','src/wardrobe.css','src/pet.css']) {
    assert.match(read(file), /@import ["']\.\/ui\/tokens\.css["']/);
  }
});

function luminance(css) {
  const hex = css === 'white' ? 'fff' : css.replace(/^#/, '');
  assert.match(hex, /^[a-f0-9]{3}(?:[a-f0-9]{3})?$/i, css);
  const channels = hex.length === 3 ? [...hex].map(x=>x+x) : hex.match(/../g);
  return channels.reduce((sum,x,i) => {
    const v = parseInt(x,16)/255;
    const linear = v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
    return sum + [.2126,.7152,.0722][i]*linear;
  },0);
}

function palette(selector, text) {
  const result = {};
  postcss.parse(text).walkRules(rule => {
    if (rule.selector === selector) rule.walkDecls(/^--/, d=>{result[d.prop] = d.value;});
  });
  assert.ok(Object.keys(result).length, selector);
  return result;
}

test('九套基础色板与四套聊天色板的文字和主按钮对比度至少为 4.5', () => {
  const dark = ':root[data-momoyu-dark="1"]';
  const lightBase = palette(':root',tokens);
  const darkBase = {...lightBase, ...palette(dark,tokens)};
  const combinations = {light:lightBase,dark:darkBase};
  for (const theme of ['seaside','starlight','cream','walnut','sakura','osmanthus','mist','matcha','midnight','forest']) {
    const base = ['starlight','walnut','midnight','forest'].includes(theme) ? darkBase : lightBase;
    combinations[theme]={...base,...palette(':root[data-momoyu-theme="'+theme+'"]',tokens)};
  }
  for (const style of ['blue','green']) {
    const workspace = '.cp-workspace[data-chat-style="'+style+'"]';
    const local = palette(workspace,chat);
    combinations[style] = {...lightBase,...local};
    combinations[style+'-dark'] = {...darkBase,...local,...palette(dark+' '+workspace,chat)};
  }
  for (const [name, colors] of Object.entries(combinations)) {
    function compare(a,b) {
      const x=luminance(colors[a]), y=luminance(colors[b]);
      const ratio=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);
      assert.ok(ratio>=4.5, [name,a,b,ratio.toFixed(2)].join(' '));
    }
    for (const fg of ['--cp-ink','--cp-ink-2','--cp-accent-text']) {
      for (const bg of ['--cp-paper','--cp-card','--cp-soft','--cp-accent-soft']) compare(fg,bg);
    }
    compare('--cp-accent-fg','--cp-accent');
    compare('--cp-accent-fg','--cp-accent-hover');
    if (colors['--chat-mine']) compare('--cp-ink','--chat-mine');
  }
});

test('高级选项匹配 Rust 字段类型，键盘配色和敲键不修改布局或静音', async () => {
  const { outputFiles } = await build({ entryPoints: ['src/ui/desktopPreferences.ts'], format: 'esm', bundle: true, write: false });
  const { desktopPreferencePatch: patch, renderDesktopPreferences: render, desktopPreferencesChanged: changed } =
    await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
  assert.deepEqual(patch('keyboardLayout', '98'), { keyboardLayout: '98' });
  assert.deepEqual(patch('fpsCap', 'eco'), { fpsCap: 30 });
  assert.deepEqual(patch('opacity', '20'), { opacity: .2 });
  assert.deepEqual(patch('soundVolume', '55'), { soundVolume: .55 });
  assert.deepEqual(patch('idlePurrEnabled', 'false'), { idlePurrEnabled: false });
  for (const [key, value] of [['opacity','19'],['soundVolume','101'],['opacity','NaN'],['gamepadMode','drop'],
    ['fpsCap','constructor'],['__proto__','x'],['trackpadEnabled','yes'],['catBreed','black']]) {
    assert.equal(patch(key, value), null, key);
  }
  const root = { querySelector: () => null };
  const win = render({keyboardLayout:'98',fpsCap:60}, root, { mac:false, windows:true, cat:true });
  const mac = render({}, root, { mac:true, windows:false, cat:true });
  assert.match(win, /value="98" selected/);
  assert.match(win, /value="full" selected/);
  assert.match(win, /id="btn-restart-admin"/);
  assert.doesNotMatch(win, /data-desktop-pref="trackpadEnabled"/);
  assert.match(mac, /data-desktop-pref="trackpadEnabled"/);
  assert.doesNotMatch(mac, /btn-restart-admin|btn-desktop-shortcut/);
  assert.doesNotMatch(mac, /<details[^>]+ open/);
  assert.equal(changed({soundVolume:.55}, {soundVolume:.8}), true);
  assert.equal(changed({keyboardLayout:'98'}, {keyboardLayout:'98'}), false);
  assert.doesNotMatch(companion, /whiteKeyboard: k[^}]+keyboardLayout/);
  assert.match(companion, /applySettingsPatch\(\{ typingSoundEnabled: nextOn \}\)/);
  for (const command of ['open_tail_picker_from_menu','create_desktop_shortcut','restart_as_admin','reset_position']) {
    assert.ok(companion.includes("'" + command + "'"), command);
    assert.ok(read('src-tauri/src/lib.rs').includes('fn ' + command + '('), command);
  }
});

test('构建目标、40 MiB 堆上限和按需入口保留，样例不会注入原生窗口', () => {
  assert.match(read('vite.config.ts'), /target:\s*\['safari13', 'chrome90'\]/);
  assert.match(read('src-tauri/src/lib.rs'), /--max-old-space-size=40/);
  assert.match(companion, /import\('\.\/social\/companionSquareView'\)/);
  assert.match(companion, /if \(import\.meta\.env\.DEV && qp\.get\('sample'\) === '1'\)/);
  assert.match(companion, /get\('mockTauri'\) === '1' && !\('__TAURI_INTERNALS__' in window\)/);
  assert.doesNotMatch(companion, /^import .+ from ['"].*\/(?:travelFrog|focusTimer|deskMusicStage|lunchWheel)Plugin['"]/m);
});

test('2D 头像与穿搭不打入 Three.js，桌面和直播按需加载 3D 配饰', async () => {
  const flat = await build({
    entryPoints: ['src/wardrobeAccessories.ts'], bundle: true, format: 'esm', write: false, metafile: true,
  });
  assert.deepEqual(Object.keys(flat.metafile.inputs).filter(f => /three\/|Accessories3d/.test(f)), []);
  for (const file of ['src/main.ts', 'src/obsMain.ts']) {
    assert.match(read(file), /import\('\.\/catEngine3d'\),\s*import\('\.\/wardrobeAccessories3d'\)/);
  }
});

test('所有标注支持 3D 的配饰均能生成有效模型，并释放几何体和材质', async () => {
  const { outputFiles } = await build({
    stdin: {
      contents: 'export * from "./src/wardrobeAccessories3d"; export { ACCESSORY_CATALOG } from "./src/wardrobeAccessories";',
      resolveDir: process.cwd(),
    },
    bundle: true, format: 'esm', write: false, minify: true,
  });
  const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
  const items = api.ACCESSORY_CATALOG.filter(item => !item.dimensions || item.dimensions.includes('3d'));
  for (const gift of ['xmas-antlers', 'friday-shades', 'winter-scarf']) assert.ok(items.some(item => item.id === gift));
  for (const { slot, id } of [...items, { slot: 'headset', id: 'headset' }]) {
    const model = api.createAccessory3DPreviewMesh(slot, id);
    const resources = new Set();
    model.traverse(node => {
      if (!node.isMesh) return;
      assert.ok(node.geometry.attributes.position.count > 0, id);
      node.geometry.computeBoundingSphere();
      const radius = node.geometry.boundingSphere.radius;
      assert.ok(Number.isFinite(radius) && radius > 0, id);
      resources.add(node.geometry);
      for (const material of [node.material].flat()) resources.add(material);
    });
    assert.ok(resources.size >= 2, id);
    for (const item of resources) item.addEventListener('dispose', () => resources.delete(item));
    api.disposeObject3D(model);
    assert.equal(resources.size, 0, id);
  }
});
