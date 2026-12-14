// Verify an existing static deployment, including the quick-ride links.
// node tools/check-host.mjs http://HOST:PORT/ > served.json
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {relative,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=new URL(process.argv[2]??process.env.RIDE_URL)
const sha=data=>createHash('sha256').update(data).digest('hex')
const dist=new URL('../dist/',import.meta.url)
const files=readdirSync(dist,{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile()).map(entry=>
    relative(fileURLToPath(dist),resolve(entry.parentPath,entry.name)).split(sep).join('/')).sort()
const served=[]
async function compare(route,file){
  const res=await fetch(new URL(route,root),{signal:AbortSignal.timeout(30000)})
  assert.equal(res.status,200,route)
  const data=Buffer.from(await res.arrayBuffer())
  const reference=readFileSync(new URL(file,dist))
  assert(data.equals(reference),route+' differs from local build')
  const mime=res.headers.get('content-type')?.split(';')[0]
  if(file.endsWith('.glb'))assert.equal(mime,'model/gltf-binary')
  if(file.endsWith('.js'))assert.match(mime,/javascript/)
  if(file.endsWith('.html'))assert.equal(mime,'text/html')
  return {file,bytes:data.length,code:res.status,mime,sha256:sha(data)}
}
for(const file of files)served.push(await compare(file,file))
const entries=['','?scene=sprint','?scene=sprint&view=side','?scene=ridge','?scene=chimes','?scene=ridge-film',
  '?scene=shore','?scene=step','?scene=stone','?scene=stone&pace=run',
  '?scene=descent','?scene=bay','?scene=camp','?scene=pines','?scene=ford','?scene=glacier','?scene=bridge','?scene=ascent',
  '?scene=summit','?scene=lookout','?scene=meadow','?scene=merge']
for(const entry of entries)await compare(entry,'index.html')
const player=readFileSync(new URL('../风过雪岭.html',import.meta.url))
console.log(JSON.stringify({build:sha(player),entries,files:served},null,2))
