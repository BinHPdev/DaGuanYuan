import * as THREE from 'three';
import { stoneBlockMat, ashlarFaceMat } from '../details.js';
import { MAT } from '../arch.js';
import { heightAt, polyDist } from '../terrain.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bankTint, revetmentBlock, prepareRockGeometry, rockMaterial } from '../rocks.js';
import { BAMBOO, toWorld } from './_kit.js';

const V = (x,y,z) => new THREE.Vector3(x,y,z);
const tau = 2 * Math.PI;
function sequence(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function block(g, material, w,h,d, x,y,z, angle=0) {
  const part = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  part.position.set(x,y,z);
  part.rotation.y = angle;
  g.add(part);
  return part;
}
function cane(g, a,b,r,material) {
  const diff = b.clone().sub(a);
  const member = new THREE.Mesh(new THREE.CylinderGeometry(r*.87,r,diff.length(),7),material);
  member.position.lerpVectors(a,b,.5);
  member.quaternion.setFromUnitVectors(V(0,1,0),diff.normalize());
  g.add(member);
}

// Thin stems, creased leaves and racemes are kept together as a single two-sided mesh.
function gardenPlants(g,rand) {
  const pos=[], rgb=[];
  const triangle = (a,b,c,tint) => {
    pos.push(...a,...b,...c);
    const color = new THREE.Color(tint).multiplyScalar(.8 + rand()*.29);
    for(let i=0;i<3;i++) rgb.push(...color);
  };
  function blade(base, delta, width, bend, tint) {
    const normal=V(-delta.z,0,delta.x).normalize().multiplyScalar(width);
    const tip=base.clone().add(delta);
    const mid=base.clone().lerp(tip,.46);
    mid.y+=bend;
    const left=mid.clone().sub(normal), right=mid.clone().add(normal);
    mid.y+=width*.33;
    triangle(base,left,mid,tint); triangle(mid,left,tip,tint);
    triangle(mid,tip,right,tint); triangle(mid,right,base,tint);
  }
  function spray(x,y,z,reed) {
    const root=V(x,y,z), height=reed ? .85+rand()*1.02 : .44+rand()*.49;
    const delta=V(rand()*.41-.205,height,rand()*.39-.195);
    const tip=root.clone().add(delta);
    for (const axis of [V(.009,0,0),V(0,0,.009)]) {
      triangle(root.clone().sub(axis),root.clone().add(axis),tip,0x777440);
    }
    const phase=rand()*tau;
    for(let i=0;i<6;i++){
      const a=phase+i*2.9, l=(.24+rand()*.23)*(reed?1:.58);
      const start=root.clone().lerp(tip,.16+i*.126);
      blade(start,V(l*Math.cos(a),l*(rand()-.19),l*Math.sin(a)),reed?.024:.041,
        reed?.123:.048,reed ? 0x828249 : 0x667943);
    }
    if(reed && rand()>.36) return;
    const length=reed?.255:.118;
    // A slight nod to the flower head. The older reed plumes are looser than pink 蓼.
    for(let i=0;i<5;i++){
      const a=i*2.4+phase, offset=reed?.048:.022;
      const start=tip.clone().addScaledVector(delta,i*.11*length/height);
      blade(start,V(Math.cos(a)*offset+.05,length*(1-i*.08),Math.sin(a)*offset),
        reed?.023:.014,.012,reed ? 0xcdbf96 : (i<3?0xbd5162:0xe6a0a0));
    }
  }
  function floating(x,z,ling) {
    // 菱 forms a radial rosette. 荇 has round, notched blades on longer stalks.
    const count=ling?10:4;
    for(let j=0;j<count;j++){
      const a=tau*j/count+rand()*.19, r=ling?.082:.14+rand()*.19;
      const c=V(x+Math.cos(a)*r,.026+.009*rand(),z+Math.sin(a)*r);
      const len=ling?.078:.092+rand()*.032;
      let last;
      const tint=ling ? 0x506539 : 0x738540;
      for(let i=0;i<=12;i++){
        const t=i*tau/12;
        const u=ling ? len*(Math.cos(t)+.15*Math.cos(3*t)) : (i===6?-.17:1)*len*Math.cos(t);
        const v=ling ? len*.76*Math.sin(t)*(1+.57*Math.cos(t)) : len*Math.sin(t);
        const p=V(c.x+u*Math.cos(a)-v*Math.sin(a),c.y+.008+.009*Math.cos(2*t),c.z+u*Math.sin(a)+v*Math.cos(a));
        if(last) triangle(c,last,p,tint);
        last=p;
      }
    }
    if(!ling && rand()<.43) for(let i=0;i<5;i++) {
      const a=i*tau/5;
      blade(V(x,.052,z),V(.04*Math.cos(a),.023,.04*Math.sin(a)),.021,.003,0xf5c247);
    }
  }
  function finish(){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.83})));
  }
  return {blade,spray,floating,finish};
}

// The folded bridge and the return walk share the abutment material.
// Apply the water mark after its triplanar colour and roughness lookups.
function wetAbutments(mat) {
  if (mat.userData.waterMark) return;
  mat.userData.waterMark=true;
  const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile=function(sh,renderer) {
    compile.call(this,sh,renderer);
    sh.fragmentShader=sh.fragmentShader.replace('#include <metalnessmap_fragment>',`
      float tide = 1.0-smoothstep(0.24,0.26,wpW.y);
      float belowWater = 1.0-step(0.0,wpW.y);
      diffuseColor.rgb *= (1.0-0.45*tide-0.39*belowWater)*mix(vec3(1.0),vec3(0.58,0.87,0.70),belowWater);
      roughnessFactor = mix(roughnessFactor,0.45+0.45*belowWater,tide);
      #include <metalnessmap_fragment>`).replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      reflectedLight.directSpecular *= 1.0-0.8*tide;
      reflectedLight.indirectSpecular *= 1.0-0.8*tide;`);
  };
  mat.customProgramCacheKey=()=>key()+'|waterMark';
}

// 79 回「岸上的蓼花葦葉，池內的翠荇香菱」。028 灰砖前庭，046 临水石阶，098 层石。
// walk.js owns the original ellipse (8.8 × 7.04, elevation 0.9). Keep that footprint
// intact beneath the paving; only the intertidal apron extends beyond it.
export function buildIslet(g,p) {
  for (const mat of [MAT.stone,stoneBlockMat(),ashlarFaceMat()]) wetAbutments(mat);
  const rand=sequence(79098);
  const plants=gardenPlants(g,rand);
  const radial=(a,r,y)=>V(Math.sin(a)*r,y,.8*Math.cos(a)*r);
  // Drop the paving six millimetres below the stone platform to avoid coincident cap faces.
  const pavingY=.894;
  const ring=[], bottom=[], top=[0,pavingY,0], rock=[], indices=[];
  const n=100;
  for(let j=0;j<n;j++){
    const a=j*tau/n;
    const shoulder=.25+.28*Math.sin(5*a)+.21*Math.cos(9*a)+rand()*.24;
    const landing=Math.min(a,tau-a)<.22;
    const r=8.81+(landing ? 0 : Math.max(0,shoulder));
    const edge=radial(a,r,pavingY);
    // The tiled apron stops at the landing. No threshold through the timber deck.
    top.push(...edge);
    ring.push(edge,radial(a,r+.24+rand()*.32,.41+rand()*.19),radial(a,r+.78+rand()*.59,-.13));
    bottom.push(radial(a,r+1.43,-1.85));
    indices.push(0,j+1,(j+1)%n+1);
  }
  const tiles=new THREE.BufferGeometry();
  tiles.setAttribute('position',new THREE.Float32BufferAttribute(top,3));
  tiles.setIndex(indices); tiles.computeVertexNormals();
  g.add(new THREE.Mesh(tiles,MAT.paving));
  for(let j=0;j<n;j++){
    const k=(j+1)%n;
    for(let i=0;i<3;i++){
      const a=ring[3*j+i], b=ring[3*k+i];
      const c=i===2?bottom[j]:ring[3*j+i+1], d=i===2?bottom[k]:ring[3*k+i+1];
      rock.push(...a,...c,...b,...c,...d,...b);
    }
  }
  const stone=rockMaterial();
  const src=new THREE.BufferGeometry(), outcrops=[];
  src.setAttribute('position',new THREE.Float32BufferAttribute(rock,3));
  const bed=prepareRockGeometry(src,'#706e66');
  const uv=bed.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setX(i,4+uv.getX(i));
  g.add(new THREE.Mesh(bed,stone));
  // Bedding planes, different amounts of erosion and a few jutting ledges at water level.
  // Match pond.js's return run, including the mitered corners and posts.
  const bridge=[[0,7],[-3,10],[-8,7],[-11,8],[-16,5]];
  const count=91;
  for(let i=0;i<count;i++){
    const a=tau*(i+rand()*.35)/count;
    if(a<.18 || a>tau-.25) continue;
    const main=radial(a,9.27+rand()*.27,0);
    const bank=heightAt(...toWorld(p,main.x,main.z));
    if(bank>.81) continue;
    const tiers=rand()<.46 ? 2 : 3;
    const toe=9.76+.24*Math.sin(7*a)+.4*(rand()-.5);
    const crown=i%8===0;
    const summit=crown ? 1.17+.17*rand() : .82+.46*(rand()-.5);
    const inset=.10+.15*rand();
    for(let tier=0;tier<tiers;tier++){
      const level=tiers-1-tier;
      const r=toe-inset*level;
      const size=rand();
      const span=crown && !tier ? 1.28+.12*rand() :
        size<.3 ? .4+.3*rand() : size<.8 ? .7+.38*rand() : 1.08+.32*rand();
      const width=span/2, depth=width*(.65+.28*rand());
      const rise=summit/tiers;
      const height=rise+.16+.14*rand();
      const c=radial(a+.045*(rand()-.5),r,summit-tier*rise-height*.5);
      if(polyDist(c.x,c.z,bridge)<1.22+Math.hypot(width,depth,height*.5)) continue;
      const unit=revetmentBlock(691+i*3+tier);
      unit.translate(0,-.5,0).scale(width,height,depth);
      unit.rotateZ((rand()-.5)*.279).rotateX((rand()-.5)*.279)
        .rotateY(a+.872*(rand()-.5)).translate(c.x,c.y,c.z);
      const {position,color}=unit.attributes, tint=bankTint(rand);
      for(let k=0;k<position.count;k++){
        color.setXYZ(k,tint.r,tint.g,tint.b);
      }
      outcrops.push(unit);
    }
  }
  if(outcrops.length) g.add(new THREE.Mesh(mergeGeometries(outcrops),stone));
  // Oblique stone abutment runs across both bridge stringers, not down the bank.
  for(const [w,h,d,y] of [[2.38,1.58,1.16,-.19],[2.48,.145,1.22,.675]]) {
    block(g,MAT.stone,w,h,d,0,y,7,-Math.PI/4);
  }
  // Local +z is the landing; leave the entire return run of the bridge clear.
  for(const a of [.33,.64,.73,1.18,1.67,1.93,2.31,2.64,3.3,4.76,5.02]){
    const reed=rand()<.44;
    for(let i=0;i<16;i++){
      const r=9.04+rand()*.49;
      const c=radial(a+(rand()-.5)*.19,r,0);
      plants.spray(c.x,.7,c.z,reed);
    }
    for(let i=0;i<9;i++){
      const f=radial(a+(rand()-.5)*.31,11.16+rand()*2.31,0);
      if(heightAt(...toWorld(p,f.x,f.z))<-.3) plants.floating(f.x,f.z,i%3!==0);
    }
  }
  plants.finish();
}

// 49 回「茅檐土壁，槿篱竹牖，推窗便可垂釣」。Retain the original continuous
// rear collision box. The visible clay infill stops at the window jambs.
export function fishingWindows(g,h,p,level) {
  const rand=sequence(490);
  const plants=gardenPlants(g,rand);
  const rear=h.children.find(o=>o.geometry?.type==='BoxGeometry' &&
    o.material===MAT.wallMud && o.geometry.parameters.width===13 && o.position.z<0);
  function sash(parent,w,height) {
    for(const side of [-1,1]){
      block(parent,MAT.frameWood,.048,height,.06,side*w/2,0,0);
      block(parent,MAT.frameWood,w,.055,.06,0,side*height/2,0);
    }
    const n=Math.ceil(w/.145);
    for(let i=1;i<n;i++){
      const x=w*(i/n-.5);
      cane(parent,V(x,-height/2,0),V(x,height/2,0),.014,BAMBOO.live);
    }
    for(const y of [-.41,-.37,0,.37,.41]){
      cane(parent,V(-w/2,y*height,.014),V(w/2,y*height,.014),.013,BAMBOO.dry);
    }
  }
  if(rear){
    rear.visible=false;
    const z=-2.75;
    for(const [x,w] of [[-5.65,1.7],[-.86,1.88],[4.79,3.42]]){
      block(g,MAT.wallMud,w,2.3,.3,x,1.55,z);
    }
    for(const x of [-3.3,1.58]){
      block(g,MAT.wallMud,3,.76,.3,x,.78,z);
      block(g,MAT.wallMud,3,.21,.3,x,2.595,z);
      block(g,MAT.frameWood,3.15,.08,.47,x,1.16,z);
      block(g,MAT.frameWood,3.08,.074,.34,x,2.49,z);
      for(const side of [-1,1]){
        block(g,MAT.frameWood,.075,1.34,.32,x+side*1.48,1.82,z);
        // A pair of bamboo casements propped outward under the deep eaves.
        const leaf=new THREE.Group();
        sash(leaf,1.41,1.21);
        const theta=x>0 ? 1.07 : .47;
        leaf.rotation.x=theta;
        leaf.position.set(x+side*.729,2.45-.605*Math.cos(theta),z-.164-.605*Math.sin(theta));
        g.add(leaf);
        const u=x+side*1.38;
        cane(g,V(u,1.19,z-.16),V(u,2.45-1.21*Math.cos(theta),z-.164-1.21*Math.sin(theta)),.018,BAMBOO.dry);
      }
    }
  }
  // Change only the opaque window bays. openHut already hinges the door at x=1.625.
  for(const panel of h.children){
    if(panel.geometry?.type!=='PlaneGeometry'||panel.material!==MAT.latticeGreen||Math.abs(panel.position.z-2.7)>.01)continue;
    const x=panel.position.x;
    panel.visible=false;
    block(g,MAT.wallMud,2.97,.77,.22,x,.785,2.68);
    block(g,MAT.frameWood,3.08,.085,.36,x,1.17,2.69);
    for(let k=-1;k<=1;k++){
      const leaf=new THREE.Group();
      sash(leaf,.932,1.43);
      leaf.position.set(x+k*.968,1.94,2.704);
      g.add(leaf);
    }
  }
  // A single lightweight bamboo fishing rod rests on the open sill, over the inlet.
  if(rear){
    const tip=V(.83,1.43,-5.79);
    cane(g,V(1.14,1.155,-1.97),tip,.013,BAMBOO.dry);
    cane(g,tip,V(tip.x,-level,tip.z),.0028,MAT.wood);
  }
  // Split woven hedge at the original two entrances. Keep the right turn to 藕香榭.
  for(const [x0,z0,x1,z1] of [[-9,6,-1.45,6],[1.45,6,9,6],[9,6,9,-5]]){
    const len=Math.hypot(x1-x0,z1-z0), dx=(x1-x0)/len, dz=(z1-z0)/len;
    const at=(t,y,off=0)=>V(x0+t*dx-off*dz,y,z0+t*dz+off*dx);
    const n=Math.ceil(len/.36);
    for(let i=0;i<=n;i++){
      const t=i*len/n, post=i%5===0||i===n;
      cane(g,at(t,-.22),at(t+.055*rand(),post?1.16:1.01+rand()*.1),post?.043:.021,BAMBOO.dry);
      if(i===0||i===n)continue;
      for(let k=0;k<2;k++){
        const base=at(t,.01,.12), end=at(t+rand()*.44-.22,.64+rand()*.62,.19+rand()*.13);
        cane(g,base,end,.012,MAT.wood);
        for(let j=0;j<8;j++){
          const a=rand()*tau;
          plants.blade(base.clone().lerp(end,.22+.78*rand()),V(.154*Math.cos(a),rand()*.105,.154*Math.sin(a)),.062,.024,0x546337);
        }
        if(rand()<.24) for(let j=0;j<5;j++){
          const a=tau*j/5;
          plants.blade(end,V(.067*Math.cos(a),.015+.052*Math.sin(a),.048*Math.sin(a)),.034,.012,0xd5a9ac);
        }
      }
    }
    for(const y of [.19,.33,.49,.65,.82,.95]){
      for(let i=0;i<n;i++){
        const off=(i%2?1:-1)*(y>.6?1:-1)*.032;
        cane(g,at(i*len/n,y,off),at((i+1)*len/n,y,-off),.016,BAMBOO.live);
      }
    }
  }
  for(const x of [-5.26,-3.96,-1.66,2.51]){
    for(let i=0;i<11;i++){
      const u=x+rand()*.68-.34, z=-4.4-rand()*.48;
      const y=heightAt(...toWorld(p,u,z))-level;
      plants.spray(u,y-.06,z,i%3!==0);
    }
  }
  plants.finish();
}
