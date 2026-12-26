import {circuitLength,gate,placeRoad,inCorridor} from './circuit.js';
import type {PathState} from './navigation.js';
import {openTerrain,obstruction,passable,routeX,branchLane,isStep,type Obstacle} from './route.js';
import {smallStone,clearance,leapSeconds,type Flight} from './leap.js';
import {delta,bearing,distance,returnRoute,type Point} from './trail-router.js';

export type Assist='none'|'skirt'|'return'|'leap';
interface Course {
  points:Point[];lengths:number[];angles:number[];caps:number[];
  progress:number;segment:number
}
interface Memory {scan:number;course?:Course;chimes?:boolean;alongBank?:boolean;roadAt?:number;merged?:number;flight?:Flight}
const memories=new WeakMap<PathState,Memory>();
const ease=(u:number)=>u*u*u*(10+u*(6*u-15));

// Curves are sampled in metres. Advance by arc length, not by the parameter
// used to draw the curve. Brake ahead of bends without changing the gait.
function course(points:Point[],start:number,end:number):Course{
  const n=points.length,lengths=[0],angles=[start],caps=Array<number>(n).fill(Infinity);
  for(let i=1;i<n;i++){
    lengths.push(lengths[i-1]+distance(points[i-1],points[i]));
    angles.push(i===n-1?end:bearing(points[i-1],points[i+1]));
  }
  for(let i=n-2;i>=0;i--){
    const ds=lengths[i+1]-lengths[i];
    const bend=Math.abs(delta(angles[i+1]-angles[i]))/Math.max(ds,.001);
    caps[i]=Math.min(Math.sqrt(caps[i+1]**2+14*ds),1.42/Math.max(.001,bend));
  }
  return {points,lengths,angles,caps,progress:0,segment:0};
}
function follow(p:PathState,path:Course,v:number,dt:number){
  const {points,lengths,angles,caps}=path;
  if(!path.progress){
    const turn=delta(p.yaw-angles[0]);
    if(Math.abs(turn)>dt*1.75){
      p.turn=Math.sign(turn)*1.75;p.yaw=delta(p.yaw-p.turn*dt);
      return 0;
    }
  }
  const speed=Math.min(v,caps[path.segment]);
  const step=speed*dt,limit=lengths[lengths.length-1];
  path.progress=Math.min(limit,path.progress+step);
  while(path.segment<points.length-2&&lengths[path.segment+1]<path.progress)path.segment++;
  const i=path.segment,a=points[i],b=points[i+1];
  const u=(path.progress-lengths[i])/Math.max(.00001,lengths[i+1]-lengths[i]);
  const desired=angles[i]+u*delta(angles[i+1]-angles[i]);
  const yaw=delta(p.yaw+Math.max(-2*dt,Math.min(2*dt,delta(desired-p.yaw))));
  const x=a.x+(b.x-a.x)*u,s=a.s+(b.s-a.s)*u;
  p.x=x;p.s=s;p.turn=delta(p.yaw-yaw)/dt;p.yaw=yaw;
  return step;
}
function skirt(p:PathState,item:Obstacle,speed:number){
  const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw),dx=item.x-p.x,ds=item.z-p.s;
  const ahead=ds*cs-dx*sn,side=dx*cs+ds*sn;
  if(ahead<2.1)return;
  const nearest=side>0?-1:1,span=Math.max(4.45,4.18+.31*speed);
  for(const width of [.36,.88,1.6])for(const sign of [nearest,-nearest]){
    const offset=side+sign*(item.r+width);
    if(Math.abs(offset)>ahead*.85)continue;
    const points:Point[]=[{x:p.x,s:p.s}];
    const length=ahead+span,steps=Math.ceil(length/.19);
    for(let i=1;i<=steps;i++){
      const at=i*length/steps;
      const w=offset*(at<ahead?ease(at/ahead):1-ease((at-ahead)/span));
      const x=p.x-at*sn+w*cs,s=p.s+at*cs+w*sn;
      if(!passable(x,s,.09))break;
      points.push({x,s});
    }
    if(points.length===steps+1)return course(points,p.yaw,p.yaw);
  }
}

// Sample the corridor, including the horse's width already present in the
// registered radii. Steering takes immediate ownership of the next step.
function detect(p:PathState,v:number,canLeap:boolean){
  const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw);
  const look=Math.max(5.4,2.6+v*1.3);
  let first:Obstacle|undefined,step:Obstacle|undefined;
  for(let d=.18;d<=look;d+=.36){
    const x=p.x-d*sn,s=p.s+d*cs;
    if(!openTerrain(x,s)||p.leg!=='valley'&&!inCorridor(x,s))return null;
    // The shape already includes half a horse. Use the extra margin only
    // while turning toward the obstacle. Otherwise a rider straightening
    // after a manual bypass gets pushed into an unnecessary second detour.
    if(!first){
      const solid=obstruction(x,s,.035);
      if(solid){
        const side=(solid.x-p.x)*cs+(solid.z-p.s)*sn;
        const closing=Math.abs(p.turn)>.04&&p.turn*side>0;
        if(Math.abs(side)<solid.r||closing)first=solid;
      }
    }
    // A low step is optional. It must never hide a solid a metre behind it.
    if(canLeap&&!first)step??=smallStone(x,s);
  }
  return first??step;
}
function fly(p:PathState,memory:Memory,flight:Flight,dt:number){
  const step=flight.speed*dt;
  const x=p.x-Math.sin(p.yaw)*step,s=p.s+Math.cos(p.yaw)*step;
  if(!passable(x,s,0,flight.stone)){
    p.leap=0;p.assist='none';memory.flight=undefined;memory.scan=0;
    return;
  }
  p.x=x;p.s=s;p.turn=0;p.assist='leap';
  flight.phase+=dt/leapSeconds;
  p.leap=flight.phase;
  if(p.leap>=1){
    p.leap=0;p.assist='none';memory.flight=undefined;memory.scan=0;
  }
  return step;
}
export function guide(p:PathState,v:number,dt:number,steer:number,gait:number,charging:boolean){
  let memory=memories.get(p);
  // Once the hind hooves have pushed off, finish the validated landing.
  // Braking or redirecting during the gather can still cancel the launch.
  if(memory?.flight&&(memory.flight.phase>=.13||(!steer&&gait>=2)))
    return fly(p,memory,memory.flight,dt);
  if(steer||gait<0){
    if(p.assist!=='none')p.turn=0;
    memories.delete(p);p.assist='none';p.leap=0;
    return;
  }
  if(!memory){memory={scan:0};memories.set(p,memory);}
  memory.scan-=dt;
  if(p.blocked)memory.scan=0;
  if(!memory.course&&memory.scan<=0){
    memory.scan=.12;
    const canLeap=gait>=2&&v>=5.5&&Math.abs(p.turn)<.16;
    const item=p.assist==='return'?null:detect(p,v,canLeap);
    if(item){
      const until=canLeap?clearance(p,item,v):undefined;
      if(until!==undefined){
        if(until>0){memory.scan=Math.min(.085,until);return;}
        memory.flight={speed:v,phase:-until/leapSeconds,stone:item};
        return fly(p,memory,memory.flight,dt);
      }
      if(isStep(item))return;
      // For a sudden solid within one braking tick resolve the real contact
      // first (including cancelling a charge), then recover from rest.
      if(charging&&Math.hypot(p.x-item.x,p.s-item.z)-item.r<v*dt)return;
      memory.course=skirt(p,item,v);
      if(memory.course)p.assist='skirt';
    }
    if(!memory.course&&item!==undefined){
      const route=returnRoute(p);
      if(route){
        p.assist='return';
        memory.course=course(route.points,route.start,route.yaw);
        memory.chimes=route.chimes;
        memory.alongBank=route.alongBank;
        memory.roadAt=route.roadAt;memory.merged=route.merged?p.lap+1:undefined;
      }
    }
  }
  const path=memory.course;
  if(!path)return;
  const remaining=path.lengths[path.lengths.length-1]-path.progress;
  const moved=follow(p,path,v,dt);
  if(path.progress===path.lengths[path.lengths.length-1]){
    const extra=Math.max(0,moved-remaining);
    if(p.assist==='return'){
      if(memory.alongBank){
        memory.course=undefined;memory.scan=0;
        return Math.min(moved,remaining);
      }
      // A safety detour ends on the road tangent. Only R re-enables
      // continuous steering after the rider has taken the reins.
      p.auto=!p.manual;p.chimes=p.auto&&!!memory.chimes;
      const end=memory.roadAt===undefined?undefined:memory.roadAt+extra;
      if(end!==undefined&&end<circuitLength)placeRoad(p,end);
      else{
        if(end!==undefined){p.lap++;p.s=gate+(end-circuitLength)*Math.cos(p.yaw);}
        else{p.lap=memory.merged??p.lap;p.s+=Math.cos(p.yaw)*extra;}
        p.leg='valley';p.along=p.s;p.offset=memory.chimes?branchLane(p.s):0;
        p.x=routeX(p.s)+p.offset;
      }
    }
    else{
      p.x-=Math.sin(p.yaw)*extra;p.s+=Math.cos(p.yaw)*extra;
    }
    p.assist='none';p.turn=0;memory.course=undefined;memory.scan=0;
  }
  return moved;
}
