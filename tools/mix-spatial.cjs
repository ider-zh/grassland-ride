// Mix a previously captured sequence through the audio mixer on a blank
// page. No simulation, renderer, model loading, camera edits or extra layers.
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const fs=require('node:fs'),path=require('node:path')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const root=process.argv[2]??'output/spatial'
const file=name=>path.join(root,name)
const json=name=>JSON.parse(fs.readFileSync(file(name)))
const live=json('live.json'),steps=json('steps.json')
const sha=data=>createHash('sha256').update(data).digest('hex')
const rate=48000

async function render({steps,rate}){
  const n=steps.length*rate/60
  const ctx=new OfflineAudioContext(2,n,rate)
  const mix=kit.soundscape(ctx)
  await mix.toggle(false)
  let done
  for(let i=0;i<steps.length;i+=120){
    for(const {time,t,s,speed,ambience} of steps.slice(i,i+120)){
      mix.tick(ambience.feet.length,speed,t,s,ambience,time)
    }
    const end=i+120<steps.length?ctx.suspend((i+120)/60):null
    if(!done)done=ctx.startRendering()
    else await ctx.resume()
    if(end)await end
  }
  const buf=await done
  const pcm=new Int16Array(n*2)
  let peak=0
  for(let channel=0;channel<2;channel++){
    const data=buf.getChannelData(channel)
    for(let i=0;i<n;i++){
      peak=Math.max(Math.abs(data[i]),peak)
      pcm[2*i+channel]=Math.round(data[i]*32767)
    }
  }
  let output=''
  const bytes=new Uint8Array(pcm.buffer)
  for(let i=0;i<bytes.length;i+=24576)output+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))
  return {stats:mix.inspect(),peak,output}
}

function bands(pcm){
  const ranges=[[1,5],[6,10],[11,14],[15,18]]
  const db=g=>+((20*Math.log10(g)).toFixed(2))
  return ranges.map(([from,to])=>{
    const readings=live.readings.filter(p=>p.time>=from&&p.time<to)
    const avg=f=>readings.reduce((n,p)=>n+f(p),0)/readings.length
    let energy=0
    for(let i=from*rate*4;i<to*rate*4;i+=2)energy+=(pcm.readInt16LE(i)/32768)**2
    return {from,to,lens:readings[0].lens,metres:+avg(r=>r.range).toFixed(2),
      liveDb:db(Math.sqrt(avg(r=>(r.rms[0]**2+r.rms[1]**2)/2))),
      exportDb:db(Math.sqrt(energy/((to-from)*rate*2)))}
  })
}
async function run(){
  const {outputFiles}=await build({entryPoints:['src/sound.ts'],bundle:true,platform:'browser',
    globalName:'kit',format:'iife',write:false})
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-webgl']})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:outputFiles[0].text})
    const {stats,peak,output}=await page.evaluate(render,{steps,rate})
    const bytes=Buffer.from(output,'base64')
    fs.writeFileSync(file('ride.s16le'),bytes)
    const {readings,frames,...data}=live
    const result={...data,images:frames.map(name=>({name,sha256:sha(fs.readFileSync(file(name)))})),
      steps:steps.length,readings:readings.length,levels:bands(bytes),
      output:{channels:2,rate,samples:bytes.length/4,peak,sha256:sha(bytes),stats}}
    console.log(JSON.stringify({peak,stats,levels:result.levels}))
    assert.equal(stats.contacts,live.final.contacts)
    assert.equal(stats.signature,live.final.signature)
    assert.deepEqual(stats.calls,live.final.calls)
    assert.equal(stats.flushes,live.final.flushes)
    assert.equal(stats.lastCall.id,live.firstCall.id)
    assert.equal(bytes.length,live.seconds*rate*4)
    assert(peak>0&&peak<1)
    // A short end fade belongs to the listening copy only. Reported PCM
    // measurements come from the unmodified output.
    execFileSync(process.env.FFMPEG??'ffmpeg',['-y','-loglevel','error','-f','s16le','-ar',String(rate),'-ac','2',
      '-i',file('ride.s16le'),'-af','afade=type=out:start_time='+(live.seconds-.12)+':duration=0.12',
      '-codec:a','libmp3lame','-b:a','192k','-id3v2_version','3',
      '-metadata','title=风过雪岭 · 浅滩惊飞','-metadata','artist=Snowline Meadows','-metadata','album=2.1 空间音效',file('ride.mp3')])
    const step=steps.find(s=>s.t===live.firstCall.time)
    const {listener,sources}=step.ambience
    const bird=sources.birds.find(b=>b.id===live.firstCall.id)
    result.witness={time:step.time,t:step.t,bird,listener}
    result.previewSHA256=sha(fs.readFileSync(file('ride.mp3')))
    const rows=readings.map(({time,lens,range,contacts,birds,songs,rms})=>[time,lens,range,contacts,birds,songs,...rms])
    fs.writeFileSync(file('meter.json'),'[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n')
    result.complete=true
    fs.writeFileSync(file('report.json'),JSON.stringify(result,null,2)+'\n')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
