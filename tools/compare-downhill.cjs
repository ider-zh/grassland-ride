// node tools/compare-downhill.cjs previous.html frames-summit [--preview|--encode-only]
// First capture the range shot and encode CLIP=range. Replay one file in
// both players. Only the text, divider and distance scale are composited.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto'),{chromium}=require('playwright-core')
const {execFileSync:ex}=require('node:child_process')
const test=process.argv.includes('--preview')
const previous=path.resolve(process.argv[2]),current=path.resolve('风过雪岭.html')
const film=path.resolve(process.argv[3]??'frames-summit'),out=path.join(film,test?'preview':'comparison')
const file=name=>path.join(out,name),track=file('downhill.json')
const read=name=>JSON.parse(fs.readFileSync(name,'utf8'))
const {shot,build,ticks}=read(path.join(film,'range.json'))
const range=read(path.join(film,'clips/range/validation.json'))
const id=n=>String(n).padStart(4,'0')
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const args=process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:
  ['--enable-unsafe-swiftshader','--use-angle=swiftshader']

async function capture(p){
  const [x,y]=shot.drag
  await p.mouse.move(640,360)
  await p.mouse.down()
  await p.mouse.move(640+x,360+y)
  await p.mouse.up()
  await p.keyboard.press('w')
  const tape=await p.evaluate(shot=>{
    const g=rideInspect
    g.jump(shot.at-36,0)
    for(let n=0;g.state().mark<shot.at;n++){
      g.advance(1/60,false)
      if(n>900)throw Error('Could not reach descent')
    }
    g.advance(0,true)
    for(let i=0;i<shot.frames*2;i++)g.advance(1/60,false)
    return JSON.parse(g.recording(24))
  },shot)
  const frames=tape.frames.slice(-ticks.length)
  assert.equal(frames.length,810)
  let worst=0
  for(const [i,f] of frames.entries()){
    const g=ticks[i],c=g.listener.position
    const error=Math.hypot(f.s-g.s,f.t-g.t,f.x-g.x,f.eye[0]-c.x,f.eye[1]-c.y,f.eye[2]-f.s-c.z,f.hour-g.hour)
    worst=Math.max(error,worst)
    assert.ok(error<1e-6,'mismatch at '+i+' '+error)
  }
  console.log(tape.frames.length,frames.length,'max difference',worst)
  // The entire stretch precedes camp. Omit the route metadata unavailable
  // to the 9-chapter version. Use this exact file with both players.
  fs.writeFileSync(track,JSON.stringify({version:tape.version,survey:'ridge-1',frames:tape.frames.map(({trail,...f})=>f)}))
}
async function session(side){
  const before=side==='before',errors=[]
  const browser=await chromium.launch({executablePath:process.env.CHROME,args})
  try{
    const mode=side==='track',viewport=mode?{width:1280,height:720}:{width:960,height:540}
    const p=await browser.newPage({viewport})
    p.setDefaultTimeout(180000)
    p.on('pageerror',e=>errors.push(e.message.slice(0,350)))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))})
    assert.equal(sha(current),build)
    await p.goto(pathToFileURL(before?previous:current).href+'?inspect&capture&renderer=webgl2&scene='+(mode?'descent':'ridge'))
    await p.waitForFunction(()=>window.rideInspect)
    assert.equal(await p.evaluate(()=>{
      const f=document.querySelector('#tier')
      f.value='2';f.dispatchEvent(new Event('change'))
      return rideInspect.state().backend
    }),'WebGL 2')
    if(mode)await capture(p)
    else await render(p,side,errors)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
async function render(p,side,errors){
  const dest=path.join(out,side)
  fs.mkdirSync(dest,{recursive:true})
  const memo={side,sha256:sha(side==='before'?previous:current),track:sha(track),fps:30,rendered:0,maxError:0,frames:[],errors}
  const {frames}=JSON.parse(fs.readFileSync(track))
  const skip=frames.length-ticks.length
  await p.keyboard.press('Tab')
  await p.click('.tabs [data-page=reel]')
  await p.setInputFiles('#rideFile',track)
  await p.waitForFunction(()=>document.querySelector('#openRide').innerText==='使用当前轨迹')
  await p.selectOption('#edit','rider')
  await p.click('#review')
  let prev=0
  for(let i=0;i<405;i++){
    const n=skip+2*i+1,f=frames[n]
    if(test&&![0,15,168,201,355,404].includes(i))continue
    const {image,clock,at,x,s,camera,target,fov,playing}=await p.evaluate(dt=>{
      rideInspect.advance(dt)
      const canvas=document.querySelector('#view')
      if(canvas.width!==960||canvas.height!==540)throw Error('resolution '+canvas.width)
      const {hour:clock,t:at,x,s,camera,target,fov}=rideInspect.snapshot()
      return {clock,at,x,s,camera,target,fov,playing:rideInspect.state().screening,image:canvas.toDataURL('image/jpeg',.98).split(',')[1]}
    },(n-prev)/60)
    prev=n
    assert.ok(playing)
    const error=Math.hypot(f.hour-clock,f.t-at,f.x-x,f.s-s,f.fov-fov,...camera.map((r,j)=>f.eye[j]-r),...target.map((r,j)=>f.target[j]-r))
    assert.ok(error<1e-6,'mismatch on frame '+i+' '+error)
    const frame=Buffer.from(image,'base64')
    assert.ok(frame.length>20000)
    fs.writeFileSync(path.join(dest,String(i).padStart(4,'0')+'.jpg'),frame)
    memo.rendered++
    memo.maxError=Math.max(memo.maxError,error)
    memo.frames.push({idx:i,s,hour:clock,fov,error})
    if(i%30===0||i===404||test)console.log(side,i,s.toFixed(2),error,new Date().toISOString())
  }
  fs.writeFileSync(path.join(dest,'take.json'),JSON.stringify(memo,null,2)+'\n')
}

function check(){
  const left=read(file('before/take.json')),right=read(file('after/take.json'))
  const frames=read(track).frames.slice(-810).filter((_,i)=>i%2===1)
  const samples=left.frames
  assert.deepEqual(samples,right.frames)
  assert.deepEqual([...left.errors,...right.errors],[])
  assert.equal(left.track,sha(track))
  assert.equal(right.track,left.track)
  assert.equal(right.sha256,sha(current))
  assert.equal(left.sha256,sha(previous))
  assert.equal(range.sha256,build)
  assert.equal(sha(path.join(film,'clips/range/finished.mp4')),range.movieSHA256)
  assert.equal(left.rendered,samples.length)
  assert.equal(right.rendered,samples.length)
  assert.equal(samples.length,test?6:405)
  for(const [i,{idx,s,hour,fov,error}] of samples.entries()){
    const f=frames[idx]
    assert.ok(f.s===s&&s===ticks[idx*2+1].s&&hour===f.hour&&fov===48&&error===0)
    if(!test)assert.equal(idx,i)
  }
  return {left,right,samples}
}
async function makeLabels(samples){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu']})
  const labels=file('rulers')
  fs.mkdirSync(labels,{recursive:true})
  try{
    const p=await browser.newPage()
    await p.evaluate(async()=>{
      const c=document.createElement('canvas')
      c.width=1920;c.height=180
      const ctx=c.getContext('2d',{alpha:false})
      const day='#f4d090',pine='#102d2f',ice='#b7d5d0',snow='#fff6e2'
      await document.fonts.load('600 32px "Noto Sans CJK SC"','云海山脊')
      await document.fonts.ready
      function text(s,x,y,size,color=snow,align='left',weight=500,face='Noto Sans CJK SC'){
        ctx.fillStyle=color;ctx.font=weight+' '+size+'px "'+face+'", sans-serif'
        ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y)
      }
      function line(x,y,x2,y2,width,color){
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
      }
      function diamond(x,y,r,fill){
        ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();ctx.fill()
      }
      function label(mark){
        ctx.fillStyle=pine;ctx.fillRect(0,0,1920,180)
        ctx.fillStyle='#16383b';ctx.fillRect(960,0,960,80)
        line(960,0,960,80,2,'#577678')
        diamond(45,40,8,ice);diamond(1005,40,8,day)
        text('更新前',70,38,32,ice,'left',700)
        text('更新后',1030,38,32,day,'left',700)
        text('山脊出口',917,39,25,ice,'right')
        text('双角峰与镜湖',1877,39,25,day,'right')
        text('云海山脊',39,130,28,snow,'left',600)
        text((mark*.001).toFixed(3)+' km',199,132,28,day,'left',600,'DejaVu Sans')
        const x=s=>413+(s-6195.38)/(6327.72-6195.38)*1186
        line(413,118,1599,118,3,'#618183')
        line(413,118,x(mark),118,4,day)
        for(const v of [6200,6260,6320]){
          const color=v<=mark?day:ice
          line(x(v),109,x(v),127,2,color)
          text((v*.001).toFixed(2),x(v),151,21,color,'center',500,'DejaVu Sans')
        }
        diamond(x(mark),118,13,pine);diamond(x(mark),118,10,day)
        text('同轨迹　同机位',1880,130,25,ice,'right')
        return c.toDataURL().split(',')[1]
      }
      window.label=label
    })
    for(const {idx,s} of samples){
      const png=await p.evaluate(m=>window.label(m),s)
      fs.writeFileSync(path.join(labels,id(idx)+'.png'),Buffer.from(png,'base64'))
    }
  }finally{await browser.close()}
}
const ff=(...args)=>ex('ffmpeg',['-hide_banner','-nostdin','-loglevel','error','-xerror','-y',...args],{stdio:'inherit',cwd:out})
const compose='[0:v]format=rgb24[l];[1:v]format=rgb24[r];[l][r]hstack=inputs=2,drawbox=959:0:2:540:0x102d2f:t=fill[pair];[2:v]format=rgb24,split=2[h][f];[h]crop=1920:80:0:0[a];[f]crop=1920:100:0:80[b];[a][pair][b]vstack=inputs=3'
async function run(){
  fs.mkdirSync(out,{recursive:true})
  assert.equal(build,sha(current))
  assert.equal(shot.id,'range')
  if(!process.argv.includes('--encode-only')){
    for(const step of ['track','before','after'])await session(step)
  }
  const {left,right,samples}=check()
  await makeLabels(samples)
  for(const {idx} of test?samples:[samples[201]]){
    const f=id(idx)
    ff('-i','before/'+f+'.jpg','-i','after/'+f+'.jpg','-i','rulers/'+f+'.png',
      '-filter_complex',compose,'-frames:v','1','-q:v','1',test?'preview-'+f+'.jpg':'comparison.jpg')
  }
  if(test)return
  const movie='comparison.mp4'
  const inputs=['before/%04d.jpg','after/%04d.jpg','rulers/%04d.png'].flatMap(name=>['-framerate','30','-start_number','0','-i',name])
  ff(...inputs,'-f','s16le','-ar','48000','-ac','2','-i',path.join(film,'clips/range/ride.pcm'),'-filter_complex',
    compose+',scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p[v]','-map','[v]','-map','3:a',
    '-t','13.5','-c:v','libx264','-preset','medium','-crf','16','-threads','6','-colorspace','bt709','-color_trc','bt709',
    '-color_primaries','bt709','-color_range','tv','-c:a','aac','-b:a','192k','-movflags','+faststart',
    '-metadata','title=风过雪岭 · 云海山脊同步对照',movie)
  ff('-i',movie,'-f','null','-')
  const meta=JSON.parse(ex('ffprobe',['-loglevel','error','-count_frames','-show_entries',
    'format=duration:stream=codec_type,width,height,nb_read_frames,codec_name,duration,sample_rate,channels,avg_frame_rate,pix_fmt,color_space','-of','json',file(movie)],{encoding:'utf8'}))
  const [v,a]=meta.streams
  assert.equal(+meta.format.duration,13.5)
  assert(v.width===1920&&v.height===720&&v.codec_name==='h264'&&v.avg_frame_rate==='30/1'&&+v.nb_read_frames===405&&v.color_space==='bt709')
  assert(a.sample_rate==='48000'&&a.channels===2&&a.codec_name==='aac')
  const deltas={}
  for(const side of ['before','after']){
    const x=side==='before'?0:960
    const rgb=ex('ffmpeg',['-nostdin','-v','error','-i',file(movie),'-vf','crop=956:540:'+x+':80,scale=240:136','-pix_fmt','gray','-f','rawvideo','-'],{maxBuffer:16*1024*1024})
    const sz=240*136
    assert.equal(rgb.length,sz*405)
    const delta=[]
    for(let i=1;i<405;i++){
      let diff=0;for(let j=i*sz;j<(i+1)*sz;j++)diff+=Math.abs(rgb[j]-rgb[j-sz])
      delta.push(diff/sz)
    }
    deltas[side]={mean:delta.reduce((a,b)=>a+b,0)/404,min:Math.min(...delta),repeated:delta.filter(d=>d===0).length}
    assert.ok(deltas[side].min>.2)
  }
  const report={complete:true,errors:[],...meta,build,players:[left.sha256,right.sha256],trackSHA256:left.track,
    posterSHA256:sha(file('comparison.jpg')),movieSHA256:sha(file(movie)),audioTake:range.movieSHA256,
    compared:samples.length,from:samples[0].s,to:samples.at(-1).s,maxPlaybackError:[left.maxError,right.maxError],deltas}
  fs.writeFileSync(file('comparison.json'),JSON.stringify(report,null,2)+'\n')
  console.log('Verified',samples.length,'pairs of frames',report.movieSHA256)
}
run().catch(e=>{console.error(e);process.exitCode=1})
