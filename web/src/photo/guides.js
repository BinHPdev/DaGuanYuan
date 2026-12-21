import * as GL from 'three';
import { PAVE } from '../terrain.js';
import { OUTER_HAZE } from '../backdrop.js';

// 0.0.31 auxiliary.wgsl.js packs running means as RG, B/Nz, Nx/Ny
// in three r32uint layers. Preserve half floats and top-down orientation.
export async function readGuides(renderer,aux,w,h) {
  const layers=await Promise.all([0,1,2].map(z=>renderer.backend.copyTextureToBuffer(aux,0,0,w,h,z)));
  const albedo=new Uint16Array(w*h*4), normal=new Uint16Array(w*h*4);
  const [rg,bz,xy]=layers.map(a=>new Uint16Array(a.buffer,a.byteOffset,a.byteLength/2));
  for(let i=0,j=0;i<rg.length;i+=2,j+=4) {
    albedo[j]=rg[i]; albedo[j+1]=rg[i+1]; albedo[j+2]=bz[i];
    normal[j]=xy[i]; normal[j+1]=xy[i+1]; normal[j+2]=bz[i+1];
  }
  return {albedo,normal};
}

// Rasterize optical depth once with atmosphere.js's installed fog chunks.
// A black surface against white fog yields the exact blend factor. Background
// sky already contains haze. The raster camera must use WebGL clip coordinates.
export function haze(ctx,camera,w,h,world) {
  const {renderer}=ctx, view=camera.clone();
  view.coordinateSystem=GL.WebGLCoordinateSystem;
  view.updateProjectionMatrix();
  const target=new GL.WebGLRenderTarget(w,h,{type:GL.HalfFloatType});
  // The live override pass skips leaf cards and draws the distant sky
  // cylinders solid. Rasterize the actual retained meshes and atlas UVs.
  const scene=new GL.Scene(), cache=new Map();
  scene.background=new GL.Color(0);
  scene.fog=ctx.scene.fog.clone();
  scene.fog.color.setRGB(1,1,1);
  const labels=[null], sun=ctx.sunDir();
  const court=PAVE.map(([x,z,w,d])=>`all(lessThan(abs(vFogW.xz-vec2(${x},${z})),vec2(${w},${d})))`).join(' || ');
  function mask(src,mesh) {
    const cut=src.alphaTest>0 && (src.map || src.alphaMap);
    const water=src.ior===1.33 && ctx.TIMES[ctx.timeIdx].hdri==='dusk';
    const surface=src.userData.surface;
    // A shared rocks-v material covers several distinct geometry families.
    const key=surface==='rock' ? src.id+'/'+mesh.userData.sourceLabel : src;
    const label=mesh.userData.sourceLabel || mesh.name;
    if(cache.has(key)) {
      const entry=labels[cache.get(key).userData.slot];
      if(entry && entry.meshes.length<8 && !entry.meshes.includes(label)) entry.meshes.push(label);
      return cache.get(key);
    }

    const black=new GL.MeshBasicMaterial({color:0,side:GL.DoubleSide});
    // Half floats represent integers through 2048 exactly.
    const slot=labels.length<=2048 ? labels.length : 0;
    if(slot) labels.push({surface,key:src.userData.sourceKey || src.type,id:src.userData.sourceId,meshes:[label]});
    black.userData.slot=slot;
    if(surface==='willow' && cut && src.map && mesh.geometry.attributes.color) black.vertexColors=true;
    if(cut) Object.assign(black,{map:src.map,alphaMap:src.alphaMap,alphaTest:src.alphaTest,opacity:src.opacity});
    black.customProgramCacheKey=()=>water ? 'fogWater' : 'fogLand'+(surface || '');
    black.onBeforeCompile=shader=>{
      // Red remains optical depth. Green identifies visible materials for
      // matching the path tracer's first-hit guides to the live reference.
      shader.uniforms.photoSlot={value:slot};
      shader.fragmentShader='uniform float photoSlot;\n'+shader.fragmentShader;
      let tag=({dressed:'5.',lattice:'7.',paving:'8.',willow:'9.'})[surface] || '0.';
      let detail='1.';
      if(surface==='terrain') tag=`((${court}) ? 8. : 0.)`;
      if(surface==='willow' && !black.vertexColors) tag='0.';
      if(surface==='rock' || surface==='roof' || black.vertexColors) {
        let code='photoUV=uv;';
        if(surface==='rock') tag='1.+clamp(floor(photoUV.x*.5),0.,3.)';
        if(surface==='roof') {
          tag='(photoUV.y>=0. && photoUV.y<240. ? 6. : 0.)';
          detail='-cos(photoUV.x*25.132741)*smoothstep(1.5,3.,1./max(.0001,fwidth(photoUV.x)*4.))';
        }
        if(surface==='willow') {
          // flora.js strandMaterial: preserve the daylight hue of upward sprays.
          code=`vec3 wn=normal;
            #ifdef USE_INSTANCING
            wn=mat3(instanceMatrix)*wn;
            #endif
            wn=normalize(mat3(modelMatrix)*wn);
            photoUV=vec2(smoothstep(-.2,.8,dot(wn,vec3(${sun.x},${sun.y},${sun.z}))),smoothstep(-.12,.72,wn.y));`;
          detail='vColor.g*texture2D(map,vMapUv).g*(1.13+.53*photoUV.x+photoUV.y*(.85+2.25*photoUV.x))';
        }
        shader.vertexShader='varying vec2 photoUV;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\n'+code);
        shader.fragmentShader='varying vec2 photoUV;\n'+shader.fragmentShader;
      }
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>', '#include <common>\n'+OUTER_HAZE)
        .replace('#include <fog_fragment>', `
          #include <fog_fragment>
          gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.),outerMist(vFogW))*${water ? '0.12' : '1.0'};
          gl_FragColor.gba=vec3(${tag},photoSlot,${detail});`);
    };
    cache.set(key,black);
    return black;
  }
  // Independent GL handles prevent disposing a proxy from invalidating
  // the live renderer's VAOs. Willow lighting also needs the source normals.
  const geometries=new Map();
  function geometry(src,willow) {
    if(!geometries.has(src)) {
      const g=new GL.BufferGeometry();
      for(const name of willow ? ['position','uv','uv1','normal','color'] : ['position','uv','uv1']) {
        const a=src.attributes[name];
        if(a) g.setAttribute(name,a.isInterleavedBufferAttribute ? a.clone() :
          new GL.BufferAttribute(a.array,a.itemSize,a.normalized));
      }
      if(src.index) g.setIndex(new GL.BufferAttribute(src.index.array,1));
      g.groups=src.groups;
      g.boundingSphere=src.boundingSphere;
      geometries.set(src,g);
    }
    return geometries.get(src);
  }
  const prev=renderer.getRenderTarget(), shadows=renderer.shadowMap.enabled;
  try {
    for(const mesh of world.children) {
      if(!mesh.isMesh || mesh.name==='草丛') continue;
      const mat=Array.isArray(mesh.material) ? mesh.material.map(m=>mask(m,mesh)) : mask(mesh.material,mesh);
      const g=geometry(mesh.geometry,mesh.material.userData?.surface==='willow');
      const proxy=mesh.isInstancedMesh ? new GL.InstancedMesh(g,mat,0) : new GL.Mesh(g,mat);
      if(mesh.isInstancedMesh) {
        proxy.instanceMatrix=new GL.InstancedBufferAttribute(mesh.instanceMatrix.array,16);
        proxy.count=mesh.count;
      }
      proxy.matrixAutoUpdate=false;
      proxy.matrix.copy(mesh.matrix);
      scene.add(proxy);
    }
    renderer.shadowMap.enabled=false;
    renderer.setRenderTarget(target);
    renderer.render(scene,view);
    const data=new Uint16Array(w*h*4);
    renderer.readRenderTargetPixels(target,0,0,w,h,data);
    data.labels=labels;
    return data;
  } finally {
    renderer.shadowMap.enabled=shadows;
    renderer.setRenderTarget(prev);
    for(const mesh of scene.children) if(mesh.isInstancedMesh) mesh.dispose();
    for(const g of geometries.values()) g.dispose();
    for(const m of cache.values()) m.dispose();
    target.dispose();
  }
}
