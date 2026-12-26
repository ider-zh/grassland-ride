import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createMount,disposeMount} from '../src/mount.js';
import {horses,riders} from '../src/cast.js';

const {smoothstep:smooth,clamp}=T.MathUtils;
const legNames=['Front_L','Front_R','Hind_L','Hind_R'];
const V=()=>new T.Vector3();
const constant=(array,stride)=>array.every((v,i)=>Math.abs(v-array[i%stride])<1e-6);

// Export control transforms in the same frames used by the live IK solver.
// The body is a world-space transform for the horse, the seat is in barrel
// space for the rider. A resettable phase keeps different breeds in sync.
function rig(scene,mount,role){
  const source=mount.source[role],bones=[],pieces=[],byName=new Map();
  const body=mount.root.children[0],toActor=new T.Matrix4();
  const coat=source[0].pieces.find(piece=>piece.isSkinnedMesh);
  if(role==='rider')toActor.copy(body.matrixWorld).invert();
  for(const [id,{name,parent,driver,pieces:parts}] of source.entries()){
    const bone=new T.Bone();
    bone.name=name;
    (parent?byName.get(parent):scene).add(bone);
    byName.set(name,bone);bones.push(bone);
    for(const node of parts)pieces.push({node,id,section:name.split('_')[0],toActor});
  }
  // Keep the independently deforming layers visible in DCC previews.
  // They are replaced by live simulation meshes in the game.
  const assigned=new Set(pieces.map(p=>p.node));
  const [neck,seat]=body.children;
  const poll=mount.source.horse.find(j=>j.name==='Horse_Poll').driver;
  const head=mount.source.rider.find(j=>j.name==='Rider_Head').driver;
  const chest=mount.source.rider.find(j=>j.name==='Rider_Spine').driver;
  function overlays(node,owner='horse',name='Horse_Body'){
    if(node.userData.driver){owner='rider';name=node.userData.driver;}
    if(node===neck)name='Horse_Neck';
    if(node===poll)name='Horse_Poll';
    if(node===seat){owner='rider';name='Rider_Seat';}
    if(node===chest)name='Rider_Spine';
    if(node===head)name='Rider_Head';
    if(node===body||node===neck||node===poll||node===seat||node===chest||node===head||node.isGroup){
      for(const child of node.children)overlays(child,owner,name);
    }else if(node.isMesh&&owner===role&&!assigned.has(node)&&!node.name.startsWith('Rider_')){
      const id=bones.indexOf(byName.get(name));
      pieces.push({node,id,section:'Preview',toActor});
    }
  }
  overlays(body);
  function sample(){
    for(const [i,{driver,name}] of source.entries()){
      const joint=bones[i];
      joint.position.copy(driver.position);
      if(name==='Rider_Head')joint.position.y-=1.91;
      joint.quaternion.copy(driver.quaternion);
      joint.scale.copy(driver.scale);
    }
  }
  sample();scene.updateMatrixWorld(true);
  const inverses=bones.map((bone,i)=>coat?.skeleton.boneInverses[i]?.clone()??bone.matrixWorld.clone().invert());
  return {sample,pieces,bones,skeleton:new T.Skeleton(bones,inverses)};
}

// Convert shader-only colours into portable linear vertex colour. Texture
// maps stay embedded as PNGs, including the rider's face and embroidery.
function paint(node,horse,g){
  const {position:p,color:original}=g.attributes;
  const tint=new T.Color(),c=new T.Float32BufferAttribute(new Float32Array(p.count*3),3);
  const head=p.count===2440&&node.material.color.getHexString()===horse.coat.slice(1);
  for(let i=0;i<p.count;i++){
    tint.copy(node.material.color);
    if(original)tint.setRGB(tint.r*original.getX(i),tint.g*original.getY(i),tint.b*original.getZ(i));
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(node.isSkinnedMesh){
      const swirl=Math.sin(7.8*z-11.5*x+4.5*y)+.58*Math.sin(14*z+8.3*x+2.2*Math.sin(9.3*y))+.28*Math.sin(27*y-18*x+2*Math.sin(11*z));
      if(horse.pattern===2){
        const patch=smooth(.23*swirl+.19*Math.sin(y*11+x*6)+.21*Math.sin(7*z)+.47*smooth(z,.53,.93),.29,.36);
        tint.lerp(new T.Color(.70,.62,.53),patch*smooth(y,1.12,1.52));
      }else if(horse.pattern===1){
        // Both renderers share this soft, broken pattern in bind space.
        const fleck=Math.sin(49*z+23*x)*Math.sin(58*y-17*x+swirl);
        tint.multiplyScalar(.82+.22*smooth(swirl,-.95,.72)+.08*smooth(fleck,.18,.91)*smooth(y,1.26,1.51));
      }
    }else if(head){
      const orbit=Math.hypot((y-.758)*18,(z+.753)*14);
      const ridge=Math.exp(-Math.abs(y-.707-.52*(z+.76))*38)*smooth(z,-.969,-.796);
      tint.multiplyScalar(.99-.63*(1-smooth(orbit,.41,1.55))+.15*ridge);
      const star=Math.exp(-((z+.795)**2)*196);
      const width=[.021+.044*star,.009+.022*star,.047+.027*star][horse.pattern];
      tint.lerp(new T.Color(.055,.043,.049),.92*(1-smooth(z,-1.126,-1.008)));
      tint.lerp(new T.Color(.86,.76,.60),smooth(y,.772,.82)*smooth(z,-1.151,-1.046)*(1-smooth(Math.abs(x),width-.009,width+.009)));
    }else if(node.name.endsWith('_Forearm')){
      const u=g.attributes.uv.getX(i),v=g.attributes.uv.getY(i),br=smooth(v,.44,.49);
      tint.lerp(new T.Color(.115,.057,.038),br);
      tint.lerp(new T.Color(.45,.29,.13),br*(1-smooth(Math.abs((v*5.5+u)%1-.5),.018,.068))*.79);
    }
    c.setXYZ(i,clamp(tint.r,0,1),clamp(tint.g,0,1),clamp(tint.b,0,1));
  }
  g.setAttribute('color',c);
}
function assemble(scene,controls,horse){
  const buckets=new Map();
  for(const {node,id,section,toActor} of controls.pieces){
    const g=node.geometry.clone(),a=g.attributes,n=a.position.count;
    paint(node,horse,g);
    g.deleteAttribute('strand');
    if(!node.material.map)g.deleteAttribute('uv');
    if(!node.isSkinnedMesh){
      g.applyMatrix4(node.matrixWorld).applyMatrix4(toActor);
      const indices=new T.Uint16BufferAttribute(new Uint16Array(n*4),4);
      const weights=new T.Float32BufferAttribute(new Float32Array(n*4),4);
      for(let i=0;i<n;i++){
        indices.setX(i,id);weights.setX(i,1);
      }
      g.setAttribute('skinIndex',indices);g.setAttribute('skinWeight',weights);
    }else{
      for(let i=0;i<n*4;i++)if(!a.skinWeight.array[i])a.skinIndex.array[i]=0;
    }
    if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i));
    const key=section==='Preview'?(node.material.map?node.material.name:'Preview'):node.material.map??(node.isSkinnedMesh?'Horse_Coat':section==='Rider'?'Rider':'Horse_Tack');
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(g);
    if(section==='Preview'){
      buckets.get(key).preview=true;
      buckets.get(key).mapOverride=node.material.map;
    }
  }
  let index=0;
  for(const [key,parts] of buckets){
    const geometry=mergeGeometries(parts);
    const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.73,map:key.isTexture?key:(parts.mapOverride??null)});
    if(key==='Horse_Coat')material.roughness=.51;
    material.name=key.isTexture?'Fabric_or_Paint_'+index:key;
    const mesh=index===0?new T.SkinnedMesh(geometry,material):new T.Mesh(geometry,material);
    mesh.name=material.name;
    if(parts.preview)mesh.userData.simulated=true;
    if(mesh.isSkinnedMesh)mesh.bind(controls.skeleton,new T.Matrix4());
    scene.add(mesh);index++;
  }
}

function clips(mount,horse,rig){
  let t=0,distance=0;
  function step(dt,speed){
    t+=dt;distance+=speed*dt;
    mount.update(t,dt,speed,0,distance,()=>0);
  }
  const result=[];
  for(const [name,speed,rate] of [['Idle',0,.25],['Salute',0,.4],['Walk',1.65,.93],['Trot',3.75,1.43],['Gallop',7.4,1.74],['Sprint',10.5,1.95]]){
    for(let i=0;i<116;i++)step(1/60,speed);
    if(name==='Salute')mount.salute(t);
    const span=1/(rate*(speed?horse.tempo:1));
    if(speed){
      const fraction=1-mount.snapshot().phase;
      for(let k=0;k<60;k++)step(span*fraction/60,speed);
      for(let k=0;k<60;k++)step(span/60,speed);
    }
    const count=speed?28:Math.round(24*span);
    const times=[],samples=rig.bones.map(()=>({position:[],quaternion:[],scale:[]}));
    for(let i=0;i<=count;i++){
      if(i)for(let k=0;k<3;k++)step(span/count/3,speed);
      mount.drawHair();rig.sample();times.push(span*i/count);
      rig.bones.forEach((bone,j)=>{
        for(const key of Object.keys(samples[j]))bone[key].toArray(samples[j][key],i*(key==='quaternion'?4:3));
      });
    }
    const tracks=[];
    rig.bones.forEach((bone,j)=>{
      for(const [key,values] of Object.entries(samples[j])){
        const rotation=key==='quaternion',stride=rotation?4:3;
        const Type=rotation?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack;
        if(constant(values,stride)&&values.slice(0,stride).every((v,k)=>Math.abs(v-rig.rest[j][key][k])<1e-6))continue;
        if(name!=='Salute'){
          // Remove the slow glance and cloth drift at the cycle boundary.
          const a=rotation?new T.Quaternion():V(),b=a.clone();
          a.fromArray(values);b.fromArray(values,count*stride);
          if(rotation)b.invert().premultiply(a);else a.sub(b);
          for(let k=1;k<=count;k++){
            const w=smooth(k/count,.12,1);
            if(rotation)a.identity().slerp(b,w).multiply(new T.Quaternion().fromArray(values,k*4)).normalize().toArray(values,k*4);
            else b.fromArray(values,k*3).addScaledVector(a,w).toArray(values,k*3);
          }
        }
        tracks.push(new Type(bone.name+'.'+key,times,values).optimize());
      }
    });
    result.push(new T.AnimationClip(name,span,tracks));
  }
  for(const [i,bone] of rig.bones.entries())for(const [key,values] of Object.entries(rig.rest[i]))bone[key].fromArray(values);
  return result;
}

async function validate(buffer){
  const {scene,animations}=await new GLTFLoader().parseAsync(buffer,'');
  const meshes=[],nodes=[];
  scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);if(o.isBone)nodes.push(o);});
  if(animations.length!==6||meshes.length<2||new Set(nodes.map(o=>o.name)).size!==nodes.length)throw Error('Incomplete rig');
  const mixer=new T.AnimationMixer(scene),point=V(),bounds=new T.Box3();
  for(const mesh of meshes){
    const a=mesh.geometry.attributes;
    for(const attr of Object.values(a))if(!attr.array.every(Number.isFinite))throw Error('Nonfinite geometry');
    for(let i=0;i<a.position.count;i++){
      let sum=0;
      for(let k=i*4;k<i*4+4;k++){
        if(a.skinIndex.array[k]>=nodes.length)throw Error('Unbound joint');
        sum+=a.skinWeight.array[k];
      }
      if(Math.abs(sum-1)>.0001)throw Error('Invalid weights');
    }
  }
  const coat=meshes.find(m=>m.name==='Horse_Coat');
  const rest=coat?.geometry.attributes.position,tips=coat?[[],[],[],[]]:[];
  for(let i=0;i<(rest?.count??0);i++)if(rest.getY(i)<.093){
    tips[(rest.getZ(i)<0?0:2)+(rest.getX(i)<0?0:1)].push(i);
  }
  for(const clip of animations){
    mixer.clipAction(clip).play();
    let low=Infinity,high=-Infinity;
    for(let k=0;k<13;k++){
      mixer.setTime(clip.duration*k/13);
      scene.updateMatrixWorld(true);
      const z=scene.getObjectByName(coat?'Front_R_Hoof':'Rider_Head').matrixWorld.elements[14];
      low=Math.min(low,z);high=Math.max(high,z);
      for(const [i,indices] of tips.entries()){
        const coronet=V().set(0,.077,.003).applyMatrix4(scene.getObjectByName(legNames[i]+'_Hoof').matrixWorld);
        if(!indices.length||indices.some(j=>coat.applyBoneTransform(j,point.fromBufferAttribute(rest,j)).distanceTo(coronet)>.105))
          throw Error('Disconnected hoof in '+clip.name+' on '+legNames[i]);
      }
      for(const mesh of meshes){
        const p=mesh.geometry.attributes.position;
        for(let i=0;i<p.count;i+=7)bounds.expandByPoint(mesh.applyBoneTransform(i,point.fromBufferAttribute(p,i)));
      }
    }
    if(coat&&!['Idle','Salute'].includes(clip.name)&&high-low<.4)throw Error('No hoof cycle');
    mixer.stopAllAction();
  }
  if(!bounds.min.toArray().concat(bounds.max.toArray()).every(Number.isFinite)||
    bounds.min.y<-.26||bounds.max.y>4||bounds.getSize(V()).length()>7)throw Error('Invalid bounds '+JSON.stringify(bounds));
  return {joints:nodes.length,meshes:meshes.length,clips:animations.map(a=>({name:a.name,duration:a.duration})),
    vertices:meshes.reduce((n,m)=>n+m.geometry.attributes.position.count,0)};
}

export async function bake(horseId,riderId,role){
  const horse=horses.find(h=>h.id===horseId),rider=riders.find(r=>r.id===riderId);
  if(!horse||!rider)throw Error('Unknown cast');
  const mount=createMount(new T.Group(),horse,rider),scene=new T.Scene();
  for(let i=0;i<44;i++)mount.update((i-44)/60,1/60,0,0,0,()=>0);
  mount.drawHair();mount.root.updateMatrixWorld(true);
  const controls=rig(scene,mount,role);
  controls.rest=controls.bones.map(b=>({position:b.position.toArray(),quaternion:b.quaternion.toArray(),scale:b.scale.toArray()}));
  assemble(scene,controls,horse);
  const animations=clips(mount,horse,controls);
  // The exporter normally creates a separate skin per mesh. All sections
  // share the exact same joint palette and bind matrices, so bind them once.
  const exporter=new GLTFExporter().register(()=>({writeNode(o,def){if(o.isMesh)def.skin=0;}}));
  const buffer=await exporter.parseAsync(scene,{binary:true,animations,trs:true});
  const stats=await validate(buffer);
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);reader.onerror=reject;
    reader.readAsDataURL(new Blob([buffer],{type:'model/gltf-binary'}));
  });
  disposeMount(mount.root);
  return {stats,data};
}
