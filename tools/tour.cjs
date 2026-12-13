require('tsx/cjs');
// Reproducible, shot-by-shot 60 second tour. --proof only renders one still per shot.
const {chromium}=require('playwright-core'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const proof=process.argv.includes('--proof'),folder=process.argv[2]||'frames';
async function run(){
  const {stops}=require('../src/panorama.ts');
  fs.mkdirSync(folder,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:[]});
  try{
    const page=await browser.newPage({viewport:{width:proof?768:1280,height:proof?432:720}});
    page.on('pageerror',e=>console.error(e.message));
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,500));});
    await page.goto(pathToFileURL('风过雪岭.html').href+'?inspect&capture');
    await page.waitForFunction(()=>window.rideInspect,null,{timeout:120000});
    const frames=[];
    let cast=0;
    await page.keyboard.press('c');
    for(const [i,[s,h,gait,index,a,b]] of stops.entries()){
      if(index!==cast){for(const key of ['1','2'])await page.keyboard.press(key);cast=index;}
      const old=await page.evaluate(()=>rideInspect.state().gait);
      for(let j=0;j<Math.abs(gait-old);j++)await page.keyboard.press(gait>old?'w':'s');
      await page.evaluate(([s,h,gait])=>{
        rideInspect.jump(s,h);rideInspect.advance(gait<0?.99:1.7,false);
      },[s,h,gait]);
      if(i===0)await page.keyboard.press('g');
      if(i===1)await page.keyboard.press('f');
      for(let k=0;k<120;k++){
        if(proof&&k!==56)continue;
        const u=k/120,lens=a.map((v,q)=>v+(b[q]-v)*u);
        const {jpg,state}=await page.evaluate(({k,lens,proof})=>{
          if(k)rideInspect.advance((proof?k*2.5:k%2?2:3)/60,false);
          rideInspect.portrait(...lens,!k||proof);
          const state=rideInspect.state();
          return {jpg:view.toDataURL('image/jpeg',.965).split(',')[1],state:{...state,feet:rideInspect.motion().feet.map(f=>f.down)}};
        },{k,lens,proof});
        frames.push({...state,t:frames.length/24,shot:i});
        fs.writeFileSync(folder+'/'+(proof?i:i*120+k)+'.jpg',Buffer.from(jpg,'base64'));
        if(k%48===0||proof)console.log(i,k,state.s.toFixed(1),new Date().toISOString());
      }
    }
    fs.writeFileSync(folder+'/ride.json',JSON.stringify(frames));
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
