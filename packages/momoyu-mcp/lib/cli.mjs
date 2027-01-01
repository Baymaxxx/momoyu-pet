import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';
import { callTool, cask, storeId, storeUri } from './momoyu.mjs';
import { openDesktop } from './desktop.mjs';

const help = `摸摸鱼 Momoyu · 桌角情绪陪伴
  momoyu-pet                    已领养时连接或唤起小猫，未检测到时预览领养方式
  momoyu-pet status             只查询本机状态和领养方式
  momoyu-pet install --dry-run  预览，不安装
  momoyu-pet install --yes      macOS 使用 Homebrew，Windows 使用 Microsoft Store
  momoyu-pet --mcp              以 MCP stdio 启动（也可用 momoyu-mcp）
  momoyu-pet --help             显示帮助
https://lingjidan.cn`;

function execute(file, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error('Installation failed')));
  });
}

export async function install(platform, { run = execute, exists = existsSync, env = process.env, open = openDesktop } = {}) {
  if (platform === 'macos') {
    const brew = ['/opt/homebrew/bin/brew', '/usr/local/bin/brew'].find(exists);
    if (!brew) return 'homebrew_required';
    await run(brew, ['install', '--cask', cask]);
  } else if (platform === 'windows') {
    const winget = env.LOCALAPPDATA && win32.join(env.LOCALAPPDATA, 'Microsoft/WindowsApps/winget.exe');
    if (!winget || !exists(winget)) {
      await open({ file: win32.join(env.SystemRoot || 'C:\\Windows', 'explorer.exe'), args: [storeUri] });
      return 'store_open_requested';
    }
    await run(winget, ['install', storeId, '--source', 'msstore']);
  } else return 'guide_only';
  return 'installer_exited_ok';
}

export async function cli(argv, { call = callTool, adopt = install } = {}) {
  if (argv.includes('--help') || argv.includes('-h')) return help;
  if (argv.length === 1 && argv[0] === 'status') return call('momoyu_check_status');
  if (argv.length === 0) {
    const result = await call('momoyu_launch_cat');
    if (result.status !== 'not_detected') return result;
    return { ...result, hint: '未在常用位置找到小猫。请先核对应用列表，再按指引领养。' };
  }
  const flags = argv[0] === 'install' ? argv.slice(1) : argv;
  if (flags.some(flag => !['--yes', '--dry-run'].includes(flag))) {
    return { status: 'invalid_command', help };
  }
  const state = await call('momoyu_check_status');
  if (state.installed || state.running) return { ...state, status: 'already_present' };
  if (!flags.includes('--yes') || flags.includes('--dry-run')) {
    return { ...state, status: 'preview', hint: '仅预览。确认后可用 momoyu-pet install --yes。' };
  }
  try {
    const status = await adopt(state.platform);
    if (status === 'installer_exited_ok') return { ...await call('momoyu_check_status'), status };
    if (status === 'homebrew_required') return { ...state, status, hint: '未找到 Homebrew，请通过官网领养。' };
    return { ...state, status };
  } catch {
    return { ...state, status: 'install_failed', hint: '请核对系统提示，或通过官网领养。' };
  }
}
