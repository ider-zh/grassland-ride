import {projectRoad} from '../circuit.js'
import {routeX,fords,isWet} from '../route.js'
import {random as seeded} from '../seeds.js'
import {airCutoff,horseLevel} from './attenuation.js'
import {distance,type SoundFoot,type SoundPoint,type SoundScene} from './listener.js'
import {obstruction} from './occlusion.js'
import type {Mixer} from './mixer.js'

// The pressure wave and the shoe strike share one point, but behave
// differently with distance. The muzzle and tack travel with the horse.
export function horseAudio(mix:Mixer,seed:number){
  const {sample,tone,rustle}=mix
  const roll=seeded(seed),breathing=seeded(seed^5407)
  const random=(a:number,b:number)=>a+roll()*(b-a)
  const muzzle=mix.voice(),saddle=mix.voice()
  let breath=0,lastSpur=0,spurs=0,contacts=0,splashes=0,lastHoof=0,air=0
  let previous:{point:SoundPoint;range:number;t:number}|undefined

  function hoof(f:SoundFoot,frame:SoundScene,shift:number,seatDistance:number){
    const {s,run,burst,snow,listener}=frame
    const d=distance(listener.position,f.sole),now=mix.now
    contacts++
    lastHoof=d
    if(d>=60)return
    const x=f.sole.x,z=-f.sole.z
    const wet=isWet(f.sole.y,z,x),bank=fords.some(v=>Math.abs(v-z)<16)
    const road=projectRoad(x,z)
    const grass=(road?.distance??Math.abs(x-routeX(z)))>2.4,pass=!road&&s>=5320&&s<6330
    const stone=bank||pass,soft=wet||snow>.42||f.sole.y>84
    const clip=soft?'soft':grass&&!stone?'grass':'dirt'
    const rate=(f.fore?1.03:.91)*(stone&&!soft?1.14:1)*random(.935,1.06)*shift
    const weight=(f.fore?1:.91)*(.76+.31*run+.15*burst)
    const block=obstruction(listener.position,f.sole),patch=mix.voice()
    patch.move(f.sole,1-.74*block,airCutoff(d)*(1-.76*block),now)
    const az=mix.gain(horseLevel('hoof',d),patch.input)
    sample(clip+(roll()<.5?0:1),now,.47*weight,az,rate)
    tone(now,119*rate,47,.148,.178*weight*horseLevel('body',d),patch.input)
    rustle(now,soft?540:stone?3100:1600,480,1.7,.078,.122*weight,az,.001)
    if(wet){
      splashes++
      const depth=Math.min(1,Math.max(0,(.035-f.sole.y)/.18))
      rustle(now+.006,1780,5200,.67,.23+.12*depth,(.12+.12*depth)*weight,az,.032)
      for(let i=0;i<4;i++){
        const hz=random(430,1400)
        tone(now+random(.038,.18),hz,hz*1.6,.054,.018,az)
      }
    }else if(grass||soft)rustle(now+.009,2400,840,.88,.21,.11*weight,az,.022)
    else if(stone)tone(now+.008,1550*rate,1000,.051,.021*weight,az)
    // The tack answers the front leg load after the hoof hits the ground.
    if(f.fore&&roll()<.32+.22*run){
      const pitch=random(.97,1.05),metal=horseLevel('metal',seatDistance)
      const cloth=horseLevel('cloth',seatDistance),leather=horseLevel('tack',seatDistance)
      rustle(now+.034,660,390,4,.18,.14*leather,saddle.input)
      rustle(now+.067,1480,970,.8,.24,(.03+.052*run)*cloth,saddle.input,.034)
      for(const h of [2010,3294])tone(now+random(.037,.066),h*pitch,h*pitch,.135,.012*metal,saddle.input)
    }
  }

  function tick(frame:SoundScene,impacts:number){
    const {x,y,s,yaw,t,speed,run,burst,listener,feet,spur}=frame,now=mix.now
    const seat={x,y:y+1.8,z:-s}
    const mouth={x:x-1.43*Math.sin(yaw),y:y+1.72,z:-s-1.43*Math.cos(yaw)}
    const eye=listener.position,range=distance(eye,seat),nose=distance(eye,mouth)
    const block=obstruction(eye,seat)
    saddle.move(seat,1-.7*block,airCutoff(range)*(1-.7*block),now)
    muzzle.move(mouth,horseLevel('breath',nose)*(1-.7*block),airCutoff(nose)*(1-.7*block),now)
    air=horseLevel('air',range)*(1-.72*block)
    // A fixed roadside camera hears a slight pass-by. No pitch bend on
    // camera cuts, scrolling, orbiting or a moving chase camera.
    let shift=1
    if(previous&&speed>6){
      const dt=t-previous.t
      if(dt>0&&dt<.12&&distance(eye,previous.point)<dt*.55){
        const closing=(previous.range-range)/dt
        if(Math.abs(closing)<23)shift+=Math.max(-.034,Math.min(.034,closing/343))
      }
    }
    previous={range,point:eye,t}
    if(impacts)for(const f of feet)if(f.impact)hoof(f,frame,shift,range)
    if(spur<-.18&&lastSpur>=-.18){
      spurs++
      const metal=horseLevel('metal',range)
      rustle(now,2100,760,2,.092,.36*horseLevel('tack',range),saddle.input,.004)
      tone(now+.016,2140,2030,.113,.034*metal,saddle.input)
      tone(now+.033,3090,2980,.103,.021*metal,saddle.input)
      rustle(now+.071,845,207,1.7,.53,.76,muzzle.input,.102)
      rustle(now+.103,1490,440,1.2,.42,.34,muzzle.input,.079)
      rustle(now+.08,280,102,.9,.62,.63*air,saddle.input,.135)
    }
    lastSpur=spur
    if(t>=breath){
      const duration=.87-.53*run-.058*burst
      rustle(now,580,264,1.42,duration,.145+.29*run+.087*burst,muzzle.input,.073)
      rustle(now+.07,890,530,2,duration*.76,.085+.14*run+.055*burst,muzzle.input,.079)
      breath=t+(.93+.15*breathing())*(3.4-2.77*Math.sqrt(run)-.135*burst)
    }
    return air
  }
  return {tick,inspect:()=>({breath,spurs,contacts,splashes,lastHoof,air})}
}
