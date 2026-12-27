import {journal,toast,save} from './journal.js';
import {preloadCast} from './actor-assets.js'
import {createStage} from './stage.js'
import {conditions} from './sky.js'
import {seasonName,seasonAt} from './seasons.js'
import {soundStep,type RideSound} from './audio/timeline.js'
import {listenerPose,soundscape} from './sound.js';
import {createRig,lenses,orbitEye,leaveCover,clearTrail,shepherdView} from './lenses.js';
import {createStudio} from './studio.js';
import {wildlifeStudio} from './nature.js';
import * as T from 'three';
import {ground} from './land.js';
import {horses,riders,loadCast,saveCast} from './cast.js';
import {createMount,disposeMount} from './mount.js';

import {milepost,positionOf,projectRoad,setRoad} from './circuit.js';
import {summit} from './highlands.js';
import {startAt,travel,gradient,rates,angleDelta} from './navigation.js';
import {Sprint,fastRun} from './sprint.js'
import {sprintHud} from './sprint-hud.js'
import {diagnostics,geometryPayload} from './diagnostics.js'
import {bindControls} from './controls.js'
import {nearCamp,campfire} from './camp.js'
import {chapters,chapterAt,storyHour,isWet,passable,finish,landmarks,fords,nearbyLandmark,routeX,hoofGround} from './route.js';
import {crest,forkOpen,startFlags,flagGates,overlook} from './ridgeline.js';
import {composeTour,stops} from './panorama.js';
import {compose,shots} from './director.js';
import {ridgeGait,ridgeShots,saluteAt} from './ridge-tour.js';

import {byId,input,viewport} from './dom.js'
import type {Photo,RidePose} from './model.js'
import type {Horse,Rider} from './cast.js'
import {FrameBudget,fixedClock} from './runtime.js'
interface Entry {
  x?:number;yaw?:number;gait:number;speed?:number;chimes?:boolean;flags?:boolean
  trail?:ReturnType<typeof positionOf>
}
interface ArrivalView {angle?:number;elevation?:number;distance?:number;tall?:boolean;lens?:number}
const card=byId('msgCard'),canvas=viewport();
const clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp;
async function run(){
  await preloadCast()
  const sound=soundscape()
  const params=new URLSearchParams(location.search);
  const capture=params.has('capture')&&params.has('inspect');
  let capturedSound:RideSound|undefined
  const quickRoute=params.get('scene');
  const visits=new Map<string,number>([
    ['descent',5750],['bay',6392],['camp',8346],['pines',8950],['ford',10157],
    ['glacier',10365],['bridge',11135],['ascent',12180],
    ['summit',12947],['meadow',13620],['merge',14740]
  ]);
  const stop=visits.get(quickRoute??'');
  const freeTrial=quickRoute==='shore'||quickRoute==='step'||quickRoute==='stone';

  let [horse,rider]=capture?[horses[0],riders[0]]:loadCast();
  let sprint=new Sprint(horse);
  const updateSprint=sprintHud(requestSprint);
  let mount=createMount(new T.Group(),horse,rider);
  const stage=await createStage(canvas,mount.root)
  const {renderer,camera,scene,life,camp}=stage
  addEventListener('pagehide',e=>{if(!e.persisted)stage.dispose()})
  let path=startAt(0,1.65);
  let gait=0,speed=1.65,s=0,meters=0,t=0,hour=7.33,lane=0,paused=false;
  let vista=0,orbit=-.60,height=.045,zoom=5.30,head=0,camReady=false;
  let dayBlend=0,skipHours=0,steerLean=0,trailPull=0;
  const aim=new T.Vector3(),eye=new T.Vector3(),camLook=new T.Vector3();
  type Film='prologue'|'tour'|'ridge';
  let film:Film|false='prologue',shot=-1,cut=false,returnAngle=0;
  function ticks(){
    byId('track').querySelectorAll('i').forEach(pin=>pin.remove());
    const marks=film==='tour'?stops.map((_,i)=>[i*5]):film==='ridge'?ridgeShots:shots;
    for(const [start] of marks.slice(1)){
    const pin=document.createElement('i');
    pin.style.left=start/60*100+'%';byId('track').append(pin);
    }
  }
  ticks();
  const wardrobe=byId('wardrobe');
  const intro=byId('start'),rig=createRig();
  let departure:ReturnType<typeof leaveCover>|null=null;
  let escortView=false;
  let opening=!capture&&!params.has('film')&&(!params.has('inspect')||params.has('cover')),lensId=0;
  let quality=1,density=1,chapter=-1,bannerUntil=0,muted=false;
  const backend=renderer.backend;
  let elapsed=0;
  const book=journal({read:()=>({opening,elapsed,mark:milepost(path),lap:path.lap,meters,hour,quality,backend}),capture,
    jump:i=>startChapter(chapters[i]),visit(index){
      if(index===landmarks.length+1){visitSummit();return;}
      const site=landmarks[index]
      const views={
        mill:[14,-.15,true],hive:[4,1.1],cabin:[8,-.18],arch:[12,.06,true],tower:[8,-.17,true],
        flags:[7,0],chimes:[2,-.18],view:[3,1.1],lanterns:[6,.09],camp:[4,.49]
      } as const
      const [approach,angle,tall]=views[site?.id??'camp']
      const s=(site?.s??campfire.s)-approach,x=site?.x??routeX(campfire.s),hour=site?chapters[chapterAt(site.s)].hour:21
      depart(s,hour,{x,yaw:0,chimes:site?.id==='chimes',gait:-1},{angle,tall})
    },changed:settingsChanged,toggleSound:audio,
    mute,home:homeScreen,back:backToTrail});
  const settings=book.settings;
  const budget=new FrameBudget();
  const studio=createStudio(canvas,camera,renderer,details=>render(details),()=>{mute(false);cut=true;lastW=0;resize();render();},resize,
    (eye,focus)=>mount.clearCamera(eye,focus),wildlifeStudio(scene,mount.root,()=>life.sources().birds));
  function mute(flag:boolean){
    muted=flag;controls.clear();sound.gains(flag||paused||opening);
  }
  function setLens(id:number){
    departure=null;escortView=false;
    lensId=id;byId('lens').textContent=lenses[id];cut=true;camReady=false;
  }
  byId('lens').onclick=()=>{
    manual();if(!wardrobe.hidden||detail)wardrobeOpen(false);
    setLens((lensId+1)%lenses.length);
  };
  byId('photo').onclick=()=>{
    if(opening||paused||studio.active)return;
    if(!wardrobe.hidden)wardrobeOpen(false);
    mute(true);studio.start(camLook,s,hour);
  };
  let lost=false,redrawPending=false;
  function settingsChanged(h?:number,tierChanged?:boolean){
    if(typeof h==='number'&&Number.isFinite(h)){if(!opening)manual();hour=h;dayBlend=0;}
    sound.music(settings.music);
    if(tierChanged){
      setQuality();resize();
      byId('graphics').textContent=backend+'　·　当前画质 '+['流畅','均衡','精致'][quality];
    }
    if(!redrawPending){
      redrawPending=true;requestAnimationFrame(()=>{redrawPending=false;cut=true;render();});
    }
  }
  function setQuality(){
    budget.configure(settings.tier,capture,renderer.software);applyBudget();
  }
  function applyBudget(){
    ({quality,scale,density}=budget);lastW=0;
  }
  function showChapter(title:string,subtitle:string){
    byId('sign').innerHTML=title+'<small>'+subtitle+'</small>';
    byId('sign').classList.add('visible');bannerUntil=t+3.4;
  }
  const hearth=byId('hearth')
  let lastSite:string|undefined,lastFork:string|undefined
  function canVisit(){return !opening&&!film&&!paused&&nearCamp(path.x,s)}
  byId('stoke').onclick=()=>{if(canVisit()){camp.stoke(t);encounters()}}
  byId('whistle').onclick=()=>{
    if(!canVisit())return;
    life.callDog(t);escortView=true;
    toast(life.lamb().phase==='idle'?'牧犬正朝你跑来':'跟着牧犬走，拖动可接管镜头');
  }
  byId('dawn').onclick=()=>{
    if(!canVisit())return
    changeGait(-1);settings.cycle='day'
    if(!capture)save('options',settings)
    skipHours=(30.5-hour)%24;dayBlend=2.5;toast('在火边歇息至晨光初现')
  }
  const fork=byId('ridgeFork')
  function canChoose(){return !film&&!opening&&!paused&&wardrobe.hidden&&path.auto&&!path.flags&&path.leg==='valley'&&forkOpen(s)}
  fork.onclick=()=>{
    if(!canChoose())return
    path.chimes=!path.chimes
    trailHud()
  }
  const outingAct=byId('outingAct');
  function nearHerd(){
    return s>=2890&&s<4060&&Math.abs(path.offset)<4.4&&!!life.sources().horse;
  }
  function nightFord(){
    return (hour<=5||hour>=20.6)&&speed<=2.05&&
      fords.some(z=>Math.abs(z-s)<25&&Math.hypot(path.x-routeX(z),s-z)<25);
  }
  function invite(){
    mount.salute(t);
    if(opening||film)return;
    const {sheep,deer}=life.sources(),animal=sheep??deer;
    if(nearHerd())life.wave(t);
    else if(animal&&s<8000&&speed<2.1&&hour>5&&hour<20.6&&Math.hypot(animal.x-path.x,animal.z+s)<14){
      life.wave(t);toast(deer?'林鹿抬起头，循声望来':'羊群看见了你，等一等它们');
    }
  }
  function offered(){
    if(film||opening||paused||!wardrobe.hidden||path.leg!=='valley')return '';
    if(nearHerd()){
      const run=life.company();
      if(run.invited<=run.left&&t-run.left>=3&&speed<10.55&&
          (s<3050||s>3430&&s<3550||s>3860||t-run.left<11))return '挥手同行 · F';
    }
    if(nightFord())return '切换时段 · T';
    if(!path.auto)return '';
    if(!path.flags&&!path.chimes&&s>=crest.at&&s<5958)return '穿旗 · E';
    if(path.chimes&&!path.overlook&&s>=6038&&s<6086)return '循青绸去望峰台 · E';
    return '';
  }
  outingAct.onclick=()=>{
    if(!offered())return;
    if(nearHerd())invite();
    else if(nightFord())byId('timeBtn').click();
    else if(path.chimes)path.overlook=true;
    else path.flags=startFlags();
    trailHud();
  };
  const encounter=byId('encounter');
  const title=encounter.querySelector('b')!,line=encounter.querySelector('span')!;
  function show(element:HTMLElement,visible:boolean){
    if(element.hidden===visible)element.hidden=!visible;
  }
  function hint(name='',action=''){
    show(encounter,!!name);
    if(title.textContent!==name)title.textContent=name;
    if(line.textContent!==action)line.textContent=action;
  }
  function encounters(){
    if(film||opening||paused)return hint();
    if(s>2860&&s<4120){
      const group=life.company();
      if(t-group.left<3)return hint('马群散开','回到长坡，放缓到奔跑后可再次挥手');
      if(group.invited>group.left){
        if(group.joined>=group.invited)return hint('与野马并肩','留意两侧的栗马和小马驹　·　P 摄影');
        const remaining=Math.ceil(4-group.steady);
        return hint('云影马群',speed<4.35?'按 W 提速至奔跑':speed>9.6?'按 S 放慢至奔跑':'保持奔跑　·　'+remaining+' 秒');
      }
    }
    if(s>8368&&s<8445){
      const lamb=life.lamb(),story=camp.story(t);
      if(lamb.phase==='home'&&t-lamb.arrived<9)return hint('小羊归栏','两串铃声在灯下碰到了一起。');
      if(lamb.phase==='greet'||lamb.phase==='search')return hint('牧犬带路','前方有只落单的羊羔，跟上牧犬慢慢走');
      if(lamb.phase==='wait'||lamb.phase==='walk'){
        if(speed>2.55)return hint('羊羔受惊','按 S 减到慢步，等它跟上');
        if(s>lamb.s+5&&lamb.next<4)return hint('羊羔在身后','慢步靠近小羊，沿路送往双灯羊圈');
        return hint('护送羊羔',lamb.next===4?'最后几步，牧犬会领它进圈':'沿路慢步，送小羊到左侧双灯羊圈');
      }
      if(canVisit()&&story)return hint('炉边夜话 · E 续听',story);
      if(canVisit()&&speed<2.5&&lamb.phase==='idle')return hint('围炉歇脚','添柴听故事，唤犬寻回走失的小羊');
    }
    if(path.flags){
      const {hits,next,lastHit}=path.flags,gate=flagGates[next];
      if(!gate)return hint(hits===3?'三旗迎风':'穿过 '+hits+' 道旗门','继续沿主脊骑行，或在行记里再试一次');
      const side=gate.side<0?'左 · A':'右 · D';
      const count=next?(lastHit?'穿过一门':'擦肩而过')+'　'+hits+' / 3':'山脊穿旗';
      return hint(count,side+'　点按换道　·　R 退出');
    }
    if(path.overlook)return path.viewed?hint('望峰台 · 云隙双峰','按 P 取景，W 出发回到风铃小径'):
      hint('风铃小径 · 望峰台','沿青绸绕过石堆，到台前自动驻足');
    if(nightFord())return hint('浅滩 · 夜栖','水鸟天亮后回来，可切换时段到清晨');
    const birds=life.sources().birds;
    const bird=birds?.find(b=>b.activity&&Math.hypot(b.x-path.x,b.z+s)<29);
    if(bird){
      if(bird.activity==='landing')return hint('浅滩 · 归鸟','稍等片刻，水鸟正在落回水面');
      if(bird.activity==='flight')return hint('浅滩 · 惊飞','按 P 定格白翼，试试对焦水鸟');
      if(bird.activity==='feeding')return hint('浅滩 · 觅食','按 P 摄影，选择「对焦水鸟」');
      return hint('浅滩 · 候鸟','按 S 收缰等一等，或加速惊起鸟群');
    }
    hint();
  }
  function trailHud(){
    encounters();
    if(!film&&!opening)updateSprint(sprint,speed,gait);
    const action=offered();
    show(outingAct,!!action);
    if(action&&action!==outingAct.textContent)outingAct.textContent=action;
    show(fork,canChoose())
    if(!fork.hidden){
      if(fork.getAttribute('aria-pressed')!==String(path.chimes))fork.setAttribute('aria-pressed',String(path.chimes))
      const label=path.chimes?'改走主脊　Q':'走风铃小径　Q'
      if(fork.textContent!==label)fork.textContent=label
    }
    show(hearth,canVisit())
    if(film||opening){byId('sign').classList.remove('visible');return;}
    const mark=milepost(path),index=chapterAt(mark);
    if(chapter!==index){
      chapter=index;const c=chapters[index];
      byId('location').textContent=String(index+1).padStart(2,'0')+'　'+c.name;
      // The meadow chapter runs all the way from the shelf to the gate.
      // On a quick entry, describe the actual location.
      if(c.at===13000&&Math.hypot(path.x-summit.x,s-summit.s)<42)
        showChapter('双角峰　·　雪台','向西可望见镜湖　沿路下山进入归雁草甸');
      else if(path.leg==='meadow'&&mark>=14700)
        showChapter('归雁草甸　·　合流','前方接回雪岭之门　继续下一圈');
      else if(path.lap&&c.at===5320)showChapter('雪岭之门','第 '+(path.lap+1)+' 圈　·　沿山脊重返镜湖');
      else showChapter(c.name,c.place);
    }
    const forkAhead=mark>=12940&&mark<12979?'snow':mark>=10156&&mark<10198?'ford':undefined
    if(forkAhead&&forkAhead!==lastFork&&path.auto){
      if(forkAhead==='snow')showChapter('峰顶岔口','前方减速右转上雪台　沿主路下山')
      else showChapter('溪谷岔口','右侧小径可涉浅滩　沿主路过石桥')
    }
    lastFork=forkAhead
    const site=nearbyLandmark(path.x,s)
    if(site&&site.id!==lastSite)showChapter(site.name,site.detail)
    lastSite=site?.id
    if(t>bannerUntil||path.flags||life.lamb().phase!=='idle'&&s>8380&&s<8430)byId('sign').classList.remove('visible');
    const guide=path.flags?'山脊穿旗':path.assist==='return'?'自主归路':path.assist==='skirt'?'绕行':path.assist==='leap'?'跃过矮石':
      path.blocked?'松开方向键寻找出路':path.chimes?'风铃小径':path.auto?'自动循路':'自由骑行';
    if(byId('guide').textContent!==guide)byId('guide').textContent=guide;
  }
  function restartMount(h:Horse,r:Rider,pose:Partial<RidePose>={}){
    const {root}=mount;
    disposeMount(root);horse=h;rider=r;mount=createMount(root,h,r,pose);syncCast();
  }
  function depart(k:number,h:number,point?:Entry,view:ArrivalView={}){
    const {angle=-.54,tall=false,lens=0,elevation=.06,distance=6}=view;
    opening=false;intro.hidden=true;manual();setPause(false);wardrobeOpen(false);
    stage.reset();sound.reset();lastSite=lastFork=undefined;orbit=angle;height=elevation;zoom=distance;
    vista=tall&&nearbyLandmark(point?.x??routeX(k),k)?.id==="tower"?1:0
    if(tall){height=-.095;zoom=vista?9:8.4}
    setLens(lens);
    returnAngle=dayBlend=steerLean=0;
    path=startAt(k,point?.speed,point?.chimes?'chimes':point?.flags?'flags':undefined);
    if(point?.x!==undefined&&!point.chimes){
      Object.assign(path,point.trail??{offset:point.x-routeX(k)},{x:point.x,yaw:point.yaw??0,auto:false});
    }
    sprint=new Sprint(horse);
    if(k===crest.at&&!point){height=.212;zoom=8.65;orbit=-.69}
    if(nearbyLandmark(path.x,k)?.id==='chimes'&&path.chimes){height=.14;zoom=8.8}
    s=path.s;t=meters=elapsed=0;
    hour=settings.cycle==='fixed'?settings.hour:h;
    chapter=-1;speed=path.speed;
    changeGait(point?.gait??(k===crest.at||k>=finish?2:0));
    restartMount(horse,rider);world(0);render();
  }
  function homeScreen(){
    setPause(false);wardrobeOpen(false);manual();setLens(0);
    stage.reset();sound.reset();byId('toast').hidden=true;opening=true;intro.hidden=false;lastSite=lastFork=undefined;
    intro.inert=false;
    for(const animation of intro.getAnimations())animation.cancel();
    sound.gains(true);path=startAt(0,0,'verge');
    chapter=-1;speed=s=meters=t=elapsed=steerLean=returnAngle=dayBlend=0;hour=settings.cycle==='fixed'?settings.hour:7.33;
    sprint=new Sprint(horse);changeGait(-1);restartMount(horse,rider);world(0);render();
  }
  function startRide(){
    if(!opening)return;
    departure=leaveCover(camera,camLook,mount.root.position,head,t);
    opening=false;intro.inert=true;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fade=intro.animate([{opacity:1},{opacity:0}],{duration:reduced?100:540,easing:'ease-out',fill:'forwards'});
    fade.onfinish=()=>{if(!opening)intro.hidden=true;fade.cancel();};
    if(!reduced)byId('hud').animate([{opacity:0},{opacity:1}],{duration:550,delay:180,fill:'backwards'});
    // Keep the live scene, clock, hooves, wind and pose; only the intent changes.
    controls.clear();sound.gains(false);changeGait(0);
    trailHud();
  }
  function startChapter(c:typeof chapters[number]){depart(c.at,c.hour)}
  function visitSummit(){
    const {x,s}=summit;
    const q=projectRoad(x,s)!;
    const path=startAt(13000);setRoad(path,q.at,q.offset);
    const hour=storyHour(milepost(path));
    depart(s,hour,{x,trail:positionOf(path),yaw:2.20,gait:-1},{distance:8.9,angle:-.63,elevation:.215});
  }
  function sprintTrial(profile:boolean){
    depart(996,9.5,{gait:3,speed:fastRun},{angle:-.51,lens:profile?2:0});
    if(profile)byId('sign').classList.remove('visible');
    else showChapter('金色花海','按 Shift 冲刺　·　末段可续冲');
  }
  // Only the initial position and gait are prescribed. The normal player
  // controls and collision probes own the entire ride, including the first turn.
  function fieldTrial(){
    const lake=quickRoute==='shore',low=quickRoute==='step';
    const run=quickRoute==='stone'&&params.get('pace')==='run';
    const s=lake?308:low?1007.04652:run?914.201:919.201;
    const x=lake?routeX(s)+4:low?4.2520554:4.791;
    const gait=run||lake?2:0;
    depart(s,9.5,{x,yaw:lake?-1.42:0,gait,speed:rates[gait+1]},
      lake?{angle:-.48}:run||low?{angle:1.54,elevation:-.08,distance:4.92}:{angle:-.33,elevation:.54,distance:7.25});
    byId('sign').classList.remove('visible');
  }
  byId('rideNew').onclick=startRide;
  function coverAction(id:string,action:()=>void){
    byId(id).onclick=()=>{book.close();action();};
  }
  function watchBirds(){
    depart(195,8.15,{gait:-1},{angle:-.18,elevation:.24,distance:6.2});
  }
  function rideFlags(){depart(5950,18,{gait:2,speed:6,flags:true},{angle:-.09,elevation:.235,distance:7.2})}
  function rideBells(){depart(6050,18.25,{gait:1,speed:3.75,chimes:true},{angle:-.38,elevation:.175,distance:7.7})}
  coverAction('watchBirds',watchBirds);
  coverAction('rideFlags',rideFlags);
  coverAction('rideBells',rideBells);
  function lambTrail(){depart(8392,21.4,{gait:-1},{angle:.285,elevation:.205,distance:7.65})}
  coverAction('lambTrail',lambTrail);
  function wildRide(){depart(2940,12.5,{gait:2,speed:7.4},{angle:-.24,elevation:.195,distance:8.15})}
  coverAction('wildRide',wildRide);
  coverAction('trySprint',()=>sprintTrial(true));
  function startFilm(program:Film){
    manual();toggleFilm(program);
  }
  coverAction('playFilm',()=>startFilm('prologue'));
  coverAction('playTour',()=>startFilm('tour'));
  coverAction('ridgeFilm',()=>startFilm('ridge'));
  function clock(dt:number){
    if(film==='ridge')return crest.hour+t/75;
    if(film==='tour')return stops[Math.min(11,Math.floor((t+1e-8)/5))][1];
    if(film)return 7.33+.66*t/60;
    if(dayBlend>0||settings.cycle==='fixed')return hour%24;
    if(settings.cycle==='real'){
      const now=new Date();return now.getHours()+now.getMinutes()/60+now.getSeconds()/3600;
    }
    if(opening)return hour%24;
    if(settings.cycle==='story')return storyHour(milepost(path),path.lap);
    return (hour+dt/75)%24;
  }
  function updateMount(dt:number):RideSound{
    stage.prepare(s,path.x);
    const {x,yaw}=path,y=ground(x,s),pitch=Math.atan(gradient(x,s,yaw));
    mount.root.position.set(x,y,0);mount.root.rotation.set(pitch,yaw,0,'YXZ');
    const water=isWet(y,s,x),mark=milepost(path),climate=conditions(mark,settings.weather,elapsed,settings.season);
    const leap=path.leap;
    const impacts=mount.update(t,dt,speed,steerLean,s,leap?ground:hoofGround,{water,wind:climate.wind,rest:gait===-1&&speed<.08&&Math.abs(path.turn)<.08,spur:sprint.cue,pressure:sprint.pressure,leap});
    stage.step(dt,t,s,speed,hour,density,mount.feet,water,mount.stride.cue,climate,seasonAt(settings.season,elapsed))
    return {feet:mount.feet,mark,water,x,hour,impacts,speed,s,t,yaw,spur:sprint.cue,sources:life.sources(),...climate};

  }

  function syncCast(){
    for(const el of wardrobe.querySelectorAll<HTMLElement>('[data-pick]')){
      el.setAttribute('aria-pressed',String([horse.id,rider.id].includes(el.dataset.pick??"")));
    }
    byId('castName').textContent=horse.name+' · '+rider.name;
  }
  function swap(h:Horse,r:Rider,restart=false){
    if(!restart&&horse===h&&rider===r)return;
    if(h!==horse)sprint=new Sprint(h,sprint.snapshot());
    const pose=restart?{}:mount.snapshot();
    restartMount(h,r,pose);

    if(!capture)saveCast(horse,rider);
    world(0);render();
  }
  for(const [list,container] of [[horses,'horses'],[riders,'riders']] as const){
    for(const item of list){
      const btn=document.createElement('button');btn.dataset.pick=item.id;
      btn.innerHTML='<i></i><b>'+item.name+'</b><small>'+item.type+'</small>';
      if('sprint' in item){
        const {peak,capacity,duration}=item.sprint;
        const hint=document.createElement('small');
        hint.className='ability';
        hint.textContent=capacity+' 次 · '+Math.round(peak*3.6)+' km/h';
        btn.title='每次冲刺 '+duration+' 秒，平地峰值 '+peak+' 米/秒';
        btn.append(hint);
      }
      btn.style.setProperty('--base',item.coat);btn.style.setProperty('--edge','scarf' in item?item.scarf:item.locks[2]);
      btn.onclick=()=>'locks' in item?swap(item,rider):swap(horse,item);
      byId(container).append(btn);
    }
  }
  syncCast();
  let detail=0;
  function focusHair(){
    manual();setLens(0);detail=(detail+1)%3;
    byId('focus').textContent=['鬃毛特写','马尾特写','全身视角'][detail]+' · J';
    returnAngle=0;orbit=detail===2?-1.14:-1.53;height=.02;
    zoom=detail?3.45:5.16;
  }
  function wardrobeOpen(open:boolean){
    vista=0;detail=0;byId('focus').textContent='鬃毛特写 · J';
    wardrobe.hidden=!open;byId('castBtn').setAttribute('aria-expanded',String(open));
    if(open){
      manual();setLens(0);orbit=-1.46;zoom=5.16;height=.012;returnAngle=0;
    }else{orbit=-.54;zoom=6;height=.06;}
  }
  byId('castBtn').onclick=()=>wardrobeOpen(wardrobe.hidden);
  byId('done').onclick=()=>wardrobeOpen(false);
  byId('focus').onclick=focusHair;
  byId('pat').onclick=()=>mount.pat(t);
  byId('greet').onclick=invite;
  function manual(){
    if(!film)return;
    film=false;chapter=-1;document.body.classList.remove('film');
    orbit=-.54;height=.06;zoom=6;
    const delta=Math.atan2(camera.position.x-mount.root.position.x,camera.position.z)-head-orbit;
    returnAngle=Math.atan2(Math.sin(delta),Math.cos(delta));
    byId('mode').textContent='序章短片';
    byId('chapter').textContent='自由骑行';
  }
  function steerNow(){
    if(path.flags)return;
    manual();
    path.manual=true;
    path.auto=path.verge=path.chimes=path.overlook=false;
    trailHud();
  }
  function changeGait(next:number){
    gait=clamp(next,-1,3);
    if(gait!==3)sprint.cancel();
    updateSprint(sprint,speed,gait);
    document.querySelectorAll('#marks i').forEach((el,i)=>el.classList.toggle('on',i<=gait));
  }
  function requestSprint(){
    if(opening||paused||studio.active||book.active)return;
    manual();
    if(path.blocked){
      toast('先松开方向键，让马自行转向');
      return;
    }
    const result=sprint.press();
    if(result==='started'){
      changeGait(3);
      if(quickRoute==='sprint'&&t<3.4)byId('sign').classList.remove('visible');
    }
    if(result==='empty'&&!sprint.active)toast('马力恢复中，等一片羽毛点亮');
    updateSprint(sprint,speed,gait);
  }
  function setGait(step:number){
    manual();
    if(step>0&&gait===3){requestSprint();return;}
    if(step<0&&sprint.active){sprint.cancel();changeGait(3);return;}
    changeGait(gait+step);
  }
  function toggleFilm(program:Film='prologue'){
    if(film){manual();return;}
    stage.reset();sound.reset();opening=false;intro.hidden=true;film=program;ticks();
    wardrobeOpen(false);setLens(0);shot=-1;returnAngle=0;t=meters=elapsed=lane=steerLean=dayBlend=skipHours=0;
    const ridge=program==='ridge';
    sprint=new Sprint(horse);
    path=ridge?startAt(crest.at,0,'chimes'):startAt(0,1.65);
    s=path.s;speed=path.speed;hour=ridge?crest.hour:7.33;camReady=false;
    document.body.classList.add('film');byId('mode').textContent='接管骑行';
    setPause(false);changeGait(ridge?ridgeGait(0):0);swap(horse,rider,true);
  }
  byId('mode').onclick=()=>toggleFilm();
  byId('clean').onclick=()=>document.body.classList.toggle('clean');
  canvas.ondblclick=()=>{
    if(studio.active&&!byId('showPanel').hidden)byId('showPanel').click();
    else document.body.classList.remove('clean');
  };
  // Return focus to riding after a pointer click so Space still pauses.
  document.addEventListener('click',e=>{
    if(e.detail>0&&e.target instanceof Element)e.target.closest('button')?.blur();
  });
  function setPause(value:boolean){
    paused=value;document.body.classList.toggle('paused',paused);controls.clear();sound.gains(paused);
    byId('pauseMark').setAttribute('d',paused?'M6 4l14 8-14 8z':'M6 5h4v14H6zm8 0h4v14h-4z');
    card.hidden=!paused;if(paused){card.innerHTML='旅途暂歇<br><button id="resume">继续骑行</button>';byId('resume').onclick=()=>setPause(false);}
  }
  function nextTime(){
    if(settings.cycle==='real'||settings.cycle==='story')settings.cycle='fixed';
    const target=[6.5,12,18.5,22].find(h=>h>hour+.35)??30.5;
    skipHours=target-hour;dayBlend=1.5;
    if(settings.cycle==='fixed'){settings.hour=target%24;if(!capture)save('options',settings);}
  }
  async function audio(){
    const on=await sound.toggle(paused||muted||opening)
    // The journal may close, or the ride may pause while samples decode.
    sound.gains(paused||muted||opening)
    const button=byId('audioBtn'),label=on?'关闭空间音效':'开启空间音效'
    input('listen').checked=on
    button.title=label+'（M）'
    button.setAttribute('aria-label',label)
    byId('soundMark').setAttribute('d',on?'M15 8q5 4 0 8m3-11q8 7 0 14':'m16 9 6 6m0-6-6 6')
  }
  byId('timeBtn').onclick=()=>{manual();nextTime();};byId('audioBtn').onclick=audio;byId('pauseBtn').onclick=()=>setPause(!paused);
  function backToTrail(){
    if(opening){startRide();return;}
    manual();controls.clear();sprint.cancel();const lap=path.lap;path=startAt(milepost(path),speed);path.lap=lap;s=path.s;camReady=false;cut=true;
    restartMount(horse,rider,mount.snapshot());world(0);render();
  }
  const controls=bindControls(canvas,{studio,book,paused:()=>paused,opening:()=>opening,
    manual:steerNow,gait:setGait,orbitStart(){departure=null;escortView=false;vista=0;manual();if(lensId)setLens(0)},
    orbit(dx,dy){orbit-=dx*.006;height=clamp(height+dy*.003,-.13,.74)},
    zoom(step){escortView=false;zoom=clamp(zoom+step*.35,3.1,9)},key:shortcut})
  function shortcut(code:string){
    if(code==='Space'){setPause(!paused);return;}if(code==='KeyM')audio();if(paused)return;
    if(code==='KeyP')byId('photo').click();
    if(code==='KeyV')byId('lens').click();
    if(code==='KeyR')backToTrail();
    if(code==='KeyC')toggleFilm();
    if(code==='KeyB')wardrobeOpen(wardrobe.hidden);
    if(code==='Escape'){if(!wardrobe.hidden||detail)wardrobeOpen(false);document.body.classList.remove('clean');}
    if(code==='Digit1')swap(horses[(horses.indexOf(horse)+1)%horses.length],rider);
    if(code==='Digit2')swap(horse,riders[(riders.indexOf(rider)+1)%riders.length]);
    if(code==='KeyF')invite();
    if(code==='KeyG')mount.pat(t);
    if(code==='KeyJ')focusHair();
    if(code==='KeyH')byId('clean').click();
    if(code==='ShiftLeft'||code==='ShiftRight')requestSprint();
    if(['KeyA','KeyD','ArrowLeft','ArrowRight'].includes(code))steerNow();
    if(['KeyW','ArrowUp'].includes(code))setGait(1);
    if(['KeyS','ArrowDown'].includes(code))setGait(-1);
    if(code==='KeyT'){manual();nextTime();}
    if(code==='KeyQ'&&canChoose())fork.click()
    if(code==='KeyE'){
      if(canVisit())byId('stoke').click()
      else if(!nearHerd()&&!nightFord())outingAct.click()
    }
    if(code==='KeyL')byId('whistle').click()
    if(code==='KeyN')byId('dawn').click()
  }
  // A restored browser history entry should start like a new page.
  addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!opening&&!studio.active&&!book.active){setPause(true);}});
  if(params.get('renderer')==='webgpu'&&backend!=='WebGPU')toast('WebGPU 不可用，已切换到 WebGL 2')
  let lastW=0,lastH=0,scale=Math.min(1.4,window.devicePixelRatio||1);
  function resize(){
    const w=innerWidth,h=innerHeight;if(w===lastW&&h===lastH)return;lastW=w;lastH=h;
    renderer.setSize(w,h,false);renderer.setPixelRatio(scale);camera.aspect=w/h;camera.updateProjectionMatrix();
  }
  function world(dt:number){
    t+=dt;
    if(!opening)elapsed+=dt;
    if(film){
      if(film==='ridge'){
        const goal=ridgeGait(t-dt);
        if(goal!==gait)changeGait(goal);
        if(t+1e-8>=saluteAt&&t-dt+1e-8<saluteAt)mount.salute(t);
      }else if(film==='tour'){
        const next=Math.min(11,Math.floor((t+1e-8)/5));
        if(shot!==next){
          const [at,,target]=stops[next];
          changeGait(target);speed=rates[target+1];
          path=startAt(at+speed*1.6,speed);s=meters=path.s;camReady=false;
          if(next===0)mount.pat(t);
          if(next===1)mount.salute(t);
        }
      }else{
        if(t>=6.5&&t-dt<6.5)mount.pat(t);
        const goal=t<10?0:t<18||t>=54?1:2;
        if(goal!==gait)changeGait(goal);
      }
      if(t>=60-1e-8)manual();
    }
    const steer=controls.steer(dt);
    const previousX=path.x,previousS=path.s;
    travel(path,dt,gait,steer,film==='tour'||film==='prologue',sprint);
    s=path.s;speed=path.speed;lane=path.offset;
    if(path.overlook&&!path.viewed&&s>=overlook.at-speed*.32){
      path.viewed=true;changeGait(-1);
      if(lensId===0&&wardrobe.hidden){
        orbit=-Math.atan2(summit.x-path.x,summit.s-s)-path.yaw;
        height=-.036;zoom=7.8;
      }
    }
    const {x,yaw}=path,y=ground(x,s);
    // Only count real motion. Chapter cuts and the nominal 14.8 → 5.32
    // milepost change are never part of the measured distance.
    if(previousS!==s||previousX!==x)
      meters+=Math.hypot(x-previousX,s-previousS,y-ground(previousX,previousS));
    if(dayBlend>0){const part=Math.min(dt,dayBlend);hour+=skipHours*part/dayBlend;skipHours*=1-part/dayBlend;dayBlend-=part;}
    hour=clock(dt);
    const bank=clamp(path.turn*Math.max(speed*.21,.82),-1.55,1.55);
    steerLean=camReady?lerp(steerLean,bank,1-Math.exp(-dt*6.5)):bank;
    const soundState=updateMount(dt);
    head=camReady?head+angleDelta(yaw-head)*(1-Math.exp(-dt*4.8)):yaw;
    // Arc around the horse when taking control from a side shot.
    returnAngle*=Math.exp(-dt*3.8);
    // At speed, reveal a little more of the horse's side in the usual chase
    // view. Preserve a centred rear view, the player's orbit and close-ups.
    const follow=!lensId&&!detail&&wardrobe.hidden&&settings.sprintFov;
    const rush=follow?mount.stride.extension:0,kick=follow?mount.stride.cue:0;
    const swing=.36*rush*Math.sin(2*orbit)*Math.max(0,Math.cos(orbit));
    const angle=head+orbit+returnAngle+swing;
    const dist=zoom*(1+.075*clamp((speed-1.65)/8.85,0,1)-.052*rush+.061*kick)*Math.max(1,.88/camera.aspect);
    eye.set(x+dist*Math.sin(angle)*Math.cos(height),y+2.05+dist*Math.sin(height)-.39*rush-.11*kick,dist*Math.cos(angle)*Math.cos(height));
    eye.y=Math.max(eye.y,ground(eye.x,s-eye.z)+.48);
    // Look slightly above the saddle so that the snowline stays in the rider's field of view.
    if(speed>.05||lensId)vista=Math.max(0,vista-dt)
    aim.set(x-.67*Math.sin(head),y+1.72+1.28*vista-.07*rush+.13*mount.stride.flight,-.67*Math.cos(head));
    if(detail){
      const z=detail===1?-.9:1.28;
      aim.set(x+z*Math.sin(yaw),y+(detail===1?2.01:1.21),z*Math.cos(yaw));
      eye.set(aim.x+dist*Math.sin(angle)*Math.cos(height),aim.y+.21+dist*Math.sin(height),
        aim.z+dist*Math.cos(angle)*Math.cos(height));
      eye.y=Math.max(eye.y,ground(eye.x,s-eye.z)+.42);
    }
    if(!wardrobe.hidden){
      if(!detail)aim.y=y+1.52;
      if(camera.aspect>1.16){
        aim.x-=Math.cos(angle)*dist*(detail?.107:.16);
        aim.z+=Math.sin(angle)*dist*(detail?.107:.16);
      }else aim.y-=dist*(detail?.084:.13);
    }
    const leaving=!!departure;
    if(film){
      const sequence=film==='ridge'?ridgeShots:shots;
      const next=film==='tour'?composeTour(t,camera,eye,aim,x,y,head):
        compose(t,camera,eye,aim,x,y,head,camera.aspect,sequence);
      eye.y=Math.max(eye.y,ground(eye.x,s-eye.z)+.68);
      if(shot!==next){
        cut=true;shot=next;byId('chapter').textContent=film==='tour'?chapters[chapterAt(s)].name:sequence[next][1];
        byId('number').textContent=String(next+1).padStart(2,'0');
      }
      byId('bar').style.transform='scaleX('+t/60+')';
      byId('elapsed').textContent='00:'+String(Math.floor(t)).padStart(2,'0');
    }else if(opening){
      const vertical=camera.aspect<.97,r=vertical?Math.max(6.4,3.4/camera.aspect):Math.max(5.96,7.7/camera.aspect);
      const a=head-(vertical?2.53:1.99)+.09*Math.cos(t*.115);
      eye.set(x+Math.sin(a)*r,y+1.52+.08*Math.sin(t*.37),r*Math.cos(a));
      aim.set(x-Math.cos(a)*(vertical?.13:1.55),y+(vertical?.40:1.47),Math.sin(a)*(vertical?.13:1.55));
      camera.fov=vertical?53:38;camera.updateProjectionMatrix();
    }else{
      const rigView=rig(lensId,eye,aim,head,mount,camera,s,t,settings.sprintFov?speed:0);
      if(escortView&&!lensId&&!detail&&wardrobe.hidden) shepherdView(eye,aim,mount.root.position,s,t,life.lamb(),camera.aspect);
      const lens=detail?33:rigView.lens+10*vista;
      if(lensId&&rigView.cut){cut=true;camReady=false;}
      if(!camReady||departure)camera.fov=lens;
      camera.fov=lerp(camera.fov,lens,1-Math.exp(-dt*6));
      if(Math.abs(camera.fov-lens)<.01)camera.fov=lens;
      if(departure?.(t,eye,aim,mount.root.position,head))departure=null;
      camera.updateProjectionMatrix();
    }
    const chasing=!film&&!opening&&!leaving&&!lensId&&!detail&&wardrobe.hidden;
    if(!camReady||!chasing)trailPull=0;
    if(chasing)trailPull=clearTrail(eye,aim,s,dt,trailPull);
    if(film||opening||leaving||!camReady||lensId===4){camera.position.copy(eye);camLook.copy(aim);camReady=true;}
    const followRate=1-Math.exp(-dt*8);
    if(!film&&!opening&&!lensId)orbitEye(camera.position,eye,x,followRate);
    else camera.position.lerp(eye,followRate);
    camLook.lerp(aim,1-Math.exp(-dt*8.8));
    if(chasing)camera.position.y=Math.max(camera.position.y,ground(camera.position.x,s-camera.position.z)+.42);
    if(!film&&!opening&&(lensId===0||lensId===7))mount.clearCamera(camera.position,camLook);
    camera.lookAt(camLook);
    soundState.listener=listenerPose(camera,s);
    if(capture)capturedSound=soundState
    if(!opening&&dt>0)sound.tick(soundState.impacts,speed,t,s,soundState);
    trailHud();
    byId('clock').textContent=[Math.floor(hour),Math.floor((hour%1)*60)].map(v=>String(v).padStart(2,'0')).join(':');
    byId('時').textContent=hour<5?'星夜':hour<9?'清晨':hour<16?'白昼':hour<20?'薄暮':'星夜';
    byId('distance').textContent=meters<1000?String(Math.floor(meters)):(meters/1000).toFixed(2);byId('unit').textContent=meters<1000?'m':'km';
  }
  function render(photo:Photo|null=null){
    if(lost)return
    const weather=settings.weather;
    const options={quality,weather,season:settings.season,elapsed,mark:milepost(path),bloom:quality||settings.tier===0||photo?settings.bloom:0,blur:settings.blur,...photo};
    const lighting=photo?.hour??hour;
    mount.drawHair()
    stage.render(s,t,lighting,photo?0:speed,density,options,cut,path.flags);cut=false;

  }
  card.hidden=true;changeGait(0);setQuality();resize();sound.music(settings.music);
  if(quickRoute==='ridge-film')startFilm('ridge');
  else if(quickRoute==='birds')watchBirds();
  else if(quickRoute==='flags')rideFlags();
  else if(quickRoute==='ribbons')rideBells();
  else if(quickRoute==='lamb')lambTrail();
  else if(quickRoute==='herd')wildRide();
  else if(quickRoute==='sprint')sprintTrial(params.get('view')==='side');
  else if(freeTrial)fieldTrial();
  else if(quickRoute==='lookout')visitSummit();
  else if(stop!==undefined){
    const h=storyHour(stop),hour=settings.cycle==='fixed'?settings.hour:h;
    depart(stop,hour,{gait:2,speed:7.4},
      quickRoute==='descent'?{angle:-.69,elevation:.212,distance:8.65}:
      {angle:quickRoute==='summit'?-.86:quickRoute==='bay'?-.7:-.42,elevation:.105,distance:7.3});
  }
  else if(quickRoute==='ridge'||quickRoute==='chimes'){
    startChapter(crest);
    if(quickRoute==='chimes')fork.click();
  }else if(opening)homeScreen();else world(0);
  const simulation=fixedClock(world);
  const measure=params.has('metrics')?diagnostics(canvas,renderer):null
  let submitted=0
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    lost=true;sound.gains(true)
    card.hidden=false;card.textContent='图形设备连接中断，正在等待恢复。'
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false;card.hidden=true;lastW=0;cut=true;renderer.reset();simulation.reset()
    if(!opening)setPause(true)
    resize();render()
  })
  let previous=performance.now();
  function draw(now:number){
    const elapsed=Math.max(0,(now-previous)/1000);previous=now;
    const dt=Math.min(.20,elapsed);
    if(lost){requestAnimationFrame(draw);return}
    if(paused||studio.active||book.active||document.hidden)submitted=0
    if(!paused&&!book.active&&!studio.active&&!document.hidden){
      resize();
      if(simulation.advance(dt)>0){
        render()
        if(submitted&&!opening)measure?.((now-submitted)/1000,quality)
        if(submitted&&settings.tier<0&&budget.sample((now-submitted)/1000))applyBudget()
        submitted=now
      }
    }
    requestAnimationFrame(draw);
  }
  if(params.has('inspect')){
    Object.assign(window,{rideInspect:{state:()=>({film:!!film,tour:film==='tour',ridgeFilm:film==='ridge',opening,chapter:chapterAt(milepost(path)),mark:milepost(path),quality,lensId,photo:studio.active,weather:settings.weather,
      season:settings.season,seasonName:seasonName(settings.season,elapsed),sky:conditions(milepost(path),settings.weather,elapsed,settings.season),shot,path,meters,s,lane,speed,gait,hour,t,paused,orbit,
      sprint:{...sprint.snapshot(),active:sprint.active,charges:sprint.charges,refill:sprint.refill,canLink:sprint.canLink},
      objects:scene.children.length,backend,textures:renderer.inspect().textures,programs:renderer.inspect().programs,geometries:renderer.inspect().geometries}),
      snapshot:()=>({t,s,hour,x:path.x,yaw:path.yaw,head,pose:mount.snapshot(),horse:horse.id,rider:rider.id,
        life:life.snapshot(),stokedAt:camp.snapshot(),camera:camera.position.toArray(),target:camLook.toArray(),fov:camera.fov}),
      audio:()=>sound.inspect(),soundStep:()=>capturedSound&&soundStep(capturedSound,capturedSound.t),
      spatial:()=>({listener:listenerPose(camera,s),sources:life.sources()}),
      trail:()=>({mark:milepost(path),lap:path.lap,leg:path.leg,along:path.along,x:path.x,s,yaw:path.yaw,
        level:mount.root.position.y,auto:path.auto,blocked:path.blocked,clear:passable(path.x,s),hour,t,gait,speed,meters}),
      payload:()=>geometryPayload(scene),
      graphics:()=>renderer.inspect(),motion:()=>mount.inspect(),hair:()=>mount.hair(),
      // A subject-relative camera for motion studies. Simulation and input
      // still run through the same world step as the interactive ride.
      portrait(azimuth:number,radius:number,height:number,target:number,lead:number,fov:number,hardCut:boolean){
        const {x,y}=mount.root.position,angle=head+azimuth;
        camera.position.set(x+radius*Math.sin(angle),y+height,radius*Math.cos(angle));
        camera.position.y=Math.max(camera.position.y,ground(camera.position.x,s-camera.position.z)+.56);
        camera.fov=fov;camera.updateProjectionMatrix();
        camera.lookAt(x-lead*Math.sin(head),y+target,-lead*Math.cos(head));
        cut=hardCut;render();
      },
      advance(seconds:number,drawFrame=true){
        if(studio.active||book.active||paused)return;
        resize();const steps=Math.max(1,Math.ceil(seconds*60));for(let i=0;i<steps;i++)world(seconds/steps);if(drawFrame)render();},
      jump(k:number,h:number){resize();manual();path=startAt(k,speed);s=path.s;meters=k;hour=h;camReady=false;world(.016);render();}}});
  }
  if(capture)render();else requestAnimationFrame(draw);
}
run().catch(err=>{card.hidden=false;card.textContent='场景未能启动。请在启用硬件加速的 Chrome 或 Edge 中打开。 '+String(err);console.error(err);});
