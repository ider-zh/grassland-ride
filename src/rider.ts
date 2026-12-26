import type {Wardrobe} from './actor-rig.js';
import {createClothContact,type ClothContact} from './cloth-contact.js';
import type {Rider} from './cast.js';
import type {Art,Tack} from './mount.js';
import type {Flow} from './regalia.js';
type Outfit=Art&Tack&{external:boolean;wardrobe?:Wardrobe;style:Rider;body:T.Group;rider:T.Group;headArt:T.Group;lap:T.Group;weave:T.MeshStandardMaterial;dark:T.MeshStandardMaterial};
import * as T from 'three';
import {banner,dress} from './regalia.js';
import {portrait} from './rider-face.js';
import {coatPanel,scarf,dressedLimb,rein,ridingArm} from './tack.js';

const TAU=2*Math.PI,V=(...args:number[])=>new T.Vector3(...args);
function travelHat(head:T.Object3D,straw:T.MeshStandardMaterial,binding:T.MeshStandardMaterial,line:Art['line']){
  const rings=[[.012,.145],[.068,.135],[.131,.087],[.187,.049],[.261,.012],[.293,-.002],[.292,-.011],[.22,.016],[.111,.070]];
  const p=[],uv=[],idx=[],count=64;
  for(let j=0;j<rings.length;j++)for(let i=0;i<=count;i++){
    const [r,h]=rings[j],a=i/count*TAU;
    p.push(r*Math.cos(a),2.792+h+r*r*(.15*Math.sin(3*a)-.18*Math.sin(a)),-.035+r*Math.sin(a)*1.06);
    uv.push(i/count,r/.295);const n=j*(count+1)+i;
    if(i&&j)idx.push(n-1,n-count-2,n,n,n-count-2,n-count-1);
  }
  const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();head.add(new T.Mesh(g,straw));
  for(const side of [-1,1])line(head,binding,[[side*.146,2.814,-.04],[side*.128,2.666,-.060],[side*.069,2.56,-.092],[0,2.55,-.108]],.005);
}
// A chain of damped angular springs makes the response propagate from the attachment to the tip.
function ribbon(contact:ClothContact,parent:T.Object3D,mat:T.MeshStandardMaterial,anchor:T.Vector3,width:number,length:number,drop:number,flutter:number,seed:number,flare=0){
  const rows=10,cols=6,pos=new Float32Array((rows+1)*(cols+1)*3),uv=[],idx=[];
  const angle=new Float32Array(rows+1),velocity=new Float32Array(rows+1);
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    uv.push(i/cols,1-j/rows);const a=j*(cols+1)+i;
    if(j<rows&&i<cols)idx.push(a,a+cols+1,a+1,a+1,a+cols+1,a+cols+2);
  }
  const g=new T.BufferGeometry(),attr=new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',attr);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const o=new T.Mesh(g,mat);parent.add(o);o.frustumCulled=false;o.position.copy(anchor);
  return (t:number,dt:number,speed:number,turn:number,impulse:number)=>{
    const h=Math.min(dt,.033),lead=(.10+.09*Math.sin(t*1.7))*(.5+speed/10)-turn*.15+.11*impulse;
    let x=0;
    for(let j=0;j<=rows;j++){
      const q=j/rows,goal=(j?angle[j-1]:lead)+flutter*(.22*Math.sin(t*3.1+seed-q*2.8)+.13*Math.sin(t*6+seed+q));
      velocity[j]+=((goal-angle[j])*71-velocity[j]*11.2)*h;angle[j]+=velocity[j]*h;x+=Math.sin(angle[j])*length/rows;
      for(let i=0;i<=cols;i++){
        const u=i/cols-.5,fold=Math.cos(u*Math.PI*5+q*1.7+seed)*q*.045+.058*q*Math.sin(t*4.7-q*6+u*2);
        attr.setXYZ(j*(cols+1)+i,x+u*width*(1+flare*q),-drop*q+.16*q*(speed/7.4)+.069*q*q*Math.abs(u)*2+fold+(q*q*.036*Math.sin(t*5.6+u*5.8-q*7.1+seed))+q*q*(.045*Math.sin(t*3+seed-q*4)+speed*.011+.063*impulse)-Math.abs(u)*.09*width,
          length*(.78+.22*Math.min(1,speed/8))*Math.pow(q,1.14)+q*q*(speed*.015+impulse*.054)+fold*.65-Math.abs(u)*.10*width);
        if(j)contact.project(attr,j*(cols+1)+i);
      }
    }
    attr.needsUpdate=true;g.computeVertexNormals();
  };
}

export function outfit({wardrobe,external,style,body,rider,headArt,lap,mesh,material,skin,oval,line,weave,dark,leather,trim,red,cream}:Outfit){
  const limbs=[],flow:Flow[]=[],coat=[],cape=wardrobe?.cape?
    new T.MeshStandardMaterial({map:wardrobe.cape,side:T.DoubleSide,roughness:.83}):banner(style);
  cape.name='Rider_Cape';
  const hair=material(style.hair),skinTone=material(style.skin),shirt=material(style.coat),boots=material('#433631');
  // Rider in a cross-collar coat, sash, bound boots and a pinned topknot.
  skin(rider,shirt,[[1.85,.00,.16,.13],[1.99,.009,.21,.144],[2.15,-.009,.168,.124],[2.40,-.044,.216,.135],[2.49,-.05,.196,.104],[2.52,-.048,.10,.092]],true);
  skin(rider,red,[[2.044,0,.205,.151],[2.075,0,.211,.156],[2.112,-.005,.196,.15],[2.138,-.011,.177,.142]],true);
  skin(rider,leather,[[2.058,0,.214,.161],[2.069,0,.218,.163],[2.094,-.004,.211,.16]],true);
  line(rider,cream,[[-.09,2.51,-.13],[.035,2.41,-.178],[.15,2.29,-.127]],.014);
  oval(rider,skinTone,0,2.535,-.053,.077,.103,.072);
  const expression=portrait({external,iris:wardrobe?.iris,style,head:headArt,oval,skinTone,line,trim,scarf:red});
  const straw=material('#b48a52',{side:T.DoubleSide});
  straw.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 cane;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n cane=uv;');
    sh.fragmentShader='varying vec2 cane;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
float ring=cane.y*40.,weft=cane.x*120.;
float basket=sin(6.283*ring+sin(6.283*weft)*.53)*(1.-smoothstep(.17,.50,fwidth(ring)));
float spoke=cos(6.283*weft)*(1.-smoothstep(.15,.50,fwidth(weft)));
diffuseColor.rgb*=.96+.104*basket+.073*spoke;
diffuseColor.rgb*=1.-.54*smoothstep(.965,.985,cane.y)-.23*(1.-smoothstep(.010,.023,abs(cane.y-.47)));`);
  };
  if(!external&&style.style==='hat')travelHat(headArt,straw,leather,line);
  dress({style,rider,head:headArt,flow,oval,skin,line,hair,trim,scarf:red,leather,shirt});
  // A broad lapel, indigo undercollar and bound cuffs read at riding distance.
  const collar=material(style.silk),braid=material(style.band),bracer=material(style.coat);
  const lapel=[[-.102,2.487,-.119],[-.060,2.443,-.170],[.014,2.37,-.178],[.096,2.288,-.145],[.142,2.207,-.094]];
  line(rider,collar,lapel,.026);line(rider,braid,lapel.map(([x,y,z])=>[x+.015,y,z-.022]),.007);
  line(rider,leather,[[.157,2.466,-.123],[.076,2.362,-.173],[-.009,2.266,-.164],[-.127,2.100,-.098]],.019);
  const bag=new T.Group();rider.add(bag);bag.position.set(-.202,2.116,.072);bag.scale.setScalar(.69);bag.rotation.set(-.13,-.14,-.16);
  skin(bag,leather,[[-.108,0,.093,.038],[-.082,0,.132,.057],[.008,.004,.144,.063],
    [.078,.002,.137,.056],[.100,.002,.123,.038]],true);
  // Closed flap overlaps the pouch body, pointed in the middle with two brass studs.
  const flapPoints=[[-.134,.075,.036],[-.093,.101,.050],[.091,.098,.055],[.135,.068,.041],
    [.116,-.007,.061],[.018,-.059,.071],[-.103,-.018,.065]];
  const fp=[0,.028,.077,...flapPoints.flat()],fi=[];
  for(let i=0;i<flapPoints.length;i++)fi.push(0,i+1,1+(i+1)%flapPoints.length);
  const flapGeo=new T.BufferGeometry();flapGeo.setIndex(fi);flapGeo.setAttribute('position',new T.Float32BufferAttribute(fp,3));flapGeo.computeVertexNormals();
  mesh(bag,flapGeo,material('#875331',{side:T.DoubleSide}));line(bag,braid,[...flapPoints,flapPoints[0]],.0036);
  for(const a of [-1,1])oval(bag,trim,a*.072,-.002,.071,.009,.009,.005);
  line(rider,leather,[[.16,2.456,-.089],[.16,2.502,-.032],[.146,2.469,.048],[.078,2.397,.147],[-.015,2.332,.188],[-.105,2.284,.224]],.020);
  oval(rider,trim,-.124,2.093,-.115,.041,.028,.010);
  bracer.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec2 sleeveUV;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n sleeveUV=uv;');
    sh.fragmentShader='varying vec2 sleeveUV;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
float br=smoothstep(.44,.49,sleeveUV.y);
float cord=br*(1.-smoothstep(.018,.068,abs(fract(sleeveUV.y*5.5+sleeveUV.x)-.5)));
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.057,.038),br);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.45,.29,.13),cord*.79);`);
  };
  const glove=material('#ad6336'),welt=material('#ce9359');
  const reinLeather=material('#ac6d3b',{vertexColors:true,roughness:.66});
  for(const a of [-1,1]){
    const palm=new T.Group(),fingers:T.Mesh[]=[];body.add(palm);
    oval(palm,glove,0,0,-.041,.035,.044,.050);
    for(let j=0;j<4;j++){
      const finger=oval(palm,glove,-a*.015,.024-j*.016,-.069+j*.003,.025,.010,.021);
      fingers.push(finger);
    }
    oval(palm,welt,a*.027,.004,-.041,.011,.035,.032);
    const thumb=oval(palm,glove,-a*.027,.022,-.054,.016,.015,.033);thumb.rotation.y=a*.49;
    const openHand=(open:number)=>{
      for(let i=0;i<4;i++){
        const f=fingers[i];
        f.scale.set(.025-.013*open,.010,.021+(.017-.003*Math.abs(1-i))*open);
        f.position.set(-a*.015*(1-open),(.024-i*.016)*(1+.58*open),-.069+i*.003-open*(.032+.001*i));
        f.rotation.x=(1.5-i)*.10*open;
      }
      thumb.position.y=.022+.019*open;thumb.rotation.x=.63*open;
    };
    const cuff=oval(body,cream,0,0,0,.052,.053,.021);cuff.frustumCulled=false;
    const side=a<0?'L':'R';
    palm.userData.driver=cuff.userData.driver='Rider_'+side+'_Forearm';
    const shoes=new T.Group();body.add(shoes);shoes.userData.driver='Rider_'+side+'_Boot';
    oval(shoes,boots,a*.355,1.24,-.18,.073,.061,.146);
    oval(shoes,dark,a*.355,1.198,-.18,.075,.025,.151);
    line(shoes,leather,[[a*.41,1.239,-.24],[a*.404,1.269,-.213],[a*.397,1.286,-.181]],.01);
    oval(shoes,leather,a*.355,1.212,-.18,.076,.014,.153);
    oval(shoes,dark,a*.355,1.178,-.096,.064,.021,.055);
    // The tread supports the ball of the foot. The outer branch clears the boot.
    line(body,trim,[[a*.282,1.313,-.19],[a*.278,1.182,-.225],[a*.354,1.162,-.225],[a*.435,1.182,-.225],[a*.441,1.316,-.19]],.012);
    line(body,leather,[[a*.264,1.908,-.12],[a*.419,1.727,-.174],[a*.457,1.491,-.172],[a*.441,1.316,-.19]],.018);
    oval(body,trim,a*.441,1.316,-.19,.021,.027,.023);
    const pivot=V(a*.355,1.174,-.225);
    const flex=(angle:number,ankle:T.Vector3)=>{
      shoes.rotation.x=angle;
      shoes.position.copy(pivot).applyQuaternion(shoes.quaternion).negate().add(pivot);
      ankle.set(a*.354,1.265,-.124).applyQuaternion(shoes.quaternion).add(shoes.position);
    };
    limbs.push({a,flex,arm:ridingArm(a,dressedLimb(body,shirt,.084,.089,'sleeve',a),dressedLimb(body,bracer,.064,.068,'bracer',a),cuff,palm,rein(body,reinLeather,a),openHand),
      thigh:dressedLimb(body,dark,.095,.105,'thigh',a),shin:dressedLimb(body,boots,.068,.073,'boot',a)});
  }
  const mantle=new T.Group();
  rider.add(mantle);mantle.position.set(0,2.493,.108);
  const contact=createClothContact();
  const cloth=[ribbon(contact,mantle,cape,V(0,0,0),.42,style.cape,.59,.25,.82,.49)];
  oval(mantle,red,.089,.035,.047,.043,.027,.039);
  const streamScarf=scarf(contact,mantle,material(style.scarf,{side:T.DoubleSide,vertexColors:true}));
  for(const a of [-1,1]){
    oval(rider,shirt,a*.185,2.395,-.025,.095,.11,.112);
    coat.push(coatPanel(contact,lap,weave,a));
  }
  oval(rider,weave,0,2.446,.042,.213,.084,.141);
  line(rider,red,[[-.135,2.069,.098],[0,2.051,.154],[.148,2.075,.100]],.025);
  return {limbs,flow,coat,mantle,cloth,streamScarf,expression,clothContact:contact};
}
