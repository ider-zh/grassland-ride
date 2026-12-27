import * as T from 'three';
import {random} from './land.js';
import {exposure} from './ridgeline.js';
import {createVista} from './ridge-vista.js';
import {sightline} from './sightline.js';
import {seasonAt,type Season} from './seasons.js';
import {conditions,precipitation} from './climate.js';
export {conditions};

const clamp=T.MathUtils.clamp;
function hash(x:number,z:number){const a=Math.sin(x*127.1+z*311.7)*43758.5453;return a-Math.floor(a);}
function noise(x:number,z:number){
  const i=Math.floor(x),j=Math.floor(z);let u=x-i,v=z-j;u*=u*(3-2*u);v*=v*(3-2*v);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;
}
function alpine(x:number,z:number){
  let peak=0;
  for(const [cx,cz,h,wx,wz] of [[-425,-12,131,150,83],[-230,12,138,115,75],[-150,-8,106,73,70],[-72,0,81,94,64],[35,8,119,115,77],[86,7,148,115,70],[127,-9,123,79,74],[242,9,103,112,68],[339,4,143,119,73],[460,-5,135,124,83]]){
    const dx=(x-cx)/wx,dz=(z-cz)/wz,a=Math.atan2(dz,dx);
    const spur=1+.13*Math.sin(5*a+1.7)+.09*Math.cos(7*a-.7)+.06*Math.sin(11*a);
    peak=Math.max(peak,h*Math.pow(Math.max(0,1-Math.hypot(dx,dz)*spur*.75),1.22));
  }
  const ridge=1-Math.abs(noise(x*.09,z*.078)*2-1);
  return 6+peak+(noise(x*.059,z*.06)-.5)*13+ridge*4+(noise(x*.24,z*.23)-.5)*3.5;
}
function mountain(scene:T.Scene){
  const p=[],c=[],idx=[];const step=2.45,nx=400,nz=81;
  const rock=new T.Color('#414c61'),snow=new T.Color('#f4f5e5'),base=new T.Color('#82929a'),color=new T.Color();
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=(i-nx*.5)*step,z=(j-36)*step,h=alpine(x,z),dx=(alpine(x+1,z)-alpine(x-1,z))*.5,dz=(alpine(x,z+1)-alpine(x,z-1))*.5;
    const slope=Math.hypot(dx,dz),patch=noise(x*.15,z*.18);
    const cover=clamp((h-54)*.025+(1.08-slope)*1.25+patch*.6-.36+dx*.32,0,1);
    color.copy(base).lerp(rock,clamp((h-15)/39,0,1)).lerp(snow,cover);
    color.multiplyScalar(.94+patch*.10);p.push(x,h-12,z-282);c.push(color.r,color.g,color.b);
    if(j<nz-1&&i<nx-1){const a=j*nx+i;idx.push(a,a+nx,a+1,a+1,a+nx,a+nx+1);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();
  const group=new T.Group();
  const alpineMat=new T.MeshLambertMaterial({vertexColors:true});
  alpineMat.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 crag;varying vec3 faceSlope;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncrag=position;faceSlope=normal;');
    sh.fragmentShader='varying vec3 crag;varying vec3 faceSlope;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
float stratum=crag.y*1.23+crag.x*.37+sin(crag.z*.34)*1.8+sin(crag.x*.71+crag.z*.36)*.54;
float grain=sin(crag.x*3.1+crag.z*1.73)*sin(crag.y*2.32+crag.z);
float exposed=smoothstep(.32,.85,1.-faceSlope.y+.20*sin(crag.x*.29+crag.z*.11));
float cracks=smoothstep(.30,.95,sin(stratum))*smoothstep(-.7,.6,sin(crag.x*.6+crag.z*.11));
diffuseColor.rgb*=1.-exposed*(.17+.23*cracks+.08*grain);
float shelf=smoothstep(.75,.99,cos(stratum*.62))*smoothstep(.5,.76,faceSlope.y)*smoothstep(35.,58.,crag.y);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.89,.89),shelf*.28);`);
  };
  const cliffs=new T.Mesh(g,alpineMat);cliffs.position.z=-51;cliffs.scale.y=.73;group.add(cliffs);
  for(let l=0;l<2;l++){
    const v=[],cols=[],indices=[];
    for(let j=0;j<=20;j++)for(let i=0;i<=240;i++){
      const x=(i-120)*4,z=j*3;const f=noise(x*.021+l*5,z*.021),e=noise(x*.079,z*.067);
      const h=(7+f*20+e*4)*(1-j/25)+Math.sin(x*.027+l)*5;
      const col=new T.Color(l?'#668369':'#85979a').multiplyScalar(.9+e*.16);
      v.push(x,j===20?-14:h-4-8*Math.pow(j/20,4),z-248+l*31);cols.push(col.r,col.g,col.b);
      if(i<240&&j<20){const a=j*241+i;indices.push(a,a+241,a+1,a+1,a+241,a+242);}
    }
    // Stepped spruce groves reveal the scale of the foothills below the snowline.
    const rng=random(945+l);
    for(let c=0;c<102;c++){
      const cx=(rng()-.5)*940,cz=4+rng()*45;
      for(let q=0;q<29;q++){
        const x=cx+(rng()+rng()-1)*17,z=clamp(cz+(rng()+rng()-1)*6,0,55);
        const j=z/3,e=noise(x*.079,z*.067),h=(7+noise(x*.021+l*5,z*.021)*20+e*4)*(1-j/25)+Math.sin(x*.027+l)*5-4-8*Math.pow(j/20,4);
        const hh=1.35+rng()*3.0,ww=hh*(.13+rng()*.09),n=v.length/3;
        const col=new T.Color(l?'#47695a':'#647e78').multiplyScalar(.85+rng()*.3);
        // Three tapering, offset whorls give each spruce a broken silhouette.
        for(let tier=0;tier<3;tier++){
          const w=ww*(1-tier*.19),bottom=hh*(.03+tier*.23),top=hh*(.64+tier*.18);
          const a=n+tier*4;
          for(const [dx,dy,dz] of [[-w,bottom+.10,0],[w*.09,top,0],[w,bottom,0],[w*.14,bottom-.03,w*.69]]){
            v.push(x+dx,h-.18+dy,z-248+l*31+dz);cols.push(col.r*(.94+tier*.035),col.g*(.94+tier*.035),col.b);
          }indices.push(a,a+3,a+1,a+3,a+2,a+1);
        }
      }
    }
    const b=new T.BufferGeometry();b.setAttribute('position',new T.Float32BufferAttribute(v,3));b.setAttribute('color',new T.Float32BufferAttribute(cols,3));b.setIndex(indices);b.computeVertexNormals();
    group.add(new T.Mesh(b,new T.MeshLambertMaterial({vertexColors:true})));
  }
  // Close the horizon for a rider who turns the camera away from the main range.
  const rim=[],faces=[],colors=[];
  for(let band=0;band<3;band++)for(let i=0;i<=256;i++){
    const a=i/256*Math.PI*2,x=Math.cos(a),z=Math.sin(a),radius=band===0?305:band===1?368:402;
    const y=band===0?-24:band===2?-15:13+noise(x*5.2+8,z*5.2)*28+noise(x*13,z*13)*8;
    const col=new T.Color(band===1?'#92aaa0':'#758e78');rim.push(radius*x,y,radius*z);colors.push(col.r,col.g,col.b);
    if(band<2&&i<256){const n=band*257+i;faces.push(n,n+257,n+1,n+1,n+257,n+258);}
  }
  const rg=new T.BufferGeometry();rg.setAttribute('position',new T.Float32BufferAttribute(rim,3));rg.setAttribute('color',new T.Float32BufferAttribute(colors,3));rg.setIndex(faces);rg.computeVertexNormals();
  group.add(new T.Mesh(rg,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
  scene.add(group);return group;
}
type Palette=[number,string,string,string,string,string,string,string,number,number];
const palettes:Palette[]=[
  [0,'#091736','#4a6680','#91abc3','#233058','#aacbff','#7f98cd','#415574',.89,.69],
  [5,'#475874','#db9f91','#f1b397','#a28799','#d89270','#dfc5ad','#b4a5ab',1.28,.76],
  [7,'#31789e','#ffdda8','#fff0c9','#a4abb6','#ffe1b0','#ccd8ee','#b1c1bb',2.85,1.28],
  [11,'#398dc2','#d8e8e6','#fffbea','#b7cbd6','#fff2d6','#f5f5de','#c4d5d5',2.15,1.58],
  [15,'#478fbd','#efe4c9','#fff9df','#abc0ce','#ffe7b5','#fff1cf','#c5d1c9',2.1,1.5],
  [18,'#738ca9','#fac69e','#ffddac','#a195a6','#ffa977','#f6d9ba','#c0afb1',1.72,1.10],
  [19.6,'#414b75','#df929a','#f2b5a8','#8c7d9a','#ea9890','#d6b8c6','#a095af',1.15,.72],
  [22,'#0d1b3c','#54668d','#c5cfe0','#24315c','#abcfff','#8ba3dc','#505e84',.96,.76],
  [24,'#091736','#4a6680','#91abc3','#233058','#aacbff','#7f98cd','#415574',.89,.69]
];
const keys=palettes.map(([hour,zenith,horizon,lit,shade,sun,hemi,fog,sunPower,hemiPower])=>({
  hour,sunPower,hemiPower,colors:[zenith,horizon,lit,shade,sun,hemi,fog].map(color=>new T.Color(color))
}));
// Both backends share the same daylight and weather curves. Each instance
// owns stable linear colors so renderers can bind them directly to uniforms.
export function createAtmosphere(){
  const palette=Array.from({length:7},()=>new T.Color());
  const [zenith,horizon,lit,shade,sunColor,hemiColor,hazeColor]=palette;
  const groundColor=new T.Color(),sunDir=new T.Vector3();
  const overcast=['#5b7184','#b5c6cd','#c2d1d4','#54677c','#d1dce6','#bcd4ef','#a8bcc8'].map(v=>new T.Color(v));
  const moon=new T.Vector3(-.32,.435,-.81).normalize(),haze=new T.Color('#d0dce6');
  const bounce=new T.Color('#edd5c9'),brown=new T.Color('#b4a992'),silver=new T.Color('#8b9ccc');
  const honey=new T.Color('#ffb065'),ice=new T.Color('#cfecff');
  return (hour:number,t:number,s:number,weather='auto',season:Season='native',elapsed=t)=>{
    const state=conditions(s,weather,elapsed,season),{cloud,mist,rain,snow,rainbow,wind}=state;
    const tones=seasonAt(season,elapsed);
    let j=0;while(j<keys.length-2&&hour>keys[j+1].hour)j++;
    const a=keys[j],b=keys[j+1],u=T.MathUtils.smoothstep(hour,a.hour,b.hour);
    const night=1-T.MathUtils.smoothstep(hour,4.2,6.32)+T.MathUtils.smoothstep(hour,18.96,21.55);
    const cover=clamp(.2*cloud+.68*rain+.54*snow+.33*mist-.04,0,1);
    for(let i=0;i<palette.length;i++)palette[i].copy(a.colors[i]).lerp(b.colors[i],u).lerp(overcast[i],cover*(1-.93*night));
    hazeColor.lerp(haze,(.15*mist+.45*snow)*(1-night));
    // The cloud deck returns warm skylight into the shadows under the saddle.
    const litPass=exposure(s)*(1-cover)*(1-night);
    groundColor.copy(brown).lerp(bounce,.69*litPass).lerp(silver,night);
    const sunlit=(1-night)*(1-cover);
    horizon.lerp(honey,.22*tones[2]*sunlit).lerp(ice,.26*tones[3]*sunlit);
    sunColor.lerp(honey,.25*tones[2]*sunlit).lerp(ice,.24*tones[3]*sunlit);
    groundColor.lerp(ice,.38*tones[3]*(1-night));
    const hazeAmount=clamp(.93*mist+.38*rain+.48*snow,0,.95);
    const fogDensity=.00217*(1-.23*exposure(s))+mist*.015+rain*.0027+snow*.0042;
    const sunPower=T.MathUtils.lerp(a.sunPower,b.sunPower,u)*(1-.78*cover);
    const hemiPower=T.MathUtils.lerp(a.hemiPower,b.hemiPower,u)*(1+.12*cover+.34*night+.069*litPass);
    const phase=(hour-6)*Math.PI/12;
    sunDir.set(-Math.cos(phase)*.72,Math.max(.19,Math.sin(phase)*.92),-.81+Math.sin(phase)*.18).normalize().lerp(moon,night).normalize();
    return {...state,tones,night,bow:rainbow,clock:t%100000+wind*2,haze:hazeAmount,fogDensity,
      zenith,horizon,lit,shade,sunColor,hemiColor,groundColor,hazeColor,sunDir,sunPower,hemiPower};
  };
}

export function createSky(scene:T.Scene){
  const atmosphere=createAtmosphere(),initial=atmosphere(0,0,0);
  const hemi=new T.HemisphereLight(0xffffff,0xb4a992,1.3),sun=new T.DirectionalLight(0xfff0cc,2);scene.add(hemi,sun,sun.target);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:55});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.0004;sun.shadow.normalBias=.017;
  const fog=scene.fog=new T.FogExp2(0xc3d2d0,.00215);
  const U={
    zenith:{value:initial.zenith},horizon:{value:initial.horizon},lit:{value:initial.lit},shade:{value:initial.shade},
    sunDir:{value:initial.sunDir},clock:{value:0},night:{value:0},
    cloud:{value:0},bow:{value:0},haze:{value:0},hazeColor:{value:fog.color}
  };
  const drops=precipitation(scene),visibility=sightline(scene);
  const sky=new T.Mesh(new T.SphereGeometry(7610,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:U,
    vertexShader:`varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir; uniform vec3 zenith,horizon,lit,shade,sunDir; uniform float clock,night,cloud,bow,haze;uniform vec3 hazeColor;
float hash(vec2 p){return fract(sin(dot(mod(p,4096.),vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return .53*noise(p)+.26*noise(p*2.12+4.2)+.13*noise(p*4.41-7.)+.065*noise(p*9.3)+.033*noise(p*19.);}
// Octahedral coordinates keep the stars aligned to the sky when orbiting.
float stars(vec2 pt,float density,float radius){
  vec2 base=floor(pt),dd=fract(pt)-.5;
  vec3 jitter=fract(base.xyx*vec3(.1031,.1030,.0973));
  jitter+=dot(jitter,jitter.yzx+33.33);
  jitter=fract((jitter.xxy+jitter.yzz)*jitter.zyx);
  dd+=(jitter.xy-.5)*.47;
  float seed=jitter.z;
  float peak=smoothstep(1.-density,1.,seed);
  float size=max(radius, .49*length(fwidth(pt)));
  float disc=1.-smoothstep(.0,min(.5,size),length(dd));
  return peak*disc*(.83+.17*sin(clock*2.+seed*1905.));
}
vec3 nightSky(vec3 d,vec3 col){
  vec2 sky=d.xz/(abs(d.x)+abs(d.z)+abs(d.y));
  vec2 u=sky*8.;
  float mist=fbm(u+3.2);
  float lane=dot(d,normalize(vec3(-.37,1.,.43)))+.12*(mist-.5);
  float band=exp(-abs(lane)*8.)*(.27+.86*mist);
  float dust=fbm(u*3.9+mist);
  vec3 cloudLight=mix(vec3(.077,.149,.33),vec3(.42,.28,.43),smoothstep(.44,.69,dust));
  col+=cloudLight*band*smoothstep(.22,.76,mist*.62+dust*.38);
  float points=stars(sky*119.,.043,.165)+stars(sky*276.,.067+.29*band,.225)*.55;
  col+=points*mix(vec3(.72,.86,1.),vec3(1.,.84,.61),dust);
  float moon=distance(d,sunDir);
  float shadow=distance(d,normalize(sunDir+vec3(.018,.012,0.)));
  float disc=1.-smoothstep(.029,.031,moon);
  col+=vec3(.12,.19,.29)*exp(-moon*8.)+disc*vec3(.76,.88,1.)*(.21+.79*smoothstep(.028,.030,shadow));
  return col;
}
void main(){
  vec3 d=normalize(dir);
  float y=max(d.y,0.);
  vec3 col=mix(horizon,zenith,pow(smoothstep(-.055,.62,y),.59));
  if(night>.001)col=mix(col,nightSky(d,col),night*smoothstep(.012,.17,y));
  vec2 uv=d.xz/max(.075,y+.095)*1.86-vec2(clock*.017,clock*.003);
  float f=fbm(uv)+.065*noise(uv*.38)+.26*cloud-.03-.14*night;
  float mask=smoothstep(.485,.615,f)*smoothstep(.004,.105,y);
  float depth=smoothstep(.49,.84,f);
  float rim=clamp((f-fbm(uv+sunDir.xz*.23)-.26*cloud+.14*night)*3.+.34,0.,1.);
  float light=clamp(.83-depth*.79+rim*.32-.10*cloud,0.,1.);
  col=mix(col,mix(shade,lit,light),mask);
  float spot=max(dot(d,sunDir),0.);
  col+=lit*(.48*pow(spot,25.)+5.2*smoothstep(.99955,.99988,spot))*(1.-mask*.94)*(1.-night)*(1.-cloud*.88);
  if(bow>.001){
    float r=distance(d,normalize(vec3(.14,-.22,-1.)));
    float u=(r-.665)*21.;
    vec3 arc=vec3(1.)-smoothstep(vec3(.02),vec3(.59),abs(vec3(u)-vec3(.85,.48,.1)));
    col=mix(col,col*.64+.6*arc,bow*.48*(1.-night)*smoothstep(.07,.3,y)*max(arc.r,max(arc.g,arc.b)));
  }
  col=mix(col,hazeColor,haze*(1.-smoothstep(.085,.59,y)));
gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`}));
  // Test against the landscape depth before evaluating clouds and stars.
  sky.renderOrder=100;scene.add(sky);
  const peaks=mountain(scene),vista=createVista(scene);
  for(const object of [sky,peaks,hemi,sun])object.traverse(child=>child.layers.enable(1));
  const birds=new T.Group(), wings:T.Mesh[][]=[];
  const r=random(885);
  for(let i=0;i<7;i++){
    const bird=new T.Group(),pair=[];
    for(const side of [-1,1]){
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,side*.54,.12,.08,side*1.27,.035,.34,side*.65,.10,.29,0,0,.18],3));geo.setIndex([0,1,3,1,2,3,0,3,4]);
      const wing=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x454e50,side:T.DoubleSide}));bird.add(wing);pair.push(wing);
    }
    bird.userData={i,x:r()*21,y:r()*4,z:r()*13};wings.push(pair);birds.add(bird);
  }
  scene.add(birds);
  return (hour:number,t:number,s:number,camera:T.PerspectiveCamera,subject:T.Vector3,
    {weather='auto',quality=1,mark=s,season,elapsed=t}:{weather?:string;quality?:number;mark?:number;season?:Season;elapsed?:number}={})=>{
    if(![0,1,2].includes(quality))quality=1;
    const state=atmosphere(hour,t,mark,weather,season,elapsed),{night,rain,snow}=state;
    sun.color.copy(state.sunColor);sun.intensity=state.sunPower;
    hemi.color.copy(state.hemiColor);hemi.groundColor.copy(state.groundColor);hemi.intensity=state.hemiPower;
    fog.color.copy(state.hazeColor);fog.density=state.fogDensity;
    sun.target.position.copy(subject);sun.target.position.y+=1;
    sun.position.copy(sun.target.position).addScaledVector(U.sunDir.value,29);
    U.clock.value=state.clock;U.night.value=night;U.cloud.value=state.cloud;
    U.bow.value=state.bow;U.haze.value=state.haze;
    drops(s,t,state,night,quality);visibility(camera,subject,quality);
    vista(s,subject.x);
    sky.position.copy(camera.position);
    // Carry the southern panorama behind the forest haze before entering
    // the northern watershed. No terrain or skyline follows the ridge fade.
    const recess=1+13*T.MathUtils.smoothstep(s,3430,4440);
    peaks.visible=s<4440;
    peaks.scale.setScalar(recess);
    peaks.position.set(camera.position.x*.79+Math.sin(s*.0011)*52,0,camera.position.z);
    const flight=(t+9)%53;birds.visible=flight<25&&rain+snow<.2&&night<.38;
    if(birds.visible)birds.children.forEach((bird,i)=>{
      const d=bird.userData;bird.position.set(camera.position.x+flight*6-79+d.x,23+d.y+Math.sin(t*.32+i)*.6,-75+d.z);
      bird.rotation.y=-1.15;const flap=.14+.42*Math.sin(t*5.4+i)*Math.max(0,Math.sin(t*.68+i));
      wings[i][0].rotation.z=-flap;wings[i][1].rotation.z=flap;
    });
    return state;
  };
}
