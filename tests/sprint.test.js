import test from 'node:test';
import assert from 'node:assert/strict';
import {horses} from '../src/cast.js';
import {gaits,startAt,travel} from '../src/navigation.js';
import {Sprint} from '../src/sprint.js';

const tick=1/60;
function ride(sprint,path,steps,gait=3,steer=0){
  for(let n=0;n<steps;n++)travel(path,tick,gait,steer,false,sprint);
}
test('fast run stays at the former speed and a tap gives Frost a short, faster stride',()=>{
  assert.equal(gaits.at(-1),'快跑');
  const sp=new Sprint(horses[0]),p=startAt(996,10.5);
  ride(sp,p,6);
  assert.ok(p.speed<=10.51);
  assert.equal(sp.press(),'started');
  assert.equal(sp.charges,2);
  const start=p.s;
  ride(sp,p,1);
  assert(p.speed<11,'instant velocity change');
  ride(sp,p,119);
  assert(p.speed>15.6&&p.speed<=16.01);
  assert(p.s-start>27);
  ride(sp,p,60);
  assert(!sp.active);
  ride(sp,p,120);
  assert(p.speed>9.1&&p.speed<10.6);
});

test('an early double press costs nothing, only the last part of a stride can queue another charge',()=>{
  const sp=new Sprint(horses[0]),p=startAt(998,10.5);
  sp.press();
  ride(sp,p,30);
  assert.equal(sp.press(),'early');
  assert.equal(sp.charges,2);
  ride(sp,p,120);
  assert.equal(sp.press(),'linked');
  assert.equal(sp.press(),'linked');
  assert.equal(sp.charges,2);
  ride(sp,p,30);
  assert(sp.active&&!sp.queued);
  assert.equal(sp.charges,1);
  assert.equal(sp.remaining,3);
  ride(sp,p,35);
  assert(p.speed>15.8);
  ride(sp,p,145);
  assert.equal(sp.charges,1);
  assert(!sp.active);
});

test('each horse has a distinct burst and recovers a spent charge after a short rest',()=>{
  const cases=[[3,16,180,156],[2,17.2,168,138],[4,15.4,192,180]];
  for(const [index,[capacity,peak,ticks,recharge]] of cases.entries()){
    const sp=new Sprint(horses[index]),p=startAt(990,10.5);
    assert.equal(sp.charges,capacity);
    for(let count=0;count<capacity;count++){
      assert.equal(sp.press(),'started');
      ride(sp,p,ticks-1);
      if(!count)assert(Math.abs(p.speed-peak)<.03);
      assert(sp.active);
      ride(sp,p,1);
      assert(!sp.active);
    }
    assert.equal(sp.press(),'empty');
    ride(sp,p,54);
    assert.equal(sp.charges,0);
    ride(sp,p,recharge-1);
    assert.equal(sp.charges,0);
    ride(sp,p,1);
    assert.equal(sp.charges,1);
    ride(sp,p,recharge*capacity);
    assert.equal(sp.charges,capacity);
  }
});

test('slowing down and meeting an obstacle both clear the pending sprint',async()=>{
  const {setObstacles}=await import('../src/route.js');
  for(const block of [false,true]){
    const sp=new Sprint(horses[0]),p=startAt(995,10.5);
    sp.press();ride(sp,p,153);
    sp.press();
    if(block){
      p.auto=false;p.yaw=0;
      setObstacles('test-sprint',[{x:p.x,z:p.s+.87,r:.82}]);
    }
    try{
      ride(sp,p,1,block?3:2);
      assert.equal(p.blocked,block);
      assert(!sp.active&&!sp.queued);
      assert.equal(sp.charges,2);
      if(block)assert(p.speed===0);
    }finally{setObstacles('test-sprint',null)}
  }
});

test('continuing a ride preserves a pending sprint, changing horse cannot reset energy',()=>{
  const sp=new Sprint(horses[0]),p=startAt(1000,10.5);
  sp.press();ride(sp,p,150);sp.press();
  const memory=JSON.parse(JSON.stringify(sp.snapshot()));
  const resumed=new Sprint(horses[0],memory),copy={...p};
  assert(resumed.active&&resumed.queued);
  ride(sp,p,64);ride(resumed,copy,64);
  assert.equal(copy.s,p.s);
  assert.deepEqual(resumed.snapshot(),sp.snapshot());
  const other=new Sprint(horses[2],memory);
  assert.equal(other.charges,2);
  assert(!other.active&&!other.queued);
  assert.equal(new Sprint(horses[0],other.snapshot()).charges,2);
  const forged=new Sprint(horses[0],{horse:'frost',reserve:199,remaining:999,queued:true,rest:Infinity});
  assert(!forged.active&&forged.charges<=3);
});

test('extended sprinting still responds to steering and cannot skip a thin collision',async()=>{
  const {setObstacles}=await import('../src/route.js');
  const sp=new Sprint(horses[1]),p=startAt(1000,10.5);
  sp.press();ride(sp,p,72);
  p.auto=false;p.turn=0;p.yaw=0;
  ride(sp,p,30,3,1);
  assert(p.yaw<-.25,'a held turn must change direction by at least 14 degrees in half a second');
  assert(p.speed<16,'let the horse gather under steering');
  p.turn=p.yaw=0;
  const at=p.s+.122;
  setObstacles('test-thin',[{x:p.x,z:at,r:.10}]);
  try{
    ride(sp,p,1);
    assert(p.blocked&&p.s<at&&!sp.active);
  }finally{setObstacles('test-thin',null)}
});

test('at full speed all three mounts lengthen their stride and increase cadence without slipping',async()=>{
  const {Group}=await import('three');
  const {createStride}=await import('../src/stride.js');
  for(const h of horses){
    for(const speed of [10.5,h.sprint.peak]){
      const root=new Group(),body=new Group();root.add(body);
      const gait=createStride(root,h);
      let contacts=0,maxReach=0,overlap=0;
      const down=[];
      for(let i=0;i<=360;i++){
        const pose=gait.update(tick,speed,0,i*speed/60,()=>0,body);
        contacts+=pose.impacts;
        if(gait.feet.every(f=>!f.stance))overlap++;
        gait.feet.forEach((f,j)=>{
          if(f.stance&&down[j])assert(f.sole.distanceTo(down[j])<1e-7);
          down[j]=f.stance?f.sole.clone():null;
          maxReach=Math.max(maxReach,Math.abs(f.joints[4].z-f.z));
        });
      }
      const hz=contacts/24;
      if(speed===10.5)assert(hz>1.8&&hz<2.1);
      else{
        assert(hz>2.18&&hz<2.6,h.id+' peak cadence '+hz);
        assert(speed/hz>6&&speed/hz<7.65);
        assert(maxReach<1.03,h.id+' stretch '+maxReach);
        assert(overlap>52&&overlap<138);
      }
    }
  }
});
