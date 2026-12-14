// node tools/test-horizon.cjs [frames-mirror/raster.json]
// Keep the camera at four surveyed places on the descent and a mirrored
// pose in the bay. Move only the rider that selects terrain detail.
// The WebGL vertex code comes from relief.ts. A diagnostic fragment mask
// isolates the crest, removing colour, waves, vegetation and lighting.
const {createHash}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const root=path.resolve(__dirname,'..')
const archive=id=>JSON.parse(fs.readFileSync(path.join(root,'docs/summit',id+'.json')))
const points=archive('pair-gl').players.at(-1).points
const bay=archive('mirror').bay.find(r=>r.station===6440)
const eyes=[...points,bay].map(({s,mark,station,camera:[x,y,z]})=>({mark:mark??station,x,y,north:s-z}))
eyes.push({...eyes.at(-1),y:-eyes.at(-1).y,mirror:true})
const output=path.resolve(process.argv[2]||'frames-mirror/raster.json')
const errors=[]
const opts=process.env.USE_GL?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=gl','--ozone-platform=x11']:
  ['--enable-unsafe-swiftshader','--use-angle=swiftshader']
async function run(){
  const bundle=await build({stdin:{resolveDir:path.join(root,'src'),contents:
    "export * as T from 'three';export {summit,spire} from './highlands.ts';export {relief} from './relief.ts'"},
    platform:'browser',format:'iife',bundle:true,globalName:'map',write:false})
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:opts})
  try{
    const p=await browser.newPage({viewport:{width:1920,height:1080}})
    p.on('pageerror',e=>errors.push(e.message.slice(0,400)))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))
      else if(m.text().startsWith('raster'))console.log(m.text())})
    await p.addScriptTag({content:bundle.outputFiles[0].text})
    const data=await p.evaluate(eyes=>{
      const {T,summit,spire,relief}=map
      const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true})
      const gl=renderer.getContext()
      renderer.setSize(1920,1080,false)
      renderer.setClearColor(0,1)
      const camera=new T.PerspectiveCamera(48,16/9,.08,8192)
      const target=new T.Vector2()
      const scene=new T.Scene()
      const material=new T.MeshStandardMaterial()
      material.onBeforeCompile=sh=>{
        sh.uniforms.probeTarget={value:target}
        sh.vertexShader='varying vec2 sampleAt;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsampleAt=vec2(position.x,-position.z);')
        sh.fragmentShader='varying vec2 sampleAt;uniform vec2 probeTarget;\nvoid main(){if(distance(probeTarget,sampleAt)>48.)discard;gl_FragColor=vec4(1.);}'
      }
      const update=relief(scene,material),group=scene.getObjectByName('summit-basin')
      // Use a scissor on an actual 1080p buffer. The highest opaque pixel
      // and the highest of the two central columns bracket the summit.
      const frame={width:32,height:64}
      const x0=960-frame.width/2,y0=540-frame.height/2
      renderer.setScissorTest(true)
      renderer.setScissor(x0,y0,frame.width,frame.height)
      const pixels=new Uint8Array(frame.width*frame.height*4)
      function scan(view,tip,north,fov){
        camera.position.set(view.x,view.y,north-view.north)
        camera.fov=fov;camera.updateProjectionMatrix()
        camera.lookAt(tip.x,tip.y,north-tip.s)
        renderer.render(scene,camera)
        gl.readPixels(x0,y0,frame.width,frame.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        const edge=[]
        for(let x=0;x<frame.width;x++){
          let row=frame.height-1
          while(row>=0&&!pixels[4*(row*frame.width+x)])row--
          edge.push(frame.height-1-row)
        }
        return {apex:Math.min(...edge),center:Math.min(edge[15],edge[16])}
      }
      const d=[970,630,416,391,384,378,352,325,228,199,191,173,152,121,108,96,92,85,64,55,49,42,29,18]
      const rays=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
      const samples=[]
      for(const tip of [summit,spire]){
        target.set(tip.x,tip.s)
        const views=eyes.flatMap(v=>[18,48,68].map(fov=>({v,fov,rows:[],centers:[]})))
        const motions=[...d,...d.slice().reverse()]
        const levels=[]
        for(const distance of motions){
          const east=tip.x-distance,north=tip.s+distance*.13
          update(east,north)
          scene.updateMatrixWorld()
          group.children.forEach(mesh=>{
            const {geometry:g}=mesh
            if(!g.boundingBox)g.computeBoundingBox()
            const {min,max}=g.boundingBox
            mesh.visible=min.x<tip.x+48&&max.x>tip.x-48&&-max.z<tip.s+48&&-min.z>tip.s-48
          })
          rays.ray.origin.set(tip.x,tip.y+100,north-tip.s)
          const hit=rays.intersectObject(group,true)[0]
          const level=hit.object.geometry.attributes.uv.getY(0)
          levels.push(level)
          for(const entry of views){
            const {apex,center}=scan(entry.v,tip,north,entry.fov)
            entry.rows.push(apex);entry.centers.push(center)
          }
        }
        console.log('raster',tip.x,tip.s,views.length*motions.length,'frames')
        samples.push({tip,motions,levels,views})
      }
      const info=gl.getExtension('WEBGL_debug_renderer_info'),device=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error')
      renderer.dispose()
      return {device,width:1920,height:1080,frame,samples}
    },eyes)
    assert.deepEqual(errors,[])
    const spans=data.samples.flatMap(({views})=>views.map(({rows})=>Math.max(...rows)-Math.min(...rows)))
    const center=data.samples.flatMap(({views})=>views.map(({centers})=>Math.max(...centers)-Math.min(...centers)))
    const levels=data.samples.map(g=>[...new Set(g.levels)])
    const worst=Math.max(...spans),centerWorst=Math.max(...center)
    const count=data.samples.reduce((n,g)=>n+g.views.reduce((m,v)=>m+v.rows.length,0),0)
    const summary={count,levels,worst,centerWorst}
    console.log(summary)
    assert.equal(count,1440)
    for(const set of levels)assert.deepEqual(set,[12,6,3,1.5,.75])
    assert.ok(worst<=2&&centerWorst<=2)
    for(const s of data.samples)for(const v of s.views)assert.ok([...v.rows,...v.centers].every(y=>y>0&&y<63))
    const sha256=createHash('sha256').update(fs.readFileSync(path.join(root,'风过雪岭.html'))).digest('hex')
    fs.mkdirSync(path.dirname(output),{recursive:true})
    fs.writeFileSync(output,JSON.stringify({sha256,errors,summary,browser:browser.version(),...data},null,2)+'\n')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
