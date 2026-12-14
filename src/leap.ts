import {isWet,obstaclesAt,passable,terrain,type Obstacle} from './route.js';
import type {Pose} from './trail-router.js';

// Take-off and landing occupy the outer parts of the gesture. The crest
// (half way through) is aligned to the rock, not a particular stride phase.
export const leapSeconds=.9;
export interface Flight {phase:number;speed:number;stone:Obstacle}

export function smallStone(x:number,s:number){
  for(const obj of obstaclesAt(x,s)){
    if(obj.stone&&obj.stone.height>=.17&&obj.stone.height<=.25&&
      (obj.x-x)**2+(obj.z-s)**2<obj.r**2)return obj;
  }
}
export function clearance(p:Pose,item:Obstacle,v:number){
  const rock=item.stone;
  if(!rock||v<5.5||rock.height>.45)return;
  const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw);
  const along=(item.z-p.s)*cs-(item.x-p.x)*sn;
  const side=(item.x-p.x)*cs+(item.z-p.s)*sn;
  if(Math.abs(side)>.45||along<v*(leapSeconds*.5-.04))return;
  // The two possible extreme vertices of the rotated, flattened icosahedron
  // along the direction of motion. Glancing passes do not need a jump.
  const a=Math.abs(rock.rx*Math.sin(p.yaw+rock.angle));
  const b=Math.abs(rock.rz*Math.cos(p.yaw+rock.angle));
  const half=Math.max(.850651*a+.525731*b,.850651*b);
  if(half>.70||half+1.07>v*.283)return;
  const radius=v*leapSeconds*.5,landing=radius+Math.max(3,v*.53);
  let previous=terrain(p.x,p.s);
  for(let d=.2;d<along+landing;d+=.2){
    const x=p.x-d*sn,s=p.s+d*cs;
    const y=terrain(x,s);
    if(Math.abs(y-previous)>.032||isWet(y,s)||!passable(x,s,.23,item))return;
    // Reject clusters of stones in the push-off and touchdown zones too.
    for(const o of obstaclesAt(x,s)){
      if(o!==item&&o.stone&&o.stone.height>.15&&(x-o.x)**2+(s-o.z)**2<o.r**2)return;
    }
    previous=y;
  }
  return along/v-leapSeconds*.5;
}
