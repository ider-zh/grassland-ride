import test from 'node:test'
import assert from 'node:assert/strict'
import {terrain,routeX,isWet,passable} from '../src/route.js'
import {Raycaster,Scene,Vector3,MeshBasicMaterial,PerspectiveCamera,MathUtils} from 'three'
import {createLand} from '../src/land.js'
import {createVista} from '../src/ridge-vista.js'

test('the summit reflection falls in Mirror Lake on the downhill bend, leaving both shoulders dry',()=>{
  // Ray / lake intersections from the 16:9 follow cameras at 6.40–6.49 km.
  const cove=[[40.881,6406.561],[40.89,6425.843],[41.44,6444.652],[43.655,6463.993],[47.113,6493.573]]
  for(const [x,s] of cove){
    assert.ok(terrain(x,s)<-.1&&isWet(terrain(x,s),s),'reflection at '+s)
  }
  for(let s=6380;s<6520;s+=.5)for(const dx of [-4,0,4]){
    const x=routeX(s)+dx
    assert.ok(terrain(x,s)>.2&&passable(x,s),'dry shoulder at '+s)
  }
})

test('the cirque remains in the same place after riding out of the ridge in either direction',()=>{
  const scene=new Scene(),look=createVista(scene)
  const original=[]
  for(const [s,x] of [[6000,0],[6200,-12],[6260,0],[6320,8],[6840,25],[6810,648],[6260,10],[5900,0]]){
    look(s,x);scene.updateMatrixWorld()
    let samples=0
    scene.traverseVisible(mesh=>{
      if(!mesh.isMesh)return
      const p=new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,600)
      mesh.localToWorld(p);p.z-=s
      if(!original[samples])original.push(p)
      assert.ok(p.distanceTo(original[samples])<1e-5,'skyline shifted at '+s)
      assert.ok(mesh.layers.isEnabled(1),'range absent in the lake')
      samples++
    })
    assert.ok(samples>=2)
  }
})

test('the actual snow shelf stays fixed in the main and reflected worlds on approach and departure',()=>{
  const scene=new Scene(),land=createLand(scene)
  for(const [x,north] of [[0,5880],[0,6200],[0,6260],[30,6320],[40,6440],[631,6810],[640,6855],[0,6260]]){
    land(north,3,1,x);scene.updateMatrixWorld()
    const ray=new Raycaster(new Vector3(637,165,north-6810),new Vector3(0,-1,0))
    for(const layer of [0,1]){
      ray.layers.set(layer)
      const peak=ray.intersectObjects(scene.children,true).find(hit=>hit.object.geometry.attributes.track)
      assert.ok(peak&&Math.abs(peak.point.y-128)<.18,'summit height at '+north+' layer '+layer)
    }
  }
})

test('the west lip and the through trail share a broad summit above the notch and a separate spire',()=>{
  for(let x=630;x<=648;x+=.5)for(const s of [6806,6810,6814]){
    assert.ok(Math.abs(terrain(x,s)-128)<.25,'plateau at '+x+','+s)
  }
  assert.ok(terrain(588,6540)>110)
  assert.ok(terrain(600,6714)<94)
  for(const [x,s] of [[630,6810],[588,6540]]){
    assert.ok(terrain(x,s)>terrain(x-100,s)+32,'a distinct face above the lake')
  }
})

import {startAt,travel,rates,angleDelta} from '../src/navigation.js'
test('a rider crosses the fire without a halt and follows the eastern road through all four districts to the original gate',()=>{
  const p=startAt(8399.95,7.4)
  const joins=[[8400,routeX(8400),8400],[9800,1080,8520],[11600,910,7270],[13000,648,6810],[14800,routeX(5320),5320]]
  let total=0,minSpeed=Infinity,maxTurn=0
  const legs=new Set()
  for(let i=0;i<60*60*17&&!p.lap;i++){
    const {x,s,yaw}=p
    const step=travel(p,1/60,2,0,false)
    minSpeed=Math.min(p.speed,minSpeed)
    maxTurn=Math.max(maxTurn,Math.abs(angleDelta(yaw-p.yaw))*60)
    assert.ok(step>.07&&!p.blocked,'unexpected stop at '+s)
    assert.ok(Math.abs(Math.hypot(x-p.x,s-p.s)-step)<.001,'odometer jump')
    total+=step;legs.add(p.leg)
    if(joins.length&&Math.hypot(p.x-joins[0][1],p.s-joins[0][2])<.18)joins.shift()
  }
  assert.deepEqual(joins,[])
  assert.deepEqual([...legs],['pines','glacier','ascent','meadow','valley'])
  assert.ok(p.lap===1&&p.s>=5320&&p.s<5320.2&&p.auto&&maxTurn<.5)
  assert.ok(total>6400&&total<6460&&minSpeed>5)
})

import {arcAt,circuitLength,gate,milepost,projectRoad,sampleRoad,sections} from '../src/circuit.js'
import {openTerrain} from '../src/route.js'
test('the new road is dry, graded and walkable, with an open west shelf and protection near the spire',()=>{
  let y=terrain(routeX(8400),8400),length=0,maxGrade=0
  for(let at=.25;at<circuitLength;at+=.25){
    const q=sampleRoad(at),p=projectRoad(q.x,q.s)
    assert.ok(p&&Math.abs(p.at-at)<.01&&Math.abs(p.offset)<.01)
    const level=terrain(q.x,q.s)
    assert.ok(level>0&&openTerrain(q.x,q.s,1.1),'blocked lane '+at)
    maxGrade=Math.max(maxGrade,Math.abs(level-y)/.25)
    length+=Math.hypot(.25,level-y)
    y=level
  }
  assert.ok(maxGrade<.18,'grade '+maxGrade)
  assert.ok(length>6435&&length<6445)
  for(let x=630;x<=648;x+=.15)assert.ok(openTerrain(x,6810,.6))
  assert.ok(!openTerrain(588,6540))
  assert.ok(!openTerrain(608,6802))
  for(const section of sections){
    const p=startAt(section.from)
    assert.equal(milepost(p),section.from)
    assert.ok(p.leg===section.leg&&p.along===0)
  }
})

test('release near the cliff recovers to the same bend, even when another part of the road is close',()=>{
  for(const marker of [8460,9250,10450,11590,11890,12380,12480,12580,12880,13000,13330,13670,14300]){
    for(const side of [-1,1]){
      const p=startAt(marker,7.4)
      for(let j=0;j<34;j++)travel(p,1/60,2,side,false)
      const before=milepost(p)
      assert.ok(!p.auto&&Math.abs(p.offset)>.6,'manual arc '+marker)
      let returning=false,from
      for(let i=0;i<4800&&!p.auto;i++){
        const {x,s,yaw}=p
        travel(p,1/60,2,0,false)
        assert.ok(Math.hypot(x-p.x,s-p.s)<.13&&Math.abs(angleDelta(yaw-p.yaw))<.04,'jump at '+marker)
        assert.ok(openTerrain(p.x,p.s)&&!p.blocked,'left terrain '+marker)
        if(p.assist==='return'){returning=true;from??=milepost(p)}
      }
      assert.ok(p.auto&&returning&&p.offset===0,'did not recover '+marker+' '+side)
      assert.ok(milepost(p)>before-8&&milepost(p)<from+58,'wrong switchback '+marker+' '+milepost(p))
      const {x,s}=p
      travel(p,1/60,2,0,false)
      assert.ok(Math.hypot(x-p.x,s-p.s)<.13)
    }
  }
})

import {createCamp} from '../src/camp.js'
test('ground material and collision clearance follow the actual road, including fire and merge',()=>{
  const scene=new Scene(),land=createLand(scene)
  createCamp(scene)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const marker of [8424,8530,9420,9800,10400,11720,12480,13000,13750,14610,14730,14780]){
    const {x,s}=sampleRoad(arcAt(marker))
    land(s,0,.7,x);scene.updateMatrixWorld()
    ray.ray.origin.set(x,160,0)
    const hit=ray.intersectObject(scene.getObjectByName('summit-basin'),true)[0]
    const {verge}=hit.object.geometry.attributes
    const {a,b,c}=hit.face
    assert.ok((verge.getX(a)+verge.getX(b)+verge.getX(c))/3<-.3,'missing earth at '+marker)
    assert.ok(Math.abs(hit.point.y-terrain(x,s))<.03)
    for(let i=-28;i<=28;i+=.21)for(const lane of [-.75,0,.75]){
      const q=sampleRoad(arcAt(marker)+i,lane)
      assert.ok(passable(q.x,q.s,.2),'obstacle at '+marker+' '+lane)
    }
  }
})

import {storyHour} from '../src/route.js'
import {conditions} from '../src/climate.js'
test('the story clock and weather wrap past midnight and the snowy gate without running backwards',()=>{
  let mark=8200,h=storyHour(mark,0),climate=conditions(mark)
  assert.ok(h>21&&h<22)
  for(let lap=0;lap<3;lap++)for(mark=lap?gate:8201;mark<=14800;mark++){
    const next=storyHour(mark,lap),delta=(next-h+36)%24-12
    assert.ok(delta>=-1e-8&&delta<.01,'time at '+mark)
    const sky=conditions(mark)
    for(const key in sky)assert.ok(Math.abs(sky[key]-climate[key])<.01,key+' at '+mark)
    if(mark===9100)assert.ok(next>22||next<2)
    if(mark===13000)assert.ok(next>5.65&&next<6.6)
    if(mark===gate)assert.ok(next>7&&next<8)
    h=next;climate=sky
  }
})

test('west overlook sees Mirror Lake, the chimes and camp through a real saddle with a distinct second tooth',()=>{
  for(const [x,s,y] of [[85,6820,0],[74,6080,50],[-33,8396,5]]){
    const d=Math.hypot(x-630,s-6810)
    for(let i=1;i<d-2;i+=.5){
      const u=i/d
      assert.ok(131.4+(y-131.4)*u>terrain(630+(x-630)*u,6810+(s-6810)*u),'blocked at '+i+' toward '+s)
    }
  }
  for(const station of [6000,6250,6440,6840]){
    const x=routeX(station),y=terrain(x,station)+3.1
    const a=Math.atan2(630-x,6810-station),b=Math.atan2(588-x,6540-station)
    function skyline(angle){
      let slope=0
      for(let d=120;d<1450;d+=2){
        const level=terrain(x+d*Math.sin(angle),station+d*Math.cos(angle))
        slope=Math.max(slope,(level-y)/d)
      }
      return slope
    }
    const notch=Math.min(...[.5,.6,.7,.8].map(r=>skyline(a+(b-a)*r)))
    const main=skyline(a),spike=skyline(b)
    assert.ok(Math.min(main,spike)-notch>.013,'notch at '+station)
    assert.ok(Math.min(main,spike)-skyline(b+(b-a)*.85)>.023,'wall beyond second peak at '+station)
  }
})

import {river,bridgeAt} from '../src/meltwater.js'
test('the glacial branch enters two ankle-deep fords and returns to a dry stone bridge',()=>{
  const start=sections[1].start
  let wet=false,visits=0,previous
  for(let at=start+335;at<start+1440;at+=.35){
    const r=river(at),q=sampleRoad(at,r.spur)
    const y=terrain(q.x,q.s)
    assert.ok(openTerrain(q.x,q.s,.12),'dry route or ford '+at)
    if(previous!==undefined)assert.ok(Math.abs(y-previous)<.136,'broken approach '+at)
    const splash=isWet(y,q.s,q.x)
    if(splash&&!wet)visits++
    if(splash)assert.ok(r.y-y<=.26)
    previous=y;wet=splash
  }
  assert.equal(visits,2)
  const deep=start+785,stream=river(deep),q=sampleRoad(deep,stream.lane)
  assert.equal(openTerrain(q.x,q.s),false)
  const deck=sampleRoad(bridgeAt)
  assert.ok(terrain(deck.x,deck.s)-river(bridgeAt).y>2.8)
  for(const dx of [-4.5,4.5]){
    const edge=sampleRoad(bridgeAt,dx)
    assert.ok(!openTerrain(edge.x,edge.s))
  }
})

test('hands off on the far bank follows the channel to a ford without cutting across deep water',()=>{
  const p=startAt(10400,7.4)
  const at=sections[1].start+780,r=river(at),q=sampleRoad(at,r.spur)
  Object.assign(p,{x:q.x,s:q.s,along:780,offset:r.spur,yaw:q.yaw-1.02,auto:false})
  let waded=false,blocked=0
  for(let i=0;i<4800&&!p.auto;i++){
    travel(p,1/60,2,0,false)
    if(p.blocked)blocked++
    if(blocked>3)break
    assert.ok(openTerrain(p.x,p.s))
    if(isWet(terrain(p.x,p.s),p.s,p.x))waded=true
  }
  assert.ok(p.auto&&waded&&!blocked,'failed to reach the second ford')
  assert.ok(p.along>960&&p.along<1045)
})

test('the curved stone deck sits above moving water with dry approaches on both sides',()=>{
  const scene=new Scene(),land=createLand(scene)
  const p=sampleRoad(bridgeAt)
  land(p.s,3,1,p.x);scene.updateMatrixWorld()
  const deck=scene.getObjectByName('moraine-bridge'),brook=scene.getObjectByName('glacial-stream')
  assert.ok(deck&&brook&&deck.visible&&brook.visible)
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(let u=-14.75;u<15;u+=.5)for(const side of [-1.6,.15,1.6]){
    const q=sampleRoad(bridgeAt+u,side)
    down.ray.origin.set(q.x,165,p.s-q.s)
    const hit=down.intersectObject(deck,true)[0]
    assert.ok(hit&&Math.abs(hit.point.y-terrain(q.x,q.s))<.045,'bad bridge clearance at '+u)
  }
  down.ray.origin.set(p.x,165,0)
  const water=down.intersectObject(brook,true).find(hit=>hit.object.userData.meltwater)
  assert.ok(water&&Math.abs(water.point.y-river(bridgeAt).y)<.04)
})

test('the four districts have different vegetation, with a deterministic bounded working set on a return trip',()=>{
  const scene=new Scene(),land=createLand(scene)
  const view=mark=>{
    const {x,s}=startAt(mark)
    land(s,5,1,x)
    const counts={},spots=[]
    scene.traverseVisible(o=>{
      if(!o.isInstancedMesh||!o.userData.highlandCover)return
      counts[o.name]=(counts[o.name]??0)+o.count
      spots.push([o.name,o.instanceMatrix.getX(0),o.instanceMatrix.array[12],o.count])
    })
    return {counts,spots:spots.sort()}
  }
  const pines=view(9020)
  assert.ok(pines.counts['silver-fir']>200&&pines.counts['fell-grass']>1000)
  const creek=view(10300)
  assert.ok(creek.counts['ice-block']>15)
  const peak=view(12990)
  assert.ok(peak.counts['snow-granite']>20&&!(peak.counts['fell-grass']>750))
  const meadow=view(13900)
  assert.ok(meadow.counts['wind-flowers']>380&&meadow.counts['fell-grass']>4000)
  for(const survey of [pines,creek,peak,meadow]){
    assert.ok(survey.spots.length<195)
    assert.ok(Object.values(survey.counts).reduce((n,v)=>n+v,0)<32500)
  }
  assert.deepEqual(view(9020),pines)
})

import {createLife} from '../src/life.js'
test('a flock crosses the meadow in formation, and stays on cue when the take is rewound',()=>{
  const scene=new Scene(),life=createLife(scene)
  const {x,s}=startAt(13620)
  const count=t=>{
    life(t,s,x,7.1,1,7)
    const wings=scene.children.find(m=>m.instanceMatrix?.count===96)
    return {n:wings.count,source:life.sources().bird,pose:Array.from(wings.instanceMatrix.array.slice(0,wings.count*16))}
  }
  const a=count(0),b=count(.35),again=count(0)
  assert.ok(a.n>=14&&a.source&&Math.abs(a.source.x-x)<165)
  assert.notDeepEqual(b.pose,a.pose)
  assert.deepEqual(a,again)
})

test('the glacial channel lies between two mountain shoulders with a clear forward route',()=>{
  for(const u of [430,772,930,1190]){
    const at=sections[1].start+u,road=sampleRoad(at)
    const level=terrain(road.x,road.s)
    for(const sign of [-1,1]){
      let ridge=0
      for(let d=75;d<392;d+=4){
        const p=sampleRoad(at,d*sign)
        ridge=Math.max(ridge,terrain(p.x,p.s)-level)
      }
      assert.ok(ridge>30,'missing valley wall at '+u+' side '+sign)
    }
  }
})

test('summit bells occupy their own shelf and the fire remains visible at a distance',()=>{
  const scene=new Scene(),camp=createCamp(scene)
  camp(6810,3,648)
  const bell=scene.getObjectByName('summit-chimes')
  const beacons=scene.getObjectByName('camp-lights')
  assert.ok(bell&&beacons&&bell.visible&&beacons.visible)
  scene.updateMatrixWorld()
  const post=bell.children[0].getWorldPosition(new Vector3())
  assert.ok(post.y>126&&post.x>624&&post.x<630)
  assert.ok(scene.getObjectByName('chimes').visible,'the lower chimes can still be seen from up here')
  assert.ok(!passable(post.x,6810-post.z))
  for(let x=630;x<=648;x+=.35)assert.ok(passable(x,6810))
  camp(8387,8,routeX(8387))
  assert.ok(!bell.visible&&!beacons.visible)
})

test('night lights drift over the pine floor, vanish in daylight and do not change after a rewind',()=>{
  const scene=new Scene(),land=createLand(scene),p=startAt(9045)
  const view=(time,hour)=>{
    land(p.s,time,.8,p.x,0,.5,hour)
    const fireflies=scene.getObjectByName('fireflies')
    assert.ok(fireflies)
    return fireflies.visible?Array.from(fireflies.instanceMatrix.array.slice(0,16*fireflies.count)):[]
  }
  const a=view(1,23)
  assert.ok(a.length>350)
  assert.notDeepEqual(a,view(3,23))
  assert.equal(view(3,12).length,0)
  assert.deepEqual(a,view(1,23))
})

test('coarse tiles arrive a few at a time before the pass and the tree has a stable split boundary',()=>{
  const scene=new Scene(),land=createLand(scene)
  for(let at=3040;at<=3652;at+=6){
    land(at,2,.65)
    const basin=scene.getObjectByName('summit-basin')
    if(at===3400)assert.ok(basin.children.length>72&&basin.children.length<360&&!basin.visible)
  }
  const basin=scene.getObjectByName('summit-basin')
  assert.ok(basin.visible&&basin.children.length===384)
  land(5900,1,1,1)
  // The first crossing refines the opposite side of x=0. Once those
  // children exist, oscillating on the split must reuse them all.
  land(5900,1,1,-.3)
  const start=new Set(basin.children)
  for(let i=0;i<6;i++){
    land(5900,1,1,i%2?-.3:1)
    assert.equal(basin.children.length,start.size)
    assert.ok(basin.children.every(o=>start.has(o)),'quadtree thrash')
  }
})

test('the returning meadow streams the former valley in slices and a direct cut gets the same complete valley',()=>{
  const scene=new Scene(),land=createLand(scene),start=6042
  const visible=()=>scene.children.filter(o=>o.name==='meadow-tile')
  land(start,0,.85,routeX(start)+400)
  assert.equal(visible().length,0)
  for(let frame=0;frame<450;frame++){
    const before=visible().length
    land(start,frame/60,.85,routeX(start)+389-frame*.15)
    assert.ok(visible().length<=before+1,'single slice in the distance')
  }
  assert.equal(visible().length,10)
  const snapshot=()=>visible().map(g=>[g.position.z,...g.children.map(o=>o.geometry.attributes.position.count)]).sort()
  const grown=snapshot()
  land(1280,0,.85);land(start,0,.85,routeX(start))
  assert.deepEqual(snapshot(),grown)
})

import {poolWindows} from '../src/water.js'
test('Mirror Lake stays in the frustum on both sides of the old activation line and on the summit',()=>{
  const scene=new Scene(),visible=poolWindows(scene,new MeshBasicMaterial())
  const camera=new PerspectiveCamera(52,16/9,.1,8192)
  for(const [x,s] of [[0,6090],[0,6230.9],[0,6231.1],[632,6810],[910,7445],[610,7970]]){
    camera.position.set(x,130,0);camera.lookAt(86,0,s-6820)
    assert.ok(visible(camera,s),'view toward the bay at '+s)
    if(s===6090){
      camera.lookAt(x,130,400)
      assert.ok(!visible(camera,s),'do not render an off-screen reflection')
    }
  }
})

import {seaUniforms} from '../src/cloud-sea.js'
import {Color} from 'three'
test('the upper road sees a cloud bank over the original ridge in world space',()=>{
  const sea=seaUniforms(),frame=new Float32Array(16)
  const air={sunDir:new Vector3(1,1,0),lit:new Color(),shade:new Color(),night:0}
  const place=(x,y,s,m)=>{
    sea.update(s,120,1,air,m,x,y)
    sea.pack(frame,0)
    return frame[0]
  }
  assert.ok(place(630,128,6810,13000)>.55)
  assert.equal(frame[7],6810)
  assert.equal(frame[1],20)
  assert.equal(place(42,3,6480,6480),0)
  assert.equal(place(74,44,6080,6080),1)
  assert.equal(frame[7],0)
})

import {relief} from '../src/relief.js'
import {summit,spire} from '../src/highlands.js'
test('the rendered tips remain within two vertical pixels of their survey points across all five levels at 1080p',t=>{
  const scene=new Scene(),update=relief(scene,new MeshBasicMaterial())
  const camera=new PerspectiveCamera(52,16/9,.1,8192)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  const levels=new Set()
  let worst=0,observations=0
  for(const {x,y,s} of [summit,spire]){
    const distances=[970,630,416,391,384,378,352,325,228,199,191,173,152,121,108,96,92,85,64,55,49,42,29,18]
    for(const distance of [...distances,...distances.toReversed()]){
      const east=x-distance,north=s+distance*.13
      update(east,north)
      scene.updateMatrixWorld()
      const top=new Vector3(x,y,north-s)
      ray.ray.origin.set(x,y+100,north-s)
      const hit=ray.intersectObject(scene,true)[0]
      assert.ok(hit,'missing tip at '+distance)
      const {position,uv}=hit.object.geometry.attributes
      const {a,b,c}=hit.face
      const weights=hit.barycoord.toArray()
      // Match the vertex displacement in both the GLSL and WGSL pipelines,
      // then interpolate the vertices of the actual indexed triangle.
      let altitude=0
      for(const [j,v] of [a,b,c].entries()){
        const radius=Math.hypot(position.getX(v)-east,position.getZ(v)+north)
        levels.add(uv.getY(v))
        altitude+=weights[j]*(position.getY(v)+uv.getX(v)*MathUtils.smoothstep(radius/uv.getY(v),56,64))
      }
      for(const fov of [18,48,68])for(const sign of [1,-1]){
        camera.position.set(east,sign*(terrain(east,north)+3.6),0)
        camera.lookAt(top);camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
        const v=top.clone().setY(altitude).project(camera),target=top.clone().project(camera)
        const pixels=Math.hypot((v.x-target.x)*960,(v.y-target.y)*540)
        assert.ok(pixels<2,JSON.stringify({distance,x,s,altitude,pixels,fov}))
        worst=Math.max(worst,pixels);observations++
      }
    }
  }
  assert.equal(levels.size,5)
  t.diagnostic(observations+' projections, max error '+worst.toFixed(4)+' px at 1920x1080')
})

import {returnRoute} from '../src/trail-router.js'
test('a loose rein beside the fire aims forward into the pines, without riding back to the old endpoint',()=>{
  const scene=new Scene(),land=createLand(scene)
  createCamp(scene)
  land.prepare(8428,18)
  for(const sign of [-1,1]){
    const s=8428,x=routeX(s)+sign*78
    const p={...startAt(8398,7.4),auto:false,x,s,yaw:sign*.85,along:s,offset:x-routeX(s)}
    const route=returnRoute(p)
    assert.ok(route&&route.roadAt>30,'restart in the pines')
    const end=route.points.at(-1)
    assert.ok(end.s>s)
    assert.ok(route.points.every(q=>passable(q.x,q.s)))
  }
})
