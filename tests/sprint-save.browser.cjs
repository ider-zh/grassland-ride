// Use the normal player clock and menu. No capture or inspection flags and
// no game-private hooks. The test browser has its own temporary profile.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');

async function run(){
  const gpu=process.env.RENDERER==='webgpu';
  const args=gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
    process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.CHROME,args});
  try{
    const url=new URL(process.env.RIDE_URL||pathToFileURL('风过雪岭.html').href);
    url.search=gpu?'?renderer=webgpu':'?renderer=webgl2';
    const page=await browser.newPage({viewport:{width:900,height:540},reducedMotion:'reduce'}),errors=[];
    page.setDefaultTimeout(60000);
    page.on('pageerror',err=>errors.push(err.message.slice(0,250)));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,250))});
    const press=key=>page.keyboard.press(key);
    const cp=()=>page.evaluate(()=>JSON.parse(localStorage['snowline.checkpoint']));
    const legacy={s:996,t:320.45,hour:9.5,meters:995,auto:true,speed:10.5,gait:3};
    await page.addInitScript(point=>{
      if(!localStorage['snowline.checkpoint'])localStorage['snowline.checkpoint']=JSON.stringify(point);
    },legacy);
    await page.goto(url.href);
    await page.click('#continue');
    assert.equal(await page.innerText('#gait'),'快跑');
    assert.equal(await page.locator('#feathers i').count(),3);
    await press('Tab');
    await page.click('.tabs [data-page=options]');
    assert.equal(await page.inputValue('#blur'),'0');
    assert.equal(await page.isChecked('#sprintFov'),false);
    await page.check('#sprintFov');
    await page.locator('#blur').fill('.65');
    await page.click('#apply');
    await press('Shift');
    await press('Tab');
    await page.click('#home');
    const active=await cp();
    assert(active.sprint.remaining>0&&active.sprint.reserve===2/3);
    assert(active.gait===3&&active.s>=legacy.s);
    console.log('Legacy checkpoint upgraded, active sprint saved, reduced motion respected');
    await page.reload();
    await page.click('#continue');
    assert.equal(await page.innerText('#gait'),'冲刺');
    assert.match(await page.getAttribute('#spur','aria-label'),/剩余 2 次/);
    await press('Tab');
    await page.click('.tabs [data-page=options]');
    assert.equal(await page.inputValue('#blur'),'0.65');
    assert.equal(await page.isChecked('#sprintFov'),true);
    await page.click('.tabs [data-page=map]');
    await page.click('#home');
    const resumed=await cp();
    assert(resumed.sprint.remaining<=active.sprint.remaining);
    assert.equal(resumed.sprint.reserve,active.sprint.reserve);
    console.log('Reload restored charge, remaining time and independent display preferences');
    url.searchParams.set('scene','sprint');
    await page.goto(url.href);
    await page.waitForSelector('#spur');
    await press('Shift');
    await page.waitForFunction(()=>parseInt(document.querySelector('#velocity').textContent)>50);
    await page.waitForFunction(()=>document.querySelector('#spurLabel').textContent==='续冲');
    await press('Shift');
    await page.waitForFunction(()=>document.querySelector('#spur').getAttribute('aria-label').includes('剩余 1 次'));
    await page.waitForFunction(()=>parseInt(document.querySelector('#distance').textContent)>68);
    await press('Tab');
    await page.click('#home');
    assert.deepEqual(await cp(),resumed);
    console.log('Real-time quick trial exceeded autosave interval with two charges, normal checkpoint unchanged');
    url.searchParams.delete('scene');
    await page.goto(url.href);
    await page.click('#trySprint');
    assert.equal(await page.innerText('#lens'),'并肩');
    assert.equal(await page.innerText('#gait'),'快跑');
    await press('Shift');
    await page.waitForFunction(()=>parseInt(document.querySelector('#velocity').textContent)>50);
    await press('Tab');
    await page.click('#home');
    assert.deepEqual(await cp(),resumed);
    assert.deepEqual(errors,[]);
    console.log('Homepage side trial reached full gallop and left the checkpoint unchanged');
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
