import type {Rider} from './cast.js';
import type {Mood} from './behavior.js';
import type {Art} from './mount.js';
type Profile=typeof features[keyof typeof features];
import * as T from 'three';

const tau=2*Math.PI;
const bell=(x:number,w:number)=>Math.exp(-(x*x)/(w*w));
const features={
  crest:{jaw:.84,brow:.009,eyes:'#d37722',paint:'#ad2f22',phase:.26},
  hood:{jaw:1.05,brow:.006,eyes:'#25c6ac',paint:'#e8ba71',phase:1.5},
  hat:{jaw:.95,brow:.002,eyes:'#73a473',paint:'#c04f2e',phase:2.1}
};

// Each section gives the half-width, front and back of the skull. Angular
// coordinates let the painted details and moving lids share the sculpt.
function sculpt(jaw:number){
  const sections=[
    [2.524,.008*jaw,-.137,-.12],[2.537,.044*jaw,-.162,-.035],
    [2.56,.076*jaw,-.169,.002],[2.589,.098*jaw,-.177,.041],
    [2.632,.117,-.178,.067],[2.668,.126,-.177,.08],
    [2.706,.127,-.18,.084],[2.751,.124,-.167,.072],
    [2.795,.098,-.127,.061],[2.819,.046,-.084,.033],[2.83,.002,-.036,-.031]
  ];
  return (angle:number,y:number)=>{
    let k=1;
    while(k<sections.length-1&&sections[k][0]<y)k++;
    const a=sections[k-1],b=sections[k],f=(y-a[0])/(b[0]-a[0]);
    const w=T.MathUtils.lerp(a[1],b[1],f),front=T.MathUtils.lerp(a[2],b[2],f),back=T.MathUtils.lerp(a[3],b[3],f);
    const x=w*Math.sin(angle),c=Math.cos(angle);
    let z=front+.5*(back-front)*(1-c);
    if(c>0){
      const u=Math.abs(x);
      z+=c*(.005*bell(u-.055,.033)*bell(y-2.671,.019)
        -.009*bell(u-.071,.039)*bell(y-2.635,.027)
        -.010*bell(u,.038)*bell(y-2.588,.018)
        -.018*bell(x,.013)*bell(y-2.651,.039)
        -.022*bell(x,.016)*bell(y-2.629,.012)
        -.009*bell(u-.017,.01)*bell(y-2.622,.009));
    }
    return [x,y,z];
  };
}

function paint(size:number,draw:(context:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas');
  canvas.width=size;canvas.height=size/2;
  draw(canvas.getContext('2d')!);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,roughness:.76});
}
function facePaint(style:Rider,profile:Profile){
  return paint(1024,c=>{
    c.fillStyle=style.skin;c.fillRect(0,0,1024,512);
    // Work in radians along the temple and millimetres above the jaw.
    c.translate(512,512);c.scale(1024/tau,-512/320);
    const path=(color:string,...points:number[][])=>{
      c.fillStyle=color;c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fill();
    };
    function blush(x:number,y:number,w:number,h:number,color:string){
      c.save();c.translate(x,y);c.scale(w,h);
      const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(1,'transparent');
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
    }
    blush(0,146,1.37,155,'#ffe4ac55');
    blush(0,113,.17,39,'#ffdfa382');
    for(let s=0;s<2;s++){
      c.save();if(s)c.scale(-1,1);
      blush(.58,112,.54,29,'#c2372280');
      blush(.46,158,.40,23,'#7223198a');
      // Separate brow and eye planes keep the eyes readable in the hood's shade.
      const height=176+profile.brow*1000;
      path('#311d28',[.135,173],[.255,173],[.59,height],[.86,height-6],[.61,height+3],[.47,height+4],[.16,180]);
      path('#79392c',[.054,98],[.108,102],[.17,102],[.126,98]);
      if(style.style==='crest'){
        path(profile.paint,[.66,122],[1.08,139],[.74,108],[.81,120]);
        path('#ffd989',[.72,133],[.96,142],[.71,128]);
      }else if(style.style==='hood'){
        path(profile.paint,[.74,125],[.82,132],[.88,125],[.82,118]);
      }else{
        for(let j=0;j<7;j++)blush(.36+.064*j,108+Math.sin(2.6*j)*5,.023,2.4,'#6a3425ba');
      }
      const smile=style.style==='hat'?75:71;
      path('#aa4138',[0,75],[.06,77],[.30,smile],[0,68]);
      path('#51232b',[0,71],[.14,72],[.30,smile],[.19,69],[0,68]);
      path('#d46a55',[0,67],[.21,69],[.097,63],[0,62]);
      c.restore();
    }
    blush(0,65,.12,2,'#fff1bdca');
  });
}

// A single curved mesh for both eyes. Carry the iris with the gaze while
// narrowing each lid, so no spheres protrude through the face at profile.
function makeEyes(head:T.Object3D,surface:ReturnType<typeof sculpt>,profile:Profile,iris?:T.Texture){
  const material=iris?new T.MeshStandardMaterial({map:iris,roughness:.76}):paint(256,c=>{
    c.fillStyle='#fff0d1';c.fillRect(0,0,256,128);
    function dot(x:number,y:number,r:number,color:string){c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();}
    dot(128,59,58,'#291d27');dot(128,60,48,profile.eyes);dot(128,47,35,'#241b24');
    dot(106,38,13,'white');dot(151,82,6,'#fff5bb');
    c.fillStyle='#281823';c.fillRect(0,0,256,23);c.fillStyle='#65322a';c.fillRect(0,118,256,10);
  });
  material.name='Rider_Iris';material.side=T.DoubleSide;
  const geo=new T.BufferGeometry(),p=[],uv=[],idx=[],samples:{angle:number;y:number;h:number;u:number;v:number;q:number;side:number}[]=[];
  for(const side of [-1,1])for(let j=0;j<=6;j++)for(let i=0;i<=18;i++){
    const u=i/18,v=j/6,q=Math.pow(Math.sin(u*Math.PI),.72);
    const angle=side*(.159+.597*u),y=2.664+.013*u;
    const h=(.027*v-.011)*q+.004*v;
    const k=p.length/3;
    p.push(...surface(angle,y+h));uv.push(u,v);
    samples.push({angle,y,h,u,v,q,side});
    if(j&&i){
      if(side===1)idx.push(k-20,k-1,k,k-20,k,k-19);
      else idx.push(k-20,k,k-1,k-20,k-19,k);
    }
  }
  geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  const eyes=new T.Mesh(geo,material);eyes.frustumCulled=false;head.add(eyes);
  const pos=geo.attributes.position,tex=geo.attributes.uv;
  let last=-1;
  return (closure:number,gaze:number)=>{
    for(let i=0;i<samples.length;i++){
      const {angle,y,h,u,v,q,side}=samples[i];
      if(closure!==last){
        const [x,py,z]=surface(angle,y+h*(1-.89*closure)-.004*q*closure);
        pos.setXYZ(i,x,py,z-.002-.003*q*Math.sin(v*Math.PI));
      }
      tex.setXY(i,u+.061*(1-2*u)+side*.16*gaze*q,v+(1-v)*closure);
    }
    if(closure!==last){pos.needsUpdate=true;geo.computeVertexNormals();last=closure;}
    tex.needsUpdate=true;
  };
}

export function portrait({style,head,oval,skinTone,line,trim,scarf,external,iris}:Pick<Art,'line'|'oval'>&{external:boolean;iris?:T.Texture;head:T.Group;style:Rider;skinTone:T.MeshStandardMaterial;trim:T.MeshStandardMaterial;scarf:T.MeshStandardMaterial}){
  const profile=features[style.style],surface=sculpt(profile.jaw);
  if(!external){
    const pos=[],uv=[],idx=[],cols=100,rows=66;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows,y=2.524+v*.306,k=pos.length/3;
      // Put the highest angular density around the bridge of the nose.
      const a=(u-.5)*tau,angle=a-.66*Math.sin(a);
      pos.push(...surface(angle,y));uv.push(.5+angle/tau,(y-2.52)/.32);
      if(i&&j)idx.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1);
    }
    const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
    head.add(new T.Mesh(g,facePaint(style,profile)));
  }
  const gaze=makeEyes(head,surface,profile,iris),jewels:T.Group[]=[];
  for(const side of [-1,1]){
    oval(head,skinTone,side*.124,2.642,-.025,.019,.032,.024);
    oval(head,trim,side*.134,2.619,-.037,.009,.009,.009);
    const bead=new T.Group();head.add(bead);jewels.push(bead);
    bead.position.set(side*.134,2.619,-.037);
    line(bead,trim,[[0,0,0],[side*.01,-.029,0],[side*.01,-.047,0]],.0028);
    oval(bead,scarf,side*.01,-.048,0,.009,.018,.009);
  }
  let blink=0,look=0;
  return {inspect:()=>({blink,look}),update(t:number,dt:number,mood:Mood,run:number,impact:number){
    const phase=t+profile.phase,age=phase%3.47;
    blink=Math.max(0,1-Math.abs(age-.12)/.095)**.65;
    const glance=T.MathUtils.clamp(.84*mood.scan-.64*mood.steer+.15*Math.sin(t*2.22)+.3*mood.salute,-1,1);
    look=T.MathUtils.lerp(look,glance,dt?1-Math.exp(-19*dt):1);
    gaze(blink,look);
    for(let i=0;i<jewels.length;i++){
      jewels[i].rotation.x=-.18-.65*run+.18*impact+.13*Math.sin(7*t+i);
      jewels[i].rotation.z=(2*i-1)*(.20+.1*Math.sin(t*5))+.32*mood.steer;
    }
  }};
}
