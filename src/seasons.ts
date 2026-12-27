import {MathUtils} from 'three'

export const seasonNames={native:'原野本色',cycle:'四季流转',spring:'春 · 花信',summer:'夏 · 青岚',autumn:'秋 · 流金',winter:'冬 · 霜雪'}
export type Season=keyof typeof seasonNames
export const seasons=['spring','summer','autumn','winter'] as const
export type SeasonMix=[spring:number,summer:number,autumn:number,winter:number]
export function isSeason(value:string):value is Season{return Object.hasOwn(seasonNames,value)}

// Two minutes per season, with a 30 s dissolve at the end of each one.
// The weights are shared by the weather system and both renderers.
export function seasonAt(mode:Season='native',seconds=0):SeasonMix{
  const weights:SeasonMix=[0,0,0,0]
  if(mode==='cycle'){
    const t=Math.max(0,seconds),i=Math.floor(t/120)%4
    const fraction=MathUtils.smoothstep(t%120,90,120)
    weights[i]=1-fraction;weights[(i+1)%4]=fraction
  }else if(mode!=='native'&&isSeason(mode))weights[seasons.indexOf(mode)]=1
  return weights
}

export function seasonName(mode:Season,seconds:number){
  if(mode!=='cycle')return seasonNames[mode]
  const weights=seasonAt(mode,seconds)
  return seasonNames[seasons[weights.indexOf(Math.max(...weights))]]
}

// Linear RGB. Keep path ruts and water out of the meadow tint. The same
// transform runs in world.wgsl on the WebGPU path.
export const seasonalColor=`
uniform vec4 tones;
vec3 vegetation(vec3 c,float frost){
  float lightness=dot(c,vec3(.27,.61,.12));
  vec3 spring=c*vec3(.93,1.26,1.01)+vec3(.041,.052,.009);
  vec3 summer=.47*c+lightness*vec3(.065,.47,.32);
  vec3 autumn=lightness*vec3(1.92,.83,.24)+vec3(.061,.016,.005);
  vec3 winter=mix(c*vec3(.83,.83,.97),vec3(.68,.77,.89)*(.72+.69*lightness),frost);
  return c+(spring-c)*tones.x+(summer-c)*tones.y+(autumn-c)*tones.z+(winter-c)*tones.w;
}
`
