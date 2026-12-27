import * as T from 'three';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {seasonAt,seasonalColor,type Season} from './seasons.js';
import {createBlades,createSeedHeads,createAlpineBloom} from './grass.js';
import {sunflowerBeds,sunflowerCover} from './sunflowers.js';

import {prepareUplands,uplands} from './uplands.js';
import {lanternFlies} from './beacons.js';
import {glacialStream} from './stream.js';
import {projectRoad} from './circuit.js';
import {basinStart,relief} from './relief.js';
import {cliffStone} from './slate.js';
import {exposure} from './ridgeline.js';
import {birches,hoofTrail} from './habitat.js';
import type {Obstacle} from './route.js';
import {routeX,terrain,isWet,band,setObstacles,onBranch,branchLane,nearbyLandmark} from './route.js';

export const road=routeX, ground=terrain, submerged=isWet;
import {random} from './seeds.js';
export {random};
function geometry(p:number[],c:number[],idx?:number[]){
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  if(c.length)g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  if(idx)g.setIndex(idx); g.computeVertexNormals(); return g;
}
const noise = `
float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}`;
// Integrated crosswind displacement. Its derivative stays positive even in
// a lull, so mist drifts downwind while the blades rise and fall in waves.
export function windTravel(t:number){
  return 2.05*t+1.75*Math.sin(t*.50)+.58*Math.sin(t*1.12);
}
// Broad fronts cross the trail obliquely, separated by sheltered intervals.
// Keep the same gust front under a changing sky. Ambient force grows with
// the pressure of the weather system without changing the wave's phase.
export const windStrength=(wind:number)=>.84+.55*wind;
export function meadowWind(x:number,s:number,t:number){
  const phase=x*.17+s*.092-windTravel(t)*.67+.82*Math.sin(s*.081+t*.25);
  const front=T.MathUtils.smoothstep(Math.sin(phase)+.28*Math.sin(phase*1.9+s*.10),-.27,.89);
  return .08+front*(.93+.20*Math.sin(x*.46-s*.28-t*3.4));
}
const windShader=`
float windAt(vec2 field,float t){
  float travel=2.05*t+1.75*sin(t*.50)+.58*sin(t*1.12);
  float phase=field.x*.17+field.y*.092-travel*.67+.82*sin(field.y*.081+t*.25);
  float front=smoothstep(-.27,.89,sin(phase)+.28*sin(phase*1.9+field.y*.10));
  return .08+front*(.93+.20*sin(field.x*.46-field.y*.28-t*3.4));
}`;
// Both the turf shader and the tuft scatter follow this wandering verge.
function shoulderWidth(s:number,side:number){
  const phase=side<0?1.8:4.7;
  return 2.13+.49*Math.sin(s*.19+phase)+.33*Math.sin(s*.51-phase*1.9)+.19*Math.sin(s*1.03+phase);
}
const tile=36;
function reserved(x:number,s:number,r=0){
  if(s<5180||s>5700&&s<8380)return false;
  const road=projectRoad(x,s);
  return road&&road.distance<3.35+r;
}
export function createLand(scene:T.Scene){
  const time={value:0},gustStrength={value:1},rain={value:0},trail=hoofTrail();
  const tones={value:new T.Vector4(0,0,0,0)};
  const soil=new T.MeshStandardMaterial({color:0xffffff,roughness:.95});
  soil.onBeforeCompile=sh=>{
    sh.uniforms.tones=tones;
    sh.uniforms.gustStrength=gustStrength;sh.uniforms.windTime=time;sh.uniforms.rain=rain;
    sh.vertexShader='varying float sunflowers;varying vec2 cliff;attribute float spur;varying float branch;attribute float track; attribute float along; attribute float verge; varying vec2 field; varying float lane; varying float shoulder;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n sunflowers=uv.x;cliff=vec2(position.y,normal.y);field=vec2(position.x,along);branch=spur;lane=track;shoulder=verge;');
    sh.fragmentShader=seasonalColor+'varying float sunflowers;varying vec2 cliff;varying float branch;uniform float gustStrength,windTime,rain;varying vec2 field;varying float lane;varying float shoulder;\n'+noise+windShader+'\n'+sh.fragmentShader.replace('#include <color_fragment>',`
float n=noise2(field*.125)*.56+noise2(field*.46)*.31+noise2(field*2.)*.13;
float swath=noise2(vec2(field.x*.038+field.y*.026,field.y*.14));
float grit=noise2(mat2(8.3,5.7,-5.7,8.3)*field);
float islands=noise2(field*vec2(2.4,1.65))*.63+noise2(field*5.3)*.37;
float edge=shoulder+1.05*(islands-.5)+.40*(grit-.5);
float turf=smoothstep(-.81,.70,edge);
float flecks=smoothstep(.42,.63,islands+.15*(grit-.5));
vec3 grass=mix(vec3(.070,.177,.061),vec3(.32,.44,.13),smoothstep(.16,.86,n*.72+swath*.28));
grass*=1.+.17*gustStrength*windAt(field,windTime);
float rut=exp(-pow(abs(abs(lane)-.82+.12*(n-.5))*4.6,2.));
vec3 earth=mix(vec3(.29,.174,.091),vec3(.56,.394,.213),n+.15*(grit-.5))*(1.-rut*.30);
earth+=vec3(.04,.067,.008)*max(0.,1.-abs(lane)*1.4)*smoothstep(.48,.72,n);
float sunPatch=smoothstep(.25,.72,noise2(field*.052-vec2(windTime*.023,windTime*.006)));
vec3 stubble=mix(earth,grass,.34+.32*flecks);
vec3 surface=mix(mix(earth,stubble,smoothstep(-1.13,-.24,edge)),grass,turf);
float otherPath=abs(lane-branch)+.29*(grit-.5)+.68*(islands-.5);
float sidePath=smoothstep(.2,2.,abs(branch))*(1.-smoothstep(.56,1.78,otherPath));
surface=mix(surface,stubble,sidePath*.89);
float tundra=smoothstep(5220.,5540.,field.y)*(1.-smoothstep(6050.,6350.,field.y));
float snow=smoothstep(.18,.77,.55*n+.28*swath+.49*turf-.33)*tundra;
surface=mix(surface,vec3(.76,.84,.93),snow);
float ridge=smoothstep(5788.,5880.,field.y)*(1.-smoothstep(6200.,6320.,field.y));
if(ridge>0.){
  float face=smoothstep(.08,.45,1.-cliff.y);
  float vein=cliff.x*1.59+field.x*.42+field.y*.22+4.2*n+sin(.089*field.y)*2.;
  float stratified=smoothstep(-.55,.5,sin(vein));
  vec3 rock=mix(vec3(.072,.055,.084),vec3(.24,.186,.182),.25*stratified+.75*n);
  rock*=.67+.36*smoothstep(-.78,-.58,sin(vein*2.3));
  float cover=smoothstep(.27,.76,swath*.47+n*.38+flecks*.19);
  vec3 sedge=mix(vec3(.21,.116,.04),vec3(.63,.385,.085),cover);
  vec3 tread=mix(vec3(.198,.089,.044),vec3(.52,.283,.144),.72*n+.28*grit)*(1.-rut*.14);
  float path=1.-(1.-smoothstep(-.66,.32,edge))*(.93-.1*cover);
  vec3 ridgeGround=mix(tread,sedge,path*(1.-.92*sidePath));
  surface=mix(surface,mix(ridgeGround,rock,max(face,(1.-cover)*turf*.47)),ridge);
}
surface=mix(surface,vegetation(surface,.63+.36*smoothstep(.15,.7,n)),(1.-snow)*turf*(1.-.88*sidePath)*smoothstep(.45,.89,cliff.y));
if(sunflowers>0.&&field.y<2000.){
  float light=smoothstep(.24,.77,.42*swath+.34*n+.24*grit);
  vec3 heads=mix(vec3(.205,.104,.012),vec3(1.,.57,.02),light);
  float range=length(vViewPosition);
  heads*=1.+(.94*smoothstep(.29,.69,islands)-.45)*(1.-.46*smoothstep(68.,175.,range));
  float cover=sunflowers*(1.-tones.w)*smoothstep(18.,46.,range);
  surface=mix(surface,heads,cover*(.7+.3*flecks));
}
surface*=mix(vec3(1.),vec3(.54,.61,.73),rain*(1.-snow));
surface=mix(surface,vec3(.19,.29,.083),.35*turf*(smoothstep(4080.,4280.,field.y)-smoothstep(5090.,5400.,field.y)));
diffuseColor.rgb*=surface*mix(vec3(.46,.59,.67),vec3(1.12,1.09,.96),sunPatch)*(.85+.26*grit);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
float mud=max(1.-turf,sidePath);
roughnessFactor=clamp(.92+.12*(grit-.5)-rain*(.16+.43*mud)*(1.-snow),.25,1.);`);
  };
  const grassStart={value:0};
  const leaf=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x282908});
  leaf.onBeforeCompile=sh=>{
    sh.uniforms.tones=tones;
    sh.uniforms.gustStrength=gustStrength;sh.uniforms.pressure={value:trail.texture};sh.uniforms.uWind=time;sh.uniforms.patchStart=grassStart;
    sh.vertexShader='uniform vec4 tones;uniform sampler2D pressure;uniform float gustStrength,uWind;uniform float patchStart;attribute float flex;varying float bent;\n'+windShader+'\n'+sh.vertexShader.replace('#include <project_vertex>',`vec4 mvPosition=vec4(transformed,1.);
mvPosition.y*=1.-.49*tones.w;
mvPosition=instanceMatrix*mvPosition;
float along=patchStart-(modelMatrix*mvPosition).z;
float gust=gustStrength*windAt(vec2(mvPosition.x,along),uWind-flex*.37);
float size=length(instanceMatrix[1].xyz);
float phase=instanceMatrix[3].x*2.7-instanceMatrix[3].z*3.6;
float flutter=(.037+.085*gust)*sin(phase-uWind*5.3-flex*3.);
float rebound=.09*sin(phase*.37-uWind*2.9-flex*4.1)*(1.-min(gust,1.));
mvPosition.x+=flex*size*(.06+1.05*gust+flutter+rebound);mvPosition.y-=flex*size*(.31*gust+.08*abs(flutter));
mvPosition.z+=flex*size*(-.24*gust+.07*sin(uWind*2.3+along*.23));
if(abs(along-patchStart)<26.&&abs(instanceMatrix[3].x-cameraPosition.x)<34.){
  float crush=texture2D(pressure,vec2(instanceMatrix[3].x,along)/64.).r;
  mvPosition.y-=crush*max(0.,mvPosition.y-instanceMatrix[3].y)*.85;
  mvPosition.z+=crush*flex*size*.58;
}
bent=gust*min(1.,flex*3.3);
vec4 worldPosition=modelMatrix*mvPosition;
mvPosition=viewMatrix*worldPosition;gl_Position=projectionMatrix*mvPosition;`).replace('#include <worldpos_vertex>','');
    sh.fragmentShader=seasonalColor+'varying float bent;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb=vegetation(diffuseColor.rgb,.91)*vec3(1.+.19*bent,1.+.17*bent,1.+.09*bent);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal*=faceDirection;');
  };
  const tuftGeometry=createBlades(random(13218)),seedGeometry=createSeedHeads();
  const distantTuft=tuftGeometry.clone();
  distantTuft.setDrawRange(0,Math.round((tuftGeometry.index?.count??0)*12/21));
  const sparse=tuftGeometry.clone();sparse.setDrawRange(0,8*15);
  const bloom=createAlpineBloom();
  const sharedGrass=new Set([tuftGeometry,distantTuft,seedGeometry,sparse,bloom]);
  function alpineFlowers(start:number){
    if(start<5750||start>6320)return null;
    const r=random(start*7343+39),stamp=new T.Object3D(),tint=new T.Color();
    const clusters=branchLane(start+tile/2)>7?24:14;
    const flowers=new T.InstancedMesh(bloom,leaf,clusters*10);
    flowers.name='ridge-flowers';
    flowers.count=0;
    for(let j=0;j<clusters;j++){
      const mid=start+tile*r(),side=r()<.5?-1:1;
      const spur=j%2===0&&branchLane(mid)>7,base=(spur?1.96:2.58)+r()**2*3.4;
      tint.set(j%7===0?'#ff9173':j%4===0?'#c4d6ff':'#fff8e0');
      const count=3+Math.floor(r()*8);
      for(let i=0;i<count;i++){
        const s=mid+(r()+r()-1)*1.85,dx=(spur?branchLane(s):0)+side*(base+r()-.5);
        if(Math.abs(dx)<2.06||onBranch(dx,s,-1.45))continue;
        const x=road(s)+dx,scale=exposure(s)*(.59+.62*r());
        if(scale<.23)continue;
        stamp.position.set(x,ground(x,s)-.02,start-s);
        stamp.scale.setScalar(scale);stamp.rotation.y=r()*6.28;stamp.updateMatrix();
        flowers.setMatrixAt(flowers.count,stamp.matrix);
        flowers.setColorAt(flowers.count++,tint);
      }
    }
    return flowers;
  }
  const rockMat=new T.MeshStandardMaterial({roughness:.88,side:T.DoubleSide,vertexColors:true,flatShading:true});
  rockMat.onBeforeCompile=sh=>{
    sh.uniforms.tones=tones;
    sh.fragmentShader=seasonalColor+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 raw=diffuseColor.rgb;
      float leafMask=smoothstep(.008,.043,raw.g-max(raw.r*.74,raw.b*1.25));
      diffuseColor.rgb=mix(raw,vegetation(raw,.45),leafMask);`);
  };
  // Share vertices within each faceted rock, flower and trunk. A base
  // icosahedron then needs 12 position/color entries for its 20 triangles.
  function indexedRock(detail:number){
    const g=new T.IcosahedronGeometry(1,detail).deleteAttribute('normal').deleteAttribute('uv');
    const shape=mergeVertices(g);
    return {points:shape.attributes.position,faces:shape.index?.array??[]};
  }
  const unit=indexedRock(0),crown=indexedRock(1);
  const unitTop=Math.max(...Array.from({length:unit.points.count},(_,i)=>unit.points.getY(i)));
  const palette=new Map<string,T.Color>();
  function surface(start:number){
    const p:number[]=[],idx:number[]=[],along:number[]=[],track:number[]=[],spur:number[]=[],verge:number[]=[];
    const uv:number[]=[];
    const xs=[-480,-260,-210];
    for(let x=-181;x<=-31;x+=2)xs.push(x);
    for(let j=-27;j<=27;j+=1.5)xs.push(j);
    for(let x=31;x<=181;x+=2)xs.push(x);xs.push(210,260,480);
    for(let i=0;i<=18;i++)for(const dx of xs){
      const s=start+i*2,x=road(s)+dx,branch=branchLane(s);
      uv.push(sunflowerCover(x,s,dx,branch),0);
      p.push(x,ground(x,s),-i*2);along.push(s%32768);track.push(dx);spur.push(branch);verge.push(Math.abs(dx)-shoulderWidth(s,Math.sign(dx)));
    }
    for(let j=0;j<18;j++)for(let i=0;i<xs.length-1;i++){
      const a=j*xs.length+i,b=a+xs.length;idx.push(a,a+1,b,a+1,b+1,b);
    }
    const g=geometry(p,[],idx);
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('spur',new T.Float32BufferAttribute(spur,1));
    g.setAttribute('track',new T.Float32BufferAttribute(track,1));g.setAttribute('along',new T.Float32BufferAttribute(along,1));
    g.setAttribute('verge',new T.Float32BufferAttribute(verge,1));
    return new T.Mesh(g,soil);
  }
  const sunflowers=sunflowerBeds(scene,windShader,time,gustStrength);
  const drawNorth=relief(scene,soil),brook=glacialStream(scene),flies=lanternFlies(scene);
  const grove=uplands(scene,{leaf,tuft:tuftGeometry,short:distantTuft,sparse,flower:bloom,seed:seedGeometry});
  function* assemble(k:number){
    const group=new T.Group(),start=k*tile,r=random(k*3877+83511);
    group.name='meadow-tile';
    const obstacles:Obstacle[]=[];
    const high=exposure(start+tile*.5);
    const flowers=band(start,900,1960),pine=band(start,4120,5320),alpine=band(start,5320,6330);
    if(start<basinStart){const earthMesh=surface(start);earthMesh.receiveShadow=true;group.add(earthMesh);}
    yield;
    const count=Math.round(5350-2600*high),tuft=new T.InstancedMesh(tuftGeometry,leaf,count);
    const stamp=new T.Object3D(),tint=new T.Color();
    const seedHeads=new T.InstancedMesh(seedGeometry,leaf,Math.ceil(count/7));
    let spikes=0;
    const extraGrass=random(k*2141+7979);
    for(let i=0;i<count;i++){
      if(i%448===447)yield;
      const sample=i<3500?r:extraGrass;
      const s=start+sample()*tile,side=sample()<.5?-1:1,spread=sample();
      const rim=shoulderWidth(s,side);
      const fringe=i>=4150&&i%3!==0;
      const inner=Math.max(1.21-rim,-1.15);
      const offset=fringe?inner+spread*(1.55-inner):Math.pow(spread,i<4150?1.86:1.23)*(i<4150?(i%5===0?71:32):17);
      const local=exposure(s)
      const spreadHigh=.11+Math.pow(spread,1.15)*5.8
      const dx=side*(rim+T.MathUtils.lerp(offset,spreadHigh,local)),x=road(s)+dx;
      stamp.position.set(x,ground(x,s)-.025,start-s);
      const height=T.MathUtils.smoothstep(Math.abs(dx)-rim,-1.15,1.18);
      const size=submerged(stamp.position.y,s)||onBranch(dx,s,-1.8)?0:(.56+sample()*.83)*(.14+.86*height)*(1-.81*alpine-.34*pine+.65*local);
      const patch=.5+.26*Math.sin(x*.46+s*.19)+.24*Math.sin(s*.53-x*.12);
      if(reserved(x,s,-1.28))stamp.position.y=-15;
      stamp.scale.set(size+.17*(1-height),size*(.77+.46*patch),size+.17*(1-height));if(!size)stamp.position.y=-12;stamp.rotation.y=sample()*6.28;stamp.updateMatrix();tuft.setMatrixAt(i,stamp.matrix);
      const gold=.52*flowers+(.5+.5*Math.sin(s*.079+x*.15+patch*2))*(1-.56*flowers);
      tint.setRGB(.52+.69*gold+sample()*.18,.69+sample()*.24,.43+.18*(1-gold)+sample()*.13);
      tint.multiplyScalar(1-.39*pine);
      if(local>0){
        // Red tussocks and tawny rye drift in patches through the rock.
        tint.r=T.MathUtils.lerp(tint.r,1.49+.51*patch,local);
        tint.g=T.MathUtils.lerp(tint.g,.36+.41*patch,local);
        tint.b=T.MathUtils.lerp(tint.b,.11+.28*patch,local);
      }
      tuft.setColorAt(i,tint);
      if(i%7===0 && patch>.58 && Math.abs(dx)-rim>.24){
        seedHeads.setMatrixAt(spikes++,stamp.matrix);
      }
    }

    seedHeads.count=spikes;
    group.add(tuft,seedHeads);
    yield;
    const alpineBed=alpineFlowers(start);
    if(alpineBed)group.add(alpineBed);
    const dp:number[]=[],dc:number[]=[],faces:number[]=[];
    let indexed=0;
    function indexLooseTriangles(){
      // Rails, branches and spruce boughs supply individual triangles.
      while(indexed<dp.length/3)faces.push(indexed++);
    }
    function blob(x:number,y:number,z:number,rx:number,ry:number,rz:number,color:string,geo=unit,angle=0){
      indexLooseTriangles();
      let co=palette.get(color);
      if(!co){co=new T.Color(color);palette.set(color,co);}
      const pts=geo.points,cs=Math.cos(angle),sn=Math.sin(angle);
      for(const i of geo.faces)faces.push(indexed+i);
      indexed+=pts.count;
      for(let v=0;v<pts.count;v++){
        const xx=pts.getX(v)*rx,zz=pts.getZ(v)*rz;
        dp.push(x+xx*cs-zz*sn,y+pts.getY(v)*ry,z+xx*sn+zz*cs);
        dc.push(co.r,co.g,co.b);
      }
    }
    for(let i=0;i<96;i++){
      const s=start+r()*tile,dx=i<70?(r()-.5)*6:(r()<.5?-1:1)*(3.1+r()*29),x=road(s)+dx,a=i<70?.015+r()*.065:.18+r()*.66;
      if(a>.37&&(onBranch(dx,s,a)||exposure(s)>.4)){r();r();continue;}
      const y=ground(x,s),rz=a*(.65+r()),angle=r()*6;
      if(i>=70){
        if(reserved(x,s,Math.max(a,rz)))continue;
        // Vertical extent of the unit icosahedron. Preserve the precise pose
        // and the random sequence used to draw the same stone.
        const height=a*(.07+.5*unitTop);
        obstacles.push({x,z:s,r:Math.max(a,rz)*unitTop+.46,stone:{rx:a,rz,angle,height,top:y+height}});
      }
      blob(x,y+a*.07,start-s,a,a*.50,rz,i<70?'#bfa279':'#929683',unit,angle);
    }
    const flowerStart=faces.length;
    // Islands of buttercups, pale yarrow and violet gentians.
    for(let q=0;q<32+56*flowers-28*alpine-4*high;q++){
      if(q%14===0)yield;
      const mid=start+r()*tile,base=road(mid)+(r()<.5?-1:1)*(2.7+r()*18),color=(flowers>.35?['#ffb11b','#ffdc67','#fff7db']:['#ffbd27','#fff7db','#9e87de'])[q%3];
      for(let j=0;j<19;j++){
        const s=mid+(r()-.5)*2.7,x=base+(r()-.5)*2.7;if(Math.abs(x-road(s))<2.35||onBranch(x-road(s),s,-1.6)||reserved(x,s,-1))continue;
        // Keep the low flowers along the lane. Thin only the hidden
        // understory, after taking the height sample to preserve the seed.
        const h=.29+r()*.28;
        if(flowers>.1&&j%6!==0&&sunflowerCover(x,s,x-road(s),branchLane(s))>.89)continue;
        const y=ground(x,s);
        if(submerged(y,s))continue;
        blob(x,y+h*.5,start-s,.011,h*.52,.012,'#748647');
        const r0=.057+flowers*.062;blob(x,y+h,start-s,r0,.03,r0,color);
      }
    }
    // Keep flower indices at the end of each tile, so distant fields can
    // shed sub-pixel flowers without hiding rails, trees or rocks.
    const petals=faces.splice(flowerStart);
    // Split rails along the opening pasture and the far side of the ford.
    for(let s=start;s<start+tile;s+=3){
      if(!((s>=-12&&s<40)||(s>=174&&s<192)||(s>=231&&s<250)))continue;
      const x=road(s)+5.4,y=ground(x,s),nx=road(s+3)+5.4,ny=ground(nx,s+3);
      blob(x,y+.52,start-s,.105,.79,.105,'#68472c',crown);
      for(const h of [.42,.92]){
        const ax=new T.Vector3(nx-x,ny-y,-3),len=ax.length();
        const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),ax.normalize());
        const beam=new T.BoxGeometry(.084,.131,len+.14).toNonIndexed();
        beam.applyQuaternion(rot);beam.translate((x+nx)/2,(y+ny)/2+h,start-s-1.5);
        dp.push(...beam.attributes.position.array);
        for(let i=0;i<36;i++)dc.push(.23,.126,.055);
        beam.dispose();
      }
    }
    yield;
    birches(start,r,dp,dc,blob,obstacles);
    for(let j=0;j<alpine*36;j++){
      const s=start+r()*tile,x=road(s)+(r()<.5?-1:1)*(5.4+r()*50),y=ground(x,s);
      const size=.5+r()**2*3.4;
      if(onBranch(x-road(s),s,size)||exposure(s)>.21||reserved(x,s,size))continue;
      blob(x,y,start-s,size,size*1.22,size,'#696b70',crown);
      blob(x,y+.91*size,start-s,size*.83,size*.38,size*.79,'#e2e6e8');
      obstacles.push({x,z:s,r:size+.51});
    }
    // Spruce boughs with irregular, drooping tips, batched with each hillside.
    for(let j=0;j<26+pine*43;j++){
      if(j%9===0)yield;
      const s=start+r()*tile,side=r()<.5?-1:1;
      const grove=(s>141&&s<240)||pine>.31;
      const x=road(s)+side*((pine>.31?4.2:grove?9:21)+r()**(1+pine)*(52-12*pine)),z=start-s,y=ground(x,s),h=3+r()*(grove?10:6);
      if(onBranch(x-road(s),s,1)||submerged(y,s)||(!grove&&r()<.74)||(s>270&&s<470&&side>0)||alpine>.59||reserved(x,s,h*.16))continue;
      obstacles.push({x,z:s,r:.65+.025*h});
      blob(x,y+h*.28,z,h*.025,h*.38,h*.024,'#493829');
      for(let l=0;l<9;l++){
        const top=h*(.42+l*.076),width=h*(.157-.014*l)*(.82+r()*.33);
        for(let i=0;i<23;i++){
          const a=i*6.283/23+l*2.4,b=a+6.283/23;
          const edge=width*(.6+r()*.58),base=y+top-h*(.15+r()*.14);
          dp.push(x,y+top,z,x+Math.cos(b)*edge,base,z+Math.sin(b)*edge,x+Math.cos(a)*edge,base+h*.056,z+Math.sin(a)*edge);
          const light=(.52+.055*l)*(.7+r()*.6);
          for(const f of [.54,1,1.25])dc.push(.043*f*light,.124*f*light,.079*f*light);
        }
      }
    }
    // Beyond the old road corridor, break up the skyline with small
    // groves and weathered granite. Keep the side trails clear.
    const ridge=random(4111+k*3023);
    for(let i=0;i<38;i++){
      const s=start+ridge()*tile,dx=(i%2?1:-1)*(53+ridge()*126);
      const x=road(s)+dx,y=ground(x,s),z=start-s,radius=.34+ridge()**2*2.26;
      if(reserved(x,s,radius)||onBranch(dx,s,radius)||nearbyLandmark(x,s)||submerged(y,s)||exposure(s)>.21)continue;
      if(i%4===0||alpine>.2){
        blob(x,y,z,radius,radius*.89,radius*.93,'#746f60',crown);
        if(alpine>.3)blob(x,y+radius*.62,z,radius*.84,radius*.38,radius*.8,'#edf2f5');
        obstacles.push({x,z:s,r:radius+.49});
      }else if(pine>.2||i%5===0){
        const h=3.6+ridge()*6.3;
        blob(x,y+h*.31,z,h*.022,h*.39,h*.022,'#534230');
        for(let level=0;level<5;level++){
          const size=h*(.18-level*.023);
          blob(x,y+h*(.35+.132*level),z,size,h*.217,size,level%2?'#3f6449':'#315542',unit,level);
        }
        obstacles.push({x,z:s,r:.83});
      }
    }
    yield;
    indexLooseTriangles();
    cliffStone(start,tile,random(7878+k*9137),dp,dc,faces);
    const permanent=faces.length;
    for(const vertex of petals)faces.push(vertex);
    yield;
    const details=new T.Mesh(geometry(dp,dc,faces),rockMat);
    details.castShadow=true;group.add(details);
    // All solid scenery in this tile shares the sightline material.
    for(const item of obstacles)item.fades=true;
    return {group,obstacles,tuft,seedHeads,count,spikes,details,permanent,flowers:petals.length,
      alpineBed,blooms:alpineBed?.count??0};
  }
  // Reuse a small neighbourhood of fixed meadow tiles as the rider
  // explores. Their seeds are independent of traversal order and level of detail.
  const fringe=new Map<string,T.InstancedMesh>();
  function updateFringe(x:number,s:number,density:number){
    const col=Math.floor(x/18),row=Math.floor(s/18),active=new Set<string>();
    if(Math.abs(x-road(s))>10&&Math.abs(x-road(s))<182&&s<8440)for(let a=col-2;a<=col+2;a++)for(let b=row-2;b<=row+2;b++){
      const distance=Math.hypot(x-18*a-9,s-18*b-9);
      if(distance>39||Math.abs(18*a+9-road(18*b+9))<14)continue;
      const key=a+','+b;
      active.add(key);
      let patch=fringe.get(key);
      if(!patch){
        const r=random(a*7937+b*71777),stamp=new T.Object3D(),color=new T.Color();
        const count=768+Math.floor(630*exposure(18*b+9));
        patch=new T.InstancedMesh(tuftGeometry,leaf,count);
        for(let i=0;i<count;i++){
          const x=18*(a+r()),z=18*(b+r()),dx=x-road(z),y=ground(x,z);
          const size=(.4+.83*r())*T.MathUtils.smoothstep(Math.abs(dx),14,32)*(1-.77*band(z,5320,6330)+.65*exposure(z));
          stamp.position.set(x,submerged(y,z)||onBranch(dx,z,-1.7)||reserved(x,z,-.9)?-18:y-.02,18*b-z);
          stamp.rotation.y=r()*Math.PI*2;stamp.scale.setScalar(Math.max(.01,size));stamp.updateMatrix();
          patch.setMatrixAt(i,stamp.matrix);
          const alpine=exposure(z)
          patch.setColorAt(i,color.setRGB(.66+.37*r()+.37*band(z,900,1960)+alpine,.73+r()*.25-.27*alpine,.47+r()*.24-.24*alpine));
        }
        patch.computeBoundingSphere();fringe.set(key,patch);scene.add(patch);
      }
      patch.position.z=s-18*b;
      patch.geometry=distance>26?sparse:distance>15||density<.8?distantTuft:tuftGeometry;
      patch.count=Math.round(patch.instanceMatrix.count*density*(1-T.MathUtils.smoothstep(distance,15,39)));
    }
    for(const [key,patch] of fringe)if(!active.has(key)){
      scene.remove(patch);patch.dispose();fringe.delete(key);
    }
  }
  type Chunk=ReturnType<typeof assemble> extends Generator<unknown,infer Result>?Result:never
  const chunks=new Map<number,Chunk>()
  // The travelling edge of the window has a single, unregistered work
  // slot. Its random stream is private. Cancelling a turn, seeking or
  // rendering an extra reflection cannot change obstacle placement.
  let staging:{k:number;work:ReturnType<typeof assemble>;ready?:Chunk}|undefined
  function fill(k:number,eager:boolean,attach:boolean){
    if(staging?.k!==k)staging={k,work:assemble(k)}
    while(!staging.ready){
      const slice=staging.work.next()
      if(slice.done)staging.ready=slice.value
      else if(!eager)return
    }
    if(!attach)return
    const chunk=staging.ready
    setObstacles(k,chunk.obstacles)
    scene.add(chunk.group);chunks.set(k,chunk);staging=undefined
  }
  let currentTile:number|null|undefined,previousNorth=NaN,previousX=NaN
  let northbound=true,complete=false
  // Collision data must be available at simulation time, even for ticks
  // skipped by a chapter cut between two frames.
  function prepare(s:number,x?:number,t?:number){
    prepareUplands(s);
    if(x!==undefined&&t!==undefined)trail.stamp(x,s,t);
    const side=x===undefined?0:Math.abs(x-road(s))
    const center=s>8650||side>390?null:Math.floor(s/tile)
    if(s===previousNorth&&x===previousX)return
    if(s!==previousNorth)northbound=!(s<previousNorth)
    previousNorth=s;previousX=x??NaN
    if(currentTile===center&&complete){
      if(center!==null){
        const next=center+(northbound?7:-4)
        if(next*tile<8440)fill(next,false,false)
      }
      return
    }
    for(const [k,{group}] of chunks){
      if(center!==null&&k>=center-3&&k<=center+6)continue;
      setObstacles(k,null);scene.remove(group);
      group.traverse(o=>{
        if(o instanceof T.Mesh&&!sharedGrass.has(o.geometry))o.geometry.dispose();
        if(o instanceof T.InstancedMesh)o.dispose();
      });
      chunks.delete(k);
    }
    currentTile=center;complete=true
    if(center===null){staging=undefined;return}
    for(let k=center-3;k<=center+6&&k*tile<8440;k++)if(!chunks.has(k)){
      // On the return traverse the old road is hundreds of metres away.
      // Rebuild it progressively, finishing immediately within riding range.
      fill(k,side<245,true)
      if(side>=245){complete=false;break}
    }
  }
  function update(s:number,t:number,density:number,x=road(s),wet=0,wind=.29,hour=12,season:Season='native',elapsed=t){
    tones.value.fromArray(seasonAt(season,elapsed));
    prepare(s,x,t);updateFringe(x,s,density);
    rain.value=wet;gustStrength.value=windStrength(wind);
    time.value=t;grassStart.value=s%32768;
    sunflowers(x,s,density,tones.value.w);
    drawNorth(x,s);brook(x,s,t);grove(x,s,density);flies(x,s,t,hour);
    for(const [k,chunk] of chunks){
      const {group:g,tuft:grass,seedHeads:spikes}=chunk;g.position.z=s-k*tile;
      const d=Math.abs(g.position.z-tile*.5);
      const {details,permanent,flowers}=chunk;
      if(chunk.alpineBed){
        chunk.alpineBed.count=Math.floor(chunk.blooms*(1-T.MathUtils.smoothstep(d,36,72)));
        chunk.alpineBed.visible=chunk.alpineBed.count>0;
      }
      const reach=density<.6?32:70;
      const amount=(1-T.MathUtils.smoothstep(d,reach,reach+36))*(1-tones.value.w);
      details.geometry.setDrawRange(0,permanent+Math.floor(flowers*amount/3)*3);
      grass.geometry=density<.6||d>54?sparse:d>35||density<.88?distantTuft:tuftGeometry;

      spikes.count=Math.floor(chunk.spikes*density*T.MathUtils.clamp((46-d)/18,0,1));
      spikes.visible=spikes.count>0;
      grass.visible=d<82&&Math.abs(x-road(s))<96;grass.count=Math.round(chunk.count*density*Math.max(.08,Math.min(1,(86-d)/51)));
    }
  }
  return Object.assign(update,{prepare,reset:trail.reset});
}
