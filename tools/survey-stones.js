// Measure the geometry actually placed along the road. Check each stone
// against the current collision index. A jump-sized slab still needs a
// clear approach and landing before the rider can actually clear it.
import assert from 'node:assert/strict';
import * as T from 'three';
import {createLand} from '../src/land.js';
import {finish,passable,isWet,terrain,routeX,obstaclesAt,isStep} from '../src/route.js';
import {gradient,travel,startAt} from '../src/navigation.js';
import {foreleg,hindleg} from '../src/anatomy.js';

// In land.ts each verge stone is a separate indexed icosahedron in a
// single coloured mesh. The vertical diameter is independent of yaw.
const tile=36,tag=new T.Color('#929683');
const unit=new T.IcosahedronGeometry(1,0);
unit.computeBoundingBox();
const spanY=unit.boundingBox.max.y-unit.boundingBox.min.y;
const scene=new T.Scene(),land=createLand(scene);
const round=x=>Math.round(1e5*x)/1e5;
const count=()=>({registered:0,step:0,jumpSize:0,wideOrTall:0});
const all=count(),dryGentle=count(),heights=[],depths=[],examples={};
let reference,tiles=0,stoneCount=0,currentBlocks=0;
const box=new T.Box3(),point=new T.Vector3(),center=new T.Vector3();
function summarize(group,h,d){
  group.registered++;
  if(h<=.25)group.step++;
  else if(h<=.45&&d<=1.4)group.jumpSize++;
  else group.wideOrTall++;
}
function isStone(color,i){
  return Math.abs(color.getX(i)-tag.r)<1e-6&&Math.abs(color.getY(i)-tag.g)<1e-6
    &&Math.abs(color.getZ(i)-tag.b)<1e-6;
}
function example(x,s,h,d,slope){
  if(s<910||s>1950||h<.30||Math.abs(x-routeX(s))>20)return;
  const kind=d<=1.4?'short':'long';
  if(examples[kind])return;
  // Sample a clear run-up and run-out for a repeatable manual trial.
  // This does not certify a landing or a full horse-sized passage.
  for(let i=-36;i<=32;i++){
    const at=s+i*.25;
    if(Math.abs(i)<6)continue;
    if(!passable(x,at)||isWet(terrain(x,at),at)||Math.abs(gradient(x,at,0))>.15)return;
  }
  examples[kind]={x:round(x),s:round(s),offset:round(x-routeX(s)),height:round(h),depth:round(d),slope:round(slope)};
}
for(let station=0;station<finish;station+=tile){
  land(station,0,.4,routeX(station));
  const group=scene.children.find(o=>o.name==='meadow-tile'&&o.position.z===0);
  const batch=group.children.find(o=>o.isMesh&&!o.isInstancedMesh&&o.geometry.attributes.color);
  const {position,color}=batch.geometry.attributes;
  tiles++;
  for(let i=0;i<color.count;i++){
    if(!isStone(color,i))continue;
    box.makeEmpty();
    for(let j=i;j<i+12;j++){
      assert(isStone(color,j),'Stone topology or palette changed');
      box.expandByPoint(point.fromBufferAttribute(position,j));
    }
    i+=11;
    box.getCenter(center);
    const x=center.x,s=station-center.z;
    if(s>finish)continue;
    stoneCount++;
    const scale=2*(box.max.y-box.min.y)/spanY;
    assert(Math.abs(center.y-terrain(x,s)-.07*scale)<1e-4);
    const rock=Array.from(obstaclesAt(x,s)).find(obj=>obj.stone&&Math.hypot(x-obj.x,s-obj.z)<.0001);
    assert(rock,'Visible stone not registered at '+s);
    if(!passable(x,s))currentBlocks++;
    // Height is relative to ground at the centre. Depth is the full
    // projection along increasing station, not the inflated collision disk.
    const h=box.max.y-terrain(x,s),d=box.max.z-box.min.z;
    assert(Math.abs(h-rock.stone.height)<.0001);
    const slope=Math.hypot(gradient(x,s,0),gradient(x,s,Math.PI/2));
    summarize(all,h,d);
    if(!isWet(terrain(x,s),s)&&slope<=.12){
      summarize(dryGentle,h,d);
      example(x,s,h,d,slope);
    }
    heights.push(h);depths.push(d);
    if(Math.hypot(x-4.2520554,s-1013.0465249)<.001){
      reference={height:round(h),depth:round(d),contactRadius:round(rock.r),step:isStep(rock),slope:round(slope)};
    }
  }
}
assert(reference&&Math.abs(reference.height-.21491)<.0001);
function range(data){
  data.sort((a,b)=>a-b);
  return {min:round(data[0]),median:round(data[Math.floor(data.length/2)]),max:round(data.at(-1))};
}
const motion=[1.65,3.75,7.4,10.5].map(speed=>{
  const p=startAt(20,speed);
  let brakeDistance=0,ticks=0;
  while(p.speed>0&&ticks<360){brakeDistance+=travel(p,1/60,-1,0,false);ticks++;}
  assert(p.speed===0);
  // Radius with turn input held at one and fixed speed, after damping settles.
  return {speed,brakeDistance:round(brakeDistance),brakeTicks:ticks,turnRadius:round(speed/(1.66-.073*speed))};
});
console.log(JSON.stringify({tiles,stoneCount,all,currentBlocks,dryGentle,height:range(heights),depth:range(depths),reference,examples,
  hoofSpacing:round(hindleg.joints[4].z-foreleg.joints[4].z),motion},null,2));
