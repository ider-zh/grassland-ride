import * as T from 'three'
import {sampleRoad,projectRoad,sections,circuitLength} from './circuit.js'
import {river,byRiver,bridgeAt} from './meltwater.js'
import {routeX,setObstacles,terrain,type Obstacle} from './route.js'
import {aerialMist} from './relief.js'
import {roadLevel,summitAt,summit} from './highlands.js'
import {crag,fir} from './boreal.js'
import {random} from './seeds.js'

const {sin,cos,hypot,min,max,abs}=Math
const {smoothstep:smooth}=T.MathUtils
const span=48
type Kind='silver-fir'|'ice-block'|'snow-granite'|'moraine'|'gravel'
interface Piece {x:number;s:number;width:number;h:number;depth:number;angle:number;lean:number;shade:number}
interface Stand {at:number;cx:number;cs:number;pieces:Map<Kind,Piece[]>}
const snowZone=(at:number)=>smooth(at,sections[2].start+114,summitAt-170)*(1-smooth(at,summitAt+126,summitAt+481))
function opening(at:number){
  return min(...[356,862,1372].map(a=>abs(a-at)))
}
function onWater(at:number,offset:number,clearance=0){
  if(!byRiver(at))return false
  const r=river(at)
  return abs(offset-r.spur)<2+clearance||abs(offset-r.lane)<r.width+.57+clearance
}

// Survey the solid scenery independently of drawing it. All the bends are
// available to the steering probes and A*, even behind the active camera.
function survey(origin:number){
    const solids:Obstacle[]=[]
    const rng=random(5831+origin*157),middle=sampleRoad(origin+span/2)
    const parts=new Map<Kind,Piece[]>()
    const sign=()=>rng()<.5?-1:1
    function plant(kind:Kind,at:number,lane:number,width:number,height:number,depth:number,solid=0){
      if(at<29||at>=circuitLength-72)return
      const q=sampleRoad(at,lane)
      if(q.s<8428&&abs(q.x-routeX(q.s))<56)return
      if(hypot(q.x-639,q.s-6810)<18+width||abs(at-bridgeAt)<19&&abs(lane)<5+width)return
      const closest=projectRoad(q.x,q.s)
      if(!closest||abs(closest.at-at)>15)return
      const small=kind==='gravel'
      if(!small){
        if(closest.distance<3.05+max(kind==='silver-fir'?width*.13:width,solid)||byRiver(at)&&abs(river(at).spur-lane)<2.8+solid)return
        if(kind==='silver-fir'&&onWater(at,lane,.4))return
      }
      let list=parts.get(kind)
      if(!list){list=[];parts.set(kind,list)}
      list.push({x:q.x,s:q.s,width,h:height,depth,angle:rng()*6.28,lean:sign()*rng(),shade:rng()})
      if(solid>0)solids.push({x:q.x,z:q.s,r:solid,fades:true})
    }
    const level=roadLevel(origin),creek=byRiver(origin+24),snow=snowZone(origin)
    const forest=origin<sections[1].start
    const density=forest?104:creek?34:level<48?6:0
    for(let i=0;i<density;i++){
      const at=origin+rng()*span
      const gap=smooth(opening(at),12,60)
      const lane=sign()*(4.2+rng()**1.46*72)
      if(at<72&&lane<0||at<1510&&rng()>gap*(.62+.38*sin(at*.028)**2)&&(lane>0||abs(lane)<26))continue
      const h=(forest?7:creek?4:3)+(forest?11:6)*rng()**1.3
      const width=h*(.83+rng()*.37)
      plant('silver-fir',at,lane,width,h,width,.54+.016*h)
    }
    const rockCount=forest?15:creek?45:snow>.14?47:30
    for(let i=0;i<rockCount;i++){
      const at=origin+rng()*span
      let lane=sign()*(3.6+39*rng()**1.88)
      let r=.19+rng()**2*(forest?1.38:1.93)
      let kind:Kind=rng()<snow?'snow-granite':'moraine'
      if(creek){
        const flow=river(at)
        if(i%2===0){
          lane=flow.lane+sign()*(flow.width-1.7+rng()*3.9)
          r=.29+rng()**2*1.09
          if(flow.ford>.3)continue
        }else if(i%3===0){
          lane=-sign()*(9+31*rng())
          if(abs(lane)>12)r=.59+rng()**1.4*4.32
        }
        if(i%4===1||i%7===0)kind='ice-block'
      }
      if(snow>.1&&abs(lane)>11&&i%4===0)r=1.6+rng()**1.5*6
      const height=r*(kind==='ice-block'?.93+1.93*rng():.4+1.06*rng())
      plant(kind,at,lane,r,height,r*(.65+.32*rng()),r+.46)
    }
    for(let i=0;i<129;i++){
      const at=origin+rng()*span,side=sign(),lane=side*(i<40?rng()*2.3:1.97+rng()**1.7*8)
      const r=(.032+rng()**2*.13)*(i<40?.46:1)
      plant('gravel',at,lane,r,r*.53,r*.85)
    }
    setObstacles('northern-scenery-'+origin,solids)
    return {at:origin,cx:middle.x,cs:middle.s,pieces:parts}
}
const inventory:Stand[]=[]
export function prepareUplands(s:number){
  if(s<3680)return
  const limit=min(circuitLength-52,(s-3680)*5.6)
  while(inventory.length*span<limit)inventory.push(survey(inventory.length*span))
}

interface Cover {
  leaf:T.MeshLambertMaterial;tuft:T.BufferGeometry;short:T.BufferGeometry;
  sparse:T.BufferGeometry;flower:T.BufferGeometry;seed:T.BufferGeometry
}
const matrix=new T.Object3D(),tint=new T.Color()
function stamp(mesh:T.InstancedMesh,x:number,y:number,z:number,w:number,h:number,d:number,angle:number,lean:number){
  matrix.position.set(x,y,z);matrix.scale.set(w,h,d)
  matrix.rotation.set(0,angle,lean);matrix.updateMatrix()
  mesh.setMatrixAt(mesh.count,matrix.matrix);mesh.setColorAt(mesh.count++,tint)
}
function instances(group:T.Group,g:T.BufferGeometry,m:T.Material,count:number,name:string){
  const mesh=new T.InstancedMesh(g,m,count)
  mesh.name=name;mesh.count=0;mesh.userData.highlandCover=true
  mesh.receiveShadow=true
  group.add(mesh)
  return mesh
}
function makePlants(stand:Stand,cover:Cover){
  const {at,cs}=stand,r=random(4093+at*7457),group=new T.Group()
  const snow=snowZone(at+24),meadow=at>summitAt+290
  const forest=at<sections[1].start
  const count=Math.ceil((meadow?4020:forest?3080:2780)*(1-.989*snow))
  const grass=instances(group,cover.tuft,cover.leaf,count,'fell-grass')
  const seeds=instances(group,cover.seed,cover.leaf,Math.ceil(count/6),'wind-seeds')
  const buds=instances(group,cover.flower,cover.leaf,meadow?640:200,'wind-flowers')
  const warmth=new T.Color(meadow?'#ffc358':'#89cb70')
  const shade=new T.Color(forest?'#488278':meadow?'#aadf82':'#76bfb3')
  for(let i=0;i<count;i++){
    const u=at+r()*span
    const d=1.88+16*r()**2.1,lane=(r()<.5?-1:1)*d
    if(u<46||u>circuitLength-96||onWater(u,lane,-.57))continue
    const point=sampleRoad(u,lane),x=point.x,s=point.s
    const y=terrain(x,s)
    const waves=.49+.24*sin(x*.27+s*.61)+.22*sin(s*.33-x*.48)
    const h=(.36+r()*.86)*(.5+.74*waves)*smooth(d,1.88,2.94)
    const width=.58+r()*.78
    tint.copy(shade).lerp(warmth,waves).multiplyScalar((forest?.85:1.2)*(.72+r()*.48))
    stamp(grass,x,y-.03,cs-s,width,h,width,r()*6.28,0)
    if(i%6===0&&h>.58)stamp(seeds,x,y-.035,cs-s,width,h,width,r()*6.28,0)
  }
  const petals=['#fef2be','#ffce48','#b5bfff','#e689b4','#fffedf','#f58c38']
  if(snow<.87)for(let i=0;i<(meadow?64:20);i++){
    const u=at+r()*span,base=(r()<.5?-1:1)*(2.62+8*r()**1.77)
    if(u<49||u>circuitLength-92)continue
    const flower=petals[Math.floor(r()*petals.length)]
    for(let j=0;j<10;j++){
      const v=u+(r()+r()-1)*2.65,d=base+(r()+r()-1)*1.2
      if(abs(d)<2.27||onWater(v,d))continue
      const {x,s}=sampleRoad(v,d),h=(.54+r()*.69)*(1-snow)
      tint.set(flower).multiplyScalar(.86+r()*.21)
      stamp(buds,x,terrain(x,s)-.016,cs-s,h,h,h,r()*6.28,0)
    }
  }
  return {group,grass,seeds,buds,counts:[grass.count,seeds.count,buds.count]}
}

// The westward turn stays clear, even with the horse broadside. Tiny
// flecks of stone and alpine flowers frame the foot track outside it.
function snowShelf(cover:Cover,granite:T.BufferGeometry,material:T.MeshStandardMaterial){
  const group=new T.Group(),r=random(77732)
  group.name='summit-scree'
  const chips=instances(group,granite,material,520,'frost-chips')
  const grass=instances(group,cover.sparse,cover.leaf,440,'frost-sedge')
  const flowers=instances(group,cover.flower,cover.leaf,284,'saxifrage')
  const palette=['#ebbb6f','#89ceff','#998dc6','#b8dfff','#fff1cd']
  for(let i=0;i<35;i++){
    const a=i*2.4,radius=5.6+r()*5.1
    const cx=634+radius*1.08*Math.cos(a),cs=summit.s+radius*.85*Math.sin(a)
    for(let j=0;j<14;j++){
      const x=cx+(r()+r()-1)*3.36,s=cs+(r()+r()-1)*1.84
      const along=Math.max(0,Math.min(1,(x-summit.x)/18))
      const path=Math.hypot(s-summit.s-1.65*Math.sin(Math.PI*along),Math.max(0,summit.x-x))
      const y=terrain(x,s)
      if(y<127.12||x>644||path<1.38)continue
      const w=.044+r()**2*.32,z=summit.s-s
      tint.setRGB(.85,.83,.97).multiplyScalar(.55+r()*.7)
      stamp(chips,x,y-.036,z,w,w*.48,w*.81,r()*6.28,.21)
      if(j%4===0)continue
      const h=.21+.37*r()
      tint.set('#bbc6b4')
      stamp(grass,x+.07,y-.031,z,h,h*.91,h,r()*6.28,.048)
      if(j%2===0||flowers.count>=flowers.instanceMatrix.count)continue
      tint.set(palette[i%palette.length])
      stamp(flowers,x+.04,y-.018,z,h*1.1,h*1.18,h,r()*6.28,0)
    }
  }
  return group
}

// Small copses follow the far bank, beyond both riding corridors. They
// give the lake a scale when seen from the snow shelf or in reflection.
function lakesideFir(shape:T.BufferGeometry){
  const group=new T.Group(),r=random(484763)
  group.name='far-bank'
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  mat.onBeforeCompile=aerialMist
  for(let q=0;q<4;q++){
    const trees=instances(group,shape,mat,192,'lake-fir')
    trees.userData.horizon=true
    trees.receiveShadow=false;trees.layers.enable(1)
    for(let i=0;i<12;i++){
      const cx=205+r()*103,cs=6400+218*q+r()*209
      for(let j=0;j<16;j++){
        const x=cx+(r()+r()-1)*32,s=cs+(r()+r()-1)*66
        if(x-routeX(s)<178||projectRoad(x,s))continue
        const y=terrain(x,s)
        if(y<1.45||y>24)continue
        const h=6+r()**1.4*10.9,w=h*(1.04+r()*.55)
        tint.setRGB(.76+r()*.24,.84+r()*.25,1.16+r()*.14)
        stamp(trees,x,y-.8,6820-s,w,h,w,r()*6.28,.08*(r()-.5))
      }
    }
  }
  return group
}

export function uplands(scene:T.Scene,cover:Cover){
  const trees=[fir(0),fir(1),fir(2)],slate=crag('basalt')
  const shapes={'silver-fir':trees[2],'ice-block':crag('ice'),'snow-granite':crag('snow'),moraine:slate,gravel:new T.IcosahedronGeometry(1)}
  shapes.gravel.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(shapes.gravel.attributes.position.count*3).fill(1),3))
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,flatShading:true,side:T.DoubleSide})
  let shelf:T.Group|undefined,shore:T.Group|undefined
  const solids=new Map<number,T.Group>()
  const tufts=new Map<number,ReturnType<typeof makePlants>>()
  function build(stand:Stand){
    const group=new T.Group()
    group.name='boreal-grove';scene.add(group)
    for(const [kind,items] of stand.pieces){
      const mesh=instances(group,shapes[kind],material,items.length,kind)
      for(const item of items){
        const {x,s,width,h,depth,angle,lean,shade}=item,y=terrain(x,s)
        const pine=kind==='silver-fir'
        if(kind==='gravel')tint.set('#c1b099').multiplyScalar(.5+.46*shade)
        else tint.setRGB(.75+.38*shade,.71+.39*shade,.78+.38*shade)
        stamp(mesh,x,y,stand.cs-s,width,h,depth,angle,lean*(pine?.056:.19))
      }
      mesh.computeBoundingSphere()
      if(mesh.boundingSphere)mesh.boundingSphere.radius+=2
    }
    return group
  }
  function release(group:T.Group){
    scene.remove(group)
    for(const m of group.children)if(m instanceof T.InstancedMesh)m.dispose()
  }
  return (x:number,s:number,density:number)=>{
    if(!shelf&&hypot(x-summit.x,s-summit.s)<154){
      shelf=snowShelf(cover,shapes['snow-granite'],material);scene.add(shelf)
    }
    if(shelf){
      shelf.visible=hypot(x-summit.x,s-summit.s)<142
      shelf.position.z=s-summit.s
    }
    if(!shore&&s>=4870){shore=lakesideFir(trees[0]);scene.add(shore)}
    if(shore){shore.position.z=s-6820;shore.visible=s>4880}
    if(s<4650&&!solids.size&&!tufts.size)return
    for(const stand of inventory){
      const id=stand.at,dist=hypot(x-stand.cx,s-stand.cs)
      let group=solids.get(id)
      if(dist<495){
        if(!group){group=build(stand);solids.set(id,group)}
        group.position.z=s-stand.cs
        for(const m of group.children)if(m instanceof T.InstancedMesh){
          m.visible=dist<(m.name==='gravel'?85:m.name==='silver-fir'?485:310)
          m.castShadow=dist<82&&m.name!=='gravel'
          m.receiveShadow=dist<112
          if(m.name==='silver-fir')m.geometry=trees[dist<88?2:dist<188?1:0]
        }
      }else if(group){release(group);solids.delete(id)}
      let patch=tufts.get(id)
      if(dist<92){
        if(!patch){patch=makePlants(stand,cover);tufts.set(id,patch);scene.add(patch.group)}
        const {grass,seeds,buds,counts}=patch
        patch.group.position.z=s-stand.cs
        const amount=density*(1-smooth(dist,33,86))
        grass.geometry=dist>53||density<.61?cover.sparse:dist>35||density<.88?cover.short:cover.tuft
        grass.count=Math.floor(counts[0]*amount)
        seeds.count=Math.floor(counts[1]*amount)
        buds.count=Math.floor(counts[2]*amount)
        for(const m of [grass,seeds,buds])m.visible=m.count>0
      }else if(patch){release(patch.group);tufts.delete(id)}
    }
  }
}
