import * as T from 'three';
import {terrain,chapterAt} from './route.js';
import {sprintEffort} from './sprint.js';

export const lenses=['随行','低机位','并肩','迎面','骑手视角','长焦','航拍','定点','运镜'];
// azimuth, horizontal distance, elevation, target height, look-ahead, vertical field of view
const shots=[
  null,[-.39,5.3,.64,1.25,1.05,46],[-1.48,6.35,1.34,1.43,.45,37],
  [2.93,6.4,1.85,1.58,.18,37],[0,-.48,2.72,1.21,6.7,68],[2.52,14,2.1,1.58,.54,15],
  [-.59,16,13,1.15,4.7,45],[0,0,0,1.4,.2,35]
];
const cuts=[[2,6,1,3],[1,2,6,5],[3,2,1,7],[6,2,3,1],[1,3,4,7],[5,2,6,1],[6,2,1,3],[2,6,7,5],[3,6,2,1]];
export function createRig(){
  let last=-1,tripod:{x:number,s:number,y:number}|null=null;
  const headPoint=new T.Vector3();
  return (id:number,eye:T.Vector3,aim:T.Vector3,head:number,mount:import("./mount.js").Mount,camera:T.PerspectiveCamera,s:number,t:number,speed=0)=>{
    const {x,y}=mount.root.position;
    const auto=id===8;
    if(auto)id=cuts[chapterAt(s)][Math.floor(t/7)%4];
    const cut=id!==last;last=id;
    // Keep the tripod and telephoto framing stable. Use a restrained
    // extension for first person and for composing a side profile.
    const impulse=speed?mount.stride.cue:0;
    const extra=[6.5,5,3,3,2,0,2,0][id]*sprintEffort(speed)+[3.7,2,.9,.8,0,0,0,0][id]*impulse;
    if(!shots[id])return {cut,lens:48+extra};
    const [a,d,h,b,f,lens]=shots[id]!;
    const angle=head+a+(auto&&id!==4?.23*Math.sin(t*.39):0)-(id===1?.28*sprintEffort(speed):0);
    // Keep the view ahead of the rider's face and hat even with dynamic
    // widening disabled. The first-person camera never gets the launch kick.
    const reach=mount.stride.extension;
    let radius=d*Math.max(1,1.18/camera.aspect);
    if(id===4){
      mount.riderHead(headPoint).sub(mount.root.position);
      const along=headPoint.x*Math.sin(head)+headPoint.z*Math.cos(head);
      radius=Math.min(d-.078*mount.stride.run-.434*reach,along-.328);
    }
    aim.set(x-f*Math.sin(head),y+b,-f*Math.cos(head));
    if(id===7){
      if(cut||!tripod||Math.hypot(tripod.x-x,tripod.s-s)>19){
        const X=x-12*Math.sin(head)-4*Math.cos(head),S=s+12*Math.cos(head)-4*Math.sin(head);
        tripod={x:X,s:S,y:terrain(X,S)+1.38};
      }
      eye.set(tripod.x,tripod.y,s-tripod.s);
      return {cut,lens:T.MathUtils.clamp(207/aim.distanceTo(eye),16,53)};
    }
    eye.set(x+radius*Math.sin(angle),y+h,radius*Math.cos(angle));
    if(id===4){
      const g=mount.root.rotation.x;
      eye.y+=g*(-radius)+(mount.snapshot().seatHeight-1.93)*.22+.122*mount.stride.run-.061*reach;
      aim.y+=g*f*.7+.24*mount.stride.run;
    }
    eye.y=Math.max(eye.y,terrain(eye.x,s-eye.z)+.42);
    return {cut,lens:lens+extra};
  };
}
