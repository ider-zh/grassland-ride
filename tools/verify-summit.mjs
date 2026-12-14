// Check the current hosted/offline player and the recorded experiments. These
// comparisons operate on archived data and don't substitute for running a GPU.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {records,verifyFiles} from './verify-sprint.mjs'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const markList=[5480,6110,6440,8375,8420,9090,11155,12468,12999,13620,14760,14800]
const backendName={webgl2:'WebGL 2',webgpu:'WebGPU'}
const mib=1048576
const sum=(list,key)=>list.reduce((n,x)=>n+x[key],0)

function verifyBuild({read,json},player){
  const build=read('build.log')
  for(const part of ['Strict TypeScript scope: all 85 source modules','# pass 94\n','# fail 0','# skipped 0',
    'steps: 185134','contacts: 14889','drift: 0','Offline SHA-256 '+player])assert(build.includes(part),part)
  const [,error]=build.match(/# 576 projections, max error ([\d.]+) px at 1920x1080/)
  assert(+error<2)
  const host=json('served.json')
  assert.equal(host.build,player)
  const scenes=['sprint','sprint&view=side','ridge','chimes','ridge-film','shore','step','stone','stone&pace=run',
    'descent','bay','camp','pines','ford','glacier','bridge','ascent','summit','lookout','meadow','merge']
  assert.deepEqual(host.entries,['',...scenes.map(k=>'?scene='+k)])
  verifyFiles(host.files,true)
}

function verifyField({json}){
  const {rides,hz}=json('pace.json')
  assert.equal(hz,60)
  assert.deepEqual(rides.map(r=>r.gait),['慢步','小跑','奔跑','快跑'])
  for(const [i,r] of rides.entries()){
    const ticks=m=>r.times.find(t=>t.mark===m).ticks
    assert.equal(r.ticks,ticks(14800))
    assert.equal(r.lapSeconds,(ticks(14800)-ticks(5320))/hz)
    assert.equal(r.fireToSummit,(ticks(13000)-ticks(8400))/hz)
    assert.equal(r.baySeconds,(ticks(6490)-ticks(6400))/hz)
    assert(r.maxStep<.21&&Math.abs(r.loop-9604)<1&&Math.abs(r.extension-6443)<1)
    if(i)assert(r.lapSeconds<rides[i-1].lapSeconds)
  }
  const entries=['field','release','circuit'].map(k=>json(k+'.json'))
  assert.deepEqual(entries.map(e=>e.rides),[455,1464,420])
  assert.deepEqual(Object.keys(entries[2].groups),['camp','pines','glacier','ascent','meadow','merge'])
  for(const e of entries){
    assert(e.complete&&e.hz===60)
    assert.deepEqual(e.errors,[])
    assert.equal(sum(Object.values(e.groups),'rides'),e.rides)
  }
  const groups=entries.flatMap(e=>Object.values(e.groups))
  for(const r of groups){
    assert(r.rides>0&&r.auto+r.free===r.rides&&r.returns===r.auto&&r.ticks>r.rides)
    assert.equal(r.blocked+r.unsafe+r.heldBlocked,0)
    assert(r.maxStep<.181&&r.maxSlip<.42&&r.maxYaw<2.55)
  }
  assert.equal(entries[0].groups.gap.free,8)
  assert.equal(sum(Object.values(entries[2].groups),'auto'),420)
  assert.deepEqual(['auto','free','ticks'].map(k=>sum(groups,k)),[2261,78,8175724])
}

function verifyMirror({json,raw,complete},player){
  const m=json('mirror.json')
  assert.equal(m.sha256,player)
  assert.deepEqual(m.errors,[])
  assert.equal(m.backend,'WebGL 2')
  assert(m.start===5750&&m.end.s>=6850&&m.end.steps>8000&&m.end.step<.2&&m.end.minSpeed>1&&m.end.clock<.01)
  assert.equal(m.width*9,m.height*16)
  assert.equal(m.bay.length,19)
  for(const [i,p] of m.bay.entries()){
    assert.equal(p.station,6400+i*5)
    assert(Math.abs(p.s-p.station)<.2)
    assert(p.clear&&p.wet&&p.level<0&&p.clearance>.03&&p.fov===48)
    for(const q of [p.peak,p.reflection])assert(q.inFrame&&q.x>=0&&q.x<=1&&q.y>=0&&q.y<=1)
    const [x,y,z]=p.camera,r=y/(128+y)
    assert(Math.hypot(x+(630-x)*r-p.wx,p.s-z+(6810-p.s+z)*r-p.ws)<1e-6)
  }
  assert(m.bank.dry>.2&&m.bank.nearest>4&&m.side.station===6840&&Math.abs(m.side.angle-59)<1)
  assert.equal(sha(raw('6440.jpg')),m.images['6440'])
  const photo=complete('overlook.json',player)
  assert.deepEqual([photo.width,photo.height,photo.before.x,photo.before.s,photo.before.level],[3840,2160,630,6810,128])
  assert(photo.view.photo&&photo.before.speed===0&&photo.view.hr===16.3)
  assert.equal(photo.photoSHA256,sha(raw('overlook.jpg')))
  assert.equal(photo.mapSHA256,sha(raw('loop.svg')))
}

function verifyBrowsers({read}){
  const engines=read('browsers.log').trim().split('\n').map(s=>JSON.parse(s))
  assert.deepEqual(engines.map(b=>b.name).sort(),['chromium','firefox','webkit'])
  for(const b of engines){
    assert(!b.touch&&b.assets===6&&b.ridge.chimes&&b.ridge.chapter===6)
    assert.deepEqual(b.circuit.map(p=>[p.mark,p.leg,p.lap]),[
      [8394,'pines',0],[11135,'glacier',0],[12994,'meadow',0],[14794,'valley',1]
    ])
    assert(b.circuit.every(p=>p.colors>20))
    for(const p of [b.first,b.second,b.ridge])assert(p.hdr&&!p.gl&&p.colors>30)
  }
}

function verifyRegression({complete},player,all){
  const {tests}=complete('regression.json',player)
  const log=(key,...checks)=>{
    const run=tests[key]
    assert.equal(run.exitCode,0,key)
    const text=run.lines.join('\n')
    for(const check of checks)assert(text.includes(check),key+' missing '+check)
    return text
  }
  if(all)log('cast','Set(9)')
  log('journey','Thirteen chapters, nine cameras','Video export and playback restore passed',
    'All 12 tour shots','Standalone start, prologue and save/resume passed')
  log('effects','Bell strikes','Air and breath','Spur transients')
  log('shutter','"webgl"','"sprint"')
  const gpu=log('expedition','Loaded WebGPU','Loaded WebGL 2','All side trails, summit overlook and camp',
    'Context loss → recovered → resumed','reflection: true','autoExposure: true')
  for(const view of ['rider','director']){
    const hashes=gpu.split('\n').filter(s=>s.startsWith(view+' ')).map(s=>s.split(' ')[1])
    assert.equal(hashes.length,2)
    assert.equal(hashes[0],hashes[1])
    assert.match(hashes[0],/^[0-9a-f]{64}$/)
  }
  if(!all)return
  for(const suffix of ['','-gpu']){
    const backend=suffix?'WebGPU':'WebGL 2'
    log('ridge'+suffix,'Ridge renderer '+backend,'playback and restoration passed','direct links preserve')
    log('passage'+suffix,backend+' close-up','"move":0,"time":0,"eye":0,"target":0,"lens":0',
      '"cuts":0','"blocked":0','"drift":0','"returning":"return"','stone&pace=run')
    log('gallop'+suffix,backend+' fast run','sprint tape','Legacy checkpoint upgraded',
      'Homepage side trial reached full gallop','Gallop replay')
  }
  log('rig','Sprint pairs','Matched link','Rider view','Gallop gestures')
}

function verifyEvents({complete},player,key){
  const report=complete('events-'+key+'.json',player)
  assert.equal(report.backend,backendName[key])
  assert.deepEqual(report.checks.titles,{
    merge:'归雁草甸　·　合流',return:'雪岭之门',meadow:'归雁草甸',lookout:'双角峰　·　雪台'
  })
  const {legacyCamp:c,summitResume:s,snowShelf:p,mergeReel:r,afterMerge:m,optionalDawn:d,fixedLight:h}=report.checks
  assert(c.before<8400&&c.atRest===0&&c.after>8420&&c.through>5&&c.dog>0&&c.stoked>0)
  assert(s.mark>13000&&s.level===128&&s.error<.01)
  assert(p.height===128&&p.photoBytes>10000&&p.forwardError<.01)
  assert(r.frames===313&&r.firstReturn>100&&r.firstReturn<r.frames&&r.lap===1&&r.metres>0)
  assert(m.mark>5320&&m.lap===1&&m.meters>14800&&m.hour>7&&m.hour<8&&m.photoBytes>10000)
  assert(d.hour>6&&d.hour<7&&d.speed===0&&d.mark<8400)
  assert.deepEqual(h,{overlook:13.5,beforeMerge:13.5,afterMerge:13.5})
  const {riddenShelf:shelf,riddenFord:ford,sprints}=report.checks
  assert(shelf.away<1&&shelf.height>127&&shelf.stopped===0&&shelf.rejoin>13000)
  assert(ford.entries===2&&ford.far>30&&ford.rejoin>10256&&ford.speed>1)
  assert.deepEqual(sprints.map(v=>[v.scene,v.leg,v.lap]),[
    ['camp','pines',0],['bridge','glacier',0],['summit','meadow',0],['merge','valley',1]
  ])
  for(const sprint of sprints)assert(sprint.peak>14&&sprint.step<.32&&sprint.meters>30&&sprint.charges===2)
  const takes=report.checks.legacyTakes
  assert.deepEqual(takes.map(t=>t.name),['ridge/stone-track','gallop/track','passage/shore'])
  for(const take of takes){
    const [version,name]=take.name.split('/')
    const file=records(version).raw(name+'.json')
    assert.equal(take.sha256,sha(file))
    assert.equal(take.frames,JSON.parse(file).frames.length)
    assert(take.error<1e-6)
  }
  const {visits,lap,meters,sha256}=report.checks.trialSaves
  assert.deepEqual(visits,[
    ...['summit','ford','camp','bridge','summit','merge'].flatMap(k=>['before '+k,'entered '+k]),
    'after sprints','after archive playback'
  ])
  assert(lap===1&&meters>m.meters)
  assert.match(sha256,/^[0-9a-f]{64}$/)
}

function verifyProfile({complete},player,key){
  const {backend,profileStarts,saved,trials,resume}=complete('profile-'+key+'.json',player)
  assert.equal(backend,backendName[key])
  assert.equal(profileStarts,3)
  assert.match(saved.checkpoint,/^[0-9a-f]{64}$/)
  assert(saved.mark>5325&&saved.meters>14800)
  assert.deepEqual(trials.map(t=>t.scene),['descent','bay','camp','ford','summit','merge','lookout'])
  for(const trial of trials){
    assert(!trial.blocked&&trial.travel>1&&trial.lap===Number(trial.scene==='merge'))
    assert.equal(trial.checkpoint,saved.checkpoint)
  }
  assert(resume.lap===1&&resume.error<.001)
  assert(resume.meters===saved.meters&&resume.continued>resume.meters+5)
}

function verifyApi(api){
  assert(api.unsupported===0&&api.buffers>1e6&&api.textures>1e6)
  assert.equal(api.total,api.buffers+api.textures+(api.renderbuffers??0))
}

function verifyLaps({complete},player,key){
  const report=complete('laps-'+key+'.json',player),{samples,summary}=report
  assert.equal(report.device.backend,backendName[key])
  assert.equal(report.vramMiB,null)
  assert.deepEqual([report.width,report.height,report.tier,report.frames,report.laps],[800,450,1,3,3])
  assert.deepEqual(samples.map(v=>v.mark),[...markList,...markList,...markList])
  assert.deepEqual(summary.map(v=>v.mark),markList)
  assert.equal(sum(samples,'ticks'),168126)
  let meters=5319,gate=meters
  for(const [i,s] of samples.entries()){
    const p=s.point
    assert.equal(s.lap,Math.floor(i/markList.length))
    assert.equal(p.lap,s.lap+Number(s.mark===14800))
    assert(p.auto&&p.clear&&!p.blocked&&p.gait===3&&s.minimum>=3)
    assert(s.maxStep<.181&&s.maxTurn<=.026&&s.maxClock<=.003&&s.maxOdometerError<1e-8)
    assert(s.ticks>0&&p.meters>meters&&s.draws.length===3&&s.draws.every(t=>t>0))
    assert(s.geometries>0&&s.textures>0&&s.jsMiB>0&&s.buffersMiB>0&&s.recorded>0)
    verifyApi(s.api)
    meters=p.meters
    if(s.mark===14800){
      assert(p.leg==='valley'&&Math.abs(p.s-5320)<1&&Math.abs(p.hour-7.33)<.01)
      assert(meters-gate>9580&&meters-gate<9620)
      gate=meters
    }
  }
  for(const {mark,cold,warm,timings} of summary){
    const rows=samples.filter(s=>s.mark===mark),end=rows[2]
    assert.deepEqual(timings,rows.map(q=>q.draws.slice(1)))
    for(const [i,delta] of [cold,warm].entries()){
      const start=rows[i]
      assert.deepEqual(delta,{
        geometryDelta:end.geometries-start.geometries,programDelta:(end.programs??0)-(start.programs??0),
        textureDelta:end.textures-start.textures,heapDelta:end.jsMiB-start.jsMiB,arrayDelta:end.buffersMiB-start.buffersMiB,
        payloadDelta:end.bytes-start.bytes,apiDelta:end.api.total-start.api.total
      })
    }
    assert(cold.geometryDelta<240&&cold.programDelta<48&&cold.textureDelta<5&&cold.payloadDelta<5*mib&&
      cold.heapDelta<24&&cold.arrayDelta<12)
    assert(warm.geometryDelta<12&&warm.programDelta<3&&warm.textureDelta<2&&warm.payloadDelta<1.5*mib&&
      warm.heapDelta<6&&warm.arrayDelta<6&&warm.apiDelta<3*mib)
  }
  return samples.map(s=>s.point)
}

function verifyImages({json,raw},player,previous,file,backend){
  const r=json(file)
  assert(r.complete&&r.backend===backend)
  assert.deepEqual(r.errors,[])
  assert.deepEqual(r.players.map(p=>[p.id,p.sha256]),[['before',previous],['after',player]])
  const timing=file.startsWith('timing')
  assert.deepEqual([r.width,r.height,r.tier],timing?[800,450,1]:[1440,810,2])
  assert.deepEqual(r.stations,timing?[5480,6110,6200,6260,6320,6440,8375]:[6200,6260,6320])
  assert.equal(r.readback,timing?'canvas JPEG':null)
  for(const {points} of r.players)assert.deepEqual(points.map(p=>p.mark),r.stations)
  for(const [i,a] of r.players[0].points.entries()){
    const b=r.players[1].points[i]
    assert(Math.hypot(a.s-b.s,a.x-b.x)<.03&&Math.abs(a.hour-b.hour)<.001)
    if(timing){
      for(const p of [a,b]){
        verifyApi(p.api)
        assert(p.jsMiB>0&&p.arraysMiB>0&&p.times.length===7&&p.times.every(t=>t>0))
        assert.equal(p.medianMs,[...p.times].sort((a,b)=>a-b)[3])
      }
    }else{
      assert(Math.hypot(...a.camera.map((x,j)=>x-b.camera[j]))<.03)
      assert(a.fov===54&&b.fov===54&&a.hour===17.95)
    }
  }
  if(!timing)assert.equal(r.posterSHA256,sha(raw('descent.jpg')))
}

function verifyHorizon({json},player){
  const r=json('raster.json')
  assert.equal(r.sha256,player)
  assert.deepEqual(r.errors,[])
  assert.deepEqual([r.width,r.height,r.frame.width,r.frame.height],[1920,1080,32,64])
  const bay=json('mirror.json').bay.find(b=>b.station===6440)
  const eyes=[...json('pair-gl.json').players[1].points,bay].map(({mark,station,camera:[x,y,z],s})=>({
    mark:mark??station,x,y,north:s-z
  }))
  eyes.push({...eyes.at(-1),y:-eyes.at(-1).y,mirror:true})
  const requests=eyes.flatMap(v=>[18,48,68].map(fov=>({v,fov})))
  const levels=[]
  let count=0,worst=0,centerWorst=0
  assert.deepEqual(r.samples.map(p=>p.tip),[{x:630,s:6810,y:128},{x:588,s:6540,y:121}])
  for(const p of r.samples){
    assert.equal(p.motions.length,48)
    assert.deepEqual(p.motions,p.motions.toReversed())
    assert.equal(p.levels.length,p.motions.length)
    const sizes=[...new Set(p.levels)]
    assert.deepEqual(sizes,[12,6,3,1.5,.75])
    levels.push(sizes)
    assert.deepEqual(p.views.map(({v,fov})=>({v,fov})),requests)
    for(const {rows,centers} of p.views){
      assert.equal(rows.length,p.motions.length)
      assert.equal(centers.length,p.motions.length)
      assert([...rows,...centers].every(v=>Number.isInteger(v)&&v>0&&v<r.frame.height-1))
      assert(rows.every((n,i)=>n<=centers[i]))
      worst=Math.max(worst,Math.max(...rows)-Math.min(...rows))
      centerWorst=Math.max(centerWorst,Math.max(...centers)-Math.min(...centers))
      count+=rows.length
    }
  }
  assert.deepEqual(r.summary,{count,levels,worst,centerWorst})
  assert(count===1440&&worst<=2&&centerWorst<=2)
}

function verifyNative({complete},player,key){
  const record=complete('native-'+key+'.json',player)
  assert(record.backend===backendName[key]&&record.merge&&record.station===14784)
  assert.deepEqual(record.cases,['photo','cancel','720x5'])
  const [photo,cancel,video]=record.results
  assert(photo.albumIdentical&&photo.width===3840&&photo.height===2160)
  assert(cancel.cancelled&&cancel.restored)
  assert(video.restored&&!video.director&&video.at>5320&&video.lap===1)
  assert.deepEqual([video.width,video.height,video.seconds,video.frames,video.fps],[1280,720,5,120,24])
  assert(video.audio==='opus'&&video.audioPeak>1&&video.meanStartEndDifference>1)
}

function verifyDescent({complete,json,raw},player,previous){
  const {version,survey,frames}=json('downhill.json')
  assert.equal(version,'snowline/2')
  assert.equal(survey,'ridge-1')
  assert(frames.length>=810&&frames.every(f=>f.trail===undefined))
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i]
    assert(b.s>a.s&&b.s-a.s<.31&&Math.abs(b.t-a.t-1/60)<1e-6)
  }
  const range=complete('range.json',player)
  const comparison=json('comparison-samples.json')
  const track=sha(raw('downhill.json'))
  assert.equal(track,comparison.trackSHA256)
  assert.equal(sha(raw('comparison.jpg')),comparison.posterSHA256)
  assert.equal(comparison.posterFrame,201)
  const {before,after}=comparison
  assert.deepEqual([before.sha256,after.sha256],[previous,player])
  assert.deepEqual(before.frames,after.frames)
  for(const v of [before,after]){
    assert.equal(v.track,track)
    assert.deepEqual(v.errors,[])
    assert.equal(v.maxError,0)
    assert.equal(v.rendered,6)
    assert.deepEqual(v.frames.map(f=>f.idx),[0,15,168,201,355,404])
    for(const f of v.frames){
      const original=frames.at(-809+f.idx*2)
      assert.equal(f.s,original.s)
      assert.equal(f.hour,original.hour)
      assert.equal(f.fov,original.fov)
    }
  }
  assert.equal(range.frames,405)
  assert.equal(range.seconds,13.5)
  assert.equal(range.shots[0].first,frames.at(-810).s)
  assert.equal(range.shots[0].last,frames.at(-1).s)
  assert.equal(+range.streams[0].nb_read_frames,405)
  assert.equal(range.shots[0].frozenFrames,0)
}

function verifyFilm({complete,json,raw},player){
  const film=complete('validation.json',player)
  assert.deepEqual([film.frames,film.seconds,film.fps],[1800,60,30])
  assert.match(film.movieSHA256,/^[a-f0-9]{64}$/)
  assert.equal(sha(raw('trials.jpg')),film.posterSHA256)
  assert.equal(sha(raw('track.json')),film.trackSHA256)
  const {shots,audio,streams:[v,a]}=film
  assert(v.codec_name==='h264'&&v.width===1280&&v.height===720&&v.color_space==='bt709'&&
    +v.nb_read_frames===1800&&v.avg_frame_rate==='30/1'&&v.pix_fmt==='yuv420p')
  assert(a.codec_name==='aac'&&a.channels===2&&+a.sample_rate===48000)
  assert(audio.samples===48000*60&&audio.hits===sum(shots,'hits')&&audio.hits>0&&audio.chimes>0)
  assert(audio.peak<1&&audio.rms>.003&&audio.stereo>1e-5)
  assert.deepEqual(shots.map(s=>s.id),['range','bay','fire','forest','brook','rise','crown','shelf','flock','gate'])
  let offset=0
  for(const s of shots){
    assert(s.offset===offset&&s.ticks===s.frames*2&&s.meanChange>.2&&s.frozenFrames<3)
    assert(s.step<.31&&s.clock<.01)
    if(s.id==='shelf')assert.equal(s.meters,0)
    else assert(s.minSpeed>1&&s.meters>0)
    offset+=s.frames
  }
  assert.equal(offset,1800)
  for(const i of [0,2]){
    const take=shots[i],clip=complete(take.id+'.json',player)
    assert.equal(clip.frames,take.frames)
    assert.equal(clip.frames,clip.seconds*30)
    assert.equal(+clip.streams[0].nb_read_frames,clip.frames)
    assert(clip.streams[1].channels===2&&clip.audio.samples===clip.seconds*48000)
    assert.equal(clip.audio.hits,take.hits)
    assert(clip.shots.length===1&&clip.shots[0].frozenFrames===0)
    for(const key of ['first','last','minSpeed','step','clock','hits','from','to','meters']){
      assert.equal(clip.shots[0][key],take[key])
    }
  }
  assert(shots[0].first<6200&&shots[0].last>=6320)
  assert(shots[2].from==='valley'&&shots[2].to==='pines')
  assert(shots[6].from==='ascent'&&shots[6].to==='meadow')
  assert(shots[9].from==='meadow'&&shots[9].to==='valley'&&shots[9].lap===1)
  const {frames,version,survey}=json('track.json')
  assert(version==='snowline/2'&&survey==='summit-1'&&frames.length>=420)
  assert(frames[0].trail.lap===0&&frames.at(-1).trail.lap===1)
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i]
    assert(Math.abs(b.t-a.t-1/60)<1e-6&&b.meters>a.meters&&b.meters-a.meters<.31)
    assert(Math.hypot(b.x-a.x,b.s-a.s)<.31&&b.trail.lap>=a.trail.lap)
  }
}

export function verifySummit(player,previous){
  const data=records('summit')
  verifyBuild(data,player)
  verifyField(data)
  verifyMirror(data,player)
  verifyBrowsers(data)
  // The cut predates the last changes to the cover and location signs.
  // Never attribute preview-only checks to the current standalone file.
  const preview=records('summit/preview')
  const prior='5af7474986a221e7e09cb9bc46b8cf706eb02296bf9eb4d9ff964aeaa4aaf757'
  verifyRegression(preview,prior,true)
  verifyRegression(data,player,false)
  verifyImages(data,player,previous,'pair-gl.json','WebGL 2')
  verifyHorizon(data,player)
  const traces=[]
  for(const key of Object.keys(backendName)){
    verifyEvents(data,player,key)
    verifyProfile(data,player,key)
    traces.push(verifyLaps(preview,prior,key))
    verifyNative(data,player,key)
    verifyImages(data,player,previous,key==='webgpu'?'timing-gpu.json':'timing-gl.json',backendName[key])
  }
  assert.deepEqual(traces[0],traces[1])
  verifyFilm(preview,prior)
  const current=verifyLaps(data,player,'webgl2')
  assert.deepEqual(current,traces[0])
  const partial=data.json('laps-webgpu.json')
  assert.equal(partial.sha256,player)
  assert.equal(partial.complete,false)
  assert.deepEqual(partial.errors,[])
  assert.equal(partial.samples.length,22)
  assert.deepEqual(partial.samples.map(s=>s.point),current.slice(0,22))
  console.log('Current three-lap run completed on WebGL 2. WebGPU stopped after 22 of 36 samples.')
  verifyDescent(data,player,previous)
  console.log('Summit records match',player,'and the archived preview',prior)
}
