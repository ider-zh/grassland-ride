import {MathUtils} from 'three'
import {projectRoad,sections,type Projection} from './circuit.js'

const {sin,cos,abs,max,min}=Math
const {lerp,smoothstep:smooth}=MathUtils
const ice=sections[1]
export const bridgeAt=ice.start+1392
export const riverStart=ice.start+21,riverEnd=ice.end-24
export const riverGrade=(at:number)=>lerp(31,63,smooth(at,ice.start,ice.end))

// The river climbs with its valley. Specify its banks in the road frame,
// so the crossing, the actual bed and the moving foam all agree on bends.
export function river(at:number){
  const u=at-ice.start,arch=abs(at-bridgeAt)
  const bridge=1-smooth(arch,0,33)
  const wiggle=2.4*sin(.039*u)+.95*sin(u*.091)+.36*sin(u*.134)
  const lane=(14.5+wiggle*(1-bridge))*(1-2*smooth(at-bridgeAt,-24,24))
  const width=4.85+.64*sin(.071*u)+.4*cos(.17*u)
  const inner=abs(u-475),outer=abs(u-990)
  const ford=1-smooth(min(inner,outer),24,64)
  const spur=(lane+10.5)*smooth(u,408,532)*(1-smooth(u,935,1058))
  const fade=smooth(at,riverStart,riverStart+32)*(1-smooth(at,riverEnd-40,riverEnd))
  const level=riverGrade(at)
  const y=level-1.25-2.04*bridge
  return {lane,width,y,spur,ford,fade,arch,level}
}
export function byRiver(at:number){return at>riverStart&&at<riverEnd}

export function channel(base:number,{at,offset}:Projection,deck=true){
  const r=river(at),d=abs(offset-r.lane)
  if(deck&&r.arch<=15&&abs(offset)<3.3)return r.level
  if(d>r.width+5)return base
  const bed=r.y-lerp(1.45,.155,r.ford)+.03*cos(offset*1.7+at*.86)
  const beach=r.y+smooth(d,r.width-.58,r.width+4.3)*(r.level-r.y)
  const y=lerp(bed,beach,smooth(d,r.width-1.86,r.width+.19))
  return lerp(base,y,r.fade*(1-smooth(d,r.width+3,r.width+5)))
}
export function glacierAccess(p:Projection,margin:number){
  const r=river(p.at),edge=abs(p.offset)
  if(r.arch<=15.7+margin&&edge<5.25+margin)return edge<2.23-margin
  const d=abs(p.offset-r.lane)
  if(r.ford>.93||d>=r.width+.15+margin)return true
  return channel(r.level,p,false)>r.y-.30+margin*.21
}
export function meltContact(x:number,s:number,y:number){
  if(x<815||s<7150||s>8580||y<22||y>66)return false
  const p=projectRoad(x,s)
  if(!p||!byRiver(p.at))return false
  const r=river(p.at)
  return abs(p.offset-r.lane)<r.width+.3&&y<r.y+.035
}
