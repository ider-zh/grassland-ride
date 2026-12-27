import * as T from 'three';
import {routeX,terrain,chapters,setObstacles,landmarks,type Obstacle} from './route.js';
import {random} from './land.js';
import {batch,roadside} from './scenery.js';
import {fold} from './shepherd.js';
import {fireLights,highMarkers} from './beacons.js';
import type {Flags} from './ridgeline.js';
import {buildChimes,ridgeMarkers} from './waystone.js';

const tau=2*Math.PI;
const cylinder=(r:number,b:number,h:number)=>new T.CylinderGeometry(r,b,h,36);
const cube=(w:number,h:number,d:number)=>new T.BoxGeometry(w,h,d);
export const campfire={x:routeX(8396)-6,s:8396};
const tales=[
  '牧人侧耳听了听。「今夜少了一串铃声。」',
  '「小羊爱追萤火。上次，牧犬在松林口找到了它。」',
  '「跟着狗慢慢走，给小羊留些路。认得那对灯笼吗？」'
];
export function nearCamp(x:number,s:number){
  return Math.hypot(x-campfire.x,s-campfire.s)<=16;
}

// One opaque draw per site. Only moving sails, fabric and illuminated windows
// need separate buffers. Leave the middle of the trail clear for riding through.
function buildSites(scene:T.Scene,obstacles:Obstacle[]){
  const timber='#623725',bark='#926046',straw='#e6b76c',cream='#fff0cf',red='#b24428',teal='#265e64';
  const colors=[teal,cream,red,'#507445',straw];
  return landmarks.map(site=>{
    const group=roadside(),solid=batch(group),glow=batch(group,true);
    const sign=Math.sign(site.offset),cx=6*sign,z=-3;
    const cloth:T.Mesh<T.PlaneGeometry>[]=[];
    let rotor:T.Group|undefined,ring:((time:number)=>void)|undefined;
    group.name=site.id;group.position.set(site.x,terrain(site.x,site.s),0);scene.add(group);
    function block(x:number,y:number,z:number,w:number,h:number,d:number,color:string,tilt=0){
      solid.add(cube(w,h,d),x,y,z,color,0,0,tilt);
    }
    function stop(x:number,z:number,r:number,fades=true){obstacles.push({x:x+site.x,z:site.s-z,r:r+.58,fades});}
    function post(x:number,z:number,h:number){
      block(x,h*.5-.09,z,.22,h+.42,.22,timber);
      block(x,h,z,.34,.17,.34,straw);
      stop(x,z,.18);
    }
    switch(site.id){
      case 'mill': {
        stop(cx,z,3,false);
        solid.add(cylinder(1.64,2.9,8.5),cx,4,z,cream);
        solid.add(new T.ConeGeometry(2.2,2.8,18),cx,9.6,z,red);
        for(const h of [1,4,7])solid.add(cylinder(3.03-.15*h,3.03-.15*h,.18),cx,h,z,timber);
        block(cx,1.16,z+2.65,1.4,2.36,.4,timber);
        block(cx,7.4,z+1.5,.48,.48,3,teal);
        rotor=new T.Group();rotor.position.set(cx,7.4,z+3);group.add(rotor);
        const blades=batch(rotor);
        for(let j=0;j<4;j++){
          const a=j*tau/4;
          for(const [r,w,h,color] of [[3,.16,6,timber],[3.98,1.03,3.93,straw]] as const)
            blades.add(cube(w,h,.145),-Math.sin(a)*r,Math.cos(a)*r,0,color,0,0,a);
          for(let i=0;i<6;i++){
            const r=2.16+i*.737;
            blades.add(cube(1.12,.057,.21),-Math.sin(a)*r,Math.cos(a)*r,0,timber,0,0,a);
          }
        }
        blades.add(new T.SphereGeometry(.51,12,8),0,0,0,red);
        blades.build();
        break;
      }
      case 'hive':{
        const r=random(981);
        for(let i=0;i<185;i++){
          const x=cx+3.6*r(),d=16*r()-8,h=.33+.42*r();
          block(x,h*.5,d,.022,h,.022,'#668240');
          solid.add(new T.IcosahedronGeometry(.08).scale(1,.65,1),x,h,d,
            ['#fdbb31','#fde6a1','#a285cd','#ffa21f'][i%4]);
        }
        for(let i=0;i<10;i++){
          const x=cx+(i%2)*2*sign,d=-6+Math.floor(i/2)*3;
          stop(x,d,.72);
          for(let j=0;j<4;j++)block(x,.19+j*.36,d,1.27,.34,1.1,j===2?colors[i%5]:straw);
          block(x,1.5,d,1.46,.16,1.31,teal);
          block(x,.43,d+.55,.64,.11,.06,timber);
        }
        break;
      }
      case 'cabin':{
        const r=random(3515);
        for(const [x,d] of [[-7,-4],[-8,3],[4,6],[10,2],[10,-5]]){
          const h=6+3*r();
          stop(x,d,.23);
          solid.add(cylinder(.054,.17,h),x,h/2,d,'#eee3ca');
          for(let j=0;j<8;j++){
            const a=2.4*j,dy=h*(.38+.083*j);
            solid.add(cylinder(.117,.13,.08),x,dy*.73,d,'#483927');
            const leaf=new T.IcosahedronGeometry(1.1+r()*.53,1).scale(1,1.26,1);
            solid.add(leaf,x+Math.sin(a),dy+1,d+Math.cos(a),['#d6b354','#99a544','#db9540'][j%3]);
          }
        }
        for(const side of [-1,1]){
          block(cx+side*1.7,4.61,z,4.12,.22,6.57,teal,-side*.51);
          for(let j=0;j<13;j++){
            const y=.05+j*.28;
            block(cx,y,z+side*2.54,6.38,.27,.39,j%2?bark:timber);
            block(cx+side*2.82,y,z,.39,.27,5.6,bark);
          }
          glow.add(cube(.92,1.06,.1),cx+side*1.77,1.8,z+2.76,'#ffcd74');
          block(cx+side*1.77,1.8,z+2.85,.06,1.09,.08,timber);
          block(cx+side*1.77,1.8,z+2.85,.95,.06,.08,timber);
        }
        for(let i=0;i<8;i++)block(cx,3.61+i*.26,z,6-i*.74,.27,5.21,bark);
        block(cx,1.15,z+2.78,1.35,2.36,.22,red);
        block(cx-1.86,5.16,z-.81,.79,2.75,.8,'#654c4a');
        for(const side of [-1,1])for(const end of [-1,1])stop(cx+side*1.43,z+end*1.24,1.92,false);
        break;
      }
      case 'arch':
        for(const side of [-1,1]){
          stop(side*5,z,2.37);
          for(let j=0;j<5;j++){
            const size=2.64-j*.17;
            solid.add(new T.DodecahedronGeometry(size).scale(1,.78,1.2),
              side*(5.-j*.21),j*1.82,z,j%2?'#b47b54':'#ce986d',j*1.7);
          }
        }
        for(let j=-2;j<=2;j++)solid.add(new T.DodecahedronGeometry(1.75).scale(1.1,.78,1.53),
          j*1.72,9.27-j*j*.22,z,j%2?'#c28a66':'#cf9667',j*.72);
        break;
      case 'tower':
        for(const side of [-1,1]){
          for(const end of [-1,1])post(cx+side*1.9,z+end*1.9,11.4);
          for(let i=0;i<2;i++)for(const end of [-1,1])
            block(cx,2+i*4,z+side*1.9,.16,5.5,.17,timber,.78*end);
          block(cx,9.39,z+side*2.35,4.7,.19,.16,red);
          block(cx+side*2.35,9.39,z,.16,.19,4.7,red);
        }
        block(cx,8.27,z,5,.34,5,bark);
        solid.add(new T.ConeGeometry(4.4,2.1,4),cx,12.31,z,teal,.785);
        break;
      case 'flags':
        for(const side of [-1,1])post(6*side,z,5.85);
        block(0,5.47,z,12,.041,.038,timber);
        for(let i=0;i<15;i++){
          const g=new T.PlaneGeometry(.68,1.22,4,7);
          const flag=new T.Mesh(g,new T.MeshStandardMaterial({color:colors[i%5],side:T.DoubleSide}));
          flag.position.set((i-7)*.782,4.86,z);
          cloth.push(flag);group.add(flag);
        }
        break;
      case 'chimes':
        ring=buildChimes(group,stop);
        break;
      case 'view':
        for(let i=0;i<17;i++)block(cx,.08,(i-8)*.61,6,.17,.59,i%2?bark:timber);
        for(const side of [-1,1]){
          for(let j=0;j<5;j++)post(cx-3+1.5*j,side*5,1.23);
          block(cx,1.18,side*5,6,.14,.14,bark);
        }
        for(let j=-2;j<=2;j++)post(cx-3,j*1.81,1.23);
        block(cx-3,1.18,0,.14,.14,10,bark);
        break;
      case 'lanterns':
        for(let j=-2;j<=2;j++){
          const d=j*4;
          block(0,5,d,8.4,.25,.25,red);
          for(const side of [-1,1]){
            post(3.52*side,d,5.43);
            const x=2.38*side;
            block(x,4.66,d,.048,.57,.048,timber);
            glow.add(new T.SphereGeometry(.49,12,8).scale(.86,1.31,.86),x,4.03,d,'#ff9f36');
            for(const end of [-1,1])solid.add(cylinder(.25,.25,.16),x,4.03+.57*end,d,red);
          }
        }
        break;
    }
    solid.build();glow.build();
    return (s:number,t:number)=>{
      group.visible=Math.abs(site.s-s)<(ring?1470:190);
      if(!group.visible)return;
      group.position.z=s-site.s;
      ring?.(t);
      if(rotor)rotor.rotation.z=.37*t+.1*Math.sin(t*.68);
      for(const flag of cloth){
        const p=flag.geometry.attributes.position;
        for(let i=0;i<p.count;i++){
          const v=Math.floor(i/5)/7;
          p.setZ(i,v*(.27*Math.sin(t*5-p.getX(i)*4+flag.position.x+v*5)-.26));
        }
        p.needsUpdate=true;flag.geometry.computeVertexNormals();
      }
    };
  });
}

export function createCamp(scene:T.Scene){
  const {s:s0,x:baseX}=campfire,baseY=terrain(baseX,s0);
  const camp=roadside(),solid=batch(camp),glow=batch(camp,true),rand=random(709);
  const obstacles:Obstacle[]=[{x:baseX,z:s0,r:1.8,fades:true}];
  const windows=fireLights(scene),alpine=highMarkers(scene,obstacles);
  windows.light(baseX,s0,baseY+2.14);
  const red='#a03325',umber='#653a2a',ivory='#fff0c5',gold='#dd9f48';
  function tent(offset:number,s:number,r:number,angle:number,color:string){
    const x=routeX(s)+offset,y=terrain(x,s),z=s0-s;
    obstacles.push({x,z:s,r:r+.57});
    windows.light(x+Math.sin(angle)*r,s-Math.cos(angle)*r,y+1.73);
    const ring=(top:number,bottom:number,h:number,l:number,tint:string)=>solid.add(cylinder(top,bottom,h),x,y+l,z,tint);
    ring(r,r,.82+2, .6,'#ded0af');ring(r*.29,r*1.05,1.4,2.7,ivory);
    ring(r*1.056,r*1.052,.14,2,color);ring(r*1.01,r*1.01,.10,1.55,red);
    ring(r*1.01,r*1.01,.19,.29,color);ring(r*.34,r*.4,.12,3.28,color);
    ring(.41,.7,.3,3.54,umber);ring(.115,.115,.93,4,'#564532');
    for(let j=0;j<32;j++){
      const a=angle+tau*j/32,sn=Math.sin(a),cs=Math.cos(a);
      solid.add(cube(.20,.20,.05),x+sn*r,y+1.76,z+cs*r,gold,a,0,.785);
      if(!(j%2))solid.add(cube(.045,2.16,.042),x+sn*r,y+1,z+cs*r,umber,a);
      if(!(j%4))solid.add(cube(.056,.046,Math.hypot(1.4,r*.76)),
        x+sn*r*.668,y+2.704,z+cs*r*.668,color,a,Math.atan2(1.4,r*.76));
    }
    function door(lift:number,w:number,h:number,depth:number,dy:number,tint:string,light=false){
      (light?glow:solid).add(cube(w,h,depth),x+Math.sin(angle)*(r+lift),y+dy,z+Math.cos(angle)*(r+lift),tint,angle);
    }
    door(.02,1.52,2.04,.24,.96,red);door(.14,1.26,1.94,.07,.91,umber);
    door(.19,1.01,1.69,.08,.89,'#ffd587',true);door(.26,.066,1.82,.06,.9,red);
    door(.245,1.16,.072,.045,1.39,red);door(.55,1.76,.25,.85,.08,umber);
  }
  tent(-12,8406,3.84,1.15,'#265e69');tent(9,8409,4.6,-.47,red);
  tent(14,8391,3.37,-1.54,'#326975');tent(-13,8424,3.18,.48,red);
  // A three-sided fold between the two yurts. Leave the entire east end
  // open so the shepherd and lamb can actually pass between the lanterns.
  const penX=fold.x-.12,penS=fold.s-.27;
  const rail=(x:number,z:number,along:boolean)=>{
    const y=terrain(x,z);
    for(const h of [.38,.72])solid.add(cube(along?.095:2.08,.12,along?1.72:.095),x,y+h,s0-z,umber);
    for(const i of [-.7,0,.7])obstacles.push({x:x+(along?0:i),z:z+(along?i:0),r:.58,fades:true});
  };
  for(const side of [-1,1]){
    const z=penS+side*1.68;
    for(const dx of [-2,0,2]){
      const x=penX+dx,y=terrain(x,z);
      solid.add(cylinder(.084,.12,1.25),x,y+.5,s0-z,umber);
      solid.add(cylinder(.117,.104,.096),x,y+1.08,s0-z,gold);
      if(dx<2)rail(x+1,z,false);
      else{
        solid.add(cylinder(.032,.055,.68),x,y+1.35,s0-z,umber);
        glow.add(cylinder(.13,.16,.33),x,y+1.58,s0-z,'#ffcf70');
        solid.add(cylinder(.075,.207,.13),x,y+1.8,s0-z,red);
        windows.light(x,z,y+1.61);
      }
    }
    rail(penX-2,penS+.84*side,true);
  }
  for(let i=0;i<15;i++){
    const a=i*tau/15;
    solid.add(new T.DodecahedronGeometry(.22+.13*rand()),baseX+Math.sin(a)*1.12,baseY+.13,Math.cos(a)*1.12,'#786d63',a);
    if(i<6)solid.add(new T.CylinderGeometry(.12,.15,1.6,7),baseX+Math.sin(a*2)*.4,baseY+.35,Math.cos(a*2)*.4,umber,a*2,-.9);
  }
  solid.build();glow.build();scene.add(camp);
  const flame=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial(),80);
  flame.frustumCulled=false;camp.add(flame);
  const point=new T.PointLight(0xff8c39,0,16,1.68);scene.add(point);
  const stamp=new T.Object3D(),fire=new T.Color('#ff6018'),ember=new T.Color('#ffed81'),hue=new T.Color();
  const smoke=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({
    color:0xe1dfd4,transparent:true,opacity:.049,depthWrite:false}),32);
  smoke.frustumCulled=false;camp.add(smoke);
  const markers:{s:number;group:T.Group;flag:T.Mesh<T.PlaneGeometry>}[]=[];
  for(const [i,chapter] of chapters.entries()){
    if(chapter.at>=8400)break;
    const s=chapter.at+12,x=routeX(s)-3.85,y=terrain(x,s);
    const group=new T.Group(),{add,build}=batch(group);
    group.name='chapter-marker';
    group.position.set(x,y,0);scene.add(group);
    obstacles.push({x,z:s,r:.92,fades:true});
    for(let n=0;n<5;n++){
      const stone=new T.DodecahedronGeometry(.72-n*.086).scale(1,.45,.83);
      add(stone,rand()*.16,n*.37-n*n*.021,0,n%2?'#776d65':'#a39a83',rand()*tau);
    }
    add(cylinder(.049,.071,3.36),0,1.51,0,umber);
    add(cube(1.19,.39,.097),0,2.25,0,'#663722');
    for(let n=0;n<=i;n++)add(cube(.068,.136,.103),(n-i*.5)*.118,2.25,0,ivory,0,0,.32);
    add(new T.OctahedronGeometry(.14),0,3.22,0,gold);
    build();
    const flag=new T.Mesh(new T.PlaneGeometry(1.4,.39,12,3),new T.MeshStandardMaterial({side:T.DoubleSide,color:chapter.accent}));
    flag.position.set(.69,2.81,0);group.add(flag);
    markers.push({s,group,flag});
  }
  const sites=buildSites(scene,obstacles);
  const markersOnRidge=ridgeMarkers(scene,obstacles);
  setObstacles('camp',obstacles);
  let stokedAt=-100,verse=-1;
  function update(s:number,t:number,x=routeX(s),flags?:Flags){
    windows.update(s,x,t);alpine(x,s,t);
    for(const site of sites)site(s,t);
    markersOnRidge(s,t,flags);
    for(const b of markers){
      b.group.visible=Math.abs(s-b.s)<125;if(!b.group.visible)continue;
      b.group.position.z=s-b.s;
      const v=b.flag.geometry.attributes.position;
      for(let i=0;i<v.count;i++){
        const u=(i%13)/12;
        v.setZ(i,u*.23*Math.sin(u*8-t*6+i*.02));
        v.setY(i,.19-Math.floor(i/13)*.126+u*(.079*Math.cos(u*4-t*4.2)-.08));
      }
      v.needsUpdate=true;
    }
    camp.position.z=s-s0;
    camp.visible=s>s0-183;
    const boost=t>=stokedAt?1-T.MathUtils.smoothstep(t-stokedAt,2,20):0;
    point.intensity=camp.visible?37+31*boost+4*Math.cos(t*15)+3*Math.sin(t*19):0;
    if(!camp.visible)return;
    point.position.set(baseX,baseY+1.14,s-s0);
    for(let i=0;i<80;i++){
      const a=i*2.4,ash=i>29,age=(t*(ash?.59:1.55)+i*.378)%1;
      const width=ash?.019:.29*(1-age),r=ash?.64:.58*(1-age);
      stamp.position.set(baseX+r*Math.sin(a)+age*age*.39,baseY+.39+age*(ash?3.2+boost*2:1.28+boost*.8),r*Math.cos(a+age));
      stamp.rotation.z=-.24+Math.sin(t*9+i)*.21;
      stamp.scale.set(width,width*(ash?2.7:2.2+boost),width);stamp.updateMatrix();
      flame.setMatrixAt(i,stamp.matrix);flame.setColorAt(i,hue.copy(ember).lerp(fire,age));
      if(i<32){
        const u=(t*.23+i*.179)%1,size=.12+.72*u;
        stamp.position.set(baseX+u*u*3.8+.32*Math.cos(i),baseY+1.4+u*6,.43*Math.sin(i));
        stamp.scale.setScalar(size*Math.sin(Math.PI*u));stamp.updateMatrix();smoke.setMatrixAt(i,stamp.matrix);
      }
    }
    smoke.instanceMatrix.needsUpdate=flame.instanceMatrix.needsUpdate=true;
    if(flame.instanceColor)flame.instanceColor.needsUpdate=true;
  }
  return Object.assign(update,{
    stoke(t:number){stokedAt=t;verse=(verse+1)%tales.length;},
    story(t:number){return verse>=0&&t-stokedAt<10?tales[verse]:undefined;},
    snapshot(){return stokedAt;},
    restore(t=-100){stokedAt=t;verse=-1;}
  });
}
