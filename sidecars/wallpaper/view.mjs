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
  function svg(parent,path,size=17,strokeWidth=1.7){
    const icon=D.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':strokeWidth,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'})) icon.setAttribute(k,v);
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
  function colorLum(color){
    const rgb=color.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if(rgb)return 0.2126*Number(rgb[1])+0.7152*Number(rgb[2])+0.0722*Number(rgb[3]);
    const srgb=color.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
    if(srgb)return (0.2126*Number(srgb[1])+0.7152*Number(srgb[2])+0.0722*Number(srgb[3]))*255;
    const ok=color.match(/^oklch\(\s*([\d.]+)(%?)/i);
    if(ok)return (ok[2]?parseFloat(ok[1])/100:parseFloat(ok[1]))*255;
    return -1;
  }
  function isDarkTheme(node){
    if(D.querySelector('html.dark,body.dark,html[data-theme="dark"],body[data-theme="dark"],#root > .dark,.dark .agy-shell'))return true;
    if(D.querySelector('html.light,body.light,html[data-theme="light"],body[data-theme="light"],#root > .light,.light .agy-shell'))return false;
    for(const target of [layer,node,D.body,D.documentElement]){
      if(!target||!target.isConnected)continue;
      const bg=getComputedStyle(target).backgroundColor||'';
      if(!isOpaqueColor(bg))continue;
      const lum=colorLum(bg);
      if(lum>=0)return lum<128;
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
      background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 56%,transparent)!important;
      backdrop-filter:blur(16px) saturate(130%)!important;
      border-color:transparent!important;
      box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground,CanvasText) 9%,transparent)!important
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
      [data-slot="tooltip-content"],
      [data-agw-wallpaper-popup]
    ){
      background-color:color-mix(in srgb,var(--popover,var(--card,var(--background,Canvas))) 66%,transparent)!important;
      backdrop-filter:blur(22px) saturate(140%)!important;
      &:is([data-agw-popup-host],:has([role="menu"],[role="listbox"],[role="dialog"],[role="tooltip"],[data-radix-menu-content],[data-radix-popover-content],[data-radix-hover-card-content],[data-radix-popper-content-wrapper],[data-agw-wallpaper-popup])){
        background-color:transparent!important;
        backdrop-filter:none!important;
        animation:none!important;
        &::before{
          content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;
          background-color:color-mix(in srgb,var(--popover,var(--card,var(--background,Canvas))) 66%,transparent);
          backdrop-filter:blur(22px) saturate(140%)
        }
      }
    }
    :root[data-agw-wallpaper-active] [data-agw-popup-clear]:not([data-agw-wallpaper-popup]){
      background-color:transparent!important;
      backdrop-filter:none!important;
      box-shadow:none!important
    }
    :root[data-agw-wallpaper-active] :is([role="dialog"],[role="alertdialog"],[data-slot="dialog-content"]){
      background-color:color-mix(in srgb,var(--popover,var(--card,var(--background,Canvas))) 74%,transparent)!important;
      backdrop-filter:blur(22px) saturate(138%)!important
    }
    :root[data-agw-wallpaper-active] :is([role="dialog"],[role="alertdialog"],[data-slot="dialog-content"]) :is(
      [class*="bg-background"],
      [class*="bg-sidebar"],
      [class*="bg-shell-canvas"],
      [class*="bg-surface"],
      [class*="bg-popover"],
      [class*="bg-white"]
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
        content:"";position:absolute;inset:0 0 auto var(--agw-sidebar-width,0px);height:var(--agw-title-height,46px);
        background:color-mix(in srgb,var(--shell-canvas,var(--background,Canvas)) 30%,transparent);
        backdrop-filter:blur(14px) saturate(125%);
        box-shadow:inset 0 -1px color-mix(in srgb,var(--foreground,CanvasText) 7%,transparent)
      }
      & > .absolute.z-50 [class*="shell-canvas"],
      & [class*="container/titlebar"],
      & [class*="container/titlebar"] > div:not(button):not([role="button"]),
      & .agy-user-bubble-frame{
        background-color:transparent!important
      }
      & .agy-sheet{
        border-color:transparent!important;
        box-shadow:none!important;
        border-top-left-radius:0!important
      }
      & .surface-composer .surface-composer-card,
      & .surface-composer.surface-composer-card,
      & .surface-composer > div:not(button):not([role="button"]):not([role="alert"]):not([role="status"]),
      & .surface-composer :is(div,form):has([contenteditable="true"],textarea){
        background-color:transparent!important;
        border-color:transparent!important;
        box-shadow:none!important;
        outline:none!important
      }
      & :is(.animate-overview-panel,[data-testid="overview-panel-host-sibling"],
          .agy-user-bubble,.agy-sidebar-row[data-selected="true"],.agy-card,[data-slot="card"]){
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 48%,transparent)!important;
        backdrop-filter:blur(16px) saturate(128%)!important
      }
      & :is(.agy-card,[data-slot="card"]){
        border-color:transparent!important;
        box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground,CanvasText) 9%,transparent)!important
      }
      & .animate-overview-panel{
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 57%,transparent)!important
      }
      & .surface-composer{
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) var(--agw-composer-opacity,48%),transparent)!important;
        backdrop-filter:var(--agw-composer-filter,blur(16px) saturate(128%))!important;
        border-color:transparent!important;
        outline:none!important;
        box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground,CanvasText) 9%,transparent)!important
      }
      & .surface-composer:focus-within{
        box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground,CanvasText) 18%,transparent)!important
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
      & pre:not(:has(> div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre))):not(:has(> div > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre))){
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 54%,transparent)!important;
        backdrop-filter:blur(14px) saturate(125%)!important;
        border-color:transparent!important;
        box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground,CanvasText) 9%,transparent)!important
      }
      & pre:has(> div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre)),
      & pre:has(> div > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre)){
        background-color:transparent!important;
        background-image:none!important;
        backdrop-filter:none!important;
        box-shadow:none!important
      }
      & div[class*="rounded-"]:not([class*="rounded-none"]):has(> pre),
      & div[class*="rounded-"]:not([class*="rounded-none"]):has(> div > pre),
      & div[class*="rounded-"]:not([class*="rounded-none"]):has(> div > div > pre),
      & pre > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre),
      & pre > div > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre),
      & [data-agw-code-card]{
        background-color:color-mix(in srgb,var(--card,var(--background,Canvas)) 54%,transparent)!important;
        backdrop-filter:blur(16px) saturate(130%)!important;
        border-color:transparent!important;
        box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--foreground,CanvasText) 9%,transparent)!important;
        & pre:not([data-agw-code-card]),
        & > div:not([data-agw-code-card]),
        & > header:not([data-agw-code-card]),
        & > div > div:has(pre,code):not([data-agw-code-card]){
          background-color:transparent!important;
          background-image:none!important;
          backdrop-filter:none!important;
          box-shadow:none!important
        }
        & .pointer-events-none.absolute{
          background-color:transparent!important;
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
        [data-slot="tooltip-content"],
        [data-agw-wallpaper-popup]
      ){
        background-color:rgba(255,255,255,.66)!important;
        backdrop-filter:blur(24px) saturate(180%)!important;
        box-shadow:inset 0 0 0 1px rgba(255,255,255,.72),0 10px 30px rgba(15,23,42,.11),0 0 0 1px rgba(15,23,42,.08)!important;
        &:is([data-agw-popup-host],:has([role="menu"],[role="listbox"],[role="dialog"],[role="tooltip"],[data-radix-menu-content],[data-radix-popover-content],[data-radix-hover-card-content],[data-radix-popper-content-wrapper],[data-agw-wallpaper-popup])){
          background-color:transparent!important;
          backdrop-filter:none!important;
          &::before{
            background-color:rgba(255,255,255,.66);
            backdrop-filter:blur(24px) saturate(180%)
          }
        }
      }
      & :is([role="dialog"],[role="alertdialog"],[data-slot="dialog-content"]){
        background-color:rgba(255,255,255,.76)!important;
        backdrop-filter:blur(24px) saturate(180%)!important;
        box-shadow:inset 0 0 0 1px rgba(255,255,255,.72),0 14px 38px rgba(15,23,42,.12),0 0 0 1px rgba(15,23,42,.08)!important
      }
      & [data-agw-wallpaper-glass]{
        background-color:rgba(255,255,255,.52)!important;
        backdrop-filter:blur(20px) saturate(180%)!important;
        box-shadow:inset 0 -1px rgba(15,23,42,.06)!important
      }
      & [data-agw-wallpaper-card]{
        background-color:rgba(255,255,255,.66)!important;
        backdrop-filter:blur(22px) saturate(180%)!important;
        border-color:transparent!important;
        box-shadow:inset 0 0 0 1px rgba(15,23,42,.09)!important
      }
      & [data-agw-wallpaper-host]{
        & > .agw-wallpaper-layer::before{
          content:"";position:absolute;inset:0;
          background:linear-gradient(180deg,rgba(255,255,255,.56),rgba(248,250,253,.50));pointer-events:none
        }
        & > .agw-wallpaper-layer::after{
          background:rgba(255,255,255,.32);
          backdrop-filter:blur(20px) saturate(180%);
          box-shadow:inset 0 -1px rgba(15,23,42,.06)
        }
        & :is(.animate-overview-panel,[data-testid="overview-panel-host-sibling"],.agy-user-bubble){
          background-color:rgba(255,255,255,.64)!important;
          backdrop-filter:blur(22px) saturate(180%)!important;
          border-color:transparent!important;
          box-shadow:inset 0 0 0 1px rgba(15,23,42,.08),0 4px 16px rgba(15,23,42,.05)!important
        }
        & :is(.agy-card,[data-slot="card"],
            pre:not(:has(> div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre))):not(:has(> div > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre))),
            .monaco-editor,.monaco-diff-editor,.cm-editor,
            div[class*="rounded-"]:not([class*="rounded-none"]):has(> pre),
            div[class*="rounded-"]:not([class*="rounded-none"]):has(> div > pre),
            div[class*="rounded-"]:not([class*="rounded-none"]):has(> div > div > pre),
            pre > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre),
            pre > div > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre),
            [data-agw-code-card]){
          background-color:rgba(255,255,255,.64)!important;
          backdrop-filter:blur(22px) saturate(180%)!important;
          border-color:transparent!important;
          box-shadow:inset 0 0 0 1px rgba(15,23,42,.09)!important
        }
        & :not(pre) > code:not([data-code]){
          background-color:rgba(255,255,255,.58)!important;
          box-shadow:inset 0 0 0 1px rgba(15,23,42,.08)!important
        }
        & div[class*="rounded-"]:not([class*="rounded-none"]):has(> pre),
        & div[class*="rounded-"]:not([class*="rounded-none"]):has(> div > pre),
        & div[class*="rounded-"]:not([class*="rounded-none"]):has(> div > div > pre),
        & pre > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre),
        & pre > div > div[class*="rounded-"]:not([class*="rounded-none"]):has(code,pre),
        & [data-agw-code-card]{
          & pre:not([data-agw-code-card]),
          & > div:not([data-agw-code-card]),
          & > header:not([data-agw-code-card]),
          & > div > div:has(pre,code):not([data-agw-code-card]){
            background-color:transparent!important;
            backdrop-filter:none!important;
            box-shadow:none!important
          }
        }
        & .surface-composer{
          background-color:color-mix(in srgb,#fff var(--agw-composer-opacity-light,63%),transparent)!important;
          backdrop-filter:var(--agw-composer-filter-light,blur(20px) saturate(180%))!important;
          border-color:transparent!important;
          outline:none!important;
          box-shadow:inset 0 0 0 1px rgba(15,23,42,.10)!important
        }
        & .surface-composer:focus-within{
          box-shadow:inset 0 0 0 1px rgba(15,23,42,.18)!important
        }
        & .bg-sidebar.h-full{
          background-color:rgba(255,255,255,.38)!important;
          backdrop-filter:blur(22px) saturate(180%)!important;
          box-shadow:inset -1px 0 rgba(15,23,42,.07)!important
        }
        & .agy-sidebar-raised[data-testid="new-conversation-button"]:hover,
        & .agy-sidebar-row:not([data-selected="true"]):hover{
          background-color:rgba(255,255,255,.44)!important
        }
        & .agy-sidebar-row[data-selected="true"]{
          background-color:rgba(255,255,255,.78)!important;
          box-shadow:inset 0 0 0 1px rgba(255,255,255,.70),0 0 0 1px rgba(15,23,42,.06),0 1px 3px rgba(15,23,42,.06)!important
        }
      }
    }
    :root[data-agw-wallpaper-active] [data-agw-wallpaper-host] [data-agw-code-clear][data-agw-code-clear][data-agw-code-clear][data-agw-code-clear][data-agw-code-clear]{
      background-color:transparent!important;
      background-image:none!important;
      backdrop-filter:none!important;
      box-shadow:none!important
    }`;
  const marks=new Set(), glassMarks=new Set(), cardMarks=new Set(), codeCardMarks=new Set(), codeClearMarks=new Set(), popupMarks=new Set(), popupHostMarks=new Set(), popupClearMarks=new Set(), shadowStyles=new Map();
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
    :host(:not([data-agw-wallpaper-card])),[data-diffs],[data-diffs-header],[data-code],[data-column-number],[data-gutter],pre{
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
    D.documentElement.style.removeProperty('--agw-composer-opacity-light');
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
  function clearCodeCard(n){
    n.removeAttribute('data-agw-code-card');
    codeCardMarks.delete(n);
  }
  function clearCodeClear(n){
    n.removeAttribute('data-agw-code-clear');
    codeClearMarks.delete(n);
  }
  function clearPopup(n){
    n.removeAttribute('data-agw-wallpaper-popup');
    popupMarks.delete(n);
  }
  function clearPopupHost(n){
    n.removeAttribute('data-agw-popup-host');
    popupHostMarks.delete(n);
  }
  function clearPopupClear(n){
    n.removeAttribute('data-agw-popup-clear');
    popupClearMarks.delete(n);
  }
  function allCornersRounded(css){
    return (parseFloat(css.borderTopLeftRadius)||0)>=3
      &&(parseFloat(css.borderTopRightRadius)||0)>=3
      &&(parseFloat(css.borderBottomLeftRadius)||0)>=3
      &&(parseFloat(css.borderBottomRightRadius)||0)>=3;
  }
  // Only clear large structural backgrounds and top page headers. Leave editors, bubbles, dialogs and cards alone.
  function surfaces(sheet, dark){
    const r=sheet.getBoundingClientRect(), selected=new Set(), selectedGlass=new Set(), selectedCards=new Set();
    const selectedCodeCards=new Set(), selectedCodeClear=new Set();
    const selectedPopups=new Set(), selectedPopupHosts=new Set(), selectedPopupClear=new Set();
    if(r.width<=0||r.height<=0)return;
    const title=sheet.querySelector('[class*="container/titlebar"]')||sheet.querySelector('header');
    const top=title?Math.min(70,Math.max(0,title.getBoundingClientRect().bottom-r.top)):0;
    const titleH=top||46;
    const height=titleH+'px';
    if(layer.style.getPropertyValue('--agw-title-height')!==height)layer.style.setProperty('--agw-title-height',height);
    const sideEl=sheet.querySelector('.bg-sidebar.h-full');
    const sideRect=sideEl?.getBoundingClientRect();
    const sideW=sideRect&&sideRect.width>1&&sideRect.left<=r.left+4?Math.max(0,Math.round(sideRect.right-r.left)):0;
    const sidePx=sideW+'px';
    if(layer.style.getPropertyValue('--agw-sidebar-width')!==sidePx)layer.style.setProperty('--agw-sidebar-width',sidePx);
    const check=n=>{
      if(!sheet.contains(n)||n===sheet||n===layer||n.dataset?.agwRoot)return;
      if(n.shadowRoot){
        syncShadow(n);
        const ncss=getComputedStyle(n);
        const p=n.parentElement;
        const pcss=p&&sheet.contains(p)&&p!==sheet?getComputedStyle(p):null;
        if(p&&pcss&&allCornersRounded(pcss)){
          selected.add(n);
          if(!selected.has(p)&&!selectedCards.has(p)&&(marks.has(p)||cardMarks.has(p)||isOpaqueColor(pcss.backgroundColor)))selectedCards.add(p);
        }else{
          const g=p&&pcss?p.parentElement:null;
          const gcss=g&&sheet.contains(g)&&g!==sheet?getComputedStyle(g):null;
          const nr=n.getBoundingClientRect();
          const gr=gcss?g.getBoundingClientRect():null;
          if(g&&gcss&&allCornersRounded(gcss)&&gr.height<=nr.height+160){
            selected.add(n);
            selected.add(p);
            if(!selected.has(g)&&!selectedCards.has(g))selectedCards.add(g);
          }else if(allCornersRounded(ncss)){
            if(p&&pcss&&(marks.has(p)||cardMarks.has(p)||isOpaqueColor(pcss.backgroundColor)))selected.add(p);
            selectedCards.add(n);
          }else{
            selected.add(n);
            if(p&&pcss&&!selected.has(p)&&!selectedCards.has(p)&&(marks.has(p)||cardMarks.has(p)||isOpaqueColor(pcss.backgroundColor)))selectedCards.add(p);
          }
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
      const isWindowTitle=b.top<=r.top+6&&b.bottom<=r.top+titleH+10&&b.height>=24&&b.width>=Math.min(200,r.width*.2)&&
        !n.querySelector(':scope > input, :scope > textarea');
      if(isWindowTitle){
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
      const isInlineCard=radius>=10&&allCornersRounded(css)&&hasFrame&&b.height>=52&&b.height<r.height*.65&&b.width>=Math.min(280,r.width*.24)&&
        !n.querySelector(':scope > input, :scope > textarea')&&
        !n.querySelector('.surface-composer');
      if(isInlineCard){
        selectedCards.add(n);
      }
    };
    const sampleYs=[
      r.top+Math.min(18,titleH*.4),
      r.top+Math.min(34,titleH*.75),
      ...[.06,.12,.24,.5,.72,.79,.85].map(fy=>r.top+r.height*fy)
    ];
    for(const y of sampleYs){
      if(y<=r.top||y>=r.bottom)continue;
      for(const fx of [.06,.25,.42,.58,.72,.85,.94]){
        for(const n of D.elementsFromPoint(r.left+r.width*fx,y)){
          if(n===sheet)break;
          check(n);
        }
      }
    }
    if(title){
      for(let cur=title;cur&&cur!==sheet&&sheet.contains(cur);cur=cur.parentElement)check(cur);
    }
    for(const n of sheet.querySelectorAll('diffs-container,[data-diffs]'))check(n);
    // Keep frosted glass aligned to the actual rounded card of code/command blocks so unrounded <pre>/wrapper corners and nested layers never bleed out.
    const clearCardInner=(rootCard)=>{
      const cr=rootCard.getBoundingClientRect();
      for(const d of rootCard.querySelectorAll('div,header,section,pre')){
        if(d.matches('button,[role="button"],[role="tooltip"],input,textarea,select'))continue;
        const dcss=getComputedStyle(d);
        const isOverlay=dcss.pointerEvents==='none'||dcss.position==='absolute'||dcss.position==='sticky';
        if(d.tagName==='PRE'||d.parentElement===rootCard||isOverlay||d.querySelector('pre,code')||d.getBoundingClientRect().width>=cr.width-24){
          selectedCodeClear.add(d);
        }
      }
    };
    for(const pre of sheet.querySelectorAll('pre')){
      if(!sheet.contains(pre)||pre.dataset?.agwRoot)continue;
      const pr=pre.getBoundingClientRect();
      if(pr.width<=0||pr.height<=0)continue;
      const pcss=getComputedStyle(pre);
      let innerCard=null;
      if(!allCornersRounded(pcss)){
        for(const child of pre.querySelectorAll(':scope > *, :scope > * > *')){
          if(child.tagName==='BUTTON'||child.tagName==='SVG')continue;
          const cr=child.getBoundingClientRect();
          if(cr.width>=pr.width*.7&&cr.height>=pr.height*.5&&cr.height>=28&&allCornersRounded(getComputedStyle(child))){
            innerCard=child;
            break;
          }
        }
      }
      if(innerCard){
        selectedCodeClear.add(pre);
        if(innerCard.parentElement&&innerCard.parentElement!==pre)selectedCodeClear.add(innerCard.parentElement);
        selectedCodeCards.add(innerCard);
        clearCardInner(innerCard);
        continue;
      }
      let card=null, cur=pre.parentElement;
      for(let depth=0;depth<6&&cur&&cur!==sheet&&sheet.contains(cur);depth++,cur=cur.parentElement){
        if(cur.tagName!=='DIV'&&cur.tagName!=='FIGURE'&&cur.tagName!=='SECTION')break;
        if(cur.matches('dialog,[role="dialog"],[role="alertdialog"],[role="menu"],.agy-user-bubble,.agy-user-bubble-frame,.animate-overview-panel,.surface-composer'))break;
        if(cur.querySelector('p,ul,ol,h1,h2,h3,h4,h5,h6,blockquote,table,hr'))break;
        if(selectedCodeCards.has(cur)||selectedCards.has(cur)||cur.matches('.agy-card,[data-slot="card"]')){
          card=cur;
          break;
        }
        const ccss=getComputedStyle(cur);
        if(allCornersRounded(ccss)){
          const cr=cur.getBoundingClientRect();
          if(cr.width>=pr.width-4&&cr.height<=pr.height+280)card=cur;
        }
      }
      if(card){
        selectedCodeCards.add(card);
        selectedCodeClear.add(pre);
        for(let n=pre.parentElement;n&&n!==card;n=n.parentElement)selectedCodeClear.add(n);
        clearCardInner(card);
        const cr=card.getBoundingClientRect();
        for(let anc=card.parentElement,d=0;d<2&&anc&&anc!==sheet;d++,anc=anc.parentElement){
          if(anc.tagName!=='DIV'&&anc.tagName!=='PRE')continue;
          if(anc.tagName!=='PRE'&&anc.matches(protectedSelector))break;
          const acss=getComputedStyle(anc);
          if(allCornersRounded(acss))continue;
          const ar=anc.getBoundingClientRect();
          if(ar.width<=cr.width+4&&ar.height<=cr.height+4){
            if(codeClearMarks.has(anc)||anc.tagName==='PRE'||String(anc.className||'').includes('rounded-')||isOpaqueColor(acss.backgroundColor)){
              selectedCodeClear.add(anc);
            }
          }
        }
      }
    }
    // Also clear inner layers/overlays on mono/command cards that don't use <pre>.
    for(const card of [...selectedCards, ...sheet.querySelectorAll('.agy-card,[data-slot="card"]')]){
      if(!sheet.contains(card)||selectedCodeCards.has(card))continue;
      if(card.matches('.animate-overview-panel,.surface-composer,.agy-user-bubble,.agy-user-bubble-frame'))continue;
      if(!card.querySelector('pre,code,[class*="font-mono"]'))continue;
      if(card.querySelector('p,ul,ol,h1,h2,h3,h4,h5,h6,blockquote,table,hr,input,textarea,select'))continue;
      clearCardInner(card);
    }
    // Deduplicate nested cards so a command/code block inside another frosted card never stacks two glass/shadow layers.
    for(const n of [...selectedCodeCards]){
      let hasOuter=false;
      for(let p=n.parentElement;p&&p!==sheet;p=p.parentElement){
        if(selectedCodeCards.has(p)||selectedCards.has(p)||p.matches('.agy-card,[data-slot="card"]')){hasOuter=true;break}
      }
      if(hasOuter){
        selectedCodeCards.delete(n);
        selectedCodeClear.add(n);
      }
    }
    for(const n of [...selectedCards]){
      let hasOuter=false;
      for(let p=n.parentElement;p&&p!==sheet;p=p.parentElement){
        if(selectedCodeCards.has(p)||selectedCards.has(p)||p.matches('.agy-card,[data-slot="card"]')){hasOuter=true;break}
      }
      if(hasOuter){
        selectedCards.delete(n);
        selectedCodeClear.add(n);
      }
    }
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
    // Detect floating dropdown menus, popovers, and nested submenus across portals (body / #root / fixed overlays).
    const popupSkipSel='button,[role="button"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"],[role="switch"],[role="tab"],[role="tablist"],dialog,[role="dialog"],[role="alertdialog"],input,textarea,select,a,svg,img,canvas,video,iframe,webview,pre,.monaco-editor,.cm-editor,.xterm';
    const popupRoleSel='[role="menu"],[role="listbox"],[data-radix-menu-content],[data-radix-popover-content],[data-radix-select-content],[data-radix-hover-card-content],[data-slot*="menu-content"],[data-slot*="sub-content"],[data-slot*="popover-content"],[data-slot*="select-content"]';
    const popperSel='[data-radix-popper-content-wrapper],[data-floating-ui-portal],[data-base-ui-positioner]';
    const isContainedIn=(child,parent)=>
      child.left>=parent.left-6&&child.right<=parent.right+6&&
      child.top>=parent.top-6&&child.bottom<=parent.bottom+6;
    const popupRoots=[];
    const rootEl=D.getElementById('root');
    for(const child of D.body?.children||[]){
      if(child.dataset?.agwRoot||child===sheet||child.contains(sheet))continue;
      if(['SCRIPT','STYLE','LINK','TEMPLATE','NOSCRIPT'].includes(child.tagName))continue;
      popupRoots.push(child);
    }
    if(rootEl&&rootEl!==sheet){
      for(const child of rootEl.children){
        if(child.dataset?.agwRoot||child===sheet||child.contains(sheet))continue;
        popupRoots.push(child);
      }
    }
    for(const elNode of sheet.querySelectorAll(popupRoleSel+','+popperSel+',[class*="fixed"],[style*="fixed"]')){
      if(elNode.dataset?.agwRoot)continue;
      if(elNode.closest('.surface-composer,.bg-sidebar.h-full,.animate-overview-panel,.agy-user-bubble,.monaco-editor,.cm-editor,.xterm,pre')&&!elNode.matches(popupRoleSel))continue;
      popupRoots.push(elNode);
    }
    const inspectPopupNode=(n, inHost)=>{
      if(!n||n.nodeType!==1||n.dataset?.agwRoot||n===sheet||n===layer)return;
      if(n.matches(popupSkipSel))return;
      if(n.closest('dialog,[role="dialog"],[role="alertdialog"]'))return;
      const b=n.getBoundingClientRect();
      if(b.width<72||b.height<28||b.width>=W.innerWidth*.92||b.height>=W.innerHeight*.92)return;
      const css=getComputedStyle(n);
      if(css.display==='none'||css.visibility==='hidden'||parseFloat(css.opacity)<=0.01||css.backgroundImage!=='none')return;
      const tracked=popupMarks.has(n)||popupClearMarks.has(n);
      if(!tracked&&!isOpaqueColor(css.backgroundColor))return;
      if(!tracked){
        const lum=colorLum(css.backgroundColor);
        if(!dark&&lum>=0&&lum<90)return;
        if(dark&&lum>210)return;
      }
      let parentPopup=null;
      for(let p=n.parentElement;p&&p!==D.body;p=p.parentElement){
        if(selectedPopups.has(p)){parentPopup=p;break}
      }
      const isRolePopup=n.matches(popupRoleSel);
      const hasFrame=css.boxShadow!=='none'||parseFloat(css.borderTopWidth)>0;
      const isFloating=css.position==='fixed'||css.position==='absolute';
      const isCardLike=isRolePopup||(allCornersRounded(css)&&hasFrame);
      if(parentPopup){
        const pr=parentPopup.getBoundingClientRect();
        const contained=isContainedIn(b,pr);
        const popper=n.closest(popperSel);
        const separatePopper=!!popper&&popper!==parentPopup.closest(popperSel);
        if(isRolePopup||(!contained&&isCardLike)||(separatePopper&&isCardLike)||(isFloating&&allCornersRounded(css)&&hasFrame)){
          selectedPopups.add(n);
          selectedPopupHosts.add(parentPopup);
        }else if(contained&&!isFloating&&!n.closest('button,[role="button"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"]')){
          if(b.width>=pr.width-20&&b.height>=pr.height-24)selectedPopupClear.add(n);
        }
        return;
      }
      if(inHost&&!isRolePopup&&!isFloating)return;
      if(isCardLike){
        selectedPopups.add(n);
      }
    };
    const seenPopupNodes=new Set();
    for(const pr of popupRoots){
      const inHost=sheet.contains(pr);
      if(!seenPopupNodes.has(pr)){seenPopupNodes.add(pr);inspectPopupNode(pr,inHost)}
      for(const n of pr.querySelectorAll('div,ul,nav,section,aside,[role="menu"],[role="listbox"]')){
        if(seenPopupNodes.has(n))continue;
        seenPopupNodes.add(n);
        inspectPopupNode(n,inHost);
      }
    }
    // A floating panel can temporarily obscure a sampling point.
    for(const n of marks) if(n.isConnected)check(n);
    for(const n of glassMarks) if(n.isConnected)check(n);
    for(const n of cardMarks) if(n.isConnected)check(n);
    for(const n of selectedCodeCards){
      selectedCodeClear.delete(n);
      selected.delete(n);
      selectedGlass.delete(n);
      selectedCards.delete(n);
    }
    for(const n of selectedCodeClear){
      selectedCards.delete(n);
      selectedGlass.delete(n);
    }
    for(const n of selectedPopups){
      selectedPopupClear.delete(n);
      selected.delete(n);
      selectedCards.delete(n);
      selectedGlass.delete(n);
    }
    for(const n of marks) if(!selected.has(n))clear(n);
    for(const n of glassMarks) if(!selectedGlass.has(n))clearGlass(n);
    for(const n of cardMarks) if(!selectedCards.has(n))clearCard(n);
    for(const n of codeCardMarks) if(!selectedCodeCards.has(n))clearCodeCard(n);
    for(const n of codeClearMarks) if(!selectedCodeClear.has(n))clearCodeClear(n);
    for(const n of popupMarks) if(!selectedPopups.has(n))clearPopup(n);
    for(const n of popupHostMarks) if(!selectedPopupHosts.has(n))clearPopupHost(n);
    for(const n of popupClearMarks) if(!selectedPopupClear.has(n))clearPopupClear(n);
    for(const n of selected)if(!marks.has(n)){
      n.setAttribute('data-agw-wallpaper-clear','');marks.add(n);
    }
    for(const n of selectedGlass)if(!glassMarks.has(n)){
      n.setAttribute('data-agw-wallpaper-glass','');glassMarks.add(n);
    }
    for(const n of selectedCards)if(!cardMarks.has(n)){
      n.setAttribute('data-agw-wallpaper-card','');cardMarks.add(n);
    }
    for(const n of selectedCodeCards)if(!codeCardMarks.has(n)){
      n.setAttribute('data-agw-code-card','');codeCardMarks.add(n);
    }
    for(const n of selectedCodeClear)if(!codeClearMarks.has(n)){
      n.setAttribute('data-agw-code-clear','');codeClearMarks.add(n);
    }
    for(const n of selectedPopups)if(!popupMarks.has(n)){
      n.setAttribute('data-agw-wallpaper-popup','');popupMarks.add(n);
    }
    for(const n of selectedPopupHosts)if(!popupHostMarks.has(n)){
      n.setAttribute('data-agw-popup-host','');popupHostMarks.add(n);
    }
    for(const n of selectedPopupClear)if(!popupClearMarks.has(n)){
      n.setAttribute('data-agw-popup-clear','');popupClearMarks.add(n);
    }
  }

  const norm=s=>({composerOpacity:48,composerBlur:16,autoUpdate:true,...s});
  let saved=norm(initial),draft={...saved},pending=null,working=false,gen=0;
  let updateInfo={status:'idle',currentVersion:'',latestVersion:'',url:'',message:'',noticeId:'',updatedFrom:'',...(initialUpdate||{})};
  let pendingAction=null, shownNoticeId='', toastTimer=0;
  let last=Date.now(),src='',raf=0;
  const anchor=root('button'),popup=root('settings');
  D.body.append(popup);
  anchor.style.cssText='display:flex;flex:none;margin-left:4px;color:inherit;-webkit-app-region:no-drag';
  const toolbar=anchor.attachShadow({mode:'open'}),ui=popup.attachShadow({mode:'open'});
  const openButton=el('button',toolbar);
  openButton.title='背景图设置';
  openButton.setAttribute('aria-label','背景图设置');
  svg(openButton,landscape,15,1.5);
  el('style',toolbar).textContent=`button{position:relative;display:grid;place-items:center;width:28px;height:28px;border:0;background:none;color:inherit;border-radius:999px;cursor:pointer;opacity:.55;transition:opacity .15s,background-color .15s}button:hover,button[aria-expanded=true]{background:color-mix(in srgb,currentColor 9%,transparent);opacity:.92}button[data-has-update=true]::after{content:"";position:absolute;top:5px;right:5px;width:5px;height:5px;border-radius:50%;background:#3b82f6}`;
  const panel=el('dialog',ui);
  panel.setAttribute('aria-label','背景图设置');
  el('style',ui).textContent=`
  *{box-sizing:border-box;font:inherit;color:inherit}
  dialog{--ink:#20222a;--dim:#656874;--line:rgba(15,23,42,.10);--tint:rgba(15,23,42,.05);--accent:#345bb8;--on:#fff;
    color:var(--ink);background:rgba(255,255,255,.92);backdrop-filter:blur(24px) saturate(180%);width:min(348px,calc(100vw - 24px));padding:18px 20px;
    font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei UI",sans-serif;margin:0;position:fixed;inset:auto;
    max-height:calc(100dvh - 24px);overflow:auto;border:1px solid var(--line);border-radius:18px;
    box-shadow:0 16px 48px rgba(15,23,42,.16),0 1px 5px rgba(15,23,42,.08);-webkit-app-region:no-drag;color-scheme:light}
  dialog.dark{--ink:#ebedf5;--dim:#acb0be;--line:rgba(255,255,255,.11);--tint:rgba(255,255,255,.07);--accent:#afc6ff;--on:#102649;background:rgba(32,34,41,.92);box-shadow:0 16px 52px rgba(0,0,0,.48),0 1px 5px rgba(0,0,0,.22);color-scheme:dark}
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
  .toast{--ink:#20222a;--dim:#656874;--line:rgba(15,23,42,.12);
    position:fixed;right:20px;bottom:20px;z-index:2147483647;width:min(300px,calc(100vw - 32px));
    padding:12px 15px;border-radius:14px;border:1px solid var(--line);color:var(--ink);
    background:rgba(255,255,255,.88);backdrop-filter:blur(22px) saturate(160%);
    box-shadow:0 12px 36px rgba(15,23,42,.16);font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei UI",sans-serif;
    -webkit-app-region:no-drag;display:flex;flex-direction:column;gap:3px;cursor:pointer}
  .toast.dark{--ink:#ebedf5;--dim:#acb0be;--line:rgba(255,255,255,.12);
    background:rgba(32,34,41,.84);box-shadow:0 14px 40px rgba(0,0,0,.45)}
  .toast[hidden]{display:none}
  .toast-title{font-weight:600;font-size:13px}
  .toast-desc{font-size:12px;color:var(--dim)}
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
  const toast=el('div',ui,'toast');
  toast.hidden=true;
  toast.title='点击关闭';
  toast.setAttribute('role','status');
  const toastTitle=el('div',toast,'toast-title');
  const toastDesc=el('div',toast,'toast-desc');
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
      const dark=isDarkTheme(host);
      D.documentElement.setAttribute('data-agw-theme',dark?'dark':'light');
      const lightComposerOpacity=draft.composerOpacity<=0?0:Math.round(Math.pow(draft.composerOpacity/100,.62)*100);
      D.documentElement.style.setProperty('--agw-composer-opacity',draft.composerOpacity+'%');
      D.documentElement.style.setProperty('--agw-composer-opacity-light',lightComposerOpacity+'%');
      D.documentElement.style.setProperty('--agw-composer-filter',draft.composerBlur?'blur('+draft.composerBlur+'px) saturate(128%)':'none');
      D.documentElement.style.setProperty('--agw-composer-filter-light',draft.composerBlur?'blur('+draft.composerBlur+'px) saturate(180%)':'none');
      const filters=[];
      if(draft.blur)filters.push('blur('+draft.blur+'px)');
      if(!dark)filters.push('brightness(1.08)','saturate(1.22)');
      image.style.filter=filters.length?filters.join(' '):'none';
      surfaces(host, dark);
    } else {
      layer.remove();clearHost();clearShadows();for(const n of marks)clear(n);for(const n of glassMarks)clearGlass(n);for(const n of cardMarks)clearCard(n);for(const n of codeCardMarks)clearCodeCard(n);for(const n of codeClearMarks)clearCodeClear(n);for(const n of popupMarks)clearPopup(n);for(const n of popupHostMarks)clearPopupHost(n);for(const n of popupClearMarks)clearPopupClear(n);
    }
    if(!toast.hidden)toast.classList.toggle('dark',isDarkTheme(host));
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
    const busyUp=updateInfo.status==='checking'||updateInfo.status==='updating'||updateInfo.status==='restarting';
    updateMsg.textContent=updateInfo.message||'通过 GitHub Release 自动更新';
    updateBtn.disabled=!!pending||busyUp;
    updateBtn.classList.toggle('accent',updateInfo.status==='available');
    if(updateInfo.status==='checking')updateBtn.textContent='检查中…';
    else if(updateInfo.status==='updating')updateBtn.textContent='更新中…';
    else if(updateInfo.status==='restarting')updateBtn.textContent='热重载中…';
    else if(updateInfo.status==='available')updateBtn.textContent=`更新到 v${updateInfo.latestVersion}`;
    else updateBtn.textContent='检查更新';
    if(updateInfo.status==='updated'&&updateInfo.noticeId&&shownNoticeId!==updateInfo.noticeId){
      shownNoticeId=updateInfo.noticeId;
      toast.classList.toggle('dark',isDarkTheme(host));
      toastTitle.textContent=`AntigravityWallpaper 已更新至 v${updateInfo.currentVersion||updateInfo.latestVersion}`;
      toastDesc.textContent=updateInfo.updatedFrom
        ?`v${updateInfo.updatedFrom} → v${updateInfo.currentVersion||updateInfo.latestVersion} · 已自动热重载生效`
        :'新版本已自动热重载生效';
      toast.hidden=false;
      clearTimeout(toastTimer);
      toastTimer=setTimeout(()=>{toast.hidden=true},5000);
    }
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
  toast.onclick=()=>{clearTimeout(toastTimer);toast.hidden=true};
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
  if(obsRoot)mo.observe(obsRoot,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-theme','data-state','hidden']});
  if(D.documentElement)mo.observe(D.documentElement,{attributes:true,attributeFilter:['class','data-theme']});
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  ro?.observe(D.documentElement);
  const watchdog=setInterval(()=>{
    if(Date.now()-last>25000)remove();
  },5000);
  function remove(){
    clearInterval(watchdog);clearTimeout(toastTimer);cancelAnimationFrame(raf);
    mo.disconnect();ro?.disconnect();
    ac.abort();gen++;
    for(const n of marks)clear(n);
    for(const n of glassMarks)clearGlass(n);
    for(const n of cardMarks)clearCard(n);
    for(const n of codeCardMarks)clearCodeCard(n);
    for(const n of codeClearMarks)clearCodeClear(n);
    for(const n of popupMarks)clearPopup(n);
    for(const n of popupHostMarks)clearPopupHost(n);
    for(const n of popupClearMarks)clearPopupClear(n);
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
