import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const dist=new URL('../dist/',import.meta.url)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const versions={
  sprint:{modules:68,tests:42,steps:34573,contacts:3463},
  gallop:{modules:70,tests:49,steps:34535,contacts:3469}
}
export function records(version){
  const dir=new URL('../docs/'+version+'/',import.meta.url)
  const raw=name=>readFileSync(new URL(name,dir))
  const read=name=>raw(name).toString()
  const json=name=>JSON.parse(read(name))
  function fromLog(name,prefix){
    const line=read(name).split('\n').find(text=>text.startsWith(prefix)&&['{','['].includes(text[prefix.length]))
    assert(line,'Missing '+prefix+' in '+name)
    return JSON.parse(line.slice(prefix.length))
  }
  function complete(name,player){
    const entry=json(name)
    assert.equal(entry.sha256??entry.build,player,name+' belongs to a different player')
    assert.equal(entry.complete,true)
    assert.deepEqual(entry.errors,[])
    return entry
  }
  return {raw,read,json,fromLog,complete}
}

export function verifyFiles(files,compare=false){
  assert.equal(files.length,12)
  assert.equal(files.filter(f=>f.mime==='model/gltf-binary').length,6)
  const local=compare&&existsSync(new URL('index.html',dist))
  if(local){
    const all=['index.html','LICENSE-three.txt',...readdirSync(new URL('assets/',dist)).map(n=>'assets/'+n)]
    assert.deepEqual(files.map(f=>f.file).sort(),all.sort())
  }
  for(const f of files){
    assert(/^(?:assets\/[\w.-]+|LICENSE-three\.txt|index\.html)$/.test(f.file))
    assert(f.code===200&&f.bytes>0&&/^[a-f0-9]{64}$/.test(f.sha256))
    if(local){
      const bytes=readFileSync(new URL(f.file,dist))
      assert.equal(bytes.length,f.bytes)
      assert.equal(sha(bytes),f.sha256,f.file)
    }
  }
}

export function verifySprint(player,version){
  const {modules,tests,steps,contacts}=versions[version],gallop=version==='gallop'
  const data=records(version),{raw,read,json,fromLog,complete}=data
  const build=read('build.log')
  assert(build.includes('Offline SHA-256 '+player))
  assert(build.includes('Strict TypeScript scope: all '+modules+' source modules'))
  assert(build.includes('# pass '+tests+'\n')&&build.includes('# fail 0')&&build.includes('# skipped 0'))
  assert(build.includes('sprintSteps: '+steps)&&build.includes('sprintContacts: '+contacts)&&build.includes('drift: 0'))
  const host=json('served.json')
  assert.equal(host.build,player)
  const entries=['','?scene=sprint','?scene=ridge','?scene=chimes','?scene=ridge-film']
  if(gallop)entries.splice(2,0,'?scene=sprint&view=side')
  assert.deepEqual(host.entries,entries)
  verifyFiles(host.files)
  const engines=read('browsers.log').trim().split('\n').map(s=>JSON.parse(s))
  assert.deepEqual(engines.map(a=>a.name).sort(),['chromium','firefox','webkit'])
  for(const b of engines){
    const s=b.sprint
    assert(!b.touch&&b.assets===6&&b.ridge.chimes)
    assert(s.label==='冲刺'&&s.speed>15&&s.charges===2&&s.motion.burst>.9&&s.fov>53)
    assert(Math.abs(s.speed-engines[0].sprint.speed)<1e-6)
    assert(Math.abs(s.fov-engines[0].sprint.fov)<1e-6)
    if(gallop){
      const [queued,gather,drive]=s.link
      assert(queued.charges===2&&queued.cue===0)
      assert(gather.charges===1&&gather.cue<-.98&&drive.cue>.98)
      assert(gather.extension>.8&&drive.extension>.8)
    }
  }
  for(const [file,backend] of [['lan.log','WebGL 2'],['webgpu.log','WebGPU']]){
    const log=read(file)
    assert(log.includes(backend+' fast run 10.5 sprint 15.'))
    assert(log.includes('pause, photo, link, brake, W, rider swap, exhaustion and recovery passed'))
    assert(log.includes('replay speed and lens matched, previous release tape played'))
    assert(log.includes('mount capacity and wardrobe, return to trail passed'))
    assert(log.includes('Real-time quick trial exceeded autosave interval with two charges, normal checkpoint unchanged'))
    const stats=fromLog(file,'')
    assert.equal(stats.backend,backend)
    assert(stats.subject.pixels>=2700&&stats.subject.mae<.4&&stats.sky.mae<.4)
    assert(stats.verge.mae>2&&stats.verge.changed>.18&&stats.verge.contrast<.85)
    if(backend==='WebGL 2'){
      for(const name of ['motion-off.png','motion-on.png']){
        const bytes=raw(name)
        assert.equal(bytes.readUInt32BE(16),stats.w)
        assert.equal(bytes.readUInt32BE(20),stats.h)
      }
      assert.notEqual(sha(raw('motion-off.png')),sha(raw('motion-on.png')))
    }
  }
  const rig=fromLog('actor.log','Sprint pairs ')
  assert.equal(new Set(rig.pairs.map(p=>p.horse+'/'+p.rider)).size,9)
  assert(rig.pairs.every(p=>p.lean>.18&&p.reach>.1))
  assert(rig.contacts>400&&rig.drift===0&&rig.stretch<.0001&&rig.hairPenetration<1e-6&&rig.clothPenetration<1e-6)
  const audio=fromLog('effects.log','Air and breath ')
  assert(audio.sprint.every((c,i)=>c.rms>audio.fast[i].rms*1.12&&c.peak<.95))
  const trails=json('shutter.json')
  for(const key of ['webgl','webgpu']){
    const target=trails[key]
    for(const v of Object.values(target))assert.deepEqual(v.center,[508,515])
    for(const rate of ['slow','sprint','high'])assert.deepEqual(target[rate].verge,[42,63])
    assert.deepEqual(target.reverse.verge,[56,77])
    for(const name of ['seek','still','off'])assert.deepEqual(target[name].verge,[56,63])
    assert(target.fast.verge[0]>target.sprint.verge[0]&&target.fast.verge[0]<56)
  }
  assert(read('journey.log').includes('All 12 tour shots and the 60 s handoff passed.'))
  assert(read('journey.log').includes('Standalone start, prologue and save/resume passed.'))
  console.log('Sprint controls, restore, matched frames, desktop engines, gait, rig and sound checks passed.')
  for(const name of ['ridge-gl.log','ridge-gpu.log']){
    const text=read(name)
    assert(text.includes('Ridge renderer '+(name==='ridge-gl.log'?'WebGL 2':'WebGPU')))
    assert(text.includes('60-second continuous camera, lake handoff, track import, playback and restoration passed.'))
  }
  assert(read('renderers.log').includes('All side trails and camp'))
  assert(read('renderers.log').includes('Context loss → recovered → resumed.'))
  const endurance=complete('soak.json',player),last=endurance.samples.at(-1)
  assert(last.wall>=600&&last.simulated>=1800&&endurance.loops>=2)
  const {starts,links,blurred,peak}=endurance.sprint
  assert(starts>100&&links>0&&blurred>10&&peak.frost>15.9&&peak.ember>17&&peak.ink>15.3)
  assert.equal(new Set(endurance.chapters.map(c=>c.chapter)).size,9)
  assert.equal(new Set(endurance.lenses.map(c=>c.lensId)).size,9)
  const capture=complete('capture.json',player),film=complete('movie.json',player)
  const take=json('track.json')
  assert.equal(sha(raw('track.json')),capture.trackSHA256)
  assert.equal(film.trackSHA256,capture.trackSHA256)
  assert.equal(film.webmSHA256,capture.webmSHA256)
  assert.equal(take.frames.length,721)
  assert(take.frames.every((f,i)=>!i||f.s>take.frames[i-1].s))
  assert.deepEqual(take.frames.flatMap((f,i)=>f.cameraCut?[i]:[]),capture.cuts)
  assert.deepEqual(film.cuts,[0,127,193,286])
  assert(film.seconds===12&&film.frames===360&&film.fps===30&&film.ticks===720)
  assert(film.peak>15.9&&film.endSpeed<10.6&&film.meters>160)
  for(const media of [film.source,film.view]){
    const {video,audio}=media
    assert(video.width===1920&&video.height===1080&&+video.nb_read_frames===360)
    assert(media.minMotion>.1&&media.minContrast>45)
    assert(audio.channels===2&&+audio.sample_rate===48000&&media.audioPeak>0&&media.audioPeak<1)
  }
  assert(film.scaledRGB.mean<2&&film.scaledRGB.worst<4)
  if(gallop)verifyGallop(data,player,rig,take)
  console.log('Endurance run, sprint track, WebM and H.264 records verified for',player)
}

function verifyGallop({read,raw,fromLog,complete},player,rig,take){
  const prefix='# Stride profile '
  const gait=read('stride.log').split('\n').filter(s=>s.startsWith(prefix)).map(s=>JSON.parse(s.slice(prefix.length)))
  assert.deepEqual(gait.map(g=>g.horse),['frost','ember','ink'])
  for(const {run,sprint} of gait){
    assert.deepEqual(run.beats,[[0,3],[1],[2]])
    assert.deepEqual(sprint.beats,[[3],[0],[1],[2]])
    assert(sprint.fore>run.fore+.16&&sprint.hind>run.hind+.12&&sprint.reach>run.reach+.38)
    assert(sprint.air>=run.air+9&&sprint.air<46&&sprint.pitch>run.pitch+.055&&sprint.bob>run.bob+.035)
  }
  assert(rig.pairs.every(p=>p.run>18&&p.run<21&&p.burst>56&&p.burst<60))
  assert(rig.pairs.every(p=>p.lean>.54&&p.reach>.3&&p.rise>.08&&p.drop>.18&&p.forward>.34&&p.neck>.24))
  const links=fromLog('actor.log','Matched link ')
  assert.equal(new Set(links.pairs.map(p=>p.horse+'/'+p.rider)).size,9)
  for(const link of links.pairs){
    assert.equal(link.charges,{frost:1,ember:0,ink:2}[link.horse])
    assert(link.start===0&&link.phase===0&&link.lean>12&&link.reach>.16&&link.neck<-.1&&Math.abs(link.release)<.1)
  }
  const {eyes}=fromLog('actor.log','Rider view ')
  assert.equal(new Set(eyes.map(e=>e.horse)).size,3)
  for(const view of eyes){
    assert(view.tips===920&&view.highestEar<0&&view.intrusion<.07&&view.jump<.13)
    assert(view.stretch<.01&&view.penetration<.001)
  }
  const gestures=fromLog('actor.log','Gallop gestures ')
  assert.equal(new Set(gestures.pairs.map(p=>[p.horse,p.rider,p.sharp].join('/'))).size,18)
  assert(gestures.pairs.every(p=>p.pat>.95&&(p.sharp||p.salute>.95)&&p.stretch<.01&&p.penetration<.001&&p.cloth<.001))
  const sheet=fromLog('actor.log','Gait sheet ')
  assert.equal(sha(raw('phases.jpg')),sheet.sha256)
  assert.deepEqual(sheet.profiles.map(p=>p.speed),[10.5,16])
  assert.deepEqual(sheet.profiles.map(p=>p.frames.map(f=>f.support)),[
    [['左后'],['左前','右后'],['右前'],[]],[['左后'],['右后'],['右前'],[]]
  ])
  for(const p of sheet.profiles)assert(p.frames.every((f,i)=>Math.abs(f.phase-(.0625+i*.25))<1e-5))
  const pulses=fromLog('effects.log','Spur transients ')
  assert.deepEqual(pulses.map(p=>p.fps),[24,30,60])
  assert(pulses.every(p=>p.spurs===2&&p.reference===0&&p.peak<.95&&p.rms>.002))
  for(const [file,backend] of [['lan.log','WebGL 2'],['webgpu.log','WebGPU']]){
    const r=fromLog(file,'Gallop replay ')
    assert.equal(r.backend,backend)
    assert(read(file).includes('Homepage side trial reached full gallop and left the checkpoint unchanged'))
    assert(read(file).includes('Legacy high-speed recording played at full extension with no synthetic spur'))
    assert(r.fov===37&&r.shutter===0&&Math.abs(r.run-r.peak)<.023&&r.released<.01)
    assert(r.leanDelta>.58&&r.gripDelta>.22&&r.samples===7&&r.maxError<1e-7)
    assert.equal(r.impulses.length,4)
    assert(r.impulses.every((v,i)=>(i%2?1:-1)*v>.98))
    assert(Math.abs(r.linkedSpeed[0]-r.linkedSpeed[1])<.1)
  }
  const poses=take.frames.map(f=>f.pose)
  assert.deepEqual(poses.flatMap((p,i)=>p.spur<-.18&&!(poses[i-1]?.spur<-.18)?[i]:[]),[92,272,452])
  assert(poses[182].pressure===1&&!poses.at(-1).pressure)
  const proof=['canter','gather','launch','gallop','regather','relaunch','recover'].map(s=>sha(raw(s+'.jpg')))
  assert.equal(new Set(proof).size,7)
  const split=complete('comparison.json',player)
  assert.deepEqual(split.impulses,[92,272])
  assert.equal(split.identicalTicks,91)
  assert.deepEqual(split.realTime,[30,450,2])
  assert.deepEqual(split.halfSpeed,[60,210,1])
  assert.equal(split.shutter,0)
  assert(split.run.speed<=10.501&&split.ride.speed>15.9&&split.end.speed<10.6)
  assert(split.run.lean-split.ride.lean>.55)
  assert.equal(sha(raw('comparison.jpg')),split.posterSHA256)
  assert(/^[a-f0-9]{64}$/.test(split.movieSHA256))
  assert(split.minMotion.length===2&&split.minMotion.every(m=>m>.1))
  assert(split.track.channels===2&&+split.track.sample_rate===48000&&split.decodedPeak>.05&&split.decodedPeak<1)
  assert(split.audio.spurs===3&&split.audio.hits>60)
  assert(split.frames===360&&split.fps===30&&split.seconds===12)
  assert.deepEqual([split.video.width,split.video.height,+split.video.nb_read_frames],[1920,1080,360])
  console.log('Four beats, rider clearance, charge timing, profile camera, replay and comparison film verified.')
}
