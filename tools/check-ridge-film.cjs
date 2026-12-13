// Verify the original captured states, the in-game import, and the encoded
// movie independently. No renderer, external service or hardware decode.
require('tsx/cjs');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const {terrain}=require('../src/route.ts');
const {bells}=require('../src/ridgeline.ts');
const {ridgeShots}=require('../src/ridge-tour.ts');
const {shotAt}=require('../src/director.ts');
const {Journey}=require('../src/recording.ts');

const root=path.resolve(process.argv[2]||'frames-ridge');
const file=name=>path.join(root,name);
const read=name=>fs.readFileSync(file(name));
const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
const sha256=read('recorded.sha256').toString().split(/\s+/)[0];
assert.equal(sha256,digest(fs.readFileSync('风过雪岭.html')),'Different player');
const recording=read('track.json'),track=new Journey();
track.load(recording.toString());
const ride=JSON.parse(read('ride.json')),mix=JSON.parse(read('mix.json'));
const end=track.frames.at(-1),fps=24,seconds=60;
assert.equal(track.frames.length,3601);
assert(Math.abs(track.duration-seconds)<1e-6);
assert.equal(ride.length,fps*seconds);
assert.equal(ride[0].s,5880);
assert.equal(ride.at(-1).chapter,7);
assert(end.s>=6330&&end.s<6345);
assert(ride.some(f=>f.path.chimes&&Math.abs(f.s-bells.station)<.2));
assert(!ride.at(-1).path.chimes);
const cuts=[],contacts=[0,0,0,0],frames=new Set();
let cameraGap=Infinity,maxMove=0;
for(const [i,f] of ride.entries()){
  const previous=ride[i-1],tick=Math.floor(i*60/fps),pose=track.frames[tick];
  assert(!f.paused&&f.path.auto&&!f.path.blocked);
  assert(Math.abs(f.t-i/fps)<.009);
  assert.equal(f.shot,shotAt(f.t,ridgeShots));
  if(!previous||previous.shot!==f.shot)cuts.push(i);
  assert.equal(pose.t,f.t);
  assert.equal(pose.x,f.path.x);
  assert.equal(pose.s,f.s);
  const {x,y,z}=f.listener.position;
  assert(Math.abs(x-pose.eye[0])<1e-6&&Math.abs(y-pose.eye[1])<1e-6&&Math.abs(z-(pose.eye[2]-f.s))<1e-6);
  cameraGap=Math.min(cameraGap,y-terrain(x,-z));
  if(previous){
    assert(f.s>previous.s);
    maxMove=Math.max(maxMove,Math.hypot(f.s-previous.s,f.path.x-previous.path.x));
    f.feet.forEach((d,k)=>{if(d&&!previous.feet[k])contacts[k]++;});
  }
  const image=read(i+'.jpg');
  assert(image.length>7000&&image.readUInt16BE(0)===0xffd8&&image.readUInt16BE(image.length-2)===0xffd9);
  frames.add(digest(image));
}
assert.equal(frames.size,ride.length,'Duplicated JPEG');
assert(cameraGap>=.55&&maxMove<.54);
assert.deepEqual(cuts,ridgeShots.map(s=>s[0]*fps));
assert.deepEqual(contacts,mix.contacts);
assert(mix.chimes>0&&mix.decoded===15&&mix.rate===48000&&mix.channels===2);
assert.equal(mix.rmsByShot.length,cuts.length);
assert(Math.max(...mix.peakByShot)<.9&&Math.min(...mix.rmsByShot)>.001);
assert.equal(fs.statSync(file('mix.pcm')).size,seconds*mix.rate*4);

const run=(app,...args)=>execFileSync(app,args,{maxBuffer:24*1024*1024});
const movie=file('finished.mp4');
const streams=JSON.parse(run(process.env.FFPROBE??'ffprobe','-v','error','-count_frames',
  '-show_entries','stream=codec_type,width,height,nb_read_frames,codec_name,duration,sample_rate,channels,avg_frame_rate,pix_fmt,color_range,color_space,color_transfer,color_primaries,level,profile','-of','json',movie)).streams;
assert.equal(streams.length,2);
const [v,a]=streams;
assert(v.codec_name==='h264'&&v.width===1920&&v.height===1080&&v.pix_fmt==='yuv420p');
assert(v.color_range==='tv'&&[v.color_space,v.color_transfer,v.color_primaries].every(c=>c==='bt709'));
assert(+v.nb_read_frames===ride.length&&v.avg_frame_rate==='24/1'&&+v.duration===seconds);
assert(a.codec_name==='aac'&&a.channels===2&&+a.sample_rate===48000&&+a.duration===seconds);
const decode=(...args)=>run(process.env.FFMPEG??'ffmpeg','-v','error','-xerror','-threads','4','-i',movie,...args,'pipe:1');
const pixels=decode('-map','0:v','-vf','scale=96:54','-pix_fmt','gray','-fps_mode','passthrough','-f','rawvideo');
const size=96*54;
assert.equal(pixels.length,size*ride.length);
let minContrast=255,still=0,longestFreeze=0;
for(let i=0;i<pixels.length;i+=size){
  let lo=255,hi=0,changed=false;
  for(let j=i;j<i+size;j++){
    const p=pixels[j];lo=Math.min(lo,p);hi=Math.max(hi,p);
    if(i&&p!==pixels[j-size])changed=true;
  }
  minContrast=Math.min(minContrast,hi-lo);
  still=changed||!i?0:still+1;
  longestFreeze=Math.max(longestFreeze,still);
}
assert(minContrast>20&&longestFreeze<3);
const pcm=decode('-map','0:a','-f','s16le','-ar','48000','-ac','2');
assert(Math.abs(pcm.length/4-48000*seconds)<1024);
let peak=0,left=0,right=0,stereo=0;
for(let i=0;i<pcm.length;i+=4){
  const l=pcm.readInt16LE(i),r=pcm.readInt16LE(i+2);
  left+=l*l;right+=r*r;stereo+=Math.abs(l-r);
  peak=Math.max(peak,Math.abs(l),Math.abs(r));
}
assert(peak>100&&peak<32767&&stereo>0&&left>0&&right>0);
// Downsample both decodes independently. The JPEG and the movie carry
// different YUV ranges and matrices, so compare only after conversion to RGB.
const rgbArgs=['-map','0:v','-vf','scale=96:54:flags=area+accurate_rnd+full_chroma_int','-pix_fmt','rgb24','-fps_mode','passthrough','-f','rawvideo'];
const source=run(process.env.FFMPEG??'ffmpeg','-v','error','-xerror','-threads','4','-framerate','24','-i',file('%d.jpg'),...rgbArgs,'pipe:1');
const output=decode(...rgbArgs);
assert.equal(output.length,3*size*ride.length);
assert.equal(source.length,output.length);
function difference(start,end){
  const totals=[0,0,0];
  let error=0,worstMean=0;
  for(let i=start;i<end;i++){
    let local=0;
    for(let j=i*3*size;j<(i+1)*3*size;j++){
      const delta=output[j]-source[j];
      totals[j%3]+=delta;
      local+=Math.abs(delta);
    }
    worstMean=Math.max(worstMean,local/(3*size));
    error+=local;
  }
  const n=(end-start)*size;
  return {start,frames:end-start,meanErrorRGB:totals.map(t=>t/n),meanAbsoluteError:error/(3*n),worstFrameMeanAbsoluteError:worstMean};
}
const colors={complete:true,errors:[],sha256,movieSHA256:digest(read('finished.mp4')),
  width:96,height:54,format:'RGB24, decoded MP4 minus source JPEG, 0–255, area+accurate_rnd+full_chroma_int',
  total:difference(0,ride.length),byShot:cuts.map((start,i)=>difference(start,cuts[i+1]??ride.length))};
assert(colors.total.worstFrameMeanAbsoluteError<6);
fs.writeFileSync(file('color.json'),JSON.stringify(colors,null,2)+'\n');
console.log('Color comparison',colors.total);
const summary={complete:true,errors:[],sha256,trackSHA256:digest(recording),movieSHA256:digest(read('finished.mp4')),
  streams,poses:track.frames.length,frames:frames.size,cuts,cameraGap,maxMove,endS:end.s,distance:end.meters,
  minContrast,longestFreeze,peak,mix};
fs.writeFileSync(file('validation.json'),JSON.stringify(summary,null,2)+'\n');
console.log('Verified',frames.size,'frames,',cuts.length,'shots,',track.frames.length,'poses and stereo sound.');
console.log('Track',summary.trackSHA256,'MP4',summary.movieSHA256);
