// Replay evidence is deliberately versioned. Archived release manifests
// describe their own asset bytes. Only the latest release is compared to dist/.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {records,verifyFiles} from './verify-sprint.mjs'

const sha=data=>createHash('sha256').update(data).digest('hex')

function verifyGuidance({json}){
  const field=json('field.json'),release=json('release.json')
  assert.equal(field.rides,455)
  assert.equal(release.rides,1464)
  const groups=[...Object.values(field.groups),...Object.values(release.groups)]
  const total=key=>groups.reduce((n,v)=>n+v[key],0)
  for(const entry of [field,release]){
    assert(entry.complete&&entry.hz===60)
    assert.deepEqual(entry.errors,[])
    assert.equal(Object.values(entry.groups).reduce((n,v)=>n+v.rides,0),entry.rides)
  }
  for(const r of groups){
    assert(r.rides>0&&r.ticks>r.rides&&r.free+r.auto===r.rides&&r.auto===r.returns)
    assert(r.maxYaw<2.55&&r.maxStep<.181&&r.maxSlip<.42)
    assert(!r.blocked&&!r.heldBlocked&&!r.unsafe)
  }
  assert.equal(field.groups.gap.rides,field.groups.gap.free)
  assert.deepEqual(['rides','auto','free','chimes','jumps','skirts','ticks'].map(total),
    [1919,1837,82,36,32,777,7662138])
  const survey=json('stone-survey.json'),stone=json('pebble.json')
  assert(survey.tiles===234&&survey.stoneCount===5806&&survey.stoneCount===survey.all.registered)
  assert.equal(survey.stoneCount,survey.all.step+survey.all.jumpSize+survey.all.wideOrTall)
  assert(survey.reference.step&&Math.abs(survey.reference.height-stone.height)<1e-5)
  const before=records('ridge').json('stone-before.json')
  assert.equal(stone.x,before.x)
  assert.equal(stone.s,before.s)
  assert.equal(before.trials[0].blocked,166)
  assert.deepEqual(stone.trials.map(f=>f.gait),[0,1,2,3])
  for(const trial of stone.trials){
    assert.equal(trial.blocked,0)
    assert(trial.endS>stone.s&&Math.abs(trial.speed-trial.endSpeed)<.001)
    assert.equal(trial.jumpTicks>0,trial.gait>=2)
  }
  console.log('Off-road guidance:',total('rides'),'rides,',total('ticks'),'ticks,',total('auto'),'merges,',total('free'),'open paths.')
}

function verifyPlayer({read,json,fromLog}){
  const engines=read('browsers.log').trim().split('\n').map(s=>JSON.parse(s))
  assert.deepEqual(engines.map(b=>b.name).sort(),['chromium','firefox','webkit'])
  for(const b of engines){
    const {start,shore,leap}=b.passage
    assert(!b.touch&&b.assets===6&&b.first.gl===0&&b.ridge.chimes&&b.sprint.speed>15)
    assert(start.continuous&&start.meters>4)
    assert(shore.turning==='return'&&shore.auto&&!shore.blocked&&shore.speed>6&&shore.lane===0)
    assert(leap.offGround&&leap.impacts===0&&leap.height>.32)
  }
  for(const [file,engine,key] of [['webgl2.log','WebGL 2','gl'],['webgpu.log','WebGPU','gpu']]){
    const row=name=>fromLog(file,engine+' '+name+' ')
    const close=row('close-up'),start=row('new ride from the meadow')
    assert(close.forehead>.48&&close.neck>.41&&close.muzzle>.13&&close.collar>.08)
    assert(read(file).includes('half orbit at maximum zoom')&&read(file).includes('studio clearance'))
    assert.deepEqual(start.click,{move:0,time:0,eye:0,target:0,lens:0})
    assert(start.continuity&&!start.cuts&&start.auto&&start.peak<.16&&start.lane===0)
    const jump=row('canter over stone'),replay=row('reloaded jump'),resume=row('return after save and reload')
    assert(!jump.blocked&&jump.crest>.32&&jump.air>=28)
    assert(replay.drift===0&&replay.air&&replay.crest===jump.crest)
    assert(resume.returning==='return'&&resume.auto&&resume.speed>6&&resume.lane===0)
    for(const [scene,action] of [['shore','return'],['step','none'],['stone','skirt'],['stone&pace=run','leap']]){
      const trial=row(scene)
      assert(trial.min>1&&trial.blocked===0&&trial.kinds.includes(action))
      assert.equal(trial.auto,scene==='shore')
    }
    const sprint='sprint-'+key+'.log'
    assert(read(sprint).includes(engine+' fast run 10.5 sprint 15.'))
    assert(read(sprint).includes('replay speed and lens matched, previous release tape played'))
    const motion=fromLog(sprint,'')
    assert(motion.subject.mae<.4&&motion.sky.mae<.4&&motion.verge.changed>.18)
    const ridge=read('ridge-'+key+'.log')
    assert(ridge.includes('Ridge renderer '+engine)&&ridge.includes('playback and restoration passed'))
  }
  const rig=fromLog('actor.log','Sprint pairs ')
  assert.equal(new Set(rig.pairs.map(p=>p.horse+'/'+p.rider)).size,9)
  assert(rig.contacts>400&&rig.drift===0&&rig.stretch<.0001&&rig.hairPenetration<1e-6&&rig.clothPenetration<1e-6)
  assert(read('cast.log').includes('drift: 0'))
  const sound=fromLog('effects.log','Air and breath ')
  assert(sound.sprint.every((v,i)=>v.rms>sound.fast[i].rms*1.12))
  const shutter=json('shutter.json')
  for(const key of ['webgl','webgpu']){
    assert.deepEqual(shutter[key].sprint.verge,[42,63])
    assert.deepEqual(shutter[key].sprint.center,[508,515])
  }
  assert(read('journey.log').includes('All 12 tour shots and the 60 s handoff passed.'))
  assert(read('journey.log').includes('Standalone start, prologue and save/resume passed.'))
  assert(read('renderers.log').includes('All side trails and camp'))
  assert(read('renderers.log').includes('Context loss → recovered → resumed.'))
  console.log('Camera, start, obstacle trials, three desktop engines, two renderers and playback verified.')
}

function verifyCrossing({json,raw}){
  const report=json('stone-comparison.json'),stone=json('pebble.json')
  const straight=json('stone-play.json'),steered=json('stone-steered-play.json')
  for(const item of [report,report.straight,report.steered]){
    const [video,audio]=item.streams
    assert.equal(+item.format.duration,6)
    assert(video.avg_frame_rate==='24/1'&&+video.nb_read_frames===144&&audio.channels===2)
    assert.equal(video.width,item===report?1920:1280)
    assert.equal(video.height,item===report?1080:720)
  }
  for(const [label,stem,out] of [['straight','stone',straight],['steered','stone-steered',steered]]){
    const track=stem+'-track.json'
    assert.equal(sha(raw(track)),report[label+'TrackSHA256'])
    assert.equal(sha(raw(stem+'-play.json')),report[label+'PlaySHA256'])
    const {frames,version}=json(track)
    assert(version==='snowline/2'&&frames.length===360)
    assert.equal(frames.filter(f=>f.pose.leap>0).length,out.jumpTicks)
    assert(out.first===null&&!out.blocked&&out.s>stone.s+37)
    assert(frames.every(f=>f.speed>7.3&&f.gait===2))
    assert(out.replay.screening&&out.replay.s===frames.at(-1).s&&out.replay.speed===frames.at(-1).speed)
    assert(Math.abs(out.path.x-stone.x)<.05&&Math.abs(out.path.yaw)<.01)
  }
  assert(straight.jumpTicks>50&&!steered.jumpTicks&&steered.nearest>1.1)
  assert.deepEqual(steered.inputTicks,[['d',24],['a',24],['',42],['a',24],['d',24],['',222]])
  console.log('Verified the two 360-step stone crossings, replay poses and 144-frame exports.')
}

function verifyEndurance({complete},player){
  const run=complete('endurance.json',player)
  assert.equal(new Set(run.chapters.map(c=>c.chapter)).size,9)
  assert.equal(new Set(run.lenses.map(c=>c.lensId)).size,9)
  const {samples,sprint}=run
  assert(samples.at(-1).simulated>=1800&&samples.at(-1).wall>=600&&run.loops>=2)
  assert(samples.every(s=>Number.isFinite(s.heapMiB)&&Number.isFinite(s.buffersMiB)))
  assert(samples.every((s,i)=>!i||s.simulated>=samples[i-1].simulated))
  assert(sprint.starts>100&&sprint.links>0&&sprint.blurred>10)
  assert(sprint.peak.frost>15.9&&sprint.peak.ember>17&&sprint.peak.ink>15.3)
  console.log('Endurance ride:',samples.at(-1).simulated,'simulated seconds,',run.loops,'camp arrivals.')
}

function verifyMedia({json,complete,raw},player){
  const movie=complete('movie.json',player)
  assert.equal(movie.trackSHA256,sha(raw('shore.json')))
  assert.equal(movie.posterSHA256,sha(raw('trials.jpg')))
  assert.deepEqual(movie.shots.map(s=>s.id),['start','orbit','shore','step','skirt','leap'])
  assert.equal(movie.frames,1020)
  assert(movie.fps===30&&movie.seconds===34)
  let offset=0
  for(const shot of movie.shots){
    assert.equal(shot.offset,offset)
    assert(shot.meanChange>.2&&shot.frozenFrames<3)
    assert.equal(shot.ticks,shot.frames*(shot.id==='leap'?1:2))
    offset+=shot.frames
  }
  assert.equal(offset,movie.frames)
  const [v,a]=movie.streams
  assert(v.codec_name==='h264'&&v.width===1280&&v.height===720&&+v.nb_read_frames===movie.frames)
  assert(a.codec_name==='aac'&&a.channels===2&&+a.sample_rate===48000)
  assert(movie.audio.samples===movie.seconds*48000&&movie.audio.peak<1&&movie.audio.hits>60&&movie.audio.stereo>0)
  const {frames,version}=json('shore.json')
  assert(version==='snowline/2'&&frames.length===movie.shots[2].ticks+1)
  assert(frames.every((f,i)=>f.speed>1&&(!i||Math.abs(f.t-frames[i-1].t-1/60)<1e-6)))
  assert(frames[0].s===308&&frames.at(-1).s>340&&frames.at(-1).speed>7)
  assert(movie.shots[2].actions.includes('return')&&movie.shots[2].auto)
  assert(movie.shots[4].actions.includes('skirt')&&movie.shots[5].air>=28)
  console.log('Passage film, contact sheet and ride track matched',player)
}

export function verifyPassage(player){
  const data=records('passage'),build=data.read('build.log')
  assert(build.includes('Offline SHA-256 '+player))
  assert(build.includes('Strict TypeScript scope: all 73 source modules'))
  assert(build.includes('# pass 68\n')&&build.includes('# fail 0')&&build.includes('# skipped 0'))
  assert(build.includes('steps: 185134')&&build.includes('contacts: 14889')&&build.includes('drift: 0'))
  const host=data.json('served.json')
  assert.equal(host.build,player)
  assert.deepEqual(host.entries,['','?scene=sprint','?scene=sprint&view=side','?scene=ridge','?scene=chimes',
    '?scene=ridge-film','?scene=shore','?scene=step','?scene=stone','?scene=stone&pace=run'])
  verifyFiles(host.files)
  verifyGuidance(data)
  verifyPlayer(data)
  verifyCrossing(data)
  verifyEndurance(data,player)
  verifyMedia(data,player)
}
