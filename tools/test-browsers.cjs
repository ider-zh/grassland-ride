const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile}=require('node:fs/promises');
const {resolve,extname}=require('node:path');
const {chromium,firefox,webkit}=require('playwright-core');

const root=resolve(process.argv[2]||'dist');
const engines={chromium,firefox,webkit};
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.glb':'model/gltf-binary'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const filename=path==='/'?'index.html':path.slice(1);
  if(filename!=='index.html'&&!/^assets\/[\w.-]+$/.test(filename)){
    res.writeHead(404).end();return;
  }
  try{
    const data=await readFile(resolve(root,filename));
    res.writeHead(200,{'Content-Type':types[extname(filename)]||'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end();}
});

async function check(browser,name,touch){
  const viewport=touch?{width:390,height:844}:{width:800,height:450};
  const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch&&name!=='firefox',deviceScaleFactor:1});
  const errors=[],assets=new Set();
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text().slice(-1200));});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{
    if(response.status()>=400)errors.push(response.url());
    if(response.ok()&&response.url().endsWith('.glb'))assets.add(response.url());
  });
  const snapshot=()=>page.evaluate(()=>{
    rideInspect.advance(.12);
    const view=document.getElementById('view');
    const tile=document.createElement('canvas');tile.width=tile.height=24;
    const ctx=tile.getContext('2d');ctx.drawImage(view,0,0,24,24);
    const green=ctx.getImageData(0,0,24,24).data.filter((_,i)=>i%4===1);
    const colors=new Set(green).size;
    const {meters,gait,film,backend,quality}=rideInspect.state();
    const {hdr,cascades}=rideInspect.graphics();
    const gl=view.getContext('webgl2');
    return {meters,gait,film,backend,quality,hdr,cascades:cascades.length,
      colors,width:view.width,height:view.height,gl:gl.getError(),
      coarse:matchMedia('(pointer: coarse)').matches};
  });
  const shot=async suffix=>{
    if(process.env.BROWSER_SHOTS)await page.screenshot({path:resolve(process.env.BROWSER_SHOTS,name+'-'+suffix+'.png')});
  };
  try{
    await page.goto('http://127.0.0.1:'+server.address().port+'/?inspect&capture&renderer=webgl2',{timeout:90000});
    await page.waitForFunction(()=>window.rideInspect||document.getElementById('msgCard').textContent.includes('未能启动'),null,{timeout:90000});
    if(!await page.evaluate(()=>!!window.rideInspect))throw Error(await page.locator('#msgCard').innerText());
    assert.equal(assets.size,6);
    if(touch)await page.locator('#mode').tap();
    else await page.keyboard.press('c');
    if(touch){
      await page.locator('[data-speed="1"]').tap({timeout:10000});
      await page.locator('[data-dir="-1"]').tap({timeout:10000});
    }else await page.keyboard.press('w');
    const first=await snapshot();
    await shot(touch?'portrait':'desktop');
    assert.equal(first.backend,'WebGL 2');
    assert.equal(first.hdr,true);
    assert.equal(first.cascades,first.quality+1);
    assert.equal(first.film,false);assert.equal(first.gait,1);
    assert.ok(first.colors>15);assert.equal(first.gl,0);
    assert.equal(first.width>first.height,!touch);
    if(touch){
      assert.equal(first.coarse,true);
      await page.setViewportSize({width:844,height:390});
      await page.locator('[data-speed="-1"]').tap({timeout:10000});
      await page.locator('[data-dir="1"]').tap({timeout:10000});
    }else await page.keyboard.press('s');
    const second=await snapshot();
    await shot(touch?'landscape':'riding');
    assert.equal(second.gait,0);assert.ok(second.meters>first.meters);
    assert.ok(second.colors>15);assert.equal(second.gl,0);
    assert.ok(second.width>second.height);
    let ridge,sprint,passage,circuit;
    if(touch){
      await page.locator('#pauseBtn').tap();
      assert.ok(await page.evaluate(()=>rideInspect.state().paused));
      await page.locator('#resume').tap();
      assert.equal(await page.evaluate(()=>rideInspect.state().paused),false);
    }else{
      await page.keyboard.press('Tab');
      await page.locator('#waypoints button:nth-child(7)').click();
      await page.keyboard.press('q');
      await page.keyboard.press('w');
      await page.evaluate(()=>rideInspect.advance(21,false));
      const view=await snapshot();
      const {chapter,s,path}=await page.evaluate(()=>rideInspect.state());
      ridge={...view,s,chapter,chimes:path.chimes,x:path.x};
      assert.equal(ridge.chapter,6);assert.ok(ridge.chimes&&path.auto&&s>6040&&s<6120);
      assert.equal(ridge.gl,0);assert.ok(ridge.colors>15);
      await shot('ridge');
      await page.keyboard.press('Tab');
      await page.locator('#waypoints button:nth-child(2)').click();
      await page.keyboard.press('Shift');
      await page.evaluate(()=>rideInspect.advance(1.65));
      const detail=await snapshot();
      sprint=await page.evaluate(()=>{
        const {speed,sprint}=rideInspect.state();
        return {speed,charges:sprint.charges,motion:rideInspect.graphics().motion,
          label:document.getElementById('gait').textContent,fov:rideInspect.snapshot().fov};
      });
      assert(detail.colors>15&&detail.gl===0);
      assert.equal(sprint.label,'冲刺');
      assert(sprint.speed>12&&sprint.charges===2&&sprint.motion.burst>0&&sprint.fov>48);
      await shot('sprint');
      // snapshot() also advances the world. Sample from the remaining
      // charge time so the next two observations hit the actual extrema.
      await page.evaluate(()=>rideInspect.advance(rideInspect.state().sprint.remaining-.5,false));
      await page.keyboard.press('Shift');
      sprint.link=await page.evaluate(()=>{
        const sample=dt=>{
          rideInspect.advance(dt,false);
          const {speed,sprint}=rideInspect.state(),{pose,lean}=rideInspect.motion();
          return {cue:pose.cue,extension:pose.extension,speed,charges:sprint.charges,remaining:sprint.remaining,lean};
        };
        return [sample(.1),sample(.5),sample(1/6)];
      });
      const [queue,gather,drive]=sprint.link;
      assert(queue.charges===2&&queue.cue===0);
      assert(gather.charges===1&&gather.cue<-.98&&drive.cue>.98,JSON.stringify(sprint.link));
      assert(gather.extension>.8&&drive.extension>.8);
      await page.keyboard.press('Tab');
      await page.locator('#home').click();
      const start=await page.evaluate(()=>{
        rideInspect.advance(3.6,false);
        const before=rideInspect.snapshot();
        document.getElementById('rideNew').click();
        const after=rideInspect.snapshot();
        rideInspect.advance(4,false);
        return {continuous:JSON.stringify(before)===JSON.stringify(after),meters:rideInspect.state().meters};
      });
      assert(start.continuous&&start.meters>4);
      await page.waitForFunction(()=>document.getElementById('start').hidden);
      async function trial(scene){
        await page.goto('http://127.0.0.1:'+server.address().port+'/?inspect&capture&renderer=webgl2&scene='+scene,{timeout:90000});
        await page.waitForFunction(()=>window.rideInspect,null,{timeout:90000});
      }
      await trial('shore');
      const shore=await page.evaluate(()=>{
        rideInspect.advance(2.1,false);
        const turning=rideInspect.state().path.assist;
        rideInspect.advance(6,false);
        const {path,speed,lane}=rideInspect.state();
        return {turning,auto:path.auto,blocked:path.blocked,speed,lane};
      });
      assert(shore.turning==='return'&&shore.auto&&!shore.blocked&&shore.speed>4&&shore.lane===0);
      const merge=await snapshot();
      assert(merge.colors>15&&merge.gl===0);
      await shot('return');
      await trial('stone&pace=run');
      const leap=await page.evaluate(()=>{
        rideInspect.advance(1.95);
        const {feet,pose}=rideInspect.motion();
        return {height:pose.bob,offGround:feet.every(f=>!f.down),impacts:pose.impacts};
      });
      assert(leap.offGround&&leap.height>.36&&!leap.impacts);
      await shot('leap');
      passage={start,shore,leap};
      await trial('camp')
      circuit=[]
      for(const [mark,leg] of [[8394,'pines'],[11135,'glacier'],[12994,'meadow'],[14794,'valley']]){
        await page.evaluate(m=>{rideInspect.jump(m,6);rideInspect.advance(2,false)},mark)
        const image=await snapshot()
        const place=await page.evaluate(()=>rideInspect.trail())
        assert(image.colors>15&&image.gl===0&&place.clear&&place.auto&&place.speed>4)
        assert.equal(place.leg,leg)
        assert.equal(place.lap,Number(leg==='valley'))
        circuit.push({mark,leg,colors:image.colors,lap:place.lap})
        await shot('crossing-'+mark)
      }
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({name,version:browser.version(),touch,first,second,ridge,sprint,passage,circuit,assets:assets.size}));
  }catch(error){
    await shot(touch?'touch-error':'desktop-error').catch(()=>{});
    console.error(name,touch?'touch':'desktop',String(error).slice(-1100),errors.slice(0,3));process.exitCode=1;
  }finally{await page.close();}
}
async function run(){
  if(process.env.TEST_BROWSER)assert.ok(Object.hasOwn(engines,process.env.TEST_BROWSER));
  assert.ok(!process.env.TOUCH_ONLY||(!process.env.DESKTOP_ONLY&&process.env.TEST_BROWSER!=='firefox'));
  await readFile(resolve(root,'index.html'));
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  for(const [name,engine] of Object.entries(engines)){
    if(process.env.TEST_BROWSER&&process.env.TEST_BROWSER!==name)continue;
    if(process.env.TOUCH_ONLY&&name==='firefox')continue;
    let browser;
    try{
      browser=await engine.launch({
        executablePath:{chromium:process.env.CHROME,firefox:process.env.FIREFOX,webkit:process.env.WEBKIT}[name],
        args:name==='chromium'?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[],
        firefoxUserPrefs:{'webgl.force-enabled':true,'webgl.disabled':false},
        env:{...process.env,LIBGL_ALWAYS_SOFTWARE:'1',GALLIUM_DRIVER:'llvmpipe',WEBKIT_DISABLE_DMABUF_RENDERER:'1'}
      });
      if(!process.env.TOUCH_ONLY)await check(browser,name,false);
      if((process.env.TOUCH_ONLY||process.env.INCLUDE_TOUCH)&&!process.env.DESKTOP_ONLY&&name!=='firefox')await check(browser,name,true);
    }catch(error){console.error(name,String(error).slice(-1200));process.exitCode=1;}
    finally{await browser?.close();}
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
