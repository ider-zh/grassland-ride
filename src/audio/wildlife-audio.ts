import {random as seeded} from '../seeds.js'
import {airCutoff,distanceLevel,clamp} from './attenuation.js'
import {distance,type BirdSource,type BirdSpecies,type SoundScene} from './listener.js'
import type {Mixer} from './mixer.js'
import type {SpatialEmitter} from './spatial-emitter.js'
import {framing,obstruction} from './occlusion.js'

const species={
  songbird:{clip:'bird',count:3,radius:8,limit:25,volume:.19,min:11,spread:9,offset:.34},
  eagle:{clip:'eagle',count:2,radius:16,limit:80,volume:.14,min:19,spread:14,offset:.07},
  goose:{clip:'goose',count:2,radius:19,limit:100,volume:.24,min:13,spread:10,offset:.04}
}
type Ground='sheep'|'dog'|'horse'|'deer'
const animals:Record<Ground,number>={dog:6,sheep:8,horse:7,deer:7}
interface Flight {id:string;end:number;voice:SpatialEmitter}
interface Herd {kind:Ground;end:number;voice:SpatialEmitter}

function audibility(frame:SoundScene,p:BirdSource){
  const {listener,hour,rain,snow}=frame
  if(hour<=5||hour>=20.6)return 0
  const d=distance(listener.position,p),type=species[p.species]
  const limit=p.lift===null?type.limit:35
  if(d>=limit)return 0
  const weather=clamp(1-1.18*rain-1.45*snow)
  return weather*distanceLevel(d,type.radius,limit)*framing(listener,p)
}

export function wildlifeAudio(mix:Mixer,seed:number){
  const roll=seeded(seed^1093),land=seeded(seed^8759)
  const calls:Record<BirdSpecies,number>={songbird:0,eagle:0,goose:0}
  const ready={...calls}
  const lastLift=new Map<string,number>()
  let flight:Flight|undefined,herd:Herd|undefined
  let bird=0,animal=0,flushes=0
  let lastCall:{id:string;species:BirdSpecies;time:number;distance:number}|undefined

  function follow(voice:SpatialEmitter,p:BirdSource,frame:SoundScene){
    const eye=frame.listener.position,d=distance(eye,p)
    const level=audibility(frame,p),block=level>0?obstruction(eye,p):0
    voice.move(p,level*(1-.86*block),airCutoff(d*.39)*(1-.82*block),mix.now)
  }
  function birds(frame:SoundScene){
    const {t,listener,sources}=frame,flock=sources.birds??[]
    if(flight){
      const id=flight.id
      const subject=flock.find(p=>p.id===id)
      if(!subject||t>=flight.end){
        flight.voice.fade(mix.now)
        flight=undefined
      }else follow(flight.voice,subject,frame)
    }
    if(!flock.length)return
    // One bird leads an encounter. A new takeoff can interrupt the long
    // interval between songs, but never plays a call per individual.
    let best:BirdSource|undefined,score=0,launch=false
    for(const p of flock){
      const fresh=p.lift!==null&&t>=p.lift&&t-p.lift<.32&&lastLift.get(p.group)!==p.lift
      if(!fresh&&(t<bird||t<ready[p.species]||flight))continue
      const value=audibility(frame,p)
      if(value<(fresh?.026:.085))continue
      // At the instant of takeoff, anchor wingbeats to a bird that
      // has actually left its perch, even if a later bird is closer.
      if(fresh&&p.airborne===false)continue
      const rank=value+(fresh?2:0)
      if(rank>score){best=p;score=rank;launch=fresh}
    }
    if(!best)return
    const p=best,kind=p.species,settings=species[kind]
    if(obstruction(listener.position,p)>.92)return
    if(launch&&p.lift!==null)lastLift.set(p.group,p.lift)
    const voice=mix.voice()
    follow(voice,p,frame)
    const now=mix.now
    let length=0
    if(launch){
      // A short, accelerating flurry. Nothing loops while the birds glide.
      flushes++
      for(const [i,delay] of [0,.133,.249,.353,.45].entries()){
        const n=now+delay
        mix.rustle(n,920+roll()*360,260,1.14,.165,.44-i*.055,voice.input,.031)
        mix.rustle(n+.021,3450,870,.72,.135,.165-i*.021,voice.input,.018)
      }
      length=.64
    }
    if(!flight){
      const index=Math.floor(roll()*settings.count),rate=.926+.142*roll()
      const wait=launch?.061:0
      length=Math.max(length,wait+mix.sample(settings.clip+index,now+wait,settings.volume,voice.input,rate,settings.offset))
      calls[kind]++
      lastCall={id:p.id,species:kind,time:t,distance:distance(listener.position,p)}
      ready[kind]=t+settings.min+roll()*settings.spread
      bird=t+4.2+roll()*3.6
    }else flight.voice.fade(now)
    flight={voice,id:p.id,end:t+length}
  }
  function ground(frame:SoundScene){
    const {sources,t,listener}=frame,eye=listener.position
    if(!herd&&t>=animal){
      let kind:Ground|undefined,range=48
      for(const k of ['dog','sheep','horse','deer'] as const){
        const p=sources[k]
        if(!p)continue
        const d=distance(p,eye)
        if(d<range){kind=k;range=d}
      }
      if(!kind)return
      const voice=mix.voice(),now=mix.now
      let length=0
      if(kind==='sheep'||kind==='dog'){
        const sheep=kind==='sheep'
        length=mix.sample(kind,now,sheep?.23:.125,voice.input,sheep?.85+.31*land():.84+.19*land())
        animal=t+(sheep?6:10)+8*land()
      }else{
        for(let i=0;i<(kind==='horse'?10:3);i++){
          const wait=.137*i+land()*.054
          length=wait+mix.sample('grass'+i%2,now+wait,.045+.041*land(),voice.input,.73+.28*land())
        }
        animal=t+4+3*land()
      }
      herd={kind,voice,end:t+length}
    }
    if(!herd)return
    const p=sources[herd.kind]
    if(!p||t>=herd.end){herd.voice.fade(mix.now);herd=undefined;return}
    const d=distance(p,eye),block=obstruction(eye,p)
    herd.voice.move(p,distanceLevel(d,animals[herd.kind],52)*(1-.73*block),airCutoff(d)*(1-.63*block),mix.now)
  }
  return {
    tick(frame:SoundScene){birds(frame);ground(frame)},
    inspect:()=>({calls:{...calls},lastCall,flushes,bird,animal})
  }
}
