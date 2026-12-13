// Render two independent rides from the same spawn. Real inputs and 60 Hz
// simulation in both halves. The second cut uses every tick at half speed.
// node tools/compare-gallop.cjs DIR [--preview | --encode]
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),source=path.join(root,'风过雪岭.html');
const dir=path.resolve(process.argv[2]||'frames-gallop');
const file=name=>path.join(dir,name);
const sha=name=>createHash('sha256').update(fs.readFileSync(name)).digest('hex');
const preview=process.argv.includes('--preview');
const build=sha(source),keys=[[90,'Shift'],[240,'Shift'],[360,'s']];
const fps=30,seconds=12,count=fps*seconds;
const camera=[-Math.PI/2,7.44,2.18,1.57,.02,45,true];
const marks=[60,96,106,182,276,286,334,420];
const jpg=(side,i)=>file(side+'-'+String(i).padStart(3,'0')+'.jpg');
const media={build,camera,keys,seconds,fps,frames:count,complete:false,errors:[]};
async function take(browser,side){
  const page=await browser.newPage({viewport:{width:960,height:1080},reducedMotion:'reduce'});
  const right=side==='ride';
  page.setDefaultTimeout(120000);
  page.on('console',m=>{if(m.type()==='error')media.errors.push(m.text().slice(0,300))});
  page.on('pageerror',e=>media.errors.push(e.message.slice(0,300)));
  const samples=[];
  try{
    await page.goto(pathToFileURL(source).href+'?scene=sprint&view=side&inspect&capture&renderer=webgl2');
    await page.waitForFunction(()=>window.rideInspect);
    await page.evaluate(async()=>{
      const tier=document.querySelector('#tier');
      tier.value='2';tier.dispatchEvent(new Event('change'));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const sheet=document.createElement('canvas');
      sheet.width=960;sheet.height=1080;
      const ctx=sheet.getContext('2d',{alpha:false}),view=document.querySelector('#view');
      const ink='#fff8e7',gold='#ffdc8c';
      function label(s,x,y,size,fill=ink,align='left',serif=false){
        ctx.font=(serif?'bold ':'500 ')+size+'px "Noto '+(serif?'Serif':'Sans')+' CJK SC", sans-serif';
        ctx.textAlign=align;ctx.fillStyle=fill;ctx.fillText(s,x,y);
      }
      function gradient(y,h){
        const fade=ctx.createLinearGradient(0,y,0,y+h);
        fade.addColorStop(0,'rgba(9,23,27,.82)');
        fade.addColorStop(.48,'rgba(9,23,27,.48)');
        fade.addColorStop(1,'rgba(9,23,27,0)');
        ctx.fillStyle=fade;ctx.fillRect(0,y,960,h);
      }
      function shoe(x,y,down){
        ctx.save();ctx.translate(x,y);ctx.lineJoin=ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(-10,12);ctx.bezierCurveTo(-23,-19,23,-19,10,12);
        ctx.lineWidth=down?7:4;ctx.strokeStyle=down?gold:'#d3ded899';ctx.stroke();
        if(down){
          ctx.beginPath();ctx.moveTo(-14,21);ctx.lineTo(14,21);
          ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.stroke();
        }
        ctx.restore();
      }
      window.card=(n,right,frame,slow)=>{
        ctx.drawImage(view,0,0,960,1080);
        gradient(0,246);gradient(1080,-216);
        ctx.fillStyle='#ffe8bbcc';ctx.fillRect(right?0:959,0,1,1080);
        ctx.save();
        ctx.shadowBlur=6;ctx.shadowOffsetY=1.5;ctx.shadowColor='#0c1d23ac';
        const title=right?'冲 刺':'快 跑';
        const sub=!right||n<90?'三拍快跑':n<101?'收缰蓄力':n<132?'离鞍前送':n<240?'四拍疾驰':
          n<270?'等待续冲':n<303?'再次催马':n<360?'四拍疾驰':n<401?'收势回鞍':'三拍快跑';
        label(title,60,103,56,ink,'left',true);
        label(sub,64,154,28,gold);
        label(String(Math.round(frame.speed*3.6)),819,102,56,ink,'right',true);
        label('km/h',903,100,25,ink,'right');
        label(slow?'半速回看':'同步实机',903,152,26,gold,'right');
        label('马蹄着地',62,1000,27);
        for(const [i,name] of ['左前','右前','左后','右后'].entries()){
          const x=312+i*163,down=frame.feet[i].down;
          shoe(x,990,down);
          label(name,x+31,1000,26,down?gold:'#f4f7eece');
        }
        ctx.restore();
        return sheet.toDataURL('image/jpeg',.985).split(',')[1];
      };
    });
    for(let n=0;n<450;n++){
      const render=!preview||marks.includes(n);
      const realtime=render&&n>=30&&n%2===0,slow=render&&n>=60&&n<210;
      const {frame,still,study}=await page.evaluate(({n,right,realtime,slow,camera})=>{
        if(n)rideInspect.advance(1/60,false);
        const {t,s,speed,sprint,path,hour,quality}=rideInspect.state();
        const {feet,pose,lean}=rideInspect.motion();
        const frame={t,s,speed,charges:sprint.charges,x:path.x,yaw:path.yaw,hour,quality,
          feet:feet.map(({down,sole})=>({down:!!down,sole})),spur:pose.cue,phase:pose.phase,lean};
        if(!realtime&&!slow)return {frame};
        rideInspect.portrait(...camera);
        if(rideInspect.snapshot().fov!==camera[5]||rideInspect.graphics().motion.strength!==0)throw Error('Lens changed');
        return {frame,still:realtime&&card(n,right,frame,false),study:slow&&card(n,right,frame,true)};
      },{n,right,realtime,slow,camera});
      assert(Math.abs(frame.t-n/60)<1e-6&&frame.quality===2);
      samples.push(frame);
      if(still)fs.writeFileSync(jpg(side,(n-30)/2),Buffer.from(still,'base64'));
      if(study)fs.writeFileSync(jpg(side,n-60+210),Buffer.from(study,'base64'));
      if(n%60===0)console.log(side,n,frame.speed.toFixed(2),frame.charges,new Date().toISOString());
      if(right)for(const [at,key] of keys)if(n===at)await page.keyboard.press(key);
    }
    fs.writeFileSync(file(side+'.json'),JSON.stringify({build,camera,keys:right?keys:[],samples}));
    return samples;
  }finally{await page.close()}
}

function verify(){
  function read(side){
    const data=JSON.parse(fs.readFileSync(file(side+'.json')));
    assert.equal(data.build,build);assert.deepEqual(data.camera,camera);
    assert.deepEqual(data.keys,side==='ride'?keys:[]);
    return data.samples;
  }
  const run=read('run'),ride=read('ride');
  assert(run.length===450&&ride.length===450);
  assert.deepEqual(run.slice(0,91),ride.slice(0,91));
  assert(Math.max(...run.map(f=>f.speed))<=10.501&&ride[182].speed>15.9);
  assert(ride[449].speed<10.6&&run[182].lean-ride[182].lean>.55);
  const impulses=ride.flatMap((f,i)=>f.spur<-.18&&ride[i-1].spur>=-.18?[i]:[]);
  assert.equal(impulses.length,2);
  const metrics=f=>({speed:f.speed,phase:f.phase,lean:f.lean,contact:f.feet.map(a=>+a.down)});
  Object.assign(media,{impulses,run:metrics(run[182]),ride:metrics(ride[182]),end:metrics(ride[449]),
    identicalTicks:91,realTime:[30,450,2],halfSpeed:[60,210,1],shutter:0});
  return ride;
}

async function capture(){
  fs.mkdirSync(dir,{recursive:true});
  const args=process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:
    ['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.CHROME,args});
  try{
    await take(browser,'run');
    await take(browser,'ride');
    verify();
    assert.deepEqual(media.errors,[]);
  }finally{await browser.close()}
}

if(!process.argv.includes('--encode'))capture().catch(err=>{console.error(err);process.exitCode=1});

// Use only the right-hand ride for sound. Two simultaneous gallops obscure
// the separated hoofbeats. At half speed, play the same impacts at twice the
// spacing without pitching down the clips.
async function mixSteps(ride){
  const sound=await require('esbuild').build({entryPoints:[path.join(root,'src/sound.ts')],
    bundle:true,globalName:'kit',format:'iife',write:false});
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-webgl']});
  const blocks=[];
  try{
    const page=await browser.newPage();
    await page.addScriptTag({content:sound.outputFiles[0].text});
    await page.exposeFunction('emit',data=>blocks.push(Buffer.from(data,'base64')));
    const audio=await page.evaluate(async({ride,seconds})=>{
      const rate=48000,frames=rate*seconds;
      const ctx=new OfflineAudioContext(2,frames,rate),mix=kit.soundscape(ctx);
      mix.music(false);await mix.toggle(false);
      let hits=0;
      for(const [start,end,fps,offset] of [[30,450,60,0],[60,210,30,7]]){
        for(let n=start;n<end;n++){
          const event=ride[n],prev=ride[n-1],time=(n-start)/fps+offset;
          const feet=event.feet.flatMap(({down,sole:[x,y,z]},i)=>down&&!prev.feet[i].down?
            [{impact:true,side:i%2?1:-1,fore:i<2,sole:{x,y,z}}]:[]);
          hits+=feet.length;
          mix.tick(feet.length,event.speed,time,event.s,{...event,feet},time);
        }
      }
      const pcm=await ctx.startRendering(),left=pcm.getChannelData(0),right=pcm.getChannelData(1);
      let peak=0,energy=0,difference=0;
      for(let i=0;i<frames;i+=4096){
        const data=new Int16Array(Math.min(frames-i,4096)*2);
        for(let j=0;j<data.length/2;j++){
          const t=(i+j)/rate,gain=Math.min(1,t/.1,Math.abs(7-t)/.045,(seconds-t)/.18);
          const a=left[i+j]*gain,b=right[i+j]*gain;
          data[j*2]=Math.round(a*32767);data[j*2+1]=Math.round(b*32767);
          peak=Math.max(peak,Math.abs(a),Math.abs(b));
          energy+=a*a+b*b;difference+=(a-b)**2;
        }
        await emit(btoa(String.fromCharCode(...new Uint8Array(data.buffer))));
      }
      return {spurs:mix.inspect().spurs,hits,peak,rms:Math.sqrt(energy/(frames*2)),side:Math.sqrt(difference/frames),rate,frames};
    },{ride,seconds});
    assert(audio.spurs===3&&audio.hits>60&&audio.peak<1&&audio.rms>.004&&audio.side>1e-5);
    media.audio=audio;
    const bytes=Buffer.concat(blocks);
    assert.equal(bytes.length,seconds*48000*4);
    fs.writeFileSync(file('ride.pcm'),bytes);
    console.log('Hoofbeats and launch audio',audio);
  }finally{await browser.close()}
}

async function encode(){
  const ride=verify();
  await mixSteps(ride);
  const ff=(...args)=>execFileSync(process.env.FFMPEG||'ffmpeg',['-y','-v','error','-xerror',...args],
    {maxBuffer:32*1024*1024});
  const stack='[0:v][1:v]hstack=inputs=2';
  const poster=file('comparison.jpg'),movie=file('comparison.mp4');
  ff('-i',jpg('run',76),'-i',jpg('ride',76),'-filter_complex',stack,'-frames:v','1','-q:v','1',poster);
  if(preview)return;
  for(let i=0;i<count;i++)for(const side of ['run','ride'])assert(fs.statSync(jpg(side,i)).size>30000);
  ff('-framerate','30','-i',file('run-%03d.jpg'),'-framerate','30','-i',file('ride-%03d.jpg'),
    '-f','s16le','-ar','48000','-ac','2','-i',file('ride.pcm'),
    '-filter_complex',stack+',scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p[v]',
    '-map','[v]','-map','2:a','-c:v','libx264','-crf','16','-threads','5','-preset','medium','-colorspace','bt709',
    '-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-c:a','aac','-b:a','192k','-movflags','+faststart',
    '-metadata','title=风过雪岭 · 快跑与冲刺',movie);
  const meta=JSON.parse(execFileSync(process.env.FFPROBE||'ffprobe',['-v','error','-count_frames','-show_entries',
    'format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate,nb_read_frames,channels,sample_rate,color_space,pix_fmt',
    '-of','json',movie]));
  const [video,audio]=meta.streams;
  assert.equal(Number(meta.format.duration),seconds);
  assert.deepEqual([video.codec_name,video.width,video.height,+video.nb_read_frames,video.avg_frame_rate,video.color_space,video.pix_fmt],
    ['h264',1920,1080,count,'30/1','bt709','yuv420p']);
  assert.deepEqual([audio.codec_name,audio.channels,+audio.sample_rate],['aac',2,48000]);
  const raw=ff('-i',movie,'-map','0:v','-vf','crop=1920:640:0:220,scale=120:40:flags=area','-pix_fmt','gray','-f','rawvideo','pipe:1');
  assert.equal(raw.length,count*4800);
  const movement=[Infinity,Infinity];
  for(let f=1;f<count;f++){
    const sum=[0,0];
    for(let p=f*4800;p<(f+1)*4800;p++)sum[p%120<60?0:1]+=Math.abs(raw[p]-raw[p-4800]);
    for(let s=0;s<2;s++)movement[s]=Math.min(movement[s],sum[s]/2400);
  }
  assert(Math.min(...movement)>.1,'Frozen frame on one side');
  const pcm=ff('-i',movie,'-map','0:a','-f','s16le','pipe:1');
  assert(Math.abs(pcm.length/4-seconds*48000)<=1024);
  let peak=0;
  for(let i=0;i<pcm.length;i+=2)peak=Math.max(peak,Math.abs(pcm.readInt16LE(i))/32768);
  assert(peak>.05&&peak<1);
  Object.assign(media,{video,track:audio,decodedPeak:peak,minMotion:movement,posterSHA256:sha(poster),
    movieSHA256:sha(movie),bytes:fs.statSync(movie).size,complete:true});
  fs.writeFileSync(file('comparison.json'),JSON.stringify(media,null,2)+'\n');
  console.log('Split view verified',media.movieSHA256,movement);
}
if(process.argv.includes('--encode'))encode().catch(err=>{console.error(err);process.exitCode=1});
