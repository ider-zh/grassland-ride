import * as T from 'three';
import {routeX,terrain,isWet,passable,landmarks} from './route.js';
import type {WildlifeBatch,Locate} from './life.js';
import {random} from './land.js';
import {fold,stray,guideLamb} from './shepherd.js';

const {smoothstep:smooth,lerp:mix}=T.MathUtils;
const {sin,cos,PI}=Math,tau=PI*2;
const cream=0xf4e6c9,black=0x261b1b,hoof=0x372d29;
const species={
  sheep:{height:.72,width:.316,depth:.356,length:.415,neck:.344,face:.265,leg:.045},
  deer:{height:1.13,width:.24,depth:.31,length:.48,neck:.594,face:.39,leg:.035},
  horse:{height:1.39,width:.39,depth:.455,length:.59,neck:.825,face:.616,leg:.062},
  dog:{height:.51,width:.17,depth:.21,length:.301,neck:.23,face:.212,leg:.036}
};
type Species=keyof typeof species;
const herdCoats=[0xbc572d,0xe8dac8,0x513633,0xb57643,0x2e2530,0x96522e];

// Coordinates in each animal's slope-aligned frame, facing down -Z.
// Move the knees and hocks in opposite directions during the recovery arc.
function animal(draw:WildlifeBatch,kind:Species,id:number,coat:number,t:number,motion:number,phase:number,graze:number,look:number){
  const {oval,limb}=draw;
  const horse=kind==='horse',deer=kind==='deer',sheep=kind==='sheep',dog=kind==='dog';
  const {height,width:w,depth:d,length:l,neck,face:f,leg:r}=species[kind];
  const mane=horse&&id%6===3?0xedd08c:black;
  const eye=0x140f16,faceCoat=sheep?(id%3?0x3c3028:0xdebd90):coat;
  const bob=motion*(horse?.071:.027)*sin(phase*(horse?1:2));
  const y=height+bob,reach=horse?.734:deer?.42:dog?.22:.193;
  const shoulder=y+(horse?.046:0);
  oval(coat,0,y,0,w,d,l*1.41);
  for(const end of [-1,1])oval(coat,0,y,end*l*.79,w*.95,d*.96,l*.71);
  if(horse)oval(coat,0,y+.24,-l*.64,.302,.239,.49,.18);
  if(sheep){
    for(let j=0;j<7;j++){
      const q=tau*j/7;
      oval(coat,.156*cos(q),y+.159+.034*sin(q*3),.33*sin(q),.192,.221,.257);
    }
  }
  if(dog)oval(cream,0,y,-.223,.197,.237,.175);
  if(deer)oval(cream,0,y,l*1.28,.16,.195,.12);
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      const fore=end<0;
      const q=(phase/tau+(horse?(fore?.39:0)+side*.081:(side*end>0?.5:0))+1)%1;
      const stance=horse?.30:.53;
      const u=Math.max(0,(q-stance)/(1-stance));
      const arc=sin(PI*u)**2;
      const offset=motion*reach*(q<stance?2*q/stance-1:1-2*smooth(u,0,1)+.28*sin(tau*u));
      const x=side*w*(sheep?.58:.62),z=end*l*.83,foot=z+offset;
      const lift=.047+motion*arc*(horse?.37:deer?.24:.126);
      const knee=z+.47*offset+end*(fore?.025:.067)+end*arc*motion*(horse?.236:.093);
      const ky=.45*y+.55*lift+.11*arc*motion;
      const elbow=z+.21*offset-end*(horse?.144:.037);
      const ey=.69*y+.31*lift;
      if(horse){
        oval(coat,x,y-.18,z,.193,.368,.247,fore?-.14:.27);
        oval(coat,x,ey+.049,elbow,.125,.221,.16,-.13);
      }
      limb(coat,x,y,z,x,ey,elbow,r*(horse?2.45:deer?2.36:1.93));
      limb(sheep?faceCoat:coat,x,ey,elbow,x,ky,knee,r*(horse?1.63:1.32));
      limb(sheep?faceCoat:dog?cream:hoof,x,ky,knee,x,lift,foot,r*.83);
      oval(hoof,x,lift,foot-.019,r*1.24,.055,r*1.66);
    }
    if(deer)for(let j=0;j<5;j++)oval(0xf0d1a0,side*w*.95,y+.081+.04*sin(j*2),-.26+.13*j,.017,.025,.035);
  }
  // Two curved arcs from the withers through the poll to the muzzle.
  const incline=mix(dog?.98:horse?.91:1.15,dog?-.45:-.85,graze)+.023*sin(t*2+id)+.056*motion*sin(phase);
  const nx=look*f*.28,ny=shoulder+neck*sin(incline),nz=-l-neck*cos(incline);
  const tilt=mix(dog?-.17:-.64,-1.31,graze)+.042*sin(t*2.7+id);
  const mx=nx+look*f*.53,my=ny+f*sin(tilt),mz=nz-f*cos(tilt);
  const cheek=horse?.171:deer?.104:sheep?.115:.108;
  limb(dog?cream:coat,0,shoulder,-l*.71,nx,ny,nz,horse?.232:sheep?.162:.127);
  oval(faceCoat,nx,ny,nz,cheek,cheek*1.09,cheek*1.18);
  limb(faceCoat,nx,ny,nz,mx,my,mz,cheek*.79);
  oval(dog?cream:horse?0x53413d:faceCoat,mx,my,mz,cheek*.67,cheek*.61,cheek*.72);
  if(!horse)oval(black,mx,my+.022,mz-cheek*.54,cheek*.434,.032,.038);
  for(const side of [-1,1]){
    const ex=nx+side*cheek;
    oval(eye,nx*.82+mx*.18+side*cheek*.843,ny+.004,nz-cheek*.642,.021,.021,.024);
    const spread=side*(sheep?.137:deer?.13:-.043);
    oval(dog?black:faceCoat,nx+side*cheek*.63,ny+cheek*(sheep?.55:1.12),nz,.047,.114,.044,
      -.14+.10*sin(t*4+side*2),-side*(sheep?1.48:deer?.85:.23));
    if(deer||sheep)limb(faceCoat,nx+side*cheek*.56,ny+cheek*.58,nz,
      ex+spread,ny+cheek*(sheep?.50:1.95)+.021*sin(t*4+side*2),nz-.034,.045);
    if(deer&&id===0){
      const ax=ex+side*.144;
      limb(0x765136,ex,ny+.047,nz,ax,ny+.496,nz+.125,.024);
      for(let j=0;j<3;j++)limb(0x976c46,ex+side*(.036+.039*j),ny+.147+j*.098,nz+.045+j*.023,
        ax+side*(.13-.044*j),ny+.252+.122*j,nz-.09,.017);
    }
  }
  if(horse){
    oval(coat,nx*.77+mx*.23,ny*.77+my*.23-.052,nz*.77+mz*.23,.157,.154,.221,tilt);
    oval(coat,0,shoulder*.74+ny*.26,-l*.74+nz*.26,.258,.381,.316,-incline);
    for(let h=0;h<6;h++){
      const q=h/6;
      oval(mane,mix(nx,0,q),mix(ny,shoulder,q)+.103,mix(nz,-l,q)+.105,.107,.14,.224,incline);
    }
    if(id%2===0)limb(cream,nx,ny+.119,nz-.11,mx,my+.036,mz-.087,.027);
    const wave=.145*sin(t*5+id),drop=mix(.84,.35,motion);
    for(const strand of [-1,0,1]){
      const bend=wave+.048*strand;
      limb(mane,0,y+.213,l*1.35,bend,y-.142+.047*strand,l*1.95,.094);
      limb(mane,bend,y-.142+.047*strand,l*1.95,bend*1.72,y-drop+.07*sin(t*7+strand),l*(2.13+motion*.79+.09*strand),.068);
    }
  }else if(dog){
    const wag=.236*sin(10*t);
    limb(coat,0,y,l,wag,y+.182,l+.23,.067);
    limb(cream,wag,y+.182,l+.23,wag*1.33,y+.214,l+.35,.05);
  }else oval(cream,0,y+.06,l*1.42,.077,.135,.099,-.33);
}

const grazingSites=[16,85,142,291,473,638,775,890,4190,4490,4810,5160,6344,6490,6635,6815,7030,7250,7420,7592];
function makeGroups(){
  const rand=random(54731);
  const sites=grazingSites.map((mid,i)=>({mid,deer:mid>4000,
    side:mid>4000||mid===291||i%3===1?-1:1,lane:0}));
  for(const site of landmarks){
    if(site.id==='mill'||site.id==='cabin'||site.id==='tower'){
      sites.push({mid:site.s,lane:site.offset,side:-1,deer:site.id!=='mill'});
    }
  }
  return sites.map(({mid,deer,side,lane})=>{
    const members=Array.from({length:deer?4:lane?5:10},(_,id)=>{
      const along=mid+(id%5-2)*2.64+rand()*1.71;
      const offset=lane+side*((deer?5.1:mid===16?8.15:6.3)+Math.floor(id/5)*3.36+rand()*2.1);
      return {along,offset,id,home:0,shift:0,speed:0,step:0,alarm:0,heading:0,scale:(deer?.98:1.1)*(id%4===3?.68:.9+.23*rand()),
        yaw:side*(.64+rand()*1.49),phase:rand()*tau,
        coat:deer?[0xad5f31,0x9b532c,0xc07a49,0xdf9454][id]:[cream,0xe1d7bd,0xfff6d7,0xb79b7b,0xeee3c7][id%5]};
    });
    return {mid,deer,side,members,lane};
  });
}

function companionship(){
  return {invited:-100,steady:0,joined:-100,left:-100,near:0,scatter:0}
}
function paceHerd(run:ReturnType<typeof companionship>,dt:number,t:number,speed:number,nearby:boolean){
  const asking=run.invited>run.left
  if(asking){
    const canter=speed>=4.35&&speed<=9.6
    if(!nearby||speed>10.55||t-run.invited>25||
       run.joined>=run.invited&&(t-run.joined>15||speed<2.3)){
      run.left=t
    }else if(run.joined<run.invited){
      run.steady=canter?Math.min(4,run.steady+dt):Math.max(0,run.steady-2*dt)
      if(run.steady>=4)run.joined=t
    }
  }
  const together=run.joined>=run.invited&&run.invited>run.left
  run.near=mix(run.near,Number(together),1-Math.exp(-dt*1.54))
  run.scatter=mix(run.scatter,Number(speed>10.55&&nearby),1-Math.exp(-dt*1.62))
}

export function createHerds(draw:WildlifeBatch){
  let groups=makeGroups(),lamb=stray(),run=companionship();
  let dogX=0,dogZ=0,dogHeading=0,dogStep=0;
  let last=0,prior=0,pace=0,lead=0,cycle=0,greeted=-100;
  function update(t:number,s:number,x:number,hour:number,quality:number,riderSpeed:number,calledAt:number,locate:Locate){
    const reset=t<last||Math.abs(s-prior)>48||t-last>3;
    const dt=reset?0:Math.min(.2,t-last);
    const day=hour>5&&hour<20.6;
    if(reset||riderSpeed>2.55||!day)greeted=-100;
    const interest=smooth(t-greeted,.1,.8)*(1-smooth(t-greeted,5.4,8));
    function place(kind:Species,id:number,coat:number,px:number,z:number,yaw:number,size:number,motion:number,phase:number,graze:number,look:number){
      const distance=Math.hypot(px-x,z-s),max=46+29*quality;
      if(distance>max)return;
      const y=terrain(px,z);
      if(isWet(y,z))return;
      const slope=Math.atan2(terrain(px-.54*sin(yaw),z+.54*cos(yaw))-terrain(px+.54*sin(yaw),z-.54*cos(yaw)),1.08);
      locate(kind,px,y+species[kind].height*size,z);
      draw.place(px,y,s-z,yaw,slope,size*(1-smooth(distance,max-14,max)));
      animal(draw,kind,id,coat,t,motion,phase,graze,look);
    }
    for(const {mid,side,deer,members,lane} of groups){
      if(Math.abs(mid-s)>90)continue;
      const approach=smooth(riderSpeed,1,10);
      const flank=routeX(mid)+lane+side*8;
      const danger=(.25+.6*approach)*(1-smooth(Math.hypot(flank-x,mid-s),4,deer?24:14));
      for(const a of members){
        if(reset||!a.home){
          let home=routeX(a.along)+a.offset;
          for(let j=0;j<9&&!passable(home,a.along);j++)home+=side*.75;
          a.home=home;a.shift=0;a.speed=0;a.step=a.phase;a.alarm=0;a.heading=a.yaw;
        }
        // The nearest animal reacts first. The rest hear it and hold
        // their heads up as the rider goes by before resuming grazing.
        const px=a.home+side*a.shift,range=Math.hypot(px-x,a.along-s);
        const startled=1-smooth(range,deer?8:3,(deer?16:8)+approach*7);
        const alert=Math.max(startled,danger);
        a.alarm=mix(a.alarm,alert,1-Math.exp(-dt*(alert>a.alarm?6-a.id*.21:.72)));
        const alarm=a.alarm;
        const retreat=1-smooth(range,1,(deer?9:4.5)+5.7*approach);
        const avoid=(deer?9.6:5.1)*Math.max(.56*danger,retreat)*Math.min(1,alarm*2);
        const curious=interest*(1-smooth(range,9,14))*smooth(side*(px-x),2.5,3.8);
        const approachBy=Math.min(deer?1.65:2.8,side*(a.home-x)-(deer?4:3.6));
        const goal=mix(avoid,-Math.max(0,approachBy),curious);
        const rate=T.MathUtils.clamp((goal-a.shift)*2.1,-.62,deer?5.4:2.6);
        a.speed=mix(a.speed,rate,1-Math.exp(-dt*7));
        const shift=a.shift+dt*a.speed;
        if(Math.abs(a.speed)<.001||passable(a.home+side*shift,a.along))a.shift=shift;else a.speed=0;
        a.step+=dt*Math.abs(a.speed)*(deer?3.9:6.7);
        const pace=smooth(Math.abs(a.speed),0,.59);
        const goalYaw=pace>.18?-side*Math.sign(a.speed)*PI*.5:mix(a.yaw,side*PI*.5,curious);
        const diff=goalYaw-a.heading;
        a.heading+=Math.atan2(sin(diff),cos(diff))*(1-Math.exp(-dt*5.6));
        const yaw=a.heading;
        const gaze=.94*alarm*((x-px)*cos(yaw)+(s-a.along)*sin(yaw))/Math.max(.1,range);
        const feed=smooth(sin(t*.67+a.phase),-.94,-.27)*(1-alarm)*(1-curious)*(day?1:.28);
        place(deer?'deer':'sheep',a.id,a.coat,a.home+side*a.shift,a.along,yaw,a.scale,pace,a.step,feed,gaze);
      }
    }
    // A wave invites two horses in from the flanks. The rest keep the
    // original rhythm of the band, even if the rider stops or races ahead.
    if(reset||prior>=2790&&prior<4230&&(s<2790||s>=4230))run=companionship();
    if(s>=2790&&s<4230){
      if(reset||prior<2790||prior>=4230){
        lead=Math.max(2903,s+5);pace=lead-s<22?6.4:0;cycle=0;
      }
      const offset=x-routeX(s);
      paceHerd(run,dt,t,riderSpeed,s>=2890&&s<4060&&Math.abs(offset)<4.4&&Math.abs(lead-s)<25);
      const speed=dt?(s-prior)/dt:pace;
      const target=T.MathUtils.clamp(speed+.38*(s+5-lead),3.2,11.4);
      // Distant horses settle to graze. They break into a canter again
      // when a slower rider catches up.
      pace=mix(pace,target*(1-smooth(lead-s,18,38)),1-Math.exp(-dt*1.86));
      lead+=pace*dt;
      const running=smooth(pace,0,4.5);
      cycle+=(5.9+.564*pace)*running*dt;
      const end=1-smooth(lead,4085,4180),start=smooth(lead,2870,2896);
      if(start*end>.01)for(let i=0;i<6;i++){
        const close=i===0||i===4?run.near:0,side=i===2||i===4?-1:1;
        const base=lead+[-4.9,9,4,3.3,-6,13.1][i]+.93*sin(cycle*.072+i);
        const z=mix(base,s+(i===0?1.45:.63)+.28*sin(1.8*t+i),close);
        const lane=side*(5.1+i%3*2.13+.64*sin(cycle*.082+i*1.39)+3.85*run.scatter);
        const path=routeX(z)+lane,near=1-smooth(Math.hypot(path-x,z-s),.4,5.1);
        const yaw=-Math.atan(routeX(z+.5)-routeX(z-.5)+.073*cos(cycle*.082+i));
        const beside=x+side*(2.87+.16*sin(1.33*t+i));
        const px=mix(path+side*(3.6*near+13*(1-end)),beside,close);
        place('horse',i,herdCoats[i],px,z,yaw,(i===4?.78:.94+.055*sin(i))*start*end,
          running,cycle*(1+.008*i)+i*3.52,(1-running)*smooth(sin(t*.72+i),-.94,-.24),.087*sin(t+i)-side*close*.46);
      }
    }
    if(reset||prior>8305&&prior<=8480&&(s<=8305||s>8480))lamb=stray();
    if(s>8305&&s<=8480){
      const centre=8395,home=routeX(centre);
      if(!dogZ||reset||prior<=8305){
        dogX=home+1.94+3.7*cos(t*.54);dogZ=centre+4.8*sin(t*.54);
        dogHeading=t*.54;dogStep=0;
      }
      const target=guideLamb(lamb,t,dt,calledAt,x,s,riderSpeed,dogX,dogZ);
      const greeting=!target&&t>=calledAt&&t-calledAt<17&&Math.hypot(x-home,s-centre)<25;
      const approach=Math.hypot(x-dogX,s-dogZ);
      const aimX=target?.x??(greeting?x:home+1.94+3.7*cos(t*.54+.5));
      const aimZ=target?.s??(greeting?s:centre+4.8*sin(t*.54+.5));
      const avoid=approach<1.48;
      const desired=avoid?Math.atan2(x-dogX,dogZ-s):Math.atan2(dogX-aimX,aimZ-dogZ);
      const change=desired-dogHeading;
      dogHeading+=Math.atan2(sin(change),cos(change))*(1-Math.exp(-dt*8));
      const stride=avoid?2.3:target?Math.min(4.8,Math.hypot(aimX-dogX,aimZ-dogZ)*3.6):
        greeting?4.3*smooth(approach,1.8,4):2.37;
      // Steer around the fire ring and tents during recall.
      let distance=0;
      for(const turn of [0,.65,-.65,1.27,-1.27,1.71,-1.71]){
        const angle=dogHeading+turn;
        const px=dogX-dt*stride*sin(angle),z=dogZ+dt*stride*cos(angle);
        if(passable(px,z,.1)){
          dogX=px;dogZ=z;distance=dt*stride;break;
        }
      }
      dogStep+=distance*5.1;
      place('dog',0,0x302628,dogX,dogZ,dogHeading,1.18,smooth(stride,0,2.35),
        dogStep,greeting?0:.08,target&&stride<.8?.89*sin(t*2):.31*sin(t*(greeting?4:1)));
      const waiting=lamb.phase==='wait'||lamb.phase==='idle';
      place('sheep',0,cream,fold.x,fold.s,-2.12,1.14,0,0,.2+.18*sin(t*2),.3*sin(t));
      place('sheep',1,0xfff4d6,lamb.x,lamb.s,lamb.heading,.76,lamb.moving?1:0,lamb.step,
        waiting?.2+.19*sin(2*t):lamb.phase==='home'?.65:0,.42*sin(1.76*t));
    }
    last=t;prior=s;
  }
  function snapshot(){
    return {last,prior,pace,lead,cycle,greeted,dogX,dogZ,dogHeading,dogStep,lamb:{...lamb},run:{...run},groups:structuredClone(groups)};
  }
  function restore(saved?:ReturnType<typeof snapshot>){
    if(saved){
      ({last,prior,pace,lead,cycle,greeted,dogX,dogZ,dogHeading,dogStep}=saved);
      groups=structuredClone(saved.groups);lamb={...saved.lamb};run={...saved.run};
    }else{
      last=prior=pace=lead=cycle=dogX=dogZ=dogHeading=dogStep=0;greeted=-100;
      groups=makeGroups();lamb=stray();run=companionship();
    }
  }
  function wave(t:number){
    greeted=t;
    if(prior>=2890&&prior<4060&&run.invited<=run.left&&t-run.left>=2){
      run.invited=t;run.steady=0;
    }
  }
  return Object.assign(update,{snapshot,restore,lamb:()=>lamb,wave,company:()=>run});
}
