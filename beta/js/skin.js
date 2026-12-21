// skin.js — the 64x64 Minecraft skin image and its official UV layout.
// Everything that knows "which pixel belongs to which body part" lives here.

export const SIZE = 64;

// Official Minecraft 64x64 base-layer layout (classic / wide 4px arms).
// w = width, h = height, d = depth of each body-part box, in skin pixels.
// Each face entry is the top-left corner [x, y] of that face in the PNG.
export const PARTS = {
  head: { w: 8, h: 8,  d: 8, front: [8, 8],   back: [24, 8],  top: [8, 0],   bottom: [16, 0],  right: [0, 8],   left: [16, 8]  },
  body: { w: 8, h: 12, d: 4, front: [20, 20], back: [32, 20], top: [20, 16], bottom: [28, 16], right: [16, 20], left: [28, 20] },
  rarm: { w: 4, h: 12, d: 4, front: [44, 20], back: [52, 20], top: [44, 16], bottom: [48, 16], right: [40, 20], left: [48, 20] },
  larm: { w: 4, h: 12, d: 4, front: [36, 52], back: [44, 52], top: [36, 48], bottom: [40, 48], right: [32, 52], left: [40, 52] },
  rleg: { w: 4, h: 12, d: 4, front: [4, 20],  back: [12, 20], top: [4, 16],  bottom: [8, 16],  right: [0, 20],  left: [8, 20]  },
  lleg: { w: 4, h: 12, d: 4, front: [20, 52], back: [28, 52], top: [20, 48], bottom: [24, 48], right: [16, 52], left: [24, 52] }
};
// Official OUTER layer (hat, jacket, sleeves, trousers). Same sizes as PARTS,
// drawn slightly bigger around the body. Transparent pixels are allowed here —
// that is how helmets, hats, hair and jackets stick out.
export const OUTER = {
  head: { front: [40, 8],  back: [56, 8],  top: [40, 0],  bottom: [48, 0],  right: [32, 8],  left: [48, 8]  },
  body: { front: [20, 36], back: [32, 36], top: [20, 32], bottom: [28, 32], right: [16, 36], left: [28, 36] },
  rarm: { front: [44, 36], back: [52, 36], top: [44, 32], bottom: [48, 32], right: [40, 36], left: [48, 36] },
  larm: { front: [52, 52], back: [60, 52], top: [52, 48], bottom: [56, 48], right: [48, 52], left: [56, 52] },
  rleg: { front: [4, 36],  back: [12, 36], top: [4, 32],  bottom: [8, 32],  right: [0, 36],  left: [8, 36]  },
  lleg: { front: [4, 52],  back: [12, 52], top: [4, 48],  bottom: [8, 48],  right: [0, 52],  left: [8, 52]  }
};
export const PART_NAMES = Object.keys(PARTS);
export const FACES = ['front', 'back', 'top', 'bottom', 'right', 'left'];
export const SIDE_FACES = ['front', 'back', 'right', 'left'];

/** Rectangle {x, y, w, h} of one face of one part inside the 64x64 PNG.
 *  layer: 'base' (must be fully painted) or 'outer' (may be see-through). */
export function faceRect(part, face, layer = 'base') {
  const p = PARTS[part];
  const [x, y] = (layer === 'outer' ? OUTER[part] : p)[face];
  if (face === 'front' || face === 'back') return { x, y, w: p.w, h: p.h };
  if (face === 'top' || face === 'bottom') return { x, y, w: p.w, h: p.d };
  return { x, y, w: p.d, h: p.h };
}

/** Number of pixels in the whole base layer (must all be opaque for a valid skin). */
export function baseLayerPixelCount() {
  let n = 0;
  for (const part of PART_NAMES) for (const f of FACES) { const r = faceRect(part, f); n += r.w * r.h; }
  return n;
}

export function hexToRgba(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}
export function rgbaToHex(c) {
  return '#' + [c[0], c[1], c[2]].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/**
 * A Skin owns a 64x64 canvas (the real PNG) plus a fast pixel buffer.
 * Call commit() after changing pixels so the canvas (and 3D texture) update.
 */
export class Skin {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.image = this.ctx.createImageData(SIZE, SIZE);
    this.listeners = [];
  }

  get data() { return this.image.data; }

  getPx(x, y) {
    const i = (y * SIZE + x) * 4, d = this.image.data;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  }
  setPx(x, y, rgba) {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return false;
    const i = (y * SIZE + x) * 4, d = this.image.data;
    if (d[i] === rgba[0] && d[i + 1] === rgba[1] && d[i + 2] === rgba[2] && d[i + 3] === rgba[3]) return false;
    d[i] = rgba[0]; d[i + 1] = rgba[1]; d[i + 2] = rgba[2]; d[i + 3] = rgba[3];
    return true;
  }
  clear() { this.image.data.fill(0); }

  snapshot() { return new Uint8ClampedArray(this.image.data); }
  restore(snap) { this.image.data.set(snap); this.commit(); }

  /** Flood-fill same-coloured pixels, staying inside one face rectangle. */
  fillInRect(rect, x, y, rgba) {
    const target = this.getPx(x, y);
    const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
    if (same(target, rgba)) return false;
    const stack = [[x, y]];
    while (stack.length) {
      const [px, py] = stack.pop();
      if (px < rect.x || py < rect.y || px >= rect.x + rect.w || py >= rect.y + rect.h) continue;
      if (!same(this.getPx(px, py), target)) continue;
      this.setPx(px, py, rgba);
      stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
    }
    return true;
  }

  onChange(fn) { this.listeners.push(fn); }
  commit() {
    this.ctx.putImageData(this.image, 0, 0);
    for (const fn of this.listeners) fn();
  }

  toDataURL() { this.ctx.putImageData(this.image, 0, 0); return this.canvas.toDataURL('image/png'); }
  toBlob() {
    this.ctx.putImageData(this.image, 0, 0);
    return new Promise(res => this.canvas.toBlob(res, 'image/png'));
  }

  /** Load from a PNG data URL. Resolves true on success. */
  loadDataURL(url) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        this.ctx.clearRect(0, 0, SIZE, SIZE);
        this.ctx.drawImage(img, 0, 0);
        this.image = this.ctx.getImageData(0, 0, SIZE, SIZE);
        this.commit();
        resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

  /** How many base-layer pixels are not fully opaque (0 = valid for Minecraft). */
  countHoles() {
    let holes = 0;
    for (const part of PART_NAMES) for (const f of FACES) {
      const r = faceRect(part, f);
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (this.getPx(x, y)[3] !== 255) holes++;
    }
    return holes;
  }
}

/** Number of painted (non-transparent) pixels in the outer layer. */
export function countOuterPixels(skin) {
  let n = 0;
  for (const part of PART_NAMES) for (const f of FACES) {
    const r = faceRect(part, f, 'outer');
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (skin.getPx(x, y)[3] > 0) n++;
  }
  return n;
}

/** Draw a flat front (or back) picture of the character, 16x32 pixels, onto ctx.
 *  The outer layer (helmet, jacket…) is drawn on top of the base layer. */
export function drawFlat(ctx, source, side = 'front', dx = 0, dy = 0) {
  for (const layer of ['base', 'outer']) drawFlatLayer(ctx, source, side, dx, dy, layer);
}
function drawFlatLayer(ctx, source, side, dx, dy, layer) {
  const put = (part, face, x, y) => {
    const r = faceRect(part, face, layer);
    ctx.drawImage(source, r.x, r.y, r.w, r.h, dx + x, dy + y, r.w, r.h);
  };
  if (side === 'front') {
    put('head', 'front', 4, 0); put('body', 'front', 4, 8);
    put('rarm', 'front', 0, 8); put('larm', 'front', 12, 8);
    put('rleg', 'front', 4, 20); put('lleg', 'front', 8, 20);
  } else {
    put('head', 'back', 4, 0); put('body', 'back', 4, 8);
    put('larm', 'back', 0, 8); put('rarm', 'back', 12, 8);
    put('lleg', 'back', 4, 20); put('rleg', 'back', 8, 20);
  }
}

/* ---------------- Mirror painting ---------------- */
const MIRROR_PART = { head: 'head', body: 'body', rarm: 'larm', larm: 'rarm', rleg: 'lleg', lleg: 'rleg' };
const MIRROR_FACE = { front: 'front', back: 'back', top: 'top', bottom: 'bottom', right: 'left', left: 'right' };

/** The pixel on the other side of the character (left <-> right), for mirror painting.
 *  Works for every face: arms/legs swap, right/left faces swap, columns flip. */
export function mirrorPixel(part, face, x, y, layer = 'base') {
  const r = faceRect(part, face, layer);
  const mPart = MIRROR_PART[part], mFace = MIRROR_FACE[face];
  const m = faceRect(mPart, mFace, layer);
  return { part: mPart, face: mFace, x: m.x + (r.w - 1 - (x - r.x)), y: m.y + (y - r.y), rect: m, layer };
}

/** Composite front or back picture (base + outer layer) as a 16x32 canvas. */
export function flatCanvas(source, side) {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 32;
  drawFlat(c.getContext('2d'), source, side);
  return c;
}
