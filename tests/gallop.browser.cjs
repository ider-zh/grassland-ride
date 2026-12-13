// Verify contact timing and the paid launch, not camera effects. Drive the
// actual player in reduced-motion mode, then load the recorded ride again.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');

async function check(){
  const gpu=process.env.RENDERER==='webgpu',output=process.env.SPRINT_PROOFS;
  const url=new URL(process.env.RIDE_URL||pathToFileURL('风过雪岭.html').href);
  url.search='?scene=sprint&view=side&inspect&capture&renderer='+(gpu?'webgpu':'webgl2');
  const args=gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
    process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.CHROME,args});
  if(output)fs.mkdirSync(output,{recursive:true});
  try{
    const page=await browser.newPage({viewport:gpu?{width:864,height:486}:{width:1280,height:720},reducedMotion:'reduce'});
    page.setDefaultTimeout(90000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message.slice(0,300)));
    page.on('console',m=>{if(m.type()==='error'||/validation error|初始化失败/i.test(m.text()))errors.push(m.text().slice(0,320))});
    await page.goto(url.href);
    await page.waitForFunction(()=>window.rideInspect);
    const initial=await page.evaluate(()=>rideInspect.state());
    assert.equal(initial.lensId,2);
    assert.equal(initial.backend,gpu?'WebGPU':'WebGL 2');
    assert.equal(await page.locator('#sign.visible').count(),0);
    const press=key=>page.keyboard.press(key);
    let at=0;
    async function go(n,name){
      const data=await page.evaluate(([steps,draw])=>{
        for(let i=0;i<steps;i++)rideInspect.advance(1/60,draw&&i>=steps-2);
        const {t,speed,sprint}=rideInspect.state(),m=rideInspect.motion();
        const {phase,cue,extension,bob,pitch}=m.pose;
        return {t,speed,charges:sprint.charges,phase,cue,extension,bob,pitch,lean:m.lean,
          grip:m.arms[0].grip,feet:m.feet.map(f=>f.sole),down:m.feet.map(f=>f.down),
          fov:rideInspect.snapshot().fov,shutter:rideInspect.graphics().motion.strength,
          jpg:draw?document.querySelector('#view').toDataURL('image/jpeg',.98).split(',')[1]:null};
      },[n-at,!!name]);
      at=n;
      assert(Math.abs(data.t-n/60)<1e-6);
      assert.equal(data.fov,37,'profile lens must be fixed with reduced motion');
      assert.equal(data.shutter,0);
      if(output&&name)fs.writeFileSync(path.join(output,name+'.jpg'),Buffer.from(data.jpg,'base64'));
      delete data.jpg;
      return data;
    }
    const run=await go(73,'canter');
    await go(90);
    await press('Shift');
    const gather=await go(96,'gather'),launch=await go(106,'launch');
    await press('Shift');
    const peak=await go(182,'gallop');
    assert(gather.cue<-.98&&launch.cue>.98&&launch.speed>13.5);
    assert(Math.abs(peak.phase-run.phase)<.023);
    assert.equal(run.extension,0);assert.equal(peak.extension,1);
    assert(run.lean-peak.lean>.58&&run.grip[2]-peak.grip[2]>.22);
    await go(240);await press('Shift');
    const queued=await go(250);
    assert(queued.cue===0&&queued.charges===2);
    const secondLoad=await go(276,'regather'),secondRelease=await go(286,'relaunch');
    assert(secondLoad.cue<-.98&&secondRelease.cue>.98);
    assert(Math.abs(secondLoad.speed-secondRelease.speed)<.1&&secondRelease.charges===1);
    await go(320);await press('s');
    const recovery=await go(382,'recover');
    assert(recovery.extension<.01&&recovery.cue===0&&recovery.lean>-.48);
    const tape=await page.evaluate(()=>rideInspect.recording(30));
    const {frames}=JSON.parse(tape);
    assert.equal(frames.filter((f,i)=>f.pose.spur<-.2&&!((frames[i-1]?.pose.spur??0)<-.2)).length,2);
    await press('Tab');
    await page.click('.tabs [data-page=reel]');
    await page.selectOption('#edit','rider');
    await page.setInputFiles('#rideFile',{name:'gallop.json',mimeType:'application/json',buffer:Buffer.from(tape)});
    await page.waitForFunction(()=>document.querySelector('#duration').textContent.includes('文件'));
    await page.click('#review');
    let played=0,maxError=0;
    const samples=[run,gather,launch,peak,queued,secondLoad,secondRelease];
    for(const live of samples){
      const frame=await page.evaluate(dt=>{
        rideInspect.advance(dt);
        const m=rideInspect.motion();
        return {t:rideInspect.state().t,...m.pose,lean:m.lean,grip:m.arms[0].grip,feet:m.feet.map(f=>f.sole),down:m.feet.map(f=>f.down)};
      },live.t-played);
      played=live.t;
      const coords=f=>[f.t,f.phase,f.cue,f.extension,f.bob,f.pitch,f.lean,...f.grip,...f.feet.flat()];
      const reference=coords(live);
      maxError=Math.max(maxError,...coords(frame).map((value,i)=>Math.abs(value-reference[i])));
      assert.deepEqual(frame.down,live.down);
    }
    await press('Escape');
    const report={backend:initial.backend,step:at,fov:run.fov,shutter:peak.shutter,
      run:run.phase,peak:peak.phase,leanDelta:run.lean-peak.lean,gripDelta:run.grip[2]-peak.grip[2],
      impulses:[gather.cue,launch.cue,secondLoad.cue,secondRelease.cue],
      linkedSpeed:[secondLoad.speed,secondRelease.speed],released:recovery.extension,samples:samples.length,maxError};
    console.log('Gallop replay',JSON.stringify(report));
    assert(maxError<1e-7,'live and replayed hooves, hands and pose must agree');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1});
