// node loop/encounters.mjs [url] [rounds] — repeatable first-person visual regression loop.
import { chromium } from '../web/node_modules/playwright/index.mjs';
import { stories } from '../web/src/stories.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const base = fileURLToPath(new URL('./runs/',import.meta.url));
const url = process.argv[2] || 'http://localhost:5173/';
const rounds = Number(process.argv[3] || 1);
assert(Number.isInteger(rounds) && rounds >= 1 && rounds <= 20);
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
try {
  for (let round = 0; round < rounds; round++) {
    const path = base + 'people-' + Date.now();
    await mkdir(path,{recursive:true});
    console.log(path);
    const p = await browser.newPage({viewport:{width:1440,height:900}});
    const errors = [], shots = [];
    const error = msg => { errors.push(msg); console.error(msg.slice(0,600)); };
    p.on('pageerror',e=>error(e.stack));
    p.on('console',m=>{ if(m.type()==='error') error(m.text()); });
    p.on('response',r=>{ if(r.status()>=400) error(r.url()); });
    const shot = async id => {
      await p.waitForTimeout(500);
      await p.screenshot({path:path+'/'+id+'.jpg',quality:88});
      shots.push(id);
    };
    const click = selector => p.locator(selector).first().click({timeout:8000});
    try {
      await p.goto(url,{waitUntil:'commit',timeout:120000});
      await p.waitForFunction(()=>window.__dgy?.people && document.querySelector('#loading').hidden,null,{timeout:180000});
      await click('#b-walk');
      await shot('start');
      const pos = () => p.evaluate(()=>window.__dgy.camera.position.toArray());
      const before = await pos();
      await p.keyboard.down('w'); await p.waitForTimeout(850); await p.keyboard.up('w');
      const after = await pos();
      assert(Math.hypot(after[0]-before[0],after[2]-before[2])>0.05,'walking failed');
      for (const [id,story] of Object.entries(stories)) {
        await click('#b-people');
        await click('[data-person="'+id+'"]');
        await shot(id);
        console.log(id,await pos());
        assert((await p.textContent('#talk')).includes(story.name));
        await p.keyboard.press('e');
        await shot(id+'-talk');
        assert((await p.textContent('#encounter')).includes(story.greeting));
        await click('#encounter .option');
        await click('#encounter .option');
        assert((await p.textContent('#encounter')).includes(story.choices[0].follow[0].reply));
        await click('#encounter .leave');
      }
      for (const [layer,ids] of Object.entries({
        home:['baoyu_read','daiyu_read','baochai_fan','yahuan_tray','tanchun','miaoyu'],
        reading:['baoyu_read','daiyu_read'],flowers:['daiyu_burial','baochai_fan'],visit:['jiamu','liulaolao'],
        society:['tanchun','baoyu_read'],moon:['xiangyun','daiyu_read'],
        feast:['xifeng','liulaolao'],tea:['miaoyu','jiamu']
      })) {
        await click('#b-people');
        await p.selectOption('#people-layer',layer);
        assert.equal(await p.locator('[data-person]').count(),ids.length);
        await shot(layer+'-menu');
        for (const id of ids) {
          await click('[data-person="'+id+'"]');
          await shot(layer+'-'+id);
          if (!['home','flowers'].includes(layer)) assert(await p.isVisible('#scene-line'));
          assert((await p.textContent('#talk')).includes(id === 'daiyu_read' ? '黛玉' : stories[id].name));
          await click('#talk');
          await click('#encounter .option');
          if (layer === 'feast' || layer === 'tea') {
            const partner = ids.find(other => other !== id);
            await click('[data-partner="' + partner + '"]');
            assert.equal(await p.textContent('#enc-title'),stories[partner].name);
          }
          await click('#encounter .leave');
          await click('#b-people');
        }
        await click('#encounter .leave');
      }
      await click('#b-people'); await p.selectOption('#people-layer','off'); await click('#encounter .leave');
      await shot('empty');
      assert(await p.isHidden('#talk'));
      assert(await p.evaluate(()=>window.__dgy.scene.getObjectByName('props').children.filter(o=>o.getObjectByProperty('isSkinnedMesh',true)).every(o=>!o.visible)));
      assert(await p.evaluate(()=>{
        const props=window.__dgy.scene.getObjectByName('props').children.filter(o=>o.name.startsWith('chapter-'));
        return props.length>0 && props.every(o=>!o.visible);
      }),'chapter props still visible');
      await p.setViewportSize({width:390,height:844});
      await click('#b-people'); await p.selectOption('#people-layer','scenes'); await click('[data-person="baoyu_read"]');
      await click('#talk'); await shot('mobile');
      await click('#encounter .leave');
      assert.equal(errors.length,0);
    } catch (e) {
      error(String(e)); await shot('failure'); process.exitCode = 1;
    } finally {
      await writeFile(path+'/manifest.json',JSON.stringify({url,shots,errors},null,2));
      await writeFile(path+'/report.html','<meta charset="utf-8"><title>园中人物</title><style>body{background:#132220;color:linen}img{max-width:100%;max-height:85vh}</style>'+shots.map(id=>'<h2>'+id+'</h2><img src="'+id+'.jpg">').join(''));
      await p.close();
    }
    if (errors.length) break;
  }
} finally { await browser.close(); }
