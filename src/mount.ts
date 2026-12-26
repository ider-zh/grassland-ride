import {attachActors,sharedAsset,legNames,legJoints,type Source} from './actor-rig.js';
import type {Horse,Rider} from './cast.js';
import type {Terrain} from './stride.js';
import type {Mood} from './behavior.js';
import type {RidePose} from './model.js';
export type Mount=ReturnType<typeof createMount>;
export type MountPose=RidePose;
export interface MountOptions {water?:boolean;rest?:boolean;wind?:number;phase?:number;spur?:number;pressure?:number;leap?:number}
export type Art={mesh:typeof mesh;oval:typeof oval;line:typeof line;material:typeof material;skin:typeof skin};
export type Tack={trim:T.MeshStandardMaterial;leather:T.MeshStandardMaterial;cream:T.MeshStandardMaterial;red:T.MeshStandardMaterial};
import {behavior,grazingTime} from './behavior.js';
import {outfit} from './rider.js';
import * as T from 'three';
import {meadowWind,windStrength} from './land.js';
import {createHorseHead} from './horse-head.js';
import {cameraClearance} from './lenses.js';
import {createQuarters,barrelSection,chestFront} from './quarters.js';
import {createTail} from './tail.js';
import {createStride} from './stride.js';
import {fastRun} from './sprint.js';
import {racing} from './gallop.js';

const TAU=2*Math.PI, clamp=T.MathUtils.clamp;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function fabric(style:Rider){
  const c=document.createElement('canvas');c.width=256;c.height=256;const b=c.getContext('2d')!;
  b.fillStyle=style.silk;b.fillRect(0,0,256,256);
  for(let y=0;y<256;y+=3){b.fillStyle=y%2?'#ffffff0b':'#001c2422';b.fillRect(0,y,256,1);}
  for(let x=0;x<256;x+=4){b.fillStyle='#f3e2b008';b.fillRect(x,0,1,256);}
  function band(y:number){b.fillStyle=style.scarf;b.fillRect(0,y,256,2);b.fillStyle='#d7b773';b.fillRect(0,y+4,256,2);
    b.strokeStyle='#cba66d';b.lineWidth=2;for(let x=-8;x<264;x+=16){b.beginPath();b.moveTo(x,y+14);b.lineTo(x+8,y+7);b.lineTo(x+16,y+14);b.lineTo(x+8,y+20);b.closePath();b.stroke();}}
  band(5);band(228);
  for(let j=0;j<3;j++)for(let i=0;i<4;i++){
    const x=24+64*i+(j%2)*22,y=61+j*63;b.strokeStyle='#89a081';b.lineWidth=2;b.beginPath();b.moveTo(x-6,y+5);b.lineTo(x,y-4);b.lineTo(x+6,y+5);b.stroke();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map;
}
function material(color:T.ColorRepresentation,opts:T.MeshStandardMaterialParameters={}){return new T.MeshStandardMaterial({color,roughness:.87,...opts});}
const ball=new T.SphereGeometry(1,16,12);
function mesh(parent:T.Object3D,geo:T.BufferGeometry,mat:T.MeshStandardMaterial){const o=new T.Mesh(geo,mat);parent.add(o);return o;}
function oval(parent:T.Object3D,mat:T.MeshStandardMaterial,x:number,y:number,z:number,rx:number,ry:number,rz:number){
  const o=mesh(parent,ball,mat);o.position.set(x,y,z);o.scale.set(rx,ry,rz);return o;
}
function line(parent:T.Object3D,mat:T.MeshStandardMaterial,pts:number[][],r:number){
  const curve=new T.CatmullRomCurve3(pts.map(p=>V(...p)));
  return mesh(parent,new T.TubeGeometry(curve,Math.max(6,pts.length*4),r,6,false),mat);
}
function skin(parent:T.Object3D,mat:T.MeshStandardMaterial,rings:number[][],vertical=false){
  const pos=[],uv=[],index=[],n=28;
  const spine=new T.CatmullRomCurve3(rings.map(([y,z])=>V(0,y,z)),false,'catmullrom',.36);
  const widths=new T.CatmullRomCurve3(rings.map((r,i)=>V(i,r[2],r[3])),false,'catmullrom',.35);
  rings=Array.from({length:3*(rings.length-1)+1},(_,i)=>{
    const q=i/(3*(rings.length-1)),c=spine.getPoint(q),w=widths.getPoint(q);return [c.y,c.z,w.y,w.z];
  });
  // Each section carries its own centre, allowing the spine and muzzle to curve.
  for(let i=0;i<rings.length;i++){
    const [y,z,rx,r2]=rings[i];
    for(let j=0;j<=n;j++){
      const a=j/n*TAU,x=rx*Math.cos(a),b=r2*Math.sin(a);
      pos.push(x,y+(vertical?0:b),z+(vertical?b:0));uv.push(j/n,i/(rings.length-1));
      if(i&&j){const k=i*(n+1)+j;index.push(k-1,k-n-2,k-n-1,k-1,k-n-1,k);}
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();
  // Normalize winding for sections built along either axis.
  const norm=geo.attributes.normal;if(norm.getX(n+1)<0){for(let i=0;i<index.length;i+=3)[index[i],index[i+1]]=[index[i+1],index[i]];geo.setIndex(index);geo.computeVertexNormals();}
  return mesh(parent,geo,mat);
}
function furMat(horse:Horse,baked=false){
  const m=material(horse.coat,{roughness:.51});m.onBeforeCompile=sh=>{
    sh.uniforms.marking={value:baked?-1-horse.pattern:horse.pattern};
    sh.vertexShader='varying vec3 hidePoint;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhidePoint=position;');
    sh.fragmentShader='uniform float marking; varying vec3 hidePoint;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
vec3 p=hidePoint;float strand=sin(p.x*684.+p.y*613.+sin(p.z*27.+p.y*12.)*3.);
float gloss=.90+.13*smoothstep(-.27,.24,p.y-1.45)+.038*strand*(1.-smoothstep(.5,2.,fwidth(p.x*684.+p.y*613.)));
float flank=smoothstep(.04,.56,p.z)*smoothstep(1.26,1.63,p.y);
vec3 cell=p*vec3(19.,14.,16.);
cell.xy+=vec2(sin(p.y*33.+p.z*19.),sin(p.z*26.-p.x*14.))*.32;
vec2 hairs=vec2(cell.x*.75+cell.z,cell.y+.2*cell.z);vec2 jitter=vec2(sin(dot(floor(hairs),vec2(13.2,3.8))),cos(dot(floor(hairs),vec2(5.9,7.3))))*.28;
float dapple=1.-smoothstep(.06,.46,length(fract(hairs)-.5-jitter));
float brush=sin(p.y*174.+sin(p.z*29.)*2.)*.5+.5;
diffuseColor.rgb*=gloss*(1.+flank*(dapple*.021+brush*.03));
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.52,.38*smoothstep(.19,.46,p.z)*(1.-smoothstep(1.10,1.45,p.y)));
#ifdef USE_COLOR
// A broken saddle of roan hairs on the croup, in rest coordinates, follows
// the skin through stifle flexion. Keep the dark leg points below it.
float ripple=.055*sin(17.*p.z+5.*p.x)+.036*sin(29.*p.y-13.*p.z)+.018*sin(42.*p.x+23.*p.y);
float swirl=sin(7.8*p.z-11.5*p.x+4.5*p.y)+.58*sin(14.*p.z+8.3*p.x+2.2*sin(9.3*p.y))+.28*sin(27.*p.y-18.*p.x+2.*sin(11.*p.z));
float saddle=smoothstep(.29,.53,p.z+ripple+.16*p.x)*smoothstep(1.34,1.55,p.y+.115*swirl+.12*p.x);
float bloom=smoothstep(-.95,.72,swirl+.14*sin(62.*p.z)*sin(63.*p.y));
if(marking<-.5){
  // GLB vertex colours already contain the large painted markings.
  // Avoid a second high contrast dapple pass on WebGL.
}else if(marking>1.5){
  float coatPatch=smoothstep(.29,.36,.23*swirl+.19*sin(p.y*11.+p.x*6.)+.21*sin(7.*p.z)+.47*smoothstep(.53,.93,p.z));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.62,.53),coatPatch*smoothstep(1.12,1.52,p.y));
}else if(marking>.5){
  float cloud=smoothstep(.15,.88,bloom)*smoothstep(1.26,1.51,p.y);
  diffuseColor.rgb*=.82+.22*bloom+.08*dapple*cloud;
}else{
  diffuseColor.rgb*=1.+saddle*(.06+.21*bloom);
}
#endif`);
  };return m;
}
function saddleCloth(body:T.Object3D,mat:T.MeshStandardMaterial){
  const p=[],uv=[],idx=[],rows=20,cols=26;
  for(let j=0;j<=rows;j++){
    const t=j/rows,z=-.34+.81*t,[cy,rx,top,bottom]=barrelSection(z);
    const sweep=1.68+.40*Math.sin(Math.PI*t)**.68;
    for(let k=0;k<=cols;k++){
      const u=k/cols,theta=(2*u-1)*sweep,c=Math.cos(theta),a=Math.sin(theta);
      const x=Math.sign(a)*Math.abs(a)**.86*(rx+.034+.036*t*t*Math.abs(a));
      const y=cy+Math.sign(c)*Math.abs(c)**.86*((c>0?top:bottom)+.016);
      p.push(x,y,z);uv.push(t,u);
      const n=j*(cols+1)+k;
      if(j&&k)idx.push(n-cols-2,n-1,n,n-cols-2,n,n-cols-1);
    }
  }
  const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();mesh(body,g,mat);
}

// Tapered round locks keep their volume when the player orbits behind the horse.
function horsehair(parent:T.Object3D,mat:T.MeshStandardMaterial,anchor:T.Vector3,length:number,drop:number,width:number,seed:number){
  const rings=9,sides=7,p=new Float32Array((rings+1)*sides*3),indices=[],vel=new Float32Array(rings+1),bend=new Float32Array(rings+1),lift=new Float32Array(rings+1),liftV=new Float32Array(rings+1);
  for(let j=0;j<rings;j++)for(let k=0;k<sides;k++){
    const a=j*sides+k,b=j*sides+(k+1)%sides;indices.push(a,b,a+sides,b,b+sides,a+sides);
  }
  const g=new T.BufferGeometry(),attr=new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage);g.setAttribute('position',attr);g.setIndex(indices);
  const lock=mesh(parent,g,mat);lock.position.copy(anchor);lock.frustumCulled=false;
  return (t:number,dt:number,speed:number,turn:number,kick:number)=>{
    const h=dt;let x=0;
    for(let j=0;j<=rings;j++){
      const q=j/rings,goal=(j?bend[j-1]:.11*Math.sin(t*2.7+seed))+.08*Math.sin(t*3+seed-q*3)-turn*.03;
      vel[j]+=((goal-bend[j])*90-vel[j]*10)*h;bend[j]+=vel[j]*h;x+=bend[j]*drop/rings;
      const aim=(j?lift[j-1]*.77:0)+(.14+speed*.035+.24*kick+.08*Math.sin(t*5.3+seed-q*3))*(j?.23:1);
      liftV[j]+=((aim-lift[j])*135-liftV[j]*12)*h;lift[j]+=liftV[j]*h;
      const radius=width*(1-q*.976)*(.88+.62*Math.sin(Math.PI*q));
      for(let k=0;k<sides;k++){
        const a=k/sides*TAU;
        // Swing the tassel through an arc so a gust cannot stretch it into a spike.
        const sweep=clamp(q*lift[j]*1.6,-.3,1.42),wave=Math.sin(t*5.7+seed-q*5);
        attr.setXYZ(j*sides+k,x+radius*Math.cos(a),
          -drop*q*Math.cos(sweep)+.009*q*q*wave+.30*radius*Math.sin(a),
          length*(1-Math.exp(-q*2.6))+.009*Math.sin(q*4+seed)*q+drop*q*Math.sin(sweep)+radius*Math.sin(a));
      }
    }attr.needsUpdate=true;g.computeVertexNormals();
  };
}
export function disposeMount(root:T.Object3D){
  const owned=new Set<{dispose():void}>();
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    if(o.geometry!==ball)owned.add(o.geometry);
    for(const mat of Array.isArray(o.material)?o.material:[o.material]){
      owned.add(mat);if(mat instanceof T.MeshStandardMaterial&&mat.map)owned.add(mat.map);
    }
    if(o instanceof T.SkinnedMesh)owned.add(o.skeleton);
  });
  root.clear();
  for(const resource of owned)if(!sharedAsset(resource))resource.dispose();
}

export function createMount(root:T.Group,horse:Horse,style:Rider,pose:Partial<MountPose>={}){
  const body=new T.Group(),rider=new T.Group(),neck=new T.Group();root.add(body);body.add(neck);
  let gesture=pose.gesture??-10,patStart=pose.patStart??-10,mood:Mood;
  const seat=new T.Group(),chest=new T.Group(),lap=new T.Group();
  body.add(seat);seat.add(chest,lap);chest.add(rider);rider.position.y=lap.position.y=-1.91;
  const headPivot=new T.Group(),headArt=new T.Group();
  headPivot.position.set(0,2.526,-.05);headArt.position.copy(headPivot.position).negate();
  rider.add(headPivot);headPivot.add(headArt);
  const hide=furMat(horse),dark=material('#392e2a'),leather=material('#75452c'),trim=material(style.band,{metalness:.19,roughness:.72}),cream=material('#decba3'),red=material(style.scarf);
  const actors=attachActors(root,body,horse.id,style.id),external=!!actors;
  const wardrobe=actors?.rider.wardrobe;
  const weave=material('#ffffff',{map:wardrobe?.silk??fabric(style),side:T.DoubleSide});
  weave.name='Rider_Silk';
  const coatAsset=actors?.horse.model.getObjectByName('Horse_Coat');
  if(coatAsset instanceof T.SkinnedMesh&&coatAsset.material instanceof T.MeshStandardMaterial)
    coatAsset.material.onBeforeCompile=furMat(horse,true).onBeforeCompile;
  const legs:T.Bone[]=[];
  const flexQuarters=createQuarters(body,hide,horse,external?legs:undefined),tail=createTail(body,horse);
  const {face,mane,poll,ring,animate}=createHorseHead({external,neck,horse,hide,leather,trim,cream,red,material,skin,oval,line,mesh});
  // Saddle blanket wraps the barrel, embroidered panels hang over the flanks.
  saddleCloth(body,material('#b48f99',{map:weave.map,side:T.DoubleSide}));
  oval(body,leather,0,1.875,-.035,.285,.115,.315);oval(body,leather,0,1.93,.225,.27,.12,.084);
  for(const a of [-1,1]){
    oval(body,leather,a*.295,1.61,.39,.121,.155,.132);
    line(body,trim,[[a*.394,1.70,.46],[a*.413,1.63,.406],[a*.382,1.53,.365]],.014);
  }
  const {limbs,flow,coat,mantle,cloth,streamScarf,expression,clothContact}=outfit({
    external,wardrobe,style,body,rider,headArt,lap,mesh,material,skin,oval,line,weave,dark,leather,trim,red,cream
  });
  for(const a of [-1,1]){
    // Copper sun discs and silk tabs on the two saddle bags.
    oval(body,trim,a*.417,1.615,.393,.012,.055,.056);
    oval(body,red,a*.428,1.615,.393,.011,.036,.036);
    line(body,trim,[[a*.417,1.60,.392],[a*.43,1.555,.39],[a*.441,1.477,.392]],.006);
    cloth.push(horsehair(body,red,V(a*.448,1.48,.39),.045,.135,.023,a*4));
    const breast:[number,number,number][]=[];
    for(let k=0;k<=12;k++){
      const u=k/12,x=a*.372*Math.sin(u*Math.PI*.5),y=1.335+.33*u*u;
      breast.push([x,y,chestFront(x,y)-.024-.013*u]);
    }
    line(body,red,breast,.023);
    line(body,leather,breast.map(([x,y,z])=>[x,y+.012,z-.013]),.008);
    line(body,leather,[breast.at(-1)!,[a*.434,1.681,-.659],[a*.461,1.698,-.53],[a*.445,1.731,-.366],[a*.383,1.747,-.279]],.016);
    oval(body,trim,...breast.at(-1)!,.028,.029,.025);
    for(const k of [3,6,9]){const [x,y,z]=breast[k];oval(body,trim,x,y,z-.020,.012,.016,.008);}
  }
  oval(body,trim,0,1.327,chestFront(0,1.335)-.047,.035,.046,.014);
  // A rolled felt blanket, leather keepers and a knotted waist cord sit behind the saddle.
  oval(body,cream,0,1.76,.37,.355,.082,.083);
  for(const a of [-1,1]){
    const x=a*.197;line(body,leather,[[x,1.70,.423],[x,1.77,.454],[x,1.841,.385],[x,1.829,.321]],.019);
    oval(body,leather,a*.214,1.927,-.211,.064,.047,.109);
  }
  let clock=0,pace=0,spur=pose.spur??0,pressure=pose.pressure??0;
  const gait=createStride(root,horse,pose.phase??0,actors?
    (p,turn)=>actors.sample(clock,pace,gesture,p,turn):undefined);
  const source:Source={horse:[],rider:[]};
  const rigid=(parent:T.Group)=>parent.children.filter((o):o is T.Mesh=>o instanceof T.Mesh&&o.frustumCulled);
  const coatSkin=body.children.find(o=>o instanceof T.SkinnedMesh);
  if(coatSkin)legs.push(...coatSkin.skeleton.bones.slice(1));
  source.horse.push({name:'Horse_Body',driver:body,pieces:coatSkin?[coatSkin]:[]});
  for(const [i,driver] of legs.entries())source.horse.push({name:legJoints[i],parent:'Horse_Body',driver,pieces:[]});
  for(const [i,{shoe}] of gait.feet.entries())source.horse.push({name:legNames[i]+'_Hoof',driver:shoe,pieces:[shoe]});
  source.horse.push({name:'Horse_Neck',parent:'Horse_Body',driver:neck,pieces:rigid(neck)},
                    {name:'Horse_Poll',parent:'Horse_Neck',driver:poll,pieces:rigid(face)});
  source.rider.push({name:'Rider_Seat',driver:seat,pieces:[]},
                    {name:'Rider_Spine',parent:'Rider_Seat',driver:chest,pieces:rigid(rider)},
                    {name:'Rider_Head',parent:'Rider_Spine',driver:headPivot,pieces:rigid(headArt)});
  for(const part of body.children)if(part instanceof T.Mesh&&part.name.startsWith('Rider_')){
    source.rider.push({name:part.name,driver:part,pieces:[part]});
  }
  if(actors)for(const joint of [...source.horse,...source.rider]){
    for(const piece of joint.pieces)piece.removeFromParent();
    joint.pieces.length=0;
  }
  const sync=actors?.bind(source);

  // Batch rigid pieces that share a material and a joint. Streaming hair and cloth retain their own buffers.
  {
    const joint=body;
    const batches=new Map<T.MeshStandardMaterial,T.Mesh[]>();
    for(const piece of joint.children){
      if(!(piece instanceof T.Mesh)||!(piece.material instanceof T.MeshStandardMaterial)||!piece.frustumCulled||piece.material===hide)continue;
      if(!batches.has(piece.material))batches.set(piece.material,[]);
      batches.get(piece.material)!.push(piece);
    }
    for(const [mat,pieces] of batches){
      if(pieces.length<2)continue;
      const vertices=[],normals=[],uvs=[],faces=[],vec=V(),normalMatrix=new T.Matrix3();
      for(const piece of pieces){
        piece.updateMatrix();normalMatrix.getNormalMatrix(piece.matrix);
        const geo=piece.geometry,attrs=geo.attributes,start=vertices.length/3;
        for(let i=0;i<attrs.position.count;i++){
          vec.fromBufferAttribute(attrs.position,i).applyMatrix4(piece.matrix);vertices.push(vec.x,vec.y,vec.z);
          vec.fromBufferAttribute(attrs.normal,i).applyNormalMatrix(normalMatrix);normals.push(vec.x,vec.y,vec.z);
          uvs.push(attrs.uv?.getX(i)??0,attrs.uv?.getY(i)??0);
        }
        if(geo.index){for(const i of geo.index.array)faces.push(start+i);}
        else{for(let i=0;i<attrs.position.count;i++)faces.push(start+i);}
        joint.remove(piece);
      }
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(faces);mesh(joint,geo,mat);
    }
  }
  root.traverse(o=>{o.layers.enable(1);if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;}});
  let restTime=pose.restTime??0;
  const contact=V(),shoulder=V(),bit=V(),hip=V(),knee=V(),ankle=V();
  let {seatHeight=1.91,seatRate=0,lean=0,leanRate=0}=pose;
  const riderMatrix=new T.Matrix4(),armsFirst=[limbs[1],limbs[0]];
  return {root,source,feet:gait.feet,drawHair(){tail.draw();mane.draw();},hair:()=>({tail:tail.inspect(),mane:mane.inspect()}),
    stride:gait.pose,
    riderHead:(target:T.Vector3)=>headPivot.getWorldPosition(target),
    clearCamera:cameraClearance(body,neck,face,rider,headPivot),
    snapshot:()=>({phase:gait.pose.phase,seatHeight,seatRate,lean,leanRate,gesture,patStart,restTime,spur:spur||undefined,pressure:pressure||undefined,leap:gait.pose.leap||undefined}),
    salute(t:number){if(t-gesture>1.85)gesture=t;},pat(t:number){if(t-patStart>2.36)patStart=t;},inspect:()=>({rig:{cloth:clothContact.inspect(),...(actors?.inspect()??{source:'procedural',assets:[],bytes:0,meshes:0,joints:legs.length+1,weights:{}})},horse:horse.id,rider:style.id,mood,pose:{...gait.pose},seatHeight,lean,tailTip:tail.points.at(-1)!.toArray(),tailDock:tail.points[1].toArray(),
    expression:expression.inspect(),arms:limbs.map(f=>f.arm.inspect()),tailLocks:tail.guides.map(g=>g.nodes.at(-1)!.toArray()),
    feet:gait.feet.map(f=>({down:f.stance,sole:f.sole.toArray(),joints:f.joints.map(v=>v.toArray())}))}),
    update(t:number,dt:number,speed:number,turn:number,distance:number,terrain:Terrain,{water=false,rest=false,wind=.29,phase,spur:input=0,pressure:load=0,leap=0}:MountOptions={}){
      clock=t;pace=speed;spur=input;
      pressure=load;
      const p=gait.update(dt,speed,turn,distance,terrain,body,phase,spur,pressure,leap);
      const rad=p.phase*TAU,post=p.trot*(1-p.run)*(.5+.5*Math.sin(rad-.58));
      restTime=grazingTime(restTime,dt,rest&&speed<.28&&t-patStart>2.36&&t-gesture>1.85);
      mood=behavior(t,p.run,turn,gesture,patStart,speed,restTime,water);
      const {swish,salute,ease,steer,pat,beat,idle,lower,breath}=mood;
      const scan=mood.scan*(1-.68*pat-.27*lower),moving=1-idle;
      const running=T.MathUtils.smoothstep(speed,7.2,fastRun),{flight,cue}=p;
      // Rise off the saddle, balance on the stirrups and give the horse
      // rein. The racing fold yields to a single reach over the obstacle.
      const burst=T.MathUtils.lerp(p.extension,.83,flight);
      const fold=T.MathUtils.lerp(p.extension*racing.fold(p.phase),.19,flight);
      const breeze=windStrength(wind)*meadowWind(root.position.x,distance,t)*Math.cos(root.rotation.y);
      flexQuarters(gait.feet);tail.update(dt,t,speed,turn,gait.feet,distance,swish,breeze);
      // Use the stirrups and folded knees as the base. The rider clears the cantle,
      // moving the sternum forward and down while the head keeps looking up the trail.
      const target=1.923+p.bob+.126*post+p.run*(.022+.019*p.drive)-.018*p.gather+.009*idle*breath+.012*running+.105*burst+.024*cue;
      seatRate+=((target-seatHeight)*159-seatRate*17)*dt;seatHeight+=seatRate*dt;
      const impact=(1-flight)*(moving*(1-p.run)*Math.sin(2*rad-.86)*(.24+.35*p.trot)+p.run*Math.sin(rad-.72));
      const rise=clamp(seatHeight-(1.91+p.bob),-.014+.074*burst,.147+.061*burst);
      seat.position.set(.011*moving*Math.sin(rad)*(1-p.trot),
        1.91+T.MathUtils.lerp(.009+.004*impact,rise,Math.max(p.trot,p.run,idle,burst)),
        -.026*post+.019*p.run-.026*p.drive-.062*burst-.034*cue-.21*fold);
      seat.rotation.x=-p.pitch*.52+.028*impact;seat.rotation.z=-p.roll*.46-.057*steer;seat.rotation.y=.037*Math.sin(rad)*moving*(1-p.run);
      const relaxed=idle*(.022*breath+.063-.21*lower);
      const leanTarget=relaxed-.04-.158*p.run-.088*running-.71*burst-.072*cue-.35*pat*(1-.84*p.run)-.08*ease+.09*salute-.067*post-.56*p.pitch-.105*p.gather+.055*p.drive;
      leanRate+=((T.MathUtils.lerp(leanTarget,-.76-.6*p.pitch,flight)-lean)*(128+94*burst)-leanRate*(16+7*burst))*dt;lean+=leanRate*dt;
      chest.position.y=.006*breath;
      chest.rotation.x=lean-fold-.106*cue;chest.rotation.z=-p.roll*.32-.064*steer+.043*scan;
      chest.rotation.y=.145*scan-.096*steer-.17*salute+.036*moving*Math.sin(rad+.43)+.067*pat;
      headPivot.rotation.y=.48*scan-.22*steer+.39*salute+.21*pat+.064*idle*Math.sin(t*.94);
      headPivot.rotation.z=-.067*scan-.05*ease;
      headPivot.rotation.x=-(.75+.119*burst)*(chest.rotation.x+seat.rotation.x+p.pitch)-.34*pat-.28*lower+.025*breath+.035*salute;
      headPivot.rotation.z-=.25*p.roll;
      animate(t,p,mood,distance,terrain);
      actors?.posture({seat,chest,head:headPivot,neck,poll},mood,p);
      mantle.rotation.x=-(.92+.06*burst)*(chest.rotation.x+seat.rotation.x)+burst*(.058-.76*p.pitch);
      seat.updateMatrix();chest.updateMatrix();rider.updateMatrix();
      riderMatrix.copy(seat.matrix).multiply(chest.matrix).multiply(rider.matrix);
      contact.set(-.198-.044*(1+beat),.566-.052*beat,-.253-.058*beat).applyMatrix4(neck.matrix);
      for(const f of armsFirst){
        const a=f.a;
        shoulder.set(a*.174,2.428,-.038).applyMatrix4(riderMatrix);
        bit.set(a*ring[0],ring[1],ring[2]+.023).applyMatrix4(face.matrix).applyMatrix4(poll.matrix).applyMatrix4(neck.matrix);
        const braced=f.arm.update(shoulder,bit,p.run,turn,dt,salute,ease,limbs[1].arm.grip,pat,contact,mood.lower,t,burst,cue,fold);
        mane.arm(a,f.arm.grip,f.arm.elbow,braced);
        hip.set(a*.147,.035,-.022).applyMatrix4(seat.matrix);
        // Absorb the stride through the heel without sliding the toe across the iron.
        f.flex(.018+.032*p.run+.039*burst+(.024+.064*p.run)*impact,ankle);
        knee.set(a*(.348+.018*p.run),1.622+.040*p.run+.25*(hip.y-1.945),-.247-.071*p.run+.32*(hip.y-1.945)-.016*impact);
        if(p.run){
          // Bend the knee forward in the sagittal plane while keeping the
          // boot planted in its stirrup as the seat comes out of the saddle.
          const dy=hip.y-ankle.y,dz=hip.z-ankle.z,d=Math.hypot(dy,dz);
          const thighSq=.522**2-(hip.x-knee.x)**2,shinSq=.455**2-(ankle.x-knee.x)**2;
          const along=(d*d+shinSq-thighSq)/(2*d),bend=Math.sqrt(Math.max(0,shinSq-along*along));
          knee.y=T.MathUtils.lerp(knee.y,ankle.y+(dy*along+dz*bend)/d,p.run);
          knee.z=T.MathUtils.lerp(knee.z,ankle.z+(dz*along-dy*bend)/d,p.run);
        }
        clothContact.leg(a,hip,knee,ankle);
        f.thigh(hip,knee);f.shin(knee,ankle);
      }
      const gust=(breeze-.49)*1.8-turn*.24;
      const air=T.MathUtils.smoothstep(speed,1.15,7.4)+.12*burst;
      expression.update(t,dt,mood,p.run,impact);
      clothContact.begin(seat,lap,riderMatrix,mantle);
      streamScarf(dt,t,air,breeze,seatRate,turn);
      mane.update(dt,t,speed,gust,distance);
      for(const panel of coat)panel(t,dt,air,gust,seatRate,p.roll);
      for(const update of cloth)update(t,dt,speed,turn-.34*gust,impact);
      for(const update of flow)update(t,dt,speed,turn,impact,salute,pat);
      sync?.();
      return p.impacts;
    }};
}
