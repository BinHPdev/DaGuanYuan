// Irradiance samples in each hall's local plan. Doors transmit more sky
// than lattice windows. Diffuse interreflection is approximated in plan,
// not a path tracer. Only indirect illumination is modulated.
import * as T from 'three';
const scale=4, W=360*scale,H=300*scale;
const atlas=new T.DataTexture(new Uint8Array(W*H*4),W,H);
atlas.minFilter=atlas.magFilter=T.LinearFilter;
const field={value:atlas}, strength={value:1};
export function setRoomDay(day){ strength.value=day; }
export function bakeRoomLight(root){
  root.updateMatrixWorld(true);
  const pixels=atlas.image.data;
  const v=new T.Vector3();
  root.traverse(o=>{
    const spec=o.userData.walkHall;
    if(!spec||o.position.y>3)return;
    const {w,d,bays,frontOpen,platform}=spec;
    const nx=Math.ceil(w*scale),nz=Math.ceil(d*scale);
    const base=o.matrixWorld.elements[13]+platform;
    const direct=new Float32Array(nx*nz);
    // Integrate visible openings across 24 azimuths at head level.
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
      const x=(i+.5)/nx*w-w/2,z=(j+.5)/nz*d-d/2;
      for(let n=0;n<24;n++){
        const angle=(n+.5)*Math.PI/24,dx=Math.cos(angle),dz=Math.sin(angle);
        const dist=(d/2-z)/dz,hit=x+dx*dist;
        if(Math.abs(hit)>w/2)continue;
        const aperture=frontOpen||Math.abs(hit)<w/bays*.43?1:.46;
        direct[i+j*nx]+=aperture*dz/(1+dist*.24)/15.29;
      }
    }
    let light=direct.slice(),next=light.slice();
    for(let pass=0;pass<8;pass++){
      for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
        const p=i+j*nx;
        const near=(i?light[p-1]:0)+(i<nx-1?light[p+1]:0)+(j?light[p-nx]:0)+(j<nz-1?light[p+nx]:0);
        next[p]=direct[p]+.14*near;
      }
      [next,light]=[light,next];
    }
    // Inverse rasterization prevents holes in the pitched/rotated wings.
    const inv=o.matrixWorld.clone().invert(),m=o.matrixWorld.elements;
    const r=Math.ceil(Math.hypot(w,d)*scale/2)+1,cx=Math.floor(m[12]*scale+W/2),cz=Math.floor(m[14]*scale+H/2);
    for(let z=Math.max(0,cz-r);z<Math.min(H,cz+r);z++)for(let x=Math.max(0,cx-r);x<Math.min(W,cx+r);x++){
      v.set((x+.5-W/2)/scale,base,(z+.5-H/2)/scale).applyMatrix4(inv);
      const i=Math.floor((v.x/w+.5)*nx),j=Math.floor((v.z/d+.5)*nz);
      if(i<0||j<0||i>=nx||j>=nz)continue;
      const p=4*(z*W+x),a=i+j*nx;
      pixels[p]=255;
      pixels[p+1]=255*Math.min(1,direct[a]*1.55);
      pixels[p+2]=255*Math.min(1,(light[a]-direct[a])*1.6);
      pixels[p+3]=Math.round(base*8);
    }
  });
  atlas.needsUpdate=true;
}
const patched=new WeakSet();
export function lightRooms(group){
  group.traverse(o=>{
    const mat=o.material;
    if(!mat?.isMeshStandardMaterial||patched.has(mat))return;
    patched.add(mat);
    const prev=mat.onBeforeCompile, key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-room-2';
    mat.onBeforeCompile=function(sh,r){
      prev.call(this,sh,r);
      sh.uniforms.uRooms=field;sh.uniforms.uRoomDay=strength;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 roomPos;')
        .replace('#include <project_vertex>',`#include <project_vertex>
        roomPos=(modelMatrix*vec4(transformed,1.)).xyz;`);
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
        uniform sampler2D uRooms; uniform float uRoomDay; varying vec3 roomPos;`)
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          vec4 roomProbe=texture2D(uRooms,roomPos.xz/vec2(360.,300.)+.5);
          float roomY=roomPos.y-roomProbe.a*31.875/max(roomProbe.r,.01);
          float inside=roomProbe.r*smoothstep(-.12,.02,roomY)*(1.-smoothstep(2.9,4.1,roomY));
          vec3 transfer=vec3(.56,.58,.62)+roomProbe.g*vec3(.49,.55,.63)+roomProbe.b*vec3(.35,.26,.16);
          reflectedLight.indirectDiffuse*=mix(vec3(1.),transfer,inside*uRoomDay);
          reflectedLight.indirectSpecular*=1.-inside*.28;
        `);
    };
  });
}
