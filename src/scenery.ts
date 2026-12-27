import * as T from 'three';

// These static groups can cross the line of sight from the camera to the saddle.
export function roadside(){
  const group=new T.Group();
  group.userData.roadside=true;
  return group;
}

// Bake static colored pieces into one mesh per material and moving group.
export function batch(parent:T.Object3D,lit=false){
  const p:number[]=[],c:number[]=[],m=new T.Matrix4(),v=new T.Vector3(),tint=new T.Color(),q=new T.Quaternion();
  function add(shape:T.BufferGeometry,x:number,y:number,z:number,color:T.ColorRepresentation,yaw=0,pitch=0,bank=0){
    q.setFromEuler(new T.Euler(pitch,yaw,bank,'YXZ'));
    m.makeRotationFromQuaternion(q);m.setPosition(x,y,z);
    tint.set(color);
    const pts=shape.attributes.position,idx=shape.index;
    for(let i=0;i<(idx?.count??pts.count);i++){
      v.fromBufferAttribute(pts,idx?idx.getX(i):i).applyMatrix4(m);
      p.push(v.x,v.y,v.z);c.push(tint.r,tint.g,tint.b);
    }
    shape.dispose();
  }
  function build(){
    if(!p.length)return;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));
    g.computeVertexNormals();
    const material=lit?T.MeshBasicMaterial:T.MeshStandardMaterial;
    const mesh=new T.Mesh(g,new material({vertexColors:true}));
    mesh.receiveShadow=mesh.castShadow=!lit;
    parent.add(mesh);
  }
  return {add,build};
}
