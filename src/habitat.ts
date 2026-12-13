import * as T from 'three';
import type {Obstacle} from './route.js';
import {terrain,routeX,isWet,band,onBranch} from './route.js';

// Local disturbance map, wrapped in world space. Red records remaining
// recovery time. Transitions to another valley discard the old tracks.
export function hoofTrail(){
  const side=128,bytes=new Uint8Array(side*side);
  const texture=new T.DataTexture(bytes,side,side,T.RedFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  let last=-1,x0=0,s0=0;
  function reset(){bytes.fill(0);texture.needsUpdate=true;last=-1;x0=s0=0;}
  return {texture,reset,stamp(x:number,s:number,t:number){
    if(t-last<.05&&last>=0&&t>=last&&Math.hypot(x-x0,s-s0)<.5)return;
    if(last<0||last>t||Math.hypot(x-x0,s-s0)>3)bytes.fill(0);
    const decay=Math.max(0,Math.round((t-last)*66));
    for(let i=0;i<bytes.length;i++)bytes[i]=Math.max(0,bytes[i]-decay);
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const k=((Math.floor(x*2)+i)&127)+side*((Math.floor(s*2)+j)&127);
      bytes[k]=Math.max(bytes[k],255-53*(i*i+j*j));
    }
    texture.needsUpdate=true;last=t;x0=x;s0=s;
  }};
}

// Append white bark, split leaders and small leaf clusters to the same tile
// buffers as the rocks. One draw call serves the whole stand.
type Point=[number,number,number];
type BlobBuilder=(x:number,y:number,z:number,rx:number,ry:number,rz:number,color:string)=>void;
export function birches(start:number,random:()=>number,p:number[],c:number[],blob:BlobBuilder,obstacles:Obstacle[]){
  const strength=band(start,1930,2910,180);
  if(!strength)return;
  function branch(a:Point,b:Point,radius:number,tip:number,shade:number){
    const sides=7;
    for(let i=0;i<sides;i++){
      const theta=i*2*Math.PI/sides,phi=(i+1)*2*Math.PI/sides;
      for(const [v,r,u] of [[a,radius,theta],[b,tip,theta],[a,radius,phi],[a,radius,phi],[b,tip,theta],[b,tip,phi]] as const){
        p.push(v[0]+r*Math.cos(u),v[1],v[2]+r*Math.sin(u));
        c.push(.78*shade,.755*shade,.676*shade);
      }
    }
  }
  for(let tree=0;tree<strength*18;tree++){
    const s=start+36*random(),x=routeX(s)+(tree%2?1:-1)*(4.7+random()**1.6*34);
    const y=terrain(x,s),z=start-s,h=5.6+5*random(),lean=random()-.43;
    if(isWet(y,s)||onBranch(x-routeX(s),s,1))continue;
    obstacles.push({x,z:s,r:.88});
    branch([x,y-.28,z],[x+lean,y+.91*h,z],.138,.038,.97);
    for(let j=0;j<15;j++){
      const q=random()*.57,xx=x+q*lean,yy=y+q*h;
      blob(xx,yy,z,.146-.09*q,.022+random()*.047,.155-.09*q,'#423e33');
    }
    for(let j=0;j<8;j++){
      const q=.36+.069*j,a=j*2.4+lean,w=h*(1-q)*.42;
      const xx=x+lean+Math.cos(a)*w,zz=z+Math.sin(a)*w,yy=y+h*(q+.176);
      branch([x+lean*q,y+q*h,z],[xx,yy,zz],.052,.015,.48);
      for(let k=0;k<8;k++){
        const b=k*2.4,r=.39+random()*.54;
        blob(xx+Math.cos(b)*.74,yy+random()*1.3,zz+Math.sin(b)*.74,r,r*1.03,r,
          ['#c9ba58','#cf9c40','#a5ab4b','#8f9b46'][Math.floor(random()*4)]);
      }
    }
  }
}
