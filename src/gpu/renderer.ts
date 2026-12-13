import * as T from 'three'
import {layout,sceneBuffers} from './geometry.js'
import {createPost} from './post.js'
import {fitCascade,shadowTiers} from '../range-shadow.js'
import {createAtmosphere} from '../sky.js'
import {pools,isWet} from '../route.js'
import type {Renderer} from '../stage.js'
import world from './world.wgsl?raw'
import sky from './sky.wgsl?raw'

// The offscreen passes use the same Three scene as WebGL, with a different
// view/projection per pass. Align every dynamic uniform offset to 256 bytes.
const stride=1280, words=stride/4
function pipelines(device:GPUDevice,module:GPUShaderModule){
  const vertex=GPUShaderStage.VERTEX,fragment=GPUShaderStage.FRAGMENT
  const globals=device.createBindGroupLayout({entries:[
    {binding:0,visibility:vertex|fragment,buffer:{type:'uniform',hasDynamicOffset:true}},
    ...[1,2].map(binding=>({binding,visibility:vertex,buffer:{type:'read-only-storage' as const}}))
  ]})
  const environment=device.createBindGroupLayout({entries:[
    {binding:0,visibility:fragment,texture:{sampleType:'depth',viewDimension:'2d-array'}},
    {binding:1,visibility:fragment,sampler:{type:'comparison'}},
    {binding:2,visibility:fragment,texture:{}},{binding:3,visibility:fragment,sampler:{}}
  ]})
  const surface=device.createBindGroupLayout({entries:[
    {binding:0,visibility:fragment,texture:{}},{binding:1,visibility:fragment,sampler:{}}
  ]})
  const basic=device.createPipelineLayout({bindGroupLayouts:[globals]})
  const depth:GPUDepthStencilState={format:'depth32float',depthWriteEnabled:true,depthCompare:'less-equal'}
  const cast=device.createRenderPipeline({layout:basic,vertex:{module,entryPoint:'castShadow',buffers:[layout]},
    depthStencil:{...depth,depthBias:2,depthBiasSlopeScale:1.2}})
  const dome=device.createRenderPipeline({layout:basic,vertex:{module,entryPoint:'skyVertex'},
    fragment:{module,entryPoint:'skyFragment',targets:[{format:'rgba16float'}]},depthStencil:{...depth,depthWriteEnabled:false}})
  const paint=device.createRenderPipeline({
    layout:device.createPipelineLayout({bindGroupLayouts:[globals,environment,surface]}),
    vertex:{module,entryPoint:'worldVertex',buffers:[layout]},
    fragment:{module,entryPoint:'worldFragment',targets:[{format:'rgba16float',
      blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]},
    depthStencil:depth})
  return {cast,dome,paint,globals,environment,surface}
}
export async function tryGPU(canvas:HTMLCanvasElement,scene:T.Scene,camera:T.PerspectiveCamera,horse:T.Group,explicit:boolean):Promise<Renderer|null>{
  if(!navigator.gpu)return null
  let device:GPUDevice|undefined
  try{
    const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
    if(!adapter||(!explicit&&adapter.info?.isFallbackAdapter))return null
    device=await adapter.requestDevice()
    device.pushErrorScope('validation')
    const module=device.createShaderModule({label:'Snowline world',code:world+'\n'+sky})
    const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
    if(errors.length)throw Error(errors.map(m=>m.lineNum+' '+m.message).join('\n'))
    const format=navigator.gpu.getPreferredCanvasFormat()
    const passes=pipelines(device,module),post=createPost(device,format)
    const problem=await device.popErrorScope()
    if(problem)throw Error(problem.message)
    const context=canvas.getContext('webgpu')
    if(!context)throw Error('WebGPU presentation unavailable')
    context.configure({device,format,alphaMode:'opaque'})
    void device.lost.then(({reason})=>{
      if(reason==='destroyed')return
      const url=new URL(location.href);url.searchParams.set('renderer','webgl2');location.replace(url)
    })
    return renderWorld(device,context,passes,post,canvas,scene,camera,horse,adapter.info?.isFallbackAdapter??false)
  }catch(e){
    device?.destroy()
    console.warn('WebGPU 初始化失败，切换 WebGL 2',e)
    return null
  }
}
function renderWorld(device:GPUDevice,context:GPUCanvasContext,passes:ReturnType<typeof pipelines>,post:ReturnType<typeof createPost>,
  canvas:HTMLCanvasElement,scene:T.Scene,camera:T.PerspectiveCamera,horse:T.Group,software:boolean):Renderer{
  const buffers=sceneBuffers(device,passes.surface),atmosphere=createAtmosphere()
  const frame=new Float32Array(words*5)
  const constants=device.createBuffer({size:frame.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  const uniform=device.createBindGroup({layout:passes.globals,entries:[
    {binding:0,resource:{buffer:constants,size:stride}},{binding:1,resource:{buffer:buffers.instanceBuffer}},
    {binding:2,resource:{buffer:buffers.bones}}]})
  function texture(width:number,height:number,format:GPUTextureFormat,layers=1){
    return device.createTexture({size:[width,height,layers],format,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
  }
  const atlas=texture(1024,1024,'depth32float',3),reflection=texture(640,360,'rgba16float'),zMirror=texture(640,360,'depth32float')
  const empty=texture(1,1,'rgba16float')
  const layers=[0,1,2].map(baseArrayLayer=>atlas.createView({baseArrayLayer,arrayLayerCount:1,dimension:'2d'}))
  const shadowSampler=device.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})
  const linear=device.createSampler({minFilter:'linear',magFilter:'linear'})
  const environment=(mirror:GPUTexture)=>device.createBindGroup({layout:passes.environment,entries:[
    {binding:0,resource:atlas.createView({dimension:'2d-array'})},{binding:1,resource:shadowSampler},
    {binding:2,resource:mirror.createView()},{binding:3,resource:linear}]})
  const normal=environment(reflection),reflected=environment(empty)
  const mirror=camera.clone(),sun=new T.DirectionalLight()
  const forward=new T.Vector3(),point=new T.Vector3(),vp=new T.Matrix4(),inverse=new T.Matrix4()
  const waters=pools.map(([x,s,w,h])=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({transparent:true}))
    mesh.userData.lake=true;mesh.position.x=x;mesh.rotation.x=-Math.PI/2;scene.add(mesh)
    return {mesh,s,h}
  })
  const flame=scene.getObjectByProperty('isPointLight',true)
  let width=1,height=1,ratio=1,index=0,stamp=0,previous=-1,cascades=0,wet=false
  let color=texture(1,1,'rgba16float'),depth=texture(1,1,'depth32float')
  function resize(){
    const w=Math.max(1,Math.floor(width*ratio)),h=Math.max(1,Math.floor(height*ratio))
    if(color.width===w&&color.height===h)return
    canvas.width=w;canvas.height=h
    color.destroy();depth.destroy()
    color=texture(w,h,'rgba16float');depth=texture(w,h,'depth32float')
  }
  function reset(){
    post.reset();index=stamp=0;previous=-1
    for(let i=156;i<260;i+=4)frame.set([0,0,-100,0],i)
  }
  reset()
  function view(c:T.Camera,slot:number){
    c.updateMatrixWorld()
    vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    const start=slot*words
    if(slot)frame.copyWithin(start,0,words)
    vp.toArray(frame,start);inverse.copy(vp).invert().toArray(frame,start+16)
    c.position.toArray(frame,start+96)
    if(slot===1)vp.toArray(frame,80)
    if(slot>=2)vp.toArray(frame,32+(slot-2)*16)
  }
  return {backend:'WebGPU',software,reset,
    getPixelRatio:()=>ratio,getSize:target=>target.set(width,height),
    setPixelRatio(r){ratio=r;resize()},setSize(w,h){width=w;height=h;resize()},
    contact(t,speed,feet,distance){
      if(t-previous>=.18){frame.set([horse.position.x,distance,t,1],196+4*(stamp++%16));previous=t}
      for(const {impact,sole} of feet)if(impact&&isWet(sole.y,-sole.z)){
        frame.set([sole.x,-sole.z,t,Math.min(.95,.34+speed*.105)],156+4*(index++%10))
      }
    },
    draw(s,t,speed,hour,options,cut){
      const quality=options.quality??1
      cascades=quality+1
      wet=false
      for(const lake of waters){
        lake.mesh.position.z=s-lake.s
        lake.mesh.visible=Math.abs(lake.mesh.position.z)<lake.h*.5+106
        wet ||= lake.mesh.visible
      }
      buffers.collect(scene,camera)
      const a=atmosphere(hour,t,s,options.weather)
      frame[99]=t;a.sunDir.toArray(frame,100);frame[103]=a.sunPower
      a.zenith.toArray(frame,104);frame[107]=a.night;a.horizon.toArray(frame,108);frame[111]=a.cloud
      a.lit.toArray(frame,112);frame[115]=a.bow;a.shade.toArray(frame,116);frame[119]=a.haze
      a.hazeColor.toArray(frame,120);frame[123]=a.fogDensity
      frame.set([a.rain,a.snow,a.wind,a.clock],124);horse.position.toArray(frame,128)
      frame.set([s,color.width,color.height,quality,cascades],131)
      a.sunColor.toArray(frame,136);a.hemiColor.toArray(frame,140);frame[143]=a.hemiPower;a.groundColor.toArray(frame,144)
      if(flame instanceof T.PointLight){flame.getWorldPosition(point).toArray(frame,148);frame[151]=flame.visible?flame.intensity:0}
      const {ends}=shadowTiers[quality];frame.set(ends,152)
      view(camera,0);camera.getWorldDirection(forward)
      for(let i=0;i<cascades;i++){
        fitCascade(camera,sun,i===0?camera.near:ends[i-1]*.9,ends[i],a.sunDir,s,atlas.width)
        const light=sun.shadow.camera
        light.position.copy(sun.position);light.lookAt(sun.target.position)
        view(light,i+2)
      }
      if(wet){
        mirror.copy(camera);mirror.position.y*=-1;forward.y*=-1
        mirror.lookAt(point.copy(mirror.position).add(forward));view(mirror,1)
        frame[words+132]=reflection.width;frame[words+133]=reflection.height
      }
      device.queue.writeBuffer(constants,0,frame)
      const encoder=device.createCommandEncoder()
      const z=(view:GPUTextureView):GPURenderPassDepthStencilAttachment=>({view,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'})
      for(let i=0;i<cascades;i++){
        const pass=encoder.beginRenderPass({label:'Cascade '+i,colorAttachments:[],depthStencilAttachment:z(layers[i])})
        pass.setPipeline(passes.cast);pass.setBindGroup(0,uniform,[stride*(i+2)])
        buffers.draw(pass,'shadow');pass.end()
      }
      function paint(target:GPUTexture,zbuffer:GPUTexture,slot:number){
        const pass=encoder.beginRenderPass({label:slot?'Reflection':'Landscape',colorAttachments:[
          {view:target.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}],depthStencilAttachment:z(zbuffer.createView())})
        pass.setPipeline(passes.dome);pass.setBindGroup(0,uniform,[stride*slot]);pass.draw(3)
        pass.setPipeline(passes.paint);pass.setBindGroup(1,slot?reflected:normal)
        buffers.draw(pass,slot?'mirror':'main');pass.end()
      }
      if(wet)paint(reflection,zMirror,1)
      paint(color,depth,0)
      const auto=-point.copy(horse.position).setY(horse.position.y+1.75).applyMatrix4(camera.matrixWorldInverse).z
      const params={...options,camera,t,s,speed,focus:options.focus||Math.max(.6,auto),cut,night:a.night,horse,mistColor:a.hazeColor}
      post.draw(encoder,context.getCurrentTexture().createView(),color,depth,params)
      device.queue.submit([encoder.finish()])
    },
    inspect(){return {...buffers.inspect(),...post.inspect(),cascades,reflection:wet}},
    dispose(){post.dispose();buffers.dispose();constants.destroy();context.unconfigure()
      for(const tex of [atlas,empty,color,depth,zMirror,reflection])tex.destroy()
      sun.dispose();device.destroy()
    }
  }
}
