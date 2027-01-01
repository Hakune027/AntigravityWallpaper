import {execFileSync} from 'node:child_process';
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,renameSync,rmSync,copyFileSync,writeFileSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const DEFAULT_REPO = 'Hakune027/AntigravityWallpaper';
export const PLUGIN_ID = 'antigravity-wallpaper';
export const PLUGIN_FILES = [
  'logo.svg',
  'plugin.json',
  'sidecars/wallpaper/sidecar.json',
  'sidecars/wallpaper/view.mjs',
  'sidecars/wallpaper/main.mjs',
  'sidecars/wallpaper/launch.mjs',
  'sidecars/wallpaper/updater.mjs'
];

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'api.github.com',
  'github.com',
  'codeload.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com'
]);
const MAX_ARCHIVE_BYTES = 10 * 1024 * 1024;

export function getPluginRoot() {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
}

export function getCurrentVersion(pluginRoot = getPluginRoot()) {
  try {
    const pkg = JSON.parse(readFileSync(join(pluginRoot, 'plugin.json'), 'utf8'));
    if (typeof pkg.version === 'string' && pkg.version.trim()) return pkg.version.trim();
  } catch { /* fallback */ }
  return '0.0.0';
}

export function getRepo(env = process.env) {
  const repo = (env.ANTIGRAVITY_WALLPAPER_REPO || DEFAULT_REPO).trim();
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    throw Error('无效的 GitHub 仓库格式: ' + repo);
  }
  return repo;
}

export function parseVersion(raw) {
  const cleaned = String(raw || '').trim().replace(/^v/i, '');
  const m = cleaned.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2] || 0),
    patch: Number(m[3] || 0),
    prerelease: m[4] || ''
  };
}

export function compareVersion(a, b) {
  const pa = parseVersion(a), pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (const k of ['major', 'minor', 'patch']) {
    if (pa[k] !== pb[k]) return pa[k] > pb[k] ? 1 : -1;
  }
  if (pa.prerelease === pb.prerelease) return 0;
  if (!pa.prerelease) return 1;
  if (!pb.prerelease) return -1;
  return pa.prerelease > pb.prerelease ? 1 : -1;
}

export function isTrustedDownloadUrl(rawUrl) {
  const u = URL.parse(rawUrl);
  if (!u || u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  return ALLOWED_DOWNLOAD_HOSTS.has(u.hostname);
}

export function selectReleaseAsset(release) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const preferred = assets.find(a =>
    typeof a?.name === 'string' &&
    /^antigravity-wallpaper.*\.zip$/i.test(a.name) &&
    isTrustedDownloadUrl(a.browser_download_url)
  );
  if (preferred) return preferred.browser_download_url;
  const anyZip = assets.find(a =>
    typeof a?.name === 'string' &&
    /\.zip$/i.test(a.name) &&
    isTrustedDownloadUrl(a.browser_download_url)
  );
  if (anyZip) return anyZip.browser_download_url;
  if (isTrustedDownloadUrl(release?.zipball_url)) return release.zipball_url;
  return null;
}

function githubHeaders(currentVersion, env = process.env) {
  const headers = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': `AntigravityWallpaper/${currentVersion}`
  };
  if (env.GITHUB_TOKEN) headers['Authorization'] = `Bearer ${env.GITHUB_TOKEN}`;
  return headers;
}

export async function checkForUpdate({
  repo = getRepo(),
  currentVersion = getCurrentVersion(),
  fetchImpl = fetch,
  env = process.env,
  timeoutMs = 10000
} = {}) {
  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`;
  const res = await fetchImpl(apiUrl, {
    headers: githubHeaders(currentVersion, env),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (res.status === 404) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      tagName: '',
      url: `https://github.com/${repo}/releases`,
      notes: '',
      downloadUrl: null,
      publishedAt: ''
    };
  }
  if (!res.ok) throw Error(`检查更新失败 (HTTP ${res.status})`);
  const release = await res.json();
  const tagName = String(release?.tag_name || '').trim();
  const latestVersion = tagName.replace(/^v/i, '');
  if (!parseVersion(latestVersion)) throw Error('Release 版本号格式无效: ' + tagName);
  const hasUpdate = compareVersion(latestVersion, currentVersion) > 0;
  return {
    currentVersion,
    latestVersion,
    hasUpdate,
    tagName,
    url: typeof release?.html_url === 'string' ? release.html_url : `https://github.com/${repo}/releases`,
    notes: typeof release?.body === 'string' ? release.body : '',
    downloadUrl: selectReleaseAsset(release),
    publishedAt: typeof release?.published_at === 'string' ? release.published_at : ''
  };
}

async function downloadArchive(url, destFile, {currentVersion, fetchImpl = fetch, env = process.env, timeoutMs = 30000}) {
  let currentUrl = url;
  for (let hops = 0; hops < 5; hops++) {
    if (!isTrustedDownloadUrl(currentUrl)) throw Error('不受信任的下载地址');
    const isApi = new URL(currentUrl).hostname === 'api.github.com';
    const headers = isApi ? githubHeaders(currentVersion, env) : {'User-Agent': `AntigravityWallpaper/${currentVersion}`};
    const res = await fetchImpl(currentUrl, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw Error('下载重定向无效');
      currentUrl = new URL(loc, currentUrl).href;
      continue;
    }
    if (!res.ok) throw Error(`下载更新包失败 (HTTP ${res.status})`);
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_ARCHIVE_BYTES) throw Error('更新包体积超过安全限制');
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_ARCHIVE_BYTES) throw Error('更新包内容异常');
    writeFileSync(destFile, buf);
    return;
  }
  throw Error('下载重定向次数过多');
}

function extractZip(zipFile, destDir, platform = process.platform) {
  mkdirSync(destDir, {recursive: true});
  if (platform === 'win32') {
    try {
      execFileSync('tar.exe', ['-xf', zipFile, '-C', destDir], {windowsHide: true, timeout: 30000, stdio: 'ignore'});
      return;
    } catch {
      const ps = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command',
        `Expand-Archive -LiteralPath $env:AGW_ZIP -DestinationPath $env:AGW_DEST -Force`],
        {windowsHide: true, timeout: 30000, stdio: 'ignore', env: {...process.env, AGW_ZIP: zipFile, AGW_DEST: destDir}});
      return;
    }
  }
  try {
    execFileSync('unzip', ['-q', '-o', zipFile, '-d', destDir], {timeout: 30000, stdio: 'ignore'});
  } catch {
    execFileSync('tar', ['-xf', zipFile, '-C', destDir], {timeout: 30000, stdio: 'ignore'});
  }
}

export function findExtractedPluginDir(extractDir) {
  const direct = join(extractDir, 'plugin.json');
  if (existsSync(direct)) return extractDir;
  for (const entry of readdirSync(extractDir, {withFileTypes: true})) {
    if (entry.isDirectory()) {
      const nested = join(extractDir, entry.name);
      if (existsSync(join(nested, 'plugin.json'))) return nested;
    }
  }
  throw Error('更新包中未找到 plugin.json');
}

function collectSafePluginFiles(srcDir) {
  const manifest = JSON.parse(readFileSync(join(srcDir, 'plugin.json'), 'utf8'));
  if (manifest?.name !== PLUGIN_ID) throw Error('更新包插件标识不匹配');
  const collected = [];
  const addIfPresent = relPath => {
    const full = resolve(srcDir, relPath);
    if (relative(srcDir, full).startsWith('..')) throw Error('非法文件路径: ' + relPath);
    const info = lstatSync(full, {throwIfNoEntry: false});
    if (!info) return;
    if (!info.isFile() || info.isSymbolicLink()) throw Error('跳过异常文件: ' + relPath);
    collected.push(relPath);
  };
  for (const base of ['plugin.json', 'logo.svg']) addIfPresent(base);
  const sidecarDir = join(srcDir, 'sidecars', 'wallpaper');
  if (!existsSync(sidecarDir)) throw Error('更新包缺少 sidecars/wallpaper');
  for (const entry of readdirSync(sidecarDir, {withFileTypes: true})) {
    if (entry.isFile() && /\.(?:mjs|json)$/i.test(entry.name)) {
      addIfPresent(join('sidecars', 'wallpaper', entry.name));
    }
  }
  for (const req of ['plugin.json', 'sidecars/wallpaper/sidecar.json', 'sidecars/wallpaper/main.mjs', 'sidecars/wallpaper/view.mjs']) {
    if (!collected.some(f => f.replace(/\\/g, '/') === req)) {
      throw Error('更新包缺少核心文件: ' + req);
    }
  }
  return {manifest, files: collected};
}

function validateWithAgy(stageDir) {
  const candidates = process.platform === 'win32' ? ['agy.exe', 'agy.cmd', 'agy'] : ['agy'];
  for (const bin of candidates) {
    try {
      const isCmd = process.platform === 'win32' && bin.endsWith('.cmd');
      if (isCmd) {
        execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', bin, 'plugin', 'validate', stageDir, '--strict'],
          {windowsHide: true, timeout: 20000, stdio: 'pipe'});
      } else {
        execFileSync(bin, ['plugin', 'validate', stageDir, '--strict'],
          {windowsHide: true, timeout: 20000, stdio: 'pipe'});
      }
      return true;
    } catch (e) {
      if (e?.code === 'ENOENT') continue;
      if (e?.status && bin === 'agy.cmd') continue;
      throw Error('更新包未能通过 agy 插件校验');
    }
  }
  return false;
}

export function defaultInstalledDir(home = homedir()) {
  return join(home, '.gemini', 'config', 'plugins', PLUGIN_ID);
}

export async function applyUpdate(release, {
  targetDir = defaultInstalledDir(),
  currentVersion = getCurrentVersion(),
  fetchImpl = fetch,
  env = process.env,
  validate = true
} = {}) {
  if (!release?.downloadUrl) throw Error('当前 Release 没有可用的下载包');
  if (!existsSync(targetDir)) throw Error('插件安装目录不存在: ' + targetDir);
  const existingManifest = JSON.parse(readFileSync(join(targetDir, 'plugin.json'), 'utf8'));
  if (existingManifest?.name !== PLUGIN_ID) throw Error('安装目录已被其他插件占用');

  const workDir = mkdtempSync(join(tmpdir(), 'AntigravityWallpaper-update-'));
  try {
    const zipPath = join(workDir, 'release.zip');
    const extractDir = join(workDir, 'extracted');
    const stageDir = join(workDir, 'stage');
    await downloadArchive(release.downloadUrl, zipPath, {currentVersion, fetchImpl, env});
    extractZip(zipPath, extractDir);
    const srcDir = findExtractedPluginDir(extractDir);
    const {manifest, files} = collectSafePluginFiles(srcDir);

    for (const rel of files) {
      const dst = join(stageDir, rel);
      mkdirSync(dirname(dst), {recursive: true});
      if (rel.replace(/\\/g, '/') === 'plugin.json' && release.latestVersion && parseVersion(release.latestVersion) &&
          compareVersion(release.latestVersion, manifest.version || '0.0.0') > 0) {
        manifest.version = release.latestVersion;
        writeFileSync(dst, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
      } else {
        copyFileSync(join(srcDir, rel), dst);
      }
    }
    if (validate) validateWithAgy(stageDir);

    for (const rel of files) {
      const dst = join(targetDir, rel);
      mkdirSync(dirname(dst), {recursive: true});
      const tmp = dst + '.' + process.pid + '.tmp';
      copyFileSync(join(stageDir, rel), tmp);
      renameSync(tmp, dst);
    }
    return {
      version: String(manifest.version || release.latestVersion),
      files: files.map(f => f.replace(/\\/g, '/'))
    };
  } finally {
    rmSync(workDir, {recursive: true, force: true});
  }
}
