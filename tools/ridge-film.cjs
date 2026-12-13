// Record a single playable ride. The camera cuts but the horse, weather,
// chimes and wildlife share one fixed-step simulation through all 12 shots.
require('tsx/cjs');
const {chromium}=require('playwright-core');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {terrain}=require('../src/route.ts');
const folder=process.argv[2]||'frames',proof=process.argv.includes('--proof');
const fps=24,width=Number(process.env.WIDTH||(proof?704:1920)),height=Math.round(width*9/16);
const seconds=60,frames=seconds*fps;
const {ridgeShots}=require('../src/ridge-tour.ts');
const {shotAt}=require('../src/director.ts');
const {Journey}=require('../src/recording.ts');
async function run(){
  const errors=[],records=[];
  assert.ok(width>0&&height>0&&width*9===height*16);
  fs.mkdirSync(folder,{recursive:true});
  const source=path.join(folder,'recorded.sha256');
  const digest=createHash('sha256').update(fs.readFileSync('风过雪岭.html')).digest('hex');
  if(process.env.ONLY&&fs.existsSync(source)){
    assert.equal(fs.readFileSync(source,'utf8').split(/\s+/)[0],digest,'Player changed between shots');
  }
  fs.writeFileSync(source,digest+'  风过雪岭.html\n');
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:process.env.USE_GL?
    ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width,height}});
    page.on('pageerror',e=>errors.push(e.message.slice(0,320)));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,320))});
    page.setDefaultTimeout(120000);
    const key=k=>page.keyboard.press(k);
    await page.goto(pathToFileURL('风过雪岭.html').href+'?inspect&capture&renderer=webgl2');
    await page.waitForFunction(()=>window.rideInspect);
    await page.evaluate(tier=>{
      const select=document.querySelector('#tier');
      select.value=tier;select.dispatchEvent(new Event('change'));
    },String(process.env.TIER??2));
    await key('Tab');await page.click('#home');await page.click('#ridgeFilm');await key('h');
    const initial=await page.evaluate(()=>[view.width,view.height,rideInspect.state().quality,rideInspect.state().backend]);
    console.log('Canvas',initial);
    assert.deepEqual(initial.slice(0,3),[width,height,Number(process.env.TIER??2)]);
    let minGap=Infinity;
    const only=(process.env.ONLY||'').split(',').filter(Boolean).map(Number);
    for(let i=0;i<frames;i++){
      const shot=shotAt(Math.floor(i*2.5)/60,ridgeShots);
      const draw=(!proof||i%24===0||i===frames-1)&&(!only.length||only.includes(shot));
      const name=path.join(folder,i+'.jpg');
      const data=await page.evaluate(({i,draw})=>{
        rideInspect.advance(i?(i%2?2:3)/60:0,draw);
        const {path,s,speed,hour,gait,paused,t,chapter,meters,shot,ridgeFilm}=rideInspect.state();
        if(!ridgeFilm)throw Error("Unexpected takeover");
        const spatial=rideInspect.spatial();
        const feet=rideInspect.motion().feet.map(f=>f.down);
        return {jpg:draw?view.toDataURL('image/jpeg',.975).split(',')[1]:'',
          state:{s,path,speed,gait,hour,paused,chapter,meters,t,feet,shot,...spatial}};
      },{i,draw});
      assert.equal(data.state.shot,shot);
      const {state,jpg}=data;
      assert.ok(state.path.auto&&!state.path.blocked&&!state.paused);
      assert.ok(Math.abs(state.t-i/fps)<.009);
      if(i)assert.ok(state.s>records.at(-1).s&&state.s-records.at(-1).s<.54);
      const {x,y,z}=state.listener.position;
      minGap=Math.min(minGap,y-terrain(x,-z));
      if(draw){
        const image=Buffer.from(jpg,'base64');
        assert.ok(image.length>7000);
        fs.writeFileSync(name,image);
      }
      records.push(state);
      if(i%48===0)console.log(i,shot,state.s.toFixed(2),state.meters.toFixed(1),new Date().toISOString());
      assert.deepEqual(errors,[]);
    }
    assert.equal(records[0].s,5880);
    assert.ok(records.at(-1).s>=6330);
    assert.ok(records.find(f=>Math.abs(f.s-6080)<.2&&f.path.chimes));
    assert.ok(minGap>=.55);
    const {recording,film}=await page.evaluate(()=>{
      rideInspect.advance(3/60,false);
      return {recording:rideInspect.recording(60),film:rideInspect.state().film};
    });
    assert.equal(film,false);
    const journey=new Journey();journey.load(recording);
    assert.ok(Math.abs(journey.duration-60)<1e-5&&journey.frames.length===3601);
    fs.writeFileSync(path.join(folder,'track.json'),recording);
    fs.writeFileSync(path.join(folder,'ride.json'),JSON.stringify(records));
    console.log('Complete',JSON.stringify({frames,seconds,minGap,last:records.at(-1).s}));
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message,e.stack?.split('\n').filter(v=>v.includes('ridge-film')).join('\n'));process.exitCode=1});
