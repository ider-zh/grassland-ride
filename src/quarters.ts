import type {Horse} from './cast.js';
import type {Foot} from './stride.js';
import * as T from 'three';
import {foreleg,hindleg} from './anatomy.js';

const smooth=T.MathUtils.smoothstep, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
// z, centre height, width, depth above and below the centreline.
// A sloping sacrum and tucked-up underside leave room for the paired hamstrings.
const sections=[
  [-1.04,1.42,.01,.03,.03],[-.9,1.46,.24,.34,.35],[-.68,1.48,.392,.485,.485],
  [-.47,1.49,.414,.522,.522],[-.23,1.44,.352,.437,.437],[.10,1.42,.344,.398,.398],
  [.32,1.49,.38,.424,.395],[.46,1.54,.426,.418,.34],[.60,1.55,.425,.416,.31],
  [.74,1.55,.397,.379,.273],[.88,1.55,.338,.303,.238],[.99,1.56,.235,.208,.181],
  [1.064,1.56,.085,.091,.085],[1.078,1.56,.006,.02,.02]
];
export function barrelSection(z:number){
  let i=0;while(i<sections.length-2&&z>sections[i+1][0])i++;
  const a=sections[i],b=sections[i+1],p=sections[Math.max(0,i-1)],n=sections[Math.min(i+2,sections.length-1)];
  const span=b[0]-a[0],q=T.MathUtils.clamp((z-a[0])/span,0,1);
  return a.slice(1).map((v,j)=>{
    const k=j+1,m0=(b[k]-p[k])/(b[0]-p[0])*span,m1=(n[k]-a[k])/(n[0]-a[0])*span;
    return v*(1-3*q*q+2*q*q*q)+b[k]*(3*q*q-2*q*q*q)+m0*q*(1-q)**2+m1*q*q*(q-1);
  });
}
function blend(a:number,b:number,k:number){const h=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-k*h*h*.25;}
function muscle(x:number,y:number,z:number,cx:number,cy:number,cz:number,dy:number,dz:number,width:number,depth:number,length:number){
  const h=y-cy,l=z-cz,along=h*dy+l*dz,across=-h*dz+l*dy;
  return (Math.hypot((x-cx)/width,across/depth,along/length)-1)*Math.min(width,depth);
}
// Cross-sections follow the rest radius or tibia through
// the muscle bellies and taper into the bony landmarks of the knee / hock.
function shank(x:number,y:number,z:number,leg:typeof foreleg){
  const [,p,k,f]=leg.joints,fore=leg===foreleg;
  const t=T.MathUtils.clamp((p.y-y)/(p.y-k.y),0,1),u=T.MathUtils.clamp((k.y-y)/(k.y-f.y),0,1);
  const line=(axis:'x'|'z')=>p[axis]+t*(k[axis]-p[axis])+u*(f[axis]-k[axis]);
  const belly=Math.sin(Math.PI*t),joint=Math.exp(-((y-k.y)**2)/.0036);
  const width=.050+(fore?.051:.061)*(1-t)+.020*belly+(fore?.017:.024)*joint;
  const depth=.057+(fore?.057:.071)*(1-t)+.024*belly+(fore?.021:.033)*joint;
  const dx=x-line('x'),dz=z-line('z')+(fore?.029:-.023)*belly-(fore?.005:.017)*joint;
  return (Math.hypot(dx/width,dz/depth,Math.max(0,y-p.y)/.111)-1)*width;
}
function field(x:number,y:number,z:number,ring:number[]){
  const [yc,w,top,bottom]=ring,ax=Math.abs(x);
  const saddle=smooth(z,.24,.57);
  const cleft=saddle*Math.exp(-x*x/.006)*.046;
  // Scooped axilla behind each pectoral leaves the elbow clear of the ribs.
  const axilla=.125*Math.exp(-((z+.41)**2)/.061)*smooth(ax,.055,.205);
  const ry=y>yc?Math.max(top*.55,top-cleft):bottom-axilla;
  let d=(Math.pow(Math.pow(ax/w,2.32)+Math.pow(Math.abs((y-yc)/ry),2.32),1/2.32)-1)*Math.min(w,ry);
  d=Math.max(d,-1.04-z,z-1.078);
  if(z<-.15){
    // The shoulder blade rises toward the withers; the forward mass narrows
    // into two pectorals where the humerus leaves the rib cage.
    d=blend(d,muscle(ax,y,z,.287,1.55,-.578,.853,.522,.163,.178,.425),.066);
    d=blend(d,muscle(ax,y,z,.185,1.328,-.727,.953,-.303,.159,.173,.338),.054);
    d=blend(d,muscle(ax,y,z,.272,1.273,-.537,.84,-.543,.137,.161,.323),.056);
    d=blend(d,muscle(ax,y,z,.228,1.144,-.544,.81,-.587,.110,.121,.207),.049);
    d=blend(d,shank(ax,y,z,foreleg),.044);
    const scapula=z+.60-.43*(y-1.50);
    // Hollow between the paired pectorals and a broad plane along the scapula.
    d+=.026*Math.exp(-x*x/.005-((y-1.373)**2)/.067)*smooth(-z,.665,.892);
    d+=.020*Math.exp(-scapula*scapula/.004-((y-1.54)**2)/.10)*smooth(ax,.22,.38);
  }
  if(z>.08){
    // Gluteus medius, lateral thigh and the narrower caudal muscle column.
    d=blend(d,muscle(ax,y,z,.252,1.58,.592,.91,.415,.194,.245,.397),.091);
    d=blend(d,muscle(ax,y,z,.247,1.337,.591,.764,.645,.181,.195,.485),.061);
    d=blend(d,muscle(ax,y,z,.194,1.334,.737,.851,.525,.144,.144,.428),.055);
    d=blend(d,muscle(ax,y,z,.231,1.073,.443,.95,-.312,.105,.107,.187),.074);
    d=blend(d,shank(ax,y,z,hindleg),.057);
    // Shallow oblique division between biceps femoris and the long caudal muscles.
    const band=z-(.585+.53*(y-1.2));
    d+=.024*Math.exp(-band*band/.0032-((y-1.47)**2)/.095)*smooth(ax,.22,.36);
  }
  return d;
}
// Place the breastcollar on the same implicit chest that is polygonized below.
export function chestFront(x:number,y:number){
  let front=-1.10;
  for(let z=front+.012;z<-.24;z+=.012){
    if(field(x,y,z,barrelSection(z))<=0){
      let back=z;
      for(let i=0;i<8;i++){
        const mid=(front+back)*.5;
        if(field(x,y,mid,barrelSection(mid))>0)front=mid;else back=mid;
      }
      return front;
    }
    front=z;
  }
  return front;
}

// Weld the zero crossings of adjacent tetrahedra. The barrel and limbs
// become one indexed skin with shared normals even where the joints flex.
function surface(){
  const step=.035,nx=35,ny=50,nz=65,layer=nx*ny,count=layer*nz;
  const values=new Float32Array(count),coords=new Float32Array(count*3);
  for(let k=0;k<nz;k++){
    const z=-1.094+k*step,ring=barrelSection(z);
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const v=k*layer+j*nx+i,x=(i-(nx-1)/2)*step,y=.460+j*step;
      coords[3*v]=x;coords[3*v+1]=y;coords[3*v+2]=z;values[v]=field(x,y,z,ring);
    }
  }
  const positions:number[]=[],indices:number[]=[],edges=new Map<number,number>(),tetra=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
  function edge(a:number,b:number){
    const key=Math.min(a,b)*count+Math.max(a,b);
    const idAtEdge=edges.get(key);if(idAtEdge!==undefined)return idAtEdge;
    const t=values[a]/(values[a]-values[b]),id=positions.length/3;
    for(let c=0;c<3;c++)positions.push(T.MathUtils.lerp(coords[3*a+c],coords[3*b+c],t));
    edges.set(key,id);return id;
  }
  const pa=V(),ab=V(),ac=V(),outward=V();
  function tri(a:number,b:number,c:number,inside:number,out:number){
    pa.fromArray(positions,3*a);ab.fromArray(positions,3*b).sub(pa);ac.fromArray(positions,3*c).sub(pa);
    outward.set(coords[3*out]-coords[3*inside],coords[3*out+1]-coords[3*inside+1],coords[3*out+2]-coords[3*inside+2]);
    if(ab.cross(ac).dot(outward)>0)indices.push(a,b,c);else indices.push(a,c,b);
  }
  const delta=[0,1,nx,nx+1,layer,layer+1,layer+nx,layer+nx+1];
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const base=k*layer+j*nx+i,sign=values[base]<0;
    if(delta.every(v=>(values[base+v]<0)===sign))continue;
    for(const tet of tetra){
      const neg:number[]=[],pos:number[]=[];for(const n of tet){const v=base+delta[n];(values[v]<0?neg:pos).push(v);}
      if(!neg.length||!pos.length)continue;
      if(neg.length===2){const [a,b]=neg,[c,d]=pos,u=edge(a,c),v=edge(a,d),w=edge(b,c),x=edge(b,d);tri(u,v,w,a,c);tri(v,x,w,a,c);}
      else{const [single]=neg.length===1?neg:pos,triple=neg.length===1?pos:neg;
        tri(edge(single,triple[0]),edge(single,triple[1]),edge(single,triple[2]),neg[0],pos[0]);}
    }
  }
  extendLegs(positions,indices);
  const g=new T.BufferGeometry();g.setIndex(indices);g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.computeVertexNormals();return g;
}
// Continue each open edge of the sampled surface into an elliptical cannon,
// rounded fetlock and sloping pastern. Reuse the boundary vertices so the
// triangles, normals and skin weights remain continuous through the joint.
function extendLegs(pos:number[],idx:number[]){
  const rings:{i:number;angle:number}[][]=Array.from({length:4},()=>[]);
  for(let i=0;i<pos.length;i+=3){
    if(pos[i+1]>.460001)continue;
    const x=pos[i],z=pos[i+2],leg=z<0?foreleg:hindleg;
    const [,,k,f]=leg.joints,center=k.z+(f.z-k.z)*(k.y-.46)/(k.y-f.y);
    const angle=Math.atan2((z-center)/.057,(x-Math.sign(x)*f.x)/.050);
    rings[(z<0?0:2)+(x>0?1:0)].push({i:i/3,angle});
  }
  for(const [legIndex,ring] of rings.entries()){
    const [,,k,f,c]=(legIndex<2?foreleg:hindleg).joints;
    const x=(legIndex%2?1:-1)*f.x;
    ring.sort((a,b)=>a.angle-b.angle);
    const section=(y:number,w:number,d:number)=>{
      const z=y>f.y?k.z+(f.z-k.z)*(k.y-y)/(k.y-f.y):f.z+(c.z-f.z)*(f.y-y)/(f.y-c.y);
      const prev=ring.map(r=>r.i);
      for(const r of ring){
        r.i=pos.length/3;
        const tendon=Math.sin(r.angle);
        pos.push(x+w*Math.cos(r.angle)*(1-.10*tendon),y,z+d*tendon);
      }
      for(let j=0;j<ring.length;j++){
        const n=(j+1)%ring.length;
        idx.push(prev[j],prev[n],ring[j].i,prev[n],ring[n].i,ring[j].i);
      }
    };
    for(const row of [[.421,.047,.055],[.355,.044,.052],[.27,.045,.053],[.225,.048,.056],
      [.192,.058,.066],[.167,.062,.070],[.144,.055,.064],[.119,.046,.056],
      [.102,.049,.058],[.086,.055,.064],[.064,.053,.062],[.052,.032,.038]])section(row[0],row[1],row[2]);
    for(let i=2;i<ring.length;i++)idx.push(ring[0].i,ring[i-1].i,ring[i].i);
  }
}
let bindShape:T.BufferGeometry|undefined;
export function createQuarters(body:T.Object3D,hide:T.MeshStandardMaterial,horse:Horse,controls?:T.Bone[]){
  const bones=[new T.Bone()],drivers:{links:{bone:T.Bone;axis:T.Vector3}[];middle:T.Bone;anchor:T.Vector3;shoulder:T.Bone;axis:T.Vector3}[]=[];
  const blade=V(.293,1.819,-.415);
  for(let i=0;i<4;i++){
    const sign=i%2?1:-1,leg=i<2?foreleg:hindleg;
    const mirror=(p:T.Vector3)=>V(sign*p.x,p.y,p.z),rest=leg.joints.map(mirror);
    const bone=(p:T.Vector3)=>{
      const b=new T.Bone();b.position.copy(p);bones.push(b);return b;
    };
    const links=rest.slice(0,4).map((p,j)=>({bone:bone(p),axis:rest[j+1].clone().sub(p).normalize()}));
    const middle=bone(rest[2]);
    const anchor=mirror(blade);
    const shoulder=bone(anchor);
    drivers.push({links,middle,anchor,shoulder,axis:rest[0].clone().sub(anchor).normalize()});
  }
  if(controls)controls.push(...bones.slice(1));
  else{
    bindShape??=surface();
    const g=bindShape.clone(),pos=g.attributes.position,ids=[],weights=[],tints=[];
    const ratio=(c:string)=>new T.Color(c).multiply(new T.Color(1/Math.max(.001,hide.color.r),1/Math.max(.001,hide.color.g),1/Math.max(.001,hide.color.b)));
    const point=horse?ratio(horse.point):new T.Color(.26,.25,.25);
    const white=ratio('#f2e6ce');
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),ax=Math.abs(x),fore=z<0;
      const leg=(fore?0:2)+(x>0?1:0),base=1+leg*6,rest=(fore?foreleg:hindleg).joints;
      const lateral=smooth(ax,.036,.156);
      const attached=lateral*(fore?smooth(-z,.118,.330):smooth(z,.07,.32));
      const pec=smooth(z,-.883,-.523)*smooth(ax,.040,.196);
      const w=T.MathUtils.lerp(1,attached*(fore?T.MathUtils.lerp(1-smooth(y,.846,1.234),1-smooth(y,1.029,1.521),pec):1-smooth(y,1.09,1.77)),smooth(y,.822,.988));
      const lower=1-smooth(y,.913,1.181);
      const bladeWeight=fore?(1-w)*attached*smooth(ax,.145,.396)*(1-smooth(y,1.46,1.859))*smooth(z,-.889,-.507):0;
      if(y>.766){
        ids.push(0,base,base+1,base+5);
        weights.push(1-w-bladeWeight,w*(1-lower),w*lower,bladeWeight);
      }else{
        const knee=rest[2].y;
        const upper=smooth(y,knee,knee+.127),below=1-smooth(y,knee-.115,knee);
        const pastern=1-smooth(y,.129,.207);
        ids.push(base+1,base+4,base+2,base+3);
        weights.push(upper,1-upper-below,below-pastern,pastern);
      }
      const dark=1-smooth(y+(fore?-.06:.065)*(z-rest[2].z),.514,1.158);
      const sock=horse?.socks.includes(leg)?1-smooth(y+.018*Math.sin(z*54+x*22)+.007*Math.cos(x*79),.295,.343):0;
      const groove=Math.exp(-((z-.59-.53*(y-1.2))**2)/.0031-((y-1.46)**2)/.10)*smooth(ax,.20,.35);
      const sheen=1+.057*Math.exp(-((z-.52)**2)/.04-((y-1.62)**2)/.06)-.085*groove;
      for(const channel of ['r','g','b'] as const)tints.push(T.MathUtils.lerp(T.MathUtils.lerp(sheen,point[channel],dark),white[channel],sock));
    }
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    g.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    const coat=hide.clone();coat.vertexColors=true;coat.onBeforeCompile=hide.onBeforeCompile;
    const mesh=new T.SkinnedMesh(g,coat);for(const bone of bones)mesh.add(bone);body.add(mesh);mesh.bind(new T.Skeleton(bones));mesh.frustumCulled=false;
  }
  const inverse=new T.Matrix4(),end=V();
  return (feet:Foot[])=>{
    inverse.copy(body.matrix).invert();
    for(let i=0;i<4;i++){
      const {links,middle,anchor,shoulder,axis}=drivers[i],joints=feet[i].joints;
      for(let j=0;j<4;j++){
        const link=links[j],bone=link.bone;
        bone.position.copy(joints[j]).applyMatrix4(inverse);
        end.copy(joints[j+1]).applyMatrix4(inverse).sub(bone.position).normalize();
        bone.quaternion.setFromUnitVectors(link.axis,end);
      }
      middle.position.copy(links[2].bone.position);
      middle.quaternion.slerpQuaternions(links[1].bone.quaternion,links[2].bone.quaternion,.5);
      if(i<2)shoulder.quaternion.setFromUnitVectors(axis,end.subVectors(links[0].bone.position,anchor).normalize());
    }
  };
}
