import type {Horse} from './cast.js'

export const fastRun=10.5
// Air and lens effects follow ground speed. A spent feather has a separate
// impulse, since a linked spur can start at exactly the previous speed.
export function sprintEffort(speed:number){
  const x=Math.min(1,Math.max(0,(speed-fastRun)/5.5))
  return x*x*(3-2*x)
}
function ramp(x:number){
  const u=Math.min(1,Math.max(0,x))
  return u*u*(3-2*u)
}
// One signed weight, sampled on the simulation clock. The rider gathers
// the reins first and immediately follows the horse's thrust forward.
function spurCue(age:number){
  if(age<.1)return -ramp(age/.1)
  if(age<.26)return 2*ramp((age-.1)/.16)-1
  return 1-ramp((age-.26)/.4)
}
export interface SprintState {
  horse:string
  reserve:number
  remaining:number
  rest:number
  queued:boolean
  load?:number
  release?:number
}

// The gait remains a sustainable fast run. A spur spends one segment and
// temporarily raises the speed target without changing the steering mode.
export class Sprint {
  remaining=0
  queued=false
  private rest=0
  private load=0
  private release=0
  private units:number
  constructor(readonly horse:Horse,saved?:SprintState){
    const {capacity,duration}=horse.sprint
    this.units=capacity
    if(!saved||!Number.isFinite(saved.reserve)||saved.reserve<0||saved.reserve>1)return
    this.units=capacity*saved.reserve
    if(Number.isFinite(saved.rest))this.rest=Math.min(.9,Math.max(0,saved.rest))
    if(saved.horse===horse.id&&Number.isFinite(saved.remaining)&&saved.remaining>0&&saved.remaining<=duration){
      this.remaining=saved.remaining
      this.queued=saved.queued===true&&this.canLink
      this.load=Math.min(1,(duration-this.remaining)/.39)
    }
    if(saved.horse===horse.id){
      if(typeof saved.load==='number'&&saved.load>=0&&saved.load<=1)this.load=saved.load
      if(!this.active&&typeof saved.release==='number'&&Math.abs(saved.release)<=1)this.release=saved.release
    }
  }
  snapshot():SprintState{
    return {horse:this.horse.id,reserve:this.units/this.horse.sprint.capacity,
      remaining:this.remaining,rest:this.rest,queued:this.queued,load:this.load,release:this.release}
  }
  get charges(){return Math.floor(this.units+1e-8)}
  get refill(){return Math.max(0,this.units-this.charges)}
  get active(){return this.remaining>0}
  get cue(){return this.active?spurCue(this.horse.sprint.duration-this.remaining):this.release}
  get pressure(){return ramp(this.load)}
  get canLink(){return this.active&&this.remaining<=.75+1e-8&&this.charges>0}
  press(){
    if(!this.charges)return 'empty'
    if(this.canLink){
      this.queued=true
      return 'linked'
    }
    if(this.active)return 'early'
    this.release=0
    this.remaining=this.horse.sprint.duration
    this.units=Math.max(0,this.units-1)
    this.rest=.9
    return 'started'
  }
  cancel(){
    this.release=this.cue
    this.remaining=0
    this.queued=false
  }
  advance(dt:number){
    if(!this.active){
      this.load=Math.max(0,this.load-dt/.47)
      this.release=Math.sign(this.release)*Math.max(0,Math.abs(this.release)-dt/.14)
      const wait=Math.min(this.rest,dt)
      this.rest-=wait
      const {capacity,recharge}=this.horse.sprint
      this.units=Math.min(capacity,this.units+(dt-wait)/recharge)
      return
    }
    this.load=Math.min(1,this.load+dt/.39)
    this.remaining-=dt
    if(this.remaining<1e-8){
      this.remaining=0
      if(this.queued){
        this.queued=false
        this.press()
      }
    }
  }
}
