# Skin Maker — project guide for Claude

Read this first. It is the project's memory: each new Claude session starts
without knowing anything below.

## Who this is for
- **User**: a parent who has **no programming background**. Talk to them in
  **Traditional Chinese (Taiwan usage)**. Explain things in plain words, give a
  clear recommendation instead of a menu of options, and tell them exactly what
  to tap/click when they must do something themselves (e.g. GitHub settings).
- **The child using the app**: about to turn 7, **native English speaker**, uses
  an **iPad (Safari / Home Screen app)**. Still learning to read.

## What the app is
A Minecraft-style skin painter. The child paints **directly on a 3D character**,
then saves a standard **64x64 PNG skin** to Photos and imports it into
Minecraft (Bedrock on iPad).

## Non-negotiable rules
1. **Kid-first UI**: big touch targets (≥ 64px), a big icon + one or two simple
   English words per button, no reading required to use the core features.
   Nothing a child can tap may destroy work (templates create a NEW skin;
   deleting is behind the "Grown-ups: press and hold" gate).
2. **No ads, no tracking, no network requests to other websites.** All libraries
   are vendored in the repo (three.js r170 in `beta/js/vendor/`). The automated
   check fails if any outside request is made.
3. **Valid skins only**: 64x64 PNG, official UV layout (see `beta/js/skin.js`),
   every base-layer face fully opaque (1632 pixels). Classic / wide 4px arms.
   Templates must fill all six faces of every part.
4. **Never lose the child's drawings**: saved data has a `formatVersion`. If the
   format changes, bump `FORMAT_VERSION` in `beta/js/storage.js` and add a step
   to `MIGRATIONS` — never change the meaning of old fields.
5. Works offline (service worker, network-first so updates show immediately).

## Where things are
| Path | What |
|---|---|
| `index.html` (repo root) | **Live app the child uses** (production). Do not edit directly. |
| `beta/` | **Test version.** All changes are made here first. |
| `beta/index.html` | Page layout (buttons, screens, dialogs) |
| `beta/css/app.css` | Look and feel; portrait iPad rules at the `max-aspect-ratio` media query |
| `beta/js/main.js` | Wires everything: tools, colours, gallery, save, grown-ups panel. `APP_VERSION` here |
| `beta/js/skin.js` | 64x64 skin image + official UV layout (`PARTS`, `faceRect`) |
| `beta/js/viewer3d.js` | 3D character (three.js): paint by touch, turn, zoom views |
| `beta/js/templates.js` | Starter characters (Steve, Ninja, Knight, Blank) |
| `beta/js/history.js` | Undo / Redo |
| `beta/js/storage.js` | "My Skins" gallery in localStorage, data format + migrations, backup |
| `beta/sw.js` | Offline support. Bump `VERSION` on each release |
| `tests/check.cjs` | Automated checks (run `bash tests/run.sh`) |
| `scripts/promote-beta.sh` | Copies the tested beta to the root (production) |

## How to make a change (workflow)
1. Edit files in `beta/` only.
2. Run `bash tests/run.sh` — must print `ALL CHECKS PASSED`. Add a check for any
   new feature that could break a skin or lose data.
3. Commit and push. The parent tests on **https://say-bloom.github.io/desktop-tutorial/beta/**
   (it has a pink BETA badge and keeps its own separate drawings).
4. Only after the parent says it is OK: run `bash scripts/promote-beta.sh`,
   bump versions, run tests against the root (`bash tests/run.sh ""`), commit, push.

GitHub Pages serves the repository root. Beta and production are on the same
website, so beta uses a different localStorage key (`psm.beta.gallery` vs
`psm.gallery`) and must never read or write the child's real gallery.

## iPad facts worth remembering
- Home Screen app and Safari tab have **separate storage**; tell the parent the
  child should always open from the Home Screen icon.
- Saving to Photos: `navigator.share({ files })` (share sheet → "Save Image").
  Fallback: press-and-hold on an `<img>`. `<a download>` goes to Files, not Photos.
- Minecraft Bedrock import: Dressing Room → Classic Skins → Owned → Import →
  Choose New Skin → pick the picture → choose the wide-arm (Classic) model.

## Ideas not done yet (discussed with the parent)
- Mirror painting (left/right symmetry), stamps (eyes, mouths, stars),
  rainbow brush, whole-part recolour.
- Character animations (walk, wave), backgrounds.
- Second skin layer (hat / jacket overlay).
- First, watch the child use the beta for ~10 minutes and fix where he gets stuck.
