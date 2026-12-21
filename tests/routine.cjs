// tests/routine.cjs — automated checks for "My Day" (routine/). Run via: bash tests/run.sh
const { chromium, devices } = require('playwright');

const BASE = process.argv[2] || 'http://127.0.0.1:8123/routine/beta/';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✔ ' : '  ✘ ') + msg); if (!cond) failures++; };

(async () => {
  const browser = await chromium.launch();
  for (const dev of ['iPad Pro 11 landscape', 'iPad Pro 11']) {
    console.log(`\n== My Day: ${dev} ==`);
    const page = await browser.newPage({ ...devices[dev] });
    const errors = [], external = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !u.protocol.startsWith('data') && u.protocol !== 'blob:') external.push(r.url()); });

    await page.goto(BASE + 'index.html');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.__rt);
    const isBeta = BASE.includes('/beta/');
    ok(await page.evaluate(() => __rt.KEY) === (isBeta ? 'myday.beta' : 'myday'), 'beta and live keep separate data');

    await page.evaluate(() => __rt.setRoutine('morning'));
    ok(await page.locator('.step').count() === 7, 'morning shows 7 default steps');

    // Every button a child taps is big enough.
    const small = await page.evaluate(() => [...document.querySelectorAll('.tab, .step, .tbtn')].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(); return r.width < 64 || r.height < 64; }).length);
    ok(small === 0, 'all kid buttons are at least 64px');

    // Tick steps; tick survives reload.
    await page.click('.step[data-id="teeth"]');
    ok(await page.locator('.step.done').count() === 1, 'tapping a step ticks it');
    ok(await page.locator('.pb.on').count() === 1, 'progress bar shows one block');
    await page.reload(); await page.waitForFunction(() => window.__rt);
    await page.evaluate(() => __rt.setRoutine('morning'));
    ok(await page.locator('.step[data-id="teeth"].done').count() === 1, 'tick is remembered after reopening');
    await page.click('.step[data-id="teeth"]');
    ok(await page.locator('.step.done').count() === 0, 'tapping again unticks (mistakes are easy to fix)');

    // Finish all → celebration + trophy.
    for (const el of await page.locator('.step').all()) await el.click();
    await page.waitForTimeout(500);
    ok(await page.isVisible('#party'), 'finishing every step shows "All done!"');
    await page.click('#partyOk');
    ok(await page.isVisible('#tabMorning .trophy'), 'Morning tab gets a trophy');

    // A new day starts fresh, but the chosen steps stay.
    await page.evaluate(() => __rt.setOffset(26 * 3600 * 1000));
    ok(await page.locator('.step.done').count() === 0 && await page.locator('.step').count() === 7, 'next day: ticks cleared, steps kept');
    await page.evaluate(() => __rt.setOffset(0));

    // Timer: 5 minutes → 10 blocks, then blocks melt away, then "Time's up!".
    await page.click('#timerPick .tbtn[data-min="5"]');
    ok(await page.isVisible('#timerRun') && await page.locator('.blk').count() === 10, '5 min timer shows 10 blocks');
    await page.evaluate(() => __rt.setOffset(2.5 * 60000));
    await page.waitForTimeout(400);
    ok(await page.locator('.blk.gone').count() === 5, 'half way: half the blocks are gone');
    await page.evaluate(() => __rt.setOffset(5 * 60000 + 1000));
    await page.waitForTimeout(400);
    ok(await page.isVisible('#timesUp') && await page.isVisible('#timerPick'), 'end: "Time\'s up!" and timer buttons come back');
    await page.click('#timesUpOk');
    await page.evaluate(() => __rt.setOffset(0));
    await page.click('#timerPick .tbtn[data-min="2"]');
    await page.click('#stopBtn');
    ok(await page.isVisible('#timerPick') && !(await page.isVisible('#timesUp')), 'Stop cancels the timer');

    // Grown-ups: quick tap does nothing; press and hold opens.
    await page.click('#grownBtn');
    ok(!(await page.isVisible('#grownups')), 'a quick tap does not open Grown-ups');
    const g = await page.locator('#grownBtn').boundingBox();
    await page.mouse.move(g.x + 10, g.y + 10); await page.mouse.down(); await page.waitForTimeout(2200); await page.mouse.up();
    ok(await page.isVisible('#grownups'), 'press and hold opens Grown-ups');
    await page.locator('#editList li', { hasText: 'Sunscreen' }).locator('input').uncheck();
    await page.locator('#editList li', { hasText: 'Hat' }).locator('input').check();
    await page.click('#grownClose');
    const ids = await page.evaluate(() => [...document.querySelectorAll('.step')].map(s => s.dataset.id));
    ok(!ids.includes('sunscreen') && ids[ids.length - 1] === 'hat', 'grown-up can remove and add steps');

    await page.waitForTimeout(300);
    await page.screenshot({ path: `tests/out-routine-${dev.replace(/ /g, '_')}.png` });
    await page.evaluate(() => __rt.setRoutine('bedtime'));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `tests/out-routine-bed-${dev.replace(/ /g, '_')}.png` });

    // Old/odd saved data never crashes the app.
    await page.evaluate(k => localStorage.setItem(k, '{"steps":{"morning":["teeth","gone-step"]}}'), await page.evaluate(() => __rt.KEY));
    await page.reload(); await page.waitForFunction(() => window.__rt);
    await page.evaluate(() => __rt.setRoutine('morning'));
    ok(await page.locator('.step').count() === 1 && await page.evaluate(() => __rt.data.formatVersion === 1), 'damaged or old data is repaired, not lost');

    ok(errors.length === 0, 'no JavaScript errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    ok(external.length === 0, 'no requests to other websites' + (external.length ? ': ' + external.join(', ') : ''));
    await page.close();
  }
  await browser.close();
  console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
