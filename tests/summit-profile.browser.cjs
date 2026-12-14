// Save a real lap, close Chromium, use trial links, then restart it again
// and continue. No test fixture writes to the browser's storage.
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')
const file=process.argv[2]??'风过雪岭.html'
const base=new URL(process.env.RIDE_URL||pathToFileURL(file).href)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const gpu=process.env.RENDERER==='webgpu'
const flags=gpu?
  ['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
  process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:
    ['--enable-unsafe-swiftshader','--use-angle=swiftshader']
const report={complete:false,backend:gpu?'WebGPU':'WebGL 2',profileStarts:0,trials:[],errors:[],
  sha256:process.env.RIDE_URL?null:sha(fs.readFileSync(file))}

async function visitProfile(dir,action){
  const ctx=await chromium.launchPersistentContext(dir,{executablePath:process.env.CHROME,args:flags,
    viewport:{width:832,height:468},reducedMotion:'reduce'})
  try{
    report.profileStarts++
    const p=ctx.pages()[0]??await ctx.newPage()
    p.setDefaultTimeout(180000)
    p.on('pageerror',e=>report.errors.push(e.message.slice(0,300)))
    p.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))report.errors.push(m.text().slice(0,300))})
    // Manually advance the fixed simulation clock. Keep normal save hooks
    // active across every navigation, including pagehide.
    await p.addInitScript(()=>{
      const request=window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame=fn=>request(()=>fn(0))
    })
    const open=async scene=>{
      const link=new URL(base)
      link.search='?inspect&renderer='+(gpu?'webgpu':'webgl2')
      if(scene)link.searchParams.set('scene',scene)
      await p.goto(link.href)
      await p.waitForFunction(()=>window.rideInspect,undefined,{polling:100})
      assert.equal(await p.evaluate(()=>rideInspect.state().backend),report.backend)
    }
    const home=async()=>{await p.keyboard.press('Tab');await p.click('#home')}
    const read=()=>p.evaluate(()=>localStorage.getItem('snowline.checkpoint'))
    await action({p,open,read,home})
  }finally{
    await ctx.close()
  }
}

async function run(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'snowline-browser-'))
  try{
    let text
    await visitProfile(dir,async({p,open,read,home})=>{
      await open()
      await home()
      assert.equal(await read(),null)
      await p.click('#rideNew')
      await p.keyboard.press('w')
      await p.keyboard.press('w')
      const live=await p.evaluate(()=>{
        rideInspect.jump(14785,7)
        rideInspect.advance(11,true)
        return rideInspect.trail()
      })
      assert.equal(live.lap,1)
      assert.ok(live.mark>5325&&live.meters>14800)
      await home()
      text=await read()
      const saved=JSON.parse(text)
      assert.equal(saved.trail.lap,1)
      assert.equal(saved.meters,live.meters)
      report.saved={checkpoint:sha(text),mark:live.mark,meters:live.meters,hour:live.hour}
      console.log('saved',report.saved)
    })
    await visitProfile(dir,async({p,open,read})=>{
      for(const scene of ['descent','bay','camp','ford','summit','merge','lookout']){
        await open(scene)
        assert.equal(await read(),text,'on arrival at '+scene)
        if(scene==='lookout')await p.keyboard.press('w')
        const trail=await p.evaluate(()=>{
          const start=rideInspect.trail().meters
          rideInspect.advance(10,true)
          const {lap,meters,blocked}=rideInspect.trail()
          return {lap,travel:meters-start,blocked}
        })
        assert.ok(!trail.blocked&&trail.travel>1)
        assert.equal(trail.lap,Number(scene==='merge'))
        const after=await read()
        assert.equal(after,text,'after riding through '+scene)
        report.trials.push({scene,...trail,checkpoint:sha(after)})
        console.log('unchanged',scene,trail)
      }
    })
    await visitProfile(dir,async({p,open,read,home})=>{
      await open()
      await home()
      assert.equal(await read(),text,'after closing and restarting the browser')
      await p.click('#continue')
      const now=await p.evaluate(()=>rideInspect.trail()),saved=JSON.parse(text)
      const error=Math.hypot(now.s-saved.s,now.x-saved.x)
      assert.ok(error<.001)
      assert.equal(now.lap,1)
      assert.equal(now.meters,saved.meters)
      assert.ok(Math.abs(now.hour-saved.hour)<.0001)
      const end=await p.evaluate(()=>{
        rideInspect.advance(5,true)
        return rideInspect.trail()
      })
      assert.ok(!end.blocked&&end.meters>now.meters+5)
      report.resume={error,lap:now.lap,meters:now.meters,continued:end.meters}
      console.log('restored',report.resume)
    })
    assert.deepEqual(report.errors,[])
    report.complete=true
  }finally{
    fs.rmSync(dir,{recursive:true,force:true})
    if(process.env.RESULT)fs.writeFileSync(process.env.RESULT,JSON.stringify(report,null,2)+'\n')
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
