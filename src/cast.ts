// Stable ids identify the preferred pair. Hair lengths, markings and clothing silhouettes
// are independent of the common bit, saddle and stirrup attachment points.
export const horses=[
  {id:'frost',name:'霜岚',type:'银灰斑驳',coat:'#ddd9ce',point:'#4d4c53',pattern:1,socks:[0,3],
   sprint:{capacity:3,peak:16,duration:3,recharge:2.6},
   neckScale:[.96,1.07,1.02],headScale:[.98,1,1.01],carriage:.055,
   locks:['#182336','#25334a','#384960','#52627b','#758397','#3b5069'],mane:1.16,tail:1.09,tempo:.98},
  {id:'ember',name:'赤霞',type:'金鬃栗毛',coat:'#ac4c22',point:'#572a20',pattern:0,socks:[0,1,2,3],
   sprint:{capacity:2,peak:17.2,duration:2.8,recharge:2.3},
   neckScale:[.97,.95,.96],headScale:[.95,.97,.95],carriage:-.018,
   locks:['#985732','#d09854','#edbc74','#ffe0a0','#fff3ca','#cf8b42'],mane:1.33,tail:1,tempo:1.04},
  {id:'ink',name:'夜渡',type:'乌骓白花',coat:'#302b39',point:'#1b1822',pattern:2,socks:[1,2],
   sprint:{capacity:4,peak:15.4,duration:3.2,recharge:3},
   neckScale:[1.11,1,1.05],headScale:[1.1,1.04,1.05],carriage:-.085,
   locks:['#131320','#1c1826','#272030','#373246','#483845','#302b43'],mane:.79,tail:.94,tempo:1.01}
];
export type Horse=typeof horses[number];
// Contact distance divided by a 60 Hz step can differ by a few ulps.
export const maxRideSpeed=Math.max(...horses.map(h=>h.sprint.peak))+1e-6;
export interface Rider {
  id:string;name:string;type:string;style:'crest'|'hat'|'hood';coat:string;silk:string;
  scarf:string;band:string;hair:string;skin:string;cape:number;
}
export const riders:Rider[]=[
  {id:'kite',name:'赤鸢',type:'赤巾游侠',style:'crest',coat:'#21325a',silk:'#952538',scarf:'#f13f25',band:'#ca9c56',hair:'#f4d388',skin:'#bd7853',cape:.89},
  {id:'moon',name:'月隐',type:'兜帽巡山客',style:'hood',coat:'#17485a',silk:'#16305a',scarf:'#36c7bc',band:'#e3c790',hair:'#26233b',skin:'#925337',cape:1.04},
  {id:'reed',name:'青梭',type:'斗笠行者',style:'hat',coat:'#106054',silk:'#176759',scarf:'#e78422',band:'#ffda8b',hair:'#201e2e',skin:'#b97855',cape:.64}
];
export function loadCast():[Horse,Rider]{
  try{
    const stored:unknown=JSON.parse(localStorage.getItem('snowline.cast')??'null');
    if(!stored||typeof stored!=='object'||!('horse' in stored)||!('rider' in stored))return [horses[0],riders[0]];
    return [horses.find(h=>h.id===stored.horse)??horses[0],riders.find(r=>r.id===stored.rider)??riders[0]];
  }catch{return [horses[0],riders[0]];}
}
export function saveCast(horse:Horse,rider:Rider){
  try{localStorage.setItem('snowline.cast',JSON.stringify({horse:horse.id,rider:rider.id}));}catch{}
}
