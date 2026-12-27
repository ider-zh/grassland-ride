import * as T from 'three';
import {chapters,routeX,terrain,onBranch,nearbyLandmark} from './route.js';
import {random} from './seeds.js';

const {sin,cos,PI}=Math;
const {smoothstep}=T.MathUtils;

// Three silhouettes share the same root, curved neck and tilted flower disk.
// Keep the entire head on one flex value so a gust bends only the stalk.
function plant(detail:0|1|2){
  const p:number[]=[],c:number[]=[],flex:number[]=[],indices:number[]=[];
  const color=new T.Color();
  function vertex(x:number,y:number,z:number,tint:number,bend=1){
    color.setHex(tint);
    p.push(x,y,z);c.push(color.r,color.g,color.b);
    return flex.push(bend)-1;
  }
  const top=2.34;
  const stems=detail===2?4:1,sides=detail===2?5:2;
  for(let i=0;i<=stems;i++){
    const h=i/stems,f=h*h,start=flex.length;
    for(let k=0;k<sides;k++){
      const a=k*2*PI/sides,r=(.042-.018*h)*(detail===2?1:1.55);
      vertex(cos(a)*r,h*(top+.08)-.09,.16*f*f+sin(a)*r,i===0?0x435820:0x90a439,f);
      if(i&&!(sides===2&&k)){
        const a=start+k,b=start+(k+1)%sides;
        indices.push(a-sides,a,b,b,b-sides,a-sides);
      }
    }
  }
  // Broad, folded leaves alternate around the stalk. The ends droop and
  // the midribs catch the sunlight even on the shaded side of the lane.
  const leaves=detail===2?9:detail===1?6:3;
  for(let i=0;i<leaves;i++){
    const q=i/leaves,h=.18+.77*q,f=detail===2?h*h:h,a=i*2.4+.35;
    const len=(.52-.23*q*q)*(detail===2?1:1.16),w=(.177-.074*q*q)*(detail===2?1:1.32);
    const at=(u:number,v:number,y:number,tint:number)=>
      vertex(len*u*cos(a)-v*w*sin(a),h*top+y,.16*(detail===2?f*f:f)+len*u*sin(a)+v*w*cos(a),tint,f);
    const k=at(0,0,0,0x475f24);
    if(detail===2){
      at(.32,-.86,.112,0x527628);at(.39,0,.18,0xa8b740);at(.32,.86,.104,0x7c9b2e);
      at(.63,-.95,.06,0x698729);at(.72,0,.109,0x8fa633);at(.63,.95,.048,0x526f24);
      at(1,.09,-.096+q*.06,0x87a730);
      indices.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+5,k+2,k+5,k+6,k+2,k+6,k+3,k+4,k+7,k+5,k+5,k+7,k+6);
    }else{
      at(.52,-1,.12,0x7f9728);at(.52,1,.14,0x628025);
      at(1,0,-.065,0x769731);
      indices.push(k,k+1,k+2,k+1,k+3,k+2);
    }
  }
  // Local coordinates on the face of a flower. The stem joins the back,
  // below a shallow dome of brown seeds and a narrow ring of pollen.
  function disk(angle:number,r:number,depth:number,tint:number){
    const v=sin(angle)*r;
    return vertex(cos(angle)*r,top+.92*v+.392*depth,.187-.392*v+.92*depth,tint);
  }
  if(detail===2){
    const neck=disk(0,0,-.094,0x456416);
    for(let i=0;i<12;i++){
      const a=i*PI/6,k=disk(a,.136,-.035,0x81962c);
      disk(a+PI/6,.136,-.035,0x648119);disk(a+.21,.212,-.055,0x9ea42f);
      indices.push(neck,k+1,k,k,k+1,k+2);
    }
  }
  const petals=detail===2?19:detail===1?13:7;
  for(let i=0;i<petals;i++){
    const a=i*2*PI/petals,w=PI/petals,r=.326+.025*sin(i*7.13);
    const k=disk(a,detail?.105:0,0,0xf78804);
    if(detail===2){
      disk(a-w*1.18,.217,.017,0xffbb04);disk(a+w*1.18,.217,.012,0xffc20a);
      disk(a-w*.68,.94*r,.009+.026*cos(i),0xffdf19);disk(a+w*.75,.9*r,.012,0xffce09);
      disk(a+.037,r,.023+.034*cos(i),i%3?0xffe840:0xffd119);
      indices.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4,k+3,k+5,k+4);
      // A shorter second whorl fills the spaces between the outer petals.
      disk(a,.156,-.01,0xf38003);disk(a+w,.89*r,-.036,0xffc807);disk(a+2*w,.156,-.01,0xffad05);
      indices.push(k+6,k+7,k+8);
    }else if(detail){
      disk(a-w*1.37,.238,.015,0xffb908);disk(a+w*1.37,.238,.015,0xffc10a);
      disk(a,r,0,0xffe53b);
      indices.push(k,k+1,k+2,k+1,k+3,k+2);
    }else{
      disk(a-w,.31,.02,0xffcc0c);disk(a+w,.31,.02,0xffde31);
      indices.push(k,k+1,k+2);
    }
  }
  const segments=detail===2?18:detail===1?10:6;
  const hub=disk(0,0,.074,0x381b0b);
  for(let i=0;i<segments;i++){
    const a=i*2*PI/segments;
    disk(a,detail===2?.122:detail===1?.158:.13,.049,i%3?0x763411:0x622506);
  }
  for(let i=0;i<segments;i++){
    const j=(i+1)%segments,a=hub+1+i,b=hub+1+j;
    indices.push(hub,a,b);
    if(detail===2){
      const k=disk(i*2*PI/segments,.163,.023,i%2?0xff9802:0xe97801);
      indices.push(a,k,b,b,k,k-i+j);
    }
  }
  if(detail===2)for(let i=0;i<29;i++){
    const r=.021+.096*Math.sqrt(i/29),a=i*2.4,z=.078-.024*r/.122;
    const k=disk(a-.068,r-.007,z,0x883d08);
    disk(a+.078,r-.008,z,0xbf7316);disk(a,r+.009,z,i%2?0xffbb13:0xd6880f);
    indices.push(k,k+2,k+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setAttribute('flex',new T.Float32BufferAttribute(flex,1));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

// Each patch is planted once from its world coordinates. Changing the
// level of detail never rerolls the height, colour, or bearing of a plant.
const side=7.2,rows=10;
const start=chapters[1].at,end=chapters[2].at;
const marker=start+12;
const abundance=(s:number)=>smoothstep(s,start-75,start)*(1-smoothstep(s,end-62,end));

// Carry the same planting boundaries into the far terrain on both backends.
export function sunflowerCover(x:number,s:number,lane:number,spur:number){
  if(s<start-75||s>end||nearbyLandmark(x,s))return 0;
  return abundance(s)*smoothstep(Math.min(Math.abs(lane),Math.abs(lane-spur)),2.45,4.8)
    *(1-smoothstep(Math.abs(lane),160,256));
}
export function sunflowerBeds(scene:T.Scene,windShader:string,time:T.IUniform<number>,strength:T.IUniform<number>){
  const root=new T.Group(),far=plant(0),mid=plant(1),near=plant(2);
  const saddle={value:new T.Vector3()};
  root.name='sunflower-field';
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91});
  material.customProgramCacheKey=()=>'sunflower';
  material.onBeforeCompile=sh=>{
    sh.uniforms.uWind=time;sh.uniforms.gustStrength=strength;sh.uniforms.saddle=saddle;
    // Bend whole plants down between the lens and rider. Dithering each
    // overlapping petal leaves a screen of dots in side-on photographs.
    sh.vertexShader='uniform vec3 saddle;uniform float uWind,gustStrength;attribute float flex;\n'+windShader+'\n'+sh.vertexShader.replace('#include <project_vertex>',`
      vec4 stem=instanceMatrix*vec4(transformed,1.);
      vec2 root=vec2(instanceMatrix[3].x,-instanceMatrix[3].z);
      float bend=flex*gustStrength*windAt(root,uWind);
      stem.xyz+=bend*vec3(.135,-.014,-.039);
      vec4 worldPosition=modelMatrix*stem;
      vec3 base=(modelMatrix*instanceMatrix[3]).xyz;
      float range=distance(base.xz,saddle.xz);
      worldPosition.y-=smoothstep(18.,51.,range)*(2.34*length(instanceMatrix[1].xyz)-.31);
      if(range<22.){
        vec3 ray=saddle-cameraPosition;
        float u=clamp(dot(base.xz-cameraPosition.xz,ray.xz)/max(.01,dot(ray.xz,ray.xz)),0.,1.);
        vec3 offset=base-cameraPosition-u*ray;
        offset.y=min(0.,offset.y+2.68);
        float part=1.-smoothstep(.9,2.12,length(offset));
        worldPosition.y-=part*(worldPosition.y-base.y+.22);
        worldPosition.xz+=part*flex*offset.xz*.48;
      }
      vec4 mvPosition=viewMatrix*worldPosition;
      gl_Position=projectionMatrix*mvPosition;`).replace('#include <worldpos_vertex>','');
    sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.indirectDiffuse*=1.29;`);
  };
  const stamp=new T.Object3D(),tint=new T.Color();
  function bed(a:number,b:number){
    const r=random(a*31183+b*71977+8721);
    const mesh=new T.InstancedMesh(far,material,rows*rows);
    mesh.userData.sunflower=true;
    mesh.receiveShadow=true;
    mesh.count=0;
    for(let i=0;i<rows*rows;i++){
      // Visit separated cells first, so thinning never cuts a straight edge.
      const j=i*37%(rows*rows);
      const x=(a+(j%rows+.12+.76*r())/rows)*side;
      const s=(b+(Math.floor(j/rows)+.12+.76*r())/rows)*side;
      const dx=x-routeX(s),d=Math.abs(dx);
      if(r()>=abundance(s)||d<2.59+.24*sin(s*.49)+.05*cos(s*1.51)||onBranch(dx,s)||nearbyLandmark(x,s))continue;
      if(s>marker-7&&s<marker+2&&dx<0&&d<5.8)continue;
      const drift=.52*sin(x*.43+s*.18)+.48*cos(s*.47-x*.14);
      const height=.69+.33*r()+.205*smoothstep(d,2.6,6.1)+.128*drift;
      const width=.71+.39*r()+.08*height;
      stamp.position.set(x,terrain(x,s)-.044,-s);
      stamp.scale.set(width,height,width);
      stamp.rotation.set(.14*(r()-.5),-Math.sign(dx)*.73+2.18*(r()-.5)+.65*drift,.19*(r()-.5),'YXZ');
      stamp.updateMatrix();
      mesh.setMatrixAt(mesh.count,stamp.matrix);
      mesh.setColorAt(mesh.count++,tint.setRGB(.84+.27*r(),.71+.44*r()+.07*drift,.68+.45*r()));
    }
    if(mesh.count){
      mesh.computeBoundingSphere();
      if(mesh.boundingSphere)mesh.boundingSphere.radius+=1;
      root.add(mesh);
    }
    const total=mesh.count;
    let reverse:T.InstancedMesh|undefined,prepared=0;
    // Split a patch between two levels without drawing a plant twice.
    // A reversed copy lets us move the split by changing draw counts only.
    function draw(d:number,low:boolean,fraction:number){
      const count=Math.round(total*fraction);
      const first=low?8.5:12,second=low?17:24;
      const close=d<(first+second)*.5,center=close?first:second;
      const finer=close?near:mid,simpler=close?mid:far;
      const n=Math.round(count*(1-smoothstep(d,center-3,center+3)));
      mesh.geometry=n?finer:simpler;
      mesh.castShadow=!low&&mesh.geometry===near;
      mesh.count=n||count;mesh.visible=mesh.count>0;
      if(reverse)reverse.visible=false;
      if(!n||n===count)return;
      if(!reverse){
        reverse=new T.InstancedMesh(simpler,material,total);
        reverse.userData.sunflower=true;
        reverse.receiveShadow=true;
        reverse.boundingSphere=mesh.boundingSphere;
        root.add(reverse);
      }
      if(prepared!==count){
        for(let i=0;i<count;i++){
          mesh.getMatrixAt(count-i-1,stamp.matrix);
          mesh.getColorAt(count-i-1,tint);
          reverse.setMatrixAt(i,stamp.matrix);
          reverse.setColorAt(i,tint);
        }
        reverse.instanceMatrix.needsUpdate=true;
        if(reverse.instanceColor)reverse.instanceColor.needsUpdate=true;
        prepared=count;
      }
      reverse.geometry=simpler;
      reverse.count=count-n;reverse.visible=true;
    }
    function dispose(){
      mesh.removeFromParent();mesh.dispose();
      if(reverse){reverse.removeFromParent();reverse.dispose();}
    }
    return {draw,dispose};
  }
  const beds=new Map<number,ReturnType<typeof bed>>();
  return (x:number,s:number,density:number,winter:number)=>{
    const low=density<.6,reach=low?40:density<1?54:63;
    const active=new Set<number>();
    if(s>start-75-reach&&s<end+reach&&winter<1&&Math.abs(x-routeX(s))<225){
      root.position.z=s;saddle.value.set(x,terrain(x,s)+1.58,0);
      for(let b=Math.floor((s-reach)/side);b<=(s+reach)/side;b++){
        if((b+1)*side<start-75||b*side>end)continue;
        for(let a=Math.floor((x-reach)/side);a<=(x+reach)/side;a++){
          const d=Math.hypot((a+.5)*side-x,(b+.5)*side-s);
          if(d>=reach)continue;
          const key=b*1024+a;
          active.add(key);
          let patch=beds.get(key);
          if(!patch){patch=bed(a,b);beds.set(key,patch);}
          patch.draw(d,low,(1-winter)*(low?.72:1)*(1-smoothstep(d,.54*reach,reach)));
        }
      }
    }
    for(const [key,patch] of beds)if(!active.has(key)){
      patch.dispose();beds.delete(key);
    }
    if(root.children.length&&!root.parent)scene.add(root);
    if(!root.children.length)root.removeFromParent();
  };
}
