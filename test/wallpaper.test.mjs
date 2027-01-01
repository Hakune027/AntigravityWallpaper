import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {validate, eligible, portFiles} from '../sidecars/wallpaper/main.mjs';
import {executable, launch} from '../sidecars/wallpaper/launch.mjs';
import {mount} from '../sidecars/wallpaper/view.mjs';
import {
  applyUpdate,
  checkForUpdate,
  compareVersion,
  findExtractedPluginDir,
  isTrustedDownloadUrl,
  selectReleaseAsset
} from '../sidecars/wallpaper/updater.mjs';
import {checkNodeVersion} from '../setup.mjs';

function makeMinimalWebpDataUrl() {
  // Minimal valid RIFF....WEBP container (12 bytes total: chunkSize = 4)
  const buf = Buffer.alloc(12);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(4, 4);
  buf.write('WEBP', 8, 'ascii');
  return 'data:image/webp;base64,' + buf.toString('base64');
}

test('validate accepts defaults, extended opacity, composer settings, 9-point positions, and valid WebP', () => {
  const webp = makeMinimalWebpDataUrl();
  const valid = validate({
    enabled: true,
    image: webp,
    opacity: 100,
    blur: 32,
    composerOpacity: 35,
    composerBlur: 24,
    fit: 'contain',
    position: 'top right',
    extraIgnored: 'should be stripped'
  });
  assert.deepEqual(valid, {
    enabled: true,
    image: webp,
    opacity: 100,
    blur: 32,
    composerOpacity: 35,
    composerBlur: 24,
    autoUpdate: true,
    fit: 'contain',
    position: 'top right'
  });

  // Legacy payloads without composerOpacity/composerBlur/autoUpdate get defaults automatically
  const legacy = validate({
    enabled: true,
    image: '',
    opacity: 20,
    blur: 4,
    fit: 'cover',
    position: 'center'
  });
  assert.equal(legacy.composerOpacity, 48);
  assert.equal(legacy.composerBlur, 16);
  assert.equal(legacy.autoUpdate, true);
});

test('validate rejects invalid ranges, positions, and malformed WebP', () => {
  assert.throws(() => validate({enabled:true, image:'', opacity:101, blur:0, fit:'cover', position:'center'}));
  assert.throws(() => validate({enabled:true, image:'', opacity:16, blur:33, fit:'cover', position:'center'}));
  assert.throws(() => validate({enabled:true, image:'', opacity:16, blur:0, composerOpacity:101, composerBlur:16, fit:'cover', position:'center'}));
  assert.throws(() => validate({enabled:true, image:'', opacity:16, blur:0, composerOpacity:48, composerBlur:41, fit:'cover', position:'center'}));
  assert.throws(() => validate({enabled:true, image:'', opacity:16, blur:0, autoUpdate:'yes', fit:'cover', position:'center'}));
  assert.throws(() => validate({enabled:true, image:'', opacity:16, blur:0, fit:'cover', position:'diagonal'}));
  assert.throws(() => validate({enabled:true, image:'data:image/png;base64,AAAA', opacity:16, blur:0, fit:'cover', position:'center'}));
  assert.throws(() => validate({enabled:true, image:'data:image/webp;base64,AAAA', opacity:16, blur:0, fit:'cover', position:'center'}));
});

test('eligible matches loopback AGY pages across hosts, protocols, titles, and routes', () => {
  const base = {
    type: 'page',
    id: 'ABC123-def',
    title: 'My Task - Antigravity',
    url: 'http://127.0.0.1:41234/c/123',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/ABC123-def'
  };
  assert.equal(eligible(base, '9222', 'ws://127.0.0.1:9222'), true);

  // localhost + https + settings route without Antigravity in title
  assert.equal(eligible({
    ...base,
    title: 'Settings',
    url: 'https://localhost:8443/settings',
    webSocketDebuggerUrl: 'ws://localhost:9222/devtools/page/ABC123-def'
  }, '9222', 'ws://localhost:9222'), true);

  // IPv6 loopback + root path
  assert.equal(eligible({
    ...base,
    title: 'Home',
    url: 'http://[::1]:3000/',
    webSocketDebuggerUrl: 'ws://[::1]:9222/devtools/page/ABC123-def'
  }, '9222', 'ws://[::1]:9222'), true);

  // Reject non-loopback origin
  assert.equal(eligible({
    ...base,
    url: 'https://example.com/c/123'
  }, '9222', 'ws://127.0.0.1:9222'), false);

  // Reject mismatched wsOrigin
  assert.equal(eligible({
    ...base,
    webSocketDebuggerUrl: 'ws://127.0.0.1:9999/devtools/page/ABC123-def'
  }, '9222', 'ws://127.0.0.1:9222'), false);

  // Reject non-page target
  assert.equal(eligible({...base, type: 'service_worker'}, '9222', 'ws://127.0.0.1:9222'), false);
});

test('portFiles returns platform-specific and override candidates', () => {
  const win = portFiles('win32', {
    ANTIGRAVITY_DEVTOOLS_PORT_FILE: 'D:\\custom\\DevToolsActivePort',
    ANTIGRAVITY_USER_DATA_DIR: 'D:\\profile',
    APPDATA: 'C:\\Users\\Test\\AppData\\Roaming',
    LOCALAPPDATA: 'C:\\Users\\Test\\AppData\\Local'
  }, 'C:\\Users\\Test');
  assert.equal(win[0], 'D:\\custom\\DevToolsActivePort');
  assert.ok(win.some(p => p.includes('profile')));
  assert.ok(win.some(p => p.includes('Roaming')));
  assert.ok(win.some(p => p.includes('Local')));

  const mac = portFiles('darwin', {}, '/Users/test');
  assert.ok(mac.some(p => p.includes('Library') && p.includes('Application Support')));

  const linux = portFiles('linux', {XDG_CONFIG_HOME: '/tmp/xdg'}, '/home/test');
  assert.ok(linux.some(p => p.includes('xdg')));
  assert.ok(linux.some(p => p.includes('.config')));
});

test('executable resolves custom override and platform paths', () => {
  const custom = executable(
    {ANTIGRAVITY_EXE: 'D:\\Apps\\Antigravity.exe'},
    p => p.endsWith('Antigravity.exe'),
    'win32',
    'C:\\Users\\Test',
    false
  );
  assert.ok(custom.endsWith('Antigravity.exe'));

  const mac = executable(
    {},
    p => p === '/Applications/Antigravity.app/Contents/MacOS/Antigravity',
    'darwin',
    '/Users/test',
    false
  );
  assert.equal(mac, '/Applications/Antigravity.app/Contents/MacOS/Antigravity');

  const linux = executable(
    {},
    p => p === '/opt/Antigravity/antigravity',
    'linux',
    '/home/test',
    false
  );
  assert.equal(linux, '/opt/Antigravity/antigravity');

  assert.throws(() => executable({}, () => false, 'linux', '/home/test', false));
});

test('launch reuses running debugged instance and forwards extraArgs on cold start', async () => {
  const calls = [];
  const resReuse = await launch({
    exe: '/mock/antigravity',
    extraArgs: ['/my/workspace'],
    probe: async () => true,
    isRunning: () => false,
    open: async (exe, args) => calls.push({exe, args}),
    sleep: async () => {}
  });
  assert.equal(resReuse, 'reuse');
  assert.deepEqual(calls[0], {exe: '/mock/antigravity', args: ['/my/workspace']});

  let checks = 0;
  calls.length = 0;
  const resStart = await launch({
    exe: '/mock/antigravity',
    extraArgs: ['/my/workspace'],
    probe: async () => ++checks >= 2,
    isRunning: () => false,
    open: async (exe, args) => calls.push({exe, args}),
    sleep: async () => {}
  });
  assert.equal(resStart, 'started');
  assert.deepEqual(calls[0], {
    exe: '/mock/antigravity',
    args: ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '/my/workspace']
  });
});

test('mount serializes cleanly as a self-contained function', () => {
  const src = '(' + mount.toString() + ')';
  assert.doesNotThrow(() => new Function('return ' + src));
  assert.ok(src.includes('data-agw-code-card'));
  assert.ok(src.includes('data-agw-code-clear'));
  assert.ok(src.includes('allCornersRounded'));
  assert.ok(src.includes(':not([class*="rounded-none"])'));
  assert.ok(src.includes('--agw-composer-opacity-light'));
  assert.ok(src.includes('--agw-sidebar-width'));
  assert.ok(src.includes('isWindowTitle'));
  assert.ok(src.includes('data-agw-wallpaper-popup'));
  assert.ok(src.includes('data-agw-popup-clear'));
});

test('checkNodeVersion enforces >= 22.13', () => {
  assert.doesNotThrow(() => checkNodeVersion('22.13.0'));
  assert.doesNotThrow(() => checkNodeVersion('24.16.0'));
  assert.throws(() => checkNodeVersion('22.12.9'));
  assert.throws(() => checkNodeVersion('20.18.0'));
});

test('compareVersion compares semantic versions with optional v prefix and prereleases', () => {
  assert.equal(compareVersion('v1.5.0', '1.4.0'), 1);
  assert.equal(compareVersion('1.10.0', '1.9.9'), 1);
  assert.equal(compareVersion('1.4.0', 'v1.4.0'), 0);
  assert.equal(compareVersion('1.4.0', '1.4.0-beta.1'), 1);
  assert.equal(compareVersion('1.4.0-beta.1', '1.4.0'), -1);
});

test('isTrustedDownloadUrl and selectReleaseAsset enforce GitHub HTTPS hosts', () => {
  assert.equal(isTrustedDownloadUrl('https://github.com/Hakune027/AntigravityWallpaper/releases/download/v1.5.0/antigravity-wallpaper-v1.5.0.zip'), true);
  assert.equal(isTrustedDownloadUrl('https://api.github.com/repos/Hakune027/AntigravityWallpaper/zipball/v1.5.0'), true);
  assert.equal(isTrustedDownloadUrl('http://github.com/foo/bar.zip'), false);
  assert.equal(isTrustedDownloadUrl('https://evil.example/antigravity-wallpaper.zip'), false);

  const preferred = selectReleaseAsset({
    assets: [
      {name: 'checksums.txt', browser_download_url: 'https://github.com/a/b/checksums.txt'},
      {name: 'antigravity-wallpaper-v1.5.0.zip', browser_download_url: 'https://github.com/a/b/antigravity-wallpaper-v1.5.0.zip'}
    ],
    zipball_url: 'https://api.github.com/repos/a/b/zipball/v1.5.0'
  });
  assert.equal(preferred, 'https://github.com/a/b/antigravity-wallpaper-v1.5.0.zip');

  const fallback = selectReleaseAsset({
    assets: [],
    zipball_url: 'https://api.github.com/repos/a/b/zipball/v1.5.0'
  });
  assert.equal(fallback, 'https://api.github.com/repos/a/b/zipball/v1.5.0');
});

test('checkForUpdate parses GitHub latest release and handles 404 gracefully', async () => {
  const newer = await checkForUpdate({
    repo: 'Hakune027/AntigravityWallpaper',
    currentVersion: '1.4.0',
    fetchImpl: async () => new Response(JSON.stringify({
      tag_name: 'v1.5.0',
      html_url: 'https://github.com/Hakune027/AntigravityWallpaper/releases/tag/v1.5.0',
      zipball_url: 'https://api.github.com/repos/Hakune027/AntigravityWallpaper/zipball/v1.5.0',
      assets: [],
      body: 'Release notes'
    }), {status: 200, headers: {'content-type': 'application/json'}})
  });
  assert.equal(newer.hasUpdate, true);
  assert.equal(newer.latestVersion, '1.5.0');
  assert.equal(newer.downloadUrl, 'https://api.github.com/repos/Hakune027/AntigravityWallpaper/zipball/v1.5.0');

  const none = await checkForUpdate({
    repo: 'Hakune027/AntigravityWallpaper',
    currentVersion: '1.4.0',
    fetchImpl: async () => new Response('Not Found', {status: 404})
  });
  assert.equal(none.hasUpdate, false);
  assert.equal(none.latestVersion, '1.4.0');
});

test('applyUpdate extracts a GitHub release archive and replaces plugin files atomically', async () => {
  const work = mkdtempSync(join(tmpdir(), 'agw-test-'));
  try {
    const srcRoot = join(work, 'src', 'Hakune027-AntigravityWallpaper-abc123');
    const targetDir = join(work, 'installed');
    mkdirSync(join(srcRoot, 'sidecars', 'wallpaper'), {recursive: true});
    mkdirSync(join(targetDir, 'sidecars', 'wallpaper'), {recursive: true});

    // Existing installed version
    writeFileSync(join(targetDir, 'plugin.json'), JSON.stringify({name: 'antigravity-wallpaper', version: '1.4.0'}));
    writeFileSync(join(targetDir, 'sidecars', 'wallpaper', 'main.mjs'), '// old');

    // New release payload (even if plugin.json inside zip wasn't bumped, release.latestVersion syncs it)
    writeFileSync(join(srcRoot, 'plugin.json'), JSON.stringify({name: 'antigravity-wallpaper', version: '1.4.0'}));
    writeFileSync(join(srcRoot, 'logo.svg'), '<svg/>');
    writeFileSync(join(srcRoot, 'sidecars', 'wallpaper', 'sidecar.json'), '{}');
    writeFileSync(join(srcRoot, 'sidecars', 'wallpaper', 'main.mjs'), '// new v1.5.0');
    writeFileSync(join(srcRoot, 'sidecars', 'wallpaper', 'view.mjs'), '// view v1.5.0');
    writeFileSync(join(srcRoot, 'sidecars', 'wallpaper', 'updater.mjs'), '// updater v1.5.0');

    // Create zip archive using built-in OS tool
    const zipPath = join(work, 'release.zip');
    if (process.platform === 'win32') {
      execFileSync('tar.exe', ['-a', '-cf', zipPath, '-C', join(work, 'src'), 'Hakune027-AntigravityWallpaper-abc123'], {windowsHide: true});
    } else {
      execFileSync('zip', ['-rq', zipPath, 'Hakune027-AntigravityWallpaper-abc123'], {cwd: join(work, 'src')});
    }
    const zipBuf = readFileSync(zipPath);

    assert.equal(findExtractedPluginDir(join(work, 'src')), srcRoot);

    const res = await applyUpdate(
      {
        hasUpdate: true,
        latestVersion: '1.5.0',
        downloadUrl: 'https://github.com/Hakune027/AntigravityWallpaper/releases/download/v1.5.0/antigravity-wallpaper-v1.5.0.zip'
      },
      {
        targetDir,
        currentVersion: '1.4.0',
        validate: false,
        fetchImpl: async () => new Response(zipBuf, {status: 200, headers: {'content-length': String(zipBuf.length)}})
      }
    );
    assert.equal(res.version, '1.5.0');
    assert.equal(JSON.parse(readFileSync(join(targetDir, 'plugin.json'), 'utf8')).version, '1.5.0');
    assert.equal(readFileSync(join(targetDir, 'sidecars', 'wallpaper', 'main.mjs'), 'utf8'), '// new v1.5.0');
  } finally {
    rmSync(work, {recursive: true, force: true});
  }
});
