// The shell is shared by the standalone build and the hosted Vite entry.
export function byId(id:string):HTMLElement{
  const node=document.getElementById(id)
  if(!node)throw Error('Missing control '+id)
  return node
}
export function input(id:string){
  const node=byId(id)
  if(!(node instanceof HTMLInputElement))throw Error('Missing input '+id)
  return node
}
export function field(id:string){
  const node=byId(id)
  if(!(node instanceof HTMLInputElement||node instanceof HTMLSelectElement))throw Error('Missing field '+id)
  return node
}
export function viewport(){
  const canvas=byId('view')
  if(!(canvas instanceof HTMLCanvasElement))throw Error('Missing viewport')
  return canvas
}
