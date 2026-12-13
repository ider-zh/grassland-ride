// Phase zero is the first hind strike. The leading hind and the opposite
// fore land together in canter. Dissociate that pair for a four-beat gallop.
// The second fore crosses 1 deliberately, to blend out of the trot in order.
export const canterBeats=[.238,1.492,0,.238] as const;
export const racingBeats=[.318,1.465,0,.132] as const;

// Periodic Catmull-Rom tracks in eighths of a stride. Positive pitch lifts
// the withers. The croup loads, drives the forehand forward, then rises as
// the knees fold and the hocks come under the belly during suspension.
function cycle(keys:readonly number[]){
  return (phase:number)=>{
    const x=phase*keys.length,i=Math.floor(x),u=x-i,n=keys.length;
    const a=keys[(i+n-1)%n],b=keys[i%n],c=keys[(i+1)%n],d=keys[(i+2)%n];
    return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
  };
}
export const racing={
  heave:cycle([.045,-.055,-.07,-.038,-.073,-.018,.075,.113]),
  pitch:cycle([.057,.125,.083,-.025,-.116,-.11,-.054,-.004]),
  slide:cycle([.023,.052,-.008,-.065,-.039,.017,.024,.012]),
  neck:cycle([.018,.041,-.064,-.135,-.078,.062,.091,.032]),
  fold:cycle([.05,-.015,.043,.109,.044,-.088,-.097,-.011])
};

// Hermite tangents are expressed in metres per swing, so both ends of the
// airborne curve have the same ground velocity as the planted hoof.
function arc(u:number,width:number,a:number,b:number,da:number,db:number){
  const v=u/width;
  return a+(b-a)*v*v*(3-2*v)+u*(1-v)*(da*(1-v)-db*v);
}
export function racingSweep(fore:boolean,u:number,duty:number,stride:number){
  const contact=.5*duty*stride,ground=(1-duty)*stride;
  if(fore){
    if(u<.1)return arc(u,.1,contact,.842,ground,0);
    if(u<.47)return arc(u-.1,.37,.842,.18,0,-2.78);
    if(u<.865)return arc(u-.47,.395,.18,-.916,-2.78,0);
    return arc(u-.865,.135,-.916,-contact,0,ground);
  }
  if(u<.115)return arc(u,.115,contact,.922,ground,0);
  if(u<.46)return arc(u-.115,.345,.922,.33,0,-3.14);
  if(u<.9)return arc(u-.46,.44,.33,-.881,-3.14,0);
  return arc(u-.9,.1,-.881,-contact,0,ground);
}
export function racingLift(fore:boolean,u:number){
  // Rise sharply off the toe. Extend the fore cannon before touchdown
  // while the hind still trails, then sweep it underneath in one motion.
  if(fore){
    if(u<.4)return arc(u,.4,0,.531,0,0);
    if(u<.8)return arc(u-.4,.4,.531,.163,0,-.71);
    return arc(u-.8,.2,.163,0,-.71,0);
  }
  if(u<.41)return arc(u,.41,0,.461,0,0);
  if(u<.8)return arc(u-.41,.39,.461,.116,0,-.94);
  return arc(u-.8,.2,.116,0,-.94,0);
}
