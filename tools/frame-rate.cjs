// USE_GL=1 CHROME=/path/to/chrome node tools/frame-rate.cjs [offline HTML]
// This runs the normal game loop. No accelerated stepping or pixel readback.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const os=require('node:os');
const assert=require('node:assert/strict');
const html=process.argv[2]||'风过雪岭.html';
const output=process.env.RESULT||'/tmp/snowline-frame-rate.json';
const tierNames={'-1':'自动',0:'流畅',1:'均衡',2:'精致'};
const sites={
  pasture:{name:'风起牧场',s:15,hour:7.33,chapter:0},
  grove:{name:'白桦溪谷',s:2080,hour:10.7,chapter:2},
  ridge:{name:'云海山脊',s:5980,hour:18.12,chapter:6},
  lake:{name:'镜湖',s:6750,hour:18.6,chapter:7}
};
const requested=process.env.RENDERER||'webgl2';
assert(['webgl2','webgpu','auto'].includes(requested),'Unknown RENDERER');
function parameter(name,value){
  const n=Number(process.env[name]??value);
  assert.ok(Number.isFinite(n)&&n>0,name+' must be positive');
  return n;
}
function selected(name,defaults,items){
  const keys=(process.env[name]||defaults).split(',').map(s=>s.trim());
  assert.ok(keys.every(k=>Object.hasOwn(items,k)),name+' must be selected from '+Object.keys(items));
  return keys;
}
const tiers=selected('TIERS','0,1,2,-1',tierNames);
const scenes=selected('SCENES','pasture,grove,lake',sites);
const viewport={width:parameter('WIDTH',1280),height:parameter('HEIGHT',720)};
const dpr=parameter('DPR',1),warmup=parameter('WARMUP',6),duration=parameter('DURATION',15);
const round=n=>Math.round(n*100)/100;
function summarize(intervals){
  const sorted=[...intervals].sort((a,b)=>a-b);
  const total=sorted.reduce((a,b)=>a+b,0);
  assert.ok(sorted.length&&sorted[0]>0,'No positive frame intervals');
  const percentile=q=>round(sorted[Math.ceil(q*sorted.length)-1]);
  return {frames:sorted.length,seconds:round(total/1000),fps:round(1000*sorted.length/total),
    meanMs:round(total/sorted.length),p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1)};
}

// The game's requestAnimationFrame loop is registered before this observer.
// At >60 Hz some callbacks advance no simulation ticks and submit no render.
async function observe({site,tier,warmup,duration}){
  const canvas=document.getElementById('view');
  function set(id,value){
    const input=document.getElementById(id);
    input.value=String(value);input.dispatchEvent(new Event('change'));
  }
  set('tier',tier);set('cycle','fixed');set('climate','auto');
  rideInspect.jump(site.s,site.hour);
  const gait=rideInspect.state().gait;
  for(let i=0;i<Math.abs(2-gait);i++){
    const code=gait<2?'KeyW':'KeyS';
    window.dispatchEvent(new KeyboardEvent('keydown',{code}));
    window.dispatchEvent(new KeyboardEvent('keyup',{code}));
  }
  const transitions=[],rendered=[],raf=[];
  let previous,start,first,prevRender,lastT,startS,startT;
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('RAF stalled at '+site.name)),(duration+warmup+90)*1000);
    function frame(now){
      try{
        const state=rideInspect.state();
        if(document.hidden||state.paused||state.film||state.gait!==2||state.chapter!==site.chapter)
          throw Error('Riding interrupted or left the selected chapter at '+site.name);
        if(tier!==-1&&state.quality!==tier)throw Error('Unexpected quality '+state.quality);
        first??=now;
        const {width,height}=canvas,quality=state.quality,prior=transitions.at(-1);
        if(!prior||prior.width!==width||prior.height!==height||prior.quality!==quality)
          transitions.push({afterMs:Math.round(now-first),width,height,quality});
        if(now-first>=warmup*1000&&state.t!==lastT){
          if(start===undefined){
            start=prevRender=now;startT=state.t;startS=state.s;
          }else{
            rendered.push(now-prevRender);
            prevRender=now;
          }
        }
        if(start!==undefined&&now>start)raf.push(now-previous);
        previous=now;lastT=state.t;
        if(start!==undefined&&now-start>=duration*1000&&rendered.length>=2&&now===prevRender){
          clearTimeout(timeout);
          resolve({backend:state.backend,quality,width,height,startS,endS:state.s,
            simulationSeconds:state.t-startT,transitions,rendered,raf});
          return;
        }
        requestAnimationFrame(frame);
      }catch(error){clearTimeout(timeout);reject(error);}
    }
    requestAnimationFrame(frame);
  });
}
async function run(){
  const hardware=process.env.USE_GL==='1';
  const browser=await chromium.launch({executablePath:process.env.CHROME,headless:process.env.HEADED!=='1',
    args:hardware?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:
      ['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const results=[],errors=[];
  const report={complete:false,sha256:createHash('sha256').update(fs.readFileSync(html)).digest('hex'),
    cpu:os.cpus()[0]?.model,platform:os.platform(),browser:browser.version(),requested,viewport,dpr,
    warmup,duration,results,errors};
  const save=()=>fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
  try{
    const page=await browser.newPage({viewport,deviceScaleFactor:dpr});
    page.on('pageerror',e=>errors.push(e.message.slice(0,800)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,800));});
    const url=pathToFileURL(html);
    url.searchParams.set('inspect','1');
    url.searchParams.set('renderer',requested);
    await page.goto(url.href,{timeout:120000});
    await page.waitForFunction(()=>window.rideInspect||document.getElementById('msgCard')?.innerText.includes('场景未能启动'),null,{timeout:120000});
    assert.deepEqual(errors,[]);
    report.device=await page.evaluate(async()=>{
      const backend=rideInspect.state().backend;
      if(backend==='WebGPU'){
        const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
        const {vendor,architecture,device,description,isFallbackAdapter}=adapter?.info??{};
        return {backend,vendor,architecture,device,description,isFallbackAdapter};
      }
      const gl=document.getElementById('view').getContext('webgl2');
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {backend,gpu:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER),
        vendor:gl.getParameter(ext?ext.UNMASKED_VENDOR_WEBGL:gl.VENDOR)};
    });
    console.log(report.device);
    for(const id of scenes)for(const key of tiers){
      const site=sites[id];
      const {rendered,raf,transitions,...info}=await page.evaluate(observe,{site,tier:Number(key),warmup,duration});
      assert.deepEqual(errors,[]);
      assert.ok(info.endS>info.startS,'Rider did not move');
      const row={scene:site.name,requestedTier:tierNames[key],actualTier:tierNames[info.quality],
        ...info,...summarize(rendered),callbacks:summarize(raf),transitions};
      results.push(row);save();
      console.log(row.scene,row.requestedTier,'→',row.actualTier,row.width+'×'+row.height,
        row.fps+' fps','P50 '+row.p50Ms+' ms','P95 '+row.p95Ms+' ms');
    }
    report.complete=true;
    console.log('Saved',output);
  }catch(error){
    errors.push(String(error));throw error;
  }finally{save();await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
