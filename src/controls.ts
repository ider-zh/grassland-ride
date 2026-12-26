import {byId} from './dom.js'
import type {createStudio} from './studio.js'

interface Actions {
  studio:ReturnType<typeof createStudio>
  paused():boolean; opening():boolean
  book:{active:boolean;open():void;close():void}
  orbit(dx:number,dy:number):void;zoom(step:number):void
  orbitStart():void;manual():void;gait(step:number):void
  key(code:string):void
}
const keys=new Set(['ShiftLeft','ShiftRight','KeyQ','KeyP','Tab','KeyV','KeyR','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS',
  'KeyA','KeyD','Space','KeyT','KeyM','KeyC','KeyH','KeyB','Digit1','Digit2','KeyF','KeyG','KeyJ','Escape','KeyE','KeyL','KeyN'])
export function bindControls(canvas:HTMLCanvasElement,a:Actions){
  const {studio,book}=a,held=new Set<string>()
  let touch=0,pending=0,drag:[number,number]|null=null
  function clear(){held.clear();touch=pending=0;drag=null}
  const active=()=>!a.paused()&&!a.opening()&&!book.active&&!studio.active
  addEventListener('keydown',e=>{
    if(!keys.has(e.code)||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.repeat&&['Tab','KeyP','KeyH'].includes(e.code)){e.preventDefault();return}
    if(studio.active&&e.target instanceof Element&&e.target.matches('select,input')&&e.code.startsWith('Arrow'))return
    if(book.active){
      if(e.code==='Escape'||e.code==='Tab'){e.preventDefault();book.close()}
      return
    }
    if(studio.active){e.preventDefault();studio.key(e.code);return}
    if(e.code==='Tab'){e.preventDefault();if(!a.paused())book.open();return}
    if(a.opening()){
      if(e.code==='KeyC'){byId('playFilm').click();return}
      if(['KeyW','ArrowUp','KeyB'].includes(e.code))byId('rideNew').click();else return
      if(e.code!=='KeyB')return
    }
    if(e.code==='Space'&&e.target instanceof HTMLButtonElement)return
    e.preventDefault()
    if(!e.repeat){
      held.add(e.code)
      if(e.code==='KeyA'||e.code==='ArrowLeft')pending=-1
      if(e.code==='KeyD'||e.code==='ArrowRight')pending=1
      a.key(e.code)
    }
  })
  addEventListener('keyup',e=>held.delete(e.code))
  addEventListener('blur',clear)
  canvas.onpointerdown=e=>{
    if(studio.active){studio.down(e);return}
    if(!active())return
    a.orbitStart();canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]
  }
  canvas.onpointermove=e=>{
    if(studio.active){studio.move(e);return}
    if(!drag)return
    a.orbit(e.clientX-drag[0],e.clientY-drag[1]);drag=[e.clientX,e.clientY]
  }
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{drag=null;studio.up()}
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(studio.active){studio.wheel(e.deltaY);return}
    if(active()){a.orbitStart();a.zoom(Math.sign(e.deltaY))}
  },{passive:false})
  document.querySelectorAll<HTMLElement>('[data-speed]').forEach(b=>b.onclick=()=>{if(active())a.gait(Number(b.dataset.speed))})
  document.querySelectorAll<HTMLElement>('[data-dir]').forEach(b=>{
    b.onpointerdown=e=>{if(active()){a.manual();b.setPointerCapture(e.pointerId);touch=pending=Number(b.dataset.dir)}}
    b.onlostpointercapture=b.onpointerup=b.onpointercancel=()=>touch=0
  })
  // Keep a tap made between two rendered frames for one physics tick.
  return {clear,steer(dt:number){
    const right=held.has('KeyD')||held.has('ArrowRight'),left=held.has('KeyA')||held.has('ArrowLeft')
    const direction=touch||(right||left?Number(right)-Number(left):pending)
    if(dt)pending=0
    return direction
  }}
}
