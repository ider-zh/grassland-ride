import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Vector3} from 'three'
import {records,verifyFiles} from './verify-sprint.mjs'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
function verifyMeter(data,report){
  // Rows are [clip time, lens, saddle range, contacts, flock size, calls, L, R].
  const meter=data.json('meter.json')
  assert.equal(meter.length,report.readings)
  assert.equal(meter.length,report.steps/4)
  for(const [i,r] of meter.entries()){
    assert.equal(r.length,8)
    assert(r.every(Number.isFinite))
    assert.equal(r[0],i/15)
    assert(r[2]>0&&r[3]>=0&&r[4]>=0&&r[5]<=1)
    assert(r[6]>=0&&r[7]>=0)
    if(r[0]<report.lift)assert.equal(r[5],0)
  }
  assert.deepEqual(report.levels.map(x=>x.lens),[0,0,6,0])
  for(const {from,to,lens,metres,liveDb} of report.levels){
    const readings=meter.filter(r=>r[0]>=from&&r[0]<to)
    assert(readings.every(r=>r[1]===lens))
    const avg=f=>readings.reduce((n,row)=>n+f(row),0)/readings.length
    assert.equal(+avg(r=>r[2]).toFixed(2),metres)
    assert.equal(+(10*Math.log10(avg(r=>(r[6]**2+r[7]**2)/2))).toFixed(2),liveDb)
  }
  for(const field of ['liveDb','exportDb']){
    const [near,far,aerial,back]=report.levels.map(p=>p[field])
    assert(near-far>5&&near-aerial>11&&Math.abs(near-back)<1.8)
  }
}
export function verifySpatial(){
  const data=records('spatial')
  // The 25-second audio take preceded the menu change. Keep its original hash.
  const recorded='3ae4bb5bff00181e885824cac777173a87b9bd74ba56819352dc062e58fbe496'
  const host=data.json('served.json')
  assert.equal(host.build,recorded)
  assert.deepEqual(host.entries,records('summit').json('served.json').entries)
  verifyFiles(host.files)
  const cover=data.json('cover.json')
  assert.equal(cover.build,'0265dbafea4333328216dc4a42f6dc7f6518efbea3a430061af9db2c072ab3ba')
  assert.deepEqual(cover.entries,host.entries)
  verifyFiles(cover.files)
  const samples=host.files.find(f=>f.file.startsWith('assets/samples-'))
  assert(samples&&cover.files.some(f=>f.sha256===samples.sha256))
  const {start,returned,journal,resumed,primary,errors}=cover.smoke
  assert.deepEqual(errors,[])
  assert.deepEqual(start,['启程骑行　→'])
  assert.deepEqual(returned,start)
  assert(journal.includes('续行')&&journal.includes('冲刺试骑')&&journal.some(s=>s.startsWith('巡游')))
  assert.deepEqual(resumed,['02　金色花海','快跑',true])
  assert.deepEqual(primary,[true,'01　风起牧场','慢步'])
  const {empty,hoofDb,nearToFarDb,birds}=data.json('isolated.json')
  assert.equal(empty.decoded,19)
  assert.equal(empty.eventCount,0)
  assert(nearToFarDb<=-8&&hoofDb[20]<-15&&hoofDb[60]<-65)
  assert(birds.front>0&&birds.rearDb<-6&&birds.farDb<-10&&birds.tailDb<-35)
  assert.equal(birds.night+birds.above,0)
  assert(birds.before[0]>1.55*birds.before[1]&&birds.after[1]>1.55*birds.after[0])
  assert.deepEqual([birds.group.songbird,birds.wings,birds.moving.eagle,birds.geese.goose],[1,1,1,1])
  const r=data.complete('report.json',recorded)
  assert.equal(r.seconds,25)
  assert(r.active&&r.wallSeconds<60&&r.steps===r.seconds*60&&r.backend==='WebGL 2')
  assert.equal(r.final.contacts,185)
  assert.equal(r.final.flushes,1)
  assert.deepEqual(r.final.calls,{songbird:1,eagle:0,goose:0})
  assert(r.firstCall.matched&&r.witness.bird.id===r.firstCall.id)
  const {listener,bird,t,time}=r.witness
  assert.equal(t,r.firstCall.time)
  assert(time>=r.lift&&time-r.lift<.1&&bird.lift<=t)
  const d=new Vector3().subVectors(bird,listener.position)
  const h=d.dot(listener.forward)*Math.tan(listener.fov*Math.PI/360)
  assert(Math.abs(d.length()-r.firstCall.distance)<1e-5)
  assert(h>0&&Math.abs(d.dot(listener.up))<h)
  assert(Math.abs(d.dot(new Vector3().crossVectors(listener.forward,listener.up)))<h*listener.aspect)
  assert.equal(r.output.samples,48000*r.seconds)
  assert.equal(r.output.channels,2)
  assert(r.output.peak>0&&r.output.peak<1)
  assert.deepEqual(r.final,r.output.stats)
  verifyMeter(data,r)
  assert.equal(sha(data.raw('ride.mp3')),r.previewSHA256)
  // The archived report pins all seven still digests. The images stay local.
  assert.equal(sha(data.raw('report.json')),'86fad30c345674580c4350348c76fceaeede4f7040f63fd9c41899f7ae6eba4f')
  assert.equal(r.images.length,7)
  if(r.images.some(image=>existsSync(new URL('../docs/spatial/'+image.name,import.meta.url)))){
    for(const image of r.images)assert.equal(sha(data.raw(image.name)),image.sha256)
  }
  console.log('Archived 2.1 audio and stereo preview verified. Archived cover',cover.build)
}
