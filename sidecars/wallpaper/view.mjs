// This function is self-contained. It runs in an isolated world in the AGY main frame.
export function mount(initial) {
  const D = document, W = globalThis;
  W.__antigravityWallpaper?.remove();
  const ac = new AbortController();
  const listen=(el,type,fn,capture=false)=>el.addEventListener(type,fn,{signal:ac.signal,capture});
  function el(tag,parent,cls='',text=''){
    const n=D.createElement(tag);
    if(cls)n.className=cls;
    if(text)n.textContent=text;
    parent?.append(n);
    return n;
  }
  function root(tag){
    const n=el('div',null,'agw-wallpaper-'+tag);
    n.dataset.agwRoot=tag;
    return n;
  }
  function svg(parent,path,size=17){
    const icon=D.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'})) icon.setAttribute(k,v);
    const line=D.createElementNS(icon.namespaceURI,'path');
    line.setAttribute('d',path);icon.append(line);parent.append(icon);
  }
  const landscape='M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 4 4 5-6 4 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0';
  const layer=root('layer'), image=el('img',layer);
  layer.setAttribute('aria-hidden','true');
  layer.style.cssText='position:absolute;inset:0;overflow:hidden;z-index:-1;pointer-events:none;user-select:none;background:var(--background);';
  image.style.cssText='display:block;width:100%;height:100%;max-width:none;pointer-events:none;';
  image.alt=''; image.draggable=false;
  const style=el('style',D.head,'agw-wallpaper-css');
  // A single canvas under the split layout keeps the picture aligned during panel resizes.
  style.textContent=`
    [data-agw-wallpaper-clear]{background-color:transparent!important}
    .agy-inset-shell:has(> .agw-wallpaper-layer){
      isolation:isolate;
      & > .agw-wallpaper-layer::after{
        content:"";position:absolute;inset:0 0 auto;height:var(--agw-title-height,46px);
        background:color-mix(in srgb,var(--shell-canvas,var(--background)) 34%,transparent);
        backdrop-filter:blur(14px) saturate(125%);
        box-shadow:inset 0 -1px color-mix(in srgb,var(--foreground) 8%,transparent)
      }
      & > .absolute.z-50 [class*="shell-canvas"],
      & .agy-user-bubble-frame,
      & .surface-composer .surface-composer-card{
        background-color:transparent!important
      }
      & :is(.animate-overview-panel,[data-testid="overview-panel-host-sibling"],
          .surface-composer,.agy-user-bubble,.agy-sidebar-row[data-selected="true"]){
        background-color:color-mix(in srgb,var(--card,var(--background)) 48%,transparent)!important;
        backdrop-filter:blur(16px) saturate(128%)!important
      }
      & .animate-overview-panel{
        background-color:color-mix(in srgb,var(--card,var(--background)) 57%,transparent)!important
      }
      & .surface-composer{
        box-shadow:0 0 0 1px color-mix(in srgb,var(--foreground) 15%,transparent),
          0 5px 20px rgba(0,0,0,.17)!important
      }
      & .surface-composer:focus-within{
        outline:1px solid color-mix(in srgb,var(--foreground) 26%,transparent)
      }
      & .agy-sidebar-raised[data-testid="new-conversation-button"]{
        background:transparent!important;
        box-shadow:none!important;
        backdrop-filter:none!important
      }
      & .agy-sidebar-raised[data-testid="new-conversation-button"]:hover,
      & .agy-sidebar-row:not([data-selected="true"]):hover{
        background-color:color-mix(in srgb,var(--foreground) 8%,transparent)!important
      }
      & .agy-sidebar-row :is(.agy-row-actions,.agy-row-shortcut-badge)::before{
        background:none!important
      }
      & .agy-sidebar-row:is(:hover,:focus-visible,:has(:focus-visible)) > .shrink-0:has(.agy-row-actions){
        min-width:3rem;justify-content:flex-end
      }
      & .agy-sidebar-row[data-selected="true"]{
        background-color:color-mix(in srgb,var(--foreground) 13%,transparent)!important;
        box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground) 14%,transparent)!important
      }
      & .bg-sidebar.h-full,
      & .bg-sidebar.h-full .bg-sidebar,
      & .bg-sidebar.h-full [class*="group/headerbtn"] > button:not(:hover),
      & .agy-sheet .browser-hole-ancestor > .flex-grow.basis-0.overflow-hidden,
      & .agy-sheet .browser-hole-opaque > .flex-1.min-h-0.flex.flex-col {
        background-color:transparent!important
      }
      & .bg-sidebar.h-full .bg-sidebar:has(> [class*="group/section-header"]){
        backdrop-filter:blur(10px)
      }
      & .agy-sheet .relative.self-stretch > .absolute.bottom-0.pointer-events-none.z-10:is(.left-4,.inset-x-4){
        background-image:none!important
      }
    }`;
  const marks=new Set();
  function clear(n){
    n.removeAttribute('data-agw-wallpaper-clear');
    marks.delete(n);
  }
  // Only clear large structural backgrounds. Leave editors, bubbles, dialogs and cards alone.
  function surfaces(sheet){
    const r=sheet.getBoundingClientRect(), selected=new Set();
    const title=sheet.querySelector('[class*="container/titlebar"]');
    const top=title?Math.min(70,Math.max(0,title.getBoundingClientRect().bottom-r.top)):0;
    const height=(top||46)+'px';
    if(layer.style.getPropertyValue('--agw-title-height')!==height)layer.style.setProperty('--agw-title-height',height);
    const check=n=>{
      if(selected.has(n)||!sheet.contains(n)||n===sheet||n===layer||n.tagName!=='DIV')return;
      if(n.closest('dialog,[role="dialog"],[role="menu"],.agy-card,pre,[contenteditable="true"],.monaco-editor,.surface-composer,.xterm,.bg-sidebar.h-full,.animate-overview-panel,.agy-user-bubble-frame'))return;
      const b=n.getBoundingClientRect();
      if(b.height<r.height*.53||b.width<Math.min(260,r.width*.35)||b.left>=r.right||b.right<=r.left)return;
      const css=getComputedStyle(n);
      if(['fixed','sticky'].includes(css.position)||css.backgroundImage!=='none')return;
      if(!marks.has(n)&&!css.backgroundColor.startsWith('rgb(')&&!css.backgroundColor.startsWith('color('))return;
      selected.add(n);
    };
    for(const fx of [.06,.32,.58,.81,.95]){
      for(const n of D.elementsFromPoint(r.left+r.width*fx,r.top+r.height*.48)){
        if(n===sheet)break;
        check(n);
      }
    }
    // A floating panel can temporarily obscure a sampling point.
    for(const n of marks) if(n.isConnected)check(n);
    for(const n of marks) if(!selected.has(n))clear(n);
    for(const n of selected)if(!marks.has(n)){
      n.setAttribute('data-agw-wallpaper-clear','');marks.add(n);
    }
  }

  // Local bundled scenery, drawn once. No images are fetched.
  let scenery;
  function mountains(){
    if(scenery)return scenery;
    const canvas=el('canvas');canvas.width=1920;canvas.height=1080;
    const c=canvas.getContext('2d'),sky=c.createLinearGradient(0,0,0,1080);
    for(const [stop,col] of [[0,'#142347'],[.39,'#5261a1'],[.63,'#ec9c8b'],[.8,'#ffdca0'],[1,'#536299']])sky.addColorStop(stop,col);
    c.fillStyle=sky;c.fillRect(0,0,1920,1080);
    let seed=724;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let i=0;i<470;i++){
      c.fillStyle='rgba(255,255,255,'+rand()*.9+')';
      c.beginPath();c.arc(rand()*1920,rand()*490,rand()*1.6,0,Math.PI*2);c.fill();
    }
    c.fillStyle='#fff4d6';c.beginPath();c.arc(1430,390,100,0,Math.PI*2);c.fill();
    ['#9b7191','#715b88','#444776','#24345c','#111f39'].forEach((color,i)=>{
      c.fillStyle=color;c.beginPath();c.moveTo(0,1080);
      let noise=0;
      for(let x=0;x<=1920;x+=2){
        noise=noise*.97+rand()*6-3;
        c.lineTo(x,575+i*91+76*Math.sin(x/322+i*1.6)+53*Math.cos(x/121+i)+13*Math.sin(x/41+i)+noise);
      }
      c.lineTo(1920,1080);c.fill();
    });
    return scenery=canvas.toDataURL('image/webp',.9);
  }
  let saved=initial,draft={...initial},pending=null,working=false,gen=0;
  let last=Date.now(),src='';
  const anchor=root('button'),popup=root('settings');
  D.body.append(popup);
  anchor.style.cssText='display:flex;flex:none;margin-left:4px;color:inherit;-webkit-app-region:no-drag';
  const toolbar=anchor.attachShadow({mode:'open'}),ui=popup.attachShadow({mode:'open'});
  const openButton=el('button',toolbar);
  openButton.title='背景图  ·  Ctrl + Alt + B';
  openButton.setAttribute('aria-label','背景图设置');openButton.setAttribute('aria-keyshortcuts','Control+Alt+B');
  svg(openButton,landscape,18);
  el('style',toolbar).textContent=`button{display:grid;place-items:center;width:28px;height:28px;border:0;background:none;color:inherit;border-radius:7px;cursor:pointer;opacity:.86}button:hover,button[aria-expanded=true]{background:color-mix(in srgb,currentColor 10%,transparent);opacity:1}`;
  const panel=el('dialog',ui);
  panel.setAttribute('aria-label','背景图设置');
  el('style',ui).textContent=`
  *{box-sizing:border-box;font:inherit;color:inherit}
  dialog{--ink:#20222a;--dim:#656874;--line:#e1e3e9;--tint:#f2f4f8;--accent:#345bb8;--on:#fff;
    color:var(--ink);background:#fff;width:min(348px,calc(100vw - 24px));padding:18px 20px;
    font:13px/1.5 "Segoe UI","Microsoft YaHei UI",sans-serif;margin:0;position:fixed;inset:auto;
    max-height:calc(100dvh - 24px);overflow:auto;border:1px solid var(--line);border-radius:18px;
    box-shadow:0 12px 55px #0003,0 1px 5px #0001;-webkit-app-region:no-drag;color-scheme:light}
  dialog.dark{--ink:#ebedf5;--dim:#acb0be;--line:#383b44;--tint:#2b2e37;--accent:#afc6ff;--on:#102649;background:#202229;color-scheme:dark}
  dialog::backdrop{background:transparent}
  button,select{border:none;border-radius:8px;background:var(--tint);padding:7px 12px;cursor:pointer}
  button:hover,select:hover{filter:brightness(.95)}.dark button:hover,.dark select:hover{filter:brightness(1.16)}
  button:disabled,select:disabled{opacity:.55;cursor:default}
  :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  .row,label{display:flex;align-items:center;gap:9px}.row{justify-content:space-between}
  .heading{font-size:16px;font-weight:600;letter-spacing:.03em;gap:8px;display:flex;align-items:center}
  .toggle{position:relative;border-radius:15px;width:35px;height:20px;padding:0;background:var(--dim)}
  .toggle:after{content:"";position:absolute;left:3px;top:3px;border-radius:50%;background:#fff;width:14px;height:14px}
  .toggle[aria-checked=true]{background:var(--accent)}.toggle[aria-checked=true]:after{left:18px;background:var(--on)}
  .preview{position:relative;width:100%;height:128px;border-radius:12px;overflow:hidden;background:var(--tint);margin:17px 0 9px;display:block}
  .preview img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .choose{display:flex;align-items:center;gap:6px;border-radius:20px;color:white;background:#101522ad;
    position:absolute;bottom:10px;right:10px;font-size:12px;padding:6px 12px;backdrop-filter:blur(10px)}
  .preview:hover .choose{background:#101522e6}
  .note,.link{font-size:12px;color:var(--dim)}.link{background:none;padding:3px 0;color:var(--accent)}
  label{margin:16px 0 0}label>span{width:52px}input[type=range]{min-width:0;flex:1;margin:0;accent-color:var(--accent);cursor:pointer}
  output{font-variant-numeric:tabular-nums;width:46px;text-align:right;color:var(--dim)}
  .fields{display:grid;grid-template-columns:1fr 1fr;gap:15px;margin-top:2px}.fields label{gap:7px}select{flex:1;min-width:0;padding:6px}
  footer{margin-top:18px;padding-top:14px;border-top:1px solid var(--line);display:flex;gap:9px;align-items:center}
  .status{flex:1;color:var(--dim);font-size:12px;overflow-wrap:anywhere}.primary{background:var(--accent);color:var(--on);padding:7px 19px;font-weight:600}
  `;
  const head=el('div',panel,'row'),heading=el('div',head,'heading');
  svg(heading,landscape,19);el('span',heading,'','背景图');
  const toggle=el('button',head,'toggle');
  toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','启用背景图');
  const file=el('input',panel);file.type='file';file.hidden=true;
  file.accept='image/png,image/jpeg,image/webp,image/avif,image/bmp,image/gif';
  const preview=el('button',panel,'preview'),thumb=el('img',preview);
  thumb.alt='';thumb.draggable=false;
  const choose=el('span',preview,'choose');svg(choose,'M12 4v16M4 12h16',14);el('span',choose,'','选择图片');
  const note=el('div',panel,'row');
  el('span',note,'note','本地图片 · 支持拖放');
  const reset=el('button',note,'link','使用默认山景');
  const controls={};
  function range(name,title,max,unit){
    const row=el('label',panel);
    el('span',row,'',title);
    const n=el('input',row),value=el('output',row);
    n.type='range';n.min='0';n.max=max;n.name=name;
    controls[name]=()=>{n.value=draft[name];value.value=draft[name]+unit};
    n.oninput=()=>{draft[name]=Number(n.value);paint()};
  }
  range('opacity','不透明度',80,'%');range('blur','模糊',32,' px');
  const fields=el('div',panel,'fields');
  function select(name,title,options){
    const row=el('label',fields,'',title),n=el('select',row);n.name=name;
    for(const [v,t] of Object.entries(options)) el('option',n,'',t).value=v;
    controls[name]=()=>{n.value=draft[name]};
    n.onchange=()=>{draft[name]=n.value;paint()};
  }
  select('fit','缩放',{cover:'铺满',contain:'适应',fill:'拉伸'});
  select('position','位置',{center:'居中',top:'顶部',bottom:'底部',left:'靠左',right:'靠右'});
  const foot=el('footer',panel),status=el('div',foot,'status');
  status.setAttribute('role','status');
  const cancel=el('button',foot,'','取消'),save=el('button',foot,'primary','保存');
  const hint=()=>draft.enabled?'仅保存在本机':'背景已关闭';
  function layout(){
    const bar=D.querySelector('.absolute.left-0.top-0.z-50 > .flex.items-center.pl-2');
    if(bar && bar.querySelector('button') && anchor.parentNode!==bar)bar.append(anchor);
    if(bar){
      const side=D.querySelector('.bg-sidebar.h-full')?.getBoundingClientRect();
      const show=side && side.width>200 && side.right>=bar.getBoundingClientRect().left+bar.offsetWidth-(anchor.offsetWidth?32:0)+33;
      anchor.style.display=show?'flex':'none';
    }
    const sheet=D.querySelector('#root .agy-sheet')||D.querySelector('#root .agy-inset-shell');
    if(sheet && draft.enabled && draft.opacity>0){
      const surface=sheet.closest('.agy-inset-shell')||sheet;
      if(layer.parentNode!==surface)surface.append(layer);
      surfaces(sheet);
    } else {
      layer.remove();for(const n of marks)clear(n);
    }
    if(panel.open){
      const rect=anchor.getBoundingClientRect();
      panel.style.left=Math.max(12,Math.min(rect.left||24,innerWidth-panel.offsetWidth-12))+'px';
      panel.style.top=Math.max(12,Math.min(rect.bottom+10||48,innerHeight-panel.offsetHeight-12))+'px';
    }
  }
  function paint(){
    for(const fn of Object.values(controls))fn();
    toggle.setAttribute('aria-checked',String(draft.enabled));
    const next=draft.image||mountains();
    if(src!==next){src=next;thumb.src=next;image.src=next}
    image.style.opacity=draft.opacity/100;
    image.style.objectFit=thumb.style.objectFit=draft.fit;
    image.style.objectPosition=thumb.style.objectPosition=draft.position;
    image.style.filter=draft.blur?'blur('+draft.blur+'px)':'none';
    image.style.transform=draft.blur?'scale('+(1+draft.blur*.003)+')':'none';
    if(!pending&&!working)status.textContent=hint();
    layout();
  }
  function busy(){
    for(const n of panel.querySelectorAll('select,input,button'))n.disabled=!!pending;
    save.disabled=!!pending||working;
  }
  function show(){
    if(panel.open)return;
    draft={...saved};
    panel.classList.toggle('dark',!!D.querySelector('body.dark,html.dark,#root .dark .agy-shell'));
    openButton.setAttribute('aria-expanded','true');
    panel.showModal();paint();busy();
  }
  function hide(){
    if(pending)return;
    gen++;working=false;
    panel.close();
    openButton.setAttribute('aria-expanded','false');
    draft={...saved};paint();
  }
  async function pick(f){
    if(!f||pending)return;
    const token=++gen;
    working=true;busy();status.textContent='正在处理图片…';
    let bitmap;
    try{
      if(!file.accept.split(',').includes(f.type))throw Error('请选择常用图片格式');
      if(f.size>32*1024*1024)throw Error('请选择 32 MB 以内的图片');
      bitmap=await createImageBitmap(f);
      if(token!==gen)return;
      const scale=Math.min(1,3840/Math.max(bitmap.width,bitmap.height));
      const canvas=el('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      let url=canvas.toDataURL('image/webp',.89);
      if(url.length>12582912)url=canvas.toDataURL('image/webp',.72);
      if(!url.startsWith('data:image/webp;base64,')||url.length>12582912)throw Error('请使用尺寸更小的图片');
      draft.image=url;draft.enabled=true;
      if(!draft.opacity)draft.opacity=16;
      working=false;paint();
    }catch(e){
      if(token===gen)status.textContent=e instanceof DOMException?'无法读取这张图片':e.message;
    }finally{
      bitmap?.close();
      if(token===gen){working=false;busy()}
    }
  }
  preview.onclick=()=>file.click();
  file.onchange=()=>{pick(file.files[0]);file.value=''};
  for(const type of ['dragover','drop'])listen(W,type,e=>{
    if(!panel.open||!e.dataTransfer?.types.includes('Files'))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(type==='drop')pick(e.dataTransfer.files[0]);
  },true);
  reset.onclick=()=>{gen++;working=false;busy();draft.image='';draft.enabled=true;if(!draft.opacity)draft.opacity=16;paint()};
  toggle.onclick=()=>{draft.enabled=!draft.enabled;paint()};
  save.onclick=()=>{pending={...draft};busy();status.textContent='正在保存…'};
  cancel.onclick=hide;
  panel.oncancel=e=>{e.preventDefault();hide()};
  panel.onpointerdown=e=>{
    if(e.target!==panel)return;
    const b=panel.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)hide();
  };
  openButton.onclick=show;
  listen(W,'keydown',e=>{
    if(e.ctrlKey&&e.altKey&&!e.shiftKey&&!e.metaKey&&e.code==='KeyB'){
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat)panel.open?hide():show();
    } else if(panel.open && e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();hide();
    } else if(panel.open && e.composedPath().includes(panel))e.stopPropagation();
  },true);
  listen(W,'resize',layout);
  const watchdog=setInterval(()=>{
    if(Date.now()-last>25000)remove();
  },5000);
  function remove(){
    clearInterval(watchdog);ac.abort();gen++;
    for(const n of marks)clear(n);
    panel.close();anchor.remove();popup.remove();style.remove();layer.remove();
    delete W.__antigravityWallpaper;
  }
  W.__antigravityWallpaper={
    tick(){last=Date.now();layout();return {pending,editing:panel.open}},
    ack(ok){
      if(!pending)return;
      if(ok)saved=pending;
      pending=null;busy();
      if(ok)hide();else status.textContent='未能保存，请重试';
    },
    restore(state){saved=state;if(!panel.open){draft={...state};paint()}},
    remove
  };
  paint();
  return true;
}
