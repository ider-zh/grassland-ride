// Fullscreen passes work in linear light up to the final display transform.
// Texture coordinates are top-left. The camera matrices use WebGL clip depth.
struct MistBank { center:vec4f, radius:vec4f }
struct Parameters {
  camera: vec4f,           // near, far, focal x/y
  viewport: vec4f,         // width, height, pixel x/y
  optics: vec4f,           // adaptation time, bloom, aperture, focus
  samples: vec4f,          // shutter, color grade, AO taps, aperture taps
  frame: vec4f,            // mounted subject, night, mist steps, sprint
  reprojection: mat4x4f,
  horse: mat4x4f,
  inverseVP: mat4x4f,
  eye: vec4f,
  mist: vec4f,
  banks: array<MistBank,16>,
  seaField:vec4f,seaSun:vec4f,seaLight:vec4f,seaShade:vec4f,
}
@group(0) @binding(0) var<uniform> p: Parameters;
@group(0) @binding(1) var linearFilter: sampler;
@group(0) @binding(2) var color: texture_2d<f32>;
@group(0) @binding(3) var depth: texture_depth_2d;
@group(0) @binding(4) var<storage,read_write> adaptation: f32;
@group(0) @binding(5) var<storage,read> exposure: f32;
@group(0) @binding(6) var glow: texture_2d<f32>;
@group(0) @binding(7) var ambient: texture_2d<f32>;
@group(0) @binding(8) var clouds: texture_2d<f32>;
@group(0) @binding(9) var wrap: sampler;
struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}
@vertex fn fullscreen(@builtin(vertex_index) index:u32)->Vertex {
  let pos=array(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.))[index];
  return Vertex(vec4f(pos,0.,1.),pos*vec2f(.5,-.5)+.5);
}
fn luma(rgb:vec3f)->f32 {return dot(rgb,vec3f(.2126,.7152,.0722));}
fn sampleColor(uv:vec2f)->vec3f {return textureSampleLevel(color,linearFilter,uv,0.).rgb;}
fn sampleDepth(uv:vec2f)->f32 {
  let pixel=clamp(uv*p.viewport.xy,vec2f(0.),p.viewport.xy-1.);
  return textureLoad(depth,vec2i(pixel),0);
}
fn distanceToEye(z:f32)->f32 {
  return p.camera.x*p.camera.y/(p.camera.y-z*(p.camera.y-p.camera.x));
}
fn rotateSpiral(axis:vec2f)->vec2f {
  return vec2f(-.737369*axis.x-.67549*axis.y,.67549*axis.x-.737369*axis.y);
}

// One workgroup meters 1024 evenly spaced logarithmic luminance samples.
// The exposure stays in device memory and is ordered before composition.
var<workgroup> partial: array<f32,256>;
@compute @workgroup_size(16,16)
fn meter(@builtin(local_invocation_id) cell:vec3u,@builtin(local_invocation_index) i:u32){
  var total=0.;
  for(var j=0u;j<4u;j++){
    let xy=2u*cell.xy+vec2u(j%2u,j/2u);
    let y=luma(sampleColor((vec2f(xy)+.5)/32.));
    total+=clamp(log2(max(y,.001)),-10.,6.);
  }
  partial[i]=total;
  for(var stride=128u;stride>0u;stride/=2u){
    workgroupBarrier();
    if(i<stride){partial[i]+=partial[i+stride];}
  }
  if(i==0u){
    let desired=clamp(exp2(.44*(-2.44-partial[0]/1024.)),.78,1.54);
    if(p.optics.x<0.){adaptation=desired;}
    else{
      let rate=select(3.8,1.65,desired>adaptation);
      adaptation=mix(adaptation,desired,1.-exp(-rate*p.optics.x));
    }
  }
}

fn bright(uv:vec2f)->vec3f {
  let rgb=sampleColor(uv);
  return rgb*smoothstep(.50,.94,luma(rgb));
}
@fragment fn horizontal(in:Vertex)->@location(0) vec4f {
  let a=vec2f(4.*p.viewport.z,0.);
  var sum=bright(in.uv)*.227;
  sum+=(bright(in.uv+a*1.385)+bright(in.uv-a*1.385))*.3162;
  sum+=(bright(in.uv+a*3.231)+bright(in.uv-a*3.231))*.0703;
  return vec4f(sum,1.);
}
@fragment fn vertical(in:Vertex)->@location(0) vec4f {
  let a=vec2f(0.,1./f32(textureDimensions(color).y));
  var sum=sampleColor(in.uv)*.227;
  sum+=(sampleColor(in.uv+a*1.385)+sampleColor(in.uv-a*1.385))*.3162;
  sum+=(sampleColor(in.uv+a*3.231)+sampleColor(in.uv-a*3.231))*.0703;
  return vec4f(sum,1.);
}

// Reconstruct view positions, then select the least discontinuous slope
// on each axis. The resulting normal stays on the surface at silhouettes.
fn viewPosition(uv:vec2f)->vec3f {
  let xy=(uv-.5)*vec2f(2.,-2.)/p.camera.zw;
  return vec3f(xy,-1.)*distanceToEye(sampleDepth(uv));
}
fn tangentAt(uv:vec2f,center:vec3f,stepUV:vec2f)->vec3f {
  let a=viewPosition(uv+stepUV)-center;
  let b=center-viewPosition(uv-stepUV);
  return select(b,a,abs(a.z)<abs(b.z));
}
@fragment fn occlusion(in:Vertex)->@location(0) vec2f {
  let center=viewPosition(in.uv);
  let d=-center.z;
  if(d>32.){return vec2f(0.,d);}
  let dx=tangentAt(in.uv,center,vec2f(p.viewport.z,0.));
  let dy=tangentAt(in.uv,center,vec2f(0.,p.viewport.w));
  var n=cross(dy,dx);
  n*=inverseSqrt(max(1.e-16,dot(n,n)));
  let angle=6.283185*fract(52.982*fract(dot(in.position.xy,vec2f(.06711,.00584))));
  var axis=vec2f(cos(angle),sin(angle));
  let radius=min(.52,d*.095);
  let footprint=.5*radius*p.camera.zw/d;
  var sum=0.;
  for(var i=0;i<i32(p.samples.z);i++){
    let r=(f32(i)+.75)/p.samples.z;
    let v=viewPosition(in.uv+axis*footprint*r)-center;
    axis=rotateSpiral(axis);
    let distSq=max(dot(v,v),.000001);
    let weight=max(0.,1.-distSq/(radius*radius));
    let cosine=(dot(n,v)-.0025)*inverseSqrt(distSq);
    sum+=max(0.,cosine-.08)*weight;
  }
  let ao=min(.48,sum*(1.65/p.samples.z))*(1.-smoothstep(16.,32.,d));
  return vec2f(ao,d);
}

fn visibility(uv:vec2f,d:f32)->f32 {
  if(p.samples.z<1.||d>=32.){return 1.;}
  let size=vec2f(textureDimensions(ambient));
  let origin=floor(uv*size-.5)+.5;
  var total=0.;
  var sum=0.;
  for(var i=0;i<4;i++){
    let xy=origin+vec2f(f32(i%2),f32(i/2));
    let ao=textureLoad(ambient,vec2i(clamp(xy,vec2f(0.),size-1.)),0).rg;
    let delta=abs(ao.y-d);
    let r=xy-uv*size;
    let w=(1.-smoothstep(.012+.008*d,.035+.026*d,delta))/(1.+dot(r,r));
    sum+=w*ao.x;
    total+=w;
  }
  return 1.-sum/max(.25,total);
}

// FXAA with a bounded diagonal search. Low-contrast pixels exit after the
// initial luma estimate, preserving fine grain and individual grass blades.
fn antialias(uv:vec2f)->vec3f {
  let pixel=p.viewport.zw;
  let base=sampleColor(uv);
  let nw=luma(sampleColor(uv-pixel));
  let ne=luma(sampleColor(uv+pixel*vec2f(1.,-1.)));
  let sw=luma(sampleColor(uv+pixel*vec2f(-1.,1.)));
  let se=luma(sampleColor(uv+pixel));
  let low=min(luma(base),min(min(nw,ne),min(sw,se)));
  let high=max(luma(base),max(max(nw,ne),max(sw,se)));
  if(high-low<max(.015,.15*high)){return base;}
  let slope=vec2f(sw+se-nw-ne,nw+sw-ne-se);
  let reduce=max(.0078125,(nw+ne+sw+se)*.03125);
  let span=slope/(min(abs(slope.x),abs(slope.y))+reduce);
  let dir=clamp(span,vec2f(-6.),vec2f(6.))*pixel;
  let a=.5*(sampleColor(uv-dir/6.)+sampleColor(uv+dir/6.));
  let b=.5*a+.25*(sampleColor(uv-dir*.5)+sampleColor(uv+dir*.5));
  let result=select(b,a,luma(b)<low||luma(b)>high);
  return mix(base,result,.8);
}

fn offHorse(clip:vec4f)->f32 {
  let local=p.horse*clip;
  let v=local.xyz/local.w;
  let bounds=max(abs(v.x)-.83,max(-v.z-2.22,v.z-2.87));
  return max(bounds,max(-v.y-.18,v.y-3.45));
}
fn shutter(base:vec3f,uv:vec2f,z:f32,d:f32)->vec3f {
  if(z>.9998||p.samples.x<.001){return base;}
  let clip=vec4f((uv-.5)*vec2f(2.,-2.),z*2.-1.,1.);
  var weight=smoothstep(.04,.28,abs(1.-p.optics.w/d));
  if(p.frame.x>.5){weight=smoothstep(0.,.45,offHorse(clip));}
  let previous=p.reprojection*clip;
  if(weight<=0.||previous.w<.00001){return base;}
  let prevUV=previous.xy/previous.w*vec2f(.5,-.5)+.5;
  let radius=length((uv-.5)*vec2f(2.,1.8));
  let edge=smoothstep(.22,.9,radius);
  let focus=smoothstep(.16,.58,radius)*(1.-.78*smoothstep(28.,105.,d));
  let rush=p.frame.w*edge*(1.-smoothstep(9.,48.,d));
  var velocity=(uv-prevUV)*p.viewport.xy*p.samples.x*weight*mix(1.,focus,p.frame.w)*(1.+.68*rush);
  let span=length(velocity);
  if(span<.47){return base;}
  let cap=mix(4.4,clamp(.024*p.viewport.y,7.,44.),rush);
  velocity*=min(1.,cap/span);
  let taps=clamp(ceil(min(span,cap)*.72),4.,4.+p.frame.z);
  let jitter=rush*(fract(52.982*fract(dot(uv*p.viewport.xy,vec2f(.06711,.00584))))-.5)*.76;
  var total=1.;
  var sum=base;
  for(var i=1;i<=i32(taps);i++){
    let pos=clamp(uv-velocity*p.viewport.zw*((f32(i)+jitter)/taps),vec2f(0.),vec2f(1.));
    let tap=sampleDepth(pos);
    var w=1.-smoothstep(.00035,.0019,abs(tap-z));
    if(rush>.001){
      w*=1.-smoothstep(.045,.18,abs(distanceToEye(tap)/d-1.));
      if(p.frame.x>.5){w*=smoothstep(0.,.16,offHorse(vec4f((pos-.5)*vec2f(2.,-2.),tap*2.-1.,1.)));}
    }
    sum+=w*sampleColor(pos);
    total+=w;
  }
  return sum/total;
}
fn aperture(base:vec3f,uv:vec2f,d:f32)->vec3f {
  let radius=p.optics.z*smoothstep(.08,.94,abs(1.-p.optics.w/d));
  if(radius<.6){return base;}
  var sum=base;
  var total=1.;
  var axis=vec2f(.945,.327);
  for(var i=0;i<i32(p.samples.w);i++){
    let pos=uv+axis*p.viewport.zw*radius*sqrt((f32(i)+.5)/p.samples.w);
    let tap=distanceToEye(sampleDepth(pos));
    let weight=smoothstep(.63,.98,tap/d);
    sum+=sampleColor(pos)*weight;
    total+=weight;
    axis=rotateSpiral(axis);
  }
  return sum/total;
}

fn rollingBank(at:vec3f)->f32 {
  let u=at.xz*.0041+vec2f(.14,.27);
  let warp=vec2f(.0011,-.0015)*at.y;
  let body=textureSampleLevel(clouds,wrap,u+warp,0.).r;
  let curls=textureSampleLevel(clouds,wrap,u*2.63-warp*1.17+body*.125,0.).r;
  let lace=textureSampleLevel(clouds,wrap,u*7.13+warp*2.45+curls*.24,0.).r;
  return p.seaField.y+(body-.51)*46.+(curls-.49)*20.+(lace-.49)*10.-at.y;
}
fn cloudSea(base:vec3f,ray:vec3f,limit:f32)->vec3f {
  if(p.seaField.x<.001||limit<3.){return base;}
  let dy=select(ray.y,.0001,abs(ray.y)<.0001);
  let a=(p.seaField.y+18.-p.eye.y)/dy;
  let b=(p.seaField.y-12.-p.eye.y)/dy;
  let start=max(0.,min(a,b));let stop=min(select(402.,1550.,p.seaSun.w>0.),max(a,b));
  if(min(stop,limit)<=start){return base;}
  let pos=p.eye.xyz-vec3f(.76*p.eye.w,0.,p.seaField.z);
  let stepSize=max(p.seaField.w,(stop-start)/76.);
  let first=floor(start/stepSize)*stepSize;
  var trans=1.;
  var sum=vec3f(0.);
  let silver=.14*pow(max(0.,dot(ray,p.seaSun.xyz)),8.);
  for(var j=0;j<78;j++){
    if(trans<.012){break;}
    let l=first+f32(j)*stepSize;
    if(l>=min(limit,stop)){break;}
    let span=min(limit-l,stepSize);
    let point=pos+ray*(l+.5*span);
    var edge=1.-smoothstep(328.,402.,l);
    if(p.seaSun.w>0.){
      let here=p.eye.xyz+ray*l;
      edge=1.-smoothstep(.62,1.,length(vec2f((here.x-70.)/303.,(p.seaSun.w-here.z-6050.)/298.)));
      edge*=1.-smoothstep(1320.,1550.,l);
      if(edge<=0.){continue;}
    }
    let d=rollingBank(point);
    if(d< -4.){continue;}
    let height=point.y-p.seaField.y;
    let taper=smoothstep(-12.,-7.,height)*(1.-smoothstep(8.,18.,height));
    let depth=smoothstep(-3.3,5.,d)*taper*edge;
    let glow=clamp(.27+.033*(point.y-p.seaField.y)+.071*(d-rollingBank(point+p.seaSun.xyz*5.4)),0.,1.);
    let density=1.-exp(-span*.21*depth);
    sum+=trans*density*mix(p.seaShade.xyz,p.seaLight.xyz,glow+silver);
    trans*=1.-density;
  }
  return mix(base,base*trans+sum,p.seaField.x);
}

// Intersect only the visible part of each wind-driven ellipsoid. Layer
// density in world space so a camera cut cannot move or restart the mist.
fn scatter(base:vec3f,uv:vec2f,z:f32)->vec3f {
  if(p.mist.w<.5&&p.seaField.x<.001){return base;}
  let clip=vec4f((uv-.5)*vec2f(2.,-2.),z*2.-1.,1.);
  let world=p.inverseVP*clip;
  let segment=world.xyz/world.w-p.eye.xyz;
  let limit=length(segment);
  let ray=segment/max(.001,limit);
  var optical=0.;
  var lightSum=0.;
  var weightSum=0.;
  for(var i=0;i<i32(p.mist.w);i++){
    let bank=p.banks[i];
    let o=(p.eye.xyz-bank.center.xyz)/bank.radius.xyz;
    let d=ray/bank.radius.xyz;
    let a=dot(d,d);
    let b=dot(o,d);
    let disc=b*b-a*(dot(o,o)-1.);
    if(disc<=0.){continue;}
    let root=sqrt(disc);
    let enter=max(0.,(-b-root)/a);
    let leave=min(limit,(-b+root)/a);
    if(leave<=enter){continue;}
    let stepSize=(leave-enter)/p.frame.z;
    var tau=0.;
    for(var j=0;j<i32(p.frame.z);j++){
      let pos=p.eye.xyz+ray*(enter+(f32(j)+.5)*stepSize)-bank.center.xyz;
      var ell=pos/bank.radius.xyz;
      let at=(pos.xz+vec2f(.64,-.88)*pos.y)*.038+vec2f(-.005,.002)*p.eye.w;
      let n=.68*textureSampleLevel(clouds,wrap,at,0.).r+
        .32*textureSampleLevel(clouds,wrap,at*2.13+vec2f(.37,pos.y*.052),0.).r;
      ell.y+=.14*sin(ell.x*5.+ell.z*3.1)+.13*cos(ell.z*6.-ell.x*2.);
      let shape=1.-dot(ell,ell)+(n-.52)*1.43;
      let density=stepSize*.145*bank.center.w*smoothstep(.06,.69,shape)*smoothstep(.22,.67,n);
      let scatterWeight=exp(-tau)*(1.-exp(-density));
      lightSum+=scatterWeight*clamp(.82+.27*ell.y-.12*ell.x+.64*(n-.43),.63,1.26);
      tau+=density;
    }
    weightSum+=1.-exp(-tau);
    optical+=tau;
  }
  return mix(cloudSea(base,ray,limit),p.mist.xyz*1.07*(lightSum/max(.0001,weightSum)),1.-exp(-optical));
}

// Khronos PBR Neutral with the same shadow lift as the WebGL2 display pass.
fn neutral(rgb:vec3f)->vec3f {
  let x=min(min(rgb.r,rgb.g),rgb.b);
  let base=rgb-select(.04,x-6.25*x*x,x<.08);
  let peak=max(max(base.r,base.g),base.b);
  if(peak<.76){return base;}
  let newPeak=1.-.24*.24/(peak-.52);
  let g=1.-1./(.15*(peak-newPeak)+1.);
  return mix(base*newPeak/peak,vec3f(newPeak),g);
}
fn grade(input:vec3f,uv:vec2f)->vec3f {
  let vignette=dot(uv-.5,uv-.5);
  var c=pow(max(input,vec3f(0.)),vec3f(1.075,1.09,1.06))*(1.13-.59*vignette);
  c+=vec3f(.005,.010,.017)*(1.-smoothstep(.0,.27,c.g));
  let gray=vec3f(luma(c));
  switch i32(p.samples.y) {
    case 1:{return mix(gray,c,.84)*vec3f(1.115,1.008,.808)+vec3f(.025,.010,.007);}
    case 2:{return mix(gray,c,.72)*vec3f(.78,1.01,1.105)+vec3f(.0,.012,.017);}
    case 3:{return vec3f(.007+pow(gray.x,1.075)*1.08);}
    default:{return c;}
  }
}
@fragment fn compose(in:Vertex)->@location(0) vec4f {
  let z=sampleDepth(in.uv);
  let d=distanceToEye(z);
  var rgb=shutter(antialias(in.uv),in.uv,z,d);
  rgb=aperture(rgb,in.uv,d)*visibility(in.uv,d);
  rgb=scatter(rgb,in.uv,z);
  if(p.optics.y>.001){rgb+=p.optics.y*.40*textureSampleLevel(glow,linearFilter,in.uv,0.).rgb;}
  let c=neutral(grade(rgb*exposure,in.uv)+.032);
  let srgb=select(1.055*pow(c,vec3f(1./2.4))-.055,c*12.92,c<=vec3f(.0031308));
  return vec4f(srgb,1.);
}
