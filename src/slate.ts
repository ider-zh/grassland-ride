import {Color,MathUtils} from 'three'
import {branchLane,routeX,terrain} from './route.js'
import {exposure} from './ridgeline.js'

const {sin,cos}=Math
const basal=new Color('#343644'),upper=new Color('#71636c')
const weathered=new Color('#a79178'),lichen=new Color('#ab8a55')

// The strata are joined to the heightfield at their roots. Rings share a
// prevailing dip but split into individual ledges along the facing plane.
export function cliffStone(start:number,tile:number,random:()=>number,
  p:number[],c:number[],index:number[]){
  if(start+tile<5790||start>6310)return
  const tint=new Color()
  function slab(x:number,s:number,y:number,rx:number,rz:number,h:number,side:number,tilt:number,cap:boolean){
    const base=p.length/3,verts=7
    const phase=random(),slip=.12+random()*.13
    const planes=[[-h,1.20,.57],[-.49*h,.98,.92],[-.44*h,1.15,.52],[-.23*h,.86,.98],
      [-.212*h,1.04,.67],[-.089*h,.91,.96],[-.082*h,.99,.65],[-.02*h,.76,1],[0,.50,1.18]]
    for(let j=0;j<planes.length;j++){
      const [dy,width,light]=planes[j]
      const offset=base+j*verts
      for(let k=0;k<verts;k++){
        const a=phase+k*2*Math.PI/verts+.21*random(),r=(.77+.48*random())*width
        const u=r*cos(a),v=r*sin(a)
        const X=rx*(u+side*slip*dy/h),Z=rz*(v+tilt*u)
        const top=j===planes.length-1
        const Y=dy+tilt*Z*.49-.31*X*side+(random()-.5)*Math.min(1.13,h*.13)
        p.push(x+X,y+Y,start-s+Z)
        tint.copy(basal).lerp(upper,.13+.71*j/(planes.length-1))
        if(top)tint.lerp(cap?lichen:weathered,cap?.91:.49)
        tint.multiplyScalar(light*(.7+random()*.45))
        c.push(tint.r,tint.g,tint.b)
        if(j>0){
          const a=offset+k,b=offset+(k+1)%verts
          index.push(a-verts,a,b,b,b-verts,a-verts)
        }
      }
    }
    const top=base+verts*(planes.length-1)
    for(let i=1;i<verts-1;i++)index.push(top,top+i+1,top+i)
  }
  for(let i=0;i<24;i++){
    const s=start+(i+random())*tile/24,amount=exposure(s)
    if(amount<.18)continue
    const lane=branchLane(s)
    if(random()<.32)continue
    // Break up the smooth procedural flank with overlapping outcrops.
    for(const track of (lane>19?[0,lane]:[0])){
      const side=i%2?1:-1,lip=7.25+1.38*sin(.069*s)+(track>0?5*MathUtils.smoothstep(lane,71,91):0)
      const x=routeX(s)+track+side*(lip+2+random()*4.5)
      if(Math.abs(x-routeX(s))<6||Math.abs(x-routeX(s)-lane)<6)continue
      const h=terrain(x,s),top=terrain(routeX(s)+track,s)
      const scale=amount*(.47+.53*random()),dip=(random()-.58)*.84
      const y=Math.min(h+scale*2.6,top-.91+sin(s*.28)*1.16)
      slab(x,s,y,scale*(1.5+random()*2.5),scale*(1.82+random()*2.9),18+random()*17,side,dip,random()>.68)
      if(random()>.4)slab(x+side*3.4,s+.96,y-2.-3*random(),2.1,2.19,35,side,dip,false)
      if(random()>.35)slab(x+side*1.4,s-2.11,y-1,1.67,1.47,24,side,dip,false)
    }
  }
  // Loose, flat scree on dry verges. Keep it below ankle height in the lane.
  for(let i=0;i<52;i++){
    const s=start+tile*random(),amount=exposure(s)
    if(amount<.16)continue
    const side=random()>.5?1:-1,dx=(1.47+5.75*random())*side
    const x=routeX(s)+dx
    if(Math.abs(dx-branchLane(s))<1.75)continue
    const r=amount*(.1+random()**3*(Math.abs(dx)>4.35?.9:.23))
    slab(x,s,terrain(x,s)+r*.16,r,r*(.5+random()),r*1.43+.17,side,.29*(random()-.5),false)
  }
}
