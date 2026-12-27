/** Current pose shared across mount and wardrobe changes. */
export interface RidePose {
  phase:number; seatHeight:number; seatRate:number; lean:number; leanRate:number
  gesture:number; patStart:number; restTime:number; spur?:number; pressure?:number; leap?:number
}
export interface Options {
  tier:-1|0|1|2; weather:string; season:import('./seasons.js').Season; cycle:'day'|'fixed'|'real'|'story'
  hour:number; bloom:number; blur:number; sprintFov:boolean; music:boolean
}
export type CameraShot=[number,number,number,number,number,number]
export type Photo={look:string;dof:number;focus:number;hour:number}
export interface Surface {
  getSize(target:import('three').Vector2):import('three').Vector2
  setSize(w:number,h:number,updateStyle?:boolean):void
  setPixelRatio(ratio:number):void
  getPixelRatio():number
}
