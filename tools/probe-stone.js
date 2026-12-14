// Replay the approach from docs/ridge/stone-before.json against the current
// navigation. Sample the same rock directly from its mesh, without a renderer.
import * as T from 'three';
import {createLand} from '../src/land.js';
import {startAt,gradient,travel} from '../src/navigation.js';
import {terrain,routeX} from '../src/route.js';

const x=4.252055406570435,s=1013.046524922053;
const scene=new T.Scene(),land=createLand(scene);
land(s,0,1,x);scene.updateMatrixWorld();
const meshes=[];
scene.traverse(node=>{
  if(node.isMesh&&!node.isInstancedMesh&&node.geometry.attributes.color)meshes.push(node);
});
const ray=new T.Raycaster(new T.Vector3(x,100,0),new T.Vector3(0,-1,0));
const top=ray.intersectObjects(meshes,false)[0]?.point.y;
const trials=[];
for(const [gait,speed] of [[0,1.65],[1,3.75],[2,7.4],[3,10.5]]){
  const path=Object.assign(startAt(s-6,speed),{auto:false,x,yaw:0});
  let blocked=0,jumpTicks=0;
  for(let tick=0;tick<360;tick++){
    travel(path,1/60,gait,0,false);
    if(path.blocked)blocked++;
    if(path.leap)jumpTicks++;
  }
  trials.push({gait,speed,blocked,jumpTicks,endSpeed:path.speed,endS:path.s,endX:path.x,gap:s-path.s});
}
console.log(JSON.stringify({x,s,lateral:x-routeX(s),height:top-terrain(x,s),grade:gradient(x,s,0),trials},null,2));
