// node --import tsx tools/survey-mirror.js output-directory [player.html]
// Repeat the 5 m survey with actual follow-camera poses from one continuous ride.
// Test the bank geometrically. Waves, plants and the moving rider are visual checks.
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {PerspectiveCamera,Vector3} from 'three'
import {summit} from '../src/highlands.js'
import {terrain,routeX,isWet} from '../src/route.js'

const out=resolve(process.argv[2]??'frames-mirror'),source=resolve(process.argv[3]??'风过雪岭.html')
const sha256=buffer=>createHash('sha256').update(buffer).digest('hex')
const width=1280,height=720
function sight({station,s,camera,target,fov}){
  const view=new PerspectiveCamera(fov,width/height,.08,8192)
  view.position.fromArray(camera)
  view.lookAt(...target)
  view.updateMatrixWorld()
  function project(y){
    const q=new Vector3(summit.x,y,s-summit.s).project(view)
    return {x:(1+q.x)/2,y:(1-q.y)/2,inFrame:Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))<=1}
  }
  const [x,y,z]=camera,north=s-z
  const dx=summit.x-x,ds=summit.s-north,d=Math.hypot(dx,ds)
  const u=y/(summit.y+y),wx=x+u*dx,ws=north+u*ds
  const level=terrain(wx,ws)
  let clearance=Infinity
  for(let a=.125;a<d;a+=.125){
    const xx=x+dx*a/d,ss=north+ds*a/d
    if(xx-routeX(ss)>162)break
    clearance=Math.min(clearance,Math.abs(y-(summit.y+y)*a/d)-terrain(xx,ss))
  }
  const peak=project(summit.y),reflection=project(-summit.y)
  const angle=(Math.atan2(dx,ds)-Math.atan2(target[0]-x,z-target[2]))*180/Math.PI
  const wet=level<0&&isWet(level,ws,wx)
  return {station,s,camera,target,fov,peak,reflection,wx,ws,level,clearance,angle,wet,
    clear:peak.inFrame&&reflection.inFrame&&wet&&clearance>.03}
}
function shore(){
  let nearest=Infinity,dry=Infinity
  for(let s=6370;s<=6530;s+=.5)for(let dx=-4;dx<85;dx+=.125){
    const x=routeX(s)+dx,y=terrain(x,s)
    if(dx<=4)dry=Math.min(dry,y)
    if(y<0)nearest=Math.min(nearest,dx)
  }
  return {nearest,dry}
}

mkdirSync(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.CHROME,args:process.env.USE_GL?
  ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:
  ['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const page=await browser.newPage({viewport:{width,height}})
  page.setDefaultTimeout(180000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message.slice(0,500)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await page.goto(pathToFileURL(source).href+'?scene=descent&capture&inspect&renderer=webgl2')
  await page.waitForFunction(()=>window.rideInspect)
  const summary=await page.evaluate(()=>{
    // Closing the wardrobe selects the ordinary follow lens used in the proposal.
    document.getElementById('done').click()
    const q=document.getElementById('tier')
    q.value='2';q.dispatchEvent(new Event('change'))
    const game=rideInspect,first=game.state()
    let n=0,step=0,clock=0,minSpeed=Infinity
    window.surveyRide=(station,render)=>{
      while(game.state().s<station){
        const a=game.state(),x=a.path.x
        game.advance(1/60,false)
        const b=game.state()
        if(b.path.blocked||!b.path.auto||n++>14000)throw Error('stalled at '+b.s)
        step=Math.max(step,Math.hypot(b.path.x-x,b.s-a.s))
        minSpeed=Math.min(minSpeed,b.speed)
        clock=Math.max(clock,Math.abs(b.hour-a.hour))
      }
      if(render)game.advance(0,true)
      const {s,camera,target,fov}=game.snapshot()
      const jpg=render?document.querySelector('#view').toDataURL('image/jpeg',.97).split(',')[1]:null
      return {station,s,camera,target,fov,n,step,clock,minSpeed,jpg}
    }
    return {backend:first.backend,start:first.s}
  })
  const images={},bay=[],stills=[6200,6260,6320,6400,6440,6490,6840]
  let end,side
  for(const station of [6200,6260,6320,...Array.from({length:19},(_,i)=>6400+5*i),6840,6850]){
    const {jpg,n,step,clock,minSpeed,...pose}=await page.evaluate(x=>window.surveyRide(...x),[station,stills.includes(station)])
    assert(Math.abs(pose.s-station)<.2)
    end={s:pose.s,steps:n,step,clock,minSpeed}
    if(jpg){
      const bytes=Buffer.from(jpg,'base64')
      assert(bytes.length>35000)
      writeFileSync(join(out,station+'.jpg'),bytes)
      images[station]=sha256(bytes)
      console.log(station,n,pose.s,pose.fov)
    }
    if(station>=6400&&station<=6490)bay.push(sight(pose))
    if(station===6840)side=sight(pose)
  }
  const bank=shore()
  const report={sha256:sha256(readFileSync(source)),...summary,width,height,end,bank,bay,side,images,errors}
  writeFileSync(join(out,'mirror.json'),JSON.stringify(report,null,2)+'\n')
  console.log(end,bank,'clear',bay.filter(x=>x.clear).length,'lateral angle',side.angle)
  assert.deepEqual(errors,[])
  assert.equal(summary.backend,'WebGL 2')
  assert.equal(summary.start,5750)
  assert(end.step<.2&&end.clock<.01&&end.minSpeed>1)
  assert.equal(bay.filter(x=>x.clear).length,19)
  assert(bank.nearest>4&&bank.dry>.2)
  assert(side.angle>53&&side.angle<65)
}finally{await browser.close()}
