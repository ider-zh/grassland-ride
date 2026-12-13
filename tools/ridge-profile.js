import {startAt,travel} from '../src/navigation.ts';
import {terrain,routeX,branchLane} from '../src/route.ts';
const routes=[];
for(const via of [undefined,'chimes']){
  const p=startAt(5880,0,via);
  let meters=0,seconds=0,peak=0;
  while(p.s<6330){
    if(seconds>120)throw Error("Ridge route stalled");
    const before=p.s;
    const ds=travel(p,1/60,2,0,false);
    const fraction=p.s<6330?1:(6330-before)/(p.s-before);
    meters+=ds*fraction;seconds+=fraction/60;
    peak=Math.max(peak,terrain(p.x,p.s));
  }
  routes.push({via:via??'main',meters,seconds,peak});
}
const profile=[5920,6042,6070,6080,6180].map(s=>{
  const x=routeX(s),main=terrain(x,s);
  return {s,main,east:terrain(x+branchLane(s),s),drops:[-132,132].map(dx=>main-terrain(x+dx,s))};
});
console.log(JSON.stringify({gait:2,from:5880,to:6330,routes,profile},null,2));
