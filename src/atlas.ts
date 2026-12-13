import {byId} from './dom.js';
import {chapters,chapterAt,finish} from './route.js';
import {random} from './land.js';

const anchors=[[45,126],[126,65],[213,120],[294,78],[374,129],[454,86],[530,119],[613,70],[701,120]];
function trailMap(){
  const rng=random(801);
  let svg='<rect width="760" height="200" fill="#efe3c9"/><g fill="none" stroke="#b6a883" opacity=".28">';
  for(let k=0;k<48;k++){
    const x=(k%6)*174,y=k<24?-8:209,r=26+(k%24)*2.7;
    svg+='<ellipse cx="'+x+'" cy="'+y+'" rx="'+r*1.64+'" ry="'+r+'"/>';
  }
  svg+='</g><path d="M180 0Q269 38 223 96T245 200M740 200Q695 159 632 169T584 112" fill="none" stroke="#93b7b0" stroke-width="6"/>';
  svg+='<path d="M578 75Q600 56 619 66T662 72Q680 143 604 114T578 75" fill="#96bfb9"/>';
  for(const [x,y,size] of [[411,47,22],[455,41,33],[490,57,30],[526,81,46],[551,71,25],[275,177,17],[310,188,24],[60,53,16]]){
    svg+='<g transform="translate('+x+' '+y+') scale('+size/24+')"><path d="M-30 0L0 -24 26 0 -3 -3Z" fill="#faf2dc" stroke="#9e926f"/><path d="M0 -24L26 0 -8 -5 3 -11 -4 -15Z" fill="#8b8a77"/></g>';
  }
  for(const [x,y] of [[14,103],[154,136],[344,60],[350,105],[395,110],[662,59],[703,90]]){
    for(let i=0;i<13;i++){
      svg+='<path transform="translate('+(x+42*rng())+' '+(y-27*rng())+')" d="M0 3V-4M-4 0L0 -12 4 0Z" fill="#87916b" stroke="#66765d" stroke-width=".8"/>';
    }
  }
  svg+='<g stroke="#fff7e7" fill="none" stroke-linecap="round" stroke-width="3"><path d="M480 87h55q16 0 12-7t-8 0M510 94h47q16 0 12-7t-8 0M487 96h13"/></g>';
  let route='M'+anchors[0].join(' ');
  anchors.slice(1).forEach(([x,y],i)=>route+=' C'+(x-42)+' '+anchors[i][1]+' '+(x-42)+' '+y+' '+x+' '+y);
  svg+='<path d="'+route+'" stroke="#a35b38" fill="none" stroke-width="2" stroke-dasharray="4 4"/>';
  anchors.forEach(([x,y],i)=>{
    svg+='<g transform="translate('+x+' '+y+')" text-anchor="middle"><circle r="12" fill="#f9f1d9" stroke="#a35b38"/><text y="4" fill="#974522" font-family="Georgia" font-size="12">0'+(i+1)+'</text><text y="'+(i%2?-19:29)+'" fill="#393c2f" font-size="13">'+chapters[i].name+'</text></g>';
  });
  return svg;
}
export function createAtlas(go:(index:number)=>void){
  const atlas=byId('atlas'),list=byId('waypoints');
  atlas.innerHTML=trailMap()+'<circle id="atlasPin" r="16" fill="none" stroke="#af4c2b" stroke-width="2.5"/>';
  chapters.forEach((c,i)=>{
    const btn=document.createElement('button');
    btn.innerHTML='<small>'+((c.at/1000).toFixed(2))+' km</small>'+c.name;
    btn.title=c.place;btn.onclick=()=>go(i);list.append(btn);
  });
  return (s:number)=>{
    const i=chapterAt(s);
    byId('atlasPin').setAttribute('transform','translate('+anchors[i].join(' ')+')');
    byId('mileage').textContent=(Math.min(finish,Math.max(0,s))/1000).toFixed(2)+'　/　8.40 km';
    [...list.children].forEach((b,k)=>b.classList.toggle('here',i===k));
  };
}
