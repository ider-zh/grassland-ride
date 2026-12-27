import * as T from 'three';
import {routeX,terrain,fords,landmarks} from './route.js';
import type {AnimalKind,BirdSource,WorldSounds} from './audio/listener.js';
import {wildGeese} from './flock.js';
import {createHerds} from './herds.js';

export type Locate=(kind:AnimalKind,x:number,y:number,s:number)=>void;
export type LocateBird=(source:BirdSource)=>void;
const {sin,cos,PI}=Math,{smoothstep:smooth}=T.MathUtils;
const black=0x251f28,white=0xfff2d0;
const sides=[-1,1];
const thermals=[
  {s:6042,x:routeX(6042)+42,y:50.4,phase:.75},
  {s:6090,x:routeX(6090)+131,y:46.8,phase:3.3}
];
function wingShape(){
  // Fan from the shoulder out through the wrist and separated primaries.
  const rim=[[0,-.09],[.37,-.142],[.68,-.067],[1,.119],[.78,.096],
    [.947,.189],[.735,.161],[.847,.235],[.681,.19],[.698,.24],[.44,.17],[0,.144]];
  const vertices=[],indices=[],colors=[];
  for(const [x,z] of rim){
    vertices.push(x,.094*sin(PI*x),z);
    const shade=x>.68?.39:1;
    colors.push(shade,shade,shade);
  }
  for(let i=1;i<rim.length-1;i++)indices.push(0,i,i+1);
  const g=new T.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();return g;
}

// All moving animals share three dynamic instance buffers. Parts are
// transformed in the torso frame and written directly into their batch.
function batches(scene:T.Scene){
  function batch(geometry:T.BufferGeometry,count:number,wing=false){
    const material=new T.MeshStandardMaterial(wing?{side:T.DoubleSide,vertexColors:true,roughness:.87}:{roughness:.84});
    const m=new T.InstancedMesh(geometry,material,count);
    m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;m.layers.enable(1);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.setColorAt(0,new T.Color());m.instanceColor?.setUsage(T.DynamicDrawUsage);
    m.count=0;scene.add(m);return m;
  }
  const body=batch(new T.IcosahedronGeometry(1,1),864);
  const bone=batch(new T.CylinderGeometry(.62,1.08,1,7),768);
  const wings=batch(wingShape(),96,true);
  const all=[body,bone,wings];
  const frame=new T.Object3D(),part=new T.Object3D(),tint=new T.Color(),up=new T.Vector3(0,1,0),axis=new T.Vector3();
  function stamp(m:T.InstancedMesh,color:number){
    part.updateMatrix();
    m.setMatrixAt(m.count,part.matrix.premultiply(frame.matrix));
    m.setColorAt(m.count++,tint.setHex(color));
  }
  return {
    place(x:number,y:number,z:number,yaw:number,pitch:number,size:number,bank=0){
      frame.position.set(x,y,z);frame.rotation.set(pitch,yaw,bank,'YXZ');frame.scale.setScalar(size);
      frame.updateMatrix();
    },
    oval(color:number,x:number,y:number,z:number,rx:number,ry:number,rz:number,pitch=0,roll=0){
      part.position.set(x,y,z);part.rotation.set(pitch,0,roll);part.scale.set(rx,ry,rz);
      stamp(body,color);
    },
    limb(color:number,x:number,y:number,z:number,ex:number,ey:number,ez:number,r:number){
      axis.set(ex-x,ey-y,ez-z);
      part.position.set((x+ex)*.5,(y+ey)*.5,(z+ez)*.5);
      part.scale.set(r,axis.length()+r*.68,r);
      part.quaternion.setFromUnitVectors(up,axis.normalize());
      stamp(bone,color);
    },
    wing(color:number,side:number,angle:number){
      part.position.set(.027*side,0,0);
      part.rotation.set(0,side<0?PI:0,side*angle,'ZXY');
      part.scale.set(1,1,side);stamp(wings,color);
    },
    flush(){
      for(const m of all){
        m.visible=m.count>0;
        if(!m.visible)continue;
        m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;
      }
    },
    clear(){for(const m of all)m.count=0;}
  };
}

export type WildlifeBatch=ReturnType<typeof batches>;
function bird(draw:WildlifeBatch,angle:number,eagle=false){
  const color=eagle?0x613b27:0xdad9d0;
  draw.oval(color,0,0,0,.082,.081,.296);
  draw.oval(eagle?white:black,0,.041,-.261,.073,.066,.097);
  draw.limb(0xe2ac55,0,.036,-.32,0,.021,-.425,.032);
  draw.oval(eagle?0xab895c:black,0,-.019,.29,.141,.028,.192,.08);
  for(const side of sides)draw.wing(color,side,angle);
}

// The neck uncoils at the surface. The same point at the bill starts
// the ripple in both renderers. Folded wings sit clear of the water.
function waterBird(draw:WildlifeBatch,dip:number,rise:number,flap:number){
  const neck=.18+.085*dip,head=.21-.34*dip-.10*rise;
  const plumage=0xfff6d9,slate=0x3a5060;
  draw.oval(plumage,0,0,0,.125,.114,.31);
  draw.oval(slate,0,.011,.261,.124,.045,.16,.1);
  draw.limb(plumage,0,.025,-.142,0,head,-neck-.10,.068);
  draw.oval(plumage,0,head,-neck-.10,.081,.079,.112);
  draw.oval(slate,0,head+.04,-neck-.083,.082,.055,.102);
  draw.limb(0xfbb64f,0,head-.012,-neck-.18,0,head-.042-.046*dip,-neck-.34,.03);
  for(const side of sides){
    draw.oval(black,side*.075,head+.004,-neck-.134,.015,.017,.015);
    draw.oval(0xc6d4da,side*.088,.036,.062,.067,.085,.249,.08);
    if(rise>.01)draw.wing(plumage,side,flap);
  }
}

function butterflies(draw:WildlifeBatch,t:number,s:number,x:number,quality:number,offset=0){
  const tiles=Math.floor(s/12);
  for(let tile=tiles-1;tile<=tiles+2;tile++){
    for(let i=0;i<9*quality;i++){
      const seed=tile*7.12+i*8.79,u=t*(1.38+.28*sin(seed))+seed;
      const z=tile*12+(i*5.3%12)+.71*sin(u*1.37);
      const px=routeX(z)+offset+sin(seed*2.17)*5.1+1.26*cos(u);
      const size=.098*smooth(9*quality-i,0,1)*(1-smooth(Math.hypot(px-x,z-s),13,22));
      if(!size)continue;
      const y=terrain(px,z)+1.04+.4*sin(u*1.78)+.12*sin(u*7.4);
      const color=[0xffb625,0xfff6c5,0x52ccf8,0xf47a2b][i%4];
      draw.place(px,y,s-z,u,.31*sin(u),size,.43*sin(u*2.34));
      const flap=.54+.87*sin(t*28+seed);
      for(const side of sides){
        const c=side*cos(flap),h=sin(flap);
        draw.oval(color,.49*c,.49*h,0,.495,.047,.483,0,side*flap);
        draw.oval(black,.819*c,.819*h,-.058,.133,.059,.268,0,side*flap);
      }
    }
  }
}
export function createLife(scene:T.Scene){
  const draw=batches(scene),herds=createHerds(draw);
  const hive=landmarks.find(site=>site.id==='hive');
  const roost=(z:number,offset=0)=>({z,offset,ford:fords.includes(z),
    start:null as number|null,quiet:null as number|null,landing:null as number|null});
  const glide=4.2,stagger=.056;
  const roosts=[...fords,1965,2315,2860].map(z=>roost(z));
  for(const site of landmarks)if(site.id==='view')roosts.push(roost(site.s,site.offset));
  let previous=0,lastTime=0,calledAt=-100,sources:WorldSounds={};
  function update(t:number,s:number,x:number,hour:number,quality=1,speed=0,cold=0){
    draw.clear();
    const birds:BirdSource[]=[];
    sources={birds};
    const locate:Locate=(kind,px,y,z)=>{
      const near=sources[kind];
      if(!near||(px-x)**2+(z-s)**2<(near.x-x)**2+(near.z+s)**2)sources[kind]={x:px,y,z:-z};
    };
    const locateBird:LocateBird=source=>{
      birds.push(source);
      // Keep the nearest marker for old inspect tools. Audio uses stable
      // identities, the final camera and all the individual positions.
      locate('bird',source.x,source.y,-source.z);
    };
    herds(t,s,x,hour,quality,speed,calledAt,locate);
    if(hour>5&&hour<20.6){
      wildGeese(draw,locateBird,x,s,t);
      if(s>882&&s<1942&&cold<1){
        const activity=quality*(1-cold);
        butterflies(draw,t,s,x,activity);
        if(hive&&Math.abs(hive.s-s)<30)butterflies(draw,t,s,x,activity,hive.offset);
      }
      for(const site of roosts){
        if(Math.abs(site.z-s)>100||Math.abs(s-previous)>54||t<lastTime)site.start=site.quiet=site.landing=null;
        if(Math.abs(site.z-s)>100)continue;
        const home=routeX(site.z)+site.offset;
        const range=Math.hypot(home-x,site.z-s);
        // A walking horse still flushes the birds on entering the water. A
        // stopped rider can watch them closer without a repeated alarm.
        const danger=site.ford?6+6.25*smooth(speed,.4,1.84)+12.75*smooth(speed,1.9,9):11+14*smooth(speed,0,9);
        if(site.ford&&range>=danger&&range<25&&speed<=2.05)site.quiet??=t;
        else site.quiet=null;
        const calm=site.quiet===null?0:t-site.quiet;
        if(site.start!==null&&t-site.start>24&&range>36)site.start=null;
        // Approach from up the valley and fold the wings at water level.
        // Returning birds have no launch timestamp or second alarm call.
        if(site.start!==null&&t-site.start>13&&calm>5){
          site.start=null;site.landing=t;
        }
        const count=7+6*quality;
        if(site.landing!==null&&t-site.landing>=glide+stagger*count)site.landing=null;
        if(site.start===null&&range<danger){
          const remaining=site.landing===null?0:Math.max(0,glide-(t-site.landing));
          site.start=t-remaining;site.landing=null;
        }
        const returning=site.landing!==null;
        for(let i=0;i<count;i++){
          const phase=i*2.43;
          const u=site.landing!==null?Math.max(0,glide-(t-site.landing)+stagger*i):
            site.start===null?0:Math.max(0,t-site.start-stagger*i);
          if(u>=12)continue;
          const rise=1-Math.exp(-u*2.7);
          const vx=3.66*sin(phase*2)+1.55,vz=4.1+sin(phase);
          const z=site.z+sin(phase)*3.25+u*vz;
          const px=home+cos(phase)*6.4+u*vx;
          const ground=terrain(px,z);
          const perch=Math.max(.01,ground)+(site.ford?.078:.129);
          const y=returning?perch+u*(1.12+.14*u):perch+u*1.8+rise*(1.03+.72*sin(2*u+phase));
          const size=(site.ford?.723:.559)*(1-(returning?smooth(u,glide-1,glide):smooth(u,9,12)));
          if(!size)continue;
          let yaw=site.ford?phase+.27*sin(t*.55+phase)*(1-rise):-.66*sin(phase*2)-.24;
          if(site.ford&&rise>0){
            const turn=Math.atan2(vx,vz)+(returning?0:PI)-yaw;
            yaw+=Math.atan2(sin(turn),cos(turn))*rise;
          }
          const feeding=calm>=2.4&&site.start===null&&u===0;
          const cycle=(2.08*t+phase)%(PI*2);
          const dip=feeding?smooth(calm,2.4,2.92)*smooth(sin(cycle),.35,.96):0;
          if(size>.04){
            const group='roost-'+site.z;
            const activity=site.ford?(u>0?(returning?'landing':'flight'):feeding?'feeding':'alert'):undefined;
            const stamp=dip>.93&&cycle>=1.42&&cycle-2.08*(t-lastTime)<1.42&&ground<=0;
            const ring=stamp?{x:px-.43*sin(yaw),s:z+.43*cos(yaw)}:undefined;
            locateBird({id:group+'-'+i,species:'songbird',group,lift:site.start,airborne:u>0,activity,dip:ring,size,x:px,y,z:-z});
          }
          draw.place(px,y,s-z,yaw,(returning?-.14:.27)*rise,size,.21*cos(2*u+phase)*(site.ford?rise:1));
          const flap=rise*(.22+.86*sin(18*t+phase))-(1-rise)*1.36;
          if(site.ford)waterBird(draw,dip,rise,flap);
          else bird(draw,flap);
        }
      }
      if(s>3980&&s<6440){
        // Fixed thermals along the ridge. The eagle banks into the turn
        // and takes a few wingbeats between glides.
        const centre=Math.floor(s/93);
        for(let i=centre-1;i<=centre+1;i++){
          const u=t*.321+i*3.16,z=93*i+14*cos(u),px=routeX(i*93)+16*sin(u);
          const y=terrain(routeX(i*93),i*93)+10.2+1.64*sin(u*2);
          const size=1.48*(1-smooth(Math.abs(z-s),72,105));
          if(!size)continue;
          if(size>.06)locateBird({id:'ridge-'+i,species:'eagle',group:'ridge-'+i,lift:null,x:px,y,z:-z});
          draw.place(px,y,s-z,-u-PI*.5,.05*cos(2*u),size,-.44);
          bird(draw,.14+.43*sin(t*6.38)*smooth(sin(.91*t+i),.18,.78),true);
        }
        // Seen from above as well as from below. These updrafts sit in
        // the ravine and beyond the eastern lip, clear of both trails.
        for(const lift of thermals){
          const u=.393*t+lift.phase,px=lift.x+16*sin(u),z=lift.s+23*cos(u);
          const distance=Math.hypot(px-x,z-s),size=1.57*(1-smooth(distance,72,108));
          if(!size)continue;
          const vx=16*cos(u),vs=-23*sin(u),r=Math.hypot(vx,vs);
          const y=lift.y+3.42*sin(u)+1.26*sin(2*u);
          if(size>.06)locateBird({id:'thermal-'+lift.s,species:'eagle',group:'thermal-'+lift.s,lift:null,x:px,y,z:-z});
          draw.place(px,y,s-z,Math.atan2(-vx,vs),Math.atan2(3.42*cos(u)+2.52*cos(2*u),r),size,
            -Math.atan(.393**2*16*23/(9.81*r)));
          bird(draw,.105+.056*sin(1.8*u)+.49*sin(t*6.48)*smooth(cos(u),.61,.93),true);
        }
      }
    }
    else for(const site of roosts)site.start=site.quiet=site.landing=null;
    previous=s;lastTime=t;draw.flush();
  }
  function snapshot(){
    return {previous,lastTime,calledAt,roosts:roosts.map(site=>site.start),quiet:roosts.map(site=>site.quiet),
      landing:roosts.map(site=>site.landing),herds:herds.snapshot()};
  }
  function restore(saved?:ReturnType<typeof snapshot>){
    previous=saved?.previous??0;lastTime=saved?.lastTime??0;calledAt=saved?.calledAt??-100;
    roosts.forEach((site,i)=>{site.start=saved?.roosts[i]??null;site.quiet=saved?.quiet[i]??null;site.landing=saved?.landing[i]??null;});
    herds.restore(saved?.herds);sources={};draw.clear();
  }
  return Object.assign(update,{
    callDog(t:number){calledAt=t;},
    calledAt:()=>calledAt,
    lamb:herds.lamb,wave:herds.wave,company:herds.company,
    sources:()=>sources,
    snapshot,restore
  });
}
