// viewer3d.js — the 3D character you paint on directly.
// One finger ON the character  = paint.
// One finger on the empty sky  = turn the character.
// Extra fingers (e.g. a resting palm) are ignored while one finger is active.

import * as THREE from './vendor/three.module.min.js';
import { PARTS, SIZE, faceRect } from './skin.js';

// three.js BoxGeometry face order: +x, -x, +y, -y, +z, -z.
// The character looks toward +z, so its RIGHT side is at -x.
const GROUP_FACES = ['left', 'right', 'top', 'bottom', 'front', 'back'];
// Minecraft-like fixed face shading so neighbouring faces are easy to tell apart.
const SHADE = { front: 1, back: 1, top: 1, bottom: 0.72, right: 0.86, left: 0.86 };
// Centre of each part, in skin pixels. Feet at y = 0, top of head at y = 32.
const POSITION = { head: [0, 28, 0], body: [0, 18, 0], rarm: [-6, 18, 0], larm: [6, 18, 0], rleg: [-2, 6, 0], lleg: [2, 6, 0] };

// Camera "zoom" targets: centre point plus the size of the area to fit on screen.
export const VIEWS = {
  all:  { target: [0, 16, 0], h: 36, w: 20 },
  head: { target: [0, 28, 0], h: 17, w: 17 },
  body: { target: [0, 18, 0], h: 19, w: 22 },
  legs: { target: [0, 6, 0],  h: 17, w: 14 }
};

const FOV = 30;
// How visible the outer layer is while painting the skin underneath it (1 = solid).
const OUTER_DIM = 0.35;
const deg = Math.PI / 180;

export class Viewer {
  /**
   * @param {HTMLElement} container element that will hold the 3D canvas
   * @param {Skin} skin
   * @param {{strokeStart(hit), strokeMove(hits), strokeEnd()}} handlers
   */
  constructor(container, skin, handlers) {
    this.container = container;
    this.skin = skin;
    this.handlers = handlers;
    this.ok = false;

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch (e) {
      container.innerHTML = '<p class="no3d">Sorry, 3D does not work on this device.</p>';
      return;
    }
    this.ok = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.canvas = this.renderer.domElement;
    this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1000);

    this.texture = new THREE.CanvasTexture(skin.canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.layer = 'base';
    this.buildModel();

    // camera state (current) and goal (animated towards)
    this.view = 'all';
    this.cam = { yaw: 25, pitch: 10, dist: 80, target: new THREE.Vector3(0, 16, 0) };
    this.goal = { yaw: 25, pitch: 10, dist: 80, target: new THREE.Vector3(0, 16, 0) };

    this.raycaster = new THREE.Raycaster();
    this.pointer = null;   // the one active finger
    this.dirty = true;

    skin.onChange(() => { this.texture.needsUpdate = true; this.dirty = true; });
    this.bindPointer();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  /** Box geometry whose faces show the right part of the skin image. */
  makeGeometry(part, layer, grow) {
    const p = PARTS[part];
    const geo = new THREE.BoxGeometry(p.w + grow * 2, p.h + grow * 2, p.d + grow * 2);
    const uv = geo.attributes.uv;
    const colors = new Float32Array(uv.count * 3);
    const E = 0.02; // tiny inset so neighbouring faces never bleed into each other
    for (let g = 0; g < 6; g++) {
      const face = GROUP_FACES[g];
      const r = faceRect(part, face, layer);
      for (let k = 0; k < 4; k++) {
        const i = g * 4 + k;
        const a = uv.getX(i), b = uv.getY(i);          // default 0..1 corner
        const px = r.x + E + a * (r.w - 2 * E);
        const py = r.y + E + (1 - b) * (r.h - 2 * E);
        uv.setXY(i, px / SIZE, 1 - py / SIZE);
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = SHADE[face];
      }
    }
    uv.needsUpdate = true;
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  buildModel() {
    const baseMat = new THREE.MeshBasicMaterial({
      map: this.texture, vertexColors: true,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
    });
    // Outer layer: see-through where nothing is painted (alphaTest cuts those pixels out).
    this.outerMat = new THREE.MeshBasicMaterial({
      map: this.texture, vertexColors: true, transparent: true, alphaTest: 0.1, opacity: OUTER_DIM
    });
    // Faint glass shell shown in Armor mode, so kids can see where they can paint.
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 });
    this.outerEdgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
    this.model = new THREE.Group();
    this.meshes = { base: [], outer: [] };
    this.ghosts = [];

    for (const part of Object.keys(PARTS)) {
      const geo = this.makeGeometry(part, 'base', 0);
      const mesh = new THREE.Mesh(geo, baseMat);
      mesh.position.set(...POSITION[part]);
      mesh.userData.part = part;
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
      this.model.add(mesh);
      this.meshes.base.push(mesh);

      // Minecraft draws the hat 0.5 px bigger and the other outer parts 0.25 px bigger.
      const ogeo = this.makeGeometry(part, 'outer', part === 'head' ? 0.5 : 0.25);
      const outer = new THREE.Mesh(ogeo, this.outerMat);
      outer.position.copy(mesh.position);
      outer.userData.part = part;
      outer.renderOrder = 1;
      const ghost = new THREE.Mesh(ogeo, this.ghostMat);
      ghost.renderOrder = 2;
      ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(ogeo), this.outerEdgeMat));
      ghost.visible = false;
      outer.add(ghost);
      this.ghosts.push(ghost);
      this.model.add(outer);
      this.meshes.outer.push(outer);
    }

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(9, 40),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.model.add(shadow);
    this.scene.add(this.model);
  }

  /** 'base' = paint the skin itself. 'outer' = paint armour / hats / jackets on top. */
  setLayer(layer) {
    this.layer = layer;
    const outer = layer === 'outer';
    this.outerMat.opacity = outer ? 1 : OUTER_DIM;
    this.outerMat.needsUpdate = true;
    for (const g of this.ghosts) g.visible = outer;
    this.dirty = true;
  }

  /* ---------------- camera ---------------- */
  fitDistance(viewName) {
    const v = VIEWS[viewName];
    const t = Math.tan(FOV * deg / 2);
    const aspect = this.camera.aspect || 1;
    return Math.max((v.h / 2) / t, (v.w / 2) / (t * aspect)) * 1.12 + 6;
  }
  setView(name) {
    this.view = name;
    this.goal.target.set(...VIEWS[name].target);
    this.goal.dist = this.fitDistance(name);
    this.goal.pitch = name === 'legs' ? 4 : 10;
    this.dirty = true;
  }
  /** Back to the friendly starting angle showing the whole character. */
  resetView() { this.goal.yaw = 25; this.goal.pitch = 10; this.setView('all'); }
  turn(degrees) { this.goal.yaw += degrees; this.dirty = true; }

  applyCamera() {
    const c = this.cam;
    const cp = Math.cos(c.pitch * deg), sp = Math.sin(c.pitch * deg);
    this.camera.position.set(
      c.target.x + c.dist * cp * Math.sin(c.yaw * deg),
      c.target.y + c.dist * sp,
      c.target.z + c.dist * cp * Math.cos(c.yaw * deg)
    );
    this.camera.lookAt(c.target);
    this.camera.updateMatrixWorld();   // keep picking in sync with what is on screen
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.goal.dist = this.fitDistance(this.view);
    if (!this.started) { this.cam.dist = this.goal.dist; this.started = true; }
    this.dirty = true;
  }

  loop() {
    requestAnimationFrame(this.loop);
    const c = this.cam, g = this.goal, k = 0.18;
    let moving = false;
    for (const key of ['yaw', 'pitch', 'dist']) {
      const d = g[key] - c[key];
      if (Math.abs(d) > 0.01) { c[key] += d * k; moving = true; } else c[key] = g[key];
    }
    if (c.target.distanceTo(g.target) > 0.01) { c.target.lerp(g.target, k); moving = true; } else c.target.copy(g.target);
    if (!moving && !this.dirty) return;
    this.dirty = false;
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);
  }

  /** Picture of the whole character from one angle, trimmed to its edges, on a
   *  transparent background (for the poster). Does not change what is on screen. */
  snapshot(yaw) {
    if (!this.ok) return null;
    const saved = { ...this.cam, target: this.cam.target.clone() };
    const layer = this.layer;
    this.outerMat.opacity = 1;
    for (const g of this.ghosts) g.visible = false;
    Object.assign(this.cam, { yaw, pitch: 8, dist: this.fitDistance('all') });
    this.cam.target.set(...VIEWS.all.target);
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);
    const src = this.canvas;
    // trim the empty sky around the character
    const tmp = document.createElement('canvas');
    tmp.width = src.width; tmp.height = src.height;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(src, 0, 0);
    const d = tctx.getImageData(0, 0, tmp.width, tmp.height).data;
    let x0 = tmp.width, y0 = tmp.height, x1 = -1, y1 = -1;
    for (let y = 0; y < tmp.height; y++) for (let x = 0; x < tmp.width; x++) {
      if (d[(y * tmp.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    // put everything back the way it was
    Object.assign(this.cam, saved);
    this.setLayer(layer);
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);
    if (x1 < 0) return null;
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(tmp, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  /* ---------------- picking ---------------- */
  /** Which skin pixel is under this screen point? null if the sky. */
  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.applyCamera();
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.meshes[this.layer], false)[0];
    if (!hit || !hit.uv) return null;
    const part = hit.object.userData.part;
    const face = GROUP_FACES[Math.floor(hit.faceIndex / 2)];
    const r = faceRect(part, face, this.layer);
    let x = Math.floor(hit.uv.x * SIZE), y = Math.floor((1 - hit.uv.y) * SIZE);
    x = Math.min(Math.max(x, r.x), r.x + r.w - 1);
    y = Math.min(Math.max(y, r.y), r.y + r.h - 1);
    return { part, face, x, y, rect: r, layer: this.layer };
  }

  /** Screen position of the centre of a part's face (used by automated tests). */
  screenPointOf(part, face = 'front') {
    const mesh = this.meshes[this.layer].find(m => m.userData.part === part);
    const p = PARTS[part];
    const off = { front: [0, 0, p.d / 2], back: [0, 0, -p.d / 2], top: [0, p.h / 2, 0], bottom: [0, -p.h / 2, 0], right: [-p.w / 2, 0, 0], left: [p.w / 2, 0, 0] }[face];
    const v = new THREE.Vector3(...off).add(mesh.position);
    this.applyCamera();
    v.project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height };
  }

  /* ---------------- touch ---------------- */
  bindPointer() {
    const el = this.canvas;
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (this.pointer) return;                       // palm / second finger: ignore
      const hit = this.pick(e.clientX, e.clientY);
      this.pointer = {
        id: e.pointerId, mode: hit ? 'paint' : 'turn',
        x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY,
        yaw: this.cam.yaw, pitch: this.cam.pitch, lastKey: hit ? hit.x + ',' + hit.y : null
      };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (hit) this.handlers.strokeStart(hit);
    });

    el.addEventListener('pointermove', e => {
      const p = this.pointer;
      if (!p || e.pointerId !== p.id) return;
      e.preventDefault();
      if (p.mode === 'turn') {
        this.cam.yaw = this.goal.yaw = p.yaw - (e.clientX - p.x) * 0.45;
        this.cam.pitch = this.goal.pitch = Math.max(-35, Math.min(75, p.pitch + (e.clientY - p.y) * 0.3));
        this.dirty = true;
        return;
      }
      // paint: sample along the finger's path so fast swipes leave no gaps
      const dx = e.clientX - p.lastX, dy = e.clientY - p.lastY;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3));
      const hits = [];
      for (let s = 1; s <= steps; s++) {
        const h = this.pick(p.lastX + dx * s / steps, p.lastY + dy * s / steps);
        if (!h) continue;
        const key = h.x + ',' + h.y;
        if (key === p.lastKey) continue;
        p.lastKey = key;
        hits.push(h);
      }
      p.lastX = e.clientX; p.lastY = e.clientY;
      if (hits.length) this.handlers.strokeMove(hits);
    });

    const end = e => {
      const p = this.pointer;
      if (!p || e.pointerId !== p.id) return;
      this.pointer = null;
      if (p.mode === 'paint') this.handlers.strokeEnd();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    // Stop iOS from scrolling / zooming the page while drawing.
    for (const t of ['touchstart', 'touchmove', 'gesturestart']) el.addEventListener(t, e => e.preventDefault(), { passive: false });
  }
}
