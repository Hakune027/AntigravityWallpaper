import test from 'node:test';
import assert from 'node:assert/strict';
import {validate, eligible, portFiles} from '../sidecars/wallpaper/main.mjs';
import {executable, launch} from '../sidecars/wallpaper/launch.mjs';
import {mount} from '../sidecars/wallpaper/view.mjs';
import {checkNodeVersion} from '../setup.mjs';

function makeMinimalWebpDataUrl() {
  // Minimal valid RIFF....WEBP container (12 bytes total: chunkSize = 4)
  const buf = Buffer.alloc(12);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(4, 4);
  buf.write('WEBP', 8, 'ascii');
  return 'data:image/webp;base64,' + buf.toString('base64');
}

test('validate accepts defaults, extended opacity, 9-point positions, and valid WebP', () => {
  const webp = makeMinimalWebpDataUrl();
  const valid = validate({
    enabled: true,
    image: webp,
    opacity: 100,
    blur: 32,
    fit: 'contain',
    position: 'top right',
    extraIgnored: 'should be stripped'
  });
  assert.deepEqual(valid, {
    enabled: true,
    image: webp,
    opacity: 100,
    blur: 32,
    fit: 'contain',
    position: 'top right'
  });
});

test('validate rejects invalid ranges, positions, and malformed WebP', () => {
  assert.throws(() => validate({enabled:true, image:'', opacity:101, blur:0, fit:'cover', position:'center'}));
  assert.throws(() => validate({enabled:true, image:'', opacity:16, blur:33, fit:'cover', position:'center'}));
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
});

test('checkNodeVersion enforces >= 22.13', () => {
  assert.doesNotThrow(() => checkNodeVersion('22.13.0'));
  assert.doesNotThrow(() => checkNodeVersion('24.16.0'));
  assert.throws(() => checkNodeVersion('22.12.9'));
  assert.throws(() => checkNodeVersion('20.18.0'));
});
