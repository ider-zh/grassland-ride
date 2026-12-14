import {validPosition} from './circuit.js'
import {horses,riders,maxRideSpeed} from './cast.js'
import {valleyFloor,terrain,routeX,branchLane} from './route.js'
import {beyondEdge} from './ridgeline.js'
import type {TrackFrame} from './model.js'
const version='snowline/2';
const survey='summit-1';
const limit=180,capacity=10810;
const keys=(['s','x','speed','meters','t','hour','lean','yaw','fov'] as const);
const poseKeys=(['phase','seatHeight','seatRate','lean','leanRate','gesture','patStart','restTime'] as const);
function mix(x:number,y:number,r:number){return x+(y-x)*r;}
const isNumber=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const record=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null;
const bounded=(x:unknown,limit:number)=>isNumber(x)&&Math.abs(x)<limit;
const vector=(a:unknown,extended:boolean)=>Array.isArray(a)&&a.length===3&&a.every((x,i)=>bounded(x,extended&&!i?1650:500));
const weather=new Set(['auto','sun','breeze','rain','cloud','mist','snow','clear','night']);
function valid(f:unknown,modern:boolean):f is TrackFrame{
  if(!record(f)||!record(f.pose))return false;
  const p=f.pose,extended=f.trail!==undefined;
  if(extended&&(!modern||!isNumber(f.x)||!isNumber(f.s)||!validPosition(f.trail,f.x,f.s)))return false;
  return poseKeys.every(k=>bounded(p[k],1e7))&&bounded(p.seatRate,10)&&bounded(p.seatHeight,4)&&bounded(p.leanRate,20)
    &&(p.spur===undefined||isNumber(p.spur)&&Math.abs(p.spur)<=1)
    &&(p.pressure===undefined||isNumber(p.pressure)&&p.pressure>=0&&p.pressure<=1)
    &&(p.leap===undefined||isNumber(p.leap)&&p.leap>=0&&p.leap<=1)
    &&[f.stokedAt,f.calledAt].every(value=>value===undefined||bounded(value,1e7))
    &&isNumber(f.s)&&f.s>=-40&&f.s<(extended?8900:8450)&&bounded(f.x,extended?1520:220)&&bounded(f.yaw,7)&&bounded(f.meters,1e8)
    &&isNumber(f.speed)&&f.speed>=0&&f.speed<=maxRideSpeed&&isNumber(f.t)&&f.t>=0&&f.t<1e7
    &&isNumber(f.hour)&&f.hour>=0&&f.hour<=24&&bounded(f.lean,2)
    &&isNumber(f.fov)&&f.fov>5&&f.fov<110&&isNumber(f.gait)&&Number.isInteger(f.gait)&&f.gait>=-1&&f.gait<=3
    &&(f.cameraCut===undefined||typeof f.cameraCut==='boolean')
    &&typeof f.weather==='string'&&weather.has(f.weather)&&vector(f.eye,extended)&&vector(f.target,extended)
    &&horses.some(h=>h.id===f.horse)&&riders.some(r=>r.id===f.rider);
}
function liftLegacyTake(f:TrackFrame){
  if(f.s<=5730||f.s>=6350)return;
  const {s,x,eye,target}=f,center=routeX(s),lane=branchLane(s);
  // A free ride on the old valley floor can now lie on the far side of
  // a precipice. Return that take to the nearest usable riding surface.
  if(beyondEdge(s,x-center,lane)){
    f.x=Math.abs(x-center-lane)<Math.abs(x-center)?center+lane:center;
  }
  const dy=terrain(f.x,s)-valleyFloor(x,s);
  for(const p of [eye,target]){p[0]+=f.x-x;p[1]+=dy;}
  eye[1]=Math.max(eye[1],terrain(eye[0],s-eye[2])+.42);
}
export class Journey {
  frames:TrackFrame[]=[];
  get duration(){const f=this.frames;return f.length?f[f.length-1].t-f[0].t:0;}
  clear(){this.frames=[];}
  needsFrame(t:number){return !this.frames.length||t-this.frames[this.frames.length-1].t>=1/60-1e-6;}
  add(frame:TrackFrame){
    this.frames.push(frame);
    while(this.frames.length>capacity||this.duration>limit+.04)this.frames.shift();
  }
  clip(seconds:number){
    const end=this.frames[this.frames.length-1]?.t??0;
    return this.frames.filter(f=>f.t>=end-seconds-.0001);
  }
  serialize(seconds:number){return JSON.stringify({version,survey,frames:this.clip(seconds)});}
  load(text:string){
    const data:unknown=JSON.parse(text);
    if(!record(data)||data.version!==version||(data.survey!==undefined&&data.survey!=='ridge-1'&&data.survey!==survey)||
      !Array.isArray(data.frames)||data.frames.length<2||
      data.frames.length>capacity)throw new Error('无法识别轨迹版本');
    const parsed:TrackFrame[]=[];
    for(const frame of data.frames){
      if(!valid(frame,data.survey===survey)||frame.t<=(parsed.at(-1)?.t??-1)||frame.t-(parsed[0]?.t??frame.t)>limit+.1)
        throw new Error('轨迹数据不完整');
      if(!data.survey)liftLegacyTake(frame);
      parsed.push(frame);
    }
    this.frames=parsed;
  }
}
export function sample(frames:TrackFrame[],offset:number):TrackFrame{
  const t=frames[0].t+offset;
  let lo=0,hi=frames.length-1;
  if(t<=frames[lo].t)return frames[lo];
  if(t>=frames[hi].t)return frames[hi];
  while(hi-lo>1){
    const i=(lo+hi)>>1;
    if(frames[i].t>t)hi=i;else lo=i;
  }
  const a=frames[lo],b=frames[hi],r=(t-a.t)/(b.t-a.t);
  if(Math.abs(b.t-t)<1e-8)return b;
  if(Math.abs(t-a.t)<1e-8)return a;
  // A hard cut on the trail must never interpolate through the terrain.
  if(Math.abs(a.s-b.s)>2||Math.abs(a.x-b.x)>2)return {...a,t};
  const result={...a,pose:{...a.pose}};
  for(const k of keys)result[k]=mix(a[k],b[k],r);
  if(a.trail&&b.trail){
    const left=a.trail,right=b.trail;
    result.trail=left.leg===right.leg&&left.lap===right.lap?
      {...left,along:mix(left.along,right.along,r),offset:mix(left.offset,right.offset,r)}:
      (r<.5?left:right);
  }
  result.yaw=a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*r;
  if(Math.abs(a.hour-b.hour)>12)result.hour=(24+mix(a.hour,b.hour+(a.hour>b.hour?24:-24),r))%24;
  if(Math.abs(b.pose.restTime-a.pose.restTime)<1)result.pose.restTime=mix(a.pose.restTime,b.pose.restTime,r);
  result.pose.phase=(mix(a.pose.phase,b.pose.phase+(b.pose.phase<a.pose.phase?1:0),r))%1;
  if(a.pose.spur!==undefined||b.pose.spur!==undefined)result.pose.spur=mix(a.pose.spur??0,b.pose.spur??0,r);
  if(a.pose.pressure!==undefined||b.pose.pressure!==undefined)result.pose.pressure=mix(a.pose.pressure??0,b.pose.pressure??0,r);
  if(a.pose.leap!==undefined||b.pose.leap!==undefined)result.pose.leap=mix(a.pose.leap??0,b.pose.leap??1,r);
  const cut=b.cameraCut||a.eye.some((x,i)=>Math.abs(x-b.eye[i])>1.9);
  if(cut)result.fov=a.fov;
  delete result.cameraCut;
  result.eye=a.eye.map((x,i)=>mix(x,b.eye[i],cut?0:r));
  result.target=a.target.map((x,i)=>mix(x,b.target[i],cut?0:r));
  return result;
}
