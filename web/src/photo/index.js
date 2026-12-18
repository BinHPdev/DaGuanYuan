import { setup } from './tracer.js';
import { poseAt } from './sequence.js';

let session, context, last={active:false};
const stages={building:'构建场景与 BVH',compiling:'编译光追内核',rendering:'路径追踪',denoising:'降噪与调色',timeout:'超时，已保留当前结果',complete:'出片完成',error:'失败'};
const api={enter:opts=>enter(context,opts),exit,renderStill,state,pose:opts=>poseAt(context.walkMap,opts)};
export function bindPhoto(ctx) { context=ctx; return api; }
export function state() {
  if (!session) return last;
  const {status,started}=session;
  return {...status,elapsedMs:status.elapsedMs ?? Math.round(performance.now()-started)};
}

function settings(opts={},prev={}) {
  const size=opts.size ?? (opts.width || opts.height ? null : prev.size);
  const match=size && /^(\d+)[x×](\d+)$/i.exec(size);
  if(size && !match) throw Error('分辨率格式应为 1280x720');
  const width=+(match?.[1] ?? opts.width ?? innerWidth);
  const height=+(match?.[2] ?? opts.height ?? innerHeight);
  const samples=+(opts.samples ?? prev.samples ?? 128);
  const strength=+(opts.strength ?? prev.strength ?? .75);
  if (![width,height,samples].every(v=>Number.isSafeInteger(v)&&v>0) || !(strength>=0 && strength<=1))
    throw Error('尺寸和采样数必须为正整数，降噪强度须在 0–1 之间');
  return {width,height,samples,strength,size:size || (opts.width || opts.height ? width+'x'+height : ''),
    timeoutMs:opts.timeoutMs ?? null,waterRegion:opts.waterRegion ?? null,sequence:opts.sequence ?? null};
}

function overlay(s) {
  const root=document.createElement('div');
  root.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#121410;color:#fff;font:14px system-ui;display:grid;place-items:center';
  root.innerHTML=`<canvas></canvas><canvas hidden></canvas>
    <div style="position:absolute;bottom:18px;background:#171b17ed;padding:12px;display:flex;align-items:center;flex-wrap:wrap;gap:10px;border-radius:8px">
    <span></span><label>采样 <select></select></label>
    <label>分辨率 <select></select></label>
    <label>降噪 <input type="range" min="0" max="1" step=".05"></label>
    <button disabled>保存原始 PNG</button><button disabled>保存降噪 PNG</button>
    <button>返回游园</button></div>`;
  document.body.append(root);
  const [canvas,output]=root.querySelectorAll('canvas');
  for(const c of [canvas,output]) c.style.cssText='width:100%;height:100%;object-fit:contain;position:absolute;inset:0;pointer-events:none';
  const [samples,size]=root.querySelectorAll('select'), strength=root.querySelector('input');
  const [raw,filtered,back]=root.querySelectorAll('button');
  function sync(opts) {
    for (const [el,values,value] of [[samples,[32,64,128,256,512],opts.samples],[size,['','1280x720','1920x1080'],opts.size]]) {
      el.replaceChildren(...[...new Set([...values,value])].map(v=>new Option(v || '跟随窗口',v,false,v===value)));
    }
    strength.value=opts.strength;
    if(output.width!==opts.width) output.width=opts.width;
    if(output.height!==opts.height) output.height=opts.height;
    output.hidden=true;
    raw.disabled=filtered.disabled=true;
  }
  const update=()=> {
    const st=state();
    root.querySelector('span').textContent=st.error || `${stages[st.stage]} · ${st.samples.toFixed(1)}/${st.target} · ${(st.elapsedMs/1000).toFixed(1)} 秒 · ${st.sps.toFixed(2)} 采样/秒`;
  };
  function save(url) {
    const a=document.createElement('a');
    a.href=url;
    a.download='大观园-'+(url===s.result.raw?'原始':'降噪')+'.png';
    a.click();
  }
  raw.onclick=()=>save(s.result.raw);
  filtered.onclick=()=>save(s.result.denoised);
  back.onclick=exit;
  const change=async()=>{
    try { await renderStill({samples:+samples.value,size:size.value,strength:+strength.value}); }
    catch(e) { if(e.name!=='AbortError') throw e; }
  };
  samples.onchange=size.onchange=strength.onchange=change;
  const resize=()=>{ if(!size.value) change(); };
  window.addEventListener('resize',resize);
  const timer=setInterval(update,250);
  return {canvas,output,sync,done(){
    output.hidden=!!s.opts.sequence;
    raw.disabled=filtered.disabled=false;
    update();
  },remove(){
    clearInterval(timer);
    window.removeEventListener('resize',resize);
    root.remove();
  }};
}

export async function enter(ctx,opts={}) {
  if (!ctx) throw Error('请先调用 __dgy.photoLoad()');
  bindPhoto(ctx);
  if (session) { await renderStill(opts); return api; }
  const initial=settings(opts);
  const s={ctx,median:ctx.median,started:performance.now(),display:ctx.renderer.domElement.style.display,
    status:{active:true,stage:'building',samples:0,target:initial.samples,sps:0}};
  session=s;
  ctx.setPaused(true);
  ctx.renderer.domElement.style.display='none';
  try {
    s.ui=overlay(s);
    s.ui.sync(initial);
    s.ready=setup(ctx,s.ui.canvas,({stage,samples,stats})=>{
      if (stats) s.status.stats=stats;
      if (s.status.stage==='complete') return;
      s.status.stage=stage;
      if(samples) {
        s.status.samples=samples.avg;
        s.status.sps=samples.samplesPerSecond ?? s.status.sps;
      }
    });
    s.engine=await s.ready;
    if(session!==s) { await s.engine.dispose(); return api; }
    if (!s.job) start(s,initial);
    return api;
  } catch(e) {
    if(session===s) {
      exit();
      const message='光追出片失败：'+e.message;
      Object.assign(last,{stage:'error',error:message});
      const notice=document.createElement('div');
      notice.setAttribute('role','alert');
      notice.style.cssText='position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#171b17ed;color:white;font:14px system-ui;padding:12px;border-radius:8px;pointer-events:none';
      notice.textContent=message;
      document.body.append(notice);
      alert(message);
      setTimeout(()=>notice.remove(),5000);
    }
    throw e;
  }
}

function start(s,opts) {
  const previous=s.job, controller=new AbortController();
  s.controller?.abort();
  s.controller=controller;
  s.opts=opts;
  s.result=null;
  s.ui.sync(opts);
  s.job=(async()=>{
    if(previous) {
      await Promise.allSettled([previous]); // preceding job reports errors to its own caller
      s.started=performance.now();
    }
    controller.signal.throwIfAborted();
    s.status={active:true,stage:'building',samples:0,target:opts.samples,sps:0};
    const pose=opts.sequence && poseAt(s.ctx.walkMap,opts.sequence);
    // Preserve absolute sequence exposure across camera cuts and fresh sessions.
    const locked=opts.sequence?.exposure;
    const fixedGain=opts.sequence ? s.gain ?? (locked>0 ? locked/s.ctx.exposure() : undefined) : undefined;
    const result=await s.engine.run({...opts,pose,deadline:s.started+(opts.timeoutMs ?? Infinity)},
      s.ui.output,controller.signal,s.median,fixedGain);
    controller.signal.throwIfAborted();
    if(opts.sequence) {
      s.gain=result.gain;
      s.rawGain ??= opts.sequence.rawGain ?? result.rawGain;
      result.rawGain=s.rawGain;
    }
    const elapsedMs=Math.round(performance.now()-s.started);
    s.result={...result,exposure:s.ctx.exposure()*result.gain,elapsedMs,samples:result.stats.actualSamples,width:opts.width,height:opts.height};
    Object.assign(s.status,{stage:result.timeout?'timeout':'complete',elapsedMs,stats:result.stats,gain:result.gain,rawGain:result.rawGain});
    s.ui.done();
    return s.result;
  })();
  s.job.catch(e=>{
    if(e.name!=='AbortError') {
      console.error('[photo]',e);
      if(s.controller!==controller) return;
      s.status.stage='error';
      s.status.error=e.message;
    }
  });
}

export async function renderStill(opts={}) {
  if(!session) await enter(context,opts);
  const s=session;
  if(!s) throw new DOMException('已返回游园','AbortError');
  await s.ready;
  if(session!==s) throw new DOMException('已返回游园','AbortError');
  const config=settings(opts,s.opts);
  if(s.result?.timeout || JSON.stringify(config)!==JSON.stringify(s.opts)) start(s,config);
  const result=await s.job;
  const filtered=opts.denoise!==false;
  const levels=filtered ? result.levels : result.rawLevels;
  return {...result,png:filtered?result.denoised:result.raw,denoise:filtered,
    ...levels,p50Delta:levels.p50-result.stats.referenceMedian};
}

export function exit() {
  const s=session;
  if(!s) return;
  last={...state(),active:false};
  session=null;
  s.controller?.abort();
  s.ui?.remove();
  s.ctx.renderer.domElement.style.display=s.display;
  s.ctx.setPaused(false);
  s.ctx.onExit();
  if(s.engine) return Promise.allSettled([s.job]).then(()=>s.engine.dispose());
}
