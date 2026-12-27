const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const {mkdirSync}=require('node:fs')
const assert=require('node:assert/strict')
const path=require('node:path')
const gpu=process.env.RENDERER==='webgpu',out=process.env.PROOFS,only=process.env.OUTING
const touch=only==='touch'
const url=new URL(process.env.RIDE_URL||pathToFileURL('风过雪岭.html'))
url.search='inspect&capture&renderer='+(gpu?'webgpu':'webgl2')
async function run(){
  const args=['--enable-unsafe-swiftshader','--use-angle=swiftshader']
  if(gpu)args.push('--enable-unsafe-webgpu','--use-vulkan=swiftshader','--enable-features=Vulkan')
  const browser=await chromium.launch({executablePath:process.env.CHROME,args})
  try{
    if(out)mkdirSync(out,{recursive:true})
    const device=touch?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:960,height:540}}
    const page=await browser.newPage({...device,acceptDownloads:true})
    page.setDefaultTimeout(60000)
    if(url.protocol==='file:')await page.context().setOffline(true)
    const errors=[]
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,300))})
    page.on('console',msg=>{if(msg.type()==='error'||/validation error/i.test(msg.text()))errors.push(msg.text().slice(0,300))})
    const key=k=>page.keyboard.press(k),click=id=>page.locator('#'+id).click()
    const shot=async name=>out&&page.screenshot({path:path.join(out,name+'.png')})
    const tick=(seconds,draw=true)=>page.evaluate(([dt,draw])=>{
      rideInspect.advance(dt,draw)
      return rideInspect.state()
    },[seconds,draw])
    async function visit(id){
      await key('Tab')
      assert.equal(await page.locator('#'+id).count(),1,'Missing journal outing '+id)
      await click(id)
    }
    await page.goto(url.href)
    await page.waitForFunction(()=>window.rideInspect)
    assert.equal((await tick(.01,false)).backend,gpu?'WebGPU':'WebGL 2')
    async function birds(){
      await visit('watchBirds')
      const at=await tick(3.6)
      assert.ok(at.s>=188&&at.s<=202&&at.gait===-1)
      assert.match(await page.innerText('#encounter'),/觅食/)
      await shot('ford')
      await key('p')
      await click('trackBird')
      assert.match(await page.innerText('#subject'),/涟漪/)
      assert.ok(await page.evaluate(()=>document.getElementById('exitStudio').getBoundingClientRect().bottom<=
        document.getElementById('studio').getBoundingClientRect().bottom),'photo controls fit next to the preview')
      await shot('fishing')
      const [file]=await Promise.all([page.waitForEvent('download'),click('shutter')])
      assert.match(file.suggestedFilename(),/涟漪/)
      assert.ok((await file.failure())===null)
      await key('Escape')
      await key('Tab')
      await page.locator('[data-page="album"]').click()
      await page.waitForSelector('#album figcaption')
      assert.match(await page.innerText('#album'),/涟漪/)
      await key('Escape')
      await key('Shift')
      await tick(1.2)
      await key('p')
      await click('trackBird')
      assert.match(await page.innerText('#subject'),/惊飞/)
      await shot('flight')
      await key('Escape')
      await visit('watchBirds')
      await key('Tab');await page.locator('[data-page="options"]').click()
      await page.locator('#sunTime').fill('23')
      await click('apply')
      await tick(1,false)
      assert.match(await page.innerText('#encounter'),/夜栖/)
      assert.match(await page.innerText('#outingAct'),/时段/)
      await click('outingAct')
      await tick(5,false)
      assert.match(await page.innerText('#encounter'),/觅食/)
      await key('Tab');await page.locator('[data-page="options"]').click()
      await page.selectOption('#cycle','story');await click('apply')
      console.log('P0 · calm, feeding, captured postcard, flight and dawn passed')
    }
    async function ridge(){
      await visit('rideFlags')
      await key('a')
      const approach=await tick(1.2)
      assert.ok(approach.path.flags&&approach.path.offset< -1)
      await shot('gates')
      for(const [index,next] of ['d','a',null].entries()){
        let p
        for(let i=0;i<12;i++){
          p=await tick(.65,false)
          if(p.path.flags?.next===index+1)break
        }
        assert.equal(p.path.flags?.hits,index+1)
        if(next)await key(next)
      }
      await tick(.1)
      assert.match(await page.innerText('#encounter'),/三旗/)
      await shot('passed')
      await key('r')
      assert.ok(!(await tick(.1,false)).path.flags)
      await visit('rideBells')
      assert.match(await page.innerText('#outingAct'),/青绸/)
      await key('e')
      let view
      for(let i=0;i<26;i++){
        view=await tick(.7,false)
        if(view.gait===-1)break
      }
      assert.equal(view.gait,-1)
      view=await tick(2.5)
      assert.ok(Math.abs(view.s-6101)<2.5&&view.path.overlook)
      await shot('overlook')
      await key('w');await key('w');await key('w')
      let merged
      for(let i=0;i<32;i++){
        merged=await tick(1,false)
        if(merged.s>=6225)break
      }
      assert.ok(merged.s>=6225&&merged.path.auto&&!merged.path.overlook&&!merged.path.chimes)
      console.log('P0 · three gates, optional vista, halt and merge passed')
    }
    async function camp(){
      await visit('lambTrail')
      await key('e')
      await tick(.3)
      assert.match(await page.innerText('#encounter'),/铃声/)
      await shot('story')
      await key('l')
      await tick(6)
      assert.match(await page.innerText('#encounter'),/羊羔|牧犬/)
      await key('w')
      await tick(8)
      assert.match(await page.innerText('#encounter'),/慢步|羊羔/)
      await shot('shepherd')
      await key('w');await key('w')
      await tick(.95,false)
      assert.match(await page.innerText('#encounter'),/慢|受惊/)
      await key('s');await key('s')
      let arrived=false
      for(let i=0;i<22;i++){
        await tick(.55,false)
        if((await page.innerText('#encounter')).includes('归栏')){arrived=true;break}
      }
      assert.ok(arrived,'the lamb can recover after a brief trot')
      await tick(.25);await shot('safe')
      const visible=await page.evaluate(()=>{
        const {camera,target,x,s,fov,life}=rideInspect.snapshot()
        const {lamb}=life.herds
        const yaw=Math.atan2(target[0]-camera[0],camera[2]-target[2])
        const subject=Math.atan2(lamb.x-camera[0],camera[2]-(s-lamb.s))
        const saddle=Math.atan2(x-camera[0],camera[2])
        return Math.abs(yaw-subject)<fov*Math.PI/180*.69&&Math.abs(subject-saddle)>.18
      })
      assert.ok(visible,'the lamb and saddle should be visible side by side at the fold')
      await visit('lambTrail')
      assert.ok(!/归栏/.test(await page.innerText('#encounter')))
      await key('Shift')
      const pass=await tick(6,false)
      assert.ok(pass.path.auto&&pass.s>8410&&pass.speed>5)
      console.log('P1 · fireside tale, dog, escort, recovery and skip passed')
    }
    async function horses(){
      await visit('wildRide')
      await tick(.5)
      assert.match(await page.innerText('#outingAct'),/挥手/)
      await key('f')
      await tick(1,false)
      assert.match(await page.innerText('#encounter'),/保持奔跑/)
      await tick(6.5)
      assert.match(await page.innerText('#encounter'),/并肩/)
      await shot('horses')
      await key('Shift')
      await tick(1.5)
      assert.match(await page.innerText('#encounter'),/散开/)
      await shot('scatter')
      console.log('P1 · wild horse invitation, paired canter and separation passed')
    }
    async function seasons(){
      await visit('watchBirds')
      await tick(5,false)
      async function setWeather(season,weather='dynamic'){
        await key('Tab');await page.locator('[data-page="options"]').click()
        assert.equal(await page.locator('#season').count(),1,'season control')
        await page.selectOption('#season',season)
        await page.selectOption('#climate',weather)
        assert.ok((await page.innerText('#forecast')).length>4)
        if(season==='cycle'){
          assert.ok(await page.evaluate(()=>document.querySelector('#apply').getBoundingClientRect().bottom<=
            document.querySelector('#logbook article').getBoundingClientRect().bottom),'Apply fits in the settings pane')
          await shot('options')
        }
        await click('apply')
        await key('h')
        await page.waitForFunction(()=>getComputedStyle(document.getElementById('hud')).opacity==='0')
        const state=await tick(.02)
        assert.equal(state.season,season)
        return state
      }
      async function sample(name){
        const image=await page.screenshot(out?{path:path.join(out,name+'.png')}:{})
        return page.evaluate(async bytes=>{
          const image=new Image();image.src='data:image/png;base64,'+bytes
          await image.decode()
          const canvas=document.createElement('canvas')
          canvas.width=96;canvas.height=54
          const ctx=canvas.getContext('2d')
          ctx.drawImage(image,0,0,96,54)
          const px=ctx.getImageData(0,33,29,20).data
          const means=[0,0,0]
          for(let i=0;i<px.length;i+=4)for(let j=0;j<3;j++)means[j]+=px[i+j]*4/px.length
          return means.map(Math.round)
        },image.toString('base64'))
      }
      const colors=[]
      for(const name of ['spring','summer','autumn','winter']){
        await setWeather(name)
        colors.push(await sample(name))
      }
      console.log('Seasonal ground RGB',colors)
      const [spring,summer,autumn,winter]=colors
      assert.ok(autumn[0]>summer[0]+9&&winter[2]>spring[2]+25&&summer[1]>summer[0])
      const snow=await tick(68)
      assert.ok(snow.sky.snow>.6&&snow.sky.rain===0)
      await shot('snow')
      const rain=await setWeather('summer')
      assert.ok(rain.sky.rain>.6&&rain.sky.snow===0)
      await shot('rain')
      await key('p')
      const frozen=await tick(13,false)
      assert.equal(frozen.t,rain.t)
      assert.deepEqual(frozen.sky,rain.sky)
      await key('Escape')
      const clear=await tick(31)
      assert.ok(clear.sky.rainbow>.6&&clear.sky.rain<.05)
      await shot('clearing')
      const fixed=await setWeather('winter','sun')
      assert.equal(fixed.sky.snow,0)
      await setWeather('cycle')
      const next=await tick(22,false)
      assert.equal(next.seasonName,'夏 · 青岚')
      console.log('P2 · weather front, frozen photo, override and seasonal cycle passed')
    }
    async function mobile(){
      const tap=selector=>page.locator(selector).tap()
      async function verifyControls(){
        const buttons=await page.evaluate(()=>[...document.querySelectorAll('#tools button,#touch button,#spur,#ridgeChoices button,#hearth button')]
          .filter(el=>el.clientWidth).map(el=>{
            const {x,y,width,height}=el.getBoundingClientRect()
            return [el.id||el.textContent,x,y,x+width,y+height]
          }))
        for(const [index,[id,l,t,r,b]] of buttons.entries()){
          const {width,height}=page.viewportSize()
          assert.ok(l>=0&&t>=0&&r<=width&&b<=height,id+' must be on screen')
          for(const [other,x,y,right,bottom] of buttons.slice(index+1)){
            assert.ok(l>=right||r<=x||t>=bottom||b<=y,id+' overlaps '+other)
          }
        }
      }
      await tap('#mode')
      await tap('#tools [data-page=map]');await tap('#watchBirds')
      await tick(4);await verifyControls()
      await tap('#photo');await tap('#trackBird')
      assert.match(await page.innerText('#subject'),/涟漪/)
      await shot('portrait-photo')
      await tap('#exitStudio');await tap('#tools [data-page=map]');await tap('#rideFlags')
      await tap('[data-dir="-1"]')
      const p=await tick(1.4)
      assert.ok(p.path.flags&&p.path.offset< -1)
      await verifyControls();await shot('portrait-flags')
      await page.setViewportSize({width:844,height:390})
      await tap('#tools [data-page=map]');await tap('#lambTrail');await tap('#whistle')
      await tick(6,false);await tap('[data-speed="1"]');await tick(8.2)
      await verifyControls();await shot('landscape-escort')
      await tap('#tools [data-page=map]');await tap('#rideBells')
      await verifyControls();await tap('#outingAct')
      assert.ok((await tick(.5)).path.overlook)
      console.log('Touch · portrait, landscape, focus, lane switch, shepherd and spur passed')
    }
    if(only)assert.ok(['birds','ridge','camp','horses','seasons','touch'].includes(only),'Unknown OUTING')
    if(touch)await mobile()
    if(!only||only==='birds')await birds()
    if(!only||only==='ridge')await ridge()
    if(!only||only==='camp')await camp()
    if(!only||only==='horses')await horses()
    if(!only||only==='seasons')await seasons()
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
