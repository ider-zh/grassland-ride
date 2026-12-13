// IndexedDB stores image blobs independently from the small travel checkpoint.
interface Postcard {id:number;name:string;blob:Blob}
const active=new Map<number,Postcard>();
let sequence=Date.now();
function database<T>(operation:(store:IDBObjectStore)=>IDBRequest<T>,mode:IDBTransactionMode='readonly'){
  return new Promise<T>((resolve,reject)=>{
    const request=indexedDB.open('snowline.photos',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('album',{keyPath:'id'});
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('album',mode);
      const task=operation(tx.objectStore('album'));
      tx.oncomplete=()=>{resolve(task.result);db.close();};
      tx.onabort=()=>{reject(tx.error);db.close();};
    };
  });
}
export async function saveImage(blob:Blob,name:string){
  const entry={id:++sequence,name,blob};
  active.set(entry.id,entry);
  try{await database(store=>store.put(entry),'readwrite');active.delete(entry.id);return true;}
  catch{return false;}
}
export function download(blob:Blob,name:string){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function emptyAlbum(root:HTMLElement){
  for(const image of root.querySelectorAll('img'))URL.revokeObjectURL(image.src);
  root.replaceChildren();
}
export async function album(root:HTMLElement){
  const saved:Postcard[]=await database(store=>store.getAll()).catch(()=>[]);
  if(root.closest('[hidden]'))return;
  const visible=new Map(active);
  for(const item of saved)visible.set(item.id,item);
  emptyAlbum(root);
  for(const item of [...visible.values()].sort((a,b)=>b.id-a.id)){
    const figure=document.createElement('figure'),image=document.createElement('img'),label=document.createElement('figcaption');
    image.loading='lazy';image.decoding='async';image.src=URL.createObjectURL(item.blob);image.alt=item.name;
    label.textContent=item.name;
    const del=document.createElement('button');
    del.textContent='移除';del.onclick=async()=>{
      if(del.textContent==='移除'){del.textContent='确认移除';return;}
      await database(store=>store.delete(item.id),'readwrite').catch(()=>{});
      active.delete(item.id);URL.revokeObjectURL(image.src);figure.remove();
    };
    const save=document.createElement('button');save.textContent='下载';
    save.onclick=()=>download(item.blob,item.name+'.jpg');
    figure.append(image,label,save,del);root.append(figure);
  }
  if(!visible.size)root.textContent='按 P 进入摄影模式，把眼前的风景收入相册。';
}
