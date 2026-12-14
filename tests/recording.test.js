import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sample,Journey} from '../src/recording.js';
function frame(t){
  return {s:t,x:1,yaw:.5,speed:1,meters:t,t,hour:11,lean:.1,gait:0,
    horse:'frost',rider:'kite',weather:'sun',eye:[1,2,3],target:[1,1,1],fov:44,
    pose:{phase:t%1,seatHeight:1.91,seatRate:0,lean:0,leanRate:0,gesture:0,patStart:0,restTime:0}};
}
test('180-second buffer is bounded and rejected files leave the previous timeline intact',()=>{
  const t=new Journey();
  for(let i=0;i<6500;i++)t.add(frame(i/30));
  assert.ok(t.duration>=180&&t.duration<180.1);
  const copy=new Journey();
  copy.load(t.serialize(30));
  assert.equal(copy.duration,30);
  assert.throws(()=>copy.load('{"version":"snowline/2","frames":[null,1]}'));
  assert.equal(copy.duration,30);
});
test('angle and gait wrap correctly, teleports cut instantly',()=>{
  const a=frame(.97),b=frame(1.03);a.yaw=3.1;b.yaw=-3.1;
  const mid=sample([a,b],.03);
  assert.ok(Math.abs(mid.yaw-Math.PI)<1e-6);
  assert.ok(mid.pose.phase<.0001);
  b.s=1575;
  assert.equal(sample([a,b],.03).s,a.s);
});

test('60 Hz recording preserves three minutes including the exact last tick',()=>{
  const journey=new Journey()
  for(let i=0;i<=11000;i++)if(journey.needsFrame(i/60))journey.add(frame(i/60))
  const text=journey.serialize(180)
  const copy=new Journey()
  copy.load(text)
  assert.equal(copy.frames.length,10801)
  assert.equal(copy.duration,180)
  assert.ok(text.length<12*1024*1024)
  const cut=copy.frames[70]
  cut.rider='moon'
  assert.equal(sample(copy.frames,70/60).rider,'moon')
  for(const bad of [{rider:'absent'},{calledAt:'no'},{stokedAt:[]},{yaw:null},{eye:[1,2,3000]}]){
    assert.throws(()=>copy.load(JSON.stringify({version:'snowline/2',frames:[frame(0),{...frame(1),...bad}]})))
    assert.equal(copy.duration,180)
  }
})
test('a clock edit across midnight follows the shorter direction',()=>{
  const a=frame(0),b=frame(1)
  a.hour=1;b.hour=23
  assert.equal(sample([a,b],.5).hour,0)
})
test('jump takes interpolate through takeoff and touchdown, validate phase and keep legacy tracks grounded',()=>{
  const [a,b,c,d]=[0,.02,.88,.9].map(frame);
  b.pose.leap=.02;c.pose.leap=.98;
  const tape=new Journey();
  tape.load(JSON.stringify({version:'snowline/2',frames:[a,b,c,d]}));
  for(const [time,progress] of [[.01,.01],[.45,.50],[.89,.99]]){
    assert(Math.abs(sample(tape.frames,time).pose.leap-progress)<1e-6);
  }
  assert.equal(sample([a,d],.5).pose.leap,undefined);
  for(const bad of [null,{},-1.2,1.01]){
    b.pose.leap=bad;
    assert.throws(()=>tape.load(JSON.stringify({version:'snowline/2',frames:[a,b]})));
  }
});

test('a fast camera cut preserves the old framing right until the new shot',()=>{
  const a={...frame(0),fov:54.5,speed:16},b={...frame(1/60),eye:[1,1,3],fov:51,cameraCut:true,speed:16};
  const mid=sample([a,b],1/120);
  assert.equal(mid.fov,a.fov);
  assert.deepEqual(mid.eye,a.eye);
  assert.equal(sample([a,b],1/60).cameraCut,true);
  assert.throws(()=>new Journey().load(JSON.stringify({version:'snowline/2',frames:[a,{...b,cameraCut:'yes'}]})));
});

test('legacy snow pass recordings follow the raised ridge, new takes stay unchanged',async()=>{
  const {terrain,routeX,passable}=await import('../src/route.js');
  const journey=new Journey(),s=6042,x=routeX(s);
  const take=[{...frame(0),s,x,eye:[x,27,7],target:[x,25,0]},
    {...frame(.04),s,x:x-48,eye:[x-47,48,9],target:[x-48,46,0]},
    {...frame(.08),s:7500}];
  journey.load(JSON.stringify({version:'snowline/2',frames:take}));
  const [summit,side,lake]=journey.frames;
  assert.ok(summit.target[1]>terrain(x,s));
  assert.ok(summit.eye[1]>terrain(summit.eye[0],s-summit.eye[2]));
  assert.equal(summit.eye[1]-summit.target[1],2);
  assert.ok(passable(side.x,s));
  assert.ok(Math.abs(side.eye[0]-side.x-1)<1e-10);
  assert.deepEqual(lake,take[2]);
  const copy=new Journey();
  copy.load(journey.serialize(60));
  assert.deepEqual(copy.frames,journey.frames);
});
test('sprint tapes accept Ember at 17.2 m/s, sample the speed ramp, and reject impossible speeds',()=>{
  const travel=(v)=>JSON.stringify({version:'snowline/2',survey:'ridge-1',frames:[
    {...frame(0),horse:'ember',speed:10.5,gait:3},{...frame(.8),horse:'ember',speed:v,gait:3}
  ]});
  const clip=new Journey();
  clip.load(travel(17.2));
  assert.equal(sample(clip.frames,.4).speed,13.85);
  assert.throws(()=>clip.load(travel(18)));
  assert.equal(clip.frames.at(-1).speed,17.2);
  clip.load(travel(10.5));
  assert.equal(clip.frames.at(-1).speed,10.5);
});

test('replay samples the gather and release of a linked spur even at constant speed',()=>{
  const clip=new Journey();
  const a={...frame(0),speed:16},b={...frame(.1),speed:16},c={...frame(.2),speed:16};
  b.pose.spur=-1;c.pose.spur=1;
  b.pose.pressure=.7;c.pose.pressure=1;
  for(const f of [a,b,c])clip.add(f);
  const copy=new Journey();
  copy.load(clip.serialize(1));
  assert.equal(sample(copy.frames,.05).pose.spur,-.5);
  assert.ok(Math.abs(sample(copy.frames,.15).pose.spur)<1e-6);
  assert.equal(sample(copy.frames,.2).pose.spur,1);
  assert.equal(sample(copy.frames,.05).pose.pressure,.35);
  assert.ok(Math.abs(sample(copy.frames,.15).pose.pressure-.85)<1e-6);
  for(const value of [2,-1.01,'0',null]){
    b.pose.spur=value;
    assert.throws(()=>copy.load(clip.serialize(1)));
  }
  assert.equal(copy.frames[1].pose.spur,-1);
  b.pose.spur=-1;
  for(const value of [1.01,-.01,'0',null]){
    b.pose.pressure=value;
    assert.throws(()=>copy.load(clip.serialize(1)));
  }
  assert.equal(copy.frames[1].pose.pressure,.7);
});

import {startAt,travel} from '../src/navigation.js'
import {positionOf,milepost} from '../src/circuit.js'
import {checkPoint,restorePoint} from '../src/wayfinding.js'
test('new takes, checkpoint and rewind follow a switchback and the junction in world space',()=>{
  for(const marker of [8399.5,9260,10400,12450,12999.5,14799.5]){
    const journey=new Journey(),p=startAt(marker,7.4)
    p.lap=2
    for(let i=0;i<20;i++){
      const t=i/60
      travel(p,1/60,2,marker===12450?1:0,false)
      const {x,s,yaw,speed,auto}=p,trail=positionOf(p)
      const at={x,s,yaw,speed,auto,trail,t,gait:2,hour:6.15,meters:9900+i*.12}
      journey.add({...frame(t),...at,eye:[x,130,5],target:[x,128,0]})
      assert.ok(checkPoint(at))
      const q=restorePoint(at)
      assert.ok(q.lap===p.lap&&q.auto===p.auto&&Math.hypot(q.x-x,q.s-s)<.0001)
      assert.ok(Math.abs(milepost(q)-milepost(p))<.0001)
      assert.ok(!checkPoint({...at,trail:{...trail,along:1e8}}))
    }
    const take=new Journey()
    take.load(journey.serialize(30))
    assert.deepEqual(take.frames.at(-1).trail,positionOf(p))
    const mid=sample(take.frames,7.5/60)
    assert.ok(mid.trail&&Math.abs(mid.s-take.frames[7].s)<.07)
    assert.ok(Math.abs(mid.x-take.frames[7].x)<.07)
    for(const fake of [{leg:'elsewhere'},{along:-1000},{lap:-1},{offset:1e8}]){
      const bad=JSON.parse(journey.serialize(15))
      Object.assign(bad.frames[0].trail,fake)
      assert.throws(()=>take.load(JSON.stringify(bad)))
      assert.equal(take.frames.at(-1).s,p.s)
    }
  }
})
test('a saved original valley ride resumes on its original branch and can still pass the old end',()=>{
  const point={t:2,s:6040,hour:18,gait:1,meters:7300,speed:3.75,chimes:true,auto:true}
  assert.ok(checkPoint(point))
  assert.equal(restorePoint(point).x,startAt(6040,3.75,'chimes').x)
  assert.ok(!checkPoint({...point,s:8900}))
  assert.ok(checkPoint({...point,s:8415}))
  assert.equal(restorePoint({...point,s:8415}).leg,'pines')
})
