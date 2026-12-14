// The entire northern watershed is surveyed in metres. The tree is centred
// on the horse, never on a chapter or camera. Both views use the very same
// leaf meshes so the silhouette in Mirror Lake cannot drift from its source.
import * as T from 'three'
import {byRiver,channel,river,bridgeAt} from './meltwater.js'
import {terrain,routeX,branchLane,finish} from './route.js'
import {summit} from './highlands.js'
import {projectRoad,type Projection} from './circuit.js'

export const basinStart=4608
const cells=16,coarse=12,patch=cells*coarse
const {smoothstep:smooth}=T.MathUtils
const {abs,hypot,max}=Math
const faces:number[]=[]
for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){
  const v=j*(cells+1)+i
  faces.push(v,v+1,v+cells+1,v+1,v+cells+2,v+cells+1)
}

// Parent and child are drawn with the same diagonal. Interpolate the child
// into the parent before the split. This also collapses T junctions at edges.
function build(x:number,s:number,step:number,soil:T.MeshStandardMaterial){
  const g=new T.BufferGeometry(),pitch=cells+3,n=(cells+1)**2
  const grid=new Float32Array(pitch*pitch)
  const paths=Array<Projection|undefined>(grid.length)
  for(let j=-1;j<=cells+1;j++)for(let i=-1;i<=cells+1;i++){
    const k=(j+1)*pitch+i+1,east=x+i*step,north=s+j*step
    const road=projectRoad(east,north)
    paths[k]=road
    const y=terrain(east,north,road)
    grid[k]=road&&abs(road.at-bridgeAt)<19?channel(y,road,false):y
  }
  const xyz=new Float32Array(n*3),normals=new Float32Array(n*3),features=new Float32Array(n*3)
  const track=new Float32Array(n),along=new Float32Array(n),verge=new Float32Array(n),spur=new Float32Array(n)
  const uv=new Float32Array(2*n)
  for(let j=0,v=0;j<=cells;j++){
    const north=s+j*step,mid=routeX(north),other=branchLane(north)
    for(let i=0;i<=cells;i++,v++){
      const k=(j+1)*pitch+i+1,px=x+i*step,y=grid[k]
      xyz[v*3]=px;xyz[v*3+1]=y;xyz[v*3+2]=-north
      const nx=grid[k-1]-grid[k+1],nz=grid[k+pitch]-grid[k-pitch],l=hypot(nx,step*2,nz)
      normals[v*3]=nx/l;normals[v*3+1]=step*2/l;normals[v*3+2]=nz/l
      const offset=(i%2)-(j%2)*pitch
      uv[v*2]=step===coarse?0:(grid[k-offset]+grid[k+offset])*.5-y
      uv[v*2+1]=step
      const dx=px-mid
      const r=paths[k],old=abs(dx)+max(0,north-finish),road=r&&r.distance<old?r:null
      const line=road?road.offset:dx,metre=road?finish+road.at:north
      const phase=line<0?1.8:4.7
      const width=2.13+.49*Math.sin(metre*.19+phase)+.33*Math.sin(metre*.51-phase*1.9)+.19*Math.sin(metre*1.03+phase)
      along[v]=north;track[v]=line;verge[v]=(road?road.distance:old)-width;spur[v]=road?(byRiver(road.at)?river(road.at).spur:0):other
      // A narrow foot track leads west from the pass to the bell.
      if(px>=summit.x-4&&px<=summit.x+18&&abs(north-summit.s)<5){
        const u=Math.max(0,(px-summit.x)/18)
        const arc=north-summit.s-1.65*Math.sin(u*Math.PI)
        const sideTrack=hypot(arc,max(0,summit.x-px))-.81-.22*Math.cos(px*1.61)
        verge[v]=Math.min(verge[v],sideTrack)
      }
      features[v*3]=max(smooth(dx,109,205),smooth(north,8400,8460))
      features[v*3+1]=smooth(y,53,108)
      features[v*3+2]=smooth(north,7480,8130)
    }
  }
  for(const [name,buf,size] of [['position',xyz,3],['normal',normals,3],['color',features,3],
    ['uv',uv,2],['along',along,1],['track',track,1],['verge',verge,1],['spur',spur,1]] as const)
    g.setAttribute(name,new T.BufferAttribute(buf,size))
  g.setIndex(faces)
  const mesh=new T.Mesh(g,soil)
  mesh.userData.highland=true;mesh.name='watershed';mesh.layers.enable(1)
  mesh.receiveShadow=true
  return mesh
}

// Keep real depth for camera focus, volumetric clouds and the water pass.
// Long aerial perspective uses a slower extinction than ground mist.
export function aerialMist(sh:T.WebGLProgramParametersWithUniforms){
  sh.vertexShader=sh.vertexShader.replace('#include <fog_vertex>',`#include <fog_vertex>
#ifdef USE_FOG
  float air=max(0.,length(mvPosition.xyz)-45.);
  vFogDepth=min(45.,length(mvPosition.xyz))+air*(.206+.794/(1.+.006*air));
#endif`)
}

function groundMaterial(source:T.MeshStandardMaterial,eye:T.Vector2){
  // Keep the original soil hook. The live valley material may later acquire
  // its own CSM wrapper when a ride begins south of the basin.
  const mat=source.clone(),soilHook=source.onBeforeCompile
  mat.vertexColors=true
  mat.customProgramCacheKey=()=>'summit-ground'
  mat.onBeforeCompile=(shader,renderer)=>{
    soilHook.call(mat,shader,renderer)
    aerialMist(shader)
    shader.uniforms.riderXZ={value:eye}
    shader.vertexShader='uniform vec2 riderXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  float radius=distance(riderXZ,vec2(position.x,-position.z));
  transformed.y+=uv.x*smoothstep(56.,64.,radius/uv.y);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
  if(cameraPosition.y<0. && cliff.x<0.025)discard;`)
      .replace('diffuseColor.rgb*=surface',`
if(vColor.r>0.) {
  float bare=smoothstep(.075,.57,1.-cliff.y);
  float strata=sin(cliff.x*.67+field.x*.48+field.y*.29+6.2*n+1.7*swath);
  vec3 shale=mix(vec3(.068,.056,.084),vec3(.27,.226,.237),.54*n+.27*swath+.19*strata);
  vec3 moss=mix(vec3(.102,.182,.078),vec3(.43,.38,.143),n*.7+swath*.3)*(1.-vColor.b*.51);
  vec3 rock=mix(moss,shale,max(bare,smoothstep(25.,88.,cliff.x)*.94));
  float ice=smoothstep(.19,.70,vColor.g+.87*(n-.53)+.13*strata-.66*bare);
  rock=mix(rock,mix(vec3(.53,.68,.84),vec3(1.,.956,.97),n),ice);
  vec3 path=mix(earth,vec3(.49,.575,.67)*(.56+.47*n)*(1.-.23*rut),vColor.g);
  surface=mix(surface,mix(path,rock,turf*(1.-sidePath*.85)),vColor.r);
}
diffuseColor.rgb*=surface`)
  }
  return mat
}

export function relief(scene:T.Scene,source:T.MeshStandardMaterial){
  const eye=new T.Vector2(),mat=groundMaterial(source,eye)
  const group=new T.Group();group.name='summit-basin';scene.add(group)
  const leaves=new Map<number,ReturnType<typeof build>>()
  const mask=new Set<number>()
  let divided=new Set<number>(),pending=new Set<number>()
  let lastX=Infinity,lastS=Infinity,warmed=0
  function add(key:number,x:number,s:number,step:number){
    const mesh=build(x,s,step,mat)
    leaves.set(key,mesh);group.add(mesh)
  }
  function prime(s:number){
    const count=Math.min(384,Math.floor((s-2980)*.59))
    while(warmed<count){
      const x=(Math.floor(warmed/24)-4)*patch,north=(24+warmed%24)*patch
      add((north*4096+x)*8,x,north,coarse)
      warmed++
    }
  }
  function visit(x:number,s:number,step:number,level:number){
    const width=step*cells
    const distance=hypot(max(0,x-eye.x,eye.x-x-width),max(0,s-eye.y,eye.y-s-width))
    const key=(s*4096+x)*8+level
    if(step>.75&&distance<step*(divided.has(key)?33.5:32)){
      pending.add(key)
      const half=width*.5
      visit(x,s,step*.5,level+1);visit(x+half,s,step*.5,level+1)
      visit(x,s+half,step*.5,level+1);visit(x+half,s+half,step*.5,level+1)
      return
    }
    mask.add(key)
    if(!leaves.has(key))add(key,x,s,step)
  }
  return (x:number,s:number)=>{
    // Spread the first upload across the approach. Direct chapter cuts
    // build only the visible levels. Retain nearby children a little longer
    // than their incoming threshold when a rider circles at a split.
    group.visible=s>=basinStart-960
    if(!group.visible&&s>2910&&lastS===Infinity){prime(s);return}
    if(!group.visible&&!leaves.size)return
    eye.set(x,s);group.position.z=s
    if(abs(x-lastX)+abs(s-lastS)<.32)return
    lastX=x;lastS=s;mask.clear();pending.clear()
    if(group.visible||s>2910){
      for(let i=-4;i<12;i++)for(let j=24;j<48;j++)visit(i*patch,j*patch,coarse,0)
    }else{warmed=0;lastS=Infinity}
    const old=divided;divided=pending;pending=old
    for(const [key,leaf] of leaves)if(!mask.has(key)){
      group.remove(leaf);leaf.geometry.dispose();leaves.delete(key)
    }
  }
}
