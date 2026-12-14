// Real-player capture at 60 simulation steps per second. The only player
// inputs are clicking start, dragging around the rider and using the wheel.
// The field samples are the public trial URLs with no steering or replay.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const source=path.resolve(__dirname,'../风过雪岭.html');
const root=path.resolve(process.argv[2]||'frames-passage');
const file=name=>path.join(root,name);
const build=createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const filename=n=>file('frame-'+String(n).padStart(4,'0')+'.jpg');
const shots=[
  {id:'start',scene:'sprint',frames:150,warm:.66},
  {id:'orbit',scene:'sprint',frames:120,gpu:true,title:'贴近人马',note:'随行视角   /   WebGPU'},
  {id:'shore',scene:'shore',frames:255,title:'湖岸归路'},
  {id:'step',scene:'step',frames:114,warm:1.75,title:'慢步跨石',note:'石高 21.5 厘米'},
  {id:'skirt',scene:'stone',frames:246,warm:.90,title:'慢步绕行',note:'石高 32.2 厘米'},
  {id:'leap',scene:'stone&pace=run',frames:135,warm:.84,slow:true,title:'奔跑越石',note:'同一块石头   /   半速回看'}
];
const fps=30,width=1280,height=720;
async function capture(browser,shot,offset){
  const {id,scene,frames,warm,gpu}=shot;
  const page=await browser.newPage({viewport:{width,height}});
  const errors=[],ticks=[];
  page.setDefaultTimeout(180000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))errors.push(m.text().slice(0,240));});
  try{
    await page.goto(pathToFileURL(source).href+'?inspect&capture&scene='+scene+'&renderer='+(gpu?'webgpu':'webgl2'));
    await page.waitForFunction(()=>window.rideInspect);
    assert.equal(await page.evaluate(()=>rideInspect.state().backend),gpu?'WebGPU':'WebGL 2');
    await page.evaluate(async()=>{
      const tier=document.getElementById('tier');
      tier.value='2';tier.dispatchEvent(new Event('change'));
      await document.fonts.ready;
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    });
    if(id==='start'){
      await page.keyboard.press('Tab');await page.click('#home');
      await page.evaluate(()=>document.getAnimations().forEach(a=>{if(a.animationName==='rise')a.finish();}));
    }
    if(warm)await page.evaluate(t=>rideInspect.advance(t,false),warm);
    await page.evaluate(shot=>{
      const view=document.querySelector('#view'),plate=document.createElement('canvas');
      plate.width=1280;plate.height=720;
      const ctx=plate.getContext('2d',{alpha:false});
      const font='"Noto Sans CJK SC",sans-serif';
      const shade=ctx.createRadialGradient(0,0,0,0,0,375);
      shade.addColorStop(0,'rgba(15,31,36,.74)');shade.addColorStop(1,'rgba(15,31,36,0)');
      const text=(s,x,y,size,colour)=>{ctx.font='500 '+size+'px '+font;ctx.fillStyle=colour;ctx.fillText(s,x,y);};
      const stamp=()=>{
        ctx.drawImage(view,0,0);
        ctx.fillStyle=shade;ctx.fillRect(0,0,376,376);
        ctx.fillStyle='#f6ce82';ctx.fillRect(46,41,3,65);
        ctx.shadowBlur=5;ctx.shadowColor='#101f27';
        text(shot.title,66,68,31,'#fff8df');
        text(shot.note||document.getElementById('guide').textContent,67,102,19,'#ffe2a6');
        ctx.shadowBlur=0;
        return plate.toDataURL('image/jpeg',.97).split(',')[1];
      };
      window.sampleRide=n=>{
        if(shot.id==='start'&&n===30){
          document.querySelector('#rideNew').click();
          window.fades=document.getAnimations().filter(a=>['start','hud'].includes(a.effect.target.id));
          window.fades.forEach(a=>a.pause());
        }
        if(shot.id==='start'&&n>=30)window.fades.forEach(a=>a.currentTime=(n-30)*1000/30);
        if(shot.id==='orbit'&&n>=10&&n<=74&&(n-10)%8===0)
          view.dispatchEvent(new WheelEvent('wheel',{deltaY:-100}));
        const ticks=[];
        for(let j=shot.slow?1:0;j<2;j++){
          rideInspect.advance(1/60,j===1);
          const {path,speed,t,hour}=rideInspect.state(),{feet,pose}=rideInspect.motion();
          ticks.push({s:path.s,x:path.x,yaw:path.yaw,auto:path.auto,assist:path.assist,blocked:path.blocked,
            speed,t,hour,leap:pose.leap,bob:pose.bob,impacts:pose.impacts,feet:feet.map(f=>[f.down,...f.sole]),
            ...rideInspect.spatial()});
        }
        return {ticks,jpg:shot.id==='start'?null:stamp()};
      };
    },shot);
    for(let n=0;n<frames;n++){
      if(id==='orbit'){
        if(n===0){await page.mouse.move(235,349);await page.mouse.down();}
        const u=Math.min(1,n/83),sweep=u*u*(3-2*u);
        await page.mouse.move(235+350*sweep,349-8*sweep);
        if(n===83)await page.mouse.up();
      }
      const data=await page.evaluate(n=>sampleRide(n),n);
      const bytes=data.jpg?Buffer.from(data.jpg,'base64'):await page.screenshot({type:'jpeg',quality:97});
      assert(bytes.length>40000,'empty captured frame '+n);
      fs.writeFileSync(filename(offset+n),bytes);
      ticks.push(...data.ticks);
      if(n%30===0)console.log(id,n,'/',frames,ticks.at(-1).assist,ticks.at(-1).speed.toFixed(2),new Date().toISOString());
    }
    assert.deepEqual(errors,[]);
    assert(!ticks.some(f=>f.blocked));
    if(id==='shore'){
      assert(ticks.some(f=>f.assist==='return')&&ticks.at(-1).auto);
      fs.writeFileSync(file('track.json'),await page.evaluate(()=>rideInspect.recording(30)));
    }
    if(id==='skirt')assert(ticks.some(f=>f.assist==='skirt')&&ticks.at(-1).assist==='none');
    if(id==='leap')assert(ticks.filter(f=>f.leap>.22&&f.leap<.76&&!f.impacts).length>=28);
    fs.writeFileSync(file(id+'.json'),JSON.stringify({build,shot,offset,ticks,errors}));
  }finally{await page.close();}
}
async function run(){
  fs.mkdirSync(root,{recursive:true});
  let offset=0;
  for(const shot of shots){
    const dir=file(shot.id+'.json');
    const current=fs.existsSync(dir)&&JSON.parse(fs.readFileSync(dir,'utf8'));
    const done=current&&current.build===build&&current.offset===offset&&
      JSON.stringify(current.shot)===JSON.stringify(shot)&&fs.existsSync(filename(offset+shot.frames-1));
    if(!done&&(!process.env.SHOT||process.env.SHOT===shot.id)){
      const args=shot.gpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan']:
        process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:['--enable-unsafe-swiftshader','--use-angle=swiftshader'];
      const browser=await chromium.launch({executablePath:process.env.CHROME,args});
      try{await capture(browser,shot,offset);}finally{await browser.close();}
    }
    offset+=shot.frames;
  }
}
module.exports={file,filename,build,shots,width,height,fps};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
