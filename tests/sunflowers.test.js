import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createLand} from '../src/land.js';
import {routeX,branchLane,nearbyLandmark,terrain} from '../src/route.js';

function flowers(){
  const scene=new T.Scene(),land=createLand(scene),m=new T.Matrix4(),p=new T.Vector3();
  return (s,x=routeX(s),density=.89,season='native')=>{
    land(s,7,density,x,0,.3,10,season);
    scene.updateMatrixWorld();
    const roots=[];
    scene.traverseVisible(o=>{
      if(!o.userData.sunflower)return;
      assert.ok(o.isInstancedMesh&&o.count<=o.instanceMatrix.count);
      o.geometry.computeBoundingBox();
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);
        p.setFromMatrixPosition(m.premultiply(o.matrixWorld));
        roots.push({x:p.x,s:s-p.z,y:p.y,height:o.geometry.boundingBox.max.y*m.elements[5]});
      }
    });
    return roots;
  };
}

test('the golden chapter has tall, dense sunflowers on both shoulders and up the slope',()=>{
  const at=flowers();
  for(const s of [910,996,1530,1850]){
    const field=at(s);
    for(const side of [-1,1]){
      const verge=field.filter(f=>Math.abs(f.s-s)<9&&side*(f.x-routeX(f.s))<7&&side*(f.x-routeX(f.s))>0);
      assert.ok(verge.length>45,'empty shoulder at '+s+' on side '+side);
      assert.ok(verge.some(f=>f.height>2.6)&&verge.some(f=>f.height<2.2),'height variation at '+s);
      assert.ok(field.some(f=>side*(f.x-routeX(f.s))>34),'distant hillside at '+s);
    }
    for(const f of field){
      assert.ok(Math.abs(f.x-routeX(f.s))>=2.28);
      assert.ok(Math.abs(f.y-terrain(f.x,f.s))<.12);
    }
  }
});

test('flowers leave the chapter marker, hive clearing and branch trail open',()=>{
  const at=flowers();
  for(const s of [916,1255,1303,1390,1484]){
    const x=routeX(s)+branchLane(s),field=at(s,x);
    assert.ok(field.length>200);
    for(const f of field){
      const lane=f.x-routeX(f.s),spur=branchLane(f.s);
      if(spur)assert.ok(Math.abs(lane-spur)>=3.19);
      assert.ok(!nearbyLandmark(f.x,f.s));
      if(f.s>915&&f.s<924&&lane<0)assert.ok(lane<=-5.79);
    }
  }
});

test('a ride back, a quality change and a thaw restore the same plants',()=>{
  const at=flowers(),s=996,x=routeX(s);
  const field=()=>at(s,x).sort((a,b)=>a.s-b.s||a.x-b.x);
  const initial=field();
  const short=at(s,x,.34);
  const roots=new Set(initial.map(p=>p.x+','+p.s));
  assert.ok(short.length<initial.length&&short.length>800);
  assert.ok(short.every(p=>roots.has(p.x+','+p.s)));
  assert.equal(at(s,x,.89,'winter').length,0);
  assert.equal(at(360).length,0);
  assert.equal(at(2175).length,0);
  at(1082);
  assert.deepEqual(field(),initial);
});

test('riding one stride never replaces an entire stand of flowers at once',()=>{
  const scene=new T.Scene(),land=createLand(scene),x=routeX(996);
  const plants=()=>{
    const result=new Map();
    scene.traverseVisible(o=>{
      if(!o.userData.sunflower)return;
      const tr=o.instanceMatrix.array;
      for(let i=0;i<o.count;i++){
        const id=tr[i*16+12]+','+tr[i*16+14];
        assert.ok(!result.has(id),'duplicate bloom');
        result.set(id,o.geometry);
      }
    });
    return result;
  };
  let last=new Map();
  for(let i=0;i<=18;i++){
    land(996+i*.15,3+i/60,.89,x);
    const next=plants();
    let changes=0;
    for(const [id,shape] of last)if(next.has(id)&&next.get(id)!==shape)changes++;
    assert.ok(changes<90,'abrupt changes in '+changes+' plants at frame '+i);
    last=next;
  }
});
