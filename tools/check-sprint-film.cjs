// Decode the browser export and its optional H.264 viewing copy in full.
// node tools/check-sprint-film.cjs frames-sprint [--encode]
require('tsx/cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {Journey}=require('../src/recording.ts');
const folder=process.argv[2]||'frames-sprint';
const file=name=>path.join(folder,name);
const sha=name=>createHash('sha256').update(fs.readFileSync(name)).digest('hex');
const {FFMPEG='ffmpeg',FFPROBE='ffprobe'}=process.env;
const run=(program,...args)=>execFileSync(program,args,{maxBuffer:32*1024*1024});
const capture=JSON.parse(fs.readFileSync(file('capture.json'),'utf8'));
const {fps,seconds,height}=capture;
const frames=seconds*fps;
const original=file('native.webm'),movie=file('finished.mp4'),track=file('track.json');
assert(capture.complete&&capture.errors.length===0);
assert.equal(capture.build,sha('风过雪岭.html'));
assert.equal(sha(original),capture.webmSHA256);
assert.equal(sha(track),capture.trackSHA256);
const ride=new Journey();
ride.load(fs.readFileSync(track,'utf8'));
assert.equal(ride.frames.length,seconds*60+1);
assert(Math.abs(ride.duration-seconds)<1e-6);
assert.deepEqual(capture.cuts,ride.frames.flatMap((f,i)=>f.cameraCut?[i]:[]));
assert.deepEqual(capture.cuts,[0,253,385,571]);
const cuts=capture.cuts.map(k=>Math.ceil(k*fps/60));
const fast=ride.frames[90],peak=Math.max(...ride.frames.map(f=>f.speed)),end=ride.frames.at(-1);
assert(Math.abs(fast.speed-10.5)<.01&&peak>15.9&&peak<16.001);
assert(Math.min(...ride.frames.slice(180,600).map(f=>f.speed))>14.8);
assert(end.speed<10.6&&end.gait===3&&end.meters>160);
assert(ride.frames.every((f,i)=>!i||f.s>ride.frames[i-1].s));
assert.equal(ride.frames[0].s,996);

function examine(filename,native){
  const meta=JSON.parse(run(FFPROBE,'-v','error','-count_frames','-show_entries',
    'format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate,nb_read_frames,pix_fmt,color_space,color_range,color_transfer,color_primaries,channels,sample_rate',
    '-of','json',filename));
  const video=meta.streams.find(v=>v.codec_type==='video'),audio=meta.streams.find(v=>v.codec_type==='audio');
  assert.deepEqual([video.width,video.height,+video.nb_read_frames],[height*16/9,height,frames]);
  assert.equal(video.avg_frame_rate,fps+'/1');
  assert(Math.abs(+meta.format.duration-seconds)<.02);
  assert.equal(video.pix_fmt,'yuv420p');
  assert.equal(video.color_range,'tv');
  assert.equal(video.color_space,'bt709');
  if(native)assert(['vp9','vp8'].includes(video.codec_name));
  else{
    assert.equal(video.codec_name,'h264');
    assert.equal(video.color_transfer,'bt709');
    assert.equal(video.color_primaries,'bt709');
  }
  assert.equal(audio.codec_name,native?'opus':'aac');
  assert(audio.channels===2&&+audio.sample_rate===48000);
  const decode=(...args)=>run(FFMPEG,'-v','error','-xerror','-threads','4','-i',filename,...args,'pipe:1');
  const rgb=decode('-map','0:v','-vf','scale=96:54:flags=area','-pix_fmt','rgb24','-fps_mode','passthrough','-f','rawvideo');
  const stride=96*54*3;
  assert.equal(rgb.length,frames*stride);
  let minContrast=255,minMotion=Infinity;
  const jumps=[];
  for(let i=0;i<frames;i++){
    let lo=255,hi=0,diff=0;
    for(let p=i*stride+1;p<(i+1)*stride;p+=3){
      lo=Math.min(lo,rgb[p]);hi=Math.max(hi,rgb[p]);
      if(i)diff+=Math.abs(rgb[p]-rgb[p-stride]);
    }
    minContrast=Math.min(minContrast,hi-lo);
    if(i){
      const movement=diff*3/stride;
      minMotion=Math.min(minMotion,movement);
      if(cuts.includes(i))jumps.push(movement);
    }
  }
  assert(minContrast>45&&minMotion>.1,'empty or frozen frame');
  assert.equal(jumps.length,cuts.length-1);
  assert(Math.min(...jumps)>8,'missing camera change');
  const pcm=decode('-map','0:a','-ar','48000','-ac','2','-f','s16le');
  const samples=pcm.length/4;
  assert(Math.abs(samples-seconds*48000)<=1024);
  let peak=0,stereo=0;
  const power=new Float64Array(seconds);
  for(let i=0;i<samples;i++){
    const l=pcm.readInt16LE(i*4)/32768,r=pcm.readInt16LE(i*4+2)/32768;
    peak=Math.max(peak,Math.abs(l),Math.abs(r));
    stereo+=(l-r)**2;
    if(i<seconds*48000)power[Math.floor(i/48000)]+=(l*l+r*r)/2;
  }
  const rms=[...power].map(n=>Math.sqrt(n/48000));
  assert(peak>.05&&peak<1&&Math.min(...rms)>.004&&stereo/samples>.00001);
  const stats={bytes:fs.statSync(filename).size,video,audio,duration:+meta.format.duration,
    minContrast,minMotion,jumps,samples,audioPeak:peak,stereoRMS:Math.sqrt(stereo/samples),rms};
  console.log(path.basename(filename),JSON.stringify(stats));
  return {rgb,stats};
}

const webm=examine(original,true);
if(process.argv.includes('--encode')){
  run(FFMPEG,'-v','error','-xerror','-y','-threads','4','-i',original,'-map','0:v:0','-map','0:a:0',
    '-t',String(seconds),'-r',String(fps),'-fps_mode','cfr','-c:v','libx264','-preset','slow','-crf','16',
    '-vf','setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
    '-profile:v','high','-level:v','4.1','-refs','4','-maxrate','24M','-bufsize','36M','-threads','6',
    '-pix_fmt','yuv420p','-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-c:a','aac','-ar','48000','-b:a','192k','-movflags','+faststart','-metadata','title=风过雪岭 · 金色花海冲刺',movie);
}
const mp4=examine(movie,false);
let sum=0,worst=0;
const stride=webm.rgb.length/frames;
for(let i=0;i<frames;i++){
  let diff=0;
  for(let p=i*stride;p<(i+1)*stride;p++)diff+=Math.abs(webm.rgb[p]-mp4.rgb[p]);
  sum+=diff;worst=Math.max(worst,diff/stride);
}
const mean=sum/webm.rgb.length;
assert(worst<4&&mean<2);
const result={complete:true,errors:[],sha256:capture.build,trackSHA256:sha(track),webmSHA256:sha(original),
  movieSHA256:sha(movie),seconds,frames,fps,ticks:ride.frames.length-1,peak,endSpeed:end.speed,meters:end.meters,cuts,
  source:webm.stats,view:mp4.stats,scaledRGB:{width:96,height:54,mean,worst}};
fs.writeFileSync(file('validation.json'),JSON.stringify(result,null,2)+'\n');
console.log('Both exports verified',frames,'frames, mean/worst frame RGB error',mean,worst);
