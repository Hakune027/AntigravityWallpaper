// This function is self-contained. It runs in an isolated world in the AGY main frame.
export function mount(initial, initialUpdate) {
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
  function isOpaqueColor(color){
    if(!color||color==='transparent'||color==='none')return false;
    const slash=color.match(/\/\s*([\d.]+)(%?)\s*\)$/);
    if(slash){
      const a=parseFloat(slash[1])/(slash[2]?100:1);
      return a>0.01;
    }
    const legacy=color.match(/^(?:rgba|hsla)\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/i);
    if(legacy)return parseFloat(legacy[1])>0.01;
    return /^(?:rgb|hsl|oklch|oklab|lab|lch|color)\(/i.test(color);
  }
  function isDarkTheme(node){
    if(D.querySelector('html.dark,body.dark,html[data-theme="dark"],body[data-theme="dark"],#root > .dark,.dark .agy-shell'))return true;
    if(D.querySelector('html.light,body.light,html[data-theme="light"],body[data-theme="light"],#root > .light,.light .agy-shell'))return false;
    for(const target of [layer,node,D.body,D.documentElement]){
      if(!target||!target.isConnected)continue;
      const bg=getComputedStyle(target).backgroundColor||'';
      if(!isOpaqueColor(bg))continue;
      const rgb=bg.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
      if(rgb){
        const lum=0.2126*Number(rgb[1])+0.7152*Number(rgb[2])+0.0722*Number(rgb[3]);
        return lum<128;
      }
      const srgb=bg.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
      if(srgb){
        const lum=0.2126*Number(srgb[1])+0.7152*Number(srgb[2])+0.0722*Number(srgb[3]);
        return lum<0.5;
      }
    }
    return !!W.matchMedia?.('(prefers-color-scheme: dark)').matches;
  }

  const landscape='M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 4 4 5-6 4 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0';
  const layer=root('layer'), image=el('img',layer);
  layer.setAttribute('aria-hidden','true');
  layer.style.cssText='position:absolute;inset:0;overflow:hidden;z-index:-1;pointer-events:none;user-select:none;background:var(--background,Canvas);';
  image.style.cssText='display:block;width:100%;height:100%;max-width:none;pointer-events:none;';
  image.alt=''; image.draggable=false;
  const style=el('style',D.head,'agw-wallpaper-css');
  // A single canvas under the split layout keeps the picture aligned during panel resizes.
  style.textContent=`
    [data-agw-wallpaper-clear]{background-color:transparent!important}
    [data-agw-wallpaper-glass]{
      background-color:color-mix(in srgb,var(--shell-canvas,var(--background,Canvas)) 42%,transparent)!important;
      backdrop-filter:blur(14px) saturate(125%)!important
    }
    [data-agw-wallpaper-card]{
      background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 62%,transparent)!important;
      backdrop-filter:blur(18px) saturate(135%)!important
    }
    [data-agw-wallpaper-rel]{position:relative!important}
    /* Direct backdrop-filter avoids Chromium losing ::before blur during pop-in animations.
       Only switch a parent popup to ::before if it actually hosts a nested child popup inside its own DOM subtree. */
    :root[data-agw-wallpaper-active] :is(
      [role="menu"],
      [role="listbox"],
      [role="tooltip"],
      [data-radix-menu-content],
      [data-radix-select-content],
      [data-radix-popover-content],
      [data-radix-hover-card-content],
      [data-radix-tooltip-content],
      [data-radix-popper-content-wrapper] > :is([role="menu"],[role="listbox"],[role="dialog"],[role="tooltip"],[data-state="open"],[data-state="delayed-open"],[data-state="instant-open"]),
      [data-slot="dropdown-menu-content"],
      [data-slot="dropdown-menu-sub-content"],
      [data-slot="context-menu-content"],
      [data-slot="context-menu-sub-content"],
      [data-slot="popover-content"],
      [data-slot="select-content"],
      [data-slot="tooltip-content"]
    ){
      background-color:color-mix(in srgb,var(--popover,var(--card,var(--background,Canvas))) 74%,transparent)!important;
      backdrop-filter:blur(22px) saturate(140%)!important;
      &:has([role="menu"],[role="listbox"],[role="dialog"],[role="tooltip"],[data-radix-menu-content],[data-radix-popover-content],[data-radix-hover-card-content],[data-radix-popper-content-wrapper]){
        background-color:transparent!important;
        backdrop-filter:none!important;
        animation:none!important;
        &::before{
          content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;
          background-color:color-mix(in srgb,var(--popover,var(--card,var(--background,Canvas))) 74%,transparent);
          backdrop-filter:blur(22px) saturate(140%)
        }
      }
    }
    :root[data-agw-wallpaper-active] :is([role="dialog"],[role="alertdialog"],[data-slot="dialog-content"]){
      background-color:color-mix(in srgb,var(--popover,var(--card,var(--background,Canvas))) 74%,transparent)!important;
      backdrop-filter:blur(22px) saturate(138%)!important
    }
    :root[data-agw-wallpaper-active] :is([role="dialog"],[role="alertdialog"]) :is(
      [class*="bg-background"],
      [class*="bg-sidebar"],
      [class*="bg-shell-canvas"],
      [class*="bg-surface"]
    ):not(button):not([role="button"]):not([role="switch"]):not([role="tab"]):not(input):not(textarea):not(select){
      background-color:transparent!important
    }
    [data-agw-wallpaper-host]{
      isolation:isolate;
      --diffs-bg:transparent;
      --diffs-dark-bg:transparent;
      --diffs-light-bg:transparent;
      --diffs-bg-buffer:transparent;
      --diffs-bg-context:transparent;
      --diffs-bg-context-number:transparent;
      & :is([data-diffs],[data-diffs-header],[data-code],[data-column-number],[data-gutter]){
        background-color:transparent!important
      }
      & > .agw-wallpaper-layer::after{
        content:"";position:absolute;inset:0 0 auto;height:var(--agw-title-height,46px);
        background:color-mix(in srgb,var(--shell-canvas,var(--background,Canvas)) 34%,transparent);
        backdrop-filter:blur(14px) saturate(125%);
        box-shadow:inset 0 -1px color-mix(in srgb,var(--foreground,CanvasText) 8%,transparent)
      }
      & > .absolute.z-50 [class*="shell-canvas"],
      & .agy-user-bubble-frame,
      & .surface-composer .surface-composer-card{
        background-color:transparent!important
      }
      & :is(.animate-overview-panel,[data-testid="overview-panel-host-sibling"],
          .agy-user-bubble,.agy-sidebar-row[data-selected="true"],.agy-card,[data-slot="card"]){
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 48%,transparent)!important;
        backdrop-filter:blur(16px) saturate(128%)!important
      }
      & .animate-overview-panel{
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 57%,transparent)!important
      }
      & .surface-composer{
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) var(--agw-composer-opacity,48%),transparent)!important;
        backdrop-filter:var(--agw-composer-filter,blur(16px) saturate(128%))!important;
        box-shadow:0 0 0 1px color-mix(in srgb,var(--foreground,CanvasText) 6%,transparent),
          0 5px 20px rgba(0,0,0,.17)!important
      }
      & .agy-sidebar-raised[data-testid="new-conversation-button"]{
        background:transparent!important;
        box-shadow:none!important;
        backdrop-filter:none!important
      }
      & .agy-sidebar-raised[data-testid="new-conversation-button"]:hover,
      & .agy-sidebar-row:not([data-selected="true"]):hover{
        background-color:color-mix(in srgb,var(--foreground,CanvasText) 8%,transparent)!important
      }
      & .agy-sidebar-row :is(.agy-row-actions,.agy-row-shortcut-badge)::before{
        background:none!important
      }
      & .agy-sidebar-row:is(:hover,:focus-visible,:has(:focus-visible)) > .shrink-0:has(.agy-row-actions){
        min-width:3rem;justify-content:flex-end
      }
      & .agy-sidebar-row[data-selected="true"]{
        background-color:color-mix(in srgb,var(--foreground,CanvasText) 12%,transparent)!important;
        box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground,CanvasText) 6%,transparent)!important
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
      & .monaco-editor,
      & .monaco-diff-editor,
      & .cm-editor{
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 54%,transparent)!important;
        backdrop-filter:blur(14px) saturate(125%)!important
      }
      & .monaco-editor .monaco-editor-background,
      & .monaco-editor .margin,
      & .monaco-editor .inputarea.ime-input,
      & .cm-editor .cm-gutters,
      & .cm-editor .cm-scroller{
        background-color:transparent!important
      }
      & pre{
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 54%,transparent)!important;
        backdrop-filter:blur(14px) saturate(125%)!important
      }
      & div[class*="rounded-"]:has(> pre),
      & div[class*="rounded-"]:has(> div > pre){
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 54%,transparent)!important;
        backdrop-filter:blur(16px) saturate(130%)!important;
        & pre, & > div{
          background-color:transparent!important;
          backdrop-filter:none!important
        }
        & .pointer-events-none.absolute.bottom-0{
          background-image:none!important
        }
      }
      & .agy-sheet .relative.self-stretch > .absolute.bottom-0.pointer-events-none.z-10:is(.left-4,.inset-x-4){
        background-image:none!important
      }
    }
    :root[data-agw-wallpaper-active][data-agw-theme="light"]{
      & :is(
        [role="menu"],
        [role="listbox"],
        [role="tooltip"],
        [data-radix-menu-content],
        [data-radix-select-content],
        [data-radix-popover-content],
        [data-radix-hover-card-content],
        [data-radix-tooltip-content],
        [data-radix-popper-content-wrapper] > :is([role="menu"],[role="listbox"],[role="dialog"],[role="tooltip"],[data-state="open"],[data-state="delayed-open"],[data-state="instant-open"]),
        [data-slot="dropdown-menu-content"],
        [data-slot="dropdown-menu-sub-content"],
        [data-slot="context-menu-content"],
        [data-slot="context-menu-sub-content"],
        [data-slot="popover-content"],
        [data-slot="select-content"],
        [data-slot="tooltip-content"]
      ){
        background-color:rgba(255,255,255,.88)!important;
        backdrop-filter:blur(24px) saturate(160%)!important;
        box-shadow:0 10px 32px rgba(15,23,42,.12),0 0 0 1px rgba(15,23,42,.08)!important;
        &:has([role="menu"],[role="listbox"],[role="dialog"],[role="tooltip"],[data-radix-menu-content],[data-radix-popover-content],[data-radix-hover-card-content],[data-radix-popper-content-wrapper]){
          background-color:transparent!important;
          backdrop-filter:none!important;
          &::before{
            background-color:rgba(255,255,255,.88);
            backdrop-filter:blur(24px) saturate(160%)
          }
        }
      }
      & :is([role="dialog"],[role="alertdialog"],[data-slot="dialog-content"]){
        background-color:rgba(255,255,255,.88)!important;
        backdrop-filter:blur(24px) saturate(160%)!important;
        box-shadow:0 12px 36px rgba(15,23,42,.12),0 0 0 1px rgba(15,23,42,.08)!important
      }
      & [data-agw-wallpaper-glass]{
        background-color:rgba(255,255,255,.72)!important;
        backdrop-filter:blur(18px) saturate(160%)!important
      }
      & [data-agw-wallpaper-card]{
        background-color:rgba(255,255,255,.84)!important;
        backdrop-filter:blur(22px) saturate(160%)!important;
        box-shadow:0 0 0 1px rgba(15,23,42,.08),0 8px 28px rgba(15,23,42,.08)!important
      }
      & [data-agw-wallpaper-host]{
        & > .agw-wallpaper-layer::before{
          content:"";position:absolute;inset:0;
          background:rgba(255,255,255,.42);pointer-events:none
        }
        & > .agw-wallpaper-layer::after{
          background:rgba(255,255,255,.72);
          backdrop-filter:blur(18px) saturate(160%);
          box-shadow:inset 0 -1px rgba(15,23,42,.07)
        }
        & :is(.animate-overview-panel,[data-testid="overview-panel-host-sibling"],
            .agy-user-bubble,.agy-card,[data-slot="card"],pre,
            .monaco-editor,.monaco-diff-editor,.cm-editor,
            div[class*="rounded-"]:has(> pre),div[class*="rounded-"]:has(> div > pre)){
          background-color:rgba(255,255,255,.78)!important;
          backdrop-filter:blur(20px) saturate(155%)!important;
          box-shadow:0 0 0 1px rgba(15,23,42,.06),0 4px 18px rgba(15,23,42,.05)!important
        }
        & div[class*="rounded-"]:has(> pre),
        & div[class*="rounded-"]:has(> div > pre){
          & pre, & > div{
            background-color:transparent!important;
            backdrop-filter:none!important;
            box-shadow:none!important
          }
        }
        & .surface-composer{
          background-color:color-mix(in srgb,#fff var(--agw-composer-opacity,48%),transparent)!important;
          backdrop-filter:var(--agw-composer-filter-light,blur(16px) saturate(160%))!important;
          box-shadow:0 0 0 1px rgba(15,23,42,.08),0 8px 28px rgba(15,23,42,.08)!important
        }
        & .bg-sidebar.h-full{
          background-color:rgba(255,255,255,.52)!important;
          backdrop-filter:blur(16px) saturate(145%)!important;
          box-shadow:inset -1px 0 rgba(15,23,42,.06)
        }
        & .agy-sidebar-raised[data-testid="new-conversation-button"]:hover,
        & .agy-sidebar-row:not([data-selected="true"]):hover{
          background-color:rgba(255,255,255,.55)!important
        }
        & .agy-sidebar-row[data-selected="true"]{
          background-color:rgba(255,255,255,.84)!important;
          box-shadow:0 0 0 1px rgba(15,23,42,.06),0 1px 4px rgba(15,23,42,.08)!important
        }
      }
    }`;
  const marks=new Set(), glassMarks=new Set(), cardMarks=new Set(), shadowStyles=new Map();
  const structuralTags=new Set(['DIV','MAIN','SECTION','ASIDE','HEADER','ARTICLE','TABLE']);
  const protectedSelector='dialog,[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],[role="tooltip"],[role="tablist"],[data-radix-popper-content-wrapper],.agy-card,pre,[contenteditable="true"],.monaco-editor,.cm-editor,.surface-composer,.xterm,.bg-sidebar.h-full,.animate-overview-panel,.agy-user-bubble-frame,iframe,webview,canvas,button,input,textarea,select';
  const shadowCss=`
    :host,*,::before,::after{
      --diffs-bg:transparent!important;
      --diffs-dark-bg:transparent!important;
      --diffs-light-bg:transparent!important;
      --diffs-bg-buffer:transparent!important;
      --diffs-bg-context:transparent!important;
      --diffs-bg-context-number:transparent!important;
      --diffs-bg-addition-number:transparent!important;
      --diffs-bg-deletion-number:transparent!important;
      --diffs-bg-separator:transparent!important;
    }
    :host,[data-diffs],[data-diffs-header],[data-code],[data-column-number],[data-gutter],pre{
      background-color:transparent!important;
    }
  `;
  function syncShadow(n){
    const sr=n.shadowRoot;
    if(!sr)return;
    const prev=shadowStyles.get(sr);
    if(prev?.isConnected)return;
    const s=D.createElement('style');
    s.dataset.agwShadow='';
    s.textContent=shadowCss;
    sr.append(s);
    shadowStyles.set(sr,s);
  }
  function clearShadows(){
    for(const s of shadowStyles.values())s.remove();
    shadowStyles.clear();
  }
  let host=null;
  function clearHost(){
    D.documentElement.removeAttribute('data-agw-wallpaper-active');
    D.documentElement.removeAttribute('data-agw-theme');
    D.documentElement.style.removeProperty('--agw-composer-opacity');
    D.documentElement.style.removeProperty('--agw-composer-filter');
    D.documentElement.style.removeProperty('--agw-composer-filter-light');
    if(!host)return;
    host.removeAttribute('data-agw-wallpaper-host');
    host.removeAttribute('data-agw-wallpaper-rel');
    host=null;
  }
  function clear(n){
    n.removeAttribute('data-agw-wallpaper-clear');
    marks.delete(n);
  }
  function clearGlass(n){
    n.removeAttribute('data-agw-wallpaper-glass');
    glassMarks.delete(n);
  }
  function clearCard(n){
    n.removeAttribute('data-agw-wallpaper-card');
    cardMarks.delete(n);
  }
  // Only clear large structural backgrounds and top page headers. Leave editors, bubbles, dialogs and cards alone.
  function surfaces(sheet){
    const r=sheet.getBoundingClientRect(), selected=new Set(), selectedGlass=new Set(), selectedCards=new Set();
    if(r.width<=0||r.height<=0)return;
    const title=sheet.querySelector('[class*="container/titlebar"]')||sheet.querySelector('header');
    const top=title?Math.min(70,Math.max(0,title.getBoundingClientRect().bottom-r.top)):0;
    const height=(top||46)+'px';
    if(layer.style.getPropertyValue('--agw-title-height')!==height)layer.style.setProperty('--agw-title-height',height);
    const check=n=>{
      if(!sheet.contains(n)||n===sheet||n===layer||n.dataset?.agwRoot)return;
      if(n.shadowRoot){
        syncShadow(n);
        selected.add(n);
        const p=n.parentElement;
        if(p&&sheet.contains(p)&&p!==sheet&&!selected.has(p)&&!selectedCards.has(p)){
          const pcss=getComputedStyle(p);
          if(marks.has(p)||cardMarks.has(p)||isOpaqueColor(pcss.backgroundColor))selectedCards.add(p);
        }
        return;
      }
      if(selected.has(n)||selectedGlass.has(n)||selectedCards.has(n)||!structuralTags.has(n.tagName))return;
      if(n.closest(protectedSelector))return;
      const b=n.getBoundingClientRect();
      if(b.left>=r.right||b.right<=r.left)return;
      const css=getComputedStyle(n);
      if(css.position==='fixed'||css.backgroundImage!=='none')return;
      const isTracked=marks.has(n)||glassMarks.has(n)||cardMarks.has(n);
      if(!isTracked&&!isOpaqueColor(css.backgroundColor))return;
      const isLargePane=css.position!=='sticky'&&b.height>=r.height*.45&&b.width>=Math.min(220,r.width*.24);
      if(isLargePane){
        selected.add(n);
        return;
      }
      const isTopHeader=b.top<=r.top+160&&b.height>=28&&b.height<=260&&b.width>=Math.min(240,r.width*.24)&&
        parseFloat(css.borderBottomLeftRadius)<=2&&parseFloat(css.borderBottomRightRadius)<=2&&
        !n.querySelector(':scope > input, :scope > textarea');
      if(isTopHeader){
        if(css.position==='sticky')selectedGlass.add(n);
        else selected.add(n);
        return;
      }
      const radius=parseFloat(css.borderTopLeftRadius)||0;
      const hasFrame=css.boxShadow!=='none'||parseFloat(css.borderTopWidth)>0;
      const isInlineCard=radius>=10&&hasFrame&&b.height>=52&&b.height<r.height*.65&&b.width>=Math.min(280,r.width*.24)&&
        !n.querySelector(':scope > input, :scope > textarea');
      if(isInlineCard){
        selectedCards.add(n);
      }
    };
    for(const fy of [.06,.12,.24,.5,.72,.79,.85]){
      const y=r.top+r.height*fy;
      for(const fx of [.06,.25,.42,.58,.72,.85,.94]){
        for(const n of D.elementsFromPoint(r.left+r.width*fx,y)){
          if(n===sheet)break;
          check(n);
        }
      }
    }
    for(const n of sheet.querySelectorAll('diffs-container,[data-diffs]'))check(n);
    // Also clear large opaque structural panes inside open modal dialogs (e.g. Settings) so dialog frosted glass shows cleanly.
    for(const dlg of D.querySelectorAll('[role="dialog"],[role="alertdialog"]')){
      const dr=dlg.getBoundingClientRect();
      if(dr.width<360||dr.height<260)continue;
      for(const n of dlg.querySelectorAll('div,main,section,aside,nav,header')){
        if(selected.has(n)||n.dataset?.agwRoot)continue;
        if(n.closest('button,[role="button"],[role="switch"],[role="tab"],[role="tablist"],input,textarea,select,pre,.monaco-editor,.cm-editor,.xterm'))continue;
        const b=n.getBoundingClientRect();
        if(b.height<dr.height*.45||b.width<dr.width*.18)continue;
        const css=getComputedStyle(n);
        if(css.backgroundImage!=='none')continue;
        if(!marks.has(n)&&!isOpaqueColor(css.backgroundColor))continue;
        selected.add(n);
      }
    }
    // A floating panel can temporarily obscure a sampling point.
    for(const n of marks) if(n.isConnected)check(n);
    for(const n of glassMarks) if(n.isConnected)check(n);
    for(const n of cardMarks) if(n.isConnected)check(n);
    for(const n of marks) if(!selected.has(n))clear(n);
    for(const n of glassMarks) if(!selectedGlass.has(n))clearGlass(n);
    for(const n of cardMarks) if(!selectedCards.has(n))clearCard(n);
    for(const n of selected)if(!marks.has(n)){
      n.setAttribute('data-agw-wallpaper-clear','');marks.add(n);
    }
    for(const n of selectedGlass)if(!glassMarks.has(n)){
      n.setAttribute('data-agw-wallpaper-glass','');glassMarks.add(n);
    }
    for(const n of selectedCards)if(!cardMarks.has(n)){
      n.setAttribute('data-agw-wallpaper-card','');cardMarks.add(n);
    }
  }

  const norm=s=>({composerOpacity:48,composerBlur:16,autoUpdate:true,...s});
  let saved=norm(initial),draft={...saved},pending=null,working=false,gen=0;
  let updateInfo={status:'idle',currentVersion:'',latestVersion:'',url:'',message:'',...(initialUpdate||{})};
  let pendingAction=null;
  let last=Date.now(),src='',raf=0;
  const anchor=root('button'),popup=root('settings');
  D.body.append(popup);
  anchor.style.cssText='display:flex;flex:none;margin-left:4px;color:inherit;-webkit-app-region:no-drag';
  const toolbar=anchor.attachShadow({mode:'open'}),ui=popup.attachShadow({mode:'open'});
  const openButton=el('button',toolbar);
  openButton.title='背景图设置';
  openButton.setAttribute('aria-label','背景图设置');
  svg(openButton,landscape,18);
  el('style',toolbar).textContent=`button{position:relative;display:grid;place-items:center;width:28px;height:28px;border:0;background:none;color:inherit;border-radius:7px;cursor:pointer;opacity:.86}button:hover,button[aria-expanded=true]{background:color-mix(in srgb,currentColor 10%,transparent);opacity:1}button[data-has-update=true]::after{content:"";position:absolute;top:4px;right:4px;width:6px;height:6px;border-radius:50%;background:#3b82f6}`;
  const panel=el('dialog',ui);
  panel.setAttribute('aria-label','背景图设置');
  el('style',ui).textContent=`
  *{box-sizing:border-box;font:inherit;color:inherit}
  dialog{--ink:#20222a;--dim:#656874;--line:#e1e3e9;--tint:#f2f4f8;--accent:#345bb8;--on:#fff;
    color:var(--ink);background:#fff;width:min(348px,calc(100vw - 24px));padding:18px 20px;
    font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei UI",sans-serif;margin:0;position:fixed;inset:auto;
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
  .section{margin-top:16px;padding-top:12px;border-top:1px solid var(--line);font-size:12px;font-weight:600;color:var(--dim)}
  .section + label{margin-top:10px}
  .update-row{margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:10px}
  .update-btn{padding:5px 11px;font-size:12px;white-space:nowrap}
  .update-btn.accent{background:var(--accent);color:var(--on);font-weight:600}
  .mini-toggle{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:400;color:var(--dim)}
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
  const reset=el('button',note,'link','清除图片');
  const controls={};
  function range(name,title,max,unit){
    const row=el('label',panel);
    el('span',row,'',title);
    const n=el('input',row),value=el('output',row);
    n.type='range';n.min='0';n.max=max;n.name=name;
    controls[name]=()=>{n.value=draft[name];value.value=draft[name]+unit};
    n.oninput=()=>{draft[name]=Number(n.value);paint()};
  }
  range('opacity','不透明度',100,'%');range('blur','模糊',32,' px');
  const fields=el('div',panel,'fields');
  function select(name,title,options){
    const row=el('label',fields,'',title),n=el('select',row);n.name=name;
    for(const [v,t] of Object.entries(options)) el('option',n,'',t).value=v;
    controls[name]=()=>{n.value=draft[name]};
    n.onchange=()=>{draft[name]=n.value;paint()};
  }
  select('fit','缩放',{cover:'铺满',contain:'适应',fill:'拉伸'});
  select('position','位置',{
    center:'居中',top:'顶部',bottom:'底部',left:'靠左',right:'靠右',
    'top left':'左上','top right':'右上','bottom left':'左下','bottom right':'右下'
  });
  el('div',panel,'section','输入框');
  range('composerOpacity','不透明度',100,'%');
  range('composerBlur','磨砂',40,' px');
  const updateHead=el('div',panel,'section row');
  const versionLabel=el('span',updateHead,'','更新');
  const autoWrap=el('span',updateHead,'mini-toggle');
  el('span',autoWrap,'','自动更新');
  const autoToggle=el('button',autoWrap,'toggle');
  autoToggle.setAttribute('role','switch');autoToggle.setAttribute('aria-label','自动更新');
  const updateRow=el('div',panel,'update-row');
  const updateMsg=el('span',updateRow,'note','通过 GitHub Release 检查更新');
  const updateBtn=el('button',updateRow,'update-btn','检查更新');
  const foot=el('footer',panel),status=el('div',foot,'status');
  status.setAttribute('role','status');
  const cancel=el('button',foot,'','取消'),save=el('button',foot,'primary','保存');
  const hint=()=>!draft.enabled?'背景已关闭':draft.image?'仅保存在本机':'请选择本地图片';
  function findToolbar(){
    return D.querySelector('.absolute.left-0.top-0.z-50 > .flex.items-center.pl-2')
      || D.querySelector('.absolute.left-0.top-0.z-50 > .flex.items-center')
      || D.querySelector('[class*="container/titlebar"] > .flex.items-center')
      || D.querySelector('[class*="container/titlebar"] .flex.items-center');
  }
  function findSheet(){
    return D.querySelector('#root .agy-sheet')
      || D.querySelector('#root .agy-inset-shell')
      || D.querySelector('#root .agy-shell')
      || D.querySelector('#root [data-testid="app-shell"]');
  }
  function layout(){
    const bar=findToolbar();
    if(bar && bar.querySelector('button') && anchor.parentNode!==bar)bar.append(anchor);
    if(bar){
      const side=D.querySelector('.bg-sidebar.h-full')?.getBoundingClientRect();
      if(side){
        const show=side.width>200 && side.right>=bar.getBoundingClientRect().left+bar.offsetWidth-(anchor.offsetWidth?32:0)+33;
        anchor.style.display=show?'flex':'none';
      }else{
        anchor.style.display='flex';
      }
    }
    const sheet=findSheet();
    if(sheet && draft.enabled && draft.image && draft.opacity>0){
      const surface=sheet.closest('.agy-inset-shell')||sheet.closest('.agy-shell')||sheet;
      D.documentElement.setAttribute('data-agw-wallpaper-active','');
      if(host!==surface){
        clearHost();
        D.documentElement.setAttribute('data-agw-wallpaper-active','');
        host=surface;
        host.setAttribute('data-agw-wallpaper-host','');
        if(getComputedStyle(host).position==='static')host.setAttribute('data-agw-wallpaper-rel','');
      }
      if(layer.parentNode!==host)host.append(layer);
      D.documentElement.setAttribute('data-agw-theme',isDarkTheme(host)?'dark':'light');
      D.documentElement.style.setProperty('--agw-composer-opacity',draft.composerOpacity+'%');
      D.documentElement.style.setProperty('--agw-composer-filter',draft.composerBlur?'blur('+draft.composerBlur+'px) saturate(128%)':'none');
      D.documentElement.style.setProperty('--agw-composer-filter-light',draft.composerBlur?'blur('+draft.composerBlur+'px) saturate(160%)':'none');
      surfaces(host);
    } else {
      layer.remove();clearHost();clearShadows();for(const n of marks)clear(n);for(const n of glassMarks)clearGlass(n);for(const n of cardMarks)clearCard(n);
    }
    if(panel.open){
      panel.classList.toggle('dark',isDarkTheme(host));
      const rect=anchor.getBoundingClientRect();
      const left=rect.width?rect.left:24;
      const top=rect.height?rect.bottom+10:48;
      panel.style.left=Math.max(12,Math.min(left,innerWidth-panel.offsetWidth-12))+'px';
      panel.style.top=Math.max(12,Math.min(top,innerHeight-panel.offsetHeight-12))+'px';
    }
  }
  function schedule(){
    if(!raf)raf=requestAnimationFrame(()=>{raf=0;layout()});
  }
  function renderUpdate(){
    const ver=updateInfo.currentVersion?`v${updateInfo.currentVersion}`:'';
    versionLabel.textContent=ver?`更新 · ${ver}`:'更新';
    openButton.setAttribute('data-has-update',String(updateInfo.status==='available'));
    openButton.title=updateInfo.status==='available'&&updateInfo.latestVersion
      ?`背景图设置 · 有新版本 v${updateInfo.latestVersion}`:'背景图设置';
    const busyUp=updateInfo.status==='checking'||updateInfo.status==='updating'||updateInfo.status==='updated';
    updateMsg.textContent=updateInfo.message||'通过 GitHub Release 自动更新';
    updateBtn.disabled=!!pending||busyUp;
    updateBtn.classList.toggle('accent',updateInfo.status==='available');
    if(updateInfo.status==='checking')updateBtn.textContent='检查中…';
    else if(updateInfo.status==='updating')updateBtn.textContent='更新中…';
    else if(updateInfo.status==='updated')updateBtn.textContent='正在重启…';
    else if(updateInfo.status==='available')updateBtn.textContent=`更新到 v${updateInfo.latestVersion}`;
    else updateBtn.textContent='检查更新';
  }
  function paint(){
    for(const fn of Object.values(controls))fn();
    toggle.setAttribute('aria-checked',String(draft.enabled));
    autoToggle.setAttribute('aria-checked',String(draft.autoUpdate));
    renderUpdate();
    const next=draft.image||'';
    if(src!==next){
      src=next;
      if(next){thumb.src=next;image.src=next}
      else{thumb.removeAttribute('src');image.removeAttribute('src')}
    }
    thumb.style.display=next?'block':'none';
    reset.hidden=!next;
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
    renderUpdate();
  }
  function show(){
    if(panel.open)return;
    draft={...saved};
    panel.classList.toggle('dark',isDarkTheme(host));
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
  reset.onclick=()=>{gen++;working=false;busy();draft.image='';paint()};
  toggle.onclick=()=>{draft.enabled=!draft.enabled;paint()};
  autoToggle.onclick=()=>{draft.autoUpdate=!draft.autoUpdate;paint()};
  updateBtn.onclick=()=>{
    if(updateInfo.status==='available'){
      pendingAction='apply-update';
      updateInfo={...updateInfo,status:'updating',message:`正在更新到 v${updateInfo.latestVersion}…`};
    }else{
      pendingAction='check-update';
      updateInfo={...updateInfo,status:'checking',message:'正在检查更新…'};
    }
    renderUpdate();
  };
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
    if(panel.open && e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();hide();
    } else if(panel.open && e.composedPath().includes(panel))e.stopPropagation();
  },true);
  listen(W,'resize',schedule);
  const mo=new MutationObserver(records=>{
    for(const rec of records){
      const t=rec.target;
      if(t?.dataset?.agwRoot||t===layer||t===style)continue;
      if(rec.type==='attributes'&&rec.attributeName?.startsWith('data-agw-'))continue;
      schedule();
      break;
    }
  });
  const obsRoot=D.body||D.getElementById('root');
  if(obsRoot)mo.observe(obsRoot,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-theme']});
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  ro?.observe(D.documentElement);
  const watchdog=setInterval(()=>{
    if(Date.now()-last>25000)remove();
  },5000);
  function remove(){
    clearInterval(watchdog);cancelAnimationFrame(raf);
    mo.disconnect();ro?.disconnect();
    ac.abort();gen++;
    for(const n of marks)clear(n);
    for(const n of glassMarks)clearGlass(n);
    for(const n of cardMarks)clearCard(n);
    clearShadows();
    clearHost();
    panel.close();anchor.remove();popup.remove();style.remove();layer.remove();
    delete W.__antigravityWallpaper;
  }
  W.__antigravityWallpaper={
    tick(){
      last=Date.now();layout();
      const action=pendingAction;
      pendingAction=null;
      return {pending,editing:panel.open,action};
    },
    ack(ok){
      if(!pending)return;
      if(ok)saved=pending;
      pending=null;busy();
      if(ok)hide();else status.textContent='未能保存，请重试';
    },
    restore(state){saved=norm(state);if(!panel.open){draft={...saved};paint()}},
    setUpdate(info){if(info){updateInfo={...updateInfo,...info};renderUpdate()}},
    remove
  };
  paint();
  return true;
}
