import * as T from 'three'
import {sampleRoad,arcAt,projectRoad} from './circuit.js'
import {summitBell} from './highlands.js'
import {buildChimes,silk} from './waystone.js'
import {batch,roadside} from './scenery.js'
import {terrain,routeX,type Obstacle} from './route.js'
import {chimePost} from './ridgeline.js'
import {random} from './seeds.js'
const {sin,cos,hypot,abs}=Math
const {smoothstep:smooth}=T.MathUtils

// Use the true positions of the tent doors and fire when the camp is little
// more than a cluster of points. In a wide shot each light needs to cover at
// least one pixel to read against the haze.
export function fireLights(scene:T.Scene){
  const cloud=new T.Group();cloud.name='camp-lights';scene.add(cloud)
  const points:T.Mesh<T.IcosahedronGeometry,T.MeshBasicMaterial>[]=[]
  const shape=new T.IcosahedronGeometry(1,1)
  function light(x:number,s:number,h:number){
    const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({fog:false}))
    mesh.position.set(x,h,-s)
    mesh.userData.beacon=true;cloud.add(mesh);points.push(mesh)
  }
  return {light,update(s:number,x:number,t:number){
    const r=hypot(x-routeX(8396),s-8396)
    const amount=smooth(r,268,850)*(1-smooth(r,2060,2480))*smooth(x,160,450)
    cloud.visible=amount>0
    if(!cloud.visible)return
    cloud.position.z=s
    for(const [i,p] of points.entries()){
      const flicker=1+.085*sin(t*3+.8*i)+.03*cos(t*9+i*11)
      p.scale.setScalar(r*(i===0?.00189:.00132)*amount*flicker)
      p.material.color.setRGB(4.8,2.6,.62).multiplyScalar(flicker)
    }
  }}
}

export function highMarkers(scene:T.Scene,solids:Obstacle[]){
  const group=roadside()
  group.name='summit-chimes';scene.add(group)
  const bellX=summitBell.x+chimePost.x,bellS=summitBell.s-chimePost.z
  group.position.set(summitBell.x,terrain(bellX,bellS),0)
  const animate=buildChimes(group,(_x,_s,r)=>solids.push({x:bellX,z:bellS,r:r+.57,fades:true}),summitBell.yaw)
  const r=random(7362)
  const spots=[8417,8670,9010,9310,9660,9809,10010,10210,10865,11015,11460,11610,
    11772,11896,12030,12170,12330,12462,12567,12688,12794,12855,12942,13042,13122,13242,13420,13638,13910,14100,14470,14625]
  const posts=spots.map((mark,i)=>{
    const mountain=mark>=11600&&mark<13300
    const bank=mark>=9800&&mark<11200
    const d=bank?-1:i%2===0?1:-1
    const {x,s,yaw}=sampleRoad(arcAt(mark),d*(3.89+r()*.82))
    const y=terrain(x,s),root=new T.Group()
    root.name='chapter-marker';root.position.set(x,y,0);root.rotation.y=yaw+.13*d;scene.add(root)
    const rock=batch(root),glow=batch(root,true)
    const radius=mountain?.8:.55
    for(let j=0;j<4;j++){
      const w=radius*(1-.16*j)
      rock.add(new T.DodecahedronGeometry(1).scale(w,.21-j*.014,w*.8),
        .058*sin(i+j),.22*j,.07*cos(j),'#726a66',r()*6,.14*r(),.08*cos(i+j))
    }
    const h=mountain?2.45:2.08
    const stake=(w:number,length:number,up:number,c:string)=>rock.add(new T.CylinderGeometry(w,w,length,9),0,up,0,c)
    stake(.088,h,h/2,'#543629')
    for(const top of [.33,.39,.52,.61])stake(.107,.048,h-top,top<.5?'#c7742d':'#2c827d')
    if(mountain){
      rock.add(new T.TorusGeometry(.211,.036,6,18),0,h+.05,0,'#edb351')
      rock.add(new T.OctahedronGeometry(.101),0,h+.05,0,'#ffdb86',0,.77)
      rock.add(new T.BoxGeometry(.9,.092,.12),0,h-.27,0,'#613828')
    }else{
      stake(.236,.068,h-.28,'#745238')
      glow.add(new T.CylinderGeometry(.144,.171,.353,7),0,h-.08,0,'#ffda90')
      rock.add(new T.ConeGeometry(.36,.28,6),0,h+.225,0,'#26514c')
      stake(.055,.17,h+.39,'#eead48')
    }
    rock.build();glow.build()
    const tie=new T.Group();tie.scale.setScalar(mountain?.4:.24)
    tie.position.set(mountain?.27:0,h-.54-tie.scale.y*4.55,0)
    root.add(tie)
    solids.push({x,z:s,r:radius+.44,fades:true})
    return {x,s,root,fly:silk(tie)}
  })
  return (x:number,s:number,t:number)=>{
    group.visible=hypot(x-bellX,s-bellS)<270
    if(group.visible){group.position.z=s-summitBell.s;animate(t)}
    for(const m of posts){
      m.root.visible=hypot(x-m.x,s-m.s)<180
      if(!m.root.visible)continue
      m.root.position.z=s-m.s;m.fly(t+.32*m.x)
    }
  }
}

export function lanternFlies(scene:T.Scene){
  const shape=new T.IcosahedronGeometry(1)
  const lights=new T.InstancedMesh(shape,new T.MeshBasicMaterial({color:new T.Color(3.4,3.22,.93)}),210)
  const glow=new T.InstancedMesh(shape,new T.MeshBasicMaterial({color:0xfff79f,transparent:true,depthWrite:false,opacity:.125}),210)
  lights.name='fireflies';glow.name='firefly-halos'
  glow.frustumCulled=lights.frustumCulled=false
  scene.add(lights,glow)
  const transform=new T.Object3D()
  let cell=-1
  const swarm:{x:number;y:number;s:number;phase:number}[]=[]
  return (x:number,s:number,t:number,hour:number)=>{
    const dusk=smooth(abs(hour-12),6.25,8.65)
    const p=dusk&&s>8230?projectRoad(x,s):undefined
    glow.visible=lights.visible=!!p&&p.at<1482&&p.at>24
    if(!lights.visible||!p)return
    const at=Math.floor(p.at/14)
    if(at!==cell){
      cell=at;swarm.length=0
      for(let j=cell-5;j<=cell+5;j++){
        const rng=random(583+j*73571)
        for(let i=0;i<18;i++){
          const u=(j+rng())*14
          if(u<58||u>1442)continue
          const q=sampleRoad(u,(rng()<.5?1:-1)*(1.7+rng()**2*18))
          swarm.push({x:q.x,s:q.s,y:terrain(q.x,q.s)+.55+rng()**2*3.2,phase:rng()*1e3})
        }
      }
    }
    lights.count=0
    for(const q of swarm){
      const f=q.phase
      const r=.032*(.19+.97*smooth(sin(t*2.3+f),-.48,.96))
        *(1-smooth(hypot(q.x-x,q.s-s),12,46))*dusk
      if(r<.002)continue
      transform.position.set(q.x+sin(f+t*.45),q.y+.23*cos(1.7*f+t*.86),s-q.s+.74*cos(f+t*.69))
      transform.scale.setScalar(r);transform.updateMatrix()
      lights.setMatrixAt(lights.count,transform.matrix)
      transform.scale.setScalar(r*3.67);transform.updateMatrix()
      glow.setMatrixAt(lights.count++,transform.matrix)
    }
    glow.count=lights.count;glow.instanceMatrix.needsUpdate=lights.instanceMatrix.needsUpdate=true
  }
}
