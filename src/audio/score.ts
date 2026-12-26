import type {Mixer} from './mixer.js'

const tune=[0,7,12,14,16,19,21,24,26,28];
// Eight bars in 6/8, with space between the two phrases for the mountain echo.
const air=[
  [4,null,5,6,null,5],[3,null,2,null,null,null],
  [1,null,2,3,4,null],[3,null,null,null,null,null],
  [5,null,6,7,null,8],[6,null,null,5,null,4],
  [3,4,null,2,null,1],[2,null,null,null,null,null]
];
const bass=[0,-5,-3,-5,0,-3,-5,0];

export function createScore({tone,score}:Mixer){
  let beat=0,next=0
  function melody(now:number,run:number,t:number){
    if(next<t-.2)next=t;
    while(next<t+.17){
      const when=now+Math.max(0,next-t);
      const bar=Math.floor(beat/6)%8,k=beat%6,verse=Math.floor(beat/48)%4;
      const root=146.8324*2**(bass[bar]/12),step=.29-.047*run;
      if(!k){
        for(const ratio of [1,1.498,2.004])tone(when,root*ratio,root*ratio,3.4,.044/ratio,-.06,.54,score);
      }
      const note=air[bar][k];
      if(note!==null){
        const hz=146.8324*2**(tune[note+(verse===2?1:0)]/12);
        const strength=k%3?.043:.065;
        for(const ratio of [1,2.003,3.013,4.027]){
          tone(when,hz*ratio,hz*ratio*.998,2.96/Math.sqrt(ratio),strength/(ratio**1.6),.20,.007,score);
        }
        if(verse%2&&k===0)tone(when,hz*1.001,hz*.997,2.07,.047,-.38,.217,score);
      }
      if(k===3&&verse!==3)tone(when,root*2,root*1.998,1.9,.036,-.32,.014,score);
      next+=step;beat++;
    }
  }
  return {melody,inspect:()=>({beat,next})}
}
