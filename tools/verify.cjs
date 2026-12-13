// Verify an exported run without having to re-render it.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const folder=process.argv[2]||'frames';
const frames=JSON.parse(fs.readFileSync(path.join(folder,'ride.json')));
assert.equal(frames.length,1440);
const cuts=[];
for(const [i,frame] of frames.entries()){
  assert(Math.abs(frame.t-i/24)<1e-6);
  assert(frame.film&&!frame.paused);
  assert(!i||frame.meters>frames[i-1].meters);
  assert.equal(frame.feet.length,4);
  if(!i||frame.shot!==frames[i-1].shot)cuts.push([i/24,frame.shot]);
  assert(fs.statSync(path.join(folder,i+'.jpg')).size>0);
}
assert.deepEqual(cuts,[0,6,11,18,26,34,39,44,53].map((t,i)=>[t,i]));
assert(frames[41*24].s>200&&frames[41*24].s<220);
assert(frames.at(-1).s>320&&frames.at(-1).s<340);
console.log('Verified 1440 frames, 9 shots, creek crossing and lakeside finish.');
