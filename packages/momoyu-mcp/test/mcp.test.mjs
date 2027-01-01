import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, win32 } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { bridgePort, probe } from '../lib/bridge.mjs';
import { cli, install } from '../lib/cli.mjs';
import { detectDesktop } from '../lib/desktop.mjs';
import { callTool, guide } from '../lib/momoyu.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const preload = ['--require', join(root, 'fixtures/desktop.cjs')];
const entry = join(root, 'bin/momoyu.mjs');
const names = ['momoyu_check_status', 'momoyu_get_adopt_guide', 'momoyu_cat_react', 'momoyu_launch_cat'];

function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'momoyu-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function profile(dir, settings) {
  writeFileSync(join(dir, 'settings.json'), JSON.stringify(settings));
}

function environment(platform, dir, installed = false) {
  return { ...process.env, TEST_PLATFORM: platform, TEST_INSTALLED: installed ? 'yes' : 'no', MOMOYU_PROFILE_DIR: dir };
}

for (const [platform, os, expected] of [
  ['darwin', 'macos', 'brew install --cask baymaxxx/tap/momoyu'],
  ['win32', 'windows', 'winget install 9MWJ1R4VJP6S --source msstore'],
  ['linux', 'linux', 'chromewebstore.google.com'],
]) {
  test('CLI help, status, default and dry run on ' + platform, t => {
    const env = environment(platform, temporary(t));
    const run = (...args) => execFileSync(process.execPath, [...preload, entry, ...args], { encoding: 'utf8', env });
    assert.match(run('--help'), /--mcp/);
    for (const args of [['status'], [], ['install'], ['install', '--dry-run'], ['--dry-run', '--yes']]) {
      const output = run(...args);
      const state = JSON.parse(output);
      assert.equal(state.platform, os);
      assert.equal(state.installed, false);
      assert.ok(output.includes(expected));
      assert.ok(output.includes('https://lingjidan.cn/ai-install.md'));
      if (args.length && args[0] !== 'status') assert.equal(state.status, 'preview');
    }
  });
}

test('only an explicit --yes can select the installer, and dry run wins', async () => {
  const calls = [];
  const deps = { call: async () => ({ platform: 'macos', installed: false }), adopt: os => calls.push(os) };
  for (const args of [['install'], ['install', '--dry-run', '--yes'], ['install', '--yes', 'unexpected'], ['status']]) {
    await cli(args, deps);
  }
  assert.deepEqual(calls, []);
  await cli(['install', '--yes'], deps);
  assert.deepEqual(calls, ['macos']);
  deps.call = async () => ({ installed: true });
  assert.equal((await cli(['install', '--yes'], deps)).status, 'already_present');
  assert.equal(calls.length, 1);
});

test('installer exit triggers a fresh status check, while a failure never claims success', async () => {
  let present = false;
  const deps = {
    call: async () => ({ platform: 'windows', installed: present, running: false }),
    adopt: async () => { present = true; return 'installer_exited_ok'; },
  };
  const result = await cli(['install', '--yes'], deps);
  assert.equal(result.installed, true);
  assert.equal(result.status, 'installer_exited_ok');
  present = false;
  deps.adopt = async () => { throw new Error('Installer declined'); };
  assert.equal((await cli(['--yes'], deps)).status, 'install_failed');
  assert.equal(guide('macos').scriptForReview, 'https://lingjidan.cn/install.sh');
  assert.equal(guide('windows').scriptForReview, 'https://lingjidan.cn/install.ps1');
});

test('Windows guidance exposes the official resources, Store and Scoop without a community-source install', async () => {
  const info = await callTool('momoyu_get_adopt_guide', { os: 'windows' }, {
    detect: () => assert.fail('Asking for a guide must not inspect the desktop'),
  });
  assert.equal(info.homepage, 'https://lingjidan.cn');
  assert.equal(info.guide, 'https://lingjidan.cn/ai-install.md');
  assert.equal(info.resources, 'https://lingjidan.cn/llms.txt');
  assert.equal(info.storePage, 'https://apps.microsoft.com/detail/9MWJ1R4VJP6S');
  assert.equal(info.command, 'winget install 9MWJ1R4VJP6S --source msstore');
  assert.deepEqual(info.scoop, [
    'scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu',
    'scoop install momoyu/momoyu',
  ]);
  assert.ok(!JSON.stringify(info).includes('MomoyuStudio.Momoyu'));
});

test('installation uses fixed cask or Store arguments only', async () => {
  const calls = [];
  const deps = { exists: () => true, run: (...args) => calls.push(args), env: { LOCALAPPDATA: 'C:\\Local' } };
  for (const os of ['macos', 'windows']) assert.equal(await install(os, deps), 'installer_exited_ok');
  assert.deepEqual(calls[0], ['/opt/homebrew/bin/brew', ['install', '--cask', 'baymaxxx/tap/momoyu']]);
  assert.deepEqual(calls[1][1], ['install', '9MWJ1R4VJP6S', '--source', 'msstore']);
  deps.exists = () => false;
  deps.open = target => calls.push(target);
  assert.equal(await install('macos', deps), 'homebrew_required');
  assert.equal(await install('windows', deps), 'store_open_requested');
  assert.deepEqual(calls[2].args, ['ms-windows-store://pdp/?productid=9MWJ1R4VJP6S']);
  assert.equal(await install('linux', deps), 'guide_only');
});

test('macOS lookups and Windows user, Program Files, Scoop and Store identities', async () => {
  const run = async () => ({ stdout: '{"running":true}' });
  for (const bundle of ['/Applications/Momoyu.app', '/home/user/Applications/Momoyu.app']) {
    const found = await detectDesktop({ platform: 'darwin', home: '/home/user', run,
      exists: path => path === bundle + '/Contents/MacOS/Momoyu' });
    assert.deepEqual(found.target, { file: '/usr/bin/open', args: [bundle] });
    assert.equal(found.running, true);
  }
  const env = { LOCALAPPDATA: 'C:\\Local', ProgramFiles: 'C:\\Programs', SCOOP: 'C:\\scoop' };
  for (const dir of [env.LOCALAPPDATA, 'C:\\Local\\Programs', env.ProgramFiles, env.SCOOP]) {
    const expected = win32.join(dir, dir === env.SCOOP ? 'apps/momoyu/current' : 'Momoyu', 'Momoyu.exe');
    const result = await detectDesktop({ platform: 'win32', env, run, exists: p => expected === p });
    assert.equal(result.target.file, expected);
  }
  const store = await detectDesktop({ platform: 'win32', env, exists: () => false, run: async (file, args) => {
    assert.match(file, /powershell.exe$/);
    assert.match(args.at(-1), /Get-AppxPackage -Name MomoyuStudio\.Momoyu/);
    return { stdout: '{"running":false,"family":"MomoyuStudio.Momoyu_a1b2c3d4e5f6g"}' };
  } });
  assert.deepEqual(store.target.args, ['shell:AppsFolder\\MomoyuStudio.Momoyu_a1b2c3d4e5f6g!MomoyuApp']);
  const restricted = await detectDesktop({ platform: 'win32', env, exists: () => false, run: async () => { throw Error(); } });
  assert.equal(restricted.running, null);
  assert.equal(restricted.target, undefined);
});

test('disabled or malformed settings, unknown action and oversized text never cause a launch or hook', async t => {
  const dir = temporary(t);
  assert.equal(bridgePort(dir), 27520);
  profile(dir, { mcpEnabled: true, mcpPort: 0 });
  assert.equal(bridgePort(dir), 27520);
  for (const mcpPort of [65536, -1, 1.5, '27520']) {
    profile(dir, { mcpEnabled: true, mcpPort });
    assert.equal(bridgePort(dir), null);
  }
  writeFileSync(join(dir, 'settings.json'), '{');
  assert.equal(bridgePort(dir), null);
  profile(dir, { mcpEnabled: false });
  const calls = [];
  const target = { file: 'Momoyu', args: [] };
  const deps = { detect: async () => ({ platform: 'macos', profile: dir, target, running: false }), open: x => calls.push(x) };
  for (const args of [{}, { action: 'toString' }, { action: 'purr', url: 'fake' },
    { action: 'purr', message: ' ' }, { action: 'purr', message: 'a\nb' }, { action: 'rest', message: '猫'.repeat(73) }]) {
    assert.equal((await callTool(names[2], args, deps)).status, 'invalid_arguments');
  }
  assert.equal((await callTool(names[2], { action: 'peek' }, deps)).status, 'bridge_unavailable');
  assert.equal(calls.length, 0);
  assert.equal((await callTool(names[3], {}, deps)).status, 'launch_requested');
  assert.deepEqual(calls, [target]);
  deps.open = async () => { throw Error(); };
  assert.equal((await callTool(names[3], {}, deps)).status, 'launch_failed');
});

async function mockServer(t, handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections?.(); server.close(); });
  return server.address().port;
}

const health = { ok: true, name: 'kurocat', version: '0.6.7', hookEndpoint: '/hook', mcpEndpoint: '/mcp', agentEventEndpoint: '/agent/event' };
function reply(res, body) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function client(t, dir, { installed = false, alias = false } = {}) {
  const args = alias ? [join(root, 'bin/momoyu-mcp.mjs')] : [entry, '--mcp'];
  const child = spawn(process.execPath, [...preload, ...args], { env: environment('darwin', dir, installed), timeout: 12000 });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const finished = once(child, 'close');
  t.after(() => child.kill());
  let id = 0;
  function write(message) { child.stdin.write((typeof message === 'string' ? message : JSON.stringify(message)) + '\n'); }
  async function request(method, params = {}) {
    const message = { jsonrpc: '2.0', id: id++, method, params };
    write(message);
    const response = JSON.parse((await lines.next()).value);
    assert.equal(response.jsonrpc, '2.0');
    assert.equal(response.id, message.id);
    return response;
  }
  return {
    write, request,
    async initialize(protocolVersion = '2025-06-18') {
      const { result } = await request('initialize', { protocolVersion, clientInfo: { name: 'test', version: '1' }, capabilities: {} });
      assert.deepEqual(result.capabilities.tools, { listChanged: false });
      write({ jsonrpc: '2.0', method: 'notifications/initialized' });
      return result.protocolVersion;
    },
    async tool(name, args = {}) {
      const { result } = await request('tools/call', { name, arguments: args });
      assert.equal(result.content[0].type, 'text');
      return { ...JSON.parse(result.content[0].text), isError: result.isError };
    },
    async parseError() { return JSON.parse((await lines.next()).value).error.code; },
    async close() {
      child.stdin.end();
      assert.deepEqual(await finished, [0, null]);
      assert.equal(stderr, '');
      assert.equal((await lines.next()).done, true);
    },
  };
}

test('real stdio initialize, ping, list and call all four tools without a desktop', async t => {
  const rpc = client(t, temporary(t));
  assert.equal(await rpc.initialize(), '2025-06-18');
  assert.deepEqual((await rpc.request('ping')).result, {});
  assert.deepEqual((await rpc.request('tools/list')).result.tools.map(tool => tool.name), names);
  const status = await rpc.tool(names[0]);
  assert.equal(status.installed, false);
  assert.equal(status.guide.command, guide('macos').command);
  const info = await rpc.tool(names[1], { os: 'browser' });
  assert.equal(info.chrome, 'https://chromewebstore.google.com/detail/bjedeojegnhpdeekmmjkihoiheoclgmc');
  assert.equal((await rpc.tool(names[1])).windows.store, guide('windows').store);
  const reaction = await rpc.tool(names[2], { action: 'celebrate' });
  assert.equal(reaction.isError, true);
  assert.equal(reaction.status, 'bridge_unavailable');
  assert.equal((await rpc.tool(names[3])).status, 'not_detected');
  await rpc.close();
});

test('real stdio dispatches the four mapped actions only after verified local health and acknowledgement', async t => {
  const dir = temporary(t);
  const requests = [];
  let receipt = true;
  let info = health;
  const port = await mockServer(t, async (req, res) => {
    assert.equal(req.headers.origin, undefined);
    assert.equal(req.headers.host, '127.0.0.1:' + port);
    if (req.url === '/health' && req.method === 'GET') return reply(res, info);
    assert.equal(req.url, '/hook');
    assert.equal(req.method, 'POST');
    assert.equal(req.headers['content-type'], 'application/json');
    let body = '';
    req.setEncoding('utf8');
    for await (const part of req) body += part;
    assert.equal(Number(req.headers['content-length']), Buffer.byteLength(body));
    const data = JSON.parse(body);
    requests.push(data);
    reply(res, { ok: true, dispatched: receipt !== false, event: { kind: 'action', action: receipt === 'wrong' ? 'wrong' : data.action } });
  });
  profile(dir, { mcpEnabled: true, mcpPort: port });
  const rpc = client(t, dir, { installed: true });
  await rpc.initialize();
  assert.equal((await rpc.tool(names[0])).running, true);
  assert.equal((await rpc.tool(names[3])).status, 'already_running');
  for (const [key, action] of Object.entries({ celebrate: 'happy', peek: 'curious', purr: 'pet', rest: 'sleep' })) {
    const result = await rpc.tool(names[2], { action: key, message: '摸摸你🐾' });
    assert.equal(result.status, 'dispatched');
    assert.equal(result.isError, false);
    assert.deepEqual(requests.at(-1), { source: 'Momoyu', text: '摸摸你🐾', action, sound: false });
  }
  for (receipt of [false, 'wrong']) {
    assert.equal((await rpc.tool(names[2], { action: 'peek' })).status, 'bridge_unavailable');
  }
  info = { ...health, name: 'unrelated' };
  assert.equal((await rpc.tool(names[2], { action: 'purr' })).status, 'bridge_unavailable');
  profile(dir, { mcpEnabled: false, mcpPort: port });
  info = health;
  assert.equal((await rpc.tool(names[2], { action: 'peek' })).status, 'bridge_unavailable');
  assert.equal(requests.length, 6);
  await rpc.close();
});

test('health rejects redirects, forbidden, malformed, oversized, and slow responses', async t => {
  let mode;
  const port = await mockServer(t, (req, res) => {
    if (mode === 'slow') return;
    if (mode === 'big') return reply(res, { ...health, filler: ' '.repeat(17000) });
    res.writeHead(mode, { Location: '/unexpected', 'Content-Type': 'application/json' });
    res.end(mode === 200 ? 'bad' : JSON.stringify(health));
  });
  for (mode of [302, 403, 200, 'big', 'slow']) assert.equal(await probe(port), false);
});

test('alias stdio handles version negotiation, bad frames, errors and silent notifications', async t => {
  const rpc = client(t, temporary(t), { alias: true });
  rpc.write('{');
  assert.equal(await rpc.parseError(), -32700);
  rpc.write('a'.repeat(1024 * 1024 + 1));
  assert.equal(await rpc.parseError(), -32600);
  assert.equal((await rpc.request('tools/list')).error.code, -32002);
  assert.equal(await rpc.initialize('future'), '2025-11-25');
  rpc.write({ jsonrpc: '2.0', method: 'notifications/unknown' });
  assert.equal((await rpc.request('unknown')).error.code, -32601);
  for (const params of [{ name: 'missing' }, { name: names[1], arguments: { os: 'unknown' } },
    { name: names[2], arguments: { action: 'purr', extra: true } }, { name: names[3], arguments: null }]) {
    assert.equal((await rpc.request('tools/call', params)).error.code, -32602);
  }
  assert.deepEqual((await rpc.request('ping')).result, {});
  await rpc.close();
});

test('npm pack --dry-run includes only the runtime, bins, README, license and manifest for both names', t => {
  const alias = join(temporary(t), 'alias');
  execFileSync(process.execPath, [join(root, 'scripts/prepare-alias.mjs'), alias]);
  const main = JSON.parse(readFileSync(join(root, 'package.json')));
  for (const dir of [root, alias]) {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json')));
    assert.equal(pkg.dependencies, undefined);
    assert.equal(pkg.version, main.version);
    assert.equal(pkg.bin['momoyu-mcp'], main.bin['momoyu-mcp']);
    if (dir === alias) assert.equal(pkg.scripts, undefined);
    const npm = process.platform === 'win32'
      ? [process.execPath, process.env.npm_execpath || join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js')]
      : ['npm'];
    const [pack] = JSON.parse(execFileSync(npm[0], [...npm.slice(1), 'pack', '--dry-run', '--ignore-scripts', '--json', '--offline'], {
      cwd: dir, encoding: 'utf8',
    }));
    assert.equal(pack.name, dir === root ? 'momoyu-pet' : 'momoyu-mcp');
    if (dir === root) assert.equal(pkg.bin['momoyu-pet'], 'bin/momoyu.mjs');
    const files = ['LICENSE', 'README.md', 'package.json', 'bin/momoyu-mcp.mjs',
      'lib/bridge.mjs', 'lib/desktop.mjs', 'lib/momoyu.mjs', 'lib/stdio.mjs'];
    if (dir === root) files.push('bin/momoyu.mjs', 'lib/cli.mjs');
    assert.deepEqual(pack.files.map(f => f.path).sort(), files.sort());
    assert.deepEqual(Object.values(pkg.bin).sort(), files.filter(p => p.startsWith('bin/')).sort());
    if (dir === alias) {
      for (const file of files.filter(f => f !== 'package.json')) {
        assert.deepEqual(readFileSync(join(alias, file)), readFileSync(join(root, file)), file);
      }
    }
  }
});
