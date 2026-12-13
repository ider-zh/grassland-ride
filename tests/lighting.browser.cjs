// Exercise the actual render targets and display curves, including values
// above display white, without a monitor or any game assets.
const {build}=require('esbuild');
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');

async function run(){
  const {outputFiles}=await build({stdin:{resolveDir:process.cwd(),contents:`
    export * as T from 'three'
    export {createPost} from './src/gpu/post.ts'
    export {createShutter} from './src/weather.ts'
    export {createMist} from './src/mist.ts'
  `},bundle:true,globalName:'lighting',format:'iife',loader:{'.wgsl':'text'},write:false});
  const args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--enable-features=Vulkan',
    '--use-angle=swiftshader','--use-vulkan=swiftshader'];
  const browser=await chromium.launch({executablePath:process.env.CHROME,args});
  try{
    const page=await browser.newPage(),errors=[];
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('https://lighting.test/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    await page.goto('https://lighting.test/');
    await page.addScriptTag({content:outputFiles[0].text});
    const data=await page.evaluate(async()=>{
      const {T,createShutter,createPost}=lighting;
      const camera=new T.PerspectiveCamera(48,1,.08,790),horse=new T.Group();
      camera.position.set(0,80,5);camera.updateMatrixWorld();
      const scene=new T.Scene(),sun=new T.DirectionalLight();
      sun.castShadow=true;sun.position.set(4,9,-3);
      scene.add(sun,sun.target,horse);scene.background=new T.Color();
      const renderer=new T.WebGLRenderer({antialias:false});
      renderer.setSize(64,64);renderer.shadowMap.enabled=true;
      const gl=renderer.getContext(),shutter=createShutter(renderer,scene,camera,horse);
      const quality=2,options={quality,bloom:0};
      const sequence=[4,1.1,4,.11,.11,.11,.11,.11];
      const mist=lighting.createMist(),fogColor=new T.Color(.75,.85,1);
      scene.fog=new T.FogExp2(fogColor);
      function setup(i){
        const fog=i===sequence.length-1;
        const s=fog?940:0,t=i*.1;
        if(fog){
          mist.update(0,s,t,quality,1);
          camera.position.copy(mist.uniforms.banks.value[0]);camera.position.z+=14;
        }else camera.position.set(0,80,5);
        camera.updateMatrixWorld();
        return {s,t,weather:fog?'mist':'sun',reset:i>=sequence.length-2};
      }
      const webgl=[];
      for(const [i,value] of sequence.entries()){
        const {s,t,weather,reset}=setup(i);
        if(reset)shutter.reset();
        scene.background.setRGB(value,value,value);
        shutter(s,t,0,{...options,weather});
        const pixel=new Uint8Array(4);
        gl.readPixels(32,32,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        webgl.push(pixel[1]);
      }
      // Move a blocker along the ray to the sun, outside the central camera
      // ray. A cast shadow must darken the center in every slice and overlap.
      camera.position.set(0,80,0);scene.fog=null;scene.background.setRGB(.18,.18,.18);
      const matte=new T.MeshLambertMaterial({color:0xcccccc});
      const panel=new T.Mesh(new T.PlaneGeometry(1,1),matte);
      const blocker=new T.Mesh(new T.BoxGeometry(1,1,1),matte);
      panel.receiveShadow=true;
      sun.intensity=3;sun.target.position.copy(camera.position);
      sun.position.copy(camera.position).add(new T.Vector3(1,.1,1));
      scene.add(panel,blocker,new T.HemisphereLight(0xffffff,0xffffff,.4));
      const shadows=[];
      for(const d of [6,10.5,18,34,74]){
        panel.position.set(0,80,-d);panel.scale.setScalar(.8*d);
        blocker.position.set(.18*d,80+.018*d,-.82*d);blocker.scale.setScalar(.12*d);
        const test=[];
        for(const cast of [false,true]){
          blocker.castShadow=cast;shutter.reset();shutter(0,0,0,options);
          const pixel=new Uint8Array(4);
          gl.readPixels(32,32,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          test.push(pixel[1]);
        }
        shadows.push(test);
      }
      scene.remove(panel,blocker);
      panel.geometry.dispose();blocker.geometry.dispose();matte.dispose();
      const info=shutter.inspect(),glError=gl.getError();
      shutter.dispose();
      const memory={...renderer.info.memory};
      renderer.dispose();

      const adapter=await navigator.gpu.requestAdapter();
      if(!adapter)throw Error('No WebGPU device for the lighting test');
      const device=await adapter.requestDevice();
      device.pushErrorScope('validation');
      const create=(format,usage)=>device.createTexture({format,size:[64,64],usage:GPUTextureUsage.RENDER_ATTACHMENT|usage});
      const color=create('rgba16float',GPUTextureUsage.TEXTURE_BINDING);
      const depth=create('depth32float',GPUTextureUsage.TEXTURE_BINDING);
      const output=create('rgba8unorm',GPUTextureUsage.COPY_SRC);
      const pixels=device.createBuffer({size:256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      const post=createPost(device,'rgba8unorm');
      const webgpu=[];
      for(const [i,value] of sequence.entries()){
        const {s,t,weather,reset}=setup(i);
        if(reset)post.reset();
        const encoder=device.createCommandEncoder();
        encoder.beginRenderPass({colorAttachments:[{view:color.createView(),
          loadOp:'clear',storeOp:'store',clearValue:[value,value,value,1]}],
          depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1}}).end();
        post.draw(encoder,output.createView(),color,depth,{camera,horse,...options,t,s,weather,mistColor:fogColor,speed:0,focus:5,cut:false,night:0});
        encoder.copyTextureToBuffer({texture:output,origin:[32,32]},{buffer:pixels,bytesPerRow:256},[1,1]);
        device.queue.submit([encoder.finish()]);
        await pixels.mapAsync(GPUMapMode.READ);
        webgpu.push(new Uint8Array(pixels.getMappedRange())[1]);
        pixels.unmap();
      }
      post.dispose();pixels.destroy();color.destroy();depth.destroy();output.destroy();
      const validation=await device.popErrorScope();device.destroy();
      if(validation)throw Error(validation.message);
      return {webgl,webgpu,shadows,info,memory,glError};
    });
    console.log(JSON.stringify(data));
    assert.deepEqual(errors,[]);
    for(const [lit,shadow] of data.shadows)assert.ok(lit>shadow+25,'a cascade did not respond to a moving caster');
    assert.equal(data.glError,0);
    assert.equal(data.info.hdr,true);
    assert.equal(data.info.cascades.length,3);
    assert.equal(data.info.ssao.samples,14);
    assert.deepEqual(data.memory,{geometries:0,textures:0});
    for(const [bright,white,repeated,start,mid,end,reset,fog] of [data.webgl,data.webgpu]){
      assert.ok(bright>white+3,'HDR range should survive above display white');
      assert.equal(repeated,bright);
      assert.ok(fog>reset+5,'local mist should scatter light in front of the camera');
      assert.ok(start<mid&&mid<end&&end<reset,'adaptation must be gradual and reset immediately');
    }
    data.webgl.forEach((value,i)=>assert.ok(Math.abs(data.webgpu[i]-value)<=3,'display transforms must agree'));
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
