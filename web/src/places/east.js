import { flowerWalk } from './flowerWalk.js';
// Builders for the east district (moved verbatim from places.js).
/* eslint-disable no-unused-vars */
import * as THREE from 'three';
import L from '../layout.json';
import * as A from '../arch.js';
import { triplanarPBR } from '../pbr.js';
import { MAT } from '../arch.js';
import { heightAt, addFlat, GROUND } from '../terrain.js';
import * as T from '../textures.js';
import { bambooMoon } from './bambooMoon.js';
import { furnish } from '../interiors.js';
import { taihuRock, rockMaterial, rockVariants, massifGeometry, mirrorStoneGeometry } from '../rocks.js';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stoneArchBridge, masonry, oldWoodMat } from '../details.js';
import {
  B, BAMBOO, P, addFlora, addProp, animatedTextures, bambooTexture, carvedText, collide, colliderOwners, crawlVines, flora, inscription, label, labels, lateFlora, levels, place, props, rockery, sdfGrad, sdfTop, toWorld, tuftGeometry, vineLeafTexture, wineFlag,
} from './_kit.js';


B.qinfangzha = (p, g) => {
  // 第十七回：至一大桥前，见水如晶帘一般奔入。原来这桥便是通外河之闸，引泉而入者。
  // A dressed-stone arch bridge over the sluice: the channel is lined with coursed 条石 walls (压顶 on top),
  // and on the upstream (+z, outer-river) side a pair of grooved 闸槽 posts each bank hold the old timber
  // 闸板 (raised, the spring pouring over the weir below), with 绞关石 for the windlass on both banks.
  const br = stoneArchBridge({ span: 11, w: 4.6, rise: 2.6, ext: 2 });
  br.position.y = 0.2; g.add(br);
  const half = 3.7; // channel half-width under the arch
  const W = masonry();
  for (const sx of [-1, 1]) {
    // channel walls (along z) from below the water up to the bank, under the arch and past the 闸槽
    const wallG = (() => { const k = masonry(); k.wall(-4.4, 3.6, -1.2, 0.62, 0, 0.9, { course: 0.4 }); const m = k.build(); m.rotation.y = Math.PI / 2; m.position.x = sx * (half + 1.05); return m; })();
    g.add(wallG);
    // 闸槽: two posts each bank with the slot between them, on the outer-river side of the arch
    for (const dz of [-0.17, 0.17]) W.block(sx * (half + 0.35), 0.85, 3.2 + dz, 0.5, 3.3, 0.24);
    W.block(sx * (half + 0.35), 2.6, 3.2, 0.62, 0.22, 0.7);
    // 绞关石: squat blocks on the bank holding the windlass drum, a dark socket in each
    for (const dz of [2.55, 3.85]) W.block(sx * (half + 1.6), 1.15, dz, 0.62, 0.62, 0.5);
  }
  g.add(W.build());
  // windlass drums and the timber gate boards (闸板), raised clear of the weir
  const wood = oldWoodMat();
  for (const sx of [-1, 1]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 10), wood); drum.rotation.x = Math.PI / 2; drum.position.set(sx * (half + 1.6), 1.25, 3.2); g.add(drum);
    for (const dz of [2.55, 3.85]) { const hole = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), MAT.dark); hole.position.set(sx * (half + 1.6) - sx * 0.315, 1.2, dz); hole.rotation.y = -sx * Math.PI / 2; g.add(hole); }
  }
  for (let k = 0; k < 4; k++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2 * half + 0.75, 0.26, 0.1), wood);
    b.position.set(0, 1.45 + k * 0.27, 3.2 + (k % 2 ? 0.015 : -0.015)); b.rotation.z = (Math.random() - 0.5) * 0.01; g.add(b);
  }
  // inscription cut into the arch's spandrel (no separate white tablet)
  const s = carvedText(p.plaque, 2.2, '#2c2a26'); s.position.set(0, 3.15, 2.31); g.add(s);
  const s2 = carvedText(p.plaque, 2.2, '#2c2a26'); s2.position.set(0, 3.15, -2.31); s2.rotation.y = Math.PI; g.add(s2);
  flora.push({ type: 'peach', x: p.x - 26, z: p.z + 12, n: 7, r: 6 });
  flora.push({ type: 'petals', x: p.x - 18, z: p.z + 6, n: 120, r: 9 });
  label(p, 10);
};

// Flush planting beds in paved courts. Stone edging leaves a low lip above the soil.
const loam = triplanarPBR(new THREE.MeshStandardMaterial({ roughness: 1 }), 'forest_ground_06', { scale: 0.7 });
const sedge = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.85});
function treeBed(g, x, z, w, d) {
  const soil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), loam);
  soil.position.set(x, 0.06, z); g.add(soil);
  // Several low, tapering drifts at the foot of the specimen trees. Leave
  // the central root flare free and avoid a continuous clipped border.
  for (const [a,b,n] of [[-0.29,-0.27,7],[0.28,0.24,5],[0.32,-0.31,3]]) {
    for(let i=0;i<n;i++) {
      const tuft=new THREE.Mesh(tuftGeometry(),sedge);
      const t=i*2.4+x, r=Math.sqrt(i/n);
      tuft.position.set(x+w*(a+0.112*r*Math.cos(t)),0.115,z+d*(b+0.08*r*Math.sin(t)));
      tuft.scale.setScalar(0.86-0.36*r);
      tuft.rotation.y=t;
      g.add(tuft);
    }
  }
  for (const side of [-1, 1]) {
    const front = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.21, 0.14), MAT.stone);
    front.position.set(x, 0.105, z + side * (d / 2 + 0.07)); g.add(front);
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.21, d), MAT.stone);
    end.position.set(x + side * (w / 2 + 0.07), 0.105, z); g.add(end);
  }
}

B.yihong = (p, g) => {
  const { w, d } = p;
  // 粉墙环护
  collide(g.add(A.enclosure(w, d, { h: 3.4, gateW: 3.6 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3.6, d: 2.6, plaque: '怡紅院' }); gh.position.z = d / 2; g.add(gh);
  // 竹篱花障编就的月洞门 outside, among 碧桃
  // Outside the flattened court the path follows the terrain, so set the frame on the path.
  const screenZ = d / 2 + 8;
  const mg = bambooMoon();
  mg.position.set(0, heightAt(...toWorld(p, 0, screenZ)) - levels[p.id], screenZ);
  for(const side of [-1,1]){
    const screen=new THREE.Group();
    screen.position.x=side*2.63;
    screen.userData.screenWidth=3.36;
    mg.add(screen);
  }
  g.add(collide(mg));
  addProp(p, 'yahuan_tray', 3.2, d / 2 + 4.5, 1.55, 0.3); // a maid bringing tea to 怡红院
  addFlora(p, 'peach', -7.4, d / 2 + 10, 6, 3.4);
  addFlora(p, 'peach', 7.9, d / 2 + 11, 6, 3.5);
  // 两边都是游廊相接
  g.add(A.corridor([[-2.4, d / 2 - 1.5], [-w / 2 + 2, d / 2 - 1.5], [-w / 2 + 2, -2]]));
  g.add(A.corridor([[2.4, d / 2 - 1.5], [w / 2 - 2, d / 2 - 1.5], [w / 2 - 2, -2]]));
  // main hall with 抱厦
  const yard = A.pavement(w - 6, 12, MAT.paving); yard.position.z = 6; g.add(yard);
  const main = A.hall({ w: 17, d: 8, h: 3.8, bays: 5, roofType: 'xieshan', steps: false, lanterns: false, paint: 'su', lattice: 'guibei' });
  furnish('yihong', main, { w: 17, d: 8, h: 3.8, platform: 0.6 });
  main.position.z = -6; g.add(collide(main));
  // the 抱厦 is the facade one sees, so the '怡紅快綠' board hangs on its 额枋
  const baosha = A.hall({ w: 10, d: 3.4, h: 3.3, bays: 5, roofType: 'juanpeng', frontOpen: true, backWall: false, sideWalls: false, attachedPorch: true, platform: 0.6, lanterns: 'palace', paint: 'su', plaque: p.plaque, plaqueOpts: { width: 2.05 } });
  baosha.position.z = -6 + 4 + 1.7; g.add(baosha);
  // 一边种着数本芭蕉，那一边乃是一棵西府海棠
  treeBed(g, -7, 5, 4.8, 3.5);
  treeBed(g, 6.4, 5.2, 3.6, 3.6);
  for (const [x, z] of [[-8.5,4.1], [-7.2,4.6], [-6,4], [-8.1,5.8], [-6.8,6]]) addFlora(p, 'banana', x, z, 1, 0.16);
  addFlora(p, 'haitang', 6.4, 5.2, 1, 0.1);
  addProp(p, 'shizu', -5.4, 5.9, 1.8, 0.4);
  addProp(p, 'shizu', 7.5, 6.3, 1.3, 2.2);
  addFlora(p, 'pine', -12, 10, 1, 0.3);
  // 后院满架蔷薇、宝相
  const roseZ=-d/2+4.25;
  // The paved court needs real beds, including a return at both ends.
  for(const side of [-1,1]){
    const z=roseZ+1.68*side;
    const bed=new THREE.Mesh(new THREE.BoxGeometry(30.76,.115,.79),loam);
    bed.position.set(0,.057,z);g.add(bed);
    for(const edge of [-1,1]){
      for(let i=0;i<28;i++){
        const cap=new THREE.Mesh(new THREE.BoxGeometry(1.09,.17,.095),MAT.brick);
        cap.position.set((i-13.5)*1.1,.085,z+edge*.39);g.add(cap);
      }
      const end=new THREE.Mesh(new THREE.BoxGeometry(.09,.17,.86),MAT.brick);
      end.position.set(edge*15.42,.085,z);g.add(end);
    }
    for(let i=0;i<64;i++){
      const leaves=new THREE.Mesh(tuftGeometry(),sedge);
      leaves.position.set(-14.9+i*.47,.11,z+.21*Math.sin(i*1.33));
      leaves.rotation.y=i*2.4;
      leaves.scale.setScalar(.66+.25*Math.sin(i*.79));g.add(leaves);
    }
  }
  g.add(collide(flowerWalk({p,level:levels[p.id]})));
  // 如视怡红院 p033，院侧竹映白墙，止于蔷薇架外。Keep the axial
  // route, the two ends of the walk and the crabapple court open.
  const roots=[];
  for(const side of [-1,1])for(let i=0;i<6;i++)for(let j=0;j<7;j++){
    const a=j*2.4+i, r=.22+.043*j;
    const x=side*(17.8+.36*Math.sin(i*1.6))+Math.cos(a)*r;
    const z=-4.5-i*1.1+Math.sin(a)*r;
    roots.push([...toWorld(p,x,z),.70+.13*Math.cos(a)]);
  }
  flora.push({type:'bamboo',roots});
  addFlora(p, 'willow', -w / 2 - 4, 0, 4, 6); // 绿柳周垂
  addFlora(p, 'willow', w / 2 + 4, 0, 4, 6);
  label(p, 12);
};

// Hand-set trees in bounded beds. The generic scatter excludes large
// crowns near paths, which previously left the stone beds completely bare.
function specimens(p, type, points) {
  flora.push({type, roots:points.map(([x,z,scale])=>[...toWorld(p,x,z),scale])});
}

B.qiushuang = (p, g) => {
  const { w, d } = p;
  collide(g.add(A.enclosure(w, d, { h: 3.2, gateW: 3.2 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3.2, d: 2.4, plaque: '秋爽齋' }); gh.position.z = d / 2; g.add(gh);
  const main = A.hall({ w: 12, d: 7, h: 3.8, bays: 3, roofType: 'xieshan', plaque: '曉翠堂', couplet: p.couplet, paint: 'su', lattice: 'denglong' }); furnish('qiushuang', main, { w: 12, d: 7, h: 3.8, platform: 0.6 });
  main.position.z = -5; g.add(collide(main));
  A.addPlaque(gh, '桐剪秋風', { y: 2.2, z: -1.35, width: 2.2 }).rotation.y = Math.PI; // 第十八回四字匾之一，梧桐所在（位置为推测）
  const yard = A.pavement(w - 2, d - 10, MAT.paving); yard.position.z = 4; g.add(yard);
  // 桐剪秋风：高桐分前后，蕉叶贴东廊一侧，堂前留出设宴的明场。
  treeBed(g, -9.5, 4.2, 3.7, 8.4);
  treeBed(g, 9, 5, 4, 3.4);
  specimens(p, 'wutong', [[-9.9, 1.5, 1.04], [-8.9, 7.15, 0.78]]);
  specimens(p, 'banana', [[8.2, 4.3, 0.87], [9.8, 5.6, 1.08], [8.3, 6.0, 0.66]]);
  label(p, 11);
};

B.longcui = (p, g) => {
  collide(g.add(A.enclosure(22, 20, { h: 3.2, gateW: 3 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3, d: 2.2, plaque: p.plaque }); gh.position.z = 10; g.add(gh);
  const hall = A.hall({ w: 11, d: 7, h: 3.6, bays: 3, roofType: 'xieshan', plaque: '苦海慈航', lanterns: false, paint: 'xuanzi', lattice: 'wanzi' }); hall.position.z = -4; g.add(collide(hall));
  furnish('longcui', hall, { w: 11, d: 7, h: 3.6, platform: 0.6 });
  const yard = A.pavement(18, 8, MAT.paving); yard.position.z = 5; g.add(yard);
  // 第四十一、四十九回。东禅堂临院向西，梅花自山门两翼延至院内。
  const tea = A.hall({ w: 5.4, d: 3, h: 2.7, bays: 3, roofType: 'juanpeng', platform: 0.36,
    colMat: MAT.columnPlain, unpainted: true, lattice: 'binglie', paint: 'plain', lanterns: false });
  tea.position.set(8.1, 0, 4.6); tea.rotation.y = -Math.PI / 2; g.add(collide(tea));
  furnish('chashi', tea, { w: 5.4, d: 3, h: 2.7, platform: 0.36 });
  treeBed(g, -6.5, 4.9, 4.6, 6.3);
  treeBed(g, 3.55, 6.7, 2.1, 2.3);
  specimens(p, 'plum', [[-7.6,2.6,0.96],[-5,3.8,0.84],[-7.8,5.6,0.73],
    [-5.7,7.2,1.04],[3.6,6.7,0.8],[-8.5,11.6,1],[-6.2,13.5,0.82],
    [-3.7,11.8,1.07],[4,12.6,0.91],[6.7,11.7,1],[9.3,13.4,0.68]]);
  specimens(p, 'pine', [[-9.4, 9, 1.05],[8.5, 14.9, 0.81]]);
  label(p, 11);
};

B.xingye = (p, g) => {
  const jetty = new THREE.Group();
  // 14 m landing, with the top kept at the registered walking height.
  const wood = oldWoodMat();
  const beam = (x,y,z,w,h,d) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),wood);
    b.position.set(x,y,z); jetty.add(b); return b;
  };
  for (const x of [-1.62,0,1.62]) beam(x,0.513,5,0.21,0.23,14);
  for (let i=0; i<56; i++) {
    const plank = beam(0,0.69,-1.875+i*0.25,0.243,0.12,4);
    plank.rotation.y = Math.PI/2;
    const uv=plank.geometry.attributes.uv;
    for(let j=0;j<uv.count;j++) uv.setY(j,uv.getY(j)+i*0.382);
  }
  const iron = new THREE.MeshStandardMaterial({color:0x463c34,roughness:0.72,metalness:0.38});
  for (const z of [-1,2,5,8,11.5]) {
    beam(0,0.29,z,4,0.21,0.24);
    for(const x of [-1.83,1.83]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15,0.18,2.98,12),wood);
      post.position.set(x,-0.37,z); jetty.add(post);
      for(const y of [0.83,1.04]) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.158,0.158,0.04,16),iron);
        band.position.set(x,y,z); jetty.add(band);
      }
      if(z===8 || z===11.5) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.091,0.014,7,20),iron);
        ring.position.set(x+Math.sign(x)*0.178,0.92,z); jetty.add(ring);
      }
    }
  }
  g.add(jetty);
  const pav = A.pavilion({ n: 4, r: 2, h: 2.8, plaque: p.plaque, seat: false }); pav.position.set(0, GROUND - 0.2, -4); g.add(pav);
  // 两只棠木舫
  // The 9 m hull originally lay across the pier. Place both long axes
  // parallel to its sides (placeProps already compensates for the +X bow).
  for (const [side,offset] of [[-1,11.7],[1,13.4]]) {
    const [x,z]=toWorld(p,side*4.68,offset);
    props.push({model:'fang', x,z, y:0, rot:p.rot, height:3.4, place:p.id, floating:true});
  }
  label(p, 8);
};

B.gongdu = (p, g) => {
  // 沁芳闸桥边桃花底下一块石上: 宝玉 reads 会真记, 黛玉 joins him with her flower hoe set aside
  addProp(p, 'shizu', 0, -1.2, 1.1, 0.5);
  addProp(p, 'baoyu_read', -0.9, 0.3, 1.25, 0.5);
  addProp(p, 'daiyu_read', 0.9, 0.2, 1.3, -0.5);
  specimens(p, 'peach', [[-1.9,-1.35,1.15],[1.65,-2.5,0.94],[-3.25,-4.7,0.8]]);
  addFlora(p, 'peach', 5, -4, 2, 1.5);
  label(p, 6);
};

B.huazhong = (p, g) => {
  // 花冢: a small earth mound strewn with petals at the corner of the garden
  const soil = triplanarPBR(new THREE.MeshStandardMaterial({ roughness: 1 }), 'forest_ground_06', { scale: 0.72 });
  // A shallow hand-dug ridge on the actual slope, with a ragged skirt
  // buried below grade. Use the same surface for the petals and their tilt.
  const base = heightAt(p.x,p.z);
  const surface = (x,z) => {
    const ground = heightAt(...toWorld(p,x,z))-base;
    const u = x + 0.3*z + 0.12*Math.sin(4*z);
    const r = (u/1.76)**2 + ((z+0.095*Math.sin(5*x))/1.13)**2;
    return ground + 0.43*Math.max(0,1-r)**1.65 + 0.04*Math.sin(6*x+z)*Math.cos(5*z) - 0.06;
  };
  const geo = new THREE.PlaneGeometry(4.6,3,76,50).rotateX(-Math.PI/2);
  const pos = geo.attributes.position;
  for (let i=0;i<pos.count;i++) pos.setY(i,surface(pos.getX(i),pos.getZ(i)));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo,soil));
  const shades = ['#e9b6b1','#c87d86','#f8e4d8'].map(color =>
    new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));
  const petal = new THREE.CircleGeometry(1,10);
  let seed = 23027;
  const rand = () => (seed=seed*16807%2147483647)/2147483647;
  const falls = [[-0.74,0.24],[0.28,-0.18],[0.82,0.18],[-0.37,-0.57]];
  for(let i=0;i<140;i++){
    const [cx,cz]=falls[i%falls.length];
    const a=rand()*Math.PI*2, r=0.61*rand()**1.6;
    const x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r*0.76;
    const y=surface(x,z);
    if(y<heightAt(...toWorld(p,x,z))-base) continue;
    const pet=new THREE.Mesh(petal,shades[i%3]);
    pet.scale.set(0.012+rand()*0.011,0.018+rand()*0.015,1);
    pet.position.set(x,y+0.007+rand()*0.004,z);
    pet.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), new THREE.Vector3(
      surface(x-0.02,z)-surface(x+0.02,z), 0.04, surface(x,z-0.02)-surface(x,z+0.02)).normalize());
    pet.rotateZ(i * 8.5);
    g.add(pet);
  }
  addProp(p, 'daiyu_burial', 1.8, 1.4, 1.65, -2.3);
  specimens(p, 'peach', [[-1.95, -1.95, 0.96], [-0.1,-4.5,1.03], [-2.65,1.36,0.83]]);
  label(p, 5);
};
