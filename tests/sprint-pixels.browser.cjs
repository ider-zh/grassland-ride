// Compare the same world step and camera twice, changing only the public
// shutter slider. The screenshot comes directly from the game's draw call.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs'),path=require('node:path');

async function run(){
  const gpu=process.env.RENDERER==='webgpu',out=process.env.SPRINT_PROOFS;
  if(out)fs.mkdirSync(out,{recursive:true});
  const args=gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
    process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.CHROME,args});
  const url=new URL(process.env.RIDE_URL||pathToFileURL('风过雪岭.html').href);
  url.search='?scene=sprint&capture&inspect&renderer='+(gpu?'webgpu':'webgl2');
  try{
    const width=Number(process.env.WIDTH||(gpu?864:1280)),height=width*9/16;
    const page=await browser.newPage({viewport:{width,height}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message.slice(0,260)));
    page.on('console',m=>{if(m.type()==='error'||/validation error|初始化失败/i.test(m.text()))errors.push(m.text().slice(0,260))});
    const get=async(blur)=>{
      await page.goto(url.href);
      await page.waitForFunction(()=>window.rideInspect);
      await page.evaluate(async blur=>{
        const field=document.querySelector('#blur');
        field.value=String(blur);
        field.dispatchEvent(new Event('change'));
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      },blur);
      await page.keyboard.press('Shift');
      const {frame,snapshot,graphics,backend}=await page.evaluate(()=>{
        rideInspect.advance(83/60,true);
        rideInspect.advance(1/60,true);
        return {frame:document.querySelector('#view').toDataURL('image/png').split(',')[1],
          snapshot:rideInspect.snapshot(),graphics:rideInspect.graphics(),backend:rideInspect.state().backend};
      });
      assert.deepEqual(errors,[]);
      assert.equal(backend,gpu?'WebGPU':'WebGL 2');
      assert.equal(graphics.motion.strength,blur);
      const png=Buffer.from(frame,'base64');
      assert(png.length>40000,'blank capture');
      if(out)fs.writeFileSync(path.join(out,blur?'motion-on.png':'motion-off.png'),png);
      return {frame,snapshot};
    };
    const off=await get(0),on=await get(1);
    assert.deepEqual(off.snapshot,on.snapshot,'the slider must not alter the pose or the camera');
    const result=await page.evaluate(async([a,b])=>{
      async function read(data){
        const image=new Image();
        image.src='data:image/png;base64,'+data;
        await image.decode();
        const {width:w,height:h}=image;
        const ctx=new OffscreenCanvas(w,h).getContext('2d');
        ctx.drawImage(image,0,0);
        return {w,h,p:ctx.getImageData(0,0,w,h).data};
      }
      const {w,h,p}=await read(a),q=(await read(b)).p;
      function zone(inRegion){
        let diff=0,pixels=0,changed=0,raw=0,blurred=0;
        const grad=(data,i)=>Math.abs(data[i]-data[i-4])+Math.abs(data[i]-data[i-w*4]);
        for(let y=1;y<h;y++)for(let x=1;x<w;x++){
          if(!inRegion(x/w,y/h))continue;
          const i=(y*w+x)*4;
          const delta=(Math.abs(p[i]-q[i])+Math.abs(p[i+1]-q[i+1])+Math.abs(p[i+2]-q[i+2]))/3;
          pixels++;diff+=delta;if(delta>2)changed++;
          raw+=grad(p,i+1);blurred+=grad(q,i+1);
        }
        return {pixels,mae:diff/pixels,changed:changed/pixels,contrast:blurred/Math.max(1,raw)};
      }
      return {w,h,verge:zone((x,y)=>(x<.25||x>.75)&&y>.53&&y<.84),
        subject:zone((x,y)=>x>.48&&x<.521&&y>.435&&y<.59),sky:zone((x,y)=>y<.13)};
    },[off.frame,on.frame]);
    console.log(JSON.stringify({backend:gpu?'WebGPU':'WebGL 2',...result}));
    assert(result.verge.mae>2&&result.verge.changed>.18);
    assert(result.verge.contrast<.85,'near grass should lose high-frequency detail');
    assert(result.subject.mae<.4&&result.sky.mae<.4,'protect the mounted subject and the sky');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
