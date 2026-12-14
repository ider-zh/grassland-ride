import type {Renderer} from './stage.js'
import {byId} from './dom.js'
import {download} from './postcards.js'

// Opt-in, local-only diagnostics for actual phones. Do not mistake a
// touch-capable browser or viewport for evidence of physical hardware.
export function diagnostics(canvas:HTMLCanvasElement,renderer:Renderer){
  const output=byId('diagnostics')
  output.hidden=false
  const elapsed:number[]=[],changes:{frame:number;size:number[];tier:number}[]=[]
  let touches=0,turns=0,losses=0
  let landscape=innerWidth>innerHeight
  addEventListener('resize',()=>{
    if(landscape!==(innerWidth>innerHeight)){turns++;landscape=!landscape}
  })
  addEventListener('pointerdown',event=>{if(event.pointerType==='touch'&&event.isTrusted)touches++})
  canvas.addEventListener('webglcontextlost',()=>losses++)
  byId('metricsFile').onclick=()=>{
    const sorted=[...elapsed].sort((a,b)=>a-b)
    const percentile=(p:number)=>sorted[Math.floor((sorted.length-1)*p)]??null
    const sum=elapsed.reduce((a,b)=>a+b,0)
    const data={date:new Date().toISOString(),userAgent:navigator.userAgent,backend:renderer.backend,
      display:[screen.width,screen.height],pixelRatio:devicePixelRatio,frames:elapsed.length,
      elapsedMs:sum,fps:sum?elapsed.length*1000/sum:null,p50:percentile(.5),p95:percentile(.95),
      touches,turns,losses,changes,graphics:renderer.inspect()}
    download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'snowline-device.json')
  }
  return (dt:number,tier:number)=>{
    if(elapsed.length>=108000||dt<=0||document.hidden)return
    const last=changes.at(-1)
    if(!last||last.tier!==tier||last.size[0]!==canvas.width||last.size[1]!==canvas.height){
      changes.push({frame:elapsed.length,size:[canvas.width,canvas.height],tier})
    }
    elapsed.push(dt*1000)
  }
}

// Count backing arrays once even when the same blade or fir is instanced
// in many tiles. This is geometry payload, not driver-reported VRAM.
export function geometryPayload(root:import('three').Object3D){
  const buffers=new Set<ArrayBufferLike>()
  let instanced=0,drawables=0
  root.traverse(node=>{
    const m=node as import('three').InstancedMesh
    if(!m.isMesh)return
    drawables++
    for(const a of Object.values(m.geometry.attributes))buffers.add(a.array.buffer)
    const index=m.geometry.index
    if(index)buffers.add(index.array.buffer)
    if(m.isInstancedMesh){
      instanced+=m.instanceMatrix.count
      buffers.add(m.instanceMatrix.array.buffer)
      if(m.instanceColor)buffers.add(m.instanceColor.array.buffer)
    }
  })
  let bytes=0
  for(const b of buffers)bytes+=b.byteLength
  return {bytes,drawables,instanced}
}
