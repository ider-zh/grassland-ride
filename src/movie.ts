import type {SoundFrame,SoundFoot} from './sound.js'
type Packet={track:number;ms:number;key:boolean;bytes:Uint8Array<ArrayBuffer>;pad?:number}
export interface MovieFrame extends SoundFrame {speed:number;t:number;s:number;impacts:number}
interface MovieOptions {
  canvas:HTMLCanvasElement|OffscreenCanvas; seconds:number;width:number;height:number;fps:number
  signal?:AbortSignal; audio?:boolean;music?:boolean
  frame(i:number):MovieFrame|Promise<MovieFrame>
  progress?(fraction:number):void
}
interface AudioEvent{speed:number;t:number;s:number;time:number;ambience:SoundFrame & {feet:SoundFoot[]}}
import {soundscape} from './sound.js';

// Small WebM muxer for VP8/VP9 and optional stereo Opus. Use Blob parts so
// assembling the document does not require a second contiguous movie buffer.
function uint(value:number,n=Math.max(1,Math.ceil(Math.log2(value+1)/8))){
  const bytes=new Uint8Array(n);
  for(let i=n-1;i>=0;i--){bytes[i]=value%256;value=Math.floor(value/256);}
  return bytes;
}
function float(value:number){
  const bytes=new Uint8Array(8);new DataView(bytes.buffer).setFloat64(0,value);return bytes;
}
function el(id:number,...parts:(BlobPart|number)[]){
  const body=parts.map(p=>typeof p==='number'?uint(p):p);
  const data=new Blob(body),n=Math.max(1,Math.ceil(Math.log2(data.size+2)/7));
  const length=uint(data.size,n);length[0]|=128>>(n-1);
  return new Blob([uint(id),length,data]);
}
function webm(width:number,height:number,fps:number,codec:string,video:Packet[],audio:Packet[]){
  const header=el(0x1a45dfa3,el(0x4286,1),el(0x42f7,1),el(0x42f2,4),el(0x42f3,8),
    el(0x4282,'webm'),el(0x4287,4),el(0x4285,2));
  const info=el(0x1549a966,el(0x2ad7b1,1000000),el(0x4489,float(video.length*1000/fps)),
    el(0x4d80,'Snowline'),el(0x5741,'Snowline'));
  const tracks=[el(0xae,el(0xd7,1),el(0x73c5,1),el(0x83,1),el(0x86,codec),
    el(0x23e383,Math.round(1e9/fps)),el(0xe0,el(0xb0,width),el(0xba,height)))];
  if(audio.length){
    // OpusHead, mapping family 0, 312 samples of encoder delay at 48 kHz.
    const privateData=new Uint8Array([79,112,117,115,72,101,97,100,1,2,56,1,128,187,0,0,0,0,0]);
    tracks.push(el(0xae,el(0xd7,2),el(0x73c5,2),el(0x83,2),el(0x86,'A_OPUS'),
      el(0x63a2,privateData),el(0x56aa,6500000),el(0x56bb,80000000),
      el(0xe1,el(0xb5,float(48000)),el(0x9f,2))));
  }
  const table=el(0x1654ae6b,...tracks);
  const seek=(offset:number)=>el(0x114d9b74,el(0x4dbb,el(0x53ab,uint(0x1c53bb6b)),el(0x53ac,uint(offset,8))));
  const clusters:Blob[]=[],cues:Blob[]=[];
  let offset=seek(0).size+info.size+table.size,start=0,blocks:Blob[]=[];
  function close(){
    const cluster=el(0x1f43b675,el(0xe7,start),...blocks);
    cues.push(el(0xbb,el(0xb3,start),el(0xb7,el(0xf7,1),el(0xf1,offset))));
    clusters.push(cluster);offset+=cluster.size;blocks=[];
  }
  for(const p of [...video,...audio].sort((a,b)=>a.ms-b.ms||a.track-b.track)){
    if(p.track===1&&p.key&&p.ms-start>=1000){close();start=p.ms;}
    const dt=p.ms-start;
    if(p.pad){
      const block=el(0xa1,new Uint8Array([128+p.track,dt>>8,dt&255,0]),p.bytes);
      blocks.push(el(0xa0,block,el(0x75a2,uint(p.pad,8))));
    }else blocks.push(el(0xa3,new Uint8Array([128+p.track,dt>>8,dt&255,p.key?128:0]),p.bytes));
  }
  close();
  const segment=el(0x18538067,seek(offset),info,table,...clusters,el(0x1c53bb6b,...cues));
  return new Blob([header,segment],{type:'video/webm'});
}

// A lossy WebP contains a single intra-coded VP8 picture. Extract just the
// bitstream when WebCodecs is unavailable. This works at offline render speed.
async function still(canvas:MovieOptions["canvas"]){
  const blob='convertToBlob' in canvas?await canvas.convertToBlob({type:'image/webp',quality:.89}):
    await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',.89));
  if(blob?.type==='image/webp'){
    const data=await blob.arrayBuffer(),view=new DataView(data);
    for(let p=12;p+8<=data.byteLength;){
      const size=view.getUint32(p+4,true);
      if(view.getUint32(p)===0x56503820)return new Uint8Array(data,p+8,size);
      p+=8+size+(size&1);
    }
  }
  throw new Error('当前浏览器没有可用的视频编码器，请用桌面版 Chromium 导出。');
}
async function videoConfig(width:number,height:number,fps:number){
  if(!globalThis.VideoEncoder||!globalThis.VideoFrame)return null;
  for(const codec of ['vp09.00.51.08','vp8']){
    const config:VideoEncoderConfig={codec,width,height,framerate:fps,latencyMode:'quality',
      hardwareAcceleration:width*height>=8000000?'prefer-software':'no-preference',
      bitrate:Math.round(Math.max(2500000,width*height*fps*(codec==='vp8'?.18:.135)))};
    try{if((await VideoEncoder.isConfigSupported(config)).supported)return config;}catch{}
  }
  return null;
}
function packet(chunk:EncodedVideoChunk|EncodedAudioChunk,track:number):Packet{
  const bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes);
  return {track,ms:Math.max(0,Math.round(chunk.timestamp/1000)),key:chunk.type==='key',bytes};
}
function check(signal?:AbortSignal){
  if(signal?.aborted)throw signal.reason??new DOMException('已取消导出','AbortError');
}
async function soundtrack(seconds:number,music:boolean){
  if(!globalThis.AudioEncoder||!globalThis.OfflineAudioContext)return null;
  const config={codec:'opus',sampleRate:48000,numberOfChannels:2,bitrate:128000};
  if(!(await AudioEncoder.isConfigSupported(config)).supported)return null;
  const ctx=new OfflineAudioContext(2,Math.round(seconds*48000),48000);
  const mix=soundscape(ctx);mix.music(music);await mix.toggle(false);
  const events:AudioEvent[]=[];
  let prior:boolean[]=[];
  return {
    update(state:MovieFrame,time:number){
      if(!state)return;
      const {feet=[],speed=0,t=time,s=0,x,hour,rain,snow,wind,water}=state;
      // A frame may span several simulation steps. Snapshot just the impacts
      // and the weather here because the mount reuses its foot vectors.
      const hits:SoundFoot[]=[];
      feet.forEach(({impact,stance,side,fore,sole},i)=>{
        if(impact||(!prior[i]&&stance&&prior.length)){
          hits.push({impact:true,side,fore,sole:{x:sole.x,y:sole.y,z:sole.z}});
        }
      });
      prior=feet.map(f=>!!f.stance);
      events.push({speed,t,s,time,ambience:{x,hour,rain,snow,wind,water,feet:hits,listener:state.listener,yaw:state.yaw,spur:state.spur,sources:state.sources}});
    },
    async encode(signal:AbortSignal|undefined,progress:(fraction:number)=>void){
      // A long recording has thousands of short-lived nodes. Schedule two
      // seconds ahead on one timeline to retain echo tails across windows.
      let rendering,index=0;
      const span=typeof ctx.suspend==='function'?2:seconds;
      for(let start=0;start<seconds;start+=span){
        check(signal);
        const end=Math.min(seconds,start+span);
        while(index<events.length&&events[index].time<end){
          const {speed,t,s,time,ambience}=events[index++];
          mix.tick(ambience.feet.length,speed,t,s,ambience,time);
        }
        const pause=end<seconds?ctx.suspend(end):null;
        if(!rendering)rendering=ctx.startRendering();
        else await ctx.resume();
        if(pause)await pause;
        progress(.95+.03*end/seconds);
      }
      if(!rendering)throw Error('Empty soundtrack')
      const pcm=await rendering,result:Packet[]=[];
      let error:DOMException|undefined;
      const encoder=new AudioEncoder({output:chunk=>result.push(packet(chunk,2)),error:e=>{error=e;}});
      try{
        encoder.configure(config);
        const frames=960,buffer=new Float32Array(2*frames);
        for(let i=0;i<pcm.length;i+=frames){
          check(signal);if(error)throw error;
          buffer.fill(0);
          for(let side=0;side<2;side++)buffer.set(pcm.getChannelData(side).subarray(i,i+frames),side*frames);
          const data=new AudioData({format:'f32-planar',sampleRate:48000,numberOfChannels:2,numberOfFrames:frames,
            timestamp:Math.round(i*1e6/48000),data:buffer});
          try{encoder.encode(data);}finally{data.close();}
          if(encoder.encodeQueueSize>=100)await new Promise(resolve=>setTimeout(resolve,0));
        }
        await encoder.flush();
        // Opus packets are 20 ms long. Drop whole empty packets, then tell
        // the player exactly how much padding remains in the final packet.
        const valid=pcm.length+312;
        result.splice(Math.ceil(valid/frames));
        if(result.length*frames>valid)result[result.length-1].pad=Math.round((result.length*frames-valid)*1e9/48000);
        return result;
      }finally{if(encoder.state!=='closed')encoder.close();}
    }
  };
}

export async function exportMovie({canvas,seconds,width,height,fps,frame,progress=()=>{},signal,audio=true,music=false}:MovieOptions){
  check(signal);
  const count=Math.round(seconds*fps),timestamp=(i:number)=>Math.round(i*1e6/fps);
  if(!Number.isSafeInteger(count)||count<1||fps<=0||width<1||height<1)throw new RangeError('无效的视频参数');
  const config=await videoConfig(width,height,fps),video:Packet[]=[];
  // A hardware-backed 4K canvas frame occupies at least 31.6 MiB. Detach
  // frames from the swap chain before an offline encoder retains lookahead.
  const readback=config&&width*height>=8000000?new Uint8Array(width*height*4):null;
  async function snapshot(i:number){
    const time={timestamp:timestamp(i),duration:timestamp(i+1)-timestamp(i)};
    const frame=new VideoFrame(canvas,time);
    if(!readback)return frame;
    try{
      const format=frame.format??'RGBA';
      const options:VideoFrameCopyToOptions={format};
      const bytes=frame.allocationSize(options);
      const pixels=readback.byteLength>=bytes?readback:new Uint8Array(bytes);
      const layout=await frame.copyTo(pixels,options);
      return new VideoFrame(pixels,{...time,format,codedWidth:width,codedHeight:height,layout});
    }finally{frame.close();}
  }
  let encoder:VideoEncoder|undefined,error:DOMException|undefined,track:Awaited<ReturnType<typeof soundtrack>>=null,hasSound=false;
  if(audio)track=await soundtrack(count/fps,music).catch(()=>null);
  try{
    if(config){
      encoder=new VideoEncoder({output:chunk=>video.push(packet(chunk,1)),error:e=>{error=e;}});
      encoder.configure(config);
    }
    for(let i=0;i<count;i++){
      check(signal);if(error)throw error;
      const state=await frame(i);
      if(canvas.width!==width||canvas.height!==height)throw new Error('画布尺寸与导出分辨率不匹配');
      if(encoder){
        const picture=await snapshot(i);
        try{encoder.encode(picture,{keyFrame:i%Math.round(2*fps)===0});}finally{picture.close();}
        // Bound retained GPU surfaces even if 4K rendering outpaces the encoder.
        while(encoder.encodeQueueSize>(readback?1:5)){
          check(signal);if(error)throw error;
          await new Promise(resolve=>setTimeout(resolve,4));
        }
      }else video.push({track:1,ms:Math.round(timestamp(i)/1000),key:true,bytes:await still(canvas)});
      if(track&&state){track.update(state,i/fps);hasSound=true;}
      progress(.93*(i+1)/count);
      if(i%4===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    if(encoder)await encoder.flush();
  }finally{if(encoder&&encoder.state!=='closed')encoder.close();}
  if(video.length!==count)throw new Error('视频编码帧数不完整');
  check(signal);progress(.95);
  const sound=hasSound&&track?await track.encode(signal,progress):[];
  check(signal);progress(.99);
  const blob=webm(width,height,fps,config?.codec.startsWith('vp09')?'V_VP9':'V_VP8',video,sound);
  progress(1);return blob;
}
