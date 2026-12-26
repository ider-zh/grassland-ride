// Cross-check the archived run records. This doesn't start a browser or certify a GPU.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const read = name => readFileSync(new URL('../docs/evidence/' + name, import.meta.url),'utf8')
const offline = readFileSync(new URL('../风过雪岭.html', import.meta.url))
const playerSHA256 = createHash('sha256').update(offline).digest('hex')
const ridgeSHA256='a928e9ad7a1584736e3453a718724fd06fabed01f58a817de6c9af327be60eef'
// Keep the frozen eight-chapter records bound to their original player.
const baseline='e97fafb5ac83f3c20b701eb9048f5d8afec12f7d28761ae1cd88736960f29c63'
function report(name, original = false) {
  const data = JSON.parse(read(name+'.json'))
  assert.equal(data.complete,true,name+' incomplete')
  assert.deepEqual(data.errors,[],name+' errors')
  if(original)assert.equal(data.sha256 ?? data.build,baseline,name+' does not belong to the archived build')
  return data
}
const soak = report('soak-release',true)
const last = soak.samples.at(-1)
assert(last.wall>=600 && last.simulated>=1800 && soak.loops>=2)
assert.equal(new Set(soak.chapters.map(v=>v.chapter)).size,8)
assert.equal(new Set(soak.lenses.map(v=>v.lensId)).size,9)
const rates = report('frame-rate-auto',true).results
assert.equal(new Set(rates.map(v=>v.scene)).size,3)
assert(rates.every(v=>v.fps>0 && v.frames>1 && v.endS>v.startS))
const solo = report('frame-rate-solo',true).results
assert.deepEqual(solo.map(v=>v.scene),rates.map(v=>v.scene))
assert(solo.every(v=>v.fps>0 && v.seconds>=18 && v.endS>v.startS))
const [photo,cancel,clip] = report('album-and-30fps',true).results
assert(photo.albumIdentical && photo.width===3840 && photo.height===2160)
assert(cancel.cancelled && cancel.restored && clip.restored && clip.frames===30 && clip.fps===30)
const browsers = read('browsers.log').trim().split('\n').map(line=>JSON.parse(line))
assert.deepEqual(browsers.map(b=>b.name).sort(),['chromium','firefox','webkit'])
for(const b of browsers)assert(b.assets===6 && [b.first,b.second].every(v=>v.gl===0 && v.hdr && v.colors>1))
const gpu = read('gpu.log')
assert(gpu.includes('Loaded WebGPU') && gpu.includes('Loaded WebGL 2'))
for(const camera of ['rider','director']){
  const hashes = [...gpu.matchAll(new RegExp('^'+camera+' ([0-9a-f]{64})$', 'gm'))]
  assert.equal(hashes.length,2)
  assert.equal(hashes[0][1],hashes[1][1])
}
for(const [name,expected] of Object.entries({
  'gpu-short':['720x1','1080x1','2160x1'],
  'gl-short':['2160x1'],
  'gl-long':['720x30','720x60','720x180'],
  'gl-4k-long':['2160x180']
})){
  const data=report(name)
  assert.deepEqual(data.results.map(v=>v.height+'x'+v.seconds).sort(),expected.sort())
  for(const v of data.results){
    assert(v.restored && v.frames===24*v.seconds && v.width*9===v.height*16)
    assert(v.contrast>20 && v.meanStartEndDifference>1 && v.audioPeak>1 && v.audio==='opus')
  }
  console.log(name,'snapshot',data.build.slice(0,12))
}
for(const [film,seconds] of [['tour',60],['hair',24]]){
  const [v,a] = JSON.parse(read(film+'.json')).streams
  assert(v.codec_name==='h264' && v.width===1280 && v.height===720 && +v.duration===seconds && +v.nb_frames===seconds*24)
  assert(a.codec_name==='aac' && a.channels===2 && +a.sample_rate===48000 && +a.duration===seconds)
}
console.log('Archived eight-chapter records consistent for',baseline)

const ridge = name => readFileSync(new URL('../docs/ridge/'+name,import.meta.url),'utf8')
function ridgeReport(name){
  const data=JSON.parse(ridge(name+'.json'))
  assert.equal(data.complete,true,name+' incomplete')
  assert.deepEqual(data.errors,[],name+' errors')
  assert.equal(data.sha256??data.build,ridgeSHA256,name+' does not belong to the archived ridge build')
  return data
}
const build=ridge('build.log')
assert(build.includes('Offline SHA-256 '+ridgeSHA256))
assert(build.includes('Strict TypeScript scope: all 65 source modules')&&build.includes('# fail 0'))
assert(build.includes('# pass 33')&&build.includes('ridgeSteps: 72513')&&build.includes('drift: 0'))
const elevation=build.match(/Ridge surface samples (\d+) maximum error in metres ([0-9.]+)/)
assert(elevation&&+elevation[1]>=6500&&+elevation[2]<.02)
const hosted=JSON.parse(ridge('served.json'))
assert(hosted.length===12&&hosted.every(f=>f.code===200))
assert.equal(hosted.filter(f=>f.mime==='model/gltf-binary').length,6)
// The deployed bundle changed with the new controls and shaders. Keep
// the old manifest tied to its own recorded assets and check today's
// bytes against the summit manifest below.
for(const f of hosted)assert(f.bytes>0&&/^[a-f0-9]{64}$/.test(f.sha256))
const desktop=ridge('browsers.log').trim().split('\n').map(line=>JSON.parse(line))
assert.deepEqual(desktop.map(b=>b.name).sort(),['chromium','firefox','webkit'])
for(const b of desktop){
  assert(!b.touch&&b.assets===6&&b.ridge.chimes&&b.ridge.chapter===6)
  assert([b.first,b.second,b.ridge].every(v=>v.gl===0&&v.hdr&&v.colors>15))
  assert.equal(b.ridge.s,desktop[0].ridge.s)
}
assert(ridge('journey.log').includes('All 12 tour shots and the 60 s handoff passed.'))
assert(ridge('recovery.log').includes('recovered → resumed'))
for(const file of ['interactive.log','lan.log','webgpu.log']){
  const entries=ridge(file)
  assert(entries.includes('Ridge renderer '+(file==='webgpu.log'?'WebGPU':'WebGL 2')))
  assert(entries.includes('All three direct links preserve the previous checkpoint.'))
  assert(entries.includes('60-second continuous camera, lake handoff, track import, playback and restoration passed.'))
  assert(entries.includes('Taking control at the bells kept the path, gait and speed.'))
  assert(entries.includes('Ridge branch choice survived save, reload and resume.'))
}
const {routes,profile}=JSON.parse(ridge('route.json'))
assert(routes[0].meters>450&&routes[1].meters>routes[0].meters+40)
assert(profile.every(pt=>Math.min(...pt.drops)>27))
const expedition=ridge('expedition.log')
assert(expedition.includes('Loaded WebGPU')&&expedition.includes('Loaded WebGL 2'))
for(const camera of ['rider','director']){
  const hashes=expedition.split('\n').filter(s=>s.startsWith(camera+' '))
  assert(hashes.length===2&&hashes[0]===hashes[1]&&/ [a-f0-9]{64}$/.test(hashes[0]))
}
const lighting=JSON.parse(ridge('light.log'))
assert.equal(lighting.glError,0)
assert.deepEqual(lighting.webgpu,lighting.webgl)
const bells=JSON.parse(ridge('sound.log').split('Bell strikes ')[1])
assert(bells.near.hits>0&&bells.near.hits===bells.video.hits&&bells.far.hits===0)
const stone=JSON.parse(ridge('stone-before.json'))
const survey=JSON.parse(ridge('stone-survey.json'))
const observed=JSON.parse(ridge('stone-play.json'))
const stopped=JSON.parse(ridge('stone-track.json')).frames
const referenceClip=JSON.parse(ridge('stone-movie.json'))
const stoneFile=readFileSync(new URL('../docs/ridge/stone-before.mp4',import.meta.url))
assert.equal(createHash('sha256').update(stoneFile).digest('hex'),referenceClip.sha256)
assert.equal(createHash('sha256').update(ridge('stone-track.json')).digest('hex'),referenceClip.trackSHA256)
for(const media of [referenceClip,referenceClip.original]){
  assert(+media.format.duration===6&&+media.streams[0].nb_read_frames===144)
  assert(media.streams[0].width===1280&&media.streams[0].height===720)
  assert(media.streams[1].channels===2&&+media.streams[1].sample_rate===48000)
}
assert.equal(stopped.length,360)
assert.equal(stopped.at(-1).s,observed.replay.s)
assert.equal(stone.trials[2].endS,observed.s)
assert.equal(stone.trials[2].blocked,observed.blocked)
assert.equal(observed.gait,2)
assert(observed.path.blocked&&observed.replay.speed===0&&observed.replay.lower===1)
assert(survey.tiles===234&&survey.currentBlocks===survey.all.registered&&survey.all.registered===4065)
assert(Math.abs(survey.reference.height-stone.height)<.0001)
const action=JSON.parse(ridge('stone-steered-play.json'))
const steered=JSON.parse(ridge('stone-steered-track.json')).frames
const sideBySide=JSON.parse(ridge('stone-comparison.json'))
const steering=JSON.parse(ridge('stone-steering.json')).cases
const compareBytes=readFileSync(new URL('../docs/ridge/stone-comparison.mp4',import.meta.url))
assert.equal(createHash('sha256').update(compareBytes).digest('hex'),sideBySide.sha256)
assert.equal(createHash('sha256').update(ridge('stone-steered-track.json')).digest('hex'),sideBySide.steeredTrackSHA256)
assert.equal(referenceClip.trackSHA256,sideBySide.straightTrackSHA256)
assert.equal(steered.length,stopped.length)
assert(steered.every((f,i)=>f.t===stopped[i].t&&f.horse===stopped[i].horse&&f.rider===stopped[i].rider&&f.gait===2))
assert(action.blocked===0&&action.minSpeed>7.39&&action.maxOffset<1.32&&action.nearest>survey.reference.blockedRadius)
assert.equal(steered.at(-1).s,action.replay.s)
assert.equal(steering.straight.blocked,observed.blocked)
assert(steering.rightOnly.first.seconds===4.7&&steering.leftOnly.first.seconds===2.9)
assert(steering.rightAndReturn.blocked===0&&steering.leftAndReturn.blocked===0)
assert(Math.abs(steering.rightAndReturn.forward-action.forward)<1e-6&&action.forward>44)
for(const media of [sideBySide,sideBySide.straight,sideBySide.steered]){
  assert(+media.format.duration===6&&+media.streams[0].nb_read_frames===144)
  assert(media.streams[0].avg_frame_rate==='24/1'&&media.streams[1].channels===2)
}
assert(sideBySide.streams[0].width===1920&&sideBySide.streams[0].height===1080)
console.log('Nine chapters, chimes, camera playback and pre-change obstacle diagnostics checked.')
const endurance=ridgeReport('soak'),end=endurance.samples.at(-1)
assert(end.wall>=600&&end.simulated>=1800&&endurance.loops>=2)
assert.equal(new Set(endurance.chapters.map(v=>v.chapter)).size,9)
assert.equal(new Set(endurance.lenses.map(v=>v.lensId)).size,9)
const native=ridgeReport('movie')
assert(native.ridge&&native.station===6042&&native.fps===30)
const [still,stop,...clips]=native.results
assert(still.width===3840&&still.height===2160&&still.albumIdentical&&stop.cancelled&&stop.restored)
assert.deepEqual(clips.map(v=>v.height),[720,1080])
assert(clips.every(v=>v.restored&&v.frames===30&&v.audio==='opus'&&v.audioPeak>1&&v.meanStartEndDifference>1))
const tierRun=ridgeReport('fps').results
assert.deepEqual(tierRun.map(v=>v.requestedTier),['自动','均衡','精致'])
assert(tierRun.every(v=>v.scene==='云海山脊'&&v.fps>0&&v.frames>=2&&v.endS>v.startS))
console.log('Ridge under concurrent software rendering (fps)',tierRun.map(v=>v.fps))
const isolated=ridgeReport('solo').results
assert.deepEqual(isolated.map(v=>v.scene),['风起牧场','白桦溪谷','云海山脊','镜湖'])
assert(isolated.every(v=>v.fps>0&&v.seconds>=18&&v.endS>v.startS))
console.log('Standalone software rendering (fps)',isolated.map(v=>v.fps))
const film=ridgeReport('film')
assert(film.frames===1440&&film.poses===3601&&film.cuts.length===12)
assert(film.maxMove<.54&&film.cameraGap>=.55&&film.endS>6330&&film.minContrast>20&&film.longestFreeze<3)
assert(film.mix.chimes>0&&film.mix.contacts.every(n=>n>0)&&film.peak>0&&film.peak<32767)
const [picture,sound]=film.streams
assert(picture.codec_name==='h264'&&picture.width===1920&&picture.height===1080&&+picture.nb_read_frames===1440)
assert(picture.pix_fmt==='yuv420p'&&picture.color_range==='tv')
assert([picture.color_space,picture.color_transfer,picture.color_primaries].every(c=>c==='bt709'))
assert(+picture.duration===60&&picture.avg_frame_rate==='24/1')
assert(sound.codec_name==='aac'&&sound.channels===2&&+sound.sample_rate===48000&&+sound.duration===60)
assert.deepEqual(film.streams,JSON.parse(ridge('streams.json')).streams)
const colors=ridgeReport('color')
assert.equal(colors.movieSHA256,film.movieSHA256)
assert.deepEqual(colors.byShot.map(section=>section.start),film.cuts)
assert.equal(colors.byShot.reduce((n,section)=>n+section.frames,0),film.frames)
assert.equal(colors.total.frames,film.frames)
assert(colors.total.worstFrameMeanAbsoluteError<6)
console.log('Color check, decoded frame count and mean absolute error',colors.total.frames,colors.total.meanAbsoluteError)
console.log('Archived ridge records consistent for',ridgeSHA256)
const {verifySprint}=await import('./verify-sprint.mjs')
verifySprint('c51eac7fa6f33d82e759cdcbd65ef4ad1974dc74e0da21aed216be1257271127','sprint')
verifySprint('e20249beb2e67c4ce7878895fcc4bf5fc68d71281be22f7651e5dcb5ae7d1f26','gallop')
const {verifyPassage}=await import('./verify-passage.mjs')
const passageSHA256='b3dd157aea0bb14727b8df1fb5100d02181ae74ccbf79400b54fcdd3c4e05353'
verifyPassage(passageSHA256)
const {verifySummit}=await import('./verify-summit.mjs')
const summitSHA256='1e2e34af18a4a69ec3a504a6718456c9bfff2a3f2c74cb03b5604a0046cea7e1'
verifySummit(summitSHA256,passageSHA256)
const {verifySpatial}=await import('./verify-spatial.mjs')
verifySpatial()
assert(!/snowline\.checkpoint|id="(?:saveRide|review|continue|rideFile|watch|encode)"|data-page="reel"/.test(offline.toString()))
console.log('Current standalone player checked for removed controls',playerSHA256)
console.log('Hardware frame rate, WebGPU hardware, and the affected AMD driver remain unverified.')
