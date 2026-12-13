import * as T from 'three';

// RGBA16F is filterable in WebGL2. Rendering to it still needs a color
// buffer extension. Keep the linear passes usable on restricted devices.
export function colorType(renderer:T.WebGLRenderer){
  return renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
    ?T.HalfFloatType:T.UnsignedByteType;
}

export function sampleLimit(renderer:T.WebGLRenderer,type:T.TextureDataType){
  const gl=renderer.getContext();
  if(!('getInternalformatParameter' in gl))return 0;
  const samples:unknown=gl.getInternalformatParameter(gl.RENDERBUFFER,type===T.HalfFloatType?gl.RGBA16F:gl.RGBA8,gl.SAMPLES);
  return samples instanceof Int32Array?Math.max(0,...samples):0;
}

export const postVertex='varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}';

// Average log luminance in a 64² mip pyramid. Only the final texel is
// consumed by the exposure pass. No per-frame CPU readback or GPU stall.
export function createExposure(renderer:T.WebGLRenderer,source:T.WebGLRenderTarget){
  const type=source.texture.type;
  const meter=new T.WebGLRenderTarget(64,64,{type,depthBuffer:false,
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  let history=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false}),next=history.clone();
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const options={depthWrite:false,depthTest:false,toneMapped:false,vertexShader:postVertex};
  const measure=new T.ShaderMaterial({...options,uniforms:{radiance:{value:source.texture}},
    fragmentShader:`varying vec2 st;
uniform sampler2D radiance;
void main(){
  float luminance=dot(texture2D(radiance,st).rgb,vec3(.2126,.7152,.0722));
  float logY=clamp(log2(max(luminance,.001)),-10.,6.);
  gl_FragColor=vec4((logY+10.)/16.,0.,0.,1.);
}`});
  const uniforms={meter:{value:meter.texture},history:{value:history.texture},elapsed:{value:-1}};
  const adapt=new T.ShaderMaterial({...options,uniforms,
    fragmentShader:`uniform sampler2D meter,history;
uniform float elapsed;
void main(){
  float meanLogY=textureLod(meter,vec2(.5),6.).r*16.-10.;
  // Limit the adaptation range to preserve the contrast between day and night.
  float desired=clamp(exp2(.44*(-2.44-meanLogY)),.78,1.54);
  if(elapsed>=0.){
    float previous=2.*texture2D(history,vec2(.5)).r;
    float rate=desired>previous?1.65:3.8;
    desired=mix(previous,desired,1.-exp(-elapsed*rate));
  }
  gl_FragColor=vec4(.5*desired,0.,0.,1.);
}`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),measure);
  return {
    get texture(){return history.texture;},
    dispose(){
      meter.dispose();history.dispose();next.dispose();
      measure.dispose();adapt.dispose();quad.geometry.dispose();
    },
    draw(dt:number){
      quad.material=measure;renderer.setRenderTarget(meter);renderer.render(quad,camera);
      uniforms.history.value=history.texture;
      uniforms.elapsed.value=dt;
      quad.material=adapt;renderer.setRenderTarget(next);renderer.render(quad,camera);
      [history,next]=[next,history];
      renderer.setRenderTarget(null);
    }
  };
}
