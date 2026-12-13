import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const digest=data=>createHash('sha256').update(data).digest('hex')
const manifest=JSON.parse(readFileSync('assets/cast/manifest.json'))
const html=readFileSync('风过雪岭.html','utf8')
const entry=readFileSync('dist/index.html','utf8')
const files=readdirSync('dist/assets')
assert.equal(manifest.length,6)
assert.equal(files.filter(x=>x.endsWith('.glb')).length,manifest.length)
assert.equal((html.match(/<script\b/gi)||[]).length,1)
assert.doesNotMatch(html,/<script[^>]+\bsrc=|<link[^>]+rel="(?:stylesheet|modulepreload)"/i)
assert.doesNotMatch(entry,/ride\.ts|interface\.css|https?:\/\/[^" ]+\.js/)
assert.equal(digest(readFileSync('dist/LICENSE-three.txt')),digest(readFileSync('node_modules/three/LICENSE')))
for(const item of manifest){
  const content=readFileSync('assets/cast/'+item.file)
  assert.equal(content.length,item.bytes)
  assert.equal(content.toString('ascii',0,4),'glTF')
  assert.equal(content.readUInt32LE(4),2)
  assert.equal(content.readUInt32LE(8),content.length)
  const asset=files.find(name=>name.startsWith(item.file.split('.')[0]+'-')&&name.endsWith('.glb'))
  assert(asset,'Missing '+item.file)
  assert.equal(digest(content),digest(readFileSync('dist/assets/'+asset)))
  assert(html.includes(content.toString('base64')),item.file+' missing in offline source')
  console.log(item.file,content.length,digest(content))
}
console.log('Verified both packages. Offline SHA-256',digest(html))
