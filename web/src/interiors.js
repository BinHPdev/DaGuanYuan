// Furnished interiors for the main halls, following the novel (see research/interiors.md).
//
// Usage (two phases, because places are batched once and models load asynchronously):
//   1. furnish(roomId, hallGroup, { w, d, h, platform })  — synchronous, while building places.
//      Adds procedural floor / ceiling / partitions / paintings / curtains to hallGroup and
//      drops empty "slot" Object3Ds marking where AI furniture models go.
//   2. placeInteriorModels(root, scene, camera, onLoaded)  — after the place groups are positioned (e.g. after
//      batch()), finds every slot under `root`, loads its model and adds it to `scene` at the
//      slot's world transform. Returns a Promise.
// Local frame of a hall built by arch.hall(): origin = ground centre, front = +z, floor at
// y = platform, back wall at z = -d/2, side walls at x = ±w/2, column height h.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const FONT = '"Kaiti SC","STKaiti","KaiTi","Songti SC","Noto Serif SC",serif';
let seed = 4242;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------------------------------------------------------------- materials
// A low emissive floor preserves dark lacquer details alongside the room probes.
const GLOW = 0.105;
function mat({ glow, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o });
  if (o.map) { m.emissive.set('#ffffff'); m.emissiveMap = o.map; m.emissiveIntensity = glow ?? GLOW; }
  else if (o.color) { m.emissive.set(o.color); m.emissiveIntensity = glow ?? GLOW; }
  ALL_MATS.push([m, m.emissiveIntensity]);
  return m;
}
const ALL_MATS = []; // [material, base emissive]
// Night: rooms read as lamp-lit — lamps (base ≥ 1) flare, surfaces take a warmer, stronger fill.
export function setInteriorLight(night, yuanxiao = false) {
  for (const [m, base] of ALL_MATS) {
    m.emissiveIntensity = base >= 1 ? base * (night ? (yuanxiao ? 3 : 2.2) : 1) : base * (night ? 1.6 : 1);
  }
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const cache = {};
const once = (k, f) => (cache[k] ||= f());

// ---------------------------------------------------------------- procedural textures
function floorTex(kind) {
  return once('floor-' + kind, () => {
    const [c, g] = canvas(256, 256);
    if (kind === 'earth') {
      g.fillStyle = '#8a7558'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${60 + rnd() * 60},${45 + rnd() * 40},${25 + rnd() * 30},0.25)`; g.fillRect(rnd() * 256, rnd() * 256, 2, 2); }
      return tex(c, true);
    }
    const base = { jinzhuan: [38, 40, 42], grey: [104, 101, 92], bilu: [52, 104, 84] }[kind];
    const n = 4, s = 256 / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = (rnd() - 0.5) * 14;
      g.fillStyle = `rgb(${base[0] + v},${base[1] + v},${base[2] + v})`;
      g.fillRect(x * s, y * s, s, s);
      if (kind === 'jinzhuan') { // polished sheen
        const gr = g.createLinearGradient(x * s, y * s, x * s + s, y * s + s);
        gr.addColorStop(0, 'rgba(255,255,255,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0.05)');
        g.fillStyle = gr; g.fillRect(x * s, y * s, s, s);
      }
      if (kind === 'bilu') { // 碧绿凿花: carved four-petal flower in each tile
        g.save(); g.translate(x * s + s / 2, y * s + s / 2);
        g.strokeStyle = 'rgba(200,230,200,0.45)'; g.lineWidth = 2;
        for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(0, s * 0.18, s * 0.09, s * 0.17, 0, 0, 7); g.stroke(); }
        g.beginPath(); g.arc(0, 0, s * 0.05, 0, 7); g.stroke();
        g.strokeRect(-s * 0.42, -s * 0.42, s * 0.84, s * 0.84);
        g.restore();
      }
    }
    g.strokeStyle = kind === 'jinzhuan' ? 'rgba(0,0,0,0.6)' : 'rgba(40,40,36,0.55)'; g.lineWidth = .88;
    const grain=g.getImageData(0,0,256,256);
    for(let i=0;i<grain.data.length;i+=4){
      const a=i/4%256,b=Math.floor(i/1024);
      const v=4*Math.sin(a*.29+Math.cos(b*.17))*Math.sin(b*.11)+6*Math.sin(i*5.71+Math.sin(i*2.31));
      for(let j=0;j<3;j++)grain.data[i+j]+=v;
    }
    g.putImageData(grain,0,0);
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 256); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(256, i * s); g.stroke(); }
    return tex(c, true);
  });
}

function ceilingTex(kind) {
  return once('ceil-' + kind, () => {
    const [c, g] = canvas(256, 256);
    if (kind === 'paper') { // 海墁天花: white papered ceiling with a faint pattern
      g.fillStyle = '#efeadc'; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(150,140,120,0.18)'; g.lineWidth = 1;
      for (let y = 16; y < 256; y += 32) for (let x = 16; x < 256; x += 32) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); }
      return tex(c, true);
    }
    // 井口天花: square coffers, green frame, blue panel, round medallion
    g.fillStyle = '#2f5f4a'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const ox = x * 128, oy = y * 128;
      g.fillStyle = '#1f4a63'; g.fillRect(ox + 10, oy + 10, 108, 108);
      g.strokeStyle = '#c8a24a'; g.lineWidth = 2.5; g.strokeRect(ox + 10, oy + 10, 108, 108);
      g.fillStyle = '#2f6b52'; g.beginPath(); g.arc(ox + 64, oy + 64, 38, 0, 7); g.fill();
      g.strokeStyle = '#d8b25a'; g.lineWidth = 3; g.beginPath(); g.arc(ox + 64, oy + 64, 38, 0, 7); g.stroke();
      g.fillStyle = '#c8a24a';
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.ellipse(ox + 64 + Math.cos(a) * 20, oy + 64 + Math.sin(a) * 20, 8, 4, a, 0, 7); g.fill(); }
      g.fillStyle = '#b8473a'; g.beginPath(); g.arc(ox + 64, oy + 64, 8, 0, 7); g.fill();
      g.fillStyle = '#c8a24a'; for (const [cx, cy] of [[14, 14], [114, 14], [14, 114], [114, 114]]) { g.beginPath(); g.arc(ox + cx, oy + cy, 5, 0, 7); g.fill(); }
    }
    return tex(c, true);
  });
}

// Ink landscape scroll. misty=true → 米点 (Mi Fu "rain dots") misty hills for 米襄阳《烟雨图》.
function scrollTex(key, { misty = false, w = 300, h = 720 } = {}) {
  return once('scroll-' + key, () => {
    const [c, g] = canvas(w, h);
    // mounting: silk border (天头地头) and pale paper
    g.fillStyle = '#c9b48a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 22, w, 22);
    const px = 22, py = 70, pw = w - 44, ph = h - 160;
    g.fillStyle = '#ece3cd'; g.fillRect(px, py, pw, ph);
    g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip();
    const layers = misty ? 6 : 4;
    for (let L = 0; L < layers; L++) {
      const baseY = py + ph * (0.25 + L * (0.6 / layers));
      const ink = 40 + (layers - L) * 22;
      g.fillStyle = `rgba(${ink},${ink},${ink + 6},${misty ? 0.55 : 0.75})`;
      g.beginPath(); g.moveTo(px, py + ph);
      for (let x = 0; x <= pw; x += 6) {
        const y = baseY - Math.abs(Math.sin(x * 0.02 + L * 1.7)) * ph * 0.16 - Math.sin(x * 0.07 + L) * 8;
        g.lineTo(px + x, y);
      }
      g.lineTo(px + pw, py + ph); g.closePath(); g.fill();
      if (misty) { // 米点: horizontal ink dots built up on the hill crests
        for (let i = 0; i < 260; i++) {
          const x = px + rnd() * pw, y = baseY - Math.abs(Math.sin((x - px) * 0.02 + L * 1.7)) * ph * 0.16 + rnd() * 30;
          g.fillStyle = `rgba(${20 + L * 10},${20 + L * 10},${25 + L * 10},${0.25 + rnd() * 0.4})`;
          g.beginPath(); g.ellipse(x, y, 3 + rnd() * 3, 1.6 + rnd() * 1.2, 0, 0, 7); g.fill();
        }
      }
      // mist band between layers
      const gr = g.createLinearGradient(0, baseY - 10, 0, baseY + 40);
      gr.addColorStop(0, 'rgba(236,227,205,0)'); gr.addColorStop(0.5, 'rgba(236,227,205,0.85)'); gr.addColorStop(1, 'rgba(236,227,205,0)');
      g.fillStyle = gr; g.fillRect(px, baseY - 10, pw, 50);
    }
    // a few trees and a hut, ink strokes
    g.strokeStyle = 'rgba(30,30,30,0.8)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { const x = px + 20 + rnd() * (pw - 40), y = py + ph * 0.86; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y - 26); g.stroke(); g.fillStyle = 'rgba(30,30,30,0.6)'; g.beginPath(); g.arc(x, y - 28, 6, 0, 7); g.fill(); }
    g.restore();
    // seal
    g.fillStyle = '#b3301f'; g.fillRect(px + pw - 26, py + ph - 40, 16, 16);
    return tex(c);
  });
}

// Calligraphy couplet on paper (ink on cream, e.g. 颜鲁公墨迹).
function calligraphyTex(text) {
  return once('cal-' + text, () => {
    const chars = [...text];
    const [c, g] = canvas(120, 110 * chars.length + 60);
    g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#efe6cf'; g.fillRect(10, 24, 100, c.height - 48);
    g.fillStyle = '#1a1a1a'; g.font = `bold 86px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    chars.forEach((ch, i) => g.fillText(ch, 60, 30 + 110 * i + 55));
    return tex(c);
  });
}

// Stylised painting of a smiling girl (怡红院: "迎面一个女孩儿，满面含笑……原来是一幅画儿").
function ladyTex() {
  return once('lady', () => {
    const [c, g] = canvas(256, 640);
    g.fillStyle = '#6b4a2e'; g.fillRect(0, 0, 256, 640);
    g.fillStyle = '#efe4c8'; g.fillRect(14, 14, 228, 612);
    // robe
    g.fillStyle = '#c8556a'; g.beginPath(); g.moveTo(128, 210); g.bezierCurveTo(60, 260, 40, 520, 56, 600); g.lineTo(200, 600); g.bezierCurveTo(216, 520, 196, 260, 128, 210); g.fill();
    g.fillStyle = '#7fa69a'; g.beginPath(); g.moveTo(128, 230); g.bezierCurveTo(100, 330, 96, 500, 104, 600); g.lineTo(152, 600); g.bezierCurveTo(160, 500, 156, 330, 128, 230); g.fill();
    g.strokeStyle = 'rgba(60,30,30,0.6)'; g.lineWidth = 1.5; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(80 + i * 18, 320); g.quadraticCurveTo(70 + i * 20, 470, 70 + i * 24, 598); g.stroke(); }
    // sleeves
    g.fillStyle = '#d8798a'; g.beginPath(); g.ellipse(84, 330, 26, 60, 0.4, 0, 7); g.fill(); g.beginPath(); g.ellipse(172, 330, 26, 60, -0.4, 0, 7); g.fill();
    // face & hair
    g.fillStyle = '#f3dcc6'; g.beginPath(); g.ellipse(128, 168, 30, 38, 0, 0, 7); g.fill();
    g.fillStyle = '#1d1b1a'; g.beginPath(); g.ellipse(128, 128, 40, 30, 0, Math.PI, 0); g.fill(); g.beginPath(); g.arc(128, 96, 24, 0, 7); g.fill();
    g.fillStyle = '#d8b25a'; g.fillRect(150, 92, 22, 4);
    g.strokeStyle = '#1d1b1a'; g.lineWidth = 2; g.beginPath(); g.arc(116, 168, 6, 0.2, Math.PI - 0.2); g.stroke(); g.beginPath(); g.arc(140, 168, 6, 0.2, Math.PI - 0.2); g.stroke();
    g.strokeStyle = '#b3301f'; g.beginPath(); g.arc(128, 186, 7, 0.3, Math.PI - 0.3); g.stroke();
    // flowers and seal
    g.fillStyle = '#e3485f'; for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(30 + rnd() * 40, 60 + rnd() * 200, 4, 0, 7); g.fill(); }
    g.fillStyle = '#b3301f'; g.fillRect(200, 560, 18, 18);
    return tex(c);
  });
}

// Openwork partition (雕空玲珑木板 / 落地罩), alpha. motif: 'cloud' 流云百蝠 | 'pine' 岁寒三友 | 'wan' 万字 | 'grid' 碧纱橱
function openworkTex(motif, color = '#5a2a1c', gold = false) {
  return once(`ow-${motif}-${color}-${gold}`, () => {
    const [c, g] = canvas(256, 512);
    g.clearRect(0, 0, 256, 512);
    g.strokeStyle = color; g.lineCap = 'round';
    g.lineWidth = 14; g.strokeRect(7, 7, 242, 498);
    g.lineWidth = 5;
    if (motif === 'grid') { // 碧纱橱: lattice top, green gauze panels show through, solid skirt
      g.fillStyle = 'rgba(120,170,130,0.35)'; g.fillRect(14, 14, 228, 330);
      for (let y = 14; y < 344; y += 22) { g.beginPath(); g.moveTo(14, y); g.lineTo(242, y); g.stroke(); }
      for (let x = 14; x < 242; x += 22) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x, 344); g.stroke(); }
      g.fillStyle = color; g.fillRect(14, 344, 228, 154);
      g.strokeStyle = '#b8863b'; g.lineWidth = 3; g.strokeRect(34, 370, 188, 108);
    } else if (motif === 'wan') {
      for (let y = 30; y < 490; y += 40) for (let x = 30; x < 230; x += 40) {
        g.beginPath(); g.moveTo(x - 14, y - 14); g.lineTo(x, y - 14); g.lineTo(x, y + 14); g.lineTo(x + 14, y + 14);
        g.moveTo(x + 14, y - 14); g.lineTo(x + 14, y); g.lineTo(x - 14, y); g.lineTo(x - 14, y + 14); g.stroke();
      }
    } else if (motif === 'cloud') { // 流云百蝠: scrolling clouds with bats
      for (let y = 40; y < 480; y += 70) for (let x = 20; x < 250; x += 80) {
        g.beginPath(); g.arc(x + 20, y, 16, Math.PI, 0); g.arc(x + 44, y, 12, Math.PI, 0); g.quadraticCurveTo(x + 70, y + 20, x + 40, y + 22); g.quadraticCurveTo(x + 10, y + 26, x + 4, y); g.stroke();
        g.save(); g.translate(x + 50, y + 42); g.fillStyle = gold ? '#c9a04a' : color;
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-14, -10, -26, 0); g.quadraticCurveTo(-14, 2, -8, 8); g.lineTo(0, 4); g.lineTo(8, 8); g.quadraticCurveTo(14, 2, 26, 0); g.quadraticCurveTo(14, -10, 0, 0); g.fill(); g.restore();
      }
    } else { // 岁寒三友: pine, bamboo, plum branches
      g.lineWidth = 7;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(40 + i * 80, 500); g.bezierCurveTo(10 + i * 80, 360, 90 + i * 70, 220, 50 + i * 80, 20); g.stroke(); }
      g.lineWidth = 4;
      for (let i = 0; i < 40; i++) {
        const x = 20 + rnd() * 216, y = 30 + rnd() * 450;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 50, y - 20 - rnd() * 20); g.stroke();
        g.fillStyle = gold ? (i % 2 ? '#c9a04a' : '#c8556a') : color;
        g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
      }
    }
    if (gold) { g.strokeStyle = '#c9a04a'; g.lineWidth = 3; g.strokeRect(16, 16, 224, 480); }
    return tex(c);
  });
}

// 琴剑瓶炉皆贴在墙上: board wall with flush recesses shaped like antiques.
function antiqueWallTex() {
  return once('antwall', () => {
    const [c, g] = canvas(512, 256);
    g.fillStyle = '#5b2c1c'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(30,10,5,${0.15 + rnd() * 0.2})`; g.beginPath(); g.moveTo(0, rnd() * 256); g.lineTo(512, rnd() * 256); g.stroke(); }
    g.strokeStyle = '#c9a04a'; g.lineWidth = 3;
    const shape = (f) => { g.fillStyle = '#2a120a'; g.beginPath(); f(); g.fill(); g.stroke(); };
    shape(() => { g.ellipse(70, 128, 22, 96, 0, 0, 7); });                    // 琴
    shape(() => { g.rect(140, 28, 10, 190); g.rect(128, 60, 34, 8); });       // 剑
    shape(() => { g.ellipse(230, 150, 34, 44, 0, 0, 7); g.rect(218, 70, 24, 50); }); // 悬瓶
    shape(() => { g.rect(300, 120, 70, 40); g.rect(296, 160, 8, 30); g.rect(366, 160, 8, 30); g.rect(318, 104, 34, 18); }); // 炉
    shape(() => { g.rect(410, 40, 70, 120); g.rect(430, 160, 30, 40); });     // 桌屏
    // inlaid gold/jade dots: 金彩珠光
    for (let i = 0; i < 60; i++) { g.fillStyle = rnd() < 0.5 ? '#d8b25a' : '#7fb3a0'; g.beginPath(); g.arc(rnd() * 512, rnd() < 0.5 ? 8 : 248, 3, 0, 7); g.fill(); }
    return tex(c);
  });
}

// 护墙板 / 墙裙: framed wooden dado panels along the lower wall.
function wainscotTex(color) {
  return once('wain-' + color, () => {
    const [c, g] = canvas(256, 128);
    g.fillStyle = color; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 30; i++) { g.strokeStyle = `rgba(0,0,0,${0.06 + rnd() * 0.08})`; g.beginPath(); g.moveTo(0, rnd() * 128); g.lineTo(256, rnd() * 128); g.stroke(); }
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 124);
    g.strokeStyle = 'rgba(210,170,90,0.55)'; g.lineWidth = 2;
    for (const x of [14, 134]) g.strokeRect(x, 18, 108, 92);
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0, 256, 8);
    return tex(c, true);
  });
}

function carpetTex() {
  return once('carpet', () => {
    const [c, g] = canvas(512, 256);
    g.fillStyle = '#8f1d1d'; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#d8b25a'; g.lineWidth = 6; g.strokeRect(12, 12, 488, 232);
    g.fillStyle = '#1f3f5c'; g.fillRect(24, 24, 464, 18); g.fillRect(24, 214, 464, 18);
    for (let x = 30; x < 490; x += 28) { g.fillStyle = '#d8b25a'; g.beginPath(); g.arc(x, 33, 5, 0, 7); g.arc(x, 223, 5, 0, 7); g.fill(); }
    for (const cx of [128, 256, 384]) { // 团花 medallions
      g.fillStyle = '#c9a04a'; g.beginPath(); g.arc(cx, 128, 46, 0, 7); g.fill();
      g.fillStyle = '#8f1d1d'; g.beginPath(); g.arc(cx, 128, 36, 0, 7); g.fill();
      g.fillStyle = '#d8b25a'; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; g.beginPath(); g.ellipse(cx + Math.cos(a) * 20, 128 + Math.sin(a) * 20, 10, 5, a, 0, 7); g.fill(); }
    }
    return tex(c);
  });
}

function blindTex() { // 湘帘 / 虾须帘: fine bamboo slats
  return once('blind', () => {
    const [c, g] = canvas(64, 128);
    g.fillStyle = '#b39360'; g.fillRect(0, 0, 64, 128);
    for (let y = 0; y < 128; y += 3) { g.fillStyle = `rgba(80,55,30,${0.25 + rnd() * 0.2})`; g.fillRect(0, y, 64, 1); }
    return tex(c, true);
  });
}

function featherFanTex() { // 雉尾扇
  return once('fan', () => {
    const [c, g] = canvas(256, 256);
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = '#7a1d18'; g.beginPath(); g.ellipse(128, 128, 120, 110, 0, 0, 7); g.fill();
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (i / 26 - 0.5) * 2.6;
      g.strokeStyle = i % 2 ? '#c9a04a' : '#2f6b52'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(128, 220); g.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 104); g.stroke();
      g.fillStyle = '#1f3f5c'; g.beginPath(); g.arc(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 86, 6, 0, 7); g.fill();
    }
    g.fillStyle = '#d8b25a'; g.beginPath(); g.arc(128, 150, 26, 0, 7); g.fill();
    g.fillStyle = '#b3301f'; g.font = `bold 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('福', 128, 151);
    return tex(c);
  });
}

function gauzeTex(color) { // embroidered bed gauze (葱绿双绣花卉草虫 / 青纱)
  return once('gauze-' + color, () => {
    const [c, g] = canvas(128, 256);
    g.fillStyle = color; g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.2})`; g.beginPath(); g.arc(rnd() * 128, rnd() * 256, 3 + rnd() * 4, 0, 7); g.fill(); }
    for (let x = 0; x < 128; x += 9) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x, 0, 3, 256); }
    return tex(c, true);
  });
}

// ---------------------------------------------------------------- geometry helpers
function plane(w, h, m) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); }
function box(w, h, d, m) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); }
function put(parent, obj, x, y, z, ry = 0) { obj.position.set(x, y, z); obj.rotation.y = ry; parent.add(obj); return obj; }

// Slot for an AI furniture model; resolved by placeInteriorModels().
function slot(parent, model, x, y, z, ry, size) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z); o.rotation.y = ry;
  o.userData.interiorModel = { model, ...size };
  parent.add(o);
  return o;
}

// arch.hall already swings the middle two 隔扇 inward. Only the thatched hut still
// has a single paper panel to replace. Do not hide or duplicate framed leaves.
function openHut(g, { d, w, platform }, bays = 3) {
  const center = bays % 2 ? 0 : w / bays / 2;
  const panel = g.parent.children.find(o => o.isMesh &&
    o.geometry.type === 'PlaneGeometry' && Math.abs(o.position.x - center) < 0.01 &&
    Math.abs(o.position.z - (d / 2 - 0.05)) < 0.01 && o.geometry.parameters.width > w / bays - 0.5);
  if (!panel) return;
  panel.visible = false;
  const { width, height } = panel.geometry.parameters;
  for (const side of [-1, 1]) {
    const leaf = plane(width / 2, height, panel.material);
    leaf.geometry.translate(-side * width / 4, 0, 0);
    put(g, leaf, center + side * width / 2, platform + height / 2, d / 2 - 0.05, -side * 1.3);
  }
}

// Scale UVs on each surface: several halls share a cached canvas texture.
function tilePlane(w, d, material, nx, nz) {
  const m = plane(w, d, material), uv = m.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nx, uv.getY(i) * nz);
  return m;
}
const timber = () => surface('timber');
const gilt = () => once('gilt', () => mat({ color: '#be994e', roughness: 0.44, metalness: 0.28 }));

// Limewash and timber vary gradually. Indoor plaster is sheltered from
// splash and has a warm paper lining above the skirting.
function surface(kind){
  return once('surface-'+kind,()=>{
    const [c,ctx]=canvas(512,512), wood=kind==='timber';
    ctx.fillStyle=wood?'#623824':'#d8d0ba';ctx.fillRect(0,0,512,512);
    let state=1627;
    const rand=()=>((state=state*16807%2147483647)/2147483647);
    for(let i=0;i<1700;i++){
      const y=rand()*512;
      ctx.strokeStyle=rand()>.46?'rgba(53,29,16,.095)':'rgba(239,213,156,.085)';
      ctx.lineWidth=.2+rand()*.8;
      ctx.beginPath();
      const x=rand()*512;
      ctx.moveTo(wood?0:x,y);
      if(wood)ctx.bezierCurveTo(160,y+6*Math.sin(y/19),340,y+4*Math.cos(y/36),512,y);
      else ctx.lineTo(x+rand()*9,y+rand()*3);
      ctx.stroke();
    }
    const im=ctx.getImageData(0,0,512,512);
    for(let i=0;i<im.data.length;i+=4){
      const v=(rand()-.5)*(wood?8:13);
      for(let k=0;k<3;k++)im.data[i+k]+=v;
    }
    ctx.putImageData(im,0,0);
    if(!wood){
      const wash=ctx.createLinearGradient(0,0,0,512);
      for(const [a,b] of [[0,.26],[.13,.04],[.62,0],[.9,.1],[1,.34]])wash.addColorStop(a,'rgba(67,52,34,'+b+')');
      ctx.fillStyle=wash;ctx.fillRect(0,0,512,512);
    }
    return mat({map:tex(c,true),roughness:wood?.53:.95,glow:.065});
  });
}

function finishRoom(g,{w,d,platform:p},cy,paneled){
  const room=g.userData.interiorRoom;
  if(['hengwu','ouxiang','dicui','yihong'].includes(room))return;
  const bottom=p+(paneled?.94:0),span=cy-bottom;
  const lime=surface('lime'),wood=timber();
  function wall(length,x,z,ry){
    const face=put(g,new THREE.Group(),x,bottom,z,ry);
    put(face,tilePlane(length,span,lime,length/2.8,1),0,span/2,0);
    put(face,box(length,.085,.055,wood),0,.042,0);
    put(face,box(length,.105,.09,wood),0,span-.06,0);
    const bays=Math.max(1,Math.round(length/3.3));
    for(let i=0;i<=bays;i++){
      const at=length*(i/bays-.5);
      put(face,box(.073,span,.046,wood),at,span/2,0);
    }
  }
  wall(w-.31,0,-d/2+.155,0);
  for(const side of [-1,1])wall(d-.31,side*(w/2-.155),0,-side*Math.PI/2);
  if(cy-p>2.32 && room!=='zhengdian'){
    const count=Math.max(2,Math.round(w/3.3));
    for(let i=1;i<count;i++){
      const x=w*(i/count-.5);
      put(g,box(.13,.15,d-.28,wood),x,cy-.074,0);
      for(const sign of [-1,1])put(g,box(.18,.225,.24,wood),x,cy-.11,sign*(d/2-.27));
    }
  }
}

// Shell common to all rooms: floor, ceiling, inner side of the front wall.
function shell(g, dims, { floor = 'grey', ceiling = 'paper', ceilY, wainscot = '#5a2e1e' } = {}) {
  const { w, d, h, platform: p } = dims;
  const fw = w - 0.32, fd = d - 0.34;
  if (wainscot) { // dado on the back and side walls, 0.95 m high
    const panel = once('dado-' + wainscot, () => mat({ map: wainscotTex(wainscot), glow: 0.18 }));
    put(g, tilePlane(fw, 0.95, panel, fw / 1.2, 1), 0, p + 0.475, -d / 2 + 0.16);
    for (const sx of [-1, 1])
      put(g, tilePlane(fd, 0.95, panel, fd / 1.2, 1), sx * (w / 2 - 0.16), p + 0.475, 0, -sx * Math.PI / 2);
  }
  const fm = once('paving-' + floor, () => mat({ map: floorTex(floor), roughness: floor === 'jinzhuan' ? 0.35 : 0.85, glow: 0.12 }));
  const repeat = floor === 'earth' ? 3 : floor === 'grey' ? 2.38 : 1.9;
  const fl = tilePlane(fw, fd, fm, fw / repeat, fd / repeat);
  fl.rotation.x = -Math.PI / 2; put(g, fl, 0, p + 0.012, 0);
  const cy = ceilY ?? p + h - 0.78;
  if (ceiling) {
    finishRoom(g,dims,cy,!!wainscot);
    const coffers = ceiling === 'jingkou';
    const nx = Math.round(fw / 0.68), nz = Math.round(fd / 0.68);
    const cl = tilePlane(fw, fd, once('canopy-' + ceiling, () => mat({ map: ceilingTex(ceiling), glow: 0.26 })),
      coffers ? nx / 2 : fw / 2, coffers ? nz / 2 : fd / 2);
    cl.rotation.x = Math.PI / 2; put(g, cl, 0, cy, 0);
    if (coffers) {
      // 井口天花的支条压住各格接缝，在侧光下显出凹凸。
      const trim = once('coffers', () => mat({ color: '#254b40' }));
      for (let i = 0; i <= nx; i++) put(g, box(0.046, 0.065, fd, trim), fw * (i / nx - 0.5), cy - 0.03, 0);
      for (let i = 0; i <= nz; i++) put(g, box(fw, 0.052, 0.046, trim), 0, cy - 0.024, fd * (i / nz - 0.5));
    } else {
      const trim = wainscot ? timber() : once('pale', () => mat({ color: '#b3aa95' }));
      for (const side of [-1, 1]) {
        put(g, box(fw, 0.08, 0.09, trim), 0, cy - 0.04, side * (fd / 2 - 0.045));
        put(g, box(0.09, 0.08, fd - 0.18, trim), side * (fw / 2 - 0.045), cy - 0.04, 0);
      }
    }
  }
  return { fw, fd, cy, y0: p };
}

function scroll(g, key, x, y, z, ry, w, h, opts) {
  for (const sign of [-1, 1]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, w + 0.105, 10), timber());
    rod.geometry.rotateZ(Math.PI / 2);
    put(g, rod, x + Math.sin(ry) * 0.02, y + sign * h / 2, z + Math.cos(ry) * 0.02, ry);
  }
  const m = plane(w, h, mat({ map: scrollTex(key, opts), glow: 0.3 }));
  m.userData.keepSeparate = true;
  return put(g, m, x, y, z, ry);
}
function couplet(g, text, x, y, z, ry, h) {
  const t = calligraphyTex(text);
  const m = plane(h * (120 / (110 * [...text].length + 60)), h, mat({ map: t, glow: 0.3 }));
  m.userData.keepSeparate = true;
  return put(g, m, x, y, z, ry);
}
function partition(g, motif, x, z, ry, w, h, y0, color, gold) {
  const frame = once('frame-' + color, () => mat({ color }));
  const panel = put(g, new THREE.Group(), x, y0 + h / 2, z, ry);
  panel.userData.tableSize=[w,.09];
  const screen = once('screen-' + motif + color + gold, () => mat({
    map: openworkTex(motif, color, gold), transparent: motif === 'grid',
    alphaTest: 0.25, side: THREE.DoubleSide, glow: 0.2,
  }));
  put(panel, plane(w, h, screen), 0, 0, 0);
  for (const side of [-1, 1]) {
    put(panel, box(0.07, h, 0.085, frame), side * (w / 2 - 0.035), 0, 0);
    put(panel, box(w - 0.14, 0.09, 0.075, frame), 0, side * (h / 2 - 0.045), 0);
  }
  return panel;
}
function blind(g, x, y, z, w) { // rolled-up bamboo blind over a doorway
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, w, 10), once('slats', () => mat({ map: blindTex(), glow: 0.2 })));
  r.rotation.z = Math.PI / 2; put(g, r, x, y, z);
  for (const s of [-1, 1]) put(g, box(0.02, 0.22, 0.02, timber()), x + s * w * 0.35, y + 0.01, z + 0.08);
}
// 湘帘卷在檐下，青布包边，左右两道束带。门前的帘子收得更高。
function windowBlind(g, x, y, z, width, drop) {
  const binding = once('blind-binding', () => mat({ color: '#364b46' }));
  const bamboo = once('slats', () => mat({ map: blindTex(), glow: 0.2 }));
  put(g, box(width, drop, 0.022, bamboo), x, y - drop / 2, z);
  const rod = new THREE.CylinderGeometry(0.052, 0.052, width + 0.05, 12).rotateZ(Math.PI / 2);
  put(g, new THREE.Mesh(rod, bamboo), x, y - drop, z + 0.02);
  for (const side of [-1, 1]) {
    put(g, box(0.026, drop, 0.032, binding), x + side * (width / 2 - 0.013), y - drop / 2, z);
    const tx = x + side * width * 0.31;
    put(g, box(0.02, drop, 0.014, binding), tx, y - drop / 2, z + 0.014);
    const loop = new THREE.CylinderGeometry(0.056, 0.056, 0.026, 12).rotateZ(Math.PI / 2);
    put(g, new THREE.Mesh(loop, binding), tx, y - drop, z + 0.02);
  }
}

// Pleats deepen below the rail. A tied panel narrows at waist height.
function drape(width, height, material, tie = 0) {
  const geo = new THREE.PlaneGeometry(width, height, 32, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / width + 0.5, v = 0.5 - pos.getY(i) / height;
    const pull = tie * Math.sin(v * Math.PI) ** 2;
    pos.setX(i, pos.getX(i) * (1 - Math.abs(pull) * 0.64) + pull * width * 0.32);
    pos.setZ(i, Math.sin(u * 10 * Math.PI) * (0.012 + v * 0.022));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.userData.keepSeparate = true;
  return mesh;
}

function gauzeBed(g, x, z, ry, y0, color, len = 2.1, dep = 1.4) {
  // Plain bed with hanging gauze curtains (蘅芜苑 青纱帐幔).
  const grp = new THREE.Group();
  const wood = mat({ color: '#5a3a24', roughness: 0.6 });
  put(grp, box(len, 0.45, dep, wood), 0, 0.225, 0);
  put(grp, box(len - 0.1, 0.12, dep - 0.1, mat({ color: '#d9d4c4' })), 0, 0.51, 0);
  put(grp, box(0.5, 0.14, 0.35, mat({ color: '#c9c3b0' })), -len / 2 + 0.4, 0.62, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(grp, box(0.07, 2.2, 0.07, wood), sx * len / 2, 1.1, sz * dep / 2);
  put(grp, box(len + 0.1, 0.06, dep + 0.1, wood), 0, 2.2, 0);
  const gz = mat({ map: gauzeTex(color), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, glow: 0.3 });
  put(grp, drape(len, 1.7, gz), 0, 1.32, -dep / 2);
  for (const sign of [-1, 1]) put(grp, drape(len * 0.41, 1.7, gz, sign), sign * len * 0.295, 1.32, dep / 2);
  put(grp, drape(len, 0.21, gz), 0, 2.065, dep / 2 + 0.05);
  for (const sx of [-1, 1]) { const c = drape(dep, 1.7, gz); put(grp, c, sx * len / 2, 1.32, 0, Math.PI / 2); }
  put(g, grp, x, y0, z, ry);
}

// ---------------------------------------------------------------- rooms
// Model target sizes (metres): h = height; len = cap on the longest horizontal side.
const SZ = {
  f_shujia: { h: 2.0, len: 1.1 }, f_shuan: { h: 0.95, len: 1.6 }, f_quanyi: { h: 1.0 }, f_qinzhuo: { h: 0.8, len: 1.5 },
  f_dashian: { h: 1.15, len: 2.6 }, f_huanang: { h: 0.95 }, f_fopan: { h: 1.15 }, f_qing: { h: 1.35 },
  f_babuchuang: { h: 2.4, len: 2.3 }, f_duobaoge: { h: 2.1, len: 1.7 }, f_jingzi: { h: 2.2, len: 1.2 }, f_baozuo: { h: 3.3, len: 4.4 },
  f_suan: { h: 1.15, len: 1.3 }, f_muta: { h: 0.9, len: 2.0 }, ding: { h: 0.6 },
};
const S = (name, extra) => ({ ...SZ[name], ...extra });

// 场景内的案面为局部零点，杯底、册页、灯座都贴案摆放。
const ware = () => once('moon-ware', () => mat({ color: '#b8d4ca', roughness: 0.25 }));
const ink = () => once('ink', () => mat({ color: '#2f3639', roughness: 0.5 }));
const paper = () => once('paper-stock', () => mat({ color: '#d8c49e' }));
const straw = () => once('weave', () => mat({ color: '#b59a66' }));

function vessel(g, x, z, profile, material) {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16), material);
  return put(g, mesh, x, 0, z);
}

function table(g, x, y, z, w = 1.35, d = 0.66, height = 0.77, wood = timber()) {
  const t = put(g, new THREE.Group(), x, y + height, z);
  t.userData.tableSize=[w,d];
  for(const side of [-1,1]){
    put(t,box(.046,.044,d-.18,wood),side*(w/2-.09),-height*.72,0);
    put(t,box(w-.18,.04,.04,wood),0,-height*.68,side*(d/2-.09));
    put(t,box(w-.035,.017,.02,wood),0,-.065,side*(d/2-.018));
  }
  put(t, box(w, 0.055, d, wood), 0, -0.0275, 0);
  for (const side of [-1, 1]) {
    put(t, box(w - 0.13, 0.082, 0.037, wood), 0, -0.095, side * (d / 2 - 0.09));
    for (const end of [-1, 1]) put(t, box(0.062, height - 0.055, 0.062, wood),
      end * (w / 2 - 0.09), -(height + 0.055) / 2, side * (d / 2 - 0.09));
  }
  return t;
}

function teaSet(t) {
  const tea=once('tea-amber',()=>mat({color:'#a86c25',roughness:.19,glow:.06}));
  for(const side of [-1,1]){
    const x=side*.23;
    put(t,new THREE.Mesh(new THREE.CylinderGeometry(.044,.038,.015,20),tea),x,.052,.08);
    const rim=put(t,new THREE.Mesh(new THREE.TorusGeometry(.054,.0017,5,20),gilt()),x,.073,.08);
    rim.rotation.x=Math.PI/2;
  }
  vessel(t, 0, -0.055, [[0.055,0],[0.087,0.036],[0.093,0.095],[0.071,0.13],[0.08,0.14],[0.027,0.154],[0.02,0.18],[0,0.18]], ware());
  put(t, new THREE.Mesh(new THREE.TorusGeometry(0.056,0.009,5,14),ware()), -0.092,0.083,-0.055);
  const spout = put(t,new THREE.Mesh(new THREE.CylinderGeometry(0.013,0.024,0.106,10),ware()),0.11,0.101,-0.055);
  spout.rotation.z = -0.95;
  for (const side of [-1,1]) {
    vessel(t,side*0.23,0.08,[[0.045,0],[0.084,0.014],[0.084,0.019],[0.035,0.014],[0,0.014]],ware());
    vessel(t,side*0.23,0.08,[[0.028,0.014],[0.032,0.032],[0.055,0.072],[0.052,0.073],[0.038,0.042],[0,0.035]],ware());
  }
}

function albums(t, x, z, n = 3) {
  for (let i = 0; i < n; i++) {
    const book = put(t,new THREE.Group(),x,0.036*i,z,0.07*Math.sin(4*i+1));
    put(book,box(0.235,0.028,0.3,paper()),0,0.018,0);
    for (const y of [0.002,0.034]) put(book,box(0.241,0.004,0.307,ink()),0,y,0);
    put(book,box(0.035,0.002,0.14,paper()),0.074,0.037,-0.054);
  }
}

function study(t) {
  albums(t,-0.57,-0.06);
  const painting = plane(0.54,0.91,once('study-leaf',()=>mat({map:scrollTex('study',{misty:true})})));
  painting.geometry.rotateZ(Math.PI/2).rotateX(-Math.PI/2);
  put(t,painting,0,0.003,0);
  vessel(t,0.59,-0.17,[[0.072,0],[0.068,0.17],[0.056,0.17],[0.056,0.04],[0,0.04]],timber());
  for(let i=0;i<7;i++){
    const brush=put(t,new THREE.Mesh(new THREE.CylinderGeometry(0.006,0.008,0.3+0.016*i,6),straw()),0.59+(i-3)*0.013,0.216,-0.17+0.018*Math.cos(i));
    brush.rotation.z=(3-i)*0.073;
  }
  put(t,box(0.14,0.032,0.185,ink()),0.59,0.016,0.12);
}

function rest(g,x,y,z) {
  teaSet(table(g,x,y,z,0.94,0.62,0.69));
  for (const side of [-1,1]) slot(g,'f_quanyi',x+side*0.96,y,z,-side*1.17,S('f_quanyi'));
}

// 同款拔步床外按人物分别加葱绿双绣纱与大红销金帐，朝西收束。
function canopy(g,x,y,z,color) {
  const frame = put(g,new THREE.Group(),x,y,z,-Math.PI/2);
  const fabric = mat({map:gauzeTex(color),side:THREE.DoubleSide,transparent:true,opacity:0.86,depthWrite:false});
  put(frame,box(2.38,0.055,0.067,timber()),0,2.30,0.862);
  put(frame,drape(2.36,0.27,fabric),0,2.175,0.9);
  for(const side of [-1,1]) {
    put(frame,drape(0.51,2.15,fabric,side),side*0.917,1.19,0.86);
    put(frame,box(0.215,0.043,0.092,gilt()),side*1.08,1.18,0.86);
  }
}

const ROOMS = {
  // 第五十回，惜春暖香坞的猩红毡帘与未完画稿。
  liaofeng(g, dims) {
    const {y0,cy}=shell(g,dims);
    const felt=once('felt',()=>mat({color:'#8a2525',side:THREE.DoubleSide,roughness:1}));
    for(const side of [-1,1]) put(g,drape(0.58,cy-y0-0.1,felt,side),side*1.03,(cy+y0)/2,2.78);
    scroll(g,'painting-room',-2.4,y0+1.73,-dims.d/2+.19,0,.83,1.41,{misty:true});
    study(table(g,-2.48,y0,-0.7,1.8,0.84));
    slot(g,'f_quanyi',-2.48,y0,-1.65,0,S('f_quanyi'));
    slot(g,'f_shujia',-4,y0,-2.48,0,S('f_shujia'));
    gauzeBed(g,3.2,-1.82,0,y0,'#b79978');
    partition(g,'pine',1.56,-1.62,Math.PI/2,2.22,2.18,y0,'#673127',true);
  },
  // 紫菱洲楼下轩窗、屏帐。
  zhuijin(g,dims) {
    const {y0}=shell(g,dims);
    gauzeBed(g,-3.2,-2.2,0,y0,'#b2a591');
    partition(g,'wan',-1.66,-1.9,Math.PI/2,2.62,2.2,y0,'#64322a',true);
    rest(g,2.76,y0,-1.45);
    slot(g,'f_qinzhuo',-3.08,y0,2.56,Math.PI,S('f_qinzhuo'));
  },
  // 第四十九回，地炕上设矮几，留出东侧开门的一间。
  luxue(g,dims) {
    const {y0}=shell(g,dims,{floor:'earth',ceiling:null,wainscot:null});
    openHut(g,dims,4);
    const kang=put(g,new THREE.Group(),-3.46,y0,-1.47);
    put(kang,box(4.6,0.39,1.88,straw()),0,0.195,0);
    put(kang,box(4.57,0.045,1.85,timber()),0,0.4125,0);
    teaSet(table(kang,0,0.435,0,1.12,0.63,0.28));
    for(const side of [-1,1]) put(kang,box(0.87,0.094,0.61,straw()),side*1.22,0.482,0);
    albums(table(g,4.56,y0,-1.69),0,0);
  },
  // 第三十八、四十回，竹案与隔水听琴。
  ouxiang(g,dims) {
    const {y0}=shell(g,dims,{wainscot:null});
    teaSet(table(g,-3.4,y0,1.88,1.32,0.69,0.77,straw()));
    albums(table(g,3.4,y0,1.88,1.32,0.69,0.77,straw()),0,0);
    slot(g,'f_qinzhuo',-1.94,y0,-1.34,0,S('f_qinzhuo'));
    slot(g,'f_quanyi',-1.94,y0,-2.26,0,S('f_quanyi'));
  },
  dicui(g,dims) {
    const {y0}=shell(g,dims,{wainscot:null});
    for(const side of [-1,1]) table(g,side*1.78,y0,-0.38,0.41,2.41,0.45);
  },
  // 第四十一回，佛龛、长明灯与蒲团。龛心用素莲形供器。
  longcui(g,dims) {
    const {y0}=shell(g,dims,{wainscot:null});
    const altar=table(g,0,y0,-2.51,3,0.82,0.94);
    put(altar,box(2.85,1.73,0.12,timber()),0,0.865,-0.32);
    put(altar,box(3.16,0.086,0.76,timber()),0,1.76,-0.06);
    const lamp=once('votive',()=>mat({color:'#ffbf67',glow:1.5}));
    for(const s of [-1,1]){
      put(altar,box(0.095,1.73,0.095,timber()),s*1.33,0.865,0.2);
      vessel(altar,s*0.96,0.075,[[0.13,0],[0.036,0.06],[0.036,0.39],[0.12,0.46],[0,0.46]],gilt());
      put(altar,new THREE.Mesh(new THREE.SphereGeometry(0.037,8,5),lamp),s*0.96,0.523,0.075).scale.y=1.8;
      put(g,new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.37,0.105,24),straw()),s*1.18,y0+0.06,-0.52);
    }
    for(let j=0;j<12;j++) {
      const a=j*Math.PI/6;
      const petal=put(altar,new THREE.Mesh(new THREE.SphereGeometry(1,8,6),gilt()),Math.sin(a)*0.29,0.23,Math.cos(a)*0.29,a);
      petal.scale.set(0.093,0.24,0.076); petal.rotateX(0.7);
    }
    vessel(altar,0,0,[[0.19,0],[0.27,0.17],[0.19,0.31],[0,0.33]],gilt());
    slot(g,'ding',0,y0,-1.45,0,S('ding'));
  },
  chashi(g,dims) {
    const {y0}=shell(g,dims,{wainscot:null});
    scroll(g,'tea-room',-1.42,y0+1.51,-dims.d/2+.19,0,.54,1.04,{misty:true});
    teaSet(table(g,-1.5,y0,-0.48));
    slot(g,'f_quanyi',-1.51,y0,0.46,Math.PI,S('f_quanyi'));
    slot(g,'f_muta',1.62,y0,-0.53,0,S('f_muta',{len:1.48}));
  },
  aojing(g,dims) {
    const {y0}=shell(g,dims,{wainscot:null});
    scroll(g,'aojing',-2.05,y0+1.33,-dims.d/2+.19,0,.78,1.26,{misty:true});
    rest(g,-2.1,y0,-0.82);
    albums(table(g,2.38,y0,-1.53),0,0,2);
  },
  jiayin(g,dims) {
    const {y0}=shell(g,dims,{floor:'jinzhuan'});
    for(const s of [-1,1]) rest(g,s*3.68,y0,-0.89);
    scroll(g,'jiayin',0,y0+1.67,-3.55,0,1.1,2.05,{misty:true});
  },
  tubi(g,dims) {
    for(const side of [-1,1]) teaSet(table(g,side*4.2,dims.platform,-1.75,1.52));
  },
  tuiwu(g,dims) {
    const {y0}=shell(g,dims,{wainscot:null});
    slot(g,'f_muta',-1.42,y0,-0.99,0,S('f_muta'));
    albums(table(g,1.37,y0,-1.24),0,0,2);
  },
  liangfang(g,dims) {
    const {y0}=shell(g,dims,{floor:'earth',ceiling:null,wainscot:null}); openHut(g,dims);
    for(let i=0;i<4;i++) vessel(put(g,new THREE.Group(),i*1.17-1.755,y0,-1.66),0,0,
      [[0.3,0],[0.43,0.47],[0.37,0.65],[0.32,0.69],[0.35,0.72],[0,0.72]],straw());
  },
  nongju(g,dims) {
    const {y0}=shell(g,dims,{floor:'earth',ceiling:null,wainscot:null}); openHut(g,dims);
    slot(g,'f_muta',-1.65,y0,-1.59,0,S('f_muta'));
    teaSet(table(g,1.8,y0,-1.58,1.2,0.66,0.66,straw()));
  },

  // 潇湘馆: 一明两暗；窗下案上设着笔砚；书架上磊着满满的书；湘帘
  xiaoxiang(g, dims) {
    const { w, d } = dims, bw = w / 3;
    const { y0, cy } = shell(g, dims, { floor: 'grey', ceiling: 'paper', wainscot: '#3d4a36' });
    blind(g, 0, cy - 0.1, d / 2 - 0.2, bw * 0.8);
    for (const sign of [-1, 1])
      windowBlind(g, sign * bw, cy + 0.09, d / 2 + 0.105, bw - 0.45, sign > 0 ? 0.42 : 0.56);
    // 碧纱橱 between the bright centre bay and the two dark side bays
    for (const sx of [-1, 1]) {
      // 一明两暗，中留过道；原来两片隔断在 z=0 相接，把暗间封死。
      const span = d / 2 - 0.87;
      for (const end of [-1, 1]) partition(g, 'grid', sx * bw / 2, end * (0.65 + span / 2),
        Math.PI / 2, span, cy - y0, y0, '#2f5a58');
      put(g, box(0.09, 0.17, 1.3, timber()), sx * bw / 2, cy - 0.085, 0);
    }
    // centre bay: qin table and an ink landscape on the back wall
    slot(g, 'f_qinzhuo', 0, y0, -d / 2 + 0.75, 0, S('f_qinzhuo'));
    scroll(g, 'xiaoxiang', 0, y0 + 1.62, -d / 2 + 0.18, 0, 0.74, 1.45);
    // east dark bay: study — desk under the front window, bookcases along the back
    slot(g, 'f_shuan', bw, y0, d / 2 - 0.72, Math.PI / 2, S('f_shuan', { h: 1.15 }));
    slot(g, 'f_quanyi', bw, y0, d / 2 - 1.55, 0, S('f_quanyi'));
    slot(g, 'f_shujia', bw - 0.6, y0, -d / 2 + 0.45, 0, S('f_shujia'));
    slot(g, 'f_shujia', bw + 0.6, y0, -d / 2 + 0.45, 0, S('f_shujia'));
    // 第四十回，窗下坐读、茶盘奉茶。
    teaSet(table(g,-4.15,y0,1.98,0.89,0.57,0.65));
    // west dark bay: her chair by the window and a bed
    slot(g, 'f_quanyi', -bw + 0.3, y0, d / 2 - 1.0, Math.PI * 0.85, S('f_quanyi'));
    gauzeBed(g, -bw, -d / 2 + 1.0, 0, y0, '#7fa08a', 1.9, 1.2);
  },

  // 秋爽斋·晓翠堂: 三间不隔断；花梨大理石大案；汝窑花囊；米襄阳烟雨图 + 颜鲁公联；佛手；比目磬；拔步床
  qiushuang(g, dims) {
    const { w, d } = dims;
    const { y0, cy } = shell(g, dims, { floor: 'jinzhuan', ceiling: 'paper' });
    blind(g, 0, cy - 0.1, d / 2 - 0.2, w / 3 * 0.8);
    slot(g, 'f_dashian', -0.6, y0, -0.4, 0, S('f_dashian'));
    // 大案模型前部平面高约 0.82 m，避开后排笔筒与帖册。
    slot(g, 'ding', -0.6, y0 + 0.82, -0.21, 0, S('ding', { h: 0.38 }));
    slot(g, 'f_quanyi', -0.6, y0, -1.45, 0, S('f_quanyi'));
    slot(g, 'f_huanang', 1.5, y0, -0.9, 0, S('f_huanang'));
    // 西墙上当中挂一大幅米襄阳《烟雨图》，左右挂一副对联
    const xw = -w / 2 + 0.17;
    scroll(g, 'yanyu', xw, y0 + 1.71, 0, Math.PI / 2, 1.2, 2.3, { misty: true, w: 360, h: 720 });
    // facing the west wall the viewer's right is -z: 上联 hangs there
    couplet(g, '煙霞閒骨格', xw, y0 + 1.71, -1.1, Math.PI / 2, 2.1);
    couplet(g, '泉石野生涯', xw, y0 + 1.71, 1.1, Math.PI / 2, 2.1);
    // 左边紫檀架大观窑大盘佛手；右边洋漆架白玉比目磬
    slot(g, 'f_fopan', -w / 2 + 1.05, y0, -d / 2 + 0.92, 0, S('f_fopan'));
    slot(g, 'f_qing', -w / 2 + 2.3, y0, -d / 2 + 0.6, 0, S('f_qing'));
    // 东边便设着卧榻，拔步床上悬着葱绿双绣花卉草虫的纱帐
    canopy(g,w/2-1.5,y0,-d/2+1.35,'#83a57c');
    slot(g, 'f_babuchuang', w / 2 - 1.5, y0, -d / 2 + 1.35, -Math.PI / 2, S('f_babuchuang'));
  },

  // 蘅芜苑: 雪洞一般，一色玩器全无；土定瓶菊花、两部书、茶奁茶杯；青纱帐幔
  hengwu(g, dims) {
    const { w, d } = dims;
    const { y0, cy } = shell(g, dims, { floor: 'grey', ceiling: 'paper', wainscot: null });
    // whiten the inner walls: an almost white plaster skin
    const snow = mat({ color: '#d4d1c6', glow: 0.02, roughness: 0.95 });
    put(g, plane(w - 0.34, cy - y0, snow), 0, y0 + (cy - y0) / 2, -d / 2 + 0.16);
    for (const sx of [-1, 1]) put(g, plane(d - 0.34, cy - y0, snow), sx * (w / 2 - 0.16), y0 + (cy - y0) / 2, 0, -sx * Math.PI / 2);
    slot(g, 'f_suan', 0, y0, -d / 2 + 0.75, 0, S('f_suan'));
    const porcelain = mat({ color: '#c9d0c3', roughness: 0.34 });
    const stool = new THREE.LatheGeometry([[0, 0], [0.185, 0], [0.185, 0.045], [0.165, 0.06],
      [0.215, 0.18], [0.215, 0.27], [0.165, 0.39], [0.185, 0.405], [0.185, 0.45], [0, 0.45]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 20);
    for (const sx of [-1, 1]) put(g, new THREE.Mesh(stool, porcelain), sx, y0, -d / 2 + 1.4);
    gauzeBed(g, w / 2 - 1.6, -d / 2 + 1.0, 0, y0, '#9fbcc0', 2.0, 1.4);
  },

  // 怡红院: 雕空玲珑木板隔断、多宝格、琴剑瓶炉贴墙、玻璃大镜、美人画、精致床帐、碧绿凿花砖
  yihong(g, dims) {
    const { w, d } = dims, bw = w / 5;
    const { y0, cy } = shell(g, dims, { floor: 'bilu', ceiling: 'jingkou' });
    const H = cy - y0;
    // carved openwork partitions dividing the bays (四面皆是雕空玲珑木板)
    const motifs = ['cloud', 'pine', 'wan', 'cloud'];
    [-1.5, -0.5, 0.5, 1.5].forEach((k, i) => {
      if (Math.abs(k) === 0.5) { // 落地罩 with a moon opening near the centre: two narrow panels
        partition(g, motifs[i], k * bw, -d / 2 + 1.0, Math.PI / 2, 1.6, H, y0, '#5a2a1c', true);
        partition(g, motifs[i], k * bw, d / 2 - 1.0, Math.PI / 2, 1.6, H, y0, '#5a2a1c', true);
      } else {
        partition(g, motifs[i], k * bw, -d / 4, Math.PI / 2, d / 2 - 0.2, H, y0, '#5a2a1c', true);
      }
    });
    // 多宝格 as partitions on the inner bays
    slot(g, 'f_duobaoge', 1.5 * bw, y0, d / 4 + 0.52, -Math.PI / 2, S('f_duobaoge'));
    slot(g, 'f_duobaoge', -1.5 * bw, y0, d / 4 + 0.52, Math.PI / 2, S('f_duobaoge'));
    // 满墙满壁，皆系随依古董玩器之形抠成的槽子 — the back wall of the centre three bays
    const aw = plane(bw * 3 - 0.3, H * 0.6, mat({ map: antiqueWallTex(), glow: 0.3 }));
    aw.userData.keepSeparate = true; put(g, aw, 0, y0 + H * 0.55, -d / 2 + 0.17);
    // 迎面一个女孩儿……原来是一幅画儿 — painted girl facing the door
    const lady = plane(0.9, 2.2, mat({ map: ladyTex(), glow: 0.3 })); lady.userData.keepSeparate = true;
    put(g, lady, 0, y0 + 1.25, -d / 2 + 0.19);
    // 迎面仕女画嵌在紫檀板壁间，边框带两道细金线。
    const panel = put(g, new THREE.Group(), 0, y0 + 1.25, -d / 2 + 0.2);
    for (const s of [-1, 1]) {
      put(panel, box(0.075, 2.34, 0.05, timber()), s * 0.483, 0, 0);
      put(panel, box(0.9, 0.07, 0.05, timber()), 0, s * 1.135, 0);
      put(panel, box(0.009, 2.2, 0.01, gilt()), s * 0.456, 0, 0.027);
      put(panel, box(0.92, 0.009, 0.01, gilt()), 0, s * 1.1, 0.027);
    }
    // 玻璃大镜 in a zitan board wall (west inner bay)
    slot(g, 'f_jingzi', -bw, y0, -d / 2 + 0.64, Math.PI / 2, S('f_jingzi', { len: 1.65 }));
    // 最精致的床帐 (east inner bay) and the incense 鼎 with its cover
    canopy(g,2*bw-0.2,y0,-d/2+1.4,'#9a3833');
    slot(g, 'f_babuchuang', 2 * bw - 0.2, y0, -d / 2 + 1.4, -Math.PI / 2, S('f_babuchuang'));
    slot(g, 'ding', bw * 0.6, y0, 0.6, 0, S('ding', { h: 0.55 }));
    // 内间另设一案贮书，旁配宝玉的红帐。
    albums(table(g,-6.8,y0,-2.86,1.72),0.41,0,5);
    slot(g,'f_quanyi',-6.8,y0,-1.92,Math.PI,S('f_quanyi'));
    // 葱绿撒花软帘 on the small inner door
    // 挂在西侧隔断和多宝格之间，挽起帘脚让出中央通道。
    const curtain = mat({ map: gauzeTex('#648659'), transparent: true, opacity: 0.78,
      side: THREE.DoubleSide, depthWrite: false, glow: 0.24 });
    const jamb = -bw * 1.5;
    put(g, box(0.11, 0.12, 1.84, timber()), jamb, y0 + 2.16, 0.785);
    for (const sign of [-1, 1]) put(g, drape(0.35, 2.08, curtain, -sign),
      jamb, y0 + 1.06, 0.785 + sign * 0.70, Math.PI / 2);
    // 锦笼纱罩: a pair of silk-shaded table lamps (emissive)
    for (const sx of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.45, 8), mat({ color: '#f2d8a0', glow: 1.2 }));
      put(g, lamp, sx * bw * 0.64, y0 + 1.175, -d / 2 + 0.6);
      const stand = put(g, new THREE.Group(), sx * bw * 0.64, y0, -d / 2 + 0.6);
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const rib = put(stand, box(0.014, 0.452, 0.012, timber()),
          Math.sin(angle) * 0.204, 1.175, Math.cos(angle) * 0.204, angle);
        rib.rotateX(-Math.atan2(0.04, 0.45));
      }
      for (const dx of [-0.18, 0.18]) for (const dz of [-0.16, 0.16])
        put(stand, box(0.045, 0.89, 0.045, timber()), dx, 0.445, dz);
      put(stand, box(0.5, 0.06, 0.46, timber()), 0, 0.92, 0);
      put(stand, box(0.4, 0.04, 0.36, timber()), 0, 0.22, 0);
      for (const [y, r] of [[0.96, 0.225], [1.39, 0.188]])
        put(stand, new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.025, 8), gilt()), 0, y, 0);
    }
  },

  // 稻香村: 纸窗木榻，富贵气象一洗皆尽
  daoxiang(g, dims) {
    const { w, d } = dims;
    const { y0 } = shell(g, dims, { floor: 'earth', ceiling: null, wainscot: null });
    openHut(g, dims);
    // 草席以经纬交织，周边压暗色包边。
    const [reed, ctx] = canvas(768, 512);
    ctx.fillStyle = '#ab8e5c'; ctx.fillRect(0, 0, 768, 512);
    for (let j = 0; j < 64; j++) for (let i = 0; i < 96; i++) {
      ctx.fillStyle = (i + j) % 2 ? '#bfa671' : '#c6ae7d';
      ctx.fillRect(i * 8, j * 8, (i + j) % 2 ? 7 : 8, (i + j) % 2 ? 8 : 7);
    }
    ctx.strokeStyle = '#765939'; ctx.lineWidth = 12; ctx.strokeRect(6, 6, 756, 500);
    const mat2 = mat({ map: tex(reed), roughness: 1 });
    const mt2 = plane(2.4, 1.6, mat2); mt2.rotation.x = -Math.PI / 2; put(g, mt2, 0, y0 + 0.02, 0);
    slot(g, 'f_muta', -w / 2 + 1.6, y0, -d / 2 + 0.8, 0, S('f_muta'));
    const wood = mat({ color: '#8a6a44', roughness: 0.9 });
    // 素木方桌 + 条凳
    const t = new THREE.Group();
    put(t, box(1.0, 0.06, 1.0, wood), 0, 0.78, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(t, box(0.07, 0.78, 0.07, wood), sx * 0.44, 0.39, sz * 0.44);
    for (const sz of [-1, 1]) { put(t, box(1.1, 0.05, 0.25, wood), 0, 0.45, sz * 0.8); for (const sx of [-1, 1]) put(t, box(0.05, 0.45, 0.2, wood), sx * 0.45, 0.225, sz * 0.8); }
    const tray = put(t,new THREE.Group(),0,0.81,0);
    teaSet(tray);
    put(g, t, 1.37, y0, -0.3);
    // 蓑衣斗笠, 锄头 on the back wall
    const straw = mat({ color: '#9c8452', roughness: 1 });
    const cape = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 10, 1, true), straw); cape.scale.z = 0.45; put(g, cape, w / 2 - 1.2, y0 + 1.35, -d / 2 + 0.4);
    put(g, box(0.07, 0.07, 0.35, wood), w / 2 - 1.2, y0 + 1.9, -d / 2 + 0.32);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.18, 14), straw); hat.scale.z = 0.76; put(g, hat, w / 2 - 1.2, y0 + 2.0, -d / 2 + 0.4);
    const hoe = new THREE.Group(); put(hoe, box(0.04, 1.5, 0.04, wood), 0, 0.75, 0); put(hoe, box(0.22, 0.14, 0.03, mat({ color: '#555' })), 0.06, 1.45, 0.03);
    hoe.rotation.z = 0.12; put(g, hoe, w / 2 - 2.0, y0 + 0.012, -d / 2 + 0.25, 0);
  },

  // 顾恩思义殿: 帘卷虾须，毯铺鱼獭，鼎飘麝脑之香，屏列雉尾之扇
  zhengdian(g, dims) {
    const { w, d } = dims;
    const { y0, cy } = shell(g, dims, { floor: 'jinzhuan', ceiling: 'jingkou' });
    // two rows of interior 金柱
    const colM = mat({ color: '#8e2b20', roughness: 0.5, glow: 0.15 });
    const stone = mat({ color: '#c6beaa' });
    for (const z of [-d / 6, d / 6]) {
      put(g, box(w - 0.32, 0.26, 0.38, timber()), 0, cy - 0.18, z);
      put(g, box(w - 0.32, 0.035, 0.4, gilt()), 0, cy - 0.295, z);
    }
    for (const z of [-d / 6, d / 6]) for (let i = 1; i < 7; i++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, cy - y0, 14), colM);
      put(g, c, -w / 2 + i * (w / 7), y0 + (cy - y0) / 2, z);
      put(g, new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.25, 14), stone), -w / 2 + i * (w / 7), y0 + 0.125, z);
    }
    // throne with screen on a low dais
    put(g, box(6, 0.3, 3.2, mat({ color: '#6b2a1c', roughness: 0.5 })), 0, y0 + 0.15, -d / 2 + 2.2);
    put(g, box(6.04, 0.04, 3.24, gilt()), 0, y0 + 0.255, -d / 2 + 2.2);
    put(g, box(2.46, 0.15, 0.34, timber()), 0, y0 + 0.075, -d / 2 + 3.97);
    slot(g, 'f_baozuo', 0, y0 + 0.3, -d / 2 + 2.0, 0, S('f_baozuo'));
    // 屏列雉尾之扇: a pair of ceremonial pheasant-feather fans
    for (const sx of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.4, 8), mat({ color: '#b3301f' }));
      put(g, pole, sx * 2.9, y0 + 1.7, -d / 2 + 2.2);
      const fan = plane(1.6, 1.6, mat({ map: featherFanTex(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, glow: 0.3 }));
      fan.userData.keepSeparate = true; put(g, fan, sx * 2.9, y0 + 3.4, -d / 2 + 2.2);
    }
    // 毯铺鱼獭: red carpet from the door to the dais
    const ct = carpetTex();
    // 纹样长边沿中轴，毯缘避开柱础，前端止于门槛内侧。
    const start = -d / 2 + 4.14, end = d / 2 - 0.25;
    const rug = plane(end - start, 2.56, mat({ map: ct, roughness: 1, glow: 0.18 }));
    rug.geometry.rotateZ(Math.PI / 2); rug.rotation.x = -Math.PI / 2;
    put(g, rug, 0, y0 + 0.024, (start + end) / 2);
    // 鼎飘麝脑之香
    slot(g, 'ding', 0, y0 + 0.024, -d / 2 + 5.1, 0, S('ding', { h: 1.2 }));
    // floor-standing palace lanterns
    for (const sx of [-1, 1]) {
      const lg = new THREE.Group();
      put(lg, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.8, 8), mat({ color: '#6b2a1c' })), 0, 0.9, 0);
      put(lg, new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 6), mat({ color: '#f2d090', glow: 1.3 })), 0, 2.1, 0);
      put(lg, new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 6), mat({ color: '#c9a04a' })), 0, 2.44, 0);
      put(lg, new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 6), mat({ color: '#c9a04a' })), 0, 1.78, 0);
      put(lg, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.32, 0.16, 12), timber()), 0, 0.08, 0);
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * i / 3;
        put(lg, box(0.03, 0.6, 0.03, timber()), Math.sin(a) * 0.32, 2.1, Math.cos(a) * 0.32, a);
      }
      put(g, lg, sx * 4.4, y0, -d / 2 + 3.4);
    }
    // 帘卷虾须: rolled fine bamboo blinds over every front bay
    for (let i = 0; i < 7; i++) blind(g, -w / 2 + (i + 0.5) * (w / 7), cy - 0.12, d / 2 - 0.22, w / 7 * 0.8);
  },
};

export const ROOM_IDS = Object.keys(ROOMS);

// Eye and target are relative to the finished floor; positions follow rotated side rooms.
const VIEWS = {
  xiaoxiang: ['潇湘馆 · 窗下书案', [2.08,1.47,-0.86], [3.67,1.07,1.96]],
  qiushuang: ['秋爽斋 · 烟雨图', [1.82,1.54,1.67], [-3.32,1.26,-0.58]],
  hengwu: ['蘅芜苑 · 雪洞清供', [-1.24,1.42,0.72], [1.29,1.03,-2.66]],
  yihong: ['怡红院 · 玲珑板壁', [-0.6,1.47,1.57], [1.08,1.27,-3.22]],
  daoxiang: ['稻香村 · 纸窗木榻', [0.08,1.42,1.73], [-3.72,0.81,-1.48]],
  zhengdian: ['顾恩思义殿 · 雉尾掌扇', [0.18,1.55,2.85], [0,1.77,-3.75]],
  liaofeng: ['暖香坞 · 惜春画稿', [-0.48,1.53,1.47], [-2.67,0.91,-0.66]],
  zhuijin: ['缀锦楼 · 轩窗屏帐', [0,1.49,2.17], [-1.13,1.08,-2.17]],
  luxue: ['芦雪广 · 地炕联诗', [1.5,1.41,1.33], [-3.32,0.77,-1.46]],
  ouxiang: ['藕香榭 · 茶案琴席', [0.2,1.52,1.63], [-2.07,1,-1.16]],
  dicui: ['滴翠亭 · 四面窗纱', [0,1.42,0.92], [0.67,1.05,-1.62]],
  longcui: ['栊翠庵 · 长明灯', [0.64,1.54,1.68], [0,1.25,-2.36]],
  chashi: ['东禅堂 · 烹茶', [0.32,1.24,0.52], [-1.58,0.86,-0.45]],
  aojing: ['凹晶溪馆 · 对坐', [0.25,1.44,1.45], [-2.13,0.91,-0.84]],
  jiayin: ['嘉荫堂 · 歇茶', [0,1.57,2.35], [-2.27,1.13,-1.37]],
  tubi: ['凸碧山庄 · 望月', [0,1.54,1.36], [3.37,0.96,6.25]],
  tuiwu: ['潇湘馆 · 后院退步', [1.1,1.41,0.89], [-1.42,0.78,-0.97]],
  liangfang: ['稻香村 · 西厢粮瓮', [0,1.51,1.04], [0,0.63,-1.58]],
  nongju: ['稻香村 · 东厢茶歇', [0.12,1.42,1.53], [-0.2,0.84,-1.65]],
};

export function interiorViews(root) {
  root.updateWorldMatrix(true,true);
  const result = {};
  root.traverse(o => {
    const id = o.userData.interiorRoom;
    if (!VIEWS[id]) return;
    const [title,eye,target] = VIEWS[id];
    const world = ([x,y,z]) => new THREE.Vector3(x,y + o.userData.floorY,z).applyMatrix4(o.matrixWorld).toArray();
    result[id] = { title, eye:world(eye), target:world(target) };
  });
  return result;
}

export function furnish(roomId, hallGroup, dims) {
  const f = ROOMS[roomId];
  if (!f) return null;
  const g = new THREE.Group(); g.name = 'interior-' + roomId;
  g.userData.interiorRoom = roomId;
  g.userData.floorY = dims.platform;
  hallGroup.add(g);
  f(g, dims);
  g.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = false; } });
  return g;
}

// ---------------------------------------------------------------- models
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const modelCache = {};
function loadModel(name) {
  return (modelCache[name] ||= loader.loadAsync(`./models/${name}.json`).then((gl) => {
    const s = gl.scene;
    s.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false; o.receiveShadow = true;
      const m = o.material;
      if (m) {
        m.metalness = 0; m.metalnessMap = null; m.roughness = Math.max(m.roughness ?? 1, 0.55);
        if (m.map) { m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = GLOW + 0.05; }
      }
    });
    return { scene: s, box: new THREE.Box3().setFromObject(s) };
  }).catch((e) => { console.warn('interior model failed', name, e); return null; }));
}

export async function placeInteriorModels(root, scene, camera, onLoaded) {
  root.updateMatrixWorld(true);
  const slots = [];
  root.traverse((o) => { if (o.userData.interiorModel) slots.push(o); });
  const group = new THREE.Group(); group.name = 'interior-models';
  scene.add(group);
  async function spawn(sl) {
    const spec = sl.userData.interiorModel;
    const res = await loadModel(spec.model);
    if (!res) return;
    const obj = res.scene.clone(true);
    const size = res.box.getSize(new THREE.Vector3());
    let k = spec.h / size.y;
    if (spec.len) k = Math.min(k, spec.len / Math.max(size.x, size.z));
    obj.scale.setScalar(k);
    const c = res.box.getCenter(new THREE.Vector3());
    obj.position.set(-c.x * k, -res.box.min.y * k, -c.z * k);
    const turn = new THREE.Group(); turn.rotation.y = -Math.PI / 2; turn.add(obj); // Tripo meshes face +x
    const holder = new THREE.Group(); holder.add(turn);
    // 根据各家具实测包围盒落影。与柜、椅一道按距离隐藏，案上陈设不重复投地影。
    if (sl.position.y === sl.parent.userData.floorY) {
      const shadow = once('footprint-shadow', () => {
        const [c,ctx]=canvas(64,64);
        const grad=ctx.createRadialGradient(32,32,0,32,32,32);
        grad.addColorStop(0,'rgba(0,0,0,0.54)');
        grad.addColorStop(0.56,'rgba(0,0,0,0.33)');
        grad.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=grad; ctx.fillRect(0,0,64,64);
        return new THREE.MeshBasicMaterial({map:tex(c),transparent:true,depthWrite:false});
      });
      const shade=plane(size.z*k*1.45,size.x*k*1.55,shadow);
      shade.rotation.x=-Math.PI/2;
      put(holder,shade,0,0.018,0);
      turn.position.y=0.012;
    }
    sl.matrixWorld.decompose(holder.position, holder.quaternion, holder.scale);
    group.add(holder);
    onLoaded?.(holder,sl,size.z*k,size.x*k);
    return holder;
  }
  // Keep the room inspector eager. During walks, preload adjacent courts once
  // and hide distant instances without discarding their shared GLB resources.
  if (!camera) await Promise.all(slots.map(spawn));
  else {
    const entries = slots.map(slot => ({slot, pos: new THREE.Vector3().setFromMatrixPosition(slot.matrixWorld)}));
    group.userData.update = () => {
      for (const entry of entries) {
        const d2 = entry.pos.distanceToSquared(camera.position);
        if (!entry.requested && d2 < 70 ** 2) {
          entry.requested = true;
          spawn(entry.slot).then(holder => { entry.holder = holder; });
        }
        if (entry.holder) entry.holder.visible = d2 < 80 ** 2;
      }
    };
    group.userData.update();
  }
  return group;
}

// 第七十五回，厅前平台“凡桌椅形式皆是圆的”。侧席让出中间赏月的视线。
export function moonFeast(g) {
  const porcelain = once('moon-ware', () => mat({color:'#b8d4ca',roughness:0.25}));
  const lacquer = once('moon-lacquer', () => mat({color:'#662518',roughness:0.4}));
  function round(parent,x,y,z,r,h,m,base=r) {
    return put(parent,new THREE.Mesh(new THREE.CylinderGeometry(r,base,h,24),m),x,y+h/2,z);
  }
  for (const side of [-1,1]) {
    const seat = put(g,new THREE.Group(),side*4.25,0.6,6.2);
    round(seat,0,0.7,0,0.91,0.07,lacquer).userData.furnitureRadius = 0.91;
    round(seat,0,0.68,0,0.88,0.02,gilt());
    round(seat,0,0.56,0,0.78,0.12,timber(),0.72);
    round(seat,0,0.77,0,0.22,0.045,porcelain,0.15);
    for(let j=0;j<6;j++) {
      const a=j*Math.PI/3, x=Math.cos(a), z=Math.sin(a);
      round(seat,x*0.61,0,z*0.61,0.051,0.57,timber(),0.037);
      const stool=put(seat,new THREE.Group(),x*1.27,0,z*1.27);
      round(stool,0,0,0,0.17,0.07,timber(),0.22);
      round(stool,0,0.07,0,0.17,0.31,lacquer,0.15);
      round(stool,0,0.38,0,0.23,0.055,timber()).userData.furnitureRadius=0.23;
      round(seat,x*0.69,0.77,z*0.69,0.085,0.018,porcelain,0.065);
      round(seat,x*0.69,0.788,z*0.69,0.055,0.062,porcelain,0.031);
      round(seat,x*0.124,0.815,z*0.124,0.054,0.026,gilt());
    }
  }
  // Folded screen set back within the central bay, away from the front steps.
  for(let j=0;j<6;j++) {
    const leaf=partition(g,j%2?'pine':'cloud',(j-2.5)*0.57,-1.12,
      (j%2?1:-1)*0.33,0.60,1.92,0.6,'#522c20',true);
    leaf.userData.screenWidth=0.60;
  }
}
