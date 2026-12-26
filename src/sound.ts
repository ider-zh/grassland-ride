import {createMixer,type Mixer} from './audio/mixer.js'
import {horseAudio} from './audio/horse-audio.js'
import {wildlifeAudio} from './audio/wildlife-audio.js'
import {ambience} from './audio/ambience.js'
import {createScore} from './audio/score.js'
import type {SoundFrame,SoundScene} from './audio/listener.js'
import {clamp} from './audio/attenuation.js'
import {routeX,terrain} from './route.js'
import {fastRun,sprintEffort} from './sprint.js'

export {listenerPose} from './audio/listener.js'
export type {SoundPoint,WorldSounds,SoundFrame,SoundFoot,BirdSource} from './audio/listener.js'

function createScene(mix:Mixer,seed:number){
  const horse=horseAudio(mix,seed),score=createScore(mix)
  const wildlife=wildlifeAudio(mix,seed),environment=ambience(mix,seed)
  let last=-1
  function tick(frame:SoundScene,impacts:number,playing:boolean){
    const air=horse.tick(frame,impacts)
    environment.chime(frame)
    if(frame.t>=last){
      last=frame.t+.049
      environment.tick(frame,air)
      wildlife.tick(frame)
    }
    if(playing)score.melody(mix.now,frame.run,frame.t)
  }
  return {tick,inspect:()=>({...mix.inspect(),...score.inspect(),...horse.inspect(),...wildlife.inspect(),...environment.inspect(),last})}
}

// Real-time riding and audio tests share all emitters and their clocks.
// Defer device creation until the first user gesture.
export function soundscape(offline?:OfflineAudioContext,seed=709){
  let mix:Mixer|undefined,scene:ReturnType<typeof createScene>|undefined
  let live:AudioContext|undefined,on=false,muted=false,playing=false
  function gains(paused:boolean){
    muted=paused
    mix?.mute(!on||muted)
  }
  return {
    async toggle(paused:boolean){
      if(!mix){
        if(!offline)live=new AudioContext()
        mix=createMixer(offline??live!,!!offline,seed,playing)
        scene=createScene(mix,seed)
      }
      if(live)await live.resume()
      await mix.decoding
      on=!on
      gains(paused)
      return on
    },
    gains,
    reset(nextSeed=seed){
      seed=nextSeed
      if(mix){mix.reset(seed);scene=createScene(mix,seed)}
    },
    inspect:()=>scene?.inspect()??{eventCount:0,signature:0,decoded:0,contacts:0,spurs:0},
    music(enabled:boolean){
      playing=enabled
      mix?.music(enabled)
    },
    tick(impacts:number,speed:number,t:number,s:number,frame:SoundFrame={},timestamp?:number){
      if(!on||!mix||!scene||muted)return
      const {feet=[],x=routeX(s),hour=8,rain=0,snow=0,wind=.3,water=false,
        sources={},yaw=0,spur=0,mark=s}=frame
      const y=terrain(x,s),dx=Math.sin(yaw),dz=Math.cos(yaw)
      const listener=frame.listener??{
        position:{x:x+5*dx,y:y+2,z:-s+5*dz},forward:{x:-dx,y:0,z:-dz},up:{x:0,y:1,z:0}
      }
      mix.listen(listener,timestamp)
      scene.tick({t,s,x,y,feet,hour,rain,snow,wind,water,sources,yaw,spur,mark,listener,
        speed,run:clamp(speed/fastRun),burst:sprintEffort(speed),night:clamp(Math.abs(hour-12)-6.65)},impacts,playing)
    }
  }
}
