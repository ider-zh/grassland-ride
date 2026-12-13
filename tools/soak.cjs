// CHROME=... USE_GL=1 node tools/soak.cjs [offline HTML]
// A captured frame advances fixed 60 Hz ticks and draws once. Synchronize
// one pixel so timings include actual GPU completion rather than submission.
// SPRINT_SOAK=1 taps Shift at the next available charge and rides all three
// mounts. Each timed batch then draws two adjacent frames for reprojection.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const html=process.argv[2]||'风过雪岭.html';
function number(key,fallback){
  const x=Number(process.env[key]??fallback);
  assert(Number.isFinite(x)&&x>0,key+' must be positive');
  return x;
}
const wallSeconds=number('WALL_SECONDS',600),rideSeconds=number('RIDE_SECONDS',1800);
const sampleInterval=number('SAMPLE_SECONDS',30);
const sprinting=process.env.SPRINT_SOAK==='1';
const tier=Number(process.env.SOAK_TIER??1);
assert([0,1,2].includes(tier));
const width=number('WIDTH',812),height=number('HEIGHT',480);
const output=process.env.RESULT||'/tmp/snowline-soak.json';
const mib=x=>Math.round(x/1048576*100)/100;
const chapterStart=[0,910,1950,2890,4120,5320,5880,6330,7610];
const vrpath='/sys/class/drm/card0/device/mem_info_vram_used';
function vram(){
  if(process.env.LIBGL_ALWAYS_SOFTWARE==='1'||!process.env.USE_GL)return null;
  try{
    if(fs.existsSync(vrpath))return mib(Number(fs.readFileSync(vrpath)));
    // Older Radeon cards expose the whole-device counter only via
    // DRM_RADEON_INFO / RADEON_INFO_VRAM_USAGE (radeon_drm.h).
    const driver=fs.readFileSync('/sys/class/drm/renderD128/device/uevent','utf8');
    if(!driver.includes('DRIVER=radeon\n'))return null;
    const raw=execFileSync('python3',['-c',`
import ctypes as c, os
fd=os.open('/dev/dri/renderD128',os.O_RDONLY)
v=c.c_uint64()
query=(c.c_uint64*2)(0x1e,c.addressof(v))
if c.CDLL('libdrm.so.2').drmCommandWriteRead(fd,0x27,c.byref(query),16)==0: print(v.value)
`],{stdio:['ignore','pipe','ignore']});
    return raw.length?mib(Number(raw)):null;
  }catch{return null;}
}
function timings(array){
  const values=[...array].sort((a,b)=>a-b);
  const at=p=>+values[Math.ceil(values.length*p)-1].toFixed(2);
  return values.length?{frames:values.length,p50:at(.5),p95:at(.95),max:at(1)}:{frames:0};
}
// Run with node --import tsx tools/soak.cjs --terrain [baseline directory].
// Count uploaded data from the actual geometries, independent of driver caches.
async function terrainBenchmark(){
  const {Scene}=await import('three');
  const stations=[0,1300,2100,4000,4670,5750,6030,8390];
  const roots=[...(process.argv[3]?[process.argv[3]]:[]),process.cwd()];
  const runs=await Promise.all(roots.map(async root=>{
    const {createLand}=await import(pathToFileURL(require('node:path').resolve(root,'src/land.ts')).href);
    const scene=new Scene(),land=createLand(scene);
    const times=[],details=[];
    function measure(collect){
      for(const s of stations){
        const start=performance.now();
        land(s,10,.8);
        if(!collect)continue;
        const ms=performance.now()-start;
        let bytes=0,triangles=0,tiles=0;
        scene.traverse(o=>{
          if(!o.geometry||!o.castShadow)return;
          const {index,attributes}=o.geometry;
          bytes+=Object.values(attributes).reduce((total,a)=>total+a.array.byteLength,0)+(index?.array.byteLength??0);
          triangles+=(index?.count??attributes.position.count)/3;
          tiles++;
        });
        assert.equal(tiles,10);
        if(details.length<stations.length)details.push({s,triangles,bytes,MiB:mib(bytes)});
        times.push(ms);
      }
    }
    return {measure,times,details};
  }));
  for(const r of runs)r.measure(false);
  for(let i=0;i<3;i++){
    for(const r of (i%2?[...runs].reverse():runs))r.measure(true);
  }
  const summary=runs.map(r=>({timing:timings(r.times),details:r.details}));
  console.log(JSON.stringify(summary,null,2));
}
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:['--ignore-gpu-blocklist','--enable-precise-memory-info',...(process.env.USE_GL?
      ['--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader'])]});
  const errors=[],samples=[],chapters=[],lenses=[],times=[];
  const info={version:browser.version(),sha256:createHash('sha256').update(fs.readFileSync(html)).digest('hex'),
    width,height,tier,wallSeconds,rideSeconds,chapters,lenses,samples,errors,complete:false};
  const save=()=>fs.writeFileSync(output,JSON.stringify(info,null,2)+'\n');
  try{
    const page=await browser.newPage({viewport:{width,height}});
    page.on('pageerror',e=>errors.push(e.message.slice(0,800)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,800));});
    await page.goto(pathToFileURL(html).href+'?capture&inspect&renderer=webgl2');
    await page.waitForFunction(()=>window.rideInspect||document.getElementById('msgCard')?.innerText.includes('场景未能启动'),null,{timeout:90000});
    assert.deepEqual(errors,[]);
    if(tier!==1)await page.evaluate(n=>{
      const field=document.getElementById('tier');
      field.value=String(n);field.dispatchEvent(new Event('change'));
      rideInspect.advance(0,true);
    },tier);
    const cdp=await page.context().newCDPSession(page);
    info.device=await page.evaluate(()=>{
      const gl=document.querySelector('canvas').getContext('webgl2');
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      const pixel=new Uint8Array(4);
      window.waitGL=()=>{
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL context lost or GL error');
      };
      return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        width:gl.drawingBufferWidth,height:gl.drawingBufferHeight};
    });
    console.log(info.device);
    const totals={starts:0,links:0,blurred:0,peak:{}};
    if(sprinting)info.sprint=totals;
    const measure=(dt,jump,spur=false)=>page.evaluate(([dt,jump,spur])=>{
      const start=performance.now();
      let starts=0,links=0,peak=0;
      if(jump!==null)rideInspect.jump(jump,11);
      else if(spur){
        let steps=Math.round(dt*60);
        while(steps>0){
          const state=rideInspect.state(),sp=state.sprint;
          if(!state.path.arrived&&sp.charges&&(!sp.active||sp.canLink&&!sp.queued)){
            if(sp.active)links++;else starts++;
            for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key:'Shift',code:'ShiftLeft',cancelable:true}));
          }
          const n=steps<=2?1:Math.min(6,steps-2);
          rideInspect.advance(n/60,steps<=2);
          steps-=n;
          const {speed,sprint}=rideInspect.state();
          if(!Number.isFinite(speed)||speed>17.200001||speed<0||sprint.reserve<0||sprint.reserve>1)throw Error('Invalid sprint state');
          peak=Math.max(peak,speed);
        }
      }
      else rideInspect.advance(dt,true);
      waitGL();
      const ms=performance.now()-start;
      const {t,s,gait,lensId,chapter,objects,geometries,textures,programs,quality}=rideInspect.state();
      return {ms,t,s,gait,lensId,chapter,objects,geometries,textures,programs,quality,
        ...(spur?{starts,links,peak,horse:rideInspect.snapshot().horse,motion:rideInspect.graphics().motion.burst}:{})};
    },[dt,jump??null,spur]);
    for(const [i,s] of chapterStart.entries()){
      const result=await measure(0,s);
      assert.equal(result.chapter,i);
      chapters.push(result);
    }
    for(let i=1;i<=9;i++){
      await page.keyboard.press('v');
      const result=await measure(.16666666666666666);
      assert.equal(result.lensId,i%9);
      lenses.push(result);
    }
    await measure(0,0);
    for(let i=0;i<3;i++)await page.keyboard.press('w');
    let state=await measure(1/60);
    assert.equal(state.gait,3);
    const start=performance.now();
    const elapsed=()=>(performance.now()-start)/1000;
    let simulated=0,lastSample=-Infinity,loops=0,previous=0;
    async function sample(){
      await cdp.send('HeapProfiler.collectGarbage');
      const heap=await cdp.send('Runtime.getHeapUsage');
      const row={...state,wall:+elapsed().toFixed(2),simulated:+simulated.toFixed(2),
        heapMiB:mib(heap.usedSize),buffersMiB:mib(heap.backingStorageSize),deviceVRAMMiB:vram(),
        ...timings(times.slice(previous))};
      samples.push(row);previous=times.length;lastSample=elapsed();
      info.metrics=timings(times);info.loops=loops;
      console.log(JSON.stringify(row));save();
      assert.deepEqual(errors,[]);
    }
    await sample();
    // Catch up at a bounded rate. Quantize every batch to whole physics ticks.
    while(elapsed()<wallSeconds||simulated<rideSeconds-1e-6){
      const behind=elapsed()*rideSeconds/wallSeconds-simulated;
      const step=Math.min(sprinting?360:120,Math.max(1,Math.round(behind*60)))/60;
      const before=state.t;
      state=await measure(step,undefined,sprinting);
      if(sprinting){
        totals.starts+=state.starts;totals.links+=state.links;
        if(state.motion>0)totals.blurred++;
        totals.peak[state.horse]=Math.max(totals.peak[state.horse]||0,state.peak);
      }
      assert(Math.abs(state.t-before-step)<.00001,'simulation stopped');
      simulated+=step;times.push(state.ms);
      if(state.s>=8400){
        loops++;
        state=await measure(0,0);
        if(sprinting)await page.keyboard.press('1');
        for(let i=0;i<4;i++)await page.keyboard.press('w');
      }
      if(elapsed()-lastSample>=sampleInterval)await sample();
    }
    await sample();
    if(sprinting&&rideSeconds>=1800){
      assert(totals.starts>100&&totals.links>0&&totals.blurred>10);
      assert(totals.peak.frost>15.9&&totals.peak.ember>17&&totals.peak.ink>15.3);
    }
    info.complete=true;save();
    console.log({output,metrics:info.metrics,loops,simulated,wall:elapsed()});
  }finally{save();await browser.close();}
}
(process.argv[2]==='--terrain'?terrainBenchmark():run()).catch(e=>{console.error(e);process.exitCode=1;});
