import {maxRideSpeed} from './cast.js'
import {sprintEffort} from './sprint.js'

// The fixed clock can accumulate up to 12 simulation steps between draws.
// Reject skipped time and discontinuities in the floating course origin.
export function continuousFrame(dt:number,travel:number){
  return dt>0&&dt<=.200001&&Math.abs(travel)<Math.max(3,maxRideSpeed*dt+.1)
}

// Both backends reproject the previous camera. Normalize to a 17 ms
// exposure and open only the near periphery further at sprint speed.
export function shutterWeights(dt:number,speed:number,blur:number){
  const amount=dt>0&&Number.isFinite(blur)?Math.min(1,Math.max(0,blur)):0
  const x=Math.min(1,Math.max(0,(speed-3)/4))
  return {
    strength:amount*Math.min(1,.017/Math.max(.001,dt))*x*x*(3-2*x),
    burst:amount*sprintEffort(speed)
  }
}
