const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs'),assert=require('node:assert/strict');
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:process.env.USE_GL?
    ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const p=await browser.newPage({viewport:{width:812,height:480}});
    p.setDefaultTimeout(120000);
    p.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
    const url=pathToFileURL('风过雪岭.html').href;
    await p.goto(url+'?inspect&capture');await p.waitForFunction(()=>window.rideInspect);
    const key=k=>p.keyboard.press(k),click=id=>p.locator(id).click();
    const state=()=>p.evaluate(()=>rideInspect.state());
    const step=(dt,draw=false)=>p.evaluate(([dt,d])=>{rideInspect.advance(dt,d);return rideInspect.state();},[dt,draw]);
    const go=(s,h=9)=>p.evaluate(([s,h])=>rideInspect.jump(s,h),[s,h]);
    await key('c');await key('s');
    await go(2130,10.7);
    await step(5,true);
    assert.equal((await state()).speed,0);
    assert.ok(await p.evaluate(()=>rideInspect.motion().mood.drinking));
    await go(1100);await step(5,true);
    assert.equal(await p.evaluate(()=>rideInspect.motion().mood.drinking),false);
    await key('w');await key('w');await key('w');await key('w');
    await step(2);await p.keyboard.down('a');await step(1.2);await p.keyboard.up('a');await step(1.65,true);
    const off=await state();assert.ok(!off.path.auto&&Math.abs(off.lane)>3.6);
    await key('r');assert.equal((await state()).path.auto,true);
    assert.ok((await state()).recorded>=off.recorded);
    assert.equal((await step(.1)).lane,0);
    console.log('Drinking, resting, sprint and free riding passed.');
    for(let i=1;i<=9;i++){await key('v');assert.equal((await step(.18,true)).lensId,i%9);}
    assert.equal(await p.locator('#waypoints button').count(),13);
    for(let i=0;i<13;i++){
      await key('Tab');await click('#waypoints button:nth-child('+(i+1)+')');
      assert.equal((await step(.15)).chapter,i);
    }
    await go(8398,21);await step(3,true);
    const after=await state();
    assert.ok(after.path.leg==='pines'&&after.gait===2&&after.speed>6);
    await go(14790,7.3);await step(3,true);
    const merged=await state();
    assert.ok(merged.path.lap===1&&merged.s>5320&&merged.s<5350&&merged.meters>14800);
    await key('Tab');
    assert.match(await p.innerText('#mileage'),/第 2 圈/);
    assert.match(await p.innerText('#nextStop'),/云海山脊/);
    await key('Escape');
    await key('Tab');await click('.tabs [data-page=options]');
    await p.selectOption('#climate','snow');await p.selectOption('#tier','0');await click('#apply');
    const settings=await step(.05,true);assert.equal(settings.quality,0);assert.equal(settings.weather,'snow');
    await key('p');assert.ok((await state()).photo);
    await click('#hidePanel');await click('#showPanel');
    const download=p.waitForEvent('download');
    await click('#shutter');assert.ok(fs.statSync(await (await download).path()).size>1024);
    await key('Escape');assert.equal((await state()).photo,false);
    await key('Tab');await click('.tabs [data-page=album]');await p.waitForSelector('#album img');
    await key('Escape');console.log('Thirteen chapters, nine cameras, camp passage, gate merge, settings and photo album passed.');
    await go(1130);await key('w');const before=await step(1.06,true);
    await key('Tab');await click('.tabs [data-page=reel]');await click('#review');
    assert.ok((await state()).screening);await step(.2);await key('Escape');
    assert.equal((await state()).s,before.s);
    await key('Tab');await click('.tabs [data-page=reel]');
    const video=p.waitForEvent('download',{timeout:120000});await click('#encode');
    const file=await video;assert.ok(fs.statSync(await file.path()).size>1024);
    if(process.env.SAVE_MOVIE)await file.saveAs(process.env.SAVE_MOVIE);
    assert.equal((await state()).screening,false);assert.equal((await state()).s,before.s);
    console.log('Video export and playback restore passed.');
    await key('Tab');await click('#home');await click('#playTour');
    const visits=new Set(),landscapes=new Set();
    for(let i=0;i<12;i++){
      const view=await step(i?5:.5,true);
      assert.ok(view.film&&view.tour);assert.equal(view.shot,i);visits.add(Math.floor(view.s));landscapes.add(view.chapter);
    }
    assert.deepEqual([...landscapes],[0,1,2,3,4,5,6,7,8]);assert.equal(visits.size,12);assert.equal((await step(4.6)).film,false);
    console.log('All 12 tour shots and the 60 s handoff passed.');
    await p.goto(url);await p.waitForSelector('#rideNew');await click('#rideNew');
    await key('Tab');await click('#waypoints button:nth-child(6)');
    await key('Tab');await click('#home');await click('#playFilm');
    const saved=await p.evaluate(()=>JSON.parse(localStorage['snowline.checkpoint']));
    assert.ok(saved.s>=5320);
    await p.reload();await click('#continue');assert.ok((await p.innerText('#location')).includes('雪岭'));
    assert.deepEqual(errors,[]);console.log('Standalone start, prologue and save/resume passed.');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(String(e).slice(0,900),e.stack?.split('\n').filter(s=>s.includes('test-journey')).join('\n'));process.exitCode=1;});
