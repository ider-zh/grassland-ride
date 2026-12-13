import * as T from 'three';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function capsule(a:T.Vector3,b:T.Vector3,radius:number){
  return {a,axis:b.clone().sub(a),radius};
}

// Cloth is animated in belt/shoulder coordinates. Contact is measured in
// barrel space, where the horse, saddle and articulated legs share one frame.
export function createClothContact(){
  const solids=[
    capsule(V(0,1.44,-.2),V(0,1.43,.22),.366),
    capsule(V(0,1.55,.42),V(0,1.55,.67),.438),
    capsule(V(-.2,1.93,.215),V(.2,1.93,.215),.106),
    capsule(V(-.29,1.76,.37),V(.29,1.76,.37),.096),
    capsule(V(0,0,0),V(0,1,0),.152)
  ];
  for(const side of [-1,1]){
    solids.push(capsule(V(side*.29,1.61,.385),V(side*.30,1.63,.39),.144));
    solids.push(capsule(V(),V(),.106),capsule(V(),V(),.083));
  }
  const belt=new T.Matrix4(),shoulder=new T.Matrix4(),toBelt=new T.Matrix4(),toShoulder=new T.Matrix4();
  const point=V(),delta=V(),original=V();
  let contacts=0,penetration=0,correction=0;
  function leg(side:number,hip:T.Vector3,knee:T.Vector3,ankle:T.Vector3){
    const i=side<0?6:9;
    solids[i].a.copy(hip);solids[i].axis.subVectors(knee,hip);
    solids[i+1].a.copy(knee);solids[i+1].axis.subVectors(ankle,knee);
  }
  function begin(seat:T.Group,lap:T.Group,torso:T.Matrix4,mantle:T.Group){
    contacts=penetration=correction=0;
    lap.updateMatrix();mantle.updateMatrix();
    belt.multiplyMatrices(seat.matrix,lap.matrix);toBelt.copy(belt).invert();
    shoulder.multiplyMatrices(torso,mantle.matrix);toShoulder.copy(shoulder).invert();
    solids[4].a.set(0,2.04,0).applyMatrix4(torso);
    solids[4].axis.set(0,2.4,-.04).applyMatrix4(torso).sub(solids[4].a);
  }
  function project(p:T.BufferAttribute,i:number,side=0){
    point.fromBufferAttribute(p,i).applyMatrix4(side?belt:shoulder);
    original.copy(point);
    let touched=false;
    for(let pass=0;pass<=6;pass++){
      let depth=0;
      for(const {a,axis,radius} of solids){
        delta.subVectors(point,a);
        const u=T.MathUtils.clamp(delta.dot(axis)/axis.lengthSq(),0,1);
        delta.addScaledVector(axis,-u);
        const d2=delta.lengthSq();
        if(d2>=radius*radius)continue;
        const d=Math.sqrt(d2);
        depth=Math.max(depth,radius-d);
        if(pass===6)continue; // final pass measures the remaining overlap
        if(side&&side*delta.x<.006)delta.x=.006*side;
        if(!side&&delta.y<.006)delta.y=.006;
        point.addScaledVector(delta,(radius-d+.0003)/delta.length());
        touched=true;
      }
      if(!depth)break;
      if(pass===6)penetration=Math.max(penetration,depth);
    }
    if(!touched)return;
    contacts++;
    correction=Math.max(correction,point.distanceTo(original));
    point.applyMatrix4(side?toBelt:toShoulder);
    p.setXYZ(i,point.x,point.y,point.z);
  }
  return {leg,begin,project,inspect:()=>({contacts,penetration,correction})};
}
export type ClothContact=ReturnType<typeof createClothContact>;
