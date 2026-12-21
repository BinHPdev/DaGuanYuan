import { PAVE } from '../terrain.js';
import { texSet } from '../pbr.js';
import * as GL from 'three';
import * as T from 'three/webgpu';
import { positionWorld as p, normalWorld, cameraViewMatrix, diffuseColor, uv, vec2, vec3, texture, fract, sin, cos, floor, smoothstep, mix } from 'three/tsl';

function terrainMap({ renderer }, object) {
  const n = 2048, target = new GL.WebGLRenderTarget(n, n);
  const camera = new GL.OrthographicCamera(-210, 210, 180, -180, 1, 400);
  camera.position.y = 200;
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  const material = new GL.MeshStandardMaterial({ vertexColors: true });
  material.onBeforeCompile = shader => {
    object.material.onBeforeCompile(shader, renderer);
    // Keep the terrain's path, paving, bank and seasonal masks. Stop before lighting.
    shader.fragmentShader = shader.fragmentShader
      .replace('smoothstep(28.0, 95.0, vViewPosition.z)', '0.0')
      .replace('#include <lights_fragment_begin>',
      'gl_FragColor = vec4(diffuseColor.rgb,1.0); return;\n#include <lights_fragment_begin>');
  };
  const scene = new GL.Scene();
  scene.add(new GL.Mesh(object.geometry, material));
  const prev = renderer.getRenderTarget(), shadows = renderer.shadowMap.enabled;
  const data = new Uint8Array(n * n * 4);
  try {
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, n, n, data);
    if (!data.some((v,i)=>i%4!==3 && v>0)) throw Error('地表反照率烘焙失败');
  } finally {
    renderer.setRenderTarget(prev);
    renderer.shadowMap.enabled = shadows;
    target.dispose();
    material.dispose();
  }
  const map = new T.DataTexture(data, n, n);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Bake the live GLSL up to its world-space slope, including flow, gusts,
// rain and bank shelter. Tangent +U is +X and +V is -Z on wetSurface.
function water(time,src,object,renderer) {
  const n=2048, target=new GL.WebGLRenderTarget(n,n);
  const camera=new GL.OrthographicCamera(-210,210,180,-180,1,400);
  camera.position.y=200;
  camera.up.set(0,0,-1);
  camera.lookAt(0,0,0);
  const end=src.fragmentShader.indexOf('vec3 n = normalize(vec3(-g.x');
  if(end<0) throw Error('水面波纹着色器已变化');
  const shader=new GL.ShaderMaterial({
    uniforms:src.uniforms,vertexShader:src.vertexShader,
    fragmentShader:src.fragmentShader.slice(0,end)+
      `float shelter=coverAt(p*vec2(1.,-1.)/uCoverSize+.5);
       gl_FragColor=vec4(.5+vec2(-g.x,g.y)*2.5,smoothstep(.0,.8,column),1.-.82*shelter);}`
  });
  const mesh=new GL.Mesh(object.geometry,shader);
  const data=new Uint8Array(n*n*4), prev=renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(target);
    renderer.render(mesh,camera);
    renderer.readRenderTargetPixels(target,0,0,n,n,data);
  } finally {
    renderer.setRenderTarget(prev);
    shader.dispose();
    target.dispose();
  }
  const normalMap=new T.DataTexture(data,n,n);
  normalMap.magFilter=normalMap.minFilter=T.LinearFilter;
  normalMap.needsUpdate=true;
  // Optically deep water: negligible return from the bed, tinted residual
  // scattering and a clear Fresnel interface above it.
  const color=new T.Color(time.water[0]).multiplyScalar(.32);
  const m=new T.MeshPhysicalNodeMaterial();
  m.color.copy(color);
  m.roughness=.04;
  m.ior=1.33;
  m.metalness=0;
  m.specularIntensity=1;
  // Restore short wavelengths suppressed by the 20 cm bake footprint.
  // Modulate the wave phase across the wind to break up reflected lines.
  const field=texture(normalMap,uv());
  const slope=field.xy.sub(.5).mul(.56);
  const bend=sin(p.x.mul(1.31).add(p.z.mul(.84))).mul(.11)
    .add(sin(p.z.mul(2.17).sub(p.x.mul(.58))).mul(.07));
  const run=p.x.mul(.63).add(p.z.mul(.78));
  const ripple=sin(run.add(bend).mul(13.66)).add(sin(run.sub(bend.mul(.6)).mul(24.17)).mul(.58));
  const chop=ripple.mul(.021).mul(field.b.mul(.8).add(.2));
  const wave=vec2(slope.x.add(chop.mul(.32)),slope.y.negate().add(chop)).mul(field.a);
  m.normalNode=vec3(wave.x,1,wave.y).normalize().transformDirection(cameraViewMatrix);
  m.colorNode=mix(vec3(.018,.016,.009),diffuseColor.rgb,field.b).mul(field.a.mul(.72).add(.28));
  return {m,normalMap};
}

// Only use attributes supplied by MaterialGraphBuilder. diffuseColor contains the
// tracer's base map. The tracer applies vertex and instance tints afterwards.
const hash = v => fract(sin(v.dot(vec2(127.1,311.7))).mul(43758.5453));
const luminance=c=>.2126*c.r+.7152*c.g+.0722*c.b;
// A 420 m terrain bake cannot resolve centimetre joints. Recreate
// terrain.js paveStone's staggered courses at the ray hit instead.
function pavingDetail() {
  let mask;
  for(const [x,z,w,d] of PAVE) {
    const edge=p.xz.sub(vec2(x,z)).abs().sub(vec2(w,d));
    const inside=smoothstep(-.05,.05,edge.x.max(edge.y)).oneMinus();
    mask=mask ? mask.max(inside) : inside;
  }
  const row=floor(p.z.div(.8));
  const x=p.x.add(hash(vec2(row,3.7)).mul(1.7));
  const boundary=id=>id.mul(1.2).add(hash(vec2(id,row)).sub(.5).mul(.5));
  const k=floor(x.div(1.2));
  const cell=x.lessThan(boundary(k)).select(k.sub(1),
    x.greaterThan(boundary(k.add(1))).select(k.add(1),k));
  const side=x.sub(boundary(cell)).min(boundary(cell.add(1)).sub(x));
  const end=fract(p.z.div(.8).add(.5)).sub(.5).abs().mul(.8);
  const seam=smoothstep(.003,.014,side.min(end));
  const variation=hash(vec2(cell,row).add(.31)).mul(.24).add(.88);
  return mix(1,variation.mul(seam.mul(.62).add(.38)),mask);
}

function weather(m, src, key, compact, sun, average) {
  const base = diffuseColor.rgb;
  const grain = hash(floor(p.xz.add(p.y).mul(41)));
  let c;
  if (src.userData.roofTile) {
    const tile = uv().mul(4);
    // arch.js: one pitch per column, 30 cm per course, LOD offsets
    // in multiples of 64 UV units. Pan centres lie between two rolls.
    const offset=fract(tile.x).sub(.5).abs();
    const pan=offset.greaterThan(.22).select(1,0);
    const row=floor(tile.x.add(pan.mul(.5))).add(pan.mul(419));
    const run=fract(uv().y.div(64)).mul(256);
    const course=run.add(pan.mul(.54)).add(hash(vec2(row,7.1)).mul(.12));
    const id=vec2(row,floor(course)), fired=hash(id);
    const tint=hash(id.add(17));
    const warmth=smoothstep(.88,1,tint).sub(smoothstep(.88,1,tint.oneMinus()));
    const shaded=smoothstep(-.2,.55,normalWorld.dot(vec3(sun.x,sun.y,sun.z))).oneMinus();
    // One patch per four courses (1.2 m), centred between roll crests.
    // Jitter its ends and feather its edges without scattering individual green tiles.
    const gutter=floor(tile.x.add(.5));
    const along=run.add(hash(vec2(gutter,13)).mul(4));
    const seed=vec2(gutter,floor(along.div(4)));
    const wet=hash(seed.add(33));
    const edge=grain.sub(.5).mul(.045);
    const eave=smoothstep(.8,1.1,run.mul(.30)).oneMinus();
    const chance=shaded.mul(.07).add(eave.mul(.14)).add(.16);
    // tileSkin radius = .21 pitch. At offset .182 the cylinder is
    // already below half height. Keep the noise inside this boundary.
    const across=smoothstep(.184,.36,offset).mul(smoothstep(.18,.32,offset.add(edge)));
    const ends=smoothstep(.14,.49,fract(along.div(4)).sub(.5).abs().add(edge)).oneMinus();
    const moss=across.mul(ends).mul(smoothstep(wet.sub(.09),wet.add(.09),chance));
    const lap=smoothstep(0,.105,fract(course)).mul(.29).add(.71);
    const roll=cos(tile.x.mul(6.2831853)).mul(-.31).add(1);
    const clay=mix(base,vec3(.092,.09,.082),.40)
      .mul(vec3(1).add(vec3(.09,0,-.12).mul(warmth)));
    const olive=mix(vec3(.102,.125,.051),vec3(.147,.162,.065),wet);
    const Y=vec3(.2126,.7152,.0722);
    const green=olive.mul(clay.mul(roll).dot(Y).mul(.82).div(olive.dot(Y)).min(1));
    c=mix(clay.mul(roll),green,moss).mul(lap).mul(fired.mul(.45).add(.775))
      .mul(eave.mul(.14).oneMinus());
    c=uv().y.greaterThan(240).select(vec3(.098,.096,.087).mul(grain.mul(.22).add(.89)),c);
    m.userData.surface='roof';
    m.normalMap=null;
    m.roughnessNode=grain.mul(.08).add(.9);
  } else if (src.userData.tp) {
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    src.onBeforeCompile(shader);
    const scale=shader.uniforms.uTpScale?.value ?? .5;
    const slab=shader.uniforms.uSlab?.value;
    const scan = m.map;
    const q = p.mul(scale), w = normalWorld.abs().pow(4);
    const sample = coord => scan ? texture(scan, fract(coord)).rgb : vec3(.25);
    const tri = sample(q.zy).mul(w.x).add(sample(q.xz).mul(w.y)).add(sample(q.xy).mul(w.z))
      .div(w.x.add(w.y).add(w.z).max(.001));
    m.map = null;
    c=base.mul(tri);
    if(key.includes('marble_rock') || key.includes('concrete_floor_worn_001cut')) {
      // pbr.js dressed stone uses source pigment * stoneK, not scan colour.
      const horizontal=normalWorld.y.abs().greaterThan(.7);
      const face=normalWorld.x.abs().greaterThan(normalWorld.z.abs()).select(p.zy,p.xy);
      const slabGrid=horizontal.select(p.xz,face).div(horizontal.select(vec2(1.25,.68),vec2(1.25,.38)));
      const gridUV=slabGrid.add(vec2(floor(slabGrid.y).mul(.5),0));
      const dist=fract(gridUV.add(.5)).sub(.5).abs();
      const joint=smoothstep(.002,.014,dist.x.min(dist.y));
      const scanMean=average(scan);
      const fleck=tri.g.div(scanMean?.g || .25).sub(1).mul(.74).add(1).clamp(.55,1.38);
      const block=hash(floor(gridUV)).mul(.32).add(.84).mul(joint.mul(.56).add(.44));
      c=base.mul(.405).mul(grain.mul(.38).add(.81)).mul(fleck).mul(block);
      m.userData.surface='dressed';
      if(key.endsWith('s0m')) {
        const road=p.x.abs().lessThanEqual(2.05).and(p.z.greaterThanEqual(154.64))
          .and(p.z.lessThanEqual(166)).and(normalWorld.y.greaterThan(.95));
        const grid=p.xz.add(vec2(2.05,0)).div(vec2(.82,1.2));
        const gap=fract(grid.add(.5)).sub(.5).abs();
        c=road.select(base.mul(.405).mul(fleck).mul(smoothstep(.003,.017,gap.x.min(gap.y)).mul(.68).add(.32))
          .mul(hash(floor(grid)).mul(.29).add(.85)),c);
      }
    } else if(key.includes('large_grey_tiles') && !key.endsWith('ashf')) {
      m.userData.surface='paving';
      const gate=p.x.abs().lessThan(15.1).and(p.z.greaterThan(150)).and(p.z.lessThan(167));
      const size=slab===1 ? vec2(.6,1.5) : slab===2 ? vec2(.34,1.5) :
        vec2(slab!=null || key.endsWith('deck') ? .64 : gate.select(.64,.48));
      const grid=(slab!=null ? uv() : p.xz).div(size).add(vec2(slab===1 ? 3.5 : 0,0));
      const edge=fract(grid.add(.5)).sub(.5).abs().mul(size);
      const joint=smoothstep(.004,gate.select(.027,.014),edge.x.min(edge.y));
      const tone=tri.dot(vec3(.3,.55,.15));
      const pigment=base.mul(slab!=null ? .193 : .235).mul(tone.div(.219).sub(1).mul(.34).add(1))
        .mul(mix(vec3(1),tri.div(tone.max(.01)),.23));
      c=pigment.mul(joint.mul(.72).add(.28)).mul(hash(floor(grid)).mul(.38).add(.81));
    }
    m.roughnessNode=grain.mul(.1).add(.84);
  } else if (key.includes('rocks-v')) {
    const family=floor(uv().x.mul(.5)), bank=family.min(1);
    const set=texSet('site/rock_boulder_dry');
    const stone=compact(set.map), normal=compact(set.normal);
    // The tracer multiplies vertex and instance pigments after colorNode.
    const mean=average(stone);
    if(!mean) throw Error('缺少岩石扫描贴图 site/rock_boulder_dry');
    const y=Math.max(.02,luminance(mean));
    m.color.setScalar(.86);
    m.userData.surface='rock';
    m.vertexColors=true;
    m.emissive.setScalar(0);
    m.roughness=.96;
    m.map=null;
    const w=normalWorld.abs().pow(4);
    const q=p.mul(bank.mul(-.44).add(1.12));
    const sample=coord=>texture(stone,fract(coord)).rgb.dot(vec3(.2126,.7152,.0722));
    const coarse=sample(q.zy).mul(w.x).add(sample(q.xz).mul(w.y)).add(sample(q.xy).mul(w.z))
      .div(w.x.add(w.y).add(w.z).max(.001));
    const plane=w.x.greaterThan(w.y.max(w.z)).select(p.zy,w.y.greaterThan(w.z).select(p.xz,p.xy));
    const fine=sample(plane.mul(bank.mul(-2.03).add(3.4)));
    const contrast=coarse.mul(.62).add(fine.mul(.38)).div(y).sub(1);
    const detail=contrast.mul(.26).div(contrast.mul(contrast).add(.018).sqrt()).add(1);
    const cavity=uv().y;
    const ao=smoothstep(.16,.88,cavity).mul(.46).oneMinus();
    const foot=smoothstep(.06,.34,uv().x.sub(family.mul(2))).oneMinus().mul(bank).mul(.32).oneMinus();
    // Irregular discontinuous bedding. Use the SDF cavity field for pits,
    // with scan relief instead of a periodic lattice of black dots.
    const axis=p.x.mul(.63).add(p.z.mul(.78));
    const bed=p.y.mul(3.1).add(axis.mul(.31)).add(sin(axis.mul(2).add(p.y)).mul(.24))
      .add(sin(p.y.mul(5).sub(axis)).mul(.32)).add(detail.mul(.18));
    const layer=hash(vec2(floor(bed),4.9));
    const crack=fract(bed).sub(layer.mul(.62).add(.17));
    const seam=smoothstep(.004,layer.mul(.045).add(.024),crack.abs()).oneMinus()
      .mul(smoothstep(.3,.9,detail.add(grain.mul(.3)).sub(.36)));
    const relief=detail.sub(1).mul(.54).add(grain.sub(.5).mul(.09));
    const lip=seam.mul(crack.sign()).mul(.24).add(cavity.mul(.14));
    let bump=vec3(relief,lip,relief.mul(-.68));
    if(normal) {
      const slope=coord=>texture(normal,fract(coord)).xy.mul(2).sub(1);
      const x=slope(q.zy),y=slope(q.xz),z=slope(q.xy);
      const scanSlope=vec3(0,x.y,x.x).mul(w.x).add(vec3(y.x,0,y.y).mul(w.y))
        .add(vec3(z.x,z.y,0).mul(w.z));
      bump=bump.add(scanSlope.mul(bank.mul(.38).add(.28)));
    }
    m.normalNode=normalWorld.add(bump).normalize().transformDirection(cameraViewMatrix);
    m.specularIntensity=.08;
    const soaked=smoothstep(.24,.26,p.y.add(grain.sub(.44).mul(.018))).oneMinus();
    const wetBank=soaked.mul(bank).mul(.25).oneMinus();
    c=base.mul(wetBank).mul(detail).mul(ao).mul(foot).mul(seam.mul(.48).oneMinus())
      .mul(grain.mul(.18).add(.91));
  } else {
    const worn = smoothstep(.9,1.5,p.y.add(grain.mul(.22)));
    c = base.mul(worn.mul(.22).add(.72)).mul(grain.mul(.14).add(.92));
    m.roughnessNode = worn.mul(-.12).add(.86);
  }
  m.colorNode = c;
}

// Estimate linear albedo once per texture. Ignore transparent card margins.
function meanMap(map) {
  const image=map.image;
  if(!image?.width || map.isRenderTargetTexture) return null;
  let data=image.data;
  if(!data) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=96;
    const g=canvas.getContext('2d');
    g.drawImage(image,0,0,96,96);
    data=g.getImageData(0,0,96,96).data;
  }
  const stride=image.data ? data.length/(image.width*image.height) : 4;
  if(stride<3) return null;
  const read=map.type===T.HalfFloatType ? T.DataUtils.fromHalfFloat :
    map.type===T.FloatType ? x=>x : x=>x/255;
  const sum=new T.Color(0), pixel=new T.Color();
  let weight=0;
  const step=Math.max(1,Math.floor(data.length/stride/65536))|1;
  for(let i=0;i<data.length;i+=step*stride) {
    const a=stride===4 ? read(data[i+3]) : 1;
    pixel.setRGB(read(data[i]),read(data[i+1]),read(data[i+2]));
    if(map.colorSpace===T.SRGBColorSpace) pixel.convertSRGBToLinear();
    sum.add(pixel.multiplyScalar(a));
    weight+=a;
  }
  return sum.multiplyScalar(1/Math.max(weight,1e-8));
}

function meanTint(attr,count=attr?.count) {
  const sum=new T.Color(0), c=new T.Color();
  let n=0;
  for(let i=0;i<count;i+=Math.max(1,Math.ceil(count/2048))) {
    sum.add(c.fromBufferAttribute(attr,i));
    n++;
  }
  return n ? sum.multiplyScalar(1/n) : new T.Color();
}

// Texture.copy bumps source.version. AtlasTexture clones every input on
// upload, while ShadingModel.addTexture keys graph textures by that same
// version every renderSample. Give upload clones a private version counter
// or each repack appends the same graph textures and triggers another repack.
function copyView(map,source) {
  const view=map.isDataTexture ? new T.DataTexture() : new T.Texture();
  return view.copy(Object.assign(Object.create(map),{source}));
}
function uploadClone() {
  return copyView(this,new T.TextureSource(this.image));
}

function textureCache(owned) {
  const sources=new Map(), views=new WeakMap();
  return (map,cutout=false)=>{
    if(!map?.image) return null;
    if(views.has(map)) return views.get(map);
    const id=map.source.uuid;
    if(!sources.has(id)) {
      const {width:w,height:h,data}=map.image;
      const scale=cutout ? 1 : Math.min(1,1024/Math.max(w,h));
      const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale));
      let image=map.image;
      if(scale<1 && data) {
        const channels=data.length/(w*h), out=new data.constructor(width*height*channels);
        for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
          const i=(Math.floor((y+.5)*h/height)*w+Math.floor((x+.5)*w/width))*channels;
          for(let c=0;c<channels;c++) out[(y*width+x)*channels+c]=data[i+c];
        }
        image={data:out,width,height};
      } else if(scale<1) {
        image=document.createElement('canvas');
        image.width=width;
        image.height=height;
        const g=image.getContext('2d');
        g.imageSmoothingQuality='high';
        g.drawImage(map.image,0,0,width,height);
      }
      sources.set(id,new T.TextureSource(image));
    }
    const view=copyView(map,sources.get(id));
    // AtlasTexture copies level zero. Avoid incomplete mip chains and
    // retain the original 512 x 1920 willow coverage, including fine gaps.
    if(cutout || view.image!==map.image) {
      view.mipmaps=[];
      view.minFilter=T.LinearFilter;
      view.generateMipmaps=false;
    }
    view.clone=uploadClone;
    owned.push(view);
    views.set(map,view);
    return view;
  };
}

export function factory(ctx, stats) {
  const time = ctx.TIMES[ctx.timeIdx], cache = new Map(), owned = [];
  const means=new Map(), bark=new Map(), compact=textureCache(owned);
  stats.graphMaterials=0;

  function average(map) {
    if(map && !means.has(map)) {
      try { means.set(map,meanMap(map)); }
      catch(e) { means.set(map,null); console.warn('[photo] 贴图测色失败',map.name,e); }
    }
    return means.get(map);
  }
  function create(src, o) {
    const program = src.customProgramCacheKey();
    const key = src.userData.tp ? program.split('|')[0] : program;
    if (o.name === 'water') {
      const {m,normalMap}=water(time,src,o,ctx.renderer);
      stats.water={ior:m.ior,metalness:m.metalness,roughness:m.roughness,specularIntensity:m.specularIntensity,
        f0:((m.ior-1)/(m.ior+1))**2,deep:m.color.toArray()};
      normalMap.clone=uploadClone;
      owned.push(normalMap);
      return m;
    }
    if (o.name === 'terrain') {
      const map = terrainMap(ctx,o);
      map.clone=uploadClone;
      owned.push(map);
      const m=new T.MeshStandardNodeMaterial();
      m.map=map;
      m.userData.surface='terrain';
      m.roughness=1;
      // The outer skirt uses the same material but has no UVs.
      const rim=p.x.abs().div(210).max(p.z.abs().div(180));
      // main.js applies the green field tint after lighting, outside the bake.
      const field=time.hdri==='dusk' ? vec3(.042,.059,.039).mul(.35) : vec3(.055,.068,.043);
      const grass=smoothstep(-.006,.018,diffuseColor.g.sub(diffuseColor.r));
      const noise=hash(floor(p.xz.mul(35))).mul(.42).add(hash(floor(p.xz.mul(4))).mul(.26)).sub(.34);
      const patch=sin(p.x.mul(1.8).add(sin(p.z.mul(2.4)))).add(cos(p.z.mul(3.1).add(p.x))).mul(.24);
      const mulch=mix(vec3(.56,.78,.52),vec3(1.43,1.11,.71),patch.add(.5).add(noise).clamp(0,1));
      const turf=diffuseColor.rgb.mul(mix(vec3(1),mulch.mul(noise.add(1)),grass));
      m.colorNode=mix(turf.mul(pavingDetail()),field,smoothstep(.99,1,rim));
      return m;
    }
    if (o.name==='wallLane' && src.isShaderMaterial) {
      // backdrop.js wallLane uses uTint for the shared atmosphere, not the soil.
      const m=new T.MeshStandardNodeMaterial();
      const row=p.z.mul(.985).add(p.x.mul(.174)).add(sin(p.x.mul(.029)).mul(2.7)).div(29);
      const plot=hash(floor(vec2(p.x.mul(.985).sub(p.z.mul(.174)).div(46),row)));
      const crop=mix(vec3(.066,.112,.047),vec3(.137,.111,.083),plot);
      if(time.hdri==='dusk') {
        m.color.setRGB(.0078,.0076,.0067);
        m.colorNode=diffuseColor.rgb.mul(plot.mul(.39).add(.84));
      } else {
        m.color.setRGB(.091,.119,.066);
        m.colorNode=crop;
      }
      m.roughness=1;
      return m;
    }
    if(o.name==='outerThickets') return new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide});
    if (src.isShaderMaterial) {
      const u = src.uniforms;
      const tint = [u.uColor,u.color,u.uBase,u.uTint].find(x => x?.value?.isColor);
      const leafy = /tree|wood|thicket|canopy|hill|forest/i.test(o.name);
      const color = new T.Color(tint?.value ?? (leafy ? '#54634a' : '#827968'));
      if (o.parent===ctx.backdrop && !o.geometry.attributes.color) color.set('#697059');
      for (const k of ["r","g","b"]) color[k] = T.MathUtils.clamp(color[k],.025,.85);
      const map = [u.map,u.uMap,u.uTex].find(x => x?.value?.isTexture && !x.value.isRenderTargetTexture)?.value;
      const alphaMap=src.alphaMap ?? u.alphaMap?.value ?? u.uAlphaMap?.value;
      const threshold=src.alphaTest || u.alphaTest?.value || u.uAlphaTest?.value;
      return new T.MeshStandardMaterial({color,map:compact(map,true),alphaMap:compact(alphaMap,true),
        vertexColors:!!o.geometry.attributes.color,roughness:.9,side:T.DoubleSide,
        opacity:src.opacity,transparent:src.transparent,alphaTest:threshold || (map || alphaMap ? .4 : 0)});
    }
    const lattice=src.userData.lat || /aw(lat|palaceLat)/.test(key);
    const graph = src.userData.roofTile || src.userData.tp || /rocks-v|awlq/.test(key);
    const card=!!(src.alphaTest && (src.map || src.alphaMap));
    const foliage=card && (o.parent?.name==='flora' || o.name==='cityTrees' || /leaf|flower|strands/.test(o.name));
    const strands=o.name.startsWith('willow-strands');
    const reeds=/^(reed-leaf|bankSedges)$/.test(o.name);
    const m = key.includes('rocks-v') ? new T.MeshPhysicalNodeMaterial() :
      graph || lattice ? new T.MeshStandardNodeMaterial() :
      foliage || strands || reeds || key.includes('lotus-leaf') || o.name==='banana-leaf' ? new T.MeshPhysicalMaterial() : new T.MeshStandardMaterial();
    for (const k of ['color','emissive','normalScale']) if (src[k]) m[k].copy(src[k]);
    for (const k of ['map','normalMap','roughnessMap','metalnessMap','roughness','metalness','emissiveMap',
      'emissiveIntensity','alphaTest','alphaMap','side','transparent','opacity','vertexColors','visible']) {
      if (src[k] !== undefined) m[k] = src[k]?.isTexture ? compact(src[k],k==='alphaMap' || (card && k==='map')) : src[k];
    }
    if (graph) weather(m,src,key,compact,ctx.sunDir(),average);
    if (key.includes('rocks-v')) {
      m.side=T.DoubleSide;
    }
    if(foliage) {
      m.alphaTest=src.alphaTest;
      m.transparent=src.transparent;
      m.roughness=.94;
      m.specularIntensity=time.hdri==='dusk' ? .025 : .12;
      if(time.hdri==='dusk' && !o.name.startsWith('lotus')) {
        m.color.multiplyScalar(/flower|petal/.test(o.name) ? .24 : .66);
      }
    }
    if(key.includes('lotus-leaf')) {
      m.specularIntensity=.08;
      m.roughness=.93;
      if(time.hdri==='day') m.color.multiplyScalar(.78);
    }
    if(o.name==='banana-leaf') {
      m.color.multiply(new T.Color().setRGB(.42,.68,.36));
      m.roughness=.94;
      m.specularIntensity=.12;
    }
    if(o.name==='haitang-wood') {
      m.color.multiply(new T.Color().setRGB(.54,.37,.26));
      m.roughness=.94;
    }
    if(strands || reeds) {
      m.vertexColors=!!o.geometry.attributes.color;
      m.specularIntensity=0;
      m.roughness=1;
      if(strands) {
        m.userData.surface='willow';
        m.alphaTest=Math.max(.40,src.alphaTest);
        m.transparent=false;
      }
    }
    const glow = time.night ? 12 : time.hdri === 'dusk' || time.rain ? 7 : 0;
    if (/awgz|windLampPaper/.test(key) || o.userData.lantern) {
      m.emissive.set('#ff7134');
      m.emissiveIntensity = glow;
    } else if (lattice) {
      m.userData.surface='lattice';
      // arch.js latticeShade encodes front and backing planes at U+2/U+4.
      // Composite the paper at the front for consistent camera and shadow rays.
      if(m.map) {
        const backing=uv().x.greaterThan(3.5);
        const shift=backing.select(4,uv().x.greaterThan(1.5).select(2,0));
        const pane=uv().sub(vec2(shift,0));
        const bars=texture(m.map,pane);
        const coverage=backing.select(0,smoothstep(.08,.92,bars.a));
        const paper=new T.Color(src.map.userData.paper || src.userData.lat?.[2] || '#cfc6b0');
        const fibre=vec3(paper.r,paper.g,paper.b).mul(.51);
        const wood=bars.rgb.mul(1.18).min(vec3(.85));
        m.map=null;
        m.colorNode=mix(fibre,wood,coverage);
        m.roughness=.86;
        if(time.night || time.hdri==='dusk') {
          // Leave headroom for AgX and suppress the cool skylight on lit paper.
          m.colorNode=mix(fibre.mul(vec3(.24,.13,.05)),wood,coverage);
          m.emissive.set('#ffb060');
          m.emissiveIntensity=1;
          m.emissiveNode=vec3(1,.33,.064).mul(time.night ? .62 : .46).mul(coverage.oneMinus());
        } else if(glow) m.emissiveNode=vec3(1,.46,.14).mul(glow*.23).mul(coverage.oneMinus());
      }
    } else if (key.includes('plaqueFace')) m.emissiveIntensity = glow*.025;
    return m;
  }
  function get(src,o) {
    if (!cache.has(src)) {
      let m = create(src,o);
      // Wind variants share the same static bark graph. Vertex colours
      // remain on the meshes. Keep separate scans and seasonal tints.
      if(m.isNodeMaterial && src.userData.tp && src.customProgramCacheKey().includes('bark')) {
        const signature=JSON.stringify([compact(src.map)?.uuid,m.color.toArray(),m.side,
          m.vertexColors,m.roughness,m.metalness,m.opacity,m.alphaTest,m.emissive.toArray()]);
        if(bark.has(signature)) {
          m.dispose();
          m=bark.get(signature);
        } else {
          bark.set(signature,m);
          stats.graphMaterials++;
        }
      } else if(m.isNodeMaterial) stats.graphMaterials++;
      m.userData.sourceKey=src.customProgramCacheKey().slice(0,100);
      m.userData.sourceId=src.id;
      cache.set(src,m);
      const map=m.map || ((src.userData.tp || m.userData.surface==='lattice') && compact(src.map));
      const base=m.color.clone();
      const mean=average(map);
      if(mean) base.multiply(mean);
      const l=luminance(base);
      if(m.vertexColors && o.geometry.attributes.color) base.multiply(meanTint(o.geometry.attributes.color));
      if(o.instanceColor) base.multiply(meanTint(o.instanceColor,o.count));
      const label = src.name || o.name || src.type;
      stats.materials.push({id:src.id,label,luminance:l,tintedLuminance:luminance(base)});
    }
    return cache.get(src);
  }
  return { get, dispose() { for (const x of new Set([...cache.values(),...owned])) x.dispose(); } };
}
