import {smooth} from './attenuation.js'
import type {Listener,SoundPoint} from './listener.js'
import {terrain} from '../route.js'

// Audio uses absolute negative Z. Only a sounding source, never every bird
// in a flock, pays for a terrain query. Skip the two contact patches.
export function obstruction(a:SoundPoint,b:SoundPoint,height:(x:number,s:number)=>number=terrain){
  const dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz)
  if(span<3.5)return 0
  const segments=Math.min(13,Math.ceil(span/2))
  let depth=0
  for(let i=1;i<segments;i++){
    const u=i/segments,y=a.y+(b.y-a.y)*u
    depth=Math.max(depth,height(a.x+dx*u,-a.z-dz*u)-y)
    if(depth>=1.6)return 1
  }
  return smooth((depth-.08)/1.52)
}

// Project onto the camera axes instead of using a world-space heading.
// Crossing any edge of the screen gradually changes prominence. Nearby
// calls remain faintly audible to the rear so a turn doesn't chop a note.
export function framing(ear:Listener,p:SoundPoint){
  const {position:o,forward:f,up:v}=ear
  const x=p.x-o.x,y=p.y-o.y,z=p.z-o.z
  const depth=x*f.x+y*f.y+z*f.z
  const d=Math.hypot(x,y,z)
  if(d<.1)return 1
  const rear=.18+.23*(1-smooth((d-5)/23))
  if(depth<=0)return rear
  const up=x*v.x+y*v.y+z*v.z
  const right=x*(f.y*v.z-f.z*v.y)+y*(f.z*v.x-f.x*v.z)+z*(f.x*v.y-f.y*v.x)
  const high=depth*Math.tan((ear.fov??50)*Math.PI/360)
  const edge=Math.max(Math.abs(up),Math.abs(right)/(ear.aspect??16/9))/high
  return 1-(1-rear)*smooth((edge-.86)/.55)
}
