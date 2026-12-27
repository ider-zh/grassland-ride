import {tryGPU} from './gpu/renderer.js'
import * as T from 'three'
import {createLand} from './land.js'
import {createSky,conditions} from './sky.js'
import {createShutter,createTrailAir,type ShutterOptions} from './weather.js'
import {createWater} from './water.js'
import {trailDust} from './trail-dust.js'
import {createLife} from './life.js'
import {createCamp} from './camp.js'
import type {Surface} from './model.js'
import type {Foot} from './stride.js'
import type {SeasonMix} from './seasons.js'
import type {Flags} from './ridgeline.js'
import type {BirdSource} from './audio/listener.js'

export interface Renderer extends Surface {
  backend:string
  software:boolean
  reset():void
  draw(s:number,t:number,speed:number,hour:number,options:ShutterOptions,cut:boolean):void
  contact(t:number,speed:number,feet:Foot[],distance:number,birds?:readonly BirdSource[]):void
  inspect():{geometries:number;[key:string]:unknown}
  dispose():void
}

function webgl(canvas:HTMLCanvasElement,scene:T.Scene,camera:T.PerspectiveCamera,horse:T.Group):Renderer{
  const gl=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'})
  gl.outputColorSpace=T.SRGBColorSpace
  gl.shadowMap.enabled=true
  gl.shadowMap.type=T.PCFSoftShadowMap
  const context=gl.getContext()
  const info=context.getExtension('WEBGL_debug_renderer_info')
  const software=!!info&&/swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(
    String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)))
  const shutter=createShutter(gl,scene,camera,horse)
  const water=createWater(scene,gl,horse)
  return {
    backend:'WebGL 2',software,
    getSize:v=>gl.getSize(v),getPixelRatio:()=>gl.getPixelRatio(),
    setSize:(w,h)=>gl.setSize(w,h,false),setPixelRatio:r=>gl.setPixelRatio(r),
    contact:water.contact,
    draw(s,t,speed,hour,options,cut){
      if(cut)shutter.reset()
      water.draw(camera,s,t)
      shutter(s,t,cut?0:speed,options)
    },
    reset(){water.reset();shutter.reset()},
    inspect(){return {...shutter.inspect(),...gl.info.memory,programs:gl.info.programs?.length}},
    dispose(){shutter.dispose();water.dispose();gl.dispose()}
  }
}
function contactShadow(scene:T.Scene){
  const card=document.createElement('canvas');card.width=card.height=128
  const ctx=card.getContext('2d')!,grad=ctx.createRadialGradient(64,64,4,64,64,63)
  grad.addColorStop(0,'rgba(28,24,17,.68)');grad.addColorStop(.48,'rgba(30,30,17,.42)');grad.addColorStop(1,'rgba(40,35,21,0)')
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
  const shadow=new T.Mesh(new T.PlaneGeometry(1.52,2.85),new T.MeshBasicMaterial({map:new T.CanvasTexture(card),
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
  shadow.rotation.x=-Math.PI/2
  const pivot=new T.Group();pivot.add(shadow);scene.add(pivot)
  return (horse:T.Group,water:boolean)=>{
    pivot.position.copy(horse.position);pivot.position.x+=.09;pivot.position.y+=.052;pivot.position.z=.03
    pivot.rotation.copy(horse.rotation);shadow.material.opacity=water?.46:.82
  }
}

export async function createStage(canvas:HTMLCanvasElement,horse:T.Group){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.08,8192)
  scene.add(horse)
  const sky=createSky(scene),land=createLand(scene),life=createLife(scene),camp=createCamp(scene)
  const air=createTrailAir(scene),shadow=contactShadow(scene),dust=trailDust(scene)
  const requested=new URLSearchParams(location.search).get('renderer')
  const gpu=requested==='webgl2'?null:await tryGPU(canvas,scene,camera,horse,requested==='webgpu')
  const renderer=gpu??webgl(canvas,scene,camera,horse)
  const step=(dt:number,t:number,s:number,speed:number,hour:number,density:number,feet:Foot[],water:boolean,cue:number,climate:ReturnType<typeof conditions>,tones:SeasonMix)=>{
    shadow(horse,water)
    air(dt,t,s,speed,feet,horse.position.x,tones,climate.wind)
    dust.step(t,s,speed,feet,{yaw:horse.rotation.y,cue,water,rain:climate.rain,snow:climate.snow,hour})
    land.prepare(s,horse.position.x,t)
    life(t,s,horse.position.x,hour,density,speed,Math.max(tones[3],climate.snow))
    renderer.contact(t,speed,feet,s,life.sources().birds)
  }
  function render(s:number,t:number,hour:number,speed:number,density:number,options:ShutterOptions,cut:boolean,flags?:Flags){
    dust.draw(camera)
    const {rain,wind}=conditions(options.mark??s,options.weather,options.elapsed??t,options.season)
    land(s,t,density,horse.position.x,rain,wind,hour,options.season,options.elapsed??t)
    const lighting=sky(hour,t,s,camera,horse.position,options)
    camp(s,t,horse.position.x,flags);renderer.draw(s,t,speed,hour,{...options,lighting},cut)
  }
  function reset(){land.reset();air.reset();dust.reset();renderer.reset();life.restore();camp.restore()}
  function dispose(){
    const resources=new Set<T.BufferGeometry|T.Material|T.Texture|T.Skeleton|T.InstancedMesh>()
    scene.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      resources.add(o.geometry)
      const materials:T.Material[]=Array.isArray(o.material)?o.material:[o.material]
      for(const mat of materials){
        resources.add(mat)
        for(const property of Object.values(mat))if(property instanceof T.Texture)resources.add(property)
      }
      if(o instanceof T.InstancedMesh)resources.add(o)
      if(o instanceof T.SkinnedMesh)resources.add(o.skeleton)
    })
    for(const item of resources)item.dispose()
    scene.clear();renderer.dispose()
  }
  return {scene,camera,renderer,prepare:land.prepare,step,render,life,camp,reset,dispose}
}
