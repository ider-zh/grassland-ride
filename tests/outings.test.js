import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createLife} from '../src/life.ts'
import {routeX} from '../src/route.ts'

test('a quiet approach lets the ford flock feed, while a charge sends it into flight',()=>{
  const life=createLife(new T.Scene())
  function observe(t,s,speed,hour=10){
    life(t,s,routeX(s),hour,1,speed)
    return life.sources().birds
  }
  const near=observe(0,195,1.65)
  assert.ok(near.length>4&&near.every(b=>b.activity==='alert'))
  for(let i=1;i<=180;i++)observe(i/60,195+i/45,1.4)
  const feeding=observe(3.1,199,0)
  assert.ok(feeding.some(b=>b.activity==='feeding'&&b.lift===null))
  observe(3.2,199,8)
  assert.ok(observe(4.2,206,8).every(b=>b.activity==='flight'&&b.lift===3.2))
  for(let t=5;t<21;t+=.1)observe(t,197,0)
  assert.ok(observe(21,197,0).some(b=>b.activity==='feeding'&&b.lift===null))
  assert.equal(observe(22,197,0,23).length,0)
  life.restore()
  assert.ok(observe(0,197,0).every(b=>b.activity==='alert'))
})

test('the shutter rejects a bird behind the camera, behind a barrier or too far into its fade',async()=>{
  const {birdInFrame}=await import('../src/nature.ts')
  const camera=new T.PerspectiveCamera(42,16/9,.08,100)
  camera.position.set(0,3,0)
  const bird={activity:'flight',x:0,y:3,z:-210,size:.7}
  const caption=(changes={},blockers=[])=>birdInFrame(camera,200,[{...bird,...changes}],blockers)
  assert.match(caption(),/惊飞/)
  assert.equal(caption({z:-188}),'')
  assert.equal(caption({x:9}),'')
  const wall=new T.Mesh(new T.BoxGeometry(1,2,.2))
  wall.position.set(0,3,-5);wall.updateMatrixWorld()
  assert.equal(caption({},[wall]),'')
  assert.equal(caption({size:.045}),'')
})

test('the optional ridge run rewards three actual crossings, with no reward for riding straight',async()=>{
  const {startAt,travel}=await import('../src/navigation.ts')
  const {passable}=await import('../src/route.ts')
  function ride(inputs){
    const path=startAt(5950,7.4,'flags')
    let best=0,wasActive=false
    while(path.s<6105){
      let steer=0
      if(inputs.length&&path.s>=inputs[0][0])steer=inputs.shift()[1]
      travel(path,1/60,2,steer,false)
      assert.ok(path.auto&&passable(path.x,path.s))
      if(path.flags){wasActive=true;best=Math.max(best,path.flags.hits)}
    }
    assert.ok(wasActive)
    assert.ok(!path.flags&&Math.abs(path.offset)<.001)
    return best
  }
  assert.equal(ride([[5950,-1],[5976,1],[6020,-1]]),3)
  assert.equal(ride([[5950,1],[5976,-1],[6020,1]]),0)
  assert.equal(ride([]),0)
})

test('the ribbon spur skirts the chime tower, reaches a separate viewpoint and merges without a cut',async()=>{
  const {startAt,travel}=await import('../src/navigation.ts')
  const {passable,branchLane}=await import('../src/route.ts')
  const {createCamp}=await import('../src/camp.ts')
  createCamp(new T.Scene())
  const p=startAt(6050,7.4,'overlook')
  let closest=Infinity,seen=false
  for(let k=0;p.s<6230&&k<3500;k++){
    const {s,x}=p
    travel(p,1/60,2,0,false)
    assert.ok(passable(p.x,p.s,.24),'blocked near '+p.s)
    assert.ok(Math.hypot(p.x-x,p.s-s)<.13)
    if(Math.abs(p.s-6101)<.1){
      seen=true
      closest=Math.min(closest,Math.abs(p.offset-branchLane(p.s)-6.3))
    }
  }
  assert.ok(seen&&closest<.05)
  assert.ok(p.auto&&!p.chimes&&!p.overlook&&p.s>6229&&Math.abs(p.offset)<.001)
})

test('the dog finds a stray, waits for a walking rider and brings the lamb safely to its ewe',async()=>{
  const {createCamp}=await import('../src/camp.ts')
  const {createLand}=await import('../src/land.ts')
  const {startAt,travel}=await import('../src/navigation.ts')
  const {passable}=await import('../src/route.ts')
  const scene=new T.Scene(),life=createLife(scene)
  createCamp(scene)
  const land=createLand(scene)
  const p=startAt(8392)
  land.prepare(p.s,p.x,0)
  life(0,p.s,p.x,22)
  life.callDog(0)
  let found=false,escorted=false,home=false,prior
  for(let k=1;k<60*27;k++){
    // Let the dog run out ahead, then walk along the normal trail.
    travel(p,1/60,k<300?-1:0,0,false)
    life(k/60,p.s,p.x,22,1,p.speed)
    const {dog,sheep}=life.sources()
    assert.ok(dog&&sheep)
    assert.ok(passable(dog.x,-dog.z)&&passable(sheep.x,-sheep.z))
    if(k<300)assert.ok(-sheep.z<8406)
    if(prior)assert.ok(Math.hypot(sheep.x-prior.x,sheep.z-prior.z)<.1,'no teleporting')
    prior=sheep
    found||=Math.hypot(sheep.x-dog.x,sheep.z-dog.z)<2.6
    escorted||=-sheep.z>8411
    if(-sheep.z>8417&&sheep.x< -38.5){home=true;break}
  }
  assert.ok(found&&escorted&&home)
  life.restore()
  life(0,8392,routeX(8392),22)
  assert.ok(-life.sources().sheep.z<8406)
})

test('a steady canter after a wave brings the wild horses alongside, while a sprint breaks formation',()=>{
  const life=createLife(new T.Scene())
  let s=2940,t=0
  life(0,s,routeX(s),12,1,7)
  function run(seconds,speed){
    let closest=Infinity
    for(let i=0;i<seconds*60;i++){
      t+=1/60;s+=speed/60
      const x=routeX(s)
      life(t,s,x,12,1,speed)
      const horse=life.sources().horse
      if(horse)closest=Math.min(closest,Math.hypot(horse.x-x,horse.z+s))
    }
    return closest
  }
  assert.ok(run(2,7)>4)
  life.wave(t)
  assert.ok(run(8,7)<3.85)
  assert.ok(run(1,7)>1.8,'the foal keeps clear of the saddle')
  run(2,13)
  assert.ok(run(1,10)>4)
  life.restore()
  life(0,2940,routeX(2940),12,1,7)
  assert.ok(Math.abs(life.sources().horse.x-routeX(2940))>3.9)
})

test('grazing animals respond to a quiet greeting but give way to a rush',()=>{
  for(const [s,kind] of [[85,'sheep'],[4190,'deer']]){
    const life=createLife(new T.Scene()),x=routeX(s)
    function distance(t,v){
      life(t,s,x,10,1,v)
      const a=life.sources()[kind]
      return Math.hypot(x-a.x,s+a.z)
    }
    const initial=distance(0,0)
    life.wave(0)
    for(let i=1;i<=240;i++)distance(i/60,0)
    const close=distance(4.1,0)
    assert.ok(close<initial-.55&&close>3,kind+' stays curious at a safe distance')
    for(let i=247;i<=366;i++)distance(i/60,10)
    assert.ok(distance(6.2,10)>initial)
  }
})

test('a startled flock glides back to the quiet ford before settling and feeding',()=>{
  const life=createLife(new T.Scene())
  function sample(t,speed=0){
    life(t,195,routeX(195),10,1,speed)
    return life.sources().birds.find(b=>b.id==='roost-210-0')
  }
  sample(0,8)
  for(let tick=1;tick<140;tick++)sample(tick/10)
  const high=sample(14),low=sample(15.6),settled=sample(18)
  assert.equal(high.activity,'landing')
  assert.ok(high.airborne&&high.y>low.y&&low.y>settled.y)
  assert.equal(high.lift,null)
  assert.equal(settled.activity,'feeding')
  assert.equal(settled.airborne,false)
  sample(19,8)
  assert.equal(sample(19.4,8).activity,'flight')
})
