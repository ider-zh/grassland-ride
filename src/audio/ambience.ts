import {campfire} from '../camp.js'
import {projectRoad,sampleRoad} from '../circuit.js'
import {summit,summitBell} from '../highlands.js'
import {byRiver,river} from '../meltwater.js'
import {bells,chimeNotes,chimePost,strikeAt} from '../ridgeline.js'
import {fords,landmarks,routeX,terrain} from '../route.js'
import {random as seeded} from '../seeds.js'
import {airCutoff,clamp,distanceLevel} from './attenuation.js'
import {soundProfile} from './acoustics.js'
import {distance,type SoundPoint,type SoundScene} from './listener.js'
import type {Mixer} from './mixer.js'
import {obstruction} from './occlusion.js'
import type {SpatialEmitter} from './spatial-emitter.js'

const near=(d:number,r:number)=>Math.exp(-((d/r)**2))
const hive=landmarks.find(p=>p.id==='hive')!
const boxes={x:hive.x,y:terrain(hive.x,hive.s)+1,z:-hive.s}
const fire={x:campfire.x,y:terrain(campfire.x,campfire.s)+.69,z:-campfire.s}

// Find the actual banks in world space. On the loop, northing alone can't
// distinguish the glacial stream from the low valley over the other hill.
function bank(eye:SoundPoint,side:number){
  const x=eye.x,s=-eye.z
  const road=projectRoad(x,s)
  if(road&&byRiver(road.at)){
    const at=road.at+side*6,r=river(at),p=sampleRoad(at,r.lane)
    return {point:{x:p.x,y:r.y,z:-p.s},volume:.23*r.fade}
  }
  const small=s<600,centre=small?368:6820,length=small?86:446
  if(Math.abs(s-centre)<length+24){
    const z=Math.max(centre-length,Math.min(centre+length,s+side*6))
    const width=(small?75:78)*Math.sqrt(Math.max(0,1-((z-centre)/length)**2))
    const east=routeX(z)+(small?79:84)
    return {point:{x:Math.max(east-width,Math.min(east+width,x)),y:.08,z:-z},volume:.109}
  }
  const ford=fords.reduce((a,b)=>Math.abs(s-a)<Math.abs(s-b)?a:b)
  const px=x+side*5
  return {point:{x:px,y:.06,z:-ford-2.4*Math.sin((px-routeX(ford))*.13)},volume:x>250?0:.21}
}

export function ambience(mix:Mixer,seed:number){
  let drop=0,buzz=0,chimes=0,bellTime=-1
  const roll=seeded(seed^1284)
  const {loopLevel,tone,rustle}=mix
  const ringing:{at:SoundPoint;voice:SpatialEmitter;end:number}[]=[]
  function position(voice:SpatialEmitter,eye:SoundPoint,p:SoundPoint,radius:number,limit:number){
    const d=distance(eye,p),block=d<limit?obstruction(eye,p):0
    voice.move(p,distanceLevel(d,radius,limit)*(1-.77*block),airCutoff(d)*(1-.68*block),mix.now)
  }

  // Sample the clapper on every physics step, also at 24 fps export.
  function chime({x,s,t,wind,listener}:SoundScene){
    const from=bellTime
    bellTime=t
    if(from<0||from>=t||t-from>.21)return
    const high=x>480,station=high?summitBell.s:bells.station
    if(Math.abs(s-station)>100)return
    const baseX=high?summitBell.x:routeX(bells.station)+bells.offset
    const eye=listener.position
    if(Math.hypot(baseX-eye.x,station+eye.z)>60)return
    const yaw=high?summitBell.yaw:chimePost.yaw,now=mix.now
    for(const n of chimeNotes){
      if(strikeAt(t,n)<=from)continue
      const px=baseX+chimePost.x+Math.cos(yaw)*n.x
      const z=-station+chimePost.z-Math.sin(yaw)*n.x
      const y=(high?terrain(baseX+chimePost.x,station-chimePost.z):terrain(baseX,station))+4-n.length
      const at={x:px,y,z},voice=mix.voice()
      position(voice,eye,at,6,68)
      const level=(.055+.044*wind)*(high?1.26:1)
      tone(now,n.hz,n.hz*.998,2.33,level,voice.input,.006)
      tone(now,n.hz*2.024,n.hz*2.017,1.19,level*.41,voice.input)
      tone(now,n.hz*3.12,n.hz*3.11,.67,level*.16,voice.input)
      ringing.push({at,voice,end:t+2.34})
      chimes++
    }
  }
  function tick(frame:SoundScene,air:number){
    const {t,mark,listener,run,burst,wind,rain,snow,night}=frame
    const now=mix.now,eye=listener.position,p=soundProfile(mark)
    const gust=.74+.17*Math.sin(t*.76)+.09*Math.sin(t*1.387+.5)
    const hush=1-.73*near(Math.hypot(eye.x-summit.x,eye.z+summit.s),29)
    mix.echo(p.echo)
    // Separate weather from apparent wind at the rider's ear.
    const breeze=((.058+.099*wind)*p.wind+(.063*run+.045*burst)*air)*gust*hush
    loopLevel('rush',hush*((.074+.089*wind)*p.wind+(.115*run+.093*burst)*air),undefined,17500,.11)
    loopLevel('airL',air*burst*(.061+.016*Math.sin(t*3.5)),undefined,17500,.09)
    loopLevel('airR',air*burst*(.061+.016*Math.sin(t*3.2+1.8)),undefined,17500,.09)
    loopLevel('wind',breeze)
    loopLevel('windR',breeze*(1.15-.37*Math.sin(t*.24)))
    const canopy=(.015+.036*wind)*(.18+.82*p.leaves)*gust*hush*(1-.62*snow)
    loopLevel('leaves',canopy*(.88+.21*Math.sin(1.42*t)))
    loopLevel('leavesR',canopy*(.97+.26*Math.sin(1.15*t+.68)))
    loopLevel('rain',.103*rain)
    loopLevel('rainR',.095*rain)
    if(rain>.03&&t>=drop){
      const x=eye.x+8*roll()-4,z=eye.z+8*roll()-4,point={x,y:terrain(x,-z)+.1,z}
      const voice=mix.voice()
      position(voice,eye,point,4,14)
      rustle(now,2100+3000*roll(),900,2.2,.11,.08*rain,voice.input,.002)
      drop=t+(.037+.233*roll())/rain
    }
    for(const side of [-1,1]){
      const key=side<0?'':'R'
      const {point,volume}=bank(eye,side)
      const d=distance(eye,point),mask=d<51&&volume?obstruction(eye,point):0
      const water=volume*distanceLevel(d,8,51)*(1-.7*mask)*p.water
      loopLevel('brook'+key,water*(key?.82:1),point,airCutoff(d)*(1-.69*mask))
      const insects=night*p.insects*(1-snow)*(1-.93*rain)*clamp((80-eye.y)/35)
      if(insects>0){
        // Fixed patches of grass stay put as the rider passes them.
        const x=Math.round(eye.x/12)*12+side*7,z=Math.round(eye.z/15)*15+side*5
        const patch={x,y:terrain(x,-z)+.34,z},r=distance(eye,patch)
        loopLevel('cricket'+key,insects*(key?.052:.071)*distanceLevel(r,7,21),patch,airCutoff(r*.53))
      }else loopLevel('cricket'+key,0)
    }
    const r=distance(eye,fire)
    loopLevel('fire',.51*distanceLevel(r,6,46)*(1-(r<46?.73*obstruction(eye,fire):0)),fire,airCutoff(r))
    if(t>=buzz&&distance(eye,boxes)<13&&!night&&rain<.22){
      const voice=mix.voice()
      position(voice,eye,boxes,3,14)
      const hz=183+44*roll()
      tone(now,hz,hz*.86,1.14,.022,voice.input,.23)
      tone(now,hz*2.01,hz*1.7,.97,.009,voice.input,.17)
      buzz=t+.47+roll()*.72
    }
    while(ringing.length&&ringing[0].end<t)ringing.shift()
    for(const {voice,at} of ringing)position(voice,eye,at,6,68)
  }
  return {tick,chime,inspect:()=>({drop,chimes})}
}
