import test from 'node:test'
import assert from 'node:assert/strict'
import {horseLevel} from '../src/audio/attenuation.ts'
import {Scene} from 'three'
import {createLife} from '../src/life.ts'
import {chapters,routeX} from '../src/route.ts'
import {startAt} from '../src/navigation.ts'
import {obstruction,framing} from '../src/audio/occlusion.ts'
import {soundProfile} from '../src/audio/acoustics.ts'
import {gate,mergeAt} from '../src/circuit.ts'
import {soundStep} from '../src/audio/timeline.ts'

test('the camera can pull away to silence without losing the near field or doubling rolloff',()=>{
  const levels=[2,3,5,7,9,14,20,35].map(d=>20*Math.log10(horseLevel('hoof',d)))
  const targets=[3,2,0,-4,-8,-13,-19,-28]
  levels.forEach((db,i)=>assert.ok(Math.abs(db-targets[i])<.1))
  for(const part of ['hoof','body','breath','tack','metal','cloth','air']){
    let prev=2
    for(let cm=0;cm<=6100;cm++){
      const g=horseLevel(part,cm/100)
      assert.ok(g>=0&&g<=prev+1e-8)
      if(cm)assert.ok(prev-g<.02)
      prev=g
    }
    assert.equal(prev,0)
    if(!['hoof','body'].includes(part))assert.equal(horseLevel(part,20),0)
  }
})


test('a takeoff, a ridge eagle and a goose have distinct identities in absolute coordinates',()=>{
  const life=createLife(new Scene())
  const read=(s,x,t=0,h=10,speed=0)=>{
    life(t,s,x,h,1,speed)
    return life.sources().birds
  }
  assert.equal(read(990,routeX(990)).length,0)
  const still=read(192,routeX(192))
  assert.ok(still.some(b=>b.species==='songbird'&&b.lift===null))
  const takeoff=read(192,routeX(192),1,10,10.5)
  const moving=read(192,routeX(192),1.35,10,10.5)
  assert.equal(takeoff[0].lift,1)
  assert.equal(takeoff[0].id,moving[0].id)
  assert.ok(moving[0].y>takeoff[0].y&&moving[0].z<takeoff[0].z)
  assert.ok(read(6070,routeX(6070)).some(b=>b.species==='eagle'))
  const {x,s}=startAt(13620)
  const flock=read(s,x)
  assert.ok(flock.some(b=>b.species==='goose'))
  assert.equal(new Set(flock.map(b=>b.id)).size,flock.length)
  assert.equal(read(s,x,2,23).length,0)
})


test('mountains muffle an emitter along the actual ray, and camera framing has a soft shoulder',()=>{
  const ear={position:{x:0,y:3,z:-7120},forward:{x:0,y:0,z:-1},up:{x:0,y:1,z:0},fov:60,aspect:2}
  const point={x:0,y:3,z:-7140}
  assert.equal(obstruction(ear.position,point,()=>2),0)
  let queries=0
  assert.equal(obstruction(ear.position,point,(x,s)=>{queries++;return Math.abs(s-7130)<3?7:1}),1)
  assert(queries>0&&queries<=12)
  assert.equal(framing(ear,point),1)
  const edge=framing(ear,{...point,x:24})
  const behind=framing(ear,{...point,z:-7100})
  assert(behind>0&&behind<.45&&edge>behind&&edge<1)
  assert(framing({...ear,fov:30},{...point,x:24})<edge)
  assert(framing(ear,{...point,y:27})<edge)
})

test('all 13 acoustic profiles blend through boundaries and the second lap',()=>{
  const all=chapters.map(c=>soundProfile(c.at))
  assert.equal(new Set(all.map(a=>JSON.stringify(a))).size,13)
  const continuous=(left,right)=>{
    for(const part of Object.keys(left))assert(Math.abs(left[part]-right[part])<.0001)
  }
  for(const {at} of chapters.slice(1))continuous(soundProfile(at-.01),soundProfile(at+.01))
  continuous(soundProfile(mergeAt-.01),soundProfile(gate))
  assert(soundProfile(4120).leaves>soundProfile(5880).leaves)
  assert(soundProfile(9800).echo>soundProfile(0).echo)
})

test('a flock takes off once, in staggered order and keeps its original lift time',()=>{
  const life=createLife(new Scene())
  life(0,192,routeX(192),11,1,10)
  life(.1,193,routeX(193),11,1,10)
  const birds=life.sources().birds
  assert.ok(birds.some(b=>b.airborne)&&birds.some(b=>!b.airborne))
  life(1.6,205,routeX(205),11,1,10)
  assert.ok(life.sources().birds.every(b=>b.airborne&&b.lift===0))
})

test('an audio probe copies the hoof at impact',()=>{
  const foot={impact:true,fore:true,side:-1,sole:{x:3,y:1,z:-210}}
  const state={feet:[foot],mark:10935,t:34,s:210,speed:7.4,impacts:1}
  const hit=soundStep(state,1/60)
  foot.sole.z=-318
  foot.impact=false
  assert.equal(hit.ambience.feet[0].sole.z,-210)
  assert.equal(hit.ambience.mark,10935)
  assert.equal(soundStep(state,2/60).ambience.feet.length,0)
})
