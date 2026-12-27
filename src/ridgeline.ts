import {MathUtils} from 'three'

const {smoothstep:smooth,lerp}=MathUtils
export const crest={at:5880,name:'云海山脊',place:'踏过云海，循风铃声向东',hour:17.95,sky:'ridge',accent:'#ea9459'} as const

// Survey points are [station, elevation, longitudinal grade]. Sharing the
// tangent at either end of each reach keeps the horse's pitch continuous.
const profile=[
  [5730,10.36,.043],[5770,17.7,.264],[5860,42.9,.25],[5916,52.6,0],
  [5970,49.9,0],[6042,56.8,0],[6105,54.7,-.042],[6160,49.9,-.19],
  [6240,29.3,-.30],[6310,11.7,-.24],[6350,3.6,-.146]
]
function spine(s:number){
  let i=0
  while(i<profile.length-2&&s>profile[i+1][0])i++
  const [a,h,m]=profile[i], [b,k,n]=profile[i+1],d=b-a,u=(s-a)/d
  return lerp(h,k,u*u*(3-2*u))+d*u*(1-u)*(m*(1-u)-n*u)
}
export function exposure(s:number){
  return smooth(s,5788,5880)*(1-smooth(s,6200,6320))
}

export const bells={station:6080,offset:92}
export const branchReach=145
export const forkOpen=(s:number)=>s>=crest.at&&s<bells.station-branchReach

// Flags hang from the side of the trail. Ordinary riders can stay in
// the middle. Only the optional challenge interprets taps as lane changes.
export const flagGates=[{s:5970,side:-1},{s:6010,side:1},{s:6050,side:-1}]
export const gateLane=2.25,gateWidth=1.44
export const overlook={at:6101,offset:6.3,end:6120}
export function ribbonLane(s:number){
  return overlook.offset*smooth(s,6086,6099)*(1-smooth(s,6104,overlook.end))
}
export function startFlags(){return {target:0,lane:0,slope:0,next:0,hits:0,lastHit:false}}
export type Flags=ReturnType<typeof startFlags>
export function crossFlags(run:Flags,s:number,next:number,steer:number){
  const gate=flagGates[run.next]
  if(!gate)run.target=0
  else if(steer)run.target=Math.sign(steer)*gateLane
  // A critically damped lane change in travelled metres, independent of
  // framerate or gait. At rest a tap only sets intent.
  const ds=next-s,w=.42,decay=Math.exp(-w*ds),delta=run.lane-run.target
  const before=run.lane,v=run.slope+w*delta
  run.lane=run.target+(delta+v*ds)*decay
  run.slope=(run.slope-w*v*ds)*decay
  if(gate&&s<gate.s&&next>=gate.s){
    const crossing=lerp(before,run.lane,(gate.s-s)/ds)
    run.lastHit=Math.abs(crossing-gate.side*gateLane)<gateWidth
    if(run.lastHit)run.hits++
    run.next++
  }
}

function shelf(dx:number,lane:number){
  const outer=Math.abs(dx-lane)
  const outlook=5*smooth(lane,71,91)
  return Math.min(Math.abs(dx),Math.max(0,outer-outlook))
}

// Stop before the lip. Leave room for a turn in place, the forefeet
// reaching forward and the interpolation error of the terrain mesh.
export function beyondEdge(s:number,dx:number,lane:number){
  if(s<=5788||s>=6320)return false
  return shelf(dx,lane)>5.3+1.15*Math.sin(.069*s)+160*(1-smooth(exposure(s),0,.34))**3
}

export function ridgeHeight(s:number,dx:number,base:number,lane:number){
  if(s<=5730||s>=6350)return base
  let crown=spine(s)
  // The outgoing path from the old flags starts on a level plinth. Keep it
  // there while the main trail climbs the cliffs below.
  if(lane<0&&s<5820){
    const plinth=(1-smooth(Math.abs(dx-lane),11,29))*(1-smooth(s,5778,5820))
    crown=lerp(crown,29,plinth)
  }
  // The eastern spur dips below the main skyline, then rises to the bells.
  if(lane>0){
    const recess=9.5+3.8*Math.sin((s-5950)*.041)
    crown-=recess*smooth(lane,16,88)*smooth(dx/lane,.23,.8)
  }
  // Open the flanks after the flags. The path passes over a succession of
  // shoulders, then the two rock faces sink back below the lake approach.
  const d=shelf(dx,lane)
  const rough=Math.sin(.12*s+dx*.16)+.42*Math.sin(.37*s-dx*.38)
  const shoulder=7.25+1.38*Math.sin(.069*s)+.61*rough
  const drop=smooth(d,shoulder,shoulder+22+3*rough)
  const escarpment=lerp(crown+smooth(d,2,8)*rough*.3,6+rough*2.1+2.1*Math.sin(s*.059+dx*.04),drop)
  const arrival=smooth(s,5730,5765)
  const approach=lerp(base,crown,(1-smooth(d,4,45))*arrival*(1-smooth(s,6310,6350)))
  const surface=lerp(approach,escarpment,exposure(s))
  // The old outer rim must not poke through the new cirque when looking
  // down the eastern path. It rejoins the lake shore below the cloud bank.
  const outlet=smooth(s,6190,6235)*(1-smooth(s,6310,6350))*smooth(d,15,48)
  return lerp(surface,Math.min(surface,9+rough*2.3),outlet)
}

// The bell animation and spatial sound both follow absolute simulation time.
// Small differences in the hanging lengths keep the strikes out of phase.
export const chimeNotes=[
  {x:-1.43,period:5.93,offset:.39,hz:587.33,length:.68},
  {x:-.83,period:4.56,offset:1.86,hz:880,length:.98},
  {x:.83,period:5.17,offset:.87,hz:739.99,length:.86},
  {x:1.43,period:7.84,offset:3.41,hz:1174.66,length:.6}
]
export const chimePost={x:4.9,z:-3.6,yaw:-.62}
export const strikeAt=(t:number,n:typeof chimeNotes[number])=>Math.floor((t-n.offset)/n.period)*n.period+n.offset
