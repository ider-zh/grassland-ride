import {byId} from './dom.js'
import {gaits} from './navigation.js'
import type {Sprint} from './sprint.js'

// Each feather spends from its tip and grows back from the quill. The
// active feather counts down independently of available whole charges.
export function sprintHud(press:()=>void){
  const button=byId('spur'),row=byId('feathers'),label=byId('spurLabel')
  const speedLabel=byId('velocity'),gaitLabel=byId('gait')
  const feathers:HTMLElement[]=[]
  button.onclick=press
  function text(el:HTMLElement,value:string){
    if(el.textContent!==value)el.textContent=value
  }
  return (sprint:Sprint,speed:number,gait:number)=>{
    const {active,charges,refill,remaining,queued,canLink}=sprint
    const {capacity,duration}=sprint.horse.sprint
    if(capacity!==feathers.length){
      row.replaceChildren()
      feathers.length=0
      for(let i=0;i<capacity;i++){
        const feather=document.createElement('i')
        row.append(feather)
        feathers.push(feather)
      }
    }
    feathers.forEach((feather,i)=>{
      const spent=active&&i===charges
      const fill=i<charges?1:i===charges?(spent?remaining/duration:refill):0
      const size=Math.round(100*fill)+'%'
      if(feather.style.getPropertyValue('--fill')!==size)feather.style.setProperty('--fill',size)
      feather.classList.toggle('burn',spent)
      feather.classList.toggle('next',canLink&&i===charges-1)
    })
    const cue=queued?'已续冲':canLink?'续冲':active?'冲刺中':charges?'冲刺':'恢复中'
    text(label,cue)
    text(speedLabel,Math.round(speed*3.6)+' km/h')
    text(gaitLabel,active?'冲刺':gaits[gait+1])
    const mode=queued?'queued':canLink?'link':active?'active':charges?'ready':'empty'
    if(button.dataset.mode!==mode)button.dataset.mode=mode
    const description=cue+'，剩余 '+charges+' 次，共 '+capacity+' 次'
    if(button.getAttribute('aria-label')!==description)button.setAttribute('aria-label',description)
  }
}
