import * as T from 'three';
import {terrain,chapterAt,obstaclesAt} from './route.js';
import {sprintEffort} from './sprint.js';

export const lenses=['随行','低机位','并肩','迎面','骑手视角','长焦','航拍','定点','运镜'];
// A large mouse delta can put the next eye position on the far side of the
// horse in one tick. Interpolating a chord would go straight through the seat.
export function orbitEye(eye:T.Vector3,next:T.Vector3,pivotX:number,blend:number){
  const ax=eye.x-pivotX,bx=next.x-pivotX;
  const a=Math.atan2(ax,eye.z);
  const arc=Math.atan2(bx*eye.z-ax*next.z,ax*bx+eye.z*next.z);
  if(Math.abs(arc)<.12){eye.lerp(next,blend);return;}
  const radius=T.MathUtils.lerp(Math.hypot(ax,eye.z),Math.hypot(bx,next.z),blend);
  eye.set(pivotX+Math.sin(a+arc*blend)*radius,T.MathUtils.lerp(eye.y,next.y,blend),Math.cos(a+arc*blend)*radius);
}

// Store the cover composition relative to the horse. Walk and steering start
// immediately while the title's off-centre framing resolves into the chase shot.
export function leaveCover(camera:T.PerspectiveCamera,look:T.Vector3,root:T.Vector3,heading:number,start:number){
  const offset=camera.position.clone().sub(root),target=look.clone().sub(root);
  const radius=Math.hypot(offset.x,offset.z),azimuth=Math.atan2(offset.x,offset.z)-heading;
  const lens=camera.fov,from=new T.Vector3(),up=new T.Vector3(0,1,0);
  return (t:number,eye:T.Vector3,aim:T.Vector3,center:T.Vector3,head:number)=>{
    const u=T.MathUtils.smootherstep(t-start,0,2.45);
    const a=azimuth+head,b=Math.atan2(eye.x-center.x,eye.z-center.z);
    const angle=a+u*Math.atan2(Math.sin(b-a),Math.cos(b-a));
    const d=T.MathUtils.lerp(radius,Math.hypot(eye.x-center.x,eye.z-center.z),u);
    eye.set(center.x+d*Math.sin(angle),T.MathUtils.lerp(center.y+offset.y,eye.y,u),center.z+d*Math.cos(angle));
    from.copy(target).applyAxisAngle(up,head-heading).add(center);
    aim.lerpVectors(from,aim,u);
    camera.fov=T.MathUtils.lerp(lens,camera.fov,u);
    return u===1;
  };
}

// Enclose the posed solids, including near-plane clearance. The volumes are
// tied to the same drivers as the skins, so the nose and helmet follow a nod,
// a racing crouch or a grazing pose. A close shot of open ground is unrestricted.
export function cameraClearance(body:T.Group,neck:T.Group,face:T.Group,rider:T.Group,head:T.Group){
  const shells:[T.Group,number,number,number][]=[
    [body,1.27,.63,.70],[body,1.32,.04,.77],[body,1.35,-.52,.71],
    [body,1.72,-.67,.82], // withers, reins and the rider's extended hands
    [neck,.26,-.26,.55],[neck,.54,-.38,.46],
    [face,.72,-.62,.45],[face,.71,-.97,.36],[face,.96,-.55,.34],
    [rider,1.99,0,.48],[rider,2.32,-.04,.44],[head,.16,-.03,.42]
  ];
  const center=new T.Vector3(),ray=new T.Vector3();
  return (eye:T.Vector3,focus:T.Vector3)=>{
    if(eye.distanceToSquared(body.parent!.position)>16)return false;
    head.updateWorldMatrix(true,false);
    face.updateWorldMatrix(true,false);
    ray.subVectors(eye,focus);
    const initial=ray.length();
    if(initial<1e-6)return false;
    ray.multiplyScalar(1/initial);
    // Follow the current viewing ray out of the union. Only touching volumes
    // count, so a distant rider behind a close foreground subject stays put.
    let range=initial;
    for(let i=0;i<shells.length;i++){
      const previous=range;
      for(const [node,y,z,r] of shells){
        center.set(0,y,z).applyMatrix4(node.matrixWorld).sub(focus);
        const along=center.dot(ray),span=r*r-center.lengthSq()+along*along;
        if(span>0&&(range-along)**2<span)range=along+Math.sqrt(span)+.001;
      }
      if(previous===range)break;
    }
    if(range===initial)return false;
    eye.copy(focus).addScaledVector(ray,range);
    return true;
  };
}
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
    if(auto)id=cuts[chapterAt(s)%cuts.length][Math.floor(t/7)%4];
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

// Trees, rocks and small props clear the saddle in both renderers. Keep
// the camera outside buildings on sustained shots. Measure the requested
// arm each tick, so a previous correction cannot compound at the edge.
export function clearTrail(eye:T.Vector3,focus:T.Vector3,s:number,dt=Infinity,previous=0){
  const dx=eye.x-focus.x,dz=eye.z-focus.z,dy=eye.y-focus.y
  const reach=Math.hypot(dx,dz)
  if(reach<=2.45)return 0
  let limit=reach
  for(let d=1.6;d<=reach+.4;d+=.5){
    const u=Math.min(1,d/reach),x=focus.x+dx*u,z=s-focus.z-dz*u
    for(const obstacle of obstaclesAt(x,z)){
      if(obstacle.fades)continue
      const {x:ox,z:oz,r,stone}=obstacle
      const along=((ox-focus.x)*dx+(s-oz-focus.z)*dz)/reach
      if(along<1||along>reach+r)continue
      if(stone&&stone.top+.3<focus.y+dy*Math.min(1,along/reach))continue
      const lateral=Math.abs((ox-focus.x)*dz-(s-oz-focus.z)*dx)/reach
      const weight=1-T.MathUtils.smoothstep(lateral,r-.15,r+.6)
      limit=Math.min(limit,T.MathUtils.lerp(reach,Math.max(2.45,along-r-.32),weight))
    }
  }
  // A passing corner can change the geometric limit by several metres.
  // Bound motion in metres per second and settle more slowly on release.
  const delta=(reach-limit-previous)*(1-Math.exp(-dt*4))
  const pull=Math.min(reach-2.45,previous+T.MathUtils.clamp(delta,-1.1*dt,1.5*dt))
  if(pull>0)eye.lerp(focus,pull/reach)
  return pull
}

// After a whistle, keep the rider and the lamb on opposite sides of the
// frame. Ease back to the previous orbit as the pen falls behind.
export function shepherdView(eye:T.Vector3,aim:T.Vector3,root:T.Vector3,s:number,t:number,
    lamb:import('./shepherd.js').Lamb,aspect:number){
  if(lamb.phase==='idle'||lamb.phase==='greet')return
  const dx=lamb.x-root.x,dz=s-lamb.s,range=Math.hypot(dx,dz)
  const weight=T.MathUtils.smoothstep(t-lamb.called,3.3,4.8)*
    (1-T.MathUtils.smoothstep(range,6.8,12.5))*
    (lamb.phase==='home'?1-T.MathUtils.smoothstep(t-lamb.arrived,3,5):1)
  if(!weight)return
  const angle=T.MathUtils.clamp(Math.atan2(dz,Math.max(1.7,-dx)),-.24,.69)
  const radius=Math.max(7,range*1.12)*Math.max(1,1.1/aspect)
  const x=root.x+.5*dx,z=.5*dz,y=root.y+1.17
  const mix=(a:number,b:number)=>T.MathUtils.lerp(a,b,weight)
  aim.set(mix(aim.x,x),mix(aim.y,y),mix(aim.z,z))
  eye.set(mix(eye.x,x+radius*Math.sin(angle)),mix(eye.y,y+3.1),mix(eye.z,z+radius*Math.cos(angle)))
}
