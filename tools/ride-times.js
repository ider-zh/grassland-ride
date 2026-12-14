// Report riding time, independent of display frame rate. Include the prologue
// road from the meadow and the entire first lap, without cuts or quick links.
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {createLand} from '../src/land.js'
import {createCamp} from '../src/camp.js'
import {gate,milepost,mergeAt,validPosition} from '../src/circuit.js'
import {startAt,travel,gaits} from '../src/navigation.js'
import {passable,terrain} from '../src/route.js'

const scene=new Scene(),land=createLand(scene),hz=60
createCamp(scene)
const marks=[gate,5880,6200,6330,6400,6490,7610,8400,9800,11600,13000,mergeAt]
function measure(gait){
  const path=startAt(0,0,'verge')
  const times=[]
  let ticks=0,meters=0,height=terrain(path.x,path.s),maxStep=0
  while(!path.lap){
    const {x,s}=path
    land.prepare(s,x)
    travel(path,1/hz,gait,0,false)
    const previous=height
    height=terrain(path.x,path.s)
    const d=Math.hypot(path.x-x,path.s-s,height-previous)
    meters+=d
    maxStep=Math.max(maxStep,d)
    assert(path.auto&&!path.blocked&&d>0&&d<.21&&ticks<720000,'halt or discontinuity at '+meters)
    assert(validPosition(path,path.x,path.s)&&passable(path.x,path.s),'illegal path at '+meters)
    ticks++
    const mark=marks[times.length]
    if(path.lap||milepost(path)>=mark)times.push({mark,ticks,meters})
  }
  assert.deepEqual(times.map(q=>q.mark),marks)
  const until=mark=>times.find(p=>p.mark===mark)
  const seconds=(a,b)=>(until(b).ticks-until(a).ticks)/hz
  const loop=meters-until(gate).meters,extension=meters-until(8400).meters
  assert(Math.abs(path.s-gate)<.2&&path.leg==='valley'&&path.lap===1)
  assert(Math.abs(loop-9604)<2&&Math.abs(extension-6440)<15)
  return {gait:gaits[gait+1],ticks,meters,maxStep,loop,extension,lapSeconds:seconds(gate,mergeAt),
    fireToSummit:seconds(8400,13000),baySeconds:seconds(6400,6490),times}
}
const rides=[0,1,2,3].map(measure)
for(const [i,r] of rides.entries())if(i)assert(r.lapSeconds<rides[i-1].lapSeconds)
console.log(JSON.stringify({hz,rides},null,2))
