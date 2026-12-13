import * as T from 'three';
import type {CameraShot} from './model.js';
export type Sequence=[number,string,CameraShot,CameraShot][];

// Time, lens azimuth relative to trail, dolly radius, crane height,
// aim height, lead along trail and vertical field of view.
export const shots:Sequence=[
  [0, '晨风', [-.46,9.8,1.25,2.18,2.6,39],[-.83,6.4,1.56,1.73,1.1,36]],
  [6, '听息', [-2.04,4.3,1.7,2.04,.59,39],[-1.6,4.9,1.36,1.77,.54,42]],
  [11,'启程', [.48,5.7,2.31,1.65,1.3,44],[.08,7,2.78,1.8,2.3,46]],
  [18,'逐风', [1.24,6.6,.82,1.36,.55,34],[1.78,8.5,1.25,1.56,1.32,30]],
  [26,'草浪', [-.43,7.3,2.3,1.6,1.3,40],[-.89,15,5.3,3.31,4.1,39]],
  [34,'入林', [.14,6.1,2.25,1.52,1.4,43],[.5,5.3,1.65,1.56,.81,45]],
  [39,'渡溪', [-1.13,6.9,1.04,1.26,.68,37],[-1.69,7.1,.83,1.33,.88,37]],
  [44,'雪岭', [.09,6.9,1.74,2.2,1.5,44],[-.55,12,5.55,4.1,5.3,46]],
  [53,'镜湖', [-.74,13,4.6,3.61,4.7,39],[-.37,22,6.5,6.1,9.2,42]]
];
export function shotAt(t:number,sequence=shots){return sequence.findLastIndex(([start])=>t+1e-8>=start);}
export function compose(t:number,camera:T.PerspectiveCamera,eye:T.Vector3,aim:T.Vector3,x:number,y:number,heading:number,aspect:number,sequence=shots){
  const index=shotAt(t,sequence),[start,,a,b]=sequence[index];
  const u=T.MathUtils.clamp((t-start)/((sequence[index+1]?.[0]??60)-start),0,1);
  const progress=sequence===shots?u:.47*u+.53*u*u*(3-2*u);
  const [angle,r,h,target,lead,fov]=a.map((n,i)=>T.MathUtils.lerp(n,b[i],progress));
  const radius=r*Math.max(1,1.34/aspect);
  eye.set(x+radius*Math.sin(angle+heading),y+h,radius*Math.cos(angle+heading));
  aim.set(x-lead*Math.sin(heading),y+target,-lead*Math.cos(heading));
  camera.fov=fov;camera.updateProjectionMatrix();
  return index;
}
