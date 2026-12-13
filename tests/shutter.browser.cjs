// A calibration target at a known distance. Move the camera parallel to the
// target to measure the trail in screen pixels, including its direction.
const {build}=require('esbuild');
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
async function run(){
  const js=await build({stdin:{resolveDir:process.cwd(),contents:`
    export * as T from 'three'
    export {createShutter} from './src/weather.ts'
    export {createPost} from './src/gpu/post.ts'
  `},bundle:true,globalName:'kit',format:'iife',loader:{'.wgsl':'text'},write:false});
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
    '--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']});
  try{
    const page=await browser.newPage(),errors=[];
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
    await page.route('https://shutter.test/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    await page.goto('https://shutter.test/');
    await page.addScriptTag({content:js.outputFiles[0].text});
    const result=await page.evaluate(async()=>{
      const {T,createShutter,createPost}=kit;
      const width=1024,height=576,range=4,aspect=width/height;
      const camera=new T.PerspectiveCamera(48,aspect,.08,790);
      const horse=new T.Group(),scene=new T.Scene(),sun=new T.DirectionalLight();
      const fogColor=new T.Color(.6,.76,1);
      scene.fog=new T.FogExp2(fogColor);
      horse.position.set(0,80,0);horse.updateMatrixWorld();
      sun.position.set(3,9,1);sun.castShadow=true;
      const marks=new Uint8Array(width*height*4);
      for(let y=0;y<height;y++)for(const x of [56,508])marks.fill(255,(y*width+x)*4,(y*width+x+8)*4);
      const texture=new T.DataTexture(marks,width,height);
      texture.needsUpdate=true;
      const h=2*range*Math.tan(Math.PI*24/180);
      const target=new T.Mesh(new T.PlaneGeometry(h*aspect,h),new T.MeshBasicMaterial({map:texture,toneMapped:false}));
      target.position.y=80;
      scene.add(sun,sun.target,horse,target);
      const move=x=>{camera.position.set(x,80,range);camera.updateMatrixWorld()};
      const options={quality:1,bloom:0,focus:4,night:0,weather:'sun',mistColor:fogColor,horse,camera,cut:false};
      const measure=(pixels)=>{
        const row=Array.from({length:width},(_,i)=>pixels[4*i+1]);
        const bounds=(a,b)=>{
          const indices=[];
          for(let x=a;x<b;x++)if(row[x]>row[a]+20)indices.push(x);
          return [indices[0],indices.at(-1)];
        };
        return {verge:bounds(16,105),center:bounds(470,550)};
      };
      const runs={off:[16,60,1,0],fast:[10.5,60,1,1],slow:[16,30,1,1],sprint:[16,60,1,1],
        high:[16,120,1,1],reverse:[16,60,-1,1],still:[16,60,0,1],seek:[16,2,1,1]};
      const renderer=new T.WebGLRenderer({antialias:false});
      renderer.setSize(width,height);renderer.shadowMap.enabled=true;
      const gl=renderer.getContext(),draw=createShutter(renderer,scene,camera,horse);
      const webgl={},webgpu={};
      for(const [key,[speed,fps,sign,blur]] of Object.entries(runs)){
        draw.reset();move(-sign*speed/fps);draw(0,0,speed,options);
        move(0);draw(0,1/fps,speed,{...options,blur});
        const pixels=new Uint8Array(width*4);
        gl.readPixels(0,height/2,width,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        webgl[key]=measure(pixels);
      }
      draw.dispose();texture.dispose();target.material.dispose();target.geometry.dispose();renderer.dispose();
      const adapter=await navigator.gpu.requestAdapter(),device=await adapter.requestDevice();
      device.pushErrorScope('validation');
      const create=(format,usage)=>device.createTexture({format,size:[width,height],usage});
      const color=create('rgba8unorm',GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING);
      device.queue.writeTexture({texture:color},marks,{bytesPerRow:width*4},[width,height]);
      const depth=create('depth32float',GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING);
      const output=create('rgba8unorm',GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT);
      const pixels=device.createBuffer({size:width*4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      const post=createPost(device,'rgba8unorm');
      const z=(new T.Vector3(0,0,-range).applyMatrix4(camera.projectionMatrix).z+1)/2;
      for(const [key,[speed,fps,sign,blur]] of Object.entries(runs)){
        post.reset();
        for(const t of [0,1/fps]){
          move(t?0:-sign*speed/fps);
          const encoder=device.createCommandEncoder();
          encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:depth.createView(),
            depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:z}}).end();
          post.draw(encoder,output.createView(),color,depth,{...options,speed,blur,t,s:0});
          if(t)encoder.copyTextureToBuffer({texture:output,origin:[0,height/2]},{buffer:pixels,bytesPerRow:4*width},[width,1]);
          device.queue.submit([encoder.finish()]);
        }
        await pixels.mapAsync(GPUMapMode.READ);
        webgpu[key]=measure(new Uint8Array(pixels.getMappedRange()));pixels.unmap();
      }
      const err=await device.popErrorScope();
      post.dispose();pixels.destroy();color.destroy();depth.destroy();output.destroy();device.destroy();
      if(err)throw Error(err.message);
      return {webgl,webgpu};
    });
    console.log(JSON.stringify(result));
    assert.deepEqual(errors,[]);
    for(const r of Object.values(result)){
      for(const sample of Object.values(r))assert.deepEqual(sample.center,[508,515]);
      for(const key of ['off','still','seek'])assert.deepEqual(r[key].verge,[56,63]);
      assert(Math.abs(r.fast.verge[0]-52)<=1);
      for(const key of ['slow','sprint','high']){
        assert(Math.abs(r[key].verge[0]-42)<=1);
        assert.equal(r[key].verge[1],63);
      }
      assert.equal(r.reverse.verge[0],56);
      assert(Math.abs(r.reverse.verge[1]-77)<=1);
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
