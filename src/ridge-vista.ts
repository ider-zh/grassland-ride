import * as T from 'three'
import {aerialMist} from './relief.js'

const {sin,cos,abs,PI}=Math
const {lerp,smoothstep:smooth}=T.MathUtils
const tau=2*PI
const centre=6810

// Value noise in mountain coordinates. Distant faces have finer subdivisions
// along their silhouettes than down their slopes.
function cell(x:number,z:number){
  let n=Math.imul(x,1103515245)^Math.imul(z,1013904223)
  n=Math.imul(n^(n>>>15),2246822519)
  return ((n^(n>>>13))>>>0)/4294967296
}
function noise(x:number,z:number){
  const a=Math.floor(x),b=Math.floor(z)
  const u=smooth(x-a,0,1),v=smooth(z-b,0,1)
  return lerp(lerp(cell(a,b),cell(a+1,b),u),lerp(cell(a,b+1),cell(a+1,b+1),u),v)
}
function surface(x:number,z:number,point:(i:number,j:number)=>number[]){
  const p=[],c=[],faces=[]
  for(let j=0;j<=z;j++)for(let i=0;i<=x;i++){
    const [px,py,pz,r,g,b]=point(i,j)
    p.push(px,py,pz);c.push(r,g,b)
    if(j<z&&i<x){
      const v=j*(x+1)+i
      faces.push(v,v+1,v+x+1,v+1,v+x+2,v+x+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.computeVertexNormals()
  return g
}

// A pair of folded ranges circling the pass. Give each summit its own
// angular width and buttresses, leaving a notch for the evening sun.
function range(far:boolean){
  const skyline=far?[
    [0,151,.29],[.26,190,.37],[.49,139,.32],[.63,102,.28],[.99,143,.37],[1.18,165,.29],
    [1.52,134,.42],[1.83,191,.43],[2.04,149,.41],[2.65,119,.44],[3.21,142,.36],
    [3.56,190,.39],[3.81,144,.34],[4.13,166,.34],[4.59,115,.3],[4.9,145,.49],
    [5.23,181,.33],[5.64,118,.32],[5.94,183,.38]
  ]:[
    [.18,76,.35],[.41,97,.33],[.91,85,.37],[1.22,105,.29],[1.69,69,.5],
    [1.98,113,.29],[2.34,91,.38],[2.97,72,.63],[3.57,83,.49],[3.92,113,.29],
    [4.34,109,.32],[4.92,73,.34],[5.17,91,.27],[5.69,103,.41],[6.11,77,.49]
  ]
  const width=far?1130:740,rows=far?47:30
  const rock=new T.Color(far?'#626996':'#575975')
  const foot=new T.Color(far?'#bebbd1':'#a29fbe')
  const snow=new T.Color(far?'#f8fbff':'#bfc7de'),color=new T.Color()
  const g=surface(width,rows+1,(i,j)=>{
    const a=i%width/width*tau,v=Math.min(1,j/rows)
    const x=sin(a),z=-cos(a),k=far?4:19
    const f=noise(x*7+k,z*7)*.68+noise(x*19,z*19+k)*.32
    const run=1-v,offset=.032*sin(a*19+v*3)+.08*sin(a*9+v*2)
    const u=a+offset*run*.77+.052*(f-.5)
    const ridge=1-abs(2*noise(sin(u)*22+v,cos(u)*22+v*1.7+k)-1)
    const ledge=noise(x*84-v*3+k,z*84+v*6)
    const fan=1-abs(2*noise(sin(u)*50+run*2+k,cos(u)*50-v*3)-1)
    const seam=noise(x*174+v*21,z*174+v*12+k)
    let height=0
    for(const [theta,h,angle] of skyline){
      const turn=Math.atan2(sin(u-theta),cos(u-theta))
      const d=abs(turn)/angle
      height=Math.max(height,h*(1-(.86+.24*sin(theta*7+1.12)*Math.sign(turn))*d))
    }
    const radius=(far?419:274)-(far?132:81)*run+27*(f-.5)-15*run*ridge
    if(j>rows)return [(radius+30)*x,-17,(radius+30)*z,foot.r,foot.g,foot.b]
    const relief=(far?.72:.54)*height+(f-.5)*19+(ridge-.4)*9+(ledge-.5)*4
    // Shallow fan-shaped saddles and snow-fed gullies break up each face.
    const slope=run*v*(63*(ridge-.53)+34*(fan-.48)+20*(ledge-.5))
    const y=lerp(-11,relief,v**1.12)+slope+4.2*v*(fan-.5)+2.84*v*(seam-.52)
    const snowline=far?87:74
    const coat=smooth(y+17*(ledge-.5)+36*(fan-.5)+19*(ridge-.45)+19*(seam-.45),snowline-2,snowline+4)
    const haze=smooth(y,12,far?75:58)
    color.copy(foot).lerp(rock,haze).lerp(snow,coat)
    color.multiplyScalar(lerp(1.06,.35+.44*ledge+.33*fan+.38*ridge+.09*seam,haze))
    // Keep the east-facing saddle open behind the two rideable shoulders.
    const window=smooth(a,.29,.74)*(1-smooth(a,2.10,2.68))
    const crown=lerp(far?1.35:1.09,.32,window)
    return [radius*x,lerp(y*crown,-15,smooth(z,.78,.972)),radius*z,color.r,color.g,color.b]
  })
  // Wind scours steep faces. Sparse ribbons of snow remain on ledges.
  const normals=g.attributes.normal,colors=g.attributes.color
  for(let i=0;i<normals.count;i++){
    const y=g.attributes.position.getY(i)
    const steep=smooth(.68-normals.getY(i),.08,.69)*smooth(y,40,100)
    color.fromBufferAttribute(colors,i).lerp(rock,steep*.78)
    colors.setXYZ(i,color.r,color.g,color.b)
  }
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.name=far?'glacier-cirque':'rock-spurs'
  mesh.material.onBeforeCompile=aerialMist
  mesh.userData.horizon=true
  mesh.layers.enable(1)
  mesh.scale.set(far?7.62:6.45,far?4.8:4.3,far?10.6:10.15)
  return mesh
}

// Two permanent mountain chains outside the playable basin. Only the floating
// origin moves. No link to the local cliff, fog or cloud-sea envelopes.
export function createVista(scene:T.Scene){
  const group=new T.Group()
  group.name='ridge-vista';scene.add(group)
  return (s:number,_x:number)=>{
    group.visible=s>3180
    if(!group.visible)return
    if(!group.children.length)group.add(range(false),range(true))
    group.position.set(490,0,s-centre)
  }
}
