import {inspectWaterfront} from './waterfront.mjs';
import {writeReview} from './quality.mjs';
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
    const {guide,walkMap,camera,collide,PLACE}=window.__dgy;
    guide.pause();
    const result = {length:guide.length, moved:camera.position.z<160, missing:[],blocked:[],step:0,stops:guide.stations.filter(s=>!s.secondary).map(s=>s.id),expected:Object.keys(PLACE)};
    for (const [i,s] of guide.stations.entries()) {
      if (i && s.at <= guide.stations[i-1].at) throw Error('Station order: '+s.name);
      const [x,z]=guide.sample(s.at);
      const [xx,zz]=collide(x,z,0.33);
      if (walkMap.floor(x,z)===null || Math.hypot(xx-x,zz-z)>0.001) throw Error('Invalid stop: '+s.name);
    }
    let last;
    for (let d=0;d<=guide.length;d+=0.1) {
      const [x,z] = guide.sample(d);
      const [xx,zz] = collide(x,z,0.33);
      if(Math.hypot(x-xx,z-zz)>0.001) result.blocked.push([x,z]);
      const y = walkMap.floor(xx,zz);
      if(y===null) result.missing.push([x,z]);
      if(last!==undefined && !guide.crosses(d-0.1,d)) result.step=Math.max(result.step,Math.abs(y-last));
      last=y;
    }
    return result;
  });
  // A paused jump lands exactly on the overlook and stays paused.
  await p.selectOption('#guide select', '9');
  await p.click('#guide .next');
  assert(await p.evaluate(()=>{
    const g=window.__dgy.guide;
    return !g.playing && g.stations.find(s=>s.id==='tubi').at===g.distance;
  }));
  Object.assign(metrics,await p.evaluate(inspectWaterfront));
  console.log(metrics);
  await writeFile(path+'/route.json',JSON.stringify(metrics,null,2));
  assert.deepEqual(metrics.dry,[],'Dry crossing in fishing creek');
  assert.deepEqual(metrics.conflicts,[],'Shore rocks inside a room or jetty');
  const frames=[];
  const capture = async id => {
    await p.waitForTimeout(330);
    frames.push(await p.evaluate(async id=>{
      const {camera,stats}=window.__dgy;
      const pose=[...camera.position.toArray(),...camera.quaternion.toArray(),camera.fov].map(n=>n.toFixed(3)).join(',');
      // Use a median: one reflection refresh can nearly double a single frame.
      const samples=[];
      for(let i=0;i<7;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve));
        samples.push(window.__dgy.renderer.info.render.triangles);
      }
      return {id,pose,...stats(),triangles:samples.sort((a,b)=>a-b)[3]};
    },id));
    await p.screenshot({path:path+'/'+id+'.jpg',quality:90});
  };
  for(const d of [0,7,14,19,26,34,44,55,68,77,85,96,102,106,113,121]){
    await p.evaluate(d=>window.__dgy.guide.seek(d),d);
    await capture('m'+d);
  }
  for (const id of metrics.stops) {
    await p.evaluate(id=>{
      const g=window.__dgy.guide;
      g.seek(g.stations.find(s=>s.id===id && !s.secondary).at);
    },id);
    await capture('stop-'+id);
  }
  const extra = await p.evaluate(()=>window.__dgy.guide.stations.filter(s=>s.secondary).map(s=>s.at));
  for (const [i,at] of extra.entries()) {
    await p.evaluate(d=>window.__dgy.guide.seek(d),at);
    await capture('palace-'+i);
  }
  await p.click('#guide .exit');
  await p.click('#b-guide');
  assert(await p.evaluate(()=>window.__dgy.guide.distance>120));
  await p.click('#guide .exit');
  for(const id of ['xiaoxiang','dicui','yihong','zhengdian']){
    await p.selectOption('#destinations',id);
    await capture(id);
  }
  assert.deepEqual(metrics.stops.sort(),metrics.expected.sort());
  assert(metrics.moved && !metrics.blocked.length && !metrics.missing.length && metrics.step<=0.205);
  assert.equal(errors.length,0);
  assert(frames.every(f=>Number.isFinite(f.sat) && f.p95>f.p5),'blank or missing measurement');
  await writeReview(path,frames);
} finally {await b.close()}
