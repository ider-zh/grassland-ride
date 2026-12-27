import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createAtmosphere} from '../src/sky.js';
import {createTrailAir} from '../src/weather.js';
import {rangeShadow,shadowTiers} from '../src/range-shadow.js';

test('sky preserves bound linear colors across storms, night and replay',()=>{
  const update=createAtmosphere();
  const day=update(11,2,0,'sun');
  const colors=day.zenith.toArray();
  const storm=update(11,2,0,'rain');
  assert.equal(storm.zenith,day.zenith);
  assert.ok(storm.sunPower<day.sunPower&&storm.fogDensity>day.fogDensity);
  const night=update(0,2,0,'night');
  assert.equal(night.night,1);
  assert.ok(night.hemiPower<day.hemiPower);
  for(let hour=0;hour<=24;hour+=.25){
    const sky=update(hour,1,4500);
    assert.ok(Math.abs(sky.sunDir.length()-1)<1e-6);
    assert.ok(sky.sunDir.y>0);
    assert.ok(sky.haze>=0&&sky.haze<=1);
  }
  assert.deepEqual(update(11,2,0,'sun').zenith.toArray(),colors);
});

test('all active shadow maps contain their overlapping camera slices',()=>{
  const camera=new T.PerspectiveCamera(48,16/9,.08,790);
  const scene=new T.Scene(),sun=new T.DirectionalLight();
  sun.castShadow=true;scene.add(sun,sun.target);
  const fit=rangeShadow(scene,camera);
  const direction=new T.Vector3(.7,.22,-.8).normalize();
  for(const quality of [0,2,1,2]){
    const {ends,sizes}=shadowTiers[quality];
    for(const [aspect,fov] of [[16/9,48],[9/16,64],[2.4,32]]){
      camera.aspect=aspect;camera.fov=fov;camera.updateProjectionMatrix();
      camera.position.set(42,4,5);camera.lookAt(41,1,-7);
      sun.target.position.set(42,1,0);sun.position.copy(sun.target.position).addScaledVector(direction,29);
      fit(6210,quality);scene.updateMatrixWorld();
      const lights=scene.children.filter(light=>light instanceof T.DirectionalLight&&light.visible);
      assert.equal(lights.length,ends.length);
      assert.equal(lights.reduce((sum,l)=>sum+l.intensity,0),1);
      lights.forEach((light,i)=>{
        assert.equal(light.shadow.mapSize.x,sizes[i]);
        assert.equal(light.castShadow,true);
        light.shadow.updateMatrices(light);
        for(const d of [i?ends[i-1]*.9:camera.near,ends[i]]){
          for(const x of [-1,1])for(const y of [-1,1]){
            const m=camera.projectionMatrix.elements;
            const point=new T.Vector3(x*d/m[0],y*d/m[5],-d)
              .applyMatrix4(camera.matrixWorld).applyMatrix4(light.shadow.matrix);
            for(const channel of point.toArray())assert.ok(channel>=0&&channel<=1);
          }
        }
      });
    }
  }
  fit.dispose();assert.equal(scene.children.length,2);
});

test('reset clears the particle queue and replays identical seeded leaf and spray geometry',()=>{
  const scene=new T.Scene(),air=createTrailAir(scene),geometry=scene.children[0].geometry;
  const feet=Array.from({length:4},()=>({sole:new T.Vector3(0,0,-210),stance:true}));
  function sequence(){
    for(let i=0;i<64;i++){
      for(const f of feet)f.stance=i%18<9;
      air(1/60,i/60,210,5,feet);
    }
    assert.ok(geometry.drawRange.count>0);
    return geometry.attributes.position.array.slice(0,geometry.drawRange.count*3);
  }
  const first=sequence();air.reset();
  assert.equal(geometry.drawRange.count,0);
  assert.deepEqual(sequence(),first);
});

test('spring petals, autumn leaves and kicked-up frost share a bounded, repeatable particle pool',()=>{
  const scene=new T.Scene(),air=createTrailAir(scene),geometry=scene.children[0].geometry
  const feet=Array.from({length:4},()=>({sole:new T.Vector3(0,2,-86),stance:true}))
  function run(tones){
    air.reset()
    for(let i=0;i<240;i++)air(1/60,i/60,86,0,feet,0,tones,.7)
    assert.ok(geometry.drawRange.count<=180*6)
    return [...geometry.attributes.color.array.slice(0,geometry.drawRange.count*3)]
  }
  const blossoms=run([1,0,0,0]),leaves=run([0,0,1,0])
  assert.ok(blossoms.length>0&&leaves.length>0)
  assert.ok(blossoms.some((v,i)=>v!==leaves[i]))
  assert.deepEqual(blossoms,run([1,0,0,0]))
  assert.equal(scene.children.length,1)
})
