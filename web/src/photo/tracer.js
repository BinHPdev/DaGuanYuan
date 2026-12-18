import * as GL from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import * as T from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/worker';
import workerURL from 'three-mesh-bvh/src/workers/generateMeshBVH.bundled.worker.js?url';
import { convert, distantLayer } from './convert.js';
import { finish } from './denoise.js';

const POOL_SLOTS=131072;

// Vite moves optimized modules away from their relative worker URLs.
class PhotoWorker extends GenerateMeshBVHWorker {
  getWorker() { return new Worker(workerURL,{type:'module'}); }
}

// Bake sky.js itself in linear light. WebGL row zero is the south pole,
// matching the tracer's v = 1 - acos(y)/PI without a second vertical flip.
function dome({scene,renderer,camera,backdrop}) {
  // Render the actual dome, plain and alpha-cut ridges together. Keep city
  // meshes in the BVH, but don't relight the distant painted horizon.
  const layers=new GL.Scene();
  const live=scene.getObjectByName('sky');
  const skyMesh=new GL.Mesh(live.geometry,live.material);
  skyMesh.position.copy(camera.position);
  skyMesh.renderOrder=live.renderOrder;
  skyMesh.frustumCulled=false;
  layers.add(skyMesh);
  if(backdrop.visible) for(const o of backdrop.children) {
    if(!o.visible || !distantLayer(o,backdrop)) continue;
    const mesh=new GL.Mesh(o.geometry,o.material);
    mesh.matrixAutoUpdate=false;
    mesh.matrix.copy(o.matrixWorld);
    mesh.renderOrder=o.renderOrder;
    layers.add(mesh);
  }
  const cube=new GL.WebGLCubeRenderTarget(768,{type:GL.HalfFloatType,generateMipmaps:false});
  const probe=new GL.CubeCamera(.1,4000,cube);
  probe.position.copy(camera.position);
  const w=2048,h=1024, pixels=new Uint16Array(w*h*4);
  const target=new GL.WebGLRenderTarget(w,h,{type:GL.HalfFloatType,depthBuffer:false});
  const quad=new FullScreenQuad(new GL.ShaderMaterial({
    uniforms:{panorama:{value:cube.texture}},toneMapped:false,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 coord;
      uniform samplerCube panorama;
      void main(){
        vec2 a=(coord-.5)*vec2(6.283185307,3.141592654);
        vec3 d=vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
        gl_FragColor=textureCube(panorama,d);
      }`
  }));
  const prev=renderer.getRenderTarget(), shadows=renderer.shadowMap.enabled;
  try {
    renderer.shadowMap.enabled=false;
    probe.update(renderer,layers);
    renderer.setRenderTarget(target);
    quad.render(renderer);
    renderer.readRenderTargetPixels(target,0,0,w,h,pixels);
    if(!pixels[3]) throw Error('天穹烘焙失败');
  } finally {
    renderer.setRenderTarget(prev);
    renderer.shadowMap.enabled=shadows;
    quad.material.dispose();
    quad.dispose();
    target.dispose();
    cube.dispose();
  }
  return new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType);
}

async function sky(ctx) {
  const src=await new HDRLoader().setDataType(T.FloatType)
    .loadAsync(import.meta.env.BASE_URL+'hdri/'+ctx.hdriId()+'_1k.hdr');
  const {width:w,height:h,data}=src.image, sun=ctx.sunDir();
  const luminance=i=>.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
  let peak=0, sum=0, weight=0;
  const samples=[];
  for(let i=0;i<w*h*2;i+=4) {
    if(luminance(i)>luminance(peak)) peak=i;
    if(i%8===0 && Math.floor(i/(4*w))%2===0) samples.push(luminance(i));
  }
  samples.sort((a,b)=>a-b);
  const cap=Math.min(samples[samples.length>>1]*20,samples[Math.floor(samples.length*.997)]);
  // Match sky.js. Direct sunlight is sampled separately from the clipped sky.
  for(let y=0;y<h/2;y++) {
    const k=Math.sin(2*Math.PI*(y+.5)/h);
    for(let x=0;x<w;x++) {
      sum+=Math.min(cap,luminance(4*(y*w+x)))*k;
      weight+=k;
    }
  }
  const t=ctx.TIMES[ctx.timeIdx];
  const ground=new T.Color(t.ground).multiplyScalar(t.sky+(t.bounceInt ?? t.int)*sun.y/Math.PI).toArray();
  const scale=t.sky*weight/Math.max(sum,1e-6);
  const shift=Math.round((.5+Math.atan2(sun.z,sun.x)/(2*Math.PI))*w-(peak/4%w)-.5);
  const half=new Uint16Array(data.length);
  const fill=t.fill ? new T.Color(t.fill[0]).multiplyScalar(t.fill[1]/Math.PI).toArray() : [0,0,0];
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const i=4*(y*w+x), j=4*(y*w+T.MathUtils.euclideanModulo(x+shift,w));
    const k=scale*Math.min(1,cap/Math.max(1e-8,luminance(i)));
    const blend=T.MathUtils.clamp(((y+.5)/h-.5)*Math.PI/.12,0,1);
    for(let c=0;c<3;c++) half[j+c]=T.DataUtils.toHalfFloat(T.MathUtils.lerp(data[i+c]*k+fill[c],ground[c],blend));
    half[j+3]=0x3c00;
  }
  src.dispose();
  const background=dome(ctx);
  const environment=new T.DataTexture(half,w,h,T.RGBAFormat,T.HalfFloatType);
  environment.flipY=src.flipY;
  for(const map of [environment,background]) {
    map.mapping=T.EquirectangularReflectionMapping;
    map.wrapS=T.RepeatWrapping;
    map.magFilter=map.minFilter=T.LinearFilter;
    map.needsUpdate=true;
  }
  return {environment,background};
}

export async function setup(ctx, canvas, progress) {
  if (!navigator.gpu) throw Error('此浏览器没有 WebGPU，请用支持 WebGPU 的 Chrome 打开本地或 HTTPS 页面。');
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if (!adapter) throw Error('找不到 WebGPU 适配器，请检查显卡和 Chrome 硬件加速。');
  const {maxStorageBufferBindingSize,maxBufferSize}=adapter.limits;
  const renderer=new T.WebGPURenderer({canvas,powerPreference:'high-performance',trackTimestamp:true,
    requiredLimits:{maxStorageBufferBindingSize,maxBufferSize}});
  let tracer, map, world, origin, direction, error, cache, target;
  const camera=ctx.camera.clone();
  const dispose=()=>{
    target?.dispose();
    tracer?.dispose();
    world?.dispose();
    map?.environment.dispose();
    if(map && map.background!==map.environment) map.background.dispose();
    return renderer.dispose();
  };
  let samplingStart;
  try {
    await renderer.init();
    if (!renderer.backend.isWebGPUBackend) throw Error('WebGPU 初始化失败，无法光追出片。');
    const device=renderer.backend.device;
    device.addEventListener('uncapturederror',e=>{ error=new Error(e.error.message); });
    device.lost.then(info=>{error=new Error('WebGPU 设备丢失 '+info.message);});
    renderer.toneMapping=T.AgXToneMapping;
    renderer.toneMappingExposure=ctx.exposure();
    map=await sky(ctx);
    tracer=new WebGPUPathTracer(renderer);
    Object.assign(tracer,{maxBounces:8,maxTransparentBounces:6,filterGlossyFactor:.5,
      clampIndirect:8,clampDirect:40,adaptiveFrameBudget:false,renderToCanvas:false,minSamples:0,stableNoise:true,renderScale:1,renderDelay:0,
      dynamicLowRes:false,fadeDuration:0,multipleImportanceSampling:true});
    // 0.0.31 wavefront normally shrinks seven storage buffers as pixels
    // finish, then grows them again on every camera reset. Keep a bounded
    // working set and let the pixel queue feed it until all pixels finish.
    const backend=tracer._pathTracer;
    if(typeof backend?._getRequestedSlotCount==='function') {
      const slots=backend._getRequestedSlotCount.bind(backend);
      backend._getRequestedSlotCount=()=>slots(POOL_SLOTS);
    }
    tracer.setBVHWorker(PhotoWorker);
    tracer.addEventListener('progress',e=>{
      if(e.stage==='rendering') samplingStart ??= performance.now();
      else progress(e);
    });
  } catch(e) { await dispose(); throw e; }

  async function run(opts, output, signal, median, fixedGain) {
    const {width,height,samples,pose,strength,waterRegion,deadline}=opts;
    const key=JSON.stringify([width,height,samples,pose]);
    if (cache?.key===key) {
      progress({stage:'denoising',samples:{avg:samples},stats:cache.stats});
      return {...finish(ctx,cache.pixels,output,strength,median,cache.gain,waterRegion),rawGain:cache.rawGain,stats:cache.stats,timeout:false};
    }
    cache=null;
    if(!target || target.width!==width || target.height!==height) {
      renderer.setSize(width,height,false);
      target ??= new T.RenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:false});
      target.setSize(width,height);
    }
    camera.copy(ctx.camera);
    camera.aspect=width/height;
    if (pose) {
      camera.position.fromArray(pose.position);
      camera.lookAt(...pose.target);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const view=camera.getWorldDirection(new T.Vector3());
    const rebuild=!world || origin.distanceTo(camera.position)>(pose ? 16 : 4) || view.dot(direction)<(pose ? .94 : .98) || world.aspect!==camera.aspect;
    if (rebuild) {
      progress({stage:'building'});
      const conversionStart=performance.now();
      const next=convert(ctx,camera,!!pose);
      next.stats.convertMs=Math.round(performance.now()-conversionStart);
      const t=ctx.TIMES[ctx.timeIdx];
      next.scene.background=map.background;
      next.scene.backgroundBlurriness=0;
      next.scene.environment=map.environment;
      next.scene.environmentIntensity=t.env ?? 1;
      const sun=new T.DirectionalLight(t.sun,t.int);
      sun.position.copy(ctx.sunDir()).multiplyScalar(100);
      next.scene.add(sun,sun.target);
      progress({stage:'building',stats:next.stats});
      const start=performance.now();
      try { await tracer.setScene(next.scene,camera); }
      catch(e) { next.dispose(); throw e; }
      next.stats.bvhMs=Math.round(performance.now()-start);
      world?.dispose();
      world=next;
      world.aspect=camera.aspect;
      origin=camera.position.clone();
      direction=view;
      console.info('[photo]',world.stats);
    }
    const stats={...world.stats,referenceMedian:median,...(rebuild ? {} : {bvhMs:0,convertMs:0})};
    progress({stage:'compiling',stats});
    signal.throwIfAborted();
    tracer.updateCamera(); // Includes reset() in 0.0.31.
    tracer.maxSamples=samples;
    tracer.frameBudget=Math.min(width*height*4,POOL_SLOTS*8);
    const queue=renderer.backend.device.queue;
    samplingStart=null;
    const start=performance.now();
    let preview=start, calls=0;
    while(!tracer.complete) {
      signal.throwIfAborted();
      if(error) throw error;
      tracer.renderSample();
      // A camera-only reset can stay in the rendering stage without a new event.
      if(!tracer.compiling) samplingStart ??= start;
      if(samplingStart==null) {
        if(performance.now()>=deadline) {
          stats.compileMs=Math.round(performance.now()-start);
          throw new DOMException('编译超时，尚无累积采样','TimeoutError');
        }
        // Compilation is async. Yield to browser tasks even with an empty queue.
        await new Promise(resolve=>setTimeout(resolve,12));
        continue;
      }
      if(!calls) progress({stage:'rendering',samples:{avg:0}});
      calls++;
      await queue.onSubmittedWorkDone();
      const now=performance.now();
      if(now>=deadline || tracer.complete) break;
      if(!pose && now-preview>=1500) {
        preview=now;
        const counts=await tracer.getSampleCountsAsync();
        progress({stage:'rendering',samples:counts});
        if(!tracer.complete) tracer.renderTo();
      }
    }
    const counts=await tracer.getSampleCountsAsync();
    const timeout=counts.finished<1;
    const readStart=performance.now();
    const {width:aw,height:ah,pageCount:depth,placements}=tracer.textureAtlas;
    const uniqueTextures=new Set(tracer.getShadingModel().textures.map(t=>t.source.uuid)).size;
    Object.assign(stats,{compileMs:Math.round(samplingStart-start),samplingMs:Math.round(readStart-samplingStart),
      samplesPerSecond:counts.samplesPerSecond,actualSamples:counts.avg,renderCalls:calls,
      wallSamplesPerSecond:1000*counts.avg/Math.max(1,readStart-samplingStart),
      frameBudget:tracer.frameBudget,frameTime:tracer.frameTime,maxTransparentBounces:tracer.maxTransparentBounces,
      jsHeapBytes:performance.memory?.usedJSHeapSize ?? null,raySlots:tracer._pathTracer?.rayCount,
      textureAtlas:{width:aw,height:ah,depth,uniqueTextures,entries:placements.length}});
    progress({stage:'denoising',samples:counts});
    await queue.onSubmittedWorkDone();
    tracer.renderTo(target,{output:'accumulated'});
    const pixels=await renderer.readRenderTargetPixelsAsync(target,0,0,width,height);
    await queue.onSubmittedWorkDone();
    signal.throwIfAborted();
    if(error) throw error;
    const result=finish(ctx,pixels,output,strength,median,fixedGain,waterRegion);
    stats.readbackDenoiseMs=Math.round(performance.now()-readStart);
    console.info('[photo] timings',stats);
    renderer.toneMappingExposure=ctx.exposure()*result.gain;
    if(!pose && !timeout) cache={key,pixels,gain:result.gain,rawGain:result.rawGain,stats};
    return {...result,stats,timeout};
  }
  return {run,dispose};
}
