import * as GL from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// In 0.0.31 renderAuxBuffer only draws to the screen with an attached
// denoiser. Use the luminance-guided fallback on floating-point radiance.
const fragmentShader = `
#include <common>
#include <tonemapping_pars_fragment>
uniform sampler2D imageHDR;
uniform vec2 pixel;
uniform float amount, gain, uSat, uSatLo, uContrast, uToe, uVig, uWarm, uRedKeep, uCool;
uniform bool uDusk;
uniform float daylight;
varying vec2 coord;
const vec3 Y=vec3(.2126,.7152,.0722);
float light(vec3 c){return log2(.012+max(dot(c,Y),0.));}
void main(){
  vec3 center=texture2D(imageHDR,coord).rgb;
  vec3 c=center;
  if(amount>0.){
    // Reject isolated HDR spikes before range weighting would preserve them.
    float nearby=0.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      if(x!=0 || y!=0) nearby=max(nearby,dot(texture2D(imageHDR,coord+vec2(x,y)*pixel).rgb,Y));
    }
    float limit=max(.15,nearby*3.);
    center*=limit/max(limit,dot(center,Y));
    float l=light(center), sum=0.;
    vec3 filtered=vec3(0.);
    for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
      vec2 q=vec2(x,y);
      vec3 s=texture2D(imageHDR,coord+q*pixel).rgb;
      if(x==0 && y==0) s=center;
      float d=light(s)-l;
      float w=exp(-.34*dot(q,q)-3.8*d*d);
      filtered+=s*w;
      sum+=w;
    }
    c=mix(center,filtered/sum,amount);
  }
  c=sRGBTransferOETF(vec4(AgXToneMapping(c*gain),1.)).rgb;
  float l=dot(c,Y);
  float red=smoothstep(.1,.35,(c.r-max(c.g,c.b))/max(.001,c.r));
  float sat=uSat*mix(mix(uSatLo,1.,smoothstep(.35,.85,l)),1.,red*uRedKeep);
  c=mix(vec3(l),c,sat);
  c=mix(c,l*vec3(.86,.97,1.2),uCool*(1.-smoothstep(.15,.6,l))*(1.-red));
  c=mix(c,c*c*(3.-2.*c),uContrast);
  c-=uToe*c*(1.-smoothstep(vec3(0.),vec3(.32),c));
  c+=uWarm*(vec3(1.,.45,-.6)*smoothstep(.45,1.,l)+vec3(-.5,0.,.7)*(1.-smoothstep(0.,.35,l)));
  if(uDusk)c+=(.045+.05*smoothstep(.025,.155,l))*(1.-smoothstep(.24,.54,l));
  // Leave the midtone anchor alone and open up the daylight shoulder.
  float y=clamp(dot(c,Y),0.,1.);
  float lift=daylight*.38*smoothstep(.46,.72,y)*(1.-y);
  c*=1.+lift/max(y,.001);
  vec2 q=coord-.5;
  gl_FragColor=vec4(c*(1.-uVig*smoothstep(.25,.85,2.2*dot(q,q))),1.);
}`;

function quantiles(data,width,region) {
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
  return {p5:pct(.05),p50:pct(.5),p95:pct(.95),saturation:saturation/count,
    waterP50:nWater ? pct(.5,water,nWater) : null};
}

export function finish(ctx, pixels, canvas, strength, median, fixedGain, waterRegion) {
  const {width:w,height:h}=canvas, renderer=ctx.renderer;
  const hdr=new GL.DataTexture(new Uint16Array(pixels.buffer),w,h,GL.RGBAFormat,GL.HalfFloatType);
  hdr.needsUpdate=true;
  // WebGPU and ImageData both start at the top. GL's first readback row
  // corresponds to v=0, so keep the upload and readback unflipped.
  const uniforms={...ctx.grade,
    uSat:{value:ctx.grade.uSat.value*(ctx.TIMES[ctx.timeIdx].hdri==='day' ? 1.1 : 1)},
    daylight:{value:ctx.TIMES[ctx.timeIdx].hdri==='day' ? 1 : 0},
    imageHDR:{value:hdr},pixel:{value:new GL.Vector2(1/w,1/h)},
    gain:{value:fixedGain ?? 1},amount:{value:0}};
  const quad=new FullScreenQuad(new GL.ShaderMaterial({
    uniforms, toneMapped:false, depthTest:false, depthWrite:false,
    vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader
  }));
  const prev=renderer.getRenderTarget(), target=new GL.WebGLRenderTarget(256,144,{depthBuffer:false});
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
    // Measure a small proxy before 8-bit output. Lock this gain for a sequence.
    let rawGain=uniforms.gain.value;
    if (!fixedGain && median>0) {
      const measure=ev=>{
        uniforms.gain.value=2**ev;
        return quantiles(draw(),target.width).p50;
      };
      // Bracket the reference even outside the output limits. Bound the
      // search for black frames.
      let lo=Math.log2(.7),hi=1;
      if(measure(lo)>median) {
        hi=lo;
        while(lo>-16 && measure(lo)>median) lo=Math.max(-16,lo-2);
      } else if(measure(hi)<median) {
        lo=hi;
        while(hi<16 && measure(hi)<median) hi=Math.min(16,hi+2);
      }
      for(let i=0;i<9;i++) {
        const ev=(lo+hi)/2;
        const y=measure(ev);
        if(y===median) break;
        if(y<median) lo=ev; else hi=ev;
      }
      rawGain=uniforms.gain.value;
      uniforms.gain.value=GL.MathUtils.clamp(rawGain,.7,2);
    }
    target.setSize(w,h);
    const base=draw(),raw=encode(base);
    uniforms.amount.value=strength;
    const filtered=draw();
    return {raw,rawGain,denoised:encode(filtered),rawLevels:quantiles(base,w,waterRegion),levels:quantiles(filtered,w,waterRegion),gain:uniforms.gain.value};
  } finally {
    renderer.setRenderTarget(prev);
    hdr.dispose();
    target.dispose();
    quad.material.dispose();
    quad.dispose();
  }
}
