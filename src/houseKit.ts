// The kit the lot models are built from (houses.ts and the style files):
// primitives in tile steps, a building's body and its facades, the yard.
// Units are tile steps; the origin is the middle of the lot on the ground,
// the front (+z) faces its street.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cone, cyl, part, tf, type Tf } from './propCatalog.ts';
import type { Floors, Footprint } from './town/geometry.ts';
import type { Rng } from './rng.ts';

export type G = THREE.BufferGeometry;
// A style's model of a lot.
export type Build = (l: Lot) => G[];
// A style's two shops (two trades: variants 3 and 4) and its works (variant 5): styles/trade.
export interface Trade { readonly shops: readonly [Build, Build]; readonly works: Build }
// ---------- primitives (tile steps) ----------

export const P = (g: G, c: number, o: Tf = {}) => part(g, c, tf(o));
export const E = 0.00025; // how far details stand proud of a wall
// Details lie in layers off a wall, so none share a plane (they would
// flicker): painted bands and strips lowest, window frames over them,
// windows and doors (E) over both, anything laid on those at E * 2 and up.
export const BAND = E * 0.4, FRAME = E * 0.7;
// (The building's own walls, the first box or frustum its body's size: their
// colour, for its variant's wing and gables.)
function noteWalls(w: number, d: number, c: number): void {
  const b = VARIANT.body;
  if (b && VARIANT.wall === null && Math.abs(w - b.w) < 0.003 && Math.abs(d - b.d) < 0.003) VARIANT.wall = c;
}
// A closed box standing on y = o.y (walls and a top; no floor).
export function box(w: number, h: number, d: number, c: number, o: Tf = {}, top = c): G[] {
  noteWalls(w, d, c);
  return [
    P(new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0).scale(w, h, d), c, o),
    P(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, h, 0), top, o),
  ];
}
// Four walls only (an open box: a parapet, a fence, a yard wall).
export const ring = (w: number, h: number, d: number, c: number, o: Tf = {}) =>
  P(new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0).scale(w, h, d), c, o);
// A flat patch on the ground (y slightly up so it shows over the terrain).
export const patch = (w: number, d: number, c: number, x = 0, z = 0, y = 0.0003, ry = 0) =>
  P(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), c, { x, y, z, ry });
// A frustum: a w0 × d0 base rising h to a w1 × d1 top (8 triangles; the top
// closed when `top` is given).
export function frustum(w0: number, d0: number, w1: number, d1: number, h: number, c: number, o: Tf = {}, top?: number): G[] {
  noteWalls(w1, d1, c);
  const a = [w0 / 2, d0 / 2], b = [w1 / 2, d1 / 2];
  const q = (x0: number, z0: number, x1: number, z1: number, x2: number, z2: number, x3: number, z3: number) => [x0, 0, z0, x1, 0, z1, x2, h, z2, x0, 0, z0, x2, h, z2, x3, h, z3];
  const p = [
    ...q(-a[0]!, a[1]!, a[0]!, a[1]!, b[0]!, b[1]!, -b[0]!, b[1]!),
    ...q(a[0]!, -a[1]!, -a[0]!, -a[1]!, -b[0]!, -b[1]!, b[0]!, -b[1]!),
    ...q(a[0]!, a[1]!, a[0]!, -a[1]!, b[0]!, -b[1]!, b[0]!, b[1]!),
    ...q(-a[0]!, -a[1]!, -a[0]!, a[1]!, -b[0]!, b[1]!, -b[0]!, -b[1]!),
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const out = [P(g, c, o)];
  if (top !== undefined) out.push(P(new THREE.PlaneGeometry(w1, d1).rotateX(-Math.PI / 2).translate(0, h, 0), top, o));
  return out;
}
// A gable roof over w × d, h high, its ridge along x (or along z: `alongZ`).
export function gable(w: number, d: number, h: number, c: number, o: Tf = {}, alongZ = false, end = c): G[] {
  if (VARIANT.free) {
    VARIANT.roof ??= c;
    VARIANT.roofY ??= o.y ?? 0;
    const m = VARIANT_LOOK[VARIANT.v % VARIANTS]!;
    if (m.roof === 'hip') return [freeHip(w, d, h * m.pitch, c, o)];
    h *= m.pitch;
  }
  return gableShape(w, d, h, c, o, alongZ, end);
}
function gableShape(w: number, d: number, h: number, c: number, o: Tf = {}, alongZ = false, end = c): G[] {
  if (alongZ) return gableShape(d, w, h, c, { ...o, ry: (o.ry ?? 0) + Math.PI / 2 }, false, end);
  const x = w / 2, z = d / 2;
  const slopes = new THREE.BufferGeometry();
  slopes.setAttribute('position', new THREE.Float32BufferAttribute([
    -x, 0, z, x, 0, z, x, h, 0, -x, 0, z, x, h, 0, -x, h, 0,
    x, 0, -z, -x, 0, -z, -x, h, 0, x, 0, -z, -x, h, 0, x, h, 0,
  ], 3));
  const ends = new THREE.BufferGeometry();
  ends.setAttribute('position', new THREE.Float32BufferAttribute([-x, 0, -z, -x, 0, z, -x, h, 0, x, 0, z, x, 0, -z, x, h, 0], 3));
  return [P(slopes, c, o), P(ends, end, o)];
}
// A hipped roof over w × d, h high (its ridge along the longer side).
export function hip(w: number, d: number, h: number, c: number, o: Tf = {}): G {
  if (VARIANT.free) {
    VARIANT.roof ??= c;
    VARIANT.roofY ??= o.y ?? 0;
    const m = VARIANT_LOOK[VARIANT.v % VARIANTS]!;
    if (m.roof === 'gable' || m.roof === 'gableAcross') {
      // (Its ends in the walls' colour, as a gable's are.)
      const across = (m.roof === 'gableAcross') === (w >= d);
      return mergeGeometries(gableShape(w, d, h * m.pitch, c, o, across, VARIANT.wall ?? c).map((g) => (g.index ? g.toNonIndexed() : g)))!;
    }
    h *= m.pitch;
  }
  return freeHip(w, d, h, c, o);
}
function freeHip(w: number, d: number, h: number, c: number, o: Tf = {}): G {
  const x = w / 2, z = d / 2, r = Math.max(0, (Math.max(w, d) - Math.min(w, d)) / 2);
  const [rx, rz] = w >= d ? [r, 0] : [0, r];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    -x, 0, z, x, 0, z, rx, h, rz, -x, 0, z, rx, h, rz, -rx, h, -rz,
    x, 0, -z, -x, 0, -z, -rx, h, -rz, x, 0, -z, -rx, h, -rz, rx, h, rz,
    x, 0, z, x, 0, -z, rx, h, rz, -x, 0, -z, -x, 0, z, -rx, h, -rz,
  ], 3));
  // (Front and back are trapezoids and the ends triangles when the ridge
  // runs along x; along z they swap, with the same faces.)
  return P(g, c, o);
}
export const shrub = (x: number, z: number, r: number, c: number) => P(new THREE.OctahedronGeometry(r, 0), c, { x, y: r * 0.7, z, sy: 0.8 });
export function tree(x: number, z: number, s: number, crown: number): G[] {
  return [cyl(0.0007 * s, 0.0005 * s, 0.006 * s, 3, 0x6a5038, { x, z }), P(new THREE.OctahedronGeometry(0.0045 * s, 0), crown, { x, y: 0.008 * s, z, sy: 1.1 })];
}
export const cypress = (x: number, z: number, s: number) => [cyl(0.0005 * s, 0.0004 * s, 0.002 * s, 3, 0x5a4030, { x, z }), cone(0.0018 * s, 0.013 * s, 5, 0x3f5a35, { x, y: 0.0015 * s, z })];
export function palm(x: number, z: number, s: number): G[] {
  return [cyl(0.0006 * s, 0.0004 * s, 0.011 * s, 3, 0x7a6448, { x, z, rz: 0.08 }), P(new THREE.OctahedronGeometry(0.004 * s, 0), 0x5e8a44, { x: x + 0.0008 * s, y: 0.011 * s, z, sy: 0.3 })];
}

// ---------- the building body and its facades ----------

export interface Body { x: number; z: number; w: number; d: number; y: number; h: number }
export type Face = 'front' | 'back' | 'left' | 'right';
export const FACE_TURN: Record<Face, number> = { front: 0, back: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };
// A quad on a face of a body: `along` from the face's middle, `y` up from the ground, w × h.
export function onFace(b: Body, face: Face, along: number, y: number, w: number, h: number, c: number, out = E): G {
  const g = new THREE.PlaneGeometry(w, h).translate(along, y + h / 2, 0).rotateY(FACE_TURN[face]);
  const [dx, dz] = face === 'front' ? [0, b.d / 2 + out] : face === 'back' ? [0, -b.d / 2 - out] : face === 'right' ? [b.w / 2 + out, 0] : [-b.w / 2 - out, 0];
  return P(g, c, { x: b.x + dx, z: b.z + dz });
}
export const faceWidth = (b: Body, f: Face) => (f === 'front' || f === 'back' ? b.w : b.d);
// Windows on a face, floor by floor: as many as fit `spacing` apart (the
// middle of the ground floor of the front left for the door when `door`).
const WINDOW_GROW = 1.3;
export interface WinOpts { w: number; h: number; spacing: number; sill: number; color: number; frame?: number | undefined; shutter?: number | undefined; door?: boolean; doorW?: number; floors: number; storey: number; base: number }
export function windows(b: Body, face: Face, o: WinOpts): G[] {
  const out: G[] = [], fw = faceWidth(b, face), n = Math.max(1, Math.floor((fw - 0.004) / o.spacing));
  // (Larger than the style names them, WINDOW_GROW, where their bay has the room: openings that read from where a
  // town is looked at. Each set in its wall: a reveal round it in the wall's shade, a sill under it catching the
  // light (the sill on houses of one or two floors: a taller one has too many windows for it); a home's, whose walls' colour is known.)
  // (An earthen style's only: the others stand as their styles drew them.)
  const dress = VARIANT.free && VARIANT.earthen, grow = dress ? WINDOW_GROW : 1;
  const bay = fw / n, wall = dress && o.floors <= 4 ? VARIANT.wall : null;
  const gw = Math.max(o.w, Math.min(o.w * grow, bay * (o.shutter !== undefined ? 0.36 : 0.6))), gh = Math.max(o.h, Math.min(o.h * grow, o.storey - o.sill - 0.001));
  const frame = o.frame ?? (wall !== null ? shade(wall, 0.64) : undefined);
  for (let f = 0; f < o.floors; f++) {
    for (let i = 0; i < n; i++) {
      const along = (i - (n - 1) / 2) * bay;
      if (o.door && f === 0 && face === 'front' && Math.abs(along) < bay / 2) continue;
      // (A door of a known width, `doorW`, in the middle of the front: no window on the ground floor that it would cross, shutters and all.)
      if (o.doorW !== undefined && f === 0 && face === 'front' && Math.abs(along) - (o.shutter !== undefined ? o.w * 1.03 : o.w / 2) < o.doorW / 2) continue;
      const y = b.y + o.base + f * o.storey + o.sill;
      // (Beside the door, as the style drew them: its door is as wide as it left room for.)
      const beside = o.door === true && f === 0 && face === 'front', w = beside ? o.w : gw, h = beside ? o.h : gh;
      if (frame !== undefined) out.push(onFace(b, face, along, y - 0.0005, w + 0.001, h + 0.001, frame, FRAME));
      out.push(onFace(b, face, along, y, w, h, o.color));
      if (wall !== null && o.floors <= 2) out.push(onFace(b, face, along, y - 0.0007, w + 0.0014, 0.0005, shade(wall, 1.16), E * 1.5));
      if (o.shutter !== undefined) for (const s of [-1, 1]) out.push(onFace(b, face, along + s * (w / 2 + w * 0.28), y, w * 0.5, h, o.shutter));
    }
  }
  return out;
}

// ---------- the yard ----------

// (use: what the building is: a home, a shop, a works; styles/trade builds the last two.)
export interface Lot { lw: number; ld: number; floors: Floors; H: number; v: number; rand: Rng; fp: Footprint; use: VariantUse }
// The building's place on its lot: a share of the lot's width and depth,
// set back from the front by `setback` (tile steps).
// (Its variant's massing: VARIANT_LOOK, kept on the lot.)
const PLACE_ROOM = 0.007;
export function place(l: Lot, cw: number, cd: number, setback: number): Body {
  const m = VARIANT.free ? VARIANT_LOOK[VARIANT.v % VARIANTS]! : VARIANT_LOOK[0]!;
  // (Its eaves and ends' details room inside the lot: PLACE_ROOM.)
  // (A tower no larger than its style has it: its podium round it.)
  const mw = l.floors === 12 ? Math.min(1, m.w) : m.w, md = l.floors === 12 ? Math.min(1, m.d) : m.d;
  const w = Math.min(2 * l.lw * cw * mw, 2 * (l.lw - PLACE_ROOM)), d = Math.min(2 * l.ld * cd * md, 2 * (l.ld - PLACE_ROOM));
  const x = Math.max(-(l.lw - PLACE_ROOM) + w / 2, Math.min(l.lw - PLACE_ROOM - w / 2, m.dx * l.lw * 2));
  const z = Math.max(-(l.ld - PLACE_ROOM) + d / 2, l.ld - setback - d / 2);
  const b = { x, z, w, d, y: 0, h: l.H };
  if (VARIANT.free && !VARIANT.body) VARIANT.body = b;
  return b;
}
// The ground of the lot, a path from the door to the street.
// (Both darker and earthier than the style names them, YARD_SHADE, PATH_SHADE: ground lived on, under walls that
// stand lighter than it; the path the paler of the two, as feet wear it.)
const YARD_SHADE = [0.62, 0.57, 0.5] as const, PATH_SHADE = [0.8, 0.76, 0.7] as const;
const shaded = (c: number, k: readonly [number, number, number]): number =>
  (Math.round(((c >> 16) & 255) * k[0]) << 16) | (Math.round(((c >> 8) & 255) * k[1]) << 8) | Math.round((c & 255) * k[2]);
// The shade a building casts on the ground at its foot whatever the sun (the sky's light shut out by its walls): a
// band of the yard round its body, darkest against the walls (CONTACT_SHADE), fading out CONTACT_REACH from them (no
// farther than the lot's edge).
// (Over all a style lays flat in its yard, which lie at 0.0003 to 0.0009, a ten-thousandth apart: on a plane of its own, never one of theirs.)
const CONTACT_REACH = 0.005, CONTACT_SHADE = 0.34, CONTACT_Y = 0.00105;
function contact(l: Lot, b: Body, c: number): G[] {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, y = CONTACT_Y;
  const X0 = Math.max(-l.lw * 0.98, x0 - CONTACT_REACH), X1 = Math.min(l.lw * 0.98, x1 + CONTACT_REACH), Z0 = Math.max(-l.ld * 0.98, z0 - CONTACT_REACH), Z1 = Math.min(l.ld * 0.98, z1 + CONTACT_REACH);
  const inner = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const, outer = [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]] as const;
  return inner.map((p, k) => {
    const q = inner[(k + 1) % 4]!, P1 = outer[k]!, Q1 = outer[(k + 1) % 4]!;
    // (A plane's four corners moved to the band's: the first two against the wall.)
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pos = g.getAttribute('position');
    pos.setXYZ(0, p[0], y, p[1]); pos.setXYZ(1, q[0], y, q[1]); pos.setXYZ(2, P1[0], y, P1[1]); pos.setXYZ(3, Q1[0], y, Q1[1]);
    const out = P(g, c), col = out.getAttribute('color'), op = out.getAttribute('position');
    for (let v = 0; v < col.count; v++) {
      const near = Math.abs(op.getX(v) - Math.max(x0, Math.min(x1, op.getX(v)))) + Math.abs(op.getZ(v) - Math.max(z0, Math.min(z1, op.getZ(v)))) < 1e-6;
      if (near) col.setXYZ(v, col.getX(v) * CONTACT_SHADE, col.getY(v) * CONTACT_SHADE, col.getZ(v) * CONTACT_SHADE);
    }
    return out;
  });
}
export function yard(l: Lot, b: Body, ground: number, path: number, pathW = 0.005): G[] {
  const out = [patch(2 * l.lw * 0.98, 2 * l.ld * 0.98, shaded(ground, YARD_SHADE))];
  const front = b.z + b.d / 2, len = l.ld - front;
  if (len > 0.001) out.push(patch(pathW, len, shaded(path, PATH_SHADE), b.x, front + len / 2, 0.0005));
  out.push(...contact(l, b, shaded(ground, YARD_SHADE)));
  return out;
}
// A fence or wall round the lot (open at the path).
export function fence(l: Lot, h: number, c: number, gap = 0.008): G[] {
  const w = 2 * l.lw * 0.96, d = 2 * l.ld * 0.96, side = (w - gap) / 2;
  return [
    ...box(0.0007, h, d, c, { x: -w / 2 }), ...box(0.0007, h, d, c, { x: w / 2 }), ...box(w, h, 0.0007, c, { z: -d / 2 }),
    ...box(side, h, 0.0007, c, { x: -(gap + side) / 2, z: d / 2 }), ...box(side, h, 0.0007, c, { x: (gap + side) / 2, z: d / 2 }),
  ];
}
// Shrubs along the back and the sides of the yard, where there is room.
export function plant(l: Lot, b: Body, n: number, c: number, r = 0.0026): G[] {
  const out: G[] = [];
  const spots: [number, number][] = [[-l.lw * 0.7, -l.ld * 0.75], [l.lw * 0.7, -l.ld * 0.75], [-l.lw * 0.75, l.ld * 0.7], [l.lw * 0.75, l.ld * 0.7], [0, -l.ld * 0.8]];
  for (const [x, z] of spots) {
    if (out.length >= n) break;
    const inside = Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r;
    if (!inside) out.push(shrub(x, z, r * (0.8 + 0.4 * l.rand()), c));
  }
  return out;
}
export const pick = <T>(l: Lot, xs: readonly T[]): T => xs[(l.v * 2) % xs.length]!;

// ---------- smoke ----------

// Where smoke rises from a model being built (a chimney's top, a kiln's
// flue: houses.ts houseSmoke), in the lot's frame; render.ts sends it up.
export const SMOKE: { at: [number, number, number][] | null } = { at: null };
export function smokeFrom(x: number, y: number, z: number): void { SMOKE.at?.push([x, y, z]); }
// A chimney's height (from y, h high) on a home whose variant pitches its
// roofs steeper: what stands above the roof's foot stretched as the roof
// is, so the chimney still clears it.
export function rise(y: number, h: number): number {
  const m = VARIANT_LOOK[VARIANT.v % VARIANTS]!, foot = VARIANT.roofY ?? VARIANT.body?.h;
  if (!VARIANT.free || foot === undefined || m.pitch <= 1 || y + h <= foot) return h;
  return foot + (y + h - foot) * m.pitch + 0.0008 - y; // (and a hair more: out of the roof)
}
// A chimney: a stack w × d, h high, on o.y (its top `cap`, darker if
// given), its smoke declared at its top. (Every chimney is built so, or
// declares its top with smokeFrom: only a declared chimney smokes.)
export function chimney(w: number, h: number, d: number, c: number, o: Tf = {}, cap = c): G[] {
  h = rise(o.y ?? 0, h);
  smokeFrom(o.x ?? 0, (o.y ?? 0) + h, o.z ?? 0);
  return box(w, h, d, c, o, cap);
}

// ---------- variants ----------

// A style's VARIANTS and what each is: two homes, two shops, a works
// (houses.ts). A home is the style's house in its own shape (not only its
// colours): its main body's share of the width and depth and where it
// stands across the lot (w, d, dx: place), its roofs (as the style has
// them, or hipped, or gabled along or across: hip and gable), their
// pitch, mirrored or not, a lower wing beside it where the lot has room.
// A shop and a works are buildings of their own, each style's (styles/trade):
// only `mirror` applies to them.
export const VARIANTS = 5;
export type VariantUse = 'home' | 'shop' | 'works';
export interface VariantLook { use: VariantUse; w: number; d: number; dx: number; roof: 'style' | 'hip' | 'gable' | 'gableAcross'; pitch: number; mirror: boolean; wing: boolean }
// (A skyscraper is offices whatever its variant: its five only its shapes.)
export const useOf = (v: number, floors: Floors): VariantUse => (floors === 12 ? 'home' : VARIANT_LOOK[v % VARIANTS]!.use);
export const VARIANT_LOOK: readonly VariantLook[] = [
  { use: 'home', w: 1, d: 1, dx: 0, roof: 'style', pitch: 1, mirror: false, wing: false },
  { use: 'home', w: 0.74, d: 1.08, dx: -0.1, roof: 'gable', pitch: 1.35, mirror: false, wing: true },
  { use: 'shop', w: 1, d: 0.78, dx: 0, roof: 'style', pitch: 0.7, mirror: true, wing: false },
  { use: 'shop', w: 0.8, d: 0.95, dx: 0.09, roof: 'gableAcross', pitch: 1.15, mirror: true, wing: true },
  { use: 'works', w: 1, d: 1.05, dx: 0, roof: 'gable', pitch: 0.6, mirror: false, wing: false },
];
// The house being built (houses.ts houseGeometry sets it): its variant,
// and what its style gave it so far: its main body, walls' and roofs'
// colours. (free: the variant's shape is taken; off for anything else
// built with the kit.)
// (earthen: a mudbrick or adobe style's, houses.ts EARTHEN: its windows set in their walls, its home trimmed.)
export const VARIANT: { free: boolean; earthen: boolean; v: number; body: Body | null; wall: number | null; roof: number | null; roofY: number | null } = { free: false, earthen: false, v: 0, body: null, wall: null, roof: null, roofY: null };


// The storey layout of a body: floor heights from the walls' height.
export const storeys = (l: Lot, base = 0.15) => ({ floors: l.floors, base: l.H * base / l.floors, storey: (l.H * (1 - base / l.floors)) / l.floors });

// ---------- more shapes ----------

// A dome (a half sphere), r wide, its base at o.y; `sy` squashes or stretches it.
export const dome = (r: number, c: number, o: Tf = {}, n = 8) => P(new THREE.SphereGeometry(r, n, 3, 0, Math.PI * 2, 0, Math.PI / 2), c, o);
// An onion dome: a sphere on its point, a spike on top.
export const onion = (r: number, c: number, o: Tf = {}): G[] => [
  P(new THREE.SphereGeometry(r, 7, 4), c, { ...o, y: (o.y ?? 0) + r * 0.9, sy: 1.15 }),
  cone(r * 0.35, r * 1.4, 4, c, { ...o, y: (o.y ?? 0) + r * 1.9 }),
];
// A 4-sided spire (a tented roof), w across, h high.
export const spire = (w: number, h: number, c: number, o: Tf = {}) => cone(w * Math.SQRT1_2, h, 4, c, { ...o, ry: (o.ry ?? 0) + Math.PI / 4 });
// An arched opening on a face: a w × h rectangle with a half circle on top
// (pointed: a steeper top, for pointed arches).
export function arch(b: Body, face: Face, along: number, y: number, w: number, h: number, c: number, pointed = false, out = E): G[] {
  const top = new THREE.CircleGeometry(w / 2, pointed ? 3 : 6, 0, Math.PI).scale(1, pointed ? 1.5 : 1, 1).translate(along, y + h, 0).rotateY(FACE_TURN[face]);
  const [dx, dz] = face === 'front' ? [0, b.d / 2 + out] : face === 'back' ? [0, -b.d / 2 - out] : face === 'right' ? [b.w / 2 + out, 0] : [-b.w / 2 - out, 0];
  return [onFace(b, face, along, y, w, h, c, out), P(top, c, { x: b.x + dx, z: b.z + dz })];
}
// A round window (a disc) on a face, its middle at `along`, y.
export function disc(b: Body, face: Face, along: number, y: number, r: number, c: number, out = E): G {
  const g = new THREE.CircleGeometry(r, 6).translate(along, y, 0).rotateY(FACE_TURN[face]);
  const [dx, dz] = face === 'front' ? [0, b.d / 2 + out] : face === 'back' ? [0, -b.d / 2 - out] : face === 'right' ? [b.w / 2 + out, 0] : [-b.w / 2 - out, 0];
  return P(g, c, { x: b.x + dx, z: b.z + dz });
}
// A quad on a face turned by `angle` in the face's plane (a brace, a diamond).
export function tilted(b: Body, face: Face, along: number, y: number, w: number, h: number, angle: number, c: number, out = E): G {
  const g = new THREE.PlaneGeometry(w, h).rotateZ(angle).translate(along, y, 0).rotateY(FACE_TURN[face]);
  const [dx, dz] = face === 'front' ? [0, b.d / 2 + out] : face === 'back' ? [0, -b.d / 2 - out] : face === 'right' ? [b.w / 2 + out, 0] : [-b.w / 2 - out, 0];
  return P(g, c, { x: b.x + dx, z: b.z + dz });
}
// A prism: the outline (x, z points, counter-clockwise seen from above) raised h, closed on top.
export function prism(pts: readonly (readonly [number, number])[], h: number, c: number, o: Tf = {}, top = c): G[] {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const walls = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, steps: 1 }).rotateX(-Math.PI / 2);
  // (ExtrudeGeometry makes both caps; the top is redone in its own color.)
  const cap = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, h + 0.00005, 0);
  return [P(walls, c, o), P(cap, top, o)];
}
// A box with its corners cut (an octagon w × d; `cut` of the shorter side).
export function chamfered(w: number, h: number, d: number, cut: number, c: number, o: Tf = {}, top = c): G[] {
  const x = w / 2, z = d / 2, k = Math.min(w, d) * cut;
  return prism([[-x + k, z], [x - k, z], [x, z - k], [x, -z + k], [x - k, -z], [-x + k, -z], [-x, -z + k], [-x, z - k]], h, c, o, top);
}
// Merlons along the top edges of a body (crenellations), about `step` apart.
export function merlons(b: Body, y: number, size: number, step: number, c: number, faces: readonly Face[] = ['front', 'back', 'left', 'right']): G[] {
  const out: G[] = [];
  for (const f of faces) {
    const fw = faceWidth(b, f), n = Math.max(2, Math.floor(fw / step));
    for (let i = 0; i < n; i++) {
      const a = -fw / 2 + (i + 0.5) * (fw / n);
      const [x, z] = f === 'front' ? [a, b.d / 2 - size / 2] : f === 'back' ? [-a, -b.d / 2 + size / 2] : f === 'right' ? [b.w / 2 - size / 2, -a] : [-b.w / 2 + size / 2, a];
      out.push(...box(size, size, size, c, { x: b.x + x, y, z: b.z + z }));
    }
  }
  return out;
}
// Vertical strips on a face, `step` apart (fins, piers, boards).
export function strips(b: Body, face: Face, y: number, h: number, w: number, step: number, c: number, out = BAND): G[] {
  const fw = faceWidth(b, face), n = Math.max(1, Math.floor(fw / step));
  return Array.from({ length: n + 1 }, (_, i) => onFace(b, face, -fw / 2 + (i * fw) / n, y, w, h, c, out));
}
// Horizontal bands round a body at heights ys (string courses, log lines).
export const bands = (b: Body, ys: readonly number[], h: number, c: number, faces: readonly Face[] = ['front', 'back', 'left', 'right']): G[] =>
  ys.flatMap((y) => faces.map((f) => onFace(b, f, 0, y, faceWidth(b, f), h, c, BAND)));
// A tree with a flat, wide crown (an acacia, a pine), a slender one (a birch).
export const flatTree = (x: number, z: number, s: number, crown: number): G[] => [
  cyl(0.0006 * s, 0.0005 * s, 0.008 * s, 3, 0x6a5038, { x, z }), P(new THREE.OctahedronGeometry(0.006 * s, 0), crown, { x, y: 0.009 * s, z, sy: 0.35 }),
];
export const birch = (x: number, z: number, s: number): G[] => [
  cyl(0.0005 * s, 0.0004 * s, 0.01 * s, 3, 0xe8e4dc, { x, z }), P(new THREE.OctahedronGeometry(0.0035 * s, 0), 0x7a9a48, { x, y: 0.011 * s, z, sy: 1.5 }),
];
// A closed cylinder (walls and a top), r0 at the foot, r1 at the top.
export const drum = (r0: number, r1: number, h: number, n: number, c: number, o: Tf = {}, top = c): G[] => [
  cyl(r0, r1, h, n, c, o), P(new THREE.CircleGeometry(r1, n).rotateX(-Math.PI / 2).translate(0, h, 0), top, o),
];
// A color darkened (k < 1) or lightened (k > 1).
export const shade = (c: number, k: number): number => {
  const f = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
// The faces of a body, all four, and those a passer-by sees.
export const ALL: readonly Face[] = ['front', 'back', 'left', 'right'];
export const SEEN: readonly Face[] = ['front', 'left', 'right'];
// Heights a step apart up a body, from `from` to below `to`.
export const steps = (from: number, to: number, step: number): number[] => {
  const out: number[] = [];
  for (let y = from; y < to - 1e-9; y += step) out.push(y);
  return out;
};

// ---------- what every home gains ----------

// What a home's own style did not give it, added to any style's (houses.ts houseGeometry, after the style built it):
// where its roof is flat, a parapet's lip and its shadow under it, beams' ends out of an earthen wall, things left
// on the roof (a rug, jars, a shade of cloth on poles), stairs up the side of a two-floor house; under a pitched
// roof, the eaves' shadow along the walls' tops; an awning over the door; in the yard, crates, jars, a barrel,
// firewood, washing on a line. Each only where there is room: nothing built stands there already (taken), and the
// body's box does reach its top at its full size (some styles' step in, or stand on posts: those keep only the yard's).
const CLOTH = [0xb5452f, 0x2f7f86, 0xd9a441, 0x3f5fa8, 0xe6dcc4, 0x8a3f6a] as const;
// (The shadow lines under a parapet and the eaves: nearer the wall than a style's own bands, BAND, which lie over them.)
const SHADOW_BAND = BAND * 0.5;
const WOOD = 0x5a4030, CLAY = 0x9a6244, CRATE = 0x8a6a45, LOGS = 0x6a4a30;
// (By its faces, not its corners: a wide step or a platform has none near its middle. A face counts where its
// outline's box on the ground reaches the spot and it rises over y0.)
function taken(built: readonly G[], x: number, z: number, r: number, y0: number): boolean {
  for (const g0 of built) {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.getAttribute('position');
    for (let t = 0; t + 2 < p.count; t += 3) {
      if (Math.max(p.getY(t), p.getY(t + 1), p.getY(t + 2)) <= y0) continue;
      if (Math.min(p.getX(t), p.getX(t + 1), p.getX(t + 2)) < x + r && Math.max(p.getX(t), p.getX(t + 1), p.getX(t + 2)) > x - r
        && Math.min(p.getZ(t), p.getZ(t + 1), p.getZ(t + 2)) < z + r && Math.max(p.getZ(t), p.getZ(t + 1), p.getZ(t + 2)) > z - r) return true;
    }
  }
  return false;
}
function reaches(built: readonly G[], x: number, y: number, z: number): boolean {
  for (const g of built) {
    const p = g.getAttribute('position');
    for (let v = 0; v < p.count; v++) if (Math.abs(p.getX(v) - x) < 0.0009 && Math.abs(p.getY(v) - y) < 0.0009 && Math.abs(p.getZ(v) - z) < 0.0009) return true;
  }
  return false;
}
export function trim(l: Lot, built: readonly G[]): G[] {
  const b = VARIANT.body, wall = VARIANT.wall;
  if (!b || wall === null || l.floors === 12) return [];
  const out: G[] = [], r = l.rand, top = b.y + b.h, x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  const all = (): readonly G[] => [...built, ...out];
  const cloth = (): number => CLOTH[Math.floor(r() * CLOTH.length)]!;
  const boxed = reaches(built, x1, top, z1) && reaches(built, x0, top, z0);
  const flat = VARIANT.roof === null, warm = ((wall >> 16) & 255) > (wall & 255) * 1.15, storey = b.h / l.floors;
  if (boxed) {
    if (flat) {
      out.push(ring(b.w + 0.0009, 0.0015, b.d + 0.0009, shade(wall, 1.1), { x: b.x, y: top, z: b.z }));
      out.push(...ALL.map((f) => onFace(b, f, 0, top - 0.0009, faceWidth(b, f), 0.0009, shade(wall, 0.62), SHADOW_BAND)));
      // Beams' ends along the front, under the roof they carry.
      if (warm && l.floors <= 2 && r() < 0.7) {
        const n = Math.max(2, Math.floor(b.w / 0.0046));
        for (let i = 0; i < n; i++) out.push(...box(0.0007, 0.0007, 0.0018, WOOD, { x: x0 + ((i + 0.5) * b.w) / n, y: top - 0.0032, z: z1 + 0.00073 }));
      }
      // On the roof, toward its corners.
      if (l.floors <= 3 && b.w > 0.014 && b.d > 0.012) {
        const spots = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sz]) => [b.x + sx * (b.w / 2 - 0.0052), b.z + sz * (b.d / 2 - 0.0045)] as const);
        let n = 0;
        for (const [x, z] of spots) {
          if (n >= 2 || r() < 0.4 || taken(all(), x, z, 0.0042, top + 0.0001)) continue;
          n++;
          const k = r();
          if (k < 0.4) {
            // A rug laid out, a band of another colour across it.
            out.push(patch(0.0062, 0.0042, cloth(), x, z, top + 0.00045), patch(0.0062, 0.0011, cloth(), x, z, top + 0.0006));
          } else if (k < 0.7) {
            for (const [dx, dz, s] of [[-0.0012, 0, 1], [0.0011, 0.0008, 0.8], [0.0002, -0.0014, 0.7]] as const) out.push(...drum(0.0009 * s, 0.0006 * s, 0.0022 * s, 5, CLAY, { x: x + dx, y: top, z: z + dz }, shade(CLAY, 0.5)));
          } else {
            // A shade: a cloth on four poles.
            for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) out.push(cyl(0.00025, 0.00025, 0.0042, 3, WOOD, { x: x + sx * 0.0028, y: top, z: z + sz * 0.002 }));
            out.push(P(new THREE.PlaneGeometry(0.0062, 0.0046).rotateX(-Math.PI / 2 + 0.1), cloth(), { x, y: top + 0.0042, z }));
          }
        }
      }
      // Stairs up the side to the roof.
      if (l.floors === 2 && r() < 0.5 && x1 + 0.0036 < l.lw * 0.94 && !taken(all(), x1 + 0.0018, b.z, 0.0016, 0.0012)) {
        const n = 7, run = Math.min(b.d * 0.8, 0.02);
        for (let i = 0; i < n; i++) out.push(...box(0.003, ((i + 1) * b.h) / n, run / n, wall, { x: x1 + 0.0015, z: z1 - 0.001 - (run * (i + 0.5)) / n }));
      }
    } else out.push(...ALL.map((f) => onFace(b, f, 0, top - 0.0016, faceWidth(b, f), 0.0016, shade(wall, 0.6), SHADOW_BAND)));
    // An awning over the door: a cloth sloping out from the wall on two poles.
    if (l.ld - z1 > 0.0065 && r() < 0.45 && !taken(all(), b.x, z1 + 0.003, 0.003, 0.0016)) {
      const sh = storey * 0.8, w = 0.0088;
      out.push(P(new THREE.PlaneGeometry(w, 0.0052).rotateX(-Math.PI / 2 + 0.4), cloth(), { x: b.x, y: sh, z: z1 + 0.0024 }));
      for (const sx of [-1, 1]) out.push(cyl(0.00025, 0.00025, sh - 0.001, 3, WOOD, { x: b.x + sx * w * 0.46, z: z1 + 0.0047 }));
    }
  }
  // In the yard, against the walls.
  const spots: (readonly [number, number])[] = [[x0 - 0.0034, b.z], [x1 + 0.0034, b.z - b.d * 0.25], [b.x - b.w * 0.25, z0 - 0.0034], [b.x + b.w * 0.3, z0 - 0.0034]];
  let n = 0;
  for (const [x, z] of spots) {
    if (n >= 2 || r() < 0.35 || Math.abs(x) > l.lw * 0.9 - 0.003 || Math.abs(z) > l.ld * 0.9 - 0.003 || taken(all(), x, z, 0.0033, 0.0012)) continue;
    n++;
    const k = r();
    if (k < 0.25) out.push(...box(0.0028, 0.0026, 0.0028, CRATE, { x, z }, shade(CRATE, 1.15)), ...box(0.002, 0.0019, 0.002, shade(CRATE, 0.85), { x: x + 0.0027, z: z + 0.0004 }, CRATE));
    else if (k < 0.45) for (const [dx, dz, s] of [[-0.0011, 0, 1], [0.0011, 0.0006, 0.75]] as const) out.push(...drum(0.001 * s, 0.0007 * s, 0.0024 * s, 5, CLAY, { x: x + dx, z: z + dz }, shade(CLAY, 0.5)));
    else if (k < 0.6) out.push(...drum(0.0013, 0.0013, 0.0027, 6, 0x7a5a3a, { x, z }, 0x5a4030));
    else if (k < 0.8) out.push(...box(0.0052, 0.0019, 0.0021, LOGS, { x, z }, shade(LOGS, 1.2)));
    else if (l.floors <= 2) {
      // Washing on a line between two poles.
      const along = Math.abs(x - b.x) > Math.abs(z - b.z);
      for (const e of [-1, 1]) out.push(cyl(0.00025, 0.00025, 0.0048, 3, WOOD, along ? { x, z: z + e * 0.003 } : { x: x + e * 0.003, z }));
      for (const e of [-1, 0, 1]) out.push(P(new THREE.PlaneGeometry(0.0015, 0.0021), cloth(), along ? { x, y: 0.0034, z: z + e * 0.0018, ry: Math.PI / 2 } : { x: x + e * 0.0018, y: 0.0034, z }));
    }
  }
  return out;
}
