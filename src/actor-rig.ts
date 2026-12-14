import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import type {StridePose} from './stride.js';
import type {Mood} from './behavior.js';
import {fastRun} from './sprint.js';

export const legNames=['Front_L','Front_R','Hind_L','Hind_R'];
export const legJoints=legNames.flatMap((name,i)=>
  (i<2?['UpperArm','Forearm','Cannon','Pastern','Knee','Shoulder']:['Thigh','Gaskin','Cannon','Pastern','Hock','Hip'])
    .map(part=>name+'_'+part));
export interface Joint {
  name:string;parent?:string;driver:T.Object3D;pieces:T.Mesh[];
}
export interface Source {
  horse:Joint[];rider:Joint[];
}
// Keep the authored GLB clip name stable for previous mount packs.
const speeds={Idle:0,Walk:1.65,Trot:3.75,Gallop:7.4,Sprint:fastRun};
type Clip=keyof typeof speeds|'Salute';
const names:Clip[]=['Idle','Walk','Trot','Gallop','Sprint','Salute'];
export const boneNames={
  horse:['Horse_Body',...legJoints,...legNames.map(name=>name+'_Hoof'),'Horse_Neck','Horse_Poll'],
  rider:['Rider_Seat','Rider_Spine','Rider_Head',...['L','R'].flatMap(side=>
    ['Arm','Forearm','Thigh','Boot'].map(part=>'Rider_'+side+'_'+part))]
};
export interface Wardrobe {cape?:T.Texture;silk?:T.Texture;iris?:T.Texture}
interface Asset {
  wardrobe:Wardrobe;
  scene:T.Group;clips:Map<Clip,T.AnimationClip>;file:string;bytes:number;meshes:number;joints:number;
}
const assets=new Map<string,Asset>();
const shared=new WeakSet<object>();
export function sharedAsset(resource:object){return shared.has(resource);}
export function registerActor(id:string,role:keyof Source,scene:T.Group,animations:T.AnimationClip[],bytes:number){
  let meshes=0,joints=0;
  const clips=new Map<Clip,T.AnimationClip>();
  for(const name of names){
    const clip=animations.find(clip=>clip.name===name);
    if(!clip||!clip.validate()||clip.duration<=0)throw Error(id+' 缺少有效动作 '+name);
    clips.set(name,clip);
  }
  for(const name of boneNames[role])if(!scene.getObjectByName(name))throw Error(id+' 缺少骨骼 '+name);
  const simulated:T.Mesh[]=[],wardrobe:Wardrobe={};
  scene.traverse(node=>{
    if(node instanceof T.Bone)joints++;
    if(!(node instanceof T.Mesh))return;
    if(node.userData.simulated){
      const mat=node.material;
      if(mat instanceof T.MeshStandardMaterial&&mat.map){
        if(mat.name==='Rider_Cape')wardrobe.cape=mat.map;
        if(mat.name==='Rider_Silk')wardrobe.silk=mat.map;
        if(mat.name==='Rider_Iris')wardrobe.iris=mat.map;
        shared.add(mat.map);
      }
      simulated.push(node);return;
    }
    shared.add(node.geometry);
    for(const mat of Array.isArray(node.material)?node.material:[node.material]){
      shared.add(mat);
      if(mat instanceof T.MeshStandardMaterial&&mat.map)shared.add(mat.map);
    }
    if(node instanceof T.SkinnedMesh){node.frustumCulled=false;meshes++;}
  });
  for(const part of simulated)part.removeFromParent();
  if(!meshes||!joints)throw Error(id+' 缺少蒙皮');
  assets.set(id,{scene,wardrobe,clips,file:id+'.glb',bytes,meshes,joints});
}

function instantiate(asset:Asset,parent:T.Group){
  // SkeletonUtils makes the pose private and leaves geometry and maps shared.
  const model=clone(asset.scene);
  parent.add(model);
  function joint(name:string){
    const joint=model.getObjectByName(name);
    if(!joint)throw Error(asset.file+' 缺少 '+name);
    return joint;
  }
  // Keep sampled FK separate from IK. Writing the solved pose back into
  // PropertyMixer targets would corrupt its cache on a paused frame or seek.
  const fk=new T.Group();
  for(const name of ['Horse_Body','Horse_Neck','Horse_Poll','Rider_Seat','Rider_Spine','Rider_Head']){
    const source=model.getObjectByName(name);
    if(source)fk.add(source.clone(false));
  }
  const mixer=new T.AnimationMixer(fk);
  const actions=names.map(name=>{
    const clip=asset.clips.get(name)!;
    const tracks=clip.tracks.filter(track=>fk.getObjectByName(track.name.split('.')[0]));
    const action=mixer.clipAction(new T.AnimationClip(name,clip.duration,tracks)).play();
    action.paused=true;
    return {action,name,span:clip.duration};
  });
  // Sample at the simulation clock, including replay seeks and the 1 -> 0 wrap.
  function mix(weights:Record<Clip,number>,time:number,phase:number,gesture:number){
    for(const {action,name,span} of actions){
      action.time=name==='Idle'?time%span:name==='Salute'?T.MathUtils.clamp(time-gesture,0,span):phase*span;
      action.setEffectiveWeight(weights[name]);
    }
    mixer.update(0);
  }
  return {model,wardrobe:asset.wardrobe,joint,mix,sample:(name:string)=>fk.getObjectByName(name)!};
}

export function attachActors(root:T.Group,body:T.Group,horseId:string,riderId:string){
  const h=assets.get(horseId),r=assets.get(riderId);
  if(!h||!r)return;
  const horse=instantiate(h,root),rider=instantiate(r,body);
  const weights={Idle:1,Walk:0,Trot:0,Gallop:0,Sprint:0,Salute:0};
  const trunk=horse.sample('Horse_Body'),neck=horse.sample('Horse_Neck'),poll=horse.sample('Horse_Poll');
  const seat=rider.sample('Rider_Seat'),chest=rider.sample('Rider_Spine'),head=rider.sample('Rider_Head');
  function sample(t:number,speed:number,gesture:number,pose:StridePose,turn:number){
    const move=T.MathUtils.smoothstep(speed,.05,speeds.Walk);
    const sprint=T.MathUtils.smoothstep(speed,speeds.Gallop,speeds.Sprint);
    const salute=.84*(1-move)*T.MathUtils.smoothstep(t-gesture,0,.28)*(1-T.MathUtils.smoothstep(t-gesture,1.5,1.92));
    weights.Idle=(1-move)-salute;
    weights.Walk=move*(1-pose.trot);
    weights.Trot=move*pose.trot*(1-pose.run);
    weights.Gallop=move*pose.run*(1-sprint);
    weights.Sprint=move*pose.run*sprint;
    weights.Salute=salute;
    horse.mix(weights,t,pose.phase,gesture);
    rider.mix(weights,t,pose.phase,gesture);
    // Fade the base clip as the legs leave the diagonal canter. At full
    // extension the keyed racing cycle owns the trunk and all four contacts.
    const fk=.83*(1-.78*pose.run)*(1-pose.extension)*(1-pose.flight);
    body.position.lerp(trunk.position,fk);
    body.quaternion.slerp(trunk.quaternion,fk);
    body.rotateZ(-fk*turn*.025*move);
    pose.pitch=body.rotation.x;pose.roll=body.rotation.z;
    pose.bob=body.position.y+1.45*(Math.cos(pose.pitch)*Math.cos(pose.roll)-1);
  }
  // Overlay gaze, head lowering and the rider's reactions. Each animation sample
  // contributes to the actual IK targets, including the hand-to-bit constraint.
  function posture(source:{seat:T.Group;chest:T.Group;head:T.Group;neck:T.Group;poll:T.Group},mood:Mood,pose:StridePose){
    // The historical GLB "Sprint" cycle is the fast-run base pose. Leave
    // room for the extra fold at the hips and the horse's extended neck.
    const free=(1-mood.pat)*(1-mood.lower)*(1-.74*pose.run)*(1-pose.extension)*(1-pose.flight);
    source.seat.position.lerp(seat.position,.68*free);
    source.seat.quaternion.slerp(seat.quaternion,.45*free);
    source.chest.quaternion.slerp(chest.quaternion,.46*free);
    source.head.quaternion.slerp(head.quaternion,.31*free);
    source.neck.quaternion.slerp(neck.quaternion,.53*free);
    source.poll.quaternion.slerp(poll.quaternion,.49*free);
    source.neck.updateMatrix();source.poll.updateMatrix();
  }
  function bind(source:Source){
    const links=[...source.horse.map(j=>({joint:horse.joint(j.name),driver:j.driver})),
      ...source.rider.map(j=>({joint:rider.joint(j.name),driver:j.driver}))];
    // Same local axes in the runtime and authoring hierarchies. The rider head
    // is offset by the unanimated pivot below the upper body.
    return ()=>{
      for(const {joint,driver} of links){
        joint.position.copy(driver.position);
        if(joint.name===head.name)joint.position.y-=1.91;
        joint.quaternion.copy(driver.quaternion);
        joint.scale.copy(driver.scale);
      }
    };
  }
  return {sample,posture,bind,horse,rider,inspect:()=>({
    source:'glb',assets:[h.file,r.file],bytes:h.bytes+r.bytes,meshes:h.meshes+r.meshes,
    joints:h.joints+r.joints,wardrobeMaps:Object.keys(r.wardrobe),weights:{...weights},trunk:trunk.quaternion.toArray(),spine:chest.quaternion.toArray()
  })};
}
