// main.js — wires the pieces together: skin + 3D viewer + tools + gallery + save.

import { Skin, hexToRgba, rgbaToHex, drawFlat, mirrorPixel } from './skin.js';
import { makePoster, makeBeadPlan } from './export.js';
import { TEMPLATES, applyTemplate } from './templates.js';
import { History } from './history.js';
import { Gallery, CHANNEL, FORMAT_VERSION, requestPersistentStorage } from './storage.js';
import { Viewer } from './viewer3d.js';

export const APP_VERSION = '1.2.0';   // also bump VERSION in sw.js when you release

// 24 main colours (3 columns x 8 rows). Tapping one also shows 7 lighter/darker shades.
const PALETTE = ['#FFFFFF', '#9E9E9E', '#111111',
                 '#E63946', '#FF8C1A', '#FFD60A',
                 '#7CE03C', '#1E9E3A', '#0F5132',
                 '#14B8A6', '#21C7D9', '#5AB4FF',
                 '#2F5BEA', '#1E2A78', '#8E44D9',
                 '#D63CC8', '#FF6FB5', '#FFB4C8',
                 '#7A4A24', '#C69C6D', '#F2C230',
                 '#F6D3B3', '#E0AC88', '#8D5A3B'];

const $ = id => document.getElementById(id);

const state = { tool: 'paint', color: PALETTE[3], family: PALETTE[3], layer: 'base', deleteMode: false, mirror: false };
const CLEAR = [0, 0, 0, 0];   // the eraser paints see-through (Armor layer only)
const skin = new Skin();
const history = new History(skin);
const gallery = new Gallery().load();
requestPersistentStorage();

/* ================= Painting (called by the 3D viewer) ================= */
let stroke = null;
const viewer = new Viewer($('view3d'), skin, {
  strokeStart(hit) {
    if (state.tool === 'pick') {
      const c = skin.getPx(hit.x, hit.y);
      if (c[3] > 0) setColor(rgbaToHex(c), rgbaToHex(c));
      setTool('paint');
      return;
    }
    history.record();
    const rgba = brushColor();
    let changed;
    if (state.tool === 'fill') {
      changed = skin.fillInRect(hit.rect, hit.x, hit.y, rgba);
      const m = mirrorOf(hit);
      if (m) changed = skin.fillInRect(m.rect, m.x, m.y, rgba) || changed;
      finishChange(changed);
      return;
    }
    changed = paintPx(hit, rgba);
    stroke = { changed };
    if (changed) skin.commit();
  },
  strokeMove(hits) {
    if (!stroke) return;
    const rgba = brushColor();
    let changed = false;
    for (const h of hits) changed = paintPx(h, rgba) || changed;
    if (changed) { stroke.changed = true; skin.commit(); }
  },
  strokeEnd() {
    if (!stroke) return;
    finishChange(stroke.changed);
    stroke = null;
  }
});

/** Paint one pixel (and its twin on the other side when Mirror is on). */
function paintPx(hit, rgba) {
  let changed = skin.setPx(hit.x, hit.y, rgba);
  const m = mirrorOf(hit);
  if (m) changed = skin.setPx(m.x, m.y, rgba) || changed;
  return changed;
}
function mirrorOf(hit) {
  return state.mirror ? mirrorPixel(hit.part, hit.face, hit.x, hit.y, hit.layer) : null;
}

function brushColor() {
  return state.tool === 'erase' && state.layer === 'outer' ? CLEAR : hexToRgba(state.color);
}

function finishChange(changed) {
  if (!changed) { history.dropLast(); return; }
  skin.commit();
  scheduleSave();
}

/* ================= Autosave ================= */
let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}
function saveNow() {
  clearTimeout(saveTimer);
  if (!gallery.current) return;
  if (!gallery.updateCurrent(skin.toDataURL()) || !gallery.storageOk) toast('⚠️ Could not save. Ask a grown-up.');
}

/* ================= Tools, zoom, turning ================= */
function setTool(tool) {
  if (tool === 'erase' && state.layer !== 'outer') tool = 'paint';   // never punch holes in the skin
  state.tool = tool;
  document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
}
document.querySelectorAll('.tool').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));

document.querySelectorAll('.zoom').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.zoom').forEach(z => z.classList.toggle('on', z === b));
  viewer.setView(b.dataset.view);
}));
/* ---- Skin / Armor layer ---- */
function setLayer(layer) {
  state.layer = layer;
  viewer.setLayer(layer);
  document.querySelectorAll('.layer').forEach(b => b.classList.toggle('on', b.dataset.layer === layer));
  document.body.classList.toggle('armor', layer === 'outer');
  // Erase keeps its place (just invisible) in Skin mode, so the layout never jumps.
  document.querySelector('.tool[data-tool="erase"]').classList.toggle('reserved', layer !== 'outer');
  if (layer !== 'outer' && state.tool === 'erase') setTool('paint');
}
document.querySelectorAll('.layer').forEach(b => b.addEventListener('click', () => {
  if (state.layer === b.dataset.layer) return;
  setLayer(b.dataset.layer);
  toast(b.dataset.layer === 'outer' ? '🪖 Armor: paint hats, helmets and jackets!' : '👤 Skin');
}));

/* ---- Mirror: paint both sides at once ---- */
function setMirror(on) {
  state.mirror = on;
  $('mirrorBtn').classList.toggle('on', on);
  $('mirrorBtn').setAttribute('aria-pressed', String(on));
}
$('mirrorBtn').addEventListener('click', () => {
  setMirror(!state.mirror);
  toast(state.mirror ? '🪞 Mirror on: both sides paint together!' : '🪞 Mirror off');
});

$('turnL').addEventListener('click', () => viewer.turn(-90));
$('turnR').addEventListener('click', () => viewer.turn(90));

/* ================= Colours ================= */
function hexToRgb(hex) { const c = hexToRgba(hex); return [c[0], c[1], c[2]]; }
function rgbToHex(rgb) { return rgbaToHex([...rgb, 255]); }
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** 7 shades from light to dark, with the colour itself in the middle. */
export function shadesOf(hex) {
  const rgb = hexToRgb(hex);
  const max = Math.max(...rgb), min = Math.min(...rgb);
  if (max - min < 24) {   // white / grey / black: show a grey ramp instead
    return ['#FFFFFF', '#DADADA', '#B4B4B4', '#8E8E8E', '#686868', '#3E3E3E', '#111111'];
  }
  const white = [255, 255, 255], black = [0, 0, 0];
  return [mix(rgb, white, 0.66), mix(rgb, white, 0.44), mix(rgb, white, 0.22), rgb,
          mix(rgb, black, 0.25), mix(rgb, black, 0.45), mix(rgb, black, 0.65)].map(rgbToHex);
}

const swatches = PALETTE.map(hex => {
  const s = document.createElement('button');
  s.className = 'swatch';
  s.style.background = hex;
  s.setAttribute('aria-label', 'Color ' + hex);
  s.addEventListener('click', () => {
    setColor(hex, hex);
    if (state.tool === 'pick' || state.tool === 'erase') setTool('paint');
  });
  $('palette').appendChild(s);
  return { hex, el: s };
});

function renderShades() {
  const box = $('shades');
  box.innerHTML = '';
  for (const hex of shadesOf(state.family)) {
    const b = document.createElement('button');
    b.className = 'shade' + (hex === state.color ? ' on' : '');
    b.style.background = hex;
    b.setAttribute('aria-label', 'Shade ' + hex);
    b.addEventListener('click', () => {
      setColor(hex);
      if (state.tool === 'pick' || state.tool === 'erase') setTool('paint');
    });
    box.appendChild(b);
  }
}

/** Choose the paint colour. family = which main colour the shade column shows. */
function setColor(hex, family) {
  state.color = hex;
  if (family) state.family = family;
  $('currentColor').style.background = hex;
  swatches.forEach(s => s.el.classList.toggle('on', s.hex === state.family));
  renderShades();
}
setColor(state.color, state.family);

/* ================= Undo / Redo ================= */
function refreshUndo() {
  $('undoBtn').disabled = !history.canUndo;
  $('redoBtn').disabled = !history.canRedo;
}
history.onChange(refreshUndo);
$('undoBtn').addEventListener('click', () => { if (history.undo()) scheduleSave(); });
$('redoBtn').addEventListener('click', () => { if (history.redo()) scheduleSave(); });
refreshUndo();

/* ================= Gallery ("My Skins") ================= */
function thumb(png, canvasEl) {
  const img = new Image();
  img.onload = () => {
    const ctx = canvasEl.getContext('2d');
    ctx.clearRect(0, 0, 16, 32);
    drawFlat(ctx, img, 'front');
  };
  img.src = png;
}
function makeCanvas() { const c = document.createElement('canvas'); c.width = 16; c.height = 32; return c; }

function renderGallery() {
  const tl = $('templateList');
  if (!tl.childElementCount) {
    const tmp = new Skin();
    for (const t of TEMPLATES) {
      applyTemplate(tmp, t.id);
      const b = document.createElement('button');
      b.className = 'cardBtn';
      const c = makeCanvas();
      thumb(tmp.toDataURL(), c);
      b.append(c, Object.assign(document.createElement('span'), { textContent: t.label }),
               Object.assign(document.createElement('span'), { className: 'plus', textContent: '➕' }));
      b.addEventListener('click', () => newFromTemplate(t.id));
      tl.appendChild(b);
    }
  }
  const list = $('skinList');
  list.innerHTML = '';
  const skins = gallery.list();
  $('noSkins').hidden = skins.length > 0;
  $('galleryClose').hidden = !gallery.current;
  for (const s of skins) {
    const b = document.createElement('button');
    b.className = 'cardBtn' + (gallery.current && s.id === gallery.current.id ? ' current' : '');
    const c = makeCanvas();
    thumb(s.png, c);
    b.appendChild(c);
    if (state.deleteMode) {
      b.appendChild(Object.assign(document.createElement('span'), { className: 'del', textContent: '✖' }));
      b.addEventListener('click', () => {
        if (!confirm('Delete this skin? This cannot be undone.')) return;
        gallery.remove(s.id);
        if (gallery.current) openSkin(gallery.current); else { skin.clear(); skin.commit(); history.reset(); }
        renderGallery();
      });
    } else {
      b.addEventListener('click', () => { openSkin(s); closeGallery(); });
    }
    list.appendChild(b);
  }
}
function openGallery() { saveNow(); renderGallery(); $('gallery').hidden = false; }
function closeGallery() {
  if (!gallery.current) return;
  state.deleteMode = false;
  $('deleteModeBtn').textContent = '🗑️ Delete skins…';
  $('gallery').hidden = true;
}
$('galleryBtn').addEventListener('click', openGallery);
$('galleryClose').addEventListener('click', closeGallery);

async function openSkin(entry) {
  gallery.select(entry.id);
  await skin.loadDataURL(entry.png);
  history.reset();
  resetZoomButtons();
}
function resetZoomButtons() {
  viewer.resetView();
  document.querySelectorAll('.zoom').forEach(z => z.classList.toggle('on', z.dataset.view === 'all'));
}
function newFromTemplate(id) {
  saveNow();
  applyTemplate(skin, id);
  gallery.add(skin.toDataURL());
  history.reset();
  resetZoomButtons();
  state.deleteMode = false;
  $('gallery').hidden = true;
  toast('✨ New skin!');
}

/* ================= Grown-ups ================= */
(function holdToOpen() {
  const btn = $('grownBtn'), fill = btn.querySelector('.fill');
  let timer = null, start = 0, raf = 0;
  const HOLD = 2000;
  const stop = () => { clearTimeout(timer); cancelAnimationFrame(raf); fill.style.width = '0'; };
  const anim = () => { fill.style.width = Math.min(100, (Date.now() - start) / HOLD * 100) + '%'; raf = requestAnimationFrame(anim); };
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); start = Date.now(); anim();
    timer = setTimeout(() => { stop(); $('grownups').hidden = false; }, HOLD);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
  btn.addEventListener('contextmenu', e => e.preventDefault());
})();
$('grownClose').addEventListener('click', () => { $('grownups').hidden = true; });
$('versionInfo').textContent = `Version ${APP_VERSION} (${CHANNEL}) · data format ${FORMAT_VERSION}`;

$('deleteModeBtn').addEventListener('click', () => {
  state.deleteMode = !state.deleteMode;
  $('deleteModeBtn').textContent = state.deleteMode ? '✅ Stop deleting' : '🗑️ Delete skins…';
  $('grownups').hidden = true;
  renderGallery();
});

$('backupBtn').addEventListener('click', async () => {
  saveNow();
  const name = 'skin-maker-backup-' + new Date().toLocaleDateString('en-CA') + '.json';
  const file = new File([gallery.exportJSON()], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { /* cancelled */ }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
$('restoreInput').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const n = gallery.importJSON(await f.text());
  toast(n ? `Added ${n} skin${n > 1 ? 's' : ''}` : 'No new skins in that file');
  renderGallery();
});

/* ================= Save to Photos ================= */
let shareFile = null;
$('saveBtn').addEventListener('click', async () => {
  saveNow();
  for (const [id, side] of [['saveFront', 'front'], ['saveBack', 'back']]) {
    const ctx = $(id).getContext('2d');
    ctx.clearRect(0, 0, 16, 32);
    drawFlat(ctx, skin.canvas, side);
  }
  const blob = await skin.toBlob();
  shareFile = new File([blob], 'my-skin.png', { type: 'image/png' });
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [shareFile] }));
  $('shareBtn').hidden = !canShare;
  $('pressHold').hidden = canShare;
  $('skinImg').src = skin.toDataURL();
  $('saveModal').hidden = false;
});
$('shareBtn').addEventListener('click', async () => {
  try { await navigator.share({ files: [shareFile] }); }
  catch (e) {
    if (e && e.name === 'AbortError') return;   // child closed the share sheet
    $('shareBtn').hidden = true; $('pressHold').hidden = false;  // fall back to press-and-hold
  }
});
$('saveClose').addEventListener('click', () => { $('saveModal').hidden = true; });

/* ================= Poster and bead plan ================= */
let exportFile = null;
async function showExport(kind) {
  const isPoster = kind === 'poster';
  const canvas = isPoster ? makePoster(skin.canvas, viewer) : makeBeadPlan(skin.canvas);
  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
  exportFile = new File([blob], isPoster ? 'my-character-poster.png' : 'my-character-beads.png', { type: 'image/png' });
  $('exportTitle').textContent = isPoster ? '🖼️ Poster' : '🧩 Beads';
  $('exportNote').textContent = isPoster
    ? 'Grown-ups: a big picture of the character, front and back. Good for printing or stickers.'
    : 'Grown-ups: a fuse-bead pattern. Each number is one colour; the list shows how many beads you need.';
  const img = $('exportImg');
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(blob);
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [exportFile] }));
  $('exportShare').hidden = !canShare;
  $('exportHold').hidden = canShare;
  $('exportModal').hidden = false;
}
$('posterBtn').addEventListener('click', () => showExport('poster'));
$('beadsBtn').addEventListener('click', () => showExport('beads'));
$('exportShare').addEventListener('click', async () => {
  try { await navigator.share({ files: [exportFile] }); }
  catch (e) {
    if (e && e.name === 'AbortError') return;
    $('exportShare').hidden = true; $('exportHold').hidden = false;
  }
});
$('exportClose').addEventListener('click', () => { $('exportModal').hidden = true; });

/* ================= Little helpers ================= */
let toastTimer = null;
function toast(text) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}
// Keep the page itself from scrolling / zooming on iPad (scrollable screens excepted).
document.addEventListener('touchmove', e => {
  if (!e.target.closest('.screen, .modal .card')) e.preventDefault();
}, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });

if (CHANNEL === 'beta') {
  $('betaBadge').hidden = false;
  document.title = 'Skin Maker BETA';
  document.querySelector('meta[name="apple-mobile-web-app-title"]').content = 'Skin BETA';
}
if (gallery.readOnly) toast('⚠️ Made by a newer version. Changes will not be saved.');

/* ================= Offline support ================= */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* not allowed here: fine */ });
}

/* ================= Start ================= */
(async function start() {
  if (gallery.current) await openSkin(gallery.current);
  else openGallery();
  // Hook for automated tests (tests/check.cjs). Harmless for users.
  window.__psm = { skin, viewer, gallery, history, state, setTool, setColor, setLayer, setMirror, shadesOf, showExport, newFromTemplate, saveNow, ready: true };
})();
