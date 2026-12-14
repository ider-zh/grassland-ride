// node tools/encode-summit.cjs frames-summit [player.html]
// CLIP=range or CLIP=fire exports a single uninterrupted take in clips/<id>/.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const player=require('./capture-summit.cjs')
const {file,filename,build,shots,fps}=player
const read=name=>JSON.parse(fs.readFileSync(file(name),'utf8'))

function verify(only){
  let offset=0
  const parts=shots.flatMap(shot=>{
    const {id,frames}=shot
    if(only&&id!==only){offset+=frames;return []}
    const {ticks,...meta}=read(id+'.json')
    assert.deepEqual(meta,{build,shot:JSON.parse(JSON.stringify(shot)),offset,errors:[]})
    assert.equal(ticks.length,frames*2)
    const start=ticks[0],end=ticks.at(-1)
    const first=start.mark,last=end.mark
    assert(Math.abs(first-shot.at)<(id==='shelf'?4:1),'wrong location '+id)
    let step=0,clock=0,hits=0
    for(const [i,f] of ticks.entries()){
      assert(!f.blocked&&(id==='shelf'?f.speed===0:f.auto&&f.speed>1),'interrupted '+id)
      hits+=f.contacts.length
      if(!i)continue
      const prev=ticks[i-1]
      assert(Math.abs(f.t-prev.t-1/60)<1e-8,'timing gap '+id)
      step=Math.max(step,Math.hypot(f.x-prev.x,f.s-prev.s))
      clock=Math.max(clock,Math.abs((f.hour-prev.hour+36)%24-12))
      assert(f.meters>=prev.meters&&f.meters-prev.meters<.31,'odometer '+id)
    }
    assert(step<.31&&clock<.01,'discontinuity '+id)
    if(id==='range')assert(first<6200&&last>=6320)
    if(id==='fire')assert(start.leg==='valley'&&end.leg==='pines')
    if(id==='crown')assert(start.leg==='ascent'&&end.leg==='meadow')
    if(id==='shelf')assert(start.x===630&&start.s===6810&&step===0)
    if(id==='gate'){
      assert(start.leg==='meadow'&&end.leg==='valley'&&start.lap===0&&end.lap===1)
      const track=read('track.json')
      assert.equal(track.version,'snowline/2')
      assert.equal(track.survey,'summit-1')
      assert(track.frames.length>=420)
      const recorded=track.frames.slice(-ticks.length)
      for(const [i,f] of ticks.entries()){
        const g=recorded[i]
        for(const key of ['t','x','s','meters','hour'])assert.equal(g[key],f[key],key+' at '+i)
        assert.equal(g.trail.lap,f.lap)
        assert.equal(g.trail.leg,f.leg)
      }
    }
    for(let n=0;n<frames;n++)assert(fs.statSync(filename(offset+n)).size>35000,'empty frame '+(offset+n))
    const minSpeed=Math.min(...ticks.map(f=>f.speed))
    const info={id,offset,frames,ticks:ticks.length,first,last,minSpeed,step,clock,hits,
      from:start.leg,to:end.leg,lap:end.lap,meters:end.meters-start.meters}
    offset+=frames
    return {ticks,info}
  })
  assert.equal(offset,fps*60)
  return parts
}

async function encode(){
  const only=process.env.CLIP
  const parts=verify(only),encodeFilm=require('./film.cjs')
  if(only){
    const shot=shots.find(s=>s.id===only)
    assert(shot,'Unknown take '+only)
    const output=file(path.join('clips',shot.id))
    fs.mkdirSync(output,{recursive:true})
    const clip={first:parts[0].info.offset,images:file('frame-%04d.jpg')}
    parts[0].info.offset=0
    return encodeFilm({...player,shots:[shot],file:name=>path.join(output,name)},parts,
      {title:shot.title+' · '+shot.note,clip,stills:[0,.33,.66,.99].map(u=>Math.floor(shot.frames*u))})
  }
  const report=await encodeFilm(player,parts,{title:'风过雪岭 · 骑到那座山',stills:[42,470,658,847,985,1129,1273,1422,1573,1742]})
  assert.equal(report.audio.hits,report.shots.reduce((n,s)=>n+s.hits,0))
  assert(report.audio.chimes>0)
}
if(require.main===module)encode().catch(e=>{console.error(e);process.exitCode=1})
