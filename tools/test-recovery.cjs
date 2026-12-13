// Simulate WebGL context loss with the browser's test extension in software.
// No hardware reset, driver access or network service is involved.
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {readFileSync}=require('node:fs')
const assert=require('node:assert/strict')
async function run(){
  const touch=!!process.env.INCLUDE_TOUCH&&!process.env.DESKTOP_ONLY
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    const p=await browser.newPage({viewport:{width:touch?512:812,height:touch?304:480},hasTouch:touch})
    const errors=[]
    p.setDefaultTimeout(120000)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
    await p.goto(pathToFileURL('风过雪岭.html').href+'?renderer=webgl2&inspect&metrics'+(touch?'':'&scene=chimes'))
    await p.waitForFunction(()=>window.rideInspect)
    await p.evaluate(touch=>{
      tier.value='0';tier.dispatchEvent(new Event('change'))
      if(touch)rideInspect.jump(5420,16)
    },touch)
    if(touch){
      await p.locator('[data-speed="1"]').tap()
      await p.setViewportSize({width:320,height:510})
      await p.waitForFunction(()=>rideInspect.state().s>5421)
    }else{
      await p.keyboard.press('w')
      await p.waitForFunction(()=>rideInspect.state().s>5881&&rideInspect.state().path.chimes)
    }
    const before=await p.evaluate(()=>{
      const gl=document.getElementById('view').getContext('webgl2')
      const ext=gl.getExtension('WEBGL_lose_context')
      if(!ext)throw Error('WEBGL_lose_context unsupported')
      window.recover=()=>ext.restoreContext()
      ext.loseContext()
      return rideInspect.state().s
    })
    await p.waitForFunction(()=>document.getElementById('msgCard').textContent.includes('中断'))
    await p.waitForTimeout(800)
    await p.evaluate(()=>window.recover())
    await p.waitForFunction(()=>rideInspect.state().paused)
    await p.locator('#resume').click()
    await p.waitForFunction(s=>rideInspect.state().s>s,before)
    if(!touch)assert(await p.evaluate(()=>rideInspect.state().path.chimes))
    await p.keyboard.press('Tab')
    await p.locator('.tabs [data-page=options]').click()
    const download=p.waitForEvent('download')
    await p.locator('#metricsFile').click()
    const report=JSON.parse(readFileSync(await (await download).path()))
    assert.equal(report.losses,1);assert(report.frames>0)
    if(touch)assert(report.turns>0&&report.touches>0)
    else assert.equal(report.touches,0)
    assert.deepEqual(errors,[])
    console.log('Context loss → recovered → resumed. Diagnostic export',report.frames,'frames,',report.turns,'orientation change(s),',report.touches,'touch(es).')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
