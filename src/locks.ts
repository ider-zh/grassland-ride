import type {Guide} from './strands.js';
import * as T from 'three';

// A broad lenticular core, overlapping side locks and a few fine flyaways.
// All layers follow the same transported frames; the tips cannot flap
// independently of the simulated guide.
export function createLocks(parent:T.Object3D,guides:Guide[],palette:string[],mane=false){
  const n=guides[0].nodes.length*2-1,sides=8,indices=[],colors=[],fibres:{g:typeof paths[number];k:number;phase:number;side:number}[]=[];
  // Subdivide the physical polyline as a quadratic B-spline. Preserve
  // the endpoints and round the transition between bone and free hair.
  const paths=guides.map(g=>({
    ...g,centres:Array.from({length:n},()=>new T.Vector3()),
    frameX:Array.from({length:n},()=>new T.Vector3()),
    frameZ:Array.from({length:n},()=>new T.Vector3())
  }));
  const cs:number[]=[],sn:number[]=[];
  for(let i=0;i<sides;i++){
    cs.push(Math.cos(i*Math.PI/4));sn.push(Math.sin(i*Math.PI/4));
  }
  for(const [i,g] of paths.entries()){
    const count=mane?(i%3===0?3:2):i<4?5:4;
    for(let k=0;k<count;k++){
      const start=fibres.length*n*sides;
      const tint=new T.Color(palette[(i*3+k*2+1)%palette.length]);
      tint.lerp(new T.Color(palette[k===0?1:2]),.48);
      fibres.push({g,k,phase:i*2.399+k*1.237,side:k%2?1:-1});
      for(let j=0;j<n;j++)for(let m=0;m<sides;m++){
        const q=j/(n-1),light=(.72+.30*q+.19*Math.sin(3.14*q))*(1+.15*cs[m]+.09*sn[m]);
        colors.push(tint.r*light,tint.g*light,tint.b*light);
        if(j<n-1){
          const a=start+j*sides+m,b=start+j*sides+(m+1)%sides;
          indices.push(a,b,a+sides,b,b+sides,a+sides);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  const attribute=(key:string)=>{
    const attr=new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(key,attr);return attr;
  };
  const pos=attribute('position'),normal=attribute('normal'),axis=attribute('strand');
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,side:T.DoubleSide});
  // Broad reflection across the fibre axis follows the bend of the lock.
  material.onBeforeCompile=sh=>{
    sh.vertexShader='attribute vec3 strand; varying vec3 vStrand;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvStrand=normalMatrix*strand;');
    sh.fragmentShader='varying vec3 vStrand;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0
        vec3 halfLight=normalize(normalize(vViewPosition)+directionalLights[0].direction);
        float band=dot(normalize(vStrand),halfLight)+.085;
        float sheen=exp(-band*band*26.)*pow(max(0.,dot(normal,halfLight)),2.);
        outgoingLight+=directionalLights[0].color*sheen*(.018+.037*diffuseColor.rgb);
      #endif
      #include <opaque_fragment>`);
  };
  const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;parent.add(mesh);
  const tangent=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),c=new T.Vector3();
  const width=[1,.38,.29,.115,.074];
  return ()=>{
    for(const {nodes,centres} of paths){
      centres[0].copy(nodes[0]);centres[n-1].copy(nodes.at(-1)!);
      for(let j=1;j<n-1;j++){
        const i=j>>1;
        if(j%2)centres[j].lerpVectors(nodes[i],nodes[i+1],.5);
        else centres[j].copy(nodes[i]).multiplyScalar(.75).addScaledVector(nodes[i-1],.125).addScaledVector(nodes[i+1],.125);
      }
    }
    for(const g of paths)for(let j=0;j<n;j++){
      tangent.subVectors(g.centres[Math.min(j+1,n-1)],g.centres[Math.max(0,j-1)]).normalize();
      const x=g.frameX[j];
      if(j)x.copy(g.frameX[j-1]);else x.copy(g.axis);
      x.addScaledVector(tangent,-x.dot(tangent)).normalize();
      g.frameZ[j].crossVectors(tangent,x).normalize();
    }
    let index=0;
    for(const {g,k,phase,side} of fibres){
      for(let j=0;j<n;j++){
        const q=j/(n-1),free=q*q,tip=free*free,roll=.21*Math.sin(phase+q*3)+g.twist*q;
        u.copy(g.frameX[j]).multiplyScalar(Math.cos(roll)).addScaledVector(g.frameZ[j],Math.sin(roll));
        v.copy(g.frameZ[j]).multiplyScalar(Math.cos(roll)).addScaledVector(g.frameX[j],-Math.sin(roll));
        tangent.crossVectors(u,v);
        const fan=.74+.46*Math.sin(q*Math.PI),w=g.width*fan*(mane?1:1.11);
        c.copy(g.centres[j]);
        if(k){
          c.addScaledVector(u,w*side*(.62+.2*Math.sin(phase+q*5)+free*(k>=3?1.34:.53)));
          c.addScaledVector(v,w*(.25*Math.cos(phase)+free*.51*Math.sin(phase+q*5)));
          c.addScaledVector(tangent,w*tip*(.88*Math.sin(phase)+.34));
        }
        const radius=w*width[k]*(1-.984*Math.pow(q,mane?2.35:3.4));
        const ratio=mane?.41:.79;
        for(let m=0;m<sides;m++){
          const a=cs[m]*radius,b=sn[m]*radius*ratio;
          const inv=1/Math.sqrt(cs[m]**2*ratio**2+sn[m]**2),nx=cs[m]*ratio*inv,ny=sn[m]*inv;
          pos.setXYZ(index,c.x+u.x*a+v.x*b,c.y+u.y*a+v.y*b,c.z+u.z*a+v.z*b);
          normal.setXYZ(index,nx*u.x+ny*v.x,nx*u.y+ny*v.y,nx*u.z+ny*v.z);
          axis.setXYZ(index++,tangent.x,tangent.y,tangent.z);
        }
      }
    }
    pos.needsUpdate=normal.needsUpdate=axis.needsUpdate=true;
  };
}
