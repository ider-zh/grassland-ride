// Exercise the production WebCodecs, audio and WebM paths without a second
// game render. The input is one minute of 1280x720 screenshots from tour.cjs.
const {chromium}=require('playwright-core');
const {build}=require('esbuild');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createServer}=require('node:http');
const {createReadStream}=require('node:fs');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');

async function check(){
  const source=path.resolve(process.argv[2]??'frames');
  const seconds=Number(process.env.SECONDS_TO_TEST??180),fps=24,width=3840,height=2160;
  const frames=JSON.parse(await fs.readFile(path.join(source,'ride.json'),'utf8'));
  assert.equal(frames.length,1440);
  const out=await fs.mkdtemp(path.join(os.tmpdir(),'snowline-encoder-'));
  const file=path.join(out,'video.webm');
  const bundle=await build({entryPoints:[path.join(__dirname,'../src/movie.ts')],bundle:true,write:false,format:'iife',globalName:'movie'});
  const server=createServer((req,res)=>{
    if(req.url==='/'){
      res.writeHead(200,{'Content-Type':'text/html'});
      res.end('<!doctype html><link rel="icon" href="data:,">');
      return;
    }
    if(!/^\/[0-9]{1,4}\.jpg$/.test(req.url)){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'});
    createReadStream(path.join(source,req.url)).on('error',()=>res.destroy()).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
    args:['--disable-gpu','--disable-accelerated-video-encode','--disable-accelerated-2d-canvas','--enable-precise-memory-info']});
  let report;
  try{
    const page=await browser.newPage({acceptDownloads:true});
    const cdp=await browser.newBrowserCDPSession(),memory=[];
    async function sample(){
      if(process.platform!=='linux')return;
      const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
      let rss=0;
      for(const {id} of processInfo){
        const text=await fs.readFile('/proc/'+id+'/status','utf8').catch(()=>'');
        rss+=Number(text.match(/VmRSS:\s*(\d+)/)?.[1]??0);
      }
      memory.push(rss/1024);
    }
    page.on('console',event=>console.log(event.text()));
    page.on('pageerror',event=>console.error(event.message));
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await sample();
    const timer=setInterval(()=>sample().catch(()=>{}),2000);
    const start=Date.now();
    console.log('Source',source,'output',out,'Chromium',browser.version());
    try{
      report=await page.evaluate(async({width,height,seconds,fps,states})=>{
        if(!globalThis.VideoEncoder||!globalThis.AudioEncoder)throw Error('No WebCodecs');
        const canvas=document.createElement('canvas');
        canvas.width=width;canvas.height=height;
        const ctx=canvas.getContext('2d',{alpha:false});
        const started=performance.now();
        let count=0,peakHeap=0;
        async function frame(i){
          const j=i%states.length;
          const blob=await (await fetch('/'+j+'.jpg')).blob();
          const image=await createImageBitmap(blob);
          try{
            if(image.width!==1280||image.height!==720)throw Error('Wrong input resolution');
            ctx.drawImage(image,0,0,width,height);
          }finally{image.close();}
          count++;
          peakHeap=Math.max(peakHeap,performance.memory.usedJSHeapSize/1048576);
          if(i===47||i%240===239){
            const elapsed=(performance.now()-started)/1000;
            console.log(count+' frames, '+elapsed.toFixed(1)+'s, '+(count/elapsed).toFixed(2)+' fps');
          }
          return {...states[j],t:i/fps,impacts:0};
        }
        const controller=new AbortController();
        let cancelled=false;
        try{
          await movie.exportMovie({canvas,width,height,seconds,fps,frame,audio:false,
            progress(){if(count===8)controller.abort();},signal:controller.signal});
        }catch(error){if(error.name!=='AbortError')throw error;cancelled=true;}
        if(!cancelled||count!==8)throw Error('Cancellation failed');
        count=0;
        let last=0;
        window.record=await movie.exportMovie({canvas,width,height,seconds,fps,frame,audio:true,music:true,
          progress(value){if(value<last)throw Error('Non-monotonic progress');last=value;}});
        if(last!==1||count!==seconds*fps)throw Error('Partial output');
        return {frames:count,cancelledAt:8,peakJsHeapMiB:peakHeap,bytes:record.size};
      },{width,height,seconds,fps,states:frames.map(({speed,s,hour,path})=>({speed,s,hour,x:path.x,yaw:path.yaw}))});
      report.elapsedSeconds=(Date.now()-start)/1000;
      const ready=page.waitForEvent('download');
      await page.evaluate(()=>{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(record);link.download='movie.webm';link.click();
      });
      await (await ready).saveAs(file);
      await sample();
    }finally{clearInterval(timer);}
    report.chromium=browser.version();
    report.input='1280x720 tour.cjs JPEGs, 1440 frames repeated, canvas upscale, software encoding';
    report.rssMiB=memory.length?{start:memory[0],peak:Math.max(...memory),end:memory.at(-1),samples:memory.length}:null;
  }finally{
    await browser.close();
    server.close();
  }
  assert.equal((await fs.stat(file)).size,report.bytes);
  const params={encoding:'utf8',maxBuffer:4*1024*1024};
  const streams=JSON.parse(execFileSync(process.env.FFPROBE??'ffprobe',['-v','error','-count_packets','-show_streams','-show_format','-of','json',file],params));
  const video=streams.streams.find(s=>s.codec_type==='video'),audio=streams.streams.find(s=>s.codec_type==='audio');
  assert.equal(video.width,width);assert.equal(video.height,height);assert.equal(Number(video.nb_read_packets),seconds*fps);
  assert.equal(audio.codec_name,'opus');assert.equal(audio.channels,2);
  assert(Math.abs(Number(streams.format.duration)-seconds)<.01);
  const progress=execFileSync(process.env.FFMPEG??'ffmpeg',['-v','error','-xerror','-progress','pipe:1','-threads','4','-i',file,
    '-map','0:v','-map','0:a','-fps_mode','passthrough','-f','null','-'],params);
  const decoded=Number([...progress.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1]);
  assert.equal(decoded,seconds*fps);
  report.decoded={width,height,frames:decoded,duration:Number(streams.format.duration),video:video.codec_name,audio:audio.codec_name};
  console.log(report);
  await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
}
check().catch(error=>{console.error(error);process.exitCode=1;});
