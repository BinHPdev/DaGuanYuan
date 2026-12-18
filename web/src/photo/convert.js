import * as T from 'three/webgpu';
import { PAVE } from '../terrain.js';
import { pathField } from '../paths.js';
import { factory } from './materials.js';

export function distantLayer(o,backdrop) {
  return o.parent===backdrop && o.isMesh && (o.geometry.type==='RingGeometry' ||
    (o.geometry.type==='CylinderGeometry' && !!o.material.uniforms?.uDark));
}

function grass(ctx, eye, group) {
  if (eye.y > 40 || !group?.visible) return;
  const ground = ctx.scene.getObjectByName('terrain').geometry.attributes.position;
  const path = pathField.value.image;
  const rt = group.userData.occlusion.texture.renderTarget;
  const cover = new Float32Array(rt.width*rt.height*4);
  ctx.renderer.readRenderTargetPixels(rt,0,0,rt.width,rt.height,cover);
  const vertices = [];
  for (let i=0;i<5;i++) {
    const a = i*2.4, x = Math.cos(a), z = Math.sin(a);
    vertices.push(x*.024-z*.003,0,z*.024+x*.003, x*.024+z*.003,0,z*.024-x*.003, x*.075,.065+i*.012,z*.075);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const mesh = new T.InstancedMesh(g,new T.MeshStandardMaterial({color:'#62733b',side:T.DoubleSide,roughness:1}),190000);
  const matrix = new T.Matrix4(), scale = new T.Vector3();
  g.computeVertexNormals();
  const tint=new T.Color();
  let count = 0;
  // World-locked jittered cells. Interpolate the same two triangles as PlaneGeometry.
  for (let i=Math.floor(eye.x*8)-320; i<=eye.x*8+320;i++)
    for (let j=Math.floor(eye.z*8)-320; j<=eye.z*8+320;j++) {
      let seed = (Math.imul(i,73856093)^Math.imul(j,19349663))>>>0;
      const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const copies=Math.hypot(i/8-eye.x,j/8-eye.z)<16 ? 2 : 1;
      for(let blade=0;blade<copies;blade++) {
        const x=(i+rand())/8, z=(j+rand())/8;
        if (Math.hypot(x-eye.x,z-eye.z)>16 && ((i%2)!==0 || (j%2)!==0)) continue;
        const u=x/420+.5, v=z/360+.5;
        if (u<=0 || u>=1 || v<=0 || v>=1 || Math.hypot(x-eye.x,z-eye.z)>40) continue;
        if (path.data[4*(Math.floor(v*path.height)*path.width+Math.floor(u*path.width))]<136 ||
            PAVE.some(([a,b,w,d])=>Math.abs(x-a)<w && Math.abs(z-b)<d)) continue;
        const gx=u*336, gz=v*288, k=Math.floor(gz)*337+Math.floor(gx);
        const a=gx%1, b=gz%1, h=n=>ground.getY(k+n);
        const y=a+b<1 ? h(0)*(1-a-b)+a*h(1)+b*h(337) : h(338)*(a+b-1)+(1-a)*h(337)+(1-b)*h(1);
        const t=4*(Math.floor((1-v)*rt.height)*rt.width+Math.floor(u*rt.width));
        if (y<.36 || cover[t]>y+.02 || Math.hypot(x-eye.x,z-eye.z,y-eye.y)>40) continue;
        // Denser cells near the eye, with each blade rooted on its own triangle.
        matrix.makeRotationY(rand()*6.283).scale(scale.setScalar(.58+rand()*.85)).setPosition(x,y-.01,z);
        mesh.setColorAt(count,tint.setRGB(.69+rand()*.62,.72+rand()*.53,.54+rand()*.6));
        mesh.setMatrixAt(count++,matrix);
      }
    }
  mesh.count=count;
  mesh.name='草丛';
  return mesh;
}

// Bake the mixed-bank vertex transform from rocks.js into the instance
// matrix. Both culling and the BLAS instance must see the corrected shape.
function seatBank(m) {
  const e=m.elements;
  const sx=Math.hypot(e[0],e[1],e[2]), sz=Math.hypot(e[8],e[9],e[10]);
  const fit=Math.min(1,1.03/Math.max(sx,sz));
  if(e[13]<-.24) {
    const rise=T.MathUtils.clamp(sx*fit,.32,.70);
    const sy=Math.hypot(e[4],e[5],e[6]);
    m.scale(new T.Vector3(rise/sx,rise/sy,rise/sz));
    e[13]=-.46*rise; // orthogonal TRS maps the shader’s inverse-axis lift to world Y
  } else m.scale(new T.Vector3(fit,fit,fit));
}

// rocks-v only moves instanced family 1. The massif shader has no
// discard. Shorten isolated, outward one-ring cones on the photo copy
// without opening a hole or welding opposite sides of a cave.
function softenPeaks(g,stats) {
  const {position:p,normal:n}=g.attributes, ids=g.index.array;
  const sums=new Float64Array(p.count*5);
  for(let i=0;i<ids.length;i++) {
    const j=ids[i]*5;
    for(let edge=1;edge<=2;edge++) {
      const v=ids[i-i%3+(i+edge)%3], x=p.getX(v), y=p.getY(v), z=p.getZ(v);
      sums[j]+=x; sums[j+1]+=y; sums[j+2]+=z;
      sums[j+3]+=x*x+y*y+z*z;
      sums[j+4]++;
    }
  }
  const center=new T.Vector3(), delta=new T.Vector3(), normal=new T.Vector3();
  let out;
  for(let i=0;i<p.count;i++) {
    const j=5*i, count=sums[j+4];
    if(count<6) continue;
    center.fromArray(sums,j).divideScalar(count);
    const spread=Math.sqrt(Math.max(0,sums[j+3]/count-center.lengthSq()));
    delta.fromBufferAttribute(p,i).sub(center);
    const height=delta.dot(normal.fromBufferAttribute(n,i));
    if(height<=1.15*spread || height<.045 || height<.8*delta.length()) continue;
    out ??= p.clone();
    center.addScaledVector(delta,.62*spread/height);
    out.setXYZ(i,center.x,center.y,center.z);
    stats.softenedPeaks++;
  }
  if(out) g.setAttribute('position',out);
}

// flora.js compacts LOD buffers using the live camera before conversion.
// Request a box covering the site for this synchronous snapshot. The camera
// position still selects near/mid/far detail. Restore the live buffers even
// when a bake fails, and never retain a reference to a compacted array.
function snapshotFlora(ctx,eye,visit) {
  const flora=ctx.scene.getObjectByName('flora');
  if(!flora) return visit();
  const cam=ctx.camera, position=cam.position.clone(), fov=cam.fov;
  const projection=cam.projectionMatrix.clone();
  try {
    cam.position.copy(eye);
    cam.fov=-1; // invalidate flora's cached fov without rebuilding perspective
    cam.projectionMatrix.makeOrthographic(-1200,1200,1200,-1200,-1200,1200);
    flora.updateMatrixWorld(true);
    visit();
  } finally {
    cam.fov=fov;
    cam.position.copy(position);
    cam.projectionMatrix.copy(projection);
    flora.updateMatrixWorld(true);
  }
}

export function convert(ctx,camera) {
  const scene=new T.Scene(), eye=camera.position;
  const stats={ meshes:0, geometries:0, instances:0, triangles:0, culled:0, culledInstances:0, skipped:0, bvhMs:0, materials:[], vegetationLOD:{}, softenedPeaks:0, degenerateRocks:0, reorientedRocks:0 };
  const materials=factory(ctx,stats), geometries=new Map();
  const sphere=new T.Sphere(), matrix=new T.Matrix4(), tint=new T.Color();
  const radius=eye.y>20 ? 520 : 260;
  const group=ctx.scene.getObjectByName('grass');
  const tufts=grass(ctx,eye,group);
  function keep(bounds, world) {
    sphere.copy(bounds).applyMatrix4(world);
    const d=sphere.distanceToPoint(eye);
    return d<=radius;
  }
  // RoofRange packs a shadow prefix and transient camera indices. Select one
  // contiguous skin per retained roof from its immutable source instead.
  function roof(o) {
    const {records,source}=o.pool, slices=[];
    let total=0;
    for (const r of records) {
      if (!keep(r.sphere,o.matrixWorld)) continue;
      const d=eye.distanceTo(sphere.center), [far,low,mid,high]=r.counts;
      let start=r.offset, count=far;
      if (high && d<18) { start+=far+low+mid-r.ends; count=high+r.ends; }
      else if (mid && d<32) { start+=far+low; count=mid; }
      else if (d<40) { start+=far; count=low; }
      slices.push(source.subarray(start,start+count));
      total+=count;
    }
    const out=new source.constructor(total);
    let k=0;
    for (const s of slices) { out.set(s,k); k+=s.length; }
    return out;
  }
  const tiles=[];
  function geometry(o,tile) {
    const src=o.geometry;
    if(tile!=null) {
      if(!tiles[tile]) {
        const card=geometry(o).clone(), uv=card.attributes.uv;
        for(let i=0;i<uv.count;i++)
          uv.setXY(i,(uv.getX(i)+tile%2)/2,(uv.getY(i)+Math.floor(tile/2))/2);
        tiles[tile]=card;
      }
      return tiles[tile];
    }
    if (geometries.has(src)) return geometries.get(src);
    // Workers reorder indices and setScene installs boundsTree and tangents.
    // Isolate this mutable metadata while sharing the large vertex arrays.
    const g=new T.BufferGeometry();
    for (const key of ['position','normal','uv','uv1','color','tangent']) {
      if (src.attributes[key]) g.setAttribute(key,src.attributes[key]);
    }
    const {start,count}=src.drawRange;
    if (src.index || o.pool) {
      const indices=o.pool ? roof(o) : src.index.array.slice(start,start+count);
      g.setIndex(new T.BufferAttribute(indices,1));
    } else if (start || Number.isFinite(count)) {
      const n=Math.min(count,g.attributes.position.count-start);
      g.setIndex(new T.BufferAttribute(Uint32Array.from({length:n},(_,i)=>start+i),1));
    }
    if(o.name==='water' || (o.parent?.name==='water' && o.parent.material===o.material)) {
      // wetSurface and the raised feeder strip both use world XZ metres.
      const pos=g.attributes.position, coords=new Float32Array(pos.count*2);
      for(let i=0;i<pos.count;i++) {
        coords[2*i]=pos.getX(i)/420+.5;
        coords[2*i+1]=.5-pos.getZ(i)/360;
      }
      g.setAttribute('uv',new T.BufferAttribute(coords,2));
      g.deleteAttribute('normal');
      g.deleteAttribute('tangent');
      g.computeVertexNormals();
      g.computeTangents();
    }
    if (!Array.isArray(o.material) && o.material.customProgramCacheKey().includes('rocks-v')) {
      // Keep rocks.js SDF gradient normals across irregular tessellation.
      if(['massif','taihu','huang'].includes(src.userData.kind) && g.index && g.attributes.normal) softenPeaks(g,stats);
      const pos=g.attributes.position, ids=g.index?.array;
      const a=new T.Vector3(), u=new T.Vector3(), v=new T.Vector3();
      const n=g.attributes.normal, gradient=new T.Vector3();
      if(ids) {
        let k=0;
        for(let i=0;i<ids.length;i+=3) {
          a.fromBufferAttribute(pos,ids[i]);
          u.fromBufferAttribute(pos,ids[i+1]).sub(a);
          v.fromBufferAttribute(pos,ids[i+2]).sub(a);
          const longest=Math.max(u.lengthSq(),v.lengthSq(),u.distanceToSquared(v));
          if(!(u.cross(v).lengthSq()>Math.max(1e-20,longest*longest*1e-10))) {
            stats.degenerateRocks++;
            continue;
          }
          // The live shader keeps the SDF normal even on back faces.
          // The tracer flips it with the winding. Use all three gradients
          // instead of just the first vertex at sharp overhangs.
          if(n) {
            gradient.fromBufferAttribute(n,ids[i])
              .add(a.fromBufferAttribute(n,ids[i+1])).add(v.fromBufferAttribute(n,ids[i+2]));
            if(u.dot(gradient)<0) {
              const tmp=ids[i+1];
              ids[i+1]=ids[i+2];
              ids[i+2]=tmp;
              stats.reorientedRocks++;
            }
          }
          if(k!==i) ids.copyWithin(k,i,i+3);
          k+=3;
        }
        if(k!==ids.length) g.setIndex(new T.BufferAttribute(ids.slice(0,k),1));
      }
      if(!g.attributes.normal) g.computeVertexNormals();
      // rocks.js decodes packed fall height and cavity BEFORE interpolation.
      // No alpha discard in rocks-v18, including at the lips of cavities.
      const coords=g.attributes.uv?.clone();
      if(coords) {
        for(let i=0;i<coords.count;i++) {
          const v=coords.getY(i);
          if(v<0) coords.setY(i,(Math.floor(-v)-1)/255);
        }
        g.setAttribute('uv',coords);
      }
    }
    if(src.attributes.aCrownAO && g.attributes.color) {
      const col=g.attributes.color.clone(), ao=src.attributes.aCrownAO;
      for(let i=0;i<col.count;i++) {
        const k=1-.49*T.MathUtils.smoothstep(ao.getX(i),.26,.73);
        col.setXYZ(i,col.getX(i)*k,col.getY(i)*k,col.getZ(i)*k);
      }
      g.setAttribute('color',col);
    }
    if(o.name==='outerThickets') {
      // backdrop.js stores a building flag in alpha, not opacity.
      const src=g.attributes.color, rgb=new Float32Array(src.count*3);
      const dusk=ctx.TIMES[ctx.timeIdx].hdri==='dusk';
      for(let i=0;i<src.count;i++) {
        const k=dusk ? (src.getW(i)>.5 ? .18 : .23) : 1;
        rgb.set([src.getX(i)*k,src.getY(i)*k,src.getZ(i)*k],3*i);
      }
      g.setAttribute('color',new T.BufferAttribute(rgb,3));
      g.computeVertexNormals();
    }
    if (Array.isArray(o.material)) g.groups=src.groups.map(group=>({...group}));
    g.computeBoundingSphere();
    geometries.set(src,g);
    return g;
  }
  function add(mesh) {
    scene.add(mesh);
    const n=mesh.isInstancedMesh ? mesh.count : 1;
    stats.meshes++;
    if (mesh.isInstancedMesh) stats.instances+=n;
    stats.triangles+=n*(mesh.geometry.index || mesh.geometry.attributes.position).count/3;
  }
  function visit(o,flora=false) {
    if (!o || !o.visible) return;
    if(distantLayer(o,ctx.backdrop) && o.material.uniforms?.uDark)
      stats.vegetationLOD['skyStrip'+o.geometry.parameters.radiusTop]={method:'live shader / dome',instances:1};
    if (o===group || o===ctx.rain || o===ctx.snowfall || o.name==='sky' || distantLayer(o,ctx.backdrop) ||
        o.isSprite || o.isLine || o.isPoints || o.isReflector || o.userData.helper ||
        /reflection|nametag|nameplate|label|helper/i.test(o.name)) { stats.skipped++; return; }
    flora ||= o.name==='flora';
    if (o.isMesh && o.material.visible!==false && o.material.opacity!==0 && o.geometry.attributes.position) {
      if(o.name==='cityTrees') {
        for(let tile=0;tile<4;tile++) include(o,true,tile);
      } else include(o,flora || /^outer(Canopy|Thickets|Trunks)|^bankSedges$/.test(o.name) ||
        (o.parent?.name==='terrain' && o.material.side===T.DoubleSide && o.material.isMeshLambertMaterial));
    }
    for (const child of o.children) visit(child,flora);
  }
  // lodSet registers each variant in near/mid/far order. Compacted
  // transforms belong to the selected level, even when its template changes.
  function template(o) {
    if(!o.material.isShaderMaterial || !/-(far|mid)$/.test(o.name)) return o;
    const base=o.name.replace(/-(far|mid)$/,'');
    const siblings=o.parent.children, index=siblings.indexOf(o);
    const variant=siblings.slice(0,index).filter(m=>m.name===o.name).length;
    for(const name of o.name.endsWith('-far') ? [base+'-mid',base] : [base]) {
      const next=siblings.filter(m=>m.name===name)[variant];
      if(next && !next.material.isShaderMaterial) return next;
    }
    return o;
  }
  const nearby=new Set();
  function matFamilyOne(o) {
    return o.isInstancedMesh && !Array.isArray(o.material) &&
      o.material.customProgramCacheKey().includes('rocks-v') &&
      Math.floor(o.geometry.attributes.uv?.getX(0)*.5)===1;
  }
  function include(o,flora,tile) {
    if (!o.isInstancedMesh && o.geometry.boundingSphere && !o.pool &&
        !keep(o.geometry.boundingSphere,o.matrixWorld)) { stats.culled++; return; }
    const model=flora ? template(o) : o;
    const g=geometry(model,tile);
    if (g.index?.count===0 || !g.attributes.position.count) { stats.culled++; return; }
    const mixed=matFamilyOne(model);
    let ids, near=false;
    if (o.isInstancedMesh) {
      ids=[];
      for (let i=0;i<o.count;i++) {
        if(tile!=null && o.geometry.attributes.aTile.getX(i)!==tile) continue;
        o.getMatrixAt(i,matrix);
        if(mixed) seatBank(matrix);
        if (keep(g.boundingSphere,matrix.premultiply(o.matrixWorld))) {
          ids.push(i);
          near ||= sphere.distanceToPoint(eye)<=20;
        }
      }
      stats.culledInstances+=(tile==null || tile===0 ? o.count : 0)-ids.length;
      if (!ids.length) { stats.culled++; return; }
    } else if (!keep(g.boundingSphere,o.matrixWorld)) { stats.culled++; return; }
    if(near || (!ids && sphere.distanceToPoint(eye)<=20)) {
      const label=o.name || o.parent?.name || o.geometry.type;
      for(const m of [o.material].flat()) nearby.add(label+' / '+(m.name || m.type)+' #'+m.id);
    }
    const get=m=>materials.get(m,model);
    const mat=Array.isArray(model.material) ? model.material.map(get) : get(model.material);
    const mesh=ids ? new T.InstancedMesh(g,mat,!flora && !mixed && ids.length===o.count ? 0 : ids.length) : new T.Mesh(g,mat);
    if (ids && !flora && !mixed && ids.length===o.count) {
      mesh.instanceMatrix=o.instanceMatrix;
      mesh.instanceColor=o.instanceColor;
      mesh.count=o.count;
    } else if (ids) {
      ids.forEach((id,i)=>{
        o.getMatrixAt(id,matrix);
        if(mixed) seatBank(matrix);
        mesh.setMatrixAt(i,matrix);
        if (o.instanceColor || mixed) {
          tint.setScalar(1);
          if(o.instanceColor) o.getColorAt(id,tint);
          if(mixed) {
            const e=matrix.elements;
            const v=Math.sin(e[12]*12.9898+e[14]*78.233)*43758.5453;
            tint.multiplyScalar(.91+.18*(v-Math.floor(v)));
          }
          mesh.setColorAt(i,tint);
        }
      });
    }
    mesh.userData.sourceLabel=[o.parent?.name,o.name,o.geometry.userData.kind].filter(Boolean).join('/') || o.geometry.type;
    mesh.matrixAutoUpdate=false;
    mesh.matrix.copy(o.matrixWorld);
    mesh.name=o.name;
    if(flora) for(const m of [mat].flat()) {
      const name=(o.name || 'vegetation-'+m.id)+(tile==null ? '' : '/atlas'+tile);
      const alpha=!!((m.map || m.alphaMap) && (m.alphaTest>0 || m.transparent));
      const method=alpha ? (m.alphaMap ? 'alphaMap' : 'map.a') :
        o.name==='outerThickets' ? 'vertex RGB / building flag' : 'geometry';
      const entry=stats.vegetationLOD[name] ??= {method,template:model.name,alphaTest:m.alphaTest,
        alphaMap:!!m.alphaMap,transparent:m.transparent,instances:0};
      entry.instances+=mesh.isInstancedMesh ? mesh.count : 1;
      if(!alpha && m.side===T.DoubleSide) console.warn('[photo] 双面植被无 alpha',name,m.id);
    }
    add(mesh);
  }
  function dispose() {
    materials.dispose();
    for(const g of tiles) g?.dispose();
    for (const g of geometries.values()) g.dispose();
    tufts?.geometry.dispose();
    tufts?.material.dispose();
    for (const m of scene.children) if (m.isInstancedMesh) m.dispose();
  }
  try {
    snapshotFlora(ctx,eye,()=>visit(ctx.scene));
    console.info('[photo] 20m meshes',JSON.stringify([...nearby]));
    if (tufts?.count) {
      add(tufts);
      stats.vegetationLOD.grass={method:'geometry',instances:tufts.count,alphaTest:0};
      console.warn('[photo] 双面植被无 alpha',tufts.name,tufts.material.id);
      const {r,g,b}=tufts.material.color;
      stats.materials.push({id:tufts.material.id,label:tufts.name,luminance:.2126*r+.7152*g+.0722*b});
    }
    stats.materialWarnings=stats.materials.filter(({luminance:y})=>y<.02 || y>.85);
    const names=stats.materialWarnings.slice(0,10).map(m=>m.label).join('、');
    if(names) console.warn(`[photo] 材质底色亮度异常 ${stats.materialWarnings.length} 项，前 10 项：${names}`);
    stats.radius=radius;
    stats.keptInstances=stats.instances-(tufts?.count ?? 0);
    stats.grassInstances=tufts?.count ?? 0;
    stats.geometries=new Set(scene.children.map(m=>m.geometry)).size;
    return { scene,stats,dispose };
  } catch (e) { dispose(); throw e; }
}
