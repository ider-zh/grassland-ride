import * as T from 'three';
import {crest,ridgeHeight,bells,beyondEdge,branchReach} from './ridgeline.js';
const road = (s:number) => 12*Math.sin(s*.014)+6*Math.sin(s*.034+.36)+9*Math.sin(s*.007-.72);
function opening(x:number,s:number){
  const dx=x-road(s),d=Math.abs(dx);
  const bank = Math.min(1,d/42);
  const hills=2.8*Math.sin(s*.036-.6)+2.3*Math.cos(s*.019+1.4)+.8*Math.sin(x*.058+s*.028)
    +bank*bank*(3.4+4.5*Math.sin(x*.045+s*.018)+2.8*Math.cos(s*.055-x*.046));
  const smooth=T.MathUtils.smoothstep;
  const bed=Math.abs(s-210-2*Math.sin(dx*.16));
  const ford=-.16+.04*Math.cos(x*1.7)+smooth(bed,8,15)*.85+smooth(bed,11,48)*4.8;
  const approach=T.MathUtils.lerp(hills,ford,smooth(s,148,196));
  // The trail skirts the western bank. Keep a continuous dry path beyond the lake.
  const bowl=Math.hypot((dx-79)/75,(s-368)/86)+.016*Math.sin(s*.27);
  const dryBank=1.15+smooth(d,10,90)*smooth(bowl,1,1.34)*(hills+4);
  const shore=Math.max(.36,dryBank)-3.5*(1-smooth(bowl,.92,1.08));
  const ridge=6.3*Math.exp(-(((s-264)/27)**2));
  return T.MathUtils.lerp(approach,shore+ridge,smooth(s,224,266)*(1-smooth(s,458,512)));
}

// Distances along the valley in metres. The opening film passes a smaller
// tarn and a ford before the road leaves the pasture for the long trail.
export const finish=8400;
export const chapters=[
  {at:0,name:'风起牧场',place:'木栏与牧群',hour:7.33,sky:'sun',accent:'#b4c782'},
  {at:910,name:'金色花海',place:'野花盛开的南坡',hour:9,sky:'breeze',accent:'#edbc56'},
  {at:1950,name:'白桦溪谷',place:'白桦林与浅滩',hour:10.7,sky:'rain',accent:'#76bdb3'},
  {at:2890,name:'云影长坡',place:'沿丘陵奔跑的马群',hour:12.4,sky:'cloud',accent:'#a6c879'},
  {at:4120,name:'松林山道',place:'雾中的林间小径',hour:15.4,sky:'mist',accent:'#609e87'},
  {at:5320,name:'雪岭之门',place:'越过覆雪的垭口',hour:17.2,sky:'snow',accent:'#c0d7e1'},
  crest,
  {at:6330,name:'镜湖',place:'夕阳下的高原湖岸',hour:18.6,sky:'clear',accent:'#81bdce'},
  {at:7610,name:'星夜营地',place:'循火光抵达终点',hour:21,sky:'night',accent:'#db9a6e'}
];
export const chapterAt=(s:number)=>Math.max(0,chapters.findLastIndex(c=>s>=c.at));
const {smoothstep:smooth,lerp:mix}=T.MathUtils;
export const band=(s:number,a:number,b:number,r=100)=>smooth(s,a-r,a+r)*(1-smooth(s,b-r,b+r));
export const routeX=(s:number)=>road(s)+smooth(s,460,970)*(15*Math.sin(s*.008)+11*Math.sin(s*.0043));
export const trailLimit=160;
export const landmarks=([
  ['mill','风车牧场','风车的木叶在草坡上缓缓转动。',682,92],
  ['hive','山花蜂房','成排的蜂箱藏在野花之间。',1390,-108],
  ['cabin','白桦小屋','溪谷高处，桦树围着一间木屋。',2310,86],
  ['arch','风蚀石门','沿长坡西行，穿过红褐色的砂岩石门。',3600,-122],
  ['tower','守林塔','穿过松林，找到山脊上的瞭望塔。',4828,108],
  ['flags','雪岭经幡','五色经幡在风口招展。',5730,-84],
  ['chimes','风铃石堆','铜铃轻响，脚下云海涌动。',bells.station,bells.offset],
  ['view','镜湖眺台','从高岸望向映着雪峰的湖面。',6840,-98],
  ['lanterns','星灯长廊','沿着灯笼的暖光返回营地。',7970,93]
] as const).map(([id,name,detail,s,offset])=>({id,name,detail,s,offset,x:routeX(s)+offset}));

export function nearbyLandmark(x:number,s:number){
  return landmarks.find(site=>Math.abs(site.s-s)<=15&&Math.hypot(site.x-x,site.s-s)<=15);
}
// The riding surface, obstacle exclusion and the turf material all follow
// the same loop. The lane is relative to the main road at this station.
export function branchLane(s:number){
  const site=landmarks.find(site=>Math.abs(site.s-s)<branchReach);
  return site?site.offset*(1-smooth(Math.abs(s-site.s),9,branchReach)):0;
}
export function onBranch(dx:number,s:number,radius=0){
  const lane=branchLane(s);
  return lane!==0&&Math.abs(dx-lane)<3.2+radius;
}
export const fords=[210,2130,2480,2710,4680,7510];
export const lakes=[[73,368,226,182],[86,6820,276,966]];
export const pools=[...fords.map(s=>[routeX(s),s,400,36]),...lakes];
export function isWet(y:number,s:number){
  return y<.035&&(fords.some(z=>Math.abs(s-z)<18)||lakes.some(l=>Math.abs(s-l[1])<l[3]/2));
}
const peak=(s:number,centre:number,radius:number)=>Math.exp(-(((s-centre)/radius)**2));
// The original survey remains the substrate of the raised pass. Older
// recordings store the camera in absolute coordinates on this surface.
export function valleyFloor(x:number,s:number){
  if(s<=460)return opening(x,s);
  const dx=x-routeX(s),d=Math.abs(dx);
  const gorge=band(s,1950,2890),pine=band(s,4120,5320),pass=band(s,5320,6330);
  const waves=Math.sin(s*.034-.63)+.86*Math.cos(s*.018+1.4)+.33*Math.sin(x*.063+s*.029);
  const bank=smooth(d,2,56),flank=5+3.4*Math.sin(x*.058+s*.018)+2.3*Math.cos(s*.055-x*.046);
  let height=3.6+waves*(1.44+.99*band(s,2890,4120)) + bank*flank;
  height+=(gorge*11+pine*6+pass*15)*smooth(d,4,47)*(.88+.25*Math.sin(s*.053+x*.064));
  height+=pine*(3+.04*d)+pass*(8.2+6*peak(s,5540,96)+9*peak(s,6010,135));
  // Frame the lake through the final saddle.
  height+=peak(s,6250,68)*9.8;
  for(const z of fords){
    if(Math.abs(s-z)>66)continue;
    const bed=Math.abs(s-z-2.6*Math.sin(dx*.13));
    const channel=-.17+.026*Math.sin(x*1.28)+.82*smooth(bed,6.6,13)+.045*Math.max(0,bed-10);
    height=mix(channel,height,smooth(bed,12,62));
  }
  if(s>6260&&s<7400){
    const shore=Math.hypot((dx-84)/78,(s-6820)/446)+.019*Math.sin(s*.053)+.01*Math.sin(x*.28);
    const basin=1.08+.24*Math.sin(.065*s)+smooth(shore,1.03,1.35)*smooth(d,3,62)*(4+flank)
      -3.4*(1-smooth(shore,.93,1.055));
    height=mix(height,basin,band(s,6340,7310,70));
  }
  if(s>7920)height=mix(height,1.7+.006*d+.08*Math.sin(x*.17)+.12*Math.cos(s*.14)+bank*flank,smooth(s,7920,8320));
  if(d>48){
    // Outlying meadows fold into a lower second valley and a rocky rim.
    // Preserve the water line along both sides of every ford and lake.
    const dry=(dx<0?1:1-band(s,6280,7370,80))*
      (1-smooth(Math.max(0,2.4-height),0,2.4));
    const relief=3.7*Math.sin(.058*dx+.021*s)+2.6*Math.sin(.089*x-.027*s)
      -3.6*peak(d,98,23)+12*smooth(d,129,181);
    const meadow=height+dry*smooth(d,48,95)*relief;
    height=dx<0?mix(meadow,Math.max(.36,meadow),band(s,6320,7320,16)):meadow;
    const site=landmarks.find(site=>Math.abs(site.s-s)<31);
    if(site&&site.id!=='chimes'){
      const dist=Math.hypot(x-site.x,s-site.s);
      if(dist<31){
        const base=site.id==='view'?14:site.id==='flags'?29:site.id==='tower'?17:site.id==='cabin'?16:8;
        height=mix(base,height,smooth(dist,12,31));
      }
    }
  }
  return s<524?mix(opening(x,s),height,smooth(s,460,524)):height;
}
export function terrain(x:number,s:number){
  const floor=valleyFloor(x,s);
  return s>5730&&s<6350?ridgeHeight(s,x-routeX(s),floor,branchLane(s)):floor;
}

// Obstacles are registered as each terrain tile is created. Free riding
// slides around trunks and boulders; automatic guidance uses the same test.
export interface Obstacle { x:number; z:number; r:number }
const obstacles=new Map<string|number,Obstacle[]>();
export function setObstacles(index:string|number,items:Obstacle[]|null){
  if(items)obstacles.set(index,items);else obstacles.delete(index);
}
export function passable(x:number,s:number){
  if(s< -38||s>finish+42||Math.abs(x-routeX(s))>trailLimit)return false;
  if(s>5788&&s<6320&&beyondEdge(s,x-routeX(s),branchLane(s)))return false;
  const y=terrain(x,s);
  if(y<-.31&&isWet(y,s))return false;
  if(x-routeX(s)>4.5&&x-routeX(s)<6.3&&
    ((s>=-13&&s<=43)||(s>=173&&s<=194)||(s>=230&&s<=253)))return false;
  for(const items of obstacles.values())for(const item of items){
    if(Math.abs(item.z-s)<item.r&&(x-item.x)**2+(s-item.z)**2<item.r**2)return false;
  }
  return true;
}
