import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,mkdirSync,copyFileSync,mkdtempSync,rmSync,lstatSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {homedir,tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {executable} from './sidecars/wallpaper/launch.mjs';
import {id} from './sidecars/wallpaper/main.mjs';

const source=dirname(fileURLToPath(import.meta.url));
const installed=join(homedir(),'.gemini','config','plugins',id);
const files=['logo.svg','plugin.json',...['sidecar.json','view.mjs','main.mjs','launch.mjs'].map(x=>'sidecars/wallpaper/'+x)];
const agy=(...args)=>execFileSync('agy.exe',['plugin',...args],{stdio:'inherit'});
function shortcut(remove){
  const script=[
    "$ErrorActionPreference='Stop'",
    "$path=Join-Path ([Environment]::GetFolderPath('Programs')) 'AntigravityWallpaper.lnk'",
    "$link=(New-Object -ComObject WScript.Shell).CreateShortcut($path)",
    "$arguments='\"'+$env:AW_SCRIPT+'\"'",
    "if((Test-Path -LiteralPath $path) -and $link.Arguments -ne $arguments){throw 'Shortcut name already in use'}",
    remove ? "if(Test-Path -LiteralPath $path){Remove-Item -LiteralPath $path}" :
    "$link.TargetPath=$env:AW_NODE;$link.Arguments=$arguments;$link.WorkingDirectory=Split-Path $env:AW_SCRIPT;$link.IconLocation=$env:AW_EXE+',0';$link.Save()"
  ];
  execFileSync(join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-Command',script.join('\n')],
    {windowsHide:true,stdio:'inherit',env:{...process.env,AW_EXE:remove?'':executable(),
      AW_NODE:process.execPath,AW_SCRIPT:join(installed,'sidecars','wallpaper','launch.mjs')}});
}
function install(){
  executable();
  const stage=mkdtempSync(join(tmpdir(),'AntigravityWallpaper-'));
  try{
    mkdirSync(join(stage,'sidecars','wallpaper'),{recursive:true});
    for(const f of files)copyFileSync(join(source,f),join(stage,f));
    agy('validate',stage,'--strict');
    if(existsSync(installed)){
      if(JSON.parse(readFileSync(join(installed,'plugin.json'),'utf8')).name!==id)
        throw Error('安装目录已被其他插件占用');
      agy('disable',id);
      try{for(const f of files)copyFileSync(join(stage,f),join(installed,f))}
      finally{agy('enable',id)}
    }else agy('install',stage);
    for(const f of files)if(!readFileSync(join(installed,f)).equals(readFileSync(join(stage,f))))throw Error('安装校验失败 '+f);
    shortcut(false);
    console.log('已安装。请从开始菜单打开 AntigravityWallpaper。');
  }finally{rmSync(stage,{recursive:true,force:true})}
}
function removePersonalData(kind){
  const home=realpathSync.native(homedir());
  let target=home;
  for(const part of ['.gemini','antigravity',kind,id]){
    target=join(target,part);
    const info=lstatSync(target,{throwIfNoEntry:false});
    if(!info)return;
    if(!info.isDirectory() || info.isSymbolicLink() || realpathSync.native(target)!==target)
      throw Error('为防止误删，已跳过异常路径 '+target);
  }
  rmSync(target,{recursive:true,maxRetries:6,retryDelay:250});
}
function uninstall(){
  if(existsSync(installed)){
    if(JSON.parse(readFileSync(join(installed,'plugin.json'),'utf8')).name!==id)
      throw Error('安装目录已被其他插件占用');
    agy('uninstall',id);
    if(existsSync(installed))throw Error('插件仍在安装目录中，未清除个人数据');
  }
  const failures=[];
  for(const task of [()=>shortcut(true),()=>removePersonalData('plugin_data'),()=>removePersonalData('sidecar_data')]){
    try{task()}catch(e){failures.push(e.message)}
  }
  if(failures.length)throw Error('清理未完成，请检查以下错误后重新运行卸载命令\n'+failures.join('\n'));
  console.log('已卸载 AntigravityWallpaper，并清除快捷方式、个人设置和壁纸副本。');
}
if(process.platform!=='win32')throw Error('仅支持 Windows');
const action=process.argv[2]||'install';
if(action==='install')install();
else if(action==='uninstall')uninstall();
else throw Error('用法  node setup.mjs [install|uninstall]');
