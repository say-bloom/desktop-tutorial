// export.js — big pictures made from a skin: a poster (to show / print / make
// stickers) and a bead plan (to build the character with fuse beads).
// Everything is drawn on this device; nothing is uploaded.

import { flatCanvas, rgbaToHex } from './skin.js';

/** Poster: the 3D character from the front and the back on a clean, light background. */
export function makePoster(skinCanvas, viewer) {
  let shots = viewer && viewer.ok ? [viewer.snapshot(25), viewer.snapshot(205)] : [];
  if (shots.some(s => !s)) shots = [];
  if (!shots.length) {
    // no 3D on this device: use big flat pictures instead
    shots = ['front', 'back'].map(side => scaleUp(flatCanvas(skinCanvas, side), 32));
  }
  const H = 1100, M = 90, GAP = 110;
  const sized = shots.map(s => ({ s, w: Math.round(s.width * H / s.height) }));
  const c = document.createElement('canvas');
  c.width = M * 2 + GAP + sized[0].w + sized[1].w;
  c.height = H + M * 2;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e9eff6';   // very light blue-grey, so white characters still show
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  let x = M;
  for (const { s, w } of sized) { ctx.drawImage(s, x, M, w, H); x += w + GAP; }
  return c;
}

function scaleUp(src, k) {
  const c = document.createElement('canvas');
  c.width = src.width * k; c.height = src.height * k;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Colours used in the flat front and back pictures, most-used first. */
export function beadColors(skinCanvas) {
  const sides = ['front', 'back'].map(side => {
    const d = flatCanvas(skinCanvas, side).getContext('2d').getImageData(0, 0, 16, 32).data;
    const px = [];
    for (let i = 0; i < d.length; i += 4) px.push(d[i + 3] < 128 ? null : rgbaToHex([d[i], d[i + 1], d[i + 2]]));
    return px;
  });
  const map = new Map();
  sides.forEach((px, s) => px.forEach(hex => {
    if (!hex) return;
    if (!map.has(hex)) map.set(hex, { hex, count: [0, 0] });
    map.get(hex).count[s]++;
  }));
  const list = [...map.values()].sort((a, b) => (b.count[0] + b.count[1]) - (a.count[0] + a.count[1]));
  list.forEach((e, i) => { e.n = i + 1; });
  return { sides, list };
}

const isDark = hex => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 140;
};

/** Bead plan: front and back as a numbered grid, plus how many beads of each colour. */
export function makeBeadPlan(skinCanvas) {
  const { sides, list } = beadColors(skinCanvas);
  const num = new Map(list.map(e => [e.hex, e.n]));
  const C = 36, M = 50, GAP = 80, HEAD = 80;
  const gridW = 16 * C, gridH = 32 * C;
  const COLS = 3, ROW = 58, colW = Math.floor((gridW * 2 + GAP) / COLS);
  const legendH = 90 + Math.ceil(list.length / COLS) * ROW;
  const c = document.createElement('canvas');
  c.width = M * 2 + gridW * 2 + GAP;
  c.height = M + HEAD + gridH + legendH + M;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const font = (px) => `800 ${px}px -apple-system, "Helvetica Neue", Arial, sans-serif`;

  ['FRONT', 'BACK'].forEach((label, s) => {
    const ox = M + s * (gridW + GAP), oy = M + HEAD;
    ctx.fillStyle = '#222';
    ctx.font = font(44);
    ctx.fillText(label, ox + gridW / 2, M + HEAD / 2 - 6);
    sides[s].forEach((hex, i) => {
      const x = ox + (i % 16) * C, y = oy + Math.floor(i / 16) * C;
      if (!hex) return;
      ctx.fillStyle = hex;
      ctx.fillRect(x, y, C, C);
      ctx.fillStyle = isDark(hex) ? '#ffffff' : '#000000';
      ctx.font = font(15);
      ctx.fillText(String(num.get(hex)), x + C / 2, y + C / 2 + 1);
    });
    // thin line around every bead, thick line every 4 beads (easier to count)
    for (let k = 0; k <= 16; k++) line(ctx, ox + k * C, oy, ox + k * C, oy + gridH, k % 4 ? 1 : 3);
    for (let k = 0; k <= 32; k++) line(ctx, ox, oy + k * C, ox + gridW, oy + k * C, k % 4 ? 1 : 3);
  });

  // legend: colour, its number, how many beads
  let ly = M + HEAD + gridH + 50;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#222';
  ctx.font = font(30);
  const total = list.reduce((t, e) => t + e.count[0] + e.count[1], 0);
  ctx.fillText(`Beads: ${total}   (front + back)`, M, ly);
  ly += 50;
  list.forEach((e, i) => {
    const x = M + (i % COLS) * colW, y = ly + Math.floor(i / COLS) * ROW;
    ctx.fillStyle = e.hex;
    ctx.fillRect(x, y - 21, 42, 42);
    ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.strokeRect(x, y - 21, 42, 42);
    ctx.fillStyle = isDark(e.hex) ? '#fff' : '#000';
    ctx.textAlign = 'center';
    ctx.font = font(17);
    ctx.fillText(String(e.n), x + 21, y + 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#222';
    ctx.font = font(22);
    ctx.fillText(`× ${e.count[0] + e.count[1]}`, x + 54, y);
    ctx.fillStyle = '#777';
    ctx.font = font(15);
    ctx.fillText(`${e.count[0]} + ${e.count[1]}`, x + 140, y + 1);
  });
  return c;
}

function line(ctx, x0, y0, x1, y1, w) {
  ctx.strokeStyle = w > 1 ? 'rgba(0,0,0,.65)' : 'rgba(0,0,0,.22)';
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}
