struct Frame {
  vp:mat4x4f, inverseVP:mat4x4f,
  cascades:array<mat4x4f,3>, reflection:mat4x4f,
  eye:vec4f, sun:vec4f, zenith:vec4f, horizon:vec4f, lit:vec4f, shade:vec4f,
  fog:vec4f, weather:vec4f, origin:vec4f, viewport:vec4f,
  direct:vec4f, skyLight:vec4f, ground:vec4f, flame:vec4f, split:vec4f,
  rings:array<vec4f,10>, prints:array<vec4f,16>, tones:vec4f
}
struct ObjectData {model:mat4x4f, tint:vec4f, params:vec4f, flags:vec4f}
@group(0) @binding(0) var<uniform> frame:Frame;
@group(0) @binding(1) var<storage,read> objects:array<ObjectData>;
@group(0) @binding(2) var<storage,read> palette:array<mat4x4f>;
@group(1) @binding(0) var shadowmap:texture_depth_2d_array;
@group(1) @binding(1) var compareShadow:sampler_comparison;
@group(1) @binding(2) var mirrorMap:texture_2d<f32>;
@group(1) @binding(3) var linearFilter:sampler;
@group(2) @binding(0) var surface:texture_2d<f32>;
@group(2) @binding(1) var surfaceFilter:sampler;
struct Input{
  @location(0) pos:vec3f, @location(1) normal:vec4f, @location(2) color:vec4f,
  @location(3) uv:vec2f, @location(4) feature:vec3f,
  @location(5) bones:vec4u, @location(6) weights:vec4f,
  @builtin(instance_index) id:u32
}
struct Vertex{
  @builtin(position) pos:vec4f, @location(0) world:vec3f,
  @location(1) normal:vec3f,@location(2) color:vec4f,@location(3) uv:vec2f,
  @location(4) feature:vec3f,@location(5) @interpolate(flat) info:vec4f,
  @location(6) @interpolate(flat) flags:vec4f
}
fn project(p:vec4f)->vec4f{return vec4f(p.xy,(p.w+p.z)*.5,p.w);}
fn rig(v:Input)->mat4x4f{
  let object=objects[v.id];
  if(object.params.w<1.){return object.model;}
  let i=v.bones+vec4u(u32(object.params.w)-1u);
  let weights=v.weights/max(.001,dot(v.weights,vec4f(1.)));
  return object.model*(palette[i.x]*weights.x+palette[i.y]*weights.y+
    palette[i.z]*weights.z+palette[i.w]*weights.w);
}
@vertex fn castShadow(v:Input)->@builtin(position) vec4f{
  return project(frame.vp*rig(v)*vec4f(v.pos,1.));
}
fn wind(p:vec2f,t:f32)->f32{
  let walk=2.05*t+1.75*sin(.5*t)+.58*sin(1.12*t);
  let a=p.x*.17+p.y*.092-walk*.67+.82*sin(.081*p.y+t*.25);
  let crest=smoothstep(-.27,.89,sin(a)+.28*sin(1.9*a+.10*p.y));
  return (.08+crest*(.93+.20*sin(p.x*.46-p.y*.28-t*3.4)))*(.84+.55*frame.weather.z);
}
@vertex fn worldVertex(v:Input)->Vertex{
  var out:Vertex;
  let obj=objects[v.id];
  let m=rig(v);
  var p=(m*vec4f(v.pos,1.)).xyz;
  if(obj.params.x==6.){
    p.y+=v.uv.x*smoothstep(56.,64.,distance(frame.origin.xz,p.xz)/v.uv.y);
  }
  let time=frame.eye.w;
  if(obj.params.x==10.){
    let root=vec2f(m[3].x,frame.origin.w-m[3].z);
    p+=v.feature.x*wind(root,time)*vec3f(.135,-.014,-.039);
    let base=m[3].xyz;
    let reach=distance(base.xz,frame.origin.xz);
    p.y-=smoothstep(18.,51.,reach)*(2.34*length(m[1].xyz)-.31);
    if(reach<22.){
      let ray=frame.origin.xyz+vec3f(0.,1.58,0.)-frame.eye.xyz;
      let u=clamp(dot(base.xz-frame.eye.xz,ray.xz)/max(.01,dot(ray.xz,ray.xz)),0.,1.);
      let offset=base-frame.eye.xyz-u*ray;
      let part=1.-smoothstep(.9,2.12,length(vec3f(offset.xz,min(0.,offset.y+2.68))));
      p+=part*vec3f(v.feature.x*offset.x*.48,base.y-p.y-.22,v.feature.x*offset.z*.48);
    }
  }
  if(obj.params.x==2.){
    let flex=v.feature.x;
    p.y-=.49*frame.tones.w*m[1].y*v.pos.y;
    let coord=vec2f(m[3].x,frame.origin.w-m[3].z);
    let gust=wind(coord,time-flex*.37);
    let size=length(m[1].xyz);
    let noise=sin(coord.x*2.7+coord.y*3.6-time*5.3-flex*3.);
    var press=0.;
    if(abs(m[3].z)<40. && abs(coord.x-frame.origin.x)<40.){
      for(var i=0;i<16;i++){
        let stamp=frame.prints[i];
        let delta=coord-stamp.xy;
        press=max(press,(1.-smoothstep(.1,4.,time-stamp.z))*max(0.,1.-1.45*dot(delta,delta)));
      }
    }
    p+=size*flex*vec3f(.06+gust+noise*.09,-.31*gust-.86*press,-.24*gust+press*.54);
  }
  let a=m[0].xyz;let b=m[1].xyz;let c=m[2].xyz;
  let unscaled=mat3x3f(cross(b,c),cross(c,a),cross(a,b))*v.normal.xyz;
  out.normal=normalize(unscaled+vec3f(0.,1e-9,0.));
  out.world=p;out.pos=project(frame.vp*vec4f(p,1.));
  out.color=obj.tint*mix(vec4f(1.),v.color,obj.flags.x);
  out.uv=v.uv;out.feature=v.feature;out.info=obj.params;out.flags=obj.flags;
  return out;
}
fn hash2(p:vec2f)->f32{
  let a=fract(vec3f(p.xyx)*vec3f(.1031,.1030,.0973));
  let b=a+vec3f(dot(a,a.yzx+vec3f(33.33)));
  return fract((b.x+b.y)*b.z);
}
fn fieldNoise(p:vec2f)->f32{
  let i=floor(p);let f=fract(p);let u=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2f(1.,0.)),u.x),
    mix(hash2(i+vec2f(0.,1.)),hash2(i+vec2f(1.)),u.x),u.y);
}
fn vegetation(c:vec3f,frost:f32)->vec3f{
  let lightness=dot(c,vec3f(.27,.61,.12));
  let spring=c*vec3f(.93,1.26,1.01)+vec3f(.041,.052,.009);
  let summer=.47*c+lightness*vec3f(.065,.47,.32);
  let autumn=lightness*vec3f(1.92,.83,.24)+vec3f(.061,.016,.005);
  let winter=mix(c*vec3f(.83,.83,.97),vec3f(.68,.77,.89)*(.72+.69*lightness),frost);
  return c+(spring-c)*frame.tones.x+(summer-c)*frame.tones.y+(autumn-c)*frame.tones.z+(winter-c)*frame.tones.w;
}
fn soil(v:Vertex)->vec3f{
  let p=vec2f(v.world.x,frame.origin.w-v.world.z);
  let t=frame.eye.w;let detail=fieldNoise(p*6.8);
  let n=.56*fieldNoise(p*.125)+.31*fieldNoise(p*.46)+.13*fieldNoise(p*2.);
  let edge=v.feature.y+fieldNoise(p*2.4)-.5+.41*(detail-.5);
  let meadow=smoothstep(-.81,.70,edge);
  let grass=mix(vec3f(.07,.177,.061),vec3f(.32,.44,.13),smoothstep(.16,.86,n))*(1.+.17*wind(p,t));
  let rut=(abs(v.feature.x)-.82+.12*(n-.5))*4.6;
  let trail=mix(vec3f(.29,.174,.091),vec3f(.56,.394,.213),n+.15*(detail-.5))*(1.-.30*exp(-rut*rut));
  let side=smoothstep(.2,2.,abs(v.feature.z))*(1.-smoothstep(.55,1.78,abs(v.feature.x-v.feature.z)+.52*(detail-.5)));
  let green=mix(.27*smoothstep(-1.2,-.3,edge),1.,meadow)*(1.-side*.64);
  let snow=smoothstep(.1,.7,n+.42*meadow-.37)*smoothstep(5220.,5540.,p.y)*(1.-smoothstep(6050.,6350.,p.y));
  var dry=mix(mix(trail,grass,green),vec3f(.77,.84,.94),snow);
  let ridge=smoothstep(5788.,5880.,p.y)*(1.-smoothstep(6200.,6320.,p.y));
  if(ridge>0.){
    let face=smoothstep(.08,.45,1.-v.normal.y);
    let vein=v.world.y*1.59+p.x*.42+p.y*.22+4.2*n+sin(.089*p.y)*2.;
    let strata=smoothstep(-.55,.5,sin(vein));
    let rock=mix(vec3f(.072,.055,.084),vec3f(.24,.186,.182),.25*strata+.75*n)*(.67+.36*smoothstep(-.78,-.58,sin(vein*2.3)));
    let swath=fieldNoise(vec2f(p.x*.038+p.y*.026,p.y*.14));
    let cover=smoothstep(.27,.76,swath*.47+n*.38+detail*.19);
    let sedge=mix(vec3f(.21,.116,.04),vec3f(.63,.385,.085),cover);
    let tread=mix(vec3f(.198,.089,.044),vec3f(.52,.283,.144),.72*n+.28*detail)*(1.-exp(-rut*rut)*.14);
    let path=1.-(1.-smoothstep(-.66,.32,edge))*(.93-.1*cover);
    let soilColor=mix(tread,sedge,path*(1.-.92*side));
    dry=mix(dry,mix(soilColor,rock,max(face,(1.-cover)*meadow*.47)),ridge);
  }
  dry=mix(dry,vegetation(dry,.63+.36*smoothstep(.15,.7,n)),
    (1.-snow)*meadow*(1.-.88*side)*smoothstep(.45,.89,v.normal.y));
  if(v.info.x==1. && v.uv.x>0.){
    let swath=fieldNoise(vec2f(p.x*.038+p.y*.026,p.y*.14));
    let islands=fieldNoise(p*vec2f(2.4,1.65))*.63+fieldNoise(p*5.3)*.37;
    let lit=smoothstep(.24,.77,.42*swath+.34*n+.24*detail);
    let reach=distance(frame.eye.xyz,v.world);
    let heads=mix(vec3f(.205,.104,.012),vec3f(1.,.57,.02),lit)*
      (1.+(.94*smoothstep(.29,.69,islands)-.45)*(1.-.46*smoothstep(68.,175.,reach)));
    let cover=v.uv.x*(1.-frame.tones.w)*smoothstep(18.,46.,reach);
    dry=mix(dry,heads,cover*(.7+.3*smoothstep(.42,.63,islands+.15*(detail-.5))));
  }
  if(v.info.x==6. && v.color.r>0.){
    let face=smoothstep(.075,.57,1.-v.normal.y);
    let swath=fieldNoise(vec2f(p.x*.038+p.y*.026,p.y*.14));
    let grain=sin(v.world.y*.67+p.x*.48+p.y*.29+6.2*n+1.7*swath);
    let shale=mix(vec3f(.068,.056,.084),vec3f(.27,.226,.237),.54*n+.27*swath+.19*grain);
    let moss=mix(vec3f(.102,.182,.078),vec3f(.43,.38,.143),n*.7+swath*.3)*(1.-v.color.b*.51);
    let ice=smoothstep(.19,.70,v.color.g+.87*(n-.53)+.13*grain-.66*face);
    var rock=mix(moss,shale,max(face,smoothstep(25.,88.,v.world.y)*.94));
    rock=mix(rock,mix(vec3f(.53,.68,.84),vec3f(1.,.956,.97),n),ice);
    let path=mix(trail,vec3f(.49,.575,.67)*(.56+.47*n)*(1.-.23*exp(-rut*rut)),v.color.g);
    dry=mix(dry,mix(path,rock,meadow*(1.-side*.85)),v.color.r);
  }
  let cloudPatch=smoothstep(.25,.72,fieldNoise(p*.052-vec2f(.023,.006)*t));
  return dry*(.85+.26*detail)*mix(.58,1.12,cloudPatch)*(1.-.34*frame.weather.x);
}
fn shadow(p:vec3f,d:f32,normal:vec3f)->f32{
  var visibility=1.;
  for(var i=0;i<i32(frame.viewport.w);i++){
    if(d>frame.split[i]){continue;}
    let h=frame.cascades[i]*vec4f(p+normal*(.012+.016*f32(i)),1.);
    let coord=h.xyz/h.w*vec3f(.5,-.5,.5)+vec3f(.5);
    if(any(coord<vec3f(.003))||any(coord>vec3f(.997))){continue;}
    let z=coord.z-(.00013+.00015*f32(i));
    let px=1./f32(textureDimensions(shadowmap).x);
    let r=vec2f(.47*px);
    visibility=.25*(textureSampleCompareLevel(shadowmap,compareShadow,coord.xy+r,i,z)+
      textureSampleCompareLevel(shadowmap,compareShadow,coord.xy-r,i,z)+
      textureSampleCompareLevel(shadowmap,compareShadow,coord.xy+vec2f(-r.x,r.y),i,z)+
      textureSampleCompareLevel(shadowmap,compareShadow,coord.xy+vec2f(r.x,-r.y),i,z));
    break;
  }
  return visibility;
}
fn reflected(p:vec3f,eye:vec3f,d:f32)->vec3f{
  let q=vec2f(p.x,frame.origin.w-p.z);let t=frame.eye.w;
  var ripple=0.;
  for(var i=0;i<10;i++){
    let ring=frame.rings[i];
    let dt=t-ring.z;
    if(dt>=0.&&dt<1.36){
      let r=distance(q,ring.xy)-.048-dt*1.08;
      ripple+=ring.w*exp(-54.*r*r)*(1.-smoothstep(.24,1.36,dt))*cos(47.*r);
    }
  }
  let wave=sin(q.y*9.+q.x*2.+t*2.+sin(q.x*4.))+sin(q.y*17.-t*3.+sin(q.x*3.+t)*1.7)+ripple*2.;
  let h=frame.reflection*vec4f(p,1.);
  let uv=h.xy/h.w*vec2f(.5,-.5)+vec2f(.5)+vec2f(.002,.009)*wave/(1.+d*.033);
  let refl=textureSampleLevel(mirrorMap,linearFilter,uv,0.).rgb;
  let fresnel=pow(1.-abs(eye.y),3.);
  return mix(vec3f(.021,.19,.19)*(1.-.84*frame.zenith.w),refl,.2+.7*fresnel)+max(0.,ripple)*vec3f(.3,.41,.4);
}
@fragment fn worldFragment(v:Vertex)->@location(0) vec4f{
  let delta=frame.eye.xyz-v.world;let d=length(delta);
  let view=delta/max(d,.001);let light=frame.sun.xyz;
  let kind=v.info.x;
  var n=normalize(v.normal);
  if(v.flags.w>.5&&dot(n,view)<0.){n=-n;}
  var col=v.color;
  if(v.flags.y>.5){col*=textureSampleLevel(surface,surfaceFilter,v.uv,0.);}
  if(kind==6.&&frame.eye.y<0.&&v.world.y<.025){discard;}
  if(kind==1.||kind==6.){col=vec4f(soil(v),1.);}
  if(kind==2.){col=vec4f(vegetation(col.rgb,.91),col.a);}
  if(kind==5.){
    let leafMask=smoothstep(.008,.043,col.g-max(col.r*.74,col.b*1.25));
    col=vec4f(mix(col.rgb,vegetation(col.rgb,.45),leafMask),col.a);
  }
  if(kind==8.){
    let x=v.uv.x;let d0=v.uv.y+frame.eye.w*1.72;
    let u=sin(12.1*x+.88*d0)+.54*cos(27.*x-1.63*d0+.9*sin(.78*d0+2.7*x));
    let waves=sin(52.*x+u*2.2)+cos(42.*x+.9*d0+u*1.4)+.62*sin(18.*x+3.4*d0);
    let crest=smoothstep(1.42,2.51,waves+.66*smoothstep(.57,1.,abs(x)));
    col=vec4f(mix(col.rgb*(1.+.19*u),vec3f(.79,.969,1.),crest),1.);
  }
  if(kind==3.){return vec4f(reflected(v.world,view,d),select(.58,.94,abs(frame.origin.w-v.world.z-6820.)<480.||abs(frame.origin.w-v.world.z-368.)<90.));}
  if(col.a<.01){discard;}
  // The camera can approach or cross the horse's silhouette. Apply the
  // sightline cut only to roadside scenery, never to the default material.
  if(kind==5.){
    let toward=frame.origin.xyz+vec3f(0.,1.58,0.)-frame.eye.xyz;
    let along=dot(-delta,toward)/max(.001,dot(toward,toward));
    if(along>0.&&along<1.&&dot(toward,toward)>.64){
      let offAxis=length(delta+along*toward);
      let cone=max(smoothstep(.86,1.21,offAxis/mix(1.08,2.11,along)),smoothstep(.92,1.,along));
      let keep=max(cone,1.-smoothstep(.43,.86,v.world.y-frame.origin.y));
      let threshold=fract(52.982*fract(dot(v.pos.xy,vec2f(.06711,.00584))));
      if(keep<=threshold){discard;}
    }
  }
  let visibility=shadow(v.world,d,n);
  let nl=max(0.,dot(n,light));
  let halfVector=normalize(view+light);
  let rough=max(.16,v.info.y);let metallic=v.info.z;
  let alpha=rough*rough;let a2=alpha*alpha;
  let nv=max(.01,dot(n,view));let nh=max(0.,dot(n,halfVector));
  let denom=nh*nh*(a2-1.)+1.;
  let distribution=a2/max(.0001,3.14159*denom*denom);
  let fresnel=mix(vec3f(.04),col.rgb,metallic);
  let F=fresnel+(1.-fresnel)*pow(max(0.,1.-dot(view,halfVector)),5.);
  let k=(rough+1.)*(rough+1.)*.125;
  let G=.25/max(.001,(nv*(1.-k)+k)*(nl*(1.-k)+k));
  let ambient=mix(frame.ground.xyz,frame.skyLight.xyz,n.y*.5+.5)*frame.skyLight.w;
  let spec=distribution*G*F;
  let diffuse=col.rgb*(1.-metallic)*.31831;
  let glow=frame.flame.xyz-v.world;
  let fire=frame.flame.w*vec3f(1.,.33,.08)*max(.12,dot(n,normalize(glow)))/(1.+dot(glow,glow));
  var rgb=diffuse*(ambient+fire)+(diffuse*(1.-F)+spec)*frame.direct.xyz*frame.sun.w*visibility*nl;
  if(kind==2.){rgb+=vec3f(.023,.021,.003)+.08*col.rgb*visibility;}
  if(kind==10.){rgb+=.29*diffuse*ambient;}
  if(kind==4.){rgb=col.rgb;}
  if(kind==9.){return col;}
  if(kind==8.){rgb+=.135*col.rgb+vec3f(.017,.064,.074)*pow(1.-abs(dot(n,view)),2.);}
  let air=max(0.,d-45.);
  let haze=frame.fog.w*select(d,min(45.,d)+air*(.206+.794/(1.+.006*air)),kind==6.||kind==7.);
  rgb=mix(rgb,frame.fog.rgb,1.-exp(-haze*haze));
  return vec4f(skyPrecipitation(rgb,v.pos.xy,d),col.a);
}
