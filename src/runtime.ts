/** Both interactive play and offline recording use integer simulation steps. */
export const timestep=1/60
export function fixedClock(step:(delta:number)=>void) {
  let debt=0
  return {
    reset(){debt=0},
    advance(elapsed:number){
      debt+=elapsed
      const ticks=Math.floor((debt+1e-9)/timestep)
      for(let i=0;i<ticks;i++)step(timestep)
      debt-=ticks*timestep
      return ticks
    }
  }
}

export class FrameBudget {
  private seconds=0
  private samples=0
  private maxTier=1
  private slowFrames=0
  quality=1
  density=.89
  scale=1
  configure(tier:number,capture:boolean,software=false){
    const limited=software||innerWidth*innerHeight>3200000||navigator.hardwareConcurrency<=4
    this.quality=this.maxTier=tier<0?(limited&&!capture?0:1):tier
    this.scale=Math.min([.78,1,1.55][this.quality],window.devicePixelRatio||1)
    this.density=[.54,.89,1][this.quality]
    this.samples=this.seconds=this.slowFrames=0
  }
  sample(elapsed:number){
    // A single long frame is common on a chapter cut. Two consecutive
    // severe stalls merit a fast response even at just a few frames/s.
    this.slowFrames=elapsed>.14?this.slowFrames+1:0
    if(this.slowFrames>=2&&(this.scale>.55||this.density>.34)){
      this.samples=this.seconds=this.slowFrames=0
      this.scale=Math.min(this.scale,.55);this.quality=0;this.density=.34
      return true
    }
    this.seconds+=Math.min(.2,elapsed)
    this.samples++
    if(this.samples<32&&this.seconds<=1.8)return false
    const average=this.seconds/this.samples
    this.seconds=this.samples=0
    if(average>.039&&this.scale>.55){
      this.scale=Math.max(.55,this.scale*.82);this.quality=0;this.density=.54
      return true
    }
    if(average<.020&&this.scale<1){
      this.scale=Math.min(1,this.scale+.045)
      this.density=Math.max(this.density,.54)
      if(this.scale>.96&&this.maxTier){this.quality=this.maxTier;this.density=.89}
      return true
    }
    return false
  }
}
