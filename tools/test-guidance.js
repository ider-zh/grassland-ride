// Extended hands-off field test. Generate the real terrain and campsite
// colliders and drive the same fixed-step navigation as the game.
import {Scene} from 'three';
import {createLand} from '../src/land.js';
import {createCamp} from '../src/camp.js';
import {startAt,travel,rates,angleDelta} from '../src/navigation.js';
import {arcOf,sampleRoad,validPosition} from '../src/circuit.js';
import {branchLane,obstruction,openTerrain,passable,routeX} from '../src/route.js';

const scene=new Scene(),land=createLand(scene);
createCamp(scene);
const release=process.argv.includes('--release'),circuit=process.argv.includes('--circuit');
const groups={},errors=[];
const hz=60,dt=1/hz;
function legal(p){
  if(!openTerrain(p.x,p.s))return false;
  const solid=obstruction(p.x,p.s);
  return !solid||p.leap>.15&&p.leap<.85&&solid.stone?.height<=.45&&passable(p.x,p.s,0,solid);
}
function ride(group,at,gait,held=0,offset=0,yaw=0){
  const v=rates[gait+1],p=startAt(at,v);
  land.prepare(p.s,p.x);
  if(!held){
    Object.assign(p,{x:offset+routeX(at),yaw,auto:false});
    // Some proposed starting points lie underwater or in a tree. Try a
    // short distance along the same contour and skip inaccessible starts.
    for(let j=1;j<=5&&!passable(p.x,p.s);j++){
      p.s=at+j*.9;p.x=offset+routeX(p.s);
    }
    if(!passable(p.x,p.s))return;
  }
  const stats=groups[group]??={rides:0,auto:0,chimes:0,free:0,returns:0,skirts:0,jumps:0,
    ticks:0,heldBlocked:0,blocked:0,unsafe:0,maxYaw:0,maxSlip:0,maxStep:0};
  stats.rides++;
  const steps=Math.ceil((release||circuit?850:530)*hz/v),seen=new Set(),logged=new Set();
  let meters=0,still=0,following=0;
  function issue(why,tick){
    if(logged.has(why))return;
    logged.add(why);
    const row={why,group,at,gait,held,offset,yaw,tick,x:p.x,s:p.s,assist:p.assist};
    if(errors.length<30)console.error(JSON.stringify(row));
    errors.push(row);
  }
  for(let i=-Math.abs(held);i<steps;i++){
    land.prepare(p.s,p.x);
    const {x,s,yaw}=p;
    const d=travel(p,dt,gait,i<0?Math.sign(held):0,false);
    stats.ticks++;
    if(circuit&&!validPosition(p,p.x,p.s))issue('invalid live checkpoint',i);
    if(!legal(p)){stats.unsafe++;issue('unsafe position',i);break;}
    if(p.blocked){
      if(i<0)stats.heldBlocked++;
      else stats.blocked++;
      issue('collision',i);
    }
    if(i<0)continue;
    meters+=d;
    seen.add(p.assist);
    const step=Math.hypot(x-p.x,s-p.s),turn=angleDelta(yaw-p.yaw);
    const slip=step>.015?Math.abs(angleDelta(Math.atan2(x-p.x,p.s-s)-p.yaw-turn/2)):0;
    stats.maxYaw=Math.max(stats.maxYaw,Math.abs(turn)*hz);
    stats.maxSlip=Math.max(stats.maxSlip,slip);
    stats.maxStep=Math.max(stats.maxStep,step);
    if(step>v*dt+.006||Math.abs(turn)*hz>2.55||slip>.42)issue('abrupt motion',i);
    still=p.speed<.08&&Math.abs(p.turn)<.08?still+1:0;
    if(still>hz){issue('stalled',i);break;}
    if(p.auto){
      const expected=p.leg==='valley'?{x:routeX(p.s)+(p.chimes?branchLane(p.s):0),s:p.s}:sampleRoad(arcOf(p));
      if(Math.hypot(p.x-expected.x,p.s-expected.s)>1e-6)issue('bad merge',i);
      if(++following>=2*hz)break;
    }
    // Through an actual fence opening, or on a long, clear diagonal, the
    // horse should stay free. Finish any rejoin already under way.
    if(!circuit&&meters>=(release?404:group==='gap'?72:310)&&!seen.has('return'))break;
  }
  if(seen.has('return'))stats.returns++;
  if(seen.has('leap'))stats.jumps++;
  if(seen.has('skirt'))stats.skirts++;
  if(p.auto){stats.auto++;if(p.chimes)stats.chimes++;}
  else stats.free++;
  if((seen.has('return')||!release&&group!=='gap')&&!p.auto)issue('failed to rejoin',steps);
  if(group==='gap'&&p.auto)issue('took control on open ground',steps);
}
if(circuit){
  const stations=[8320,8366,8388,8397,8410,...Array.from({length:63},(_,i)=>8440+i*100),14770,14795];
  for(const at of stations)for(const gait of [0,2,3])for(const sign of [-1,1]){
    const group=at<8460?'camp':at>=14700?'merge':startAt(at).leg;
    ride(group,at,gait,sign*(gait===3?30:39));
  }
}else if(release){
  for(const s of [2,13,31,39,69,151,174,202,220,239,312,353,382,395,464,918,942,995,1002,1013,1174,
    1340,1811,1924,2190,2339,3120,3560,3960,4202,4557,4780,4936,5041,5227,5353,5636,5781,5827,5879,
    5935,5980,6050,6080,6160,6220,6280,6324,6500,6655,6767,6860,6900,7034,7219,7384,7552,7936,8080,8305,8380]){
    for(const gait of [0,1,2,3])for(const side of [-1,1])for(const ticks of [35,70,113])
      ride(['walk','trot','canter','fast'][gait],s,gait,side*ticks);
  }
}else{
  for(const s of [10,31,44,165,203,218,239,321,366,420,664,925,998,1280,2130,2317,3610,4654,4740,5340,5745,
    5820,5890,5980,6060,6080,6140,6210,6280,6350,6580,6820,6950,7260,7730,7965,8123,8390]){
    const ridge=s>5800&&s<6300;
    for(const side of [-1,1])for(const gait of [0,2,3]){
      const yaw=-side*Math.PI/2;
      ride(ridge?'ridge':'side',s,gait,0,(ridge?1.2:139)*side,yaw);
      if(!ridge)ride('edge',s,gait,0,159.86*side,yaw);
      if(ridge&&branchLane(s)>15)ride('spur',s,gait,0,branchLane(s)+side*1.85,yaw);
    }
    if(s<270)for(const gait of [0,3])
      ride([44,165,203,218].includes(s)?'gap':'rail',s,gait,0,2.5,-Math.PI/2);
    if(s>280&&s<440||s>6400&&s<7240)for(const gait of [0,2,3])ride('water',s,gait,0,1.2,-1.5);
  }
  for(const s of [-33,8392])for(const side of [-1,1])for(const gait of [0,2,3])
    ride('ends',s,gait,0,78*side,s<0?Math.PI:0);
}
const rides=Object.values(groups).reduce((sum,r)=>sum+r.rides,0);
if(rides!==(circuit?420:release?1464:455))errors.push({why:'scene coverage changed',rides});
console.log(JSON.stringify({rides,hz,groups,errors,complete:!errors.length},null,2));
if(errors.length)process.exitCode=1;
