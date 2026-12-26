import type {LocateBird,WildlifeBatch} from './life.js'
import {MathUtils} from 'three'
import {arcAt,sampleRoad} from './circuit.js'
import {roadLevel} from './highlands.js'

const {sin,cos,abs,hypot}=Math
const {smoothstep:smooth}=MathUtils
const crossings=[13420,13676,13900,14170,14470].map(marker=>{
  const at=arcAt(marker)
  return {...sampleRoad(at),y:roadLevel(at)+13}
})

// Flights travel across the pass in world space. Each pair lags its
// neighbour by a fraction of a wingbeat and glides on the same updraft.
export function wildGeese(draw:WildlifeBatch,locate:LocateBird,x:number,s:number,t:number){
  if(s<5270||s>6720||x<50)return
  for(const [i,gate] of crossings.entries()){
    if(hypot(x-gate.x,s-gate.s)>169)continue
    const wind=((48.7+t+7.83*(i-1))%33-13.2)*9.7
    const heading=gate.yaw-Math.PI*.5,dx=-sin(heading),ds=cos(heading)
    for(let j=0;j<11;j++){
      const wing=(j%2===0?1:-1)*Math.ceil(j/2),n=abs(wing)
      const along=wind-n*4.4+sin(j*17)*.55
      const across=wing*3.45+sin(t*.71+j)*.4
      const east=gate.x+dx*along+ds*across
      const north=gate.s+ds*along-dx*across
      const distance=hypot(east-x,north-s)
      const size=1.31*(1-smooth(distance,99,157))*(1-smooth(abs(along),117,145))
      if(size<.03)continue
      const cycle=t*14.8-j*.83+sin(j*7.04)*1.6
      const glide=smooth(sin(t*1.6-n*.34),-.51,.29)
      const lift=.82*sin(.77*t-j*.41)+.08*cos(cycle)*glide
      const y=gate.y+lift+.26*wing
      locate({id:'geese-'+i+'-'+j,group:'geese-'+i,species:'goose',lift:null,x:east,y,z:-north})
      draw.place(east,y,s-north,heading+.07*sin(.61*t-j),.054*sin(.72*t-j),size,.11*sin(.82*t+n))
      draw.oval(0x665f59,0,0,0,.106,.098,.34)
      draw.oval(0xebd4ad,0,-.048,-.038,.095,.069,.26)
      draw.oval(0x2a2631,0,.003,.32,.138,.043,.181,.11)
      draw.limb(0x373342,0,.025,-.23,0,.115,-.59,.047)
      draw.oval(0xffebd1,0,.12,-.596,.064,.067,.081)
      draw.limb(0xd18938,0,.107,-.61,0,.093,-.737,.038)
      for(const side of [-1,1])draw.wing(0x56545d,side,.13+.62*glide*sin(cycle))
    }
  }
}
