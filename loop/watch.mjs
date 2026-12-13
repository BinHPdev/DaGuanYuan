// Coalesce builds. Poll only dist/index.html, whose bundle references change
// when Vite generates a new release. Never edit sources or create commits here.
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {preview} from '../web/node_modules/vite/dist/node/index.js';

const here = fileURLToPath(new URL('.',import.meta.url));
const web = fileURLToPath(new URL('../web/',import.meta.url));
const once = process.argv.includes('--once');
const ready = process.argv.includes('--next');
async function buildId() {
  try {
    return createHash('sha256').update(await readFile(web+'dist/index.html')).digest('hex');
  } catch(e) { if(e.code !== 'ENOENT') throw e; }
}
async function check(script,url,...flags) {
  return new Promise((resolve,reject)=>{
    const child = spawn(process.execPath,[here+script,url,...flags],{stdio:'inherit'});
    child.on('error',reject);
    child.on('exit',code=>resolve(code===0));
  });
}
await mkdir(here+'runs',{recursive:true});
let previous = ready ? await buildId() : null;
if (ready) console.log('等待下一次构建');
do {
  const id = await buildId();
  if (id && id !== previous) {
    await delay(1500);
    if (await buildId() !== id) continue;
    previous = id;
    const server = await preview({root:web,configFile:false,preview:{host:'127.0.0.1',port:5397,open:false}});
    try {
      const url = server.resolvedUrls.local[0];
      const guide = await check('guide.mjs',url);
      const people = await check('encounters.mjs',url);
      const craft=process.argv.includes('--craft');
      const geometry=craft ? await check('bridge-geometry.mjs',url) : undefined;
      const bridges=craft ? await check('bridges.mjs',url) : undefined;
      const groves=craft ? await check('groves.mjs',url) : undefined;
      const experience=craft ? await check('experience.mjs',url) : undefined;
      const inside=craft ? await check('inside.mjs',url) : undefined;
      const images=craft ? await check('run.mjs','--url',url,'--craft','--diff','latest','--tag','craft') : undefined;
      const status = {date:new Date().toISOString(),build:id,guide,people,geometry,bridges,groves,experience,inside,images,changedDuringRun:id !== await buildId()};
      console.log(status);
      await writeFile(here+'runs/latest-check.json',JSON.stringify(status,null,2));
      if (once && (!guide || !people || geometry===false || bridges===false || groves===false || experience===false || inside===false || images===false || status.changedDuringRun)) process.exitCode=1;
    } finally { await server.close(); }
  } else if (once) throw new Error('先在 web 下运行 npm run build');
  if (!once) await delay(10000);
} while(!once);
