import { texSet } from '../pbr.js';
import * as GL from 'three';
import * as T from 'three/webgpu';
import { positionWorld as p, normalWorld, diffuseColor, uv, vec2, vec3, texture, fract, sin, cos, floor, smoothstep, mix } from 'three/tsl';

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
      .replace('g = mix(g, stone, paveK);', `
        // Preserve dark joints and cap the bright tail before the linear bake.
        float slabY = dot(stone,vec3(.2126,.7152,.0722));
        stone *= min(1.,.18/max(.001,slabY));
        g = mix(g,stone,paveK);`)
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

function water(time) {
  const color = new T.Color(time.water[0]).lerp(new T.Color(time.water[1]), .5);
  color.multiplyScalar(.013 / (.2126*color.r + .7152*color.g + .0722*color.b));
  const n = 512, data = new Uint8Array(n*n*4);
  // Integer wave vectors on a 6 m torus. More slope across the wave crests.
  for (let i = 0; i < n*n; i++) {
    const x = 2*Math.PI*(i%n)/n, y = 2*Math.PI*Math.floor(i/n)/n;
    const a = Math.cos(y + .7*Math.sin(x)), b = Math.cos(4*y + x + 1.3*Math.sin(2*x));
    data.set([128 + 3*Math.sin(2*x+y) + 2*b, 128 + 5*a + 6*b + 2*Math.cos(9*y-2*x), 255, 255], 4*i);
  }
  const normalMap = new T.DataTexture(data,n,n);
  normalMap.wrapS = normalMap.wrapT = T.RepeatWrapping;
  normalMap.magFilter = normalMap.minFilter = T.LinearFilter;
  normalMap.repeat.set(70,60);
  normalMap.updateMatrix();
  normalMap.needsUpdate = true;
  return new T.MeshPhysicalMaterial({ color, roughness:.065, metalness:0, ior:1.33, specularIntensity:.39,
    normalMap, normalScale:new T.Vector2(.94,1.13) });
}

// Only use attributes supplied by MaterialGraphBuilder. diffuseColor contains the
// tracer's base map. The tracer applies vertex and instance tints afterwards.
const hash = v => fract(sin(v.dot(vec2(127.1,311.7))).mul(43758.5453));
const luminance=c=>.2126*c.r+.7152*c.g+.0722*c.b;
function stoneBase(m,src,key,mean,stats) {
  // The court shaders share a program key. Read the same uSlab variant
  // used by pbr.js. No shader is compiled here.
  let slab=0;
  if(key.endsWith('court')) {
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    src.onBeforeCompile(shader);
    slab=shader.uniforms.uSlab?.value ?? 0;
  }
  const marble=!!src.defines?.WET_RMIN && key.includes('marble_rock');
  const tiles=key.includes('large_grey_tiles') && !key.endsWith('ashf');
  const kind=marble?'marble':slab===1?'road':tiles?'paving':'stone';
  const [lo,hi]={marble:[.45,.55],road:[.28,.34],paving:[.15,.22],stone:[.17,.24]}[kind];
  const before=src.color.clone().multiply(mean ?? new T.Color());
  const y=T.MathUtils.clamp(luminance(before),lo,hi);
  // Keep a small yellow bias without carrying the pink scan into the marble.
  m.color.setRGB(1.045,1,.89);
  m.color.multiplyScalar(y/luminance(m.color));
  const entry={id:src.id,key,kind,before:before.toArray(),after:m.color.toArray()};
  if(marble) {
    entry.riserScale=.30;
    entry.treadScale=.53;
    if(key.endsWith('s0m')) entry.gateRoad=[.30,.285,.25];
  }
  stats.stoneAlbedo.push(entry);
  m.userData.stone=entry;
  return {entry,marble,tiles,slab,scanY:mean ? Math.max(.01,luminance(mean)) : .25};
}

function weather(m, src, key, compact, stone) {
  const base = diffuseColor.rgb;
  const grain = hash(floor(p.xz.add(p.y).mul(41)));
  let c;
  if (src.userData.roofTile) {
    const tile = uv().mul(4);
    const crest = cos(tile.x.mul(2*Math.PI)).mul(-.22).add(1);
    const lap = smoothstep(0,.08,fract(tile.y)).mul(.28).add(.72);
    c = base.mul(crest.mul(lap).mul(hash(floor(tile)).mul(.16).add(.94)));
    m.roughnessNode = grain.mul(.1).add(.89);
  } else if (src.userData.tp) {
    const scale = key.includes('plaster') ? .3 : key.includes('bark') ? 1.1 : .5;

    const scan = m.map;
    const q = p.mul(scale), w = normalWorld.abs().pow(4);
    const sample = coord => scan ? texture(scan, fract(coord)).rgb : vec3(.25);
    const tri = sample(q.zy).mul(w.x).add(sample(q.xz).mul(w.y)).add(sample(q.xy).mul(w.z))
      .div(w.x.add(w.y).add(w.z).max(.001));
    m.map = null;
    if(stone) {
      // Atlas samples and diffuseColor are already linear. Reintroduce
      // relative grain once, after clamping the mean pigment.
      const detail=tri.dot(vec3(.2126,.7152,.0722)).div(stone.scanY).clamp(.52,1.42);
      const up=smoothstep(.55,.94,normalWorld.y);
      c=base.mul(mix(1,detail,stone.marble ? .22 : .55));
      if(stone.marble) {
        // The live dressed-stone shader scales pigment by stoneK=.405.
        // Retain more light on exposed treads than on soiled risers.
        c=c.mul(mix(stone.entry.riserScale,stone.entry.treadScale,up));
        if(stone.entry.gateRoad) {
          // entrance.pave shares MAT.marble with the steps and lion plinths.
          const road=p.x.abs().lessThanEqual(2.05).and(p.z.greaterThanEqual(154.64))
            .and(p.z.lessThanEqual(166)).and(normalWorld.y.greaterThan(.95));
          const cell=p.xz.add(vec2(2.05,0)).div(vec2(4.1/5,1.2));
          const gap=fract(cell).sub(.5).abs().oneMinus().sub(.5);
          const seam=smoothstep(.003,.016,gap.x.min(gap.y));
          const strip=vec3(...stone.entry.gateRoad).mul(mix(.82,1,detail)).mul(seam.mul(.65).add(.35));
          c=road.select(strip.mul(.75),c);
        }
      }
      m.roughness=.86;
      m.metalness=0;
      m.roughnessMap=m.metalnessMap=null;
    } else c = base.mul(tri);
    if (stone?.tiles) {
      const size=stone.slab===1 ? vec2(.6,1.5) : stone.slab===2 ? vec2(.34,1.5) :
        vec2(key.endsWith('f') ? .48 : .64);
      const grid=(key.endsWith('court') ? uv() : p.xz).div(size);
      const edge=fract(grid).sub(.5).abs().oneMinus().sub(.5).mul(size);
      const joint=smoothstep(.004,.017,edge.x.min(edge.y));
      c=c.mul(joint.mul(.72).add(.28)).mul(hash(floor(grid)).mul(.32).add(.84));
    }
    if(stone) c=c.clamp(0,1);
    m.roughnessNode = stone ? grain.mul(.08).add(.82) : grain.mul(.1).add(.84);
  } else if (key.includes('rocks-v')) {
    const strata = sin(p.y.mul(20).add(sin(p.x.mul(4))).add(p.z.mul(2)));
    const moss = smoothstep(.32,.93,normalWorld.y.add(grain.mul(.3)));
    // rocks.js packs bank/height in U and cavity/drip data in V.
    const family=floor(uv().x.mul(.5));
    const bank=family.min(1);
    const stone=compact(texSet('site/rock_boulder_dry').map);
    const detail=stone ? texture(stone,fract(p.xz.add(p.y.mul(vec2(.63,.91))).mul(1.37))).rgb
      .dot(vec3(.3,.55,.15)).mul(2).add(.44).clamp(.48,1.08) : 1;
    const cavity=uv().y.lessThan(0).select(floor(uv().y.negate()).sub(1).div(255),uv().y);
    const ao=smoothstep(.48,.94,cavity).mul(mix(.8,.5,bank)).oneMinus();
    const foot=smoothstep(.06,.31,uv().x.sub(family.mul(2))).oneMinus().mul(bank).mul(.44).oneMinus();
    c = base.mul(mix(1,detail,bank)).mul(ao).mul(foot).mul(strata.mul(.09).add(grain.mul(.24)).add(.87))
      .mul(mix(vec3(1),vec3(.68,.81,.52),moss));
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
  return map=>{
    if(!map?.image) return null;
    if(views.has(map)) return views.get(map);
    const id=map.source.uuid;
    if(!sources.has(id)) {
      const {width:w,height:h,data}=map.image;
      const scale=Math.min(1,1024/Math.max(w,h));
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
    if(view.image!==map.image) view.mipmaps=[];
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
  stats.stoneAlbedo=[];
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
      const m = water(time);
      m.normalMap.clone=uploadClone;
      owned.push(m.normalMap);
      return m;
    }
    if (o.name === 'terrain') {
      const map = terrainMap(ctx,o);
      map.clone=uploadClone;
      owned.push(map);
      const m=new T.MeshStandardNodeMaterial();
      m.map=map;
      m.roughness=1;
      // The outer skirt uses the same material but has no UVs.
      const rim=p.x.abs().div(210).max(p.z.abs().div(180));
      // main.js applies the green field tint after lighting, outside the bake.
      const field=time.hdri==='dusk' ? vec3(.042,.059,.039).mul(.35) : vec3(.055,.068,.043);
      m.colorNode=mix(diffuseColor.rgb,field,smoothstep(.99,1,rim));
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
    if (src.isShaderMaterial) {
      const u = src.uniforms;
      const tint = [u.uColor,u.color,u.uBase,u.uTint].find(x => x?.value?.isColor);
      const leafy = /tree|wood|thicket|canopy|hill|forest/i.test(o.name);
      const color = new T.Color(tint?.value ?? (leafy ? '#54634a' : '#827968'));
      if (o.parent===ctx.backdrop && !o.geometry.attributes.color) color.set('#697059');
      for (const k of ["r","g","b"]) color[k] = T.MathUtils.clamp(color[k],.025,.85);
      const map = [u.map,u.uMap,u.uTex].find(x => x?.value?.isTexture && !x.value.isRenderTargetTexture)?.value;
      return new T.MeshStandardMaterial({ color, map:compact(map) || null, vertexColors:!!o.geometry.attributes.color,
        roughness:.9, side:T.DoubleSide, alphaTest:map ? .4 : 0 });
    }
    const graph = src.userData.roofTile || src.userData.tp || /rocks-v|awlq/.test(key);
    const strands=o.name.startsWith('willow-strands');
    const reeds=/^(reed-leaf|bankSedges)$/.test(o.name);
    const m = graph ? new T.MeshStandardNodeMaterial() :
      strands || reeds || o.name==='banana-leaf' ? new T.MeshPhysicalMaterial() : new T.MeshStandardMaterial();
    for (const k of ['color','emissive','normalScale']) if (src[k]) m[k].copy(src[k]);
    for (const k of ['map','normalMap','roughnessMap','metalnessMap','roughness','metalness','emissiveMap',
      'emissiveIntensity','alphaTest','alphaMap','side','transparent','opacity','vertexColors','visible']) {
      if (src[k] !== undefined) m[k] = src[k]?.isTexture ? compact(src[k]) : src[k];
    }
    const stone=src.userData.tp && /marble_rock|stone_wall|concrete_floor|large_grey_tiles/.test(key)
      ? stoneBase(m,src,key,average(m.map),stats) : null;
    if (graph) weather(m,src,key,compact,stone);
    // Approximate the live shader's post-light compression in linear albedo.
    // Keep the seasonal material multiplier, per-vertex pigments and instance tint.
    if (key.includes('rocks-v')) {
      m.vertexColors=!!o.geometry.attributes.color;
      m.color.multiply(new T.Color().setRGB(.35,.39,.4));
      m.specularIntensity=.18;
    }
    if (/foliage|flora-wind|lotus|bamboo-leaf|willow|crown|plum/.test(key) || (m.alphaTest && m.side === T.DoubleSide)) {
      m.side = T.DoubleSide;
      m.roughness = .8;
      if (m.map) { m.alphaTest = .4; m.transparent = false; }
      // seasonalFlora already applies the active palette to color, map and vertex colors.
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
      m.color.multiply(strands ? new T.Color().setRGB(.64,.69,.46) : new T.Color().setRGB(.62,.65,.48));
      if(m.map && m.map.colorSpace!==T.SRGBColorSpace) {
        m.map=copyView(m.map,m.map.source);
        m.map.clone=uploadClone;
        m.map.colorSpace=T.SRGBColorSpace;
        owned.push(m.map);
      }
      if(strands) m.alphaTest=src.alphaTest;
    }
    const glow = time.night ? 12 : time.hdri === 'dusk' || time.rain ? 7 : 0;
    if (/awgz|windLampPaper/.test(key) || o.userData.lantern) {
      m.emissive.set('#ff7134');
      m.emissiveIntensity = glow;
    } else if (src.userData.lat || /aw(lat|palaceLat)/.test(key)) {
      m.emissive.set('#ffb469');
      m.emissiveMap = m.map;
      m.emissiveIntensity = glow*.23;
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
      cache.set(src,m);
      const map=m.map || (src.userData.tp && compact(src.map));
      const base=m.color.clone();
      const mean=average(map);
      if(mean && !m.userData.stone) base.multiply(mean);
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
