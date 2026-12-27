import * as T from 'three'

// One packed description for static art, skinned actors and procedural tiles.
// Instancing and skinning are GPU operations; dynamic vertices upload only
// after Three has incremented a buffer's version.
export const layout:GPUVertexBufferLayout={arrayStride:48,attributes:[
  {shaderLocation:0,offset:0,format:'float32x3'},
  {shaderLocation:1,offset:12,format:'snorm8x4'},
  {shaderLocation:2,offset:16,format:'unorm8x4'},
  {shaderLocation:3,offset:20,format:'float32x2'},
  {shaderLocation:4,offset:28,format:'float32x3'},
  {shaderLocation:5,offset:40,format:'uint8x4'},
  {shaderLocation:6,offset:44,format:'unorm8x4'}
]}
interface Geometry {
  vertex:GPUBuffer;index?:GPUBuffer;capacity:number;version:string
}
type Draw={geo:Geometry;map:GPUBindGroup;first:number;instances:number;count:number;start:number;
  casts:boolean;reflect:boolean;transparent:boolean;water:boolean}
const colorByte=(x:number)=>Math.max(0,Math.min(255,Math.round(x*255)))
const nbyte=(x:number)=>Math.round(T.MathUtils.clamp(x,-1,1)*127)&255
const version=(a:T.BufferAttribute|T.InterleavedBufferAttribute)=>a instanceof T.InterleavedBufferAttribute?a.data.version:a.version
const white=new T.Color(1,1,1)
export function sceneBuffers(device:GPUDevice,textureLayout:GPUBindGroupLayout){
  const cache=new Map<T.BufferGeometry,Geometry>()
  const textures=new Map<T.Texture,{group:GPUBindGroup;texture:GPUTexture}>()
  const instances=new Float32Array(28*65536)
  const joints=new Float32Array(16*4096)
  const instanceBuffer=device.createBuffer({label:'World transforms',size:instances.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
  const bones=device.createBuffer({label:'Posed joints',size:joints.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})
  const fallback=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
  const model=new T.Matrix4(),bone=new T.Matrix4(),tint=new T.Color(),frustum=new T.Frustum()
  const packets:Draw[]=[],reflected=new T.Frustum()
  let first=0,boneCount=0,uploaded=0
  function textureGroup(key:T.Texture){
    const stored=textures.get(key)
    if(stored)return stored.group
    const source:unknown=key.image
    const bitmap=source instanceof HTMLCanvasElement||source instanceof HTMLImageElement||source instanceof ImageBitmap
    const width=bitmap?source.width:1,height=bitmap?source.height:1
    const texture=device.createTexture({label:'Surface '+key.id,size:[width,height],
      format:'rgba8unorm-srgb',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT})
    if(bitmap)device.queue.copyExternalImageToTexture({source,flipY:key.flipY},{texture},[width,height])
    else device.queue.writeTexture({texture},new Uint8Array([255,255,255,255]),{},[1,1])
    const group=device.createBindGroup({layout:textureLayout,entries:[{binding:0,resource:texture.createView()},{binding:1,resource:sampler}]})
    textures.set(key,{group,texture})
    function free(){texture.destroy();textures.delete(key);key.removeEventListener('dispose',free)}
    key.addEventListener('dispose',free)
    return group
  }
  function geometry(g:T.BufferGeometry){
    const a=g.attributes
    const count=a.position.count
    let geo=cache.get(g)
    if(!geo){
      const vertex=device.createBuffer({size:count*48,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST})
      const index=g.index?device.createBuffer({size:g.index.count*4,usage:GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST}):undefined
      geo={vertex,index,capacity:g.index?.count??count,version:''}
      cache.set(g,geo)
      function free(){vertex.destroy();index?.destroy();cache.delete(g);g.removeEventListener('dispose',free)}
      g.addEventListener('dispose',free)
    }
    const stamp=Object.values(a).map(version).join(',')+';'+(g.index?.version??-1)
    if(geo.version===stamp)return geo
    geo.version=stamp
    const data=new ArrayBuffer(count*48),values=new Float32Array(data),bytes=new Uint8Array(data)
    const {position:p,normal:n,color:c,uv,track,verge,spur,flex,skinIndex:si,skinWeight:sw}=a
    for(let v=0,k=0,j=0;v<count;v++,k+=12,j+=48){
      values[k]=p.getX(v);values[k+1]=p.getY(v);values[k+2]=p.getZ(v)
      bytes[j+12]=n?nbyte(n.getX(v)):0;bytes[j+13]=n?nbyte(n.getY(v)):127;bytes[j+14]=n?nbyte(n.getZ(v)):0
      bytes[j+16]=c?colorByte(c.getX(v)):255;bytes[j+17]=c?colorByte(c.getY(v)):255;bytes[j+18]=c?colorByte(c.getZ(v)):255
      bytes[j+19]=c?.itemSize===4?colorByte(c.getW(v)):255
      if(uv){values[k+5]=uv.getX(v);values[k+6]=uv.getY(v)}
      if(track){values[k+7]=track.getX(v);values[k+8]=verge.getX(v);values[k+9]=spur.getX(v)}
      if(flex)values[k+7]=flex.getX(v)
      if(si&&sw)for(let z=0;z<4;z++){
        bytes[j+40+z]=si.getComponent(v,z)
        bytes[j+44+z]=colorByte(sw.getComponent(v,z))
      }
    }
    device.queue.writeBuffer(geo.vertex,0,data);uploaded+=data.byteLength
    if(geo.index&&g.index)device.queue.writeBuffer(geo.index,0,new Uint32Array(g.index.array))
    return geo
  }
  function collect(scene:T.Scene,camera:T.PerspectiveCamera,mirror?:T.PerspectiveCamera){
    scene.updateMatrixWorld();camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(model.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if(mirror)reflected.setFromProjectionMatrix(model.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse))
    first=boneCount=uploaded=packets.length=0
    scene.traverseVisible(o=>{
      if(!(o instanceof T.Mesh)||o.material instanceof T.ShaderMaterial)return
      const object:T.Mesh=o
      const material=Array.isArray(object.material)?object.material[0]:object.material
      if(!material?.visible)return
      const g=object.geometry,inst=o instanceof T.InstancedMesh?o:null
      const count=inst?inst.count:1
      if(!count||!g.drawRange.count||!g.attributes.position?.count)return
      if(object.frustumCulled&&!object.castShadow&&!frustum.intersectsObject(object)&&
        !(mirror&&o.layers.isEnabled(1)&&reflected.intersectsObject(object)))return
      const geo=geometry(g)
      const base=boneCount
      let skinned=false
      if(o instanceof T.SkinnedMesh){
        o.skeleton.update()
        const jointsCount=o.skeleton.bones.length
        if((boneCount+jointsCount)*16>joints.length)throw Error('WebGPU joint pool exceeded')
        for(let i=0;i<jointsCount;i++){
          bone.fromArray(o.skeleton.boneMatrices,i*16).multiply(o.bindMatrix).premultiply(o.bindMatrixInverse)
          bone.toArray(joints,boneCount++*16)
        }
        skinned=true
      }
      const albedo=material instanceof T.MeshBasicMaterial||material instanceof T.MeshLambertMaterial||material instanceof T.MeshStandardMaterial?material.color:white
      const map='map' in material&&material.map instanceof T.Texture?material.map:fallback
      const standard=material instanceof T.MeshStandardMaterial?material:null
      const lightless=material instanceof T.MeshBasicMaterial
      // Only the scenery batches marked by sightline can obscure the saddle.
      // Skinning alone cannot distinguish the cast: reins, eyes and scarves
      // are separate rigid or simulated meshes.
      const kind=object.userData.beacon?9:object.userData.highland?6:object.userData.horizon?7:
        object.userData.meltwater?8:object.userData.lake?3:object.userData.sunflower?10:g.attributes.track?1:g.attributes.flex?2:lightless?4:object.userData.roadside?5:0
      if((first+count)*28>instances.length)throw Error('WebGPU instance pool exceeded')
      for(let i=0;i<count;i++){
        const offset=(first+i)*28
        if(inst){
          inst.getMatrixAt(i,model);model.premultiply(o.matrixWorld)
          if(inst.instanceColor){inst.getColorAt(i,tint);tint.multiply(albedo)}else tint.copy(albedo)
        }else{model.copy(o.matrixWorld);tint.copy(albedo)}
        model.toArray(instances,offset)
        tint.toArray(instances,offset+16);instances[offset+19]=material.opacity
        instances[offset+20]=kind;instances[offset+21]=standard?.roughness??.92
        instances[offset+22]=standard?.metalness??0;instances[offset+23]=skinned?base+1:0
        instances[offset+24]=material.vertexColors?1:0
        instances[offset+25]=map!==fallback?1:0
        instances[offset+26]=object.receiveShadow?1:0
        instances[offset+27]=material.side===T.DoubleSide?1:0
      }
      packets.push({geo,map:textureGroup(map),first,instances:count,count:Math.min(geo.capacity-g.drawRange.start,g.drawRange.count),
        start:g.drawRange.start,casts:o.castShadow,reflect:o.layers.isEnabled(1),transparent:material.transparent,water:kind===3})
      first+=count
    })
    packets.sort((a,b)=>Number(a.transparent)-Number(b.transparent)||Number(a.water)-Number(b.water))
    device.queue.writeBuffer(instanceBuffer,0,instances,0,first*28)
    if(boneCount)device.queue.writeBuffer(bones,0,joints,0,boneCount*16)
  }
  function draw(pass:GPURenderPassEncoder,mode:'shadow'|'mirror'|'main'){
    for(const p of packets){
      if(mode==='shadow'&&!p.casts||mode==='mirror'&&!p.reflect)continue
      if(mode!=='shadow')pass.setBindGroup(2,p.map)
      pass.setVertexBuffer(0,p.geo.vertex)
      if(p.geo.index){
        pass.setIndexBuffer(p.geo.index,'uint32')
        pass.drawIndexed(p.count,p.instances,p.start,0,p.first)
      }else pass.draw(p.count,p.instances,p.start,p.first)
    }
  }
  return {collect,draw,bones,instanceBuffer,
    inspect:()=>({geometries:cache.size,textures:textures.size,instances:first,joints:boneCount,draws:packets.length,uploaded}),
    dispose(){for(const {texture} of textures.values())texture.destroy()
      for(const {vertex,index} of cache.values()){vertex.destroy();index?.destroy()}
      cache.clear();textures.clear();instanceBuffer.destroy();bones.destroy()
    }
  }
}
