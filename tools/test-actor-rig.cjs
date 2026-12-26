const {chromium}=require('playwright-core');
const {build}=require('esbuild');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const assert=require('node:assert/strict');

async function check(){
  const result=await build({stdin:{contents:`
      export {preloadCast} from './src/actor-assets.ts';
      export {horses,riders} from './src/cast.ts';
      export {createRig} from './src/lenses.ts';
      export {Sprint} from './src/sprint.ts';
      export {travel,startAt} from './src/navigation.ts';
      export {createMount,disposeMount} from './src/mount.ts';
      export * as T from 'three';
    `,resolveDir:root},
    bundle:true,write:false,format:'iife',globalName:'rig',loader:{'.glb':'file'},outdir:'/tmp/actors',assetNames:'[name]'});
  const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const errors=[],requests=[];
  try{
    const page=await browser.newPage({viewport:{width:720,height:660}});
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const file=new URL(route.request().url()).pathname;
      if(file==='/')return route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><style>body{margin:0}</style>'});
      if(file.endsWith('.glb')){
        requests.push(file);
        return route.fulfill({contentType:'model/gltf-binary',path:path.join(root,'assets/cast',file)});
      }
      return route.abort();
    });
    await page.goto('http://cast.test/');
    await page.addScriptTag({content:result.outputFiles.find(f=>f.path.endsWith('.js')).text});
    await page.evaluate(async()=>{
      const {T}=rig;
      window.scene=new T.Scene();
      scene.background=new T.Color(0xbbc7ca);
      window.camera=new T.PerspectiveCamera(29,720/660,.01,100);
      window.renderer=new T.WebGLRenderer({antialias:true});
      renderer.setSize(720,660);
      document.body.appendChild(renderer.domElement);
      const sun=new T.DirectionalLight(0xffeed4,2);
      sun.position.set(-3,4,-2);
      scene.add(sun,new T.HemisphereLight(0xddeaff,0x88755a,1.85));
      window.draw=(horse,rider)=>{
        if(window.mount){
          scene.remove(mount.root);
          rig.disposeMount(mount.root);
        }
        window.mount=rig.createMount(new T.Group(),rig.horses[horse],rig.riders[rider]);
        scene.add(mount.root);
      };
      window.frame=(x,z)=>{
        mount.drawHair();
        camera.position.set(x,2.3,z);
        camera.lookAt(0,1.55,-.24);
        renderer.render(scene,camera);
      };
      draw(0,0);
      mount.update(0,0,0,0,0,()=>0);
      if(mount.inspect().rig.source!=='procedural')throw Error('Unexpected fallback');
      frame(-6,-4);
    });
    const save=async file=>{
      if(!process.env.CAST_PREVIEW)return;
      await fs.mkdir(process.env.CAST_PREVIEW,{recursive:true});
      await page.screenshot({path:path.join(process.env.CAST_PREVIEW,file+'.png')});
    };
    await save('original');
    await page.evaluate(()=>Promise.all([rig.preloadCast(),rig.preloadCast()]));
    assert.equal(requests.length,6);
    const sources=new Set();
    for(let i=0;i<9;i++){
      const data=await page.evaluate(i=>{
        const {T}=rig;
        draw(Math.floor(i/3),i%3);
        window.time=0;window.distance=0;
        mount.update(0,0,0,0,0,()=>0);
        frame(-6,-4);
        const state=mount.inspect().rig;
        if(state.source!=='glb'||state.joints!==42||state.meshes!==5||state.wardrobeMaps.length!==3)throw Error(JSON.stringify(state));
        const skin=mount.root.getObjectByName('Horse_Coat');
        if(!(skin instanceof T.SkinnedMesh))throw Error('No loaded coat');
        if(i===0)window.first=skin.geometry;
        if(i<3&&first!==skin.geometry)throw Error('Mesh duplicated on rider change');
        return state.assets.join('+');
      },i);
      sources.add(data);
      await save('pair'+i);
    }
    assert.equal(sources.size,9);
    const metrics=await page.evaluate(()=>{
      const {T}=rig;
      const skin=mount.root.getObjectByName('Horse_Coat');
      const pos=skin.geometry.attributes.position;
      const tips=[];
      for(let i=0;i<pos.count;i++)if(pos.getY(i)<.093&&pos.getX(i)<0&&pos.getZ(i)<0)tips.push(i);
      let correction=0,maxGap=0,drift=0,contacts=0,penetration=0,blends=0,prior;
      const strides=new Set(),point=new T.Vector3();
      for(let i=0;i<390;i++){
        const speed=10.5*Math.min(1,i/330);
        distance+=speed/60;time+=1/60;
        mount.root.rotation.y=.3*Math.sin(time);
        mount.update(time,1/60,speed,Math.cos(time)*.3,distance,(x,s)=>.04*Math.sin(x+s));
        mount.root.updateMatrixWorld(true);
        const {rig:state,feet}=mount.inspect();
        const weights=Object.values(state.weights);
        if(Math.abs(weights.reduce((a,b)=>a+b,0)-1)>.00001)throw Error('Weights');
        if(weights.filter(w=>w>.01).length===2)blends++;
        for(const [name,w] of Object.entries(state.weights))if(w>.97)strides.add(name);
        if(prior)feet.forEach((f,k)=>{
          if(f.down&&prior[k].down)drift=Math.max(drift,Math.hypot(...f.sole.map((q,j)=>q-prior[k].sole[j])));
        });
        prior=feet;
        const hoof=mount.root.getObjectByName('Front_L_Hoof');
        const coronet=new T.Vector3(0,.077,.003).applyMatrix4(hoof.matrixWorld);
        for(const j of tips){
          skin.applyBoneTransform(j,point.fromBufferAttribute(pos,j));
          maxGap=Math.max(maxGap,point.applyMatrix4(skin.matrixWorld).distanceTo(coronet));
        }
        if(state.cloth){
          contacts+=state.cloth.contacts;correction=Math.max(correction,state.cloth.correction);
          penetration=Math.max(penetration,state.cloth.penetration);
        }
      }
      frame(-6,-4);
      return {maxGap,correction,drift,contacts,penetration,blends,strides:[...strides]};
    });
    await save('sprint');
    console.log(sources,metrics);
    assert(metrics.contacts>0&&metrics.penetration<.001);
    const gesture=await page.evaluate(()=>{
      draw(0,0);mount.salute(0);
      let salute=0,drink=false;
      for(let i=0;i<300;i++){
        mount.update(i/60,1/60,0,0,0,()=>0,{rest:true,water:true});
        const {mood,rig}=mount.inspect();
        salute=Math.max(salute,rig.weights.Salute);drink||=mood.drinking;
      }
      return {salute,drink};
    });
    assert(gesture.salute>.8&&gesture.drink);
    assert(metrics.maxGap<.105);assert.equal(metrics.drift,0);assert(metrics.blends>90);assert.equal(metrics.strides.length,5);
    const sprint=await page.evaluate(()=>{
      let stirrup=0,rein=0,flex=0;
      let stretch=0,hairPenetration=0,clothPenetration=0,drift=0,contacts=0;
      const pairs=[];
      for(let i=0;i<9;i++){
        const h=Math.floor(i/3),r=i%3,peak=rig.horses[h].sprint.peak;
        draw(h,r);
        let at=0,prior;
        const body=mount.root.children[0],point=new rig.T.Vector3();
        const boots=body.children.filter(o=>o.isGroup&&o.userData.driver?.endsWith('_Boot'));
        const straps=body.children.filter(o=>o.material?.vertexColors&&o.geometry?.attributes.position.count===25*8);
        if(boots.length!==2||straps.length!==2)throw Error('Missing live tack');
        const run={lean:0,grip:0,seat:0,head:0,forward:0,poll:0},burst={...run};
        const joint=name=>mount.root.getObjectByName(name);
        const seat=joint('Rider_Seat'),head=joint('Rider_Head'),spine=joint('Rider_Spine'),poll=joint('Horse_Poll');
        const axis=new rig.T.Vector3();
        function measure(sample,part,frames){
          // Measure the actual GLB silhouette after mixing, including trunk
          // pitch and seat position. Input angles alone can hide a muted pose.
          mount.root.updateMatrixWorld(true);
          axis.set(0,1,0).transformDirection(spine.matrixWorld);
          part.lean-=Math.atan2(axis.z,axis.y)/frames;
          part.seat+=seat.matrixWorld.elements[13]/frames;
          part.head+=head.matrixWorld.elements[13]/frames;
          part.forward-=head.matrixWorld.elements[14]/frames;
          part.poll+=poll.matrixWorld.elements[13]/frames;
          part.grip-=sample.arms[0].grip[2]/frames;
        }
        for(let j=0;j<330;j++){
          const speed=10.5+Math.min(1,Math.max(0,(j-120)/50))*(peak-10.5);
          at+=speed/60;
          mount.update(j/60,1/60,speed,0,at,()=>0);
          const sample=mount.inspect();
          // Compare the actual boot transforms and first rein rings with their contacts.
          for(const [k,boot] of boots.entries()){
            const x=k?.355:-.355;
            point.set(x,1.174,-.225).applyQuaternion(boot.quaternion).add(boot.position);
            stirrup=Math.max(stirrup,Math.hypot(point.x-x,point.y-1.174,point.z+.225));
            flex=Math.max(flex,Math.abs(boot.rotation.x));
            const p=straps[k].geometry.attributes.position;
            point.set(0,0,0);
            for(let i=0;i<8;i++){point.x+=p.getX(i);point.y+=p.getY(i);point.z+=p.getZ(i);}
            point.multiplyScalar(1/8);
            const [gx,gy,gz]=sample.arms[k].grip;
            rein=Math.max(rein,Math.hypot(point.x-gx,point.y-gy,point.z-gz));
          }
          if(j>=60&&j<120)measure(sample,run,60);
          if(j>=210)measure(sample,burst,120);
          clothPenetration=Math.max(clothPenetration,sample.rig.cloth.penetration);
          if(j%4===0)for(const group of Object.values(mount.hair())){
            stretch=Math.max(stretch,group.stretch);
            hairPenetration=Math.max(hairPenetration,group.penetration);
            if(!Number.isFinite(group.maxSpeed))throw Error('Invalid hair guide');
          }
          if(prior)sample.feet.forEach((f,k)=>{
            if(f.down&&!prior[k].down)contacts++;
            if(f.down&&prior[k].down)drift=Math.max(drift,Math.hypot(...f.sole.map((x,j)=>x-prior[k].sole[j])));
          });
          prior=sample.feet;
        }
        pairs.push({horse:rig.horses[h].id,rider:rig.riders[r].id,lean:burst.lean-run.lean,reach:burst.grip-run.grip,
          rise:burst.seat-run.seat,drop:run.head-burst.head,forward:burst.forward-run.forward,neck:run.poll-burst.poll,
          run:run.lean*180/Math.PI,burst:burst.lean*180/Math.PI});
      }
      return {pairs,contacts,drift,stirrup,rein,flex,stretch,hairPenetration,clothPenetration};
    });
    console.log('Sprint pairs',JSON.stringify(sprint));
    assert(sprint.pairs.every(p=>p.lean>.54&&p.lean<.87&&p.reach>.14&&p.rise>.05));
    assert(sprint.pairs.every(p=>p.drop>.14&&p.forward>.24&&p.neck>.18));
    assert.equal(sprint.drift,0);
    assert(sprint.stirrup<1e-6&&sprint.rein<1e-6&&sprint.flex>.1);
    assert(sprint.contacts>300&&sprint.stretch<.01&&sprint.hairPenetration<.001&&sprint.clothPenetration<.001);
    // Compare a real link against the same ticks replayed without its cue.
    // Preserve gait, speed and phase in the control so only the second push
    // can move the rider's spine, bridle and wrists between silhouettes.
    const links=await page.evaluate(()=>{
      const pairs=[],axis=new rig.T.Vector3();
      for(let h=0;h<rig.horses.length;h++)for(let r=0;r<rig.riders.length;r++){
        const horse=rig.horses[h],dt=1/60,speed=horse.sprint.peak,pose=[];
        const sp=new rig.Sprint(horse);sp.press();
        const duration=Math.round(horse.sprint.duration/dt);
        for(let i=0;i<duration-60;i++)sp.advance(dt);
        function sample(active){
          draw(h,r);
          const spine=mount.root.getObjectByName('Rider_Spine'),poll=mount.root.getObjectByName('Horse_Poll');
          const frames=[];
          for(let i=0;i<=110;i++){
            if(active&&i===36)sp.press();
            if(active&&i)sp.advance(dt);
            const inputs=active?{spur:sp.cue,pressure:sp.pressure}:{phase:pose[i].phase,pressure:pose[i].pressure};
            mount.update(i*dt,i?dt:0,speed,0,i*speed*dt,()=>0,inputs);
            if(active)pose.push({...mount.snapshot(),spur:0});
            if(i!==60&&i!==66&&i!==76&&i!==110)continue;
            mount.root.updateMatrixWorld(true);
            axis.set(0,1,0).transformDirection(spine.matrixWorld);
            frames.push({lean:-Math.atan2(axis.z,axis.y)*180/Math.PI,
              reach:-mount.inspect().arms[0].grip[2],neck:poll.matrixWorld.elements[13],phase:mount.stride.phase});
          }
          return frames;
        }
        const burst=sample(true),control=sample(false);
        const delta=(i,name)=>burst[i][name]-control[i][name];
        const change=name=>delta(2,name)-delta(1,name);
        pairs.push({horse:horse.id,rider:rig.riders[r].id,speed,charges:sp.charges,
          start:delta(0,'lean'),phase:Math.max(...burst.map((_,i)=>Math.abs(delta(i,'phase')))),
          lean:change('lean'),neck:change('neck'),reach:change('reach'),release:delta(3,'lean')});
      }
      return {pairs};
    });
    console.log('Matched link',JSON.stringify(links));
    for(const link of links.pairs){
      assert.equal(link.charges,{frost:1,ember:0,ink:2}[link.horse]);
      assert(link.start===0&&link.phase===0);
      assert(link.lean>12&&link.reach>.16&&link.neck<-.1&&Math.abs(link.release)<.1);
    }
    // The brim can move further than the chase camera when the rider
    // folds forward. Check in rider view throughout two starts, a linked
    // charge, an ordinary brake and a brake during the launch impulse.
    const eyes=await page.evaluate(()=>{
      const {T}=rig,results=[];
      const brim=new T.Vector3(),eye=new T.Vector3(),aim=new T.Vector3(),tip=new T.Vector3(),last=new T.Vector3();
      const camera=new T.PerspectiveCamera(68,16/9,.08,790);
      for(let h=0;h<rig.horses.length;h++){
        draw(h,2);
        const horse=rig.horses[h],spur=new rig.Sprint(horse),path=rig.startAt(996,10.5),view=rig.createRig();
        const joint=name=>mount.source.rider.concat(mount.source.horse).find(x=>x.name===name).driver;
        const hat=joint('Rider_Head'),poll=joint('Horse_Poll'),dt=1/60;
        const ears=poll.children[0].children.filter(el=>el.position.y===.855);
        let intrusion=-Infinity,highestEar=-Infinity,jump=0,stretch=0,penetration=0;
        for(let i=0;i<460;i++){
          if(i===50||i===192||i===353)spur.press();
          if(i===286||i===370)spur.cancel();
          rig.travel(path,dt,3,0,false,spur);
          mount.update(i*dt,dt,path.speed,0,path.s,()=>0,{spur:spur.cue,pressure:spur.pressure});
          mount.root.updateMatrixWorld(true);
          camera.fov=view(4,eye,aim,0,mount,camera,path.s,i*dt,path.speed).lens;
          camera.position.copy(eye);camera.updateProjectionMatrix();camera.lookAt(aim);camera.updateMatrixWorld(true);
          brim.set(0,.269,-.302).applyMatrix4(hat.matrixWorld);
          intrusion=Math.max(intrusion,eye.z-brim.z);
          if(i)jump=Math.max(jump,eye.distanceTo(last));
          last.copy(eye);
          for(const ear of ears){
            tip.set(0,.21,0).applyMatrix4(ear.matrixWorld).project(camera);
            highestEar=Math.max(highestEar,tip.y);
          }
          if(i%3===0)for(const locks of Object.values(mount.hair())){
            stretch=Math.max(stretch,locks.stretch);
            penetration=Math.max(penetration,locks.penetration);
          }
        }
        results.push({horse:horse.id,intrusion,highestEar,jump,tips:460*ears.length,stretch,penetration});
      }
      return results;
    });
    console.log('Rider view',JSON.stringify({eyes}));
    for(const entry of eyes){
      assert(entry.tips===920&&entry.intrusion<.07&&entry.highestEar<0&&entry.jump<.13);
      assert(entry.stretch<.01&&entry.penetration<.001);
    }
    // A moving hand is closest to the roots just as the rider sits back.
    // Exercise the whole release, including the last part of a neck pat.
    const gestures=await page.evaluate(()=>{
      const pairs=[];
      for(const sharp of [false,true])for(let h=0;h<rig.horses.length;h++)for(let r=0;r<rig.riders.length;r++){
        draw(h,r);
        const horse=rig.horses[h],sp=new rig.Sprint(horse),path=rig.startAt(996,10.5),dt=1/60;
        const pats=sharp?[27,208,373]:[36,322];
        let stretch=0,penetration=0,cloth=0,pat=0,salute=0;
        for(let i=0;i<470;i++){
          const t=dt*i;
          if(i===20||i===174||i===410)sp.press();
          if(i===380||i===427)sp.cancel();
          if(pats.includes(i))mount.pat(t);
          if(!sharp&&i===170)mount.salute(t);
          rig.travel(path,dt,3,0,false,sp);
          const turn=sharp?1.55*Math.cos(t*4.9+h*3.4+r*2.1):1.06*Math.sin(t*2.8);
          mount.update(t,dt,path.speed,turn,path.s,()=>0,{spur:sp.cue,pressure:sp.pressure,wind:.68});
          const state=mount.inspect();
          cloth=Math.max(cloth,state.rig.cloth.penetration);
          pat=Math.max(pat,state.mood.pat);
          salute=Math.max(salute,state.mood.salute);
          for(const locks of Object.values(mount.hair())){
            stretch=Math.max(stretch,locks.stretch);
            penetration=Math.max(penetration,locks.penetration);
          }
        }
        pairs.push({horse:horse.id,rider:rig.riders[r].id,sharp,stretch,penetration,cloth,pat,salute});
      }
      return {pairs};
    });
    console.log('Gallop gestures',JSON.stringify(gestures));
    for(const entry of gestures.pairs){
      assert(entry.pat>.95&&(entry.sharp||entry.salute>.95));
      assert(entry.stretch<.01&&entry.penetration<.001&&entry.cloth<.001);
    }
    if(process.env.GAIT_PROOF)await require('./gallop-sheet.cjs')(page,process.env.GAIT_PROOF);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
check().catch(error=>{console.error(error);process.exitCode=1;});
