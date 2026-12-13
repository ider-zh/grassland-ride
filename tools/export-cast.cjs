// Bundle the TypeScript authoring graph in memory. No game server or network.
const {chromium}=require('playwright-core');
const {build}=require('esbuild');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');

async function exportCast(){
  const [out,horse,rider]=process.argv.slice(2);
  if(!out||!!horse!==!!rider)throw Error('Usage: node tools/export-cast.cjs NEW_FOLDER [horse_id rider_id]');
  const result=await build({stdin:{contents:"export {bake} from './tools/cast-rig.js';export {horses,riders} from './src/cast.ts';",resolveDir:root},
    bundle:true,write:false,format:'iife',globalName:'authoring'});
  const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
  try{
    const page=await browser.newPage();
    page.on('console',event=>{if(['warning','error'].includes(event.type()))console.warn(event.text());});
    await page.addScriptTag({content:result.outputFiles[0].text});
    const pairs=await page.evaluate(([h,r])=>h?[[h,r]]:authoring.horses.map((a,i)=>[a.id,authoring.riders[i].id]),[horse,rider]);
    await fs.mkdir(out,{recursive:true});
    const report=[];
    for(const [h,r] of pairs)for(const role of ['horse','rider']){
      const result=await page.evaluate(args=>authoring.bake(...args),[h,r,role]);
      const data=Buffer.from(result.data.split(',')[1],'base64');
      const file=(role==='horse'?h:r)+'.glb';
      await fs.writeFile(path.join(out,file),data,{flag:'wx'});
      report.push({file,role,bytes:data.length,...result.stats});
      console.log(file,report.at(-1).bytes,result.stats.vertices);
    }
    await fs.writeFile(path.join(out,'manifest.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  }finally{await browser.close();}
}
exportCast().catch(e=>{console.error(e);process.exitCode=1;});
