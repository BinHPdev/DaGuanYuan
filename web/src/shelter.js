import * as T from 'three';

// A top-down height buffer shared by rain, snow, light adaptation and acoustics.
// Rasterize the actual curved roof triangles before static batching removes them.
const W=1440, H=1200, scale=4;
const heights=new Uint8Array(W*H);
export const roofMap={value:new T.DataTexture(heights,W,H,T.RedFormat)};
export const roofGLSL=`
uniform sampler2D uRoofHeight;
float roofY(vec2 xz) {return texture2D(uRoofHeight,xz/vec2(360.,300.)+0.5).r*51.;}
`;
export function roofHeight(x,z){
  const i=Math.floor(x*scale+W/2),j=Math.floor(z*scale+H/2);
  return i<0||j<0||i>=W||j>=H ? 0 : heights[i+j*W]/5;
}
function raster(a,b,c){
  const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z;
  const det=dx*ez-dz*ex;
  if(Math.abs(det)<1e-6)return;
  const x1=Math.min(W-1,Math.floor(Math.max(a.x,b.x,c.x)));
  const z1=Math.min(H-1,Math.floor(Math.max(a.z,b.z,c.z)));
  const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));
  for(let z=Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z)));z<=z1;z++){
    for(let x=x0;x<=x1;x++){
      const u=((x-a.x)*ez-(z-a.z)*ex)/det,v=((z-a.z)*dx-(x-a.x)*dz)/det;
      if(u<-.0001||v<-.0001||u+v>1.0001)continue;
      const h=a.y+u*(b.y-a.y)+v*(c.y-a.y);
      heights[x+W*z]=Math.max(heights[x+W*z],Math.min(255,Math.round(h*5)));
    }
  }
}
export function bakeShelter(root){
  heights.fill(0);
  root.updateMatrixWorld(true);
  root.traverse(o=>{
    const g=o.geometry;
    if(!o.isMesh||!g.userData.yAt)return;
    const p=g.attributes.position,index=g.index?.array;
    const vertices=Array.from({length:p.count},(_,i)=>{
      const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
      v.x=v.x*scale+W/2-.5;v.z=v.z*scale+H/2-.5;
      return v;
    });
    const at=i=>vertices[index?index[i]:i];
    for(let i=0;i<(index?.length??p.count);i+=3)raster(at(i),at(i+1),at(i+2));
  });
  roofMap.value.needsUpdate=true;
}

// Evaluate cover in the vertex stage so terrain keeps its 16-fragment-sampler budget.
export function shadeUnderRoof(sh){
  if(sh.uniforms.uRoofHeight)return;
  sh.uniforms.uRoofHeight=roofMap;
  sh.vertexShader=sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float shelterK;\n'+roofGLSL)
    .replace('#include <project_vertex>',`#include <project_vertex>
    {
      vec4 rPos=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        rPos=instanceMatrix*rPos;
      #endif
      rPos=modelMatrix*rPos;
      float rh=roofY(rPos.xz);
      shelterK=step(.1,rh)*smoothstep(.28,.65,rh-rPos.y);
    }`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float shelterK;')
    .replace('float wsky = uWet *','float wsky = (1.0-shelterK)*uWet *')
    .replace('float pud = wtPuddle','float pud = (1.0-shelterK)*wtPuddle')
    .replace('float snowK = uTSnow *','float snowK = (1.0-shelterK)*uTSnow *');
}
