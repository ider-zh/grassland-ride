import * as T from 'three';
import {seaUniforms} from '../cloud-sea.js';
import {cloudData,createMist} from '../mist.js';
import {conditions} from '../climate.js';
import {continuousFrame,shutterWeights} from '../shutter.js';
import type {ShutterOptions} from '../weather.js';
import code from './post.wgsl?raw';

export interface PostParams extends ShutterOptions {
  camera:T.PerspectiveCamera;
  t:number;
  s:number;
  speed:number;
  focus:number;
  cut:boolean;
  night:number;
  horse?:T.Object3D;
  mistColor?:T.Color;
}

export function createPost(device:GPUDevice,format:GPUTextureFormat){
  const module=device.createShaderModule({label:'Snowline post processing',code});
  const meter=device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'meter'}});
  function pipeline(entryPoint:string,output:GPUTextureFormat){
    return device.createRenderPipeline({layout:'auto',label:entryPoint,
      vertex:{module,entryPoint:'fullscreen'},
      fragment:{module,entryPoint,targets:[{format:output}]}});
  }
  const horizontal=pipeline('horizontal','rgba16float'),vertical=pipeline('vertical','rgba16float');
  const occlusion=pipeline('occlusion','rg16float'),compose=pipeline('compose',format);
  const filter=device.createSampler({minFilter:'linear',magFilter:'linear'});
  const mist=createMist(),{size,data}=cloudData();
  const noise=device.createTexture({size:[size,size],format:'r8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  device.queue.writeTexture({texture:noise},data,{bytesPerRow:size},[size,size]);
  const repeat=device.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'});
  const sea=seaUniforms(),seaOffset=76+16*8;
  const frame=new Float32Array(seaOffset+16);
  const constants=device.createBuffer({size:frame.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const exposure=device.createBuffer({size:4,usage:GPUBufferUsage.STORAGE});
  const uniform={binding:0,resource:{buffer:constants}},sampler={binding:1,resource:filter};
  function intermediate(width:number,height:number,format:GPUTextureFormat){
    return device.createTexture({format,size:{width,height},
      usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
  }
  function allocate(color:GPUTexture,depth:GPUTexture,quality:number){
    const {width,height}=color;
    const w=Math.max(1,Math.round(width*.25)),h=Math.max(1,Math.round(height*.25));
    const scale=Math.min(quality===2?.5:.375,1280/Math.max(width,height));
    const ambient=intermediate(quality?Math.max(1,Math.round(width*scale)):1,
      quality?Math.max(1,Math.round(height*scale)):1,'rg16float');
    const glare=intermediate(w,h,'rgba16float'),glow=intermediate(w,h,'rgba16float');
    const hdr={binding:2,resource:color.createView()},z={binding:3,resource:depth.createView()};
    function bind(pass:GPUComputePipeline|GPURenderPipeline,...entries:GPUBindGroupEntry[]){
      return device.createBindGroup({layout:pass.getBindGroupLayout(0),entries});
    }
    const x=glare.createView(),y=glow.createView(),ao=ambient.createView();
    return {
      color,depth,quality,x,y,ao,
      meter:bind(meter,uniform,sampler,hdr,{binding:4,resource:{buffer:exposure}}),
      occlusion:bind(occlusion,uniform,z),
      horizontal:bind(horizontal,uniform,sampler,hdr),
      vertical:bind(vertical,sampler,{binding:2,resource:x}),
      compose:bind(compose,uniform,sampler,hdr,z,{binding:5,resource:{buffer:exposure}},
        {binding:6,resource:y},{binding:7,resource:ao},
        {binding:8,resource:noise.createView()},{binding:9,resource:repeat}),
      stats:quality?{width:ambient.width,height:ambient.height,samples:quality===2?14:8}:null,
      release(){glare.destroy();glow.destroy();ambient.destroy();}
    };
  }

  const previous=new T.Matrix4(),current=new T.Matrix4(),inverse=new T.Matrix4(),tmp=new T.Matrix4();
  let buffers:ReturnType<typeof allocate>|undefined,lastT=NaN,lastS=NaN;
  function draw(encoder:GPUCommandEncoder,target:GPUTextureView,color:GPUTexture,depth:GPUTexture,params:PostParams){
    const {t,s,speed,camera,horse,focus,blur=1,dof=0,look='none'}=params;
    const quality=params.quality===0||params.quality===2?params.quality:1;
    const {width,height}=color;
    const dt=t-lastT;
    const valid=!!buffers&&!params.cut&&continuousFrame(dt,s-lastS)&&
      buffers.color.width===width&&buffers.color.height===height;
    if(!buffers||buffers.color!==color||buffers.depth!==depth||buffers.quality!==quality){
      buffers?.release();buffers=allocate(color,depth,quality);
    }
    const m=camera.projectionMatrix.elements;
    const motion=shutterWeights(valid?dt:0,speed,blur);
    frame.set([camera.near,camera.far,m[0],m[5],width,height,1/width,1/height,
      valid&&params.hour===undefined?dt:-1,params.bloom??(quality?.35:0),dof*Math.min(18,.014*height),Math.max(.01,focus),
      motion.strength,['none','warm','cold','mono'].indexOf(look),buffers.stats?.samples??0,[7,12,18][quality],
      horse?1:0,params.night,[3,6,8][quality],motion.burst]);
    current.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    inverse.copy(current).invert();
    // Convert the current floating origin to that of the previous camera.
    tmp.makeTranslation(0,0,valid?lastS-s:0).premultiply(valid?previous:current).multiply(inverse).toArray(frame,20);
    if(horse)tmp.copy(horse.matrixWorld).invert().multiply(inverse).toArray(frame,36);
    inverse.toArray(frame,52);
    camera.position.toArray(frame,68);frame[71]=t;
    frame[75]=0;
    if(params.mistColor){
      mist.update(horse?.position.x??camera.position.x,s,t,quality,params.lighting?.mist??conditions(params.mark??s,params.weather,params.elapsed??t,params.season).mist);
      const {bankCount,bankFade,radius,banks}=mist.uniforms;
      params.mistColor.toArray(frame,72);frame[75]=bankCount.value;
      for(let i=0;i<bankCount.value;i++){
        const k=76+i*8;
        banks.value[i].toArray(frame,k);frame[k+3]=bankFade.value[i];
        radius.value[i].toArray(frame,k+4);
      }
    }
    sea.update(s,t,quality,params.lighting,params.mark,horse?.position.x,horse?.position.y);sea.pack(frame,seaOffset);
    device.queue.writeBuffer(constants,0,frame);
    const compute=encoder.beginComputePass({label:'Eye adaptation'});
    compute.setPipeline(meter);compute.setBindGroup(0,buffers.meter);compute.dispatchWorkgroups(1);compute.end();
    function render(pass:GPURenderPipeline,bindings:GPUBindGroup,view:GPUTextureView){
      const screen=encoder.beginRenderPass({label:pass.label,colorAttachments:[{
        view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
      screen.setPipeline(pass);screen.setBindGroup(0,bindings);screen.draw(3);screen.end();
    }
    if(buffers.stats)render(occlusion,buffers.occlusion,buffers.ao);
    if(frame[9]>.001){
      render(horizontal,buffers.horizontal,buffers.x);
      render(vertical,buffers.vertical,buffers.y);
    }
    render(compose,buffers.compose,target);
    previous.copy(current);lastS=s;lastT=t;
  }
  return {draw,
    reset(){lastT=lastS=NaN;previous.identity();frame[12]=frame[19]=0;},
    dispose(){buffers?.release();buffers=undefined;constants.destroy();exposure.destroy();noise.destroy();},
    inspect(){return {hdr:true,colorFormat:'rgba16float',toneMapping:'Neutral',autoExposure:true,
      motion:{strength:frame[12],burst:frame[19]},
      antialias:'FXAA',mistBanks:frame[75],ssao:buffers?.stats??null,bloom:frame[9]>.001};}
  };
}
