import type {SoundFoot,SoundFrame} from './listener.js'

export interface RideSound extends SoundFrame {speed:number;t:number;s:number;impacts:number}
export interface SoundStep {
  time:number;t:number;speed:number;s:number
  ambience:SoundFrame & {feet:SoundFoot[]}
}

// The mount owns reusable shoe transforms. Copy the point on contact,
// while the listener and wildlife snapshots are distinct for each tick.
export function soundStep(state:RideSound,time:number):SoundStep{
  const {speed,t,s,feet=[],x,hour,rain,snow,wind,water,listener,yaw,spur,sources,mark}=state
  const hits:SoundFoot[]=[]
  for(const {impact,fore,side,sole} of feet){
    if(impact)hits.push({impact,fore,side,sole:{x:sole.x,y:sole.y,z:sole.z}})
  }
  return {speed,t,s,time,ambience:{x,hour,rain,snow,wind,water,listener,yaw,spur,sources,mark,feet:hits}}
}
