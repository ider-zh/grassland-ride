import * as T from 'three';
import type {BirdSource} from './audio/listener.js';
import {colorType} from './exposure.js';
import {pools,isWet} from './route.js';

// Mirror Lake is also visible from the far side of the valley. Decide
// from its actual rectangle, independent of the old road streaming radius.
// Small fords still use the local ground window that surrounds them.
export function poolWindows(scene:T.Scene,material:T.Material){
  const waters=pools.map(([x,s,w,h])=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material)
    mesh.userData.lake=true;mesh.rotation.x=-Math.PI/2;mesh.position.x=x;scene.add(mesh)
    const box=new T.Box3(new T.Vector3(x-w*.5,-.2,0),new T.Vector3(x+w*.5,.2,0))
    return {mesh,s,h,box}
  })
  const frustum=new T.Frustum(),vp=new T.Matrix4()
  return (camera:T.PerspectiveCamera,north:number)=>{
    let visible=false
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    for(const {mesh,s,h,box} of waters){
      const z=north-s
      mesh.position.z=z
      box.min.z=z-h*.5;box.max.z=z+h*.5
      mesh.visible=s===6820?north>=4608&&frustum.intersectsBox(box):Math.abs(z)<h*.5+106
      visible ||= mesh.visible
    }
    return visible
  }
}

// Reflect the range and the moving subject, leaving underwater terrain out of the pass.
export function createWater(scene:T.Scene,renderer:T.WebGLRenderer,horse:T.Object3D){
  const reflection=new T.WebGLRenderTarget(640,360,{type:colorType(renderer)});
  const mirror=new T.PerspectiveCamera(),vp=new T.Matrix4(),forward=new T.Vector3();
  horse.traverse(o=>o.layers.enable(1));
  // Store impacts in valley coordinates so a wave stays at the print
  // while the world origin follows the horse. Sample every simulation step.
  const rings=Array.from({length:10},()=>new T.Vector4(0,0,-10,0));
  let index=0,previous=-1;
  const uniforms={rings:{value:rings},mapSky:{value:reflection.texture},vp:{value:vp},time:{value:0},offset:{value:0}};
  const mat=new T.ShaderMaterial({transparent:true,uniforms,side:T.DoubleSide,
    vertexShader:`varying vec3 pos;
    void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader:`uniform sampler2D mapSky;
    uniform mat4 vp;
    uniform vec4 rings[10];
    uniform float time,offset;
    varying vec3 pos;
    void main(){
      vec2 p=vec2(pos.x,offset-pos.z);
      vec3 eye=normalize(cameraPosition-pos);
      float d=distance(cameraPosition,pos);
      float waves=sin(p.y*9.+p.x*2.+time*2.+sin(p.x*4.))
                 +sin(p.y*17.-time*3.+sin(p.x*3.+time)*1.7)
                 +.6*sin(p.y*32.+p.x*5.+time*4.);
      float ripple=0.;
      if(d<26.){
        for(int i=0;i<10;i++){
          vec4 ring=rings[i];
          float age=time-ring.z;
          if(age>=0.&&age<1.36){
            float r=distance(p,ring.xy);
            float separation=r-.048-age*1.08;
            float envelope=exp(-54.*separation*separation)*(1.-smoothstep(.24,1.36,age));
            ripple+=ring.w*envelope*cos(47.*separation);
          }
        }
      }
      waves+=1.9*ripple;
      vec4 uv=vp*vec4(pos,1.);
      vec2 at=uv.xy/uv.w*.5+.5;
      at+=vec2(.002,.009)*waves/(1.+d*.033);
      vec3 sky=texture2D(mapSky,at).rgb;
      float fresnel=pow(1.-abs(eye.y),3.);
      vec3 lake=mix(vec3(.023,.22,.22),sky*vec3(.82,.92,1.),.18+.68*fresnel);
      lake+=vec3(.28,.41,.43)*max(0.,ripple);
      lake+=vec3(.7,.62,.43)*smoothstep(2.15,2.57,waves)*.22;
      gl_FragColor=vec4(lake,(p.y<250.||p.y>460.&&p.y<6300.||p.y>7340.)?.47+.28*fresnel:.94);
      #include <colorspace_fragment>
    }`});
  const visible=poolWindows(scene,mat);
  function contact(t:number,speed:number,feet:readonly {sole:T.Vector3,impact?:boolean}[],_s:number,birds?:readonly BirdSource[]){
    if(previous>t)for(const ring of rings)ring.z=-10;
    previous=t;
    if(birds)for(const {dip} of birds)if(dip)rings[index++%rings.length].set(dip.x,dip.s,t,.38);
    for(const foot of feet){
      const v=foot.sole;
      if(foot.impact&&isWet(v.y,-v.z,v.x)){
        rings[index++%rings.length].set(v.x,-v.z,t,Math.min(.95,.34+speed*.105));
      }
    }
  }
  function draw(camera:T.PerspectiveCamera,s:number,t:number){
    if(!visible(camera,s))return;
    uniforms.time.value=t;uniforms.offset.value=s;
    mirror.copy(camera,false);mirror.layers.set(1);
    mirror.position.y*=-1;
    camera.getWorldDirection(forward);forward.y*=-1;
    mirror.lookAt(forward.add(mirror.position));mirror.updateMatrixWorld();
    vp.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    // The mirror has its own frustum. Sampling the previous main-camera
    // cascades here would leave stale shadows on the first frame of a seek.
    const shadows=renderer.shadowMap.enabled,output=renderer.getRenderTarget();
    renderer.shadowMap.enabled=false;
    try{
      renderer.setRenderTarget(reflection);renderer.render(scene,mirror);
    }finally{
      renderer.setRenderTarget(output);renderer.shadowMap.enabled=shadows;
    }
  }
  return {contact,draw,dispose(){reflection.dispose();},reset(){
    index=0;previous=-1;
    for(const ring of rings)ring.set(0,0,-10,0);
  }};
}
