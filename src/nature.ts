import * as T from 'three'
import type {BirdSource} from './audio/listener.js'
import {terrain} from './route.js'

// Bird positions stay in the sound world's absolute coordinates until the
// shutter is pressed. The camera, saddle and streamed scenery use local Z.
export function waterfowl(birds:readonly BirdSource[]|undefined,s:number){
  return (birds??[]).filter(b=>b.activity&&Math.abs(b.z+s)<52)
}

export function birdInFrame(camera:T.PerspectiveCamera,s:number,birds:readonly BirdSource[],occluders:T.Object3D[]){
  camera.updateMatrixWorld()
  const eye=camera.position,point=new T.Vector3(),ndc=new T.Vector3(),ray=new T.Raycaster()
  let best=Infinity,caption=''
  for(const bird of birds){
    if(bird.activity!=='flight'&&bird.activity!=='feeding')continue
    point.set(bird.x,bird.y,s+bird.z)
    const d=eye.distanceTo(point)
    if(d<.28||d>46)continue
    ndc.copy(point).project(camera)
    const score=ndc.x**2+ndc.y**2
    if(ndc.z< -1||ndc.z>1||Math.abs(ndc.x)>.965||Math.abs(ndc.y)>.96||score>=best)continue
    // Reject birds too small to identify, including at wide photo FOVs.
    if(.5*(bird.size??.72)/(2*d*Math.tan(camera.fov*Math.PI/360))<.009)continue
    const direction=point.sub(eye).normalize()
    let hidden=false
    for(let step=.24;step<d-.16;step+=.32){
      const level=terrain(eye.x+direction.x*step,s-eye.z-direction.z*step)
      if(level>eye.y+direction.y*step){hidden=true;break}
    }
    if(hidden)continue
    ray.set(eye,direction);ray.far=d-.14
    if(occluders.some(o=>ray.intersectObject(o,false).length))continue
    best=score
    caption=bird.activity==='feeding'?'浅滩 · 涟漪':'浅滩 · 惊飞'
  }
  return caption
}

export function wildlifeStudio(scene:T.Scene,mount:T.Group,read:()=>readonly BirdSource[]|undefined){
  return {
    targets:(s:number)=>waterfowl(read(),s),
    caption(camera:T.PerspectiveCamera,s:number){
      const birds=waterfowl(read(),s)
      if(!birds.length)return ''
      // Only photographable foreground objects can cover a bird. Leave the
      // sky, water and the flock's own instanced bodies out of the raycast.
      const occluders:T.Object3D[]=[]
      mount.traverseVisible(o=>{if(o instanceof T.Mesh)occluders.push(o)})
      for(const tile of scene.children){
        if(tile.name!=='meadow-tile'||!tile.visible||Math.abs(tile.position.z)>95)continue
        tile.traverseVisible(o=>{
          if(o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)&&!o.geometry.attributes.track)occluders.push(o)
        })
      }
      return birdInFrame(camera,s,birds,occluders)
    }
  }
}
