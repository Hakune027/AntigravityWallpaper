import {spawn,execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {discover} from './main.mjs';

export function executable(env=process.env,exists=existsSync){
  const locations=[
    env.LOCALAPPDATA && join(env.LOCALAPPDATA,'Programs','antigravity','Antigravity.exe'),
    env.ProgramFiles && join(env.ProgramFiles,'Antigravity','Antigravity.exe'),
    env.ProgramFiles && join(env.ProgramFiles,'Google','Antigravity','Antigravity.exe')
  ];
  const exe=locations.find(p=>p&&exists(p));
  if(!exe)throw Error('找不到 Antigravity.exe，请确认已安装 Windows 桌面版。');
  return exe;
}
export function running(){
  const ps=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  return execFileSync(ps,['-NoProfile','-NonInteractive','-Command',
    'if(Get-Process -Name Antigravity -ErrorAction SilentlyContinue){"yes"}else{"no"}'],
    {windowsHide:true,encoding:'utf8',timeout:10000}).trim()==='yes';
}
export async function ready(){
  try{await discover();return true}catch{return false}
}
export function start(exe,args){
  return new Promise((resolve,reject)=>{
    const child=spawn(exe,args,{detached:true,stdio:'ignore',windowsHide:false});
    child.once('error',reject);
    child.once('spawn',()=>{child.unref();resolve()});
  });
}
export async function launch({exe=executable(),probe=ready,isRunning=running,open=start,sleep=delay}={}){
  if(await probe()){
    await open(exe,[]);
    return 'reuse';
  }
  if(isRunning()){
    for(let i=0;i<3;i++){
      await sleep(800);
      if(await probe()){await open(exe,[]);return 'reuse'}
    }
    throw Error('AGY 已在运行但没有可用的本机接口。请保存工作并从托盘完全退出 AGY，再打开 AntigravityWallpaper。');
  }
  await open(exe,['--remote-debugging-address=127.0.0.1','--remote-debugging-port=0']);
  for(let i=0;i<30;i++){
    await sleep(700);
    if(await probe())return 'started';
  }
  throw Error('AGY 已启动，但未检测到本机接口。请检查 AGY 版本和启动状态。');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await launch()}catch(e){
    console.error(e.message);
    process.exitCode=1;
    if(process.stdin.isTTY){
      console.error('按 Enter 关闭。');
      process.stdin.once('data',()=>process.stdin.pause());
    }
  }
}
