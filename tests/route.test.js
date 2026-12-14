import test from 'node:test';
import assert from 'node:assert/strict';
import {startAt,travel} from '../src/navigation.js';
import {routeX,terrain,finish,isWet,passable,chapterAt,trailLimit,landmarks,nearbyLandmark,branchLane} from '../src/route.js';
test('a rider can reach the end of all nine chapters at all four speeds',()=>{
  for(const gait of [0,1,2,3]){
    const path=startAt(0),seen=new Set();
    for(let n=0;n<360000&&path.leg==='valley';n++){
      travel(path,1/60,gait,0,false);
      if(path.leg==='valley'){
        seen.add(chapterAt(path.s));
        assert.equal(path.x,routeX(path.s));
      }
      assert.ok(passable(path.x,path.s));
    }
    assert.equal(seen.size,9);
    assert.equal(path.leg,'pines');
    assert.ok(path.s>=finish&&path.s<finish+.2&&path.speed>0);
  }
});
test('only shallow crossings interrupt the main trail',()=>{
  let previous=terrain(routeX(0),0),lastWet=false,count=0;
  for(let s=.25;s<=finish;s+=.25){
    const y=terrain(routeX(s),s),wet=isWet(y,s);
    if(wet&&!lastWet)count++;
    assert.ok(Math.abs(y-previous)<.11);
    assert.ok(!wet||y>-.25);
    lastWet=wet;previous=y;
  }
  assert.equal(count,6);
});
test('manual steering supports a turn in place, leaving the road and returning to it',()=>{
  const p=startAt(1190);
  for(let n=0;n<58;n++)travel(p,1/60,-1,-1,false);
  assert.equal(p.s,1190);
  assert.ok(p.yaw>1);
  for(let n=0;n<220;n++)travel(p,1/60,2,0,false);
  assert.ok(p.x-routeX(p.s)<-10);
  assert.equal(startAt(p.s).auto,true);
  for(const side of [-1,1]){
    assert.ok(passable(routeX(p.s)+side*150,p.s));
    assert.equal(passable(routeX(p.s)+side*(trailLimit+.01),p.s),false);
  }
});

test('each chapter has a continuous side loop beyond the old boundary',()=>{
  const chapters=new Set();
  for(const site of landmarks){
    chapters.add(chapterAt(site.s));
    assert.ok(Math.abs(site.x-routeX(site.s))>64);
    assert.equal(nearbyLandmark(site.x,site.s),site);
    assert.equal(nearbyLandmark(routeX(site.s),site.s),undefined);
    for(let s=site.s-145;s<=site.s+145;s+=.5){
      const x=routeX(s)+branchLane(s);
      assert.ok(passable(x,s),site.name+' @ '+s);
    }
  }
  assert.equal(chapters.size,9);
});

test('a continuous high ridge runs above two valleys between the pass and lake',()=>{
  for(let s=5880;s<6330;s+=.5)assert.equal(chapterAt(s),6);
  assert.equal(chapterAt(5879.9),5);
  assert.equal(chapterAt(6330),7);
  let last=terrain(routeX(5700),5700);
  for(let s=5700.25;s<=6380;s+=.25){
    const x=routeX(s),y=terrain(x,s);
    assert.ok(Math.abs(y-last)<.09,'slope at '+s);
    if(s>5900&&s<6160){
      assert.ok(y>42,'skyline at '+s);
      for(const dx of [-2,2])assert.ok(Math.abs(y-terrain(x+dx,s))<.16);
    }
    last=y;
  }
  for(const s of [5920,6070,6180]){
    const x=routeX(s);
    for(const side of [-1,1]){
      const drop=terrain(x,s)-terrain(x+side*132,s);
      assert.ok(drop>27,'the trail needs a visible drop on both sides at '+s);
    }
  }
});

test('the bell overlook is connected to both ends of the crest and riders cannot leave the cliff edge',()=>{
  const site=landmarks.find(v=>v.name==='风铃石堆');
  assert.ok(site);
  assert.equal(chapterAt(site.s),6);
  const flags=landmarks.find(v=>v.id==='flags');
  for(const x of [flags.x-6,flags.x+6])assert.equal(terrain(x,flags.s+3),29);
  let prev;
  for(let s=site.s-145;s<=site.s+145;s+=.2){
    const x=routeX(s)+branchLane(s),y=terrain(x,s);
    if(prev)assert.ok(Math.abs(y-prev)<.068,'branch grade at '+s);
    assert.ok(passable(x,s));
    assert.ok(y>30);
    prev=y;
  }
  for(const s of [5890,5970,6070,6120,6190]){
    const x=routeX(s);
    for(const side of [-1,1])assert.ok(passable(x+side*2.4,s));
    assert.equal(passable(x-18,s),false);
  }
});

test('the guided spur passes the bells and rejoins the same crest without a cut',()=>{
  for(const gait of [0,1,2,3]){
    const path=startAt(5880,0,'chimes');
    let visited=false;
    for(let n=0;n<28000&&path.s<6270;n++){
      const {x,s}=path;
      travel(path,1/60,gait,0,false);
      assert.ok(Math.hypot(x-path.x,s-path.s)<.18);
      if(nearbyLandmark(path.x,path.s)?.id==='chimes')visited=true;
      assert.ok(passable(path.x,path.s));
    }
    assert.ok(visited);
    assert.ok(path.s>=6270&&path.x===routeX(path.s)&&path.auto);
    assert.equal(path.chimes,false);
  }
  const p=startAt(6050,7,'chimes');
  travel(p,1/60,2,1,false);
  assert.equal(p.auto,false);
  assert.equal(p.chimes,false);
  assert.ok(p.x-routeX(p.s)>80);
});

test('the 60-second edit includes all nine landscapes and a full five-second ridge shot',async()=>{
  const {stops}=await import('../src/panorama.js');
  assert.equal(stops.length,12);
  const places=stops.map(([s])=>chapterAt(s));
  assert.deepEqual([...new Set(places)],[0,1,2,3,4,5,6,7,8]);
  const [at,,gait]=stops[places.indexOf(6)];
  const state=startAt(at);
  for(let i=0;i<7*60;i++){
    travel(state,1/60,gait,0,true);
    assert.ok(state.s>=5880&&state.s<6200);
  }
});

test('the eastern shoulder drops into the cloud layer before reaching the separate return ridge',()=>{
  for(let s=6235;s<=6310;s+=2){
    for(let dx=55;dx<=265;dx+=5)assert.ok(terrain(routeX(s)+dx,s)<14,s+' at '+dx);
    const slopes=Array.from({length:215},(_,i)=>terrain(routeX(s)+266+i,s));
    assert.ok(Math.max(...slopes)>38,'return ridge at '+s);
  }
});

test('the mountain sequence follows one branch continuously, meeting the chimes and reaching the lake',async()=>{
  const {ridgeShots,ridgeGait}=await import('../src/ridge-tour.js');
  const {shotAt}=await import('../src/director.js');
  const path=startAt(5880,0,'chimes');
  const seen=new Set();
  for(let tick=0;tick<3600;tick++){
    const t=tick/60,prev=path.s;
    seen.add(shotAt(t,ridgeShots));
    travel(path,1/60,ridgeGait(t),0,false);
    assert.ok(path.s>=prev&&path.s-prev<=.176);
    if(t===26)assert.ok(path.chimes&&Math.abs(path.s-6080)<1);
  }
  assert.equal(seen.size,12);
  assert.ok(path.s>=6330&&path.s<6360&&!path.chimes);
  assert.equal(path.x,routeX(path.s));
});
