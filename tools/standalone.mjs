// Use Vite's TypeScript and asset pipeline for file:// as well as HTTP.
// A single entry and inlined binary assets keep the result independent of fetch.
import {build} from 'vite'
import {resolve} from 'node:path'
import {readFile, writeFile, rename} from 'node:fs/promises'
const read = path => readFile(path,'utf8')
const result=await build({
  configFile:false,assetsInclude:['**/*.glb'],root:resolve('src'),base:'./',publicDir:false,logLevel:'warn',
  build:{write:false,target:'es2022',assetsInlineLimit:()=>true,
    rollupOptions:{input:resolve('src/ride.ts'),output:{format:'es',inlineDynamicImports:true}}}
})
const files=result.output
if(files.length!==1||files[0].type!=='chunk'||files[0].imports.length)
  throw Error('Offline build has external dependencies: '+files.map(f=>f.fileName))
const code=files[0].code.replace(/<\/script/gi,'<\\/script')
const [source,css,license]=await Promise.all(['src/shell.html','src/interface.css','node_modules/three/LICENSE'].map(read))
const script='<script type="module" src="./ride.ts"></script>'
if(source.split(script).length!==2)throw Error('Expected one TypeScript entry')
const html=source.replace('<link rel="stylesheet" href="./interface.css">',()=>'<style>'+css+'</style>')
  .replace(script,()=>'<!-- Three.js\n'+license+'-->\n<script type="module">'+code+'</script>')
const name='风过雪岭.html'
await writeFile(name+'.tmp',html)
await rename(name+'.tmp',name)
console.log(name,Buffer.byteLength(html))
