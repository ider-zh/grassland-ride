// Position, local hour, gait, cast for the offline cut, opening and closing lens.
import type {PerspectiveCamera,Vector3} from 'three'
import type {CameraShot} from './model.js'
export const stops:[number,number,number,number,CameraShot,CameraShot][]=[
  [21,7.15,0,0,[-2.32,6.65,1.66,1.42,.12,35],[-1.48,6.3,1.46,1.55,.23,35]],
  [41,7.45,1,0,[-1.39,5.25,1.03,1.35,.22,39],[-.64,6.65,1.73,1.54,.59,40]],
  [1093,9.5,2,1,[.68,8.17,1.29,1.57,1.11,37],[1.53,6.6,1.08,1.38,.54,34]],
  [2103,11.3,2,1,[-.91,7.6,2.14,1.71,1,39],[-1.64,6.43,1.42,1.37,.4,38]],
  [3090,12.2,2,2,[.38,7.75,2.08,1.5,.6,38],[.86,10.6,3.3,2.29,2.39,40]],
  [3300,13.6,3,2,[-1.29,5.8,1.67,1.49,-.34,35],[-.74,5.96,1.8,1.48,.04,36]],
  [4430,15.5,1,2,[-.24,6.8,2.28,1.66,1.25,43],[.59,6.4,2.11,1.9,.81,41]],
  [5700,16.9,2,0,[2.68,7.5,1.76,1.59,.24,36],[1.51,7.8,1.16,1.46,.48,31]],
  [5897,18.12,2,0,[-1.16,8.35,2.38,1.42,.43,36],[-.48,14.35,5.7,1.61,1.86,38]],
  [6774,18.47,2,0,[-1.4,7.46,1.23,1.49,.32,32],[-.65,13.7,4.54,2.96,3.1,39]],
  [7509,18.73,-1,0,[-2.37,6.25,1.48,1.34,.54,39],[-1.96,5.33,1.08,1.21,.64,36]],
  [8379,21.4,1,0,[-.57,7.9,1.72,1.73,1.4,41],[-.19,13.3,5.5,3.37,5.26,43]]
];

export function composeTour(t:number,camera:PerspectiveCamera,eye:Vector3,aim:Vector3,x:number,y:number,heading:number){
  const i=Math.min(11,Math.floor((t+1e-8)/5));
  const [,,,,a,b]=stops[i];
  const u=Math.max(0,Math.min(1,t/5-i));
  const [azimuth,r,h,offset,lead,fov]=a.map((n,k)=>n+(b[k]-n)*u);
  const radius=r*Math.max(1,1.34/camera.aspect);
  const angle=azimuth+heading;
  eye.set(x+Math.sin(angle)*radius,y+h,Math.cos(angle)*radius);
  aim.set(x-lead*Math.sin(heading),y+offset,-lead*Math.cos(heading));
  camera.fov=fov;camera.updateProjectionMatrix();
  return i;
}
