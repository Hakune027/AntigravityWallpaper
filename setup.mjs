import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,chmodSync,mkdirSync,copyFileSync,mkdtempSync,rmSync,lstatSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {homedir,tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {executable} from './sidecars/wallpaper/launch.mjs';
import {id,portFiles} from './sidecars/wallpaper/main.mjs';
import {applyUpdate,checkForUpdate,getCurrentVersion,getRepo,PLUGIN_FILES} from './sidecars/wallpaper/updater.mjs';

const source=dirname(fileURLToPath(import.meta.url));
const installed=join(homedir(),'.gemini','config','plugins',id);
const files=PLUGIN_FILES;
const launcherMarker='# AntigravityWallpaper launcher';

export function checkNodeVersion(version=process.versions.node){
  const [major,minor]=version.split('.').map(Number);
  if(major<22 || (major===22 && minor<13)){
    throw Error(`需要 Node.js 22.13 或更高版本，当前版本为 ${version}`);
  }
}

function agy(...args){
  const candidates=process.platform==='win32' ? ['agy.exe','agy.cmd','agy'] : ['agy'];
  let lastErr;
  for(const bin of candidates){
    try{
      const isCmd=process.platform==='win32' && bin.endsWith('.cmd');
      if(isCmd){
        return execFileSync(process.env.ComSpec || 'cmd.exe',['/d','/s','/c',bin,'plugin',...args],{stdio:'inherit'});
      }
      return execFileSync(bin,['plugin',...args],{stdio:'inherit'});
    }catch(e){
      if(e?.code==='ENOENT' || (bin==='agy.cmd' && e?.status)){lastErr=e;continue}
      throw e;
    }
  }
  throw lastErr || Error('找不到 agy 命令，请确认已安装 Antigravity 并将其加入 PATH。');
}

function shellQuote(value){
  return `'${String(value).replace(/'/g,`'"'"'`)}'`;
}

function shortcut(remove){
  const launchScript=join(installed,'sidecars','wallpaper','launch.mjs');
  if(process.platform==='win32'){
    const script=[
      "$ErrorActionPreference='Stop'",
      "$path=Join-Path ([Environment]::GetFolderPath('Programs')) 'AntigravityWallpaper.lnk'",
      "$link=(New-Object -ComObject WScript.Shell).CreateShortcut($path)",
      "$arguments='\"'+$env:AW_SCRIPT+'\"'",
      "if((Test-Path -LiteralPath $path) -and $link.Arguments -ne $arguments){throw 'Shortcut name already in use'}",
      remove ? "if(Test-Path -LiteralPath $path){Remove-Item -LiteralPath $path}" :
      "$link.TargetPath=$env:AW_NODE;$link.Arguments=$arguments;$link.WorkingDirectory=Split-Path $env:AW_SCRIPT;$link.IconLocation=$env:AW_EXE+',0';$link.Save()"
    ];
    execFileSync(join(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',script.join('\n')],
      {windowsHide:true,stdio:'inherit',env:{...process.env,AW_EXE:remove?'':executable(),
        AW_NODE:process.execPath,AW_SCRIPT:launchScript}});
    return 'Windows 开始菜单 · AntigravityWallpaper';
  }
  if(process.platform==='darwin'){
    const dir=join(homedir(),'Applications');
    const path=join(dir,'AntigravityWallpaper.command');
    if(existsSync(path)){
      const content=readFileSync(path,'utf8');
      if(!content.includes(launcherMarker))throw Error('启动入口文件已被其他程序占用: '+path);
    }
    if(remove){
      if(existsSync(path))rmSync(path);
      return path;
    }
    mkdirSync(dir,{recursive:true});
    const content=[
      '#!/bin/sh',
      launcherMarker,
      `exec ${shellQuote(process.execPath)} ${shellQuote(launchScript)} "$@"`
    ].join('\n')+'\n';
    writeFileSync(path,content,'utf8');
    chmodSync(path,0o755);
    return path;
  }
  if(process.platform==='linux'){
    const dir=join(process.env.XDG_DATA_HOME || join(homedir(),'.local','share'),'applications');
    const path=join(dir,'antigravity-wallpaper.desktop');
    if(existsSync(path)){
      const content=readFileSync(path,'utf8');
      if(!content.includes(launcherMarker))throw Error('启动入口文件已被其他程序占用: '+path);
    }
    if(remove){
      if(existsSync(path))rmSync(path);
      return path;
    }
    mkdirSync(dir,{recursive:true});
    const execLine=`"${process.execPath.replace(/"/g,'\\"')}" "${launchScript.replace(/"/g,'\\"')}" %U`;
    const content=[
      launcherMarker,
      '[Desktop Entry]',
      'Type=Application',
      'Name=AntigravityWallpaper',
      'Comment=Launch Antigravity with wallpaper support',
      `Exec=${execLine}`,
      `Icon=${join(installed,'logo.svg')}`,
      'Terminal=false',
      'Categories=Development;Utility;'
    ].join('\n')+'\n';
    writeFileSync(path,content,'utf8');
    chmodSync(path,0o755);
    return path;
  }
  throw Error('暂不支持当前操作系统: '+process.platform);
}

function install(){
  checkNodeVersion();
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
    const entry=shortcut(false);
    console.log('已安装。请通过以下入口打开 AntigravityWallpaper：'+entry);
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
  console.log('已卸载 AntigravityWallpaper，并清除启动入口、个人设置和壁纸副本。');
}

async function update(){
  checkNodeVersion();
  const currentVersion=existsSync(join(installed,'plugin.json'))
    ? getCurrentVersion(installed)
    : getCurrentVersion(source);
  const repo=getRepo();
  console.log(`正在从 GitHub Release (${repo}) 检查更新，当前版本 v${currentVersion}…`);
  const rel=await checkForUpdate({repo,currentVersion});
  if(!rel.hasUpdate){
    console.log(`当前已是最新版本 (v${currentVersion})。`);
    return;
  }
  console.log(`发现新版本 v${rel.latestVersion}，正在下载并校验…`);
  if(!existsSync(installed)){
    throw Error('尚未安装插件，请先运行 node setup.mjs install');
  }
  agy('disable',id);
  try{
    const res=await applyUpdate(rel,{targetDir:installed,currentVersion,validate:true});
    console.log(`已更新到 v${res.version}（共更新 ${res.files.length} 个文件）。`);
  }finally{
    agy('enable',id);
  }
  shortcut(false);
}

function check(){
  console.log('平台:', process.platform, process.arch);
  console.log('Node.js:', process.versions.node);
  try{
    checkNodeVersion();
    console.log('Node 版本检查: 通过');
  }catch(e){
    console.log('Node 版本检查: 失败 -', e.message);
  }
  try{
    console.log('Antigravity 路径:', executable());
  }catch(e){
    console.log('Antigravity 路径: 未找到 -', e.message);
  }
  console.log('插件目录:', installed, existsSync(installed) ? '(已安装)' : '(未安装)');
  console.log('候选 DevToolsActivePort:');
  for(const p of portFiles()){
    console.log('  -', p, existsSync(p) ? '(存在)' : '(不存在)');
  }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!['win32','darwin','linux'].includes(process.platform))throw Error('仅支持 Windows、macOS 和 Linux');
  const action=process.argv[2]||'install';
  if(action==='install')install();
  else if(action==='uninstall')uninstall();
  else if(action==='update')await update();
  else if(action==='check')check();
  else throw Error('用法  node setup.mjs [install|update|uninstall|check]');
}
