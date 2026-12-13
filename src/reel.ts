import {exportMovie} from './movie.js';
import {download} from './postcards.js';
import {Journey,sample} from './recording.js';
import {toast} from './journal.js';

import {byId as el,field,input} from './dom.js'
import type {MovieFrame} from './movie.js'
import type {TrackFrame} from './model.js'
export interface ExportSize{width:number;height:number}
interface Playback{
  controller:AbortController|null; frames:TrackFrame[];seconds:number;at:number;director:boolean;step:number;result?:MovieFrame
}
interface ReelControls{
  canvas:HTMLCanvasElement;journey:Journey;music():boolean
  begin(f:TrackFrame,size:ExportSize|null):void
  frame(f:TrackFrame,dt:number,director:boolean,drawFrame:boolean,offline:boolean):MovieFrame
  render():void;restore():void
}
export function createReel({canvas,begin,frame,restore,journey,music,render}:ReelControls){
  const panel=el('watch'),label=panel.querySelector('span')!;
  let playback:Playback|null=null,imported:Journey|null=null;
  const length=()=>+field('durationPick').value;
  const current=()=>imported??journey;
  function close(){
    if(!playback)return;
    panel.hidden=true;document.body.classList.remove('screening');
    playback=null;restore();
  }
  function stop(){
    if(playback?.controller)playback.controller.abort();
    else close();
  }
  // Offline and real-time playback sample the exact same 60 Hz sequence,
  // including skipped display frames. A zero-time redraw never advances physics.
  function draw(offset:number){
    const p=playback
    if(!p)throw Error('No active playback')
    let contacts=0
    const last=Math.floor(offset*60+1e-7)
    for(;p.step<=last;p.step++){
      p.result=frame(sample(p.frames,p.step/60),p.step===0?0:1/60,p.director,false,p.controller!=null)
      contacts+=p.result.impacts
    }
    if(!p.result)throw Error('Empty playback')
    render()
    p.at=offset
    return {...p.result,impacts:contacts}
  }
  function tick(dt:number){
    if(!playback||playback.controller)return;
    const {seconds,at}=playback;
    if(at>=seconds){close();return;}
    draw(Math.min(at+dt,seconds));
    label.textContent='回忆　'+at.toFixed(1)+' / '+seconds.toFixed(1)+' s';
  }
  async function play(encode:boolean){
    if(playback)return;
    const frames=current().clip(length());
    const seconds=frames.length>1?frames[frames.length-1].t-frames[0].t:0;
    if(seconds<.3){toast('先骑上一小段，再来回看');return;}
    const height=+field('pixels').value,width=height*16/9,fps=+field('fps').value;
    const controller=encode?new AbortController():null;
    playback={controller,frames,seconds,at:0,step:0,director:field('edit').value==='director'};
    panel.hidden=false;label.textContent=encode?'正在准备影片…':'回忆';
    document.body.classList.add('screening');
    try{
      begin(frames[0],encode?{width,height}:null);
      if(controller){
        const blob=await exportMovie({canvas,seconds,width,height,fps,frame:i=>draw(i/fps),
          progress:p=>label.textContent='正在导出 '+height+'p　'+Math.round(p*100)+'%',
          signal:controller.signal,music:music()});
        download(blob,'风过雪岭-'+height+'p.webm');toast('影片已导出');close();
      }else draw(0);
    }catch(err){
      close();
      if(!(err instanceof DOMException&&err.name==='AbortError')){toast('无法导出或播放　'+String(err));console.error(err);}
    }
  }
  el('review').onclick=()=>play(false);
  el('encode').onclick=()=>play(true);
  el('stopScreen').onclick=stop;
  el('saveRide').onclick=()=>{
    if(!current().duration){toast('还没有可保存的轨迹');return;}
    download(new Blob([current().serialize(length())],{type:'application/json'}),'风过雪岭-轨迹.json');
  };
  el('openRide').onclick=()=>{
    if(imported){imported=null;el('openRide').textContent='读取轨迹';showDuration();return;}
    el('rideFile').click();
  };
  function showDuration(){el('duration').textContent=(imported?'文件　':'')+current().duration.toFixed(1)+' 秒可用';}
  input('rideFile').onchange=async()=>{
    const file=input('rideFile').files?.[0];if(!file)return;
    try{
      if(file.size>12*1024*1024)throw new Error('轨迹文件过大');
      const tape=new Journey();tape.load(await file.text());
      imported=tape;el('openRide').textContent='使用当前轨迹';showDuration();
    }catch{toast('无法读取此轨迹');}
    finally{input('rideFile').value='';}
  };
  if(!window.AudioEncoder)el('movieNote').textContent='此浏览器导出无声 WebM。逐帧渲染需要时间。';
  return {stop,tick,get active(){return !!playback;},get duration(){return current().duration;}};
}
