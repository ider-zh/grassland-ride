import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {horses,riders} from './cast.js';
import {registerActor} from './actor-rig.js';
import frost from '../assets/cast/frost.glb?url';
import ember from '../assets/cast/ember.glb?url';
import ink from '../assets/cast/ink.glb?url';
import kite from '../assets/cast/kite.glb?url';
import moon from '../assets/cast/moon.glb?url';
import reed from '../assets/cast/reed.glb?url';

const urls:Record<string,string>={frost,ember,ink,kite,moon,reed};
const loader=new GLTFLoader();
async function binary(url:string,id:string){
  // The single-file build contains base64 GLBs. Decode locally even when
  // embedded in a browser that disables fetch entirely for file:// pages.
  if(url.startsWith('data:')){
    const encoded=atob(url.slice(url.indexOf(',')+1));
    const data=new Uint8Array(encoded.length);
    for(let i=0;i<encoded.length;i++)data[i]=encoded.charCodeAt(i);
    return data.buffer;
  }
  const response=await fetch(url);
  if(!response.ok)throw Error(id+' 加载失败 '+response.status);
  return response.arrayBuffer();
}
async function load(id:string,role:'horse'|'rider'){
  const url=urls[id];
  if(!url)throw Error('角色清单中缺少 '+id);
  const data=await binary(url,id);
  const {scene,animations}=await loader.parseAsync(data,'');
  registerActor(id,role,scene,animations,data.byteLength);
}
let ready:Promise<void>|undefined;
export function preloadCast(){
  return ready??=Promise.all([...horses.map(h=>load(h.id,'horse')),...riders.map(r=>load(r.id,'rider'))])
    .then(()=>{}).catch(error=>{ready=undefined;throw error;});
}
