// Exercise persistence in a real browser profile. Freeze only the wall
// clock driving the game. Physics, drawing, DOM events, files and storage
// use the actual player and the two renderers.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')
const {createHash}=require('node:crypto')
const file=process.argv[2]??'风过雪岭.html'
const gpu=process.env.RENDERER==='webgpu',backend=gpu?'WebGPU':'WebGL 2'
const flags=gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
  process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']
const url=new URL(process.env.RIDE_URL||pathToFileURL(file).href)
url.search='?inspect&renderer='+(gpu?'webgpu':'webgl2')
const report={backend,sha256:process.env.RIDE_URL?null:createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
  errors:[],checks:{},complete:false}
function checked(name,value){
  console.log(name,JSON.stringify(value))
  report.checks[name]=value
}
// Files actually exported on previous releases, including a stalled horse,
// a full sprint and an off-road return. Check both the recorded camera and
// restoration of the new position after the gate.
async function playArchive(p){
  const source=await p.evaluate(()=>rideInspect.trail())
  const played=[]
  for(const name of ['ridge/stone-track','gallop/track','passage/shore']){
    const file=require('node:path').resolve(__dirname,'../docs/'+name+'.json')
    const bytes=fs.readFileSync(file)
    const {frames,survey}=JSON.parse(bytes)
    assert.equal(survey,'ridge-1')
    await p.keyboard.press('Tab')
    await p.locator('.tabs [data-page=reel]').click()
    if(await p.innerText('#openRide')==='使用当前轨迹')await p.click('#openRide')
    await p.setInputFiles('#rideFile',file)
    await p.waitForFunction(()=>document.querySelector('#openRide').innerText==='使用当前轨迹')
    await p.selectOption('#edit','rider')
    await p.click('#review')
    const last=frames.at(-1)
    const end=await p.evaluate(seconds=>{
      rideInspect.advance(seconds)
      const {s,x,camera}=rideInspect.snapshot()
      return {s,x,camera,active:rideInspect.state().screening}
    },last.t-frames[0].t)
    assert.ok(end.active)
    const error=Math.hypot(end.s-last.s,end.x-last.x,...end.camera.map((x,i)=>x-last.eye[i]))
    assert.ok(error<1e-6,name+' failed to reproduce its last frame')
    await p.keyboard.press('Escape')
    assert.deepEqual(await p.evaluate(()=>rideInspect.trail()),source)
    played.push({name,sha256:createHash('sha256').update(bytes).digest('hex'),frames:frames.length,error})
  }
  checked('legacyTakes',played)
}
// One chapter extends from the pass down to the old trail. A direct entry
// or a saved ride half way down must not announce the summit again.
async function inspectTitles(p){
  const titles={}
  const link=new URL(url)
  link.searchParams.set('capture','')
  for(const [scene,title] of [['merge','归雁草甸　·　合流'],['meadow','归雁草甸'],['lookout','双角峰　·　雪台']]){
    link.searchParams.set('scene',scene)
    await p.goto(link.href)
    await p.waitForFunction(()=>window.rideInspect)
    const sign=()=>p.evaluate(()=>document.querySelector('#sign.visible')?.firstChild?.textContent)
    titles[scene]=await sign()
    assert.equal(titles[scene],title,scene+' initial landmark')
    if(scene==='merge'){
      await p.evaluate(()=>rideInspect.advance(9,false))
      titles.return=await sign()
      assert.equal(titles.return,'雪岭之门')
      assert.match(await p.textContent('#sign small'),/第 2 圈/)
    }
  }
  checked('titles',titles)
}

async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:flags})
  report.browser=browser.version()
  try{
    const p=await browser.newPage({viewport:{width:832,height:468},reducedMotion:'reduce'})
    p.setDefaultTimeout(180000)
    p.on('pageerror',err=>report.errors.push(err.message.slice(0,500)))
    p.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))report.errors.push(m.text().slice(0,500))})
    const key=k=>p.keyboard.press(k),click=id=>p.locator(id).click()
    const next=(seconds,draw=false)=>p.evaluate(([s,d])=>rideInspect.advance(s,d),[seconds,draw])
    const state=()=>p.evaluate(()=>rideInspect.trail())
    const jump=m=>p.evaluate(m=>rideInspect.jump(m,6),m)
    const snap=()=>p.evaluate(()=>rideInspect.snapshot())
    const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('snowline.checkpoint')))
    const home=async()=>{await key('Tab');await click('#home')}
    const load=async()=>{
      await p.goto(url.href)
      await p.waitForFunction(()=>window.rideInspect,undefined,{polling:100})
      assert.equal(await p.evaluate(()=>rideInspect.state().backend),backend)
      await home();await click('#continue')
    }
    await p.addInitScript(()=>{
      const request=window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame=fn=>request(()=>fn(0))
    })
    await inspectTitles(p)
    if(process.env.TITLES_ONLY)return
    // Seed once in the current document. A script run on every navigation
    // would re-create the old save if a trial ever encountered empty storage.
    assert.equal(await save(),null,'opening trial links unexpectedly created a save')
    await p.evaluate(()=>{
      localStorage.setItem('snowline.checkpoint',JSON.stringify({s:8395,t:426,hour:21.94,meters:8410,auto:true,speed:0,gait:-1}))
      localStorage.setItem('snowline.options',JSON.stringify({tier:0,cycle:'story'}))
    })
    await load()
    await next(2)
    const camp=await state()
    assert.equal(camp.mark,8395);assert.equal(camp.speed,0)
    assert(await p.locator('#hearth').isVisible())
    await key('e');await next(.2);await key('l');await next(.3)
    const here=await snap()
    assert.ok(Math.abs(here.stokedAt-camp.t)<1e-5&&Math.abs(here.life.calledAt-camp.t-.2)<1e-5,
      JSON.stringify({stoked:here.stokedAt,dog:here.life.calledAt,camp:camp.t}))
    await key('w');await key('w');await key('w');await next(6,true)
    const pass=await state()
    assert.ok(pass.mark>8405&&pass.leg==='pines'&&pass.speed>6&&pass.auto)
    checked('legacyCamp',{before:camp.mark,after:pass.mark,atRest:camp.speed,through:pass.speed,stoked:here.stokedAt,dog:here.life.calledAt})
    await jump(12947)
    assert.match(await p.locator('#sign').innerText(),/峰顶岔口/)
    await next(8.25,true)
    const summit=await state()
    assert.ok(summit.mark>13000&&summit.level>127&&summit.auto)
    await home()
    const top=await save()
    assert.equal(top.trail.leg,'meadow')
    await load()
    const back=await state()
    assert.ok(Math.hypot(summit.x-back.x,summit.s-back.s)<.001)
    assert.equal(summit.meters,back.meters)
    checked('summitResume',{mark:summit.mark,level:summit.level,error:Math.hypot(summit.x-back.x,summit.s-back.s)})
    await key('Tab')
    if(!await p.locator('#detours').evaluate(el=>el.open))await click('#detours summary')
    await click('#sites button:last-child')
    const rim=await state()
    assert.equal(rim.gait,-1);assert.equal(rim.x,630)
    await key('p')
    const picture=p.waitForEvent('download')
    await click('#shutter')
    const jpg=fs.readFileSync(await (await picture).path())
    assert.ok(jpg.length>9000)
    await key('Escape')
    assert.deepEqual(await state(),rim)
    await key('r')
    const rejoin=await state()
    assert.ok(rejoin.leg===rim.leg&&Math.abs(rejoin.mark-rim.mark)<.001&&rejoin.auto&&Math.abs(rejoin.x-648)<2)
    assert.equal(rejoin.gait,-1)
    checked('snowShelf',{photoBytes:jpg.length,height:rim.level,forwardError:Math.abs(rejoin.mark-rim.mark)})
    await key('w');await key('w');await key('w');await next(4)
    await jump(14778)
    await next(5.2,true)
    const after=await state()
    assert.ok(after.leg==='valley'&&after.lap===1&&after.mark>5324&&after.meters>14800)
    const bookmark=await snap()
    await key('Tab');await click('.tabs [data-page=reel]')
    const download=p.waitForEvent('download')
    await click('#saveRide')
    const path=await (await download).path(),tape=JSON.parse(fs.readFileSync(path))
    assert.equal(tape.survey,'summit-1')
    const merge=tape.frames.findIndex(f=>f.trail.lap===1)
    assert.ok(merge>0&&merge<tape.frames.length-8)
    assert.equal(tape.frames[merge-1].trail.leg,'meadow')
    assert.equal(tape.frames[merge].trail.leg,'valley')
    await p.setInputFiles('#rideFile',path)
    await p.waitForFunction(()=>document.querySelector('#openRide').innerText==='使用当前轨迹')
    await click('#review')
    const crossing=tape.frames[merge].t-tape.frames[0].t
    await next(crossing-.06);const a=await state()
    await next(.15);const b=await state()
    assert.equal(a.lap,0);assert.equal(b.lap,1)
    assert.ok(b.meters>a.meters&&Math.hypot(b.x-a.x,b.s-a.s)<2)
    await key('Escape')
    assert.deepEqual(await state(),after)
    assert.deepEqual((await snap()).camera,bookmark.camera)
    checked('mergeReel',{frames:tape.frames.length,firstReturn:merge,lap:b.lap,metres:b.meters-a.meters})
    await key('p')
    const landscape=p.waitForEvent('download')
    await click('#shutter')
    const bytes=fs.statSync(await (await landscape).path()).size
    assert.ok(bytes>9000)
    await key('Escape')
    await home()
    const cp=await save()
    assert.equal(cp.trail.lap,1)
    await load()
    const again=await state()
    assert.ok(again.lap===1&&again.leg==='valley'&&again.meters===after.meters)
    assert.ok(Math.abs(again.hour-after.hour)<.001)
    await next(2,true)
    assert.ok((await state()).meters>after.meters+9)
    checked('afterMerge',{mark:again.mark,hour:again.hour,lap:again.lap,photoBytes:bytes,meters:again.meters})
    await home()
    const beforeTrial=await save()
    await p.goto(url.href+'&scene=camp')
    await p.waitForFunction(()=>window.rideInspect)
    await next(5.6)
    assert(await p.locator('#hearth').isVisible())
    await key('n');await next(4,true)
    const morning=await state()
    assert.equal(morning.gait,-1);assert.equal(morning.speed,0);assert.ok(Math.abs(morning.hour-6.5)<.06)
    assert.deepEqual(await save(),beforeTrial)
    checked('optionalDawn',{mark:morning.mark,speed:morning.speed,hour:morning.hour})
    await key('Tab');await click('.tabs [data-page=options]')
    await p.locator('#sunTime').fill('13.5');await click('#apply')
    await key('Tab')
    if(!await p.locator('#detours').evaluate(el=>el.open))await click('#detours summary')
    await click('#sites button:last-child')
    const fixed=await state()
    assert.equal(fixed.hour,13.5)
    await p.evaluate(h=>rideInspect.jump(14790,h),fixed.hour);await key('w');await key('w');await key('w');await next(5)
    const timed=await state()
    assert.equal(timed.lap,1);assert.equal(timed.hour,13.5)
    checked('fixedLight',{overlook:fixed.hour,beforeMerge:fixed.hour,afterMerge:timed.hour})
    // Ride to the shelf and across the first ford with the normal direction
    // keys, starting on the road. Select a trial lens only on entering a link.
    const saved=await save()
    assert.deepEqual(saved,beforeTrial,'camp controls replaced the regular ride')
    const visits=[]
    const checkSave=async step=>{
      assert.deepEqual(await save(),saved,'checkpoint changed '+step)
      visits.push(step)
    }
    const approach=async(scene,mark,gear)=>{
      await checkSave('before '+scene)
      const direct=new URL(url)
      direct.searchParams.set('scene',scene)
      direct.searchParams.set('capture','')
      await p.goto(direct.href)
      await p.waitForFunction(()=>window.rideInspect)
      await checkSave('entered '+scene)
      assert.equal((await state()).gait,2)
      await key(gear)
      await p.evaluate(m=>{
        for(let i=0;rideInspect.trail().mark<m;i++){
          if(i>=3000)throw Error('failed to reach turn at '+m)
          rideInspect.advance(1/60,false)
        }
      },mark)
    }
    const right=async()=>{
      await p.keyboard.down('d')
      await next(64/60)
      await p.keyboard.up('d')
      assert.equal((await state()).auto,false)
    }
    const recover=async()=>p.evaluate(()=>{
      const trace=[]
      let far=0
      for(let i=0;i<3000;i++){
        rideInspect.advance(1/60,false)
        const {x,s,blocked,clear,auto}=rideInspect.trail()
        if(!clear||blocked)throw Error('blocked during return')
        trace.push([x,s])
        far=Math.max(far,rideInspect.state().path.offset)
        if(auto)break
      }
      return {trace,far}
    })
    await approach('summit',12998,'s')
    await right()
    await next(236/60)
    await key('s');await key('s')
    await next(3,true)
    const ledge=await state()
    const away=Math.hypot(ledge.x-630,ledge.s-6810)
    assert.ok(away<1&&ledge.level>127&&ledge.speed===0&&!ledge.auto,JSON.stringify(ledge))
    await next(2)
    assert.equal((await state()).meters,ledge.meters)
    await key('w');await key('w')
    await recover()
    const road=await state()
    assert.ok(road.auto&&road.leg==='meadow'&&road.speed>1)
    checked('riddenShelf',{away,height:ledge.level,stopped:ledge.speed,rejoin:road.mark})
    await approach('ford',10256,'s')
    await right()
    const {trace,far}=await recover()
    const {terrain,isWet}=require('tsx/cjs/api').require('../src/route.ts',__filename)
    let wet=false,entries=0
    for(const [x,s] of trace){
      const splash=isWet(terrain(x,s),s,x)
      if(!wet&&splash)entries++
      wet=splash
    }
    const rejoined=await state()
    assert.ok(entries===2&&far>30&&!wet&&rejoined.auto&&rejoined.leg==='glacier')
    checked('riddenFord',{entries,far,rejoin:rejoined.mark,speed:rejoined.speed})
    const crossings=[]
    for(const [scene,mark,leg] of [['camp',8385,'pines'],['bridge',11172,'glacier'],
      ['summit',12985,'meadow'],['merge',14785,'valley']]){
      await approach(scene,mark,'w')
      await key('Shift')
      const stats=await p.evaluate(()=>{
        const start=rideInspect.trail()
        let peak=0,step=0,prev=start
        for(let n=0;n<225;n++){
          rideInspect.advance(1/60,false)
          const t=rideInspect.trail()
          if(t.blocked||!t.clear||!t.auto||t.speed<3)throw Error('interrupted sprint')
          peak=Math.max(peak,t.speed)
          step=Math.max(step,Math.hypot(t.x-prev.x,t.s-prev.s))
          prev=t
        }
        return {peak,step,meters:prev.meters-start.meters,mark:prev.mark,leg:prev.leg,lap:prev.lap,
          charges:rideInspect.state().sprint.charges}
      })
      assert.equal(stats.leg,leg,JSON.stringify(stats))
      assert.equal(stats.lap,Number(scene==='merge'))
      assert.ok(stats.step<.32&&stats.meters>30&&stats.charges===2,JSON.stringify(stats))
      crossings.push({scene,...stats})
    }
    assert.ok(crossings.some(x=>x.peak>14))
    checked('sprints',crossings)
    await checkSave('after sprints')
    await playArchive(p)
    await checkSave('after archive playback')
    checked('trialSaves',{visits,lap:saved.trail.lap,meters:saved.meters,
      sha256:createHash('sha256').update(JSON.stringify(saved)).digest('hex')})
    assert.deepEqual(report.errors,[])
    report.complete=true
  }finally{
    if(process.env.RESULT)fs.writeFileSync(process.env.RESULT,JSON.stringify(report,null,2)+'\n')
    await browser.close()
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
