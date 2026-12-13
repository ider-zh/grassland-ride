// Atmospheric scattering colors and weather curves are shared with WebGL2.
// Reconstruct directions from the original Three.js projection, before the
// depth range conversion in the scene vertex shader.
struct skyVaryings {
  @builtin(position) position: vec4f,
  @location(0) ray: vec3f,
}
@vertex fn skyVertex(@builtin(vertex_index) index:u32)->skyVaryings {
  let xy=array(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.))[index];
  let point=frame.inverseVP*vec4f(xy,1.,1.);
  return skyVaryings(vec4f(xy,1.,1.),point.xyz-point.w*frame.eye.xyz);
}
fn skyJitter(cell:vec2f)->vec3f {
  var v=fract(cell.xyx*vec3f(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.xxy+v.yzz)*v.zyx);
}
fn skyNoise(at:vec2f)->f32 {
  let cell=floor(at);
  let f=fract(at);
  let u=f*f*(3.-2.*f);
  let a=mix(skyJitter(cell).x,skyJitter(cell+vec2f(1.,0.)).x,u.x);
  let b=mix(skyJitter(cell+vec2f(0.,1.)).x,skyJitter(cell+1.).x,u.x);
  return mix(a,b,u.y);
}
fn skyClouds(at:vec2f)->f32 {
  var density=.53*skyNoise(at)+.26*skyNoise(at*2.12+4.2)+.13*skyNoise(at*4.41-7.);
  if(frame.viewport.z>.5){density+=.065*skyNoise(at*9.3)+.033*skyNoise(at*19.);}
  else{density+=.049;}
  return density;
}
fn skyStars(at:vec2f,density:f32,radius:f32)->f32 {
  let jitter=skyJitter(floor(at));
  let delta=fract(at)-.5+(jitter.xy-.5)*.47;
  let peak=smoothstep(1.-density,1.,jitter.z);
  let size=max(radius,.49*length(fwidth(at)));
  let disc=1.-smoothstep(0.,min(.5,size),length(delta));
  return peak*disc*(.83+.17*sin(frame.weather.w*2.+jitter.z*1905.));
}
fn skyNight(d:vec3f)->vec3f {
  let uv=d.xz/(abs(d.x)+abs(d.y)+abs(d.z));
  let u=uv*8.;
  let mist=skyClouds(u+3.2);
  let lane=dot(d,normalize(vec3f(-.37,1.,.43)))+.12*(mist-.5);
  let band=exp(-abs(lane)*8.)*(.27+.86*mist);
  let dust=skyClouds(u*3.9+mist);
  let cloudLight=mix(vec3f(.077,.149,.33),vec3f(.42,.28,.43),smoothstep(.44,.69,dust));
  var col=cloudLight*band*smoothstep(.22,.76,mist*.62+dust*.38);
  let points=skyStars(uv*119.,.043,.165)+skyStars(uv*276.,.067+.29*band,.225)*.55;
  col+=points*mix(vec3f(.72,.86,1.),vec3f(1.,.84,.61),dust);
  let moon=distance(d,frame.sun.xyz);
  let shadow=distance(d,normalize(frame.sun.xyz+vec3f(.018,.012,0.)));
  let disc=1.-smoothstep(.029,.031,moon);
  col+=vec3f(.12,.19,.29)*exp(-moon*8.)+disc*vec3f(.76,.88,1.)*(.21+.79*smoothstep(.028,.030,shadow));
  return col;
}

// Project drifting sheets through the view ray. Each sheet has its own depth,
// fall speed and lateral drift. Geometry clips the drops behind it.
fn skyPrecipitation(base:vec3f,pixel:vec2f,distanceToEye:f32)->vec3f {
  let amount=max(frame.weather.x,frame.weather.y);
  if(amount<.001||distanceToEye<=1.){return base;}
  let snow=frame.weather.y>frame.weather.x;
  let ndc=(pixel/frame.viewport.xy-.5)*vec2f(2.,-2.);
  let point=frame.inverseVP*vec4f(ndc,1.,1.);
  let ray=normalize(point.xyz-point.w*frame.eye.xyz);
  let t=frame.eye.w;
  let wind=frame.weather.z;
  var opacity=0.;
  for(var i=0;i<3;i++){
    let layer=f32(i);
    let radius=2.35+layer*3.65;
    if(radius-1.>distanceToEye){break;}
    let position=frame.eye.xyz+radius*ray;
    let speed=select(13.5+2.1*layer,1.25+.34*layer,snow);
    let width=select(.91,.70,snow);
    // Use a shear so the streak follows the same wind as the falling cell.
    let slope=select(.28*wind,.48*wind,snow);
    var u=position.x+.39*(position.z-frame.origin.w)+slope*position.y;
    if(snow){u+=.12*sin(t*1.1+position.y*.68+layer);}
    let at=vec2f(u,position.y+t*speed)/width+vec2f(73.2,15.7)*layer;
    let seed=skyJitter(floor(at));
    let delta=(fract(at)-.5-(seed.xy-.5)*vec2f(.76,.50))*width;
    let pixelRadius=radius/frame.viewport.y;
    let scale=.71+.65*seed.z;
    let size=select(vec2f(.009,.145),vec2f(.023),snow)*scale+pixelRadius*.55;
    let shape=1.-smoothstep(.05,1.,length(delta/size));
    let depth=radius+1.8*(seed.z-.5);
    let visible=smoothstep(-.35,.35,distanceToEye-depth);
    opacity+=visible*shape*smoothstep(.18,.78,seed.z);
  }
  let color=vec3f(.79,.89,1.)*(1.-.68*frame.zenith.w);
  return mix(base,color,min(1.,opacity*(.35*frame.weather.x+.92*frame.weather.y)));
}
@fragment fn skyFragment(in:skyVaryings)->@location(0) vec4f {
  let d=normalize(in.ray);
  let y=max(d.y,0.);
  let night=frame.zenith.w;
  let cloud=frame.horizon.w;
  let bow=frame.lit.w;
  let clock=frame.weather.w;
  var col=mix(frame.horizon.xyz,frame.zenith.xyz,pow(smoothstep(-.055,.62,y),.59));
  if(night>.001){col+=skyNight(d)*night*smoothstep(.012,.17,y);}
  let uv=d.xz/max(.075,y+.095)*1.86-vec2f(clock*.017,clock*.003);
  let f=skyClouds(uv)+.065*skyNoise(uv*.38)+.26*cloud-.03-.14*night;
  let mask=smoothstep(.485,.615,f)*smoothstep(.004,.105,y);
  let thickness=smoothstep(.49,.84,f);
  let rim=clamp((f-skyClouds(uv+frame.sun.xz*.23)-.26*cloud+.14*night)*3.+.34,0.,1.);
  let light=clamp(.83-thickness*.79+rim*.32-.10*cloud,0.,1.);
  col=mix(col,mix(frame.shade.xyz,frame.lit.xyz,light),mask);
  let spot=max(dot(d,frame.sun.xyz),0.);
  col+=frame.lit.xyz*(.48*pow(spot,25.)+5.2*smoothstep(.99955,.99988,spot))*(1.-mask*.94)*(1.-night)*(1.-cloud*.88);
  if(bow>.001){
    let r=distance(d,normalize(vec3f(.14,-.22,-1.)));
    let u=(r-.665)*21.;
    let arc=vec3f(1.)-smoothstep(vec3f(.02),vec3f(.59),abs(vec3f(u)-vec3f(.85,.48,.1)));
    col=mix(col,col*.64+.6*arc,bow*.48*(1.-night)*smoothstep(.07,.3,y)*max(arc.r,max(arc.g,arc.b)));
  }
  col=mix(col,frame.fog.xyz,frame.shade.w*(1.-smoothstep(.085,.59,y)));
  return vec4f(skyPrecipitation(col,in.position.xy,790.),1.);
}
