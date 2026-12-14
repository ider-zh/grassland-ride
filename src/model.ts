/** Portable data only. The same file can be loaded by the standalone player. */
export interface RidePose {
  phase:number; seatHeight:number; seatRate:number; lean:number; leanRate:number
  gesture:number; patStart:number; restTime:number; spur?:number; pressure?:number; leap?:number
}
export interface TrackFrame {
  trail?:import('./circuit.js').TrailPosition
  s:number; x:number; yaw:number; speed:number; meters:number; t:number; hour:number
  lean:number; gait:number; horse:string; rider:string; weather:string; pose:RidePose
  stokedAt?:number; calledAt?:number;
  eye:number[]; target:number[]; fov:number; cameraCut?:boolean
}
export interface Options {
  tier:-1|0|1|2; weather:string; cycle:'day'|'fixed'|'real'|'story'
  hour:number; bloom:number; blur:number; sprintFov:boolean; music:boolean
}
export type CameraShot=[number,number,number,number,number,number]
export type Photo={look:string;dof:number;focus:number;hour:number}
export type Checkpoint={
  trail?:import('./circuit.js').TrailPosition
  t:number;s:number;meters:number;hour:number;gait:number
  x?:number;yaw?:number;auto?:boolean;speed?:number;chimes?:boolean;verge?:boolean;returning?:boolean
  sprint?:import('./sprint.js').SprintSave
}
export interface Surface {
  getSize(target:import('three').Vector2):import('three').Vector2
  setSize(w:number,h:number,updateStyle?:boolean):void
  setPixelRatio(ratio:number):void
  getPixelRatio():number
}
