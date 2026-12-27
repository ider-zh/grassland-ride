const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {openCoverJournal}=require('./cover.cjs')
const gpu=process.env.RENDERER==='webgpu',live=!!process.env.LIVE
const url=new URL(process.env.RIDE_URL||pathToFileURL('风过雪岭.html'))
const flags=gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader']
const old=JSON.stringify({s:8395,t:426,hour:21.94,meters:8410,auto:true,speed:0,gait:-1})
async function test(){
  // A disposable on-disk profile allows a genuine reload across file: navigations.
  const context=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME,args:flags,
    viewport:live?{width:640,height:360}:{width:960,height:540}})
  try{
    const page=context.pages()[0]??await context.newPage()
    const errors=[],access=[]
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,300));if(m.type()==='error'||/validation error/i.test(m.text()))errors.push(m.text().slice(0,200))})
    page.setDefaultTimeout(45000)
    await page.exposeFunction('audit',event=>access.push(event))
    await page.addInitScript(freeze=>{
      // Exercise the real startup and unload paths with both empty and seeded storage.
      for(const store of ['localStorage','sessionStorage']){
        // Chromium can expose a transient storage area during file: document
        // initialization. Observe the game's first access without opening it early.
        const read=Object.getOwnPropertyDescriptor(window,store).get
        let proxy
        if(store==='localStorage')window.fixture=value=>{
          const source=read.call(window)
          if(value)source.setItem('snowline.checkpoint',value)
          return source.getItem('snowline.checkpoint')
        }
        const check=(verb,key)=>{
          if(!['snowline.options','snowline.cast'].includes(key))window.audit([store,verb,key])
        }
        const handler={
          get(target,key){
            if(['getItem','setItem','removeItem','clear','key'].includes(key))
              return (...args)=>{check(key,args[0]);return target[key](...args)}
            check('get',key);return target[key]
          },
          set(target,key,v){check('set',key);target[key]=v;return true},
          deleteProperty(target,key){check('delete',key);return delete target[key]}
        }
        Object.defineProperty(window,store,{get:()=>proxy??=new Proxy(read.call(window),handler)})
      }
      if(freeze){
        const request=requestAnimationFrame
        window.requestAnimationFrame=fn=>request(()=>fn(0))
      }
    },!live)
    const key=k=>page.keyboard.press(k),click=s=>page.click(s)
    const shot=async name=>{if(process.env.PROOFS)await page.screenshot({path:process.env.PROOFS+'/'+name+'.png'})}
    const step=(n=0,draw=false)=>page.evaluate(([n,draw])=>{
      if(n)rideInspect.advance(n,draw)
      return rideInspect.state()
    },[n,draw])
    if(url.protocol==='file:')await page.context().setOffline(true)
    url.search='?inspect&cover&renderer='+(gpu?'webgpu':'webgl2')+'&replay=1&resume=1&load=1';url.hash='reel'
    await page.goto(url.href)
    await page.waitForSelector('#rideNew')
    const info=await page.evaluate(async()=>{
      const {backend}=rideInspect.state()
      if(backend==='WebGPU'){
        const a=await navigator.gpu.requestAdapter()
        return {backend,secure:isSecureContext,device:a.info.description,vendor:a.info.vendor,architecture:a.info.architecture,software:a.info.isFallbackAdapter}
      }
      const gl=document.querySelector('canvas').getContext('webgl2')
      return {backend,secure:isSecureContext,device:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
    })
    console.log(context.browser().version(),url.protocol,info)
    assert.equal(info.backend,gpu?'WebGPU':'WebGL 2')
    assert(info.secure)
    assert.equal(await page.evaluate(()=>fixture()),null)
    await shot('cover')
    await click('#rideNew')
    await key('m')
    await page.waitForFunction(()=>rideInspect.audio().decoded>0)
    if(live){
      const start=Date.now()
      await page.waitForTimeout(30000)
      const {s,speed,meters,t}=await step()
      console.log('live',Date.now()-start,{s,speed,meters,t},await page.evaluate(()=>rideInspect.audio()))
      assert(meters>1&&speed>1)
      await shot('live')
    }else{
      const start=await step()
      assert.equal(start.meters,0)
      assert.equal(start.s,0)
      assert(!start.film&&start.path.auto)
      await step(3,true)
      await shot('departure')
      const first=await step(27,true)
      assert(first.meters>42&&first.meters<50&&first.path.auto&&first.gait===0)
      console.log('30 s',first.s,first.meters,first.speed)
      await shot('meadow')
      if(process.env.FORD){
        const result=await page.evaluate(()=>{
          let lift,wet,firstSplash
          for(let i=0;i<9000;i++){
            rideInspect.advance(1/60,false)
            const {s}=rideInspect.state()
            if(s<180)continue
            const bird=rideInspect.spatial().sources.birds?.find(b=>b.airborne)
            if(bird&&!lift)lift=s
            const a=rideInspect.audio()
            if(a.splashes&&!firstSplash)firstSplash=s
            if(s>=208){rideInspect.advance(1/60,true);return {lift,firstSplash,s,t:rideInspect.state().t,stats:a}}
          }
        })
        console.log('ford',result)
        assert(result.lift>190&&result.firstSplash>result.lift&&result.stats.flushes===1)
        await shot('ford')
      }
    }
    await key('Space')
    const hold=await step()
    assert(hold.paused)
    assert.equal((await step(2)).meters,hold.meters)
    await key('Space')
    await key('w')
    await key('d')
    assert(!(await step()).path.auto)
    const free=await step(1)
    assert(!free.path.auto&&free.speed>2&&free.gait===1)
    await key('s')
    assert(!(await step(4)).path.auto)
    await key('Tab')
    await key('ArrowLeft')
    assert(await page.isVisible('[data-panel=help]'))
    await key('ArrowRight')
    await key('r')
    assert((await step()).path.auto)
    await key('Tab')
    await click('#home')
    await openCoverJournal(page)
    const visible=await page.evaluate(()=>{
      const row=document.querySelector('#outings').getBoundingClientRect()
      const frame=document.querySelector('#logbook article').getBoundingClientRect()
      return row.height>0&&row.bottom<=frame.bottom&&row.top>=frame.top
    })
    if(!live)assert.ok(visible,'five outings should be visible before scrolling')
    await shot('journal')
    await click('[data-page=options]')
    assert.equal(await page.inputValue('#climate'),'dynamic')
    assert.equal(await page.inputValue('#season'),'native')
    await page.selectOption('#season','autumn')
    await page.selectOption('#climate','sun')
    await page.check('#music')
    await click('#apply')
    assert.equal(await page.evaluate(()=>fixture()),null)
    const preferences=await page.evaluate(()=>localStorage.getItem('snowline.options'))
    assert.equal(JSON.parse(preferences).music,true)
    assert.equal(JSON.parse(preferences).season,'autumn')
    assert.equal(JSON.parse(preferences).weather,'sun')
    assert.equal(await page.evaluate(v=>fixture(v),old),old)
    await page.reload()
    await openCoverJournal(page)
    assert.equal(await page.locator('#continue,#review,#saveRide,#rideFile,#encode,#watch,#replay,[data-page=reel]').count(),0)
    await click('[data-page=options]')
    assert.equal(await page.evaluate(()=>fixture()),old)
    assert.equal(await page.evaluate(()=>localStorage.getItem('snowline.options')),preferences)
    assert(await page.isChecked('#music'))
    assert.equal(await page.inputValue('#season'),'autumn')
    assert.equal(await page.inputValue('#climate'),'sun')
    await key('Escape')
    await click('#rideNew')
    assert.match(await page.innerText('#location'),/风起牧场/)
    assert((await step()).meters<2)
    assert.equal((await step()).season,'autumn')
    assert.equal((await step()).sky.rain,0)
    await page.evaluate(()=>{
      for(const code of ['KeyZ','KeyY','KeyI','KeyO','KeyU','KeyK']){
        window.dispatchEvent(new KeyboardEvent('keydown',{code}))
      }
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyS',ctrlKey:true}))
    })
    assert.equal(await page.evaluate(()=>typeof rideInspect.recording),'undefined')
    await step(6)
    await page.reload()
    await page.waitForSelector('#rideNew')
    assert.equal(await page.evaluate(()=>fixture()),old)
    await openCoverJournal(page)
    await click('#playTour')
    assert((await step()).tour)
    await key('a')
    assert(!(await step()).film)
    assert(!(await step(3)).path.auto)
    await key('Tab')
    await click('#home')
    assert.equal(await page.evaluate(()=>fixture()),old)
    assert.equal((await step()).meters,0)
    assert.deepEqual(errors,[])
    assert.deepEqual(access,[])
    console.log('Fresh starts, keyboard, pause, weather and season preferences, untouched legacy data and no progress access passed')
  }finally{await context.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
