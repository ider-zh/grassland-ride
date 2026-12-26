// Measure isolated PCM with Web Audio. No scene, canvas, GPU or recorded ride.
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const assert=require('node:assert/strict')
const fs=require('node:fs')

async function audioChecks(){
  const rate=24000
  const render=async(seconds,callback)=>{
    const ctx=new OfflineAudioContext(2,Math.ceil(rate*seconds),rate)
    const mix=kit.soundscape(ctx)
    await mix.toggle(false)
    callback(mix)
    const pcm=await ctx.startRendering()
    return {stats:mix.inspect(),data:[pcm.getChannelData(0),pcm.getChannelData(1)]}
  }
  const empty=await render(.25,mix=>{
    for(let i=0;i<60;i++)mix.tick(0,0,i,1200,{hour:11,sources:{}},i/300)
  })
  const ear={position:{x:0,y:60,z:-1200},forward:{x:0,y:0,z:-1},up:{x:0,y:1,z:0},fov:50,aspect:16/9}
  // Subtract the same scene-independent noise and breath, preserving stereo.
  const delta=(a,b,from=0,to=a.data[0].length/rate)=>a.data.map((samples,side)=>{
    let sum=0
    const l=Math.round(from*rate),r=Math.round(to*rate)
    for(let i=l;i<r;i++)sum+=(samples[i]-b.data[side][i])**2
    return Math.sqrt(sum/(r-l))
  })
  const strength=(a,b,from,to)=>Math.hypot(...delta(a,b,from,to))
  const db=(a,ref)=>Math.round(200*Math.log10(Math.max(1e-9,a/ref)))/10
  const contact=d=>render(.4,m=>{
    const feet=[{impact:true,fore:false,side:1,sole:{x:0,y:60,z:-1200-d}}]
    for(let i=0;i<24;i++)m.tick(d&&i===6?1:0,0,i/60,1200,{x:0,listener:ear,feet},i/60)
  })
  // Straddle the bank. Only the submerged shoe should splash, regardless
  // of whether the saddle is over water.
  for(const water of [true,false]){
    const hit=await render(.4,m=>{
      const feet=[.12,-.11].map((y,i)=>({impact:true,fore:!i,side:1,sole:{x:0,y,z:-210}}))
      m.tick(2,1.6,0,210,{x:0,feet,water},0)
    })
    if(hit.stats.contacts!==2||hit.stats.splashes!==1)throw Error('incorrect shore contact')
  }
  const baseline=await contact(0)
  const steps={}
  for(const d of [3.1,5,7,9,14,20,35,60])steps[d]=strength(await contact(d),baseline,.1,.32)
  const hoofDb=Object.fromEntries(Object.entries(steps).map(([k,v])=>[k,db(v,steps[5])]))
  const emit=(source,options={})=>render(1.3,m=>{
    for(let i=0;i<78;i++){
      const t=i/60,birds=source(t)
      m.tick(0,0,t,1200,{x:0,hour:11,listener:ear,sources:{birds},...options},t)
    }
  })
  const a={id:'A',group:'pair',species:'eagle',x:0,y:60,z:-1210,lift:null}
  const plain=await emit(()=>[]),front=await emit(()=>[a])
  const rear=await emit(()=>[{...a,z:-1190}])
  const high=await emit(()=>[{...a,y:144}])
  const far=await emit(()=>[{...a,z:-1260}])
  const dark=await emit(()=>[a],{hour:23})
  const moving=await emit(t=>{
    const x=Math.max(-8,Math.min(8,(t-.55)*52))
    return [{...a,x},...(t>=.46?[{...a,id:'B',z:-1202,x:-1}]:[])]
  })
  const gone=await emit(t=>t<.36?[a]:[{...a,id:'B',x:1}])
  const startled=await emit(t=>Array.from({length:9},(_,i)=>({...a,id:'bird-'+i,group:'bank',species:'songbird',lift:0,x:i,y:60+3*t})))
  const geese=await emit(()=>[{...a,species:'goose'}])
  const head=strength(front,plain)
  const birds={front:head,rearDb:db(strength(rear,plain),head),farDb:db(strength(far,plain),head),
    above:high.stats.eventCount,night:dark.stats.eventCount,
    before:delta(moving,plain,.21,.38),after:delta(moving,plain,.77,.96),
    tailDb:db(strength(gone,plain,.79,1.01),strength(front,plain,.79,1.01)),
    moving:moving.stats.calls,group:startled.stats.calls,wings:startled.stats.flushes,
    geese:geese.stats.calls}
  return {empty:empty.stats,hoofDb,nearToFarDb:db(steps[9],steps[3.1]),birds}
}
async function run(){
  const {outputFiles}=await build({entryPoints:['src/sound.ts'],bundle:true,platform:'browser',
    globalName:'kit',format:'iife',write:false})
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-webgl']})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:outputFiles[0].text})
    const result=await page.evaluate(audioChecks)
    if(process.env.SPATIAL_REPORT)fs.writeFileSync(process.env.SPATIAL_REPORT,JSON.stringify(result,null,2)+'\n')
    assert.equal(result.empty.eventCount,0,'an empty scene triggered a sample without a source')
    console.log(JSON.stringify(result))
    assert(result.nearToFarDb<=-8,'3.1 m to 9 m should lose at least 8 dB at the output')
    assert(result.hoofDb[20]<-15&&result.hoofDb[60]<-65)
    const b=result.birds
    assert(b.front>.001,'a nearby eagle should be audible')
    assert(b.rearDb<-6&&b.rearDb>-35,'turning away must dim the singer without abrupt silence')
    assert(b.farDb<-10&&b.farDb>-45)
    assert.equal(b.above,0)
    assert.equal(b.night,0)
    assert(b.before[0]>1.55*b.before[1]&&b.after[1]>1.55*b.after[0])
    assert(b.tailDb<-35,'a culled bird cannot hand its call to another bird')
    assert.equal(b.moving.eagle,1)
    assert.equal(b.group.songbird,1)
    assert.equal(b.wings,1)
    assert.equal(b.geese.goose,1)
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
