// Run from the repository root with playwright-core installed.
const {chromium}=require('playwright-core');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

async function capture(){
  const output=process.argv[2]||'frames';
  const hair=process.argv.includes('--hair');
  const reel=hair||process.argv.includes('--cast');
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({
    executablePath:process.env.CHROME,
    args:process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:[]
  });
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    page.on('pageerror',console.error);
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,800));});
    await page.goto(pathToFileURL('风过雪岭.html').href+'?inspect&capture');
    await page.waitForFunction(()=>window.rideInspect,null,{timeout:120000});
    const states=[];
    const count=reel?576:1440;
    if(reel)await page.keyboard.press('c');
    for(let i=0;i<count;i++){
      if(reel){
        if(i===118)await page.keyboard.press('g');
        if(i===48)await page.keyboard.press('f');
        if(i===192||i===384){
          for(const key of ['1','2','w'])await page.keyboard.press(key);
        }
      }
      const {data,state,feet}=await page.evaluate(({i,reel,hair})=>{
        if(i)rideInspect.advance((i%2?2:3)/60,!reel);
        if(reel){
          const shot=Math.floor(i/96),u=(i%96)/96;
          const lens=hair?[
            [-1.87+.52*u,4.4,2.23,2.01,.93,23],
            [-.87-.47*u,4.65,1.39,1.14,-1.17,29],
            [-1.46+.26*u,4.58,1.28,1.19,-1.11,28],
            [-1.33-.56*u,4.32,2.15,2.03,.86,25],
            [-1.44+.36*u,4.85,1.72,1.37,-1.35,26],
            [-1.63+.45*u,5.9+u*.65,1.35+.41*u,1.5,.13,36]
          ][shot]:[
            [-2.34+.73*u,5.5,1.84,1.63,.36,41],
            [-1.55+.76*u,5.95,1.04+u,1.55,.64,38],
            [-.25-.63*u,5.8,2.17,1.62,.77,41],
            [-1.26-.66*u,5.93,1.48,1.52,.62,38],
            [1.18+.56*u,6.64,1.11,1.43,.75,36],
            [-1.36+.85*u,6.23+1.57*u,1.14+.71*u,1.52,.71,38]
          ][shot];
          rideInspect.portrait(...lens,i%96===0);
        }
        return {data:document.querySelector('canvas').toDataURL('image/jpeg',.95),
          state:rideInspect.state(),feet:rideInspect.motion().feet.map(f=>f.down)};
      },{i,reel,hair});
      states.push({...state,feet,t:i/24,shot:reel?Math.floor(i/96):state.shot});
      fs.writeFileSync(path.join(output,i+'.jpg'),Buffer.from(data.split(',')[1],'base64'));
      if(i%24===0)console.log(i/24,state.shot,Date.now());
    }
    fs.writeFileSync(path.join(output,'ride.json'),JSON.stringify(states));
  }finally{await browser.close();}
}
capture().catch(err=>{console.error(err);process.exitCode=1;});
