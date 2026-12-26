import type {ClothContact} from './cloth-contact.js';
import * as T from 'three';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),tau=Math.PI*2;

// The base of each panel follows the belt over the thigh. The free hem opens aft and
// sideways. Left and right share wind and saddle inputs, but have different fold phases.
export function coatPanel(contact:ClothContact,parent:T.Object3D,material:T.MeshStandardMaterial,side:number){
  const rows=15,cols=16,uv=[],idx=[],p=new T.BufferAttribute(new Float32Array((rows+1)*(cols+1)*3),3).setUsage(T.DynamicDrawUsage);
  const swing=new Float32Array((rows+1)*(cols+1)),rate=new Float32Array(swing.length);
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    uv.push(i/cols,1-j/rows);const n=j*(cols+1)+i;
    if(i<cols&&j<rows)idx.push(n,n+cols+1,n+1,n+1,n+cols+1,n+cols+2);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',p);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const panel=new T.Mesh(g,material);panel.frustumCulled=false;parent.add(panel);
  return (t:number,dt:number,air:number,gust:number,seatRate:number,roll:number)=>{
    for(let i=0;i<=cols;i++){
      const u=i/cols,edge=Math.pow(Math.abs(2*u-1),2),phase=side*.65+u*4;
      // A shallow vent shortens the cloth between two shaped hem points.
      const length=.458+.258*u-.075*Math.exp(-Math.pow((u-.40)/.12,2));
      let y=2.055,z=-.115+.266*u;
      for(let j=0;j<=rows;j++){
        const n=j*(cols+1)+i,q=j/rows,free=q*q;
        const breeze=gust*side*.10,flutter=Math.sin(t*(5.4+.33*side)-q*6+phase);
        const load=.12+.22*u+air*(.82+.19*u)+breeze-.45*seatRate
          +(.05+.09*air)*flutter*(.30+edge);
        if(j){
          const parent=swing[n-cols-1];
          const goal=j===1?load:.67*parent+.33*load;
          const stiff=134-38*q+18*(1-edge);
          rate[n]+=((goal-swing[n])*stiff-rate[n]*(15-3.5*q))*dt;
          swing[n]+=rate[n]*dt;
          const angle=T.MathUtils.clamp(swing[n]*Math.sin(q*1.56),-.32,1.55);
          const segment=length/rows;
          y-=segment*Math.cos(angle);z+=segment*Math.sin(angle);
        }
        const fold=Math.cos(u*15-.65+q*(1.65+air)+free*.55*flutter);
        const drape=Math.sin(Math.min(1,q*1.56)*Math.PI*.5);
        const fan=free*(.055+.13*air+.058*edge*air+.042*gust*side+.060*fold);
        const x=side*(.191+.251*drape+fan+.014*q*fold)+roll*.08*free;
        p.setXYZ(n,x,y+free*(.022*fold+.023*flutter*air),z+.096*q*(1-u)+.033*q*fold+.048*u*q);
        if(j>1)contact.project(p,n,side);
      }
    }
    p.needsUpdate=true;g.computeVertexNormals();
  };
}
// Angle springs transport bends down a strip of constant-length cloth. The knot
// holds its heading while the narrowing free edge can roll over or sag between gusts.
export function scarf(contact:ClothContact,parent:T.Object3D,material:T.MeshStandardMaterial){
  const rows=16,cols=4,idx=[],colors=[],points=new T.BufferAttribute(new Float32Array((rows+1)*(cols+1)*3),3).setUsage(T.DynamicDrawUsage);
  const chain=Array.from({length:rows},()=>({pitch:-.24,yaw:.10,twist:0,vp:0,vy:0,vt:0}));
  for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
    const n=j*(cols+1)+k;
    if(j<rows&&k<cols)idx.push(n,n+1,n+cols+1,n+1,n+cols+2,n+cols+1);
    const trim=k===0||k===cols;
    colors.push(trim?1.25:1,trim?1.5:.95,trim?1.26:1);
  }
  const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',points);g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const strip=new T.Mesh(g,material);parent.add(strip);strip.frustumCulled=false;
  const tip=V(),axis=V(),across=V(),normal=V();
  return (dt:number,time:number,air:number,gust:number,seatRate:number,turn:number)=>{
    const steps=Math.max(1,Math.ceil(dt*90)),h=dt/steps;
    for(let k=0;k<steps;k++)for(let j=0;j<rows;j++){
      const q=(j+.5)/rows,n=chain[j],last=chain[Math.max(0,j-1)],t=time-dt+(k+1)*h;
      const flutter=Math.sin(t*(5.3+air)-q*7.4+.53*Math.sin(t*1.82));
      const weight=.25+.29*q,gain=.14+.86*q;
      const pitch=-.79+.72*air+.30*gust-.57*seatRate + gain*(.23+.31*air+.24*gust)*flutter;
      const yaw=.14+.46*gust+.20*Math.sin(t*2.1-q*4.6)*gain-.26*turn;
      const twist=.67+gain*((.39+.59*gust)*Math.sin(t*4.6-q*6.7)+.59*flutter);
      const targetP=j?(1-weight)*last.pitch+weight*pitch:-.12+.16*air-.20*seatRate;
      const targetY=j?(1-weight)*last.yaw+weight*yaw:.20;
      const targetT=j?.63*last.twist+.37*twist:.31;
      const spring=205-100*q,damp=17-7*q;
      n.vp+=((targetP-n.pitch)*spring-damp*n.vp)*h;n.pitch+=h*n.vp;
      n.vy+=((targetY-n.yaw)*spring-damp*n.vy)*h;n.yaw+=h*n.vy;
      n.vt+=((targetT-n.twist)*spring-damp*n.vt)*h;n.twist+=h*n.vt;
    }
    tip.set(.093,.036,.049);
    for(let j=0;j<=rows;j++){
      const q=j/rows,n=chain[Math.max(0,j-1)],c=Math.cos(n.pitch);
      axis.set(Math.sin(n.yaw)*c,Math.sin(n.pitch),Math.cos(n.yaw)*c);
      if(j)tip.addScaledVector(axis,.82/rows);
      across.set(1,0,0).addScaledVector(axis,-axis.x).normalize().applyAxisAngle(axis,n.twist);
      normal.crossVectors(axis,across);
      for(let k=0;k<=cols;k++){
        const u=k/cols-.5,w=u*(.066+.039*Math.sin(q*2.1));
        const ridge=.013*(1-4*u*u)*(.5+q),notch=j===rows?.025*(1-2*Math.abs(u)):0;
        points.setXYZ(j*(cols+1)+k,tip.x+across.x*w+normal.x*ridge-axis.x*notch,tip.y+across.y*w+normal.y*ridge-axis.y*notch,tip.z+across.z*w+normal.z*ridge-axis.z*notch);
        if(j)contact.project(points,j*(cols+1)+k);
      }
    }
    points.needsUpdate=true;g.computeVertexNormals();
  };
}
// Radius along each garment, measured from the proximal joint. A small
// overlap covers the elbow and knee in both flexion and extension.
const sections={
  sleeve:[[-.17,.15],[-.1,.78],[.09,1.06],[.35,1],[.68,.84],[.75,.93],[.8,.84],[.9,.87],[1,.76],[1.12,.55],[1.17,.08]],
  bracer:[[-.18,.03],[-.12,.65],[0,.95],[.19,1.13],[.32,1.06],[.36,1.1],[.43,1.08],[.87,.77],[.94,.78],[1,.69],[1.07,.08]],
  thigh:[[-.14,.05],[-.04,.84],[.18,1.01],[.39,1.02],[.65,.87],[.84,.81],[1,.76],[1.10,.55],[1.14,.06]],
  boot:[[-.1,.02],[-.05,.78],[.07,1.04],[.12,1.13],[.17,1.11],[.19,.99],[.35,1],[.72,.75],[.92,.73],[1.03,.87],[1.1,.04]]
};
export function dressedLimb(parent:T.Object3D,mat:T.MeshStandardMaterial,rx:number,rz:number,part:keyof typeof sections,side:number){
  const points=sections[part].map(([t,r])=>new T.Vector2(r,t));
  const g=new T.LatheGeometry(points,16),m=new T.Mesh(g,mat),v=V(),up=V(0,1,0);
  const names={sleeve:'Arm',bracer:'Forearm',thigh:'Thigh',boot:'Boot'};
  m.name='Rider_'+(side<0?'L_':'R_')+names[part];
  m.frustumCulled=false;parent.add(m);
  return (a:T.Vector3,b:T.Vector3)=>{
    v.subVectors(b,a);m.position.copy(a);m.scale.set(rx,v.length(),rz);
    m.quaternion.setFromUnitVectors(up,v.normalize());
  };
}
// A fixed length of leather is paid out for each seat position. Fit its arc
// between the grip and the bit, with clearance round the horse's cheek.
export function rein(parent:T.Object3D,mat:T.MeshStandardMaterial,side:number){
  const rows=25,sides=8,g=new T.BufferGeometry(),idx=[],colors=[];
  const p=new T.BufferAttribute(new Float32Array(rows*sides*3),3).setUsage(T.DynamicDrawUsage);
  const delta=V(),tangent=V(),width=V(),edge=V(),center=V();
  const arch=Array.from({length:rows},(_,i)=>Math.sin(Math.PI*i/(rows-1)));
  const slope=Array.from({length:rows},(_,i)=>Math.PI*Math.cos(Math.PI*i/(rows-1)));
  for(let j=0;j<rows;j++)for(let i=0;i<sides;i++){
    const k=j*sides+i,h=j*sides+(i+1)%sides;
    if(j)idx.push(k-sides,h-sides,k,k,h-sides,h);
    const piping=i%4===0;
    colors.push(1,piping?.75:.98,piping?.51:.96);
  }
  g.setIndex(idx);g.setAttribute('position',p);g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;parent.add(mesh);
  let sag=.12;
  return (hand:T.Vector3,bit:T.Vector3,paid:number,dt:number,takeover:number,lower:number)=>{
    delta.subVectors(bit,hand);
    // Move the outside rein over the mane when both straps share a hand.
    const bow=side*(.197+.122*takeover+.086*lower);
    const lift=.145*takeover;
    paid=Math.max(paid,delta.length()+.065+.18*takeover);
    function arc(depth:number){
      let length=0;
      for(let j=2;j<rows;j+=2){
        const h=2/(rows-1),bend=arch[j]-arch[j-2];
        length+=Math.hypot(delta.x*h+bow*bend,delta.y*h-depth*bend+lift*(arch[j]*(1-j/(rows-1))-arch[j-2]*(1-(j-2)/(rows-1))),delta.z*h);
      }
      return length;
    }
    let lo=.012,hi=.33;
    for(let k=0;k<9;k++){
      const mid=(lo+hi)*.5;
      if(arc(mid)<paid)lo=mid;else hi=mid;
    }
    const target=(lo+hi)*.5;
    sag=T.MathUtils.lerp(sag,target,1-Math.exp(-dt*(target<sag?36:17)));
    for(let j=0;j<rows;j++){
      center.copy(hand).addScaledVector(delta,j/(rows-1));center.x+=bow*arch[j];center.y+=(lift*(1-j/(rows-1))-sag)*arch[j];
      tangent.copy(delta);tangent.x+=bow*slope[j];tangent.y+=(lift*(1-j/(rows-1))-sag)*slope[j]-lift*arch[j]/(rows-1);tangent.normalize();
      width.set(0,1,0).addScaledVector(tangent,-tangent.y).normalize();edge.crossVectors(tangent,width);
      for(let i=0;i<sides;i++){
        const a=.015*Math.cos(i*tau/sides),b=.007*Math.sin(i*tau/sides);
        p.setXYZ(j*sides+i,center.x+width.x*a+edge.x*b,center.y+width.y*a+edge.y*b,center.z+width.z*a+edge.z*b);
      }
    }
    p.needsUpdate=true;g.computeVertexNormals();return sag;
  };
}

// Solve a bent two-link arm to a spring-following wrist; rotate the closed
// hand between the sleeve direction and the line of pull through the grip.
export function ridingArm(side:number,upper:ReturnType<typeof dressedLimb>,forearm:ReturnType<typeof dressedLimb>,cuff:T.Object3D,palm:T.Object3D,strap:ReturnType<typeof rein>,openHand:(value:number)=>void){
  const wrist=V(),velocity=V(),goal=V(),direction=V(),pole=V(),elbow=V(),grip=V(),fore=V(),pull=V();
  const handAxis=V(0,0,-1),rotation=new T.Quaternion(),gripLocal=V(-side*.014,-.010,-.079);
  const upperLength=.293,foreLength=.262;
  const raised=new T.Quaternion(),roll=new T.Euler(),anchor=V(),mouth=V();
  let ready=false,sag=0,opening=0;
  return {
    grip,elbow,
    inspect:()=>({wrist:wrist.toArray(),elbow:elbow.toArray(),grip:grip.toArray(),sag,opening,anchor:anchor.toArray(),bit:mouth.toArray()}),
    update(shoulder:T.Vector3,bit:T.Vector3,run:number,turn:number,dt:number,salute:number,ease:number,otherGrip:T.Vector3,pat:number,contact:T.Vector3,lower=0,t=0,burst=0,cue=0,fold=0){
      // Measure actual bit displacement relative to the mean neck angle in each gait.
      mouth.copy(bit);
      const nod=T.MathUtils.clamp(bit.y-(2.15-.23*run),-.17,.16);
      const reach=T.MathUtils.clamp(bit.z+1.54+.09*run,-.16,.16);
      goal.set(side*(.225+.043*run)+.026*turn+.24*(shoulder.x-side*.174),
        2.14+.046*run+.51*nod+.31*(shoulder.y-(2.43-.12*run)),
        -.393-.212*run+.59*reach+.31*nod+.32*(shoulder.z-(-.063-.30*run)));
      goal.x+=.19*(bit.x-side*.149)+.026*side*ease;
      goal.z+=ease*.059-.128*burst-.126*cue-.72*fold;
      goal.y+=ease*.055-.023*burst-.046*cue-.28*fold;
      goal.x+=side*(.105*burst-.021*cue);
      goal.lerp(direction.set(.344*side,2.042,-.487),lower);
      const gesture=Math.max(salute,pat),release=side<0?gesture:0;
      const takeover=T.MathUtils.smoothstep(release,0,.33);
      // Gather both reins near the withers before opening the left glove.
      const gathered=T.MathUtils.smoothstep(gesture,0,.29);
      goal.x-=side*.139*gathered;
      goal.y+=.066*gathered;
      if(release){
        const wave=Math.sin(12*t);
        goal.lerp(direction.copy(contact).add(pole.set(-.067,.032,.08)),T.MathUtils.smoothstep(pat,.21,.92));
        goal.lerp(direction.copy(shoulder).add(pole.set(-.252-.064*wave,.365,-.178)),T.MathUtils.smoothstep(salute,.24,.94));
      }
      if(!ready){wrist.copy(goal);ready=true;}
      const spring=223+run*50+release*135+184*burst+120*Math.abs(cue);
      velocity.addScaledVector(direction.subVectors(goal,wrist),spring*dt).multiplyScalar(Math.exp(-(18+release*5)*dt));
      wrist.addScaledVector(velocity,dt);
      // Once the leather straightens, contact carries the wrist forward on the
      // same frame. Reserve the arc round the cheek when measuring available reach.
      const paid=1.151-.124*run+side*turn*.012+.093*ease+1.09*lower+.065*gesture;
      grip.copy(gripLocal).applyQuaternion(palm.quaternion).add(wrist);
      pull.subVectors(bit,grip);
      const takeUp=Math.max(0,pull.length()+.037-paid)*(1-release);
      pull.normalize();wrist.addScaledVector(pull,takeUp);
      if(takeUp>0)velocity.addScaledVector(pull,-Math.min(0,velocity.dot(pull)));
      direction.subVectors(wrist,shoulder);
      const span=T.MathUtils.clamp(direction.length(),.15,upperLength+foreLength-.009);
      direction.normalize();wrist.copy(shoulder).addScaledVector(direction,span);
      pole.set(side*.34,-.93,.76);pole.addScaledVector(direction,-pole.dot(direction)).normalize();
      const along=(upperLength**2-foreLength**2+span**2)/(2*span);
      elbow.copy(shoulder).addScaledVector(direction,along).addScaledVector(pole,Math.sqrt(Math.max(0,upperLength**2-along**2)));
      upper(shoulder,elbow);forearm(elbow,wrist);
      fore.subVectors(wrist,elbow).normalize();pull.subVectors(bit,wrist).normalize();
      fore.lerp(pull,.45*(1-release)).normalize();rotation.setFromUnitVectors(handAxis,fore);
      if(release){
        raised.setFromEuler(roll.set(1.52,1.25,.27*Math.sin(t*12),'ZYX'));
        rotation.slerp(raised,T.MathUtils.smoothstep(salute,.33,.96));
        raised.setFromEuler(roll.set(-.19,-.13,.28));
        rotation.slerp(raised,T.MathUtils.smoothstep(pat,.29,.88));
      }
      opening=T.MathUtils.smoothstep(release,.29,.77);
      openHand(opening);
      palm.position.copy(wrist);palm.quaternion.slerp(rotation,dt?1-Math.exp(-17*dt):1);
      cuff.position.lerpVectors(elbow,wrist,.91);cuff.quaternion.setFromUnitVectors(handAxis,fore.subVectors(wrist,elbow).normalize());
      grip.copy(gripLocal).applyQuaternion(palm.quaternion).add(wrist);
      anchor.copy(grip).lerp(otherGrip,takeover);
      sag=strap(anchor,bit,paid,dt,takeover,lower);
      // Either forearm may pass over the roots when the reins are
      // gathered. Only the extended two-handed hold is a rigid obstacle.
      return burst*(1-gathered);
    }
  };
}
