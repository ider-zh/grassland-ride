import type {Rider} from './cast.js';
import type {Art} from './mount.js';
export type Flow=(t:number,dt:number,speed:number,turn:number,kick:number,salute:number,pat:number)=>void;
type Dress=Pick<Art,'oval'|'skin'|'line'>&{style:Rider;head:T.Group;rider:T.Group;flow:Flow[];
  hair:T.MeshStandardMaterial;trim:T.MeshStandardMaterial;scarf:T.MeshStandardMaterial;leather:T.MeshStandardMaterial;shirt:T.MeshStandardMaterial};
import * as T from 'three';

// A different embroidered emblem for each travelling house.
export function banner(style:Rider){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const c=canvas.getContext('2d')!;
  c.fillStyle=style.silk;c.fillRect(0,0,512,512);
  function stroke(points:number[][],width:number,color=style.band){
    c.strokeStyle=color;c.lineWidth=width;c.lineJoin='miter';c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.stroke();
  }
  for(let y=0;y<512;y+=5)stroke([[0,y],[512,y]],1,'#fff2');
  for(const mirror of [false,true]){
    c.save();
    if(mirror){c.translate(512,0);c.scale(-1,1);}
    stroke([[13,0],[13,495],[256,495]],19,style.coat);
    stroke([[28,0],[28,480],[256,480]],5);
    stroke([[40,0],[40,461],[256,461]],2);
    stroke([[50,320],[50,450],[180,450],[94,416],[76,368],[76,412],[118,430]],7);
    for(let i=0;i<5;i++)stroke([[57,69+i*50],[68,83+i*50],[57,97+i*50]],5);
    if(style.style==='crest'){
      stroke([[256,340],[189,209],[92,114],[145,252],[210,287]],16);
      stroke([[238,351],[165,294],[125,275],[148,316],[256,392]],9);
      stroke([[256,108],[223,200],[256,254]],11);
    }else if(style.style==='hood'){
      stroke([[256,116],[121,253],[256,392]],13);
      stroke([[256,157],[161,253],[256,350]],4);
      stroke([[256,192],[204,253],[256,274]],16);
    }else{
      for(let j=0;j<3;j++)stroke([[256,149+j*72],[179,237+j*72],[108,209+j*72]],14);
    }
    c.restore();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.83});
}

// Draw a tapered curved lock or a folded strip of trim along a 3D path.
function plume(parent:T.Object3D,material:T.MeshStandardMaterial,path:number[][],r:number){
  const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
  const geo=new T.TubeGeometry(curve,12,1,8),attr=geo.attributes.position;
  const v=new T.Vector3();
  for(let i=0;i<attr.count;i++){
    const f=Math.floor(i/9)/12,axis=curve.getPointAt(f);
    v.fromBufferAttribute(attr,i).sub(axis).multiplyScalar(r*(.56+.6*Math.sin(f*Math.PI))*(1-.995*f*f)).add(axis);
    attr.setXYZ(i,v.x,v.y,v.z);
  }
  geo.computeVertexNormals();parent.add(new T.Mesh(geo,material));
}

// The plate edge, binding and rivets all follow the same curved shell.
function shoulder({style,rider,line,trim,oval,leather,scarf,flow}:Dress,metal:T.MeshStandardMaterial,side:number){
  const hinge=new T.Group(),shell=new T.Group();
  hinge.position.set(side*.15,2.462,-.042);shell.position.copy(hinge.position).negate();
  rider.add(hinge);hinge.add(shell);
  flow.push((t,dt,speed,turn,kick,salute,pat)=>{
    const lift=side<0?T.MathUtils.smoothstep(salute,.25,.97):0;
    const bend=side<0?.21*pat:0;
    hinge.rotation.set(-bend,side*bend,-.90*lift+side*(.022*kick+.015*Math.sin(t*3)));
    hinge.position.y=2.462+.026*lift;
  });
  const count=style.style==='hat'?1:style.style==='hood'?2:3;
  for(let j=0;j<count;j++){
    const outer=count-1-j;
    function plate(u:number,v:number):[number,number,number]{
      const a=(u-.5)*3.8,c=Math.cos(a),r=v*(.136+.018*outer);
      return [side*(.169+r*c),2.531-.046*outer-.074*v*v-.021*c*v+.014*Math.sin(a),
        -.027+(.157+.01*outer)*v*Math.sin(a)];
    }
    const pos=[],idx=[],edge=[];
    for(let j=0;j<=6;j++)for(let k=0;k<=24;k++){
      const n=pos.length/3,p=plate(k/24,j/6);
      pos.push(...p);if(j===6)edge.push(p);
      if(k&&j)idx.push(n-26,n-1,n,n-26,n,n-25);
    }
    const geo=new T.BufferGeometry();geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.computeVertexNormals();
    shell.add(new T.Mesh(geo,metal));
    line(shell,trim,edge,outer===0?.0065:.0028);
    line(shell,leather,edge.map(([x,y,z])=>[x,y-.009,z]),.005);
    if(j===count-1){
      for(const u of [.11,.25,.5,.75,.89])oval(shell,trim,...plate(u,.84),.008,.008,.008);
      line(shell,trim,[plate(.078,.39),plate(.25,.42),plate(.5,.63),plate(.75,.42),plate(.922,.39)],.004);
    }
  }
  const x=side*.145;
  oval(rider,leather,x,2.442,-.156,.039,.042,.016);
  oval(rider,trim,x,2.442,-.169,.032,.035,.011);
  oval(rider,scarf,x,2.442,-.178,.024,.026,.009);
  oval(rider,trim,x,2.442,-.187,.008,.016,.004);
}

// The under-layer is swept around the skull, with a longer nape than fringe.
function hairline({head,hair,trim,line,style,oval}:Dress){
  const p=[],idx=[];
  for(let j=0;j<=12;j++)for(let i=0;i<=36;i++){
    const a=i*Math.PI/18,b=(1-Math.cos(a))*.5;
    const theta=(1.16+1.32*b)*j/12,k=p.length/3;
    p.push(.139*Math.sin(a)*Math.sin(theta),2.695+.148*Math.cos(theta),
      -.044-.153*Math.cos(a)*Math.sin(theta)+.034*b);
    if(j&&i)idx.push(k-38,k-37,k,k-38,k,k-1);
  }
  const geo=new T.BufferGeometry();geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.computeVertexNormals();
  head.add(new T.Mesh(geo,hair));
  for(const s of [-1,1]){
    plume(head,hair,[[s*.085,2.77,-.119],[s*.117,2.70,-.106],[s*.113,2.625,-.096],[s*.131,2.579,-.065]],.022);
    plume(head,hair,[[s*.09,2.77,-.109],[s*.132,2.687,-.071],[s*.131,2.604,-.059]],.018);
    if(style.style==='hat'){
      const braid=[];
      for(let j=0;j<=12;j++){
        const x=s*(.109+.011*Math.sin(j*2.1)),z=.038+.009*j;
        if(j%3===0)braid.push([x,2.69-.021*j,z]);
        oval(head,hair,x,2.69-.021*j,z,.027,.035,.03);
      }
      line(head,trim,braid,.004);
      oval(head,trim,s*.117,2.46,.144,.03,.014,.032);
    }
  }
}

function crest({head,hair,scarf,trim,flow,oval,line}:Dress){
  const shade=new T.MeshStandardMaterial({color:'#b88447'});
  // Broad locks rise above one temple, then taper across the brow.
  for(let j=-4;j<=4;j++){
    const x=j*.027;
    plume(head,j===-2||j===3?shade:hair,[[x*.8,2.743,-.128+.003*j*j],
      [x*.96,2.831-.003*j*j,-.081],[x*.72,2.854,.047],[x*.4,2.84,.132]],.041);
  }
  for(const [x,y,w] of [[-.123,2.655,.035],[-.081,2.701,.03],[-.042,2.687,.033],
    [.004,2.728,.028],[.09,2.713,.029],[.126,2.672,.023]]){
    const s=x>.03?1:-1;
    plume(head,hair,[[.026,2.807,-.052],[.025+x*.6,2.81,-.134],
      [x-s*.024,2.761,-.202+.04*(x/.12)**2],[x,y,-.202+.049*(x/.12)**2]],w);
  }
  oval(head,scarf,0,2.857,.112,.071,.06,.06);
  for(const x of [-1,1]){
    line(head,trim,[[x*.046,2.824,.076],[x*.069,2.849,.111],[x*.053,2.891,.128],[0,2.916,.116]],.006);
  }
  const pony=new T.Group();head.add(pony);pony.position.set(0,2.861,.136);
  for(let i=-4;i<=4;i++){
    const x=i*.023;
    plume(pony,i===-3||i===2?shade:hair,[[0,0,0],[x*.67,.101,.116],[x,.074+.031*Math.sin(i),.236],
      [x*.89,-.052,.339+.038*Math.sin(i)],[x*.62,-.315+.027*i,.446+.061*Math.sin(i)]],.047-.004*Math.abs(i));
  }
  // Bends accumulate towards the tip without separating the hair at the tie.
  const locks=pony.children.filter((o):o is T.Mesh=>o instanceof T.Mesh).map(o=>[o.geometry,o.geometry.attributes.position.array.slice()] as const);
  let pitch=.16,yaw=0,lag=0;
  flow.push((t,dt,speed,turn,kick)=>{
    const fade=dt?1-Math.exp(-dt*8):1;
    lag+=(dt?1-Math.exp(-dt*5):1)*(turn-lag);
    pitch+=fade*(.16-.049*speed+.114*kick+.047*Math.sin(t*4.3)-pitch);
    yaw+=fade*(.13*Math.sin(t*2.7)-.32*lag-yaw);
    pony.rotation.set(pitch,yaw,0);
    for(const [geo,base] of locks){
      const p=geo.attributes.position;
      for(let j=0;j<p.count;j++){
        const k=j*3,q=Math.floor(j/9)/12;
        p.setXYZ(j,base[k]+q*q*(.051*Math.sin(t*5-q*4)+.079*(lag-turn)),base[k+1]+q*q*(.067*Math.sin(t*6-q*5)+.031*kick),base[k+2]);
      }
      p.needsUpdate=true;geo.computeVertexNormals();
    }
  });
}

function hood({head,line,trim,oval,scarf,shirt,style,skin}:Dress){
  const shadow=new T.MeshStandardMaterial({color:style.coat,side:T.DoubleSide});
  const shade=new T.MeshStandardMaterial({color:style.silk,side:T.DoubleSide});
  skin(head,shade,[[2.534,-.082,.093,.113],[2.582,-.09,.113,.119],
    [2.63,-.087,.123,.137],[2.647,-.081,.121,.132]],true);
  for(const s of [-1,1]){
    line(head,trim,[[s*.115,2.625,-.14],[s*.087,2.628,-.186],[s*.052,2.627,-.212],[0,2.614,-.225]],.003);
    line(head,scarf,[[s*.097,2.602,-.169],[s*.061,2.60,-.206],[0,2.579,-.216]],.005);
  }
  const pos=[],idx=[],edge=[];
  const rows=[[2.461,.218,.203,.005,1.02],[2.571,.189,.204,-.014,.81],[2.696,.169,.212,-.024,.71],
    [2.776,.161,.228,-.024,.51],[2.821,.153,.227,-.021,.015],[2.878,.119,.163,.027,0],
    [2.903,.082,.108,.057,0],[2.926,.012,.014,.098,0]];
  for(const [y,w,d,z,a] of rows){
    for(let i=0;i<=40;i++){
      const angle=a+(Math.PI-a)*i/20,k=pos.length/3;
      const p=[w*Math.sin(angle),y,z-d*Math.cos(angle)];
      pos.push(...p);if(!i)edge.push(p);
      if(k>=41&&i)idx.push(k-42,k-41,k,k-42,k,k-1);
    }
  }
  const geo=new T.BufferGeometry();geo.setIndex(idx);geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.computeVertexNormals();
  head.add(new T.Mesh(geo,shadow));
  for(const s of [-1,1]){
    const rim=edge.slice(0,5).map(([x,y,z])=>[s*x,y,z]);
    line(head,shade,rim,.017);line(head,trim,rim.map(([x,y,z])=>[x,y,z-.014]),.006);
    line(head,trim,[[0,2.922,.107],[s*.08,2.86,.155],[s*.109,2.765,.146],[s*.093,2.64,.161],[0,2.57,.198]],.005);
    line(head,shirt,[[s*.16,2.731,-.103],[s*.161,2.675,.083],[s*.085,2.621,.168],[0,2.61,.193]],.014);
  }
  oval(head,trim,0,2.64,.192,.033,.054,.012);
  oval(head,scarf,0,2.64,.203,.02,.035,.012);
  line(head,trim,[[-.029,2.83,-.253],[-.017,2.803,-.262],[0,2.794,-.268],[.017,2.803,-.262],[.029,2.83,-.253]],.007);
  oval(head,scarf,0,2.823,-.265,.013,.021,.009);
}

export function dress(parts:Dress){
  const {style,head,rider,scarf,line,oval,skin,trim,shirt}=parts;
  const metal=new T.MeshStandardMaterial({color:{crest:'#3a334d',hood:'#234761',hat:'#72412c'}[style.style],
    side:T.DoubleSide,metalness:.39,roughness:.39});
  for(const side of [-1,1])shoulder(parts,metal,side);
  hairline(parts);
  if(style.style==='hood')hood(parts);
  else if(style.style==='crest')crest(parts);
  else{
    for(let j=0;j<3;j++){
      plume(head,j===1?trim:shirt,[[.081,2.798,.064],[.146,2.87,.113],[.167+.028*j,2.95,.23],[.18,3.04-.032*j,.36+.042*j]],.027);
    }
  }
  // Layer the windward folds over the coat, leaving clearance for the jaw.
  skin(rider,scarf,[[2.437,-.044,.134,.136],[2.467,-.047,.171,.151],[2.501,-.046,.17,.152],
    [2.533,-.049,.135,.136],[2.544,-.05,.087,.084]],true);
  for(const s of [-1,1]){
    line(rider,scarf,[[s*.128,2.516,-.128],[s*.056,2.489,-.193],[-s*.053,2.462,-.193],[-s*.141,2.45,-.125]],.017);
  }
  oval(rider,trim,-.094,2.472,-.184,.024,.024,.011);
  oval(rider,metal,-.094,2.472,-.193,.013,.018,.006);
}
