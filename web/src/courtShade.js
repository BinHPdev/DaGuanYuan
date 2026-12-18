// Static approximation of sky occlusion at foot level. Red stores canopy density
// from flora, green stores wall proximity. One lookup, including on 16-unit GPUs.
import * as THREE from 'three';

export const courtMap = { value: null };
export function bakeCourtShade(canopy, walls) {
  const {data,width,height} = canopy.image;
  const k = 4, w = width*k, h = height*k;
  const pixels = new Uint8Array(w*h*2);
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const x=(i+.5)/k-.5, y=(j+.5)/k-.5;
    const u=Math.floor(x), v=Math.floor(y), a=x-u, b=y-v;
    if(u<0 || v<0 || u+1>=width || v+1>=height) continue;
    const n=4*(u+v*width), m=n+4*width;
    pixels[2*(i+j*w)]=Math.round((1-b)*((1-a)*data[n]+a*data[n+4])+b*((1-a)*data[m]+a*data[m+4]));
  }
  // Project onto each wall segment. Use max at corners so double-sided walls
  // and seams between panels cannot burn black lines into the ground.
  for(const [x,z,X,Z] of walls) {
    const dx=X-x,dz=Z-z,len2=dx*dx+dz*dz;
    if(len2<2.25) continue;
    const x0=Math.max(0,Math.floor((Math.min(x,X)-4)*k+w/2));
    const y0=Math.max(0,Math.floor((Math.min(z,Z)-4)*k+h/2));
    const x1=Math.min(w,Math.ceil((Math.max(x,X)+4)*k+w/2));
    const y1=Math.min(h,Math.ceil((Math.max(z,Z)+4)*k+h/2));
    for(let j=y0;j<y1;j++) for(let i=x0;i<x1;i++){
      const a=(i+.5-w/2)/k-x, b=(j+.5-h/2)/k-z;
      const t=Math.min(1,Math.max(0,(a*dx+b*dz)/len2));
      const r=Math.sqrt((a-t*dx)**2+(b-t*dz)**2);
      const p=2*(i+j*w)+1;
      pixels[p]=Math.max(pixels[p],Math.round(255*Math.max(0,1-r/4)**2/(1+r)));
    }
  }
  const texture=new THREE.DataTexture(pixels,w,h,THREE.RGFormat);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  courtMap.value=texture;
}
