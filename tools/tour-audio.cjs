require('tsx/cjs');
// CHROME=/path/to/chrome node tools/tour-audio.cjs frames
// tools/tour.cjs supplies the 24 fps cut and each foot's contact state.
// The output beside ride.json is raw s16le, 48 kHz, two channels.
const {chromium}=require('playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const fps=24,rate=48000;
const input=path.resolve(process.argv[2]||'frames');
const file=path.extname(input)==='.json'?input:path.join(input,'ride.json');
const root=path.resolve(__dirname,'..');

async function render(frames){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu','--disable-webgl']});
  try{
    // Resolve the same local modules as the game without starting the renderer
    // or connecting to the network. No audio device or wall clock is involved.
    const page=await browser.newPage();
    const {outputFiles}=await require('esbuild').build({
      stdin:{contents:'export {soundscape} from "./src/sound.ts"; export {samples} from "./src/samples.ts"; export {terrain,isWet} from "./src/route.ts"',resolveDir:root},
      bundle:true,write:false,format:'iife',globalName:'tourAudio',platform:'browser'
    });
    await page.addScriptTag({content:outputFiles[0].text});
    const blocks=[];
    await page.exposeFunction('emitPCM',data=>blocks.push(Buffer.from(data,'base64')));
    const metrics=await page.evaluate(async({frames,fps,rate})=>{
      const {soundscape,samples,terrain,isWet}=globalThis.tourAudio;
      const length=frames.length*rate/fps;
      const ctx=new OfflineAudioContext(2,length,rate);
      // Fix both the random choices and the order in which the recording
      // loops take their starting offsets, so repeated renders match.
      let seed=23813,decoded=0,queue=Promise.resolve();
      Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
      const decode=ctx.decodeAudioData.bind(ctx);
      ctx.decodeAudioData=bytes=>queue=queue.then(async()=>{const b=await decode(bytes);decoded++;return b;});
      const mix=soundscape(ctx);mix.music(true);await mix.toggle(false);
      if(decoded!==Object.keys(samples).length)throw Error('Invalid embedded audio');
      const contacts=[0,0,0,0],cuts=[];
      for(let i=0;i<frames.length;i++)if(!i||frames[i-1].shot!==frames[i].shot)cuts.push(i);
      function schedule(i){
        const {s,speed,hour,x,yaw,shot,down,weather,listener,sources,t}=frames[i],time=i/fps;
        // In the ridge film a camera cut keeps the same continuous ride.
        const cut=!i||(!listener&&shot!==frames[i-1].shot);

        const feet=[];
        for(let k=0;k<4;k++){
          // A new shot often opens mid-stride. Do not treat already planted
          // hooves as fresh impacts. Keep the ambience and music continuous.
          if(cut||!down[k]||frames[i-1].down[k])continue;
          contacts[k]++;
          const fore=k<2,side=k%2?1:-1;
          const dx=side*(fore?.202:.235),dz=(fore?-.598:.571)-Math.min(.64,.31+.049*speed);
          const sx=x+dx*Math.cos(yaw)+dz*Math.sin(yaw),ss=s+dx*Math.sin(yaw)-dz*Math.cos(yaw);
          feet.push({fore,side,impact:true,sole:{x:sx,y:terrain(sx,ss),z:-ss}});
        }
        const water=isWet(terrain(x,s),s);
        mix.tick(feet.length,speed,listener?t:time,s,{feet,x,hour,water,yaw,listener,sources,...weather},time);
      }
      // Let a pair of open fifths ring into the last two shots. A sustained
      // D underneath the plucked phrase resolves as the campfire comes up.
      function sustain(start,seconds,hz,pan,level){
        const p=ctx.createStereoPanner(),g=ctx.createGain();p.pan.value=pan;
        g.gain.setValueAtTime(0,start);
        g.gain.linearRampToValueAtTime(level,start+seconds*.33);
        g.gain.linearRampToValueAtTime(0,start+seconds);
        g.connect(p).connect(ctx.destination);
        for(const [partial,weight] of [[1,1],[1.003,.42],[2.002,.16],[3,.06]]){
          const osc=ctx.createOscillator(),amp=ctx.createGain();
          osc.frequency.value=hz*partial;amp.gain.value=weight;
          osc.connect(amp).connect(g);osc.start(start);osc.stop(start+seconds);
        }
      }
      if(cuts.length>=2){
        const start=cuts.at(-2)/fps,end=frames.length/fps;
        sustain(start,end-start,146.832,-.34,.027);
        sustain(start+1,end-start-1,220,.32,.019);
        sustain(cuts.at(-1)/fps,end-cuts.at(-1)/fps,73.416,.08,.029);
      }
      // Schedule short windows on the same timeline. Only active sounds and
      // the next two seconds of events need to be processed in each quantum.
      let rendering;
      const window=2*fps;
      for(let first=0;first<frames.length;first+=window){
        const end=Math.min(frames.length,first+window);
        for(let i=first;i<end;i++)schedule(i);
        const pause=end<frames.length?ctx.suspend(end/fps):null;
        if(!rendering)rendering=ctx.startRendering();
        else await ctx.resume();
        if(pause)await pause;
      }
      const audio=await rendering;
      const channels=[audio.getChannelData(0),audio.getChannelData(1)];
      const peakByShot=[],rmsByShot=[];
      for(let j=0;j<cuts.length;j++){
        const from=cuts[j]*rate/fps,to=(cuts[j+1]??frames.length)*rate/fps;
        const bytes=new Uint8Array((to-from)*4),pcm=new DataView(bytes.buffer);
        let peak=0,sum=0;
        for(let i=from;i<to;i++){
          const fade=Math.sin(Math.PI*.5*Math.min(1,i/(rate*.68),(length-1-i)/(rate*1.94)))**2;
          for(let c=0;c<2;c++){
            const value=.89*Math.tanh(channels[c][i]*1.72)*fade;
            if(!Number.isFinite(value))throw Error('Non-finite audio at sample '+i);
            peak=Math.max(peak,Math.abs(value));sum+=value*value;
            pcm.setInt16((i-from)*4+c*2,Math.round(value*32767),true);
          }
        }
        peakByShot.push(peak);rmsByShot.push(Math.sqrt(sum/(2*(to-from))));
        let text='';
        for(let k=0;k<bytes.length;k+=16384)text+=String.fromCharCode(...bytes.subarray(k,k+16384));
        await emitPCM(btoa(text));
      }
      return {contacts,decoded,peakByShot,rmsByShot,chimes:mix.inspect().chimes};
    },{frames,fps,rate});
    const pcm=Buffer.concat(blocks);
    assert.equal(pcm.length,frames.length*4*rate/fps);
    assert.equal(pcm.readInt32LE(0),0);assert.equal(pcm.readInt32LE(pcm.length-4),0);
    assert(Math.max(...metrics.peakByShot)<.9&&Math.min(...metrics.rmsByShot)>.001);
    const db=level=>(20*Math.log10(level)).toFixed(1);
    if(frames[0].listener)assert(metrics.chimes>0,'No chimes in ridge film');
    console.log({seconds:frames.length/fps,decoded:metrics.decoded,contacts:metrics.contacts,chimes:metrics.chimes,
      peakDB:metrics.peakByShot.map(db),rmsDB:metrics.rmsByShot.map(db)});
    fs.writeFileSync(path.join(path.dirname(file),'mix.pcm'),pcm);
    if(frames[0].listener){
      fs.writeFileSync(path.join(path.dirname(file),'mix.json'),JSON.stringify({rate,channels:2,...metrics},null,2)+'\n');
    }
  }finally{await browser.close();}
}

async function main(){
  const {routeX}=require('../src/route.ts');
  const {conditions}=require('../src/climate.ts');
  const frames=JSON.parse(fs.readFileSync(file,'utf8'));
  if(process.argv.includes('--reel')){
    assert.equal(frames.length,576,'Expected a complete 24 second character reel');
    assert(frames.every((frame,i)=>frame.shot===Math.floor(i/96)&&!frame.paused));
  }else assert.equal(frames.length,1440,'Expected the complete 60 second tour');
  await render(frames.map(({feet,s,speed,hour,shot,path,listener,sources,t},i)=>{
    assert(feet.length===4&&feet.every(f=>typeof f==='boolean'),'Missing hoof state at frame '+i);
    assert([s,speed,hour,shot].every(Number.isFinite),'Missing route data at frame '+i);
    if(frames[0].listener)assert(listener&&Math.abs(t-i/fps)<.009,'Missing continuous camera at '+i);
    return {s,speed,hour,shot,down:feet,x:path?.x??routeX(s),yaw:path?.yaw??0,weather:conditions(s),listener,sources,t};
  }));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
