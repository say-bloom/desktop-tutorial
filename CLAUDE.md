# Skin Maker — project guide for Claude

Read this first. It is the project's memory: each new Claude session starts
without knowing anything below.

## Who this is for
- **Maintainer**: not a programmer. Explain things in plain words, give a clear
  recommendation instead of a menu of options, and say exactly what to tap/click
  when they must do something themselves (e.g. GitHub settings). Follow the
  maintainer's own Claude settings for language and personal context.
- **Players**: young children (about 6–8) whose first language is English,
  mostly on **iPad (Safari / Home Screen app)**, still learning to read.

## Privacy (this repository is PUBLIC)
- Never write personal details into any file or commit message: no names,
  ages, family details, emails, locations or account info about the maintainer
  or their family. Keep such context in Claude settings, not in the repo.
- The app never uploads drawings; it must stay that way.

## What the app is
A Minecraft-style skin painter. Kids paint **directly on a 3D character**,
then save a standard **64x64 PNG skin** to Photos and import it into
Minecraft (Bedrock on iPad).

## Non-negotiable rules
1. **Kid-first UI**: big touch targets (≥ 64px), a big icon + one or two simple
   English words per button, no reading required to use the core features.
   Nothing a kid can tap may destroy work (templates create a NEW skin;
   deleting is behind the "Grown-ups: press and hold" gate).
2. **No ads, no tracking, no network requests to other websites.** All libraries
   are vendored in the repo (three.js r170 in `beta/js/vendor/`). The automated
   check fails if any outside request is made.
3. **Valid skins only**: 64x64 PNG, official UV layout (see `beta/js/skin.js`),
   every base-layer face fully opaque (1632 pixels). Classic / wide 4px arms.
   Templates must fill all six faces of every part. The OUTER layer ("Armor"
   in the UI: hat, jacket, sleeves, trousers) may be transparent; the eraser
   only exists in Armor mode so the base layer can never get holes.
4. **Never lose anyone's drawings**: saved data has a `formatVersion`. If the
   format changes, bump `FORMAT_VERSION` in `beta/js/storage.js` and add a step
   to `MIGRATIONS` — never change the meaning of old fields.
5. Works offline (service worker, network-first so updates show immediately).
6. **Not official**: keep the "Not an official Minecraft product…" notice
   (gallery footer + grown-ups panel). Don't use Mojang/Microsoft character
   names or artwork (the starter template is called "Miner", not Steve).

## Where things are
| Path | What |
|---|---|
| `index.html` (repo root) | **Live app** (production) that players use. Do not edit directly. |
| `beta/` | **Test version.** All changes are made here first. |
| `beta/index.html` | Page layout (buttons, screens, dialogs) |
| `beta/parents.html` | Guide for parents (English + 中文). Update it when features change |
| `beta/css/app.css` | Look and feel; portrait iPad rules at the `max-aspect-ratio` media query |
| `beta/js/main.js` | Wires everything: tools, colours, gallery, save, grown-ups panel. `APP_VERSION` here |
| `beta/js/skin.js` | 64x64 skin image + official UV layout (`PARTS`, `faceRect`) |
| `beta/js/viewer3d.js` | 3D character (three.js): paint by touch, turn, zoom views, Skin/Armor layers |
| `beta/js/export.js` | Poster (3D front + back) and fuse-bead plan pictures (Save window) |
| `beta/js/templates.js` | Starter characters (Miner, Ninja, Knight, Blank) |
| `beta/js/history.js` | Undo / Redo |
| `beta/js/storage.js` | "My Skins" gallery in localStorage, data format + migrations, backup |
| `beta/sw.js` | Offline support. Bump `VERSION` on each release |
| `tests/check.cjs` | Automated checks (run `bash tests/run.sh`) |
| `scripts/promote-beta.sh` | Copies the tested beta to the root (production) |
| `routine/beta/` | **My Day** (second app, test version): picture checklist for Morning / Bedtime + block timer. `app.js` has `APP_VERSION`, `FORMAT_VERSION`, `MIGRATIONS`, step `LIBRARY` (never rename a step id) |
| `routine/` | My Day live version (created by `scripts/promote-routine.sh` once approved) |
| `tests/routine.cjs` | Automated checks for My Day (also run by `bash tests/run.sh`) |

## How to make a change (workflow)
1. Edit files in `beta/` only.
2. Run `bash tests/run.sh` — must print `ALL CHECKS PASSED`. Add a check for any
   new feature that could break a skin or lose data.
3. Commit and push. The maintainer tests on **https://say-bloom.github.io/desktop-tutorial/beta/**
   (it has a pink BETA badge and keeps its own separate drawings).
4. Only after the maintainer says it is OK: run `bash scripts/promote-beta.sh`,
   bump versions, run tests against the root (`bash tests/run.sh ""`), commit, push.

GitHub Pages serves the repository root. Beta and production are on the same
website, so beta uses a different localStorage key (`psm.beta.gallery` vs
`psm.gallery`) and must never read or write the real gallery.

## My Day (routine/)
Same rules as Skin Maker: kid-first, no network, offline, data has `formatVersion`.
Beta uses localStorage key `myday.beta`, live uses `myday`. Ticks reset each new day;
the chosen steps never reset. Timer stores its end time, so it survives the iPad sleeping.
Test link: https://say-bloom.github.io/desktop-tutorial/routine/beta/

## iPad facts worth remembering
- Home Screen app and Safari tab have **separate storage**; players should
  always open the app from the Home Screen icon.
- Saving to Photos: `navigator.share({ files })` (share sheet → "Save Image").
  Fallback: press-and-hold on an `<img>`. `<a download>` goes to Files, not Photos.
- Minecraft Bedrock import: Dressing Room → Classic Skins → Owned → Import →
  Choose New Skin → pick the picture → choose the wide-arm (Classic) model.

## Ideas not done yet
- Done in 1.2.0: Mirror painting (`mirrorPixel` in skin.js), Poster, Beads.
- Next batch: stamps (eyes, mouths, stars),
  rainbow brush, whole-part recolour.
- Character animations (walk, wave), backgrounds.
- Before adding more, watch a young player use the beta for ~10 minutes and fix
  where they get stuck.
