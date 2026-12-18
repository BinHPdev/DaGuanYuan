import * as GL from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Mirror main.js gradePass without display grain or chromatic aberration.
const dayKnots = [
  [0.00, 0.000, 1.35],
  [0.12, 0.142, 1.03],
  [0.28, 0.309, 1.04],
  [0.37, 0.402, 0.81],
  [0.49, 0.465, 0.67],
  [0.59, 0.532, 1.06],
  [0.69, 0.752, 1.95],
  [0.75, 0.848, 1.13],
  [1.00, 1.000, 0.22]
];
const daySegments = dayKnots.slice(1).map(([x, y, m], i) => {
  const [x0, y0, m0] = dayKnots[i];
  const knots = [y0, m0, y, m].map(v => v.toFixed(3));
  return `if (x <= ${x.toFixed(3)}) return hermiteDay(x - ${x0.toFixed(3)}, ${(x - x0).toFixed(3)}, vec4(${knots}));`;
}).join('\n');

const filterShader=`
uniform sampler2D imageHDR, albedo, normals;
uniform vec2 pixel;
uniform float stride,amount,noiseScale;
varying vec2 coord;
const vec3 Y=vec3(.2126,.7152,.0722);
float light(vec3 c){return log2(.012+max(dot(c,Y),0.));}
float kernel(float i){return i==0. ? 6. : abs(i)==1. ? 4. : 1.;}
void main(){
  vec3 center=texture2D(imageHDR,coord).rgb;
  if(stride==1.){
    float nearby=0.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      if(x!=0 || y!=0) nearby+=max(0.,dot(texture2D(imageHDR,coord+vec2(x,y)*pixel).rgb,Y));
    }
    float limit=max(.12,nearby*.5);
    center*=limit/max(limit,dot(center,Y));
  }
  float l=light(center), sum=0.;
  vec3 a=texture2D(albedo,coord).rgb,n=texture2D(normals,coord).rgb;
  vec3 filtered=vec3(0.);
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
    vec2 q=vec2(x,y), at=coord+q*pixel*stride;
    vec3 s=texture2D(imageHDR,at).rgb;
    if(x==0 && y==0) s=center;
    float d=light(s)-l;
    vec3 da=(texture2D(albedo,at).rgb-a)/(.08+a);
    vec3 dn=texture2D(normals,at).rgb-n;
    float w=kernel(q.x)*kernel(q.y)*exp(-(1.25+stride*.65)*noiseScale*d*d-5.*dot(da,da)-48.*dot(dn,dn));
    filtered+=s*w;
    sum+=w;
  }
  gl_FragColor=vec4(mix(center,filtered/sum,amount),1.);
}`;

const fragmentShader=`
#include <common>
#include <tonemapping_pars_fragment>
uniform sampler2D imageHDR, fogMask, albedo, normals;

uniform vec3 hazeColor;
uniform float gain,uSat,uSatLo,uRedKeep,uCool,uContrast,uToe,uVig,uWarm;
uniform bool uDay,uDusk,uRain,uLamplit;
vec3 surfaceTone(vec3 c,vec4 mask,vec3 pigment) {
  float y=dot(c,vec3(.2126,.7152,.0722));
  if(mask.g>=1. && mask.g<=4.) {
    // rocks.js limits outgoing light, not just albedo. Retain the scan
    // in the shoulder where AgX alone would bleach sunlit limestone.
    float a=dot(pigment,vec3(.2126,.7152,.0722));
    float limit=mix(.53,.705,smoothstep(.075,.29,a));
    float knee=limit*.76;
    float excess=max(0.,y-knee);
    c*=(min(y,knee)+excess/(1.+excess/(limit-knee)))/max(.0001,y);
  } else if(mask.g==6.) {
    // Restore only resolvable roll frequencies after denoising.
    c*=1.+.16*mask.a*(1.-mask.r);
  } else if(mask.g==7. && uLamplit) {
    // Roll bright paper back toward the lamp chromaticity after AgX.
    c=mix(c,vec3(1.,.69,.376)*min(1.,y/.74),smoothstep(.36,.78,y));
  }
  return clamp(c,0.,1.);
}
varying vec2 coord;
    float hermiteDay(float dx, float h, vec4 k) {
      float t = dx / h;
      return k.x + t * (h*k.y + t * ((3.0-2.0*t)*(k.z-k.x) - h*((2.0-t)*k.y+(1.0-t)*k.w)));
    }
    float dayTone(float x) {
      ${daySegments}
      return 1.0;
    }

void main(){
  vec4 mask=texture2D(fogMask,vec2(coord.x,1.-coord.y));
  float fog=mask.r;
  vec3 pigment=texture2D(albedo,coord).rgb;
  // Auxiliary misses encode a zero normal as (0.5,0.5,0.5). Keep the live dome at
  // the live exposure, independent of ground metering and raster haze.
  vec3 n=texture2D(normals,coord).xyz-.5;
  bool sky=dot(n,n)<1e-6;
  vec3 linearRGB=max(texture2D(imageHDR,coord).rgb,vec3(0.));
  if(uDay && !sky && mask.g==9.) {
    // Apply the same daylight lock as strandMaterial before the grade.
    // The guide carries lit leaf green, independent of sky in the
    // auxiliary albedo. Keep partial coverage on thin silhouette pixels.
    vec3 hue=mix(vec3(.82,1.,.31),pigment/max(.001,pigment.g),.32);
    float coverage=max(smoothstep(.015,.085,pigment.g-pigment.b),smoothstep(.04,.39,length(n)));
    linearRGB=mix(linearRGB,hue*mask.a,.94*coverage);
  }
  if(!sky) linearRGB=mix(linearRGB,hazeColor,fog)*gain;
  if(uDay && !sky){
    float lum=dot(linearRGB,vec3(.2126,.7152,.0722));
    linearRGB+=(vec3(.0075)+.065*min(texture2D(albedo,coord).rgb,vec3(.3)))*exp(-lum*16.);
  }
  vec3 c=sRGBTransferOETF(vec4(AgXToneMapping(linearRGB),1.)).rgb;
  vec2 q0=coord-.5;
  float e=dot(q0,q0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // selective saturation: darks and mid-tones take uSatLo (rain / night foliage and paving go grey),
      // lamp-lit highlights keep their colour, and red hues (朱红 lacquer, lantern gauze) are protected
      float redness = smoothstep(0.1, 0.35, (c.r - max(c.g, c.b)) / max(c.r, 1e-3));
      float sk = uSat * mix(mix(uSatLo, 1.0, smoothstep(0.35, 0.85, l)), 1.0, redness * uRedKeep);
      if (uDusk) {
        float foliage = smoothstep(0.02, 0.12, c.g - c.b) * (1.0 - smoothstep(0.04, 0.19, c.r - c.g));
        // Yellow to yellow-green, with soft shoulders toward orange and green.
        float hue = 60.0 + 60.0 * (c.g - c.r) / max(max(c.g,c.r) - c.b, 0.001);
        float willow = smoothstep(44.0, 60.0, hue) * (1.0 - smoothstep(100.0, 118.0, hue));
        sk *= (1.0 - 0.32 * foliage) * (1.0 - 0.40 * willow * smoothstep(0.015, 0.07, c.g - c.b));
      }
      c = mix(vec3(l), c, sk);
      // cool cast in the unlit greys (blue hour), fading out toward the lamp-lit highlights
      c = mix(c, l * vec3(0.86, 0.97, 1.2), uCool * (1.0 - smoothstep(0.15, 0.6, l)) * (1.0 - redness));
      if (uDay) {
        float y = clamp(l, 0.0, 1.0);
        float value = dayTone(y) * (1.0 - uVig * smoothstep(0.25, 0.85, e * 2.2));
        c += (c-y) * 0.05;
        c *= y > 0.0 ? value/y : 0.0;
        float blue = smoothstep(0.0, 0.055, c.b-c.r) * (1.0-smoothstep(0.15, 0.25, y));
        vec3 chroma = (c-value) * (1.0-0.26*blue);
        vec3 warmth = uWarm * (vec3(1.0,0.45,-0.6)*smoothstep(0.45,1.0,y)
          + vec3(-0.5,0.0,0.7)*(1.0-smoothstep(0.0,0.35,y)));
        chroma += warmth - dot(warmth, vec3(0.2126,0.7152,0.0722));
        // Compress out-of-gamut chroma together so clipping cannot change luminance.
        float hi = max(max(chroma.r,chroma.g),chroma.b);
        float lo = min(min(chroma.r,chroma.g),chroma.b);
        float scale = min((1.0-value)/max(hi,1e-6), value/max(-lo,1e-6));
        gl_FragColor = vec4(surfaceTone(value + chroma * min(1.0,scale),mask,pigment),1.);
        return;
      } else {
        c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      }
      c -= uToe * c * (1.0 - smoothstep(0.0, 0.32, c));
      c += uWarm * vec3(1.0, 0.45, -0.6) * smoothstep(0.45, 1.0, l) + uWarm * vec3(-0.5, 0.0, 0.7) * (1.0 - smoothstep(0.0, 0.35, l));
      if (uDusk) {
        float lift = 0.045 + 0.050 * smoothstep(0.025, 0.155, l);
        c += vec3(lift) * (1.0 - smoothstep(0.24, 0.54, l));
      }
      if (uRain) {
        // Open the lowest stop most, tapering to zero at mid-grey. Neutral lift tames shadow chroma.
        float y = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0);
        float lift = 0.045 + 0.10 * (1.0 - exp(-48.0 * y));
        c += vec3(0.96, 1.0, 1.06) * lift * exp(-6.3 * max(y - 0.06, 0.0));
      }
      vec2 q = coord - 0.5; c *= 1.0 - uVig * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
  gl_FragColor=vec4(surfaceTone(c,mask,pigment),1.);
}`;

function quantiles(data,width,region,normal) {
  const sky=new Uint32Array(256);
  let nSky=0;
  const hist=new Uint32Array(256), water=new Uint32Array(256);
  const count=data.length/4, height=count/width;
  // Normalized [x,y,width,height], measured from the top left.
  const [x,y,w,h]=region ?? [0,0,0,0];
  const left=Math.floor(x*width), right=Math.ceil((x+w)*width);
  const top=Math.floor(y*height), bottom=Math.ceil((y+h)*height);
  let saturation=0,nWater=0;
  for(let i=0;i<data.length;i+=4) {
    const r=data[i],g=data[i+1],b=data[i+2],max=Math.max(r,g,b);
    const l=Math.round(.2126*r+.7152*g+.0722*b);
    hist[l]++;
    if(normal && i<4*width*Math.floor(.15*height)) {
      const half=GL.DataUtils.fromHalfFloat;
      if((half(normal[i])-.5)**2+(half(normal[i+1])-.5)**2+(half(normal[i+2])-.5)**2<1e-6) {
        sky[l]++; nSky++;
      }
    }
    if(max) saturation+=(max-Math.min(r,g,b))/max;
    if(region) {
      const px=(i/4)%width,py=Math.floor(i/4/width);
      if(px>=left && px<right && py>=top && py<bottom) { water[l]++; nWater++; }
    }
  }
  function pct(p,bins=hist,n=count) {
    let rank=n*p;
    for(let i=0;i<256;i++) if ((rank-=bins[i])<=0) return i;
  }
  return {skyMedian:nSky ? pct(.5,sky,nSky) : null,skyPixels:nSky,p5:pct(.05),p50:pct(.5),p95:pct(.95),p99:pct(.99),saturation:saturation/count,
    waterP50:nWater ? pct(.5,water,nWater) : null};
}

// Measure radiance before AgX, quantisation or denoising. The mask is
// bottom-up, unlike the WebGPU accumulation. Sort only the luminance plane.
function linearRange(hdr,mask,w,h,color) {
  const values=new Float32Array(w*h), half=GL.DataUtils.fromHalfFloat;
  const hazeY=.2126*color.r+.7152*color.g+.0722*color.b;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const k=y*w+x,i=k*4;
    const l=.2126*half(hdr[i])+.7152*half(hdr[i+1])+.0722*half(hdr[i+2]);
    const fog=half(mask[4*((h-1-y)*w+x)]);
    values[k]=Math.max(0,l*(1-fog)+hazeY*fog);
  }
  values.sort();
  return {linearP50:values[Math.ceil(.5*w*h)-1],linearP99:values[Math.ceil(.99*w*h)-1]};
}

function surfaceStats(data,w,h,{fogMask,albedo,reference}) {
  const half=GL.DataUtils.fromHalfFloat;
  const names=['','rockery','mixedBank','revetment','cliff','dressed'];
  const hist=Array.from({length:10},()=>new Uint32Array(256));
  const visible=fogMask.labels.map(label=>({pixels:0,sum:0,
    hist:['dressed','rock'].includes(label?.surface) ? new Uint32Array(256) : null}));
  const bounds=[w,h,0,0];
  const sums=new Float64Array(10), counts=new Uint32Array(10), windowHist=new Uint32Array(256);
  const luma=(a,i)=>.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];
  let live=0,liveSq=0,roofSq=0;
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++) {
    const j=((h-1-y)*w+x)*4+1, code=fogMask[j];
    const i=(y*w+x)*4, entry=visible[half(fogMask[j+1])];
    if(entry) {
      const light=luma(data,i);
      entry.pixels++; entry.sum+=light;
      if(entry.hist) entry.hist[Math.round(light)]++;
    }
    if(!code || code!==fogMask[j-4] || code!==fogMask[j+4] ||
       code!==fogMask[j-w*4] || code!==fogMask[j+w*4]) continue;
    const id=half(code);
    hist[id][Math.round(luma(data,i))]++;
    counts[id]++;
    if(id<=5) sums[id]+=.2126*half(albedo[i])+.7152*half(albedo[i+1])+.0722*half(albedo[i+2]);
    if(id===6 && reference) {
      bounds[0]=Math.min(bounds[0],x); bounds[1]=Math.min(bounds[1],y);
      bounds[2]=Math.max(bounds[2],x); bounds[3]=Math.max(bounds[3],y);
      const a=luma(data,i),b=luma(reference,i);
      sums[id]+=a; roofSq+=a*a; live+=b; liveSq+=b*b;
    }
    if(id===7) windowHist[Math.round(luma(data,i))]++;
  }
  function percentile95(bins,count) {
    let rank=count*.95;
    return count ? bins.findIndex(n=>(rank-=n)<=0) : null;
  }
  const p95=k=>percentile95(hist[k],counts[k]);
  const ranked=visible.map(({pixels,sum,hist},i)=>i && pixels ?
    {...fogMask.labels[i],pixels,meanSRGB:sum/pixels,p95:hist ? percentile95(hist,pixels) : undefined} : null).filter(Boolean)
    .sort((a,b)=>b.meanSRGB-a.meanSRGB);
  const brightestMaterials=ranked.slice(0,10);
  const visibleRocks=ranked.filter(m=>m.p95!=null);
  const result={stoneAlbedo:{},brightestMaterials,visibleRocks,pavingP95:p95(8),pavingPixels:counts[8],stoneWarnings:[]};
  for(const stone of visibleRocks) {
    if(counts[8] && stone.p95>result.pavingP95+15) {
      result.stoneWarnings.push(stone);
      console.warn('[photo] 石材受光亮度高于铺地',stone.key,stone.meshes,stone.p95,result.pavingP95);
    }
  }
  for(let k=1;k<=5;k++) if(counts[k]) {
    const mean=sums[k]/counts[k];
    const lit=p95(k);
    result.stoneAlbedo[names[k]]={mean,pixels:counts[k],p95:lit};
    if((counts[8] && lit>result.pavingP95+15) || (k<5 && lit>180)) {
      const warning={family:names[k],p95:lit,pavingP95:result.pavingP95};
      result.stoneWarnings.push(warning);
      console.warn('[photo] 石材受光亮度偏高',warning);
    }
    if(mean>.35) console.warn('[photo] 石材反照率偏高',names[k],mean);
  }
  const n=counts[6];
  if(reference && n) {
    const std=(s,q)=>Math.sqrt(Math.max(0,q/n-(s/n)**2));
    const photo=std(sums[6],roofSq), realtime=std(live,liveSq);
    result.roofContrast={pixels:n,boundsXYXY:bounds,photo,realtime,ratio:realtime ? photo/realtime : null};
    if(photo<.8*realtime) console.warn('[photo] 屋面标准差低于实时 80%',photo,realtime);
  }
  if(counts[7]) {
    let rank=counts[7]/2;
    result.latticeP50=windowHist.findIndex(n=>(rank-=n)<=0);
  }
  return result;
}

export function finish(ctx,pixels,canvas,strength,median,fixedGain,waterRegion,guides,meterOnly=false) {
  const {width:w,height:h}=canvas, renderer=ctx.renderer;
  const resources=[];
  function own(r){ resources.push(r); return r; }
  function image(data){
    const tex=own(new GL.DataTexture(data,w,h,GL.RGBAFormat,GL.HalfFloatType));
    tex.needsUpdate=true;
    return tex;
  }
  const hdr=image(new Uint16Array(pixels.buffer,pixels.byteOffset,w*h*4));
  const low=GL.MathUtils.clamp(Math.log2(128/Math.max(1,guides.samples ?? 128))/3,0,1);
  const passes=3+Math.round(2*low);
  const time=ctx.TIMES[ctx.timeIdx];
  const uniforms={...ctx.grade,uLamplit:{value:!!time.night || time.hdri==='dusk'},imageHDR:{value:hdr},pixel:{value:new GL.Vector2(1/w,1/h)},
    albedo:{value:image(guides.albedo)},normals:{value:image(guides.normal)},
    gain:{value:fixedGain ?? 1},noiseScale:{value:1-.65*low},amount:{value:Math.min(1,strength*(1+.30*low))},stride:{value:1},
    hazeColor:{value:ctx.scene.fog.color},fogMask:{value:image(guides.fogMask)}};
  function pass(fragmentShader) {
    return own(new GL.ShaderMaterial({
      uniforms,toneMapped:false,depthTest:false,depthWrite:false,
      vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader
    }));
  }
  const grade=pass(fragmentShader),quad=new FullScreenQuad(grade);
  const prev=renderer.getRenderTarget(),target=own(new GL.WebGLRenderTarget(320,180,{depthBuffer:false}));
  function draw() {
    renderer.setRenderTarget(target);
    quad.render(renderer);
    const data=new Uint8Array(target.width*target.height*4);
    renderer.readRenderTargetPixels(target,0,0,target.width,target.height,data);
    if (!data[3]) throw Error('出片调色失败');
    return data;
  }
  const g=canvas.getContext('2d');
  function encode(data) {
    g.putImageData(new ImageData(new Uint8ClampedArray(data.buffer),w,h),0,0);
    const url=canvas.toDataURL('image/png');
    if (!url.startsWith('data:image/png')) throw Error('PNG 编码失败');
    return url;
  }
  try {
    let rawGain=uniforms.gain.value, range;
    if(!fixedGain && median>0) {
      // Probe the floating-point preview through the actual grade. Searching
      // in stops avoids assuming the median RGB is neutral or at screen centre.
      function solve(p,limit,lo,hi) {
        for(let i=0;i<13;i++) {
          const ev=(lo+hi)/2;
          uniforms.gain.value=2**ev;
          if(quantiles(draw(),target.width)[p]<=limit) lo=ev; else hi=ev;
        }
        return 2**lo;
      }
      range=linearRange(hdr.image.data,guides.fogMask,w,h,ctx.scene.fog.color);
      // Seed from the linear median, then account for non-neutral pixels
      // and the spatial vignette with the actual preview.
      const ev=Math.log2(.18/Math.max(1e-6,range.linearP50*ctx.exposure()));
      rawGain=solve('p50',median,Math.min(-3,ev-6),Math.max(3,ev+6));
      const candidate=GL.MathUtils.clamp(rawGain,.125,6);
      uniforms.gain.value=candidate;
      if(quantiles(draw(),target.width).p95>235)
        uniforms.gain.value=solve('p95',235,-3,Math.log2(candidate));
    }
    const gain=uniforms.gain.value;
    if(meterOnly) return {rawGain,gain,...range};
    target.setSize(w,h);
    const base=draw(),raw=encode(base);
    if(strength>0) {

      const buffers=[0,1].map(()=>own(new GL.WebGLRenderTarget(w,h,{
        type:GL.HalfFloatType,depthBuffer:false,minFilter:GL.NearestFilter,magFilter:GL.NearestFilter
      })));
      quad.material=pass(filterShader);
      for(let i=0;i<passes;i++) {
        const dst=buffers[i%2];
        uniforms.stride.value=1<<i;
        renderer.setRenderTarget(dst);
        quad.render(renderer);
        uniforms.imageHDR.value=dst.texture;
      }
      quad.material=grade;
    }
    const filtered=strength>0 ? draw() : base;
    const levels=quantiles(filtered,w,waterRegion,guides.normal);
    return {raw,rawGain,gain,...range,denoised:encode(filtered),rawLevels:quantiles(base,w,waterRegion,guides.normal),
      levels,surfaces:surfaceStats(filtered,w,h,guides)};
  } finally {
    renderer.setRenderTarget(prev);
    for(const r of resources) r.dispose();
    quad.dispose();
  }
}
