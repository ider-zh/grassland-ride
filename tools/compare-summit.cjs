// node tools/compare-summit.cjs original.html output [current.html]
// By default generate paired fixed-camera stills for the former transition.
// TIMING=1 benchmarks an unedited ride with a full readback after each frame.
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path')
const files=[process.argv[2],process.argv[4]??'风过雪岭.html'],dir=process.argv[3]
const timing=!!process.env.TIMING,gpu=process.env.RENDERER==='webgpu'
const width=timing?800:1440,height=width*9/16,tier=timing?1:2
const stations=timing?[5480,6110,6200,6260,6320,6440,8375]:[6200,6260,6320]
const report={width,height,tier,stations,backend:gpu?'WebGPU':'WebGL 2',readback:timing?'canvas JPEG':null,
  players:[],errors:[],complete:false}
const output=name=>path.join(dir,name)
const hash=filename=>createHash('sha256').update(fs.readFileSync(filename)).digest('hex')
const persist=()=>fs.writeFileSync(output((timing?'timing-':'pair-')+(gpu?'gpu':'gl')+'.json'),JSON.stringify(report,null,2)+'\n')
const args=gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
  process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader']
async function ride(filename,id){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args})
  try{
    report.browser=browser.version()
    const p=await browser.newPage({viewport:{width,height}})
    p.setDefaultTimeout(180000)
    const player={sha256:hash(filename),id,points:[]}
    report.players.push(player)
    if(timing)await p.addInitScript(require('./graphics-meter.cjs'))
    p.on('pageerror',e=>report.errors.push(e.message.slice(0,300)))
    p.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))report.errors.push(m.text().slice(0,300))})
    const cdp=await p.context().newCDPSession(p)
    await p.goto(pathToFileURL(filename).href+'?inspect&capture&scene=ridge&renderer='+(gpu?'webgpu':'webgl2'))
    await p.waitForFunction(()=>window.rideInspect)
    const backend=await p.evaluate(async tier=>{
      for(const [key,val] of [['tier',String(tier)],['cycle','fixed']]){
        const f=document.getElementById(key);f.value=val;f.dispatchEvent(new Event('change'))
      }
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
      return rideInspect.state().backend
    },tier)
    assert.equal(report.backend,backend)
    for(const mark of stations){
      const {image,...result}=await p.evaluate(({mark,timing})=>{
        const game=rideInspect,canvas=document.querySelector('#view')
        game.jump(mark-.1,17.95)
        const times=[]
        if(timing){
          for(let i=-3;i<7;i++){
            const start=performance.now()
            game.advance(1/60,true)
            if(canvas.toDataURL('image/jpeg',.55).length<7000)throw Error('blank image')
            if(i>=0)times.push(performance.now()-start)
          }
        }else{
          const {head}=game.snapshot()
          game.portrait(-.23-head,7.7,1.96,1.7,0,54,true)
        }
        const {camera,x,s,hour,fov}=game.snapshot()
        const {geometries,textures}=game.state()
        return {image:timing?null:canvas.toDataURL('image/jpeg',.985).split(',')[1],
          mark,camera,x,s,hour,fov,geometries,textures,times,api:window.readAllocationTotals?.()}
      },{mark,timing})
      if(timing){
        await cdp.send('HeapProfiler.collectGarbage')
        const sample=await cdp.send('Runtime.getHeapUsage')
        result.jsMiB=sample.usedSize/1048576
        result.arraysMiB=sample.backingStorageSize/1048576
        result.medianMs=[...result.times].sort((a,b)=>a-b)[3]
        assert.ok(result.api.total>1e6&&!result.api.unsupported)
      }else{
        fs.writeFileSync(output(id+'-'+mark+'.jpg'),Buffer.from(image,'base64'))
        assert.equal(result.fov,54)
      }
      player.points.push(result)
      console.log(id,mark,result.hour,result.s.toFixed(3),result.medianMs??result.camera)
      persist()
      assert.deepEqual(report.errors,[])
    }
  }finally{await browser.close()}
}
async function plate(){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu']})
  try{
    const p=await browser.newPage()
    const frames=stations.flatMap(a=>report.players.map(({id})=>'data:image/jpeg;base64,'+fs.readFileSync(output(id+'-'+a+'.jpg')).toString('base64')))
    const jpeg=await p.evaluate(async({frames,stations})=>{
      const plate=document.createElement('canvas')
      plate.width=1800;plate.height=1662
      const c=plate.getContext('2d',{alpha:false})
      c.fillStyle='#112329';c.fillRect(0,0,1800,1662)
      c.imageSmoothingQuality='high'
      function text(t,x,y,n,color='#faf4e3',family='Noto Sans CJK SC',weight=500){
        c.fillStyle=color;c.font=weight+' '+n+'px "'+family+'",sans-serif';c.fillText(t,x,y)
      }
      text('风过雪岭　·　山脊出口',42,65,41,'#fff4d9','Noto Serif CJK SC',600)
      text('相同方位　／　17 时 57 分　／　54°　／　WebGL 2',1093,60,24,'#d8dfd0')
      text('更新前',44,122,26,'#b6cbc7')
      text('更新后　·　双角峰与镜湖',917,122,26,'#f5cc85')
      for(const [j,data] of frames.entries()){
        const img=new Image();img.src=data;await img.decode()
        const x=j%2?913:40,y=144+Math.floor(j/2)*504
        c.drawImage(img,x,y,848,477)
        if(!(j%2)){
          c.fillStyle='rgba(11,31,37,.85)';c.fillRect(x,y+420,148,57)
          text((stations[j/2]/1000).toFixed(2)+' km',x+21,y+459,27)
        }
      }
      return plate.toDataURL('image/jpeg',.945).split(',')[1]
    },{frames,stations})
    fs.writeFileSync(output('descent.jpg'),Buffer.from(jpeg,'base64'))
    report.posterSHA256=hash(output('descent.jpg'))
  }finally{await browser.close()}
}
async function run(){
  fs.mkdirSync(dir,{recursive:true})
  await ride(files[0],'before')
  await ride(files[1],'after')
  for(const [i,a] of report.players[0].points.entries()){
    const b=report.players[1].points[i]
    assert.ok(Math.hypot(a.s-b.s,a.x-b.x)<.03&&Math.abs(a.hour-b.hour)<.001)
    if(!timing)assert.ok(Math.hypot(...a.camera.map((x,j)=>x-b.camera[j]))<.03)
  }
  if(!timing)await plate()
  report.complete=true;persist()
}
run().catch(err=>{console.error(err);process.exitCode=1})
