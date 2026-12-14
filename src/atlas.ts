import {byId} from './dom.js'
import {chapters,chapterAt} from './route.js'
import {gate,mergeAt} from './circuit.js'
import {random} from './land.js'

const anchors=[
  [44,168],[100,93],[172,153],[230,83],[294,167],
  [363,101],[425,54],[515,64],[597,54],[681,80],
  [694,164],[570,183],[456,161]
]
const controls=[
  [72,165,60,107],[142,87,129,154],[210,151,190,81],[259,86,244,167],[357,165,322,119],
  [403,81,394,61],[468,40,470,82],[554,48,556,48],[644,60,656,56],
  [715,102,738,138],[638,174,616,205],[505,171,525,128],[365,205,369,151]
]
const gateIndex=chapterAt(gate)
const nextIndex=(i:number)=>i+1===anchors.length?gateIndex:i+1
const number=(i:number)=>String(i+1).padStart(2,'0')

function trailMap(){
  const rng=random(801)
  let svg='<rect width="760" height="226" fill="#efe3c9"/><g fill="none" stroke="#b6a883" opacity=".26">'
  for(let k=0;k<64;k++){
    const x=(k%8)*126,y=k<32?-20:245,r=23+(k%32)*1.95
    svg+='<ellipse cx="'+x+'" cy="'+y+'" rx="'+r*1.5+'" ry="'+r+'"/>'
  }
  svg+='</g><path d="M198 0Q238 46 173 89T159 226M760 124Q687 154 647 185T578 226" fill="none" stroke="#8eb8b9" stroke-width="6"/>'
  svg+='<path d="M474 93Q487 85 511 92T577 89Q612 100 559 115T474 93" fill="#8db8b7"/><path d="M490 102q18 -3 26 1t31 1m-21 5 17 -1" stroke="#fff5d5" fill="none"/>'
  for(const [x,y,size] of [[242,41,19],[289,72,25],[305,68,14],[345,49,29],[439,136,31],[464,137,23],[526,205,13],[31,54,14]]){
    svg+='<g transform="translate('+x+' '+y+') scale('+size/24+')"><path d="M-30 0L0 -24 26 0 -3 -3Z" fill="#faf2dc" stroke="#9e926f"/><path d="M0 -24L26 0 -8 -5 3 -11 -4 -15Z" fill="#8b8a77"/></g>'
  }
  for(const [x,y] of [[28,119],[128,50],[169,208],[248,150],[306,112],[609,141],[671,49],[341,214]]){
    for(let i=0;i<12;i++)svg+='<path transform="translate('+(x+41*rng())+' '+(y-20*rng())+')" d="M0 3V-4M-4 0L0 -11 4 0Z" fill="#87916b" stroke="#597453" stroke-width=".8"/>'
  }
  svg+='<g stroke="#fffaf1" fill="none" stroke-linecap="round" stroke-width="3"><path d="M378 30h30q12 0 10-7t-9 0M384 36h27M403 91h31q12 0 9-6t-8 0"/></g>'
  anchors.forEach(([x,y],i)=>{
    const end=anchors[nextIndex(i)]
    const d='M'+x+' '+y+' C'+controls[i].join(' ')+' '+end.join(' ')
    svg+='<path d="'+d+'" stroke="#fbf2dc" stroke-width="5" fill="none"/><path id="segment'+i+'" d="'+d+'" stroke="#a35b38" stroke-dasharray="4 3" stroke-width="2" fill="none"/>'
  })
  svg+='<path d="m374 144-6-9-5 9" fill="none" stroke="#984927" stroke-width="2"/>'
  anchors.forEach(([x,y],i)=>{
    const label=[0,2,4,5,9,10,11,12].includes(i)?30:-19
    svg+='<g transform="translate('+x+' '+y+')" text-anchor="middle"><circle r="11" fill="#fff6e0" stroke="#a35b38"/><text y="4" fill="#974522" font-family="Georgia" font-size="12">'+number(i)+'</text><text y="'+label+'" fill="#373729" stroke="#efe3c9" stroke-width="3" paint-order="stroke" font-size="13">'+chapters[i].name+'</text></g>'
  })
  return svg
}
export function createAtlas(go:(index:number)=>void){
  const atlas=byId('atlas'),list=byId('waypoints')
  atlas.innerHTML=trailMap()+'<circle id="atlasPin" r="14" fill="none" stroke="#ae3c1f" stroke-width="2.5"/>'
  chapters.forEach((c,i)=>{
    const btn=document.createElement('button')
    btn.innerHTML='<small>'+(c.at/1000).toFixed(2)+' km</small>'+c.name
    btn.title=c.place;btn.onclick=()=>go(i);list.append(btn)
  })
  return (mark:number,lap:number,meters:number)=>{
    const i=chapterAt(mark),next=nextIndex(i)
    const end=next>i?chapters[next].at:mergeAt
    const ratio=Math.min(1,Math.max(0,(mark-chapters[i].at)/(end-chapters[i].at)))
    const path=atlas.querySelector<SVGPathElement>('#segment'+i)!
    const p=path.getPointAtLength(path.getTotalLength()*ratio)
    byId('atlasPin').setAttribute('transform','translate('+p.x+' '+p.y+')')
    byId('mileage').textContent='第 '+(lap+1)+' 圈　·　累计 '+(meters/1000).toFixed(2)+' km'
    byId('nextStop').textContent=chapters[i].name+'　→　'+chapters[next].name+'　约 '+Math.max(.01,(end-mark)/1000).toFixed(2)+' km'
    ;[...list.children].forEach((b,k)=>b.classList.toggle('here',i===k))
  }
}
