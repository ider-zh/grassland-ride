// Distances in metres. Values are linear pressure gains after interpolation.
// The low impact carries farther than the click. All near-ear layers fall
// silent by the normal aerial camera (16 m horizontal, 13 m vertical).
const metres=[2,3,5,7,9,14,20,35,60]
const db=(n:number)=>Math.pow(10,n/20)
const gain={
  hoof:[3,2,0,-4,-8,-13,-19,-28].map(db).concat(0),
  body:[2,1.5,0,-3.6,-7.4,-11.5,-16,-25].map(db).concat(0),
  breath:[1,.91,.56,.31,.17,.065,0,0,0],
  tack:[1,.82,.45,.23,.11,.044,0,0,0],
  metal:[1,.85,.53,.26,.14,.065,0,0,0],
  cloth:[1,.78,.41,.19,.055,0,0,0,0],
  air:[1,.96,.75,.53,.31,.14,0,0,0]
}
export type HorseLayer=keyof typeof gain
export function horseLevel(layer:HorseLayer,d:number){
  const levels=gain[layer]
  if(d<=metres[0])return levels[0]
  for(let i=1;i<metres.length;i++){
    if(d<=metres[i]){
      const t=(d-metres[i-1])/(metres[i]-metres[i-1])
      return levels[i-1]+(levels[i]-levels[i-1])*t
    }
  }
  return 0
}

export const clamp=(x:number)=>Math.max(0,Math.min(1,x))
export function smooth(x:number){
  const u=clamp(x)
  return u*u*(3-2*u)
}
// The final part of the range closes the tail, including residual reverb sends.
export function distanceLevel(d:number,radius:number,limit:number){
  const r=Math.max(0,d/radius-1)
  return (1-smooth((d/limit-.61)/.39))/(1+.94*r)
}
export function airCutoff(d:number){
  return 1350+16800/(1+Math.pow(d/9,2.28))
}
