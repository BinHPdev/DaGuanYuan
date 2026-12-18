// Exercise the actual camera, controls and loaded assets, not an isolated room mock.
import {chromium} from '../web/node_modules/playwright/index.mjs';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('./runs/bridges-'+Date.now(),import.meta.url));
await mkdir(dir,{recursive:true});
console.log(dir);
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
const p=await browser.newPage({viewport:{width:1280,height:800}});
const errors=[];
const error=e=>{errors.push(String(e).slice(0,1000));if(errors.length<4)console.error(errors.at(-1))};
p.on('pageerror',e=>error(e.stack));
p.on('console',m=>{if(m.type()==='error')error(m.text())});
const snap=async id=>{await p.waitForTimeout(450);await p.screenshot({path:dir+'/'+id+'.jpg',quality:91})};
try{
  const url=new URL(process.argv[2]||'http://localhost:5293/');
  url.search='mode=walk&layer=off&quality=high';
  await p.goto(url.href,{waitUntil:'commit'});
  await p.waitForFunction(()=>window.__dgy&&document.querySelector('#loading').hidden,null,{timeout:130000});
  await p.keyboard.press('h');
  assert(!await p.isVisible('#tools'));
  await p.addStyleTag({content:'body > :not(canvas):not(#app),#app > :not(canvas){visibility:hidden!important}'});
  const views={
    fold:[-113.38,null,-70.49,-111,2.3,-79],
    north:[-108.53,null,-84.48,-111,2.1,-77],
    bank:[-119,4,-78,-111,1.9,-77],
    entry:[0,null,136.8,0,3,132],
    qin:[12,3,86,0,2,76],
    feng:[12,4,38,4.5,1.3,30.6],
    dicui:[30,4,-9,20,1.7,-16],
    willow:[-91,null,-66,-97,3,-74],
    landing:[-118,2,-79,-114,1,-85],
    zigzag:[129,4,-112,133.64,1,-118],
    arch:[99,5,103,93.18,1,103.57],
    court:[-105,null,-101,-110,4,-108],
  };
  for(const [name,pose] of Object.entries(views)){
    await p.evaluate(([x,y,z,...target])=>{
      const d=window.__dgy;
      d.setWalkPose(x,y??d.walkMap.floor(x,z)+1.62,z,...target);
    },pose);
    await snap(name);
  }
  if (!process.argv.includes('--baseline')) {
    const stairs=await p.evaluate(()=>{
      const {walkMap}=window.__dgy;
      return Array.from({length:10},(_,i)=>{
        const s=(9-i)*.41;
        return walkMap.floor(-113.9+Math.sin(-.51)*s,-84.35+Math.cos(-.51)*s);
      });
    });
    console.log({stairs});
    assert(stairs.every((h,i)=>h!=null && (!i || h>stairs[i-1] && h-stairs[i-1]<.205)));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
