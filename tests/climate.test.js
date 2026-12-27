import assert from 'node:assert/strict';
import {test} from 'node:test';
import {conditions} from '../src/climate.js';
import {finish} from '../src/route.js';

test('weather changes continuously along the trail and can be overridden',()=>{
  let previous=conditions(0);
  for(let s=1;s<=finish;s++){
    const state=conditions(s);
    for(const field in state){
      assert.ok(state[field]>=0&&state[field]<=1);
      assert.ok(Math.abs(state[field]-previous[field])<.01);
    }
    previous=state;
  }
  assert.equal(conditions(2390).rain,1);
  assert.equal(conditions(2390,'sun').rain,0);
  assert.equal(conditions(3110).rainbow,1);
  assert.equal(conditions(4600).mist,1);
  assert.equal(conditions(5700).snow,1);
  assert.equal(conditions(8150,'clear').rainbow,1);
});

test('a front passes a stationary rider, clears to a rainbow, and respects explicit skies',()=>{
  const sky=(time,season='spring')=>conditions(8,'dynamic',time,season)
  assert.equal(sky(0).rain,0)
  assert.ok(sky(48).cloud>sky(10).cloud)
  assert.ok(sky(73).rain>.6&&sky(73).snow===0)
  assert.ok(sky(73,'winter').snow>.6&&sky(73,'winter').rain===0)
  assert.ok(sky(104).rainbow>.6&&sky(104).rain<.05)
  assert.deepEqual(conditions(8,'sun',73,'winter'),conditions(8,'sun'))
  assert.deepEqual(conditions(8,'rain',12,'winter'),conditions(8,'rain'))
  assert.deepEqual(conditions(8,'auto',73,'spring'),conditions(8))
  let before=sky(0)
  for(let frame=1;frame<=500*12;frame++){
    const a=sky(frame/12,'cycle')
    for(const key in a){
      assert.ok(a[key]>=0&&a[key]<=1)
      assert.ok(Math.abs(before[key]-a[key])<.018,'no pop in '+key+' at '+frame/12)
    }
    before=a
  }
})
