// Five of the Classical era's wonders (classical.ts): the Acropolis with
// its Parthenon, the Apadana (Persepolis), the Colosseum, the Great Library and the
// Terracotta Army. Site units (kit.ts), the front +z.

import * as THREE from 'three';
import { prism, ring, frustum } from '../houseKit.ts';
import {
  P, V, assemble, ball, sinkOf, box, cone, cyl, drumC, figure, flat, pane, peristyle, rnd, rod, shade, steps, type G,
  PAD_Y,
} from './kit.ts';
import type { WonderGrounds, WonderPiece } from '../wonderModels.ts';

const MARBLE = 0xe8e2d4, PAVE = 0xc9c0ae, ROCK = 0xa49680, TILE = 0xb5603e, GOLD = 0xe2b84a;

// Parts turned about the vertical by ry, then moved to x, y, z.
function turned(parts: G[], ry: number, x: number, z: number, y = 0): G[] {
  const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(ry));
  for (const p of parts) p.applyMatrix4(m);
  return parts;
}

// ---------- lean pieces (kit.ts's, their hidden faces and spare sides left out) ----------

// A rod from a to b, n-sided, its ends open (they stand in other parts).
function rodO(a: THREE.Vector3, b: THREE.Vector3, r: number, c: number, n = 4): G {
  const l = a.distanceTo(b), g = new THREE.CylinderGeometry(r, r, l, n, 1, true).translate(0, l / 2, 0);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())));
  return P(g.translate(a.x, a.y, a.z), c);
}
// A Doric column (kit.ts column's), its shaft n-sided.
function doric(x: number, y: number, z: number, r: number, h: number, c: number, n = 10): G[] {
  const cap = r * 1.1, sh = h - cap, yc = y + sh;
  return [
    cyl(r, r * 0.85, sh, n, c, { x, y, z }),
    cyl(r * 0.85, r * 1.2, cap * 0.55, 8, c, { x, y: yc, z }),
    ...box(r * 2.5, cap * 0.45, r * 2.5, c, { x, y: yc + cap * 0.55, z }),
  ];
}
// An Ionic column (kit.ts column's): its plinth and base, the shaft, the
// volutes either side under the abacus (their `ends` left open on the smallest).
function ionic(x: number, y: number, z: number, r: number, h: number, c: number, n = 8, ends = true): G[] {
  const cap = r * 1.25, base = r * 0.7, sh = h - base - cap, yc = y + base + sh;
  const out: G[] = [
    ...box(r * 2.7, r * 0.35, r * 2.7, shade(c, 0.95), { x, y, z }),
    cyl(r * 1.32, r * 1.18, r * 0.35, 6, c, { x, y: y + r * 0.35, z }),
    cyl(r, r * 0.85, sh, n, c, { x, y: y + base, z }),
    cyl(r * 0.9, r * 1.05, cap * 0.35, 6, c, { x, y: yc, z }),
    ...box(r * 2.3, cap * 0.22, r * 2.0, c, { x, y: yc + cap * 0.78, z }),
  ];
  for (const s of [-1, 1]) out.push(P(new THREE.CylinderGeometry(cap * 0.42, cap * 0.42, r * 1.9, 5, 1, !ends).rotateX(Math.PI / 2), shade(c, 0.97), { x: x + s * r * 1.05, y: yc + cap * 0.48, z }));
  return out;
}
// kit.ts templeRoof, its tile ribs each a ridge of two faces.
function roof(cx: number, cz: number, w: number, d: number, y: number, c: number, frieze: number, tiles: number, tympanum: number, pitch = 0.24): G[] {
  const out: G[] = [];
  const ah = w * 0.045, fh = w * 0.05, ch = w * 0.022;
  out.push(ring(w, ah * 0.5, d, shade(c, 0.97), { x: cx, y, z: cz }));
  out.push(ring(w + w * 0.006, ah * 0.5, d + w * 0.006, c, { x: cx, y: y + ah * 0.5, z: cz }));
  out.push(ring(w + w * 0.004, fh, d + w * 0.004, frieze, { x: cx, y: y + ah, z: cz }));
  const yc = y + ah + fh;
  out.push(...box(w + w * 0.05, ch, d + w * 0.05, c, { x: cx, y: yc, z: cz }, shade(c, 0.9)));
  const rw = w + w * 0.06, rd = d + w * 0.06, rh = rw * pitch * 0.5, yr = yc + ch;
  const slopes = new THREE.BufferGeometry(), x0 = rw / 2, z0 = rd / 2;
  slopes.setAttribute('position', new THREE.Float32BufferAttribute([
    -x0, 0, -z0, -x0, 0, z0, 0, rh, z0, -x0, 0, -z0, 0, rh, z0, 0, rh, -z0,
    x0, 0, z0, x0, 0, -z0, 0, rh, -z0, x0, 0, z0, 0, rh, -z0, 0, rh, z0,
  ], 3));
  out.push(P(slopes, tiles, { x: cx, y: yr, z: cz }));
  const ribs = Math.round(d / (w * 0.06)), e = w * 0.0035, ribC = shade(tiles, 0.82), sl = Math.hypot(x0, rh);
  const pos: number[] = [];
  for (let i = 0; i <= ribs; i++) {
    const z = cz - z0 + (rd * i) / ribs;
    for (const s of [-1, 1]) {
      // (Up the slope from the eave to the ridge, raised e along its normal.)
      const nx = (s * rh) / sl * e, ny = (x0 / sl) * e + 0.00015;
      const a = [cx + s * x0, yr + 0.00015], b = [cx, yr + rh + 0.00015];
      const q = (p0: number[], p1: number[], p2: number[], p3: number[]) => pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
      q([a[0]!, a[1]!, z - e], [b[0]!, b[1]!, z - e], [b[0]! + nx, b[1]! + ny, z], [a[0]! + nx, a[1]! + ny, z]);
      q([a[0]! + nx, a[1]! + ny, z], [b[0]! + nx, b[1]! + ny, z], [b[0]!, b[1]!, z + e], [a[0]!, a[1]!, z + e]);
    }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.push(P(rg, ribC));
  out.push(rodO(V(cx, yr + rh, cz - z0), V(cx, yr + rh, cz + z0), w * 0.008, shade(tiles, 0.75), 4));
  for (const s of [-1, 1]) {
    const zf = cz + s * (z0 - w * 0.004);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-x0, 0, 0, x0, 0, 0, 0, rh, 0], 3));
    out.push(P(tri, c, { x: cx, y: yr, z: zf }));
    const inner = new THREE.BufferGeometry(), k = 0.78;
    inner.setAttribute('position', new THREE.Float32BufferAttribute([-x0 * k, rh * 0.1, 0, x0 * k, rh * 0.1, 0, 0, rh * 0.86, 0], 3));
    out.push(P(inner, tympanum, { x: cx, y: yr, z: zf + s * 0.0003 }));
    out.push(rodO(V(cx - x0, yr, zf + s * 0.0004), V(cx, yr + rh, zf + s * 0.0004), w * 0.012, c, 4));
    out.push(rodO(V(cx + x0, yr, zf + s * 0.0004), V(cx, yr + rh, zf + s * 0.0004), w * 0.012, c, 4));
    out.push(P(new THREE.ConeGeometry(w * 0.03, w * 0.07, 5, 1, true).translate(0, w * 0.035, 0), shade(c, 1.03), { x: cx, y: yr + rh, z: zf, sz: 0.35 }));
    for (const t of [-1, 1]) out.push(P(new THREE.ConeGeometry(w * 0.02, w * 0.045, 4, 1, true).translate(0, w * 0.022, 0), shade(c, 1.03), { x: cx + t * x0, y: yr, z: zf, sz: 0.4 }));
  }
  return out;
}

// ---------- Athens ----------

// The Acropolis in its own shape, a long rock (some 300 m by 150) entered
// at its western end, the front: its cliffs and the walls along its top; on
// it the Parthenon along the southern side, Doric, eight columns by
// seventeen, low and broad as it stands (its columns a third of its width
// high), its frieze painted, its pediments peopled with marble gods; the
// Erechtheion with its porch of maidens across from it; between them the
// bronze Athena, her spear's point seen from the sea; the Propylaea at the
// head of the ramp that climbs the rock's face, the little temple of Nike
// on its bastion beside. (On a plain pad the rock's length.)
export function parthenon(): G[] {
  const out: G[] = [flat(0.132, 0.264, PAVE, 0, 0, PAD_Y)];
  const outline: [number, number][] = [[-0.06, 0.06], [-0.054, 0.1], [-0.02, 0.108], [0.03, 0.104], [0.058, 0.086], [0.062, 0.02], [0.06, -0.09], [0.04, -0.122], [-0.02, -0.126], [-0.052, -0.108], [-0.062, -0.04]];
  out.push(...prism(outline, 0.03, ROCK, {}, shade(ROCK, 1.05)));
  const k = 0.95, top: [number, number][] = outline.map(([x, z]) => [x * k, z * k - 0.001]);
  out.push(...prism(top, 0.02, shade(ROCK, 1.08), { y: 0.03 }, 0xcfc3a8));
  const Y = 0.05;
  // Walls along the top's edge, open where the Propylaea stand.
  for (let i = 0; i < top.length; i++) {
    if (i === 2) continue;
    const [x0, z0] = top[i]!, [x1, z1] = top[(i + 1) % top.length]!;
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
    const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
    out.push(...box(0.0022, 0.004, len, shade(0xcfc3a8, 0.92), { x: (x0 + x1) / 2 - nx * 0.0013, y: Y, z: (z0 + z1) / 2 - nz * 0.0013, ry }));
  }
  // The Parthenon along the rock, on its southern side (the right).
  out.push(...turned(temple(), 0, 0.024, -0.034, Y));
  // The Erechtheion across from it; the Propylaea at the head of the ramp.
  out.push(...scaled(erechtheion(0, 0, 0), 1.25, -0.04, Y, -0.022));
  out.push(...scaled(propylaea(0, 0, 0), 1.35, 0.012, Y, 0.082));
  // Athena Promachos in bronze between them, on her pedestal, her spear and shield.
  const sx = -0.016, sz = 0.046, BRONZE = 0x7a8a5e;
  out.push(...box(0.0075, 0.005, 0.0075, MARBLE, { x: sx, y: Y, z: sz }), ...box(0.0055, 0.0012, 0.0055, shade(MARBLE, 0.93), { x: sx, y: Y + 0.005, z: sz }));
  out.push(...figure(sx, sz, 0.017, BRONZE, { y: Y + 0.0062, skin: shade(BRONZE, 1.1), arm: 0.6 }));
  out.push(rod(V(sx + 0.0032, Y + 0.0062, sz + 0.0006), V(sx + 0.0032, Y + 0.0262, sz + 0.0006), 0.00028, GOLD, 3), cone(0.0006, 0.0022, 4, GOLD, { x: sx + 0.0032, y: Y + 0.0262, z: sz + 0.0006 }));
  out.push(P(new THREE.CylinderGeometry(0.0028, 0.0028, 0.0005, 8).rotateZ(Math.PI / 2), shade(BRONZE, 1.15), { x: sx - 0.0031, y: Y + 0.0125, z: sz + 0.0005 }));
  // The bastion of Nike on the front corner, her temple on it.
  out.push(...box(0.014, Y + 0.001, 0.014, shade(ROCK, 1.02), { x: 0.047, z: 0.085 }, 0xd8ccb2));
  out.push(...miniTemple(0.047, 0.085, Y + 0.001, 0.0095, 0.012));
  // The ramp up the rock's face, along the front, to a landing before the gate.
  const z0 = 0.1085, z1 = 0.121, xb = -0.063, xt = 0.004, hw = (z1 - z0) / 2, zc = (z0 + z1) / 2;
  const wedge = new THREE.BufferGeometry();
  wedge.setAttribute('position', new THREE.Float32BufferAttribute([
    xb, 0, zc + hw, xt, Y, zc + hw, xt, Y, zc - hw, xb, 0, zc + hw, xt, Y, zc - hw, xb, 0, zc - hw,
    xb, 0, zc + hw, xt, 0, zc + hw, xt, Y, zc + hw, xt, 0, zc - hw, xb, 0, zc - hw, xt, Y, zc - hw,
  ], 3));
  out.push(P(wedge, 0xd2c6ac));
  for (let i = 1; i < 16; i++) { const f = i / 16; out.push(rod(V(xb + (xt - xb) * f, Y * f + 0.0003, z0), V(xb + (xt - xb) * f, Y * f + 0.0003, z1), 0.00025, shade(0xd2c6ac, 0.82), 3)); }
  // (Its head: a spur of the rock carrying it to the gate's steps.)
  out.push(...box(0.02, Y + 0.0003, 0.0245, ROCK, { x: 0.014, z: 0.1088 }, 0xd8ccb2));
  return out;
}
// The Parthenon itself, along z: 31 m by 70 on its steps, its columns 10 m.
function temple(): G[] {
  const out: G[] = [], C = MARBLE;
  const st = steps(0.06, 0.13, 3, 0.0018, 0.0015, shade(C, 0.96), {}, C);
  out.push(...st.parts);
  const y = st.y, h = 0.0205, r = 0.0019, hw = st.w / 2 - 0.0026, hd = st.d / 2 - 0.0026;
  out.push(...peristyle(0, 0, hw, hd, 8, 17, (x, z) => doric(x, y, z, r, h, C)));
  // The cella and its porches, front and back.
  const cl = 0.094;
  out.push(...box(0.036, h, cl, shade(C, 0.95), { y }));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) out.push(...doric(-0.015 + i * 0.006, y, s * (hd - 0.0075), r * 0.9, h, C, 8));
  for (const s of [-1, 1]) out.push(pane(0.009, 0.014, 0x3a2e24, 0, y, s * (cl / 2 + 0.0002), s > 0 ? 0 : Math.PI));
  out.push(...roof(0, 0, st.w, st.d, y + h, C, shade(C, 0.97), TILE, 0x6d86a8, 0.26));
  // The Doric frieze: blue triglyphs between the metopes, round all four sides.
  const fy = y + h + st.w * 0.045, fo = st.w * 0.002 + 0.0002;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 33; i++) out.push(pane(0.0013, st.w * 0.05, 0x34507a, s * (st.w / 2 + fo), fy, -st.d / 2 + 0.002 + i * ((st.d - 0.004) / 32), s * Math.PI / 2));
    for (let i = 0; i < 15; i++) out.push(pane(0.0013, st.w * 0.05, 0x34507a, -st.w / 2 + 0.002 + i * ((st.w - 0.004) / 14), fy, s * (st.d / 2 + fo), s > 0 ? 0 : Math.PI));
  }
  // The pediments' gods in a row under each gable.
  const yr = y + h + st.w * (0.045 + 0.05 + 0.022);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const x = -0.02 + i * 0.005, hh = 0.002 + (4 - Math.abs(i - 4)) * 0.0009;
    out.push(...box(0.0026, hh, 0.0012, 0xf2eee4, { x, y: yr + 0.0008, z: s * (st.d / 2 + st.w * 0.026 + 0.0011) }));
  }
  return out;
}
function erechtheion(x: number, z: number, y: number): G[] {
  const out: G[] = [], C = MARBLE;
  out.push(...box(0.014, 0.0015, 0.024, shade(C, 0.95), { x, y, z: z - 0.002 }));
  out.push(...box(0.012, 0.013, 0.018, shade(C, 0.97), { x, y: y + 0.0015, z: z - 0.004 }));
  for (let i = 0; i < 6; i++) out.push(...ionic(x - 0.005 + i * 0.002, y + 0.0015, z + 0.0075, 0.0007, 0.013, C));
  out.push(...roof(x, z - 0.001, 0.013, 0.023, y + 0.0145, C, 0x34507a, TILE, 0x6d86a8));
  // The maidens' porch on the front corner: six caryatids under a slab.
  const px = x + 0.0095, pz = z + 0.004;
  out.push(...box(0.0075, 0.004, 0.0065, shade(C, 0.94), { x: px, y: y + 0.0015, z: pz }));
  for (let i = 0; i < 6; i++) out.push(...figure(px - 0.0026 + (i % 3) * 0.0026, pz + (i < 3 ? 0.0022 : -0.0012), 0.0058, 0xf2eee4, { y: y + 0.0055, skin: 0xf2eee4 }));
  out.push(...box(0.0085, 0.0014, 0.0075, C, { x: px, y: y + 0.0113, z: pz }));
  return out;
}
function propylaea(x: number, z: number, y: number): G[] {
  const out: G[] = [], C = MARBLE;
  out.push(...steps(0.032, 0.02, 2, 0.0012, 0.001, shade(C, 0.95), { x, y, z }).parts);
  const yb = y + 0.0024;
  out.push(...box(0.026, 0.014, 0.006, shade(C, 0.95), { x, y: yb, z: z - 0.004 }));
  for (let i = 0; i < 5; i++) out.push(pane(0.0028, 0.007 - Math.abs(i - 2) * 0.0012, 0x3a2e24, x - 0.009 + i * 0.0045, yb, z - 0.0009));
  for (let i = 0; i < 6; i++) out.push(...doric(x - 0.0115 + i * 0.0046, yb, z + 0.006, 0.0013, 0.014, C));
  out.push(...roof(x, z + 0.001, 0.028, 0.017, yb + 0.014, C, shade(C, 0.96), TILE, 0x6d86a8));
  // The north wing (the picture gallery).
  out.push(...box(0.014, 0.011, 0.012, shade(C, 0.95), { x: x - 0.022, y, z: z - 0.002 }));
  for (let i = 0; i < 3; i++) out.push(...doric(x - 0.027 + i * 0.005, y, z + 0.0058, 0.001, 0.011, C));
  out.push(...box(0.015, 0.0015, 0.0155, C, { x: x - 0.022, y: y + 0.011, z: z - 0.0002 }));
  return out;
}
// A small Ionic temple of four columns front and back (Athena Nike).
function miniTemple(x: number, z: number, y: number, w: number, d: number): G[] {
  const out: G[] = [], C = MARBLE, h = d * 0.85;
  out.push(...box(w, 0.0015, d, shade(C, 0.95), { x, y, z }));
  out.push(...box(w * 0.6, h, d * 0.5, shade(C, 0.96), { x, y: y + 0.0015, z }));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) out.push(...ionic(x - w * 0.36 + i * w * 0.24, y + 0.0015, z + s * d * 0.38, w * 0.06, h, C));
  out.push(...roof(x, z, w, d, y + 0.0015 + h, C, 0x34507a, TILE, 0x6d86a8));
  return out;
}
// Parts built round the origin, scaled by s and moved to x, y, z.
function scaled(parts: G[], s: number, x: number, y: number, z: number): G[] {
  const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(s, s, s));
  for (const p of parts) p.applyMatrix4(m);
  return parts;
}

// ---------- Persepolis: the Apadana ----------

// The terrace of the King of Kings in its own shape, a long platform (some
// 450 m by 300) entered from the west, the front, by its great double
// stair, each flight turning back on itself; behind the stair's head the
// Gate of All Nations between its winged bulls; south of it (the right) the
// Apadana, broad and low as it stood (its columns 20 m, a fifth of its
// width), its porticoes of slender columns crowned with twin bulls, its own
// stair carved with tribute bearers; the Hall of a Hundred Columns behind,
// and the small palace of Darius at the terrace's edge; stepped merlons
// and glazed bands under cedar roofs; the winged sun over the gate. (On a
// plain pad the terrace's length.)
export function apadana(): G[] {
  const out: G[] = [];
  const STONE = 0xb8ac96, TOP = 0xcabea8, WALL = 0xd6c6a2, CEDAR = 0x7a5a3a, GLAZE = 0x3a8a9a, COL = 0xc7bba6, DARK = 0x3a2e24;
  out.push(flat(0.26, 0.14, PAVE, 0, 0, PAD_Y));
  // The terrace, its courses of masonry.
  const T = 0.016, tw = 0.25, td = 0.126, tz = -0.005;
  out.push(...box(tw, T, td, STONE, { z: tz }, TOP));
  for (const y of [0.004, 0.008, 0.012]) out.push(ring(tw + 0.0004, 0.0005, td + 0.0004, shade(STONE, 0.86), { y, z: tz }));
  // The great stair: either side a flight climbing outward along the wall to a landing, and a second
  // climbing back over it to the head in the middle; a parapet along each.
  const zf = tz + td / 2, sx = -0.07, run = 0.0055, lane = 0.005, zo = zf + lane * 1.5 + 0.0002, zi = zf + lane / 2;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) out.push(...box(run, ((i + 1) * T) / 12 - 0.0001, lane, shade(TOP, i % 2 ? 0.97 : 1.02), { x: sx + s * (0.005 + (i + 0.5) * run), z: zo }));
    out.push(...box(0.007, T / 2, 2 * lane + 0.0002, shade(TOP, 0.99), { x: sx + s * 0.0415, z: zf + lane + 0.0001 }));
    for (let j = 0; j < 5; j++) out.push(...box(run, ((7 + j) * T) / 12 - 0.0001, lane, shade(TOP, j % 2 ? 1.02 : 0.97), { x: sx + s * (0.038 - (j + 0.5) * run), z: zi }));
    out.push(rod(V(sx + s * 0.005, 0.0022, zo + lane / 2), V(sx + s * 0.038, T / 2 + 0.0022, zo + lane / 2), 0.0009, shade(STONE, 0.95), 4));
    out.push(rod(V(sx + s * 0.038, T / 2 + 0.0022, zf + lane + 0.0001), V(sx + s * 0.0105, T + 0.0016, zf + lane + 0.0001), 0.0009, shade(STONE, 0.95), 4));
  }
  out.push(...box(0.021, T - 0.0001, lane, shade(TOP, 1.02), { x: sx, z: zi }));
  const Y = T;
  // The Gate of All Nations: a square hall, winged bulls guarding its doors, merlons, the winged sun.
  const gx = sx, gz = 0.03, gh = 0.022;
  out.push(...box(0.026, gh, 0.024, WALL, { x: gx, y: Y, z: gz }, shade(WALL, 0.95)));
  out.push(...merlonRow(gx, gz, 0.026, 0.024, Y + gh, shade(WALL, 1.03), 1.3));
  for (const s of [-1, 1]) {
    out.push(pane(0.008, 0.0135, DARK, gx, Y, gz + s * 0.0123, s > 0 ? 0 : Math.PI));
    for (const t of [-1, 1]) out.push(...scaled(lamassu(0, 0, 0, s > 0 ? 0 : Math.PI), 0.95, gx + t * 0.0068, Y, gz + s * 0.0165));
  }
  out.push(...scaled(wingedSun(0, 0, 0), 1.1, gx, Y + 0.0172, gz + 0.012));
  // The Apadana: its podium and carved stair, the hall, its corner towers, porticoes on three sides.
  const ax = 0, az = -0.012, P0 = 0.004, Y2 = Y + P0, colH = 0.03, cr = 0.0012;
  out.push(...box(0.096, P0, 0.094, shade(STONE, 1.02), { x: ax, y: Y, z: az }, TOP));
  for (let row = 0; row < 2; row++) for (let i = 0; i < 30; i++) out.push(pane(0.0016, 0.0012, shade(STONE, 0.78), ax - 0.0435 + i * 0.003, Y + 0.0006 + row * 0.0017, az + 0.0472));
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) out.push(...box(0.004, ((i + 1) * P0) / 5 - 0.0001, 0.008, shade(TOP, 1.02), { x: ax + s * (0.014 + i * 0.004), y: Y, z: az + 0.051 }));
  out.push(...box(0.048, colH, 0.048, WALL, { x: ax, y: Y2, z: az }));
  for (const [tx, tz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) out.push(...box(0.0172, colH + 0.005, 0.0172, shade(WALL, 0.96), { x: ax + tx * 0.036, y: Y2, z: az + tz2 * 0.036 }));
  // (Doors into the hall behind each portico; slits up the towers.)
  for (const [ry, dx, dz] of [[0, 0, 1], [Math.PI / 2, 1, 0], [-Math.PI / 2, -1, 0]] as const) for (const t of [-0.012, 0.012]) out.push(pane(0.0045, 0.012, DARK, ax + dx * 0.0243 + dz * t, Y2, az + dz * 0.0243 + dx * t, ry));
  for (const tx of [-1, 1]) for (const t of [-0.003, 0.003]) out.push(pane(0.0012, 0.006, DARK, ax + tx * 0.036 + t, Y2 + colH * 0.55, az + 0.036 + 0.0089));
  const cols: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const t = -0.0225 + i * 0.009;
    cols.push([ax + t, az + 0.031], [ax + t, az + 0.04]);
    cols.push([ax - 0.031, az + t], [ax - 0.04, az + t], [ax + 0.031, az + t], [ax + 0.04, az + t]);
  }
  for (const [x, z] of cols) out.push(...persianColumn(x, Y2, z, cr, colH, COL));
  // Its roof: cedar over all, a glazed band, stepped merlons round the edge and on the towers.
  const ry = Y2 + colH;
  out.push(...box(0.088, 0.003, 0.088, CEDAR, { x: ax, y: ry, z: az }, shade(CEDAR, 1.1)));
  out.push(ring(0.0884, 0.0012, 0.0884, GLAZE, { x: ax, y: ry + 0.0009, z: az }));
  out.push(...merlonRow(ax, az, 0.088, 0.088, ry + 0.003, shade(WALL, 1.03), 1.4));
  for (const [tx, tz2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) out.push(...merlonRow(ax + tx * 0.036, az + tz2 * 0.036, 0.0172, 0.0172, Y2 + colH + 0.005, shade(WALL, 1.03), 1.2));
  // The Hall of a Hundred Columns at the back, its portico of eight.
  const hx = 0.09, hz = -0.0405, hh = 0.017;
  out.push(...box(0.054, hh, 0.04, WALL, { x: hx, y: Y, z: hz - 0.0035 }, CEDAR));
  for (let i = 0; i < 8; i++) out.push(...persianColumn(hx - 0.0231 + i * 0.0066, Y, hz + 0.0205, cr * 0.9, hh, COL));
  for (const t of [-0.0132, 0.0132]) out.push(pane(0.0042, 0.0095, DARK, hx + t, Y, hz + 0.0167));
  out.push(...box(0.054, 0.0025, 0.049, CEDAR, { x: hx, y: Y + hh, z: hz }, shade(CEDAR, 1.1)));
  out.push(ring(0.0544, 0.001, 0.0494, GLAZE, { x: hx, y: Y + hh + 0.0008, z: hz }));
  out.push(...merlonRow(hx, hz, 0.054, 0.049, Y + hh + 0.0025, shade(WALL, 1.03), 1.4));
  // The palace of Darius (the Tachara) on its own low podium at the front: its portico between
  // the side walls, the stone frames of its doors and windows.
  const px = 0.09, pz = 0.03, ph = 0.012, py = Y + 0.003;
  out.push(...box(0.044, 0.003, 0.034, shade(STONE, 1.02), { x: px, y: Y, z: pz }, TOP));
  out.push(...box(0.012, 0.0015, 0.003, shade(TOP, 1.02), { x: px, y: Y, z: pz + 0.0185 }));
  out.push(...box(0.036, ph, 0.018, WALL, { x: px, y: py, z: pz - 0.005 }));
  for (const s of [-1, 1]) out.push(...box(0.003, ph, 0.009, WALL, { x: px + s * 0.0165, y: py, z: pz + 0.0085 }));
  for (let i = 0; i < 4; i++) {
    const x = px - 0.0093 + i * 0.0062;
    out.push(cyl(0.0009, 0.0008, ph * 0.88, 6, COL, { x, y: py, z: pz + 0.0105 }), ...box(0.0034, ph * 0.12, 0.0022, shade(COL, 0.93), { x, y: py + ph * 0.88, z: pz + 0.0105 }));
  }
  for (const t of [-0.011, 0, 0.011]) out.push(pane(t ? 0.0028 : 0.004, t ? 0.004 : 0.0078, DARK, px + t, py + (t ? 0.0035 : 0), pz + 0.0042));
  for (const s of [-1, 1]) for (const t of [-0.008, -0.002, 0.004]) out.push(pane(0.0026, 0.004, DARK, px + s * 0.0182, py + 0.0035, pz + t, s * Math.PI / 2));
  out.push(...box(0.037, 0.002, 0.028, CEDAR, { x: px, y: py + ph, z: pz - 0.0005 }, shade(CEDAR, 1.1)));
  out.push(...merlonRow(px, pz - 0.0005, 0.037, 0.028, py + ph + 0.002, shade(WALL, 1.03), 1.1));
  return out;
}
// A Persian column: a bell base, a tall fluted shaft, a bell and volutes,
// and the twin bulls back to back that carry the beams (their horns too fine to draw at its size).
function persianColumn(x: number, y: number, z: number, r: number, h: number, c: number): G[] {
  const out: G[] = [];
  out.push(...box(r * 4.2, h * 0.02, r * 4.2, shade(c, 0.95), { x, y, z }));
  out.push(cyl(r * 2.1, r * 1.05, h * 0.05, 6, c, { x, y: y + h * 0.02, z }));
  out.push(cyl(r, r * 0.9, h * 0.72, 6, c, { x, y: y + h * 0.07, z }));
  out.push(cyl(r * 0.9, r * 1.7, h * 0.05, 6, shade(c, 0.97), { x, y: y + h * 0.79, z }));
  out.push(...box(r * 1.5, h * 0.07, r * 1.5, c, { x, y: y + h * 0.84, z }));
  // The bulls: a body across, a head at each end.
  out.push(...box(r * 6.5, h * 0.06, r * 1.8, shade(c, 0.93), { x, y: y + h * 0.91, z }));
  for (const s of [-1, 1]) out.push(P(new THREE.OctahedronGeometry(r * 1.2, 0), shade(c, 0.9), { x: x + s * r * 3.6, y: y + h * 0.95, z, sx: 1.3 }));
  return out;
}
// Stepped merlons along the top edges of a w × d roof: each three tiers,
// their faces front and back and the top one's top (the thin ends and ledges left open).
function merlonRow(cx: number, cz: number, w: number, d: number, y: number, c: number, k = 1): G[] {
  const step = 0.0042 * k, t = 0.0006 * k, pos: number[] = [];
  const tiers = [[0.0014, 0, 0.0018], [0.0008, 0.0018, 0.0034], [0.00035, 0.0034, 0.0046]].map(([hw, y0, y1]) => [hw! * k, y + y0! * k, y + y1! * k] as const);
  const one = (x: number, z: number, along: boolean) => {
    // (u along the row, v across it.)
    const at = (u: number, yy: number, v: number) => (along ? [x + u, yy, z + v] : [x + v, yy, z + u]);
    const q = (a: number[], b: number[], cc: number[], dd: number[]) => pos.push(...a, ...b, ...cc, ...a, ...cc, ...dd);
    tiers.forEach(([hw, y0, y1], i) => {
      for (const v of [-t, t]) q(at(-hw, y0, v), at(hw, y0, v), at(hw, y1, v), at(-hw, y1, v));
      if (i === tiers.length - 1) q(at(-hw, y1, -t), at(hw, y1, -t), at(hw, y1, t), at(-hw, y1, t));
    });
  };
  for (let i = 0, n = Math.floor(w / step); i < n; i++) { const x = cx - w / 2 + (i + 0.5) * (w / n); one(x, cz + d / 2 - t, true); one(x, cz - d / 2 + t, true); }
  for (let i = 0, n = Math.floor(d / step); i < n; i++) { const z = cz - d / 2 + (i + 0.5) * (d / n); one(cx + w / 2 - t, z, false); one(cx - w / 2 + t, z, false); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return [P(g, c)];
}
// A winged bull with a man's head, facing ry (a lamassu), on its block.
function lamassu(x: number, z: number, y: number, ry: number): G[] {
  const c = 0xc2b6a0, cs = Math.sin(ry), cc = Math.cos(ry);
  const at = (f: number, s = 0) => ({ x: x + cs * f + cc * s, z: z + cc * f - cs * s });
  const out: G[] = [
    ...box(0.004, 0.003, 0.009, shade(c, 0.95), { x, y, z, ry }),
    ...box(0.0032, 0.006, 0.008, c, { ...at(0), y: y + 0.003, ry }),
    ...box(0.0026, 0.004, 0.003, c, { ...at(0.0045), y: y + 0.0085, ry }),
    drumC(0.0014, 0.0016, 0.0022, 6, shade(c, 0.9), { ...at(0.0048), y: y + 0.0125 }),
    ...box(0.0022, 0.0028, 0.0012, 0x5a4a3a, { ...at(0.0062), y: y + 0.0072, ry }),
  ];
  for (const s of [-1, 1]) out.push(P(new THREE.PlaneGeometry(0.008, 0.005).translate(-0.002, 0.0025, 0), shade(c, 1.04), { ...at(-0.001, s * 0.0017), y: y + 0.0075, ry: ry + Math.PI / 2, rz: 0.35 }));
  return out;
}
// The winged sun (the Faravahar) in gold on a facade facing +z.
function wingedSun(x: number, y: number, z: number): G[] {
  return [
    P(new THREE.CircleGeometry(0.0018, 10), GOLD, { x, y, z: z + 0.0003 }),
    ...[-1, 1].map((s) => P(new THREE.PlaneGeometry(0.007, 0.0016).translate(s * 0.0045, 0, 0), GOLD, { x, y, z: z + 0.0002, rz: s * 0.08 })),
  ];
}

// ---------- Rome ----------

// An arched opening (kit.ts archPane) in one fan: the jambs and the round
// top, facing ry.
function arch(w: number, h: number, c: number, x: number, y: number, z: number, ry = 0, n = 5): G {
  const pts: number[][] = [[-w / 2, 0], [w / 2, 0]];
  for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI; pts.push([Math.cos(t) * w / 2, h + Math.sin(t) * w / 2]); }
  const pos: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) pos.push(pts[0]![0]!, pts[0]![1]!, 0, pts[i]![0]!, pts[i]![1]!, 0, pts[i + 1]![0]!, pts[i + 1]![1]!, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return P(g, c, { x, y, z, ry });
}
// A box's front and sides only (its back against a wall), facing ry; and
// with its top.
function shell(w: number, h: number, d: number, c: number, o: { x?: number; y?: number; z?: number; ry?: number }): G {
  const x0 = w / 2, z0 = d / 2, pos: number[] = [];
  const q = (a: number[], b: number[], cc: number[], dd: number[]) => pos.push(...a, ...b, ...cc, ...a, ...cc, ...dd);
  q([-x0, 0, z0], [x0, 0, z0], [x0, h, z0], [-x0, h, z0]);
  q([x0, 0, z0], [x0, 0, -z0], [x0, h, -z0], [x0, h, z0]);
  q([-x0, 0, -z0], [-x0, 0, z0], [-x0, h, z0], [-x0, h, -z0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return P(g, c, o);
}
const shellTop = (w: number, h: number, d: number, c: number, o: { x?: number; y?: number; z?: number; ry?: number }): G[] =>
  [shell(w, h, d, c, o), P(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, h, 0), c, o)];

// Angles round an ellipse a × b (from +x) at n equal steps of its arc.
function arcAngles(a: number, b: number, n: number): number[] {
  const M = 2048, len: number[] = [0];
  for (let i = 1; i <= M; i++) { const t = ((i - 0.5) / M) * Math.PI * 2; len.push(len[i - 1]! + Math.hypot(a * Math.sin(t), b * Math.cos(t))); }
  const out: number[] = [];
  for (let i = 0, j = 0; i < n; i++) {
    const s = (len[M]! * i) / n;
    while (len[j + 1]! < s) j++;
    out.push(((j + (s - len[j]!) / (len[j + 1]! - len[j]!)) / M) * Math.PI * 2);
  }
  return out;
}
// A band between two ellipses (a0 × b0 at y0, a1 × b1 at y1) at the angles ts: a wall facing out
// (y0 under y1), a floor facing up (the outer ellipse first), seats facing in and up (the outer,
// higher edge first); `flip` for a wall facing in.
function ellBand(ts: readonly number[], a0: number, b0: number, y0: number, a1: number, b1: number, y1: number, c: number, flip = false): G {
  const pos: number[] = [], n = ts.length;
  for (let i = 0; i < n; i++) {
    const t0 = ts[i]!, t1 = ts[(i + 1) % n]!;
    const q0 = [Math.cos(t0) * a0, y0, Math.sin(t0) * b0], q1 = [Math.cos(t1) * a0, y0, Math.sin(t1) * b0];
    const q2 = [Math.cos(t1) * a1, y1, Math.sin(t1) * b1], q3 = [Math.cos(t0) * a1, y1, Math.sin(t0) * b1];
    if (flip) pos.push(...q0, ...q1, ...q2, ...q0, ...q2, ...q3);
    else pos.push(...q1, ...q0, ...q3, ...q1, ...q3, ...q2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return P(g, c);
}
// An ellipse a × b lying flat at y (a floor), its rim at the angles ts.
function ellDisc(ts: readonly number[], a: number, b: number, y: number, c: number): G {
  const pos: number[] = [], n = ts.length;
  for (let i = 0; i < n; i++) { const t0 = ts[i]!, t1 = ts[(i + 1) % n]!; pos.push(0, y, 0, Math.cos(t1) * a, y, Math.sin(t1) * b, Math.cos(t0) * a, y, Math.sin(t0) * b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return P(g, c);
}

// The Flavian amphitheatre whole, in its own proportions (188 m by 156, 48 m
// high: a broad low oval): eighty bays round its ellipse, three storeys of
// arches between engaged columns, statues in the arches of the upper two,
// and the attic with its windows and pilasters, the velarium's corbels and
// masts; inside, the seating falling in four tiers, as deep all round, to
// the podium, so the arena is a longer oval than the walls (87 m by 55);
// the emperor's box on the short axis, the sand. (On an oval of paving.)
export function colosseum(): G[] {
  const r = rnd(9), out: G[] = [];
  const TRAV = 0xd8ccb0, DEEP = 0x4e463a, GALL = 0xc2b494;
  const a = 0.1, b = 0.083, N = 80; // its ellipse; its bays
  const ts = arcAngles(a, b, 2 * N), piers = ts.filter((_, i) => i % 2 === 0), mids = ts.filter((_, i) => i % 2 === 1), round = ts.filter((_, i) => i % 4 === 0);
  // (A point d out from the wall along its normal at the angle t, and the turn that faces out there.)
  const at = (t: number, d: number) => {
    const nx = Math.cos(t) / a, nz = Math.sin(t) / b, nl = Math.hypot(nx, nz);
    return { x: Math.cos(t) * a + (nx / nl) * d, z: Math.sin(t) * b + (nz / nl) * d, ry: Math.atan2(nx, nz) };
  };
  const wall = (rim: readonly number[], d: number, y0: number, y1: number, c: number, flip = false) => ellBand(rim, a + d, b + d, y0, a + d, b + d, y1, c, flip);
  const base = 0.0015, sh = 0.013, storeys = [base, base + sh, base + 2 * sh], atticY = base + 3 * sh, atticH = 0.0155, top = atticY + atticH;
  const bay = (2 * Math.PI * Math.sqrt((a * a + b * b) / 2)) / N;
  out.push(ellDisc(round, a + 0.0052, b + 0.0042, PAD_Y, PAVE));
  out.push(wall(round, 0.0016, 0, base, shade(TRAV, 0.9)), ellBand(round, a + 0.0016, b + 0.0016, base, a - 0.003, b - 0.003, base, shade(TRAV, 0.94)));
  // Behind the arches: the galleries' wall, lit pale; the arches dark against it, a statue in each of the upper two storeys'.
  out.push(wall(round, -0.0037, base, atticY, GALL));
  for (const t of mids) {
    const p = at(t, -0.0032), s = at(t, -0.0019);
    storeys.forEach((y, k) => {
      const ow = bay * 0.56, oh = sh * 0.74;
      out.push(arch(ow, oh - ow / 2, DEEP, p.x, y + sh * 0.06, p.z, p.ry, 3));
      if (k > 0) out.push(P(new THREE.OctahedronGeometry(1, 0).scale(sh * 0.075, sh * 0.25, sh * 0.075).translate(0, sh * 0.25, 0), 0xece6d8, { x: s.x, y: y + sh * 0.06, z: s.z, ry: s.ry }));
    });
  }
  // The piers and their engaged columns, bay by bay; the attic's pilasters; the cornices.
  piers.forEach((t, i) => {
    const p = at(t, -0.0016), c = at(t, 0.0004), m = at(mids[i]!, 0);
    out.push(shell(bay * 0.42, 3 * sh, 0.0036, shade(TRAV, 0.97 + r() * 0.05), { x: p.x, y: base, z: p.z, ry: p.ry }));
    for (const y of storeys) out.push(P(new THREE.CylinderGeometry(0.0007, 0.0008, sh * 0.86, 2, 1, true, -Math.PI / 2, Math.PI).translate(0, sh * 0.43, 0), shade(TRAV, 1.03), { x: c.x, y, z: c.z, ry: c.ry }));
    out.push(...shellTop(bay * 0.16, atticH - 0.0019, 0.0008, shade(TRAV, 1.04), { x: c.x, y: atticY, z: c.z, ry: c.ry }));
    // The attic's bays by turns: a window; a corbel and the mast it carries.
    if (i % 2) { const w = at(mids[i]!, 0.0003); out.push(pane(bay * 0.3, 0.004, DEEP, w.x, atticY + 0.006, w.z, w.ry)); }
    else {
      const k = at(mids[i]!, 0.0007);
      out.push(shell(0.0014, 0.0012, 0.0014, shade(TRAV, 0.95), { x: k.x, y: atticY + 0.0085, z: k.z, ry: m.ry }));
      out.push(rodO(V(k.x, atticY + 0.0097, k.z), V(k.x, top + 0.008, k.z), 0.0004, 0x6a5038, 3));
    }
  });
  for (const y of storeys) out.push(wall(round, 0.0012, y + sh - 0.0017, y + sh, shade(TRAV, 1.05)));
  out.push(wall(piers, 0, atticY, top, shade(TRAV, 0.96)));
  out.push(wall(round, 0.0013, top - 0.0019, top, shade(TRAV, 1.05)));
  // The seating: as deep all round, so the arena is the longer oval. The walk round the rim, the
  // gallery's wall under it; four tiers falling to the podium, a parapet between each, rows of seats.
  const deep = a * (1 - 0.463), E = (g: number) => [a - g * deep, b - g * deep] as const;
  const [ra, rb] = E(0.12);
  out.push(ellBand(piers, a, b, top, ra, rb, top, shade(TRAV, 0.9)));
  const tiers = [[0.12, 0.34, 0.05], [0.34, 0.56, 0.0385], [0.56, 0.78, 0.027], [0.78, 1, 0.0155]] as const;
  out.push(ellBand(piers, ra, rb, tiers[0][2], ra, rb, top, GALL, true));
  tiers.forEach(([g0, g1, yTop], k) => {
    const yb = k < tiers.length - 1 ? tiers[k + 1]![2] + 0.002 : 0.0065;
    const [a0, b0] = E(g0), [a1, b1] = E(g1);
    out.push(ellBand(round, a0, b0, yTop, a1, b1, yb, k % 2 ? 0xc9bb9c : 0xbfb090));
    // (Each row a dark band lying on the tier, its facets over the tier's.)
    const dl = 0.0003 / Math.hypot((g1 - g0) * deep, yTop - yb);
    for (let j = 1; j < 3; j++) {
      const f0 = j / 3 - dl, f1 = j / 3 + dl, [c0, d0] = E(g0 + (g1 - g0) * f0), [c1, d1] = E(g0 + (g1 - g0) * f1);
      out.push(ellBand(round, c0, d0, yTop - (yTop - yb) * f0 + 0.0002, c1, d1, yTop - (yTop - yb) * f1 + 0.0002, shade(0xbfb090, 0.84)));
    }
    if (k < tiers.length - 1) out.push(ellBand(round, a1, b1, yb - 0.002, a1, b1, yb + 0.0008, shade(TRAV, 0.95), true));
  });
  // The podium wall, the arena's sand, the emperor's box with its awning.
  const [pa, pb] = E(1);
  out.push(ellBand(round, pa, pb, 0, pa, pb, 0.0065, shade(0x8a3a2a, 1.1), true));
  out.push(ellDisc(round, pa, pb, 0.0012, 0xd8c08a));
  out.push(...box(0.012, 0.004, 0.005, 0xe8e2d4, { y: 0.0065, z: pb + 0.0032 }));
  out.push(...box(0.014, 0.0006, 0.0075, 0x9a2a2a, { y: 0.0165, z: pb + 0.0036 }));
  for (const s of [-1, 1]) for (const t of [-1, 1]) out.push(rod(V(s * 0.0062, 0.0105, pb + 0.0036 + t * 0.003), V(s * 0.0062, 0.0165, pb + 0.0036 + t * 0.003), 0.00025, GOLD, 3));
  return out;
}

// ---------- Alexandria ----------

// A scroll in its pigeonhole: the front half of an octahedron (its back in
// the shelf), facing +z.
const SCROLL_G = (() => {
  const r = 0.0011, g = new THREE.BufferGeometry(), f = [0, 0, r], u = [0, r, 0], d = [0, -r, 0], l = [-r, 0, 0], rt = [r, 0, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...f, ...rt, ...u, ...f, ...u, ...l, ...f, ...l, ...d, ...f, ...d, ...rt], 3));
  return g;
})();

// The Mouseion and its Library: a walled precinct, deeper than it is wide,
// stoas round a long paved court, the shelves of scrolls along their back
// walls; a gate with its pediment between two obelisks; the great hall on
// its podium at the head of the court, six Ionic columns across its front
// and as broad as they are tall (a temple's front, not a tower's); a round
// tholos where the astronomers watched. (On a plain pad its length.)
export function greatLibrary(): G[] {
  const out: G[] = [];
  const C = 0xe8e0cc, PAV = 0xd8ccb2, SHELF = 0x5a4430, SCROLL = 0xe8dcb8;
  const W = 0.07, D = 0.096, wallH = 0.05; // the precinct's half width and half depth
  out.push(flat(2 * W + 0.008, 2 * D + 0.016, PAVE, 0, 0.002, PAD_Y));
  out.push(...box(2 * W + 0.004, 0.004, 2 * D + 0.004, shade(C, 0.88), {}, PAV));
  const Y = 0.004;
  out.push(flat(0.1, 2 * D - 0.04, shade(PAV, 0.95), 0, 0, Y + 0.0003));
  // The precinct's walls (the front open for the gate), the stoas inside them.
  out.push(...box(2 * W, wallH, 0.003, shade(C, 0.95), { y: Y, z: -D + 0.0015 }));
  for (const s of [-1, 1]) out.push(...box(0.003, wallH, 2 * D, shade(C, 0.95), { x: s * (W - 0.0015), y: Y }));
  for (const s of [-1, 1]) out.push(...box(0.05, wallH, 0.003, shade(C, 0.95), { x: s * 0.045, y: Y, z: D - 0.0015 }));
  // Outside: pilasters along the walls, small high windows, a cornice.
  for (const ry of [Math.PI, Math.PI / 2, -Math.PI / 2, 0]) {
    const nx = Math.sin(ry), nz = Math.cos(ry), tx = Math.cos(ry), tz = -Math.sin(ry);
    const side = Math.abs(nx) > 0.5, o = side ? W : D, half = (side ? D : W) - 0.004, n = Math.round((2 * half) / 0.012) + 1, step = (2 * half) / (n - 1);
    for (let i = 0; i < n; i++) {
      const t = -half + i * step;
      if (ry === 0 && Math.abs(t) < 0.02) continue;
      out.push(...shellTop(0.0026, wallH - 0.003, 0.001, shade(C, 1.03), { x: nx * (o + 0.0005) + tx * t, y: Y, z: nz * (o + 0.0005) + tz * t, ry }));
      if (i < n - 1 && !(ry === 0 && Math.abs(t + step / 2) < 0.02)) out.push(pane(0.0036, 0.007, 0x4a3e30, nx * (o + 0.0002) + tx * (t + step / 2), Y + wallH - 0.016, nz * (o + 0.0002) + tz * (t + step / 2), ry));
    }
  }
  out.push(ring(2 * W + 0.0036, 0.0024, 2 * D + 0.0036, shade(C, 1.04), { y: Y + wallH - 0.0024 }));
  const cx = W - 0.015, cz = D - 0.015, colH = 0.036;
  out.push(...peristyle(0, 0, cx, cz, 11, 17, (x, z) => (z > cz - 0.001 && Math.abs(x) < 0.012 ? [] : stoaColumn(x, Y, z, 0.0024, colH, C))));
  out.push(ring(2 * cx + 0.004, 0.004, 2 * cz + 0.004, shade(C, 1.02), { y: Y + colH }));
  out.push(...frustum(2 * cx + 0.004, 2 * cz + 0.004, 2 * W, 2 * D, wallH - colH - 0.004, TILE, { y: Y + colH + 0.004 }));
  // The shelves along the stoas' back walls: pigeonholes of scrolls.
  for (const ry of [0, Math.PI / 2, -Math.PI / 2]) {
    const nx = Math.sin(ry), nz = Math.cos(ry), tx = Math.cos(ry), tz = -Math.sin(ry);
    const side = Math.abs(nx) > 0.5, len = 2 * (side ? D : W) - 0.006, o = (side ? W : D) - 0.0031, n = Math.round((len - 0.012) / 0.0074) + 1;
    for (let i = 0; i < n; i++) for (let row = 0; row < 4; row++) {
      const t = -len / 2 + 0.006 + i * ((len - 0.012) / (n - 1));
      const px = -nx * o + tx * t + nx * 0.0002, pz = -nz * o + tz * t + nz * 0.0002, y = Y + 0.005 + row * 0.0072;
      out.push(pane(0.0058, 0.0056, SHELF, px, y, pz, ry));
      if ((i + row) % 3) out.push(P(SCROLL_G.clone(), SCROLL, { x: px + nx * 0.0008, y: y + 0.0018, z: pz + nz * 0.0008, ry, sx: 2.6 }));
    }
  }
  // The gate: a pedimented porch of four columns, obelisks either side.
  out.push(...box(0.03, 0.002, 0.014, shade(C, 0.95), { y: Y, z: D - 0.007 }));
  for (let i = 0; i < 4; i++) out.push(...ionic(-0.0117 + i * 0.0078, Y + 0.002, D - 0.002, 0.0024, 0.044, C));
  out.push(...roof(0, D - 0.007, 0.032, 0.015, Y + 0.046, C, 0x3d5f8f, TILE, 0x4a6c9a));
  for (const s of [-1, 1]) {
    out.push(...box(0.0055, 0.004, 0.0055, 0x9a8a7a, { x: s * 0.023, y: Y, z: D + 0.0025 }));
    out.push(...frustum(0.0038, 0.0038, 0.0022, 0.0022, 0.05, 0xb06a5a, { x: s * 0.023, y: Y + 0.004, z: D + 0.0025 }));
    out.push(cone(0.0016, 0.0034, 4, GOLD, { x: s * 0.023, y: Y + 0.054, z: D + 0.0025, ry: Math.PI / 4 }));
  }
  // The great hall on its podium at the head of the court: its porch of six, the columns down its flanks.
  const hz = -0.026;
  const st = steps(0.092, 0.1, 4, 0.003, 0.002, shade(C, 0.95), { y: Y, z: hz }, C);
  out.push(...st.parts);
  const hy = st.y, hh = 0.05, cr = 0.0028, sp = 0.0144;
  out.push(...box(0.052, hh, 0.062, shade(C, 0.96), { y: hy, z: hz - 0.008 }));
  out.push(pane(0.013, 0.03, 0x3a2e24, 0, hy, hz - 0.008 + 0.0312), pane(0.0146, 0.001, GOLD, 0, hy + 0.03, hz - 0.008 + 0.0315));
  for (let i = 0; i < 6; i++) out.push(...ionic(-2.5 * sp + i * sp, hy, hz + 0.038, cr, hh, C));
  for (const s of [-1, 1]) for (let j = 1; j < 6; j++) out.push(...ionic(s * 2.5 * sp, hy, hz + 0.038 - j * sp, cr, hh, C));
  out.push(...roof(0, hz, st.w, st.d, hy + hh, C, 0x3d5f8f, TILE, 0x4a6c9a));
  // The tholos of the astronomers, front left of the court.
  const tx = -0.03, tz = 0.058, ty = Y + 0.002, th = 0.03;
  out.push(drumC(0.0145, 0.0135, 0.002, 18, shade(C, 0.95), { x: tx, y: Y, z: tz }));
  out.push(drumC(0.0075, 0.0075, th, 14, shade(C, 0.96), { x: tx, y: ty, z: tz }));
  for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2; out.push(...ionic(tx + Math.cos(t) * 0.0115, ty, tz + Math.sin(t) * 0.0115, 0.0015, th, C, 8, false)); }
  out.push(drumC(0.0132, 0.0132, 0.0026, 16, C, { x: tx, y: ty + th, z: tz }), cone(0.014, 0.011, 16, 0x8a8f8a, { x: tx, y: ty + th + 0.0026, z: tz }));
  out.push(drumC(0.0016, 0.0016, 0.003, 6, 0x8a8f8a, { x: tx, y: ty + th + 0.0136, z: tz }), ball(0.0022, GOLD, { x: tx, y: ty + th + 0.0178, z: tz }));
  return out;
}
// A stoa's Doric column: doric's, a little leaner (a long row of them).
function stoaColumn(x: number, y: number, z: number, r: number, h: number, c: number): G[] {
  const cap = r * 1.1, sh = h - cap, yc = y + sh;
  return [cyl(r, r * 0.85, sh, 8, c, { x, y, z }), cyl(r * 0.85, r * 1.2, cap * 0.55, 6, c, { x, y: yc, z }), ...box(r * 2.5, cap * 0.45, r * 2.5, c, { x, y: yc + cap * 0.55, z })];
}

// ---------- Xi'an ----------

// The buried army opened: three pits cut deep into the loess (a bank of
// spoil behind them), laid out as they lie: the first the long one, its
// earthen walls between corridors running its length, where the soldiers
// stand in ranks facing east (the front), the vanguard across its head,
// the roof beams that covered them still lying over the corridors' far
// half, not yet dug out; north of it (the left) the second, with chariots
// and their teams and the cavalrymen by their horses, and the small third,
// the command, its officers facing each other behind their chariot. (The figures drawn
// large, a maquette's, so they read: armour, arms, the topknot.)
export const terracottaArmy = (): G[] => assemble(terracottaGrounds());
// Its grounds (wonderModels.ts WonderGrounds): the three pits dug down
// into the ground (sinks: their earthen sides and floor the game draws),
// the bare loess round them, and in pieces, each where it stands: what
// fills each pit, on its floor; the bank of spoil along the back, on the
// ground.
const PITS: readonly (readonly [number, number, number, number])[] = [[-0.004, 0.064, -0.058, 0.066], [-0.066, -0.012, 0.026, 0.066], [-0.052, -0.012, -0.046, -0.008]];
// (The figures' size: three times the first army's, 0.0042 tall.)
const FIG = 1.2;
const LOESS = 0xb89a72, PIT_FLOOR = 0x6e5840, PIT_DEPTH = 0.0115, CLAY = 0xb09884;
export function terracottaGrounds(): WonderGrounds {
  const sinks = PITS.map(([x0, x1, z0, z1]) => sinkOf({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2 }, PIT_DEPTH, shade(LOESS, 0.82), PIT_FLOOR));
  // (Each pit's figures on its floor: the old floor's few tenths of a
  // thousandth under them taken back, so they stand on it.)
  const down = (parts: G[]) => parts.map((g) => g.translate(0, -0.0004, 0));
  const pieces: WonderPiece[] = [{ parts: () => down(pit1()), sink: 0 }, { parts: () => down(pit2()), sink: 1 }, { parts: () => down(pit3()), sink: 2 }];
  // The bank of spoil thrown up along the back when the pits were dug, in three lengths.
  for (let k = 0; k < 3; k++) pieces.push({ parts: () => berm(-0.068 + k * 0.0453, -0.0227 + k * 0.0453) });
  return { sinks, paint: [{ x: 0, z: -0.002, hw: 0.072, hd: 0.072, color: shade(LOESS, 1.04), layer: 0 }], pieces };
}
// (A length of it: heaped earth, low mounds running into each other.)
function berm(x0: number, x1: number): G[] {
  const r = rnd(Math.round(x0 * 1000) + 77), out: G[] = [];
  for (let x = x0 + 0.005; x < x1 - 0.003; x += 0.0045) {
    const k = 0.85 + 0.3 * r();
    out.push(P(new THREE.SphereGeometry(1, 7, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.0085 * k, 0.0062 * k, 0.0058), shade(LOESS, 0.93 + 0.08 * r()), { x: x + (r() - 0.5) * 0.0015, y: -0.0014, z: -0.0675 + (r() - 0.5) * 0.0015, ry: (r() - 0.5) * 0.4 }));
  }
  return out;
}
// Pit 1: four corridors down its length between earthen walls, two files of
// soldiers in each; their far half still under the fallen roof beams.
function pit1(): G[] {
  const r = rnd(41), out: G[] = [];
  const TIMBER = 0x5a4430, WH = 0.0065;
  const [p0, p1, q0, q1] = PITS[0]!, nC = 4, wall = 0.004, cw = (p1 - p0 - (nC + 1) * wall) / nC, front = q1 - 0.013;
  for (let i = 0; i <= nC; i++) {
    const x = p0 + wall / 2 + i * (cw + wall);
    out.push(...box(wall, WH, front - q0, shade(LOESS, 0.95 + (i % 2) * 0.04), { x, z: (q0 + front) / 2 }, shade(LOESS, 1.04)));
  }
  for (let i = 0; i < nC; i++) {
    const cx = p0 + wall + cw / 2 + i * (cw + wall);
    for (let j = 0; j < 7; j++) out.push(rodO(V(cx - cw / 2 - 0.002, WH + 0.0012, q0 + 0.003 + j * 0.0068 + (r() - 0.5) * 0.0012), V(cx + cw / 2 + 0.002, WH + 0.0012, q0 + 0.003 + j * 0.0068 + (r() - 0.5) * 0.0012), 0.0017, shade(TIMBER, 0.9 + r() * 0.2), 4));
    for (let k = 0; k < 5; k++) for (const f of [-1, 1]) out.push(...soldier(cx + f * cw * 0.25, front - 0.0058 - k * 0.0105, CLAY, r));
  }
  // The vanguard: a rank across the head of the pit.
  for (let i = 0; i < 7; i++) out.push(...soldier(p0 + 0.008 + i * ((p1 - p0 - 0.016) / 6), q1 - 0.0062, CLAY, r));
  return out;
}
// Pit 2: chariots with their teams, the cavalrymen each by his horse.
function pit2(): G[] {
  const r = rnd(42), out: G[] = [];
  const [s0, , t0, t1] = PITS[1]!, zc = (t0 + t1) / 2;
  out.push(...chariot(s0 + 0.017, zc - 0.002));
  for (let i = 0; i < 2; i++) out.push(...horse(s0 + 0.0435, t0 + 0.009 + i * 0.02, r), ...soldier(s0 + 0.0495, t0 + 0.012 + i * 0.02, CLAY, r));
  return out;
}
// Pit 3: the command, its officers in two rows facing each other behind
// their chariot.
function pit3(): G[] {
  const r = rnd(43), out: G[] = [];
  const [u0, u1, v0] = PITS[2]!, cx = (u0 + u1) / 2;
  out.push(...chariot(cx, v0 + 0.014));
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) out.push(...soldier(cx + s * 0.0155, v0 + 0.0045 + i * 0.0085, shade(CLAY, 1.05), r, -s * Math.PI / 2));
  return out;
}
// A clay soldier at attention, facing ry (0: +z), on y0: his legs bound
// in puttees under a robe flaring to the knee, the armour of plates over
// it to the shoulders, one arm hanging, the other bent to hold the weapon
// long gone, his head with its hair knotted on the right; each a little
// different. About 0.0105 tall: life size at a maquette's scale.
function soldier(x: number, z: number, c: number, r: () => number, ry = 0, y0 = 0, fig = FIG): G[] {
  const k = shade(c, 0.9 + r() * 0.18), h = 0.0105 * fig * (0.96 + r() * 0.08), y = y0 + 0.0004;
  const cs = Math.cos(ry), sn = Math.sin(ry);
  // (u across him, to his left; v forward.)
  const at = (u: number, v: number) => ({ x: x + cs * u + sn * v, z: z - sn * u + cs * v });
  const pt = (u: number, yy: number, v: number) => { const a = at(u * h, v * h); return V(a.x, y + yy * h, a.z); };
  const ARM = shade(k, 0.72), sk = shade(k, 1.1), fwd = 0.1 + r() * 0.06;
  const out: G[] = [];
  for (const s of [-1, 1]) out.push(cyl(0.055 * h, 0.048 * h, 0.33 * h, 4, shade(k, 0.86), { ...at(s * 0.065 * h, 0), y, ry: ry + Math.PI / 4 }));
  out.push(...frustum(0.34 * h, 0.22 * h, 0.27 * h, 0.17 * h, 0.24 * h, k, { ...at(0, 0), y: y + 0.3 * h, ry }));
  out.push(...frustum(0.28 * h, 0.19 * h, 0.37 * h, 0.21 * h, 0.27 * h, ARM, { ...at(0, 0), y: y + 0.52 * h, ry }, shade(k, 0.95)));
  out.push(rodO(pt(0.2, 0.77, 0), pt(0.22, 0.47, 0.02), 0.048 * h, ARM, 4));
  out.push(rodO(pt(-0.2, 0.77, 0), pt(-0.22, 0.58, 0.03), 0.048 * h, ARM, 4), rodO(pt(-0.22, 0.6, 0.02), pt(-0.15, 0.6, fwd + 0.06), 0.042 * h, k, 4));
  out.push(ball(0.085 * h, sk, { ...at(0, 0.01 * h), y: y + 0.9 * h }));
  out.push(P(new THREE.OctahedronGeometry(0.045 * h, 0), shade(k, 0.7), { ...at(-0.035 * h, -0.02 * h), y: y + 0.99 * h }));
  return out;
}
// A clay horse facing +z: body, legs in pairs, the neck raised, the head
// bowed, the tail.
function horse(x: number, z: number, r: () => number, fig = FIG): G[] {
  const c = shade(0xa48a72, 0.92 + r() * 0.12);
  return about(x, z, fig, [
    ...box(0.0031, 0.004, 0.0108, c, { x, y: 0.0063, z }),
    ...[-0.0042, 0.0042].flatMap((f) => [-1, 1].map((s) => rodO(V(x + s * 0.0009, 0.0004, z + f + s * 0.0002), V(x + s * 0.0009, 0.0068, z + f), 0.00062, shade(c, 0.85), 3))),
    ...box(0.0022, 0.0055, 0.003, c, { x, y: 0.0088, z: z + 0.0042, rx: 0.6 }),
    ...box(0.002, 0.0022, 0.0048, shade(c, 0.95), { x, y: 0.0125, z: z + 0.0078, rx: 0.5 }),
    rodO(V(x, 0.0098, z - 0.0055), V(x, 0.0052, z - 0.0068), 0.0005, shade(c, 0.75), 3),
  ]);
}
// A chariot facing +z: its team of four, the box on its two wheels, the
// pole, and its two crew standing in it.
function chariot(x: number, z: number, fig = FIG): G[] {
  const r = rnd(Math.round((x + z) * 10000)), out: G[] = [], WOOD = 0x6a5038;
  for (let i = 0; i < 4; i++) out.push(...horse(x - 0.00675 + i * 0.0045, z + 0.008, r, 1));
  const zc = z - 0.0065;
  out.push(ring(0.0095, 0.003, 0.0075, WOOD, { x, y: 0.0032, z: zc }), flat(0.0095, 0.0075, shade(WOOD, 0.8), x, zc, 0.0034));
  for (const s of [-1, 1]) out.push(P(new THREE.TorusGeometry(0.0045, 0.0006, 3, 8).rotateY(Math.PI / 2), 0x5a4430, { x: x + s * 0.0058, y: 0.005, z: zc }));
  out.push(rodO(V(x - 0.0058, 0.005, zc), V(x + 0.0058, 0.005, zc), 0.0004, 0x5a4430, 3));
  out.push(rodO(V(x, 0.0045, zc + 0.0037), V(x, 0.0075, z + 0.016), 0.0004, 0x5a4430, 3));
  for (const s of [-1, 1]) out.push(...soldier(x + s * 0.0022, zc - 0.0004, CLAY, r, 0, 0.003, 1));
  return about(x, z, fig, out);
}
// Parts scaled by k about the spot (x, 0, z).
function about(x: number, z: number, k: number, parts: G[]): G[] {
  const m = new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-x, 0, -z));
  return parts.map((g) => g.applyMatrix4(m));
}
