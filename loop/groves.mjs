// Exercise the actual camera, controls and loaded assets, not an isolated room mock.
import {chromium} from '../web/node_modules/playwright/index.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('./runs/groves-'+Date.now(),import.meta.url));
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
  const hide=await p.addStyleTag({content:'body > :not(canvas):not(#app),#app > :not(canvas){visibility:hidden!important}'});
  await hide.evaluate(el=>el.dataset.groveHide='true');
  const views={
    well:[-108.65,3.37,43,-107.18,2.87,37.2],
    bucket:[-112,3,40.6,-108.45,2.5,37.5],
    fence:[-115.1,null,45,-115,2.7,36],
    tumi:[-133,null,-11,-132,2.9,-21],
    muxiang:[-131,null,-22,-131,2.8,-32],
    aisle:[-131,null,-28,-130,3.3,-34],
    moon:[98,null,43,98,2.6,52],
    gate:[-58,null,79,-58,3.3,73],
    walk:[-58,null,70,-56.6,3.1,56],
    window:[-56.6,null,65,-58,3.6,56],
    stream:[-56.6,null,62,-51,2.1,63],
    garden:[-63,12,79,-58,1.9,61],
  };
  for(const [name,pose] of Object.entries(views)){
    await p.evaluate(([x,y,z,...target])=>{
      const d=window.__dgy;
      d.setWalkPose(x,y??d.walkMap.floor(x,z)+1.62,z,...target);
    },pose);
    await snap(name);
  }
  // Exercise the visible control after taking the clean comparison frames.
  await p.keyboard.press('h');
  await p.evaluate(()=>document.querySelector('style[data-grove-hide]').remove());
  assert(await p.isVisible('#destinations'));
  const report=await p.evaluate(()=>{
    const {scene,guide,walkMap,collide}=window.__dgy;
    const result={culms:0,missing:0,blocked:0,rise:0,samples:0};
    scene.traverse(o=>{
      if(o.isInstancedMesh && o.name.startsWith('bamboo-culms'))result.culms+=o.count;
    });
    let last;
    for(let d=0;d<guide.length;d+=.1){
      const [x,z]=guide.sample(d), [u,v]=collide(x,z,.33),h=walkMap.floor(u,v);
      result.samples++;
      if(h===null)result.missing++;
      if(Math.hypot(x-u,z-v)>.001)result.blocked++;
      if(d>0&&!guide.crosses(d-.1,d))result.rise=Math.max(result.rise,Math.abs(h-last));
      last=h;
    }
    return result;
  });
  report.details=[];
  for(const value of await p.locator('#destinations option[value^="detail-"]').evaluateAll(nodes=>nodes.map(n=>n.value))){
    await p.selectOption('#destinations',value);
    const check=await p.evaluate(()=>{
      const {camera,walkMap,collide}=window.__dgy;
      const {x,y,z}=camera.position,[u,v]=collide(x,z,.33);
      return {x,z,clear:Math.hypot(x-u,z-v)<.001,eye:y-walkMap.floor(x,z)};
    });
    report.details.push({value,...check});
    await snap(value);
  }
  console.log(report);
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2));
  assert.equal(report.details.length,8);
  assert(report.details.every(d=>d.clear&&Math.abs(d.eye-1.6)<.08));
  assert.equal(new Set(report.details.map(d=>d.x+','+d.z)).size,8);
  assert(report.culms>800&&report.rise<=.205&&!report.missing&&!report.blocked);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
