import * as T from 'three';
import {ground,random,windTravel} from './land.js';

// A tileable density map gives each passing bank pockets of clear air. Sample
// it in two oblique planes along the view ray, including when the eye is inside.
export function cloudData(){
  const size=128,data=new Uint8Array(size*size),roll=random(13931);
  for(const [cells,weight] of [[4,.40],[8,.30],[16,.18],[32,.09],[64,.03]]){
    const grid=Float32Array.from({length:cells*cells},()=>roll());
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const fx=x*cells/size,fy=y*cells/size,ix=Math.floor(fx),iy=Math.floor(fy);
      let u=fx-ix,v=fy-iy;u*=u*(3-2*u);v*=v*(3-2*v);
      const at=(a:number,b:number)=>grid[((iy+b)%cells)*cells+(ix+a)%cells];
      data[y*size+x]+=Math.round(252*weight*((1-v)*((1-u)*at(0,0)+u*at(1,0))+v*((1-u)*at(0,1)+u*at(1,1))));
    }
  }
  return {data,size};
}

// Scatter in a two-dimensional meadow coordinate system that moves with the
// wind. Empty cells stay empty and the trail is never consulted for placement.
export function createMist(){
  const uniforms={
    banks:{value:Array.from({length:16},()=>new T.Vector3())},
    radius:{value:Array.from({length:16},()=>new T.Vector3())},
    bankFade:{value:new Float32Array(16)},bankCount:{value:0}
  };
  const cellSize=92,reach=108,windAlong=.20;
  let oldX=NaN,oldS=NaN;
  const nearby:{x:number,s:number,width:number,height:number,depth:number,strength:number}[]=[];
  const update=(x:number,s:number,t:number,quality:number,mist:number)=>{
    const travel=windTravel(t);
    const ix=Math.floor((x-travel)/cellSize),iz=Math.floor((s-travel*windAlong)/cellSize);
    if(ix!==oldX||iz!==oldS){
      nearby.length=0;oldX=ix;oldS=iz;
      for(let z=iz-2;z<=iz+2;z++)for(let a=ix-2;a<=ix+2;a++){
        const seed=Math.imul(a,73856093)^Math.imul(z,19349663)^0x615cce;
        const roll=random(seed);roll();roll();
        if(roll()>.38)continue;
        nearby.push({x:(a+.15+.70*roll())*cellSize,s:(z+.15+.70*roll())*cellSize,
          width:9+7*roll(),height:2.1+1.7*roll(),depth:6+6*roll(),strength:.68+.32*roll()});
      }
    }
    let n=0;
    for(const wisp of nearby){
      const wx=wisp.x+travel,ws=wisp.s+travel*windAlong;
      const range=Math.hypot(wx-x,ws-s);
      if(range>=reach)continue;
      if(n>=(quality===0?3:16))break;
      uniforms.banks.value[n].set(wx,ground(wx,ws)+wisp.height*.35,s-ws);
      uniforms.radius.value[n].set(wisp.width,wisp.height,wisp.depth);
      uniforms.bankFade.value[n]=wisp.strength*(.55+.65*mist)*(1-T.MathUtils.smoothstep(range,75,reach));
      n++;
    }
    uniforms.bankCount.value=n;
  };
  return {uniforms,update};
}
