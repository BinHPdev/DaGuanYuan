// Exercise the actual camera, controls and loaded assets, not an isolated room mock.
import {chromium} from '../web/node_modules/playwright/index.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('./runs/inside-'+Date.now(),import.meta.url));
await mkdir(dir,{recursive:true});
console.log(dir);
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
const p=await browser.newPage({viewport:{width:1280,height:800}});
const errors=[],rooms={},stairs={},episodes={};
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
  await p.click('#restore-hud');
  await p.click('#b-settings');
  await p.selectOption('#room','xiaoxiang');
  await p.waitForTimeout(600);
  const ids=await p.evaluate(()=>Object.keys(window.__dgy.rooms));
  console.log(ids);
  for(const id of ids){
    await p.selectOption('#destinations','room-'+id);
    await snap(id);
    const state=await p.evaluate(()=>{
      const {camera,collide,walkMap,clearOfFurniture,stats}=window.__dgy;
      const {x,y,z}=camera.position, [a,b]=collide(x,z,.33);
      return {floor:walkMap.floor(x,z),eye:y,obstacle:!clearOfFurniture(x,y-1.6,z),wall:Math.hypot(x-a,z-b),luma:stats().p50};
    });
    rooms[id]=state;console.log(id,JSON.stringify(state));
  }
  for(const id of ['daguan','hanfang','zhuijin']){
    await p.click('#b-settings');await p.selectOption('#gallery',id+'-foot');await snap(id+'-foot');
    const climb=await p.evaluate(async id=>{
      const d=window.__dgy,level=d.galleries.get(id),s=level.stair;
      const at=()=>{const v=d.camera.position.clone().applyMatrix4(level.local);return [s.sign*v.x,v.y,v.z]};
      const path=[at()];
      async function move(code,k,target){
        const dir=Math.sign(target-at()[k]);
        const press=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}));
        press('keydown','ShiftLeft');press('keydown',code);
        const start=performance.now();
        while((target-at()[k])*dir>.075&&performance.now()-start<4200)
          await new Promise(requestAnimationFrame);
        press('keyup',code);press('keyup','ShiftLeft');
        path.push(at());
        return Math.abs(at()[k]-target)<.32;
      }
      const left=s.sign===1?'KeyA':'KeyD',right=s.sign===1?'KeyD':'KeyA';
      const up=[['KeyW',2,s.back-.78],[left,0,s.b],['KeyS',2,s.front+.76],[left,0,s.half+.27]];
      const down=[[right,0,s.b],['KeyW',2,s.back-.78],[right,0,s.a],['KeyS',2,s.front+1.16]];
      for(const step of [...up,...down])if(!await move(...step))break;
      return {path,level:d.gallery,y:level.y};
    },id);
    stairs[id]=climb;
    console.log(id,JSON.stringify(climb));
    await snap(id+'-return');
    if(climb.path.length!==9||climb.level||Math.abs(climb.path[4][1]-climb.y-1.6)>.22||Math.abs(climb.path[8][1]-climb.path[0][1])>.23)error('stair '+id);
  }
  for(const id of ['feast','tea','moon','reading','society','flowers','visit']){
    await p.click('#b-settings');
    await p.selectOption('#episode',id);
    await snap(id);
    episodes[id]=await p.evaluate(()=>window.__dgy.stats());
    assert.equal(await p.evaluate(()=>window.__dgy.people.layer),id);
    assert(await p.isVisible('#talk'));
  }
  assert.equal(ids.length,19);
  assert(!Object.values(rooms).some(r=>r.wall>.01||r.obstacle||r.floor===null||r.luma<20));
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(dir+'/report.json',JSON.stringify({rooms,stairs,episodes,errors},null,2));
  await browser.close();
}
