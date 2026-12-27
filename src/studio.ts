import * as T from 'three';
import {saveImage,download} from './postcards.js';
import {toast} from './journal.js';
import {terrain} from './route.js';
import type {wildlifeStudio} from './nature.js';

import {byId as el,field} from './dom.js';
import type {Photo,Surface} from './model.js';
const clamp=T.MathUtils.clamp;
export function createStudio(canvas:HTMLCanvasElement,camera:T.PerspectiveCamera,renderer:Surface,redraw:(p:Photo)=>void,resume:()=>void,resize:()=>void,
  clearCamera:(eye:T.Vector3,focus:T.Vector3)=>boolean,nature:ReturnType<typeof wildlifeStudio>){
  const panel=el('studio'),center=new T.Vector3(),pos=new T.Spherical();
  let on=false,s=0,detail:Photo,backup:T.PerspectiveCamera,drag:[number,number]|null=null;
  // Resolve every input against the latest camera pose. Wheel and pointer bursts
  // share one preview submission, while the shutter always draws synchronously.
  let pending=0;
  function cancelPreview(){
    if(pending)cancelAnimationFrame(pending);
    pending=0;
  }
  const subject=el('subject'),track=el('trackBird');
  let subjectIndex=0;
  function preview(){
    redraw(detail);
    const caption=nature.caption(camera,s);
    subject.textContent=caption||'将觅食或飞起的水鸟收入画面';
    return caption;
  }
  function refresh(){updateView(false);}
  function updateView(defer:boolean){
    camera.position.setFromSpherical(pos).add(center);
    camera.position.y=Math.max(camera.position.y,terrain(camera.position.x,s-camera.position.z)+.22);
    if(clearCamera(camera.position,center)){
      pos.radius=camera.position.distanceTo(center);
      field('focusAt').value=String(pos.radius);
    }
    camera.fov=+field('focal').value;camera.updateProjectionMatrix();camera.lookAt(center);
    detail={look:field('look').value,dof:+field('dof').value,focus:+field('focusAt').value,hour:+field('exposure').value};
    if(defer){
      if(!pending)pending=requestAnimationFrame(()=>{pending=0;if(on)preview();});
    }else{
      cancelPreview();
      return preview();
    }
  }
  function start(target:T.Vector3,at:number,hour:number){
    on=true;s=at;backup=camera.clone();panel.hidden=false;
    el('toast').hidden=true;
    track.hidden=subject.hidden=!nature.targets(s).length;subjectIndex=0;
    track.textContent='对焦水鸟';
    document.body.classList.add('photographing');
    center.copy(target);pos.setFromVector3(camera.position.clone().sub(center));
    field('focal').value=String(camera.fov);field('focusAt').value=String(pos.radius);field('exposure').value=String(hour);
    refresh();
  }
  track.onclick=()=>{
    const birds=nature.targets(s).filter(b=>b.lift===null||b.airborne);
    if(!birds.length)return;
    const bird=birds[subjectIndex++%birds.length];
    center.set(bird.x,bird.y+.06,s+bird.z);
    pos.set(bird.airborne?5.7:3.85,Math.PI*.5-(bird.airborne?.078:.17),-.86);
    field('focal').value=bird.airborne?'33':'23';
    field('focusAt').value=String(pos.radius);track.textContent='下一只水鸟';
    refresh();
  };
  function toggle(){
    panel.hidden=!panel.hidden;el('showPanel').hidden=!panel.hidden;
  }
  function exit(){
    cancelPreview();
    el('showPanel').hidden=true;
    panel.hidden=true;on=false;drag=null;camera.copy(backup);
    document.body.classList.remove('photographing');resume();
  }
  function key(code:string){
    if(code==='Escape'||code==='KeyP'&&!panel.hidden){exit();return;}
    if(code==='KeyH'||code==='KeyP'){toggle();return;}
    const v=new T.Vector3();
    if(['ArrowUp','KeyW'].includes(code))v.z=-1;
    if(['ArrowDown','KeyS'].includes(code))v.z=1;
    if(['ArrowLeft','KeyA'].includes(code))v.x=-1;
    if(['ArrowRight','KeyD'].includes(code))v.x=1;
    if(code==='KeyQ')v.y=-1;
    if(code==='KeyE')v.y=1;
    if(v.lengthSq()){
      center.addScaledVector(v.applyAxisAngle(camera.up,pos.theta),.15);
      refresh();
    }
  }
  function wheel(d:number){pos.radius=clamp(pos.radius*Math.exp(Math.sign(d)*.093),.35,45);field('focusAt').value=String(pos.radius);updateView(true);}
  for(const field of panel.querySelectorAll<HTMLElement>('input,select'))field.oninput=refresh;
  el('showPanel').onclick=el('hidePanel').onclick=toggle;
  el('exitStudio').onclick=exit;
  el('shutter').onclick=async()=>{
    const wide=+field('format').value,ratio=renderer.getPixelRatio(),size=renderer.getSize(new T.Vector2());
    const aspect=camera.aspect;
    let image,caption='';
    try{
      if(wide){
        camera.aspect=16/9;renderer.setPixelRatio(1);renderer.setSize(3840,2160,false);
      }
      caption=updateView(false)??'';
      image=new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',.966));
    }finally{
      if(wide){camera.aspect=aspect;renderer.setSize(size.x,size.y,false);renderer.setPixelRatio(ratio);refresh();}
    }
    const blob=await image;
    if(!blob){toast('图像保存失败，请尝试原画幅');return;}
    const name='风过雪岭 · '+(caption?caption+' · ':'')+Math.floor(s)+'m · '+new Date().toLocaleString('sv-SE').replaceAll(':','-');
    download(blob,name+'.jpg');
    const saved=await saveImage(blob,name);
    toast((caption?caption+'　':'')+(saved?'已存入旅途相册':'已下载，本次会话可在相册查看'));
  };
  addEventListener('resize',()=>{if(on){resize();refresh();}});
  return {start,key,wheel,exit,get active(){return on;},
    down(e:PointerEvent){drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);},
    move(e:PointerEvent){
      if(!drag)return;
      pos.theta-=(e.clientX-drag[0])*.006;
      pos.phi=clamp(pos.phi-(e.clientY-drag[1])*.005,.055,Math.PI*.74);
      drag=[e.clientX,e.clientY];updateView(true);
    },
    up(){drag=null;}
  };
}
