// Drive a continuous ride through ordinary keyboard inputs at 60 simulation
// ticks per second, then use the game's own track, camera and WebM exporter.
// node tools/capture-sprint.cjs DIR [--preview]
require('tsx/cjs');
const {Journey}=require('../src/recording.ts');
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const dir=process.argv[2]||'frames-sprint',preview=process.argv.includes('--preview');
const to=name=>path.join(dir,name);
const source='风过雪岭.html',seconds=12,fps=30,height=1080;
const keys=[[90,'Shift'],[240,'Shift'],[252,'v'],[384,'v'],[424,'Shift'],[570,'v'],[600,'s']];
const report={build:sha(source),seconds,fps,height,keys,errors:[],complete:false};
const save=()=>fs.writeFileSync(to('capture.json'),JSON.stringify(report,null,2)+'\n');

async function capture(){
  fs.mkdirSync(dir,{recursive:true});
  const graphics=process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:
    ['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:[...graphics,'--disable-accelerated-video-encode']});
  report.browser=browser.version();
  try{
    const page=await browser.newPage({viewport:{width:960,height:540},acceptDownloads:true,reducedMotion:'no-preference'});
    page.setDefaultTimeout(120000);
    page.on('console',m=>{
      if(m.type()==='error')report.errors.push(m.text().slice(0,420));
      if(m.text().startsWith('export '))console.log(m.text(),new Date().toISOString());
    });
    page.on('pageerror',e=>report.errors.push(e.message.slice(0,420)));
    await page.goto(pathToFileURL(source).href+'?scene=sprint&capture&inspect&renderer=webgl2');
    await page.waitForFunction(()=>window.rideInspect);
    await page.evaluate(async()=>{
      const tier=document.querySelector('#tier');
      tier.value='2';tier.dispatchEvent(new Event('change'));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    });
    const initial=await page.evaluate(()=>rideInspect.state());
    assert.equal(initial.quality,2);
    assert.equal(initial.backend,'WebGL 2');
    assert.equal(initial.speed,10.5);
    report.renderer=await page.evaluate(()=>{
      const gl=document.querySelector('#view').getContext('webgl2');
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    });
    console.log('Rig',report.browser,report.renderer);
    const stills=preview?[45,180,242,306,366,403,455,500,551,588,696]:[];
    const events=[...new Set([...stills,...keys.map(([n])=>n),seconds*60])].sort((a,b)=>a-b);
    const states=[];
    let at=0;
    for(const n of events){
      const data=await page.evaluate(([steps,proof])=>{
        for(let i=0;i<steps;i++)rideInspect.advance(1/60,proof&&i>=steps-3&&i!==steps-2);
        const {t,s,meters,speed,lensId,sprint}=rideInspect.state();
        return {state:{t,s,meters,speed,lensId,charges:sprint.charges,remaining:sprint.remaining,
          fov:rideInspect.snapshot().fov},jpg:proof?document.querySelector('#view').toDataURL('image/jpeg',.97).split(',')[1]:null};
      },[n-at,stills.includes(n)]);
      assert(Math.abs(data.state.t-n/60)<1e-6);
      console.log(n,data.state.lensId,data.state.speed.toFixed(2),data.state.charges,data.state.remaining.toFixed(2));
      states.push(data.state);
      if(data.jpg)fs.writeFileSync(to(n+'.jpg'),Buffer.from(data.jpg,'base64'));
      for(const [frame,key] of keys)if(frame===n)await page.keyboard.press(key);
      at=n;
    }
    report.states=states;
    const track=await page.evaluate(()=>rideInspect.recording(30));
    const tape=new Journey();tape.load(track);
    assert.equal(tape.frames.length,seconds*60+1);
    const speed=tape.frames.map(f=>f.speed);
    report.peak=Math.max(...speed);
    assert(report.peak>15.85&&report.peak<=16.00001);
    assert(speed.at(-1)<=10.6);
    report.cuts=tape.frames.flatMap((f,i)=>f.cameraCut?[i]:[]);
    assert.deepEqual(report.cuts,[0,253,385,571]);
    assert(tape.frames.every((f,i)=>!i||f.s>tape.frames[i-1].s));
    fs.writeFileSync(to('track.json'),track);
    report.trackSHA256=sha(to('track.json'));
    assert.deepEqual(report.errors,[]);
    save();
    if(preview)return;
    await page.keyboard.press('Tab');
    await page.click('.tabs [data-page=reel]');
    await page.selectOption('#pixels',String(height));
    await page.selectOption('#fps',String(fps));
    await page.selectOption('#edit','rider');
    await page.evaluate(()=>{
      const panel=document.querySelector('#watch span');
      let logged=-1;
      new MutationObserver(()=>{
        const n=Number(panel.textContent.match(/(\d+)%/)?.[1]);
        if(Number.isFinite(n)&&Math.floor(n/5)>logged){console.log('export '+n+'%');logged=Math.floor(n/5);}
      }).observe(panel,{childList:true});
    });
    const download=page.waitForEvent('download',{timeout:7200000});
    const finished=page.waitForFunction(()=>document.querySelector('#toast')?.textContent.startsWith('无法导出或播放'),null,{timeout:7200000})
      .then(async()=>{throw Error(await page.innerText('#toast'))});
    await page.click('#encode');
    const file=await Promise.race([download,finished]);
    await file.saveAs(to('native.webm'));
    await page.waitForFunction(()=>!rideInspect.state().screening);
    const restored=await page.evaluate(()=>rideInspect.state());
    assert.equal(restored.t,states.at(-1).t);
    assert.equal(restored.s,states.at(-1).s);
    assert.equal(sha(source),report.build,'player changed during capture');
    assert.deepEqual(report.errors,[]);
    report.webmSHA256=sha(to('native.webm'));
    report.complete=true;save();
    console.log('Export complete',report.webmSHA256);
  }finally{await browser.close()}
}
capture().catch(e=>{report.errors.push(String(e).slice(-580));save();console.error(e);process.exitCode=1});
