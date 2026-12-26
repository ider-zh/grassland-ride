import type {Listener,SoundPoint} from './listener.js'

function position(node:AudioListener|PannerNode,p:SoundPoint,time:number){
  node.positionX.setValueAtTime(p.x,time)
  node.positionY.setValueAtTime(p.y,time)
  node.positionZ.setValueAtTime(p.z,time)
}

export function orient(l:AudioListener,{position:eye,forward,up}:Listener,time:number){
  position(l,eye,time)
  l.forwardX.setValueAtTime(forward.x,time)
  l.forwardY.setValueAtTime(forward.y,time)
  l.forwardZ.setValueAtTime(forward.z,time)
  l.upX.setValueAtTime(up.x,time)
  l.upY.setValueAtTime(up.y,time)
  l.upZ.setValueAtTime(up.z,time)
}

// Gain and distance filtering belong to the source. A panner only turns
// the sound, so the browser never applies a second distance curve.
export function spatialEmitter(ctx:BaseAudioContext,bus:AudioNode,offline:boolean){
  const panner=ctx.createPanner(),low=ctx.createBiquadFilter(),input=ctx.createGain()
  panner.panningModel=offline?'equalpower':'HRTF'
  panner.rolloffFactor=0
  low.type='lowpass'
  low.Q.value=-3
  input.gain.value=0
  input.connect(low).connect(panner).connect(bus)
  let fresh=true
  function move(point:SoundPoint,level:number,hz:number,time:number){
    position(panner,point,time)
    const cutoff=Math.min(ctx.sampleRate*.475,hz)
    if(fresh){
      input.gain.setValueAtTime(level,time)
      low.frequency.setValueAtTime(cutoff,time)
      fresh=false
    }else{
      input.gain.setTargetAtTime(level,time,.045)
      low.frequency.setTargetAtTime(cutoff,time,.068)
    }
  }
  function fade(time:number){
    input.gain.setTargetAtTime(0,time,.035)
  }
  return {input,move,fade}
}
export type SpatialEmitter=ReturnType<typeof spatialEmitter>
