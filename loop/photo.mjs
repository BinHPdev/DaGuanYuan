import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const argv=process.argv.slice(2);
if(argv.includes('-h') || argv.includes('--help')) {
  console.log(`用法  node loop/photo.mjs [--only id,id] [--size 1280x720] [--samples 128]
      node loop/photo.mjs --path 路线 [--fps 24] [--seconds 5] [--speed 1.5] [--keep 0|1，默认 0，设为 1 保留帧]
通用选项  --url 地址  --headed
序列默认 960x540、16 采样。单张超时 180 秒，保留 .partial.png。`);
  process.exit(0);
}
const {chromium}=await import('../web/node_modules/playwright/index.mjs');

const here=path.dirname(fileURLToPath(import.meta.url));
const cfg=JSON.parse(fs.readFileSync(path.join(here,'config.json'),'utf8'));
function arg(key,fallback) {
  const i=argv.indexOf('--'+key);
  if(i<0) return fallback;
  if(!argv[i+1] || argv[i+1].startsWith('--')) throw Error('--'+key+' 缺少参数');
  return argv[i+1];
}
const root=path.join(here,'photo');
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const dir=path.join(root,stamp),frames=path.join(dir,'frames');
const manifest={stamp,load1:os.loadavg()[0],shots:[],errors:[]};
const record=e=>{
  const message=e.stack || String(e);
  console.error(message);
  manifest.errors.push(message);
};
const flush=()=>fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2));
function storage() {
  const {bavail,bsize}=fs.statfsSync(root);
  if(bavail*bsize<15e9) throw Error('磁盘剩余不足 15 GB，停止出片');
}
async function position(page,v) {
  const res=await page.evaluate(async v=>{
    const d = window.__dgy; const V = d.camera.position.constructor;
    // time of day
    let timeOk = true;
    if (v.time !== undefined) {
      if (typeof v.time === 'number') d.applyTime(v.time);
      else if (d.setTimeByName) timeOk = d.setTimeByName(v.time) !== false;
      else timeOk = false;
    } else d.applyTime(0);
    await d.skyReady;
    if (v.walk) {
      d.setMode('walk');
      const [x, eye, z] = v.pos, [tx, ty, tz] = v.target;
      for (let step = 0; step <= 20; step++) {
        const [px, pz] = d.collide(x, z + step, 0.33);
        const floor = d.walkMap.floor(px, pz);
        if (!Number.isFinite(floor)) continue;
        if (v.id === 'w_yihong_court' && d.roofHeight(px, pz) > floor + eye) continue;
        if (v.id === 'w_daoxiang' && Math.hypot(px - x, pz - z - step) > 0.001) continue;
        d.setWalkPose(px, floor + eye, pz, tx, floor + ty, tz);
        return { ok: true, timeOk, landing: [px, floor, pz] };
      }
      return { ok: false, why: '沿 +z 搜索 20 m 后仍无可走落点' };
    }
    d.setMode('orbit');
    let f;
    if (v.place) { const p = d.PLACE[v.place]; if (!p) return { ok: false, why: 'unknown place ' + v.place }; f = d.viewFor(p, v.dist); }
    else f = { pos: new V(...v.pos), target: new V(...v.target) };
    d.flyTo(f, 0.01);
    return { ok: true, timeOk };
  },v);
  if(!res.ok || !res.timeOk) throw Error(res.why || '时辰不可用');
  await page.waitForTimeout(cfg.settleMs);
}

let browser;
try {
  fs.mkdirSync(dir,{recursive:true});
  storage();
  const runs=fs.readdirSync(root,{withFileTypes:true})
    .filter(d=>d.isDirectory() && /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/.test(d.name))
    .map(d=>d.name).sort().reverse();
  for(const old of runs.slice(2)) fs.rmSync(path.join(root,old),{recursive:true});
  const route=arg('path'),fps=+arg('fps',24),seconds=+arg('seconds',5),speed=+arg('speed',1.5);
  const samples=+arg('samples',route?16:128),size=arg('size',route?'960x540':'1280x720');
  const keep=arg('keep','0');
  if(!['0','1'].includes(keep)) throw Error('--keep 只能为 0 或 1');
  const ids=arg('only')?.split(',');
  if(![fps,seconds,speed,samples].every(n=>Number.isFinite(n)&&n>0) || !Number.isInteger(samples) ||
     !/^([1-9]\d*)x([1-9]\d*)$/.test(size)) throw Error('请检查采样数、分辨率和序列参数');
  if(route && ids) throw Error('--only 与 --path 不能同时指定');
  const views=ids ? ids.map(id=>{
    const v=cfg.viewpoints.find(v=>v.id===id);
    if(!v) throw Error('未知机位 '+id);
    return v;
  }) : cfg.viewpoints;
  const url=new URL(arg('url',cfg.url));
  url.searchParams.delete('photo');
  url.searchParams.set('people','0');
  Object.assign(manifest,{url:url.href,size,samples,route,fps,seconds,speed});
  browser=await chromium.launch({channel:'chrome',headless:!argv.includes('--headed'),
    args:['--enable-unsafe-webgpu','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:cfg.viewport});
  page.on('pageerror',record);
  page.on('console',m=>{
    if(m.type()==='error') record(m.text());
    if(m.text().startsWith('[photo] 20m meshes')) console.log(m.text());
    if(m.type()==='warning' && m.text().startsWith('[photo]')) console.warn(m.text());
  });
  page.on('response',r=>{if(r.status()>=400 && !/favicon/.test(r.url())) record('HTTP '+r.status()+' '+r.url());});
  page.on('requestfailed',r=>record(r.url()+' '+r.failure()?.errorText));
  await page.goto(url.href,{waitUntil:'commit',timeout:120000});
  if(!await page.evaluate(async()=>!!navigator.gpu && !!await navigator.gpu.requestAdapter()))
    throw Error('无可用 WebGPU 适配器，请使用 --headed 有头模式重试');
  let navigation=0;
  page.on('framenavigated',frame=>{ if(frame===page.mainFrame()) navigation++; });
  for(let attempt=0;attempt<2;attempt++) {
    await page.waitForFunction(()=>window.__dgy && document.getElementById('loading')?.hidden,null,{timeout:180000});
    const before=navigation;
    try {
      await page.evaluate(async()=>{await window.__dgy.photoLoad();});
      // Vite may schedule the reload just after the dynamic import resolves.
      await page.waitForTimeout(750);
      if(navigation===before && await page.evaluate(()=>!!window.__dgy?.photo)) break;
      throw Error('出片模块加载后页面已重载');
    } catch(e) {
      if(attempt || (navigation===before && !/context was destroyed|navigation|重载/i.test(e.message))) throw e;
      console.warn('检测到页面导航，等待就绪并重试 photoLoad');
    }
  }

  let materialSource;
  async function capture(id,sequence,waterRegion) {
    storage();
    const start=Date.now();
    waterRegion ??= id==='w_pond_bank' ? [.35,.72,.65,.28] : null;
    const result=await page.evaluate(async opts=>{
      const photo=window.__dgy.photo;
      const referenceP95=opts.sequence ? null : window.__dgy.stats().p95;
      let shot;
      try { shot=await photo.renderStill(opts); }
      catch(e) {
        if(e.name!=='TimeoutError') throw e;
        const {materials,...stats}=photo.state().stats ?? {};
        return {timeout:true,samples:0,error:e.message,...stats};
      }
      const {raw,denoised,stats,png,levels,denoise,...info}=shot;
      const {materials,...counts}=stats;
      if(referenceP95!=null) Object.assign(info,{referenceP95,p95Delta:info.p95-referenceP95});
      if(opts.sequence && counts.worldRebuilt===false) {
        delete counts.materialWarnings;
        delete counts.vegetationLOD;
      }
      return {raw:opts.sequence || info.timeout ? null : raw,denoised,...info,...counts};
    },{samples,size,denoise:true,sequence,timeoutMs:180000,waterRegion});
    const {raw,denoised,materialWarnings,vegetationLOD,...info}=result;
    // Reused sequence worlds share one diagnostic list in the manifest.
    if(!sequence || !materialSource || info.worldRebuilt) materialSource=id;
    const diagnostics=materialSource===id ? {materialWarnings,vegetationLOD} : {materialSource};
    const file=denoised ? (sequence?'frames/':'')+id+(info.timeout?'.partial.png':'.png') : null;
    const rawFile=raw ? id+'.raw.png' : undefined;
    const write=(file,url)=>fs.writeFileSync(path.join(dir,file),Buffer.from(url.split(',')[1],'base64'));
    if(denoised) write(file,denoised);
    if(raw) write(rawFile,raw);
    const totalMs=Date.now()-start;
    manifest.shots.push({id,file,rawFile,denoised:!!denoised,waterRegion,totalMs,load1:os.loadavg()[0],...diagnostics,...info});
    flush();
    console.log(id,{totalMs,...info});
    if(info.timeout) throw Error(info.error || '180 秒超时，已保存 '+file);
    return info.exposure;
  }

  if(route) {
    fs.mkdirSync(frames);
    // Flora LODs are compacted before rendering in the live scene. Refresh
    // the source snapshot at cuts, large turns and after sustained travel.
    let anchor,exposure;
    for(let frame=0;frame<Math.ceil(fps*seconds);frame++) {
      const sequence={path:route,frame,fps,speed,exposure,rawGain:manifest.shots[0]?.rawGain};
      const pose=await page.evaluate(opts=>window.__dgy.photo.pose(opts),sequence);
      const [x,,z]=pose.position, [tx,,tz]=pose.target;
      const yaw=Math.atan2(tx-x,tz-z);
      if(!anchor || Math.hypot(x-anchor.x,z-anchor.z)>16 || Math.cos(yaw-anchor.yaw)<.94) {
        await page.evaluate(async ({position,target})=>{
          const d=window.__dgy;
          await d.photo.exit();
          d.setWalkPose(...position,...target);
        },pose);
        await page.waitForTimeout(cfg.settleMs);
        anchor={x,z,yaw};
      }
      const level=await capture(String(frame).padStart(6,'0'),sequence);
      exposure ??= level;
    }
    await page.evaluate(()=>window.__dgy.photo.exit());
    execFileSync('/opt/homebrew/bin/ffmpeg',['-v','error','-framerate',String(fps),'-i',path.join(frames,'%06d.png'),
      '-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',path.join(dir,'route.mp4')]);
    manifest.video='route.mp4';
    manifest.framesKept=keep==='1';
    if(!manifest.framesKept) fs.rmSync(frames,{recursive:true});
  } else {
    for(const v of views) {
      try {
        await position(page,v);
        await capture(v.id,undefined,v.waterRegion);
      } catch(e) { record(v.id+' '+e.stack); }
      finally {
        await page.evaluate(()=>window.__dgy.photo.exit());
        flush();
      }
    }
  }
} catch(e) { record(e); }
finally {
  try { await browser?.close(); } catch(e) { record(e); }
  if(fs.existsSync(dir)) flush();
  console.log('输出目录',dir);
  if(manifest.errors.length) process.exitCode=1;
}
