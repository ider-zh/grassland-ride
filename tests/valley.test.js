import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {landmarks,branchLane,routeX,passable,terrain} from '../src/route.js';
import {createCamp,nearCamp,campfire} from '../src/camp.js';
import {hoofTrail} from '../src/habitat.js';
import {createLand} from '../src/land.js';
import {createLife} from '../src/life.js';
import {listenerPose} from '../src/sound.js';

test('generated scenery keeps all nine paths open and within the tile budget',()=>{
  const scene=new T.Scene(),land=createLand(scene),camp=createCamp(scene);
  for(const site of landmarks){
    for(let s=site.s-145;s<=site.s+145;s+=.25){
      const x=routeX(s)+branchLane(s);
      if(s===site.s-145||(s-site.s)%36===0){
        land(s,0,.8,x);camp(s,0);
        assert.equal(scene.children.filter(c=>c.name==='meadow-tile').length,10);
      }
      assert.ok(passable(x,s),site.name+' @ '+s);
    }
    const building=scene.getObjectByName(site.id);
    assert.ok(building.visible&&building.children.length);
  }
});

test('calling the dog changes its path, stoking brightens the fire and both can be restored',()=>{
  const scene=new T.Scene(),camp=createCamp(scene),life=createLife(scene);
  const s=8400,x=routeX(s);
  assert.ok(nearCamp(x,s)&&!nearCamp(x,s-50));
  assert.equal(passable(campfire.x,campfire.s),false);
  const light=scene.children.find(o=>o.isPointLight);
  camp(s,0);
  const before=light.intensity;
  camp.stoke(0);camp(s,0);
  assert.ok(light.intensity>before*1.5);
  const stoked=camp.snapshot();
  camp.restore();camp(s,0);
  assert.equal(light.intensity,before);
  camp.restore(stoked);camp(s,22);
  const cooled=light.intensity;
  camp.restore();camp(s,22);
  assert.equal(light.intensity,cooled);

  function distance(){
    const dog=life.sources().dog;
    return Math.hypot(x-dog.x,s+dog.z);
  }
  life(0,s,x,12);
  const far=distance();
  life.callDog(0);
  for(let i=1;i<=60;i++)life(i/60,s,x,12);
  const checkpoint=life.snapshot();
  function approach(){
    for(let i=61;i<=180;i++)life(i/60,s,x,12);
    return life.sources().dog;
  }
  const first=approach();
  assert.ok(far>5&&distance()<2.5);
  life.restore(checkpoint);
  assert.deepEqual(approach(),first);
  life.restore();assert.equal(life.calledAt(),-100);
});

test('bird and herd responses depend on speed and replay deterministically',()=>{
  const life=createLife(new T.Scene());
  function run(speed){
    life.restore();
    for(let i=0;i<=30;i++)life(i/60,192,routeX(192),11,1,speed);
    const bird=life.sources().bird;
    for(let i=31;i<=90;i++)life(i/60,16,routeX(16),11,1,speed);
    const flock=life.snapshot().herds.groups[0].members;
    return {bird,alarm:Math.max(...flock.map(a=>a.alarm))};
  }
  const quiet=run(0),fast=run(10.5);
  assert.ok(fast.bird.y>quiet.bird.y&&fast.alarm>quiet.alarm);
  assert.deepEqual(run(10.5),fast);
});

test('the listener follows a parented camera in absolute world coordinates',()=>{
  const rig=new T.Group(),eye=new T.PerspectiveCamera();rig.add(eye);
  rig.position.set(12,7,3);rig.rotation.y=Math.PI/2;
  eye.position.set(0,2,1);
  const pose=listenerPose(eye,300);
  assert.ok(pose.position.distanceTo(new T.Vector3(13,9,-297))<1e-6);
  assert.ok(pose.forward.distanceTo(new T.Vector3(-1,0,0))<1e-6);
  assert.equal(pose.forward.dot(pose.up),0);
});

test('the upper meadow and wooded side trails have resident animals',()=>{
  const scene=new T.Scene(),life=createLife(scene);
  for(const site of landmarks){
    life.restore();life(0,site.s,site.x,10);
    const kind={mill:'sheep',cabin:'deer',tower:'deer',view:'bird'}[site.id];
    if(kind)assert.ok(life.sources()[kind],site.name);
    if(site.id==='hive')assert.ok(scene.children.some(o=>o.visible));
    for(const batch of scene.children)assert.ok(batch.count<=batch.instanceMatrix.count);
  }
});

test('trampled grass springs back, resets on seek and clears for replay',()=>{
  const trail=hoofTrail(),map=trail.texture.image.data;
  trail.stamp(0,0,90);
  assert.equal(map[0],255);
  for(let i=1;i<=65;i++)trail.stamp(2,0,90+i/12);
  assert.equal(map[0],0);
  trail.stamp(0,0,0);
  assert.equal(map[0],255);
  assert.equal(map[32],0);
  trail.reset();
  assert.ok(map.every(n=>n===0));
});

test('the bell overlook retains actual ground behind the rider and only releases its fine tiles',()=>{
  const scene=new T.Scene(),land=createLand(scene),camp=createCamp(scene);
  const site=landmarks.find(l=>l.id==='chimes');
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  let near;
  for(const s of [6080,6230,7300,6080]){
    land(s,4,1,s===6080?site.x:routeX(s));camp(s,4);scene.updateMatrixWorld();
    if(s===6230)assert.ok(scene.getObjectByName('chimes').visible);
    const tiles=scene.getObjectByName('summit-basin').children;
    assert.ok(tiles.length<=684);
    ray.ray.origin.set(site.x,150,s-site.s);
    const hit=ray.intersectObjects(tiles,false)[0];
    assert.ok(hit&&Math.abs(hit.point.y-terrain(site.x,site.s))<(s===7300?5:.1));
    if(s===7300)assert.ok(!tiles.includes(near));
    if(s===6080)near=hit.object;
  }
});

test('rendered terrain and hoof contact elevation agree along both sides of the climb',()=>{
  const scene=new T.Scene(),land=createLand(scene);
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  let maximum=0,count=0;
  for(const line of [()=>0,branchLane])for(let at=5724;at<6360;at+=18){
    if(line===branchLane&&![at,at+9,at+18].some(branchLane))continue;
    const x0=routeX(at+9)+line(at+9);
    land(at+9,0,1,x0);scene.updateMatrixWorld();
    const tiles=scene.getObjectByName('summit-basin').children.filter(mesh=>{
      const g=mesh.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      const {min,max}=g.boundingBox;
      return min.x<=x0+24&&max.x>=x0-24&&max.z>=-at-18&&min.z<=-at;
    });
    for(let s=at+.25;s<at+18;s+=.5)for(const dx of [-.35,0,.35]){
      const x=routeX(s)+line(s)+dx;
      ray.ray.origin.set(x,100,at+9-s);
      const hit=ray.intersectObjects(tiles,false)[0];
      assert.ok(hit,'road mesh gap at '+s);
      maximum=Math.max(maximum,Math.abs(hit.point.y-terrain(x,s)));
      count++;
    }
  }
  console.log('Ridge surface samples',count,'maximum error in metres',maximum);
  assert.ok(maximum<.02);
});
