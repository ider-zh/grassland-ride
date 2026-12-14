// Runs against the real UI in a standalone build. BASE_URL can point to a hosted copy.
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const url=process.env.BASE_URL||pathToFileURL('风过雪岭.html').href
const out=process.env.PROOF||'/tmp/expedition'
fs.mkdirSync(out,{recursive:true})
const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex')
async function test(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,env:{...process.env,DISPLAY:'',WAYLAND_DISPLAY:'',LIBGL_ALWAYS_SOFTWARE:'',GALLIUM_DRIVER:'',MESA_LOADER_DRIVER_OVERRIDE:''},args:['--enable-unsafe-webgpu',
    '--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']})
  try{
    const page=await browser.newPage({viewport:{width:832,height:468}})
    const errors=[]
    page.on('console',m=>{if(m.type()==='error'||/validation|invalid|failed|初始化失败/i.test(m.text()))errors.push(m.text().slice(0,500))})
    page.on('pageerror',err=>errors.push(err.message))
    page.setDefaultTimeout(90000)
    const load=async backend=>{
      await page.goto(url+'?inspect&capture&renderer='+backend)
      await page.waitForFunction(()=>window.rideInspect)
      console.log('Loaded',await page.evaluate(()=>rideInspect.state().backend))
    }
    const key=code=>page.keyboard.press(code)
    const click=id=>page.locator(id).click()
    const step=(dt,render=false)=>page.evaluate(([dt,render])=>rideInspect.advance(dt,render),[dt,render])
    const shot=async name=>{await page.screenshot({path:out+'/'+name+'.jpg',quality:92})}
    const snap=()=>page.evaluate(()=>({simulation:rideInspect.snapshot(),rig:rideInspect.motion(),hair:rideInspect.hair()}))
    const info=()=>page.evaluate(()=>rideInspect.graphics())
    const tab=async name=>{await key('Tab');await click('.tabs [data-page='+name+']')}
    await load('webgpu')
    assert.equal(await page.evaluate(()=>rideInspect.state().backend),'WebGPU',errors.join('\n'))
    await tab('options');await page.selectOption('#tier','2');await click('#apply')
    await page.evaluate(()=>rideInspect.jump(210,8))
    await step(.25,true)
    const gpu=await info()
    assert(gpu.hdr&&gpu.ssao&&gpu.cascades===3&&gpu.joints&&gpu.reflection,JSON.stringify(gpu))
    console.log('WebGPU',gpu);await shot('gpu-ford')
    for(const code of ['1','2','1','2','1','2']){await key(code);await step(.1,true)}
    console.log('Resource counts after swaps',await info())
    await tab('options');await page.selectOption('#tier','0');await click('#apply')
    await key('h')
    assert.equal(await page.locator('#sites button').count(),11)
    for(const i of [0,1,2,3,4,5,6,7,8,10,9]){
      await key('Tab')
      if(!await page.locator('#detours').evaluate(d=>d.open))await click('#detours summary')
      await click('#sites button:nth-child('+(i+1)+')')
      await step(.15,true)
      const state=await page.evaluate(()=>rideInspect.state())
      assert.equal(state.chapter,i===10?12:Math.min(8,i));assert.equal(state.gait,-1)
      if(i===10){
        assert.equal(state.path.leg,'meadow')
        assert(Math.hypot(state.path.x-630,state.s-6810)<.01)
      }
      if(i<9)assert(Math.abs(state.lane)>80)
      await shot('site'+i)
    }
    console.log('All side trails, summit overlook and camp')
    assert(await page.locator('#hearth').isVisible())
    await key('e');await step(.1);await key('l')
    await key('n');await step(.25);await key('g');await step(.5)
    await key('1');await step(.5);await key('2');await step(2,true)
    const live=await snap()
    assert(live.simulation.stokedAt>.1&&live.simulation.life.calledAt>.2&&Math.abs(live.simulation.hour-6.5)<.1)
    await shot('dawn')
    await tab('reel')
    const pending=page.waitForEvent('download');await click('#saveRide')
    const file=await (await pending).path(),frames=JSON.parse(fs.readFileSync(file)).frames
    console.log('Track',frames.length,'frames')
    assert(frames.length>190)
    await page.setInputFiles('#rideFile',file)
    await page.waitForFunction(()=>document.querySelector('#openRide').innerText==='使用当前轨迹')
    for(const mode of ['rider','director']){
      let first
      for(const steps of [[2.7],[.35,.6,.25,1.5]]){
        await page.selectOption('#edit',mode);await click('#review')
        for(const dt of steps)await step(dt)
        const result=await snap()
        assert.equal(await page.evaluate(()=>rideInspect.state().screening),true)
        console.log(mode,hash(result))
        if(first)assert.deepEqual(result,first)
        first=result
        await key('Escape')
        assert.equal((await snap()).simulation.s,live.simulation.s)
        await tab('reel')
      }
    }
    await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
    await load('webgpu')
    assert.equal(await page.evaluate(()=>rideInspect.state().backend),'WebGL 2')
    await page.evaluate(()=>rideInspect.jump(210,8));await step(.25,true);await shot('fallback')
    console.log('Fallback',await info())
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
test().catch(e=>{console.error(String(e).slice(0,1500),e.stack?.split('\n').slice(-4));process.exitCode=1})
