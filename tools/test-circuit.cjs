// Traverse the real player one physics tick at a time. Use extra renders at
// survey points for timings. No jumps, inputs or clock edits after departure.
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const html=process.argv[2]||'风过雪岭.html'
const gpu=process.env.RENDERER==='webgpu'
const width=Number(process.env.WIDTH||800),height=width*9/16
const tier=Number(process.env.SOAK_TIER??1),laps=Number(process.env.LAPS||3)
const frames=Number(process.env.SAMPLE_FRAMES||3)
const output=process.env.RESULT||'/tmp/snowline-circuit-'+(gpu?'gpu':'gl')+'.json'
const args=gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
  process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader']
const keys=[5480,6110,6440,8375,8420,9090,11155,12468,12999,13620,14760,14800]
const info={rendererMode:gpu?'chromium-swiftshader-vulkan':process.env.USE_GL?'chromium-angle-gl':'chromium-software',
  sha256:createHash('sha256').update(fs.readFileSync(html)).digest('hex'),width,height,tier,laps,frames,complete:false,
  samples:[],errors:[],summary:[],vramMiB:null}
const save=()=>fs.writeFileSync(output,JSON.stringify(info,null,2)+'\n')
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args})
  info.browser=browser.version()
  try{
    const p=await browser.newPage({viewport:{width,height}})
    await p.addInitScript(require('./graphics-meter.cjs'))
    p.setDefaultTimeout(240000)
    p.on('pageerror',e=>info.errors.push(e.message.slice(0,600)))
    p.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))info.errors.push(m.text().slice(0,600))})
    const cdp=await p.context().newCDPSession(p)
    const renderer=gpu?'webgpu':'webgl2'
    await p.goto(pathToFileURL(html).href+'?capture&inspect&scene=camp&renderer='+renderer)
    await p.waitForFunction(()=>window.rideInspect)
    info.device=await p.evaluate(async tier=>{
      const el=document.querySelector('#tier');el.value=String(tier);el.dispatchEvent(new Event('change'))
      rideInspect.jump(5319,17.2)
      const backend=rideInspect.state().backend
      let name
      if(backend==='WebGPU'){
        const adapter=await navigator.gpu.requestAdapter()
        const info=adapter?.info
        name=[info?.vendor,info?.architecture,info?.description].filter(Boolean).join(' ')||'Chromium Vulkan SwiftShader (forced)'
      }else{
        const gl=document.querySelector('#view').getContext('webgl2')
        const ext=gl.getExtension('WEBGL_debug_renderer_info')
        name=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
      }
      return {backend,name}
    },tier)
    assert.equal(info.device.backend,gpu?'WebGPU':'WebGL 2')
    await p.keyboard.press('w')
    console.log('Dispatch',info.device,await p.evaluate(()=>rideInspect.trail()))
    let run=0
    for(let lap=0;lap<laps;lap++)for(const mark of keys){
      const data=await p.evaluate(({lap,mark,frames})=>{
        const game=window.rideInspect,canvas=document.querySelector('#view')
        const webgl=game.state().backend==='WebGL 2'
        const gl=webgl?canvas.getContext('webgl2'):null,pixel=new Uint8Array(4)
        let ticks=0,maxTurn=0,maxStep=0,maxGrade=0,maxClock=0,maxOdometerError=0,minimum=Infinity,point=game.trail()
        const advance=()=>{
          const last=point
          game.advance(1/60,false);point=game.trail()
          const {auto,blocked,clear,gait,speed,x,s,hour,yaw,level}=point
          const step=Math.hypot(x-last.x,s-last.s),delta=(hour-last.hour+36)%24-12
          const turn=Math.abs(Math.atan2(Math.sin(yaw-last.yaw),Math.cos(yaw-last.yaw)))
          if(!auto||blocked||!clear||gait!==3||speed<3||!(step<.181)||turn>.026||delta< -1e-7||delta>.003||
             point.meters<=last.meters||Math.abs(level-last.level)>.13)throw Error('Riding discontinuity '+JSON.stringify({last,point,step,turn,delta}))
          maxOdometerError=Math.max(maxOdometerError,Math.abs(point.meters-last.meters-Math.hypot(step,level-last.level)))
          maxStep=Math.max(maxStep,step);maxTurn=Math.max(maxTurn,turn);maxGrade=Math.max(maxGrade,Math.abs(level-last.level)/step)
          maxClock=Math.max(maxClock,delta);minimum=Math.min(minimum,speed)
          if(++ticks>30000)throw Error('Waypoint was never reached')
        }
        const start=performance.now()
        while(point.lap===lap&&(mark===14800||point.mark<mark))advance()
        const simMs=performance.now()-start
        const draws=[]
        // toDataURL forces completion on WebGPU. Read only one pixel on GL.
        for(let f=0;f<frames;f++){
          if(f)advance()
          const now=performance.now()
          game.advance(0,true)
          if(gl){
            gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
            if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('GL error')
          }else canvas.toDataURL('image/jpeg',.4)
          draws.push(performance.now()-now)
        }
        const {textures,geometries,programs,objects,recorded}=game.state()
        return {lap,mark,ticks,point,minimum,maxTurn,maxStep,maxGrade,maxClock,maxOdometerError,simMs,draws,
          textures,geometries,programs,objects,recorded,api:readAllocationTotals(),...game.payload()}
      },{lap,mark,frames})
      await cdp.send('HeapProfiler.collectGarbage')
      const memory=await cdp.send('Runtime.getHeapUsage')
      data.jsMiB=memory.usedSize/1048576
      data.buffersMiB=(memory.backingStorageSize??0)/1048576
      info.samples.push(data);save()
      console.log(lap+1,mark,data.ticks,Math.round(data.simMs)+'ms',data.point.meters.toFixed(2),data.minimum.toFixed(2),data.geometries,data.jsMiB.toFixed(1),data.buffersMiB.toFixed(1),data.draws.map(Math.round).join(','))
      assert.deepEqual(info.errors,[])
      assert.ok(data.api.buffers>1e6&&data.api.textures>1e6&&data.api.unsupported===0,JSON.stringify(data.api))
      assert.equal(data.point.lap,lap+Number(mark===14800))
      assert.ok(data.maxOdometerError<1e-8,'odometer drift '+mark)
      if(mark===14800){
        assert.ok(Math.abs(data.point.s-5320)<1)
        assert.ok(data.point.meters-run>9540)
        run=data.point.meters
      }
    }
    for(const mark of keys){
      const rows=info.samples.filter(q=>q.mark===mark)
      // A geometry is counted on first upload. The initial visit has no
      // glacier, summit or return materials cached and an empty recorder.
      // Keep both a cold budget and a tighter repeat-visit budget.
      const delta=(a,b)=>({geometryDelta:b.geometries-a.geometries,programDelta:(b.programs??0)-(a.programs??0),
        textureDelta:b.textures-a.textures,heapDelta:b.jsMiB-a.jsMiB,arrayDelta:b.buffersMiB-a.buffersMiB,payloadDelta:b.bytes-a.bytes,apiDelta:b.api.total-a.api.total})
      const cold=delta(rows[0],rows.at(-1)),warm=delta(rows[1]??rows[0],rows.at(-1))
      info.summary.push({mark,cold,warm,timings:rows.map(r=>r.draws.slice(1))})
      assert.ok(cold.geometryDelta<240&&cold.programDelta<48&&cold.textureDelta<5&&cold.payloadDelta<5*1048576&&
        cold.heapDelta<24&&cold.arrayDelta<12,'cold budget '+mark)
      assert.ok(warm.geometryDelta<12&&warm.programDelta<3&&warm.textureDelta<2&&warm.payloadDelta<1.5*1048576&&
        warm.heapDelta<6&&warm.arrayDelta<6&&warm.apiDelta<3*1048576,'repeat visit growth '+mark)
    }
    info.complete=true
  }finally{save();await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
