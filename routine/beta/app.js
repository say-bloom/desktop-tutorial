// app.js — "My Day": picture checklist (morning / bedtime) + block timer.
// Everything stays in localStorage on this device. No network requests.
'use strict';

const APP_VERSION = '0.1.0';
const FORMAT_VERSION = 1;
const IS_BETA = /\/beta\//.test(location.pathname);
const KEY = IS_BETA ? 'myday.beta' : 'myday';   // beta never touches the real data
const CHANNEL = IS_BETA ? 'beta' : 'live';

// All steps a grown-up can choose from. Never rename an id: saved data uses it.
const LIBRARY = {
  wake:      { e: '🛏️', w: 'Get up' },
  toilet:    { e: '🚽', w: 'Toilet' },
  hands:     { e: '🧼', w: 'Wash hands' },
  face:      { e: '💦', w: 'Wash face' },
  teeth:     { e: '🪥', w: 'Brush teeth' },
  dress:     { e: '👕', w: 'Get dressed' },
  hair:      { e: '💇', w: 'Brush hair' },
  breakfast: { e: '🥣', w: 'Breakfast' },
  water:     { e: '💧', w: 'Water bottle' },
  sunscreen: { e: '🧴', w: 'Sunscreen' },
  hat:       { e: '🧢', w: 'Hat' },
  shoes:     { e: '👟', w: 'Shoes on' },
  bag:       { e: '🎒', w: 'School bag' },
  bath:      { e: '🛁', w: 'Bath' },
  shower:    { e: '🚿', w: 'Shower' },
  pyjamas:   { e: '🩳', w: 'Pyjamas' },
  tidy:      { e: '🧸', w: 'Tidy up' },
  dinner:    { e: '🍝', w: 'Dinner' },
  story:     { e: '📖', w: 'Story' },
  hug:       { e: '🤗', w: 'Hug' },
  lights:    { e: '💡', w: 'Lights off' },
  sleep:     { e: '😴', w: 'Sleep' }
};
const DEFAULTS = {
  morning: ['toilet', 'teeth', 'dress', 'breakfast', 'sunscreen', 'shoes', 'bag'],
  bedtime: ['bath', 'pyjamas', 'teeth', 'toilet', 'story', 'sleep']
};
const BLOCKS = 10;

// ---------- clock (tests can shift it) ----------
let clockOffset = 0;
const now = () => Date.now() + clockOffset;
const today = () => { const d = new Date(now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

// ---------- data ----------
// formatVersion 1: { formatVersion, steps:{morning:[ids],bedtime:[ids]}, day:'YYYY-MM-DD',
//                    done:{morning:[ids],bedtime:[ids]}, voice:bool, timerEnd:number|null, timerMs:number }
// If the format ever changes: bump FORMAT_VERSION and add a step to MIGRATIONS. Never change old fields' meaning.
const MIGRATIONS = {
  // 1: d => { ...turn version 1 into version 2...; return d; }
};
function fresh() {
  return { formatVersion: FORMAT_VERSION, steps: JSON.parse(JSON.stringify(DEFAULTS)), day: today(),
    done: { morning: [], bedtime: [] }, voice: true, timerEnd: null, timerMs: 0 };
}
function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
  if (!d || typeof d !== 'object') return fresh();
  while ((d.formatVersion || 0) < FORMAT_VERSION) {
    const m = MIGRATIONS[d.formatVersion || 0];
    if (!m) break;
    d = m(d);
  }
  const f = fresh();
  for (const k of Object.keys(f)) if (d[k] === undefined) d[k] = f[k];
  for (const r of ['morning', 'bedtime']) {
    d.steps[r] = (d.steps[r] || []).filter(id => LIBRARY[id]);
    d.done[r] = (d.done[r] || []).filter(id => LIBRARY[id]);
  }
  return d;
}
let data = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* full / private mode */ } };

function newDayCheck() {
  if (data.day !== today()) { data.day = today(); data.done = { morning: [], bedtime: [] }; save(); }
}

// ---------- sounds & voice (no files, no network) ----------
let ac = null;
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq, start, dur, vol = 0.18, type = 'square') {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start); o.stop(a.currentTime + start + dur + 0.02);
}
const sndPop = () => { tone(660, 0, 0.08); tone(990, 0.07, 0.12); };
const sndUndo = () => tone(330, 0, 0.1, 0.12);
const sndParty = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.25));
const sndChime = () => { for (let r = 0; r < 3; r++) [880, 1175].forEach((f, i) => tone(f, r * 0.9 + i * 0.25, 0.7, 0.2, 'sine')); };
function say(text) {
  if (!data.voice || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-AU'; u.rate = 0.9;
    speechSynthesis.speak(u);
  } catch (e) { /* no voice: fine */ }
}

// ---------- checklist ----------
const $ = id => document.getElementById(id);
let current = new Date().getHours() < 14 ? 'morning' : 'bedtime';

function setRoutine(r) {
  current = r;
  document.body.className = r;
  render();
}

function render() {
  newDayCheck();
  for (const t of document.querySelectorAll('.tab')) {
    const r = t.dataset.routine;
    t.classList.toggle('on', r === current);
    const all = data.steps[r], done = data.done[r];
    t.querySelector('.trophy').hidden = !(all.length && all.every(id => done.includes(id)));
  }
  const list = data.steps[current], done = data.done[current];
  const box = $('steps'); box.innerHTML = '';
  list.forEach((id, i) => {
    const s = LIBRARY[id];
    const b = document.createElement('button');
    b.className = 'step' + (done.includes(id) ? ' done' : '');
    b.dataset.id = id;
    b.innerHTML = `<span class="num">${i + 1}</span><span class="emo">${s.e}</span><span class="word">${s.w}</span><span class="tick">✔</span>`;
    b.addEventListener('click', () => toggle(id, b));
    box.appendChild(b);
  });
  const p = $('progress'); p.innerHTML = '';
  list.forEach(id => { const c = document.createElement('span'); c.className = 'pb' + (done.includes(id) ? ' on' : ''); p.appendChild(c); });
}

function toggle(id, el) {
  newDayCheck();
  const done = data.done[current];
  const i = done.indexOf(id);
  if (i >= 0) { done.splice(i, 1); sndUndo(); }
  else {
    done.push(id); sndPop(); say(LIBRARY[id].w);
    if (el) { el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 400); }
  }
  save(); render();
  const all = data.steps[current];
  if (i < 0 && all.length && all.every(s => done.includes(s))) setTimeout(party, 350);
}

function party() {
  $('party').hidden = false;
  sndParty();
  setTimeout(() => say('All done! Great job!'), 500);
  const colours = ['#5DBB46', '#F4C430', '#3A86C8', '#E63946', '#9B5DE5', '#FF8C42'];
  for (let i = 0; i < 40; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = colours[i % colours.length];
    c.style.animationDelay = Math.random() * 0.8 + 's';
    c.style.animationDuration = 1.8 + Math.random() * 1.4 + 's';
    $('party').appendChild(c);
    setTimeout(() => c.remove(), 4500);
  }
}
$('partyOk').addEventListener('click', () => { $('party').hidden = true; });

// ---------- timer ----------
let wakeLock = null, oneMinSaid = false;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* not supported: fine */ }
}
function startTimer(min) {
  audio(); // unlock sound on iPad while we have a tap
  data.timerMs = min * 60000; data.timerEnd = now() + data.timerMs; oneMinSaid = min <= 1;
  save(); keepAwake(true); say(min + ' minutes'); tick();
}
function stopTimer() { data.timerEnd = null; save(); keepAwake(false); tick(); }
function tick() {
  const running = data.timerEnd !== null;
  $('timerPick').hidden = running; $('timerRun').hidden = !running; $('timerLeft').hidden = !running;
  if (!running) return;
  const left = data.timerEnd - now();
  if (left <= 0) {
    data.timerEnd = null; save(); keepAwake(false);
    $('timesUp').hidden = false; sndChime(); setTimeout(() => say("Time's up!"), 300);
    tick(); return;
  }
  if (!oneMinSaid && left <= 60000) { oneMinSaid = true; say('One minute left'); }
  const frac = left / data.timerMs;               // 1 → 0
  const blocksLeft = frac * BLOCKS;               // e.g. 6.4 blocks still there
  const bx = $('blocks');
  if (bx.children.length !== BLOCKS) { bx.innerHTML = ''; for (let i = 0; i < BLOCKS; i++) bx.appendChild(Object.assign(document.createElement('span'), { className: 'blk' })); }
  [...bx.children].forEach((b, i) => {
    const v = Math.max(0, Math.min(1, blocksLeft - i));   // 1 full, 0 gone, between = shrinking
    b.style.setProperty('--v', v.toFixed(3));
    b.classList.toggle('gone', v <= 0);
    b.classList.toggle('last', blocksLeft <= 2);
  });
  const s = Math.ceil(left / 1000);
  $('timerLeft').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
for (const b of document.querySelectorAll('#timerPick .tbtn')) b.addEventListener('click', () => startTimer(+b.dataset.min));
$('stopBtn').addEventListener('click', stopTimer);
$('timesUpOk').addEventListener('click', () => { $('timesUp').hidden = true; });
setInterval(tick, 250);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { render(); tick(); if (data.timerEnd) { wakeLock = null; keepAwake(true); } }
});

// ---------- grown-ups ----------
let editing = 'morning';
(function holdToOpen() {
  const btn = $('grownBtn'), fill = btn.querySelector('.fill');
  let timer = null, start = 0, raf = 0;
  const HOLD = 2000;
  const stop = () => { clearTimeout(timer); cancelAnimationFrame(raf); fill.style.width = '0'; };
  const anim = () => { fill.style.width = Math.min(100, (Date.now() - start) / HOLD * 100) + '%'; raf = requestAnimationFrame(anim); };
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); start = Date.now(); anim();
    timer = setTimeout(() => { stop(); openGrownups(); }, HOLD);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
  btn.addEventListener('contextmenu', e => e.preventDefault());
})();
function openGrownups() { editing = current; renderEdit(); $('voiceChk').checked = data.voice; $('grownups').hidden = false; }
function renderEdit() {
  for (const t of document.querySelectorAll('.edtab')) t.classList.toggle('on', t.dataset.routine === editing);
  const ul = $('editList'); ul.innerHTML = '';
  const chosen = data.steps[editing];
  const order = [...chosen, ...Object.keys(LIBRARY).filter(id => !chosen.includes(id))];
  for (const id of order) {
    const on = chosen.includes(id), idx = chosen.indexOf(id);
    const li = document.createElement('li');
    li.className = on ? 'on' : '';
    li.innerHTML = `<label><input type="checkbox" ${on ? 'checked' : ''}> <span class="e">${LIBRARY[id].e}</span> ${LIBRARY[id].w}</label>` +
      (on ? `<button class="mv" data-d="-1" ${idx === 0 ? 'disabled' : ''}>▲</button><button class="mv" data-d="1" ${idx === chosen.length - 1 ? 'disabled' : ''}>▼</button>` : '');
    li.querySelector('input').addEventListener('change', e => {
      if (e.target.checked) chosen.push(id);
      else { chosen.splice(chosen.indexOf(id), 1); const d = data.done[editing]; if (d.includes(id)) d.splice(d.indexOf(id), 1); }
      save(); renderEdit(); render();
    });
    for (const m of li.querySelectorAll('.mv')) m.addEventListener('click', () => {
      const j = idx + +m.dataset.d;
      [chosen[idx], chosen[j]] = [chosen[j], chosen[idx]];
      save(); renderEdit(); render();
    });
    ul.appendChild(li);
  }
}
for (const t of document.querySelectorAll('.edtab')) t.addEventListener('click', () => { editing = t.dataset.routine; renderEdit(); });
$('voiceChk').addEventListener('change', e => { data.voice = e.target.checked; save(); });
$('clearTodayBtn').addEventListener('click', () => { data.done = { morning: [], bedtime: [] }; save(); render(); });
$('defaultsBtn').addEventListener('click', () => { data.steps = JSON.parse(JSON.stringify(DEFAULTS)); data.done[editing] = []; save(); renderEdit(); render(); });
$('grownClose').addEventListener('click', () => { $('grownups').hidden = true; });
$('versionInfo').textContent = `Version ${APP_VERSION} (${CHANNEL}) · data format ${FORMAT_VERSION}`;

// ---------- start ----------
for (const t of document.querySelectorAll('.tab')) t.addEventListener('click', () => { setRoutine(t.dataset.routine); say(t.querySelector('.txt').textContent); });
if (IS_BETA) {
  $('betaBadge').hidden = false;
  document.title = 'My Day BETA';
  document.querySelector('meta[name="apple-mobile-web-app-title"]').content = 'My Day BETA';
}
setRoutine(current);
if (data.timerEnd) keepAwake(true);
tick();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* fine */ });
}

// For automated checks only.
window.__rt = { get data() { return data; }, KEY, setOffset: ms => { clockOffset = ms; render(); tick(); }, setRoutine, reload: () => { data = load(); render(); } };
