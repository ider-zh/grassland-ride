import {bells,branchReach,crest} from './ridgeline.js';
import {routeX,terrain,passable,finish,isWet,branchLane} from './route.js';
import {fastRun,type Sprint} from './sprint.js';

export const gaits=['驻足','慢步','小跑','奔跑','快跑'];
export const rates=[0,1.65,3.75,7.4,fastRun];
const line=(s:number,chimes:boolean)=>routeX(s)+(chimes?branchLane(s):0);
const tangent=(s:number,chimes:boolean)=>-Math.atan(line(s+.5,chimes)-line(s-.5,chimes));
export const angleDelta=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
export function startAt(s=0,speed=0,via?:'chimes'){
  const chimes=via==='chimes'&&s>=crest.at&&s<bells.station+branchReach;
  return {x:line(s,chimes),s,chimes,yaw:tangent(s,chimes),speed,turn:0,auto:true,blocked:false,arrived:s>=finish};
}
export type PathState = ReturnType<typeof startAt>;
export function travel(p:PathState,dt:number,gait:number,steer:number,film:boolean,sprint?:Sprint){
  if(!dt)return 0;
  if(steer){p.auto=false;p.chimes=false;}
  if(sprint?.active&&(gait!==3||film||p.blocked))sprint.cancel();
  const {x,s,yaw}=p;
  const slope=gradient(x,s,yaw);
  const terrainFactor=film?1:Math.max(.61,1-.95*Math.max(0,slope)-(isWet(terrain(x,s),s)?.17:0));
  const burst=gait===3&&!film&&sprint?.active;
  const target=(burst?fastRun+(sprint.horse.sprint.peak-fastRun)*(1-.42*Math.abs(steer)):rates[gait+1])*terrainFactor;
  const response=burst?6.4:p.speed>fastRun+.01?3.4:target?1.7:3.1;
  const approach=target+(p.speed-target)*Math.exp(-dt*response);
  // Compress for a tenth of a second, then push off. Scale the launch
  // with the mount's speed range, retaining a rolling start from rest.
  const drive=burst?(sprint.horse.sprint.peak-fastRun)*(2.95+1.55*sprint.cue):0;
  const v=burst?Math.min(approach,p.speed+dt*drive):approach;
  const step=(v<.04&&target===0?0:v)*dt;
  let distance=step;
  if(p.auto){
    const limit=s<finish?finish:finish+40;
    p.s=Math.min(limit,s+Math.cos(tangent(s,p.chimes))*step);
    if(p.s>=bells.station+branchReach)p.chimes=false;
    p.x=line(p.s,p.chimes);p.yaw=tangent(p.s,p.chimes);
    p.turn=angleDelta(yaw-p.yaw)/dt;
    if(p.s===limit)distance=0;
  }else{
    p.turn+=(steer*Math.max(.76,1.66-.073*v)-p.turn)*(1-Math.exp(-dt*6.8));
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
    distance=Math.hypot(p.x-x,p.s-s);
  }
  p.blocked=distance<step*.4;
  p.speed=distance/dt;
  if(p.blocked||p.auto&&p.s>=finish)sprint?.cancel();
  sprint?.advance(dt);
  return distance;
}
export function gradient(x:number,s:number,yaw:number){
  const dx=-.5*Math.sin(yaw),ds=.5*Math.cos(yaw);
  return terrain(x+dx,s+ds)-terrain(x-dx,s-ds);
}
