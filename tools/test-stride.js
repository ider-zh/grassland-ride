// Run with node tools/test-stride.js after installing the project dependencies.
import assert from 'node:assert/strict';
import * as T from 'three';
import {horses} from '../src/cast.js';
import {createStride} from '../src/stride.js';
import {createQuarters} from '../src/quarters.js';
import {travel,startAt,gradient} from '../src/navigation.js';
import {fastRun,Sprint} from '../src/sprint.js';
import {terrain} from '../src/route.js';

function checkSkin(mesh){
  const {attributes,index}=mesh.geometry,tri=index.array,edges=new Map();
  const count=attributes.position.count;
  // Closed, consistently oriented triangles share each edge exactly twice.
  for(let t=0;t<tri.length;t+=3)for(let j=0;j<3;j++){
    const a=tri[t+j],b=tri[t+(j+1)%3],id=Math.min(a,b)*count+Math.max(a,b);
    if(!edges.has(id))edges.set(id,a);
    else{assert.equal(edges.get(id),b);edges.set(id,-1);}
  }
  assert([...edges.values()].every(x=>x===-1));
  assert.equal(count-edges.size+tri.length/3,2);
  const w=attributes.skinWeight.array;
  for(let i=0;i<w.length;i+=4){
    assert(Math.abs(w[i]+w[i+1]+w[i+2]+w[i+3]-1)<1e-6);
    assert(Math.min(w[i],w[i+1],w[i+2],w[i+3])>=0);
  }
}

const stats={steps:0,contacts:0,ridgeSteps:0,sprintSteps:0,sprintContacts:0,drift:0,lateral:0,loaded:0,folded:0};
function exercise(horse,dt){
  const root=new T.Group(),body=new T.Group();root.add(body);
  const gait=createStride(root,horse),skin=createQuarters(body,new T.MeshStandardMaterial({color:horse.coat}),horse);
  const mesh=body.children[0];checkSkin(mesh);
  let previous=[],turn=0;
  function update(p,jump=false){
    stats.steps++;
    turn+=(T.MathUtils.clamp(p.turn*Math.max(p.speed*.21,.82),-1.55,1.55)-turn)*(1-Math.exp(-dt*6.5));
    root.position.set(p.x,terrain(p.x,p.s),0);
    root.rotation.set(Math.atan(gradient(p.x,p.s,p.yaw)),p.yaw,0,'YXZ');
    const pose=gait.update(dt,p.speed,turn,p.s,terrain,body,undefined,p.cue,p.pressure);
    stats.contacts+=pose.impacts;
    assert.equal(pose.impacts,gait.feet.filter(f=>f.impact).length);
    if(jump)assert.equal(pose.impacts,0);
    skin(gait.feet);
    if(stats.steps%24===0){
      root.updateMatrixWorld(true);mesh.skeleton.update();
      assert(mesh.skeleton.boneMatrices.every(Number.isFinite));
    }
    gait.feet.forEach((f,k)=>{
      if(!jump&&f.stance&&previous[k])stats.drift=Math.max(stats.drift,f.sole.distanceTo(previous[k]));
      previous[k]=f.stance?f.sole.clone():null;
      const [,e,c,a,h]=f.joints;
      stats.lateral=Math.max(stats.lateral,Math.abs(h.x-f.x));
      assert(h.x*f.side>0,'hoof crossed the centreline');
      assert(Math.abs(h.z-f.z)<1.03,'hoof outside its reach');
      if(f.fore){
        const angle=(Math.atan2(a.z-c.z,c.y-a.y)-Math.atan2(c.z-e.z,e.y-c.y))*180/Math.PI;
        assert(angle>0&&angle<115);
        if(f.stance)stats.loaded=Math.max(stats.loaded,angle);
        else stats.folded=Math.max(stats.folded,angle);
      }
    });
  }
  for(const gaitIndex of [-1,0,1,2,3]){
    let p=startAt(980,[0,1.65,3.75,7.4,10.5][gaitIndex+1]);
    p.x+=15;update(p,true);
    p=startAt(p.s,p.speed);update(p,true);
    for(const f of gait.feet)assert(Math.abs(f.joints[4].x-f.x)<.04,'old contact survived return to trail');
    for(let i=0;i<16/dt;i++){
      travel(p,dt,gaitIndex,i*dt<5?1:i*dt<10?-1:0,false);
      update(p);
    }
    if(gaitIndex===-1)assert(gait.feet.every(f=>f.stance),'turn did not settle');
  }
  const p=startAt(1230,0);update(p,true);
  for(const gaitIndex of [0,1,2,3,-1,3,-1]){
    for(let i=0;i<4/dt;i++){travel(p,dt,gaitIndex,0,false);update(p);}
  }
  assert(gait.feet.every(f=>f.stance));
  for(const detour of [false,true]){
    const p=startAt(detour?5880:5710,7.4,detour?'chimes':undefined);
    update(p,true);
    // Both profiles exercise sloped landings, the spiral off the overlook,
    // a change of pace at the bells and the full descent into the lake.
    while(p.s<6350){
      const target=detour&&Math.abs(p.s-6080)<12?1:p.s<5900?2:3;
      travel(p,dt,target,0,false);
      update(p);stats.ridgeSteps++;
      for(const foot of gait.feet){
        const {x,y,z}=foot.sole;
        const clearance=y-terrain(x,-z);
        assert.ok(foot.stance?Math.abs(clearance)<1e-6:clearance>=-1e-6);
      }
    }
  }
  // Hit the high speed limit, steer on the meadow, then take both
  // ridgeline routes using every available linked burst at 60 and 120 Hz.
  for(const station of [996,5710,5880]){
    const p=startAt(station,fastRun,station===5880?'chimes':undefined);
    const sprint=new Sprint(horse);
    update(p,true);
    let peak=0,high=0;
    for(let i=0;i<100/dt;i++){
      const time=i*dt;
      if(sprint.canLink||!sprint.active)sprint.press();
      const steer=station===996&&time>=2&&time<5?Math.sign(Math.sin((time-2)*Math.PI*2)):0;
      travel(p,dt,3,steer,false,sprint);
      p.cue=sprint.cue;p.pressure=sprint.pressure;
      peak=Math.max(peak,p.speed);
      const before=stats.contacts;
      update(p);
      if(p.speed>fastRun+.5){high++;stats.sprintSteps++;stats.sprintContacts+=stats.contacts-before}
      for(const foot of gait.feet){
        const {x,y,z}=foot.sole,clearance=y-terrain(x,-z);
        assert.ok(foot.stance?Math.abs(clearance)<1e-6:clearance>=-1e-6);
      }
      if(station===996?time>=8:p.s>=6350)break;
    }
    assert(high>2/dt&&peak<=horse.sprint.peak+.001);
    if(station===996)assert(peak>horse.sprint.peak-.03);
    else assert(p.s>=6350);
  }
}
for(const horse of horses)for(const dt of [1/60,1/120])exercise(horse,dt);
assert.equal(stats.drift,0);
assert(stats.lateral<.24);
assert(stats.loaded<6&&stats.folded>90);
console.log(stats);

// Replay a recorded gait while the local clock runs fractionally faster.
// Include a wrap and a seek, then return to the unmodified simulation clock.
{
  function rig(){
    const root=new T.Group(),body=new T.Group();root.add(body);
    const gait=createStride(root,horses[0],.99);
    return {feet:gait.feet,step:(dt,s,phase)=>gait.update(dt,3.75,0,s,()=>0,body,phase)};
  }
  const live=rig(),replay=rig(),dt=1/60;
  for(let i=0;i<210;i++){
    const s=i*dt*3.75,phase=live.step(dt,s).phase;
    const p=replay.step(dt*1.004,s,phase);
    assert.equal(p.phase,phase);
    replay.feet.forEach((f,k)=>{
      assert.equal(f.stance,live.feet[k].stance);
      assert(f.sole.distanceTo(live.feet[k].sole)<1e-8);
    });
  }
  const seek=replay.step(0,13,.73);
  assert.equal(seek.phase,.73);
  assert.equal(seek.impacts,0);
  assert(replay.step(dt,13+dt*3.75).phase>.73);
}
