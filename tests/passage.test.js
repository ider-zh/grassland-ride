import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Group,PerspectiveCamera,Vector3,Mesh,MeshStandardMaterial} from 'three';
import {createLand} from '../src/land.js';
import {campfire,createCamp} from '../src/camp.js';
import {clearTrail} from '../src/lenses.js';
import {sightline} from '../src/sightline.js';
import {terrain,passable,routeX,hoofGround,landmarks} from '../src/route.js';
import {startAt,travel,rates} from '../src/navigation.js';
import {createStride} from '../src/stride.js';
import {horses} from '../src/cast.js';

const scene=new Scene(),land=createLand(scene);
createCamp(scene);
const tick=1/60;
const stone={x:4.252055406570435,s:1013.046524922053};
test('a chapter sign and flag can clear the sightline but the rider never opts into the scenery mask',()=>{
  const actor=new Mesh(undefined,new MeshStandardMaterial()),world=new Scene();
  world.add(actor);createCamp(world);
  const marker=world.children.find(o=>Math.abs(o.position.x-(routeX(922)-3.85))<1e-5);
  assert(marker&&marker.children.length>=2);
  sightline(world)(new PerspectiveCamera(),new Vector3(4.79,4,0),1);
  assert(marker.children.every(piece=>piece.userData.roadside));
  assert(!actor.userData.roadside);
});
test('camp stones, birches and the ridge fork clear the view while a yurt remains solid',()=>{
  const world=new Scene();
  createCamp(world);
  sightline(world)(new PerspectiveCamera(),new Vector3(),1);
  for(const name of ['cabin','ridge-fork','ridge-standard','summit-chimes']){
    const site=world.getObjectByName(name);
    assert(site);
    const meshes=[];
    site.traverse(o=>{if(o.isMesh&&o.material.isMeshStandardMaterial)meshes.push(o)});
    assert(meshes.length&&meshes.every(m=>m.userData.roadside),name);
  }
  const distance=(x,s)=>{
    const y=terrain(x,s)+2;
    const eye=new Vector3(x,y,8),look=new Vector3(x,y,0);
    assert(!passable(x,s),'the horse must still collide');
    clearTrail(eye,look,s+4);
    return eye.z;
  };
  const cabin=landmarks.find(l=>l.id==='cabin');
  assert.equal(distance(campfire.x,campfire.s),8);
  assert.equal(distance(cabin.x-7,cabin.s+4),8);
  assert(distance(routeX(8406)-12,8406)<4);
});
function offRoad(x,s,yaw,gait){
  land.prepare(s);
  return Object.assign(startAt(s,rates[gait+1]),{x,yaw,auto:false});
}
test('walk and trot step over the original 21.5 cm meadow stone, including a start at its old stop point',()=>{
  for(const gait of [0,1])for(const gap of [6,.894]){
    const p=offRoad(stone.x,stone.s-gap,0,gait);
    if(gap<1)p.speed=0;
    for(let n=0;n<360;n++){
      travel(p,tick,gait,0,false);
      assert(!p.blocked,'blocked at '+p.s);
      if(n>75)assert(p.speed>1);
    }
    assert(p.s>stone.s+2);
    assert(Math.abs(p.x-stone.x)<.1);
    assert(!p.auto);
  }
});
test('all four soles clear the low stone surface and planted hooves remain fixed',()=>{
  const {x,s}=stone;
  land.prepare(s);
  assert(Math.abs(hoofGround(x,s)-terrain(x,s)-.21491)<.004,'the hoof surface must reach the measured rock top');
  for(const horse of horses){
    const root=new Group(),body=new Group(),stride=createStride(root,horse);
    root.add(body);
    const heights=[0,0,0,0],anchors=[null,null,null,null];
    for(let n=0;n<200;n++){
      const at=s-2.75+n*1.65*tick;
      root.position.set(x,terrain(x,at),0);
      stride.update(tick,1.65,0,at,hoofGround,body);
      stride.feet.forEach(({sole,stance},i)=>{
        const offset=sole.y-terrain(sole.x,-sole.z);
        if(Math.hypot(sole.x-x,-sole.z-s)<.32)heights[i]=Math.max(heights[i],offset);
        if(stance&&anchors[i])assert(anchors[i].distanceTo(sole)<1e-8);
        anchors[i]=stance?sole.clone():null;
        assert(sole.y>=hoofGround(sole.x,-sole.z)-.002);
      });
    }
    assert(heights.every(h=>h>.14),horse.id+' missed the rock '+heights);
  }
});
test('at walking speed skirt an isolated 32 cm stone and recover the chosen free heading',()=>{
  for(const gait of [0,1])for(const yaw of [-.2,0,.17]){
    const x=4.791,s=928.201;
    const p=offRoad(x+9*Math.sin(yaw),s-9*Math.cos(yaw),yaw,gait);
    let closest=Infinity,peakTurn=0,distance=0;
    for(let i=0;i<1000&&distance<16;i++){
      distance+=travel(p,tick,gait,0,false);
      assert(!p.blocked&&p.speed>1,'stalled at '+p.s);
      assert(passable(p.x,p.s)&&!p.auto);
      closest=Math.min(closest,Math.hypot(p.x-x,p.s-s));
      peakTurn=Math.max(peakTurn,Math.abs(p.turn));
    }
    assert(p.s>s+4&&closest>1.04&&peakTurn<1.95,JSON.stringify({s:p.s,closest,peakTurn}));
    assert(Math.abs(p.yaw-yaw)<.06);
    assert(Math.abs((p.x-x)*Math.cos(yaw)+(p.s-s)*Math.sin(yaw))<.13);
  }
});

test('a completed manual bypass does not start a second detour away from a receding stone',()=>{
  // Reuse the six-second steering sequence from the original ridge diagnostic.
  // The last release unwinds the turn away from a second rock at 1029.28 m.
  const p=offRoad(stone.x,stone.s-6,0,2);
  let nearest=Infinity;
  for(const [steer,ticks] of [[1,24],[-1,24],[0,42],[-1,24],[1,24],[0,222]]){
    for(let i=0;i<ticks;i++){
      travel(p,tick,2,steer,false);
      nearest=Math.min(nearest,Math.hypot(p.x-stone.x,p.s-stone.s));
      assert.equal(p.assist,'none','unexpected intervention at '+p.s);
      assert(!p.auto&&!p.blocked&&p.speed>7.3&&passable(p.x,p.s));
    }
  }
  assert(nearest>1.1&&p.s>stone.s+37&&Math.abs(p.x-stone.x)<.05&&Math.abs(p.yaw)<.01);
});

function rideToTrail(p,gait,maxSeconds=65){
  let stalls=0,worstTurn=0,worstStep=0,assisted=false,ticks=0,guided=0;
  for(;ticks<maxSeconds*60;ticks++){
    land.prepare(p.s);
    const {x,s}=p;
    travel(p,tick,gait,0,false);
    assert(passable(p.x,p.s),'left safe ground at '+[p.x,p.s]);
    if(p.blocked&&++stalls>3)break;
    worstTurn=Math.max(worstTurn,Math.abs(p.turn));
    worstStep=Math.max(worstStep,Math.hypot(p.x-x,p.s-s));
    if(p.assist==='return')assisted=true;
    if(p.auto&&++guided===120)break;
  }
  const info={stalls,worstTurn,worstStep,ticks,s:p.s,x:p.x,assisted};
  assert(assisted&&p.auto&&guided===120,'must resume guidance '+JSON.stringify(info));
  assert(worstStep<=rates[gait+1]*tick+.006,'no snap to the road '+JSON.stringify(info));
  assert(!stalls&&worstTurn<2.5,'smooth ride '+JSON.stringify(info));
  return info;
}
test('a released free ride stays free on open ground but turns back before either valley boundary',()=>{
  for(const side of [-1,1]){
    const at=1000;
    const p=offRoad(routeX(at)+side*124,at,-side*Math.PI/2,2);
    assert(passable(p.x,p.s));
    for(let n=0;n<60;n++)travel(p,tick,2,0,false);
    assert(!p.auto&&p.assist!=='return'&&side*(p.x-routeX(p.s))>128);
    rideToTrail(p,2);
    assert.equal(p.x,routeX(p.s));
    assert(p.s>at);
  }
});
test('even a rider who releases at the last centimetres of the boundary can turn and recover',()=>{
  for(const side of [-1,1]){
    const s=1000,p=offRoad(routeX(s)+side*159.94,s,-side*Math.PI/2,2);
    rideToTrail(p,2);
    assert(p.s>s);
  }
});
test('releasing a held turn right at a solid starts recovery on that tick, even at a fast run',()=>{
  // Recreate the old release point even when tighter assisted steering
  // keeps a newly ridden approach farther away from this particular solid.
  const p=offRoad(2.08458694,187.88673912,1.46368738,3);
  p.speed=10.43335;p.turn=-.9;
  assert(!p.auto&&!p.blocked);
  travel(p,tick,3,0,false);
  assert(!p.blocked&&p.assist==='return','first hands-free tick '+[p.assist,p.speed]);
  rideToTrail(p,3);
});
test('an easy step must not mask the solid right behind it as the reins settle',()=>{
  const p=startAt(239,rates[3]);
  land.prepare(p.s);
  for(let i=0;i<113;i++)travel(p,tick,2,-1,false);
  let skirt=false;
  for(let i=0;i<260;i++){
    travel(p,tick,2,0,false);
    assert(!p.blocked&&passable(p.x,p.s));
    if(p.assist==='skirt')skirt=true;
  }
  assert(skirt&&p.s<223);
});
test('a held turn tightens ahead of pasture rails, stones and the narrow summit without pinning the rider',()=>{
  for(const [at,gait,steer] of [[13,3,1],[2,3,-1],[918,3,-1],[5980,3,1],[5636,1,1]]){
    const p=startAt(at,rates[gait+1]);
    land.prepare(at);
    for(let i=0;i<113;i++){
      travel(p,tick,gait,steer,false);
      assert(!p.auto&&p.assist==='none'&&passable(p.x,p.s));
      assert(!p.blocked&&p.turn*steer>0,'lost steering at '+[at,i]);
    }
    for(let i=0;i<60;i++){
      travel(p,tick,gait,0,false);
      assert(!p.blocked);
    }
  }
});
test('a grazing approach to an outer tree goes around without a single collision',()=>{
  const p=startAt(5636,rates[3]);
  land.prepare(p.s);
  for(let i=0;i<70;i++)travel(p,tick,2,-1,false);
  for(let i=0;i<240;i++){
    travel(p,tick,2,0,false);
    assert(!p.blocked&&passable(p.x,p.s),'edge contact '+i);
  }
});
test('returning at camp stays forward-facing while following the new road',()=>{
  const p=startAt(8380,rates[4]);
  for(let i=-35;i<1100;i++){
    land.prepare(p.s);
    const {x,s,yaw}=p;
    travel(p,tick,3,i<0?1:0,false);
    if(Math.hypot(p.x-x,p.s-s)>.015){
      const angle=Math.atan2(x-p.x,p.s-s);
      assert(Math.cos(yaw-angle)>.91,'sliding backwards at '+p.s);
    }
    assert(Math.cos(yaw-p.yaw)>.999,'abrupt heading change at '+p.s);
    if(p.auto)break;
  }
  assert(p.auto&&p.s<8570&&p.speed>0);
});
test('riding through camp carries speed into the forest and does not report a collision',()=>{
  const p=startAt(8399.95,7.4);
  travel(p,tick,2,0,false);
  assert(p.s>8400&&p.leg==='pines');
  assert.ok(p.speed>7);
  assert.equal(p.blocked,false);
});

test('take the reins back immediately, or stand still, in the middle of rejoining',()=>{
  const at=1000;
  for(const steer of [0,-1,1]){
    const p=offRoad(routeX(at)+149,at,-Math.PI/2,2);
    for(let i=0;i<22;i++)travel(p,tick,2,0,false);
    assert.equal(p.assist,'return');
    const before=p.yaw;
    travel(p,tick,steer?2:-1,steer,false);
    assert(!p.auto&&p.assist==='none');
    if(steer)assert((before-p.yaw)*steer>0,'the first steering tick belongs to the rider');
    else{
      for(let i=0;i<300;i++)travel(p,tick,-1,0,false);
      assert.equal(p.speed,0);
      assert(!p.auto&&p.assist==='none');
    }
  }
});

test('steer away from the lake and both exposed ridge edges, staying on the safe branch',()=>{
  for(const [s,offset,yaw,branch] of [[366,1.2,-1.5,false],[6070,-1.1,1.5,false],[6080,93,-1.5,true]]){
    const p=offRoad(routeX(s)+offset,s,yaw,2);
    rideToTrail(p,2);
    assert.equal(p.chimes,branch);
  }
});

test('navigate from the far shore of Mirror Lake in stages, never crossing deep water',()=>{
  const at=6580;
  const p=offRoad(routeX(at)+159.86,at,-Math.PI/2,2);
  assert(passable(p.x,at));
  const summary=rideToTrail(p,2,115);
  assert(summary.s<6480&&p.x===routeX(p.s));
});

test('canter and fast run jump a short rock once, but walk, a wide slab and an obstructed landing stay grounded',async()=>{
  const {setObstacles}=await import('../src/route.js');
  for(const [x,s,gait,blocked,expect] of [[4.791,928.201,2,false,true],[4.791,928.201,3,false,true],
    [stone.x,stone.s,2,false,true],[4.791,928.201,0,false,false],[.321,925.422,2,false,false],[4.791,928.201,2,true,false]]){
    const p=offRoad(x,s-9,0,gait);
    if(blocked)setObstacles('landing',[{x,z:s+2.85,r:.72}]);
    let crossings=0,steps=0,last=0;
    try{
      for(let n=0;n<1000&&p.s<s+5;n++){
        const v=p.speed;
        travel(p,tick,gait,0,false);
        assert(!p.blocked&&p.speed>1);
        if(p.leap){
          if(!last)crossings++;
          assert(p.leap>last&&Math.abs(p.speed-v)<.12);
          steps++;
        }
        last=p.leap??0;
        if(!passable(p.x,p.s))assert(p.leap>.15&&p.leap<.85,'contact without clearance');
      }
      assert.equal(crossings,Number(expect),'at '+s+' gait '+gait+' tree '+blocked);
      if(expect)assert(steps>=50&&steps<=57);
      assert(p.s>s+4&&!p.leap);
    }finally{setObstacles('landing',null);}
  }
});

test('jump compresses, tucks every hoof above the surveyed crest and lands forefeet first without mid-air impacts',()=>{
  const x=4.791,s=928.201;
  for(const horse of horses)for(const gait of [2,3]){
    const root=new Group(),body=new Group(),stride=createStride(root,horse,.26);
    root.add(body);
    const p=offRoad(x,s-9,0,gait);
    const clearance=[Infinity,Infinity,Infinity,Infinity],landed=[];
    let rise=0,crouch=0,flight=0;
    for(let n=0;n<160;n++){
      travel(p,tick,gait,0,false);
      root.position.set(p.x,terrain(p.x,p.s),0);
      const pose=stride.update(tick,p.speed,0,p.s,terrain,body,undefined,0,0,p.leap);
      if(!p.leap)continue;
      if(p.leap<.2)crouch=Math.min(crouch,pose.bob);
      rise=Math.max(rise,pose.bob);
      if(p.leap>.22&&p.leap<.76){
        assert(!pose.impacts&&stride.feet.every(f=>!f.stance&&!f.impact),'airborne shoes cannot emit hoofbeats');
        flight++;
      }
      if(p.leap>.43&&p.leap<.57){
        for(const i of [0,2]){
          const lead=stride.feet[i].sole,other=stride.feet[i+1].sole;
          assert(Math.hypot(lead.y-other.y,lead.z-other.z)>.115,'retain a visible lead limb in profile');
        }
      }
      stride.feet.forEach((f,i)=>{
        const dz=Math.abs(-f.sole.z-s);
        if(dz<.62)clearance[i]=Math.min(clearance[i],f.sole.y-terrain(x,s)-.322);
        if(p.leap>.55&&f.impact)landed.push(i);
      });
    }
    assert(flight>24&&crouch<-.015&&rise>.34&&rise<.52);
    assert(clearance.every(m=>m>.035&&m<1),JSON.stringify(clearance));
    assert(landed.length>=4&&landed[0]<2&&landed[1]<2&&landed[2]>=2,JSON.stringify(landed));
  }
});
