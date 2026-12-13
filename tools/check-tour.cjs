const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const folder=process.argv[2]||'frames';
const data=JSON.parse(fs.readFileSync(path.join(folder,'ride.json')));
assert.equal(data.length,1440);
const chapters=new Set();
for(const [i,frame] of data.entries()){
  assert.equal(frame.shot,Math.floor(i/120));
  assert.equal(frame.t,i/24);
  assert.ok(Number.isFinite(frame.s)&&Number.isFinite(frame.path.x));
  assert.ok(!frame.paused&&frame.feet.length===4);
  chapters.add(frame.chapter);
  const stat=fs.statSync(path.join(folder,i+'.jpg'));
  assert.ok(stat.size>12000);
}
assert.deepEqual([...chapters],[0,1,2,3,4,5,6,7,8]);
assert.ok(data.at(-1).s>=8395);
assert.equal(fs.statSync(path.join(folder,'mix.pcm')).size,60*48000*4);
console.log('Verified all 1440 frames, 9 chapters, 12 shots, and exactly one minute of stereo audio.');
