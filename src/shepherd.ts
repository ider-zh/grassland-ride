import {passable} from './route.js'

export const fold={x:-40.55,s:8418.95}
const trail=[
  {x:-31.65,s:8403.5},{x:-33.8,s:8410},{x:-35.65,s:8416},
  {x:-36.55,s:8417.85},{x:-39.65,s:8418.36}
]
type Rescue='idle'|'greet'|'search'|'wait'|'walk'|'home'
export function stray(){
  return {...trail[0],phase:'idle' as Rescue,step:0,heading:.4,next:1,called:-100,arrived:-100,moving:false}
}
export type Lamb=ReturnType<typeof stray>

// The dog finds the lamb first. The rider can keep to the road, walking
// beside it until the last turn. The dog takes over at the pen entrance.
export function guideLamb(lamb:Lamb,t:number,dt:number,calledAt:number,
    x:number,s:number,speed:number,dogX:number,dogS:number){
  const range=Math.hypot(x-lamb.x,s-lamb.s)
  if(calledAt>lamb.called&&t>=calledAt&&t-calledAt<1){
    lamb.called=calledAt
    if(lamb.phase==='idle')lamb.phase='greet'
  }
  if(lamb.phase==='greet'&&t-lamb.called>=3.3&&
      (Math.hypot(x-dogX,s-dogS)<3.2||t-lamb.called>4.8))lamb.phase='search'
  if(lamb.phase==='search'&&Math.hypot(lamb.x-dogX,lamb.s-dogS)<2.2)lamb.phase='wait'
  const moving=lamb.phase==='walk'||lamb.phase==='wait'
  const close=range<6.1&&speed<=2.55
  const inside=lamb.next===trail.length-1
  lamb.moving=false
  if(moving&&(inside||close&&s>=lamb.s-3.95)){
    const target=trail[lamb.next]
    const dx=target.x-lamb.x,ds=target.s-lamb.s,d=Math.hypot(dx,ds)
    const step=Math.min(dt*(inside?1.92:1.83),d)
    if(step>0){
      const nextX=lamb.x+dx*step/d,nextS=lamb.s+ds*step/d
      if(passable(nextX,nextS,.16)){
        lamb.x=nextX;lamb.s=nextS;lamb.step+=step*9.1
        lamb.heading=Math.atan2(-dx,ds)
        lamb.phase='walk';lamb.moving=true
        if(d<=step&&++lamb.next===trail.length){lamb.phase='home';lamb.arrived=t}
      }
    }
  }
  if(lamb.phase==='idle'||lamb.phase==='greet')return
  if(lamb.phase==='home')return {x:fold.x+2.9,s:fold.s-.6}
  // Clear the south rim of the fire before turning toward the pasture.
  if(dogS<8398&&dogX< -31)return {x:-29.8,s:8399}
  return {x:lamb.x-(lamb.next>=3?.34:1.48),s:lamb.s-(lamb.next>=3?1.14:.38)}
}
