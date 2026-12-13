// Diagnostic only. Feed predetermined steering to the original integrator.
// No feedback from position, obstacles, or collisions is used to steer.
import * as T from 'three';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createLand} from '../src/land.js';
import {startAt,travel} from '../src/navigation.js';

const read=name=>JSON.parse(readFileSync(new URL('../docs/ridge/stone-'+name+'.json',import.meta.url)));
const {x,s}=read('before'),gait=2,speed=7.4,hz=60,steps=360;
const land=createLand(new T.Scene());
land(s,0,1,x);
const straight=[['',steps]],outward=[['d',24],['a',24]];
const together=read('steered-play').inputTicks;
const once=[...outward,['',312]];
const late=[['',36],...outward,['',276]];
const mirror=keys=>keys.map(([k,n])=>[k==='d'?'a':k==='a'?'d':'',n]);
function trial(keys,tape){
  const p=Object.assign(startAt(s-6,speed),{x,auto:false,yaw:0});
  let tick=0,first=null,blocked=0,peakOffset=0,minimumSpeed=Infinity;
  for(const [key,n] of keys)for(let i=0;i<n;i++){
    travel(p,1/hz,gait,key==='d'?1:key==='a'?-1:0,false);
    if(tape){
      const recorded=tape[tick];
      // Browser and command-line runs must match at every recorded tick.
      for(const prop of ['s','x','speed','yaw'])assert(Math.abs(recorded[prop]-p[prop])<1e-7,prop+' at '+tick);
    }
    tick++;
    if(p.blocked){
      first??={tick,seconds:tick/hz,station:p.s};
      blocked++;
    }
    peakOffset=Math.max(peakOffset,Math.abs(p.x-x));
    minimumSpeed=Math.min(minimumSpeed,p.speed);
  }
  assert.equal(tick,steps);
  return {keys,first,blocked,minimumSpeed,peakOffset,forward:p.s-s+6,endOffset:p.x-x,endYaw:p.yaw};
}
const cases={
  straight:trial(straight,read('track').frames),lateRight:trial(late),
  rightOnly:trial(once),leftOnly:trial(mirror(once)),
  rightAndReturn:trial(together,read('steered-track').frames),leftAndReturn:trial(mirror(together)),
};
console.log(JSON.stringify({hz,steps,x,startS:s-6,speed,cases},null,2));
