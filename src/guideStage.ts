// The Guide's picture of a wonder or a unit (sheets.ts): the game's own
// model, turning slowly on the page with nothing behind it (dragged, it
// turns by hand). One small renderer of its own, made the first time a
// page asks for a picture, its canvas moved into whichever page is open.
// A unit is stood by the game's unit view (unitView.ts) on a patch of
// globe so small it is flat, as the units page does; a wonder is painted
// as a city paints it (flatPainter.ts).
import * as THREE from 'three';
import type { ArchCiv } from './architecture.ts';
import { modelGeometry } from './buildingCatalog.ts';
import { FlatPainter } from './flatPainter.ts';
import type { UnitKey } from './rules.ts';
import { UNIT_LOOK, colsOf, unitModel } from './unitModels.ts';
import { UnitView } from './unitView.ts';
import { wonderModelKind, type SiteModel } from './wonderModels.ts';

export type StageSpec = { readonly kind: 'wonder'; readonly key: SiteModel } | { readonly kind: 'unit'; readonly key: UnitKey; readonly civ: ArchCiv; readonly color: string };

const STEP = 0.002;               // the patch's tile step (radians): flat to a hair
const TURN = 0.28;                // how fast it turns by itself (radians a second)

export class GuideStage {
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.05, 400);
  private readonly globeCamera = new THREE.PerspectiveCamera();
  // (The sun: over the viewer's left shoulder wherever the camera has turned to, so the model's near side is always lit.)
  private readonly sun = new THREE.DirectionalLight(0xffedd3, 1.9);
  private subject = new THREE.Group();
  private view: UnitView | null = null;
  private shown = '';
  private host: HTMLElement | null = null;
  private raf = 0;
  private angle = 0.6; private tilt = 0.42; private radius = 6; private aim = 0.5;
  private drag: { x: number; y: number } | null = null;
  private last = 0;

  constructor() {
    this.scene.add(new THREE.HemisphereLight(0xd9e9fc, 0x6a5a40, 1.15));
    this.scene.add(this.sun, this.sun.target, this.subject);
  }

  /** Show `spec` in `host` (the same as is shown already: only moved there). */
  show(host: HTMLElement, spec: StageSpec): void {
    const r = this.renderer ??= this.make();
    const key = spec.kind === 'unit' ? `u|${spec.key}|${spec.civ}|${spec.color}` : `w|${spec.key}`;
    if (key !== this.shown) { this.clear(); this.shown = key; if (spec.kind === 'unit') this.unit(spec.key, spec.civ, spec.color); else this.wonder(spec.key); this.angle = 0.6; this.tilt = 0.42; }
    this.host = host;
    host.appendChild(r.domElement);
    const w = Math.max(200, host.clientWidth), h = Math.max(160, host.clientHeight);
    r.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  }
  /** Nothing to show: the loop stops (what was shown is kept for the next page that asks for it). */
  hide(): void { cancelAnimationFrame(this.raf); this.raf = 0; this.host = null; this.renderer?.domElement.remove(); }

  private make(): THREE.WebGLRenderer {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.setClearColor(0x000000, 0);
    const c = r.domElement;
    c.style.cssText = 'display:block;width:100%;height:100%;cursor:grab;touch-action:none';
    c.addEventListener('pointerdown', (e) => { this.drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; });
    c.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.angle -= (e.clientX - this.drag.x) * 0.01;
      this.tilt = Math.min(1.35, Math.max(0.08, this.tilt + (e.clientY - this.drag.y) * 0.006));
      this.drag = { x: e.clientX, y: e.clientY };
    });
    const up = () => { this.drag = null; c.style.cursor = 'grab'; };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    return r;
  }
  private clear(): void {
    this.view?.dispose();
    this.view = null;
    this.subject.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.scene.remove(this.subject);
    this.subject = new THREE.Group();
    this.scene.add(this.subject);
  }
  // A unit, as the game stands it: its formation, at ease, a figure one unit tall.
  private unit(type: UnitKey, civ: ArchCiv, color: string): void {
    const view = new UnitView({ center: (t) => new THREE.Vector3(0, Math.cos(t * STEP), Math.sin(t * STEP)), ground: () => ({ ground: 0, water: -1 }), step: STEP },
      () => new THREE.Sprite(new THREE.SpriteMaterial({ visible: false })));
    view.group.scale.setScalar(1 / view.size);
    view.group.position.set(0, -1 / view.size, 0);
    view.sync([{ id: 1, type, civ, color, tile: 0, hp: 100, suffrage: false }], performance.now() / 1000);
    this.subject.add(view.group);
    this.view = view;
    // (As far off as its formation is wide: a ship or an aircraft is wide.)
    const look = UNIT_LOOK[type], box = new THREE.Box3().setFromBufferAttribute(unitModel(type, civ).getAttribute('position') as THREE.BufferAttribute);
    const wide = (colsOf(type, look.count) - 1) * look.spacing[0] + (box.max.x - box.min.x), tall = box.max.y - box.min.y;
    this.radius = Math.max(4.6, wide * 1.7 + 2, tall * 3.2);
    this.aim = Math.max(0.5, tall * 0.45);
  }
  // A wonder, as a city paints it, fitted to a figure's reach.
  private wonder(m: SiteModel): void {
    const kind = wonderModelKind(m), g = modelGeometry(kind);
    g.computeBoundingBox();
    const b = g.boundingBox!, half = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), s = 3.1 / Math.max(half * 2, b.max.y);
    const paint = new FlatPainter();
    paint.model(kind, new THREE.Vector3(0, 0, 0), 0, new THREE.Vector3(s, s, s), 0xffffff);
    paint.flush(this.subject);
    this.radius = 5.6;
    this.aim = b.max.y * s * 0.46;
  }
  private readonly tick = (): void => {
    this.raf = 0;
    const r = this.renderer, host = this.host;
    if (!r || !host || !host.isConnected) { this.hide(); return; }
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.drag) this.angle += TURN * dt;
    const c = this.camera, e = this.tilt, a = this.angle;
    c.position.set(this.radius * Math.sin(a) * Math.cos(e), this.aim + this.radius * Math.sin(e), this.radius * Math.cos(a) * Math.cos(e));
    c.lookAt(0, this.aim, 0);
    c.updateMatrixWorld();
    this.sun.position.set(this.radius * Math.sin(a - 0.7), this.aim + this.radius * 1.1, this.radius * Math.cos(a - 0.7));
    this.sun.target.position.set(0, this.aim, 0);
    if (this.view) {
      // (The camera as the unit view sees it, on its own patch of globe: what is in sight is judged there.)
      const v = this.view, gc = this.globeCamera;
      gc.copy(c, false);
      gc.position.copy(c.position).multiplyScalar(v.size).add(new THREE.Vector3(0, 1, 0));
      gc.near = c.near * v.size; gc.far = c.far * v.size;
      gc.updateProjectionMatrix();
      gc.updateMatrixWorld(true);
      v.update(now / 1000, gc, Infinity);
    }
    r.render(this.scene, c);
    this.raf = requestAnimationFrame(this.tick);
  };
}
