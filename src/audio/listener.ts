import * as T from 'three'

export interface SoundPoint {x:number;y:number;z:number}
export interface Listener {
  position:SoundPoint
  forward:SoundPoint
  up:SoundPoint
  fov?:number
  aspect?:number
}
export type BirdSpecies='songbird'|'eagle'|'goose'
export interface BirdSource extends SoundPoint {
  id:string
  species:BirdSpecies
  group:string
  // The whole flock flushes together, staggered visually over a few ticks.
  lift:number|null
  airborne?:boolean
  activity?:'alert'|'feeding'|'flight'|'landing'
  size?:number
  dip?:{x:number;s:number}
}
export type AnimalKind='bird'|'horse'|'dog'|'sheep'|'deer'
export type WorldSounds=Partial<Record<AnimalKind,SoundPoint>>&{birds?:readonly BirdSource[]}
export interface SoundFoot {impact:boolean;fore:boolean;side:number;sole:SoundPoint;stance?:boolean|null}
export interface SoundFrame {
  feet?:readonly SoundFoot[]
  x?:number;hour?:number;rain?:number;snow?:number;wind?:number;water?:boolean
  yaw?:number;spur?:number;listener?:Listener;sources?:WorldSounds;mark?:number
}

export function listenerPose(camera:T.Camera,s:number){
  const position=camera.getWorldPosition(new T.Vector3()),rotation=camera.getWorldQuaternion(new T.Quaternion())
  position.z-=s
  const perspective=camera as T.PerspectiveCamera
  return {position,forward:new T.Vector3(0,0,-1).applyQuaternion(rotation),up:new T.Vector3(0,1,0).applyQuaternion(rotation),
    fov:perspective.isPerspectiveCamera?perspective.getEffectiveFOV():48,aspect:perspective.aspect??16/9}
}

export function distance(a:SoundPoint,b:SoundPoint){
  return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
}

// Resolved once per simulation step, after the final camera collision pass.
export interface SoundScene extends Required<SoundFrame>{
  t:number;s:number;y:number;speed:number;run:number;burst:number;night:number
}
