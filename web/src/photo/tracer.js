import * as GL from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import * as T from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/worker';
import workerURL from 'three-mesh-bvh/src/workers/generateMeshBVH.bundled.worker.js?url';
import { convert, distantLayer } from './convert.js';
import { readGuides, haze } from './guides.js';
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
  // Remove the HDR hot spot before redistributing the direct component.
  for(let y=0;y<h/2;y++) {
    const k=Math.sin(2*Math.PI*(y+.5)/h);
    for(let x=0;x<w;x++) {
      sum+=Math.min(cap,luminance(4*(y*w+x)))*k;
      weight+=k;
    }
  }
  const t=ctx.TIMES[ctx.timeIdx];
  const ground=new T.Color(t.ground).multiplyScalar(t.sky+(t.bounceInt ?? t.int)*sun.y/Math.PI).toArray();
  // Horizontal irradiance of an isotropic sky = pi * radiance.
  const day=t.hdri==='day';
  const env=t.env ?? 1;
  const fillColor=t.fill ? new T.Color(t.fill[0]).multiplyScalar(t.fill[1]) : new T.Color(0);
  const fillY=.2126*fillColor.r+.7152*fillColor.g+.0722*fillColor.b;
  const skyLevel=day ? (t.int*sun.y/1.2-fillY)/(Math.PI*env) : t.sky;
  const scale=skyLevel*weight/Math.max(sum,1e-6);
  const background=dome(ctx);
  const shift=Math.round((.5+Math.atan2(sun.z,sun.x)/(2*Math.PI))*w-(peak/4%w)-.5);
  const half=new Uint16Array(data.length);
  const fill=fillColor.multiplyScalar(1/(Math.PI*env)).toArray();
  // Match water.js's low-angle daylight and broad western afterglow.
  // Reintegrate after shaping the horizon so it cannot dilute the sky fill.
  const warm=[.69,.30,.095], horizon=[.14,.16,.13];
  let total=0;
  for(let y=0;y<h;y++) {
    const elevation=Math.cos(Math.PI*(y+.5)/h);
    const blend=T.MathUtils.smoothstep(-elevation,0,.12);
    const low=1-T.MathUtils.smoothstep(elevation,.07,.36);
    const afterglow=1-T.MathUtils.smoothstep(elevation,.303,.341);
    const by=Math.floor((h-y-.5)*background.image.height/h);
    for(let x=0;x<w;x++) {
      const u=T.MathUtils.euclideanModulo(x+shift,w);
      const i=4*(y*w+x), j=4*((h-1-y)*w+u);
      const k=scale*Math.min(1,cap/Math.max(1e-8,luminance(i)));
      const bg=4*(by*background.image.width+Math.floor((u+.5)*background.image.width/w));
      const phi=2*Math.PI*((u+.5)/w-.5);
      const facing=(Math.cos(phi)*sun.x+Math.sin(phi)*sun.z)/Math.hypot(sun.x,sun.z);
      const band=afterglow*T.MathUtils.smoothstep(facing,-.32,.54);
      for(let c=0;c<3;c++) {
        let sky=T.MathUtils.lerp(data[i+c]*k,skyLevel,day ? .32 : .08)+fill[c];
        const domeColor=Math.min(1,T.DataUtils.fromHalfFloat(background.image.data[bg+c]));
        if(day) sky=T.MathUtils.lerp(sky,domeColor*horizon[c],low);
        if(t.hdri==='dusk') sky=T.MathUtils.lerp(sky,(.2*domeColor+.8*warm[c]*band)/env,.9*afterglow);
        half[j+c]=T.DataUtils.toHalfFloat(T.MathUtils.lerp(sky,ground[c],blend));
      }
      half[j+3]=0x3c00;
      if(elevation>0) total+=(.2126*T.DataUtils.fromHalfFloat(half[j])+
        .7152*T.DataUtils.fromHalfFloat(half[j+1])+.0722*T.DataUtils.fromHalfFloat(half[j+2]))
        *Math.sin(2*Math.PI*(y+.5)/h);
    }
  }
  const horizontal=env*Math.PI*total/weight;
  const correction=day ? t.int*sun.y/(1.2*horizontal) : 1;
  if(day) for(let j=w*h*2;j<half.length;j+=4) for(let c=0;c<3;c++)
    half[j+c]=T.DataUtils.toHalfFloat(T.DataUtils.fromHalfFloat(half[j+c])*correction);
  src.dispose();
  const environment=new T.DataTexture(half,w,h,T.RGBAFormat,T.HalfFloatType);
  environment.flipY=false;
  for(const map of [environment,background]) {
    map.mapping=T.EquirectangularReflectionMapping;
    map.wrapS=T.RepeatWrapping;
    map.magFilter=map.minFilter=T.LinearFilter;
    map.needsUpdate=true;
  }
  return {environment,background,skyLevel,fill,horizontal:horizontal*correction,correction};
}

// lights.wgsl places the emitting disk radius/tan(angle) closer than
// light.position. Compensate so the disk itself subtends 3.4 degrees.
// A tiny nonzero penumbra avoids smoothstep(edge,edge,x) in WGSL.
function illuminate(ctx,next,map,eye) {
  const t=ctx.TIMES[ctx.timeIdx], dir=ctx.sunDir().normalize();
  const distance=2000, angle=.4, radius=distance*Math.tan(1.7*Math.PI/180);
  const sun=new T.SpotLight(t.sun,t.int,0,angle,.001,0);
  sun.radius=radius;
  // Centre the disk on the retained view to avoid off-axis solar parallax
  // near the perimeter of the garden.
  sun.target.position.copy(eye);
  sun.position.copy(eye).addScaledVector(dir,distance+radius/Math.tan(angle));
  next.scene.add(sun,sun.target);
  next.scene.backgroundIntensity=1;
  next.stats.lights=[
    {type:'SpotLight',color:t.sun,intensity:sun.intensity,radius,angularDiameterDeg:3.4,
      distance,angle,penumbra:sun.penumbra,decay:0,direction:dir.toArray(),horizontal:t.int*dir.y},
    {type:'HDR',intensity:next.scene.environmentIntensity,skyLevel:map.skyLevel,fillRadiance:map.fill,
      correction:map.correction,horizontal:map.horizontal},
    {type:'background',intensity:1}
  ];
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
    Object.assign(tracer,{maxBounces:10,maxTransparentBounces:32,filterGlossyFactor:.5,
      clampIndirect:8,clampDirect:40,adaptiveFrameBudget:false,renderToCanvas:false,minSamples:0,stableNoise:true,renderScale:1,renderDelay:0,
      dynamicLowRes:false,fadeDuration:0,multipleImportanceSampling:true});
    // 0.0.31 wavefront normally shrinks seven storage buffers as pixels
    // finish, then grows them again on every camera reset. Keep a bounded
    // working set and let the pixel queue feed it until all pixels finish.
    const backend=tracer._pathTracer;
    backend.setAccumulateAux(true);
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
      const result=finish(ctx,cache.pixels,output,strength,median,cache.meter.gain,waterRegion,cache.guides);
      Object.assign(cache.stats,result.surfaces);
      delete result.surfaces;
      return {...result,...cache.meter,stats:cache.stats,timeout:false};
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
      const next=convert(ctx,camera);
      next.stats.convertMs=Math.round(performance.now()-conversionStart);
      const t=ctx.TIMES[ctx.timeIdx];
      next.scene.background=map.background;
      next.scene.backgroundBlurriness=0;
      next.scene.environment=map.environment;
      next.scene.environmentIntensity=t.env ?? 1;
      illuminate(ctx,next,map,camera.position);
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
    const stats={...world.stats,worldRebuilt:rebuild,maxBounces:tracer.maxBounces,referenceMedian:median,...(rebuild ? {} : {bvhMs:0,convertMs:0})};
    progress({stage:'compiling',stats});
    signal.throwIfAborted();
    tracer.updateCamera(); // Includes reset() in 0.0.31.
    let reference;
    if(!pose) {
      const canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=height;
      const g=canvas.getContext('2d');
      g.drawImage(ctx.renderer.domElement,0,0,width,height);
      reference=g.getImageData(0,0,width,height).data;
    }
    const fogMask=haze(ctx,camera,width,height,world.scene);
    let metering=null;
    tracer.maxSamples=fixedGain ? samples : Math.min(samples,32);
    tracer.frameBudget=Math.min(width*height*4,POOL_SLOTS*8);
    const queue=renderer.backend.device.queue;
    samplingStart=null;
    const start=performance.now();
    let preview=start, calls=0;
    async function readHDR() {
      tracer.renderTo(target,{output:'accumulated'});
      return renderer.readRenderTargetPixelsAsync(target,0,0,width,height);
    }
    while(!tracer.complete || tracer.maxSamples<samples) {
      if(tracer.complete) {
        const aux=await readGuides(renderer,tracer._pathTracer.auxTarget,width,height);
        metering=finish(ctx,await readHDR(),output,0,median,null,null,{fogMask,...aux},true);
        stats.meterSamples=tracer.maxSamples;
        renderer.toneMappingExposure=ctx.exposure()*metering.gain;
        tracer.maxSamples=samples; // retains accumulated samples
      }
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
      if(now>=deadline) break;
      if(tracer.complete) continue;
      if(!pose && now-preview>=1500) {
        preview=now;
        const counts=await tracer.getSampleCountsAsync();
        progress({stage:'rendering',samples:counts});
        if(!tracer.complete) tracer.renderTo();
      }
    }
    const counts=await tracer.getSampleCountsAsync();
    const timeout=tracer.maxSamples<samples || counts.finished<1;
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
    const pixels=await readHDR();
    const guides={fogMask,reference,samples:counts.avg,...await readGuides(renderer,tracer._pathTracer.auxTarget,width,height)};
    await queue.onSubmittedWorkDone();
    signal.throwIfAborted();
    if(error) throw error;
    const result=finish(ctx,pixels,output,strength,median,metering?.gain ?? fixedGain,waterRegion,guides);
    Object.assign(stats,result.surfaces);
    delete result.surfaces;
    if(metering) Object.assign(result,metering);
    stats.meterSamples ??= fixedGain ? 0 : counts.avg;
    stats.readbackDenoiseMs=Math.round(performance.now()-readStart);
    console.info('[photo] timings',stats);
    renderer.toneMappingExposure=ctx.exposure()*result.gain;
    if(!pose && !timeout) {
      const {gain,rawGain,linearP50,linearP99}=result;
      cache={key,pixels,guides,meter:{gain,rawGain,linearP50,linearP99},stats};
    }
    return {...result,stats,timeout};
  }
  return {run,dispose};
}
