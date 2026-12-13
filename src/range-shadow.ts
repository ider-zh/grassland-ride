import * as T from 'three';

// View-space split distances in metres, with room for a long-lens portrait.
// Lower tiers keep the same first-person and chase camera coverage.
export const shadowTiers=[
  {ends:[16],sizes:[512]},
  {ends:[12,58],sizes:[1024,768]},
  {ends:[11,36,112],sizes:[1536,1024,1024]}
];

const overlap=.10;
const chunk=T.ShaderChunk.lights_fragment_begin;
const start=chunk.indexOf('#if ( NUM_DIR_LIGHTS > 0 )');
const end=chunk.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )',start);
// The renderer still draws normal Three.js depth passes, including skinned,
// instanced and moving casters. Use one BRDF evaluation for the sun. Blend
// only the two adjacent PCF visibility samples at a cascade transition.
const cascades=shadowTiers[2].ends.map((_,i)=>`
  #if NUM_DIR_LIGHT_SHADOWS > ${i}
    if(remainder>0.0){
      float blendToNext=smoothstep(${1-overlap}*cascadeEnds[${i}],cascadeEnds[${i}],vViewPosition.z);
      if(blendToNext<1.0){
        DirectionalLightShadow shadow=directionalLightShadows[${i}];
        float visibility=getShadow(directionalShadowMap[${i}],shadow.shadowMapSize,
          shadow.shadowIntensity,shadow.shadowBias,shadow.shadowRadius,vDirectionalShadowCoord[${i}]);
        occlusion+=(1.0-visibility)*remainder*(1.0-blendToNext);
      }
      remainder*=blendToNext;
    }
  #endif
`).join('');
const lighting=chunk.slice(0,start)+`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo(directionalLights[0],directLight);
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if(directLight.visible && receiveShadow){
      float remainder=1.0,occlusion=0.0;
      ${cascades}
      directLight.color*=1.0-occlusion;
    }
  #endif
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
#endif
`+chunk.slice(end);

// A sphere around each overlapping slice keeps its size independent of yaw.
// Snap in valley coordinates so a moving origin cannot make fixed trees swim.
export function fitCascade(camera:T.PerspectiveCamera,light:T.DirectionalLight,from:number,to:number,
  direction:T.Vector3,offset:number,resolution:number){
  const matrix=camera.projectionMatrix.elements;
  const diagonalSq=1/(matrix[0]*matrix[0])+1/(matrix[5]*matrix[5]);
  const center=Math.min(to,.5*(from+to)*(1+diagonalSq));
  const radius=Math.ceil(16*Math.sqrt((to-center)**2+diagonalSq*to*to))/16+.1;
  const texel=2*radius/resolution;
  const axis=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(direction,new T.Vector3(),light.up));
  const target=light.target.position.set(0,0,-center).applyMatrix4(camera.matrixWorld);
  target.z-=offset;
  target.applyQuaternion(axis.invert());
  target.x=Math.round(target.x/texel)*texel;
  target.y=Math.round(target.y/texel)*texel;
  target.applyQuaternion(axis.invert());
  target.z+=offset;
  const depth=2*radius+64;
  light.position.copy(target).addScaledVector(direction,radius+60);
  const shadow=light.shadow;
  if(shadow.mapSize.x!==resolution){
    shadow.map?.dispose();shadow.map=null;shadow.mapSize.setScalar(resolution);
  }
  Object.assign(shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:depth});
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias=texel*.72;
  shadow.bias=-texel*.28/depth;
}

export function rangeShadow(scene:T.Scene,camera:T.PerspectiveCamera){
  if(start<0||end<0)throw new Error('Incompatible Three.js directional lighting shader');
  const sun=scene.children.find((o):o is T.DirectionalLight=>o instanceof T.DirectionalLight&&o.castShadow);
  if(!sun)throw new Error('Shadow cascades require the sky sun');
  const lights=[sun,new T.DirectionalLight(0xffffff,0),new T.DirectionalLight(0xffffff,0)];
  for(const light of lights.slice(1)){
    light.castShadow=true;
    light.visible=false;
    scene.add(light,light.target);
  }
  const patched=new WeakSet<T.Material>();
  const splits={value:new T.Vector3()},direction=new T.Vector3();
  function patch(material:T.Material){
    if(patched.has(material))return;
    patched.add(material);
    const before=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-snowline-csm';
    material.onBeforeCompile=function(shader,renderer){
      before.call(this,shader,renderer);
      shader.uniforms.cascadeEnds=splits;
      shader.fragmentShader='uniform vec3 cascadeEnds;\n'+shader.fragmentShader.replace('#include <lights_fragment_begin>',lighting);
    };
    material.needsUpdate=true;
  }
  const update=(s:number,quality:number)=>{
    const {ends,sizes}=shadowTiers[quality];
    camera.updateMatrixWorld();
    direction.subVectors(sun.position,sun.target.position).normalize();
    lights.forEach((light,i)=>{
      light.visible=i<ends.length;
      if(!light.visible){
        light.shadow.map?.dispose();light.shadow.map=null;
        return;
      }
      splits.value.setComponent(i,ends[i]);
      fitCascade(camera,light,i===0?camera.near:ends[i-1]*(1-overlap),ends[i],direction,s,sizes[i]);
    });
    // Material hooks may arrive after startup on streamed tiles or a new mount.
    scene.traverseVisible(object=>{
      if(!(object instanceof T.Mesh)||!object.receiveShadow)return;
      if(Array.isArray(object.material))object.material.forEach(patch);
      else patch(object.material);
    });
  };
  return Object.assign(update,{dispose(){
    for(const light of lights){
      light.dispose();
      if(light!==sun)scene.remove(light,light.target);
    }
  }});
}
