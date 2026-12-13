import type {Horse} from './cast.js';
import type {Link} from './strands.js';
import type {Foot} from './stride.js';
type Lock=ReturnType<typeof makeGuide>;
import * as T from 'three';
import {createSolver,guide,join} from './strands.js';
import {createLocks} from './locks.js';

const V=(...p:number[])=>new T.Vector3(...p);
const dock=V(0,1.70,.981),segments=13;

// Cross-section, length, breadth, exposure. Short dense undercoat sits
// inside the longer cover locks. The brush has a slightly asymmetric part.
const layout=[
  [0,0,1.02,.076,.18],[-.39,.12,.83,.062,.35],[.4,.14,.915,.065,.31],
  [0,.82,.94,.052,.56],[-.72,.57,.90,.045,.70],[.72,.57,1.015,.047,.81],
  [-1,-.13,1.12,.041,.94],[1,-.17,1.065,.042,.88],
  [-.55,-.78,.85,.053,.57],[.48,-.76,.96,.048,.67]
];

function makeGuide([x,z,length,width,exposure]:number[],i:number,horse:Horse){
  const rest=[V(.057*x,.033*z,.025*z)];
  for(let j=1;j<=segments;j++){
    const q=j/segments;
    const angle=j<=2?1.13-.18*(j-1):.78*Math.exp(-5*(q-.23))+.095*Math.sin(q*6+.35*z);
    const step=V(x*.071,-Math.cos(angle),Math.sin(angle)+.065*z);
    rest.push(step.setLength(j<=2?.106:length*horse.tail/(segments-2)).add(rest[j-1]));
  }
  return guide(rest,3,{x,z,width,exposure,seed:i*2.399,twist:x*.41,axis:V(1,0,0),
    drag:4.4+.65*exposure,flex:.000013+.000034*exposure,inertia:.82+.16*exposure});
}

export function createTail(body:T.Object3D,horse:Horse){
  const guides=layout.map((row,i)=>makeGuide(row,i,horse)),links:Link[]=[];
  for(const [i,g] of guides.entries()){
    if(i)join(links,guides[0],g,.098);
    if(i>=3)join(links,g,guides[i<5?1:i-2],.049);
  }
  const parent=new T.Group();parent.position.copy(dock);body.add(parent);
  const draw=createLocks(parent,guides,horse.locks);
  // The croup and both moving thighs use the very same coordinate frame
  // as the brush. Cache endpoints once per pose, not once per particle.
  const capsules=[{start:V(0,-.12,-.266),axis:V(0,-.22,-.18),radius:.353}];
  for(let i=0;i<4;i++)capsules.push({start:V(),axis:V(),radius:i%2?.135:.22});
  const invBody=new T.Matrix4(),delta=V(),step=V();
  function collide(g:Lock,i:number,p:T.Vector3){
    let hit=false;
    if(p.z>.69)return false;
    for(const c of capsules){
      delta.subVectors(p,c.start);
      const u=T.MathUtils.clamp(delta.dot(c.axis)/c.axis.lengthSq(),0,1);
      delta.addScaledVector(c.axis,-u);
      const radius=c.radius+g.width*.69;
      if(delta.lengthSq()<radius*radius){
        p.addScaledVector(delta,radius/(delta.length()||1e-6)-1);hit=true;
      }
    }
    return hit;
  }

  const solver=createSolver(guides,links,collide);
  let air=0,cross=0,time=0,run=0;
  function wind(g:Lock,i:number,q:number,force:T.Vector3){
    const e=g.exposure,fan=Math.sin(time*4.2-q*5.1+g.seed);
    // The dense brush catches the slipstream; the loose ends trail in
    // its wake. Pressure pulses travel downwind at different phase per lock.
    const pulse=Math.sin(time*8.4-5.8*q+g.x*.91+g.z*.77);
    const lift=air*(.85+.29*e)*(1.55-1.08*q*q);
    force.x+=cross*(.62+.38*e)+g.x*(1.53+1.12*run)+fan*e*(1.13+2.52*run)+1.76*pulse;
    force.z+=lift+g.z*1.93+3.4*(1-2*q)+1.52*pulse;
    force.y+=lift*(.69-1.16*q*q+.29*pulse+.17*e*Math.sin(time*5.6-q*4+g.seed));
    // The bristly transition below the bones holds its combed curve.
    force.addScaledVector(delta.subVectors(g.rest[i],g.nodes[i]),(1-q)**4*63);
  }

  return {draw,guides,points:guides[0].nodes,inspect:solver.inspect,
    update(dt:number,t:number,speed:number,turn:number,feet:Foot[],distance:number,swish:number,breeze=0){
      time=t;run=T.MathUtils.smoothstep(speed,1.65,7.4);
      air=.315*speed*speed;
      const root=body.parent!;
      cross=.19*Math.cos(root.rotation.y)+2.3*breeze-turn*1.6;
      invBody.copy(body.matrix).invert();
      for(let j=0;j<4;j++){
        const leg=feet[2+(j>>1)].joints,c=capsules[1+j];
        c.start.copy(leg[j%2]).applyMatrix4(invBody).sub(dock);
        c.axis.copy(leg[j%2+1]).applyMatrix4(invBody).sub(dock).sub(c.start);
      }
      // Only the two bones of the dock are driven. No scripted tip motion.
      const push=feet[2].push-feet[3].push;
      const yaw=.129*push+.59*swish-.12*turn;
      for(const g of guides)for(let i=1;i<=2;i++){
        const pitch=1.16-.21*(i-1)+.32*run+.08*Math.abs(swish)+.045*Math.abs(push);
        step.set(yaw*(.83+.17*i)+g.x*.071,-Math.cos(pitch),Math.sin(pitch)+.065*g.z);
        g.roots[i].copy(g.roots[i-1]).add(step.setLength(g.length[i]));
      }
      solver.advance(dt,t,body.matrixWorld,dock,distance,wind);
    }};
}
