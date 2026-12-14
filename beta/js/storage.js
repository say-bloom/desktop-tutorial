// storage.js — the "My Skins" gallery, saved in this browser (localStorage).
//
// DATA FORMAT (bump FORMAT_VERSION and add a migration when it changes!)
//   {
//     formatVersion: 1,
//     currentId: "s_...",
//     skins: [ { id, created, updated, png: "data:image/png;base64,..." } ]
//   }
// Old data must ALWAYS keep loading: add a step to MIGRATIONS instead of
// changing what old fields mean.

export const FORMAT_VERSION = 1;

// beta/ and the main app live on the same website, so they share localStorage.
// Give beta its own key so testing never touches the child's real drawings.
export const CHANNEL = /\/beta\//.test(location.pathname) ? 'beta' : 'main';
const KEY = CHANNEL === 'beta' ? 'psm.beta.gallery' : 'psm.gallery';
const LEGACY_V0_KEY = 'pixelSkinMaker.skin'; // single-skin save from the first version

const MIGRATIONS = {
  // 0 -> 1 : the very first app saved only one PNG under LEGACY_V0_KEY.
  0: () => {
    let png = null;
    try { png = localStorage.getItem(LEGACY_V0_KEY); } catch (e) { /* ignore */ }
    const data = { formatVersion: 1, currentId: null, skins: [] };
    if (png && png.startsWith('data:image/png')) {
      const s = newEntry(png);
      data.skins.push(s);
      data.currentId = s.id;
    }
    return data;
  }
};

function newId() { return 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function newEntry(png) { const now = Date.now(); return { id: newId(), created: now, updated: now, png }; }

export class Gallery {
  constructor() {
    this.data = null;
    this.readOnly = false;   // true if data came from a NEWER app version (never overwrite it)
    this.storageOk = true;
    this.listeners = [];
  }
  onChange(fn) { this.listeners.push(fn); }
  emit() { for (const fn of this.listeners) fn(); }

  load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { this.storageOk = false; }
    let data = null;
    if (raw) { try { data = JSON.parse(raw); } catch (e) { data = null; } }
    if (!data || typeof data.formatVersion !== 'number') data = { formatVersion: 0 };
    if (data.formatVersion > FORMAT_VERSION) {
      this.readOnly = true;   // made by a newer version; show it but do not save over it
    }
    while (data.formatVersion < FORMAT_VERSION) data = MIGRATIONS[data.formatVersion](data);
    if (!Array.isArray(data.skins)) data.skins = [];
    data.skins = data.skins.filter(s => s && typeof s.png === 'string' && s.png.startsWith('data:image/png'));
    if (!data.skins.find(s => s.id === data.currentId)) data.currentId = data.skins.length ? data.skins[0].id : null;
    this.data = data;
    this.persist();
    return this;
  }

  persist() {
    if (this.readOnly) return false;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.storageOk = true; return true; }
    catch (e) { this.storageOk = false; return false; }
  }

  get skins() { return this.data.skins; }
  get current() { return this.data.skins.find(s => s.id === this.data.currentId) || null; }

  /** Newest first, for showing in the gallery. */
  list() { return [...this.data.skins].sort((a, b) => b.updated - a.updated); }

  add(png) {
    const s = newEntry(png);
    this.data.skins.push(s);
    this.data.currentId = s.id;
    this.persist(); this.emit();
    return s;
  }
  select(id) { if (this.data.skins.find(s => s.id === id)) { this.data.currentId = id; this.persist(); this.emit(); } }
  updateCurrent(png) {
    const s = this.current;
    if (!s) return this.add(png);
    s.png = png; s.updated = Date.now();
    this.persist(); this.emit();
    return s;
  }
  remove(id) {
    this.data.skins = this.data.skins.filter(s => s.id !== id);
    if (this.data.currentId === id) this.data.currentId = this.data.skins.length ? this.list()[0].id : null;
    this.persist(); this.emit();
  }

  /* ---------- Backup ---------- */
  exportJSON() {
    return JSON.stringify({ app: 'pixel-skin-maker', formatVersion: FORMAT_VERSION, exported: new Date().toISOString(), skins: this.data.skins });
  }
  /** Adds skins from a backup file. Returns how many were added. Never deletes anything. */
  importJSON(text) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return 0; }
    if (!obj || obj.app !== 'pixel-skin-maker' || !Array.isArray(obj.skins)) return 0;
    const have = new Set(this.data.skins.map(s => s.png));
    let added = 0;
    for (const s of obj.skins) {
      if (!s || typeof s.png !== 'string' || !s.png.startsWith('data:image/png') || have.has(s.png)) continue;
      const e = newEntry(s.png);
      if (typeof s.created === 'number') e.created = s.created;
      if (typeof s.updated === 'number') e.updated = s.updated;
      this.data.skins.push(e); have.add(s.png); added++;
    }
    if (added) { this.persist(); this.emit(); }
    return added;
  }
}

/** Ask the browser not to auto-delete our data (helps on iPad). */
export function requestPersistentStorage() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
}
