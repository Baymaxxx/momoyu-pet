import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { posix, win32 } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const windowsProbe = `
$ErrorActionPreference = 'Stop'
$session = (Get-Process -Id $PID).SessionId
$cat = Get-Process -Name Momoyu -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $session }
$package = Get-AppxPackage -Name MomoyuStudio.Momoyu |
  Where-Object { $_.Publisher -eq 'CN=F76A9352-6B7E-4FB7-A407-94A942DDBCDC' } |
  Select-Object -First 1
@{ family = $package.PackageFamilyName; running = [bool]$cat } | ConvertTo-Json -Compress`;

export async function detectDesktop({
  platform = process.platform, home = homedir(), env = process.env, exists = existsSync, run = exec,
} = {}) {
  const options = { timeout: 5000, windowsHide: true, maxBuffer: 8192 };
  const profile = env.MOMOYU_PROFILE_DIR?.trim();
  let running = null; // Unknown if the OS denies process enumeration.
  if (platform === 'darwin') {
    const bundle = ['/Applications/Momoyu.app', posix.join(home, 'Applications/Momoyu.app')]
      .find(path => exists(posix.join(path, 'Contents/MacOS/Momoyu')));
    try {
      await run('/usr/bin/pgrep', ['-U', String(userInfo().uid), '-x', 'Momoyu'], options);
      running = true;
    } catch (error) {
      if (error.code === 1) running = false;
    }
    return {
      platform: 'macos', running,
      profile: profile || posix.join(home, 'Library/Application Support/momoyu-pet'),
      target: bundle && { file: '/usr/bin/open', args: [bundle] },
    };
  }
  if (platform === 'win32') {
    const system = env.SystemRoot || 'C:\\Windows';
    const local = env.LOCALAPPDATA;
    const exe = [
      local, local && win32.join(local, 'Programs'), env.ProgramFiles, env['ProgramFiles(x86)'],
      env.ProgramW6432,
    ].filter(Boolean).map(dir => win32.join(dir, 'Momoyu', 'Momoyu.exe'));
    exe.push(win32.join(env.SCOOP || win32.join(home, 'scoop'), 'apps', 'momoyu', 'current', 'Momoyu.exe'));
    const file = exe.find(exists);
    let target = file && { file, args: [] };
    try {
      const { stdout } = await run(win32.join(system, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
        ['-NoProfile', '-NonInteractive', '-Command', windowsProbe], options);
      const info = JSON.parse(stdout);
      if (typeof info.running === 'boolean') running = info.running;
      if (/^MomoyuStudio\.Momoyu_[a-z0-9]{13}$/i.test(info.family)) {
        // Application Id in src-tauri/msix/AppxManifest.template.xml.
        target = { file: win32.join(system, 'explorer.exe'), args: ['shell:AppsFolder\\' + info.family + '!MomoyuApp'] };
      }
    } catch { /* Fixed-path installs still work when AppX discovery is restricted. */ }
    return {
      platform: 'windows', running, target,
      profile: profile || (env.APPDATA && win32.join(env.APPDATA, 'momoyu-pet')),
    };
  }
  return { platform, running };
}

export function openDesktop({ file, args }) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}
