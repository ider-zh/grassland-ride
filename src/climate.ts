import * as T from 'three';
import {chapters,band} from './route.js';
import {gate,mergeAt} from './circuit.js';
import {random} from './land.js';
import {seasonAt,type Season} from './seasons.js';

// The same route envelope drives the sky, shadows, air and camera. A fixed
// weather selection bypasses chapter transitions but keeps local time.
type Forecast=[rain:number,snow:number,cloud:number,mist:number,wind:number];
const forecasts:Record<string,Forecast>={
  sun:   [0,0,.10,.03,.29],
  breeze:[0,0,.20,.03,.95],
  rain:  [1,0,.99,.34,.76],
  cloud: [0,0,.55,.08,.60],
  mist:  [0,0,.68,1,.15],
  snow:  [0,1,.73,.38,.45],
  ridge: [0,0,.09,.014,.99],
  clear: [0,0,.09,.08,.30],
  night: [0,0,0,.025,.12],
  pines: [0,0,.075,.052,.28],
  ice:   [0,0,.16,.11,.47],
  alpine:[0,0,.10,.012,.88],
  morning:[0,0,.10,.02,.78]
};
export function conditions(s:number,weather='auto',elapsed=0,season:Season='native'):{rain:number;snow:number;cloud:number;mist:number;wind:number;rainbow:number}{
  const fixed=Object.hasOwn(forecasts,weather);
  const values=[...(fixed?forecasts[weather]:forecasts[chapters[0].sky])];
  if(!fixed)for(let i=1;i<chapters.length;i++){
    const {sky,at}=chapters[i];
    if(s<at-170)break;
    const next=forecasts[sky],blend=T.MathUtils.smoothstep(s,at-170,sky==='ridge'?at:at+170);
    for(let j=0;j<values.length;j++)values[j]=T.MathUtils.lerp(values[j],next[j],blend);
  }
  if(!fixed&&s>mergeAt-350){
    const target=conditions(gate),blend=T.MathUtils.smoothstep(s,mergeAt-350,mergeAt);
    const sky=[target.rain,target.snow,target.cloud,target.mist,target.wind];
    for(let j=0;j<values.length;j++)values[j]=T.MathUtils.lerp(values[j],sky[j],blend);
  }
  const [rain,snow,cloud,mist,wind]=values;
  const clearing=chapters[chapters.findIndex(c=>c.sky==='rain')+1].at;
  const rainbow=fixed?Number(weather==='clear'):band(s,clearing+94,clearing+456,96);
  if(weather!=='dynamic')return {rain,snow,cloud,mist,wind,rainbow};
  // Preserve the chapter climate as the substrate. A front travels across
  // it on simulation time, even when the rider waits at a viewpoint.
  const t=Math.max(0,elapsed)%156;
  const [spring,summer,autumn,winter]=seasonAt(season,elapsed);
  const {smoothstep:smooth,lerp}=T.MathUtils;
  const pulse=(a:number,b:number,c:number,d:number)=>smooth(t,a,b)*(1-smooth(t,c,d));
  const overcast=pulse(30,56,78,102),shower=pulse(45,67,78,95);
  const after=pulse(84,103,111,126),fog=pulse(118,135,139,156);
  const cold=Math.max(winter,snow,band(s,11650,13100,170));
  const local=Math.max(rain,snow)*(1-.89*after);
  const wet=lerp(local,.78+.16*summer+.06*spring,shower);
  const bow=Math.max(rainbow,.92*after)*(1-cold)*(1-wet);
  return {
    rain:wet*(1-cold),snow:wet*cold,rainbow:bow,
    cloud:lerp(cloud*(1-.72*after),.98,overcast),
    wind:lerp(wind,.89+.095*autumn,overcast),
    mist:Math.max(mist*(1-.6*after),fog*(.29+.28*autumn),.24*wet)
  };
}

// Wrap a static distribution in absolute meadow coordinates. A change of
// camera or quality never respawns the remaining drops or flakes.
export function precipitation(scene:T.Scene){
  const box=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(1,1);
  box.setIndex(quad.index);
  box.setAttribute('position',quad.attributes.position);
  box.setAttribute('uv',quad.attributes.uv);
  const roll=random(8821),count=2600;
  box.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from({length:count*4},()=>roll()),4));
  const uniforms={phase:{value:0},offset:{value:0},flakes:{value:0},alpha:{value:1},light:{value:1}};
  const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`attribute vec4 seed;
uniform float phase,offset,flakes;
varying vec2 coord;varying float fade;
void main(){
  coord=uv-.5;
  vec3 area=vec3(29.,14.,29.);
  float fall=mix(14.+seed.w*6.,1.15+seed.w,flakes);
  vec3 drift=vec3(phase*mix(3.7,.84,flakes),-phase*fall,offset+phase*.42);
  drift.xz+=flakes*vec2(sin(phase*1.47+seed.z*57.),cos(phase*1.29+seed.w*47.))*.46;
  vec3 p=mod(seed.xyz*area+drift-cameraPosition,area)-area*.5;
  vec4 v=viewMatrix*vec4(cameraPosition+p,1.);
  float d=length(p);
  fade=smoothstep(1.,3.2,d)*(1.-smoothstep(.70,1.,max(length(p.xz)/14.4,abs(p.y)/7.)));
  float scale=(.56+.84*seed.x)*(.9+.034*d);
  vec2 axis=normalize((viewMatrix*vec4(-.21,1.,-.03,0.)).xy+vec2(.001));
  vec2 streak=position.y*axis*.36+position.x*vec2(axis.y,-axis.x)*.022;
  v.xy+=scale*mix(streak,position.xy*.050,flakes);
  gl_Position=projectionMatrix*v;
}`,
    fragmentShader:`varying vec2 coord;varying float fade;
uniform float alpha,light,flakes;
void main(){
  float edge=1.-smoothstep(.06,.5,length(coord));
  gl_FragColor=vec4(vec3(.79,.89,1.)*light,edge*fade*alpha);
  #include <colorspace_fragment>
}`});
  material.forceSinglePass=true;
  const field=new T.Mesh(box,material);field.frustumCulled=false;field.renderOrder=2;scene.add(field);
  return (s:number,t:number,state:ReturnType<typeof conditions>,night:number,quality:number)=>{
    const {rain,snow}=state;
    field.visible=Math.max(rain,snow)>.001;
    if(!field.visible)return;
    uniforms.flakes.value=snow>rain?1:0;
    uniforms.alpha.value=.35*rain+.92*snow;uniforms.light.value=1-.68*night;
    uniforms.phase.value=t;uniforms.offset.value=s;
    box.instanceCount=[870,1700,count][quality];
  };
}
