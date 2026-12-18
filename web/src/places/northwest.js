import { foldedBridge } from './pondBridges.js';
// Builders for the northwest district (moved verbatim from places.js).
/* eslint-disable no-unused-vars */
import * as THREE from 'three';
import L from '../layout.json';
import * as A from '../arch.js';
import { MAT } from '../arch.js';
import { heightAt, addFlat, GROUND } from '../terrain.js';
import * as T from '../textures.js';
import { furnish, moonFeast } from '../interiors.js';
import { taihuRock, rockMaterial, rockVariants, massifGeometry, mirrorStoneGeometry } from '../rocks.js';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stoneArchBridge, masonry, oldWoodMat } from '../details.js';
import {
  B, BAMBOO, P, addFlora, addProp, animatedTextures, bambooTexture, carvedText, collide, colliderOwners, crawlVines, flora, inscription, label, labels, lateFlora, levels, place, props, rockery, sdfGrad, sdfTop, toWorld, tuftGeometry, vineLeafTexture, wineFlag,
} from './_kit.js';


B.liaoting = (p, g) => {
  // 忽闻水声潺湲，泻出石洞，上则萝薜倒垂，下则落花浮荡 —— a rock tunnel (港洞) the stream flows out of.
  const st = L.water.streams[1].pts, [ax, az] = st[2], [bx, bz] = st[3];
  const dir = Math.atan2(bx - ax, bz - az); // local +z along the flow
  const tunnel = new THREE.Group(); tunnel.rotation.y = dir - (p.rot || 0);
  const sh = new THREE.Shape();
  sh.moveTo(-8, -1.8); sh.lineTo(8, -1.8);
  for (let i = 0; i <= 12; i++) { const t = i / 12, x = 8 - t * 16; sh.lineTo(x, 4.6 + Math.sin(t * Math.PI) * 1.4 + Math.sin(t * 17) * 0.4); }
  sh.closePath();
  const hole = new THREE.Path(); hole.moveTo(-3.6, -1.7); hole.lineTo(-3.6, 0.6); hole.absarc(0, 0.6, 3.6, Math.PI, 0, true); hole.lineTo(3.6, -1.7); hole.closePath();
  sh.holes.push(hole);
  const tg = new THREE.ExtrudeGeometry(sh, { depth: 9, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 2, curveSegments: 16 });
  tg.translate(0, 0, -4.5);
  // the core wears the same weathered-stone shader as the 太湖石, a shade darker and damp
  const coreCol = new THREE.Color('#8f908a'), cc = new Float32Array(tg.attributes.position.count * 3), cu = new Float32Array(tg.attributes.position.count * 2);
  for (let i = 0; i < cc.length; i += 3) { cc[i] = coreCol.r; cc[i + 1] = coreCol.g; cc[i + 2] = coreCol.b; }
  for (let i = 0; i < cu.length / 2; i++) cu[i * 2] = (tg.attributes.position.getY(i) + 1.8) / 8; // height fraction for the mud band
  tg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); tg.setAttribute('uv', new THREE.BufferAttribute(cu, 2));
  const rockMat = rockMaterial(); // damp grotto stone: the shared shader already darkens toward the waterline
  tunnel.add(new THREE.Mesh(tg, rockMat));
  // 上游北岸主山在四米横距内陡升近十米。沿实测地形剖面做石肌，
  // 坡脚沉入水下，上缘埋回山体，洞前留出原水路和岸顶游径。
  const noise = new ImprovedNoise();
  const bankHeight = (x,z) => heightAt(p.x+x*Math.cos(dir)+z*Math.sin(dir),
    p.z-x*Math.sin(dir)+z*Math.cos(dir));
  const bank = new THREE.BufferGeometry(), positions=[], colors=[], uv=[], faces=[];
  const nx=26, nz=46;
  for (let j=0;j<=nz;j++) {
    const z=-19+18*j/nz;
    const fade=Math.min(1,j/6,(nz-j)/6);
    for(let i=0;i<=nx;i++) {
      const t=i/nx, x=-1.82-5.91*t;
      const y=bankHeight(x,z);
      const grain=noise.noise(x*1.04,y*0.84,z*0.75);
      const rib=noise.noise(x*0.49, y*1.8+0.3*Math.sin(z), z*0.28);
      const relief=fade*Math.sin(Math.PI*t);
      const push=relief*(1.07+0.46*grain+0.27*rib);
      positions.push(x+push,y-0.44+relief*(0.92+0.36*rib),z+relief*0.23*grain);
      const tint=0.28+0.055*grain+0.041*rib;
      colors.push(tint*0.96,tint,tint*0.98);
      uv.push(THREE.MathUtils.clamp((y+1.3)/10,0,1),Math.max(0,-rib*0.8));
      if(i && j) {
        const k=j*(nx+1)+i;
        faces.push(k-nx-2,k-nx-1,k-1,k-1,k-nx-1,k);
      }
    }
  }
  bank.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  bank.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  bank.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  bank.setIndex(faces);bank.computeVertexNormals();
  tunnel.add(new THREE.Mesh(bank,rockMat));
  // 峰下乱石层层收向两滩，防止岩面以直边结束。
  const ledge=rockery(rockVariants(3,'huang',20));
  for(let j=0;j<11;j++) {
    const z=-5.2-j*1.17, vi=j%3;
    const x=-3.81+0.35*Math.sin(j*2.3), h=bankHeight(x,z);
    ledge.add(vi,x,-0.65,z,0.94,(Math.max(0.5,h)+1.2)/ledge.height(vi),1.28,j*1.42,0.03,-0.08);
    if (j<8) ledge.add(vi,x-1.19,h-0.32,z-0.3,1.11,
      (bankHeight(x-1.19,z)-h+0.91)/ledge.height(vi),1.36,j*2.27,0.12,-0.1);
  }
  tunnel.add(ledge.build(rockMat));
  // craggy stones along both faces break the slab into a rock mass; the arch lip stays open
  const lipY = (x) => 0.6 + Math.sqrt(Math.max(0, 3.6 * 3.6 - x * x));
  let seed = 31;
  for (const side of [-1, 1]) {
    for (let x = -8.2; x <= 8.2; x += 1.45) {
      if (side < 0 && Math.abs(x) < 2.2) continue; // leave the 匾灯 clear
      const top = 4.6 + Math.sin(((8 - x) / 16) * Math.PI) * 1.4;
      const s = 1.2 + Math.random() * 0.9;
      const y = Math.abs(x) < 4.2 ? Math.max(lipY(x) + s * 0.25, top - s * 1.1) : -1.6 + Math.random() * (top - 0.6);
      const r = taihuRock(s, seed++, { tall: 0.9 + Math.random() * 0.5, mat: rockMat });
      r.position.set(x + (Math.random() - 0.5) * 0.5, y, side * (5.0 + Math.random() * 0.6)); r.rotation.y = Math.random() * 6.28; tunnel.add(r);
      if (Math.abs(x) >= 4.4) { // second course down the flanks
        const r2 = taihuRock(1.3 + Math.random() * 0.8, seed++, { tall: 1.1, mat: rockMat });
        r2.position.set(x + (Math.random() - 0.5) * 0.8, top - 1.2 - Math.random(), side * (4.6 + Math.random() * 0.5)); tunnel.add(r2);
      }
    }
  }
  for (let i = 0; i < 7; i++) { // 峰石 on the crown for a ragged skyline
    const r = taihuRock(1.1 + Math.random() * 0.8, seed++, { tall: 1.15 + Math.random() * 0.4, mat: rockMat });
    r.position.set(-6 + i * 2 + (Math.random() - 0.5), 5.0 + Math.random() * 0.5, (Math.random() - 0.5) * 6); tunnel.add(r);
  }
  // 萝薜倒垂: strands of 薜荔 of uneven length hanging over both lips, longest at the shoulders
  const vineMat = new THREE.MeshStandardMaterial({ map: T.vineStrandTexture(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.85 });
  const strand = new THREE.PlaneGeometry(1, 1); strand.translate(0, -0.5, 0);
  for (const side of [-1, 1]) for (let i = 0; i < 46; i++) {
    const x = -4.4 + Math.random() * 8.8, shoulder = Math.min(1, Math.abs(x) / 3.6);
    const len = 0.8 + Math.random() * 1.4 + shoulder * 1.8, wd = 0.35 + Math.random() * 0.3;
    const v = new THREE.Mesh(strand, vineMat);
    v.scale.set(wd, len, 1);
    v.position.set(x, lipY(Math.min(Math.abs(x), 3.55)) + 0.35 + Math.random() * 0.4, side * (5.25 + Math.random() * 0.5));
    v.rotation.y = (Math.random() - 0.5) * 0.9; v.rotation.z = (Math.random() - 0.5) * 0.12;
    tunnel.add(v); // 镂空藤叶随同材质批处理
  }
  for (let j=0;j<41;j++) {
    // 藤根直接落在坡面采样点上。
    const row=Math.round((13.4-10.8*j/41)*nz/18), col=13+Math.round(2.5*Math.sin(j*2.34));
    const v=new THREE.Mesh(strand,vineMat);
    v.position.fromBufferAttribute(bank.attributes.position,row*(nx+1)+col);
    v.position.x+=0.024;
    v.scale.set(0.57+0.22*Math.cos(j*1.73),1.34+0.63*Math.sin(j*1.48),1);
    v.rotation.order='YXZ';v.rotation.y=Math.PI/2+0.26*Math.cos(j);
    v.rotation.x=-0.27;
    tunnel.add(v);
  }
  // 匾灯 '蓼汀花溆' over the upstream mouth (元妃舟入石港所见): a small lit board set into the rock
  const pl = A.addPlaque(tunnel, p.plaque, { y: 4.95, z: -5.75, height: 0.62, lamp: true, tilt: 0.05 }); pl.rotation.y = Math.PI;
  g.add(tunnel);
  flora.push({ type: 'vines', x: p.x, z: p.z, n: 40, r: 7, onTop: 6 });
  // 两行垂柳，杂着桃杏
  // (kept clear of the two mouths so the grotto reads from the water)
  flora.push({ type: 'willow', pts: L.water.streams[1].pts.slice(1, 5), n: 16, off: 6, clear: true });
  flora.push({ type: 'peach', pts: L.water.streams[1].pts.slice(1, 5), n: 12, off: 9, clear: true });
  flora.push({ type: 'apricot', pts: L.water.streams[1].pts.slice(2, 5), n: 8, off: 11, clear: true });
  flora.push({ type: 'petals', pts: L.water.streams[1].pts.slice(1, 5), n: 400, off: 2.5 });
  label(p, 11);
};

// 第十七回。主峰背后叠一重横向石脉，既挡住正房，又让东绕时逐步见到清厦。
// Coordinates here are relative to the courtyard centre, not the entrance.
function fragrantRidge(g, soil, grass, rim) {
  let seed = 3471;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const cx = -1.36, cz = 6.44;
  const { geometry, sdf } = massifGeometry({
    seed: 472, len: 11.1, depth: 4.6, height: 4.85, step: .195, caves: 1,
    // Keep projections out of the east passage and the landing at the steps.
    carve: (x,y,z) => 1 - Math.hypot(x/6.26,z/3.91),
  });
  const mass = new THREE.Mesh(geometry, rockMaterial());
  mass.position.set(cx,-.08,cz);
  mass.userData.keepSeparate = mass.userData.shadow = true;
  mass.receiveShadow = mass.castShadow = true;
  g.add(mass);
  for (const [x,z,r] of [[-5,6.6,2.37],[-1.45,7.26,3.64],[2.27,6.6,2.51]]) {
    const hull = new THREE.Group();
    hull.userData.furnitureRadius = r;
    hull.position.set(x,0,z);
    g.add(collide(hull));
  }
  const starts = [], clumps = [];
  const outline = new THREE.Shape();
  for (let i=0; i<60; i++) {
    const a = i * Math.PI/30, m = 1+.043*Math.sin(5*a)+.033*Math.cos(3*a);
    const x = 6.58*m*Math.cos(a), z = 5.05*m*Math.sin(a);
    if (i) outline.lineTo(x,-z); else outline.moveTo(x,-z);
    const vi = i%3;
    rim.add(vi,cx+x,.038,cz+z,.24+rnd()*.19,(.19+rnd()*.26)/rim.height(vi),
      .42+rnd()*.24,Math.atan2(-6.58*Math.sin(a),5.05*Math.cos(a)));
    for (let j=0; j<3; j++) {
      const t = .57 + .127*j + .12*rnd();
      clumps.push([cx+x*t,.126,cz+z*t,.84+rnd()*.85]);
    }
    // Root the grasses in actual cracks and ledges on both faces of the rock.
    const sx = x*.78, sz = z*(.27+rnd()*.34);
    const h = sdfTop(sdf,sx,sz,6.8);
    if (h === null || h<.44) continue;
    if (i%2===0) starts.push([sx,sz,1.32+rnd()*2.17]);
    for (let j=0;j<3;j++) {
      const u=sx+.29*rnd(), v=sz+.17*rnd(), y=sdfTop(sdf,u,v,h+.48);
      if (y!==null && y>.4) clumps.push([cx+u,y-.09,cz+v,.74+.72*rnd()]);
    }
  }
  outline.closePath();
  const bed = new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.078,bevelEnabled:false}),soil);
  bed.rotation.x=-Math.PI/2;
  bed.position.set(cx,.065,cz);
  const runners = crawlVines(sdf,starts,rnd);
  runners.position.copy(mass.position);
  g.add(bed,runners);
  herbClumps(g,grass,clumps);
}

function herbClumps(g,material,plants) {
  const im = new THREE.InstancedMesh(tuftGeometry(),material,plants.length);
  const transform = new THREE.Object3D();
  plants.forEach(([x,y,z,size],i) => {
    transform.position.set(x,y,z);
    transform.rotation.y = 2.4*i;
    transform.scale.setScalar(size);
    transform.updateMatrix();
    im.setMatrixAt(i,transform.matrix);
  });
  im.userData.keepSeparate = true;
  im.computeBoundingSphere();
  g.add(im);
}

// 第五十回：打起猩红毡帘。门外的帘面向两边束起，内衬仍在隔扇里侧。
function warmPorch(main) {
  const felt = new THREE.MeshStandardMaterial({color:'#ad2827',roughness:1,side:THREE.DoubleSide});
  const piping = new THREE.MeshStandardMaterial({color:'#c18b4d',roughness:.75});
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.96,.07,.14),MAT.frameRed);
  rail.position.set(0,3.105,3.145);
  main.add(rail);
  for(const sign of [-1,1]) {
    const surface = (u,v) => {
      const pull = Math.exp(-((v-.61)**2)/.038);
      const width = .77-.52*pull+.24*(1-v)**6;
      return new THREE.Vector3(sign*(1.47-.12*pull-u*width),
        3.09-2.27*v+.16*u*u*v,3.158+.042*Math.sin(9*Math.PI*u)*(1-.56*pull)+.065*Math.sin(v*Math.PI));
    };
    const cloth = new THREE.PlaneGeometry(1,1,42,24);
    const {position,uv} = cloth.attributes;
    for(let i=0;i<position.count;i++) {
      const p=surface(uv.getX(i),1-uv.getY(i));
      position.setXYZ(i,p.x,p.y,p.z);
    }
    cloth.computeVertexNormals();
    main.add(new THREE.Mesh(cloth,felt));
    for (const edge of [t=>surface(.97,t),t=>surface(t,.978)]) {
      const curve = new THREE.CatmullRomCurve3(Array.from({length:45},(_,i)=>edge(i/44)));
      main.add(new THREE.Mesh(new THREE.TubeGeometry(curve,44,.009,5,false),piping));
    }
    const tie = new THREE.Mesh(new THREE.TorusGeometry(.153,.021,6,22),piping);
    tie.rotation.x=Math.PI/2;
    tie.scale.y=.34;
    tie.position.set(sign*1.216,1.737,3.22);
    main.add(tie);
    const tassel = new THREE.Mesh(new THREE.CylinderGeometry(.017,.044,.19,9),piping);
    tassel.position.set(sign*1.093,1.647,3.247);
    main.add(tassel);
  }
}

function plumCourt(g) {
  const earth = new THREE.MeshStandardMaterial({color:'#494433',roughness:1});
  const leaves = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.93});
  const plants = [];
  function block(x,y,z,w,h,d,mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);
    g.add(mesh);
  }
  for (const sign of [-1,1]) {
    // 游廊留空一间通往正房前阶。花台止于廊柱内侧。
    const x = sign*10.43;
    g.add(A.corridor([[x,9.15],[x,-6.15]],{w:1.95,h:2.64,crossing:[2]}));
    for (const z of [-6.48,9.48]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.32,.15,.37),MAT.stone);
      step.position.set(x,.075,z);
      step.userData.walkSlab = {w:2.32,h:.15,d:.37};
      g.add(step);
    }
    const cx = sign*5.66, cz = 5.78, w = 5.86, d = 5.64;
    block(cx,.082,cz,w,.11,d,earth);
    for(const edge of [-1,1]) {
      block(cx+edge*w/2,.124,cz,.156,.172,d+.16,MAT.stone);
      block(cx,.124,cz+edge*d/2,w-.16,.172,.156,MAT.stone);
    }
    for (let k=0;k<138;k++) {
      const a = Math.sin(k*18.72+sign)*.44, b = Math.sin(k*2.33+sign)*.45;
      plants.push([cx+w*a,.128,cz+d*b,.6+.55*Math.cos(k*.48)**2]);
    }
    for (const [dx,dz,size] of [[-1.68,.63,.82],[-.84,.97,.52],[-1.82,-.11,.34]]) {
      const stone = taihuRock(size,sign+Math.round(10*size),{tall:sign>0 ? .88 : 1.58});
      stone.position.set(cx+sign*dx,.052,cz+dz);
      g.add(stone);
    }
  }
  herbClumps(g,leaves,plants);
}

B.hengwu = (p, g) => {
  const { w, d } = p;
  // 一色水磨砖墙，清瓦花堵
  collide(g.add(A.enclosure(w, d, { h: 3.4, mat: MAT.brick, base: MAT.brick, baseH: 0, gateW: 3.4 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3.4, d: 2.4, plaque: '蘅蕪苑', colMat: MAT.columnGreen }); gh.position.z = d / 2; g.add(gh);
  // 迎面突出插天的大玲珑山石 … 竟把里面所有房屋悉皆遮住
  addProp(p, 'linglong', -0.56, d / 2 - 6.97, 8.5, 0);
  addProp(p, 'shizu', -4.81, d / 2 - 6, 3.58, 0.7);
  addProp(p, 'shizu', 3.34, d / 2 - 7.24, 2.76, 2.1);
  // 五间清厦连着卷棚，四面出廊，绿窗油壁
  const main = A.hall({ w: 15, d: 7, h: 3.5, bays: 5, roofType: 'juanpeng', corridor: 1.4, colMat: MAT.columnGreen, lanterns: false, paint: 'plain', lattice: 'binglie', tone: 'green',
    plaque: p.plaque, couplet: p.couplet });
  furnish('hengwu', main, { w: 15, d: 7, h: 3.5, platform: 0.6 });
  main.position.z = -d / 2 + 7; g.add(collide(main));
  g.add(A.pavement(w - 2, d - 2, MAT.paving));
  // 超手游廊 on both sides
  g.add(A.corridor([[-w / 2 + 2.2, d / 2 - 3], [-w / 2 + 2.2, -d / 2 + 9]]));
  g.add(A.corridor([[w / 2 - 2.2, d / 2 - 3], [w / 2 - 2.2, -d / 2 + 9]]));
  // 异草: vines everywhere, 一株花木也无
  flora.push({ type: 'vines', x: p.x, z: p.z + 3, n: 160, r: 12 });
  // 「一株花木也无」：石根以两片不规则草床托住，东侧留出绕峰的步道。
  // 庭中原有方砖保留，异草落在低矮的土垄上，避免直接从砖缝中冒出。
  const soil=new THREE.MeshStandardMaterial({color:'#54503b',roughness:1});
  const grass=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:0.91});
  const vine=new THREE.MeshStandardMaterial({map:T.vineStrandTexture(),alphaTest:0.32,side:THREE.DoubleSide,
    color:'#aabb90',roughness:0.8});
  const beads=new THREE.MeshStandardMaterial({color:'#963822',roughness:0.57});
  const berry=new THREE.IcosahedronGeometry(0.028,0);
  const trail=new THREE.PlaneGeometry(1,1).translate(0,-0.5,0);
  const bankRocks=rockery(rockVariants(3,'huang',20));
  fragrantRidge(g,soil,grass,bankRocks);
  for(const side of [-1,1]) {
    const cx=side*11.49,cz=side>0?4.38:3.5;
    const pool=new THREE.Shape();
    for(let k=0;k<30;k++) {
      const a=k*Math.PI/15, m=1+0.11*Math.sin(a*3+side)+0.048*Math.cos(a*7);
      const x=2.49*Math.cos(a)*m,z=5.63*Math.sin(a)*m;
      if(k===0) pool.moveTo(x,-z); else pool.lineTo(x,-z);
      const vi=k%3;
      bankRocks.add(vi,cx+x,0.018,cz+z,0.29,(0.21+0.062*Math.sin(k*1.71))/bankRocks.height(vi),
        0.52+0.22*Math.abs(Math.cos(a)),Math.atan2(-2.49*Math.sin(a),5.63*Math.cos(a)));
      for(let j=0;j<3;j++) {
        const t=0.47+0.17*j+0.067*Math.sin(3*k+j);
        const tuft=new THREE.Mesh(tuftGeometry(),grass);
        tuft.position.set(cx+x*t,0.125,cz+z*t);
        tuft.rotation.y=k*2.39+j;
        tuft.scale.setScalar(1.08+0.39*Math.sin(k*0.71+j*0.54));
        g.add(tuft);
      }
    }
    pool.closePath();
    const bed=new THREE.Mesh(new THREE.ExtrudeGeometry(pool,{depth:0.07,bevelEnabled:false}),soil);
    bed.rotation.x=-Math.PI/2;bed.position.set(cx,0.069,cz);g.add(bed);
    // 「垂檐绕柱，萦砌盘阶」：檐下只垂两端，避让匾、联和明间。
    for(const px of [4.5,7.5,8.9]) {
      const z=-d/2+7+4.9;
      const runner=new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.02,1.18,6),MAT.wood);
      runner.rotation.z=Math.PI/2;runner.position.set(side*px,3.54,z+0.153);g.add(runner);
      for(let k=0;k<8;k++) {
        const sprig=new THREE.Mesh(trail,vine);
        const x=side*px+(k-3.5)*0.14, length=0.69+0.31*Math.sin(k*1.23+px);
        sprig.scale.set(0.43,length,1);sprig.position.set(x,3.54,z+0.162);
        sprig.rotation.z=0.12*Math.cos(k);g.add(sprig);
        if(k%3===0) for(let b=0;b<6;b++) {
          const fruit=new THREE.Mesh(berry,beads),dist=length*0.54+b*0.038;
          fruit.position.set(x+dist*Math.sin(sprig.rotation.z)+0.033*Math.sin(3.7*b),3.54-dist,z+0.185);
          g.add(fruit);
        }
      }
    }
  }
  g.add(bankRocks.build(rockMaterial()));
  // 第四十回：賈母忙命攏岸，順著雲步石梯上去，一同進了蘅蕪苑 —— irregular stone slabs laid up the bank
  // from the 西溪 waterline to the gate, wandering a little and flanked by 山石 like a mountain stair.
  {
    let sd = 9173; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const lv = levels.hengwu ?? heightAt(p.x, p.z);
    const gyW = (x, z) => heightAt(x, z) - lv;
    const huang = rockVariants(2, 'huang', 30), taihu = rockVariants(4, 'taihu', 40);
    const R = rockery([...huang, ...taihu]);
    // The old curve ran from the gate down to the river while the tread
    // heights ran uphill. Start at the mooring and follow the falling bank.
    const N = 10, y0 = .19-lv, y1 = .026;
    const run = .41, yaw = -.51;
    const tg = new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    for (let k = 0; k < N; k++) {
      const t = k/(N-1), away = (N-1-k)*run;
      const c = new THREE.Vector3(-1.9+tg.x*away,0,d/2+4.65+tg.z*away);
      const top = y0+(y1-y0)*t;
      const width = 1.92 + .14*Math.cos(k*.72);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(width,.18,run+.012),MAT.stone);
      slab.rotation.y=yaw;
      slab.position.set(c.x,top-.09,c.z);
      slab.userData.walkSlab={w:width,d:run+.012,h:.18};
      g.add(slab);
      // Continuous stone footing below the low-water line, faced with yellow rock.
      const h=top+lv+1.55;
      const foot=new THREE.Mesh(new THREE.BoxGeometry(width-.12,h,run+.005),MAT.stone);
      foot.position.set(c.x,top-.18-h/2,c.z);
      foot.rotation.y=yaw;
      g.add(foot);
      for(const side of [-1,1]) {
        const off=side*(width*.5+.11);
        R.add(k%2,c.x+tg.z*off,top-.47,c.z-tg.x*off,.42,.51/R.height(k%2),.44,yaw+r()*.38);
      }
      // 山石 flanking the stair
      for (const side of [-1, 1]) if (r() < 0.6) {
        const vi2 = 2 + Math.floor(r() * 4), s2 = 0.3 + r() * 0.3, off = 1.35 + r() * 0.5;
        const x2 = c.x - tg.z * side * off, z2 = c.z + tg.x * side * off;
        R.add(vi2, x2, gyW(p.x + x2, p.z + z2) - 0.15, z2, s2, s2 * (0.8 + r() * 0.6), s2, r() * 6.28);
      }
    }
    g.add(R.build(rockMaterial()));
  }
  label(p, 12);
};

B.liaofeng = (p, g) => {
  const { w, d } = p;
  collide(g.add(A.enclosure(w, d, { h: 3.2, gateW: 3 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3, d: 2.2, plaque: '蓼風軒' }); gh.position.z = d / 2; g.add(gh);
  const main = A.hall({ w: 10, d: 6, h: 3.3, bays: 3, roofType: 'juanpeng', plaque: '暖香塢', paint: 'su', lattice: 'bubujin' }); main.position.z = -4; g.add(collide(main));
  furnish('liaofeng', main, { w: 10, d: 6, h: 3.3, platform: 0.6 });
  warmPorch(main);
  plumCourt(g);
  addFlora(p, 'plum', 5.4, 3.82, 1, 0.2);
  addFlora(p, 'plum', -5.43, 5.5, 1, 0.2);
  label(p, 10);
};

B.aojing = (p, g) => {
  const h = A.hall({ w: 8, d: 5, h: 2.9, bays: 3, roofType: 'juanpeng', plaque: p.plaque, platform: 0.5, paint: 'plain', lattice: 'binglie' });
  // The ground falls away sharply towards the pond. Carry the front apron on stone
  // piles and turn its entry steps towards the higher western bank.
  const apron = 0.55;
  h.position.y = apron; g.add(collide(h));
  furnish('aojing', h, { w: 8, d: 5, h: 2.9, platform: 0.5 });
  function slab(x, y, z, w, d, thickness) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), MAT.stone);
    m.position.set(x, y - thickness / 2, z);
    m.userData.walkSlab = { w, d, h: thickness };
    g.add(m);
  }
  slab(-1, apron, 4.5, 13, 2.8, 0.32);
  slab(0, apron - 0.01, 0, 9.2, 6.2, 1.45);
  for (const x of [-6.8, -4, -1.2, 1.6, 4.6]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.64, 3.9, 0.64), MAT.stone);
    pier.position.set(x, apron - 2.27, 5.35); g.add(pier);
  }
  for (let i = 0; i < 4; i++) slab(-7.5 - (i + 0.5) * 0.4, apron - (i + 1) * 0.17, 4.3, 0.4, 2.4, 2);
  const bal = A.fence([[-7.5, 5.8], [5.4, 5.8], [5.4, 3.1]], { mat: BAMBOO.dry });
  bal.position.y = apron; g.add(bal);
  label(p, 8);
};

B.tubi = (p, g) => {
  // 山之高脊 … 敞厅；厅前平台
  const terr = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 7), MAT.stone); terr.position.set(0, 0.3, 6); terr.userData.walkSlab = { w: 16, d: 7, h: 0.6 }; g.add(terr);
  const h = A.hall({ w: 12, d: 7, h: 3.6, bays: 3, roofType: 'xieshan', frontOpen: true, sideWalls: false, plaque: '凸碧山莊', paint: 'xuanzi' });
  g.add(collide(h));
  for (const side of [-1, 1]) {
    const bal = A.balustrade([[side*8, 2.5], [side*8, 9.5], [side*1.6, 9.5]]);
    bal.position.y = 0.6; g.add(bal);
  }
  for (let i=0; i<3; i++) {
    const h = 0.15 * (3-i);
    const step = new THREE.Mesh(new THREE.BoxGeometry(3, h, 0.4), MAT.stone);
    step.position.set(0,h/2,9.7+i*0.4);
    step.userData.walkSlab = {w:3, d:0.4, h};
    g.add(step);
  }
  moonFeast(h);
  furnish('tubi', h, { w: 12, d: 7, h: 3.6, platform: 0.6 });
  // Keep the ridge pines clear of the open hall and its moon-viewing terrace.
  for (const [x, z] of [[-11,-3],[-8,-9],[-3,-12],[3,-10],[9,-8],[12,-2]])
    addFlora(p, 'pine', x, z, 1, 0.45);
  label(p, 10);
};

B.jiayin = (p, g) => {
  // 第七十五回：嘉蔭堂前月台上，焚著斗香，秉著風燭……賈母且在嘉蔭堂中吃茶少歇……方扶著人上山來……從下逶迤而上，
  // 不過百余步，至山之峰脊上，便是這座敞廳（凸碧山庄）。A five-bay hall at the foot of the 大主山, facing the
  // pond, with a stone 月台 before it; the hill path to 凸碧山庄 starts at its west end.
  const h = A.hall({ w: 15, d: 7.5, h: 3.7, bays: 5, roofType: 'xieshan', plaque: p.plaque, paint: 'su', lattice: 'bubujin', lanterns: 'palace', platform: 0.75, platMat: MAT.stone });
  h.position.z = -2.4; g.add(collide(h));
  furnish('jiayin', h, { w: 15, d: 7.5, h: 3.7, platform: 0.75 });
  // 月台: dressed-stone terrace one step below the hall platform, coursed blocks round its edge
  const K = masonry();
  const tw = 11, td = 4.2, ty = 0.55, tz = 3.6;
  for (const sz of [-1, 1]) K.wall(-tw / 2, tw / 2, -0.4, ty - 0.2, tz + sz * (td / 2 - 0.2), 0.4, { course: 0.32, cap: true });
  const side = masonry();
  side.wall(-td / 2 + 0.4, td / 2 - 0.4, -0.4, ty - 0.2, 0, 0.4, { course: 0.32 });
  for (const sx of [-1, 1]) { const m = side.build(); m.rotation.y = Math.PI / 2; m.position.set(sx * (tw / 2 - 0.2), 0, tz); g.add(m); }
  g.add(K.build());
  const top = A.pavement(tw - 0.6, td - 0.6, MAT.paving); top.position.set(0, ty - 0.12, tz); top.userData.walkSlab = { w: tw, d: td, h: 0.24 }; g.add(top);
  const fill = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.7, ty + 0.4, td - 0.7), MAT.stone); fill.position.set(0, (ty - 0.4) / 2 - 0.04, tz); g.add(fill);
  for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(3.2, ty - k * 0.18, 0.34), MAT.stone); st.position.set(0, (ty - k * 0.18) / 2, tz + td / 2 + 0.17 + k * 0.34); st.userData.walkSlab = {w:3.2,d:0.35,h:ty-k*0.18}; g.add(st); }
  // 斗香 incense stand on the terrace (中秋)
  const ding = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#4a4136', metalness: 0.5, roughness: 0.55 }));
  ding.position.set(0, ty + 0.25, tz + 0.4); g.add(ding);
  addFlora(p, 'pine', -12, -8, 1, 0.25);
  addFlora(p, 'pine', -13, -2, 1, 0.25);
  addFlora(p, 'osmanthus', 11, -6, 1, 0.25);
  addFlora(p, 'osmanthus', 10.7, -1.5, 1, 0.25); // 中秋：桂花
  label(p, 10);
};

// 折带朱栏板桥 —— 第十七回「忽見柳陰中又露出一個折帶朱欄板橋來，度過橋去，諸路可通，便見一所清涼瓦舍」。
// Three plank spans folded in plan, laid low over the 西溪 (deck 0.45 m above the water) on stone piers,
// with a vermilion 寻杖 railing (0.9 m) and stone treads down to each bank. Spans the stream square to
// its flow, on the 蓼汀花溆 → 蘅芜苑 path.
B.zhedai = (p, g) => {
  const st = L.water.streams[1].pts;
  // the stream segment under the bridge
  let best = 0, bd = Infinity;
  for (let i = 0; i < st.length - 1; i++) {
    const [ax, az] = st[i], [bx, bz] = st[i + 1], l2 = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / l2));
    const d = Math.hypot(p.x - ax - t * (bx - ax), p.z - az - t * (bz - az));
    if (d < bd) { bd = d; best = i; }
  }
  const [ax, az] = st[best], [bx, bz] = st[best + 1];
  const flow = Math.atan2(bz - az, bx - ax);
  const yaw = -(flow + Math.PI / 2) - (p.rot || 0);       // local +x runs across the stream
  // The north end stands 1.25 m above the south bank. Grade the three spans together
  // so the original red rails and the boards clear both banks.
  const W = 2.12, DECK = 1.94, grade = 0.085;
  const pts = [[-7.4, 0.3], [-2.6, 1.8], [2.5, -1.7], [7.4, -0.2]]; // 三折
  const grp = foldedBridge(pts,W,DECK,grade,oldWoodMat(),MAT);
  grp.rotation.y = yaw;
  g.add(grp);
  const cY = Math.cos(yaw + (p.rot || 0)), sY = Math.sin(yaw + (p.rot || 0));
  const world = (x, z) => [p.x + x * cY + z * sY, p.z - x * sY + z * cY];
  for (const end of [0, pts.length - 1]) {
    const [x, z] = pts[end], dir = end === 0 ? -1 : 1;
    function tread(tx, y, w, d, h) {
      const cap = Math.min(.16,h);
      function ashlar(dx,dz,width,depth,drop,height) {
        const block=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),MAT.stone);
        block.position.set(tx+dx,y-drop-height/2,z+dz);
        grp.add(block);
      }
      for(let j=-1;j<=1;j++)ashlar(0,j*d/3,w,d/3-.007,0,cap);
      if(h>cap)ashlar(0,0,w-.07,d-.12,cap,h-cap);

      const surface = new THREE.Group();
      surface.position.set(tx, y - h / 2, z);
      surface.userData.walkSlab = { w, d, h };
      grp.add(surface);
    }
    let top = DECK + grade * x - 0.02;
    tread(x + dir * 0.5, top, 1.0, W + 0.7, top + 1.7);
    for (let k = 0; k < 5; k++) {
      const tx = x + dir * (1.15 + k * 0.42), [wx, wz] = world(tx, z), gy = heightAt(wx, wz);
      if (Math.abs(gy - top) < 0.1 && k > 0) break;
      const next = gy > top ? Math.min(gy, top + 0.17) : Math.max(gy, top - 0.17);
      const h = Math.max(0.18, next - Math.min(gy, next) + 0.3);
      tread(tx, next, 0.46, W + 0.5 - k * 0.06, h);
      top = next;
      if (Math.abs(gy - next) < 0.04) break;
    }
  }
  label(p, 4);
};
