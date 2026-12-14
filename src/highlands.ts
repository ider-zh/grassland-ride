import {circuitLength,projectRoad,sampleRoad,sections,type Projection} from './circuit.js'
import {riverGrade,byRiver,channel} from './meltwater.js'
import {valleySurface,finish} from './valley.js'
import {MathUtils} from 'three'
import {routeX} from './valley.js'

export const summit={x:630,s:6810,y:128} as const
export const summitBell={x:summit.x-8.45,s:summit.s+1.5,yaw:-2.09} as const
export const spire={x:588,s:6540,y:121} as const
const {smoothstep:smooth,lerp}=MathUtils
const {sin,cos,hypot,abs,max,min}=Math

// Radiating rocky ribs, with shorter flutes that drain down the same faces.
// Evaluate in absolute metres so silhouettes, foot contacts and mirrors agree.
function horn(x:number,s:number,main:boolean){
  const top=main?summit:spire
  const dx=x-top.x,dz=s-top.s
  const u=main?dx-15:dx+.07*dz
  const r=hypot(u*(main?.86:1.08),dz)
  if(r>390)return -10
  const a=Math.atan2(dz,u)
  const striae=a*7+.8*sin(3*a+1.1)+.002*r
  const fan=sin(striae)+.48*cos(11*a-2)+.21*sin(a*21+.018*r)
  const channel=abs(sin(a*17+.6*fan+.012*r))*2-1
  const face=sin(.211*dx+.096*dz)+.7*sin(.15*dz-.22*dx)+.29*cos(dx*.6+dz*.48)
  const ridge=(fan*.135+channel*.066)*min(r,110)+1.68*face
  const edge=main?max(0,r-19):r
  const drop=edge*(main?.71:.83)/(1+.00115*edge)
  return top.y-drop+smooth(edge,0,41)*ridge
}

const fire=valleySurface(routeX(finish),finish)
const gateLevel=valleySurface(routeX(5320),5320)
function ramp(t:number,start:number,end:number,ease:number){
  const d=max(0,min(t-start,end-start)),tail=end-start-d
  const run=d<ease?d*d/(2*ease):tail<ease?end-start-ease-tail*tail/(2*ease):d-ease*.5
  return run/(end-start-ease)
}
const [pine,ice,climb]=sections
export const summitAt=climb.end

export function roadLevel(at:number){
  if(at<pine.end)return lerp(fire,31,smooth(at,0,pine.end))
  if(at<ice.end)return riverGrade(at)
  if(at<climb.end)return lerp(63,104,smooth(at,climb.start,summitAt-140))+24*smooth(at,summitAt-345,summitAt-28)
  const d=at-summitAt
  return 128-35*ramp(d,13,255,35)-45*ramp(d,255,590,48)-12*smooth(d,590,1235)
    -(36-gateLevel)*smooth(d,1160,circuitLength-summitAt-125)
}

// Lift a wide shoulder beneath each trail. Blend all nearby bends in the
// coarse field so crossing their bisector never creates a wall in the valley.
const pitch=12,stride=148,count=322
const bed=new Float32Array(count*stride),weights=new Float32Array(bed.length)
for(let at=0;at<circuitLength;at+=8){
  const {x,s}=sampleRoad(at),y=roadLevel(at)
  const i=Math.round((x+180)/pitch),j=Math.round((s-5040)/pitch)
  for(let b=j-12;b<=j+12;b++)for(let a=i-12;a<=i+12;a++){
    const d=(a*pitch-x-180)**2+(b*pitch-s-5040)**2
    if(d>144**2||b>=count||a<0||a>=stride)continue
    const w=(1-d/144**2)**3
    const n=b*stride+a
    weights[n]+=w;bed[n]+=w*y
  }
}
for(let i=0;i<bed.length;i++)bed[i]/=max(6,weights[i]**.62*3.02)
function hillside(x:number,s:number){
  const i=(x+180)/pitch,j=(s-5040)/pitch
  if(i<0||i>=stride-1||j<0||j>=count-1)return 0
  const k=Math.floor(j)*stride+Math.floor(i)
  return lerp(lerp(bed[k],bed[k+1],i%1),lerp(bed[k+stride],bed[k+stride+1],i%1),j%1)
}

// Two broken ridgelines flank the ice stream. Broad folds carry the snow,
// while the far shorter diagonal gullies leave the bedrock exposed.
function glacierWalls(x:number,s:number){
  if(x<746||x>1800||s<6680||s>8680)return 0
  const west=x<1280
  const spine=(west?1072:1508)+34*sin(s*.013)+17*cos(s*.037)
  const along=s+.32*abs(x-spine)+11*sin(.046*x+.025*s)
  const gully=abs(sin(.033*along+.74*cos(.017*s)))+.27*cos(.157*along)+.13*sin(.34*along-.181*x)
  const crown=(west?139:177)+22*cos(.024*along)+13*sin(.048*along)
  const run=abs(x-spine)
  const wall=crown-run*(.65+.28*gully)+5*cos(.23*x+.19*s)+1.9*sin(.36*x-.47*s)
  return wall*smooth(s,6680,7420)*(1-smooth(s,8290,8680))*smooth(x,746,892)*(1-smooth(x,1640,1800))
}

function grade(x:number,s:number,base:number,projection:Projection){
  const {at,distance:d}=projection
  const west=summit.x+9-x,lip=1-smooth(hypot(west*.84,s-summit.s),10,19)
  const walk=1-smooth(d,3.2,10),meadow=smooth(at,summitAt+184,summitAt+520)
  const spireFace=smooth(d,9,19)*(1-smooth(hypot(x-spire.x,s-spire.s),14,60))
  const low=1-smooth(at,climb.start-140,climb.start+64)
  const alpine=smooth(at,climb.start-99,climb.start+115)*(1-smooth(at,summitAt-133,summitAt-55))
  const shoulder=meadow*17+low*29
  // Break up the outside of the cut with lateral ribs. Ease the first
  // nine metres into the cliff so the traversable bench remains intact.
  const fan=sin(x*.061+s*.067)+.59*cos(x*.086-s*.052)+.38*sin(.21*s+.12*x)
  const run=alpine*(14+6.4*fan)
  const apron=(1-smooth(d,8+shoulder+run*.27,32+run+32*low+33*meadow))*(1-spireFace)
  const grain=sin(s*.18-x*.12)+.51*sin(x*.31+s*.28)
  const ridge=sin(x*.073+s*.041)+sin(s*.094-x*.029)*.68+.22*grain
  const ledge=sin(.117*x+.025*s+.36*grain)+.44*cos(.24*s-.08*x)
  const bank=alpine*smooth(d,9,21)*(ridge*3.4+5.7*fan+3.2*ledge)
  const rough=(1-walk)*(.238*grain+.027*d*cos(x*.076+s*.11))+bank
  const atFire=smooth(at,10,52),atGate=smooth(circuitLength-at,56,104)
  let level=roadLevel(at)+rough
  if(atGate<1){
    const road=routeX(s)
    const direct=lerp(base,valleySurface(road,s)+rough,smooth(abs(x-road),2.6,6.5))
    level=lerp(direct,level,atGate)
  }
  const raised=lerp(base,level,apron*atFire)
  return byRiver(at)?channel(raised,projection):lerp(raised,128,lip)
}

export function highlandSurface(x:number,s:number,base:number,projected=projectRoad(x,s)){
  if(s<=4800)return base
  const east=x-routeX(s)
  if(east<=160&&s<8370&&!projected)return base
  const valley=sin(x*.026+s*.011)*3.2+sin(s*.018-x*.009)*4+1.9*cos(s*.046+.017*x)
  const crag=max(horn(x,s,true),horn(x,s,false))
  const shoulder=hillside(x,s)
  const foothills=5+valley+12*smooth(east,560,850)
  const reach=max(smooth(east,160,268)*smooth(s,4800,5150),smooth(s,8430,8570))
  const folds=5.2*sin(x*.073+s*.041)+2.6*sin(s*.094-x*.029)+1.46*cos(x*.182-s*.11)
  const rock=max(1.3,foothills,crag,shoulder-19+1.8*valley+folds,glacierWalls(x,s))
  const y=lerp(base,rock,reach)
  return projected?grade(x,s,y,projected):y
}
