import {byRiver,glacierAccess,meltContact} from './meltwater.js'
import {inCorridor,projectRoad,gate,mergeAt,type Projection} from './circuit.js'
import {beyondEdge} from './ridgeline.js'
import {chapters,chapterAt,valleySurface,routeX,branchLane,trailLimit,finish,valleyWet} from './valley.js'
import {highlandSurface} from './highlands.js'
export * from './valley.js'

// Chapter light is continuous through midnight and through the merge. From
// the second circuit onwards the rider crosses the old pass in morning light.
const returnHours=new Map([[gate,7.33],[5880,10],[6330,13.5],[7610,20.25]])
export function storyHour(mark:number,lap=0){
  if(lap&&mark<gate)return 7.33
  const i=chapterAt(mark),a=chapters[i],b=chapters[i+1]??{at:mergeAt,hour:7.33}
  const start=lap?returnHours.get(a.at)??a.hour:a.hour
  const end=lap?returnHours.get(b.at)??b.hour:b.hour
  const f=Math.max(0,Math.min(1,(mark-a.at)/(b.at-a.at)))
  return (start+(end-start+(end<start?24:0))*f)%24
}

export function isWet(y:number,s:number,x?:number){
  return valleyWet(y,s)||x!==undefined&&meltContact(x,s,y)
}
export function terrain(x:number,s:number,projection?:Projection){
  if(s<4800)return valleySurface(x,s)
  const covered=x>340&&s>=5150||s>8570
  return highlandSurface(x,s,covered?0:valleySurface(x,s),projection)
}

// z is the absolute station, not the renderer's camera-relative Z. Keep
// the stamped stone axes so a flat slab and a tree are not identical walls.
export interface Stone {height:number;rx:number;rz:number;angle:number;top:number}
// Roadside batches with the saddle cutout still collide with the horse.
export interface Obstacle { x:number; z:number; r:number;stone?:Stone;fades?:boolean }
export const isStep=(item:Obstacle)=>!!item.stone&&item.stone.height<=.25;
const obstacles=new Map<string|number,Obstacle[]>();
const cells=new Map<number,Set<Obstacle>>();
const grid=(v:number)=>Math.floor(v/6);
const key=(x:number,z:number)=>z*1024+x;
const empty:readonly Obstacle[]=[];
export function obstaclesAt(x:number,s:number):Iterable<Obstacle>{
  return cells.get(key(grid(x),grid(s)))??empty;
}
function indexObstacle(item:Obstacle,add:boolean){
  // Leave room for clearance probes at cell borders.
  const r=item.r+1;
  for(let z=grid(item.z-r);z<=grid(item.z+r);z++)for(let x=grid(item.x-r);x<=grid(item.x+r);x++){
    const id=key(x,z),items=cells.get(id);
    if(add){
      if(items)items.add(item);else cells.set(id,new Set([item]));
    }else if(items){
      items.delete(item);if(!items.size)cells.delete(id);
    }
  }
}
export function setObstacles(index:string|number,items:Obstacle[]|null){
  const old=obstacles.get(index);
  if(old)for(const item of old)indexObstacle(item,false);
  if(items){
    obstacles.set(index,items);
    for(const item of items)indexObstacle(item,true);
  }else obstacles.delete(index);
}
export function openTerrain(x:number,s:number,margin=0){
  const lane=x-routeX(s);
  if(s< -38+margin)return false;
  if(s>finish+42-margin||Math.abs(lane)>trailLimit-margin){
    const p=projectRoad(x,s);
    return inCorridor(x,s,margin,p)&&(!p||!byRiver(p.at)||glacierAccess(p,margin));
  }
  if(s>5788&&s<6320&&beyondEdge(s,lane,branchLane(s)))return false;
  if(lane>4.5-margin&&lane<6.3+margin&&((s>=-13-margin&&s<=43+margin)||
    (s>=173-margin&&s<=194+margin)||(s>=230-margin&&s<=253+margin)))return false;
  return !isWet(-1,s)||terrain(x,s)>=-.31;
}
export function obstruction(x:number,s:number,margin=0,ignore?:Obstacle){
  for(const item of obstaclesAt(x,s)){
    if(item===ignore||isStep(item))continue;
    const r=item.r+margin;
    if(Math.abs(item.z-s)<r&&(x-item.x)**2+(s-item.z)**2<r*r)return item;
  }
}
export function passable(x:number,s:number,margin=0,ignore?:Obstacle){
  return openTerrain(x,s,margin)&&!obstruction(x,s,margin,ignore);
}

// A hoof samples its own contact patch. The camera, saddle and water line
// still use the continuous ground beneath the stone. Round off the small
// facets at the rim instead of teleporting a planted sole between triangles.
export function hoofGround(x:number,s:number){
  let y=terrain(x,s);
  for(const item of obstaclesAt(x,s)){
    const stone=item.stone;
    if(!stone||stone.height>.25||Math.abs(item.z-s)>item.r||Math.abs(item.x-x)>item.r)continue;
    const c=Math.cos(stone.angle),v=Math.sin(stone.angle),dx=x-item.x,dz=item.z-s;
    const u=(dx*c+dz*v)/(stone.rx+.065),w=(dz*c-dx*v)/(stone.rz+.065);
    const q=u*u+w*w;
    if(q>=1)continue;
    const top=stone.top-stone.height*(1-Math.min(1,Math.sqrt(1-q)/.85));
    y=Math.max(y,top);
  }
  return y;
}
