import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixedClock,FrameBudget} from '../src/runtime.ts'

test('the same input produces the same 60Hz clock at 24, 30, 60 and 144 Hz',()=>{
  for(const rate of [24,30,60,144]){
    let count=0
    const clock=fixedClock(dt=>{assert.equal(dt,1/60);count++})
    for(let i=0;i<rate*60;i++)clock.advance(1/rate)
    assert.equal(count,3600)
    assert.equal(clock.advance(0),0)
    clock.advance(.01);clock.reset();assert.equal(clock.advance(.01),0)
  }
})
test('auto quality is bounded and recovers after sustained improvements',()=>{
  const budget=new FrameBudget()
  for(let i=0;i<360;i++)budget.sample(.10)
  assert.equal(budget.quality,0)
  assert.equal(budget.scale,.55)
  for(let i=0;i<800;i++)budget.sample(1/60)
  assert.equal(budget.quality,1)
  assert.equal(budget.scale,1)
})
test('a single scene cut is ignored, sustained stalls reduce load within two frames',()=>{
  const budget=new FrameBudget()
  assert.equal(budget.sample(2),false)
  budget.sample(1/60)
  assert.equal(budget.quality,1)
  assert.equal(budget.sample(.4),false)
  assert.equal(budget.sample(.4),true)
  assert.equal(budget.quality,0)
  assert.equal(budget.scale,.55)
  assert.equal(budget.sample(.4),false)
  for(let i=0;i<800;i++)budget.sample(1/60)
  assert.equal(budget.quality,1)
  assert.equal(budget.density,.89)
})
