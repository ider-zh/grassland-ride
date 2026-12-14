// Local metric routes. Stations increase toward camp, positive yaw turns west.
// The loaded terrain extends at least 108 m behind and 180 m ahead.
import {river,bridgeAt,riverEnd,riverStart,byRiver} from './meltwater.js';
import {arcOf,circuitLength,gate,sampleRoad,sections,type TrailPosition} from './circuit.js';
import {branchLane,finish,lakes,openTerrain,passable,routeX,trailLimit} from './route.js';
import {bells,branchReach} from './ridgeline.js';

export interface Point {x:number;s:number}
export interface Pose extends Point {yaw:number;speed:number}
export const delta=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
export const distance=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.s-a.s);
export const bearing=(a:Point,b:Point)=>Math.atan2(a.x-b.x,b.s-a.s);
const mix=(a:Point,b:Point,u:number)=>({x:a.x+u*(b.x-a.x),s:a.s+u*(b.s-a.s)});
const forward=(p:Point,yaw:number,d:number)=>({x:p.x-d*Math.sin(yaw),s:p.s+d*Math.cos(yaw)});
const resolution=.21;

// The margins are in addition to the horse radius already included in the
// registered solids. Check interiors, not just grid vertices or spline knots.
function visible(a:Point,b:Point,margin:number){
  const n=Math.ceil(distance(a,b)/.34);
  for(let i=1;i<=n;i++){
    const u=i/n;
    if(!passable(a.x+(b.x-a.x)*u,a.s+(b.s-a.s)*u,margin))return false;
  }
  return true;
}
interface Cell extends Point {i:number;j:number;cost:number;score:number;previous?:Cell}
function enqueue(heap:Cell[],item:Cell){
  let n=heap.length;
  while(n>0){
    const parent=(n-1)>>1;
    if(heap[parent].score<=item.score)break;
    heap[n]=heap[parent];n=parent;
  }
  heap[n]=item;
}
function dequeue(heap:Cell[]){
  const result=heap[0],last=heap.pop()!;
  if(!heap.length)return result;
  let n=0;
  while(2*n+1<heap.length){
    let child=2*n+1;
    if(child+1<heap.length&&heap[child+1].score<heap[child].score)child++;
    if(last.score<=heap[child].score)break;
    heap[n]=heap[child];n=child;
  }
  heap[n]=last;
  return result;
}

// Bounded A* is only used when scenery separates the two ends. Discard
// redundant bends with a second line-of-sight pass through the same corridor.
function connect(start:Point,goal:Point,pitch:number,margin:number){
  if(visible(start,goal,margin))return [start,goal];
  const heap:Cell[]=[{...start,i:0,j:0,score:distance(start,goal),cost:0}];
  const best=new Map<number,number>([[0,0]]);
  const budget=Math.min(2800,Math.ceil(480+distance(start,goal)*18));
  for(let visit=0;heap.length&&visit<budget;visit++){
    const node=dequeue(heap);
    if(node.cost!==best.get(node.i*1024+node.j))continue;
    if(distance(node,goal)<pitch*2&&visible(node,goal,margin)){
      const chain:Point[]=[goal];
      for(let c:Cell|undefined=node;c;c=c.previous)chain.push(c);
      const out:Point[]=[start];
      for(let a=chain.length-1;a>0;){
        let b=0;
        while(b<a-1&&!visible(chain[a],chain[b],margin))b++;
        out.push(chain[b]);a=b;
      }
      return out;
    }
    for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
      if(!di&&!dj)continue;
      const i=node.i+di,j=node.j+dj,id=i*1024+j;
      const cost=node.cost+pitch*(di&&dj?Math.SQRT2:1);
      if(cost>=(best.get(id)??Infinity)-1e-7)continue;
      const next={x:start.x+i*pitch,s:start.s+j*pitch};
      if(next.s<start.s-61||next.s>start.s+116||!visible(node,next,margin))continue;
      best.set(id,cost);
      enqueue(heap,{...next,i,j,cost,score:cost+distance(next,goal)*1.12,previous:node});
    }
  }
}

// Round each polyline corner only as far as the available ground allows.
// Keep a straight approach to the final tangent for the handoff to auto.
function round(points:Point[],r:number){
  const out=[points[0]];
  function line(p:Point){
    const at=out[out.length-1],n=Math.ceil(distance(at,p)/resolution);
    for(let j=1;j<=n;j++)out.push(mix(at,p,j/n));
  }
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    const left=distance(a,b),right=distance(b,c);
    let reach=Math.min(r,.47*left,.47*right);
    for(;reach>.09;reach*=.52){
      const near=mix(b,a,reach/left),far=mix(b,c,reach/right);
      const n=Math.ceil(reach*2/resolution),arc:Point[]=[];
      for(let j=1;j<=n;j++){
        const t=j/n,q=mix(mix(near,b,t),mix(b,far,t),t);
        if(!passable(q.x,q.s,.045))break;
        arc.push(q);
      }
      if(arc.length===n){line(near);out.push(...arc);break;}
    }
    if(reach<=.09)line(b);
  }
  line(points[points.length-1]);
  return out;
}

// The first turn consumes forward space. A bend next to a cliff must not
// cut across the gap to the spur.
function turnOut(p:Pose,yaw:number,r:number,margin:number){
  const diff=delta(yaw-p.yaw),side=Math.sign(diff);
  const n=Math.ceil(Math.abs(diff)*r/resolution);
  const arc:Point[]=[{x:p.x,s:p.s}];
  for(let i=1;i<=n;i++){
    const a=p.yaw+diff*i/n;
    const x=p.x+side*r*(Math.cos(a)-Math.cos(p.yaw));
    const s=p.s+side*r*(Math.sin(a)-Math.sin(p.yaw));
    if(!passable(x,s,Math.min(margin,i*.025)))return;
    arc.push({x,s});
  }
  return arc;
}

export interface Leg {points:Point[];start:number;yaw:number;chimes:boolean;alongBank?:boolean;roadAt?:number;merged?:boolean}

// Arriving from beyond camp can leave a near reversal at the final tangent.
// Bring the horse around one shoulder of the trail before joining it.
function approach(from:Point,tail:Point,yaw:number,pitch:number,margin:number){
  const route=connect(from,tail,pitch,margin);
  if(!route||Math.cos(bearing(route[route.length-2],tail)-yaw)>-.70)return route;
  const sign=Math.sign((from.x-tail.x)*Math.cos(yaw)+(from.s-tail.s)*Math.sin(yaw))||1;
  for(const width of [4.4,2.4,1.4])for(const side of [sign,-sign]){
    const corner=forward(tail,yaw+Math.PI*.5,side*width);
    if(!passable(corner.x,corner.s,margin)||!visible(corner,tail,margin))continue;
    const via=connect(from,corner,pitch,margin);
    if(via&&Math.cos(bearing(via[via.length-2],corner)-bearing(corner,tail))>-.75)
      return [...via,tail];
  }
}

// From the outer shore the trail can be hundreds of metres around the lake.
// Plan only through tiles with collision data, then request the next leg on
// reaching the waypoint. Do not declare automatic lane following on a bank.
function shore(p:Pose):Leg|undefined{
  if(p.x-routeX(p.s)<80)return;
  const lake=lakes.find(([,s,,length])=>Math.abs(s-p.s)<length/2);
  if(!lake||openTerrain(routeX(p.s)+80,p.s))return;
  const sign=p.s<lake[1]?-1:1;
  for(const span of [52,32,16]){
    const s=p.s+sign*span;
    const center=routeX(s);
    // Stay on the dry side of the water. As the bank opens up, steer
    // towards its inside edge and shorten the remaining trip.
    let lane=80;
    while(lane<trailLimit&&!openTerrain(center+lane,s))lane+=.75;
    for(const offset of [Math.min(155,lane+6),158,159.55]){
      const target={x:center+offset,s};
      if(!passable(target.x,s,.16))continue;
      const via=connect(p,target,1.6,.14)??connect(p,target,.86,.035);
      if(!via)continue;
      const points=round(via,5);
      if(points.some(q=>!passable(q.x,q.s)))continue;
      const end=points.length-1;
      return {points,start:bearing(p,points[1]),yaw:bearing(points[end-1],target),chimes:false,alongBank:true};
    }
  }
}

// A local search cannot see a ford several hundred metres up the stream.
// Keep the next target on the same bank until a shallow crossing is in reach.
function creekRoute(p:Pose&TrailPosition):Leg|undefined{
  const at=arcOf(p);
  if(!byRiver(at))return;
  const here=river(at),side=Math.sign(p.offset);
  if(!side||side*(p.offset-here.lane)<=0||side*here.lane<0||here.arch<17||here.fade<.4)return;
  const start=sections[1].start;
  const exit=side<0?(at<bridgeAt+164?bridgeAt-29:riverEnd+5):
    at<start+227?riverStart-5:at<start+580?start+475:at<start+1190?start+990:bridgeAt+29;
  const sign=Math.sign(exit-at)||1;
  for(const span of [33,17,9]){
    const next=at+sign*Math.min(span,Math.abs(exit-at));
    const end=Math.abs(next-exit)<.001;
    const r=river(next);
    const goal=sampleRoad(next,end?0:r.lane+side*(r.width+5.75));
    const path=connect(p,goal,1.9,.13)??connect(p,goal,1,0);
    if(!path)continue;
    if(!end){
      const points=round(path,6);
      if(points.length<2||points.some(q=>!passable(q.x,q.s)))continue;
      return {points,start:bearing(p,points[1]),yaw:bearing(points.at(-2)!,goal),chimes:false,alongBank:true};
    }
    const tail=forward(goal,goal.yaw,-3);
    const via=approach(p,tail,goal.yaw,1.55,.09);
    if(!via)continue;
    const points=round([...via,goal],6);
    if(points.length>1&&points.every(q=>passable(q.x,q.s)))
      return {points,start:bearing(p,points[1]),yaw:goal.yaw,chimes:false,roadAt:next};
  }
}

export function returnRoute(p:Pose&TrailPosition):Leg|undefined{
  const climbing=p.leg!=='valley';
  const bank=climbing?creekRoute(p):shore(p);
  if(bank)return bank;
  const lane=branchLane(p.s),dx=p.x-routeX(p.s);
  const onSpur=Math.abs(dx-lane)<Math.abs(dx)&&p.s>bells.station-branchReach&&p.s<bells.station+branchReach;
  const line=(s:number)=>routeX(s)+(onSpur?branchLane(s):0);
  const gap=climbing?Math.abs(p.offset):Math.abs(p.x-line(p.s));
  const lead=Math.min(69,11+gap*.37+p.speed*.56);
  const arc=arcOf(p)+lead;
  const merged=climbing&&arc>=circuitLength;
  // A rider can enter the clearing from either side. Carry the lookahead
  // past the fire instead of aiming south at the old end of the road.
  const through=p.s+lead-finish
  const roadAt=climbing?(merged?undefined:arc):through>=0?Math.min(62,through):undefined;
  const station=merged?gate+arc-circuitLength:Math.max(0,p.s+lead);
  const road=roadAt!==undefined?sampleRoad(roadAt):null;
  const goal=road??{x:line(station),s:station};
  const yaw=road?.yaw??-Math.atan(line(station+.5)-line(station-.5));
  const chimes=!climbing&&onSpur&&station<bells.station+branchReach;
  const toward=bearing(p,goal),radius=Math.max(2.1,.82*p.speed);
  for(const scale of [1,.55,.24]){
    const margin=.23*scale;
    const tail=forward(goal,yaw,-4*Math.sqrt(scale));
    if(!visible(tail,goal,margin))continue;
    const short=delta(toward-p.yaw);
    for(const change of [short,short*.57,0]){
      const angle=p.yaw+change;
      const arc=turnOut(p,angle,radius*scale,margin);
      if(!arc)continue;
      const bend=arc[arc.length-1];
      const lead=forward(bend,angle,Math.min(3.8,Math.max(1.8,radius*.54))*scale);
      if(!visible(bend,lead,margin))continue;
      const via=approach(lead,tail,yaw,scale===1?2.3:1.25,margin);
      if(!via)continue;
      if(Math.abs(delta(bearing(lead,via[1])-angle))>1.98)continue;
      const points=round([bend,...via,goal],Math.max(2,radius*1.5));
      if(points.length<2||arc.length+points.length>2300)continue;
      const full=arc.concat(points.slice(1));
      if(full.some(q=>!passable(q.x,q.s)))continue;
      return {points:full,yaw,chimes,start:p.yaw,roadAt,merged};
    }
  }
  // A rider can keep steering right up to an edge. If no forward arc
  // fits, first turn in place towards the first walkable grid segment.
  for(const [pitch,margin] of [[2.3,.13],[1.5,.08],[1.12,0]]){
    const tail=forward(goal,yaw,-3);
    if(!visible(tail,goal,margin))continue;
    const via=approach(p,tail,yaw,pitch,margin);
    if(!via)continue;
    const points=round([...via,goal],Math.max(3,radius));
    if(points.length>1&&points.every(q=>passable(q.x,q.s)))
      return {points,yaw,chimes,start:bearing(points[0],points[1]),roadAt,merged};
  }
}
