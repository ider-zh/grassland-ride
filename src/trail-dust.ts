import * as T from 'three';
import {random} from './land.js';
import {fastRun} from './sprint.js';
import type {Foot} from './stride.js';

type Hoof=Pick<Foot,'stance'|'sole'> & Partial<Pick<Foot,'anchor'>>;
interface Surface {yaw:number;cue:number;water:boolean;rain:number;snow:number;hour:number}

// A single soft mesh for the two small fans behind a pushing hind foot.
// Plumes live in absolute track coordinates. The simulation owns emission,
// while the current camera supplies only the plane used to draw each puff.
export function trailDust(scene:T.Scene){
  const capacity=16,spokes=12,rings=3,vertices=spokes*rings+1;
  const clouds=Array.from({length:capacity},()=>({
    age:1,x:0,y:0,z:0,r:0,vx:0,vz:0,life:0,power:0,phase:0,tint:new T.Color()
  }));
  const g=new T.BufferGeometry(),indices:number[]=[];
  const xyz=new T.BufferAttribute(new Float32Array(capacity*vertices*3),3).setUsage(T.DynamicDrawUsage);
  const rgba=new T.BufferAttribute(new Float32Array(capacity*vertices*4),4).setUsage(T.DynamicDrawUsage);
  for(let k=0;k<capacity;k++){
    const base=k*vertices;
    for(let j=0;j<rings;j++)for(let i=0;i<spokes;i++){
      const start=base+1+spokes*j,a=start+i,b=start+(i+1)%spokes;
      if(!j)indices.push(base,a,b);
      else indices.push(a-spokes,a,b,b,b-spokes,a-spokes);
    }
  }
  g.setAttribute('position',xyz);g.setAttribute('color',rgba);g.setIndex(indices);g.setDrawRange(0,0);
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,vertexColors:true
  }));
  mesh.frustumCulled=false;scene.add(mesh);
  const dirt=new T.Color('#f9db9b'),powder=new T.Color('#def2ff');
  const down=[false,false],right=new T.Vector3(),up=new T.Vector3();
  let roll=random(147),next=0,station=NaN,time=NaN;
  function reset(){
    for(const c of clouds)c.age=1;
    down.fill(false);station=time=NaN;next=0;roll=random(147);g.setDrawRange(0,0);
  }
  function step(t:number,s:number,speed:number,feet:readonly Hoof[],{yaw,cue,water,rain,snow,hour}:Surface){
    if(t<time||Math.abs(s-station)>3)reset();
    const dt=Number.isFinite(time)?t-time:0;
    time=t;station=s;
    for(const c of clouds)if(c.age<1)c.age+=dt/c.life;
    const drive=T.MathUtils.smoothstep(speed,fastRun,14.6);
    const power=drive*(1+.62*Math.max(0,cue))*(1-rain);
    for(let i=0;i<2;i++){
      const f=feet[i+2],push=down[i]&&!f.stance;
      down[i]=!!f.stance;
      if(!push||water||power<=.001)continue;
      const heel=f.anchor??f.sole;
      for(let n=0;n<3;n++){
        const c=clouds[next++%capacity];
        c.x=heel.x;c.y=heel.y+.047;c.z=heel.z;
        const drift=(i?1:-1)*(.4+roll()*1.23),back=1.3+1.27*n+roll();
        c.vx=back*Math.sin(yaw)+drift*Math.cos(yaw);
        c.vz=back*Math.cos(yaw)-drift*Math.sin(yaw);
        c.r=.23+.066*n+.13*roll();c.phase=roll()*6.28;
        c.age=0;c.life=.34+.05*n+.16*roll();c.power=power;
        c.tint.copy(dirt).lerp(powder,snow).multiplyScalar(.12+.83*Math.max(0,Math.sin((hour-6)*Math.PI/12)));
      }
    }
  }
  function draw(camera:T.Camera){
    right.set(1,0,0).applyQuaternion(camera.quaternion);up.set(0,1,0).applyQuaternion(camera.quaternion);
    let v=0;
    for(const c of clouds){
      const q=c.age;
      if(q>=1)continue;
      const time=c.life*q*(1-.42*q);
      const x=c.x+c.vx*time,y=c.y+time*(1.05+c.r),z=station+c.z+c.vz*time;
      const r=c.r*(.38+1.24*q),a=.38*c.power*(1-q)**1.6;
      const write=(u:number,w:number,alpha:number)=>{
        xyz.setXYZ(v,x+right.x*u+up.x*w,y+right.y*u+up.y*w,z+right.z*u+up.z*w);
        rgba.setXYZW(v++,c.tint.r,c.tint.g,c.tint.b,alpha);
      };
      write(0,0,a);
      for(let j=1;j<=rings;j++)for(let k=0;k<spokes;k++){
        const theta=k*Math.PI*2/spokes,weight=j/rings;
        const radius=r*weight*(1+.14*Math.sin(3*theta+c.phase+q*2)+.09*Math.sin(5*theta-c.phase+q));
        write(radius*Math.cos(theta),radius*.81*Math.sin(theta),a*(1-weight)**1.42);
      }
    }
    g.setDrawRange(0,v/vertices*indices.length/capacity);
    if(v)xyz.needsUpdate=rgba.needsUpdate=true;
  }
  return {step,draw,reset};
}
