// templates.js — starter characters. Every template MUST fill all six faces of
// every body part so the skin has no see-through holes in Minecraft.
// To add a template: add an entry to TEMPLATES below (id, label, draw function).
// draw(t) paints the base layer (must be filled). Optional outer(o) paints the
// OUTER layer (helmets, hats, hair, jackets) — leave the rest see-through.

import { PARTS, FACES, SIDE_FACES, faceRect, hexToRgba } from './skin.js';

function painter(skin, layer = 'base') {
  const rect = (part, f, x, y, w, h, hex) => {
    const r = faceRect(part, f, layer), c = hexToRgba(hex);
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++)
        if (xx >= 0 && yy >= 0 && xx < r.w && yy < r.h) skin.setPx(r.x + xx, r.y + yy, c);
  };
  const px = (part, f, x, y, hex) => rect(part, f, x, y, 1, 1, hex);
  const fillFace = (part, f, hex) => { const r = faceRect(part, f, layer); rect(part, f, 0, 0, r.w, r.h, hex); };
  const fillPart = (part, hex) => FACES.forEach(f => fillFace(part, f, hex));
  // horizontal band (rows y0..y1) wrapping around the 4 side faces
  const band = (part, y0, y1, hex) => SIDE_FACES.forEach(f => { const r = faceRect(part, f, layer); rect(part, f, 0, y0, r.w, y1 - y0 + 1, hex); });
  return { rect, px, fillFace, fillPart, band };
}

export const TEMPLATES = [
  {
    id: 'miner', label: 'Miner',
    draw(t) {
      const SKIN = '#C68E6A', HAIR = '#3B2614', SHIRT = '#00A8A8', PANTS = '#3A3A99', SHOE = '#6E6E6E';
      t.fillPart('head', SKIN);
      t.fillFace('head', 'top', HAIR);
      t.band('head', 0, 1, HAIR);
      t.rect('head', 'back', 0, 0, 8, 7, HAIR);
      t.rect('head', 'right', 0, 0, 8, 3, HAIR); t.rect('head', 'right', 5, 3, 3, 2, HAIR);
      t.rect('head', 'left', 0, 0, 8, 3, HAIR);  t.rect('head', 'left', 0, 3, 3, 2, HAIR);
      t.px('head', 'front', 0, 2, HAIR); t.px('head', 'front', 7, 2, HAIR);
      t.px('head', 'front', 1, 4, '#FFFFFF'); t.px('head', 'front', 2, 4, '#4B5BC0');
      t.px('head', 'front', 5, 4, '#4B5BC0'); t.px('head', 'front', 6, 4, '#FFFFFF');
      t.rect('head', 'front', 3, 5, 2, 1, '#9A6447');
      t.rect('head', 'front', 2, 6, 4, 1, '#5A3420');
      t.rect('head', 'front', 1, 7, 6, 1, '#8A5A3C');
      t.fillPart('body', SHIRT);
      t.rect('body', 'front', 2, 0, 4, 2, SKIN);
      t.band('body', 11, 11, PANTS);
      t.fillFace('body', 'bottom', PANTS);
      for (const a of ['rarm', 'larm']) { t.fillPart(a, SKIN); t.band(a, 0, 3, SHIRT); t.fillFace(a, 'top', SHIRT); }
      for (const l of ['rleg', 'lleg']) { t.fillPart(l, PANTS); t.band(l, 10, 11, SHOE); t.fillFace(l, 'bottom', SHOE); }
    },
    outer(o) {
      const HAIR = '#3B2614';
      o.fillFace('head', 'top', HAIR);          // messy hair sticking up
      o.rect('head', 'front', 0, 0, 8, 1, HAIR);
      o.px('head', 'front', 2, 1, HAIR); o.px('head', 'front', 5, 1, HAIR);
      o.rect('head', 'back', 0, 0, 8, 3, HAIR);
      o.rect('head', 'right', 0, 0, 8, 1, HAIR); o.rect('head', 'left', 0, 0, 8, 1, HAIR);
    }
  },
  {
    id: 'ninja', label: 'Ninja',
    draw(t) {
      const BLK = '#1E1E26', DK = '#34343F', SKIN = '#E0AC88', RED = '#E63946', STEEL = '#B8C0C8';
      t.fillPart('head', BLK);
      t.band('head', 1, 1, RED);
      t.rect('head', 'front', 1, 3, 6, 2, SKIN);
      t.px('head', 'front', 2, 3, '#111111'); t.px('head', 'front', 5, 3, '#111111');
      t.px('head', 'front', 2, 4, '#FFFFFF'); t.px('head', 'front', 5, 4, '#FFFFFF');
      t.rect('head', 'back', 3, 2, 2, 3, RED);
      t.fillPart('body', BLK);
      t.band('body', 7, 8, RED);
      for (let i = 0; i < 7; i++) t.px('body', 'front', 7 - i, i, DK);
      for (let j = 0; j < 9; j++) t.px('body', 'back', 1 + Math.floor(j * 0.7), j, STEEL);
      t.px('body', 'back', 0, 0, '#8B5A2B'); t.px('body', 'back', 1, 0, '#8B5A2B');
      for (const a of ['rarm', 'larm']) { t.fillPart(a, BLK); t.band(a, 9, 10, DK); t.band(a, 11, 11, SKIN); t.fillFace(a, 'bottom', SKIN); }
      for (const l of ['rleg', 'lleg']) { t.fillPart(l, BLK); t.band(l, 6, 6, DK); t.band(l, 11, 11, DK); t.fillFace(l, 'bottom', DK); }
    },
    outer(o) {
      const RED = '#E63946', DKRED = '#A4161A';
      o.band('head', 1, 2, RED);                 // headband that sticks out
      o.rect('head', 'back', 3, 3, 2, 3, DKRED); // knot tails
      o.px('head', 'back', 2, 5, DKRED); o.px('head', 'back', 5, 5, DKRED);
      o.band('body', 7, 8, RED);                 // belt
    }
  },
  {
    id: 'knight', label: 'Knight',
    draw(t) {
      const SIL = '#A9B1BA', DARK = '#5E6670', SLIT = '#22262C', BLUE = '#2A4FB8', GOLD = '#F2C230', RED = '#D62828', BROWN = '#6B4423';
      t.fillPart('head', SIL);
      t.rect('head', 'top', 3, 0, 2, 8, RED);
      t.band('head', 0, 0, DARK);
      t.rect('head', 'front', 1, 3, 6, 1, SLIT);
      t.rect('head', 'front', 3, 5, 2, 2, SLIT);
      t.rect('head', 'front', 3, 1, 2, 2, DARK);
      t.band('head', 7, 7, DARK);
      t.fillPart('body', SIL);
      t.rect('body', 'front', 1, 0, 6, 12, BLUE);
      t.rect('body', 'front', 3, 2, 2, 7, GOLD);
      t.rect('body', 'front', 1, 4, 6, 2, GOLD);
      t.rect('body', 'back', 1, 0, 6, 12, BLUE);
      t.band('body', 10, 10, BROWN);
      t.px('body', 'front', 3, 10, GOLD); t.px('body', 'front', 4, 10, GOLD);
      for (const a of ['rarm', 'larm']) { t.fillPart(a, SIL); t.band(a, 0, 1, DARK); t.fillFace(a, 'top', DARK); t.band(a, 9, 11, DARK); t.fillFace(a, 'bottom', DARK); }
      for (const l of ['rleg', 'lleg']) { t.fillPart(l, SIL); t.band(l, 5, 5, DARK); t.band(l, 10, 11, DARK); t.fillFace(l, 'bottom', DARK); }
    },
    outer(o) {
      const SIL = '#C3CAD2', DARK = '#5E6670', RED = '#D62828';
      // Helmet: covers top, back and sides, with an opening in front for the face.
      o.fillFace('head', 'top', SIL);
      o.rect('head', 'top', 3, 0, 2, 8, RED);   // plume
      o.fillFace('head', 'back', SIL); o.fillFace('head', 'right', SIL); o.fillFace('head', 'left', SIL);
      o.band('head', 7, 7, DARK);
      o.rect('head', 'front', 0, 0, 8, 3, SIL);
      o.rect('head', 'front', 0, 3, 1, 5, SIL); o.rect('head', 'front', 7, 3, 1, 5, SIL);
      o.rect('head', 'front', 0, 2, 8, 1, DARK);
      // Shoulder plates
      for (const a of ['rarm', 'larm']) { o.fillFace(a, 'top', SIL); o.band(a, 0, 2, SIL); o.band(a, 2, 2, DARK); }
    }
  },
  {
    id: 'blank', label: 'Blank',
    draw(t) { for (const p of Object.keys(PARTS)) t.fillPart(p, '#FFFFFF'); }
  }
];

/** Wipe the skin and draw a template onto it. */
export function applyTemplate(skin, id) {
  const tpl = TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
  skin.clear();
  tpl.draw(painter(skin, 'base'));
  if (tpl.outer) tpl.outer(painter(skin, 'outer'));
  skin.commit();
}
