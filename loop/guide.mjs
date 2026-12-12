import { chromium } from '../web/node_modules/playwright/index.mjs';
import { mkdir,writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const path = fileURLToPath(new URL('./runs/guide-'+Date.now(),import.meta.url));
await mkdir(path,{recursive:true});
console.log(path);
const b = await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
const p = await b.newPage({viewport:{width:1440,height:900}});
const errors = [];
p.on('pageerror', e=>{errors.push(e.message); console.log(e.message)});
p.on('console',m=>{ if(m.type()==='error'){console.log(m.text().slice(0,600));errors.push(m.text());} });
try {
  await p.goto(process.argv[2] || 'http://localhost:5173/',{waitUntil:'commit',timeout:120000});
  await p.waitForFunction(()=>window.__dgy && document.querySelector('#loading').hidden,null,{timeout:180000});
  await p.click('#b-guide');
  await p.waitForTimeout(1000);
  const metrics = await p.evaluate(()=>{
    const {guide,walkMap,camera}=window.__dgy;
    guide.pause();
    const result = {length:guide.length, moved:camera.position.z<160, missing:[],step:0};
    let last;
    for (let d=0;d<=guide.length;d+=0.1) {
      const [x,z] = guide.sample(d);
      const y = walkMap.floor(x,z);
      if(y===null) result.missing.push([x,z]);
      if(last!==undefined) result.step=Math.max(result.step,Math.abs(y-last));
      last=y;
    }
    return result;
  });
  console.log(metrics);
  await writeFile(path+'/route.json',JSON.stringify(metrics,null,2));
  const capture = async id => {
    await p.waitForTimeout(330);
    await p.screenshot({path:path+'/'+id+'.jpg',quality:90});
  };
  for(const d of [0,7,14,19,26,34,44,55,68,77,85,96,102,106,113,121]){
    await p.evaluate(d=>window.__dgy.guide.seek(d),d);
    await capture('m'+d);
  }
  await p.click('#guide .exit');
  for(const id of ['xiaoxiang','dicui','yihong','zhengdian']){
    await p.selectOption('#destinations',id);
    await capture(id);
  }
  assert(metrics.moved && metrics.missing.length===0 && metrics.step<0.53);
  assert.equal(errors.length,0);
} finally {await b.close()}
