import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {clearTrail} from '../src/lenses.ts'
import {passable,routeX,setObstacles,terrain} from '../src/route.ts'
import {startAt,travel} from '../src/navigation.ts'

test('a fresh walk starts from rest, merges smoothly and stays in the pasture',()=>{
  const p=startAt(0,0,'verge')
  let meters=0
  for(let i=0;i<1800;i++){
    const v=p.speed
    meters+=travel(p,1/60,0,0,false)
    assert.ok(Math.abs(v-p.speed)<.05)
  }
  assert.ok(p.auto&&!p.verge&&meters>44&&meters<47)
  assert.equal(p.x,routeX(p.s))
})

test('a safety return after manual steering ends without taking the reins back',()=>{
  const s=1000
  const p=Object.assign(startAt(s,7.4),{x:routeX(s)+155,yaw:-Math.PI/2,auto:false,manual:true})
  let returning=false,free=0
  for(let i=0;i<3600;i++){
    travel(p,1/60,2,0,false)
    assert.equal(p.auto,false)
    if(p.assist==='return')returning=true
    else if(returning&&++free===60)break
  }
  assert.equal(free,60)
  assert.ok(Math.abs(p.offset)<2)
})

test('the chase camera clears a trunk and ignores a low stone on the same ray',()=>{
  const y=terrain(0,100)+2
  const eye=new Vector3(0,y,6),look=new Vector3(0,y,0)
  const item={x:0,z:96,r:.85}
  try{
    setObstacles('camera',[item])
    clearTrail(eye,look,100)
    assert.ok(eye.z>2.4&&eye.z<3.15)
    eye.z=6
    setObstacles('camera',[{...item,stone:{top:y-1.4}}])
    clearTrail(eye,look,100)
    assert.equal(eye.z,6)
  }finally{setObstacles('camera',null)}
})

test('scenery that fades in the sightline still blocks the horse but leaves the orbit intact',()=>{
  const x=routeX(100),y=terrain(x,100)+2
  const eye=new Vector3(x,y,6),look=new Vector3(x,y,0)
  try{
    setObstacles('trees',[{x,z:96,r:.85,fades:true}])
    assert.equal(passable(x,96),false)
    clearTrail(eye,look,100)
    assert.equal(eye.z,6)
    // The tree must not hide a separate solid wall from the same sweep.
    setObstacles('wall',[{x,z:95,r:.8}])
    clearTrail(eye,look,100)
    assert.ok(eye.z>3.7&&eye.z<4)
  }finally{setObstacles('trees',null);setObstacles('wall',null)}
})

test('a sloped sightline uses the height at the projected rock position',()=>{
  const y=terrain(0,100)+2
  const eye=new Vector3(0,y+3,6),look=new Vector3(0,y,0)
  try{
    setObstacles('slope',[{x:0,z:95.5,r:.8,stone:{top:y+1.3}}])
    clearTrail(eye,look,100)
    assert.equal(eye.z,6)
  }finally{setObstacles('slope',null)}
})

test('a sustained wall eases the chase in and out at a bounded speed across tick rates',()=>{
  const y=terrain(0,100)+2
  const eye=new Vector3(),look=new Vector3(0,y,0)
  for(const hz of [30,60,120]){
    let pull=0
    function step(){
      eye.set(0,y,6)
      const previous=pull
      pull=clearTrail(eye,look,100,1/hz,previous)
      assert.ok(Math.abs(pull-previous)<=1.6/hz+1e-9)
      assert.ok(Math.abs(eye.z+pull-6)<1e-8)
    }
    try{
      setObstacles('wall',[{x:0,z:96,r:.85}])
      for(let i=0;i<hz/10;i++)step()
      assert.ok(pull>0&&pull<=.16)
      for(let i=0;i<hz*4;i++)step()
      assert.ok(eye.z>2.8&&eye.z<2.85)
      eye.set(0,y,6)
      assert.equal(clearTrail(eye,look,100,0,pull),pull)
    }finally{setObstacles('wall',null)}
    for(let i=0;i<hz*5;i++)step()
    assert.ok(eye.z>5.99)
  }
})
