import {chromium} from '../web/node_modules/playwright/index.mjs';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('./runs/experience-'+Date.now(),import.meta.url));
await mkdir(dir,{recursive:true});
console.log(dir);
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
try{
  const p=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  const error=e=>{errors.push(String(e));console.error(String(e).slice(0,1000))};
  p.on('pageerror',error);
  p.on('console',m=>{if(m.type()==='error')error(m.text())});
  const snap=async id=>{
    await p.waitForTimeout(900);
    await p.screenshot({path:dir+'/'+id+'.jpg',quality:91});
    console.log(id);
  };
  const url=new URL(process.argv[2]||'http://localhost:5293/');
  url.search='mode=guide&layer=off&season=autumn&quality=high';
  await p.goto(url.href,{waitUntil:'commit'});
  await p.waitForFunction(()=>window.__dgy&&document.querySelector('#loading').hidden,null,{timeout:150000});
  const heights=await p.evaluate(()=>{
    const d=window.__dgy; d.guide.pause();
    return [[0,76],[-58,56],[98,70],[0,160]].map(([x,z])=>d.roofHeight(x,z));
  });
  console.log('roof',heights);
  assert(heights[0]>3&&heights[1]>3&&heights[2]===0&&heights[3]===0);
  assert.equal(await p.evaluate(()=>window.__dgy.season),'autumn');
  await p.click('#b-settings');await snap('settings');
  await p.click('#volume');
  for(const [id,season] of Object.entries({xiaoxiang:'autumn',yihong:'spring',ouxiang:'summer',tubi:'autumn',longcui:'winter',paifang:'winter'})){
    await p.selectOption('#theme',id);
    assert.equal(await p.evaluate(()=>window.__dgy.season),season);
    await snap(id); await p.click('#b-settings');
  }
  await p.selectOption('#light','昼');
  const pos=()=>p.evaluate(()=>window.__dgy.camera.position.toArray());
  for(const tower of ['daguan','hanfang','zhuijin']){
    await p.selectOption('#gallery',tower);
    await snap(tower);
    const at=await pos();
    await p.keyboard.down('d');await p.waitForTimeout(750);await p.keyboard.up('d');
    const end=await pos();
    assert(Math.hypot(end[0]-at[0],end[2]-at[2])>.3);
    assert(Math.abs(end[1]-at[1])<.02);
    await p.click('#descend');
    assert((await pos())[1]<at[1]-3);
    await p.click('#b-settings');
  }
  await p.selectOption('#quality','ultra');await p.selectOption('#light','昼');
  await p.selectOption('#season','spring');
  await p.click('#take-photo');await snap('photo');
  await p.check('#blur');await snap('depth');
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#save-shot')]);
  assert(download.suggestedFilename().endsWith('.png'));
  assert((await stat(await download.path())).size>100000);
  await p.click('#clear-lens');await snap('clean');
  await p.click('#finder');await p.click('#leave-lens');
  await p.click('#b-settings');await p.selectOption('#quality','mid');
  await p.click('#return-garden');
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await p.setViewportSize({width:390,height:844});
  await snap('phone');await p.click('#b-settings');await snap('mobile-settings');
  await p.click('#return-garden');
  await p.evaluate(()=>window.__dgy.setWalkPose(0,2.42,159,0,2.42,140));
  const pad=await p.locator('#walkpad').boundingBox();
  assert(pad && await p.evaluate(()=>matchMedia('(pointer:coarse)').matches));
  const touch=(type,dy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:
    type==='touchEnd'?[]:[{x:pad.x+pad.width/2,y:pad.y+pad.height/2+dy}]});
  const start=await pos();
  await touch('touchStart',0);await touch('touchMove',-33);
  await p.waitForTimeout(750);await touch('touchEnd');
  const stop=await pos();
  assert(Math.hypot(start[0]-stop[0],start[2]-stop[2])>.12,'joystick did not advance');
  await p.waitForTimeout(300);
  const still=await pos();
  assert(Math.hypot(still[0]-stop[0],still[2]-stop[2])<.01,'joystick drifted');
  await p.click('#b-guide');
  const result=await p.evaluate(async()=>{
    const d=window.__dgy;d.setQuality('high');d.guide.seek(72);
    const times=[];let start=performance.now(),last=start;
    while(performance.now()-start<6000){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const now=performance.now();times.push(now-last);last=now;
    }
    times.sort((a,b)=>a-b);
    return {frames:times.length,median:times[Math.floor(times.length*.5)],p95:times[Math.floor(times.length*.95)],worst:times.at(-1),distance:d.guide.distance,resources:d.renderer.info.memory};
  });
  console.log(result);
  await writeFile(dir+'/review.json',JSON.stringify({heights,result,errors},null,2));
  assert(result.distance>72);assert.deepEqual(errors,[]);
}finally{await browser.close()}
