import {random} from './land.js';
import {MathUtils} from 'three';
import {sprintEffort} from './sprint.js';

// Each time window has one seeded opportunity to act. Evaluate by elapsed
// time so rewinding or swapping an outfit never fires an extra gesture.
function envelope(t:number,span:number){
  return MathUtils.smoothstep(t,0,span*.31)*(1-MathUtils.smoothstep(t,span*.53,span));
}
export function grazingTime(previous:number,dt:number,rest:boolean){
  if(rest)return (previous+dt)%10.8;
  // If interrupted while raising the head, continue along the same curve.
  if(previous>=7.45)return previous+dt*3>=9.1?0:previous+dt*3;
  return Math.max(0,Math.min(previous,2.56)-dt*3);
}
export function behavior(t:number,run:number,turn:number,gesture:number,patStart:number,speed:number,restTime:number,water:boolean){
  const slot=Math.floor(t/4.7),r=random(81871+slot*93713);
  const age=t-slot*4.7-.33-r()*1.3,sign=r()<.5?-1:1;
  const focus=1-.84*sprintEffort(speed);
  const toss=r()<.38,weight=envelope(age,toss?1.16:2.54)*(1-.47*run)*focus;
  const glance=sign*weight*(toss?.53*Math.sin(age*9):1);
  const nod=weight*(toss?.14*Math.sin(age*7.4):-.073);
  const blink=envelope(t%3.89-2.12,.19);
  const scan=envelope(age-.35,2.7)*sign*focus;
  const swish=envelope(age-.56,1.14)*sign*Math.sin(6*(age-.56));
  const salute=envelope(t-gesture,1.85);
  const stroke=t-patStart,pat=envelope(stroke,2.36)*(1-salute);
  const beat=Math.sin(stroke*8.1);
  const ease=envelope((t+1.8)%9.4-4.8,2.12)*focus;
  const idle=1-MathUtils.smoothstep(speed,.05,1.32);
  const breath=Math.sin(1.77*t+.34*Math.sin(.73*t));
  const lower=MathUtils.smoothstep(restTime,.65,2.56)*(1-MathUtils.smoothstep(restTime,7.45,9.1));
  const chew=(.5-.5*Math.cos(t*(water?4.3:6.8)))*MathUtils.smoothstep(lower,.8,1);
  const drinking=!!water&&lower>.85;
  const listen=idle*(1-lower);
  return {glance:glance*(1+.49*listen)+.22*listen*Math.sin(t*1.48),
    nod:nod-.047*pat+idle*(.025*breath-.062),idle,breath,lower,chew,drinking,
    pat,beat,blink,swish,scan,salute,ease,steer:MathUtils.clamp(turn,-1,1)};
}
export type Mood=ReturnType<typeof behavior>;
