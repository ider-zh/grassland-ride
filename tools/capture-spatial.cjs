// One uninterrupted, bounded desktop acceptance ride. No retakes, seeks or
// multi-scene suite. The event log can also be mixed without loading the game.
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const {createHash}=require('node:crypto')
const {chromium}=require('playwright-core')
const dir=path.resolve(process.argv[2]??'output/spatial')
const player=path.resolve(process.argv[3]??'风过雪岭.html')
const file=k=>path.join(dir,k)
const sha256=createHash('sha256').update(fs.readFileSync(player)).digest('hex')
const limit=25
const args=process.env.USE_GL?
  ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader']

// Observe the final stereo signal without replacing the device, Web Audio
// clock, HRTF panners, limiter or gain curves used by the real game.
function meter(){
  const create=AudioContext.prototype.createDynamicsCompressor
  AudioContext.prototype.createDynamicsCompressor=function(){
    const compressor=create.call(this)
    const splitter=this.createChannelSplitter(2)
    compressor.connect(splitter)
    const pair=[0,1].map(channel=>{
      const node=this.createAnalyser()
      node.fftSize=2048
      splitter.connect(node,channel)
      return node
    })
    const samples=new Float32Array(2048)
    window.audioMeter=()=>pair.map(node=>{
      node.getFloatTimeDomainData(samples)
      return Math.sqrt(samples.reduce((n,v)=>n+v*v,0)/samples.length)
    })
    return compressor
  }
}

async function ride(seconds){
  const game=window.rideInspect
  const key=code=>{
    for(const event of ['keydown','keyup'])dispatchEvent(new KeyboardEvent(event,{code,cancelable:true}))
  }
  const canvas=document.querySelector('#view')
  function zoom(deltaY){
    for(let i=0;i<19;i++)canvas.dispatchEvent(new WheelEvent('wheel',{deltaY,cancelable:true}))
  }
  const start=performance.now(),steps=[],images=[],readings=[]
  const pace=Math.max(0,Math.min(1,(43500-start)/(seconds*1000)))
  for(let i=0;i<3&&game.state().gait<3;i++)key('KeyW')
  zoom(-1)
  let lift=null,firstCall=null
  for(let i=0;i<seconds*60;i++){
    if(i===5*60)zoom(1)
    if(i===10*60)for(let j=0;j<6;j++)key('KeyV')
    if(i===14*60)zoom(-1)
    const draw=[3,8,12,16,20,21,23].includes(i/60)
    game.advance(1/60,draw)
    const event=game.soundStep(),audio=game.audio()
    event.time=i/60
    steps.push(event)
    if(draw)images.push({second:i/60,url:canvas.toDataURL('image/jpeg',.9)})
    const birds=event.ambience.sources.birds
    if(lift===null&&birds.some(b=>b.lift!==null))lift=event.time
    if(!firstCall&&audio.lastCall){
      firstCall={...audio.lastCall,matched:birds.some(b=>b.id===audio.lastCall.id)}
    }
    if(i%4===0){
      const state=game.state(),trail=game.trail(),ear=event.ambience.listener.position
      const range=Math.hypot(ear.x-trail.x,ear.y-trail.level-1.8,ear.z+event.s)
      readings.push({time:event.time,lens:state.lensId,range,contacts:audio.contacts,
        birds:birds.length,songs:audio.calls?.songbird,rms:window.audioMeter?.()})
    }
    if(i%2===1){
      if(performance.now()>47800)break
      const delay=start+(i+1)*1000*pace/60-performance.now()
      if(delay>0)await new Promise(r=>setTimeout(r,delay))
    }
  }
  return {steps,images,readings,lift,firstCall,final:game.audio(),trail:game.trail(),
    backend:game.state().backend,active:document.querySelector('#listen').checked}
}

async function run(){
  fs.mkdirSync(dir,{recursive:true})
  const errors=[],browser=await chromium.launch({executablePath:process.env.CHROME,args})
  const begin=performance.now(),timer=setTimeout(()=>browser.close(),52500)
  try{
    const page=await browser.newPage({viewport:{width:512,height:288}})
    page.setDefaultTimeout(26500)
    await page.addInitScript(meter)
    page.on('pageerror',e=>errors.push(e.message.slice(0,300)))
    await page.goto(pathToFileURL(player).href+'?capture&inspect&renderer=webgl2')
    await page.waitForFunction(()=>window.rideInspect)
    await page.evaluate(()=>{
      const el=document.querySelector('#tier')
      el.value='0'
      el.dispatchEvent(new Event('change'))
    })
    await page.keyboard.press('m')
    await page.waitForFunction(()=>document.querySelector('#listen').checked,{},{timeout:4000})
    console.log('Audio enabled',await page.evaluate(()=>rideInspect.audio().decoded))
    const data=await page.evaluate(ride,limit)
    await page.close()
    const wallSeconds=(performance.now()-begin)/1000
    const {steps,images,...report}=data
    const frames=[]
    for(const {second,url} of images){
      const name='frame-'+second+'.jpg'
      fs.writeFileSync(file(name),Buffer.from(url.split(',')[1],'base64'))
      frames.push(name)
    }
    fs.writeFileSync(file('steps.json'),JSON.stringify(steps))
    const summary={sha256,browser:browser.version(),wallSeconds,seconds:steps.length/60,
      frames,errors,...report}
    fs.writeFileSync(file('live.json'),JSON.stringify(summary,null,2)+'\n')
    console.log(JSON.stringify({...summary,readings:report.readings.length}))
  }finally{clearTimeout(timer);await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
