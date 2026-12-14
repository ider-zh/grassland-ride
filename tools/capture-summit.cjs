// node tools/capture-summit.cjs frames-summit [player.html]
// Set BOARDS=1 to sample four frames per shot in a separate directory.
// Simulation is still 60 Hz. Only the cuts and location credits are edited.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {createHash}=require('node:crypto')
const {chromium}=require('playwright-core')
const source=path.resolve(process.argv[3]??'风过雪岭.html')
const build=createHash('sha256').update(fs.readFileSync(source)).digest('hex')
const boards=!!process.env.BOARDS
const root=path.resolve(process.argv[2]??'frames-summit',boards?'boards':'.')
const file=name=>path.join(root,name)
const fps=30,width=boards?800:1280,height=width*9/16
const shots=[
  ['range','descent',6195,13.5,'风过雪岭','云海山脊　　6.20 km'],
  ['bay','bay',6412,6,'镜湖浅湾','回望双角峰'],
  ['fire','camp',8360,7,'星夜营地','循路穿过营火'],
  ['forest','camp',8735,4,'星松林','月光与流萤'],
  ['brook','bridge',11158,5.5,'冰川溪谷','从石桥上渡河'],
  ['rise','ascent',12439,5,'双角峰盘山道','翻过雪线'],
  ['crown','summit',12980,4,'双角峰','主路经过峰顶东侧'],
  ['shelf','lookout',13000,6,'西侧雪台','镜湖在脚下'],
  ['flock','meadow',13622,4,'归雁草甸','随雁群下山'],
  ['gate','merge',14774,5,'雪岭之门','汇入下一圈']
].map(([id,scene,at,seconds,title,note])=>({id,scene,at,frames:Math.round(fps*seconds),title,note,
  drag:({range:[0,-19],bay:[44,6]})[id]}))
const filename=i=>file('frame-'+String(i).padStart(4,'0')+'.jpg')
const sample=(shot,i)=>!boards||[0,Math.floor(shot.frames*.33),Math.floor(shot.frames*.66),shot.frames-1].includes(i)
async function capture(browser,shot,offset){
  const {id,scene,at,frames}=shot,errors=[],ticks=[]
  const page=await browser.newPage({viewport:{width,height}})
  page.setDefaultTimeout(180000)
  page.on('pageerror',e=>errors.push(e.message.slice(0,500)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  try{
    await page.goto(pathToFileURL(source).href+'?inspect&capture&renderer=webgl2&scene='+scene)
    await page.waitForFunction(()=>window.rideInspect)
    assert.equal(await page.evaluate(()=>rideInspect.state().backend),'WebGL 2')
    await page.evaluate(async boards=>{
      const field=document.querySelector('#tier')
      field.value=boards?'1':'2';field.dispatchEvent(new Event('change'))
      await document.fonts.load('32px "Noto Serif CJK SC"','风过雪岭')
      await document.fonts.ready
    },boards)
    if(shot.drag){
      const [dx,dy]=shot.drag
      await page.mouse.move(width/2,height/2);await page.mouse.down()
      await page.mouse.move(width/2+dx,height/2+dy);await page.mouse.up()
    }
    if(id!=='shelf')await page.keyboard.press('w')
    await page.evaluate(({shot,width,height,fps})=>{
      const game=rideInspect
      if(shot.id!=='shelf'){
        if(game.state().mark<shot.at-50)game.jump(shot.at-36,0)
        for(let n=0;game.state().mark<shot.at;n++){
          game.advance(1/60,false)
          if(n>900)throw Error('Cannot reach '+shot.id)
        }
      }
      game.advance(0,true)
      const image=document.querySelector('#view')
      if(image.width!==width||image.height!==height)throw Error('Unexpected render resolution '+image.width+'x'+image.height)
      const plate=document.createElement('canvas')
      plate.width=width;plate.height=height
      const c=plate.getContext('2d',{alpha:false})
      const clamp=u=>Math.max(0,Math.min(1,u))
      const shade=c.createRadialGradient(68,40,0,68,40,346)
      shade.addColorStop(0,'rgba(10,24,34,.71)');shade.addColorStop(1,'rgba(10,24,34,0)')
      function credit(local){
        c.drawImage(image,0,0)
        const t=local/fps
        c.save();c.scale(width/1280,width/1280)
        c.globalAlpha=clamp(t/.36)*clamp((Math.min(shot.frames/fps-.16,3.6)-t)/.55)
        c.fillStyle=shade;c.fillRect(0,0,420,400)
        c.shadowColor='#19222b';c.shadowBlur=5
        c.fillStyle='#efc780'
        c.beginPath();c.moveTo(46,49);c.lineTo(52,57);c.lineTo(46,65);c.lineTo(40,57);c.fill()
        c.fillRect(45,70,2,33)
        c.font='600 33px "Noto Serif CJK SC",serif';c.fillStyle='#fff7dd'
        c.fillText(shot.title,69,71)
        c.font='500 18px "Noto Sans CJK SC",sans-serif';c.fillStyle='#ffe5ab'
        c.fillText(shot.note,70,104)
        c.restore()
        return plate.toDataURL('image/jpeg',.975).split(',')[1]
      }
      let previous=game.motion().feet.map(f=>f.down)
      window.sampleSummit=([first,last])=>{
        if(last>first)game.advance((last-first)/fps,false)
        const ticks=[]
        for(let j=0;j<2;j++){
          const orbit=shot.id==='shelf'
          game.advance(1/60,j===1&&!orbit)
          if(orbit&&j===1){
            const u=last/(shot.frames-1)
            game.portrait(-.35-.48*u,9.18-.32*u,3.68+.34*u,1.77,0,48,last===0)
          }
          const {path,t,hour,speed,meters,mark}=game.state(),{feet,pose}=game.motion()
          const contacts=[]
          for(const [k,f] of feet.entries()){
            if(pose.impacts&&f.down&&!previous[k])contacts.push({impact:true,side:k%2?1:-1,fore:k<2,sole:{x:f.sole[0],y:f.sole[1],z:f.sole[2]}})
            previous[k]=f.down
          }
          ticks.push({t,hour,speed,meters,mark,x:path.x,s:path.s,yaw:path.yaw,lap:path.lap,leg:path.leg,
            auto:path.auto,blocked:path.blocked,contacts,...game.spatial()})
        }
        return {ticks,jpg:credit(last)}
      }
    },{shot,width,height,fps})
    let first=0
    for(let i=0;i<frames;i++){
      if(!sample(shot,i))continue
      const data=await page.evaluate(x=>sampleSummit(x),[first,i])
      first=i+1
      const picture=Buffer.from(data.jpg,'base64')
      assert.ok(picture.length>(boards?12000:35000),'empty frame '+(offset+i))
      fs.writeFileSync(filename(offset+i),picture)
      ticks.push(...data.ticks)
      const f=ticks.at(-1)
      if(i%30===0||i===frames-1)console.log(id,i+1,'/',frames,f.mark.toFixed(2),f.speed.toFixed(2),new Date().toISOString())
    }
    assert.deepEqual(errors,[])
    assert.ok(ticks.every(f=>!f.blocked&&(id==='shelf'?f.speed===0:f.auto&&f.speed>1)))
    if(id==='range')assert.ok(ticks[0].s<6200&&ticks.at(-1).s>=6320)
    if(id==='fire')assert.ok(ticks[0].s<8396&&ticks.at(-1).leg==='pines')
    if(id==='gate')assert.ok(ticks[0].lap===0&&ticks.at(-1).lap===1)
    if(!boards&&id==='gate')fs.writeFileSync(file('track.json'),await page.evaluate(()=>rideInspect.recording(7)))
    fs.writeFileSync(file(id+'.json'),JSON.stringify({build,shot,offset,errors,ticks}))
  }finally{await page.close()}
}
async function main(){
  fs.mkdirSync(root,{recursive:true})
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:process.env.USE_GL?
    ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  try{
    let offset=0
    for(const shot of shots){
      const meta=file(shot.id+'.json'),current=fs.existsSync(meta)?JSON.parse(fs.readFileSync(meta)):null
      const done=current&&current.build===build&&current.offset===offset&&JSON.stringify(current.shot)===JSON.stringify(shot)
        &&Array.from({length:shot.frames},(_,i)=>!sample(shot,i)||fs.existsSync(filename(offset+i))).every(Boolean)
      if(!done&&(!process.env.SHOTS||process.env.SHOTS.split(',').includes(shot.id)))await capture(browser,shot,offset)
      offset+=shot.frames
    }
    assert.equal(offset,60*fps)
  }finally{await browser.close()}
}
module.exports={build,root,file,filename,fps,width,height,shots}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
