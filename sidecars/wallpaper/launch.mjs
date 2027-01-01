import {spawn,execFileSync} from 'node:child_process';
import {existsSync,realpathSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {discover} from './main.mjs';

function findUp(startDir, targetName, exists, maxDepth=5) {
  let dir = startDir;
  for (let i = 0; i <= maxDepth && dir; i++) {
    const candidate = join(dir, targetName);
    if (exists(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function locateFromPath(platform, exists) {
  const cmd = platform === 'win32' ? 'where.exe' : 'which';
  const names = platform === 'win32' ? ['Antigravity.exe', 'agy'] : ['antigravity', 'agy'];
  for (const name of names) {
    try {
      const out = execFileSync(cmd, [name], {windowsHide:true, encoding:'utf8', timeout:3000, stdio:['ignore','pipe','ignore']});
      for (const line of out.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)) {
        let resolved = line;
        try { resolved = realpathSync(line); } catch { /* keep raw path */ }
        if (platform === 'win32') {
          if (/antigravity\.exe$/i.test(resolved) && exists(resolved)) return resolved;
          const hit = findUp(dirname(resolved), 'Antigravity.exe', exists, 5);
          if (hit) return hit;
        } else if (platform === 'darwin') {
          if (resolved.endsWith('/Contents/MacOS/Antigravity') && exists(resolved)) return resolved;
          const match = resolved.match(/^(.*?\.app)\//i);
          if (match) {
            const macBin = join(match[1], 'Contents', 'MacOS', 'Antigravity');
            if (exists(macBin)) return macBin;
          }
        } else {
          if (/antigravity$/i.test(resolved) && exists(resolved)) return resolved;
          const hit = findUp(dirname(resolved), 'antigravity', exists, 4);
          if (hit) return hit;
        }
      }
    } catch { /* not in PATH */ }
  }
  return null;
}

function locateFromWindowsRegistry(exists) {
  const queries = [
    ['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\Antigravity.exe', '/ve'],
    ['HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\Antigravity.exe', '/ve']
  ];
  for (const args of queries) {
    try {
      const out = execFileSync('reg.exe', ['query', ...args], {windowsHide:true, encoding:'utf8', timeout:3000, stdio:['ignore','pipe','ignore']});
      const m = out.match(/REG_(?:EXPAND_)?SZ\s+(.+)/i);
      if (m) {
        const candidate = m[1].trim().replace(/^"|"$/g, '');
        if (candidate && exists(candidate)) return candidate;
      }
    } catch { /* key not found */ }
  }
  return null;
}

export function executable(env=process.env, exists=existsSync, platform=process.platform, home=homedir(), useSystemProbe=exists===existsSync) {
  if (env.ANTIGRAVITY_EXE) {
    const custom = resolve(env.ANTIGRAVITY_EXE);
    if (exists(custom)) return custom;
    throw Error('环境变量 ANTIGRAVITY_EXE 指向的路径不存在: ' + custom);
  }
  const locations = platform === 'win32' ? [
    env.LOCALAPPDATA && join(env.LOCALAPPDATA,'Programs','antigravity','Antigravity.exe'),
    env.LOCALAPPDATA && join(env.LOCALAPPDATA,'Programs','Google','Antigravity','Antigravity.exe'),
    env.ProgramFiles && join(env.ProgramFiles,'Antigravity','Antigravity.exe'),
    env.ProgramFiles && join(env.ProgramFiles,'Google','Antigravity','Antigravity.exe'),
    env['ProgramFiles(x86)'] && join(env['ProgramFiles(x86)'],'Antigravity','Antigravity.exe'),
    env['ProgramFiles(x86)'] && join(env['ProgramFiles(x86)'],'Google','Antigravity','Antigravity.exe')
  ] : platform === 'darwin' ? [
    '/Applications/Antigravity.app/Contents/MacOS/Antigravity',
    join(home, 'Applications', 'Antigravity.app', 'Contents', 'MacOS', 'Antigravity')
  ] : [
    '/usr/bin/antigravity',
    '/usr/local/bin/antigravity',
    '/opt/Antigravity/antigravity',
    '/opt/google/antigravity/antigravity',
    '/usr/share/antigravity/antigravity',
    join(home, '.local', 'bin', 'antigravity'),
    '/snap/bin/antigravity'
  ];

  const exe = locations.find(p => p && exists(p))
    || (useSystemProbe && locateFromPath(platform, exists))
    || (useSystemProbe && platform === 'win32' && locateFromWindowsRegistry(exists));
  if (!exe) {
    throw Error('找不到 Antigravity 可执行文件。请确认已安装桌面版，或通过环境变量 ANTIGRAVITY_EXE 指定路径。');
  }
  return exe;
}

export function running(platform=process.platform) {
  if (platform === 'win32') {
    try {
      const out = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq Antigravity.exe', '/FO', 'CSV', '/NH'],
        {windowsHide:true, encoding:'utf8', timeout:5000, stdio:['ignore','pipe','ignore']});
      return /"Antigravity\.exe"/i.test(out);
    } catch {
      const ps = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      return execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command',
        'if(Get-Process -Name Antigravity -ErrorAction SilentlyContinue){"yes"}else{"no"}'],
        {windowsHide:true, encoding:'utf8', timeout:10000}).trim() === 'yes';
    }
  }
  try {
    const pattern = platform === 'darwin' ? '/Contents/MacOS/Antigravity' : '(^|/)antigravity(\\s|$)';
    const out = execFileSync('pgrep', ['-f', pattern], {encoding:'utf8', timeout:5000, stdio:['ignore','pipe','ignore']});
    return out.split(/\r?\n/).map(s=>Number(s.trim())).some(pid => pid && pid !== process.pid);
  } catch {
    return false;
  }
}

export async function ready() {
  try { await discover(); return true; } catch { return false; }
}

export function start(exe, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, {detached:true, stdio:'ignore', windowsHide:false});
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

export async function launch({
  exe=executable(),
  extraArgs=[],
  probe=ready,
  isRunning=running,
  open=start,
  sleep=delay
}={}) {
  if (await probe()) {
    await open(exe, extraArgs);
    return 'reuse';
  }
  if (isRunning()) {
    for (let i = 0; i < 3; i++) {
      await sleep(800);
      if (await probe()) {
        await open(exe, extraArgs);
        return 'reuse';
      }
    }
    throw Error('AGY 已在运行但没有可用的本机接口。请保存工作并从托盘完全退出 AGY，再打开 AntigravityWallpaper。');
  }
  await open(exe, ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', ...extraArgs]);
  for (let i = 0; i < 30; i++) {
    await sleep(700);
    if (await probe()) return 'started';
  }
  throw Error('AGY 已启动，但未检测到本机接口。请检查 AGY 版本和启动状态。');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await launch({extraArgs: process.argv.slice(2)});
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
    if (process.stdin.isTTY) {
      console.error('按 Enter 关闭。');
      process.stdin.once('data', () => process.stdin.pause());
    }
  }
}
