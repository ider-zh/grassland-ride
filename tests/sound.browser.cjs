// CPU-only test of the same Web Audio graph used for movie export.
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {build}=require('esbuild');
async function run(){
  const {outputFiles}=await build({entryPoints:['src/sound.ts'],bundle:true,
    globalName:'snowline',format:'iife',platform:'browser',write:false});
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-webgl']});
  try{
    const page=await browser.newPage();
    await page.addScriptTag({content:outputFiles[0].text});
    const results=await page.evaluate(async()=>{
      async function render(facing=1,range=3,seed=709,reference){
        const rate=48000,ctx=new OfflineAudioContext(2,rate*2,rate);
        const mix=snowline.soundscape(ctx);
        await mix.toggle(false);
        mix.music(true);
        mix.reset(seed);
        const listener={position:{x:0,y:1,z:-1200},forward:{x:0,y:0,z:-facing},up:{x:0,y:1,z:0}};
        const feet=[{impact:true,fore:true,side:1,sole:{x:range,y:1,z:-1200}}];
        for(let i=0;i<120;i++)mix.tick(i===27&&range?1:0,8,i/60,1200,{x:0,listener,feet},i/60);
        const pcm=await ctx.startRendering();
        if(!reference)return pcm;
        const rms=[0,1].map(channel=>{
          const samples=pcm.getChannelData(channel).slice(.45*rate,.64*rate);
          // Remove the continuous breeze, bird song and breathing bed.
          const baseline=reference.getChannelData(channel).slice(.45*rate,.64*rate);
          return Math.sqrt(samples.reduce((n,x,i)=>n+(x-baseline[i])**2,0)/samples.length);
        });
        return {rms,events:mix.inspect()};
      }
      const ref=await render(1,0),back=await render(-1,0),other=await render(1,0,101);
      return [await render(1,3,709,ref),await render(-1,3,709,back),await render(1,60,709,ref),
        await render(1,3,709,ref),await render(1,3,101,other)];
    });
    const [right,left,far,repeated,alternate]=results;
    assert.ok(right.rms[1]>1.8*right.rms[0]);
    assert.ok(left.rms[0]>1.8*left.rms[1]);
    assert.ok(far.rms[1]<.35*right.rms[1]);
    assert.deepEqual(right.events,repeated.events);
    assert.notEqual(right.events.signature,alternate.events.signature);
    assert.ok(right.events.eventCount>1);
    assert.equal(right.events.decoded,15);
    assert.ok(right.events.beat>=7);
    console.log(JSON.stringify({right,left,far,repeated,alternate}));
    const chimes=await page.evaluate(async()=>{
      async function hear(x,step,s=6080){
        const ctx=new OfflineAudioContext(2,48000*4,48000)
        const mix=snowline.soundscape(ctx)
        await mix.toggle(false)
        for(let i=0;i<4*step;i++)mix.tick(0,0,i/step,s,{x,wind:1,hour:18},i/step)
        const samples=await ctx.startRendering()
        const peak=Math.max(...samples.getChannelData(1).slice(19200,24480).map(Math.abs))
        return {hits:mix.inspect().chimes,peak}
      }
      return {near:await hear(74,60),far:await hear(-18,60),video:await hear(74,24),summit:await hear(648,60,6810),lake:await hear(-10,60,6810)}
    })
    assert.equal(chimes.near.hits,4)
    assert.equal(chimes.video.hits,4)
    assert.equal(chimes.summit.hits,4)
    assert.equal(chimes.lake.hits,0)
    assert.equal(chimes.far.hits,0)
    assert(chimes.near.peak>0 && chimes.near.peak<1)
    console.log('Bell strikes',JSON.stringify(chimes))
    const gallop=await page.evaluate(async()=>{
      // Match the route, sound seed and wind. No hoof events or music.
      async function measure(speed){
        const rate=48000,ctx=new OfflineAudioContext(2,3*rate,rate)
        const mix=snowline.soundscape(ctx)
        await mix.toggle(false)
        for(let i=0;i<180;i++)mix.tick(0,speed,i/60,996,{wind:.35},i/60)
        const samples=await ctx.startRendering()
        return [0,1].map(c=>{
          const data=samples.getChannelData(c).subarray(rate)
          let square=0,peak=0
          for(const v of data){square+=v*v;peak=Math.max(peak,Math.abs(v))}
          return {rms:Math.sqrt(square/data.length),peak}
        })
      }
      return {fast:await measure(10.5),sprint:await measure(16)}
    })
    console.log('Air and breath',JSON.stringify(gallop))
    for(const [index,channel] of gallop.sprint.entries()){
      const ratio=channel.rms/gallop.fast[index].rms
      assert(ratio>1.12&&ratio<1.85&&channel.peak<.95,'audible, unclipped increase in air and breath')
    }
    const impulses=await page.evaluate(async()=>{
      async function charge(fps,active){
        const rate=48000,ctx=new OfflineAudioContext(2,rate*2,rate);
        const mix=snowline.soundscape(ctx);
        await mix.toggle(false);
        for(let i=0;i<2*fps;i++){
          const t=i/fps;
          const spur=active?Math.max(-1,Math.min(0,(Math.abs(t%1-.22)-.09)*20)):0;
          mix.tick(0,16,t,996,{spur},t);
        }
        const pcm=await ctx.startRendering();
        return {hits:mix.inspect().spurs,data:pcm.getChannelData(0)};
      }
      const checks=[];
      for(const fps of [24,30,60]){
        const reference=await charge(fps,false),run=await charge(fps,true);
        let diff=0,peak=0;
        for(let i=0;i<run.data.length;i++){
          diff+=(run.data[i]-reference.data[i])**2;
          peak=Math.max(peak,Math.abs(run.data[i]));
        }
        checks.push({fps,spurs:run.hits,reference:reference.hits,rms:Math.sqrt(diff/run.data.length),peak});
      }
      return checks;
    });
    console.log('Spur transients',JSON.stringify(impulses));
    assert(impulses.every(v=>v.reference===0&&v.spurs===2&&v.rms>.002&&v.peak<.95));
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
