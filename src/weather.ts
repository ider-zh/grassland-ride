import * as T from 'three';
import {seaUniforms,seaShader,type LightState} from './cloud-sea.js';
import {rangeShadow,shadowTiers} from './range-shadow.js';
import {softLight} from './bloom.js';
import {createExposure,colorType,sampleLimit,postVertex} from './exposure.js';
import {createSSAO,aoShader} from './ssao.js';
import {conditions} from './climate.js';
import type {SeasonMix} from './seasons.js';
import {cloudData,createMist} from './mist.js';
import {projectRoad,sampleRoad} from './circuit.js';
import {ground,submerged,road,random} from './land.js';
import {exposure as ridgeExposure} from './ridgeline.js';
import {continuousFrame,shutterWeights} from './shutter.js';
import {sprintEffort} from './sprint.js';

export function createTrailAir(scene:T.Scene){
  let roll=random(27641);
  const capacity=180,particles=Array.from({length:capacity},()=>({
    life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,a:0,spin:0,length:0,width:0,col:new T.Color(),hoof:false
  }));let next=0,verge=0,last=NaN;
  const p=new T.BufferAttribute(new Float32Array(capacity*6*3),3).setUsage(T.DynamicDrawUsage);
  const c=new T.BufferAttribute(new Float32Array(capacity*6*3),3).setUsage(T.DynamicDrawUsage);
  const g=new T.BufferGeometry();g.setAttribute('position',p);g.setAttribute('color',c);
  const leaves=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));leaves.frustumCulled=false;scene.add(leaves);
  const greens=['#758238','#a4ad56','#b7ac6b','#829648','#d3c98c'].map(v=>new T.Color(v));
  const husks=['#d08335','#ffe6a2','#e5c288','#b56839','#f9e4ba'].map(v=>new T.Color(v));
  const petals=['#ffbac4','#f5c9a6','#ffe7d6','#f8efed','#f89f97'].map(v=>new T.Color(v));
  const frost=new T.Color('#e1efff');
  let tones:SeasonMix=[0,0,0,0],breeze=0;
  function emit(x:number,y:number,z:number,fromHoof:boolean,burst=0){
    const b=particles[next++%capacity];b.x=x;b.y=y;b.z=z;b.life=fromHoof?.37+roll()*.48:1.4+roll()*1.7;
    b.vx=fromHoof?(roll()-.45)*1.7:.6+roll()*.9;b.vy=fromHoof?1.25+roll()*2.05:.15+roll()*.6;
    b.vz=fromHoof?.6+roll()*2:(roll()-.5)*.7;b.a=roll()*6.28;b.spin=(roll()-.5)*12;
    b.length=(fromHoof?.051:.075)+roll()*.088;b.width=.008+roll()*.014;
    const i=Math.floor(roll()*greens.length),ridge=x>180?0:ridgeExposure(-z);
    b.col.copy(greens[i]).lerp(husks[i],ridge);b.hoof=fromHoof;
    const [spring,,autumn,winter]=tones;
    b.col.lerp(petals[i],spring).lerp(husks[i],autumn).lerp(frost,winter);
    b.width*=1+spring*1.6+autumn*1.32;
    b.length*=1-.45*spring-.46*winter;
    if(!fromHoof){
      const flutter=spring+autumn;
      b.y+=flutter*(.35+i*.43);
      b.vy-=flutter*.48;b.vx+=breeze*flutter*.93;
      b.spin+=flutter*1.83;
    }
    b.vx+=ridge*(fromHoof?.66:2.43);b.vy+=ridge*(fromHoof?0:.47);
    b.length*=1-.5*ridge;
    if(y>81&&x>194){b.col.setRGB(.87,.92,1.13);b.length*=.63;}
    if(fromHoof){
      b.vx*=1+.4*burst;
      b.vz*=1+.55*burst;
      b.vy+=.36*burst;
    }
    if(fromHoof&&submerged(y-.06,-z,x)){
      b.col.setRGB(.74,.94,1);b.vy+=.95;b.vx*=2.6;b.length*=.54;b.width*=1.35;
    }
  }

  const down=Array<boolean>(4).fill(false);
  const update=(dt:number,t:number,s:number,speed:number,feet:readonly {sole:T.Vector3,stance:boolean|null}[],
      xRide=road(s),season:SeasonMix=[0,0,0,0],wind=0)=>{
    tones=season;breeze=wind;
    const reset=!Number.isFinite(last)||Math.abs(s-last)>3;last=s;
    if(reset){for(const b of particles)b.life=0;verge=0;}
    const burst=sprintEffort(speed);
    for(let i=0;i<4;i++){
      const f=feet[i];
      if(!reset&&down[i]&&!f.stance&&speed>2.4){
        const count=submerged(f.sole.y,-f.sole.z,f.sole.x)?26:i<2?0:speed>5?5+Math.round(2*burst):2;
        for(let j=0;j<count;j++)emit(f.sole.x+(roll()-.5)*.08,f.sole.y+.06,f.sole.z,true,burst);
      }down[i]=!!f.stance;
    }
    const ridge=xRide>180?0:ridgeExposure(s);
    verge+=dt*(1.8+speed*.45+ridge*1.53+2.55*(tones[0]+tones[2]));
    while(verge>=1){
      verge--;let at=s+(roll()-.31)*12;
      let x=road(at)+ridge*(xRide-road(s))+(roll()<.65+.24*ridge?-1:1)*(2.12+roll()*1.85);
      const section=projectRoad(xRide,s);
      if(section){const q=sampleRoad(section.at+at-s,x-road(at));x=q.x;at=q.s;}
      const h=ground(x,at)+.23+roll()*.62,n=2+Math.floor(roll()*3);
      for(let i=0;i<n;i++)emit(x+(roll()-.5)*.48,h+roll()*.29,-at+(roll()-.5)*.62,false);
    }
    let v=0;
    for(const b of particles){
      b.life-=dt;if(b.life<=0)continue;
      b.vy-=dt*(b.hoof?7.5:.43);b.x+=(b.vx+.22*Math.sin(3*t+b.a))*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.a+=b.spin*dt;
      if(b.y<ground(b.x,-b.z)+.014){b.life=0;continue;}
      const fade=Math.min(1,b.life*7),len=b.length*fade,w=b.width*fade,ax=Math.cos(b.a)*len,ay=Math.sin(b.a)*len*.77,az=len*.38;
      const write=(l:number,k:number,shade:number)=>{p.setXYZ(v,b.x+ax*l-w*k*Math.sin(b.a),b.y+ay*l+w*k*Math.cos(b.a),s+b.z+az*l+.008*k);c.setXYZ(v++,b.col.r*shade,b.col.g*shade,b.col.b*shade);};
      write(-.5,0,.75);write(.08,1,1.15);write(.65,0,1);write(-.5,0,.75);write(.65,0,1);write(.08,-.6,.86);
    }
    g.setDrawRange(0,v);p.needsUpdate=c.needsUpdate=true;
  };
  return Object.assign(update,{reset(){
    roll=random(27641);next=0;verge=0;last=NaN;down.fill(false);
    for(const b of particles)b.life=0;
    g.setDrawRange(0,0);
  }});
}

function cloudNoise(){
  const {data,size}=cloudData();
  const tex=new T.DataTexture(data,size,size,T.RedFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}

// Reproject the depth of the passing verges into the previous camera. The course's
// floating origin is part of the transform. Reject distant depth taps at silhouettes.
export interface ShutterOptions {
  lighting?:LightState;
  mark?:number; elapsed?:number; season?:import('./seasons.js').Season;
  quality?:number, weather?:string, bloom?:number, dof?:number, focus?:number, blur?:number, look?:string, hour?:number
}
export function createShutter(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,horse:T.Object3D){
  const type=colorType(renderer),samples=sampleLimit(renderer,type);
  // Only the final screen pass applies the display transform. Lighting, fog,
  // reflection, depth of field and bloom all operate on linear radiance.
  renderer.toneMapping=T.NeutralToneMapping;
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),type});
  const exposure=createExposure(renderer,target),ao=createSSAO(renderer,target);
  const size=new T.Vector2(),previous=new T.Matrix4(),current=new T.Matrix4(),shift=new T.Matrix4();
  const glow=softLight(renderer,target),focusPoint=new T.Vector3();
  const mist=createMist(),sea=seaUniforms();
  const u={color:{value:target.texture},depth:{value:target.depthTexture},inverseVP:{value:new T.Matrix4()},
    prior:{value:new T.Matrix4()},horseSpace:{value:new T.Matrix4()},pixel:{value:new T.Vector2()},shutter:{value:0},
    burst:{value:0},...mist.uniforms,...sea.uniforms,
    eye:{value:new T.Vector3()},mistColor:{value:new T.Color()},cloud:{value:cloudNoise()},weatherTime:{value:0},
    glow:{value:glow.texture},bloom:{value:0},lens:{value:new T.Vector4()},samples:{value:8},mistSteps:{value:6},
    look:{value:0},autoExposure:{value:exposure.texture},ambientMap:{value:ao.texture},useAO:{value:false}};
  const updateShadows=rangeShadow(scene,camera);
  const mat=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,
    vertexShader:postVertex,
    fragmentShader:`varying vec2 st;uniform sampler2D color,depth;uniform mat4 inverseVP,prior,horseSpace;uniform vec2 pixel;uniform float shutter,burst;
uniform vec3 banks[16],radius[16],eye,mistColor;uniform int bankCount;uniform float bankFade[16];
uniform sampler2D cloud,glow;uniform float weatherTime,bloom;
uniform vec4 lens;
uniform int samples,mistSteps,look;
uniform sampler2D autoExposure;
${aoShader}
${seaShader}
float eyeDepth(float d){
  return lens.x*lens.y/(lens.y-d*(lens.y-lens.x));
}
float offHorse(vec3 v){
  float bounds=max(abs(v.x)-.83,max(-v.z-2.22,v.z-2.87));
  return max(bounds,max(-v.y-.18,v.y-3.45));
}
vec3 motion(vec3 base,vec4 world,float z){
  if(z>.9998||shutter<.001)return base;
  float weight=smoothstep(0.,.45,offHorse((horseSpace*world).xyz));
  vec4 prev=prior*world;
  if(weight<=0.||prev.w<.00001)return base;
  float d=eyeDepth(z);
  float radius=length((st-.5)*vec2(2.,1.8));
  float edge=smoothstep(.22,.9,radius);
  float focus=smoothstep(.16,.58,radius)*(1.-.78*smoothstep(28.,105.,d));
  float rush=burst*edge*(1.-smoothstep(9.,48.,d));
  vec2 vel=(st-(prev.xy/prev.w*.5+.5))/pixel;
  vel*=shutter*weight*mix(1.,focus,burst)*(1.+.68*rush);
  float span=length(vel);
  if(span<.47)return base;
  float cap=mix(4.4,clamp(.024/pixel.y,7.,44.),rush);
  vel*=min(1.,cap/span);
  float taps=clamp(ceil(min(span,cap)*.72),4.,4.+float(mistSteps));
  float jitter=rush*(fract(52.982*(fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))-.5)*.76;
  vec3 sum=base;
  float total=1.;
  for(int i=1;i<=12;i++){
    if(float(i)>taps)break;
    vec2 at=clamp(st-vel*pixel*((float(i)+jitter)/taps),vec2(0.),vec2(1.));
    float tap=texture2D(depth,at).r;
    float w=1.-smoothstep(.00035,.0019,abs(tap-z));
    if(rush>.001){
      w*=1.-smoothstep(.045,.18,abs(eyeDepth(tap)/d-1.));
      vec4 pt=inverseVP*vec4(at*2.-1.,tap*2.-1.,1.);
      w*=smoothstep(0.,.16,offHorse((horseSpace*pt).xyz/pt.w));
    }
    sum+=texture2D(color,at).rgb*w;
    total+=w;
  }
  return sum/total;
}
// A thin, in-focus plane through the subject, sampled on a golden-angle
// disk. Reject foreground taps behind the outer edge of the rider.
vec3 aperture(vec3 base,float z){
  float d=eyeDepth(z);
  float radius=lens.w*smoothstep(.08,.94,abs(1.-lens.z/d));
  if(radius<.6)return base;
  float total=1.;
  vec3 sum=base;
  vec2 axis=vec2(.945,.327);
  for(int i=0;i<22;i++){
    if(i>=samples)break;
    vec2 at=st+axis*pixel*radius*sqrt((float(i)+.5)/float(samples));
    float tap=eyeDepth(texture2D(depth,at).r);
    float w=smoothstep(.63,.98,tap/d);
    sum+=texture2D(color,at).rgb*w;
    total+=w;
    axis=mat2(-.737369,.675490,-.675490,-.737369)*axis;
  }
  return sum/total;
}
void main(){vec3 base=texture2D(color,st).rgb;float z=texture2D(depth,st).r;
vec4 world=inverseVP*vec4(st*2.-1.,z*2.-1.,1.);world/=world.w;
base=motion(base,world,z);
if(lens.w>.001)base=aperture(base,z);
base*=ambientVisibility(eyeDepth(z));
vec3 segment=world.xyz-eye;float limit=length(segment);vec3 ray=segment/max(limit,.001);
base=cloudSea(base,ray,limit);
float optical=0.,lightSum=0.,weightSum=0.;
for(int i=0;i<16;i++){
 if(i>=bankCount)break;
 vec3 o=(eye-banks[i])/radius[i],d=ray/radius[i];
 float a=dot(d,d),b=dot(o,d),disc=b*b-a*(dot(o,o)-1.);
 if(disc<=0.)continue;
 float root=sqrt(disc),enter=max(0.,(-b-root)/a),leave=min(limit,(-b+root)/a);
 if(leave<=enter)continue;
 float stepSize=(leave-enter)/float(mistSteps),bankTau=0.,bankLight=0.;
 for(int j=0;j<8;j++){
   if(j>=mistSteps)break;
   vec3 p=eye+ray*(enter+(float(j)+.5)*stepSize)-banks[i];
   vec3 ell=p/radius[i];
   vec2 uv=(p.xz+vec2(p.y*.64,-p.y*.88))*.038+vec2(-weatherTime*.005,weatherTime*.002);
   float n=texture2D(cloud,uv).r*.68+texture2D(cloud,uv*2.13+vec2(.37,p.y*.052)).r*.32;
   ell.y+=.14*sin(ell.x*5.+ell.z*3.1)+.13*cos(ell.z*6.-ell.x*2.);
   float shape=1.-dot(ell,ell)+(n-.52)*1.43;
   float tau=stepSize*.145*bankFade[i]*smoothstep(.06,.69,shape)*smoothstep(.22,.67,n);
   float scatter=exp(-bankTau)*(1.-exp(-tau));
   bankLight+=scatter*clamp(.82+.27*ell.y-.12*ell.x+.64*(n-.43),.63,1.26);
   bankTau+=tau;
 }
 optical+=bankTau;lightSum+=bankLight;weightSum+=1.-exp(-bankTau);
}
base=mix(base,mistColor*(lightSum/max(.0001,weightSum)),1.-exp(-optical));
if(bloom>.001)base+=bloom*.40*texture2D(glow,st).rgb;
base=max(base,vec3(0.))*(2.*texture2D(autoExposure,vec2(.5)).r);
float vignette=dot(st-.5,st-.5);
base=pow(base,vec3(1.075,1.09,1.06))*(1.13-.59*vignette);
base+=vec3(.005,.010,.017)*(1.-smoothstep(.0,.27,base.g));
float luma=dot(base,vec3(.2126,.7152,.0722));
if(look==1){
  base=mix(vec3(luma),base,.84)*vec3(1.115,1.008,.808)+vec3(.025,.010,.007);
}else if(look==2){
  base=mix(vec3(luma),base,.72)*vec3(.78,1.01,1.105)+vec3(.0,.012,.017);
}else if(look==3){
  base=vec3(.007+pow(luma,1.075)*1.08);
}
// A small lift preserves detail in the coat under the neutral curve's toe.
gl_FragColor=vec4(base+.032,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});
  const pass=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1);const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);pass.add(quad);
  let lastS=NaN,lastT=NaN,tier=1;
  const render=(s:number,t:number,speed:number,{quality=1,weather='auto',season,elapsed=t,bloom=quality===0?0:.35,dof=0,focus=0,blur=1,look='none',hour,lighting,mark=s}:ShutterOptions={})=>{
    if(![0,1,2].includes(quality))quality=1;
    tier=quality;
    sea.update(s,t,quality,lighting,mark,horse.position.x,horse.position.y);
    mist.update(horse.position.x,s,t,quality,lighting?.mist??conditions(mark,weather,elapsed,season).mist);
    u.bloom.value=bloom;
    u.look.value=['none','warm','cold','mono'].indexOf(look);
    u.samples.value=[7,12,18][quality];
    u.mistSteps.value=[3,6,8][quality];
    u.weatherTime.value=t;u.eye.value.copy(camera.position);if(scene.fog)u.mistColor.value.copy(scene.fog.color).multiplyScalar(1.07);
    renderer.getDrawingBufferSize(size);const resized=size.x!==target.width||size.y!==target.height;
    // At 4K the multisample color + depth buffers alone would consume
    // another quarter-gigabyte. Keep the native resolution for exports.
    const msaa=size.x*size.y>3000000?0:Math.min(samples,[0,2,4][quality]);
    if(msaa!==target.samples){target.dispose();target.samples=msaa;}
    if(resized)target.setSize(size.x,size.y);
    updateShadows(s,quality);
    renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);
    const dt=t-lastT,valid=!resized&&continuousFrame(dt,s-lastS);
    // A photograph can change its hour while the simulation clock is frozen.
    // Meter it immediately and never blend across scene changes.
    exposure.draw(hour===undefined&&valid?dt:-1);
    u.autoExposure.value=exposure.texture;
    u.useAO.value=quality>0;
    if(u.useAO.value)ao.draw(camera,quality);
    if(u.bloom.value>.001)glow.draw();
    const autoFocus=-focusPoint.copy(horse.position).setY(horse.position.y+1.75).applyMatrix4(camera.matrixWorldInverse).z;
    u.lens.value.set(camera.near,camera.far,focus>0?focus:Math.max(.6,autoFocus),dof*Math.min(18,.014*size.y));
    current.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);u.inverseVP.value.copy(current).invert();
    const motion=shutterWeights(valid?dt:0,speed,blur);
    u.shutter.value=motion.strength;u.burst.value=motion.burst;
    u.prior.value.copy(valid?previous:current).multiply(shift.makeTranslation(0,0,valid?lastS-s:0));
    u.horseSpace.value.copy(horse.matrixWorld).invert();u.pixel.value.set(1/size.x,1/size.y);
    renderer.render(pass,flat);previous.copy(current);lastS=s;lastT=t;
  };
  return Object.assign(render,{
    dispose(){
      target.dispose();u.cloud.value.dispose();mat.dispose();quad.geometry.dispose();
      updateShadows.dispose();exposure.dispose();ao.dispose();glow.dispose();
    },
    reset(){lastS=lastT=NaN;previous.identity();u.shutter.value=u.burst.value=0;},
    inspect(){
      const {ends,sizes}=shadowTiers[tier];
      return {hdr:type===T.HalfFloatType,colorFormat:type===T.HalfFloatType?'RGBA16F':'RGBA8',
        toneMapping:'Neutral',autoExposure:true,msaa:target.samples,mistBanks:u.bankCount.value,
        motion:{strength:u.shutter.value,burst:u.burst.value},
        cascades:ends.map((far,i)=>({far,resolution:sizes[i]})),ssao:u.useAO.value?ao.inspect():null};
    }
  });
}
