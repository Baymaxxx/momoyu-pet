#!/usr/bin/env node
// Standalone, read-only fallback for a SkillHub installation without an MCP host.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { posix, win32 } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const options = { timeout: 5000, windowsHide: true, maxBuffer: 8192 };
const { env } = process;
const result = {
  platform: process.platform, installed: null, running: null,
  version: null, channel: null, homepage: 'https://lingjidan.cn',
};
const version = value => /^\d+(?:\.\d+){2,3}$/.test(value?.trim()) ? value.trim() : null;

if (process.platform === 'darwin') {
  result.platform = 'macos';
  const dir = ['/Applications', posix.join(homedir(), 'Applications')]
    .find(dir => existsSync(posix.join(dir, 'Momoyu.app/Contents/MacOS/Momoyu')));
  result.installed = Boolean(dir);
  if (dir) {
    result.channel = 'app';
    try {
      const plist = posix.join(dir, 'Momoyu.app/Contents/Info.plist');
      const { stdout } = await run('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', plist], options);
      result.version = version(stdout);
    } catch { /* An unreadable plist does not mean the app is absent. */ }
  }
  try {
    await run('/usr/bin/pgrep', ['-U', String(userInfo().uid), '-x', 'Momoyu'], options);
    result.running = true;
  } catch (error) {
    if (error.code === 1) result.running = false;
  }
} else if (process.platform === 'win32') {
  result.platform = 'windows';
  const local = env.LOCALAPPDATA;
  const scoop = win32.join(env.SCOOP || win32.join(homedir(), 'scoop'), 'apps/momoyu/current/Momoyu.exe');
  const file = [local, local && win32.join(local, 'Programs'), env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432]
    .filter(Boolean).map(dir => win32.join(dir, 'Momoyu/Momoyu.exe')).concat(scoop).find(existsSync);
  if (file) {
    result.installed = true;
    result.channel = file === scoop ? 'scoop' : 'exe';
  }
  const powershell = win32.join(env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
  try {
    const { stdout } = await run(powershell, ['-NoProfile', '-NonInteractive', '-Command', `
      $ErrorActionPreference = 'Stop'
      $session = (Get-Process -Id $PID).SessionId
      $cat = Get-Process -Name Momoyu -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $session }
      $store = Get-AppxPackage -Name MomoyuStudio.Momoyu | Where-Object { $_.Publisher -eq 'CN=F76A9352-6B7E-4FB7-A407-94A942DDBCDC' }
      $v = if ($store) { $store.Version.ToString() } elseif ($env:MOMOYU_CHECK_EXE) {
        (Get-Item -LiteralPath $env:MOMOYU_CHECK_EXE).VersionInfo.ProductVersion
      }
      @{ store = [bool]$store; running = [bool]$cat; version = $v } | ConvertTo-Json -Compress`],
    { ...options, env: { ...env, MOMOYU_CHECK_EXE: file || '' } });
    const state = JSON.parse(stdout);
    result.installed = Boolean(file) || state.store === true;
    if (state.store) result.channel = 'msstore';
    result.version = version(state.version);
    if (typeof state.running === 'boolean') result.running = state.running;
  } catch { /* Preserve fixed-path detection if AppX isn't accessible. */ }
}
console.log(JSON.stringify(result));
