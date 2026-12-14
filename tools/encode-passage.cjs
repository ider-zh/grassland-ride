// node tools/encode-passage.cjs frames-passage
// The capture is stepped by the player, so its wall clock is meaningless.
// Schedule the game's own hoof and spatial audio on the edited timeline.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const player=require('./capture-passage.cjs');
const {file,filename,build,shots}=player;
const read=name=>JSON.parse(fs.readFileSync(file(name),'utf8'));
const frames=shots.reduce((n,shot)=>n+shot.frames,0);
function verify(){
  let offset=0;
  const parts=shots.map(shot=>{
    const {ticks,...meta}=read(shot.id+'.json');
    assert.deepEqual(meta,{build,shot,offset,errors:[]});
    assert.equal(ticks.length,shot.frames*(shot.slow?1:2));
    const minSpeed=Math.min(...ticks.map(f=>f.speed));
    assert(!ticks.some(f=>f.blocked));
    if(shot.id!=='start')assert(minSpeed>1,'Unexpected stop during '+shot.id);
    const actions=[...new Set(ticks.map(f=>f.assist))];
    const air=ticks.filter(f=>f.leap>.22&&f.leap<.76&&!f.feet.some(([down])=>down)&&!f.impacts).length;
    const first=ticks[0],last=ticks.at(-1);
    if(shot.id==='start')assert(first.speed===0&&last.speed>1&&last.auto);
    if(shot.id==='shore'){
      assert(!first.auto&&last.auto&&actions.includes('return'));
      const track=read('track.json');
      assert.equal(track.version,'snowline/2');
      assert(track.frames.length>=ticks.length);
      const rendered=track.frames.slice(-ticks.length);
      for(const [i,t] of ticks.entries()){
        const f=rendered[i];
        assert.equal(f.t,t.t);
        assert.equal(f.x,t.x);
        assert.equal(f.s,t.s);
      }
    }
    if(shot.id==='step')assert(last.s>1015&&actions.length===1);
    if(shot.id==='skirt')assert(actions.includes('skirt')&&last.assist==='none');
    if(shot.id==='leap')assert(actions.includes('leap')&&air>=28&&last.assist==='none');
    for(let n=0;n<shot.frames;n++)assert(fs.statSync(filename(offset+n)).size>40000,'Empty frame '+(offset+n));
    const info={id:shot.id,offset,frames:shot.frames,ticks:ticks.length,air,minSpeed,actions,auto:last.auto};
    offset+=shot.frames;
    return {info,ticks};
  });
  assert.equal(offset,frames);
  return parts;
}
async function encode(){
  await require('./film.cjs')(player,verify(),{title:'风过雪岭 · 启程与归路',stills:[9,252,330,579,795,951]});
}
if(require.main===module)encode().catch(error=>{console.error(error);process.exitCode=1;});
