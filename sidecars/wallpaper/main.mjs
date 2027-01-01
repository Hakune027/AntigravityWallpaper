import {readFile, writeFile, mkdir, rename, stat, unlink} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mount} from './view.mjs';
import {applyUpdate,checkForUpdate,getCurrentVersion} from './updater.mjs';

export const id = 'antigravity-wallpaper';
const data = join(homedir(), '.gemini', 'antigravity', 'plugin_data', id);
const settings = join(data, 'settings.json');
const updatedMarker = join(data, 'just-updated.json');
const maxLength = 12 * 1024 * 1024;
const world = 'agw-wallpaper-v1';
const key = 'globalThis.__antigravityWallpaper';
const positions = ['center','top','bottom','left','right','top left','top right','bottom left','bottom right'];
const loopbackHosts = new Set(['127.0.0.1','localhost','[::1]']);
const defaults = {enabled:true, image:'', opacity:16, blur:0, composerOpacity:48, composerBlur:16, autoUpdate:true, fit:'cover', position:'center'};

export function portFiles(platform=process.platform, env=process.env, home=homedir()) {
  const candidates = [];
  if (env.ANTIGRAVITY_DEVTOOLS_PORT_FILE) candidates.push(env.ANTIGRAVITY_DEVTOOLS_PORT_FILE);
  if (env.ANTIGRAVITY_USER_DATA_DIR) candidates.push(join(env.ANTIGRAVITY_USER_DATA_DIR, 'DevToolsActivePort'));
  if (platform === 'win32') {
    const appData = env.APPDATA || join(home, 'AppData', 'Roaming');
    const localAppData = env.LOCALAPPDATA || join(home, 'AppData', 'Local');
    candidates.push(
      join(appData, 'Antigravity', 'DevToolsActivePort'),
      join(localAppData, 'Antigravity', 'DevToolsActivePort')
    );
  } else if (platform === 'darwin') {
    candidates.push(join(home, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'));
  } else {
    const xdg = env.XDG_CONFIG_HOME || join(home, '.config');
    candidates.push(join(xdg, 'Antigravity', 'DevToolsActivePort'));
    if (env.XDG_CONFIG_HOME) candidates.push(join(home, '.config', 'Antigravity', 'DevToolsActivePort'));
  }
  return [...new Set(candidates.filter(Boolean))];
}

export function validate(s) {
  if (!s || typeof s !== 'object') throw Error('设置格式不正确');
  const composerOpacity = s.composerOpacity ?? defaults.composerOpacity;
  const composerBlur = s.composerBlur ?? defaults.composerBlur;
  const autoUpdate = s.autoUpdate ?? defaults.autoUpdate;
  if (typeof s.enabled !== 'boolean' ||
      typeof autoUpdate !== 'boolean' ||
      !Number.isInteger(s.opacity) || s.opacity<0 || s.opacity>100 ||
      !Number.isInteger(s.blur) || s.blur<0 || s.blur>32 ||
      !Number.isInteger(composerOpacity) || composerOpacity<0 || composerOpacity>100 ||
      !Number.isInteger(composerBlur) || composerBlur<0 || composerBlur>40 ||
      !['cover','contain','fill'].includes(s.fit) ||
      !positions.includes(s.position) ||
      typeof s.image!=='string' || s.image.length>maxLength) throw Error('设置格式不正确');
  if (s.image) {
    const prefix='data:image/webp;base64,';
    if(!s.image.startsWith(prefix) || /[^A-Za-z0-9+/=]/.test(s.image.slice(prefix.length))) throw Error('图片类型不正确');
    const buf=Buffer.from(s.image.slice(prefix.length),'base64');
    if(buf.length<12 || buf.toString('ascii',0,4)!=='RIFF'||buf.toString('ascii',8,12)!=='WEBP'||
       buf.readUInt32LE(4)+8!==buf.length) throw Error('无效图片');
  }
  const normalized = {...s, composerOpacity, composerBlur, autoUpdate};
  return Object.fromEntries(Object.keys(defaults).map(k=>[k,normalized[k]]));
}

async function load() {
  try {
    if ((await stat(settings)).size>maxLength+1024) throw Error();
    const raw = JSON.parse(await readFile(settings,'utf8'));
    return validate({...defaults, ...raw});
  } catch {
    return {...defaults};
  }
}

async function save(s) {
  await mkdir(data,{recursive:true});
  const tmp=settings+'.'+process.pid+'.tmp';
  await writeFile(tmp, JSON.stringify(s),{mode:0o600});
  await rename(tmp,settings);
}

async function consumeUpdatedMarker(currentVersion) {
  try {
    const raw = JSON.parse(await readFile(updatedMarker, 'utf8'));
    await unlink(updatedMarker).catch(() => {});
    if (raw && raw.updatedTo === currentVersion && Date.now() - Number(raw.at || 0) < 120000) {
      return raw;
    }
  } catch { /* no marker */ }
  return null;
}

async function writeUpdatedMarker(updatedFrom, updatedTo) {
  await mkdir(data, {recursive: true});
  const tmp = updatedMarker + '.' + process.pid + '.tmp';
  await writeFile(tmp, JSON.stringify({updatedFrom, updatedTo, at: Date.now()}), {mode: 0o600});
  await rename(tmp, updatedMarker);
}

function isLoopbackWs(ws, port) {
  return !!(ws && ws.protocol==='ws:' && loopbackHosts.has(ws.hostname) &&
    ws.port===String(port) && !ws.username && !ws.password && !ws.search && !ws.hash);
}

export function eligible(t, port, wsOrigin) {
  const page=URL.parse(t.url), ws=URL.parse(t.webSocketDebuggerUrl);
  if (!t || t.type!=='page' || !page || !ws) return false;
  if (!['http:','https:'].includes(page.protocol) || !loopbackHosts.has(page.hostname) || !page.port) return false;
  if (page.username || page.password) return false;
  if (wsOrigin ? ws.origin!==wsOrigin : !isLoopbackWs(ws, port)) return false;
  if (ws.username || ws.password || ws.search || ws.hash) return false;
  if (!/^[a-z0-9-]+$/i.test(t.id) || ws.pathname!=='/devtools/page/'+t.id) return false;
  const titleMatch = /Antigravity/i.test(t.title || '');
  const pathMatch = /^\/($|(c|chat|home|settings|plugins|marketplace|customizations|automations|swarm|inbox|workspace)(\/|$))/i.test(page.pathname || '/');
  return titleMatch || pathMatch;
}

async function readPortCandidates() {
  const entries = [];
  if (/^\d{1,5}$/.test(process.env.ANTIGRAVITY_DEBUG_PORT || '')) {
    entries.push({port: process.env.ANTIGRAVITY_DEBUG_PORT, browser: null, mtime: Number.MAX_SAFE_INTEGER});
  }
  const files = portFiles();
  const stats = await Promise.all(files.map(async f => {
    try { return {file: f, mtime: (await stat(f)).mtimeMs}; } catch { return null; }
  }));
  const existing = stats.filter(Boolean).sort((a, b) => b.mtime - a.mtime);
  for (const {file, mtime} of existing) {
    try {
      const [port, browser] = (await readFile(file, 'utf8')).trim().split(/\r?\n/);
      if (/^\d{1,5}$/.test(port) && /^\/devtools\/browser\/[\da-f-]+$/i.test(browser || '')) {
        entries.push({port, browser, mtime});
      }
    } catch { /* ignore unreadable candidate */ }
  }
  return entries;
}

export async function discover() {
  const candidates = await readPortCandidates();
  if (!candidates.length) throw Error('等待 AGY 调试端口');
  let lastError = Error('等待 AGY 调试端口');
  for (const {port, browser} of candidates) {
    const get = async path => {
      const r = await fetch('http://127.0.0.1:'+port+'/json/'+path, {signal:AbortSignal.timeout(2500), redirect:'error'});
      if (!r.ok) throw Error();
      return r.json();
    };
    try {
      const [v, targets] = await Promise.all([get('version'), get('list')]);
      const vWs = URL.parse(v?.webSocketDebuggerUrl);
      if (!isLoopbackWs(vWs, port)) { lastError = Error('端口已更换'); continue; }
      if (browser && vWs.pathname !== browser) { lastError = Error('端口已更换'); continue; }
      return targets.filter(t => eligible(t, port, vWs.origin));
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

export async function connect(t) {
  const ws=new WebSocket(t.webSocketDebuggerUrl);
  let seq=0, contextId;
  const requests=new Map();
  const close=()=>{
    for(const r of requests.values()) r.reject(Error('closed'));
    requests.clear();
    ws.close();
  };
  ws.onclose=close;
  ws.onmessage=({data})=>{
    const m=JSON.parse(data);
    const pending=requests.get(m.id);
    if(pending) m.error ? pending.reject(Error(m.error.message)) : pending.resolve(m.result);
  };
  async function call(method,params) {
    const n=++seq;
    let timer;
    try {
      return await new Promise((resolve,reject)=>{
        requests.set(n,{resolve,reject});
        timer=setTimeout(()=>reject(Error('timeout')),5000);
        ws.send(JSON.stringify({id:n,method,params}));
      });
    } finally {clearTimeout(timer); requests.delete(n)}
  }
  const origin=JSON.stringify(new URL(t.url).origin);
  const run=async expr=>{
    const r=await call('Runtime.evaluate',{contextId,expression:'location.origin==='+origin+'?('+expr+'):null',returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails) throw Error('视图已卸载');
    return r.result.value;
  };
  try {
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('timeout')),3500);
      ws.onopen=()=>{clearTimeout(timer);resolve()};
      ws.onerror=()=>{clearTimeout(timer);reject(Error('ws'))};
    });
    const tree=await call('Page.getFrameTree',{});
    const frame=tree.frameTree.frame;
    if(new URL(frame.url).origin!==JSON.parse(origin)) throw Error('页面已变更');
    ({executionContextId:contextId}=await call('Page.createIsolatedWorld',{frameId:frame.id,worldName:world}));
    if(!await run('!!document.querySelector("#root .agy-shell, #root .agy-sheet, #root .agy-inset-shell, #root [data-testid=\\"app-shell\\"]")')) throw Error('未找到主面板');
    return {run,close,rev:-1};
  } catch(e){close();throw e}
}

export async function service(){
  const currentVersion=getCurrentVersion();
  const justUpdated=await consumeUpdatedMarker(currentVersion);
  let state=await load(), revision=0, stopped=false, timer, clearNoticeTimer;
  let updateState=justUpdated
    ? {
        status:'updated',
        currentVersion,
        latestVersion:currentVersion,
        url:'',
        message:'已更新至 v'+currentVersion,
        noticeId:String(justUpdated.at),
        updatedFrom:String(justUpdated.updatedFrom||'')
      }
    : {status:'idle', currentVersion, latestVersion:currentVersion, url:'', message:'', noticeId:'', updatedFrom:''};
  let updateRev=0, updateBusy=false, latestRelease=null, failedAutoVersion='';
  const clients=new Map();
  const drop=k=>{clients.get(k)?.close();clients.delete(k)};
  const setUpdate=next=>{updateState={...updateState,...next,currentVersion};updateRev++};

  if(justUpdated){
    clearNoticeTimer=setTimeout(()=>{
      if(updateState.noticeId) setUpdate({status:'latest', noticeId:'', updatedFrom:'', message:'已是最新版本'});
    }, 10000);
  }

  async function pushUpdateToClients(){
    await Promise.allSettled([...clients.values()].map(async c=>{
      await c.run(key+'?.setUpdate('+JSON.stringify(updateState)+')');
      c.updateRev=updateRev;
    }));
  }

  async function runApply(release, isAuto=false){
    if(updateBusy||stopped)return;
    updateBusy=true;
    try{
      let target=release;
      if(!target?.hasUpdate){
        setUpdate({status:'checking', message:'正在检查更新…'});
        target=await checkForUpdate({currentVersion});
        if(!target.hasUpdate){
          setUpdate({status:'latest', latestVersion:target.latestVersion, url:target.url, message:'已是最新版本'});
          return;
        }
      }
      latestRelease=target;
      setUpdate({status:'updating', latestVersion:target.latestVersion, url:target.url, message:'正在更新到 v'+target.latestVersion+'…'});
      const applied=await applyUpdate(target, {currentVersion});
      await writeUpdatedMarker(currentVersion, applied.version || target.latestVersion);
      setUpdate({status:'restarting', latestVersion:applied.version || target.latestVersion, url:target.url, message:'正在热重载新版本…'});
      await pushUpdateToClients();
      setTimeout(()=>{if(!stopped)stop()}, 150);
    }catch(e){
      if(isAuto && release?.latestVersion) failedAutoVersion=release.latestVersion;
      setUpdate({status:'error', message:e?.message||'更新失败'});
    }finally{
      updateBusy=false;
    }
  }

  async function runCheck({autoApply=false, silent=false}={}){
    if(updateBusy||stopped)return;
    updateBusy=true;
    if(!silent) setUpdate({status:'checking', message:'正在检查更新…'});
    let pendingAuto=null;
    try{
      const rel=await checkForUpdate({currentVersion});
      if(rel.hasUpdate){
        latestRelease=rel;
        if(autoApply && state.autoUpdate && failedAutoVersion!==rel.latestVersion){
          pendingAuto=rel;
        }else{
          setUpdate({status:'available', latestVersion:rel.latestVersion, url:rel.url, message:'发现新版本 v'+rel.latestVersion});
        }
      }else if(!silent){
        setUpdate({status:'latest', latestVersion:rel.latestVersion, url:rel.url, message:'已是最新版本'});
      }
    }catch(e){
      if(!silent) setUpdate({status:'error', message:e?.message||'检查更新失败'});
    }finally{
      updateBusy=false;
    }
    if(pendingAuto) await runApply(pendingAuto, true);
  }

  async function sync(t) {
    const k=t.webSocketDebuggerUrl;
    try {
      let c=clients.get(k);
      if(!c){
        c=await connect(t);
        if(stopped){c.close();return}
        clients.set(k,c);
        if(!await c.run('('+mount.toString()+')('+JSON.stringify(state)+','+JSON.stringify(updateState)+')')) throw Error();
        c.rev=revision;
        c.updateRev=updateRev;
      }
      const m=await c.run(key+'?.tick()');
      if(!m) throw Error();
      if(m.action==='check-update') void runCheck({autoApply:false, silent:false});
      else if(m.action==='apply-update') void runApply(latestRelease, false);
      if(m.pending) {
        let next;
        try {
          next=validate(m.pending);
          await save(next);
        } catch {
          await c.run(key+'.ack(false)');
          return;
        }
        const autoJustEnabled=!state.autoUpdate && next.autoUpdate;
        state=next; c.rev=++revision;
        await c.run(key+'.ack(true)');
        if(autoJustEnabled) void runCheck({autoApply:true, silent:true});
      } else if(c.rev!==revision && !m.editing) {
        await c.run(key+'.restore('+JSON.stringify(state)+')');
        c.rev=revision;
      }
      if(c.updateRev!==updateRev){
        await c.run(key+'?.setUpdate('+JSON.stringify(updateState)+')');
        c.updateRev=updateRev;
      }
    } catch {drop(k)}
  }
  async function poll(){
    try{
      const targets=await discover();
      for(const k of clients.keys()) if(!targets.some(t=>t.webSocketDebuggerUrl===k))drop(k);
      await Promise.allSettled(targets.map(t=>stopped ? Promise.resolve() : sync(t)));
    } catch { /* AGY may still be starting. Retry on the next poll. */ }
    if(!stopped) timer=setTimeout(poll, clients.size?1200:3000);
  }
  async function stop(){
    stopped=true;clearTimeout(timer);clearTimeout(clearNoticeTimer);
    await Promise.allSettled([...clients.values()].map(c=>c.run(key+'?.remove()').finally(c.close)));
    process.exit(0);
  }
  process.once('SIGTERM',stop);process.once('SIGINT',stop);
  if(state.autoUpdate && !justUpdated) void runCheck({autoApply:true, silent:true});
  await poll();
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await service();
