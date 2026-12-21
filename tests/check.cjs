// tests/check.cjs — automated checks. Run:  bash tests/run.sh   (or: node tests/check.cjs <url>)
// Fails (exit code 1) if anything that would hurt the child or break the skin goes wrong.
const { chromium, devices } = require('playwright');

const BASE = process.argv[2] || 'http://127.0.0.1:8123/beta/';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if (!cond) failures++; };

(async () => {
  const browser = await chromium.launch();
  for (const dev of ['iPad Pro 11 landscape', 'iPad Pro 11']) {
    console.log(`\n== ${dev} ==`);
    const page = await browser.newPage({ ...devices[dev] });
    const errors = [], external = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !u.protocol.startsWith('data') && u.protocol !== 'blob:') external.push(r.url()); });

    // Simulate data saved by the very first version (format 0) to test migration.
    await page.goto(BASE + 'index.html');
    await page.evaluate(() => {
      localStorage.clear();
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'); x.fillStyle = '#ff0000'; x.fillRect(0, 0, 64, 64);
      localStorage.setItem('pixelSkinMaker.skin', c.toDataURL());
    });
    await page.reload();
    await page.waitForFunction(() => window.__psm && window.__psm.ready);
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => __psm.gallery.skins.length === 1 && __psm.skin.getPx(8, 8)[0] === 255), 'old (v0) drawing is migrated into the gallery');

    // Every template must give a valid skin: 64x64, no holes in the base layer.
    for (const id of ['miner', 'ninja', 'knight', 'blank']) {
      const r = await page.evaluate(id => { __psm.newFromTemplate(id); return { holes: __psm.skin.countHoles(), w: __psm.skin.canvas.width, h: __psm.skin.canvas.height }; }, id);
      ok(r.holes === 0 && r.w === 64 && r.h === 64, `template ${id}: 64x64, no holes`);
    }
    ok(await page.evaluate(() => __psm.gallery.skins.length === 5), 'templates create NEW skins (old one kept)');

    // Paint directly on the 3D character by tapping its body front.
    await page.evaluate(() => { __psm.newFromTemplate('blank'); __psm.setColor('#E63946'); __psm.setTool('paint'); });
    await page.waitForTimeout(600);
    let pt = await page.evaluate(() => __psm.viewer.screenPointOf('body', 'front'));
    await page.mouse.click(pt.x, pt.y);
    const painted = await page.evaluate(() => { let n = 0; const d = __psm.skin.data; for (let i = 0; i < d.length; i += 4) if (d[i] === 0xE6 && d[i + 1] === 0x39) n++; return n; });
    ok(painted === 1, 'tap on 3D body paints exactly one pixel');

    // Drag across the body paints a line.
    await page.mouse.move(pt.x - 30, pt.y); await page.mouse.down();
    await page.mouse.move(pt.x + 30, pt.y + 10, { steps: 12 }); await page.mouse.up();
    const after = await page.evaluate(() => { let n = 0; const d = __psm.skin.data; for (let i = 0; i < d.length; i += 4) if (d[i] === 0xE6 && d[i + 1] === 0x39) n++; return n; });
    ok(after > 3, `drag paints a line (${after} px)`);

    // Undo / redo
    await page.click('#undoBtn');
    ok(await page.evaluate(() => { let n = 0; const d = __psm.skin.data; for (let i = 0; i < d.length; i += 4) if (d[i] === 0xE6 && d[i + 1] === 0x39) n++; return n; }) === 1, 'Undo removes the last stroke');
    await page.click('#redoBtn');
    ok(await page.evaluate(() => { let n = 0; const d = __psm.skin.data; for (let i = 0; i < d.length; i += 4) if (d[i] === 0xE6 && d[i + 1] === 0x39) n++; return n; }) === after, 'Redo brings it back');

    // Drag on the empty sky turns the character, and paints nothing.
    const yaw0 = await page.evaluate(() => __psm.viewer.cam.yaw);
    const box = await page.locator('#view3d').boundingBox();
    await page.mouse.move(box.x + 30, box.y + box.height * 0.45); await page.mouse.down();
    await page.mouse.move(box.x + 230, box.y + box.height * 0.45 + 20, { steps: 8 }); await page.mouse.up();
    ok(await page.evaluate(y => Math.abs(__psm.viewer.cam.yaw - y) > 20, yaw0), 'drag on sky turns the character');

    // Turn to the back and paint it.
    await page.evaluate(() => { __psm.viewer.cam.yaw = __psm.viewer.goal.yaw = 180; __psm.setColor('#2F5BEA'); });
    await page.waitForTimeout(200);
    pt = await page.evaluate(() => __psm.viewer.screenPointOf('body', 'back'));
    await page.mouse.click(pt.x, pt.y);
    ok(await page.evaluate(() => { const r = [32, 20, 8, 12]; for (let y = r[1]; y < r[1] + r[3]; y++) for (let x = r[0]; x < r[0] + r[2]; x++) { const c = __psm.skin.getPx(x, y); if (c[2] === 0xEA && c[0] === 0x2F) return true; } return false; }), 'painting the 3D back writes into the official body-back area');

    // Fill tool fills one face only.
    await page.evaluate(() => { __psm.viewer.cam.yaw = __psm.viewer.goal.yaw = 0; __psm.setTool('fill'); __psm.setColor('#7CE03C'); });
    await page.waitForTimeout(200);
    pt = await page.evaluate(() => __psm.viewer.screenPointOf('head', 'front'));
    await page.mouse.click(pt.x, pt.y);
    ok(await page.evaluate(() => { let n = 0; for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) if (__psm.skin.getPx(x, y)[1] === 0xE0) n++; return n === 64 && __psm.skin.getPx(0, 8)[1] !== 0xE0; }), 'Fill paints the whole head front and nothing else');

    // ---- Armor (outer layer) ----
    const outerCount = (x0, y0, w, h) => page.evaluate(([x0, y0, w, h]) => { let n = 0; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (__psm.skin.getPx(x, y)[3] > 0) n++; return n; }, [x0, y0, w, h]);
    await page.evaluate(() => __psm.newFromTemplate('knight'));
    ok(await outerCount(40, 0, 24, 16) > 50, 'Knight template has a helmet on the outer layer');
    await page.evaluate(() => __psm.newFromTemplate('blank'));
    ok(await outerCount(40, 8, 8, 8) === 0, 'Blank template has an empty outer layer');
    ok(await page.isHidden('.tool[data-tool="erase"]'), 'Erase is hidden in Skin mode (no holes possible)');
    await page.click('.layer[data-layer="outer"]');
    await page.evaluate(() => { __psm.viewer.cam.yaw = __psm.viewer.goal.yaw = 0; __psm.setTool('paint'); __psm.setColor('#8E44D9', '#8E44D9'); });
    await page.waitForTimeout(900);   // let the camera finish moving
    pt = await page.evaluate(() => __psm.viewer.screenPointOf('head', 'front'));
    await page.mouse.click(pt.x, pt.y);
    ok(await outerCount(40, 8, 8, 8) === 1, 'Armor mode paints the hat layer (outer head front)');
    ok(await page.evaluate(() => { for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) { const c = __psm.skin.getPx(x, y); if (c[0] === 0x8E && c[1] === 0x44) return false; } return true; }), '...and leaves the face underneath untouched');
    ok(await page.isVisible('.tool[data-tool="erase"]'), 'Erase appears in Armor mode');
    await page.click('.tool[data-tool="erase"]');
    pt = await page.evaluate(() => __psm.viewer.screenPointOf('head', 'front'));
    await page.mouse.click(pt.x, pt.y);
    ok(await outerCount(40, 8, 8, 8) === 0, 'Erase makes the armor pixel see-through again');
    await page.click('.layer[data-layer="base"]');
    ok(await page.evaluate(() => __psm.state.tool !== 'erase') && await page.isHidden('.tool[data-tool="erase"]'), 'back to Skin mode switches the eraser off');
    ok(await page.evaluate(() => __psm.skin.countHoles() === 0), 'skin still has no holes after using Armor + Erase');

    // ---- Colour shades ----
    await page.click('.swatch[aria-label="Color #2F5BEA"]');
    ok(await page.locator('#shades .shade').count() === 7, 'tapping a colour shows 7 shades');
    const lightest = await page.evaluate(() => __psm.shadesOf('#2F5BEA')[0]);
    await page.locator('#shades .shade').first().click();
    ok(await page.evaluate(l => __psm.state.color === l, lightest), 'tapping a shade picks that shade');
    ok(await page.locator('#palette .swatch').count() === 24, '24 main colours');

    // ---- Mirror painting ----
    ok(await page.evaluate(async () => {
      const { mirrorPixel, faceRect, PART_NAMES, FACES } = await import('./js/skin.js');
      for (const layer of ['base', 'outer']) for (const part of PART_NAMES) for (const face of FACES) {
        const r = faceRect(part, face, layer);
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
          const m = mirrorPixel(part, face, x, y, layer);
          const mr = m.rect;
          if (m.x < mr.x || m.y < mr.y || m.x >= mr.x + mr.w || m.y >= mr.y + mr.h) return false;
          const back = mirrorPixel(m.part, m.face, m.x, m.y, layer);
          if (back.x !== x || back.y !== y) return false;
        }
      }
      return true;
    }), 'mirror map: every pixel has a twin inside the right face, and mirroring twice gives it back');
    await page.evaluate(() => { __psm.newFromTemplate('blank'); __psm.viewer.cam.yaw = __psm.viewer.goal.yaw = 0; __psm.setTool('paint'); __psm.setColor('#E63946', '#E63946'); });
    await page.click('#mirrorBtn');
    ok(await page.evaluate(() => __psm.state.mirror), 'Mirror button switches mirror on');
    await page.waitForTimeout(900);
    pt = await page.evaluate(() => __psm.viewer.screenPointOf('rarm', 'front'));
    await page.mouse.click(pt.x, pt.y);
    const twin = await page.evaluate(() => {
      const red = (x, y) => { const c = __psm.skin.getPx(x, y); return c[0] === 0xE6 && c[1] === 0x39; };
      const hits = [];
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (red(x, y)) hits.push([x, y]);
      return hits;
    });
    const inR = twin.filter(([x, y]) => x >= 44 && x < 48 && y >= 20 && y < 32);
    const inL = twin.filter(([x, y]) => x >= 36 && x < 40 && y >= 52 && y < 64);
    ok(twin.length === 2 && inR.length === 1 && inL.length === 1 && (inR[0][0] - 44) === 3 - (inL[0][0] - 36) && inR[0][1] - 20 === inL[0][1] - 52,
       'Mirror: one tap on the right arm also paints the matching pixel on the left arm');
    await page.evaluate(() => __psm.setTool('fill'));
    pt = await page.evaluate(() => __psm.viewer.screenPointOf('rleg', 'front'));
    await page.mouse.click(pt.x, pt.y);
    ok(await page.evaluate(() => { let a = 0, b = 0; for (let y = 20; y < 32; y++) for (let x = 0; x < 4; x++) { if (__psm.skin.getPx(4 + x, y)[0] === 0xE6) a++; if (__psm.skin.getPx(20 + x, y + 32)[0] === 0xE6) b++; } return a === 48 && b === 48; }),
       'Mirror + Fill fills both leg fronts');
    await page.click('#mirrorBtn');
    ok(await page.evaluate(() => !__psm.state.mirror), 'Mirror button switches mirror off again');
    ok(await page.evaluate(() => __psm.skin.countHoles() === 0), 'skin has no holes after mirror painting');

    // Autosave reaches localStorage.
    await page.evaluate(() => __psm.saveNow());
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem('psm.beta.gallery') || localStorage.getItem('psm.gallery')).formatVersion === 1), 'gallery saved with formatVersion');

    // Save modal produces a 64x64 PNG with no holes.
    await page.click('#saveBtn');
    await page.waitForTimeout(300);
    const png = await page.evaluate(async () => {
      const img = document.getElementById('skinImg'); await img.decode();
      return { w: img.naturalWidth, h: img.naturalHeight, visible: !document.getElementById('saveModal').hidden };
    });
    ok(png.w === 64 && png.h === 64 && png.visible, 'Save shows a 64x64 PNG');
    await page.screenshot({ path: `tests/out-${dev.replace(/ /g, '_')}-save.png` });
    // Poster and bead plan
    for (const [btn, minW] of [['#posterBtn', 500], ['#beadsBtn', 1000]]) {
      await page.click(btn);
      await page.waitForFunction(() => !document.getElementById('exportModal').hidden);
      const im = await page.evaluate(async () => { const i = document.getElementById('exportImg'); await i.decode(); return { w: i.naturalWidth, h: i.naturalHeight }; });
      ok(im.w >= minW && im.h > 800, `${btn === '#posterBtn' ? 'Poster' : 'Bead plan'} makes a big picture (${im.w}x${im.h})`);
      await page.screenshot({ path: `tests/out-${dev.replace(/ /g, '_')}-${btn.slice(1)}.png` });
      await page.click('#exportClose');
    }
    ok(await page.evaluate(async () => {
      const { beadColors } = await import('./js/export.js');
      const { list } = beadColors(__psm.skin.canvas);
      return list.reduce((t, e) => t + e.count[0] + e.count[1], 0) === 704;
    }), 'bead plan counts every bead (352 front + 352 back)');
    await page.click('#saveClose');
    await page.evaluate(() => { __psm.newFromTemplate('knight'); __psm.viewer.setView('all'); });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `tests/out-${dev.replace(/ /g, '_')}.png` });

    ok(errors.length === 0, 'no JavaScript errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    ok(external.length === 0, 'no requests to other websites' + (external.length ? ': ' + external.join(', ') : ''));
    await page.close();
  }
  // Parent guide page
  console.log('\n== Parent guide ==');
  {
    const page = await browser.newPage({ ...devices['iPad Pro 11'] });
    const errors = [], external = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !u.protocol.startsWith('data') && u.protocol !== 'blob:') external.push(r.url()); });
    await page.goto(BASE + 'parents.html');
    ok(await page.isVisible('text=Guide for parents'), 'parent guide shows English by default');
    await page.click('.lang button[data-lang="zh"]');
    ok(await page.isVisible('text=家長說明') && !(await page.isVisible('text=Guide for parents')), 'parent guide switches to 中文');
    await page.screenshot({ path: 'tests/out-parents.png', fullPage: true });
    await page.click('main:not([hidden]) a.open');
    await page.waitForFunction(() => window.__psm && window.__psm.ready);
    ok(true, '"Open Skin Maker" button opens the app');
    ok(errors.length === 0, 'parent guide: no JavaScript errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    ok(external.length === 0, 'parent guide: no requests to other websites');
    await page.close();
  }
  await browser.close();
  console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
