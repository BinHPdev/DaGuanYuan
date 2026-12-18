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
    vertices.push(x*.025,0,z*.025, x*.047,0,z*.047, x*.095,.09+i*.013,z*.095);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const mesh = new T.InstancedMesh(g,new T.MeshStandardMaterial({color:'#62733b',side:T.DoubleSide,roughness:1}),60000);
  const matrix = new T.Matrix4(), scale = new T.Vector3();
  let count = 0;
  // World-locked jittered cells. Interpolate the same two triangles as PlaneGeometry.
  for (let i=Math.floor(eye.x*3)-120; i<=eye.x*3+120;i++)
    for (let j=Math.floor(eye.z*3)-120; j<=eye.z*3+120;j++) {
      let seed = (Math.imul(i,73856093)^Math.imul(j,19349663))>>>0;
      const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const x=(i+rand())/3, z=(j+rand())/3;
      const u=x/420+.5, v=z/360+.5;
      if (u<=0 || u>=1 || v<=0 || v>=1 || Math.hypot(x-eye.x,z-eye.z)>40) continue;
      if (path.data[4*(Math.floor(v*path.height)*path.width+Math.floor(u*path.width))]<136 ||
          PAVE.some(([a,b,w,d])=>Math.abs(x-a)<w && Math.abs(z-b)<d)) continue;
      const gx=u*336, gz=v*288, k=Math.floor(gz)*337+Math.floor(gx);
      const a=gx%1, b=gz%1, h=n=>ground.getY(k+n);
      const y=a+b<1 ? h(0)*(1-a-b)+a*h(1)+b*h(337) : h(338)*(a+b-1)+(1-a)*h(337)+(1-b)*h(1);
      const t=4*(Math.floor((1-v)*rt.height)*rt.width+Math.floor(u*rt.width));
      if (y<.36 || cover[t]>y+.02 || Math.hypot(x-eye.x,z-eye.z,y-eye.y)>40) continue;
      matrix.makeRotationY(rand()*6.283).scale(scale.setScalar(.58+rand()*.85)).setPosition(x,y-.01,z);
      mesh.setMatrixAt(count++,matrix);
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
    e[13]=-.46*rise;
  } else m.scale(new T.Vector3(fit,fit,fit));
}

export function convert(ctx,camera,sequence=false) {
  const scene=new T.Scene(), eye=camera.position;
  const stats={ meshes:0, geometries:0, instances:0, triangles:0, culled:0, culledInstances:0, skipped:0, bvhMs:0, materials:[] };
  const materials=factory(ctx,stats), geometries=new Map();
  const projection=camera.projectionMatrix.clone();
  projection.elements[0]/=sequence ? 2 : 1.2;
  projection.elements[5]/=sequence ? 2 : 1.2;
  const frustum=new T.Frustum().setFromProjectionMatrix(projection.multiply(camera.matrixWorldInverse));
  const sphere=new T.Sphere(), matrix=new T.Matrix4(), tint=new T.Color();
  const radius=eye.y>20 ? 520 : 260;
  const group=ctx.scene.getObjectByName('grass');
  const tufts=grass(ctx,eye,group);
  function keep(bounds, world, outer) {
    sphere.copy(bounds).applyMatrix4(world);
    const d=sphere.distanceToPoint(eye);
    return (d<=radius && frustum.intersectsSphere(sphere)) || (!outer && d<=60);
  }
  // RoofRange packs a shadow prefix and transient camera indices. Select one
  // contiguous skin per retained roof from its immutable source instead.
  function roof(o) {
    const {records,source}=o.pool, slices=[];
    let total=0;
    for (const r of records) {
      if (!keep(r.sphere,o.matrixWorld,false)) continue;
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
  function geometry(o) {
    const src=o.geometry;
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
    if(o.name==='water') {
      // wetSurface() strips the plane UVs and tangent frame. Without a
      // tangent the tracer skips normalMap entirely.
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
  function visit(o,outer=false) {
    if (!o || !o.visible) return;
    if (o===group || o===ctx.rain || o===ctx.snowfall || o.name==='sky' || distantLayer(o,ctx.backdrop) ||
        o.isSprite || o.isLine || o.isPoints || o.isReflector || o.userData.helper ||
        /reflection|nametag|nameplate|label|helper/i.test(o.name)) { stats.skipped++; return; }
    outer ||= o===ctx.backdrop;
    if (o.isMesh && o.material.visible!==false && o.material.opacity!==0 && o.geometry.attributes.position) {
      include(o,outer);
    }
    for (const child of o.children) visit(child,outer);
  }
  const nearby=new Set();
  function include(o,outer) {
    if (!o.isInstancedMesh && o.geometry.boundingSphere && !o.pool &&
        !keep(o.geometry.boundingSphere,o.matrixWorld,outer)) { stats.culled++; return; }
    const g=geometry(o);
    if (g.index?.count===0 || !g.attributes.position.count) { stats.culled++; return; }
    const mixed=o.geometry.userData.kind==='mixed' && o.parent?.name==='bankRocks';
    let ids, near=false;
    if (o.isInstancedMesh) {
      ids=[];
      for (let i=0;i<o.count;i++) {
        o.getMatrixAt(i,matrix);
        if(mixed) seatBank(matrix);
        if (keep(g.boundingSphere,matrix.premultiply(o.matrixWorld),outer)) {
          ids.push(i);
          near ||= sphere.distanceToPoint(eye)<=20;
        }
      }
      stats.culledInstances+=o.count-ids.length;
      if (!ids.length) { stats.culled++; return; }
    } else if (!keep(g.boundingSphere,o.matrixWorld,outer)) { stats.culled++; return; }
    if(near || (!ids && sphere.distanceToPoint(eye)<=20)) {
      const label=o.name || o.parent?.name || o.geometry.type;
      for(const m of [o.material].flat()) nearby.add(label+' / '+(m.name || m.type)+' #'+m.id);
    }
    const get=m=>materials.get(m,o);
    const mat=Array.isArray(o.material) ? o.material.map(get) : get(o.material);
    const mesh=ids ? new T.InstancedMesh(g,mat,!mixed && ids.length===o.count ? 0 : ids.length) : new T.Mesh(g,mat);
    if (ids && !mixed && ids.length===o.count) {
      mesh.instanceMatrix=o.instanceMatrix;
      mesh.instanceColor=o.instanceColor;
      mesh.count=o.count;
    } else if (ids) {
      ids.forEach((id,i)=>{
        o.getMatrixAt(id,matrix);
        if(mixed) seatBank(matrix);
        mesh.setMatrixAt(i,matrix);
        if (o.instanceColor) { o.getColorAt(id,tint); mesh.setColorAt(i,tint); }
      });
    }
    mesh.matrixAutoUpdate=false;
    mesh.matrix.copy(o.matrixWorld);
    mesh.name=o.name;
    add(mesh);
  }
  function dispose() {
    materials.dispose();
    for (const g of geometries.values()) g.dispose();
    tufts?.geometry.dispose();
    tufts?.material.dispose();
    for (const m of scene.children) if (m.isInstancedMesh) m.dispose();
  }
  try {
    visit(ctx.scene);
    console.info('[photo] 20m meshes',JSON.stringify([...nearby]));
    if (tufts?.count) {
      add(tufts);
      const {r,g,b}=tufts.material.color;
      stats.materials.push({id:tufts.material.id,label:tufts.name,luminance:.2126*r+.7152*g+.0722*b});
    }
    stats.materialWarnings=stats.materials.filter(({luminance:y})=>y<.02 || y>.85);
    const names=stats.materialWarnings.slice(0,10).map(m=>m.label).join('、');
    if(names) console.warn(`[photo] 材质底色亮度异常 ${stats.materialWarnings.length} 项，前 10 项：${names}`);
    console.info('[photo] 石材线性底色夹取前后',JSON.stringify(stats.stoneAlbedo));
    stats.geometries=new Set(scene.children.map(m=>m.geometry)).size;
    return { scene,stats,dispose };
  } catch (e) { dispose(); throw e; }
}
