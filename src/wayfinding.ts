import type {Checkpoint} from './model.js'
import {maxRideSpeed} from './cast.js'
import {startAt} from './navigation.js'
import {branchLane,finish,routeX} from './route.js'
import {beyondEdge} from './ridgeline.js'
import {milepost,validPosition} from './circuit.js'

export function checkPoint(point:Checkpoint){
  const {x,s,trail,speed,gait,meters,hour,t}=point
  if(![s,t,gait,meters,hour].every(Number.isFinite)||!Number.isInteger(gait)||gait< -1||gait>3||
    speed!==undefined&&(!Number.isFinite(speed)||speed<0||speed>maxRideSpeed)||
    x!==undefined&&!Number.isFinite(x)||point.yaw!==undefined&&!Number.isFinite(point.yaw))return false
  if(trail!==undefined)return x!==undefined&&validPosition(trail,x,s)
  return s>=-38&&s<=finish+42&&(x===undefined||Math.abs(x-routeX(s))<=161)
}

// Old saves stored a northing only. A new save keeps the actual body pose
// as well as a route reference so free riding can resume beside the trail.
export function restorePoint(point:Checkpoint){
  const {x,s,yaw,trail}=point
  const mark=trail?milepost({...trail,s}):s
  const via=point.auto?(point.chimes?'chimes':point.verge?'verge':undefined):undefined
  const path=startAt(mark,point.speed??0,via)
  if(trail)path.lap=trail.lap
  if(point.auto===false&&x!==undefined&&yaw!==undefined&&
    (path.leg!=='valley'||!beyondEdge(s,x-routeX(s),branchLane(s)))){
    const position=trail??{along:s,offset:x-routeX(s),leg:'valley',lap:0}
    Object.assign(path,position,{x,s,yaw,auto:false})
    if(point.returning&&point.gait>=0)path.assist='return'
  }
  return path
}
