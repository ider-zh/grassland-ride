import {samples} from '../samples.js'
import {random as seeded} from '../seeds.js'
import type {Listener,SoundPoint} from './listener.js'
import {orient,spatialEmitter} from './spatial-emitter.js'

// Every random sequence has one purpose. Missing a bird or decoding a
// different clip first must never change the next footfall.
export function createMixer(ctx:BaseAudioContext,offline:boolean,seed:number,playing:boolean){
  let now=0,signature=0,eventCount=0,grain=seeded(seed^3091)
  const clips:Record<string,AudioBuffer>={}
  const active=new Set<AudioScheduledSourceNode>()
  const beds=new Map<string,{volume:AudioParam,at?:ReturnType<typeof spatialEmitter>}>()

  function gain(level:number,to:AudioNode){
    const g=ctx.createGain()
    g.gain.value=level
    g.connect(to)
    return g
  }
  function pan(x:number,to:AudioNode){
    const p=ctx.createStereoPanner()
    p.pan.value=x
    p.connect(to)
    return p
  }
  function filter(type:BiquadFilterType,hz:number,q:number,to:AudioNode){
    const f=ctx.createBiquadFilter()
    f.type=type
    f.frequency.value=hz
    f.Q.value=q
    f.connect(to)
    return f
  }
  function source(buffer:AudioBuffer,rate:number,to:AudioNode){
    const s=ctx.createBufferSource()
    s.buffer=buffer
    s.playbackRate.value=rate
    s.connect(to)
    return s
  }
  function track(node:AudioScheduledSourceNode){
    active.add(node)
    node.onended=()=>active.delete(node)
  }

  const limiter=ctx.createDynamicsCompressor()
  limiter.threshold.value=-9
  limiter.knee.value=6
  limiter.ratio.value=8
  limiter.attack.value=.003
  limiter.release.value=.16
  limiter.connect(ctx.destination)
  const master=gain(0,limiter),world=gain(1,master),score=gain(playing?1:0,master)
  // Music keeps its own space. Reflections of point sources vary with the
  // valley, while rain and wind stay diffuse and don't feed the echo.
  const reflections=gain(0,master)
  for(const [bus,seconds,level,x] of [[world,.093,.066,-.55],[world,.164,.054,.54],
    [world,.292,.03,-.22],[score,.344,.24,-.59],[score,.519,.21,.56]] as const){
    const delay=ctx.createDelay()
    delay.delayTime.value=seconds
    bus.connect(delay)
    const low=filter('lowpass',2700,.6,pan(x,bus===score?master:reflections))
    delay.connect(gain(level,low))
    if(bus===score)low.connect(gain(.31,delay))
  }
  function voice(){return spatialEmitter(ctx,world,offline)}
  function bed(key:string,buffer:AudioBuffer,rate:number,x:number,target:AudioNode=master,spatial=false){
    const at=spatial?voice():undefined
    const g=gain(0,at?.input??pan(x,target)),loop=source(buffer,rate,g)
    loop.loop=true
    const offset=seeded(Array.from(key).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),seed))()
    loop.start(0,offset*buffer.duration)
    beds.set(key,{volume:g.gain,at})
  }
  function loopLevel(key:string,level:number,at?:SoundPoint,hz=17500,slew=.23){
    const bed=beds.get(key)
    if(!bed)return
    if(at)bed.at?.move(at,1,hz,now)
    bed.volume.setTargetAtTime(level,now,slew)
  }
  const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
  const d=noise.getChannelData(0),noiseSeed=seeded(seed^32877)
  for(let i=0;i<d.length;i++)d[i]=2*noiseSeed()-1
  for(const [key,rate,x,kind,hz,q] of [
    ['rush',.77,0,'lowpass',420,.58],['airL',.91,-.88,'bandpass',930,.72],
    ['airR',1.06,.88,'bandpass',1110,.82],['rain',1,-.71,'bandpass',3600,.71],
    ['rainR',.95,.71,'bandpass',5200,.83],['leaves',.82,-.8,'bandpass',2290,.53],
    ['leavesR',1.13,.8,'bandpass',3170,.8]
  ] as const)bed(key,noise,rate,x,filter(kind,hz,q,master))

  async function load(key:string,data:string){
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    const buffer=await ctx.decodeAudioData(bytes.buffer)
    clips[key]=buffer
    if(key==='wind'||key==='brook'||key==='cricket'){
      const local=key!=='wind'
      bed(key,buffer,.96,-.72,master,local)
      bed(key+'R',buffer,1.037,.72,master,local)
    }else if(key==='fire')bed(key,buffer,1,0,master,true)
  }
  // Synthesized impacts and the score also work during decode or without MP3.
  const decoding=Promise.allSettled(Object.entries(samples).map(([key,data])=>load(key,data)))

  function sample(name:string,when:number,volume:number,output:AudioNode,rate=1,offset=0){
    eventCount++
    for(const c of name)signature=(Math.imul(signature,16777619)^c.charCodeAt(0))>>>0
    signature=(signature^Math.round(rate*1e6))>>>0
    const clip=clips[name]
    if(!clip)return 0
    const node=source(clip,rate,gain(volume,output))
    track(node)
    node.start(when,offset)
    return (clip.duration-offset)/rate
  }
  function envelope(when:number,duration:number,attack:number,volume:number,to:AudioNode){
    const g=gain(0,to)
    g.gain.setValueAtTime(0,when)
    g.gain.linearRampToValueAtTime(volume,when+attack)
    g.gain.exponentialRampToValueAtTime(.00001,when+duration)
    return g
  }
  function tone(when:number,hz:number,end:number,duration:number,volume:number,x:number|AudioNode,attack=.002,bus=world){
    if(volume<=0)return
    const osc=ctx.createOscillator()
    osc.frequency.setValueAtTime(hz,when)
    osc.frequency.exponentialRampToValueAtTime(end,when+duration)
    osc.connect(envelope(when,duration,attack,volume,typeof x==='number'?pan(x,bus):x))
    track(osc)
    osc.start(when)
    osc.stop(when+duration)
  }
  function rustle(when:number,hz:number,end:number,q:number,duration:number,volume:number,output:AudioNode,attack=.006){
    if(volume<=0)return
    const bp=filter('bandpass',hz,q,envelope(when,duration,attack,volume,output))
    bp.frequency.setValueAtTime(hz,when)
    bp.frequency.exponentialRampToValueAtTime(end,when+duration)
    const src=source(noise,1,bp)
    track(src)
    src.start(when,grain()*1.5)
    src.stop(when+duration)
  }
  function reset(nextSeed:number){
    now=ctx.currentTime
    grain=seeded(nextSeed^3091)
    for(const node of active)node.stop(now)
    active.clear()
    eventCount=signature=0
    for(const {volume} of beds.values()){
      volume.cancelScheduledValues(now)
      volume.setValueAtTime(0,now)
    }
  }
  return {
    get now(){return now},decoding,voice,gain,loopLevel,sample,tone,rustle,reset,score,
    listen(listener:Listener,time=ctx.currentTime){now=time;orient(ctx.listener,listener,time)},
    echo(level:number){reflections.gain.setTargetAtTime(level,now,.35)},
    music(enabled:boolean){score.gain.setTargetAtTime(enabled?1:0,ctx.currentTime,.26)},
    mute(muted:boolean){master.gain.setTargetAtTime(muted?0:.82,ctx.currentTime,.038)},
    inspect:()=>({decoded:Object.keys(clips).length,signature,eventCount})
  }
}
export type Mixer=ReturnType<typeof createMixer>
