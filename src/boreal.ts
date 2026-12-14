import * as T from 'three'
import {random} from './seeds.js'

const {sin,cos,PI}=Math
const tau=2*PI
type Point=[number,number,number]

// Scalloped skirts with drooping two-sided sprays. Each tier has a dark
// underside, sun-facing tips and an exposed strip of cinnamon-coloured bark.
export function fir(detail:number){
  const p:number[]=[],c:number[]=[],col=new T.Color(),rng=random(13499)
  function tri(a:Point,b:Point,d:Point,color:T.Color,shade:number){
    p.push(...a,...b,...d)
    for(const f of [1,.84,.92])c.push(color.r*shade*f,color.g*shade*f,color.b*shade*f)
  }
  const rings=detail===2?11:detail===1?8:5,n=detail===2?10:detail===1?7:4
  for(let i=0;i<rings;i++){
    const a=tau*i/rings,b=a+tau/rings
    const base:Point=[.016*cos(a),-.094,.016*sin(a)],end:Point=[.016*cos(b),-.094,.016*sin(b)]
    const tip:Point=[.007*cos(a)+.008,.87,.007*sin(a)],other:Point=[.007*cos(b)+.008,.87,.007*sin(b)]
    col.set(i%3?'#653c2b':'#815639')
    tri(base,tip,end,col,1);tri(end,tip,other,col,.94)
  }
  const dark=new T.Color('#113739'),bright=new T.Color('#588368')
  for(let j=0;j<n;j++){
    const u=j/(n-1),y=.214+u*.667
    const width=(.139-.111*u+.015*sin(j*2.13))*(detail===0?1.24:1)
    const plane:Point[]=[],fringe:Point[]=[]
    const top:Point=[.008*u,Math.min(1,y+.16),0]
    for(let i=0;i<rings;i++){
      const a=i*tau/rings+j*2.4,r=width*(.77+.4*rng()),base=y+rng()*.04
      plane.push([.008*u+cos(a)*r*.76,base,sin(a)*r*.76])
      fringe.push([.008*u+cos(a)*r,base-.053*rng()-.023,sin(a)*r])
    }
    for(let i=0;i<rings;i++){
      const a=plane[i],b=plane[(i+1)%rings],l=fringe[i],r=fringe[(i+1)%rings]
      col.copy(dark).lerp(bright,.19+.52*u+.17*rng())
      if(detail===0){tri(top,r,l,col,1);continue}
      const mid:Point=[(l[0]+r[0])*.54,(l[1]+r[1])*.5-.028*rng(),(l[2]+r[2])*.54]
      tri(top,b,a,col,.95);tri(a,b,mid,col,1.25)
      if(detail===2){
        tri(a,mid,l,col,1.11)
        const low:Point=[.008*u,y+.028,0]
        tri(low,l,mid,col,.55)
        const tip:Point=[l[0]*1.09,l[1]-.031,l[2]*1.09]
        tri(a,tip,[l[0]*.57+mid[0]*.4,l[1],l[2]*.57+mid[2]*.4],col,.85)
      }
    }
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(p,3))
  mesh.setAttribute('color',new T.Float32BufferAttribute(c,3))
  mesh.computeVertexNormals()
  return mesh
}

// Angular moraine fragments and split blocks of blue ice. The cap is part
// of the same mesh, following the tilted top face instead of a second sphere.
export function crag(kind:'basalt'|'snow'|'ice'){
  const ice=kind==='ice',snow=kind==='snow'
  const g=new T.DodecahedronGeometry(1,ice?0:1),p=g.attributes.position
  const c=new T.BufferAttribute(new Float32Array(3*p.count),3),color=new T.Color()
  const dark=new T.Color(ice?'#296881':snow?'#434456':'#5c5053')
  const light=new T.Color(ice?'#adfaf4':snow?'#9798a1':'#998d79')
  const frost=new T.Color(ice?'#dcfafa':'#e8f3ff')
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const plane=y+.167*x+.069*sin(z*7.1-x*1.8)
    const scale=1+.14*sin(z*5+x*4)+.092*cos(4.4*z-2.7*x)
    const h=Math.min(plane,.7+.07*x+.09*z)
    p.setXYZ(i,x*scale+.16*y,h,z*scale)
    const cap=ice||snow?T.MathUtils.smoothstep(plane,ice?.01:.32,.58):0
    color.copy(dark).lerp(light,.39+.24*y+.27*sin(plane*(ice?23:13)+2*x)).lerp(frost,cap)
    c.setXYZ(i,color.r,color.g,color.b)
  }
  g.setAttribute('color',c);g.computeVertexNormals()
  return g
}
