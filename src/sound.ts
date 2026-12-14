import {bells,chimeNotes,chimePost,strikeAt} from './ridgeline.js';
import {summitBell,summit} from './highlands.js';
import {byRiver,river} from './meltwater.js';
import {projectRoad,sampleRoad} from './circuit.js';
import {samples} from './samples.js';
import {random as seeded} from './land.js';
import {campfire} from './camp.js';
import {routeX,fords,isWet,band,terrain} from './route.js';
import {fastRun,sprintEffort} from './sprint.js';

import * as T from 'three';

export interface SoundPoint { x:number; y:number; z:number }
export type WorldSounds=Partial<Record<'bird'|'horse'|'dog'|'sheep'|'deer',SoundPoint>>;
export interface SoundFoot { impact:boolean; fore:boolean; side:number; sole:SoundPoint; stance?:boolean|null }
export interface SoundFrame {
  feet?:readonly SoundFoot[];
  x?:number; hour?:number; rain?:number; snow?:number; wind?:number; water?:boolean;
  yaw?:number; spur?:number; listener?:ReturnType<typeof listenerPose>; sources?:WorldSounds;
}
export function listenerPose(camera:T.Camera,s:number){
  const position=camera.getWorldPosition(new T.Vector3()),rotation=camera.getWorldQuaternion(new T.Quaternion());
  position.z-=s;
  return {position,forward:new T.Vector3(0,0,-1).applyQuaternion(rotation),up:new T.Vector3(0,1,0).applyQuaternion(rotation)};
}

const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const closest=(s:number,points:number[])=>points.reduce((d,p)=>Math.min(d,Math.abs(p-s)),Infinity);
const near=(d:number,r:number)=>Math.exp(-((d/r)**2));
const tune=[0,7,12,14,16,19,21,24,26,28];
// Eight bars in 6/8, with space between the two phrases for the mountain echo.
const air=[
  [4,null,5,6,null,5],[3,null,2,null,null,null],
  [1,null,2,3,4,null],[3,null,null,null,null,null],
  [5,null,6,7,null,8],[6,null,null,5,null,4],
  [3,4,null,2,null,1],[2,null,null,null,null,null]
];
const bass=[0,-5,-3,-5,0,-3,-5,0];

export function soundscape(offline?:OfflineAudioContext,seed=709){
  // Noise, loop offsets and discrete events use separate sequences so MP3
  // decoding order and audio device sample rate cannot change a replay.
  let roll=seeded(seed);
  const random=(a:number,b:number)=>a+roll()*(b-a);
  const beds3D=new Map<string,PannerNode>();
  const active=new Set<AudioScheduledSourceNode>();
  let eventCount=0,signature=0,chimes=0,bellTime=-1;
  let lastSpur=0,spurs=0;
  function track(node:AudioScheduledSourceNode){
    active.add(node);node.onended=()=>active.delete(node);
  }
  let ctx:OfflineAudioContext|AudioContext,decoding:Promise<PromiseSettledResult<void>[]>,clock=0,master:GainNode,world:GainNode,score:GainNode,noise:AudioBuffer,on=false,playing=false,muted=false;
  let breath=0,bird=0,animal=0,drop=0,next=0,beat=0,last=0;
  const clips:Record<string,AudioBuffer>={},beds:Record<string,AudioParam>={};
  function gain(level:number,to:AudioNode){
    const g=ctx.createGain();g.gain.value=level;g.connect(to);return g;
  }
  function pan(x:number,to:AudioNode=world){
    const p=ctx.createStereoPanner();p.pan.value=x;p.connect(to);return p;
  }
  function position(node:AudioListener|PannerNode,p:SoundPoint){
    node.positionX.setValueAtTime(p.x,clock);
    node.positionY.setValueAtTime(p.y,clock);
    node.positionZ.setValueAtTime(p.z,clock);
  }
  function listen({position:eye,forward,up}:ReturnType<typeof listenerPose>){
    const l=ctx.listener;
    position(l,eye);
    l.forwardX.setValueAtTime(forward.x,clock);
    l.forwardY.setValueAtTime(forward.y,clock);
    l.forwardZ.setValueAtTime(forward.z,clock);
    l.upX.setValueAtTime(up.x,clock);
    l.upY.setValueAtTime(up.y,clock);
    l.upZ.setValueAtTime(up.z,clock);
  }
  function emitter(p:SoundPoint,radius:number,target:AudioNode=world){
    const node=ctx.createPanner();
    node.panningModel=offline?'equalpower':'HRTF';
    node.distanceModel='inverse';node.refDistance=radius;node.rolloffFactor=.87;
    position(node,p);node.connect(target);
    return node;
  }
  function filter(type:BiquadFilterType,hz:number,q:number,to:AudioNode){
    const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;f.connect(to);return f;
  }
  function source(buffer:AudioBuffer,rate:number,to:AudioNode){
    const s=ctx.createBufferSource();s.buffer=buffer;s.playbackRate.value=rate;s.connect(to);return s;
  }
  function bed(key:string,buffer:AudioBuffer,rate:number,x:number,target:AudioNode=world){
    const spatial=key==='fire'||key.startsWith('brook')||key.startsWith('cricket');
    const node=spatial?emitter({x:0,y:0,z:0},key==='fire'?6:9,target):undefined;
    if(node)beds3D.set(key,node);
    const g=gain(0,node??pan(x,target)),loop=source(buffer,rate,g);loop.loop=true;
    const offset=seeded(Array.from(key).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),seed))();
    loop.start(0,offset*buffer.duration);beds[key]=g.gain;
  }
  function loopLevel(key:string,level:number,at?:SoundPoint){
    const node=beds3D.get(key);if(node&&at)position(node,at);
    beds[key]?.setTargetAtTime(level,clock,.29);
  }
  async function load(key:string,data:string){
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const buffer=await ctx.decodeAudioData(bytes.buffer);clips[key]=buffer;
    if(key==='wind'||key==='brook'||key==='cricket'){
      bed(key,buffer,.96,-.72);bed(key+'R',buffer,1.037,.72);
    }else if(key==='fire')bed(key,buffer,1,-.37);
  }
  function init(){
    ctx=offline||new AudioContext();
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-9;limiter.knee.value=6;limiter.ratio.value=8;
    limiter.attack.value=.003;limiter.release.value=.16;limiter.connect(ctx.destination);
    master=gain(0,limiter);world=gain(1,master);score=gain(playing?1:0,master);
    // Short reflections for the horse, longer filtered echoes behind the strings.
    for(const [bus,seconds,level,x] of [[world,.093,.063,-.55],[world,.164,.051,.54],[score,.344,.24,-.59],[score,.519,.21,.56]] as const){
      const delay=ctx.createDelay();delay.delayTime.value=seconds;bus.connect(delay);
      const low=filter('lowpass',2700,.6,pan(x,master));delay.connect(gain(level,low));
      if(bus===score)low.connect(gain(.31,delay));
    }
    noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
    const d=noise.getChannelData(0),grain=seeded(seed^32877);
    for(let i=0;i<d.length;i++)d[i]=2*grain()-1;
    bed('rush',noise,.77,0,filter('lowpass',420,.58,world));
    // Near-ear slipstream, decorrelated left and right. The bed fades
    // continuously with speed across consecutive spurs and replay seeks.
    bed('airL',noise,.91,-.88,filter('bandpass',930,.72,world));
    bed('airR',noise,1.06,.88,filter('bandpass',1110,.82,world));
    bed('rain',noise,1,-.71,filter('bandpass',3600,.71,world));
    bed('rainR',noise,.95,.71,filter('bandpass',5200,.83,world));
    // Keep synthesized wind, hoof transients and music available while the
    // embedded recordings decode, including on browsers without MP3 support.
    decoding=Promise.allSettled(Object.entries(samples).map(([key,data])=>load(key,data)));
  }
  function sample(name:string,when:number,volume:number,output:AudioNode,rate=1){
    eventCount++;
    signature=(Math.imul(signature,16777619)^Math.round(rate*1e6)^name.charCodeAt(name.length-1))>>>0;
    if(clips[name]){
      const node=source(clips[name],rate,gain(volume,output));track(node);node.start(when);
    }
  }
  function envelope(when:number,duration:number,attack:number,volume:number,to:AudioNode){
    const g=gain(0,to);
    g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(volume,when+attack);
    g.gain.exponentialRampToValueAtTime(.00001,when+duration);return g;
  }
  function tone(when:number,hz:number,end:number,duration:number,volume:number,x:number|AudioNode,attack=.002,bus=world){
    const osc=ctx.createOscillator();osc.frequency.setValueAtTime(hz,when);
    osc.frequency.exponentialRampToValueAtTime(end,when+duration);
    osc.connect(envelope(when,duration,attack,volume,typeof x==='number'?pan(x,bus):x));
    track(osc);osc.start(when);osc.stop(when+duration);
  }
  function rustle(when:number,hz:number,end:number,q:number,duration:number,volume:number,output:AudioNode,attack=.006){
    const bp=filter('bandpass',hz,q,envelope(when,duration,attack,volume,output));
    bp.frequency.setValueAtTime(hz,when);bp.frequency.exponentialRampToValueAtTime(end,when+duration);
    const src=source(noise,1,bp);track(src);src.start(when,random(0,1.5));src.stop(when+duration);
  }
  // A short metal transient with slightly inharmonic overtones. Schedule a
  // strike once at the first simulation tick after the swinging clapper hits.
  function chime(t:number,s:number,x:number,now:number,wind:number){
    const from=bellTime;bellTime=t;
    if(from<0||from>=t||t-from>.21)return;
    const high=x>480,station=high?summitBell.s:bells.station;
    if(Math.abs(s-station)>54)return;
    const baseX=high?summitBell.x:routeX(bells.station)+bells.offset;
    if(Math.hypot(baseX-x,station-s)>54)return;
    const yaw=high?summitBell.yaw:chimePost.yaw;
    for(const n of chimeNotes){
      if(strikeAt(t,n)<=from)continue;
      const px=baseX+chimePost.x+Math.cos(yaw)*n.x;
      const z=-station+chimePost.z-Math.sin(yaw)*n.x;
      const at=emitter({x:px,z,y:(high?terrain(baseX+chimePost.x,station-chimePost.z):terrain(baseX,station))+4-n.length},6);
      const gain=(.055+.044*wind)*(high?1.26:1);
      tone(now,n.hz,n.hz*.998,2.33,gain,at,.006);
      tone(now,n.hz*2.024,n.hz*2.017,1.19,gain*.41,at);
      tone(now,n.hz*3.12,n.hz*3.11,.67,gain*.16,at);
      chimes++;
    }
  }
  function hoof(f:SoundFoot,now:number,run:number,s:number,water:boolean,snow:number,burst:number){
    const x=f.sole.x,z=-f.sole.z,az=emitter(f.sole,4.7);
    const wet=water||isWet(f.sole.y,z,x),bank=closest(z,fords)<16;
    const road=projectRoad(x,z);
    const grass=(road?.distance??Math.abs(x-routeX(z)))>2.4,pass=!road&&s>=5320&&s<6330;
    const stone=bank||pass,soft=wet||snow>.42||f.sole.y>84;
    const clip=soft?'soft':grass&&!stone?'grass':'dirt';
    const rate=(f.fore?1.03:.91)*(stone&&!soft?1.14:1)*random(.935,1.06);
    const weight=(f.fore?1:.91)*(.76+.31*run+.15*burst);
    sample(clip+(roll()<.5?0:1),now,.47*weight,az,rate);
    // Heel impact, the low body of the step and the displaced surface
    // have different envelopes. Water and powder soften the high transient.
    tone(now,119*rate,47,.148,.178*weight,az);
    rustle(now,soft?540:stone?3100:1600,480,1.7,.078,.122*weight,az,.001);
    if(wet){
      rustle(now+.006,1780,5200,.67,.35,.24*weight,az,.032);
      for(let i=0;i<4;i++){
        const hz=random(430,1400);
        tone(now+random(.038,.18),hz,hz*1.6,.054,.018,az);
      }
    }else if(grass||soft)rustle(now+.009,2400,840,.88,.21,.11*weight,az,.022);
    else if(stone)tone(now+.008,1550*rate,1000,.051,.021*weight,az);
    if(f.fore&&roll()<.32+.22*run){
      const shift=random(.97,1.05);
      rustle(now+.034,660,390,4,.18,.09,az);
      for(const h of [2010,3294])tone(now+random(.037,.066),h*shift,h*shift,.135,.007,az);
    }
  }
  function melody(now:number,run:number,t:number){
    if(!playing)return;
    if(next<t-.2)next=t;
    while(next<t+.17){
      const when=now+Math.max(0,next-t);
      const bar=Math.floor(beat/6)%8,k=beat%6,verse=Math.floor(beat/48)%4;
      const root=146.8324*2**(bass[bar]/12),step=.29-.047*run;
      if(!k){
        for(const ratio of [1,1.498,2.004])tone(when,root*ratio,root*ratio,3.4,.044/ratio,-.06,.54,score);
      }
      const note=air[bar][k];
      if(note!==null){
        const hz=146.8324*2**(tune[note+(verse===2?1:0)]/12);
        const strength=k%3?.043:.065;
        for(const ratio of [1,2.003,3.013,4.027]){
          tone(when,hz*ratio,hz*ratio*.998,2.96/Math.sqrt(ratio),strength/(ratio**1.6),.20,.007,score);
        }
        if(verse%2&&k===0)tone(when,hz*1.001,hz*.997,2.07,.047,-.38,.217,score);
      }
      if(k===3&&verse!==3)tone(when,root*2,root*1.998,1.9,.036,-.32,.014,score);
      next+=step;beat++;
    }
  }
  function gains(paused:boolean){
    muted=paused;
    if(ctx)master.gain.setTargetAtTime(on&&!paused?.82:0,ctx.currentTime,.038);
  }
  return {
    async toggle(paused:boolean){
      if(!ctx)init();
      if(offline)await decoding;else await ctx.resume();
      on=!on;gains(paused);return on;
    },
    gains,
    reset(nextSeed=seed){
      roll=seeded(nextSeed);
      for(const node of active)node.stop();
      active.clear();
      beat=next=breath=bird=animal=drop=last=eventCount=signature=chimes=0;bellTime=-1;
      lastSpur=spurs=0;
      if(ctx){
        clock=ctx.currentTime;
        for(const level of Object.values(beds)){
          level.cancelScheduledValues(clock);level.setValueAtTime(0,clock);
        }
      }
    },
    inspect:()=>({decoded:Object.keys(clips).length,beat,next,breath,bird,animal,drop,last,eventCount,signature,chimes,spurs}),
    music(enabled:boolean){
      playing=enabled;
      if(ctx)score.gain.setTargetAtTime(enabled?1:0,ctx.currentTime,.26);
    },
    tick(impacts:number,speed:number,t:number,s:number,{feet=[],x=routeX(s),hour=8,rain=0,snow=0,wind=.3,water=false,listener,sources={},yaw=0,spur=0}:SoundFrame={},timestamp?:number){
      if(!on||!ctx||muted)return;
      const now=clock=timestamp??ctx.currentTime,run=clamp(speed/fastRun),night=clamp(Math.abs(hour-12)-6.65);
      const burst=sprintEffort(speed);
      const y=terrain(x,s),dx=Math.sin(yaw),dz=Math.cos(yaw);
      listen(listener??{
        position:new T.Vector3(x+5*dx,y+2,-s+5*dz),
        forward:new T.Vector3(-dx,0,-dz),up:new T.Vector3(0,1,0)
      });
      if(impacts)for(const f of feet)if(f.impact)hoof(f,now,run,s,water,snow,burst);
      // The gather lasts several 24 fps movie frames. Trigger once at
      // its leading edge, even when the previous charge is still at peak.
      if(spur<-.18&&lastSpur>=-.18){
        spurs++;
        const saddle=emitter({x,y:y+1.8,z:-s},4.7);
        rustle(now,2100,760,2,.092,.24,saddle,.004);
        tone(now+.016,2140,2030,.113,.022,saddle);
        tone(now+.033,3090,2980,.103,.012,saddle);
        const muzzle=emitter({x:x-1.53*dx,y:y+1.66,z:-s-1.53*dz},5);
        rustle(now+.071,845,207,1.7,.53,.41,muzzle,.102);
        rustle(now+.103,1490,440,1.2,.42,.19,muzzle,.079);
        rustle(now+.08,280,102,.9,.62,.34,pan(-.65),.135);
        rustle(now+.089,303,104,.9,.61,.34,pan(.65),.129);
      }
      lastSpur=spur;
      chime(t,s,x,now,wind);
      melody(now,run,t);
      if(t>=breath){
        const duration=.87-.53*run-.058*burst;
        const muzzle=emitter({x:x-1.35*dx,y:y+1.79,z:-s-1.35*dz},4.3);
        rustle(now,580,264,1.42,duration,.11+.21*run+.055*burst,muzzle,.073);
        rustle(now+.07,890,530,2,duration*.76,.062+.10*run+.038*burst,muzzle,.079);
        breath=t+random(.93,1.08)*(3.4-2.77*Math.sqrt(run)-.135*burst);
      }
      if(t<last)return;
      last=t+.049;
      const gust=.74+.17*Math.sin(t*.76)+.09*Math.sin(t*1.387+.5);
      const road=projectRoad(x,s),brook=road&&byRiver(road.at)?river(road.at):undefined;
      const stream=water?1:brook&&road?brook.fade*near(road.offset-brook.lane,28):x>250?0:near(closest(s,fords),24);
      const lake=band(s,6350,7320,120)*clamp(1+(x-routeX(s))/40)*clamp((280-x)/90);
      const hush=1-.73*near(Math.hypot(x-summit.x,s-summit.s),29);
      const breeze=(.058+.099*wind+.063*run+.045*burst)*gust*hush;
      loopLevel('rush',hush*(.074+.115*run+.089*wind+.093*burst));
      loopLevel('airL',burst*(.054+.014*Math.sin(t*3.5)));
      loopLevel('airR',burst*(.054+.014*Math.sin(t*3.2+1.8)));
      loopLevel('wind',breeze);loopLevel('windR',breeze*(1.15-.37*Math.sin(t*.24)));
      const ford=fords.reduce((a,b)=>Math.abs(s-a)<Math.abs(s-b)?a:b);
      for(const side of [-1,1]){
        const key=side<0?'':'R',bankX=x+side*5;
        const waterX=lake>stream?routeX(s)+12:bankX;
        const waterS=lake>stream?s+side*7:ford+2.4*Math.sin((bankX-routeX(ford))*.13);
        const eddy=brook&&road?sampleRoad(road.at+side*6,brook.lane):null;
        loopLevel('brook'+key,key?.192*stream+.116*lake:.25*stream+.022*lake,
          eddy&&brook?{x:eddy.x,y:brook.y,z:-eddy.s}:{x:waterX,y:.06,z:-waterS});
        loopLevel('cricket'+key,night*(key?.057:.086)*(1-snow)*clamp((80-y)/35),
          {x:bankX,y:terrain(bankX,s)+.34,z:-s});
      }
      loopLevel('fire',.51*near(s-campfire.s,67),
        {x:campfire.x,y:terrain(campfire.x,campfire.s)+.69,z:-campfire.s});
      loopLevel('rain',.103*rain);loopLevel('rainR',.095*rain);
      if(rain>.03&&t>=drop){
        rustle(now,random(2100,5100),900,2.2,.11,.08*rain,emitter({x:x+random(-4,4),y:y+.1,z:-s+random(-4,4)},4),.002);
        drop=t+random(.037,.27)/rain;
      }
      if(t>=bird){
        const spot=sources.bird??{x:x+random(-13,13),y:y+random(3,9),z:-s+random(-11,11)};
        sample('bird'+Math.floor(roll()*3),now,.22*(1-night)*(1-.87*rain)*(1-snow),
          emitter(spot,9),random(.82,1.13));
        bird=t+random(3.78,10.84);
      }
      if(t>=animal){
        if(sources.sheep){
          sample('sheep',now,.23,emitter(sources.sheep,8),random(.85,1.16));animal=t+random(6,14);
        }else if(sources.dog){
          sample('dog',now,.125,emitter(sources.dog,6),random(.84,1.03));animal=t+random(10,18);
        }else if(sources.horse||sources.deer){
          const horse=sources.horse,spot=horse??sources.deer;
          if(!spot)return;
          const output=emitter(spot,7);
          for(let i=0;i<(horse?10:3);i++)
            sample('grass'+i%2,now+.137*i+random(0,.054),random(.045,.086),output,random(.73,1.01));
          animal=t+random(4,7);
        }
      }
    }
  };
}
