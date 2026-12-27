import {arcAt,arcOf,gate,circuitLength,placeRoad,cornerSpeed,projectRoad,setRoad,type Leg} from './circuit.js';
import {guide,type Assist} from './guidance.js';
import {bells,branchReach,crest,startFlags,crossFlags,flagGates,ribbonLane,overlook} from './ridgeline.js';
import {routeX,terrain,passable,finish,isWet,branchLane} from './route.js';
import {fastRun,type Sprint} from './sprint.js';

export const gaits=['驻足','慢步','小跑','奔跑','快跑'];
export const rates=[0,1.65,3.75,7.4,fastRun];
// The title and first playable stretch share this piece of clear verge.
// Match position, tangent and curvature at both ends, independent of speed.
const vergeEnd=9;
function line(s:number,chimes:boolean,verge:boolean,vista=false){
  if(!verge)return routeX(s)+(chimes?branchLane(s)+(vista?ribbonLane(s):0):0);
  const u=Math.min(1,Math.max(0,s/vergeEnd));
  return routeX(s)-2*(1-u*u*u*(10+u*(6*u-15)));
}
const tangent=(s:number,chimes:boolean,verge:boolean,vista=false)=>-Math.atan(line(s+.5,chimes,verge,vista)-line(s-.5,chimes,verge,vista));
export const angleDelta=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
export function startAt(s=0,speed=0,via?:'chimes'|'verge'|'flags'|'overlook'){
  const vista=via==='overlook'&&s>=crest.at&&s<overlook.end;
  const chimes=via==='chimes'&&s>=crest.at&&s<bells.station+branchReach||vista;
  const verge=via==='verge'&&s>=0&&s<vergeEnd;
  const flags=via==='flags'&&s>=crest.at&&s<flagGates[0].s?startFlags():undefined;
  const x=line(s,chimes,verge,vista);
  const p={flags,overlook:vista,viewed:false,leg:'valley' as Leg,along:s,offset:x-routeX(s),lap:0,x,s,chimes,verge,yaw:tangent(s,chimes,verge,vista),speed,turn:0,
    assist:'none' as Assist,leap:0,manual:false,auto:true,blocked:false};
  if(s>=finish)placeRoad(p,arcAt(s));
  return p;
}
export type PathState = ReturnType<typeof startAt>;
const turnRate=(v:number)=>Math.max(.76,1.66-.073*v);

// Retain the previous arc while steering, including on a lower switchback
// that is closer in plan view to a different part of the same mountain.
function locate(p:PathState){
  if(p.auto)return;
  const at=arcOf(p),{x,s}=p;
  if(p.leg==='valley'&&s>=finish){
    const road=projectRoad(x,s,0);
    if(road&&road.distance<36){setRoad(p,road.at,road.offset);return;}
  }else if(p.leg!=='valley'){
    const road=projectRoad(x,s,at);
    if(at>circuitLength-30&&s>=gate&&Math.abs(x-routeX(s))<44)p.lap++;
    else if(at>30||s>=finish){
      if(road){setRoad(p,road.at,road.offset);return;}
    }
  }
  p.leg='valley';p.along=p.s;p.offset=p.x-routeX(p.s);
}

// While the reins are held the player chooses the direction. Project the
// current steering response on a short arc and gather before its first
// obstruction. Shorter steps tighten the turn without reversing the input.
function turningSpeed(p:PathState,steer:number,v:number){
  const limit=.52+v*.18+v*v/21,rate=steer*turnRate(v);
  let x=p.x,s=p.s;
  const stride=Math.min(.29,Math.max(.065,v*.08));
  for(let d=0;d<limit;d+=stride){
    const t=(d+stride*.5)/Math.max(v,.5);
    const yaw=p.yaw-rate*t-(p.turn-rate)*(1-Math.exp(-6.8*t))/6.8;
    x-=stride*Math.sin(yaw);s+=stride*Math.cos(yaw);
    if(!passable(x,s,.055)){
      const free=Math.max(0,d-.12);
      return Math.min(v,free*2.85,Math.sqrt(21*free));
    }
  }
  return v;
}
export function travel(p:PathState,dt:number,gait:number,steer:number,film:boolean,sprint?:Sprint){
  if(!dt)return 0;
  const gateInput=p.flags?steer:0;
  if(p.flags)steer=0;
  if(steer){p.auto=false;p.chimes=false;p.overlook=false;p.verge=false;}
  if(sprint?.active&&(gait!==3||film||p.blocked))sprint.cancel();
  const {x,s,yaw}=p;
  const slope=gradient(x,s,yaw);
  const terrainFactor=film?1:Math.max(.61,1-.95*Math.max(0,slope)-(isWet(terrain(x,s),s,x)?.17:0));
  const burst=gait===3&&!film&&sprint?.active;
  const target=(burst?fastRun+(sprint.horse.sprint.peak-fastRun)*(1-.42*Math.abs(steer)):rates[gait+1])*terrainFactor;
  // Ease out of rest, and gather sooner when a rider drops a gait.
  const response=burst?6.4:p.speed>fastRun+.01?3.4:!target?3.1:
    !film&&!p.chimes&&p.speed>target+.35?2.25:1.7;
  const approach=target+(p.speed-target)*Math.exp(-dt*response);
  // Compress for a tenth of a second, then push off. Scale the launch
  // with the mount's speed range, retaining a rolling start from rest.
  const drive=burst?(sprint.horse.sprint.peak-fastRun)*(2.95+1.55*sprint.cue):0;
  const launch=!film&&!p.chimes&&p.speed<1.65?Math.min(approach,p.speed+dt*(2.25+2.8*p.speed)):approach;
  const intent=burst?Math.min(approach,p.speed+dt*drive):launch;
  const limit=p.auto&&p.leg!=='valley'?cornerSpeed(arcOf(p)):Infinity;
  const v=steer&&gait>=0&&!p.leap?turningSpeed(p,steer,intent):Math.min(limit,intent);
  const step=(v<.04&&target===0?0:v)*dt;
  let distance=step;
  if(p.auto){
    let beyond=step
    if(p.leg==='valley'){
      const forward=Math.cos(p.flags?p.yaw:tangent(s,p.chimes,p.verge,p.overlook))
      const toFire=(finish-s)/forward
      beyond=step-toFire
      p.s=Math.min(finish,s+forward*step)
      if(p.s>=bells.station+branchReach)p.chimes=false
      if(p.s>=vergeEnd)p.verge=false
      if(p.s>=overlook.end)p.overlook=false
      p.x=line(p.s,p.chimes,p.verge,p.overlook);p.yaw=tangent(p.s,p.chimes,p.verge,p.overlook)
      if(p.flags){
        crossFlags(p.flags,s,p.s,gateInput)
        p.x+=p.flags.lane
        p.yaw=-Math.atan(routeX(p.s+.5)-routeX(p.s-.5)+p.flags.slope)
        if(p.s>flagGates[2].s+34)p.flags=undefined
      }
      p.along=p.s;p.offset=p.x-routeX(p.s)
    }
    if(beyond>=0){
      const at=arcOf(p)+beyond
      if(at<circuitLength)placeRoad(p,at)
      else{
        p.lap++;p.leg='valley';p.offset=0
        p.s=p.along=gate+(at-circuitLength)*Math.cos(tangent(gate,false,false))
        p.x=routeX(p.s);p.yaw=tangent(p.s,false,false)
      }
    }
    p.turn=angleDelta(yaw-p.yaw)/dt
  }else{
    const guided=guide(p,v,dt,steer,gait,!!burst);
    if(guided!==undefined){
      locate(p);p.blocked=false;p.speed=guided/dt;sprint?.advance(dt);return guided;
    }
    p.turn+=(steer*turnRate(v)-p.turn)*(1-Math.exp(-dt*6.8));
    p.yaw=angleDelta(yaw-p.turn*dt);
    const heading=yaw-p.turn*dt*.5;
    const dx=-Math.sin(heading)*step,dz=Math.cos(heading)*step;
    // Preserve the usual collision spacing even at the highest burst speed.
    const slices=Math.max(1,Math.ceil(step/(fastRun/60+1e-6)));
    function clear(dx:number,dz:number){
      for(let i=1;i<slices;i++)if(!passable(x+dx*i/slices,s+dz*i/slices))return false;
      return passable(x+dx,s+dz);
    }
    if(clear(dx,dz)){p.x+=dx;p.s+=dz;}
    else if(Math.abs(dx)>.0001&&clear(dx,0))p.x+=dx;
    else if(Math.abs(dz)>.0001&&clear(0,dz))p.s+=dz;
    distance=Math.hypot(p.x-x,p.s-s);locate(p);
  }
  p.blocked=!p.auto&&gait>=0&&distance<step*.4;
  p.speed=distance/dt;
  if(p.blocked||burst&&!!steer&&v<intent&&v<5.5)sprint?.cancel();
  sprint?.advance(dt);
  return distance;
}
export function gradient(x:number,s:number,yaw:number){
  const dx=-.5*Math.sin(yaw),ds=.5*Math.cos(yaw);
  return terrain(x+dx,s+ds)-terrain(x-dx,s-ds);
}
