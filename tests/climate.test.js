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
