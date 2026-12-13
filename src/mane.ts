import type {Horse} from './cast.js';
import type {Link} from './strands.js';
type Lock=ReturnType<typeof makeGuide>;
import * as T from 'three';
import {createSolver,guide,join} from "./strands.js";
import {createLocks} from "./locks.js";

// Each station is a cross-section of the neck: height, centre aft, width, depth.
export const neckProfile=[[-.24,.018,.314,.341],[.012,-.055,.337,.437],[.24,-.155,.303,.401],
  [.42,-.249,.257,.339],[.58,-.342,.215,.280],[.735,-.427,.163,.203],[.83,-.45,.102,.119]];

const V=(...p:number[])=>new T.Vector3(...p);
const section=V();
function profile(y:number){
  let k=1;
  while(k<neckProfile.length-1&&neckProfile[k][0]<y)k++;
  const lo=neckProfile[k-1],hi=neckProfile[k],w=T.MathUtils.clamp((y-lo[0])/(hi[0]-lo[0]),0,1);
  return section.set(T.MathUtils.lerp(lo[2],hi[2],w),T.MathUtils.lerp(lo[3],hi[3],w),
    T.MathUtils.lerp(lo[1],hi[1],w));
}

function makeGuide(at:number,layer:number,side:number,seed:number,horse:Horse){
  const e=[.18,.68,1][layer];
  const y0=.815-.396*at,drop=horse.mane*[.212,.302,.374][layer]*
    (.82+.22*Math.sin(at*Math.PI)+.128*Math.cos(seed))*(1-.42*at*at);
  const rest=[];
  for(let i=0;i<=8;i++){
    const q=i/8;
    const y=y0+.086*at**3*(1-q)-drop*q+.057*Math.sin(q*Math.PI)*(1+.23*e);
    const r=profile(y);
    const curl=(1.59+.21*Math.sin(seed))*(1-Math.exp(-2.9*q));
    const gap=.011+(.023+.048*e)*Math.sin(q*Math.PI*.86);
    rest.push(V(side*((r.x+gap)*Math.sin(curl)+.015*q),y,
      r.z+(r.y+gap)*Math.cos(curl)+.03*q*Math.cos(seed)));
  }
  return guide(rest,2,{side,at,seed,exposure:e,axis:V(0,.69,-.72),twist:.32*Math.sin(seed),
    width:[.068,.059,.036][layer]*(.9+.11*Math.cos(seed)),drag:8.8-e*2.5,
    flex:.000016+.000038*e,inertia:.42+.33*e});
}

export function createMane(neck:T.Object3D,horse:Horse){
  const guides=[],links:Link[]=[];
  // A close undercoat on both sides, a long left part and shorter
  // windward locks. Link neighbours along the same side of the crest.
  for(const side of [-1,1]){
    let lower:Lock[]=[];
    for(let layer=0;layer<3;layer++){
      const count=(side<0?[8,9,6]:[6,4,3])[layer],row=[];
      for(let i=0;i<count;i++){
        const seed=i*2.39+layer*1.1+side*.7,at=(i+.39+.17*Math.cos(seed))/count;
        const g=makeGuide(at,layer,side,seed,horse);
        if(i)join(links,row[i-1],g,.048);
        if(layer)join(links,lower[Math.floor(at*lower.length)],g,.044);
        row.push(g);guides.push(g);
      }
      lower=row;
    }
  }

  const shoulder=V(),inv=new T.Matrix4();
  const sleeves=[{start:V(),axis:V(),space:0},{start:V(),axis:V(),space:0}],normal=V();
  function arm(side:number,grip:T.Vector3,elbow:T.Vector3,reach:number){
    const sleeve=sleeves[side<0?0:1];
    sleeve.start.copy(grip);sleeve.axis.copy(elbow);
    // Reins in one hand or a pat brings the glove right into the roots.
    // The bracer then combs the locks instead of trapping pinned lengths
    // between two solid surfaces. Free fibres still follow its motion.
    sleeve.space=T.MathUtils.smoothstep(Math.abs(grip.x),.19,.295)*T.MathUtils.smoothstep(reach,0,.54);
  }
  // Sliding contact with the same elliptical sections used to mesh the neck.
  function collide(g:Lock,i:number,p:T.Vector3){
    const sleeve=sleeves[g.side<0?0:1];
    let hit=false;
    // Slide the long locks along the bracer as the hands reach down the
    // neck. Use the solved grip, not a fixed obstacle at the withers.
    const {start,axis,space}=sleeve;
    normal.subVectors(p,start);
    const u=T.MathUtils.clamp(normal.dot(axis)/Math.max(1e-5,axis.lengthSq()),0,1);
    normal.addScaledVector(axis,-u);
    const clearance=space*(.058+.018*u+g.width*.31*(1-(i/8)**2));
    if(normal.lengthSq()<clearance**2){
      p.addScaledVector(normal,clearance/Math.max(1e-6,normal.length())-1);
      hit=true;
    }
    if(p.y>.842)return hit;
    // The withers are broader than the neck. Prevent the ends dipping
    // through the coat as the head lowers, including on the shorter part.
    if(p.y<.53){
      const dz=p.z-shoulder.z,dy=p.y-shoulder.y;
      const width=.461+.29*g.width;
      const norm=(p.x/width)**2+(dy/.538)**2+(dz/.55)**2;
      if(norm<1){
        const scale=1/Math.sqrt(norm);
        p.x*=scale;
        p.y=shoulder.y+dy*scale;
        p.z=shoulder.z+dz*scale;
        hit=true;
      }
    }
    const r=profile(p.y),gap=.006+g.width*.27*(1-(i/8)**2);
    const dx=p.x/(r.x+gap),dz=(p.z-r.z)/(r.y+gap),l2=dx*dx+dz*dz;
    if(l2>=1)return hit;
    const inv=1/Math.sqrt(Math.max(l2,1e-9));
    p.x*=inv;p.z=r.z+(p.z-r.z)*inv;
    return true;
  }
  const solver=createSolver(guides,links,collide),draw=createLocks(neck,guides,horse.locks,true);
  const delta=V(),origin=V(0,.58,-.27).multiply(neck.scale),frame=new T.Matrix4();
  let air=0,windX=0,time=0,windY=0;
  function wind(g:Lock,i:number,q:number,force:T.Vector3){
    const e=g.exposure,freedom=q*(.35+.65*e);
    const wave=Math.sin(time*6.6-g.at*7-3*q+.38*Math.cos(g.seed));
    force.z+=air*freedom*(.96+.31*wave);
    force.x+=windX*(.25+freedom)+g.side*air*freedom*.19;
    force.y+=air*freedom*(windY+.29*wave)+6*(1-freedom);
    const {start,axis,space}=sleeves[g.side<0?0:1];
    if(space<1){
      normal.subVectors(g.nodes[i],start);
      normal.addScaledVector(axis,-T.MathUtils.clamp(normal.dot(axis)/Math.max(1e-5,axis.lengthSq()),0,1));
      const contact=1-T.MathUtils.smoothstep(normal.lengthSq(),.001,.017);
      force.addScaledVector(normal,contact*(1-space)*540*q);
    }
    // Restoring force is strongest near the part; tips can slide over
    // the neck rather than being pinned to its changing cross-section.
    const memory=(77+255*(1-q)**2)*(1.53-.76*e);
    force.addScaledVector(delta.subVectors(g.rest[i],g.nodes[i]),memory);
  }
  return {draw,arm,inspect:solver.inspect,update(dt:number,t:number,speed:number,gust:number,distance:number){
    time=t;air=.51*speed**2;windX=4.5*gust;
    // Express the horizontal slipstream in neck space. Lowering the neck
    // must not rotate the full pressure of the wind up into the rider's face.
    windY=.42+1.28*Math.sin(neck.rotation.x);
    inv.copy(neck.matrix).invert();
    for(const {start,axis} of sleeves){
      start.applyMatrix4(inv);axis.applyMatrix4(inv).sub(start);
    }
    shoulder.set(0,1.49,-.51).applyMatrix4(inv);
    neck.matrixWorld.multiplyMatrices(neck.parent!.matrixWorld,neck.matrix);
    // Breed proportions belong to the mesh. Keep gravity in a rigid frame.
    frame.extractRotation(neck.matrixWorld).copyPosition(neck.matrixWorld);
    solver.advance(dt,t,frame,origin,distance,wind);
  }};
}
