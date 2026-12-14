// Compare two real WebM exports from capture-stone.cjs at matching ticks.
// The top-down trace is measured from the two recordings. It never drives
// navigation. Historical captures with the original stop are still supported.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const directory=path.resolve(process.argv[2]||'frames-stone');
const file=name=>path.join(directory,name);
const json=name=>JSON.parse(fs.readFileSync(file(name+'.json'),'utf8'));
const digest=name=>createHash('sha256').update(fs.readFileSync(file(name))).digest('hex');
const reference=JSON.parse(fs.readFileSync('docs/ridge/stone-before.json','utf8'));
const left=json('stone-track').frames,right=json('stone-steered-track').frames,run=json('stone-steered-play');
const crossing=left.some(f=>f.pose.leap>0);
const straightFile=crossing?'stone-crossing.webm':'stone-before.webm';
const obstacle=JSON.parse(fs.readFileSync(crossing?'docs/passage/stone-survey.json':'docs/ridge/stone-survey.json','utf8')).reference;
assert.equal(left.length,360);
assert.equal(right.length,360);
assert.equal(run.blocked,0);
assert(right.every((f,i)=>f.t===left[i].t&&f.horse===left[i].horse&&f.rider===left[i].rider&&f.gait===left[i].gait));
const points=frames=>frames.map(p=>[p.s-reference.s+6,p.x-reference.x,p.speed,p.pose.leap||0]);
const headless=process.env.CHROME;
const still=process.argv.includes('--preview');
const fps=24,count=144;
const ffmpeg=(...args)=>execFileSync(process.env.FFMPEG??'ffmpeg',['-v','error','-xerror','-y',...args],{stdio:'inherit'});
function inspect(name){
  return JSON.parse(execFileSync(process.env.FFPROBE??'ffprobe',['-v','error','-count_frames','-show_entries',
    'format=duration:stream=codec_type,width,height,nb_read_frames,codec_name,duration,sample_rate,channels,avg_frame_rate,pix_fmt,color_space',
    '-of','json',file(name)]).toString());
}
async function main(){
  const browser=await chromium.launch({executablePath:headless,args:process.env.USE_GL?['--disable-gpu','--ozone-platform=x11']:['--disable-gpu']});
  try{
    const page=await browser.newPage();
    await page.evaluate(({a,b,keys,radius,height,offset,crossing})=>{
      const c=document.createElement('canvas');
      c.width=1920;c.height=1080;
      const g=c.getContext('2d',{alpha:false});
      const ink='#11221f',ivory='#fcf6e9',sub='#afc1b9',gold='#fab56f',mint='#74e1c7';
      function text(s,x,y,sz,color=ivory,align='left',weight=400,face='Noto Sans CJK SC'){
        g.fillStyle=color;g.font=weight+' '+sz+'px "'+face+'", sans-serif';
        g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y);
      }
      function line(x,y,xx,yy,w,hue){
        g.beginPath();g.moveTo(x,y);g.lineTo(xx,yy);g.strokeStyle=hue;g.lineWidth=w;g.stroke();
      }
      function dot(x,y,r,hue){
        g.fillStyle=hue;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();
      }
      const move=keys.flatMap(([code,n])=>Array(n).fill(code.toUpperCase()));
      const X=100,Y=878,unit=78,max=22;
      function trace(data,i,hue,show){
        const d=data[i];
        g.beginPath();g.moveTo(X,Y);
        for(let j=0;j<=i;j++){
          const [m,x]=data[j];if(m>max)break;
          g.lineTo(X+m*unit,Y+x*unit);
        }
        g.lineJoin='round';g.lineCap='round';g.lineWidth=show?7:3;g.strokeStyle=hue;g.stroke();
        if(show&&d[0]<=max){
          const x=X+d[0]*unit,y=Y+d[1]*unit;
          dot(x,y,14,ink);dot(x,y,10,hue);
        }
      }
      function panel(x,title,caption,hue,data,action){
        dot(x+9,128,8,hue);
        text(title,x+32,126,32,ivory,'left',700);
        text(caption,x+896,127,25,sub,'right');
        text(action,x,713,30,hue,'left',700);
        text('速度  '+data[2].toFixed(1)+' m/s',x+568,713,27,ivory,'right');
        text('向前  '+data[0].toFixed(1)+' m',x+896,713,27,ivory,'right');
      }
      window.render=i=>{
        const k=Math.floor(i*60/24);
        g.fillStyle=ink;g.fillRect(0,0,c.width,c.height);
        text('一块低石，两条轨迹',48,51,44,ivory,'left',700,'Noto Serif CJK SC');
        text('金色花海    /    石高 '+height+' cm    /    起步速度 7.4 m/s',1872,52,26,sub,'right');
        const action=move[k]?'按住 '+move[k]:k<90?'松键直行':k<166?'松键回正':'沿原方向继续';
        panel(48,crossing?'自动越石':'直行','未输入方向',gold,a[k],a[k][3]?'跃过矮石':a[k][2]<.1?'受阻停下':'奔跑');
        panel(976,'提前绕行','预设 A / D 输入',mint,b[k],action);
        line(48,763,1872,763,1.5,'#36514b');
        text('俯视轨迹 · 前 22 米',48,806,27,ivory,'left',700);
        text('最大侧移  '+offset+' m',1872,806,25,sub,'right');
        text((crossing?'接触半径  ':'碰撞半径  ')+radius.toFixed(2)+' m',X+6*unit+104,815,24,sub);
        g.setLineDash([9,12]);
        line(X,Y,X+unit*max,Y,2,'#57766c');
        g.setLineDash([]);
        for(const d of [0,6,12,18,22]){
          const x=X+d*unit;
          line(x,1001,x,1009,2,'#849990');
          text(d===0?'起点':d+' m',x,1035,23,sub,'center');
        }
        dot(X+6*unit,Y,unit*radius,'#334842');
        dot(X+6*unit,Y,unit*radius-2,'#233633');
        dot(X+6*unit,Y,32,'#8d948b');
        text('石',X+6*unit,Y-1,26,ink,'center',700);
        g.setLineDash([4,11]);
        trace(b,b.length-1,'#45685f',false);
        g.setLineDash([]);
        trace(a,k,gold,true);trace(b,k,mint,true);
        if(b[k][0]>max){
          const x=X+unit*max;
          line(x-7,Y-10,x+6,Y,5,mint);line(x-7,Y+10,x+6,Y,5,mint);
          text('继续前进',x-6,Y+54,25,mint,'right');
        }
        return c.toDataURL('image/png').split(',')[1];
      };
    },{a:points(left),b:points(right),keys:run.inputTicks,crossing,radius:obstacle.contactRadius??obstacle.blockedRadius,
      height:(reference.height*100).toFixed(1),offset:run.maxOffset.toFixed(2)});
    for(let i=0;i<count;i++){
      if(still&&i!==24)continue;
      const png=await page.evaluate(frame=>window.render(frame),i);
      fs.writeFileSync(file('layout-'+i+'.png'),Buffer.from(png,'base64'));
    }
  }finally{await browser.close();}
  const source=file(straightFile),second=file('stone-steered.webm');
  const board=still?['-i',file('layout-24.png')]:['-framerate',String(fps),'-i',file('layout-%d.png')];
  const overlap=(name,x)=>'['+name+':v]scale=896:504:flags=lanczos+accurate_rnd,setsar=1,settb=1/24,setpts=N[v'+x+'];';
  const graph='[0:v]scale=out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p[paper];'+
    overlap(1,1)+overlap(2,2)+'[paper][v1]overlay=48:164:shortest=1[one];[one][v2]overlay=976:164:shortest=1,'+
    'setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709[out]';
  const inputs=[...board,...(still?['-ss','1']:[]),'-i',source,...(still?['-ss','1']:[]),'-i',second,'-filter_complex',graph,'-map','[out]'];
  if(still){ffmpeg(...inputs,'-frames:v','1',file('layout-check.png'));return;}
  const result='stone-comparison.mp4';
  ffmpeg(...inputs,'-map','2:a','-c:v','libx264','-preset','medium','-crf','16','-threads','5','-pix_fmt','yuv420p','-color_range','tv','-colorspace','bt709',
    '-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','160k','-t','6','-movflags','+faststart',
    '-metadata','title=风过雪岭 · 直行与预设按键绕行对照',file(result));
  ffmpeg('-i',file(result),'-f','null','-');
  const report={source:'Two game exports, audio from the preset D/A input run only',sha256:digest(result),
    straightTrackSHA256:digest('stone-track.json'),steeredTrackSHA256:digest('stone-steered-track.json'),
    straightSHA256:digest(straightFile),steeredSHA256:digest('stone-steered.webm'),
    ...inspect(result),straight:inspect(straightFile),steered:inspect('stone-steered.webm')};
  if(crossing){
    const trial=json('stone-play');
    assert(!trial.blocked&&trial.jumpTicks===left.filter(f=>f.pose.leap>0).length);
    assert(!run.jumpTicks&&right.every(f=>!f.pose.leap)&&run.nearest>1.1);
    assert(trial.replay.s===trial.s&&run.replay.s===run.s);
    report.straightPlaySHA256=digest('stone-play.json');
    report.steeredPlaySHA256=digest('stone-steered-play.json');
  }
  for(const item of [report,report.straight,report.steered]){
    assert(+item.format.duration===6&&+item.streams[0].nb_read_frames===count);
    assert(item.streams[0].avg_frame_rate==='24/1'&&item.streams[1].channels===2);
  }
  fs.writeFileSync(file('stone-comparison.json'),JSON.stringify(report,null,2)+'\n');
  console.log('Verified 144 frame pairs at 24 fps, audio from the steering recording.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
