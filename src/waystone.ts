import * as T from 'three'
import {batch,roadside} from './scenery.js'
import {chimeNotes,chimePost,strikeAt,flagGates,gateLane,gateWidth,ribbonLane,type Flags} from './ridgeline.js'
import {branchLane,routeX,terrain,type Obstacle} from './route.js'

const {sin,cos,PI}=Math
const wood='#572d28',ochre='#bc6747',jade='#176768',brass='#efa94c',linen='#ffe5ae'
const cylinder=(r:number,h:number,bottom=r)=>new T.CylinderGeometry(r,bottom,h,14)
const ring=(r:number,thick:number)=>new T.TorusGeometry(r,thick,6,32)

// A paired silk tie. Build each new segment from the outgoing tangent of the
// previous one so the two hems travel through a gust without stretching.
export function silk(root:T.Group,thread='#d54424'){
  const steps=23,points=[],faces=[],colors=[]
  for(let k=0;k<2;k++)for(let j=0;j<=steps;j++){
    const c=new T.Color(j===1||j===18||j===20?linen:k?jade:thread)
    colors.push(c.r,c.g,c.b,c.r,c.g,c.b)
    const v=points.length/3
    points.push(0,0,0,0,0,0)
    if(j<steps)faces.push(v,v+1,v+2,v+1,v+3,v+2)
  }
  const geom=new T.BufferGeometry()
  const p=new T.Float32BufferAttribute(points,3).setUsage(T.DynamicDrawUsage)
  geom.setAttribute('position',p)
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geom.setIndex(faces)
  const ribbon=new T.Mesh(geom,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}))
  ribbon.frustumCulled=false
  root.add(ribbon)
  return (t:number)=>{
    const gust=.52+.29*sin(1.39*t)+.19*cos(2.31*t)
    for(let k=0;k<2;k++){
      let x=0,y=4.55-.2*k,z=-.1
      const step=(k?2.92:3.93)/steps
      for(let j=0;j<=steps;j++){
        const u=j/steps,phase=t*5.3-11*u+k*.74
        const half=(k?.081:.124)*(1-.45*u),roll=.36*sin(phase)+.94*u*sin(.54*phase)
        const v=(k*(steps+1)+j)*2
        p.setXYZ(v,x,y-half*cos(roll),z-half*sin(roll))
        p.setXYZ(v+1,x,y+half*cos(roll),z+half*sin(roll))
        const pitch=-.43+.44*gust+(.18+u*.32)*sin(phase)+.19*sin(2.42*t-5*u)
        const yaw=-.78+.2*gust+.2*sin(.8*phase)
        x+=step*cos(pitch)*cos(yaw);y+=step*sin(pitch);z+=step*cos(pitch)*sin(yaw)
      }
    }
    p.needsUpdate=true;geom.computeVertexNormals()
  }
}

export function buildChimes(parent:T.Group,stop:(x:number,z:number,r:number)=>void,yaw:number=chimePost.yaw){
  const root=new T.Group()
  root.position.set(chimePost.x,-.1,chimePost.z)
  root.rotation.y=yaw
  parent.add(root)
  stop(chimePost.x,chimePost.z,1.32)
  const {add,build}=batch(root)
  // A shallow stack of split slate, a forked rail and a hammered sun wheel.
  const slate=['#535464','#74665e','#4c5057','#867365','#b59475']
  for(let j=0;j<8;j++){
    const r=1.47-j*.13
    add(new T.DodecahedronGeometry(1).scale(r,.38-j*.024,.87*r),
      .1*sin(j*3.5),.04+j*.392-.014*j*j,.1*cos(j*5),slate[j%slate.length],j*2.1,.048*sin(j),.054*cos(j))
  }
  add(cylinder(.105,3.53,.18),0,3.1,0,wood)
  for(const y of [2.46,2.9,3.88,4.38,4.66]){
    add(cylinder(.174,.124),0,y,0,y>4?ochre:jade)
    for(const h of [-.074,.074])add(cylinder(.178,.03),0,y+h,0,brass)
  }
  for(const side of [-1,1]){
    add(new T.BoxGeometry(1.9,.15,.186),side*.89,4.09,0,wood,0,0,.138*side)
    add(new T.BoxGeometry(1.24,.08,.082),.45*side,3.67,0,ochre,0,0,side*.735)
    add(new T.OctahedronGeometry(.188),side*1.83,4.23,0,brass)
    add(ring(.16,.024),side*1.825,4.43,0,brass)
    for(let i=0;i<4;i++)add(new T.BoxGeometry(.038,.165,.196),side*(1.65-.094*i),4.197-.013*i,0,i===2?jade:brass,0,0,.14*side)
  }
  add(ring(.47,.041),0,5.035,0,brass)
  add(ring(.35,.016),0,5.035,0,linen)
  add(new T.OctahedronGeometry(.246).scale(.64,1.47,.65),0,5.035,0,brass)
  for(let j=0;j<8;j++){
    const a=j*PI/4
    add(new T.OctahedronGeometry(.078).scale(.65,1.67,.56),.53*sin(a),5.035+.53*cos(a),0,ochre,0,0,-a)
  }
  build()
  const bells=chimeNotes.map(({x,length})=>{
    const bell=new T.Group()
    bell.position.set(x,3.968+.14*Math.abs(x),0)
    root.add(bell)
    const {add,build}=batch(bell)
    add(cylinder(.016,length),0,-.5*length,0,wood)
    add(new T.OctahedronGeometry(.067),0,-.64*length,0,jade)
    add(cylinder(.081,.17,.146),0,-length,0,'#bf7833')
    add(cylinder(.152,.039),0,-length-.074,0,brass)
    add(cylinder(.012,.25),0,-length-.15,0,wood)
    add(new T.OctahedronGeometry(.096).scale(.67,1.62,.45),0,-length-.333,0,x>0?jade:ochre)
    build()
    return bell
  })
  const stream=silk(root)
  return (t:number)=>{
    stream(t)
    bells.forEach((bell,i)=>{
      const n=chimeNotes[i],age=t-strikeAt(t,n)
      const tremor=.27*sin(age*8.1/n.length)*Math.exp(-age*2.1)
      bell.rotation.z=.14+.08*sin(t*2.47-i*.97)+tremor
      bell.rotation.x=.096*cos(t*3.05+i*.71)+tremor*.5
    })
  }
}

// Freestanding standards sit on the outer shoulder. Suspended fabric
// marks the inner boundary without putting a post on the automatic trail.
function raceStandards(scene:T.Scene,obstacles:Obstacle[]){
  const gates=flagGates.map(({s,side},i)=>{
    const x=routeX(s)+gateLane*side,post=gateWidth*side
    const group=roadside()
    group.name='ridge-standard'
    group.position.set(x,terrain(x,s),0);scene.add(group)
    const {add,build}=batch(group)
    const color=side<0?'#c34229':'#11847e'
    obstacles.push({x:x+post,z:s,r:.47,fades:true})
    add(cylinder(.063,5.22,.11),post,2.39,0,wood)
    add(cylinder(.05,gateWidth*2+.55),0,4.62,0,wood,0,0,PI/2)
    add(cylinder(.036,1.05),side*(gateWidth-.37),4.25,0,wood,0,0,side*.785)
    add(new T.OctahedronGeometry(.17).scale(1,1.8,1),post,5.16,0,brass)
    for(const h of [.13,.36,1.29,3.12,4.56,4.85]){
      add(cylinder(.115,.15),post,h,0,color)
      add(cylinder(.117,.038),post,h+.08,0,brass)
    }
    for(let j=0;j<=i;j++)add(cylinder(.107,.091),post,1.7+.157*j,0,linen)
    for(const end of [-1,1])add(new T.SphereGeometry(.102,8,6),end*(gateWidth+.24),4.62,0,brass)
    build()
    const geom=new T.PlaneGeometry(gateWidth*2,1,32,6)
    const {position:p,uv}=geom.attributes,colors=[],tint=new T.Color()
    for(let j=0;j<p.count;j++){
      const u=uv.getX(j),v=uv.getY(j)
      const border=u<.055||u>.945||v<.2
      const motif=Math.abs(u-.5)*3+Math.abs(v-.54)
      tint.set(border?brass:motif<.42&&motif>.18?linen:color)
      colors.push(tint.r,tint.g,tint.b)
    }
    geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const fabric=new T.Mesh(geom,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}))
    fabric.frustumCulled=false;group.add(fabric)
    return (at:number,t:number,flags?:Flags)=>{
      group.visible=Math.abs(at-s)<140
      if(!group.visible)return
      group.position.z=at-s
      const lift=flags&&flags.next>i&&flags.hits===i+1?T.MathUtils.smoothstep(at-s,0,3):0
      for(let j=0;j<p.count;j++){
        const u=uv.getX(j),v=1-uv.getY(j),wave=sin(u*8+v*3-t*5.3+i)
        const fall=v*(.74+.25*Math.abs(sin(3*PI*u)))
        p.setY(j,4.59-fall*(1-.58*lift)+v*.08*wave)
        p.setZ(j,v*(.15*wave-.18-.7*lift))
      }
      p.needsUpdate=true;geom.computeVertexNormals()
    }
  })
  const markers=[6089,6095,6101,6106,6112].map((s,i)=>{
    const x=routeX(s)+branchLane(s)+ribbonLane(s)+(i===2?1.92:1.59)
    const group=roadside();group.position.set(x,terrain(x,s),0);scene.add(group)
    group.name='lookout-ribbons'
    const {add,build}=batch(group),h=i===2?2.24:1.26
    for(let k=0;k<3;k++)add(new T.DodecahedronGeometry(.45-.078*k).scale(1,.48,.86),0,k*.24,0,k===1?'#ab8b74':'#606273',k*1.5)
    add(cylinder(.053,h,.077),0,h*.5,0,wood)
    add(ring(.14,.021),0,h+.12,0,brass)
    add(new T.OctahedronGeometry(.083),0,h+.116,0,linen)
    build()
    const tie=new T.Group(),size=i===2?.5:.31
    tie.position.y=h-.06-4.55*size;tie.scale.setScalar(size);group.add(tie)
    const animate=silk(tie,'#44dacb')
    obstacles.push({x,z:s,r:.58,fades:true})
    return (at:number,t:number)=>{
      group.visible=Math.abs(at-s)<85
      if(group.visible){group.position.z=at-s;animate(t+i*.27)}
    }
  })
  return (s:number,t:number,flags?:Flags)=>{
    for(const gate of gates)gate(s,t,flags)
    for(const marker of markers)marker(s,t)
  }
}

// A ring and two coloured ties repeat along the eastern path. The sign at
// the fork uses the shapes of the two destinations and reads in silhouette.
export function ridgeMarkers(scene:T.Scene,obstacles:Obstacle[]){
  const posts=[[5960,0],[5996,1],[6031,-1],[6128,1],[6172,-1]].map(([s,side])=>{
    const lane=branchLane(s)
    const x=routeX(s)+(side?lane+3.42*side:lane*.5)
    const group=roadside()
    group.name=side?'bell-trail':'ridge-fork'
    group.position.set(x,terrain(x,s),0)
    scene.add(group)
    obstacles.push({x,z:s,r:side?.97:1.14,fades:true})
    const {add,build}=batch(group)
    const h=side?1.28+.13*cos(s):2.93,r=side?.16:.29
    for(let j=0;j<4;j++){
      const d=(.72-.116*j)*(side?.76:1)
      add(new T.DodecahedronGeometry(1).scale(d,.26-.03*j,.8*d),
        .055*cos(j+s),j*.29-.014*j*j-.027,0,j%2?'#7e7266':'#504857',j*2.4,.06,.12*sin(s))
    }
    add(cylinder(.065,h,.1),0,h*.5,0,wood)
    for(const y of [h-.36,h-.27,h-.18,h-.09])add(cylinder(.089,.065),0,y,0,y<h-.22?jade:brass)
    add(ring(r,.025),0,h+r,0,brass)
    add(new T.OctahedronGeometry(.55*r).scale(.7,1.37,.7),0,h+r,0,brass)
    if(!side){
      for(const d of [-1,1]){
        const y=d<0?2.18:1.66
        add(new T.BoxGeometry(1.26,.41,.13),.46*d,y,0,d>0?jade:'#91432e')
        add(new T.ConeGeometry(.37,.46,4).scale(1,.91,.27),d*1.28,y,0,d>0?jade:'#91432e',0,0,-d*PI/2)
        add(new T.BoxGeometry(.042,.41,.15),d*.97,y,0,brass)
        for(const end of [-1,1]){
          add(new T.BoxGeometry(.21,.036,.028),d*1.16,y+end*.06,.083,linen,0,0,-d*end*.61)
        }
      }
      for(const d of [-1,1]){
        add(new T.BoxGeometry(.32,.045,.036),-.58+d*.098,2.18,.084,linen,0,0,-d*.91)
        add(new T.BoxGeometry(.21,.04,.036),-.29+d*.071,2.14,.084,linen,0,0,-d*.81)
      }
      add(cylinder(.068,.19,.145),.45,1.68,.095,brass)
      add(new T.SphereGeometry(.045,7,6),.45,1.55,.1,linen)
    }
    build()
    const tie=new T.Group(),size=side?.26:.53
    tie.scale.setScalar(size)
    tie.position.y=h-.16-size*4.55
    group.add(tie)
    return {s,group,animate:silk(tie)}
  })
  const pennants=raceStandards(scene,obstacles)
  return (s:number,time:number,flags?:Flags)=>{
    pennants(s,time,flags)
    for(const post of posts){
      post.group.visible=Math.abs(s-post.s)<146
      if(!post.group.visible)continue
      post.group.position.z=s-post.s
      post.animate(time+.016*(post.s-5960))
    }
  }
}
