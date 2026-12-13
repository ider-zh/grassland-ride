import * as T from 'three';
import {postVertex} from './exposure.js';

// Gather highlights at quarter resolution. The two separable passes use
// hardware bilinear filtering, adding no full-size frame buffers.
export function softLight(renderer:T.WebGLRenderer,source:T.WebGLRenderTarget){
  const a=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:source.texture.type});
  const b=a.clone();
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const uniforms={inputColor:{value:source.texture},axis:{value:new T.Vector2()},extract:{value:true}};
  const mat=new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,
    vertexShader:postVertex,
    fragmentShader:`varying vec2 st;
uniform sampler2D inputColor;
uniform vec2 axis;
uniform bool extract;
vec3 sampleLight(vec2 at){
  vec3 rgb=texture2D(inputColor,at).rgb;
  if(!extract)return rgb;
  float y=dot(rgb,vec3(.2126,.7152,.0722));
  return rgb*smoothstep(.50,.94,y);
}
void main(){
  vec3 c=sampleLight(st)*.227;
  c+=(sampleLight(st+axis*1.385)+sampleLight(st-axis*1.385))*.3162;
  c+=(sampleLight(st+axis*3.231)+sampleLight(st-axis*3.231))*.0703;
  gl_FragColor=vec4(c,1.);
}`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat);scene.add(quad);
  return {texture:b.texture,dispose(){a.dispose();b.dispose();mat.dispose();quad.geometry.dispose();},draw(){
    const w=Math.max(1,Math.round(source.width/4)),h=Math.max(1,Math.round(source.height/4));
    a.setSize(w,h);b.setSize(w,h);
    uniforms.inputColor.value=source.texture;
    uniforms.extract.value=true;
    uniforms.axis.value.set(1/w,0);
    renderer.setRenderTarget(a);renderer.render(scene,camera);
    uniforms.inputColor.value=a.texture;
    uniforms.extract.value=false;
    uniforms.axis.value.set(0,1/h);
    renderer.setRenderTarget(b);renderer.render(scene,camera);
    renderer.setRenderTarget(null);
  }};
}
