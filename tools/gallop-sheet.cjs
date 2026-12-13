// GAIT_PROOF=... node tools/test-actor-rig.cjs
// Sample the exact same four fractions of a settled cycle on both rigs.
// Use the live GLBs, IK, cloth and hair from the existing rig test page.
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
module.exports=async function gaitSheet(page,folder){
  const {sheet,profiles}=await page.evaluate(()=>{
    const {T}=rig,paper='#f0efe8',ink='#193631',muted='#4c6962',copper='#994623';
    const canvas=document.createElement('canvas');canvas.width=2160;canvas.height=1180;
    const c=canvas.getContext('2d');
    c.fillStyle=paper;c.fillRect(0,0,canvas.width,canvas.height);
    const label=(text,x,y,size,color=ink,align='left',title=false)=>{
      c.font=(title?'bold ':'500 ')+size+'px "Noto '+(title?'Serif':'Sans')+' CJK SC",sans-serif';
      c.textAlign=align;c.fillStyle=color;c.fillText(text,x,y);
    };
    function line(x,y,w,h,color){
      c.fillStyle=color;c.fillRect(x,y,w,h);
    }
    line(70,54,7,53,copper);
    label('风过雪岭',108,101,51,ink,'left',true);
    label('快跑与冲刺的落蹄时序',376,98,34,muted);
    label('霜岚  /  赤鸢      平地侧视      同相位对照',2088,97,30,muted,'right');
    line(70,147,2020,2,'#a2b6a9');
    const profiles=[],view=new T.OrthographicCamera(-2.76,2.76,3.82,-.32,.1,60);
    view.position.set(-9,0,.23);view.lookAt(0,0,.23);
    scene.background=new T.Color(paper);
    renderer.setSize(992,744);
    const labels=['后肢着地','向前伸展','前肢支撑','腾空收腿'];
    for(const [row,speed] of [10.5,rig.horses[0].sprint.peak].entries()){
      const y=180+row*460;
      label(row?'四拍冲刺':'三拍快跑',72,y+35,36,row?copper:ink,'left',true);
      label(Math.round(speed*3.6)+' km/h',266,y+34,29,muted);
      draw(0,0);
      mount.update(.001,.001,speed,0,0,()=>0);
      const hz=mount.inspect().pose.phase*1000,dt=1/(64*hz);
      draw(0,0);
      const frames=[];
      for(let i=0;i<64*5;i++){
        mount.update(i*dt,i?dt:0,speed,0,speed*i*dt,()=>0);
        if(i<64*4||i%16!==4)continue;
        const x=70+505*frames.length;
        const pose=mount.inspect(),support=pose.feet.flatMap((f,j)=>f.down?[['左前','右前','左后','右后'][j]]:[]);
        frames.push({phase:pose.pose.phase,support});
        mount.drawHair();renderer.render(scene,view);
        c.drawImage(renderer.domElement,x+6,y+44,492,369);
        const ground=y+44+369*3.82/4.14;
        line(x+10,Math.round(ground),485,2,'#bdc9be');
        for(const f of pose.feet)if(f.down){
          const sole=new T.Vector3(...f.sole);
          sole.z+=speed*i*dt;sole.project(view);
          line(x+252+246*sole.x-13,Math.round(ground)-2,26,5,copper);
        }
        label(support.length?support.join(' ＋ ')+'  着地':'四蹄腾空',x+252,y+434,26,
          support.length?muted:copper,'center');
      }
      profiles.push({speed,hz,frames});
    }
    line(70,1108,2020,2,'#a2b6a9');
    for(let k=0;k<4;k++)label('0'+(k+1)+'    '+labels[k],322+k*505,1154,26,ink,'center',true);
    return {sheet:canvas.toDataURL('image/jpeg',.972).split(',')[1],profiles};
  });
  for(const {frames} of profiles){
    assert.equal(frames.length,4);
    frames.forEach((f,i)=>assert(Math.abs(f.phase-(1/16+i/4))<1e-5));
  }
  assert.deepEqual(profiles.map(s=>s.frames.map(f=>f.support)),[
    [['左后'],['左前','右后'],['右前'],[]],[['左后'],['右后'],['右前'],[]]
  ]);
  const image=Buffer.from(sheet,'base64');
  await fs.mkdir(folder,{recursive:true});
  await fs.writeFile(path.join(folder,'phases.jpg'),image);
  console.log('Gait sheet',JSON.stringify({profiles,sha256:createHash('sha256').update(image).digest('hex')}));
};
