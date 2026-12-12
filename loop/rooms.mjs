// Standalone hall mockups for checking furniture scale and door clearances.
import {chromium} from '../web/node_modules/playwright/index.mjs';
import {mkdir} from 'node:fs/promises';
import {createServer} from '../web/node_modules/vite/dist/node/index.js';
import {fileURLToPath} from 'node:url';
const dir = new URL('./runs/rooms-'+Date.now()+'/',import.meta.url);
await mkdir(dir,{recursive:true});
console.log(fileURLToPath(dir));
const server = await createServer({
  root:fileURLToPath(new URL('../web/',import.meta.url)),
  cacheDir:'node_modules/.vite-rooms',
  optimizeDeps:{entries:['interiors-test.html']},
  server:{host:'127.0.0.1',port:5308},
});
await server.listen();
try {
  const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
  try {
    const page=await browser.newPage({viewport:{width:960,height:600}});
    const failures=[];
    await page.route('**/favicon.ico',route=>route.fulfill({status:204}));
    page.on('pageerror',error=>failures.push(error.message));
    page.on('response',res=>{if(res.status()>=400) failures.push(res.status()+' '+res.url())});
    page.on('console',m=>{if(m.type()==='error'||m.text().includes('interior model failed')) console.error(m.text().slice(0,200))});
    await page.goto(new URL('/interiors-test.html',server.resolvedUrls.local[0]).href);
    await page.waitForFunction(()=>window.__it?.ready,null,{timeout:150000});
    if(failures.length) throw new Error(failures.join('\n'));
    for(const id of ['xiaoxiang','daoxiang','yihong','hengwu','qiushuang','zhengdian']){
      await page.evaluate(id=>window.__it.view(id,'in'),id);
      await page.waitForTimeout(300);
      await page.screenshot({path:fileURLToPath(new URL(id+'.jpg',dir)),quality:90});
    }
  } finally {await browser.close()}
} finally {await server.close()}
