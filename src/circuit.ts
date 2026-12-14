// x is east and s is north, in metres. Only the original valley can use
// northing as a milepost. The road beyond the fire turns back on itself.
import {finish,routeX} from './valley.js'

export const gate=5320
const stages=['pines','glacier','ascent','meadow'] as const
export type Leg='valley'|typeof stages[number]
export interface TrailPosition {leg:Leg;along:number;offset:number;lap:number}
export const mileposts=[finish,9800,11600,13000,14800] as const
export const mergeAt=mileposts[4]
const {sin,cos,atan2,hypot,ceil,max,min,floor}=Math

type Knot=[number,number]
const unit=(x:number,s:number):Knot=>{
  const l=hypot(x,s)
  return [x/l,s/l]
}
const toward=([x,s]:Knot,[u,v]:Knot)=>unit(u-x,v-s)
const knots:Knot[]=[
  [routeX(finish),finish],[-50,8510],[30,8650],[260,8685],[455,8675],[595,8645],[800,8680],[1010,8640],
  [1080,8520],[1260,8390],[1270,8110],[1370,7925],[1280,7720],[1330,7540],[1230,7420],[1050,7490],[920,7410],
  [910,7270],[965,7150],[1085,7010],[1040,6935],[870,7020],[716,7190],[644,7180],[762,6960],[662,6880],
  [648,6810],[628,6670],[608,6536],[400,6200],[206,5760],[84,5425],[54,5300],[12,5252],[-38,5264],[routeX(gate),gate]
]
const joints=[0,8,17,26,35]
const headings=knots.map((p,i)=>{
  if(!i||i===knots.length-1)return unit(routeX(p[1]+.5)-routeX(p[1]-.5),1)
  const a=toward(knots[i-1],p),b=toward(p,knots[i+1])
  return unit(a[0]+b[0],a[1]+b[1])
})
export interface Sample {x:number;s:number;at:number;yaw:number}
export const turn=(a:number)=>atan2(sin(a),cos(a))

// Bake the Hermite spline once. The very short chords are traversed by arc
// length. Heading comes from its analytic tangent, including at both joins.
function bake(){
  const points:Sample[]=[],bounds:number[]=[]
  for(let i=0;i<knots.length-1;i++){
    const [x0,s0]=knots[i],[x1,s1]=knots[i+1]
    const [u,v]=headings[i],[a,b]=headings[i+1]
    const length=hypot(x1-x0,s1-s0),n=ceil(2*length)
    for(let j=0;j<=n;j++){
      if(i&&j===0)continue
      const t=j/n,q=1-t,w=t*t*(3-2*t)
      const x=x0+(x1-x0)*w+length*t*q*(u*q-a*t)
      const s=s0+(s1-s0)*w+length*t*q*(v*q-b*t)
      const dx=(x1-x0)*6*q*t+length*((1-3*t)*q*u+(3*t-2)*t*a)
      const ds=(s1-s0)*6*q*t+length*((1-3*t)*q*v+(3*t-2)*t*b)
      const last=points.at(-1),at=last?last.at+hypot(x-last.x,s-last.s):0
      points.push({x,s,at,yaw:atan2(-dx,ds)})
      if(!last||j===n&&joints.includes(i+1))bounds.push(at)
    }
  }
  return {points,bounds}
}
const {points,bounds}=bake()
export const sections=stages.map((leg,i)=>({
  leg,start:bounds[i],end:bounds[i+1],from:mileposts[i],to:mileposts[i+1]
}))
export const circuitLength=bounds[4]
export function sectionAt(at:number){return sections[at<bounds[1]?0:at<bounds[2]?1:at<bounds[3]?2:3]}
export function arcOf(p:Pick<TrailPosition,'leg'|'along'>){
  return p.leg==='valley'?0:sections[stages.indexOf(p.leg)].start+p.along
}
export function milepost(p:Pick<TrailPosition,'leg'|'along'>&{s:number}){
  if(p.leg==='valley')return p.s
  const r=sections[stages.indexOf(p.leg)]
  return r.from+p.along*(r.to-r.from)/(r.end-r.start)
}
export function arcAt(mark:number){
  const r=sections[mark<9800?0:mark<11600?1:mark<13000?2:3]
  return r.start+(r.end-r.start)*max(0,min(1,(mark-r.from)/(r.to-r.from)))
}

const lookup=new Uint16Array(ceil(circuitLength)+1)
for(let j=0,i=0;j<lookup.length;j++){
  while(i+2<points.length&&points[i+1].at<=j)i++
  lookup[j]=i
}
export function sampleRoad(distance:number,offset=0):Sample{
  const at=max(0,min(circuitLength,distance))
  let i=lookup[floor(at)]
  while(i+2<points.length&&points[i+1].at<at)i++
  const a=points[i],b=points[i+1],u=(at-a.at)/(b.at-a.at)
  const yaw=turn(a.yaw+turn(b.yaw-a.yaw)*u)
  return {at,x:a.x+(b.x-a.x)*u+offset*cos(yaw),s:a.s+(b.s-a.s)*u+offset*sin(yaw),yaw}
}

export function setRoad(p:TrailPosition,at:number,offset=0){
  const r=sectionAt(at)
  p.leg=r.leg;p.along=at-r.start;p.offset=offset
}
export function placeRoad(p:TrailPosition&{x:number;s:number;yaw:number},at:number){
  const q=sampleRoad(at)
  setRoad(p,q.at)
  p.x=q.x;p.s=q.s;p.yaw=q.yaw
}

// Sort short chords into local buckets. Trim using the cell diagonal so
// every point in a cell can still find its nearest road. At a hairpin the
// rider's previous station can restrict the search to the current branch.
interface Chord extends Sample {dx:number;ds:number;length:number}
const cell=16,reach=88,bin=(x:number,s:number)=>floor(s/cell)*4096+floor(x/cell)
const buckets=new Map<number,Chord[]>()
function indexRoad(){
  const step=4
  let a=sampleRoad(0)
  while(a.at<circuitLength){
    const b=sampleRoad(a.at+step)
    const dx=b.x-a.x,ds=b.s-a.s,length=hypot(dx,ds)
    const edge={...a,dx:dx/length,ds:ds/length,length}
    const r=reach+length
    for(let j=floor((a.s-r)/cell);j<=floor((a.s+r)/cell);j++){
      for(let i=floor((a.x-r)/cell);i<=floor((a.x+r)/cell);i++){
        const key=j*4096+i
        let bucket=buckets.get(key)
        if(!bucket){bucket=[];buckets.set(key,bucket)}
        bucket.push(edge)
      }
    }
    a=b
  }
  for(const [key,list] of buckets){
    const i=floor((key+2048)/4096)
    const x=(key-4096*i+.5)*cell,s=(i+.5)*cell
    const d=(e:Chord)=>hypot(x-e.x-e.dx*e.length*.5,s-e.s-e.ds*e.length*.5)
    let best=Infinity
    for(const e of list)best=min(best,d(e))
    if(best>reach+14)buckets.delete(key)
    else buckets.set(key,list.filter(e=>d(e)<best+26))
  }
}
indexRoad()
export interface Projection {at:number;offset:number;distance:number}
export function projectRoad(x:number,s:number,hint?:number):Projection|undefined{
  if(s<5150||s>8800||x< -150||x>1480||x<55&&s>5650&&s<8280)return
  const list=buckets.get(bin(x,s))
  if(!list)return
  let best=reach*reach,at=-1
  for(const a of list){
    if(hint!==undefined&&Math.abs(a.at-hint)>64)continue
    const dx=x-a.x,ds=s-a.s,t=max(0,min(a.length,dx*a.dx+ds*a.ds))
    const d=(dx-t*a.dx)**2+(ds-t*a.ds)**2
    if(d<best){best=d;at=a.at+t}
  }
  if(at<0)return
  // Refine along the real tangent so the changing chord angle cannot
  // produce a ridge across the road every four metres.
  let q=sampleRoad(at)
  at=max(0,min(circuitLength,at-(x-q.x)*sin(q.yaw)+(s-q.s)*cos(q.yaw)))
  q=sampleRoad(at)
  const dx=x-q.x,ds=s-q.s
  return {at,offset:dx*cos(q.yaw)+ds*sin(q.yaw),distance:hypot(dx,ds)}
}

// Keep the clifftop protected, but let the horse walk to the west lip of
// the snow shelf. Down in the valley there is room for a second track.
const peak=bounds[3]
export function ridingWidth(at:number){
  if(at<bounds[1])return 25+5*cos(at*.017)
  if(at<bounds[2]-150)return min(41,30+(at-bounds[1])*.14)
  if(at<bounds[2]+30)return max(8,41-(at-bounds[2]+150)*.19)
  if(at<peak+300)return 7.8+1.2*sin(at*.042)
  return min(31,8+(at-peak-300)*.11)
}
export function inCorridor(x:number,s:number,margin=0,p=projectRoad(x,s)){
  if(hypot((x-639)*.84,s-6810)<12-margin)return true
  return !!p&&p.distance<ridingWidth(p.at)-margin
}

// Plan for lateral acceleration through a turn and start gathering before
// reaching it. The cap never changes the gait selected by the rider.
const caps=new Float32Array(lookup.length).fill(24)
for(let i=caps.length-2;i>=0;i--){
  const bend=Math.abs(turn(sampleRoad(i+5).yaw-sampleRoad(i-5).yaw))/10
  caps[i]=min(24,Math.sqrt(min(3.1/max(bend,.001),caps[i+1]**2+7)))
}
export function cornerSpeed(at:number){
  const i=floor(at)
  return caps[i]+((caps[i+1]??24)-caps[i])*(at-i)
}

export function positionOf({leg,along,offset,lap}:TrailPosition):TrailPosition{
  return {leg,along,offset,lap}
}
export function validPosition(data:unknown,x:number,s:number):data is TrailPosition{
  if(!data||typeof data!=='object'||![x,s].every(Number.isFinite))return false
  const {leg,along,offset,lap}=data as TrailPosition
  if(![along,offset].every(Number.isFinite)||Math.abs(offset)>170||!Number.isSafeInteger(lap)||lap<0)return false
  if(leg==='valley')return s>=-38&&s<=finish+42&&Math.abs(along-s)<.3&&Math.abs(x-routeX(s)-offset)<.3
  const section=sections.find(item=>item.leg===leg)
  if(!section||along<0||along>section.end-section.start+.001)return false
  const q=sampleRoad(section.start+along)
  return Math.hypot(x-q.x,s-q.s)<89&&Math.abs((x-q.x)*cos(q.yaw)+(s-q.s)*sin(q.yaw)-offset)<.5
}
