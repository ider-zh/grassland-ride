import * as T from 'three';

const V=()=>new T.Vector3();
const array=<T>(n:number,fn:(i:number)=>T)=>Array.from({length:n},(_,i)=>fn(i));


// Positions are in the attachment's frame. Each guide carries a rest curve,
// pinned roots, linear velocities, and per-substep XPBD multipliers.
interface Physics {flex:number;inertia:number;drag:number;axis:T.Vector3;twist:number;width:number}
export type Guide=ReturnType<typeof guide>;
export interface Link {a:T.Vector3;b:T.Vector3;limit:number;lambda:number;compliance:number}
type Wind<G>=(g:G,i:number,q:number,force:T.Vector3)=>void;
export function guide<P extends Physics>(rest:T.Vector3[],pins:number,options:P){
  const n=rest.length;
  const edge=rest.map((p,i)=>V().subVectors(p,rest[Math.max(i-1,0)]));
  return {...options,rest,pins,edge,length:edge.map(e=>e.length()),
    bend:edge.map((e,i)=>V().subVectors(e,edge[Math.max(i-1,0)])),
    nodes:rest.map(p=>p.clone()),before:array(n,V),velocity:array(n,V),
    roots:rest.slice(0,pins).map(p=>p.clone()),start:array(pins,V),
    stretchLambda:new Float64Array(n),bendLambda:array(n,V)};
}

// Unilateral links leave slack between adjacent locks. Their ends can split
// without pulling a short strand all the way to the end of a long one.
export function join(links:Link[],a:Guide,b:Guide,slack:number){
  for(let i=Math.max(a.pins,b.pins);i<a.nodes.length;i+=2){
    const q=i/(a.nodes.length-1);
    links.push({a:a.nodes[i],b:b.nodes[i],limit:a.rest[i].distanceTo(b.rest[i])+slack*q*q,
      lambda:0,compliance:.00003+.00028*q*q});
  }
}

export function createSolver<G extends Guide>(guides:G[],links:Link[],collide:(g:G,i:number,p:T.Vector3)=>boolean){
  const d=V(),curvature=V(),force=V(),gravity=V(),inverse=new T.Quaternion();
  const location=V(),prior=V(),velocity=V(),change=V(),accel=V();
  let lastTime=NaN,started=false;

  // A glove pushing directly along a link can leave the length and
  // contact projections exactly opposed. Only in this degenerate case
  // search along the fixed-length sphere, favouring the previous bend.
  const radial=V(),across=V(),along=V(),probe=V(),projected=V(),inside=V();
  function slide(g:G,i:number,parent:T.Vector3,child:T.Vector3){
    const length=g.length[i];
    radial.subVectors(child,parent);
    if(radial.lengthSq()<1e-12)radial.copy(g.edge[i]);
    radial.normalize();
    across.subVectors(g.before[i],parent);
    across.addScaledVector(radial,-across.dot(radial));
    if(across.lengthSq()<1e-12){
      if(Math.abs(radial.x)<.8)across.set(1,0,0);else across.set(0,0,1);
      across.addScaledVector(radial,-across.dot(radial));
    }
    across.normalize();along.crossVectors(radial,across);
    for(let angle=.0125;angle<Math.PI;angle*=2){
      const span=length*Math.sin(angle),offset=length*Math.cos(angle);
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4;
        probe.copy(parent).addScaledVector(radial,offset)
          .addScaledVector(across,span*Math.cos(a)).addScaledVector(along,span*Math.sin(a));
        if(collide(g,i,projected.copy(probe))&&projected.distanceToSquared(probe)>1e-14)continue;
        // Refine the first clear arc back towards contact, so the lock
        // doesn't pop to the outside edge of the angular search interval.
        inside.copy(parent).addScaledVector(radial,length);
        child.copy(probe);
        for(let pass=0;pass<6;pass++){
          probe.lerpVectors(inside,child,.5).sub(parent).setLength(length).add(parent);
          if(collide(g,i,projected.copy(probe)))inside.copy(probe);else child.copy(probe);
        }
        return;
      }
    }
  }

  function relax(g:Guide,h2:number){
    const {nodes:p,pins,length,bendLambda,stretchLambda}=g;
    // Vector curvature constraint: D²p = D²rest. The root is stiff, the
    // tip flexible. Treat the pinned vertices as having zero inverse mass.
    for(let i=pins;i<p.length;i++){
      const q=i/(p.length-1),alpha=g.flex*(.18+q*q*3)/h2;
      const b=i>pins?1:0,a=i>pins+1?1:0;
      curvature.copy(p[i]).addScaledVector(p[i-1],-2).add(p[i-2]).sub(g.bend[i]);
      curvature.addScaledVector(bendLambda[i],alpha).multiplyScalar(-1/(1+4*b+a+alpha));
      bendLambda[i].add(curvature);
      p[i].add(curvature);
      if(b)p[i-1].addScaledVector(curvature,-2);
      if(a)p[i-2].add(curvature);
    }
    const alpha=1e-8/h2;
    for(let i=p.length-1;i>=pins;i--){
      d.subVectors(p[i],p[i-1]);
      const r=d.length()||1e-8;
      const correction=(length[i]-r-alpha*stretchLambda[i])/((i===pins?1:2)+alpha);
      stretchLambda[i]+=correction;
      p[i].addScaledVector(d,correction/r);
      if(i>pins)p[i-1].addScaledVector(d,-correction/r);
    }
  }

  function substep(h:number,f:number,wind:Wind<G>){
    const h2=h*h;
    for(const g of guides){
      const {nodes:p,before,velocity:v,pins}=g;
      for(let i=0;i<pins;i++)p[i].lerpVectors(g.start[i],g.roots[i],f);
      g.stretchLambda.fill(0);
      const decay=Math.exp(-g.drag*h);
      for(let i=pins;i<p.length;i++){
        const q=i/(p.length-1);
        before[i].copy(p[i]);g.bendLambda[i].set(0,0,0);
        force.copy(gravity).addScaledVector(accel,-g.inertia);
        wind(g,i,q,force);
        v[i].multiplyScalar(decay).addScaledVector(force,h);
        p[i].addScaledVector(v[i],h);
      }
    }
    for(const link of links)link.lambda=0;
    for(let pass=0;pass<4;pass++){
      for(const link of links){
        const {a,b,limit}=link;
        d.subVectors(a,b);
        const r=d.length();
        if(r<=limit&&!link.lambda)continue;
        const alpha=link.compliance/h2;
        const correction=Math.min(-link.lambda,(limit-r-alpha*link.lambda)/(2+alpha));
        link.lambda+=correction;
        d.multiplyScalar(correction/(r||1));a.add(d);b.sub(d);
      }
      for(const g of guides){
        relax(g,h2);
        for(let i=g.pins;i<g.nodes.length;i++)collide(g,i,g.nodes[i]);
      }
    }
    // Finish outward from the dock. Reproject contacts onto the segment
    // sphere so a fast head turn cannot stretch a lock like elastic.
    for(const g of guides){
      const {nodes:p,velocity:v}=g;
      for(let i=g.pins;i<p.length;i++){
        const parent=p[i-1],child=p[i];
        for(let k=0;k<14;k++){
          d.subVectors(child,parent);
          if(d.lengthSq()<1e-12)d.copy(g.edge[i]);
          child.copy(parent).addScaledVector(d,g.length[i]/d.length());
          if(!collide(g,i,child))break;
          if(k===13){
            const error=Math.abs(child.distanceToSquared(parent)-g.length[i]**2);
            if(error>g.length[i]**2*.0002||
               collide(g,i,projected.copy(child))&&projected.distanceToSquared(child)>1e-10)slide(g,i,parent,child);
          }
        }
        v[i].subVectors(child,g.before[i]).multiplyScalar(1/h).clampLength(0,5);
      }
    }
  }

  function advance(dt:number,t:number,frame:T.Matrix4,origin:T.Vector3,distance:number,wind:Wind<G>){
    // Recover the attachment acceleration in world coordinates, including
    // the course's moving origin. Filter before transforming to local axes.
    location.copy(origin).applyMatrix4(frame);location.z-=distance;
    inverse.setFromRotationMatrix(frame).invert();
    gravity.set(0,-9.81,0).applyQuaternion(inverse);
    const reset=!Number.isFinite(lastTime)||t<lastTime||location.distanceToSquared(prior)>2.25;
    if(reset){
      started=false;change.set(0,0,0);
      for(const g of guides)for(let i=0;i<g.nodes.length;i++){
        g.nodes[i].copy(i<g.pins?g.roots[i]:g.rest[i]);g.velocity[i].set(0,0,0);
      }
    }else if(!dt)return;
    if(dt&&!reset){
      d.subVectors(location,prior).multiplyScalar(1/dt);
      if(started){
        accel.subVectors(d,velocity).multiplyScalar(1/dt).clampLength(0,42);
        change.lerp(accel,1-Math.exp(-dt*22));
      }
      velocity.copy(d);started=true;
    }
    prior.copy(location);lastTime=t;
    accel.copy(change).applyQuaternion(inverse);
    for(const g of guides)for(let i=0;i<g.pins;i++)g.start[i].copy(g.nodes[i]);
    const count=reset?16:Math.max(1,Math.ceil(dt*120-1e-8));
    for(let i=1;i<=count;i++)substep(reset?1/120:dt/count,i/count,wind);
  }

  function inspect(){
    let stretch=0,penetration=0,maxSpeed=0;
    for(const g of guides)for(let i=g.pins;i<g.nodes.length;i++){
      const p=g.nodes[i];
      stretch=Math.max(stretch,Math.abs(p.distanceTo(g.nodes[i-1])/g.length[i]-1));
      d.copy(p);collide(g,i,d);
      penetration=Math.max(penetration,d.distanceTo(p));
      maxSpeed=Math.max(maxSpeed,g.velocity[i].length());
    }
    return {stretch,penetration,maxSpeed,paths:guides.map(g=>g.nodes.map(p=>p.toArray()))};
  }
  return {advance,inspect};
}
