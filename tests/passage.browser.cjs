// Run against the real standalone player or a hosted build. The same inputs and
// camera poses should show the subjects on both renderers, including close-ups.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const gpu=process.env.RENDERER==='webgpu';
const backend=gpu?'WebGPU':'WebGL 2';
const source=process.env.RIDE_URL||pathToFileURL('风过雪岭.html').href;
const out=process.env.PASSAGE_PROOFS;
if(out)fs.mkdirSync(out,{recursive:true});
function save(name,data){
  if(out)fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));
}
async function closeUp(page){
  // The unmodified frost/kite pair, at 996 m. Hold time and the lens still so
  // that foreground deletion cannot hide behind a frame or pose change.
  const frame=await page.evaluate(()=>{
    rideInspect.portrait(-2.58,3.15,2.13,1.72,.67,48,true);
    const canvas=document.querySelector('#view');
    const plate=document.createElement('canvas');
    plate.width=928;plate.height=522;
    const ctx=plate.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(canvas,0,0,928,522);
    function coverage(x,y,w,h,test){
      const {data}=ctx.getImageData(x,y,w,h);
      let count=0;
      for(let i=0;i<data.length;i+=4)if(test(data[i],data[i+1],data[i+2]))count++;
      return count/(w*h);
    }
    const whiteCoat=(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)<56&&r>69&&b>54;
    return {
      forehead:coverage(312,95,64,53,whiteCoat),
      muzzle:coverage(254,161,60,44,(r,g,b)=>Math.max(r,g,b)<92),
      neck:coverage(405,128,40,39,whiteCoat),
      collar:coverage(500,88,67,23,(r,g)=>r>128&&r-g>87),
      image:plate.toDataURL().split(',')[1]
    };
  });
  const {image,...areas}=frame;
  save('front',image);
  console.log(backend,'close-up',JSON.stringify(areas));
  assert(frame.forehead>.48&&frame.neck>.41&&frame.muzzle>.13,'The horse must remain visible in front of the meadow');
  assert(frame.collar>.08,'The rider must keep the red scarf in front of the chest');
}
async function orbit(page){
  await page.evaluate(()=>{
    const canvas=document.querySelector('#view');
    for(let i=0;i<10;i++)canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-100}));
    rideInspect.advance(1,false);
  });
  await page.mouse.move(210,269);
  await page.mouse.down();
  await page.mouse.move(733,269);
  await page.mouse.up();
  const sweep=await page.evaluate(()=>{
    const samples=[];
    for(let i=0;i<48;i++){
      rideInspect.advance(1/60,false);
      const {camera:[cx,,cz],x}=rideInspect.snapshot();
      samples.push(Math.hypot(cx-x,cz));
    }
    return {min:Math.min(...samples),end:samples.at(-1)};
  });
  console.log(backend,'half orbit at maximum zoom',sweep);
  assert(sweep.end<3.45&&sweep.min>2.85,'Fast orbit must travel around the saddle without crossing the rider');
}
async function photo(page){
  const riding=await page.evaluate(()=>rideInspect.snapshot().camera);
  await page.keyboard.press('p');
  const result=await page.evaluate(()=>{
    const zoom=deltaY=>document.querySelector('#view').dispatchEvent(new WheelEvent('wheel',{deltaY}));
    const range=()=>{const {camera,target}=rideInspect.snapshot();return Math.hypot(...camera.map((c,i)=>c-target[i]));};
    for(let i=0;i<21;i++)zoom(-1);
    const close=range();
    zoom(1);
    return {close,away:range()};
  });
  console.log(backend,'studio clearance',result);
  assert(result.close>.72&&result.close<2.1,'A photograph of the neck must stop outside the model');
  assert(result.away>result.close+.01,'The first outward scroll must back away');
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(()=>rideInspect.snapshot().camera),riding);
}
async function depart(page){
  await page.keyboard.press('Tab');
  await page.click('#home');
  await page.waitForSelector('#rideNew');
  const start=await page.evaluate(()=>{
    rideInspect.advance(3.6,false);
    const before=rideInspect.snapshot();
    document.querySelector('#rideNew').click();
    const after=rideInspect.snapshot();
    const diff=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
    const click={move:Math.hypot(after.x-before.x,after.s-before.s),time:Math.abs(after.t-before.t),
      eye:diff(before.camera,after.camera),target:diff(before.target,after.target),lens:Math.abs(after.fov-before.fov)};
    let peak=0,previous=before;
    for(let i=0;i<180;i++){
      rideInspect.advance(1/60,false);
      const frame=rideInspect.snapshot();
      peak=Math.max(peak,diff(frame.camera,previous.camera));
      previous=frame;
    }
    const moving=rideInspect.state();
    const cuts=JSON.parse(rideInspect.recording(3)).frames.filter(f=>f.cameraCut).length;
    rideInspect.advance(7,false);
    const {path,lane,meters}=rideInspect.state();
    return {click,peak,cuts,continuity:JSON.stringify(before.pose)===JSON.stringify(after.pose),
      speed:moving.speed,fov:previous.fov,auto:path.auto,lane,meters};
  });
  console.log(backend,'new ride from the meadow',JSON.stringify(start));
  assert(Object.values(start.click).every(n=>n<1e-6)&&start.continuity,'Starting must preserve the live position, pose, light clock and camera');
  assert(start.peak<.16&&!start.cuts&&start.speed>1&&Math.abs(start.fov-48)<.1,'The moving subject stays in a continuous shot');
  assert(start.auto&&Math.abs(start.lane)<1e-5&&start.meters>12,'Approach the trail smoothly and keep walking');
  await page.waitForFunction(()=>document.getElementById('start').hidden);
}
async function crossing(page){
  await page.keyboard.press('w');
  await page.keyboard.press('w');
  const jump=await page.evaluate(()=>{
    rideInspect.jump(919.201,9.5);
    Object.assign(rideInspect.state().path,{x:4.791,s:919.201,yaw:0,turn:0,speed:7.4,auto:false});
    let air=0,crest=0,tick=0,blocked=0,guide='',picture='',feet=[];
    for(let n=1;n<=144;n++){
      rideInspect.advance(1/60,false);
      const {path}=rideInspect.state();
      if(path.blocked)blocked++;
      if(!path.leap)continue;
      const m=rideInspect.motion();
      if(path.leap>.22&&path.leap<.76&&!m.feet.some(f=>f.down)&&!m.pose.impacts)air++;
      if(!tick&&path.leap>=.5){
        tick=n;crest=m.pose.bob;feet=m.feet.map(f=>f.sole);
        guide=document.querySelector('#guide').textContent;
        rideInspect.portrait(-Math.PI/2,5.86,1.20,1.54,.14,37,true);
        picture=document.querySelector('#view').toDataURL().split(',')[1];
      }
    }
    return {air,crest,tick,guide,blocked,feet,picture,track:rideInspect.recording(4)};
  });
  const {air,crest,tick,blocked,guide}=jump;
  console.log(backend,'canter over stone',JSON.stringify({air,crest,tick,blocked,guide}));
  assert(air>=27&&crest>.36&&tick>60&&!blocked&&guide==='跃过矮石');
  save('leap',jump.picture);
  const frames=JSON.parse(jump.track).frames;
  assert.equal(frames.length,145);
  assert(frames[tick].pose.leap>=.5&&frames[tick].pose.leap<.53);
  // Load the exported data using the visible file picker. No pathfinding
  // queries or obstacle tests should be needed to re-create this gesture.
  await page.keyboard.press('Tab');
  await page.click('.tabs [data-page=reel]');
  await page.selectOption('#edit','rider');
  await page.setInputFiles('#rideFile',{name:'jump.json',mimeType:'application/json',buffer:Buffer.from(jump.track)});
  await page.waitForFunction(()=>document.querySelector('#duration').textContent.includes('文件'));
  await page.click('#review');
  const replay=await page.evaluate(tick=>{
    rideInspect.advance(tick/60);
    const {feet,pose}=rideInspect.motion();
    return {crest:pose.bob,air:feet.every(f=>!f.down),feet:feet.map(f=>f.sole)};
  },tick);
  const drift=Math.max(...jump.feet.map((f,i)=>Math.hypot(...f.map((v,j)=>v-replay.feet[i][j]))));
  console.log(backend,'reloaded jump',JSON.stringify({drift,crest:replay.crest,air:replay.air}));
  assert(drift<.002&&Math.abs(replay.crest-crest)<.001&&replay.air);
  await page.keyboard.press('Escape');
}
async function resume(page){
  const url=new URL(source);
  url.search='?inspect&renderer='+(gpu?'webgpu':'webgl2');
  // A previous free ride 149 m east of the trail. No path is supplied.
  await page.evaluate(()=>localStorage.setItem('snowline.checkpoint',JSON.stringify({
    s:1000,x:166.79859312214458,yaw:-Math.PI/2,t:24,speed:7.4,meters:1190,auto:false,gait:2,hour:9.5
  })));
  await page.goto(url.href);
  await page.waitForFunction(()=>window.rideInspect);
  await page.keyboard.press('Tab');
  await page.click('#home');
  await page.click('#continue');
  const guide=await page.evaluate(()=>{
    rideInspect.advance(.75,false);
    return document.querySelector('#guide').textContent;
  });
  assert.equal(guide,'自主归路');
  await page.keyboard.press('Tab');
  await page.click('#home');
  const saved=await page.evaluate(()=>JSON.parse(localStorage['snowline.checkpoint']));
  assert(saved.returning&&!saved.auto,'preserve a return still in progress');
  await page.reload();
  await page.waitForFunction(()=>window.rideInspect);
  await page.keyboard.press('Tab');
  await page.click('#home');
  await page.click('#continue');
  const resume=await page.evaluate(()=>{
    rideInspect.advance(1,false);
    const returning=rideInspect.state().path.assist;
    rideInspect.advance(48,false);
    const {path,lane,s,speed}=rideInspect.state();
    return {returning,auto:path.auto,lane,s,speed,guide:document.querySelector('#guide').textContent};
  });
  console.log(backend,'return after save and reload',JSON.stringify(resume));
  assert(resume.returning==='return'&&resume.auto&&resume.lane===0&&resume.s>1050&&resume.speed>1&&resume.guide==='自动循路');
}
async function trials(page){
  // Leaving normal play also writes a checkpoint. Finish that save before
  // taking the baseline for the four temporary trial entries.
  await page.keyboard.press('Tab');
  await page.click('#home');
  const saved=await page.evaluate(()=>localStorage['snowline.checkpoint']);
  assert(JSON.parse(saved).s>1050);
  for(const [scene,expect,seconds] of [['shore','return',10],['step','none',6],['stone','skirt',10],['stone&pace=run','leap',3]]){
    const url=new URL(source);
    url.search='?inspect&renderer='+(gpu?'webgpu':'webgl2')+'&scene='+scene;
    await page.goto(url.href);
    await page.waitForFunction(()=>window.rideInspect);
    const result=await page.evaluate(seconds=>{
      const kinds=new Set();
      let blocked=0,min=Infinity;
      for(let i=0;i<seconds*60;i++){
        rideInspect.advance(1/60,false);
        const {path}=rideInspect.state();
        min=Math.min(min,path.speed);
        kinds.add(path.assist);
        if(path.blocked)blocked++;
      }
      const {path,s,gait}=rideInspect.state();
      return {s,gait,kinds:[...kinds],auto:path.auto,min,blocked,saved:localStorage['snowline.checkpoint']};
    },seconds);
    assert.equal(result.saved,saved,'A sample ride must not replace the checkpoint');
    delete result.saved;
    console.log(backend,scene,JSON.stringify(result));
    assert(result.min>1&&!result.blocked&&result.kinds.includes(expect));
    assert.equal(result.auto,scene==='shore');
    if(scene==='step')assert(result.s>1015&&result.gait===0);
  }
}
async function test(){
  const args=gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
    process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.CHROME,args});
  try{
    const page=await browser.newPage({viewport:{width:928,height:522},reducedMotion:'reduce'});
    page.setDefaultTimeout(90000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',m=>{if(m.type()==='error'||/validation error|初始化失败/i.test(m.text()))errors.push(m.text().slice(0,240));});
    const url=new URL(source);
    url.search='?inspect&capture&scene=sprint&renderer='+(gpu?'webgpu':'webgl2');
    await page.goto(url.href);
    await page.waitForFunction(()=>window.rideInspect);
    assert.equal(await page.evaluate(()=>rideInspect.state().backend),backend);
    await closeUp(page);
    await orbit(page);
    await photo(page);
    await depart(page);
    await crossing(page);
    await resume(page);
    await trials(page);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
test().catch(error=>{console.error(error);process.exitCode=1;});
