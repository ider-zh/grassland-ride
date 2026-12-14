// Reproduce the same manual approach as probe-stone.js in the shipped
// player. Only the starting pose is supplied. The next 360 steps, including
// contacts and secondary motion, are simulated entirely by the game.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
async function run(){
  const dir=process.argv[2]||'frames-stone';
  const steer=process.argv.includes('--steer');
  const stem=steer?'stone-steered':'stone';
  fs.mkdirSync(dir,{recursive:true});
  const ref=JSON.parse(fs.readFileSync('docs/ridge/stone-before.json','utf8'));
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:process.env.USE_GL?
    ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:810}}),errors=[];
    page.setDefaultTimeout(120000);
    page.on('pageerror',e=>errors.push(e.message.slice(0,500)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500));});
    const key=k=>page.keyboard.press(k);
    await page.goto(pathToFileURL('风过雪岭.html').href+'?inspect&capture&renderer=webgl2');
    await page.waitForFunction(()=>window.rideInspect);
    await key('c');
    const gait=await page.evaluate(()=>rideInspect.state().gait);
    for(let i=gait;i<2;i++)await key('w');
    await page.evaluate(({x,s})=>{
      const tier=document.getElementById('tier');
      tier.value='2';tier.dispatchEvent(new Event('change'));
      rideInspect.jump(s-6,9.5);
      Object.assign(rideInspect.state().path,{auto:false,x,s:s-6,yaw:0,speed:7.4,turn:0});
    },ref);
    await key('v');await key('v');
    // A fixed input experiment in the unmodified player. The paired
    // key presses restore the original heading and then the lateral line.
    const keys=steer?[['d',24],['a',24],['',42],['a',24],['d',24],['',222]]:[['',360]];
    const result=await page.evaluate((keys)=>{
      let blocked=0,first=null;
      let i=0;
      for(const [key,steps] of keys){
        const press=type=>window.dispatchEvent(new KeyboardEvent(type,{key,code:'Key'+key.toUpperCase(),cancelable:true}));
        if(key)press('keydown');
        for(let j=0;j<steps;j++){
          rideInspect.advance(1/60,false);
          i++;
          if(rideInspect.state().path.blocked){
            if(first===null)first=i;
            blocked++;
          }
        }
        if(key)press('keyup');
      }
      const {path,s,gait}=rideInspect.state();
      return {path,s,gait,first,blocked,lower:rideInspect.motion().mood.lower,
        track:rideInspect.recording(5.99)};
    },keys);
    const {track,...out}=result;
    const frames=JSON.parse(track).frames;
    assert.equal(frames.length,360);
    assert(!out.blocked&&out.s>ref.s+37);
    out.jumpTicks=frames.filter(f=>f.pose.leap>0).length;
    if(steer){
      out.inputTicks=keys;
      out.minSpeed=Math.min(...frames.map(p=>p.speed));
      out.maxOffset=Math.max(...frames.map(p=>Math.abs(p.x-ref.x)));
      out.nearest=Math.min(...frames.map(p=>Math.hypot(p.x-ref.x,p.s-ref.s)));
      out.forward=out.s-(ref.s-6);
      assert(out.minSpeed>7.3&&Math.abs(out.path.x-ref.x)<.05&&Math.abs(out.path.yaw)<.01);
    }else assert(out.jumpTicks>0,'Approach must clear the original stone');
    const filename=path.join(dir,stem+'-track.json');
    fs.writeFileSync(filename,track);
    // Use the same import control as a player and check the last pose.
    await key('Tab');await page.click('.tabs [data-page=reel]');
    await page.selectOption('#edit','rider');
    await page.setInputFiles('#rideFile',filename);
    await page.waitForFunction(()=>document.querySelector('#duration').textContent.includes('文件'));
    await page.click('#review');
    const {photos,replay}=await page.evaluate(()=>{
      const photos=[];
      function portrait(args){
        rideInspect.portrait(...args,true);
        photos.push(view.toDataURL('image/jpeg',.965).split(',')[1]);
      }
      rideInspect.advance(1);
      portrait([-1.82,6.25,2.25,1.36,.54,36]);
      portrait([-1.83,2.78,.92,.45,.69,31]);
      rideInspect.advance(5);
      portrait([-1.82,6.25,2.25,1.36,.54,36]);
      const {screening,s,gait,speed}=rideInspect.state();
      return {photos,replay:{screening,s,gait,speed,lower:rideInspect.motion().mood.lower}};
    });
    const names=steer?['turn','clear','resume']:['cross','detail','after'];
    photos.forEach((data,i)=>fs.writeFileSync(path.join(dir,names[i]+'.jpg'),Buffer.from(data,'base64')));
    assert(replay.screening&&replay.s===out.s&&replay.speed===out.path.speed&&replay.gait===out.gait);
    assert(Math.abs(replay.lower-out.lower)<1e-6);
    fs.writeFileSync(path.join(dir,stem+'-play.json'),JSON.stringify({...out,replay},null,2)+'\n');
    await key('Escape');
    if(process.argv.includes('--video')){
      await key('Tab');await page.click('.tabs [data-page=reel]');
      await page.selectOption('#edit','rider');
      await page.selectOption('#pixels','720');await page.selectOption('#fps','24');
      const download=page.waitForEvent('download',{timeout:1200000});
      await page.click('#encode');
      await (await download).saveAs(path.join(dir,steer?'stone-steered.webm':'stone-crossing.webm'));
      const after=await page.evaluate(()=>rideInspect.state());
      assert(!after.screening&&after.s===out.s&&after.speed===out.path.speed);
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({...out,replay},null,2));
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
