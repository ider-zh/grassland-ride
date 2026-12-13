import {Color,Vector3,Vector4} from 'three'
import {exposure} from './ridgeline.js'
import type {createAtmosphere} from './sky.js'

export type LightState=ReturnType<ReturnType<typeof createAtmosphere>>

// Keep the layer below the saddle even late in the descent. In the pass it
// lies at a fixed altitude, so changing lenses cannot move the horizon.
export function seaUniforms(){
  const light=new Color(),shade=new Color(),sun=new Vector3(),field=new Vector4()
  const uniforms={seaField:{value:field},seaSun:{value:sun},seaLight:{value:light},seaShade:{value:shade}}
  function update(s:number,t:number,quality:number,air?:LightState){
    const amount=air?exposure(s):0
    field.set(amount,20-37*(1-amount),s,[5.7,3.5,2.1][quality])
    if(!amount||!air)return
    sun.copy(air.sunDir)
    light.copy(air.lit).multiplyScalar(.74-.51*air.night)
    shade.copy(air.shade).multiplyScalar(.60-.30*air.night)
    shade.r*=.74;shade.b*=1.42
    // Advect in continuous valley coordinates rather than camera space.
    field.z+=.21*t
  }
  return {uniforms,update,pack:(data:Float32Array,i:number)=>{
    field.toArray(data,i);sun.toArray(data,i+4);light.toArray(data,i+8);shade.toArray(data,i+12)
  }}
}

// The same short front-to-back integration runs in gpu/post.wgsl. Intersect
// the height band first and end at scene depth, including the horse and grass.
export const seaShader=`
uniform vec4 seaField;
uniform vec3 seaSun,seaLight,seaShade;
float rollingBank(vec3 p){
  vec2 u=p.xz*.0041+vec2(.14,.27);
  vec2 warp=vec2(.0011,-.0015)*p.y;
  float body=texture2D(cloud,u+warp).r;
  float curls=texture2D(cloud,u*2.63-warp*1.17+body*.125).r;
  float lace=texture2D(cloud,u*7.13+warp*2.45+curls*.24).r;
  return seaField.y+(body-.51)*46.+(curls-.49)*20.+(lace-.49)*10.-p.y;
}
vec3 cloudSea(vec3 base,vec3 ray,float limit){
  if(seaField.x<.001||limit<3.)return base;
  float dy=abs(ray.y)<.0001?.0001:ray.y;
  float a=(seaField.y+18.-eye.y)/dy;
  float b=(seaField.y-12.-eye.y)/dy;
  float start=max(0.,min(a,b)),stop=min(402.,max(a,b));
  if(min(stop,limit)<=start)return base;
  vec3 pos=eye-vec3(.76*weatherTime,0.,seaField.z);
  // Constant ray-length samples keep the high frequency detail from
  // collapsing into stripes at grazing angles. The outlying band is softer.
  float stepSize=max(seaField.w,(stop-start)/76.);
  float first=floor(start/stepSize)*stepSize;
  float trans=1.;
  vec3 sum=vec3(0.);
  float silver=.14*pow(max(0.,dot(ray,seaSun)),8.);
  for(int j=0;j<78;j++){
    if(trans<.012)break;
    float l=first+float(j)*stepSize;
    if(l>=min(limit,stop))break;
    float span=min(limit-l,stepSize);
    vec3 p=pos+ray*(l+.5*span);
    float d=rollingBank(p);
    if(d< -4.)continue;
    float height=p.y-seaField.y;
    float taper=smoothstep(-12.,-7.,height)*(1.-smoothstep(8.,18.,height));
    float depth=smoothstep(-3.3,5.,d)*taper*(1.-smoothstep(328.,402.,l));
    float glow=clamp(.27+.033*(p.y-seaField.y)+.071*(d-rollingBank(p+seaSun*5.4)),0.,1.);
    float density=1.-exp(-span*.21*depth);
    sum+=trans*density*mix(seaShade,seaLight,glow+silver);
    trans*=1.-density;
  }
  return mix(base,base*trans+sum,seaField.x);
}
`
