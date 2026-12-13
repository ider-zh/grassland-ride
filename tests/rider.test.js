import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {rein,ridingArm} from '../src/tack.js';
import {behavior} from '../src/behavior.js';

test('reins stay in hand when stopping, saluting, patting and galloping',()=>{
  const group=new T.Group(),material=new T.MeshBasicMaterial(),V=T.Vector3;
  const arms=[1,-1].map(a=>ridingArm(a,()=>{},()=>{},new T.Group(),new T.Group(),rein(group,material,a),()=>{}));
  let transfers=0;
  for(let i=0;i<=540;i++){
    const t=i/60,run=T.MathUtils.smoothstep(t,6.6,7.7);
    const mood=behavior(t,run,0,3.1,5.2,10.5*run,t<3?t:0,false);
    for(let j=0;j<2;j++){
      const a=j?-1:1;
      const shoulder=new V(.174*a,2.428-.1*run,-.038-.24*run);
      const bit=new V(.13*a,2.15-1.91*mood.lower,-1.56);
      arms[j].update(shoulder,bit,run,0,1/60,mood.salute,mood.ease,arms[0].grip,
        mood.pat,new V(-.26,2.11,-.78),mood.lower,t);
      const {wrist,elbow,grip,anchor,opening}=arms[j].inspect();
      const joint=new V(...elbow);
      assert.ok(Math.abs(joint.distanceTo(shoulder)-.293)<1e-6);
      assert.ok(Math.abs(joint.distanceTo(new V(...wrist))-.262)<1e-6);
      if(opening===1){
        transfers++;
        assert.equal(a,-1);
        assert.ok(new V(...anchor).distanceTo(arms[0].grip)<1e-7);
      }
      if(!mood.salute&&!mood.pat)assert.deepEqual(anchor,grip);
      const vertices=group.children[j].geometry.attributes.position;
      assert.ok(vertices.array.every(Number.isFinite));
      for(const [start,point] of [[0,new V(...anchor)],[vertices.count-8,bit]]){
        const center=new V();
        for(let k=0;k<8;k++)center.add(new V().fromBufferAttribute(vertices,start+k));
        assert.ok(center.divideScalar(8).distanceTo(point)<1e-5);
      }
    }
  }
  assert.ok(transfers>60);
});
