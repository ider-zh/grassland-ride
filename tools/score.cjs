// Offline stereo mix for the film. All effects and music are synthesized here.
const fs=require('node:fs');
const path=require('node:path');
const folder=process.argv[2]||'frames';
const frames=JSON.parse(fs.readFileSync(path.join(folder,'ride.json')));
const rate=44100,n=rate*frames.length/24,tau=Math.PI*2;
const left=new Float32Array(n),right=new Float32Array(n);
let seed=317;
const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1);
function event(start,duration,pan,sample){
  const first=Math.round(start*rate);
  for(let j=0;j<duration*rate&&first+j<n;j++){
    const value=sample(j/rate);
    left[first+j]+=value*(1-pan);right[first+j]+=value*(1+pan);
  }
}
// Wind and the sound of the crossing, heard before the water comes into view.
for(const channel of [left,right]){
  let low=0,high=0;
  for(let i=0;i<n;i++){
    const t=i/rate,frame=frames[Math.floor(t*24)];
    low=.976*low+.024*noise();high=.74*high+.26*noise();
    const river=Math.exp(-(((frame.s-210)/21)**2));
    channel[i]=low*(.13+.018*frame.speed+.05*Math.sin(t*1.3)+.035*Math.sin(t*.51))
      +high*(.009+.095*river);
  }
}
frames.forEach(({feet,t,s,speed,shot},i)=>{
  if(!i)return;
  feet.forEach((down,k)=>{
    if(!down||frames[i-1].feet[k])return;
    const wet=s>201&&s<220;
    const f=78+noise()*13,pan=(k%2?1:-1)*.18;
    const gain=(.15+.015*speed)*(shot===8?.48:1)*(wet?.58:1);
    let dust=0;
    event(t,.25,pan,u=>{
      dust=.62*dust+.38*noise();
      return gain*(Math.sin(tau*(u*f+.91*(1-Math.exp(-u*123))))*Math.exp(-u*32)
        +dust*1.8*Math.exp(-u*57)+.35*Math.sin(tau*2.93*f*u)*Math.exp(-u*79));
    });
    if(wet)event(t,.34,pan,u=>noise()*.21*Math.exp(-u*14)*Math.min(1,u*190));
  });
});
// Sparse plucked harmonics and sustained open fifths.
for(const [start,root] of [[0,146.83],[8,110],[16,98],[24,146.83],[32,110],[44,98],[52,146.83]]){
  for(const ratio of [1,1.5,2.002]){
    const f=root*ratio;
    event(start,10,noise()*.36,t=>.032*Math.sin(Math.PI*t/10)**2*
      (Math.sin(tau*f*t+.22*Math.sin(2*t))+.44*Math.sin(tau*(f+.32)*t)));
  }
}
for(const [start,note] of [[1,62],[3,69],[5,71],[7.5,66],[11,64],[13,62],[16,59],[18,62],[21,69],
  [26,74],[28,73],[29,69],[32,66],[34,64],[36,57],[44,59],[46,62],[48,69],[49,71],[52,78],[54,76],[55.5,74]]){
  const f=440*2**((note-69)/12);
  for(let echo=0;echo<4;echo++){
    event(start+.34*echo,5,echo%2?.38:-.24,t=>{
      const a=tau*f*t;
      return .087*.39**echo*(1-Math.exp(-t*130))*Math.exp(-t*1.31)*
        (Math.sin(a)+.37*Math.sin(a*2.001)+.17*Math.sin(a*3.01)*Math.exp(-t*5));
    });
  }
}
const pcm=Buffer.alloc(n*4);
for(let i=0;i<n;i++){
  const gain=32767*Math.min(1,i/(rate*.6),(n-i)/(rate*1.5));
  pcm.writeInt16LE(gain*Math.tanh(left[i]*1.65),i*4);
  pcm.writeInt16LE(gain*Math.tanh(right[i]*1.65),i*4+2);
}
fs.writeFileSync(path.join(folder,'mix.pcm'),pcm);
