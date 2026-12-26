import type {Horse} from './cast.js';
import type {Mood} from './behavior.js';
import type {Art,Tack} from './mount.js';
import type {Terrain,StridePose} from './stride.js';
import * as T from 'three';
import {createMane,neckProfile} from './mane.js';
import {racing} from './gallop.js';

const {smoothstep,lerp}=T.MathUtils;
const V=(...v:number[])=>new T.Vector3(...v);
const tau=2*Math.PI;

// Stations along the nasal bone. Keeping the upper and lower contours
// independent makes room for the jaw and its hollow behind the chin.
//      muzzle to poll,    width,  lower lip / jaw, bridge / forehead
const stations=[
  [-1.203,.000,.723,.723],[-1.192,.057,.667,.762],[-1.163,.097,.627,.791],
  [-1.115,.120,.601,.811],[-1.074,.119,.596,.819],[-1.021,.108,.610,.822],
  [-.964,.105,.619,.839],[-.885,.119,.589,.854],[-.812,.139,.532,.865],
  [-.756,.160,.482,.884],[-.685,.182,.462,.902],[-.606,.194,.457,.917],
  [-.531,.178,.481,.917],[-.464,.137,.549,.890],[-.418,.075,.632,.842],[-.391,0,.73,.73]
];
const curve=new T.CatmullRomCurve3(stations.map(([,x,low,high])=>V(x,low,high)),false,'catmullrom',.42);
function section(z:number){
  let k=1;
  while(k<stations.length-1&&stations[k][0]<z)k++;
  const q=(z-stations[k-1][0])/(stations[k][0]-stations[k-1][0]);
  return curve.getPoint((k-1+q)/(stations.length-1));
}
const bell=(x:number)=>Math.exp(-x*x);
function surface(z:number,angle:number,pad=0){
  const {x:width,y:low,z:high}=section(z),c=Math.cos(angle),s=Math.sin(angle);
  const y=lerp(low,high,.5+.5*c);
  // Narrow the underside. Raise a ridge above the orbit and a sloping cheekbone.
  const orbit=bell((z+.751)/.053);
  const relief=.029*orbit*bell((y-.798)/.036)-.011*orbit*bell((y-.753)/.026)
    +.022*bell((y-.698-(z+.76)*.52)/.033)*bell((z+.78)/.107)
    +.014*bell((z+.618)/.079)*bell((y-.577)/.074)
    -.012*bell((z+.842)/.096)*bell((y-.66)/.041);
  return [s*(width*(1-.29*Math.max(0,-c)**2)+relief+pad),y+c*pad,z];
}
function skull(face:T.Object3D,horse:Horse,material:Art['material'],mesh:Art['mesh']){
  const rows=4*(stations.length-1),n=40,positions=[],indices=[];
  for(let i=0;i<=rows;i++){
    const a=stations[Math.floor(i/4)],b=stations[Math.ceil(i/4)],z=lerp(a[0],b[0],(i%4)/4);
    for(let j=0;j<n;j++){
      positions.push(...surface(z,tau*j/n));
      const k=i*n+j,h=i*n+(j+1)%n;
      if(i)indices.push(k-n,k,h-n,h-n,k,h);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
  const mat=material(horse.coat,{roughness:.62});
  mat.onBeforeCompile=sh=>{
    sh.uniforms.marking={value:horse.pattern};
    sh.vertexShader='varying vec3 facePoint;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n facePoint=position;');
    sh.fragmentShader='uniform float marking; varying vec3 facePoint;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
vec3 p=facePoint;
float muzzle=1.-smoothstep(-1.126,-1.008,p.z+.013*sin(p.y*32.)+.017*sin(p.x*31.));
float orbit=length((p.yz-vec2(.758,-.753))*vec2(18.,14.));
float socket=1.-smoothstep(.41,1.55,orbit);
float ridge=exp(-abs(p.y-.707-.52*(p.z+.76))*38.)*smoothstep(-.969,-.796,p.z);
float fibre=p.z*319.+sin(p.y*121.)*2.+p.x*469.;
float fleck=.5+.5*sin(fibre)*(1.-smoothstep(.45,1.85,fwidth(fibre)));
float star=exp(-pow(abs(p.z+.795)*14.,2.));
float stripe=marking>1.5?.047+.027*star:marking>.5?.009+.022*star:.021+.044*star;
float edge=abs(p.x+.009*sin(26.*p.z)+.004*cos(58.*p.z))-.004*fleck;
float blaze=(1.-smoothstep(stripe-.004,stripe+.004,edge))*smoothstep(.772,.82,p.y)*smoothstep(-1.151,-1.046,p.z);
diffuseColor.rgb*=.98+.038*fleck-.63*socket+.15*ridge;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.043,.049),muzzle*.92);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.76,.60),blaze*.95);`);
  };
  mesh(face,g,mat);
}

// Concave pinna with a dark inset inside the rolled edge.
function ear(face:T.Object3D,side:number,horse:Horse,mesh:Art['mesh'],material:Art['material']){
  const positions=[],colors=[],indices=[],n=20;
  const coat=new T.Color(horse.coat),tip=new T.Color(horse.point),inner=new T.Color('#523638');
  const rows=[[0,.039,.036],[.051,.055,.041],[.104,.050,.033],[.152,.037,.025],[.187,.019,.014],[.218,.001,.001]];
  for(const [i,[y,w,d]] of rows.entries()){
    for(let j=0;j<n;j++){
      const x=Math.sin(tau*j/n),c=Math.cos(tau*j/n);
      const hollow=smoothstep(c,.35,.86)*smoothstep(y,0,.07)*(1-smoothstep(y,.144,.205));
      const tint=coat.clone().lerp(tip,.82*smoothstep(y,.12,.21)).lerp(inner,hollow);
      positions.push(w*x-side*.011*(y/.21)**3,y,d*(-c+hollow)+.019*bell((y-.135)/.07));
      colors.push(tint.r,tint.g,tint.b);
      const k=i*n+j,h=i*n+(j+1)%n;
      if(i)indices.push(k-n,k,h-n,h-n,k,h);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  const flap=mesh(face,g,material('#ffffff',{vertexColors:true,side:T.DoubleSide}));
  flap.frustumCulled=false;flap.position.set(side*.092,.855,-.524);
  return flap;
}

const ring=[.132,.629,-.999];

// When the poll drops, the base rolls over the shoulder. Keep the withers
// broad and fixed while the upper sections move with the mane and skull.
function shoulderBlend(geometry:T.BufferGeometry){
  const p=geometry.attributes.position,depth=p.array.slice(),weight:number[]=[];
  for(let i=0;i<p.count;i++)weight.push(.265*(1-smoothstep(p.getY(i),-.12,.475)));
  let previous=0;
  return (lower:number)=>{
    if(previous===lower)return;
    for(let i=0;i<p.count;i++)p.setZ(i,depth[i*3+2]+weight[i]*lower);
    p.needsUpdate=true;geometry.computeVertexNormals();previous=lower;
  };
}
export function createHorseHead({external,neck,horse,hide,leather,trim,cream,red,material,skin,oval,line,mesh}:Art&Tack&{external:boolean;neck:T.Group;horse:Horse;hide:T.MeshStandardMaterial}){
  neck.scale.fromArray(horse.neckScale);
  const collar=skin(neck,hide,[[-.36,.083,.02,.05],...neckProfile,[.859,-.452,.017,.024]],true);
  collar.frustumCulled=false;
  const bend=shoulderBlend(collar.geometry);
  const mane=createMane(neck,horse);
  const strands=horse.locks.map(c=>material(c));
  for(let i=0;i<14;i++){
    const u=i/14,y=.81-.61*u,z=-.345+.684*u;
    const tuft=oval(neck,strands[i%3],0,y,z,.071+.042*u,.09,.113);
    tuft.rotation.x=.58;
  }
  const poll=new T.Group(),face=new T.Group();
  neck.add(poll);poll.position.set(0,.71,-.48);poll.add(face);face.position.copy(poll.position).negate();
  poll.scale.fromArray(horse.headScale).divide(neck.scale);
  if(!external)skull(face,horse,material,mesh);

  const dark=material('#1c171b'),eye=material('#25170e',{roughness:.17}),lip=material('#45393b');
  const ears:T.Mesh[]=[],nostrils:T.Mesh[]=[],eyes:T.Group[]=[];
  const chin=oval(face,lip,0,.626,-1.107,.073,.031,.076);
  chin.frustumCulled=false;
  for(const side of [-1,1]){
    ears.push(ear(face,side,horse,mesh,material));
    const socket=new T.Group();face.add(socket);
    socket.position.set(side*.151,.757,-.755);
    socket.rotation.set(-.15,side*.36,side*.18);
    oval(socket,eye,side*.004,0,0,.019,.024,.040);
    oval(socket,dark,side*.021,0,-.005,.003,.010,.020);
    oval(socket,cream,side*.024,.008,-.012,.003,.005,.007);
    eyes.push(socket);
    line(face,dark,[[side*.141,.747,-.791],[side*.150,.769,-.776],[side*.16,.780,-.751],
      [side*.171,.772,-.725],[side*.176,.761,-.711]],.005);
    // Raised, tapering rim around a breathing nostril.
    const nostril=oval(face,dark,side*.098,.744,-1.149,.014,.030,.044);
    nostril.rotation.set(-.34,side*.56,side*.37);
    nostril.frustumCulled=false;nostrils.push(nostril);
    line(face,lip,[[side*.078,.736,-1.17],[side*.075,.762,-1.16],[side*.087,.773,-1.143],
      [side*.102,.772,-1.12],[side*.108,.757,-1.103]],.006);
    line(face,dark,[[0,.68,-1.196],[side*.057,.666,-1.183],[side*.093,.651,-1.148],
      [side*.103,.642,-1.096],[side*.095,.635,-1.051],[side*.096,.644,-1.005]],.004);
    // Cheek strap arcs clear of the eye to the bit and closes behind the jaw.
    const cheek=[[.098,.90,-.534],[.165,.801,-.617],[.192,.691,-.659],
      [.165,.672,-.746],[.126,.671,-.875],[ring[0],ring[1]+.021,ring[2]]].map(([x,y,z])=>[x*side,y,z]);
    line(face,leather,cheek,.012);
    line(face,cream,cheek.slice(2).map(([x,y,z])=>[x+.010*side,y+.004,z]),.002);
    line(face,leather,[[side*.191,.693,-.625],[side*.193,.62,-.602],[side*.157,.533,-.561],[side*.103,.482,-.523]],.010);
    const bit=mesh(face,new T.TorusGeometry(.029,.005,7,20),trim);
    bit.rotation.y=Math.PI*.5;bit.position.set(side*ring[0],ring[1],ring[2]);
    line(face,trim,[[side*.09,.636,-1.003],[side*.132,.636,-1.003]],.007);
    oval(face,trim,side*.197,.694,-.653,.012,.026,.026);
    oval(face,red,side*.208,.694,-.653,.007,.015,.015);
    line(face,trim,[[side*.20,.681,-.652],[side*.21,.631,-.643],[side*.207,.592,-.639]],.004);
    oval(face,trim,side*.209,.629,-.645,.012,.014,.012);
    oval(face,red,side*.205,.580,-.637,.012,.035,.014);
  }
  // Sample the same surface as the coat so the brow and nose bands follow the crown.
  for(const [z,end] of [[-.976,1.94],[-.655,1.58]]){
    const arc=(pad:number)=>Array.from({length:21},(_,i)=>surface(z,(i/10-1)*end,pad));
    line(face,leather,arc(.003),.013);
    line(face,trim,arc(.015),.003);
  }
  const fringe=new T.Group();face.add(fringe);fringe.position.set(0,.914,-.516);
  for(let i=-3;i<=3;i++){
    const dz=.032*Math.cos(i*1.7);
    const lock=skin(fringe,strands[(i+4)%4],[[.001,.017,.015,.016],[.025,-.066,.021,.014],[.024,-.132,.022,.013],
      [.005,-.191,.02,.012],[-.013,-.243,.014,.010],[-.034+dz*.52,-.291+dz,.002,.002]]);
    lock.position.x=i*.014;lock.rotation.y=.105+i*.062;
  }
  const nose=V(),body=neck.parent!;
  face.updateMatrix();
  // Drive the neck at the withers and the face at the poll. A terrain sample
  // under the lips corrects the final few centimetres on banks and slopes.
  function animate(t:number,p:StridePose,mood:Mood,distance:number,terrain:Terrain){
    const {glance,nod,blink,idle,lower,breath,chew,steer,pat,drinking}=mood;
    bend(lower);
    const rad=p.phase*tau,run=p.run,walk=1-idle,{flight,cue}=p;
    const burst=lerp(p.extension,.8,flight);
    const stretch=lerp(racing.neck(p.phase)*burst,-.64*p.pitch,flight);
    const pitch=horse.carriage+.51*nod+walk*((.054-.038*p.trot)*Math.sin(2*rad+.7)*(1-run)
      +run*((1-burst)*.061*Math.sin(rad+.88)-.102-.034*p.drive)-.347*burst+stretch-.102*cue);
    neck.position.set(0,1.53-.292*lower+.006*breath*idle-.023*burst,-.55-.292*lower-.059*burst-.024*cue);
    neck.rotation.set(lerp(pitch,-1.54+.035*chew,lower),
      lerp(.126*glance-.083*steer+.027*Math.sin(rad)*(1-p.trot)*walk,.093*Math.sin(1.86*t),lower),
      .018*Math.sin(rad)*(1-p.trot)*walk);
    poll.rotation.set(lerp(-.54-.72*horse.carriage+.097*run+.435*burst-.53*stretch+.072*cue+.58*nod+.03*Math.sin(rad+.31)*walk,
      .12+.075*Math.sin(2*t),lower),lerp(.184*glance,.12*Math.sin(1.86*t),lower),-.09*glance*(1-lower));
    poll.updateMatrix();neck.updateMatrix();
    if(lower>.76){
      nose.set(0,.723,-1.203).applyMatrix4(face.matrix).applyMatrix4(poll.matrix).applyMatrix4(neck.matrix).applyMatrix4(body.matrixWorld);
      const height=drinking?-.013+.017*chew:terrain(nose.x,distance-nose.z)+.04+.032*chew;
      neck.position.y+=T.MathUtils.clamp((height-nose.y)/body.matrixWorld.elements[5],-.22,.27)*smoothstep(lower,.76,1);
      neck.updateMatrix();
    }
    for(let i=0;i<2;i++){
      const side=i*2-1,listen=Math.sin(t*1.33+i*2.2),flick=Math.max(0,listen)**12;
      ears[i].rotation.set(.235+.09*Math.sin(rad+.7*i)*walk-.18*run+.38*flick-.58*lower+.47*burst+.18*cue,
        -side*(.39+.14*listen+1.38*flick+.57*pat)+.42*glance,-side*(.20+.19*flick+.26*lower));
      eyes[i].scale.y=1-.95*blink-.15*lower;
      nostrils[i].scale.y=.025+.004*breath+.009*run+.005*burst;
    }
    chin.position.set(.006*chew,.626-.013*chew,-1.107);
    fringe.rotation.set(.045*Math.sin(rad+.38)*(.45+.55*run)-.12*lower,.036*Math.sin(3.17*t)+.04*glance,0);
  }
  return {face,mane,poll,ring,animate};
}
