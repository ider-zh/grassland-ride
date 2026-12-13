import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {horses} from '../src/cast.js';
import {createStride} from '../src/stride.js';
import {fastRun,Sprint} from '../src/sprint.js';
import {startAt,travel} from '../src/navigation.js';

function measure(horse,speed){
  const root=new Group(),body=new Group();root.add(body);
  const gait=createStride(root,horse);
  const hz=gait.update(.001,speed,0,0,()=>0,body).phase*1000;
  const dt=1/(120*hz),beats=[],stride=[];
  for(let i=1;i<=360;i++){
    const pose=gait.update(dt,speed,0,i*speed*dt,()=>0,body);
    if(i<=240)continue;
    const feet=gait.feet;
    const land=feet.flatMap((f,j)=>f.impact?[j]:[]);
    if(land.length)beats.push(land);
    const z=feet.map(f=>f.joints[4].z);
    stride.push({air:feet.every(f=>!f.stance),reach:Math.max(...z)-Math.min(...z),
      fore:Math.max(feet[0].sole.y,feet[1].sole.y),hind:Math.max(feet[2].sole.y,feet[3].sole.y),
      pitch:pose.pitch,bob:pose.bob});
  }
  const high=key=>Math.max(...stride.map(p=>p[key]));
  const span=key=>high(key)-Math.min(...stride.map(p=>p[key]));
  return {beats,air:stride.filter(s=>s.air).length,reach:high('reach'),fore:high('fore'),hind:high('hind'),pitch:span('pitch'),bob:span('bob')};
}
test('fast run has a diagonal pair, a sprint splits it into four ordered contacts',()=>{
  for(const h of horses){
    const run=measure(h,fastRun),sprint=measure(h,h.sprint.peak);
    assert.deepEqual(run.beats,[[0,3],[1],[2]],h.id+' three beats '+JSON.stringify(run.beats));
    assert.deepEqual(sprint.beats,[[3],[0],[1],[2]],h.id+' four beats');
  }
});
test('extended gallop opens the silhouette, lifts the hooves and gathers in suspension',t=>{
  for(const h of horses){
    const run=measure(h,fastRun),sprint=measure(h,h.sprint.peak);
    const detail=JSON.stringify({horse:h.id,run,sprint});
    t.diagnostic('Stride profile '+detail);
    assert(sprint.reach>run.reach+.38,detail);
    assert(sprint.fore>run.fore+.16&&sprint.hind>run.hind+.12,detail);
    assert(sprint.air>=run.air+9&&sprint.air<46,detail);
    assert(sprint.pitch>run.pitch+.055&&sprint.bob>run.bob+.035,detail);
  }
});
test('a spent spur loads then drives within the first half-second, including a queued link at speed',()=>{
  const dt=1/60;
  for(const h of horses){
    const p=startAt(996,fastRun),sp=new Sprint(h);
    function step(n){for(let i=0;i<n;i++)travel(p,dt,3,0,false,sp)}
    assert.equal(sp.press(),'started');
    for(let j=0;j<2;j++){
      step(6);assert(sp.cue<-.8,h.id+' missing compression');
      assert(p.speed>=fastRun-.1);
      step(10);assert(sp.cue>.85,h.id+' missing drive');
      assert(p.speed>fastRun+(h.sprint.peak-fastRun)*.47,h.id+' too slow to respond');
      step(30);assert.equal(sp.cue,0);
      sp.press();step(2);assert.equal(sp.cue,0,'early press must not trigger another impulse');
      step(Math.round(h.sprint.duration*60)-69);
      if(!j){
        assert.equal(sp.press(),'linked');
        step(20);assert.equal(sp.cue,0,'queue only');
        step(1);assert.equal(sp.charges,h.sprint.capacity-2);
      }
    }
  }
});

test('a hard climb keeps a racing posture under load, and braking releases it without a one-frame snap',()=>{
  for(const h of horses){
    const root=new Group(),body=new Group();root.add(body);
    const gait=createStride(root,h),sp=new Sprint(h),dt=1/60;
    let s=0;
    function step(){
      sp.advance(dt);
      s+=10.5*dt;
      return gait.update(dt,10.5,0,s,()=>0,body,undefined,sp.cue,sp.pressure);
    }
    assert.equal(step().extension,0);
    sp.press();
    for(let i=0;i<16;i++)step();
    const pulse=sp.cue;
    assert(pulse>.95);
    const memory=new Sprint(h,JSON.parse(JSON.stringify(sp.snapshot())));
    assert.equal(memory.pressure,sp.pressure);
    sp.cancel();
    assert(step().cue>pulse*.7);
    for(let i=0;i<60;i++)step();
    assert.equal(step().extension,0);
    sp.press();
    for(let i=0;i<60;i++)step();
    assert(step().extension>.6);
    sp.cancel();
    assert(step().extension>.6);
    for(let i=0;i<60;i++)step();
    assert.equal(step().extension,0);
  }
});

test('only a driving hind hoof kicks a brief plume and water or rain suppresses dry dust',async()=>{
  const {Scene,PerspectiveCamera,Vector3}=await import('three');
  const {trailDust}=await import('../src/trail-dust.js');
  const scene=new Scene(),dust=trailDust(scene),camera=new PerspectiveCamera();
  const feet=Array.from({length:4},()=>({sole:new Vector3(0,1,-996),stance:true}));
  const geometry=scene.children[0].geometry,draw=()=>{
    dust.draw(camera);
    return geometry.drawRange.count;
  };
  function kick(index,speed,rain=0,water=false){
    dust.reset();
    for(const foot of feet)foot.stance=true;
    const step=(t)=>dust.step(t,996,speed,feet,{yaw:0,cue:1,water,rain,snow:0,hour:10});
    step(0);feet[index].stance=false;step(1/60);step(.12);
    return draw();
  }
  assert.equal(kick(0,16),0);
  assert.equal(kick(3,10.5),0);
  assert.equal(kick(2,16,1),0);
  assert.equal(kick(2,16,0,true),0);
  assert(kick(2,16)>0);
  const first=geometry.attributes.position.array.slice();
  assert(first.every(Number.isFinite));
  assert(kick(2,16)>0);
  assert.deepEqual(geometry.attributes.position.array,first);
  dust.step(1,996,16,feet,{yaw:0,cue:0,water:false,rain:0,snow:0,hour:10});
  assert.equal(draw(),0);
});

test('a bracer pressing along a lock deflects the tip without shortening or stretching it',async()=>{
  const {Matrix4,Vector3}=await import('three');
  const {createSolver,guide}=await import('../src/strands.js');
  const lock=guide([1.1,1,.9].map(y=>new Vector3(0,y,0)),2,
    {flex:.00002,inertia:.7,drag:8,axis:new Vector3(0,1,0),twist:0,width:.04});
  const glove=new Vector3(0,.84,0);
  const solver=createSolver([lock],[],(_g,_i,p)=>{
    if(p.distanceToSquared(glove)>=.08**2)return false;
    p.sub(glove).setLength(.08).add(glove);return true;
  });
  solver.advance(1/60,0,new Matrix4(),new Vector3(),0,()=>{});
  const report=solver.inspect();
  assert(report.stretch<.001&&report.penetration<.0001,JSON.stringify(report));
  assert(lock.nodes[2].distanceTo(glove)>=.08-1e-5);
  assert(lock.nodes[2].y<1);
});
