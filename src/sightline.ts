import * as T from 'three';
import {shadowTiers} from './range-shadow.js';

// Each terrain tile batches its trees, fences and boulders. Fade just the
// narrow cone between the eye and saddle. The depth-only shadow material
// still draws the full tree, so the light does not jump as branches pass.
function openView(material:T.Material,subject:T.Vector3){
  const previous=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.uniforms.saddle={value:subject};
    shader.fragmentShader='uniform vec3 saddle;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
    vec3 towards=(viewMatrix*vec4(saddle,1.)).xyz;
    float f=dot(-vViewPosition,towards)/max(.001,dot(towards,towards));
    if(f>0.&&f<1.&&towards.z<-.8){
      float offAxis=length(vViewPosition+f*towards);
      float radius=mix(1.08,2.11,f);
      float keep=smoothstep(.86,1.21,offAxis/radius);
      keep=max(keep,smoothstep(.92,1.,f));
      // Keep the ground contact visible below the legs, including the
      // stepping stones. View-space Y alone would change with camera tilt.
      float height=1.58-dot(vViewPosition+towards,viewMatrix[1].xyz);
      keep=max(keep,1.-smoothstep(.43,.86,height));
      float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      if(keep<=threshold)discard;
    }`);
  };
  material.needsUpdate=true;
}

export function sightline(scene:T.Scene){
  const focus=new T.Vector3(),point=new T.Vector3(),patched=new WeakSet<T.Material>();
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),bounds=new T.Box3();
  const scanned=new WeakSet<T.Object3D>();
  function mask(mesh:T.Mesh){
    mesh.userData.roadside=true;
    for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
      if(patched.has(material))continue;
      openView(material,focus);
      patched.add(material);
    }
  }
  return (camera:T.Camera,subject:T.Vector3,quality:number)=>{
    focus.copy(subject);focus.y+=1.58;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const fogLimit=scene.fog instanceof T.FogExp2?2.25/scene.fog.density:Infinity;
    const ends=shadowTiers[quality].ends;
    const shadowLimit=ends[ends.length-1]+34;
    for(const chunk of scene.children){
      if(chunk.userData.roadside||chunk.name==='chapter-marker'||chunk.name==='boreal-grove'){
        if(!scanned.has(chunk)){
          // Include the nested chimes, but leave fire, smoke and lights alone.
          chunk.traverse(child=>{
            if(child instanceof T.Mesh&&child.material instanceof T.MeshStandardMaterial)mask(child);
          });
          scanned.add(chunk);
        }
        continue;
      }
      if(chunk.name!=='meadow-tile')continue;
      for(const mesh of chunk.children){
        if(!(mesh instanceof T.Mesh))continue;
        // Sphere culling overestimates these broad, shallow strips of land.
        // Local bounds are static even though the origin follows the horse.
        if(mesh instanceof T.InstancedMesh){
          mesh.receiveShadow=quality>0;
          if(!mesh.visible)continue;
          if(!mesh.boundingBox){
            // Draw counts shrink in the distance, then grow again. Bound all
            // planted instances, including the dormant ones in the next tile.
            const positions=mesh.instanceMatrix.array;
            const box=new T.Box3();
            for(let k=12;k<mesh.instanceMatrix.count*16;k+=16){
              box.expandByPoint(point.fromArray(positions,k));
            }
            mesh.boundingBox=box.expandByScalar(2);
            mesh.boundingSphere=box.getBoundingSphere(new T.Sphere());
          }
        }else if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
        const box=mesh instanceof T.InstancedMesh?mesh.boundingBox:mesh.geometry.boundingBox;
        if(!box)continue;
        bounds.copy(box).translate(chunk.position);
        if(mesh instanceof T.InstancedMesh||(mesh.receiveShadow&&!mesh.userData.roadside)){
          mesh.visible=frustum.intersectsBox(bounds);
        }else if(mesh.castShadow||mesh.userData.roadside){
          mask(mesh);
          mesh.receiveShadow=true;
          mesh.castShadow=bounds.distanceToPoint(camera.position)<shadowLimit;
          mesh.visible=mesh.castShadow||(frustum.intersectsBox(bounds)&&bounds.distanceToPoint(camera.position)<fogLimit);
        }
      }
    }
  };
}
