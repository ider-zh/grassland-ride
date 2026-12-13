import * as T from 'three';
import {postVertex} from './exposure.js';

// Estimate view-space normals from the nearer depth difference on each axis.
// At a silhouette this selects the visible surface instead of the background.
export function createSSAO(renderer:T.WebGLRenderer,source:T.WebGLRenderTarget){
  const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false,format:T.RGFormat,
    type:source.texture.type,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const uniforms={depth:{value:source.depthTexture},lens:{value:new T.Vector4()},count:{value:12}};
  const material=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:postVertex,fragmentShader:`varying vec2 st;
uniform sampler2D depth;
uniform vec4 lens;
uniform int count;
vec3 positionAt(vec2 at){
  float z=texture2D(depth,at).r;
  float d=lens.x*lens.y/(lens.y-z*(lens.y-lens.x));
  return vec3((at*2.-1.)/lens.zw,-1.)*d;
}
vec3 tangentAt(vec3 p,vec2 stepUV){
  vec3 a=positionAt(st+stepUV)-p,b=p-positionAt(st-stepUV);
  return abs(a.z)<abs(b.z)?a:b;
}
void main(){
  vec3 p=positionAt(st);
  float d=-p.z;
  if(d>32.){gl_FragColor=vec4(0.,1.,0.,1.);return;}
  vec2 texel=1./vec2(textureSize(depth,0));
  vec3 n=cross(tangentAt(p,vec2(texel.x,0.)),tangentAt(p,vec2(0.,texel.y)));
  n*=inversesqrt(max(1.e-16,dot(n,n)));
  float angle=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec2 axis=vec2(cos(angle),sin(angle));
  float radius=min(.52,d*.095);
  vec2 footprint=.5*radius*lens.zw/d;
  float sum=0.;
  for(int i=0;i<14;i++){
    if(i>=count)break;
    float r=(float(i)+.75)/float(count);
    vec2 at=st+axis*footprint*r;
    axis=mat2(-.737369,.675490,-.675490,-.737369)*axis;
    vec3 v=positionAt(at)-p;
    float distanceSq=max(dot(v,v),.000001);
    float falloff=max(0.,1.-distanceSq/(radius*radius));
    float cosine=(dot(n,v)-.0025)*inversesqrt(distanceSq);
    sum+=max(0.,cosine-.08)*falloff;
  }
  float ao=min(.48,sum*(1.65/float(count)))*(1.-smoothstep(16.,32.,d));
  gl_FragColor=vec4(ao,sqrt(d/32.),0.,1.);
}`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  return {texture:target.texture,
    draw(eye:T.PerspectiveCamera,quality:number){
      // Limit the extra buffer for full-size exported photographs.
      const scale=Math.min(quality===2?.5:.375,1280/Math.max(source.width,source.height));
      target.setSize(Math.max(1,Math.round(source.width*scale)),Math.max(1,Math.round(source.height*scale)));
      const m=eye.projectionMatrix.elements;
      uniforms.lens.value.set(eye.near,eye.far,m[0],m[5]);
      uniforms.count.value=quality===2?14:8;
      renderer.setRenderTarget(target);renderer.render(quad,camera);renderer.setRenderTarget(null);
    },
    dispose(){target.dispose();material.dispose();quad.geometry.dispose();},
    inspect(){return {samples:uniforms.count.value,width:target.width,height:target.height};}
  };
}

// Joint bilateral upsampling. Reject neighbours on the opposite side of a
// depth edge, including grass blades in front of the horse and the sky.
export const aoShader=`
uniform sampler2D ambientMap;
uniform bool useAO;
float ambientVisibility(float d){
  if(!useAO||d>=32.)return 1.;
  vec2 resolution=vec2(textureSize(ambientMap,0));
  vec2 origin=floor(st*resolution-.5)+.5;
  float total=0.,obscured=0.;
  for(int i=0;i<4;i++){
    vec2 at=origin+vec2(float(i%2),float(i/2));
    vec2 ao=texture2D(ambientMap,at/resolution).rg;
    float delta=abs(32.*ao.y*ao.y-d);
    float weight=1.-smoothstep(.012+.008*d,.035+.026*d,delta);
    weight/=1.+dot(at-st*resolution,at-st*resolution);
    obscured+=weight*ao.x;
    total+=weight;
  }
  return 1.-obscured/max(.25,total);
}`;
