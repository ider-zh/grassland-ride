// Interactive acceptance on the same standalone document that players receive.
require('tsx/cjs');
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {branchLane,routeX,terrain}=require('../src/route.ts');
const {crest,bells}=require('../src/ridgeline.ts');

async function run(){
  const out=process.env.RIDGE_PROOFS;
  if(out)fs.mkdirSync(out,{recursive:true});
  const url=process.env.RIDE_URL||pathToFileURL('风过雪岭.html').href;
  const gpu=process.env.RENDERER==='webgpu';
  const link=(query='')=>{
    const dest=new URL(url);
    dest.search=query;
    if(gpu)dest.searchParams.set('renderer','webgpu');
    return dest.href;
  };
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:gpu?
    ['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
    process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:
    ['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:gpu?{width:832,height:468}:{width:1280,height:720}});
    const errors=[];
    page.setDefaultTimeout(90000);
    page.on('pageerror',e=>errors.push(e.message.slice(0,250)));
    page.on('console',m=>{if(m.type()==='error'||/validation error|初始化失败/i.test(m.text()))errors.push(m.text().slice(0,250))});
    const click=id=>page.locator(id).click(),key=k=>page.keyboard.press(k);
    const proof=name=>out&&page.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:95});
    const state=()=>page.evaluate(()=>rideInspect.state());
    const tick=(seconds,draw=false)=>page.evaluate(([seconds,draw])=>{
      rideInspect.advance(seconds,draw);
      return {...rideInspect.state(),pose:rideInspect.snapshot()};
    },[seconds,draw]);
    await page.goto(link('inspect&capture'));
    await page.waitForFunction(()=>window.rideInspect);
    if(gpu)assert.equal((await state()).backend,'WebGPU');
    console.log('Ridge renderer', (await state()).backend);
    await key('Tab');await click('#home');
    await proof('opening');await click('#rideRidge');
    const first=await state();
    assert.equal(first.s,crest.at);assert.equal(first.chapter,6);assert.equal(first.gait,2);
    assert.equal(first.path.chimes,false);
    assert.match(await page.innerText('#location'),/07.*云海山脊/);
    assert.ok(await page.isVisible('#ridgeFork'));
    await proof('crest');
    await key('q');assert.ok((await state()).path.chimes);
    await click('#ridgeFork');assert.equal((await state()).path.chimes,false);
    await key('q');await key('w');
    assert.equal(await page.innerText('#guide'),'风铃小径');
    await tick(5,true);await proof('bifurcation');
    let frames=0,passed=false,highest=-Infinity,minClearance=Infinity;
    for(let i=0;i<65;i++){
      const a=await tick(1,i%5===1);
      const {x,chimes,auto,blocked}=a.path;
      assert.ok(auto&&!blocked);
      assert.ok(Math.abs(x-routeX(a.s)-branchLane(a.s))<1e-7);
      const [cx,cy,cz]=a.pose.camera;
      minClearance=Math.min(minClearance,cy-terrain(cx,a.s-cz));
      highest=Math.max(highest,terrain(x,a.s));
      if(a.s>=5935)assert.ok(!await page.isVisible('#ridgeFork'));
      if(!passed&&Math.abs(a.s-bells.station)<6){
        assert.ok(chimes);assert.match(await page.innerText('#sign'),/风铃石堆/);
        passed=true;await tick(.05,true);await proof('chimes');
        await key('p');assert.equal((await state()).photo,true);await key('Escape');
      }
      frames++;
      if(a.chapter===7){assert.equal(chimes,false);assert.equal(a.lane,0);break}
    }
    assert.equal((await state()).chapter,7);
    assert.ok(passed&&minClearance>.15&&highest>51,JSON.stringify({passed,minClearance,highest}));
    console.log('Guided ride from crest to lake',JSON.stringify({frames,highest,minClearance}));
    await key('Tab');await proof('map');
    await click('#detours summary');await click('#sites button:nth-child(7)');
    const at=await tick(.8,true);
    assert.ok(at.path.chimes&&at.path.auto&&at.gait===-1);await proof('overlook');
    await key('w');await page.keyboard.down('a');
    const free=await tick(.35);
    await page.keyboard.up('a');
    assert.ok(!free.path.chimes&&!free.path.auto);
    await key('r');assert.equal((await state()).lane,0);
    await key('Tab');await click('#waypoints button:nth-child(7)');
    const main=await tick(28,true);
    assert.ok(main.s>6020&&main.s<6100&&main.lane===0&&main.chapter===6);
    await key('q');assert.equal((await state()).path.chimes,false);
    await proof('summit');
    console.log('Map, site, photo, steering, return to the main ridge and late Q passed.');
    await key('Tab');await click('#home');await click('#ridgeFilm');
    const shot=await tick(26,true);
    assert.ok(shot.ridgeFilm&&shot.path.chimes&&shot.shot===5);
    assert.ok(Math.abs(shot.s-bells.station)<1);await proof('follow');
    await key('c');
    const control=await state();
    assert.equal(control.film,false);assert.deepEqual(control.path,shot.path);
    const ride=await tick(.5);
    assert.ok(ride.s>control.s&&ride.path.chimes);
    console.log('Taking control at the bells kept the path, gait and speed.');
    await page.goto(link('scene=ridge-film&capture&inspect'));
    await page.waitForFunction(()=>window.rideInspect);
    if(gpu)assert.equal((await state()).backend,'WebGPU');
    const midpoint=await tick(29);
    assert.ok(midpoint.ridgeFilm&&midpoint.shot===6);
    const arrived=await tick(31,true);
    assert.ok(!arrived.film&&arrived.chapter===7&&arrived.s>6330&&!arrived.path.chimes);
    assert.ok(Math.abs(arrived.recorded-60)<1e-5);
    await key('Tab');await click('.tabs [data-page=reel]');
    await page.selectOption('#durationPick','60');
    await page.selectOption('#edit','rider');
    const file=await page.evaluate(()=>rideInspect.recording(60));
    await page.setInputFiles('#rideFile',{name:'ridge.json',mimeType:'application/json',buffer:Buffer.from(file)});
    await page.waitForFunction(()=>document.querySelector('#duration').textContent.includes('文件'));
    await click('#review');
    const replay=await tick(29);
    assert.ok(replay.screening);
    for(const field of ['s','speed','hour','gait'])assert.equal(replay[field],midpoint[field]);
    assert.deepEqual(replay.pose.camera,midpoint.pose.camera);
    await key('Escape');
    assert.deepEqual((await state()).path,arrived.path);
    console.log('60-second continuous camera, lake handoff, track import, playback and restoration passed.');
    await page.goto(link());
    await click('#rideRidge');await key('q');
    await key('Tab');await click('#home');
    const saved=await page.evaluate(()=>JSON.parse(localStorage['snowline.checkpoint']));
    assert.ok(saved.chimes&&saved.auto);
    await page.reload();await click('#continue');
    assert.match(await page.innerText('#guide'),/风铃小径/);
    console.log('Ridge branch choice survived save, reload and resume.');
    await key('Tab');await click('#home');
    const checkpoint=await page.evaluate(()=>localStorage.getItem('snowline.checkpoint'));
    for(const route of ['ridge','chimes']){
      await page.goto(link('scene='+route));
      await page.waitForSelector('#ridgeFork',{timeout:40000});
      assert.match(await page.innerText('#location'),/07.*云海山脊/);
      assert.equal(await page.innerText('#guide'),route==='chimes'?'风铃小径':'自动循路');
      await key('Tab');await click('#home');
      assert.equal(await page.evaluate(()=>localStorage.getItem('snowline.checkpoint')),checkpoint);
    }
    await page.goto(link('scene=ridge-film'));
    // The shell already has the film class while the GLBs are loading.
    // Wait for the first actual shot, after keyboard handlers are bound.
    await page.waitForFunction(()=>document.getElementById('msgCard')?.hidden&&
      document.getElementById('chapter')?.textContent==='风上雪岭');
    await key('c');await page.waitForSelector('body:not(.film)');
    await key('Tab');await click('#home');
    assert.equal(await page.evaluate(()=>localStorage.getItem('snowline.checkpoint')),checkpoint);
    assert.deepEqual(errors,[]);console.log('All three direct links preserve the previous checkpoint.');
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message,e.stack?.split('\n').filter(s=>s.includes('ridge.browser')).join('\n'));process.exitCode=1;});
