import {landmarks} from './route.js'
import {createAtlas} from './atlas.js';
import {album,emptyAlbum} from './postcards.js';

import {byId as el,field,input} from './dom.js'
import type {Options} from './model.js'
interface JournalControls {
  read():{opening:boolean;hour:number;mark:number;lap:number;meters:number;quality:number;backend:string}
  jump(index:number):void
  visit(index:number):void
  changed(hour?:number,tierChanged?:boolean):void
  mute(flag:boolean):void
  toggleSound():void
  home():void
  back():void
  capture:boolean
}
const instructions=[
 ['W / S','变速，冲刺中按 S 收速'],['A / D','离路转向、原地转身'],
 ['自由骑行','松开方向键后，遇障会绕行，险地会引导回路。回到路面后仍由你控制方向，按 R 开启自动循路。'],
 ['Shift','短时冲刺，末段再按可续冲'],
 ['环线','营火在左侧，沿路直行可登双角峰。峰顶朝西可骑上雪台，下山后自动接回雪岭之门。'],
 ['Q','山脊入口选择风铃小径'],['R','回到路线，自动循路'],['V','轮换九种镜头'],['拖动 / 滚轮','环视、推拉'],['P','摄影模式'],
 ['1 / 2','更换坐骑、骑手'],['B / J','行装、毛发特写'],['F / G','挥手致意、拍颈'],
 ['T / M','切换时段、空间音效'],['空格','暂停或继续'],['H','隐藏或恢复界面'],
 ['C','序章短片或接管骑行'],['Tab','行记、相册与设置'],['E / L / N','营地添柴、唤犬、歇至天明']
];
function load<T>(key:'options',otherwise:T):T{
  try{return JSON.parse(localStorage.getItem('snowline.'+key)??'null')??otherwise;}catch{return otherwise;}
}
export function save(key:'options',value:Options){
  try{localStorage.setItem('snowline.'+key,JSON.stringify(value));return true;}catch{return false;}
}
const reduceMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const defaults:Options={tier:-1,cycle:'story',hour:7.33,weather:'auto',music:false,bloom:.35,
  blur:reduceMotion?0:1,sprintFov:!reduceMotion};
let timer:ReturnType<typeof setTimeout>;
export function toast(msg:string){
  const txt=el('toast');txt.hidden=false;txt.textContent=msg;
  clearTimeout(timer);timer=setTimeout(()=>txt.hidden=true,2400);
}
export function journal({read,jump,visit,changed,mute,toggleSound,home,back,capture}:JournalControls){
  const settings:Options={...defaults,...(capture?{}:load('options',{}))};
  const book=el('logbook'),atlas=createAtlas(i=>{close();jump(i);});
  const backend=field('backend'),switcher=el('switchBackend')
  const preferred=new URLSearchParams(location.search).get('renderer')??'auto'
  backend.value=preferred
  backend.onchange=()=>switcher.hidden=backend.value===preferred
  switcher.onclick=()=>{
    const url=new URL(location.href)
    url.searchParams.set('renderer',backend.value)
    location.assign(url)
  }
  const sites=el('sites')
  ;[...landmarks.map(l=>l.name),'篝火营地','峰顶雪台'].forEach((name,i)=>{
    const b=document.createElement('button')
    b.textContent=name;b.onclick=()=>{close();visit(i)}
    sites.append(b)
  })
  const fields={tier:'tier',climate:'weather',cycle:'cycle',bloom:'bloom',blur:'blur',sprintFov:'sprintFov',music:'music'} as const;
  function sync(){
    for(const [id,key] of Object.entries(fields)){
      if(key==='music'||key==='sprintFov')input(id).checked=settings[key];
      else field(id).value=String(settings[key]);
    }
  }
  function apply(h?:number,tierChanged=false){
    if(!capture)save('options',settings);
    changed(h,tierChanged);
  }
  for(const [id,key] of Object.entries(fields)){
    el(id).onchange=()=>{
      const value=field(id).value;
      if(key==='music'||key==='sprintFov')settings[key]=input(id).checked;
      else if(key==='tier'){
        const tier=Number(value);
        if(tier===-1||tier===0||tier===1||tier===2)settings.tier=tier;
      }else if(key==='cycle'){
        if(value==='fixed'&&settings.cycle!=='fixed')settings.hour=read().hour;
        if(value==='day'||value==='story'||value==='real'||value==='fixed')settings.cycle=value;
      }else if(key==='weather')settings.weather=value;
      else settings[key]=Number(value);
      if(id==='music'&&settings.music&&!input('listen').checked)toggleSound();
      apply(undefined,id==='tier');
    };
  }
  el('defaults').onclick=()=>{Object.assign(settings,defaults);sync();apply(undefined,true);};
  el('listen').onchange=toggleSound;
  el('sunTime').oninput=()=>{settings.cycle='fixed';settings.hour=+input('sunTime').value;sync();apply(settings.hour);};
  const list=el('helpList');
  for(const [shortcut,action] of instructions){
    const entry=document.createElement('div');
    entry.innerHTML='<kbd>'+shortcut+'</kbd>'+action;list.append(entry);
  }
  function close(){
    if(book.hidden)return;
    book.hidden=true;emptyAlbum(el('album'));mute(false);
  }
  function open(tab='map'){
    document.body.classList.remove('clean');
    if(book.hidden)mute(true);
    book.hidden=false;
    book.querySelector('article')!.scrollTop=0;
    book.querySelector<HTMLButtonElement>('[data-page="'+tab+'"]')?.focus({preventScroll:true});
    for(const panel of book.querySelectorAll<HTMLElement>('[data-panel]'))panel.hidden=panel.dataset.panel!==tab;
    for(const btn of book.querySelectorAll<HTMLElement>('[data-page]'))btn.setAttribute('aria-selected',String(btn.dataset.page===tab));
    const {opening,hour,mark,lap,meters,quality,backend}=read();
    el('coverActions').hidden=!opening;
    el('return').title=opening?'从风起牧场出发':'回到主路，开启自动循路';
    el('home').hidden=opening;
    el('return').textContent=opening?'启程骑行　→':'返回路线　R';
    el('graphics').textContent=backend+'　·　当前画质 '+['流畅','均衡','精致'][quality]+(preferred==='webgpu'&&backend!=='WebGPU'?'　·　WebGPU 不可用，已回退':'　·　设置保存在本机');
    input('sunTime').value=String(hour);sync();
    if(tab==='album')album(el('album'));else emptyAlbum(el('album'));
    if(tab==='map')atlas(mark,lap,meters);
  }
  book.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    if(e.code==='KeyR'&&!read().opening&&!book.querySelector<HTMLElement>('[data-panel="map"]')!.hidden){
      e.preventDefault();e.stopPropagation();el('return').click();
      return;
    }
    const target=e.target;
    if(!(target instanceof HTMLButtonElement)||!target.dataset.page)return;
    if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
      e.preventDefault();
      const tabs=[...book.querySelectorAll<HTMLButtonElement>('[data-page]')];
      open(tabs[(tabs.indexOf(target)+(e.code==='ArrowRight'?1:-1)+tabs.length)%tabs.length].dataset.page);
    }
  };
  for(const btn of document.querySelectorAll<HTMLElement>('[data-page]'))btn.onclick=()=>open(btn.dataset.page??'map');
  el('closeBook').onclick=el('apply').onclick=close;
  el('home').onclick=()=>{close();home();};
  el('return').onclick=()=>{close();back();};
  book.onclick=e=>{if(e.target===book)close();};
  return {settings,open,close,get active(){return !book.hidden;}};
}
