import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {behavior,grazingTime} from '../src/behavior.js';
import {createLife} from '../src/life.js';
import {routeX} from '../src/route.js';

test('feeding reaches the ground and can be interrupted throughout the cycle',()=>{
  const mood=(rest,wet)=>behavior(2,0,0,-10,-10,0,rest,wet);
  assert.equal(mood(3,true).drinking,true);
  assert.equal(mood(3,false).drinking,false);
  assert.equal(mood(3,false).lower,1);
  for(let start=0;start<=10.8;start+=.025){
    let rest=start;
    for(let j=0;j<60;j++){
      const next=grazingTime(rest,1/60,false),rise=mood(rest,false).lower-mood(next,false).lower;
      assert.ok(rise>=0&&rise<.05);
      rest=next;
    }
    assert.equal(mood(rest,false).lower,0);
  }
});

test('wildlife stays within fixed instance budgets through chapter changes and rewinds',()=>{
  const scene=new T.Scene(),update=createLife(scene);
  const batches=[...scene.children];
  for(const [i,s] of [0,72,192,210,889,957,1965,2480,2899,3980,4170,5532,6820,7470,8390,16].entries()){
    for(const quality of [.4,1]){
      update(i===15?0:i,s,routeX(s),11,quality);
      assert.equal(scene.children.length,batches.length);
      for(const batch of batches){
        assert.ok(batch.count<=batch.instanceMatrix.count);
        assert.ok(batch.instanceMatrix.array.subarray(0,batch.count*16).every(Number.isFinite));
      }
    }
  }
  update(1,1110,routeX(1110),9,1);
  assert.ok(batches.some(m=>m.visible));
  update(2,1110,routeX(1110),22,1);
  assert.ok(batches.every(m=>!m.visible));
});

test('butterflies leave the flower meadow in winter and reappear in warm weather',()=>{
  const scene=new T.Scene(),life=createLife(scene)
  const count=winter=>{
    life(1,1024,routeX(1024),11,1,0,winter)
    return scene.children.reduce((sum,batch)=>sum+batch.count,0)
  }
  const warm=count(0),cool=count(.5),frost=count(1)
  assert.ok(warm>cool&&cool>frost)
  assert.equal(count(0),warm)
})
