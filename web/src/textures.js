// Canvas-generated textures: roof tiles, lattice windows, plaques, couplets, painted beams, leaves.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Roof tiles: vertical rows of semicylindrical tubes (筒瓦) running down the slope.
export function tileTexture(base = '#4a4f55') {
  const [c, g] = canvas(128, 128);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) {
    const x = i * 32;
    const grad = g.createLinearGradient(x, 0, x + 32, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.45)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.10)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    grad.addColorStop(0.75, 'rgba(0,0,0,0.05)');
    grad.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = grad; g.fillRect(x + 4, 0, 24, 128);
  }
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 128, 1.5);
  return tex(c);
}

export function thatchTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#9c8452'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    g.strokeStyle = `rgba(${60 + Math.random() * 80},${50 + Math.random() * 60},${20 + Math.random() * 30},0.5)`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y + 6 + Math.random() * 8); g.stroke();
  }
  return tex(c);
}

// 步步锦 style lattice with paper behind.
export function latticeTexture(frame = '#5a2a1c', paper = '#efe6cf') {
  const [c, g] = canvas(128, 256);
  g.fillStyle = paper; g.fillRect(0, 0, 128, 256);
  g.strokeStyle = frame; g.lineWidth = 4;
  g.strokeRect(2, 2, 124, 252);
  g.lineWidth = 2.5;
  const cell = 16;
  for (let y = 8; y < 200; y += cell) {
    for (let x = 8; x < 120; x += cell) {
      const off = ((y / cell) | 0) % 2 ? cell / 2 : 0;
      g.beginPath(); g.moveTo(x + off, y); g.lineTo(x + off, y + cell * 0.6); g.stroke();
      g.beginPath(); g.moveTo(x, y + cell * 0.6); g.lineTo(x + cell * 0.7, y + cell * 0.6); g.stroke();
    }
  }
  // 裙板 (lower solid panel)
  g.fillStyle = frame; g.fillRect(0, 200, 128, 56);
  g.strokeStyle = '#a6763a'; g.lineWidth = 2; g.strokeRect(14, 212, 100, 32);
  return tex(c, false);
}

// Painted beam band (青绿彩画, simplified 旋子 pattern).
export function beamTexture() {
  const [c, g] = canvas(256, 32);
  g.fillStyle = '#3a5f9a'; g.fillRect(0, 0, 256, 32);
  g.fillStyle = '#2f7a66'; g.fillRect(0, 8, 256, 16);
  for (let x = 0; x < 256; x += 64) {
    g.fillStyle = '#d9bd62';
    g.beginPath(); g.ellipse(x + 32, 16, 20, 9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a5f9a';
    g.beginPath(); g.ellipse(x + 32, 16, 13, 5.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8e2d0';
    g.fillRect(x, 0, 4, 32);
  }
  g.fillStyle = '#d9bd62'; g.fillRect(0, 0, 256, 2); g.fillRect(0, 30, 256, 2);
  ageCanvas(c, { desat: 0.22, dark: 0.92, soot: 0.25, flake: 0.18, seed: 43, gold: 0.4 });
  return tex(c);
}

export function tigerStoneTexture() {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#d9d2c3'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 60; i++) {
    const cx = Math.random() * 256, cy = Math.random() * 128, r = 10 + Math.random() * 14;
    g.fillStyle = `hsl(${30 + Math.random() * 20},${15 + Math.random() * 20}%,${40 + Math.random() * 25}%)`;
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.random() * 0.5;
      const rr = r * (0.7 + Math.random() * 0.4);
      g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.7);
    }
    g.closePath(); g.fill();
  }
  return tex(c);
}

export function brickTexture(base = '#8d8f8c') {
  const [c, g] = canvas(128, 64);
  g.fillStyle = base; g.fillRect(0, 0, 128, 64);
  g.strokeStyle = 'rgba(230,230,225,0.7)'; g.lineWidth = 1.5;
  for (let y = 0; y < 64; y += 8) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke();
    const off = (y / 8) % 2 ? 16 : 0;
    for (let x = off; x < 128; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 8); g.stroke(); }
  }
  return tex(c);
}

const FONT = '"Kaiti SC","STKaiti","KaiTi","Songti SC","Noto Serif SC","Noto Serif CJK SC",serif';

// 匾额 styles, after the 87 版 garden: 'lacquer' 黑漆金字 (怡红院), 'wood' 本色木地绿字 (潇湘馆),
// 'cartouche' 卷书额 with rolled ends (沁芳亭). Characters run right-to-left as on the real boards.
const PLAQUE = {
  lacquer: { bg: '#1a1714', fg: '#e3bd5e', frame: '#3a2a1e', line: '#c3a253' },
  wood: { bg: '#b9a074', fg: '#3e6b4c', frame: '#7d6440', line: '#5e4a2e' },
  cartouche: { bg: '#1d1915', fg: '#e3bd5e', frame: '#3a2a1e', line: '#c3a253' },
};
function grain(g, x, y, w, h, base, k = 0.08) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  for (let i = 0; i < h; i += 3) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${(Math.random() * k).toFixed(3)})`;
    g.fillRect(x, y + i, w, 1 + Math.random() * 2);
  }
}
export function plaqueTexture(text, { style = 'lacquer', bg, fg, frame, line, rtl = true } = {}) {
  const P = { ...PLAQUE[style] || PLAQUE.lacquer };
  if (bg) P.bg = bg; if (fg) P.fg = fg; if (frame) P.frame = frame; if (line) P.line = line;
  const chars = [...text], n = chars.length;
  const cw = 150, H = 200, ends = style === 'cartouche' ? 70 : 0, pad = 34;
  const [c, g] = canvas(cw * n + pad * 2 + ends * 2, H);
  const W = c.width;
  g.clearRect(0, 0, W, H);
  const body = new Path2D();
  if (style === 'cartouche') {
    // scroll-book outline: a long cushion whose two ends curl back on themselves
    body.moveTo(ends, 10); body.lineTo(W - ends, 10);
    body.bezierCurveTo(W - 8, 6, W - 4, H / 2 - 30, W - 30, H / 2);
    body.bezierCurveTo(W - 4, H / 2 + 30, W - 8, H - 6, W - ends, H - 10);
    body.lineTo(ends, H - 10);
    body.bezierCurveTo(8, H - 6, 4, H / 2 + 30, 30, H / 2);
    body.bezierCurveTo(4, H / 2 - 30, 8, 6, ends, 10);
    body.closePath();
    g.save(); g.clip(body); grain(g, 0, 0, W, H, P.frame, 0.06); g.restore();
    g.save(); g.translate(W / 2, H / 2); g.scale((W - 40) / W, (H - 40) / H); g.translate(-W / 2, -H / 2);
    g.clip(body); grain(g, 0, 0, W, H, P.bg, 0.05); g.restore();
    g.strokeStyle = P.line; g.lineWidth = 4;
    g.save(); g.translate(W / 2, H / 2); g.scale((W - 26) / W, (H - 26) / H); g.translate(-W / 2, -H / 2); g.stroke(body); g.restore();
    for (const sx of [1, -1]) { // the rolled ends
      g.beginPath(); g.arc(sx > 0 ? W - 44 : 44, H / 2, 16, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(sx > 0 ? W - 44 : 44, H / 2, 7, 0, Math.PI * 2); g.stroke();
    }
  } else {
    grain(g, 0, 0, W, H, P.frame, 0.07);
    grain(g, 14, 14, W - 28, H - 28, P.bg, style === 'wood' ? 0.12 : 0.05);
    g.strokeStyle = P.line; g.lineWidth = 3; g.strokeRect(20, 20, W - 40, H - 40);
  }
  g.font = `bold 132px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  chars.forEach((ch, i) => {
    const x = pad + ends + cw * (rtl ? n - 1 - i : i) + cw / 2;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText(ch, x + 3, H / 2 + 7); // carved shadow
    g.fillStyle = P.fg; g.fillText(ch, x, H / 2 + 4);
  });
  const t = tex(c, false);
  t.userData = { aspect: W / H, alpha: style === 'cartouche', gilt: style !== 'wood' && !fg };
  return t;
}

// Vertical couplet board (楹联).
export function coupletTexture(text, { style = 'lacquer', bg, fg, border } = {}) {
  const P = PLAQUE[style] || PLAQUE.lacquer;
  bg ??= P.bg; fg ??= P.fg; border ??= P.line;
  const chars = [...text];
  const [c, g] = canvas(110, 104 * chars.length + 40);
  grain(g, 0, 0, c.width, c.height, bg, style === 'wood' ? 0.12 : 0.05);
  g.strokeStyle = border; g.lineWidth = 3; g.strokeRect(7, 7, c.width - 14, c.height - 14);
  g.font = `bold 84px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  chars.forEach((ch, i) => {
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillText(ch, 57, 20 + 104 * i + 56);
    g.fillStyle = fg; g.fillText(ch, 55, 20 + 104 * i + 52);
  });
  const t = tex(c, false);
  t.userData = { aspect: c.width / c.height };
  return t;
}

// 萝薜: one hanging strand of 薜荔/女萝 — a wandering stem with small oval leaves, alpha-cut.
export function vineStrandTexture() {
  const [c, g] = canvas(96, 384);
  g.clearRect(0, 0, 96, 384);
  let x = 48;
  const pts = [];
  for (let y = 0; y <= 384; y += 8) { x += (Math.random() - 0.5) * 5; x = Math.max(34, Math.min(62, x)); pts.push([x, y]); }
  g.strokeStyle = '#4a4026'; g.lineWidth = 2.2; g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
  pts.forEach(([px, py], i) => {
    if (i % 1 !== 0) return;
    const k = 1 - py / 384 * 0.55; // leaves get smaller towards the tip
    for (const sd of [-1, 1]) {
      if (Math.random() < 0.25) continue;
      const a = sd * (0.6 + Math.random() * 0.7), len = (13 + Math.random() * 8) * k, wid = len * 0.55;
      g.save(); g.translate(px + sd * 2, py + Math.random() * 4); g.rotate(a);
      const hue = 95 + Math.random() * 30, light = 22 + Math.random() * 16;
      g.fillStyle = Math.random() < 0.06 ? `hsl(${18 + Math.random() * 20},55%,38%)` : `hsl(${hue},${40 + Math.random() * 20}%,${light}%)`;
      g.beginPath(); g.ellipse(0, len / 2, wid / 2, len / 2, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,230,0.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 1); g.lineTo(0, len - 2); g.stroke();
      g.restore();
    }
  });
  return tex(c, false);
}

// Leaf cards with alpha.
export function leafTexture(kind) {
  const [c, g] = canvas(128, 128);
  g.clearRect(0, 0, 128, 128);
  if (kind === 'bamboo') {
    for (let i = 0; i < 40; i++) {
      const x = 10 + Math.random() * 108, y = 10 + Math.random() * 108;
      const a = Math.PI * (0.55 + Math.random() * 0.4) * (Math.random() < 0.5 ? 1 : -1) + Math.PI / 2;
      g.save(); g.translate(x, y); g.rotate(a);
      // 竹叶: deep, slightly bluish green with the odd yellowing leaf — not neon
      g.fillStyle = Math.random() < 0.08 ? `hsl(${55 + Math.random() * 12},38%,${48 + Math.random() * 10}%)` : `hsl(${82 + Math.random() * 26},${26 + Math.random() * 18}%,${26 + Math.random() * 20}%)`;
      g.beginPath(); g.ellipse(0, 0, 15, 2.6, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  } else if (kind === 'willow') {
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * 128;
      g.strokeStyle = `hsl(${75 + Math.random() * 20},${45 + Math.random() * 20}%,${38 + Math.random() * 15}%)`;
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y < 128; y += 4) {
        const xx = x + Math.sin(y * 0.05 + i) * 2;
        g.lineTo(xx, y);
        if (y % 8 === 0) { g.moveTo(xx, y); g.lineTo(xx + 3, y + 3); g.moveTo(xx, y); }
      }
      g.stroke();
    }
  } else if (kind === 'reed') {
    // 芦苇: slender stems, ribbon leaves, and feathery plumes made of fine hair-strokes (no solid blobs)
    for (let i = 0; i < 16; i++) {
      const x = 8 + Math.random() * 112, top = 8 + Math.random() * 30, lean = (Math.random() - 0.5) * 14;
      g.strokeStyle = `hsl(${48 + Math.random() * 12},${30 + Math.random() * 15}%,${45 + Math.random() * 15}%)`;
      g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + lean * 0.3, 70, x + lean, top + 16); g.stroke();
      // a couple of narrow leaves
      for (let k = 0; k < 2; k++) {
        const ly = 70 + Math.random() * 40, dir = Math.random() < 0.5 ? -1 : 1;
        g.beginPath(); g.moveTo(x + lean * 0.2, ly); g.quadraticCurveTo(x + dir * 10, ly - 12, x + dir * 18, ly - 4); g.stroke();
      }
      // plume: a fan of fine hairs drooping to one side
      for (let h = 0; h < 22; h++) {
        const a = -Math.PI / 2 + (Math.random() - 0.3) * 1.1, len = 6 + Math.random() * 12;
        g.strokeStyle = `rgba(${225 + Math.random() * 25},${215 + Math.random() * 25},${195 + Math.random() * 30},${0.75 + Math.random() * 0.25})`;
        g.lineWidth = 0.7;
        const sx = x + lean + (Math.random() - 0.5) * 3, sy = top + 16 - Math.random() * 14;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a) * len * 0.6 + lean * 0.15, sy + Math.sin(a) * len * 0.5 + len * 0.4); g.stroke();
      }
    }
  } else if (kind === 'banana') {
    g.fillStyle = '#4f8a2e';
    g.beginPath(); g.moveTo(64, 128); g.bezierCurveTo(0, 90, 10, 20, 64, 0); g.bezierCurveTo(118, 20, 128, 90, 64, 128); g.fill();
    g.strokeStyle = '#7fb24a'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 128); g.lineTo(64, 2); g.stroke();
    g.strokeStyle = 'rgba(30,70,20,0.5)'; g.lineWidth = 1;
    for (let y = 10; y < 120; y += 6) { g.beginPath(); g.moveTo(64, y); g.lineTo(18, y - 12); g.moveTo(64, y); g.lineTo(110, y - 12); g.stroke(); }
  }
  const t = tex(c, false);
  return t;
}

// ---------------------------------------------------------------- v0.2 detail textures
// Eave fascia seen from outside: a row of round tile-ends (瓦当) over drip tiles (滴水).
export function eaveTexture(base = '#3e4348') {
  const [c, g] = canvas(256, 32);
  g.fillStyle = '#2b2f33'; g.fillRect(0, 0, 256, 32);
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = base;
    g.beginPath(); g.arc(x + 8, 11, 7, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x + 8, 11, 4, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#34383d';
    g.beginPath(); g.moveTo(x + 17, 6); g.lineTo(x + 31, 6); g.lineTo(x + 24, 26); g.closePath(); g.fill();
  }
  return tex(c);
}

// Roof underside: rafters (椽子) in red-brown with blue-green painted rafter heads at the eave edge.
export function soffitTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#4a2b20'; g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 16) {
    const gr = g.createLinearGradient(x, 0, x + 12, 0);
    gr.addColorStop(0, '#6b3a28'); gr.addColorStop(0.5, '#8a4a30'); gr.addColorStop(1, '#5a3122');
    g.fillStyle = gr; g.fillRect(x + 2, 0, 11, 128);
  }
  g.fillStyle = 'rgba(30,50,60,0.25)';
  for (let y = 0; y < 128; y += 32) g.fillRect(0, y, 128, 2);
  ageCanvas(c, { desat: 0.35, dark: 0.75, soot: 0.2, seed: 46, sootTop: false });
  return tex(c);
}

// 隔扇 door leaves: four leaves, lattice upper part (格心), panelled lower part (裙板).
export function doorTexture(frame = '#7e2c34', paper = '#efe6cf') {
  const [c, g] = canvas(256, 256);
  g.fillStyle = frame; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) {
    const x = i * 64;
    g.clearRect(x + 7, 10, 50, 140); // paper pane: alpha-cut, drawn behind by the lattice shader
    g.strokeStyle = frame; g.lineWidth = 2.5;
    for (let y = 18; y < 150; y += 12) { g.beginPath(); g.moveTo(x + 7, y); g.lineTo(x + 57, y); g.stroke(); }
    for (let xx = x + 15; xx < x + 57; xx += 10) { g.beginPath(); g.moveTo(xx, 10); g.lineTo(xx, 150); g.stroke(); }
    g.fillStyle = '#7d2c1c'; g.fillRect(x + 7, 160, 50, 12);
    g.fillStyle = '#5a1e14'; g.fillRect(x + 7, 180, 50, 66);
    g.strokeStyle = '#b8863b'; g.lineWidth = 2; g.strokeRect(x + 13, 188, 38, 50);
    g.fillStyle = '#b8863b'; g.beginPath(); g.arc(x + (i % 2 ? 9 : 55), 150, 2.5, 0, 7); g.fill();
  }
  ageCanvas(c, { desat: 0.3, dark: 0.85, soot: 0.15, flake: 0.15, seed: 50, sootTop: false });
  { const t = tex(c, false); t.userData.paper = paper; return t; }
}

// 倒挂楣子: open lattice band hung under the eave beam (alpha).
export function hangingLatticeTexture(color = '#7a2a1c') {
  const [c, g] = canvas(256, 48);
  g.clearRect(0, 0, 256, 48);
  g.strokeStyle = color; g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, 253, 45);
  for (let x = 0; x < 256; x += 24) {
    g.strokeRect(x + 4, 8, 16, 14); g.beginPath(); g.moveTo(x + 12, 22); g.lineTo(x + 12, 40); g.stroke();
    g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 24, 40); g.stroke();
  }
  const t = tex(c); return t;
}

// 漏窗 (decorative wall window): grey tile lattice in a white frame.
export function louchuangTexture(kind = 0) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#f1eee6'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#2f3336';
  g.beginPath();
  if (kind % 3 === 0) g.arc(64, 64, 50, 0, Math.PI * 2);
  else if (kind % 3 === 1) { g.moveTo(64, 10); g.lineTo(118, 64); g.lineTo(64, 118); g.lineTo(10, 64); g.closePath(); }
  else g.rect(16, 22, 96, 84);
  g.fill();
  g.save(); g.clip();
  g.strokeStyle = '#bfc3c0'; g.lineWidth = 5;
  for (let i = -128; i < 256; i += 18) {
    if (kind % 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
    else { for (let y = 0; y < 128; y += 18) { g.beginPath(); g.arc(i, y + ((i / 18) % 2 ? 9 : 0), 9, 0, Math.PI); g.stroke(); } }
  }
  g.restore();
  g.strokeStyle = '#d9d4c7'; g.lineWidth = 6; g.stroke();
  return tex(c, false);
}

// Courtyard paving: square grey bricks (方砖墁地).
export function pavingTexture(base = '#a7a59c') {
  const [c, g] = canvas(128, 128);
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) {
    g.fillStyle = `hsl(40,6%,${58 + Math.random() * 10}%)`; g.fillRect(x + 1, y + 1, 30, 30);
  }
  return tex(c);
}

// 石子漫成甬路: pebble mosaic path with a border.
export function pebbleTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#8f8a7e'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    g.fillStyle = `hsl(${30 + Math.random() * 20},${8 + Math.random() * 10}%,${50 + Math.random() * 30}%)`;
    g.beginPath(); g.ellipse(x, y, 2 + Math.random() * 2, 1.4 + Math.random() * 1.2, Math.random() * 3, 0, 7); g.fill();
  }
  g.strokeStyle = '#5d5a52'; g.lineWidth = 6;
  for (let y = 0; y < 128; y += 64) { g.beginPath(); g.moveTo(0, y + 32); g.quadraticCurveTo(32, y, 64, y + 32); g.quadraticCurveTo(96, y + 64, 128, y + 32); g.stroke(); }
  g.fillStyle = '#6e6a60'; g.fillRect(0, 0, 6, 128); g.fillRect(122, 0, 6, 128);
  return tex(c);
}

// Painted beam with 旋子 ends and a central 包袱 (Suzhou-style landscape panel).
export function richBeamTexture() {
  const [c, g] = canvas(512, 64);
  g.fillStyle = '#3a5f9a'; g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#2f7a66'; g.fillRect(0, 14, 512, 36);
  // 箍头 and 旋子 at both ends
  for (const x0 of [0, 400]) {
    g.fillStyle = '#d9bd62'; g.fillRect(x0 + 6, 0, 6, 64); g.fillRect(x0 + 100, 0, 6, 64);
    for (let k = 0; k < 3; k++) {
      g.fillStyle = k % 2 ? '#e7dcc0' : '#4a74b0';
      g.beginPath(); g.ellipse(x0 + 56, 32, 34 - k * 9, 22 - k * 6, 0, 0, 7); g.fill();
    }
    g.fillStyle = '#d9bd62'; g.beginPath(); g.arc(x0 + 56, 32, 5, 0, 7); g.fill();
  }
  // 包袱: semicircular panel with a little landscape
  g.fillStyle = '#efe6cf';
  g.beginPath(); g.moveTo(170, 0); g.lineTo(342, 0); g.quadraticCurveTo(342, 70, 256, 62); g.quadraticCurveTo(170, 70, 170, 0); g.fill();
  g.strokeStyle = '#d9bd62'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#7f9a8a';
  g.beginPath(); g.moveTo(186, 40); g.lineTo(210, 14); g.lineTo(232, 38); g.lineTo(255, 20); g.lineTo(290, 44); g.lineTo(186, 44); g.fill();
  g.fillStyle = '#5a7a6a'; g.beginPath(); g.moveTo(250, 46); g.lineTo(285, 22); g.lineTo(326, 46); g.fill();
  g.fillStyle = '#b3473a'; g.fillRect(232, 34, 10, 6);
  g.fillStyle = '#d9bd62'; g.fillRect(0, 0, 512, 3); g.fillRect(0, 61, 512, 3);
  ageCanvas(c, { desat: 0.22, dark: 0.92, soot: 0.25, flake: 0.18, seed: 44, gold: 0.4 });
  return tex(c);
}

// Foliage cluster cards (white/grey so vertex colours tint them). kind: leaf | blossom | needle | willow
export function foliageTexture(kind = 'leaf') {
  const [c, g] = canvas(256, 256);
  g.clearRect(0, 0, 256, 256);
  const R = (a, b) => a + Math.random() * (b - a);
  // keep clusters roughly round so card edges never show
  const inside = (x, y) => Math.hypot(x - 128, y - 128) < 112 * (0.75 + 0.25 * Math.random());
  if (kind === 'needle') {
    for (let i = 0; i < 260; i++) {
      const x = R(20, 236), y = R(20, 236); if (!inside(x, y)) continue;
      const v = R(150, 255); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.6;
      for (let k = 0; k < 7; k++) { const a = R(0, 6.28); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.stroke(); }
    }
  } else if (kind === 'willow') {
    for (let i = 0; i < 70; i++) {
      const x = R(10, 246), len = R(120, 250); const v = R(170, 255);
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y < len; y += 5) { const xx = x + Math.sin(y * 0.03 + i) * 3; g.lineTo(xx, y); g.moveTo(xx, y); g.lineTo(xx + 3, y + 4); g.moveTo(xx, y); }
      g.stroke();
    }
  } else {
    for (let i = 0; i < 520; i++) {
      const x = R(16, 240), y = R(16, 240); if (!inside(x, y)) continue;
      const v = R(140, 255);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.save(); g.translate(x, y); g.rotate(R(0, 6.28));
      if (kind === 'blossom' && Math.random() < 0.75) {
        for (let k = 0; k < 5; k++) { g.rotate(1.2566); g.beginPath(); g.ellipse(0, 3.2, 2.2, 3.4, 0, 0, 7); g.fill(); }
      } else { g.beginPath(); g.ellipse(0, 0, R(4, 7), R(2, 3.2), 0, 0, 7); g.fill(); }
      g.restore();
    }
  }
  const t = tex(c, false);
  return t;
}

// ================================================================ v0.3 PBR-ish procedural materials
// Value-noise fbm for canvas generation (deterministic per seed).
function makeNoise(seed = 1) {
  const perm = new Uint8Array(512);
  let s = seed * 9973 + 17;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const p = Array.from({ length: 256 }, (_, i) => i).sort(() => r() - 0.5);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h) => (h / 255) * 2 - 1;
  const n2 = (x, y) => {
    const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255, xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = grad(perm[perm[xi] + yi]), b = grad(perm[perm[xi + 1] + yi]), c = grad(perm[perm[xi] + yi + 1]), d = grad(perm[perm[xi + 1] + yi + 1]);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  // periodic fbm over [0,period)
  return (x, y, oct = 4, period = 8) => {
    let amp = 0.5, f = 1, sum = 0;
    for (let o = 0; o < oct; o++) {
      const P = period * f;
      const xx = ((x * f) % P + P) % P, yy = ((y * f) % P + P) % P;
      // tileable via 4-corner blend
      const fx = xx / P, fy = yy / P;
      const v = n2(xx, yy) * (1 - fx) * (1 - fy) + n2(xx - P, yy) * fx * (1 - fy) + n2(xx, yy - P) * (1 - fx) * fy + n2(xx - P, yy - P) * fx * fy;
      sum += v * amp; amp *= 0.5; f *= 2;
    }
    return sum;
  };
}

// Height (Float32Array, w×h, wraps) -> tangent-space normal map texture.
function normalFromHeight(H, w, h, strength = 2) {
  const [c, g] = canvas(w, h);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const hl = H[y * w + ((x - 1 + w) % w)], hr = H[y * w + ((x + 1) % w)];
    const hu = H[((y - 1 + h) % h) * w + x], hd = H[((y + 1) % h) * w + x];
    let nx = (hl - hr) * strength, ny = (hd - hu) * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (y * w + x) * 4;
    img.data[o] = (nx * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function fromPixels(w, h, fn, srgb = true) {
  const [c, g] = canvas(w, h);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, gg, b, a = 255] = fn(x, y);
    const o = (y * w + x) * 4;
    img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = a;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
const clamp255 = (v) => Math.max(0, Math.min(255, v));
// Canvas pixels are sRGB: take a hex colour's sRGB components (THREE.Color stores linear values).
function srgbColor(hex) { const o = new THREE.Color(hex).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace); const c = new THREE.Color(); c.r = o.r; c.g = o.g; c.b = o.b; return c; }

// Weather a painted canvas in place: desaturate, darken, soot from the top edge, faded and flaked patches.
// Gold (bright, saturated yellow) dulls to a dark ochre. Used by every 彩画 / 椽头 / 山花 texture.
function ageCanvas(c, { desat = 0.5, dark = 0.78, soot = 0.35, flake = 0.25, seed = 41, sootTop = true, gold: goldK = 1 } = {}) {
  const g = c.getContext('2d'), w = c.width, h = c.height, img = g.getImageData(0, 0, w, h), d = img.data;
  const N = makeNoise(seed), sx = Math.max(w, h) / 64;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4; if (d[o + 3] === 0) continue;
    let r = d[o] / 255, gg = d[o + 1] / 255, b = d[o + 2] / 255;
    const L = 0.3 * r + 0.55 * gg + 0.15 * b;
    const gold = Math.max(0, Math.min(r, gg) - b - 0.15) * 2 * goldK; // yellow-ish highlights (goldK < 1: 贴金 kept brighter)
    const ds = Math.min(1, desat + gold * 0.25);
    r += (L - r) * ds; gg += (L - gg) * ds; b += (L - b) * ds;
    if (gold > 0) { r *= 1 - gold * 0.15; gg *= 1 - gold * 0.25; b *= 1 - gold * 0.4; }
    const n1 = N(x / sx / 3, y / sx / 3, 3, 64), n2 = sootTop ? N(x / sx + 9, y / sx + 4, 1, 64) : 0;
    let k = dark * (0.9 + n1 * 0.25);
    if (sootTop) k *= 1 - soot * Math.pow(1 - y / h, 3) * (0.6 + n2 * 0.6);   // smoke/dust settles on the upper edge
    k *= 1 - soot * 0.35 * Math.max(0, n1);                                     // general grime
    // faded / flaked paint: lighter, greyer patches where the pigment has gone
    const f = Math.max(0, N(x / sx * 1.7 + 31, y / sx * 1.7, 2, 64) - (0.32 - flake * 0.3)) * 3 * flake;
    r = r * k * (1 - f) + 0.52 * f; gg = gg * k * (1 - f) + 0.48 * f; b = b * k * (1 - f) + 0.42 * f;
    d[o] = clamp255(r * 255); d[o + 1] = clamp255(gg * 255); d[o + 2] = clamp255(b * 255);
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Normal map from a texture's luminance (raised 沥粉 lines / carved relief catch the lamp light).
export function reliefNormal(t, strength = 2) {
  const c = t.image, w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  const H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = (0.3 * d[i * 4] + 0.55 * d[i * 4 + 1] + 0.15 * d[i * 4 + 2]) / 255;
  const n = normalFromHeight(H, w, h, strength);
  n.wrapS = t.wrapS; n.wrapT = t.wrapT;
  return n;
}

// 斗拱 block face: weathered base colour, a pale 粉线 border, dark inner edge and grime toward the bottom.
export function dougongTexture(base = '#2d5a6b', seed = 51) {
  const W = 128, N = makeNoise(seed), bc = new THREE.Color(base);
  const t = fromPixels(W, W, (x, y) => {
    const e = Math.min(x, y, W - 1 - x, W - 1 - y) / W;
    let v = 0.82 + N(x / 12, y / 12, 3, 10.67) * 0.2;
    v *= 0.7 + 0.3 * (1 - y / W);           // darker underside
    let c = [bc.r * v, bc.g * v, bc.b * v];
    if (e < 0.06) c = [0.42, 0.4, 0.36];      // 白粉线 / 金线 border, dulled
    else if (e < 0.12) c = c.map((q) => q * 0.55); // shadowed inner edge
    return c.map((q) => clamp255(Math.pow(q, 1 / 2.2) * 255));
  });
  ageCanvas(t.image, { desat: 0.35, dark: 0.95, soot: 0.25, flake: 0.15, seed, sootTop: false });
  t.needsUpdate = true;
  return t;
}

// 白石台基 with 西番草 carving: pale stone, shallow scrolling grooves (shadowed lower lip, lit upper lip).
export function xifancaoTexture() {
  const [c, g] = canvas(512, 64);
  const N = makeNoise(61);
  const img = g.createImageData(512, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 512; x++) {
    const v = (0.78 + N(x / 20, y / 20, 3, 25.6) * 0.1) * 255, o = (y * 512 + x) * 4;
    img.data[o] = clamp255(v * 0.98); img.data[o + 1] = clamp255(v * 0.96); img.data[o + 2] = clamp255(v * 0.9); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const scroll = (off, col, lw) => {
    g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round';
    for (let x0 = 0; x0 < 512; x0 += 64) {
      g.beginPath(); g.moveTo(x0, 40 + off);
      g.bezierCurveTo(x0 + 16, 12 + off, x0 + 40, 12 + off, x0 + 44, 30 + off);
      g.bezierCurveTo(x0 + 46, 40 + off, x0 + 34, 44 + off, x0 + 30, 34 + off); g.stroke();
      g.beginPath(); g.moveTo(x0 + 44, 30 + off); g.quadraticCurveTo(x0 + 56, 52 + off, x0 + 64, 40 + off); g.stroke();
    }
  };
  scroll(1.5, 'rgba(70,64,56,0.55)', 3.5); scroll(-1, 'rgba(255,252,240,0.45)', 2);
  g.fillStyle = 'rgba(60,55,48,0.35)'; g.fillRect(0, 0, 512, 4); g.fillRect(0, 60, 512, 4);
  return tex(c);
}

// Roof tiles: 4 rows of 筒瓦 (cover tubes) over concave 板瓦, 4 courses per tile (uv 1.1 m × 1 m).
// One shared 1024² field: the albedo is neutral grey (the material colour tints it), so every roof
// colour reuses the same map + normal. Per-tile variation, moss, dust and streaks are added in-shader
// in world space (arch.js tileWeather), which breaks the repetition of this tile.
let TILE_FIELD = null;
function tileField() {
  if (TILE_FIELD) return TILE_FIELD;
  // Heights are in pixel units (1 px = 1.1 m / 1024 ≈ 1.07 mm across, ~1 mm down the slope), so the
  // normals follow the true cross-section: a semicircular 筒瓦 (r ≈ 6.5 cm) between shallow concave 板瓦.
  const W = 1024, Hh = 1024, N = makeNoise(3), H = new Float32Array(W * Hh), col = W / 4, crs = Hh / 4;
  let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const lean = Array.from({ length: 16 }, () => (r() - 0.5) * 0.012); // tubes sit very slightly askew
  const tr = 0.235, trPx = tr * col;
  const AO = new Float32Array(W * Hh);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const ci = Math.floor(x / col), ti = ci + Math.floor(y / crs) * 4;
    const course = (y % crs) / crs;
    const cx = (x % col) / col - 0.5 - lean[ti] * (course - 0.5);
    const u = Math.abs(cx) / tr;
    // 筒瓦: true half-circle; the lime 夹垄 bead (捉节夹垄) fills the fillet where tube meets pan
    const pan = -Math.cos(cx * Math.PI * 2) * 13 - 4;                    // shallow concave 板瓦 (~3 cm sag)
    const foot = 0.18 * trPx;                                               // tube bedded on mortar
    const tube = foot + (1 - 0.18) * trPx * Math.sqrt(Math.max(0, 1 - u * u));
    const bead = pan + (foot - pan) * Math.cos(Math.min(1, (u - 1) / 0.2) * Math.PI / 2); // 夹垄 lime fillet
    // course joints: soft 6–8 mm steps (no hard ledges → no bright grid line when the roof is wet)
    const lipT = Math.max(0, 1 - course / 0.06), lip = lipT * lipT * (u < 1 ? 7 : 4);
    const base = u < 1 ? tube : bead;
    H[y * W + x] = base + lip + N(x / 40, y / 40, 3, 25.6) * 1.6 + N(x / 6, y / 6, 2, 170.67) * 0.35;
    // cavity AO: gully bottom and the fillet next to each tube are darker, the tube crown lighter
    const cav = u < 1 ? 0.88 + 0.12 * Math.sqrt(1 - u * u) : 0.72 + 0.12 * Math.min(1, (u - 1) / 0.4) + 0.06 * Math.cos(cx * Math.PI * 2);
    AO[y * W + x] = cav * (course > 0.94 ? 0.9 + (1 - course) * 1.6 : 1);
  }
  const map = fromPixels(W, Hh, (x, y) => {
    // value varies in long strips down each tube row (no per-tile blocks): ±5 %
    const ci = Math.floor(x / col);
    const strip = 1 + 0.05 * N(ci * 3.1 + 0.5, y / 220, 2, 4.65);
    const v = AO[y * W + x] * strip * (0.95 + N(x / 10, y / 10, 2, 102.4) * 0.08) * 200;
    return [clamp255(v), clamp255(v), clamp255(v)];
  });
  return (TILE_FIELD = { map, normalMap: normalFromHeight(H, W, Hh, 0.5) });
}
export function tilePBR(base = '#565c63') {
  const f = tileField();
  return { map: f.map, normalMap: f.normalMap, color: new THREE.Color(base) };
}

// Wood with vertical grain; lacquer=true gives weathered red/green paint over wood.
export function woodPBR(base = '#6e4a2c', { lacquer = false, seed = 5 } = {}) {
  const W = 256, Hh = 512, N = makeNoise(seed), H = new Float32Array(W * Hh);
  const bc = srgbColor(base), woodC = srgbColor('#5a3a22');
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const grain = Math.sin(x * 0.35 + N(x / 24, y / 96, 3, 10.67) * 9) * 0.5 + 0.5;
    H[y * W + x] = grain * 0.15 + N(x / 8, y / 8, 2, 32) * 0.08;
  }
  const map = fromPixels(W, Hh, (x, y) => {
    const g = H[y * W + x];
    let c = bc.clone().multiplyScalar(0.82 + g * 1.4);
    if (lacquer) {
      const wear = N(x / 30 + 11, y / 30, 4, 8.53);
      if (wear > 0.28) c = c.lerp(woodC, Math.min(1, (wear - 0.28) * 4));     // paint worn through
      c.multiplyScalar(0.92 + N(x / 3, y / 50, 2, 85) * 0.1);
    }
    return [c.r * 255, c.g * 255, c.b * 255].map(clamp255);
  });
  return { map, normalMap: normalFromHeight(H, W, Hh, 3) };
}

// White plaster: low-frequency mottling (dirt gradient and rain streaks are added in-shader from uv).
export function plasterTexture(base = '#efebe2', seed = 9) {
  const N = makeNoise(seed), bc = srgbColor(base);
  return fromPixels(256, 256, (x, y) => {
    const v = 0.93 + N(x / 40, y / 40, 4, 6.4) * 0.12 + N(x / 4, y / 4, 2, 64) * 0.03;
    return [bc.r * v * 255, bc.g * v * 255, bc.b * v * 255].map(clamp255);
  });
}

// Grey brick (水磨砖) with recessed mortar: map + normal.
export function brickPBR(base = '#8c8e8b', seed = 13) {
  const W = 256, Hh = 256, N = makeNoise(seed), H = new Float32Array(W * Hh), bc = srgbColor(base);
  const bw = 64, bh = 32;
  const bv = Array.from({ length: 64 }, () => 0.86 + Math.random() * 0.24);
  const inMortar = (x, y) => { const row = Math.floor(y / bh), off = row % 2 ? bw / 2 : 0; return (y % bh) < 3 || ((x + off) % bw) < 3; };
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) H[y * W + x] = inMortar(x, y) ? 0 : 1 + N(x / 10, y / 10, 2, 25.6) * 0.1;
  const map = fromPixels(W, Hh, (x, y) => {
    if (inMortar(x, y)) return [205, 203, 196];
    const row = Math.floor(y / bh), off = row % 2 ? bw / 2 : 0, id = (row * 5 + Math.floor((x + off) / bw)) % 64;
    const v = bv[id] * (0.95 + N(x / 6, y / 6, 2, 42.67) * 0.1);
    return [bc.r * v * 255, bc.g * v * 255, bc.b * v * 255].map(clamp255);
  });
  return { map, normalMap: normalFromHeight(H, W, Hh, 1.5) };
}

// Stone with fine speckle (青白石 / 汉白玉) — used world-mapped (triplanar).
export function stoneTexture(base = '#cfcabd', seed = 21, speck = 0.12) {
  const N = makeNoise(seed), bc = srgbColor(base);
  return fromPixels(256, 256, (x, y) => {
    const v = 0.9 + N(x / 30, y / 30, 4, 8.53) * 0.12 + (Math.random() - 0.5) * speck;
    return [bc.r * v * 255, bc.g * v * 255, bc.b * v * 255].map(clamp255);
  });
}

// Lattice patterns for 槅扇 / 槛窗 (清式): bubujin 步步锦, denglong 灯笼锦, binglie 冰裂纹, guibei 龟背锦,
// wanzi 万字, linghua 正搭斜交菱花 (palace halls), taofang 套方.
// One canvas = one leaf. Bars are all the same width (~2 cm at a 0.8 m leaf), straight and evenly
// spaced; the 格心 is alpha-cut (paper behind, see arch.js latticeShade). skirt: the lower third is a
// 绦环板 + 裙板 with a plain raised moulding (素面起线), no carving; skirt = false gives a 槛窗 leaf.
// w, h: the leaf's size in metres. Drawing units are physical (640 per metre: 棂条 11 ≈ 1.7 cm, 边梃 26 ≈
// 4 cm, cells 9–15 cm) whatever the leaf size, and the canvas is stored 256 px wide (≈ 3 mm/px).
export function latticePattern(pattern = 'bubujin', frame = '#5a2a1c', paper = '#efe6cf', { skirt = true, w = 0.8, h = 2.4 } = {}) {
  const CW = Math.round(w * 640), CH = Math.round(h * 640), BW = 11, FR = 26, PX = 256 / CW;
  const [c, g] = canvas(256, Math.min(1536, Math.round(CH * PX)));
  g.clearRect(0, 0, c.width, c.height); g.setTransform(PX, 0, 0, PX, 0, 0);
  g.strokeStyle = frame; g.fillStyle = frame; g.lineCap = 'square'; g.lineJoin = 'miter'; g.lineWidth = BW;
  const L = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const R = (x0, y0, x1, y1) => g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  const top = skirt ? CH - Math.min(CH * 0.4, 600) : CH - FR;          // 裙板 + 绦环板 ≈ 0.95 m on a door
  const A = [FR, FR, CW - FR, top];                          // 格心 (inside the frame)
  const [ax0, ay0, ax1, ay1] = A, aw = ax1 - ax0, ah = ay1 - ay0;
  g.save(); g.beginPath(); g.rect(ax0 - 1, ay0 - 1, aw + 2, ah + 2); g.clip();
  // 仔边: a thin inner border bar all round the 格心
  const ZB = 18; R(ax0 + ZB, ay0 + ZB, ax1 - ZB, ay1 - ZB);
  const B = [ax0 + ZB, ay0 + ZB, ax1 - ZB, ay1 - ZB], [bx0, by0, bx1, by1] = B, bw = bx1 - bx0, bh = by1 - by0;
  let s = { bubujin: 7, denglong: 11, binglie: 5, guibei: 3, wanzi: 13, linghua: 17, taofang: 19 }[pattern] || 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const flower = (x, y, r) => { // 卡子花 / 团花: a small carved rosette clipping two bars together
    g.beginPath(); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.45, 0, 7); } g.fill();
    g.beginPath(); g.arc(x, y, r * 0.5, 0, 7); g.fill();
  };
  if (pattern === 'bubujin') {
    // 步步锦: rings of 棂条 stepping in toward the centre. In each band between two rings the 支条 run
    // across the band (vertical struts on the top/bottom bands, horizontal on the sides); successive
    // bands alternate between narrow and wide so the cells read as steps. 工字 blocks hold the corners.
    // Tall leaves repeat the motif in stacked units, so the whole 格心 is filled.
    const units = Math.max(1, Math.round(bh / (bw * 1.6))), uh = bh / units;
    for (let u = 0; u < units; u++) {
      let [x0, y0, x1, y1] = [bx0, by0 + u * uh, bx1, by0 + (u + 1) * uh];
      if (u) L(bx0, y0, bx1, y0);
      for (let k = 0; k < 8; k++) {
        const dx = k % 2 ? 36 : 50, dy = k % 2 ? 44 : 60;               // 5.5–9 cm bands
        const nx0 = x0 + dx, ny0 = y0 + dy, nx1 = x1 - dx, ny1 = y1 - dy;
        if (nx1 - nx0 < 56 || ny1 - ny0 < 64) break;
        R(nx0, ny0, nx1, ny1);
        const nsx = Math.max(1, Math.round((nx1 - nx0) / 95)) + (k % 2);
        for (let i = 1; i <= nsx; i++) { const x = nx0 + ((nx1 - nx0) * i) / (nsx + 1); L(x, y0, x, ny0); L(x, ny1, x, y1); }
        const nsy = Math.max(1, Math.round((ny1 - ny0) / 110)) + ((k + 1) % 2);
        for (let i = 1; i <= nsy; i++) { const y = ny0 + ((ny1 - ny0) * i) / (nsy + 1); L(x0, y, nx0, y); L(nx1, y, x1, y); }
        [x0, y0, x1, y1] = [nx0, ny0, nx1, ny1];
      }
    }
  } else if (pattern === 'denglong') {
    // 灯笼锦: a large open 灯笼 rectangle in the middle (paper shows plain), framed by a ring of short
    // 棂条 cells; 团花 卡子花 on the four struts that hold the lantern.
    const ix0 = bx0 + bw * 0.24, ix1 = bx1 - bw * 0.24, iy0 = by0 + bh * 0.2, iy1 = by1 - bh * 0.2;
    R(ix0, iy0, ix1, iy1);
    R(ix0 + 26, iy0 + 26, ix1 - 26, iy1 - 26);                              // lantern's own inner frame
    const mx = (bx0 + bx1) / 2, my = (by0 + by1) / 2;
    L(mx, by0, mx, iy0); L(mx, iy1, mx, by1); L(bx0, my, ix0, my); L(ix1, my, bx1, my);
    for (const y of [by0 + (iy0 - by0) / 2, iy1 + (by1 - iy1) / 2]) L(bx0, y, bx1, y);
    for (const x of [bx0 + (ix0 - bx0) / 2, ix1 + (bx1 - ix1) / 2]) { L(x, by0, x, by1); }
    for (const [x, y] of [[mx, by0 + (iy0 - by0) / 2], [mx, iy1 + (by1 - iy1) / 2], [bx0 + (ix0 - bx0) / 2, my], [ix1 + (bx1 - ix1) / 2, my]]) flower(x, y, 15);
  } else if (pattern === 'binglie') {
    // 冰裂纹: a rectangle split again and again by straight cuts running edge to edge of a cell, until
    // the pieces are 8–14 cm across. Angles stay away from horizontal/vertical, like cracking ice.
    // Each cut goes through (near) the centroid, roughly across the piece's longest direction, so the
    // pieces stay chunky (convex polygons, 4–6 sides) instead of turning into slivers.
    const area = (P) => Math.abs(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    const cut = (P, cx, cy, dx, dy) => { // split convex P by the line through (cx,cy) along (dx,dy)
      const side = (p) => (p[0] - cx) * dy - (p[1] - cy) * dx, A1 = [], A2 = [], hits = [];
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = P[(i + 1) % P.length], sp = side(p), sq = side(q);
        (sp >= 0 ? A1 : A2).push(p);
        if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq), x = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; A1.push(x); A2.push(x); hits.push(x); }
      }
      return hits.length === 2 ? [A1, A2, hits[0], hits[1]] : null;
    };
    let polys = [[[bx0, by0], [bx1, by0], [bx1, by1], [bx0, by1]]];
    const cuts = [];
    for (let it = 0; it < 300 && polys.length; it++) {
      polys.sort((p, q) => area(q) - area(p));
      const P = polys[0]; if (area(P) < 88 * 88) break;
      const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length;
      let mx = 0, my = 0; for (const p of P) { const d = Math.hypot(p[0] - cx, p[1] - cy); if (d > Math.hypot(mx, my)) { mx = p[0] - cx; my = p[1] - cy; } }
      let res = null;
      for (let tries = 0; tries < 10 && !res; tries++) {
        const ang = Math.atan2(my, mx) + Math.PI / 2 + (rnd() - 0.5) * 1.1;
        const dx = Math.cos(ang), dy = Math.sin(ang), off = (rnd() - 0.5) * 0.3;
        const a2 = Math.abs(Math.atan2(dy, dx)) % (Math.PI / 2), straight = Math.min(a2, Math.PI / 2 - a2);
        if (straight < 0.2) continue;                                         // ice never cracks square
        const r = cut(P, cx + mx * off, cy + my * off, dx, dy);
        if (r && Math.min(area(r[0]), area(r[1])) > 40 * 40) res = r;
      }
      polys.shift();
      if (!res) continue;                                                     // leave this piece as it is
      polys.push(res[0], res[1]); cuts.push([res[2], res[3]]);
    }
    g.lineCap = 'round';
    for (const [p, q] of cuts) L(p[0], p[1], q[0], q[1]);
  } else if (pattern === 'guibei') {
    // 龟背锦: octagons with small squares between them, on a regular grid
    const S = 92, k = S * 0.29;
    for (let y = by0 - S; y < by1 + S; y += S) for (let x = bx0 - S / 2; x < bx1 + S; x += S) {
      g.beginPath();
      g.moveTo(x + k, y); g.lineTo(x + S - k, y); g.lineTo(x + S, y + k); g.lineTo(x + S, y + S - k);
      g.lineTo(x + S - k, y + S); g.lineTo(x + k, y + S); g.lineTo(x, y + S - k); g.lineTo(x, y + k); g.closePath(); g.stroke();
    }
  } else if (pattern === 'wanzi') {
    // 万字: continuous interlocking 卍
    const U = 84, a = U / 2;
    for (let y = by0 + a; y < by1 + U; y += U) for (let x = bx0 + a; x < bx1 + U; x += U) {
      L(x, y - a, x, y + a); L(x - a, y, x + a, y);
      L(x, y - a, x + a, y - a); L(x + a, y, x + a, y + a); L(x, y + a, x - a, y + a); L(x - a, y, x - a, y - a);
    }
  } else if (pattern === 'linghua') {
    // 正搭斜交 (三交) 菱花: vertical 棂条 crossed by two families at ±30°, all through the same nodes of a
    // triangular lattice; a ring-shaped 菱花 on every node
    const S = 60, a = (2 * S) / Math.sqrt(3), k = 1 / Math.sqrt(3), x00 = bx0 + S / 2;
    for (let x = x00; x < bx1; x += S) L(x, by0, x, by1);
    const c0 = by0 - x00 * k;
    for (let c = c0 - Math.ceil((bw * k + a) / a) * a; c < by1 + bw * k + a; c += a) { L(bx0, c + bx0 * k, bx1, c + bx1 * k); }
    const d0 = by0 + x00 * k;
    for (let d = d0 - Math.ceil((bw * k + a) / a) * a; d < by1 + bw * k * 2 + a; d += a) { L(bx0, d - bx0 * k, bx1, d - bx1 * k); }
    g.lineWidth = 6;
    for (let x = x00, i = 0; x < bx1; x += S, i++) for (let y = by0 + (i % 2) * a / 2; y < by1 + a; y += a) { g.beginPath(); g.arc(x, y, S * 0.27, 0, 7); g.stroke(); }
    g.lineWidth = BW;
  } else if (pattern === 'taofang') {
    // 套方: squares set inside squares on a lattice of plain 棂条
    const U = 92;
    for (let x = bx0 + U; x < bx1; x += U) L(x, by0, x, by1);
    for (let y = by0 + U; y < by1; y += U) L(bx0, y, bx1, y);
    for (let y = by0 + U; y < by1; y += U) for (let x = bx0 + U; x < bx1; x += U) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.strokeRect(-U * 0.3, -U * 0.3, U * 0.6, U * 0.6); g.restore(); }
  }
  g.restore();
  // 边梃 / 抹头 frame
  g.fillStyle = frame;
  g.fillRect(0, 0, CW, FR); g.fillRect(0, 0, FR, CH); g.fillRect(CW - FR, 0, FR, CH); g.fillRect(0, top, CW, CH - top);
  const bevel = (x0, y0, x1, y1, w = 3) => { // raised 线脚: light upper-left, dark lower-right
    g.lineWidth = w; g.strokeStyle = 'rgba(255,240,220,0.16)'; g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0); g.lineTo(x1, y0); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.38)'; g.beginPath(); g.moveTo(x1, y0); g.lineTo(x1, y1); g.lineTo(x0, y1); g.stroke();
  };
  bevel(FR - 2, FR - 2, CW - FR + 2, top + 2, 4);
  if (skirt) {
    const t1 = top + FR, t2 = t1 + 110, s1 = t2 + FR, s2 = CH - FR;
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(FR, t1, CW - 2 * FR, t2 - t1); g.fillRect(FR, s1, CW - 2 * FR, s2 - s1);
    bevel(FR, t1, CW - FR, t2); bevel(FR, s1, CW - FR, s2);
    bevel(FR + 22, t1 + 14, CW - FR - 22, t2 - 14, 2);       // 起线 on the 绦环板
    bevel(FR + 26, s1 + 26, CW - FR - 26, s2 - 26, 2);       // 起线 on the 裙板, plain field
  }
  ageCanvas(c, { desat: 0.3, dark: 0.85, soot: 0.12, flake: 0.12, seed: 49, sootTop: false });
  const t = tex(c, false); t.userData.paper = paper;
  return t;
}

// Beam paintings: hexi 和玺 (gold 圭线 + dragon roundels on blue/green), su 苏式 (包袱), xuanzi 旋子.
export function beamPaint(kind = 'su') {
  if (kind === 'su') return richBeamTexture();
  if (kind === 'xuanzi') return beamTexture();
  const [c, g] = canvas(1024, 96);
  g.fillStyle = '#3a5f9a'; g.fillRect(0, 0, 1024, 96);
  g.fillStyle = '#2f7a66'; g.fillRect(0, 0, 1024, 48);
  g.strokeStyle = '#d9bd62'; g.lineWidth = 5; g.fillStyle = '#d9bd62';
  // W-shaped 圭线光 dividing 箍头 / 藻头 / 枋心
  for (const x0 of [0, 1024]) {
    const s = x0 ? -1 : 1;
    g.beginPath(); g.moveTo(x0 + s * 30, 0); g.lineTo(x0 + s * 30, 96); g.stroke();
    g.beginPath(); g.moveTo(x0 + s * 170, 0); g.lineTo(x0 + s * 230, 48); g.lineTo(x0 + s * 170, 96); g.stroke();
    g.beginPath(); g.moveTo(x0 + s * 290, 0); g.lineTo(x0 + s * 350, 48); g.lineTo(x0 + s * 290, 96); g.stroke();
    // 藻头 dragon roundel
    g.beginPath(); g.arc(x0 + s * 100, 48, 26, 0, 7); g.stroke();
    for (let k = 0; k < 7; k++) { const a = k * 0.9; g.beginPath(); g.arc(x0 + s * 100 + Math.cos(a) * 14, 48 + Math.sin(a) * 14, 4, 0, 7); g.fill(); }
  }
  // 枋心: long gold dragon (abstract sinuous line with flames)
  g.lineWidth = 7; g.beginPath();
  for (let x = 360; x <= 664; x += 4) g.lineTo(x, 48 + Math.sin((x - 360) * 0.045) * 20);
  g.stroke();
  g.beginPath(); g.arc(380, 40, 12, 0, 7); g.fill();
  for (let x = 400; x < 660; x += 26) { g.beginPath(); g.moveTo(x, 48 + Math.sin((x - 360) * 0.045) * 20); g.lineTo(x + 6, 26 + Math.sin(x) * 6); g.lineTo(x + 12, 48 + Math.sin((x - 348) * 0.045) * 20); g.fill(); }
  g.fillStyle = '#d9bd62'; g.fillRect(0, 0, 1024, 4); g.fillRect(0, 92, 1024, 4);
  ageCanvas(c, { desat: 0.22, dark: 0.92, soot: 0.25, flake: 0.18, seed: 48, gold: 0.4 });
  return tex(c);
}

// Eave front: 勾头/滴水 row above, red 连檐 board, then blue/green painted 椽头 (rafter ends).
export function eaveTexture2(base = '#4a4f55') {
  const [c, g] = canvas(512, 128);
  g.fillStyle = '#2b2f33'; g.fillRect(0, 0, 512, 128);
  for (let x = 0; x < 512; x += 64) {
    g.fillStyle = base; g.beginPath(); g.arc(x + 16, 22, 15, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2; g.beginPath(); g.arc(x + 16, 22, 9, 0, 7); g.stroke();
    g.fillStyle = '#3a3e43'; g.beginPath(); g.moveTo(x + 34, 10); g.lineTo(x + 62, 10); g.lineTo(x + 48, 50); g.closePath(); g.fill();
  }
  g.fillStyle = '#8c323d'; g.fillRect(0, 56, 512, 18);        // 连檐 / 瓦口
  for (let x = 0; x < 512; x += 32) {                          // 飞椽头 (green) and 檐椽头 (blue)
    g.fillStyle = '#2f7a66'; g.fillRect(x + 6, 78, 18, 18);
    g.fillStyle = '#d9bd62'; g.fillRect(x + 12, 84, 6, 6);
    g.fillStyle = '#3a5f9a'; g.beginPath(); g.arc(x + 15, 112, 10, 0, 7); g.fill();
    g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(x + 15, 112, 4, 0, 7); g.fill();
  }
  ageCanvas(c, { desat: 0.25, dark: 0.9, soot: 0.22, seed: 45, gold: 0.5 });
  return tex(c);
}

// 山花: red gable with a gold 绶带 (ribbon-and-bow) motif.
export function shanhuaTexture() {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#8a2a1e'; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#d9ae4c'; g.lineWidth = 6; g.fillStyle = '#d9ae4c';
  g.beginPath(); g.arc(256, 150, 34, 0, 7); g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(256 + s * 34, 150); g.bezierCurveTo(256 + s * 120, 100, 256 + s * 160, 220, 256 + s * 240, 170); g.stroke();
    g.beginPath(); g.moveTo(256 + s * 30, 168); g.bezierCurveTo(256 + s * 90, 230, 256 + s * 150, 120, 256 + s * 210, 220); g.stroke();
  }
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.beginPath(); g.arc(256 + Math.cos(a) * 20, 150 + Math.sin(a) * 20, 4, 0, 7); g.fill(); }
  ageCanvas(c, { desat: 0.45, dark: 0.75, soot: 0.4, seed: 47 });
  return tex(c, false);
}

// Flagstone / cobble path for terrain blending (world mapped).
export function flagstoneTexture(seed = 31) {
  const N = makeNoise(seed);
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cells = Array.from({ length: 40 }, () => [r() * 256, r() * 256, 0.8 + r() * 0.35]);
  return fromPixels(256, 256, (x, y) => {
    let d1 = 1e9, d2 = 1e9, v = 1;
    for (const [cx, cy, cv] of cells) for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
      const d = Math.hypot(x - cx - ox, y - cy - oy);
      if (d < d1) { d2 = d1; d1 = d; v = cv; } else if (d < d2) d2 = d;
    }
    const joint = d2 - d1 < 3 ? 0.55 : 1;
    const k = joint * v * (0.92 + N(x / 12, y / 12, 3, 21.3) * 0.16);
    return [clamp255(178 * k), clamp255(172 * k), clamp255(160 * k)];
  });
}
