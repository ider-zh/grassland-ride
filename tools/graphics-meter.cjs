// Logical bytes requested from the browser graphics API, minus explicit
// releases. This test-only probe cannot see driver padding, compression,
// caches, swapchain images or physical VRAM. It holds no geometry alive.
module.exports=function installMeter(){
  const totals={buffers:0,textures:0,renderbuffers:0,unsupported:0}
  const bytes=new WeakMap()
  function allocate(o,key,n){
    if(!o)return
    if(!Number.isFinite(n)||n<0){totals.unsupported++;return}
    totals[key]+=n-(bytes.get(o)||0)
    if(n)bytes.set(o,n);else bytes.delete(o)
  }
  function levels(w,h,l,b){
    if(!b){totals.unsupported++;return 0}
    let size=0
    for(let i=0;i<l;i++)size+=Math.max(1,w>>i)*Math.max(1,h>>i)*b
    return size
  }
  function wrap(proto,name,after){
    const original=proto?.[name]
    if(!original)return
    proto[name]=function(...args){
      const result=original.apply(this,args)
      after.call(this,result,...args)
      return result
    }
  }
  const g=globalThis.WebGL2RenderingContext?.prototype
  if(g){
    const formats=new Map()
    for(const [size,names] of [
      [1,['R8','RED']], [2,['RG8','R16F','RG','DEPTH_COMPONENT16']],
      [3,['RGB8','SRGB8','RGB']], [4,['RGB10_A2','RGBA8','SRGB8_ALPHA8','RGBA','RG16F','R32F','DEPTH_COMPONENT24',
        'DEPTH_COMPONENT32F','DEPTH24_STENCIL8','DEPTH_STENCIL','DEPTH_COMPONENT','R11F_G11F_B10F']],
      [6,['RGB16F']], [8,['RGBA16F','RG32F','DEPTH32F_STENCIL8']], [12,['RGB32F']], [16,['RGBA32F']]])
      for(const name of names)if(g[name]!==undefined)formats.set(g[name],size)
    const buffers=new Map(),textures=new Map()
    let active=0,render=null
    const binding=target=>active*65536+(target>=g.TEXTURE_CUBE_MAP_POSITIVE_X&&target<=g.TEXTURE_CUBE_MAP_NEGATIVE_Z?g.TEXTURE_CUBE_MAP:target)
    wrap(g,'bindBuffer',(_,t,b)=>buffers.set(t,b))
    wrap(g,'bufferData',(_,t,value,usage,offset=0,count=0)=>{
      const stride=value?.BYTES_PER_ELEMENT??1
      allocate(buffers.get(t),'buffers',typeof value==='number'?value:count?stride*count:value.byteLength-stride*offset)
    })
    wrap(g,'deleteBuffer',(_,o)=>allocate(o,'buffers',0))
    wrap(g,'bindRenderbuffer',(_,t,b)=>{render=b})
    wrap(g,'renderbufferStorage',(_,t,f,w,h)=>allocate(render,'renderbuffers',levels(w,h,1,formats.get(f))))
    wrap(g,'renderbufferStorageMultisample',(_,t,s,f,w,h)=>allocate(render,'renderbuffers',levels(w,h,1,formats.get(f))*Math.max(1,s)))
    wrap(g,'deleteRenderbuffer',(_,o)=>allocate(o,'renderbuffers',0))
    wrap(g,'activeTexture',(_,u)=>{active=u-g.TEXTURE0})
    wrap(g,'bindTexture',(_,t,b)=>textures.set(binding(t),b))
    wrap(g,'texStorage2D',(_,t,l,f,w,h)=>allocate(textures.get(binding(t)),'textures',levels(w,h,l,formats.get(f))*(t===g.TEXTURE_CUBE_MAP?6:1)))
    wrap(g,'texStorage3D',(_,t,l,f,w,h,d)=>allocate(textures.get(binding(t)),'textures',levels(w,h,l,formats.get(f))*d))
    wrap(g,'texImage2D',(_,t,l,f,w,h,source)=>{
      if(l!==0)return
      if(typeof source!=='number'){w=source.width;h=source.height}
      allocate(textures.get(binding(t)),'textures',levels(w,h,1,formats.get(f))*(t>=g.TEXTURE_CUBE_MAP_POSITIVE_X&&t<=g.TEXTURE_CUBE_MAP_NEGATIVE_Z?6:1))
    })
    wrap(g,'deleteTexture',(_,o)=>allocate(o,'textures',0))
  }
  wrap(globalThis.GPUDevice?.prototype,'createBuffer',b=>allocate(b,'buffers',b.size))
  wrap(globalThis.GPUBuffer?.prototype,'destroy',function(){allocate(this,'buffers',0)})
  wrap(globalThis.GPUDevice?.prototype,'createTexture',t=>{
    const format=t.format.replace(/-srgb$/,'')
    const fixed={depth16unorm:2,depth24plus:4,'depth24plus-stencil8':4,depth32float:4,rgb10a2unorm:4,rg11b10ufloat:4}
    const match=format.match(/^(rgba|bgra|rg|r)(8|16|32)/)
    const b=match?match[1].length*Number(match[2])/8:fixed[format]
    allocate(t,'textures',levels(t.width,t.height,t.mipLevelCount,b)*t.sampleCount*t.depthOrArrayLayers)
  })
  wrap(globalThis.GPUTexture?.prototype,'destroy',function(){allocate(this,'textures',0)})
  globalThis.readAllocationTotals=()=>({...totals,total:totals.buffers+totals.textures+totals.renderbuffers})
}
