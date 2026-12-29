import {readFile, writeFile, mkdir, rename, stat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mount} from './view.mjs';

export const id = 'antigravity-wallpaper';
const data = join(homedir(), '.gemini', 'antigravity', 'plugin_data', id);
const settings = join(data, 'settings.json');
const portFile = join(process.env.APPDATA || join(homedir(),'AppData','Roaming'), 'Antigravity','DevToolsActivePort');
const maxLength = 12 * 1024 * 1024;
const world = 'agw-wallpaper-v1';
const key = 'globalThis.__antigravityWallpaper';
const defaults = {enabled:true, image:'', opacity:16, blur:0, fit:'cover', position:'center'};

export function validate(s) {
  if (!s || typeof s.enabled !== 'boolean' ||
      !Number.isInteger(s.opacity) || s.opacity<0 || s.opacity>80 ||
      !Number.isInteger(s.blur) || s.blur<0 || s.blur>32 ||
      !['cover','contain','fill'].includes(s.fit) ||
      !['center','top','bottom','left','right'].includes(s.position) ||
      typeof s.image!=='string' || s.image.length>maxLength) throw Error('设置格式不正确');
  if (s.image) {
    const prefix='data:image/webp;base64,';
    if(!s.image.startsWith(prefix) || /[^A-Za-z0-9+/=]/.test(s.image.slice(prefix.length))) throw Error('图片类型不正确');
    const buf=Buffer.from(s.image.slice(prefix.length),'base64');
    if(buf.toString('ascii',0,4)!=='RIFF'||buf.toString('ascii',8,12)!=='WEBP'||
       buf.readUInt32LE(4)+8!==buf.length) throw Error('无效图片');
  }
  return Object.fromEntries(Object.keys(defaults).map(k=>[k,s[k]]));
}

async function load() {
  try {
    if ((await stat(settings)).size>maxLength+1024) throw Error();
    return validate(JSON.parse(await readFile(settings,'utf8')));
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

export function eligible(t,port) {
  const page=URL.parse(t.url), ws=URL.parse(t.webSocketDebuggerUrl);
  return !!(t.type==='page' && page?.protocol==='http:' &&
    ['127.0.0.1','localhost','[::1]'].includes(page.hostname) && page.port &&
    !page.username && !page.password &&
    (/Antigravity(?:\s*[\[(].*?[\])])?$/i.test(t.title) || /^\/(c|customizations|automations)\//.test(page.pathname+'/')) &&
    ws?.origin==='ws://127.0.0.1:'+port && !ws.username && !ws.password &&
    /^[a-z0-9-]+$/i.test(t.id) && ws.pathname==='/devtools/page/'+t.id && !ws.search && !ws.hash);
}

export async function discover() {
  const [port, browser] = (await readFile(portFile,'utf8')).trim().split(/\r?\n/);
  if (!/^\d{1,5}$/.test(port) || !/^\/devtools\/browser\/[\da-f-]+$/i.test(browser)) throw Error('等待 AGY 调试端口');
  const get=async path=>{
    const r=await fetch('http://127.0.0.1:'+port+'/json/'+path,{signal:AbortSignal.timeout(2500),redirect:'error'});
    if(!r.ok) throw Error();
    return r.json();
  };
  const [v,targets]=await Promise.all([get('version'),get('list')]);
  if(v.webSocketDebuggerUrl!=='ws://127.0.0.1:'+port+browser) throw Error('端口已更换');
  return targets.filter(t=>eligible(t,port));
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
    if(!await run('!!document.querySelector("#root .agy-shell, #root .agy-sheet")')) throw Error('未找到主面板');
    return {run,close,rev:-1};
  } catch(e){close();throw e}
}

export async function service(){
  let state=await load(), revision=0, stopped=false, timer;
  const clients=new Map();
  const drop=k=>{clients.get(k)?.close();clients.delete(k)};
  async function sync(t) {
    const k=t.webSocketDebuggerUrl;
    try {
      let c=clients.get(k);
      if(!c){
        c=await connect(t);
        if(stopped){c.close();return}
        clients.set(k,c);
        if(!await c.run('('+mount.toString()+')('+JSON.stringify(state)+')')) throw Error();
        c.rev=revision;
      }
      const m=await c.run(key+'?.tick()');
      if(!m) throw Error();
      if(m.pending) {
        let next;
        try {
          next=validate(m.pending);
          await save(next);
        } catch {
          await c.run(key+'.ack(false)');
          return;
        }
        state=next; c.rev=++revision;
        await c.run(key+'.ack(true)');
      } else if(c.rev!==revision && !m.editing) {
        await c.run(key+'.restore('+JSON.stringify(state)+')');
        c.rev=revision;
      }
    } catch {drop(k)}
  }
  async function poll(){
    try{
      const targets=await discover();
      for(const k of clients.keys()) if(!targets.some(t=>t.webSocketDebuggerUrl===k))drop(k);
      for(const t of targets) if(!stopped) await sync(t);
    } catch { /* AGY may still be starting. Retry on the next poll. */ }
    if(!stopped) timer=setTimeout(poll, clients.size?1200:3000);
  }
  async function stop(){
    stopped=true;clearTimeout(timer);
    await Promise.allSettled([...clients.values()].map(c=>c.run(key+'?.remove()').finally(c.close)));
    process.exit(0);
  }
  process.once('SIGTERM',stop);process.once('SIGINT',stop);
  await poll();
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await service();
