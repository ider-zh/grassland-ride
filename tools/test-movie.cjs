// USE_GL=1 CHROME=... node tools/test-movie.cjs [offline HTML] [output directory]
// MOVIE_CASES=photo,cancel,2160x1,1080x1,720x30,720x60,720x180
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const html=process.argv[2]??'风过雪岭.html';
const out=process.argv[3]??fs.mkdtempSync(path.join(os.tmpdir(),'native-export-'));
const cases=(process.env.MOVIE_CASES??'photo,cancel,2160x1,1080x1,720x30,720x60,720x180').split(',');
const snow=!!process.env.MOVIE_SNOW,ridge=!!process.env.MOVIE_RIDGE,merge=!!process.env.MOVIE_MERGE;
assert([ridge,snow,merge].filter(Boolean).length<=1,'Select one starting scene');
const station=merge?14784:ridge?6042:snow?5430:925,hour=merge?7.32:ridge?18.12:10;
const renderer=process.env.RENDERER??"webgl2";
const fps=Number(process.env.MOVIE_FPS??24);
fs.mkdirSync(out,{recursive:true});
const report={build:digest(html),cases,snow,ridge,merge,station,hour,renderer,fps,results:[],errors:[],complete:false};
const save=()=>fs.writeFileSync(path.join(out,'native.json'),JSON.stringify(report,null,2)+'\n');
const spawn=(file,...options)=>execFileSync(file,options,{maxBuffer:32*1024*1024});
function verify(file,height,seconds){
  const probe=JSON.parse(spawn(process.env.FFPROBE??'ffprobe','-v','error','-show_streams','-show_format','-of','json',file));
  const video=probe.streams.find(x=>x.codec_type==='video'),audio=probe.streams.find(x=>x.codec_type==='audio');
  const {width,height:h}=video;
  assert.equal(height,h);assert.equal(width,height*16/9);
  const ffmpeg=(...args)=>spawn(process.env.FFMPEG??'ffmpeg','-v','error','-xerror','-threads','4','-i',file,...args,'pipe:1');
  // Every decoded frame is downsampled only after decoding the native output.
  const pixels=ffmpeg('-map','0:v','-vf','scale=64:36','-pix_fmt','gray','-fps_mode','passthrough','-f','rawvideo');
  const size=64*36,frames=pixels.length/size;
  assert.equal(frames,seconds?seconds*fps:1);
  const first=pixels.subarray(0,size);
  const contrast=Math.max(...first)-Math.min(...first);
  assert(contrast>20,'Empty image');
  const result={file:path.basename(file),bytes:fs.statSync(file).size,video:video.codec_name,width,height,frames,contrast};
  if(seconds){
    assert.equal(audio.codec_name,'opus');assert.equal(audio.channels,2);
    assert(Math.abs(Number(probe.format.duration)-seconds)<.01);
    const samples=ffmpeg('-map','0:a','-ac','1','-ar','8000','-f','s16le');
    let peak=0;
    for(let i=0;i<samples.length;i+=2)peak=Math.max(peak,Math.abs(samples.readInt16LE(i)));
    assert(peak>1,'Silent movie');
    let motion=0;
    for(let i=0;i<size;i++)motion+=Math.abs(first[i]-pixels[pixels.length-size+i]);
    assert(motion>size,'Frozen movie');
    Object.assign(result,{seconds:Number(probe.format.duration),fps,audio:audio.codec_name,
      audioFrames:samples.length/2,audioPeak:peak,meanStartEndDifference:motion/size});
  }
  return result;
}
async function run(){
  const args=process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
  args.push('--disable-accelerated-video-encode');
  if(renderer==='webgpu')args.push('--enable-unsafe-webgpu','--use-vulkan=swiftshader','--enable-features=Vulkan');
  const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args});
  report.chromium=browser.version();
  try{
    const page=await browser.newPage({acceptDownloads:true,viewport:{width:960,height:540}});
    page.setDefaultTimeout(120000);
    page.on('pageerror',err=>report.errors.push(err.message));
    page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,300));report.errors.push(m.text().slice(0,300));}});
    const key=k=>page.keyboard.press(k),click=s=>page.locator(s).click();
    const tab=async section=>{await key('Tab');await click('.tabs [data-page='+section+']');};
    const state=()=>page.evaluate(()=>{
      const {t,s,gait,meters,path,screening,photo,hour,lensId,recorded}=rideInspect.state();
      const {horse,rider}=rideInspect.motion(),{width,height}=document.querySelector('#view');
      return {t,s,gait,meters,path,screening,photo,hour,lensId,recorded,horse,rider,width,height};
    });
    async function download(button,file){
      const ready=new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>done(Error('Timed out waiting for '+button)),Number(process.env.EXPORT_TIMEOUT_MS??10800000));
        timeout.unref();
        function fail(message){if(message.type()==='error')done(Error(message.text()));}
        function done(value){
          clearTimeout(timeout);
          page.off('console',fail);page.off('download',done);page.off('pageerror',done);
          if(value instanceof Error)reject(value);else resolve(value);
        }
        page.on('console',fail);page.once('download',done);page.once('pageerror',done);
      });
      const [item]=await Promise.all([ready,click(button)]);
      await item.saveAs(file);
    }
    await page.goto(pathToFileURL(html).href+'?inspect&capture&renderer='+renderer);
    await page.waitForFunction(()=>window.rideInspect,null,{timeout:120000});
    report.backend=await page.evaluate(()=>rideInspect.state().backend);
    assert.equal(report.backend,renderer==='webgpu'?'WebGPU':'WebGL 2');
    report.gpu=await page.evaluate(async()=>{
      if(rideInspect.state().backend==='WebGPU'){
        const adapter=await navigator.gpu.requestAdapter();
        return [adapter.info.vendor,adapter.info.architecture,adapter.info.description].join(' ');
      }
      document.querySelector('#view').addEventListener('webglcontextlost',()=>console.error('WebGL context lost'));
      const gl=document.querySelector('#view').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');
      return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    });
    console.log(out,report.chromium,report.gpu);
    if(process.env.LIBGL_ALWAYS_SOFTWARE)assert(/llvmpipe|swiftshader/i.test(report.gpu));
    await key('c');await tab('options');
    await page.selectOption('#tier','0');
    await page.selectOption('#climate','sun');
    await page.evaluate(()=>{
      for(const id of ['bloom','blur']){
        const node=document.getElementById(id);node.value='0';node.dispatchEvent(new Event('change'));
      }
    });
    await click('#apply');await key('w');if(!snow)await key('w');
    await page.evaluate(([at,h])=>{rideInspect.jump(at,h);rideInspect.advance(1);},[snow||ridge||merge?station:960,hour]);
    if(ridge)assert.equal(await page.evaluate(()=>rideInspect.state().chapter),6);
    for(const name of cases){
      const start=Date.now();
      let result;
      if(name==='photo'){
        const file=path.join(out,'native.jpg'),copy=path.join(out,'album.jpg');
        const before=await state();
        await key('p');assert((await state()).photo);
        await page.selectOption('#format','2160');
        await download('#shutter',file);
        await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('已存入'));
        await key('Escape');
        assert.deepEqual(await state(),before);
        await tab('album');
        await page.waitForSelector('#album img');
        const count=await page.evaluate(async()=>{
          const img=document.querySelector('#album img');
          await img.decode();
          if(img.naturalWidth!==3840||img.naturalHeight!==2160)throw Error('Album resolution');
          return new Promise((resolve,reject)=>{
            const open=indexedDB.open('snowline.photos',1);
            open.onerror=()=>reject(open.error);
            open.onsuccess=()=>{
              const db=open.result,q=db.transaction('album').objectStore('album').count();
              q.onsuccess=()=>{db.close();resolve(q.result);};
            };
          });
        });
        assert.equal(count,1);
        await download('#album figure button:first-of-type',copy);
        assert.equal(digest(file),digest(copy));
        await key('Escape');
        result={...verify(file,2160),albumCopies:count,albumIdentical:true};
      }else{
        const [height,seconds]=name==='cancel'?[720,1]:name.split('x').map(Number);
        assert(seconds===1||merge&&seconds===5||[30,60,180].includes(seconds));
        const director=!merge&&seconds!==60;
        await page.evaluate(([seconds,at,h])=>{
          rideInspect.jump(at,h);
          rideInspect.advance(seconds,true);
        },[seconds,station,hour]);
        const before=await state();
        assert(Math.abs(before.recorded-seconds)<.0001,JSON.stringify(before));
        if(merge&&seconds>=5){
          assert.equal(before.path.lap,1)
          assert.equal(before.path.leg,'valley')
          assert(before.s>5320&&before.meters>14800)
        }
        await tab('reel');
        await page.selectOption('#durationPick',String(Math.max(30,seconds)));
        await page.selectOption('#pixels',String(height));
        await page.selectOption('#fps',String(fps));
        await page.selectOption('#edit',director?'director':'rider');
        if(name==='cancel'){
          await click('#encode');
          await page.waitForFunction(()=>document.querySelector('#watch span').textContent.includes('%'));
          assert((await state()).screening);
          await click('#stopScreen');
          await page.waitForFunction(()=>!rideInspect.state().screening);
          result={cancelled:true};
        }else{
          const file=path.join(out,name+'.webm');
          const exportStart=Date.now();
          let previous='';
          const interval=setInterval(async()=>{
            const value=await page.locator('#watch span').textContent().catch(()=>'');
            if(value&&value!==previous){previous=value;console.log(name,value,Math.round((Date.now()-start)/1000)+'s');}
          },20000);
          try{await download('#encode',file);}finally{clearInterval(interval);}
          const exportSeconds=(Date.now()-exportStart)/1000;
          result={...verify(file,height,seconds),director,exportSeconds,at:before.s,lap:before.path.lap};
        }
        assert.deepEqual(await state(),before);
        result.restored=true;
      }
      result.elapsedSeconds=(Date.now()-start)/1000;
      report.results.push(result);
      console.log(name,result);
      save();
      assert.deepEqual(report.errors,[]);
    }
    report.complete=true;
  }catch(error){report.errors.push(String(error));throw error;}finally{save();await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
