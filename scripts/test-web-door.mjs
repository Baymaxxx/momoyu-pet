import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import gateway from '../server/gateway.cjs';

const { outputFiles } = await build({
  entryPoints: ['src/web/door.ts'], bundle: true, write: false, format: 'esm',
});
const { doorFromPath, doors, calendar, memo, nextMorning } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('只接受已发放的完整门牌路径，拒绝路由、后缀、参数、昵称和编码绕行', () => {
  for (const code of Object.keys(doors)) {
    assert.match(code, /^[a-z]\d{2,3}$/);
    assert.equal(doorFromPath('/' + code), code);
    assert.equal(doorFromPath('/' + code.toUpperCase() + '/'), code);
  }
  for (const path of ['/', '/p', '/cat/', '/invite', '/play', '/ja', '/privacy', '/desktop-pet-guide',
    '/assets', '/llms.txt', '/m00', '/m0011', '/m01.html', '/m01/name', '/m01?src=m02',
    '/m01#猫', '/m01//', '//m01', '/%6D01', '/m01%2F', '/m０１', '/m01\n']) {
    assert.equal(doorFromPath(path), null, path);
  }
});

test('备忘只有固定文案与可复访的地址', () => {
  assert.equal(memo('m01'), '明早到工位电脑浏览器输 lingjidan.cn/m01 接小猫来桌角串门（免费无弹窗）');
});

test('当地明早 09:35，跨年与跨月，UTF-8 行折叠、稳定标识、提醒和双处链接', () => {
  for (const now of [new Date(2026, 11, 31, 23, 59), new Date(2028, 1, 28, 7), new Date(2026, 2, 7, 12)]) {
    const date = nextMorning(now);
    assert.equal(+date, +new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 35));
    const text = calendar('m02', now);
    assert.ok(text.endsWith('END:VCALENDAR\r\n'));
    for (const line of text.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
    const full = text.replaceAll('\r\n ', '');
    const start = date.toISOString().replace(/[-:]/g, '').replace('.000', '');
    assert.ok(full.includes('DTSTART:' + start + '\r\n'));
    assert.ok(full.includes('UID:door-m02-' + start + '@lingjidan.cn'));
    for (const field of ['SUMMARY:', 'DESCRIPTION:']) {
      assert.ok(full.split('\r\n').find(l => l.startsWith(field)).includes('https://lingjidan.cn/m02'));
    }
    assert.match(full, /BEGIN:VALARM\r\nTRIGGER:PT0S\r\nACTION:DISPLAY/);
  }
});

test('匿名网关允许复制、下载、日历动作和来源字段', () => {
  for (const name of ['web_download_click', 'web_demo_action', 'web_mobile_copy_link']) {
    assert.ok([...gateway.WEB_ANALYTICS_ALLOWED_EVENTS].includes(name));
  }
  const props = { src: 'door_m02', section: 'door', action: 'calendar_click' };
  assert.deepEqual(gateway.sanitizeWebEventProps(props), props);
});

test('官网构建逐个生成门牌，直装文件与首页完全一致', { skip: !process.env.CHECK_LANDING_BUILD }, () => {
  const read = path => readFileSync('dist-landing/' + path + 'index.html', 'utf8');
  const home = read('');
  for (const code of Object.keys(doors)) {
    const html = read(code + '/');
    const files = [...html.matchAll(/href="([^"]+\.(?:dmg|exe))"/g)].map(m => m[1]);
    assert.equal(files.length, 2);
    for (const file of files) assert.ok(home.includes('href="' + file + '"'), file);
    assert.match(html, /noindex,nofollow/);
    assert.ok(!html.includes('%MOMOYU_'));
  }
});
