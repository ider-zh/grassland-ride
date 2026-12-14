// Common audio pass, H.264 encoding and full decoder checks for the two gameplay reels.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const ff=(...args)=>execFileSync(process.env.FFMPEG||'ffmpeg',['-nostdin','-y','-v','error','-xerror',...args],
  {maxBuffer:32*1024*1024});
module.exports=async function encode({file,build,shots,width,height,fps},parts,{title,stills,columns=2,clip}){
  const hash=name=>createHash('sha256').update(fs.readFileSync(file(name))).digest('hex');
  const frames=shots.reduce((n,shot)=>n+shot.frames,0),seconds=frames/fps,rate=48000;
  async function mixAudio(parts){
    const bundle=await require('esbuild').build({stdin:{resolveDir:path.resolve(__dirname,'../src'),contents:
        "export {soundscape} from './sound.ts';export {conditions} from './climate.ts';export {isWet,terrain} from './route.ts'"},
      bundle:true,globalName:'kit',format:'iife',write:false});
    const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-webgl']});
    const blocks=[];
    try{
      const page=await browser.newPage();
      await page.addScriptTag({content:bundle.outputFiles[0].text});
      await page.exposeFunction('emit',s=>blocks.push(Buffer.from(s,'base64')));
      const audio=await page.evaluate(async({parts,fps,rate})=>{
        let hits=0,chimes=0,peak=0,energy=0,side=0,count=0;
        for(const {info,ticks} of parts){
          // Independent contexts keep the old location's reverb out of each cut.
          const duration=info.frames/fps,ctx=new OfflineAudioContext(2,Math.round(rate*duration),rate);
          const mix=kit.soundscape(ctx);
          mix.music(false);await mix.toggle(false);
          for(const [i,f] of ticks.entries()){
            const time=i*duration/ticks.length,prev=ticks[i-1];
            if(info.id==='start'&&time<1)continue;
            const feet=f.contacts??f.feet.flatMap(([down,x,y,z],j)=>f.impacts&&down&&prev&&!prev.feet[j][0]?
              [{impact:true,side:j%2?1:-1,fore:j<2,sole:{x,y,z}}]:[]);
            hits+=feet.length;
            const local=f.mark===undefined?{}:{...kit.conditions(f.mark),water:kit.isWet(kit.terrain(f.x,f.s),f.s,f.x)};
            mix.tick(feet.length,f.speed,f.mark===undefined?time:f.t,f.s,{...local,...f,feet},time);
          }
          chimes+=mix.inspect().chimes;
          const pcm=await ctx.startRendering(),left=pcm.getChannelData(0),right=pcm.getChannelData(1);
          const start=info.id==='start'?1:0,tail=info.id==='leap'?.35:.04;
          for(let n=0;n<left.length;n+=4096){
            const data=new Int16Array(Math.min(left.length-n,4096)*2);
            for(let j=0;j<data.length/2;j++){
              const time=(n+j)/rate,fade=Math.max(0,Math.min(1,(time-start)/.045,(duration-time)/tail));
              const a=left[n+j]*fade,b=right[n+j]*fade;
              data[j*2]=Math.round(a*32767);data[j*2+1]=Math.round(b*32767);
              peak=Math.max(peak,Math.abs(a),Math.abs(b));energy+=a*a+b*b;side+=(a-b)**2;
            }
            await emit(btoa(String.fromCharCode(...new Uint8Array(data.buffer))));
          }
          count+=left.length;
        }
        return {rate,hits,chimes,peak,rms:Math.sqrt(energy/(2*count)),stereo:Math.sqrt(side/count),samples:count};
      },{parts,fps,rate});
      console.log('Game sound',audio);
      const bytes=Buffer.concat(blocks);
      assert(audio.hits>0&&audio.peak<1&&audio.rms>.003&&audio.stereo>1e-5);
      assert.equal(bytes.length,audio.samples*4);
      fs.writeFileSync(file('ride.pcm'),bytes);
      return audio;
    }finally{await browser.close();}
  }
  function inspect(movie,parts){
    const meta=JSON.parse(execFileSync(process.env.FFPROBE||'ffprobe',['-v','error','-count_frames','-show_entries',
      'format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate,nb_read_frames,channels,sample_rate,color_space,pix_fmt',
      '-of','json',movie]));
    const [v,a]=meta.streams;
    assert.equal(Number(meta.format.duration),seconds);
    assert.deepEqual([v.codec_name,v.width,v.height,+v.nb_read_frames,v.avg_frame_rate,v.color_space,v.pix_fmt],
      ['h264',width,height,frames,fps+'/1','bt709','yuv420p']);
    assert.deepEqual([a.codec_name,a.channels,+a.sample_rate],['aac',2,rate]);
    const pcm=ff('-i',movie,'-map','0:a','-f','s16le','pipe:1');
    assert(Math.abs(pcm.length/4-seconds*rate)<=1024);
    // Inspect the moving image below the fixed captions, after full decoding.
    const light=ff('-i',movie,'-map','0:v','-vf','crop=1280:528:0:120,scale=120:48:flags=area',
      '-pix_fmt','gray','-f','rawvideo','pipe:1');
    const size=120*48;
    assert.equal(light.length,frames*size);
    for(const {info} of parts){
      let motion=0,still=0,maxStill=0;
      for(let n=info.offset+1;n<info.offset+info.frames;n++){
        let change=0;
        for(let j=n*size;j<(n+1)*size;j++)change+=Math.abs(light[j]-light[j-size]);
        motion+=change/size;
        still=change===0?still+1:0;maxStill=Math.max(still,maxStill);
      }
      info.meanChange=motion/(info.frames-1);info.frozenFrames=maxStill;
      assert(info.meanChange>.2&&maxStill<3,'Check motion in '+info.id);
    }
    return meta.streams;
  }
  const audio=await mixAudio(parts);
  assert.equal(audio.samples,rate*seconds);
  const movie=file('finished.mp4');
  const pictures=['-framerate',String(fps),'-start_number',String(clip?.first??0),'-i',clip?.images??file('frame-%04d.jpg')];
  ff(...pictures,
    '-f','s16le','-ar',String(rate),'-ac','2','-i',file('ride.pcm'),'-t',String(seconds),
    '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-c:v','libx264','-crf','16','-threads','5','-preset','medium','-colorspace','bt709','-color_primaries','bt709',
    '-color_trc','bt709','-color_range','tv','-c:a','aac','-b:a','192k','-movflags','+faststart',
    '-metadata','title='+title,movie);
  const streams=inspect(movie,parts);
  assert.equal(stills.length%columns,0);
  ff(...pictures,'-vf',
    "select='"+stills.map(n=>'eq(n,'+n+')').join('+')+"',scale=640:360:flags=lanczos,tile="+columns+'x'+stills.length/columns,'-frames:v','1','-q:v','2',file('trials.jpg'));
  const report={complete:true,errors:[],sha256:build,movieSHA256:hash('finished.mp4'),trackSHA256:clip?null:hash('track.json'),
    posterSHA256:hash('trials.jpg'),frames,fps,seconds,streams,audio,shots:parts.map(p=>p.info),stills};
  fs.writeFileSync(file('validation.json'),JSON.stringify(report,null,2)+'\n');
  console.log('Verified',frames,'frames,',seconds,'seconds, stereo,',report.movieSHA256);
  return report;
}
