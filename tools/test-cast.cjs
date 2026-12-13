const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:[]});
  try{
    const page=await browser.newPage({viewport:{width:960,height:540}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350));});
    await page.goto(pathToFileURL('风过雪岭.html').href+'?inspect&capture');
    await page.waitForFunction(()=>window.rideInspect);
    const step=dt=>page.evaluate(dt=>{
      if(dt)rideInspect.advance(dt,false);
      return {...rideInspect.state(),...rideInspect.motion()};
    },dt);
    const key=code=>page.keyboard.press(code);
    const pairs=new Set();
    await key('b');
    assert(await page.locator('#wardrobe').isVisible());
    for(const label of ['马尾特写','全身视角','鬃毛特写']){
      await key('j');
      assert((await page.locator('#focus').innerText()).includes(label));
    }
    for(let i=0;i<3;i++){
      for(let j=0;j<3;j++){
        const before=await step(.21);
        pairs.add(before.horse+'/'+before.rider);
        await key('2');
        const after=await step(0);
        assert.equal(before.horse,after.horse);
        assert.notEqual(before.rider,after.rider);
        assert.equal(before.pose.phase,after.pose.phase);
        assert.equal(before.meters,after.meters);
      }
      const before=await step(0);
      await key('1');
      const after=await step(0);
      assert.equal(before.rider,after.rider);
      assert.notEqual(before.horse,after.horse);
    }
    assert.equal(pairs.size,9);
    await page.locator('[data-pick="moon"]').click();
    assert.equal((await step(0)).rider,'moon');
    await key('f');assert((await step(.84)).mood.salute>.9);
    await step(1.2);await key('g');assert((await step(.94)).mood.pat>.9);
    await key('Escape');await key('c');
    const metrics=await page.evaluate(()=>{
      let last=null,contacts=0,drift=0,turn=0;
      let stretch=0,penetration=0,slow=0,fast=0;
      const trace=[];
      for(let i=0;i<1441;i++){
        rideInspect.advance(1/24,false);
        const {feet,mood,tailLocks,arms}=rideInspect.motion();
        const {tail,mane}=rideInspect.hair();
        if(tail.paths.length!==10||mane.paths.length!==36)throw new Error('Guide count');
        for(const group of [tail,mane]){
          stretch=Math.max(stretch,group.stretch);
          penetration=Math.max(penetration,group.penetration);
          if(!Number.isFinite(group.maxSpeed))throw new Error('Invalid particle at '+i);
        }
        const tip=tail.paths[0].at(-1);
        if(i>=24&&i<216)slow+=tip[2]/192;
        if(i>=600&&i<792)fast+=tip[2]/192;
        trace.push(tip[0]);
        if(![...tailLocks,...arms.map(a=>a.wrist),...feet.flatMap(f=>f.joints)].flat().every(Number.isFinite))
          throw new Error('Non-finite pose at '+i);
        turn=Math.max(turn,Math.abs(mood.glance));
        if(last)feet.forEach((f,j)=>{
          if(f.down&&!last[j].down)contacts++;
          if(f.down&&last[j].down)
            drift=Math.max(drift,Math.hypot(...f.sole.map((v,k)=>v-last[j].sole[k])));
        });
        last=feet;
      }
      return {contacts,drift,turn,stretch,penetration,slow,fast,swing:Math.max(...trace)-Math.min(...trace),end:rideInspect.state().film};
    });
    console.log(pairs,metrics);
    assert(metrics.stretch<.01&&metrics.penetration<.001);
    assert(metrics.fast>metrics.slow+.25);
    assert(metrics.swing>.2&&metrics.swing<2.5);
    assert.equal(metrics.drift,0);assert(metrics.contacts>200);assert(metrics.turn>.7);
    assert.equal(metrics.end,false);assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
