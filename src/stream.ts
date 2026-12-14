import * as T from 'three'
import {sampleRoad} from './circuit.js'
import {bridgeAt,riverGrade,river,riverStart,riverEnd} from './meltwater.js'
import {batch} from './scenery.js'

const {sin,cos,abs,min,max}=Math

// The bridge follows the bend of the road rather than a straight chord.
// Rows meet at shared stations. The top edge is the exact riding surface.
function buildBridge(){
  const root=new T.Group()
  root.name='moraine-bridge'
  const positions:number[]=[],colors:number[]=[],faces:number[]=[]
  const granite=['#806c64','#8c827b','#6e7478','#867873','#9e8d82','#786861']
  const colour=new T.Color()
  function stone(a:number,b:number,x0:number,x1:number,bottom:number,top:number,c:string){
    const k=positions.length/3
    for(const h of [top,bottom])for(const along of [a,b])for(const x of [x0,x1]){
      const at=bridgeAt+along,q=sampleRoad(at,x)
      positions.push(q.x,riverGrade(at)+h,-q.s)
      colour.set(c).multiplyScalar(h===top?1:.5)
      colors.push(colour.r,colour.g,colour.b)
    }
    for(const i of [0,1,2,1,3,2,0,2,4,2,6,4,3,1,5,3,5,7,0,4,5,0,5,1,3,7,6,3,6,2,4,6,7,4,7,5])faces.push(i+k)
  }
  for(let i=0;i<48;i++){
    const a=(i-24)*.625,b=a+.625,u=abs((a+b)/2)
    const depth=.54+min(3.85,3.15*(u/10.6)**3)
    stone(a,b,-3.1,3.1,-depth,-.037,granite[i%6])
    for(let j=0;j<4;j++){
      const x=-3.1+j*1.55
      stone(a+.006,b-.006,x+.008,x+1.544,-.11,.015,granite[(i*7+j*5)%6])
    }
    for(const side of [-1,1]){
      const x=side*2.88
      stone(a,b,x-.32,x+.32,-.24,.18,'#645751')
      stone(a+.016,b-.016,x-.21,x+.21,.11,.58+.02*sin(i),'#938374')
      stone(a+.009,b-.009,x-.32,x+.32,.58,.7,'#bba485')
      stone(a,b,x-.39,x+.39,-depth-.115,-depth+.22,'#ae9883')
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(faces);g.computeVertexNormals()
  const masonry=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true}))
  masonry.castShadow=masonry.receiveShadow=true;root.add(masonry)
  const solid=batch(root),light=batch(root,true)
  const box=(x:number,y:number,z:number)=>new T.BoxGeometry(x,y,z)
  for(const end of [-1,1])for(const side of [-1,1]){
    const at=bridgeAt+14.5*end,{x,s,yaw}=sampleRoad(at,side*2.88),h=riverGrade(at)
    for(const [w,y,b,c] of [[.88,.38,.98,'#675d57'],[.58,1,.58,'#786357'],[.74,1.3,.12,'#b6a085'],[.38,1.62,.65,'#542d20']] as const){
      solid.add(box(w,b,w),x,h+y,-s,c,yaw)
    }
    light.add(box(.422,.44,.422),x,h+1.67,-s,'#ffd289',yaw)
    solid.add(new T.ConeGeometry(.59,.4,4),x,h+2.07,-s,'#26484b',yaw+Math.PI/4)
    solid.add(new T.OctahedronGeometry(.131),x,h+2.34,-s,'#ecae4c')
    for(const k of [-1,1])for(const j of [-1,1]){
      const q=sampleRoad(at+.225*k,side*2.88+j*.225)
      solid.add(box(.05,.67,.05),q.x,h+1.66,-q.s,'#653c28',q.yaw)
    }
  }
  solid.build();light.build()
  return root
}

function current(){
  const time={value:0}
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.27,metalness:.14,side:T.DoubleSide})
  mat.customProgramCacheKey=()=>'meltwater'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.streamTime=time
    shader.vertexShader='varying vec2 currentUV;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\ncurrentUV=uv;')
    shader.fragmentShader='varying vec2 currentUV;uniform float streamTime;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
    float x=currentUV.x, d=currentUV.y+streamTime*1.72;
    float u=sin(12.1*x+.88*d)+.54*cos(27.*x-1.63*d+.9*sin(.78*d+2.7*x));
    float ripples=sin(52.*x+u*2.2)+cos(42.*x+.9*d+u*1.4)+.62*sin(18.*x+3.4*d);
    float crest=smoothstep(1.42,2.51,ripples+.66*smoothstep(.57,1.,abs(x)));
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.+.19*u),vec3(.79,.969,1.),crest);`)
      .replace('#include <opaque_fragment>',`
    outgoingLight+=.135*diffuseColor.rgb+vec3(.017,.064,.074)*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);
    #include <opaque_fragment>`)
  }
  return {mat,time}
}

export function glacialStream(scene:T.Scene){
  const root=new T.Group();root.name='glacial-stream'
  scene.add(root)
  let bridge:T.Group|undefined
  const {mat,time}=current()
  function build(){
    const tint=new T.Color(),deep=new T.Color('#077f8f'),edge=new T.Color('#86dfcf')
    for(let a=riverStart;a<riverEnd;a+=96){
      const points:number[]=[],colors:number[]=[],uv:number[]=[],index:number[]=[]
      const steps=12,n=Math.ceil(min(96,riverEnd-a)*2)
      for(let j=0;j<=n;j++){
        const at=a+j*.5,r=river(at)
        for(let i=0;i<=steps;i++){
          const v=i*2/steps-1
          const p=sampleRoad(at,r.lane+v*(r.width+1.23))
          const ripple=.012*sin(p.x*1.5+p.s*1.1)+.009*cos(2.1*p.s-p.x)
          points.push(p.x,r.y+ripple,-p.s);uv.push(v,at-riverStart)
          tint.copy(deep).lerp(edge,max(0,abs(v)*.79+.14*sin(.19*at+4*v)+.12*cos(at*.31-3*v)))
          colors.push(tint.r,tint.g,tint.b)
          if(j<n&&i<steps){
            const k=j*(steps+1)+i
            index.push(k,k+1,k+steps+1,k+1,k+steps+2,k+steps+1)
          }
        }
      }
      const g=new T.BufferGeometry()
      for(const [name,values,n] of [['position',points,3],['color',colors,3],['uv',uv,2]] as const)
        g.setAttribute(name,new T.Float32BufferAttribute(values,n))
      g.setIndex(index);g.computeVertexNormals()
      const strip=new T.Mesh(g,mat);strip.userData.meltwater=true
      strip.receiveShadow=true;root.add(strip)
    }
    bridge=buildBridge();root.add(bridge)
  }
  return (x:number,s:number,t:number)=>{
    root.visible=x>390&&s>6650
    if(!root.visible)return
    if(!bridge)build()
    root.position.z=s;time.value=t
  }
}
