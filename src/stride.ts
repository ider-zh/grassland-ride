import type {Horse} from './cast.js';
export type Terrain=(x:number,distance:number)=>number;
export interface Foot {
  fore:boolean;side:number;x:number;z:number;shoe:T.Mesh;
  joints:T.Vector3[];stance:boolean|null;anchor:T.Vector3;sole:T.Vector3;residual:T.Vector3;
  cycle:number;load:number;release:number;impact:boolean;push:number;
}
export interface StridePose {phase:number;run:number;trot:number;extension:number;cue:number;leap:number;flight:number;bob:number;pitch:number;roll:number;gather:number;drive:number;left:number;right:number;impacts:number}
import * as T from 'three';
import {foreleg,hindleg} from './anatomy.js';
import {fastRun} from './sprint.js';
import {leapSeconds} from './leap.js';
import {canterBeats,racingBeats,racing,racingLift,racingSweep} from './gallop.js';

const tau=2*Math.PI, sine=Math.sin, mix=T.MathUtils.lerp;
const unit=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{v=unit(v);return v*v*(3-2*v);};
const frac=(v:number)=>v-Math.floor(v);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

// One continuous pressure pulse per hind contact. The two hind legs arrive a fraction
// of a cycle apart, so the pelvis transfers load across the croup.
function hindPressure(phase:number,duty:number){
  const u=frac(phase)/duty;
  return u<1?sine(Math.PI*u)**2:0;
}
function makeHoof(root:T.Object3D){
  const pos=[],idx=[],colors=[],n=16;
  // Recess the sole inside a load-bearing rim. Keep the toe on the .108 m roll pivot.
  const rings=[
    [.007,.053,.071,-.013,.42],[0,.068,.091,-.017,.64],[.012,.071,.092,-.016,.86],
    [.022,.072,.092,-.016,1.23],[.073,.059,.069,-.002,.89],[.082,.061,.068,0,1.45],[.091,.053,.063,0,1.15]
  ];
  for(const [y,w,l,offset,tone] of rings){
    for(let i=0;i<n;i++){
      const a=i*tau/n;colors.push(tone,tone,tone);pos.push(w*Math.cos(a),y,l*sine(a)+offset);
    }
  }
  for(let i=0;i<n;i++){const j=(i+1)%n;for(let r=0;r<rings.length-1;r++){
    const k=r*n;idx.push(k+i,k+n+i,k+j,k+j,k+n+i,k+n+j);
  }
    const top=(rings.length-1)*n;
    if(i>0&&i<n-1)idx.push(0,i,i+1,top,top+i+1,top+i);
  }
  const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  const shoe=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,color:0x51443c,roughness:.65,side:T.DoubleSide}));root.add(shoe);return shoe;
}
// Choose the elbow at the intersection of two arcs. In support, the radius
// and cannon act almost as one link. In flight their chord shortens as the
// carpus folds. The stifle and hock bend in the opposite direction.
function solve(f:Foot,body:T.Object3D,load:number,swing:number,reach:number,drive:number){
  const {fore,side,joints}=f,[base,elbow,knee,fet]=joints;
  const {joints:rest,lengths:[upper,a,b]}=fore?foreleg:hindleg;
  base.copy(rest[0]);base.x*=side;
  const sweep=Math.tanh(reach*1.65);
  if(fore){
    base.z+=.145*sweep-.053*swing;
    base.y+=.023*swing-.022*load;
  }else{
    base.y+=.046*drive-.048*load;
    base.z-=.040*drive;
  }
  base.applyMatrix4(body.matrix);
  // Allow the sling of the shoulder to yield over the rib cage at the
  // bounds of extension. Ease into the limit to keep the elbow moving.
  const gy=fet.y-base.y,gz=fet.z-base.z,gap=Math.hypot(gy,gz);
  const aim=Math.atan2(gz,-gy);
  const spare=upper+a+b-gap;
  const yieldAt=.09,travel=spare<yieldAt?(yieldAt-spare)**2/(2*yieldAt):0;
  const glide=spare<0?.5*yieldAt-spare:travel;
  base.y+=glide*gy/gap;base.z+=glide*gz/gap;
  const distance=gap-glide;
  const limit=(chord:number)=>Math.acos(T.MathUtils.clamp((distance*distance+upper*upper-chord*chord)/(2*distance*upper),-1,1));
  const max=limit(a+b-.001);
  let angle;
  if(fore){
    const straight=aim+limit(Math.hypot(a+b*Math.cos(.072),b*sine(.072)));
    const carried=.63+.47*sweep-.26*swing;
    const folded=aim+limit(Math.hypot(a+b*Math.cos(2.00),b*sine(2.00)));
    angle=mix(straight,T.MathUtils.clamp(carried,folded,aim+max),smooth(swing*1.48));
  }else{
    const target=-.44+.59*sweep-.11*load-.19*drive-.20*swing;
    // Soften the extension limit so the hock does not snap straight.
    const lower=aim-limit(a+b-.009),delta=target-lower;
    angle=Math.min(aim+max,lower+.5*(delta+Math.hypot(delta,.117)));
  }
  elbow.set(side*rest[1].x+.20*(fet.x-f.x),base.y-upper*Math.cos(angle),base.z+upper*sine(angle));
  const dy=fet.y-elbow.y,dz=fet.z-elbow.z,len=Math.max(.001,Math.hypot(dy,dz));
  const along=(a*a-b*b+len*len)/(2*len);
  const bend=Math.sqrt(Math.max(0,a*a-along*along))*(fore?1:-1);
  knee.set((elbow.x+fet.x)*.5+side*.018*swing,elbow.y+(dy*along-dz*bend)/len,elbow.z+(dz*along+dy*bend)/len);
}

export function createStride(root:T.Object3D,horse:Pick<Horse,'tempo'>,initialPhase=0,sample?:(pose:StridePose,turn:number)=>void){
  const feet:Foot[]=Array.from({length:4},(_,i)=>{
    const fore=i<2,side=i%2?1:-1,rest=(fore?foreleg:hindleg).joints[4];
    return {fore,side,x:side*rest.x,z:rest.z-.003,shoe:makeHoof(root),joints:Array.from({length:5},()=>V()),
      cycle:0,load:0,release:0,impact:false,push:0,stance:null,anchor:V(),sole:V(),residual:V()};
  });
  let phase=initialPhase,lastYaw=NaN,omega=0;
  const takeoff=feet.map(()=>V());
  const releaseAt=[.052,.076,.16,.19],landAt=[.78,.812,.885,.925];
  const origin=V(),previous=V();
  const walk=[.25,.75,0,.5],trot=[.5,1,0,.5];
  const inverse=new T.Matrix4(),world=V(),local=V(),predicted=V();
  const pose={phase:0,run:0,trot:0,extension:0,cue:0,leap:0,flight:0,bob:0,pitch:0,roll:0,gather:0,drive:0,left:0,right:0,impacts:0};
  return {feet,pose,update(dt:number,speed:number,turn:number,distance:number,terrain:Terrain,body:T.Object3D,phaseOverride?:number,spur=0,pressure=0,leap=0){
    const fast=smooth((speed-3.75)/3.65),up=smooth((speed-1.85)/1.7),canter=smooth((speed-7.4)/3.1);
    const extra=Math.max(0,speed-fastRun),cue=spur*smooth(speed/3.75);
    // Climbing or steering can consume much of the extra speed. Keep a
    // shorter, loaded gallop until the rider releases pressure on the reins.
    const burst=Math.max(smooth(extra/4.15),.84*pressure*smooth((speed-7.4)/4.35));
    // A return to the trail can change only the lateral position. Compare
    // both the origin and the heading in absolute world space before locking.
    root.updateWorldMatrix(true,false);
    origin.setFromMatrixPosition(root.matrixWorld);origin.z-=distance;
    const m=root.matrixWorld.elements,yaw=Math.atan2(m[8],m[10]);
    const delta=Math.atan2(sine(lastYaw-yaw),Math.cos(lastYaw-yaw));
    let reset=!Number.isFinite(lastYaw)||Math.abs(delta)>.40||
      previous.distanceTo(origin)>.36+dt*speed*1.5;
    if(reset)omega=0;
    else if(dt>0)omega=mix(omega,T.MathUtils.clamp(delta/dt,-2,2),1-Math.exp(-dt*18));
    previous.copy(origin);lastYaw=yaw;
    // Shorter support and quicker steps let the horse pivot in place.
    const yawRate=Math.sign(omega)*Math.max(0,Math.abs(omega)-.017);
    const pivot=smooth(Math.abs(yawRate)/1.52)*(1-up);
    const activity=Math.max(speed,Math.abs(yawRate)*1.5);
    const moving=smooth(activity/.82);
    const hz=horse.tempo*mix(mix(.93+.61*pivot,1.43,up),1.74+.21*canter+.072*extra+.085*cue,fast)*Math.min(1,Math.sqrt(activity/1.45));
    const stride=hz?speed/hz:0;
    // Follow the optional rig test clock around the 1 -> 0 wrap. A small timing
    // correction advances each foot by the same amount while retaining its
    // planted anchor. A seek starts a fresh set of contacts without impacts.
    let step=dt*hz;
    const predictedPhase=frac(phase+step);
    if(phaseOverride!==undefined&&Number.isFinite(phaseOverride)){
      const correction=frac(phaseOverride-predictedPhase+.5)-.5;
      if(Math.abs(correction)>.125)reset=true;
      step=Math.max(0,step+correction);
      phase=phaseOverride;
    }else phase=predictedPhase;
    const rad=tau*phase;
    // At the top of a burst the stance covers about the same length of
    // ground in less time. Carrying fast-run duty forward overextends the leg.
    const foreDuty=mix(mix(.64-.158*pivot,.409,up),.28-.038*canter-.009*extra-.013*burst,fast);
    const hindDuty=foreDuty+.023*fast;
    const leadHind=mix(canterBeats[3],racingBeats[3],burst);
    const left=hindPressure(phase,hindDuty)*fast;
    const right=hindPressure(phase-leadHind,hindDuty)*fast;
    const gather=(left+right)*.68;
    const drive=(hindPressure(phase-.107,hindDuty)+hindPressure(phase-leadHind-.107,hindDuty))*.68*fast;
    const lift=.048*Math.cos(rad+.64)-.008*Math.cos(2*rad-1.4)-.018*gather+.016*drive;
    const rock=.046*sine(rad+.54)+.027*gather-.018*drive;
    // Compress first, then use a ballistic arc between hind push-off and
    // forefoot landing. Both ends fade back into the continuous gait clock.
    const lastLeap=pose.leap,flight=smooth(leap/.18)*smooth((1-leap)/.18);
    const rise=4.905*leapSeconds**2*Math.max(0,(leap-.18)*(.82-leap));
    const compression=.068*sine(Math.PI*unit(Math.min(leap,1-leap)/.18))**2;
    const beat=moving*mix(mix(-.018*Math.cos(2*rad-.9),-.044*Math.cos(2*rad-1.7),up),mix(lift,racing.heave(phase),burst),fast)+.056*cue;
    const sway=moving*mix(.018*sine(2*rad+.4),mix(rock,racing.pitch(phase),burst),fast)-.043*cue;
    const bob=beat*(1-flight)+rise-compression,pitch=mix(sway,.20*sine(tau*leap),flight);
    const roll=(1-flight)*moving*((1-up)*.022*sine(rad)+fast*(.017+.011*burst)*sine(rad-.6)+.035*(left-right)-turn*.025);
    const slide=(1-flight)*(mix(.03*gather-.045*drive,racing.slide(phase),burst)-.067*cue);
    Object.assign(pose,{phase,run:fast,trot:up,extension:burst,cue,leap,flight,bob,pitch,roll,gather,drive,left,right,impacts:0});
    body.rotation.set(pitch,0,roll);body.position.set(.025*(left-right),1.45+bob,slide).sub(local.set(0,1.45,0).applyEuler(body.rotation));
    sample?.(pose,turn);
    root.updateMatrixWorld(true);inverse.copy(root.matrixWorld).invert();
    for(let i=0;i<4;i++){
      const f=feet[i],strike=mix(mix(walk[i],trot[i],up),mix(canterBeats[i],racingBeats[i],burst),fast);
      const duty=f.fore?foreDuty:hindDuty;
      // Change beat order in flight. Delaying a planted hoof to meet a new
      // beat would drag the shoulder backwards when accelerating rapidly.
      const target=frac(phase-strike);
      let q=target;
      if(!reset&&hz){
        const error=frac(target-f.cycle-step+.5)-.5;
        const correction=f.stance?0:T.MathUtils.clamp(error,-.41*step,.60*step);
        q=frac(f.cycle+step+correction);
        if(f.stance&&q<duty){
          local.copy(f.anchor);local.z+=distance;local.applyMatrix4(inverse);
          if(local.z-f.z>.72||Math.abs(local.x-f.x)>.130)q=duty;
        }
      }
      // During a leap all four limbs share the body arc but break contact
      // separately. Resume the step clock at each individual touchdown.
      const air=unit((leap-releaseAt[i])/(landAt[i]-releaseAt[i]));
      const flying=air>0&&air<1;
      if(air===1)q=(leap-landAt[i])*leapSeconds*hz;
      // Finish a swing on its original phase interval even as duty changes.
      if(reset||f.stance||q<f.cycle)f.release=duty;
      f.cycle=q;
      const stance=!flying&&(!hz||q<f.release),u=unit((q-f.release)/(1-f.release));
      const weight=stance?sine(Math.PI*unit(q/duty))*moving:0;
      const load=f.load=reset?weight:Math.max(weight,f.load-dt*12);
      // Match ground velocity on both sides of contact. Limit the extra
      // rearward excursion as the toe breaks over and the carpus folds.
      const coast=(v:number)=>v*(1-unit(v/(.28-.066*fast)))**2;
      const sweep=stance?q-duty*.5:duty*(.5-smooth(u))+(1-duty)*(coast(u)-coast(1-u));
      const reach=!stance&&burst?mix(stride*sweep,racingSweep(f.fore,u,duty,stride),burst):stride*sweep;
      const height=(f.fore?.092:.079)+up*.061+fast*(f.fore?.142:.106)+.014*canter;
      const arc=moving*sine(Math.PI*u)**2*(1+(f.fore?.23:.33)*sine(tau*u));
      const gatherLeg=flying?smooth(air/.28):0,extendLeg=smooth((air-.59)/.41);
      const tuck=gatherLeg*(1-extendLeg);
      const flex=mix(arc*(.46+.24*up+.3*fast+.11*burst),.94*(1-extendLeg),gatherLeg);
      const lead=fast*(i===1?-.054-.012*burst:i===2?.044+.004*burst:0);
      // Predict contact on the turning circle. The foot is under its joint at
      // mid-stance, leaving room on the inside and outside of a tight turn.
      const theta=hz?yawRate*(burst?reach/speed:sweep/hz):0,c=Math.cos(theta),r=sine(theta);
      const curve=Math.abs(theta)>.0001?(1-c)/theta:theta*.5;
      predicted.set(f.x*c+f.z*r+reach*curve+f.side*(.023+(f.fore?-.025:.048)*burst)*arc,0,
        f.z*c-f.x*r+lead+reach*(theta?r/theta:1)+(f.fore?.084:-.073)*flex*(1-burst));
      predicted.x=f.side*Math.max(.078,predicted.x*f.side);
      if(flying){
        const start=takeoff[i];
        if(reset)start.set(f.x,0,f.z);
        else if(lastLeap<=releaseAt[i]){
          start.copy(f.shoe.position);
          start.y=f.sole.y-terrain(f.sole.x,-f.sole.z);
        }
        // The leading knee comes up first and stays slightly higher as
        // the other hoof reaches down. Avoid mirrored, overlapping limbs.
        const folded=(f.fore?.09:.29)+f.side*.12,land=-stride*duty*.5;
        predicted.set(mix(start.x,f.x,gatherLeg),0,
          mix(start.z,f.z+lead+mix(folded,land,extendLeg),gatherLeg));
      }
      world.copy(predicted).applyMatrix4(root.matrixWorld);world.z-=distance;
      world.y=terrain(world.x,-world.z);
      if(stance){
        if(!reset&&!hz&&!f.stance)world.set(f.sole.x,terrain(f.sole.x,-f.sole.z),f.sole.z);
        if(reset||!f.stance){f.anchor.copy(world);if(!reset&&hz)pose.impacts++;}
        world.copy(f.anchor);
      }else if(flying){
        const fold=(f.fore?.34:.27)+(f.fore?.52:-.50)*pitch-.033*f.side;
        world.y+=rise*smooth((1-air)/.19)+fold*tuck+takeoff[i].y*(1-gatherLeg);
        f.residual.set(0,0,0);
      }else{
        if(!reset&&f.stance)f.residual.subVectors(f.anchor,world);
        else if(reset)f.residual.set(0,0,0);
        world.addScaledVector(f.residual,1-smooth(u/(.44-.235*burst)));
        world.y=terrain(world.x,-world.z)+mix(height*arc,racingLift(f.fore,u),burst);
      }
      f.impact=stance&&!reset&&!f.stance&&hz>0;
      f.stance=stance;f.sole.copy(world);world.z+=distance;
      const sole=local.copy(world).applyMatrix4(inverse);
      // Rock the heel around the toe, then unfold the pastern for landing.
      const breakover=(.26+(f.fore?.14:.24)*fast)*moving;
      const desired=flying?-(f.fore?1.08:.63)*tuck:stance?-breakover*smooth((q/duty-.72)/.28):
        -breakover*(1-smooth(u/.30))-(f.fore?.80:.49)*flex-.18*moving*sine(tau*u);
      const angle=reset?desired:T.MathUtils.clamp(desired,f.shoe.rotation.x-13*dt,f.shoe.rotation.x+13*dt);
      f.shoe.position.copy(sole);f.shoe.rotation.x=angle;
      f.shoe.position.y+=Math.abs(sine(angle))*.108;
      f.shoe.position.z-=.108*(1-Math.cos(angle));
      const [,,,fet,cor]=f.joints;
      cor.set(0,.077,.003).applyEuler(f.shoe.rotation).add(f.shoe.position);
      const pastern=.638+.35*load+(f.fore?1.12:.66)*angle;
      const length=(f.fore?foreleg:hindleg).lengths[3];
      fet.set(cor.x,cor.y+length*Math.cos(pastern),cor.z+length*sine(pastern));
      f.push=stance?load*smooth((q/duty-.22)/.48):0;
      const extension=fast*(stance?smooth((q/duty-.39)/.55):1-smooth(u/.25));
      solve(f,body,load,flex,sole.z-f.z,extension);
    }
    return pose;
  }};
}
