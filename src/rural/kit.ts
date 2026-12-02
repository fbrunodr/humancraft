// The countryside's working kit: the people who work the land (farmers,
// herders, hunters, pickers, miners, woodcutters), the animals (creatures.ts),
// and what each improvement shows as its owner's techs take it on
// (rural/stages.ts): a first farm's hoes, the plough team, haycarts,
// windpumps and silos, tractors and combines; fences of wattle, rails and
// wire; hunters' tents and lodges and sawmills; adits, headframes,
// smelters; treadwheel and steam cranes; canoes, sailing boats, trawlers;
// derricks, pumpjacks and tanks. Then the plants of the plantations, and
// what each resource looks like in the wild (wild grain, rock with its
// vein, a vine over a bush, a school of fish).
//
// Built in metres, facing +x (people and animals: their faces), standing
// on y = 0, scaled to tile steps at the end (CREATURE_SCALE); smooth-shaded
// where round (propMaterial.ts `smooth`). Leaf parts (COAT) take each
// instance's colour: a tunic, a coat, a tractor's paint, an ore's tint.

import * as THREE from 'three';
import { tf, type Tf } from '../propCatalog.ts';
import { finish, tube, ellipsoid, horn, fleece, loft, smooth, S, creature, COAT, coat, CREATURE_SCALE, type Paint, type Species } from '../creatures.ts';
import { hull, limb, R } from '../lowpoly.ts';
import { person, riderBody, HIP, hatShapes, hairShapes, handAt, HANG, HOLD, WORK, RAISE, SKIN_PAINT, CLOTH_PAINT, type ArmPose, type Dress, type Part } from '../people.ts';

type G = THREE.BufferGeometry;
type V3 = readonly [number, number, number];
const P = (g: G, c: Paint, o: Tf = {}): G => finish(g.applyMatrix4(tf(o)), c);
const box = (w: number, h: number, d: number, c: Paint, o: Tf = {}) => P(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), c, o);
const cyl = (r0: number, r1: number, h: number, n: number, c: Paint, o: Tf = {}) => P(new THREE.CylinderGeometry(r1, r0, h, n).translate(0, h / 2, 0), c, o);
const cone = (r: number, h: number, n: number, c: Paint, o: Tf = {}) => P(new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0), c, o);
const beam = (a: V3, b: V3, r: number, c: Paint, n = 6) => tube([a, b], [r, r], c, n, 1);
const wheel = (r: number, w: number, c: Paint, o: Tf = {}, spokes = 0, hub = 0x3a3028) => {
  const out = [P(new THREE.TorusGeometry(r - w * 0.3, w * 0.35, 3, 10), c, o)];
  for (let i = 0; i < spokes; i++) out.push(P(new THREE.BoxGeometry(w * 0.3, r * 1.8, w * 0.3), c, { ...o, rz: (o.rz ?? 0) + (i / spokes) * Math.PI }));
  if (spokes) out.push(P(new THREE.CylinderGeometry(w * 0.6, w * 0.6, w * 1.2, 5).rotateX(Math.PI / 2), hub, o));
  return out;
};
// (A tyre: an eight-sided drum, its rim a hexagon proud of it.)
const tyre = (r: number, w: number, o: Tf, rim: Paint) => [P(new THREE.CylinderGeometry(r, r, w, 8).rotateX(Math.PI / 2), 0x1e1c1a, o), P(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w * 1.04, 6, 1, true).rotateX(Math.PI / 2), rim, o)];

const TIMBER = 0x7a5f45, DARK_WOOD = 0x5a4632, IRON = 0x4a4a4e, STEEL = 0x8a8e92, STRAW = 0xd2b46a, HAY = 0xc8a85a, STONE = 0xa8a090;
const SKINS = [0xd8a982, 0xc48c64, 0xe8bf9f, 0x9c6a46, 0xb07a52] as const;

// ---- people ----
// A worker: its body (people.ts) at 1.72 m, its cloth the instance's colour
// (leaf), its skin one of a few tones (by variant), trousers and hat.
function worker(dress: Dress, armL: ArmPose, armR: ArmPose, skin: number, extra: (hL: THREE.Vector3, hR: THREE.Vector3) => G[], hat?: 'straw' | 'felt' | 'hood', hair: 'short' | 'long' | 'bun' | 'beard' = 'short', seat?: number): G[] {
  // (`seat`: seated low, as in a boat, its hips that high (a figure is 1 tall): legs out in front, feet on the floor; all above the hips as standing, lowered.)
  const parts: Part[] = seat === undefined ? person(dress, armL, armR) : riderBody(dress, seat, armL, armR, undefined, undefined, true), lift = seat === undefined ? 0 : seat - HIP;
  const sk = new THREE.Color(skin), w = new THREE.Color(SKIN_PAINT), cl = new THREE.Color(CLOTH_PAINT);
  const out = parts.map((p) => {
    const col = p.geo.getAttribute('color') as THREE.BufferAttribute, mask = p.geo.getAttribute('leafMask') as THREE.BufferAttribute;
    for (let i = 0; i < col.count; i++) {
      const r = col.getX(i), g = col.getY(i);
      if (p.tag === 'skin' && Math.abs(r - w.r) < 1e-3 && Math.abs(g - w.g) < 1e-3) col.setXYZ(i, sk.r, sk.g, sk.b);
      else if (p.tag === 'team') { const sh = r / cl.r; col.setXYZ(i, sh, sh, sh); mask.setX(i, 1); }
    }
    return p.geo;
  });
  // (Under a hat only what shows below it: the beard, the bun.)
  const up = (g: G) => g.translate(0, lift, 0);
  out.push(...hairShapes(hair, 5).slice(hat ? 1 : 0).map((g) => up(recolor(g, 0x3a2a1e))));
  if (hat) out.push(...hatShapes(hat, hat === 'straw' ? 0xd8bc78 : hat === 'felt' ? 0x4a3a2a : 0x6a5a48).map(up));
  out.push(...extra(handAt(1, armL, dress.female), handAt(-1, armR, dress.female)).map(up));
  // (People face +z; the kit faces +x. 1 tall: 1.72 m.)
  const m = new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(1.72, 1.72, 1.72));
  return out.map((g) => g.applyMatrix4(m));
}
const recolor = (g: G, c: number): G => { const col = g.getAttribute('color') as THREE.BufferAttribute, k = new THREE.Color(c); for (let i = 0; i < col.count; i++) col.setXYZ(i, k.r, k.g, k.b); return g; };
const vv = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];
const TROUSERS = 0x5a4a38;
// (Tools, in figure units: a figure is 1 tall; low-poly as the people are:
// three-sided rods, few faces.)
const rodLp = (a: V3, b: V3, r: number, c: Paint) => limb([a, b], [r, r], c, 3, { caps: [false, false] });
const boxLp = (w: number, h: number, d: number, c: Paint, o: Tf = {}) => limb([[0, 0, 0], [0, h, 0]], [w / 2, w / 2], c, 4, {}, d / w).applyMatrix4(tf(o));
const hoe = (hR: THREE.Vector3, hL: THREE.Vector3) => { const a = hL.clone().add(new THREE.Vector3(0, 0.35, -0.1)), b = hR.clone().add(hR.clone().sub(a).normalize().multiplyScalar(0.25)); return [rodLp(vv(a), vv(b), 0.012, TIMBER), boxLp(0.09, 0.05, 0.012, IRON, { x: b.x, y: b.y - 0.03, z: b.z })]; };
const staffIn = (h: THREE.Vector3) => [rodLp([h.x, 0.02, h.z], [h.x, h.y + 0.55, h.z], 0.012, TIMBER), rodLp([h.x, h.y + 0.55, h.z], [h.x, h.y + 0.62, h.z + 0.06], 0.011, TIMBER)];
const bowIn = (h: THREE.Vector3) => [limb([[h.x, h.y + 0.36, h.z - 0.05], [h.x, h.y, h.z + 0.04], [h.x, h.y - 0.36, h.z - 0.05]], [0.007, 0.011, 0.007], TIMBER, 3, { caps: [false, false] }), rodLp([h.x, h.y + 0.36, h.z - 0.05], [h.x, h.y - 0.36, h.z - 0.05], 0.002, 0xd8d0c0)];
const quiver = () => [limb([[0, 0, 0], [0, 0.3, 0]], [0.03, 0.034], 0x6a4a30, 4, { caps: [true, false] }).applyMatrix4(tf({ x: 0.05, y: 0.5, z: -0.09, rz: -0.3 })), ...[0, 1].map((i) => rodLp([-0.03 + i * 0.012, 0.77, -0.09], [-0.05 + i * 0.012, 0.83, -0.095], 0.005, 0xe0d8c8))];
const gunIn = (hR: THREE.Vector3, hL: THREE.Vector3) => { const muzzle = hL.clone().add(new THREE.Vector3(0, 0.34, 0.06)); return [rodLp(vv(hR.clone().add(new THREE.Vector3(0, -0.08, -0.03))), vv(hL), 0.018, DARK_WOOD), rodLp(vv(hL), vv(muzzle), 0.01, IRON)]; };
const basket = () => [hull([R([0, 0.56, -0.12], 0.08), R([0, 0.72, -0.12], 0.1)], 6, (p) => (p.y > 0.7 ? 0x8a6a3a : 0xb08a52), { caps: [true, false] })];
const pickOnShoulder = () => [rodLp([0.1, 0.5, -0.12], [0.16, 0.95, 0.12], 0.012, TIMBER), limb([[0.12, 0.98, 0.04], [0.16, 0.95, 0.12], [0.2, 0.9, 0.2]], [0.01, 0.016, 0.006], IRON, 3, { caps: [false, false] })];
const axeUp = (hR: THREE.Vector3) => [rodLp(vv(hR.clone().add(new THREE.Vector3(0, -0.06, 0))), vv(hR.clone().add(new THREE.Vector3(0, 0.34, 0.1))), 0.012, TIMBER), boxLp(0.016, 0.07, 0.08, IRON, { x: hR.x, y: hR.y + 0.3, z: hR.z + 0.14 })];
const scythe = (hR: THREE.Vector3, hL: THREE.Vector3) => { const top = hL.clone().add(new THREE.Vector3(0.02, 0.2, -0.05)), low = hR.clone().add(new THREE.Vector3(0, -0.4, 0.2)); return [rodLp(vv(top), vv(low), 0.011, TIMBER), limb([vv(low), [low.x - 0.15, low.y + 0.02, low.z + 0.08], [low.x - 0.32, low.y + 0.06, low.z + 0.05]], [0.012, 0.01, 0.003], STEEL, 3, { caps: [false, false] }, 0.3)]; };

export type Worker = 'farmer' | 'reaper' | 'herder' | 'hunter' | 'gunHunter' | 'picker' | 'miner' | 'woodcutter';
export function workerModel(kind: Worker, variant: number): G[] {
  const skin = SKINS[variant % SKINS.length]!, female = variant % 3 === 1;
  const dress: Dress = { female, skirt: female ? 'ankle' : 'knee', legs: female || variant % 2 === 0 ? 'bare' : TROUSERS, sleeves: 'long', belt: 0x4a3424, shoes: 0x3a2a1e };
  switch (kind) {
    case 'farmer': return worker(dress, WORK, WORK, skin, (hL, hR) => hoe(hR, hL), 'straw', female ? 'bun' : 'short');
    case 'reaper': return worker(dress, WORK, WORK, skin, (hL, hR) => scythe(hR, hL), 'straw', female ? 'bun' : 'beard');
    case 'herder': return worker(dress, HANG, HOLD, skin, (_hL, hR) => staffIn(hR), variant % 2 ? 'felt' : 'hood', female ? 'long' : 'beard');
    case 'hunter': return worker({ ...dress, skirt: 'knee', female: false, legs: TROUSERS }, RAISE, HANG, skin, (hL) => [...bowIn(hL), ...quiver()], undefined, 'beard');
    case 'gunHunter': return worker({ ...dress, skirt: 'none', female: false, legs: TROUSERS }, HOLD, HOLD, skin, (hL, hR) => gunIn(hR, hL), 'felt', 'beard');
    case 'picker': return worker(dress, WORK, WORK, skin, () => basket(), 'straw', female ? 'bun' : 'short');
    case 'miner': return worker({ ...dress, skirt: 'none', female: false, legs: TROUSERS }, HANG, HANG, skin, () => pickOnShoulder(), 'felt', 'beard');
    case 'woodcutter': return worker({ ...dress, skirt: 'none', female: false, legs: TROUSERS }, HANG, RAISE, skin, (_hL, hR) => axeUp(hR), undefined, 'beard');
  }
}

// ---- the farm, by stage ----
// A wooden plough (an ard: beam, share, handles) and the yoke.
function plough(): G[] {
  return [beam([-0.9, 0.12, 0], [0.9, 0.55, 0], 0.035, TIMBER), beam([-0.9, 0.12, 0], [-1.2, 0.0, 0], 0.03, IRON),
    beam([-0.9, 0.12, 0], [-1.35, 0.85, 0.15], 0.025, TIMBER), beam([-0.9, 0.12, 0], [-1.35, 0.85, -0.15], 0.025, TIMBER), beam([-1.3, 0.75, 0.13], [-1.3, 0.75, -0.13], 0.02, TIMBER)];
}
// The plough team: two oxen yoked, the plough, the ploughman behind.
function ploughTeam(): G[] {
  // (The oxen side by side, clear of each other; the yoke across their necks, behind the horns; the pole
  // back between them to the plough; the ploughman at its handles.)
  const ox = (z: number) => creature('ox').map((g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, z)));
  return [...ox(0.62), ...ox(-0.62), beam([0.5, 1.33, 0.95], [0.5, 1.33, -0.95], 0.05, TIMBER), beam([0.5, 1.28, 0], [-1.15, 0.55, 0], 0.04, TIMBER),
    ...plough().map((g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(-2.05, 0, 0))),
    ...workerModel('herder', 0).map((g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(-3.65, 0, 0)))];
}
// A two-wheeled cart, piled with hay or a load, its horse in the shafts.
function haycart(): G[] {
  const out: G[] = [box(2.2, 0.08, 1.3, TIMBER, { y: 0.75 }), ...[-0.66, 0.66].map((z) => box(2.2, 0.35, 0.05, DARK_WOOD, { y: 0.8, z })),
    ...[-0.72, 0.72].flatMap((z) => wheel(0.6, 0.12, DARK_WOOD, { y: 0.6, z }, 8)), beam([1.1, 0.75, 0.45], [3.0, 0.95, 0.45], 0.04, TIMBER), beam([1.1, 0.75, -0.45], [3.0, 0.95, -0.45], 0.04, TIMBER),
    fleece([0, 1.3, 0], [1.15, 0.55, 0.7], HAY, 0.06, 1)];
  out.push(...creature('horse').map((g) => recolor2(g, 0x7a4a2a).applyMatrix4(new THREE.Matrix4().makeTranslation(2.6, 0, 0))));
  return out;
}
// (A creature's coat painted, its leaf mask cleared: its colour set in a composite.)
const recolor2 = (g: G, c: number): G => {
  const col = g.getAttribute('color') as THREE.BufferAttribute, mask = g.getAttribute('leafMask') as THREE.BufferAttribute, k = new THREE.Color(c);
  for (let i = 0; i < col.count; i++) if (mask.getX(i) > 0.5) { col.setXYZ(i, k.r * col.getX(i), k.g * col.getY(i), k.b * col.getZ(i)); mask.setX(i, 0); }
  return g;
};
// A windpump: a lattice tower of steel, its fan wheel and tail vane on top.
function windpump(): G[] {
  const h = 9, out: G[] = [];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) out.push(beam([a * 1.0, 0, b * 1.0], [a * 0.2, h, b * 0.2], 0.05, STEEL, 3));
  for (let y = 1.5; y < h; y += 1.8) { const r = 1.0 - (0.8 * y) / h; for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) out.push(beam([a * r, y, b * r], [c * r, y, d * r], 0.03, STEEL, 3)); }
  out.push(box(0.5, 0.5, 0.5, IRON, { y: h }), beam([0, h + 0.25, 0], [-2.4, h + 0.25, 0], 0.05, STEEL), box(1.4, 1.0, 0.04, STEEL, { x: -2.6, y: h - 0.2 }));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; out.push(box(0.04, 1.3, 0.28, STEEL, { x: 0.4, y: h + 0.25 + Math.cos(a) * 0.85, z: Math.sin(a) * 0.85, rx: -a, ry: 0.3 })); }
  out.push(...wheel(1.5, 0.08, STEEL, { x: 0.4, y: h + 0.25, ry: Math.PI / 2 }), beam([0, 0, 0], [0, h, 0], 0.025, IRON));
  return out;
}
// A silo: a tall store, a hexagonal prism under a pyramid roof (brick
// in the industrial age, sheet steel later: `steel`), a band or two round it.
function silo(steel: boolean): G[] {
  const r = steel ? 2.4 : 2.0, h = steel ? 9 : 10, c = steel ? 0xb8bcc0 : 0xa86a4a;
  const out = [cyl(r, r, h, 6, c), cone(r * 1.06, r * 0.9, 6, steel ? 0xc8ccd0 : 0x6a6a6a, { y: h })];
  for (const y of steel ? [h * 0.33, h * 0.66] : [h * 0.5]) out.push(cyl(r * 1.03, r * 1.03, 0.25, 6, steel ? 0x9a9ea2 : 0x8a5a3a, { y }));
  if (steel) out.push(box(0.12, h + 1.6, 0.12, STEEL, { x: r }), box(r, 0.12, 0.12, STEEL, { x: r / 2, y: h + 1.6 }));
  else out.push(box(0.8, h * 0.9, 0.3, 0x8a5a3a, { x: 0, z: r }));
  return out;
}
// A tractor: its bonnet and engine, the great rear wheels, the cab; paint (leaf).
function tractor(): G[] {
  return [box(2.0, 0.9, 1.0, COAT, { x: 0.6, y: 0.75 }), box(1.1, 1.1, 1.2, COAT, { x: -0.5, y: 0.9 }), box(1.1, 1.0, 1.25, 0x2a3034, { x: -0.5, y: 2.0, sx: 0.95 }),
    box(1.2, 0.08, 1.35, COAT, { x: -0.5, y: 3.0 }), ...[[0.5, 0.6], [-0.5, 0.6], [0.5, -0.6], [-0.5, -0.6]].map(([x, z]) => box(0.06, 1.0, 0.06, IRON, { x: -0.5 + x! * 1.0, y: 2.0, z: z! * 1.05 })),
    box(0.12, 1.0, 0.12, IRON, { x: 1.2, y: 1.5 }), box(0.1, 0.5, 0.8, 0x2a2a2a, { x: 1.62, y: 0.85 }),
    ...[-0.85, 0.85].flatMap((z) => tyre(0.85, 0.5, { x: -0.6, y: 0.85, z }, 0xd8b030)), ...[-0.6, 0.6].flatMap((z) => tyre(0.48, 0.3, { x: 1.2, y: 0.48, z }, 0xd8b030))];
}
// A combine harvester: the body and grain tank, the reel and header in front, the cab, the auger.
function combine(): G[] {
  return [box(4.5, 2.6, 2.6, COAT, { y: 1.0 }), box(2.2, 1.2, 2.4, COAT, { x: -0.8, y: 3.6 }), box(1.5, 1.4, 1.4, 0x2a3034, { x: 1.4, y: 3.6 }), box(1.6, 0.1, 1.5, COAT, { x: 1.4, y: 5.0 }),
    box(1.6, 0.9, 6.0, 0x6a6e70, { x: 3.0, y: 0.5 }), P(new THREE.CylinderGeometry(0.55, 0.55, 5.6, 6, 1, true).rotateX(Math.PI / 2), 0xd8b030, { x: 3.4, y: 1.4 }),
    beam([-1.5, 3.8, 1.2], [-1.0, 4.2, 4.0], 0.18, COAT, 5), box(0.16, 1.4, 0.16, IRON, { x: -1.8, y: 4.2 }),
    ...[-1.2, 1.2].flatMap((z) => tyre(1.0, 0.6, { x: 0.8, y: 1.0, z }, 0xd8b030)), ...[-1.2, 1.2].flatMap((z) => tyre(0.6, 0.4, { x: -1.6, y: 0.6, z }, 0xd8b030))];
}
// A water trough, and an open shelter (posts and a roof) for the herd.
function trough(): G[] { return [box(2.4, 0.5, 0.6, DARK_WOOD), box(2.3, 0.04, 0.5, 0x5a7a8a, { y: 0.44 })]; }
function shelter(): G[] {
  const out: G[] = [...[[-2.2, -1.4], [2.2, -1.4], [-2.2, 1.4], [2.2, 1.4]].map(([x, z]) => box(0.18, 2.4, 0.18, DARK_WOOD, { x: x!, z: z! }))];
  out.push(box(5.0, 0.12, 3.4, 0x7a6a50, { y: 2.4, rx: 0.12 }), box(5.0, 1.2, 0.08, 0x6a5440, { y: 0.0, z: -1.4 }));
  return out;
}
// Haystacks of the fields: a stook (sheaves leant together) and a rick.
function stooks(): G[] {
  return [0, 1, 2, 3, 4, 5].map((k) => cone(0.28, 1.25, 7, k % 2 ? STRAW : 0xc4a55c, { x: Math.cos(k * 1.05) * 0.16, z: Math.sin(k * 1.05) * 0.16, rx: Math.sin(k * 1.05) * 0.22, rz: -Math.cos(k * 1.05) * 0.22 })).concat([cone(0.2, 0.4, 7, 0xb08f4a, { y: 1.1 })]);
}
function rick(): G[] { return [cyl(1.7, 1.6, 2.2, 7, HAY), cone(1.75, 1.5, 7, 0xb8984a, { y: 2.2 })]; }
// Round bales (the machine age) on stubble.
function bales(): G[] { return [[0, 0], [1.9, 0.6], [0.6, 1.9]].map(([x, z]) => P(new THREE.CylinderGeometry(0.75, 0.75, 1.2, 7).rotateX(Math.PI / 2), 0xc8a85a, { x: x!, y: 0.75, z: z! })); }

// ---- neglect: the improvement of a civ that couldn't have made it ----
// A shack gone to ruin: grey boards, one wall fallen in, the roof sagging
// to the ground at one end, a hole in it; a weed or two against it.
const GREY_WOOD = 0x6e665a, WEED = 0x5a6a32;
function shack(): G[] {
  return [box(3.2, 1.9, 0.14, GREY_WOOD, { z: -1.2 }), box(0.14, 1.9, 2.4, GREY_WOOD, { x: 1.6 }), box(0.14, 1.2, 2.4, 0x5e574c, { x: -1.4, y: 0.1, rz: 0.5 }),
    box(1.6, 0.1, 2.9, 0x5a5248, { x: 0.8, y: 1.9, rz: -0.12 }), box(1.8, 0.1, 2.9, 0x5a5248, { x: -0.8, y: 1.0, rz: 0.55 }),
    box(1.1, 0.06, 0.25, 0x4e483e, { x: 1.2, y: 0.05, z: 1.6, ry: 0.4 }), box(0.9, 0.06, 0.25, 0x4e483e, { x: -0.4, y: 0.05, z: 1.8, ry: -0.7 }),
    cone(0.35, 0.7, 4, WEED, { x: 1.9, z: 0.8 }), cone(0.3, 0.55, 4, WEED, { x: -1.9, z: -1.0 })];
}
// A cart left to rot: its bed tipped onto the ground on one wheel, the other wheel fallen flat.
function brokenCart(): G[] {
  return [box(2.2, 0.08, 1.3, GREY_WOOD, { y: 0.55, z: 0.1, rx: 0.42 }), box(2.2, 0.3, 0.05, 0x5e574c, { y: 0.85, z: 0.72, rx: 0.42 }),
    ...wheel(0.6, 0.12, 0x5e574c, { y: 0.6, z: -0.72 }, 6), ...wheel(0.6, 0.12, 0x5e574c, { x: 0.4, y: 0.07, z: 1.6, rx: Math.PI / 2 }, 6),
    beam([1.1, 0.4, 0.4], [2.8, 0.02, 0.6], 0.04, GREY_WOOD, 4), cone(0.3, 0.5, 4, WEED, { x: -1.3, z: -0.4 })];
}

// ---- the forest, by stage ----
// A hunters' tent of hides on poles, and a frame of hides drying.
function tent(): G[] {
  const out = [cone(1.5, 3.0, 9, 0xa89070)];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; out.push(beam([Math.cos(a) * 0.25, 2.6, Math.sin(a) * 0.25], [-Math.cos(a) * 0.15, 3.6, -Math.sin(a) * 0.15], 0.03, TIMBER, 4)); }
  out.push(box(0.6, 1.2, 0.02, 0x3a2a1e, { x: 1.3, rz: -0.45 }));
  return out;
}
function hideRack(): G[] {
  return [beam([-1.2, 0, 0], [-1.2, 1.9, 0], 0.05, TIMBER), beam([1.2, 0, 0], [1.2, 1.9, 0], 0.05, TIMBER), beam([-1.3, 1.8, 0], [1.3, 1.8, 0], 0.04, TIMBER),
    ...[0x6a4a30, 0x8a6a48, 0x4a3a2a, 0x9a8468].map((c, k) => P(new THREE.CircleGeometry(0.45, 7).scale(0.9, 1.3, 1), c, { x: -0.9 + k * 0.6, y: 1.15 }))];
}
// A campfire: a ring of stones, crossed logs, the flames, a spit over it.
function campfire(): G[] {
  const out: G[] = [];
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; out.push(P(new THREE.OctahedronGeometry(0.15, 0).scale(1, 0.75, 0.9), 0x6a665e, { x: Math.cos(a) * 0.55, y: 0.08, z: Math.sin(a) * 0.55, ry: a })); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; out.push(beam([Math.cos(a) * 0.45, 0.05, Math.sin(a) * 0.45], [-Math.cos(a) * 0.45, 0.2, -Math.sin(a) * 0.45], 0.06, 0x4a3424, 5)); }
  out.push(cone(0.3, 0.7, 7, 0xe8762a, { y: 0.1 }), cone(0.16, 0.5, 6, 0xf8c84a, { y: 0.15 }), beam([-0.7, 0, 0], [-0.7, 0.9, 0], 0.03, TIMBER, 4), beam([0.7, 0, 0], [0.7, 0.9, 0], 0.03, TIMBER, 4), beam([-0.75, 0.88, 0], [0.75, 0.88, 0], 0.025, TIMBER, 4));
  return out;
}
// A log cabin (the hunters' lodge, the trading post), logs stacked round it.
function lodge(): G[] {
  const out: G[] = [], W = 5, D = 3.6;
  for (let i = 0; i < 6; i++) {
    const y = 0.21 + i * 0.42;
    out.push(P(new THREE.CylinderGeometry(0.21, 0.21, W + 0.4, 5).rotateZ(Math.PI / 2), i % 2 ? TIMBER : DARK_WOOD, { y, z: D / 2 }), P(new THREE.CylinderGeometry(0.21, 0.21, W + 0.4, 5).rotateZ(Math.PI / 2), i % 2 ? TIMBER : DARK_WOOD, { y, z: -D / 2 }));
    out.push(P(new THREE.CylinderGeometry(0.21, 0.21, D + 0.4, 5).rotateX(Math.PI / 2), i % 2 ? DARK_WOOD : TIMBER, { y: y + 0.14, x: W / 2 }), P(new THREE.CylinderGeometry(0.21, 0.21, D + 0.4, 5).rotateX(Math.PI / 2), i % 2 ? DARK_WOOD : TIMBER, { y: y + 0.14, x: -W / 2 }));
  }
  const h = 0.21 + 6 * 0.42 - 0.13;
  for (const s of [1, -1]) out.push(box(W + 0.8, 0.12, D / 2 + 0.7, 0x5a4a38, { y: h + 0.75, z: s * (D / 4 + 0.2), rx: s * 0.6 }));
  out.push(box(0.9, 1.7, 0.06, 0x3a2a1e, { y: 0.1, z: D / 2 + 0.16 }), box(0.6, 3.6, 0.6, STONE, { x: -W / 2 - 0.2 }));
  return out;
}
// A steam sawmill: a long shed, its boiler house chimney, logs and planks.
function sawmill(): G[] {
  return [box(8, 3.2, 4, 0x8a6a48), ...[1, -1].map((s) => box(8.6, 0.12, 2.6, 0x4a4a4e, { y: 3.9, z: s * 1.05, rx: s * 0.55 })), box(2.6, 3.0, 2.6, 0x9a5a40, { x: -5 }), cyl(0.45, 0.35, 8, 6, 0x6a4a3a, { x: -5.3, y: 3 }),
    ...Array.from({ length: 6 }, (_, i) => P(new THREE.CylinderGeometry(0.3, 0.3, 6, 5).rotateZ(Math.PI / 2), i % 2 ? TIMBER : DARK_WOOD, { x: 2, y: 0.3 + Math.floor(i / 3) * 0.55, z: 4 + (i % 3) * 0.6 })),
    ...[0, 1, 2].map((i) => box(4, 0.12, 1.4, 0xc8a878, { x: -1, y: 0.06 + i * 0.13, z: -4 }))];
}

// ---- the mine and the quarry, by stage ----
// An adit cut into the slope: its timber portal, the dark mouth, the
// spoil. (No rails or cart: they would hang off the slope in front.)
function adit(): G[] {
  return [box(0.35, 2.6, 0.35, TIMBER, { x: 0.2, z: -1.3 }), box(0.35, 2.6, 0.35, TIMBER, { x: 0.2, z: 1.3 }), box(0.45, 0.4, 3.2, TIMBER, { x: 0.2, y: 2.5 }), box(0.1, 2.4, 2.3, 0x14110e, { x: 0.05 }),
    box(3.0, 1.6, 4.0, 0x6a6258, { x: -1.4, y: 0, rz: 0.15 })];
}
// A timber headframe over a shaft, its wheel and the winding drum.
function headframe(): G[] {
  const out: G[] = [box(3.2, 0.2, 3.2, DARK_WOOD)];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) out.push(beam([a * 1.4, 0, b * 1.4], [a * 0.4, 6, b * 0.5], 0.13, TIMBER, 5));
  out.push(beam([-3.8, 0, 0], [-0.3, 5.8, 0], 0.13, TIMBER, 5), ...wheel(1.1, 0.14, DARK_WOOD, { y: 6.3, ry: Math.PI / 2 }, 6), box(1.6, 1.2, 1.4, 0x6a5440, { x: -4.6, y: 0 }));
  return out;
}
// A steam headframe of steel, its engine house of brick with the chimney.
function steamHeadframe(): G[] {
  const out: G[] = [box(4, 0.3, 4, 0x6a6a6a)];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) out.push(beam([a * 1.6, 0, b * 1.6], [a * 0.5, 11, b * 0.6], 0.16, 0x5a5e62, 5));
  for (let y = 2; y < 11; y += 2.2) out.push(box(3.2 - y * 0.2, 0.12, 0.12, 0x5a5e62, { y, z: 1.6 - y * 0.1 }), box(3.2 - y * 0.2, 0.12, 0.12, 0x5a5e62, { y, z: -1.6 + y * 0.1 }));
  out.push(...wheel(1.6, 0.2, 0x3a3e42, { y: 11.5, ry: Math.PI / 2 }, 8), beam([-7, 0, 0], [-0.4, 11, 0], 0.2, 0x5a5e62, 5));
  out.push(box(6, 5, 5, 0x9a4a32, { x: -9 }), box(6.6, 0.3, 5.6, 0x4a4a4e, { x: -9, y: 5 }), cyl(0.7, 0.55, 14, 6, 0x8a3a2a, { x: -11, z: 1.6 }));
  return out;
}
// A smelting furnace: its stone stack, the bellows house, ore and charcoal heaps.
function smelter(): G[] {
  return [cyl(1.8, 1.0, 5, 6, 0x8a7a68), cyl(1.0, 0.8, 1.2, 6, 0x6a5a48, { y: 5 }), box(3, 2.4, 2.6, 0x7a6a50, { x: -3 }), box(3.4, 0.12, 3, 0x5a4a3a, { x: -3, y: 2.6, rz: 0.25 }),
    box(0.8, 0.8, 0.2, 0xd86a2a, { x: 1.7, y: 0.4 }), cone(1.6, 1.4, 9, 0x2a2622, { x: 3.4, z: 2 }), cone(1.4, 1.2, 9, COAT, { x: 3.0, z: -2.2 })];
}
// A heap of the ore (leaf: its colour), a cart of it on rails.
function oreHeap(): G[] { return [rockLp([0, 0.5, 0], [1.6, 0.9, 1.3], COAT, 0.18), fleece([1.6, 0.3, 0.7], [0.8, 0.5, 0.7], coat(0.85), 0.2, 1)]; }
function oreCart(): G[] {
  return [...[-0.45, 0.45].map((z) => beam([-3, 0.05, z], [3, 0.05, z], 0.04, IRON, 4)), ...[-2, -1, 0, 1, 2].map((x) => box(0.2, 0.08, 1.3, DARK_WOOD, { x })),
    box(1.6, 0.9, 1.0, 0x5a4a3a, { y: 0.35 }), fleece([0, 1.25, 0], [0.7, 0.2, 0.42], COAT, 0.2, 1), ...[-0.5, 0.5].flatMap((x) => [-0.5, 0.5].map((z) => P(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 6).rotateX(Math.PI / 2), IRON, { x, y: 0.25, z })))];
}
// A treadwheel crane (the quarry's: men walk the wheel), and a steam crane.
function treadCrane(): G[] {
  const out: G[] = [box(3, 0.3, 3, DARK_WOOD), beam([0, 0.3, 0], [0, 6, 0], 0.2, TIMBER), beam([0, 5.5, 0], [4.5, 7.5, 0], 0.16, TIMBER), beam([0, 0.3, 1.4], [0, 5.5, 0], 0.12, TIMBER), beam([0, 0.3, -1.4], [0, 5.5, 0], 0.12, TIMBER)];
  out.push(...wheel(1.7, 0.18, TIMBER, { x: -1.2, y: 1.9, ry: Math.PI / 2 }, 10), beam([4.5, 7.5, 0], [4.5, 2.5, 0], 0.02, 0x8a7a5a, 3), box(1.2, 0.8, 0.8, STONE, { x: 4.5, y: 1.7 }));
  return out;
}
function steamCrane(): G[] {
  const out: G[] = [box(3.4, 1.0, 3.4, 0x4a4a4e), box(2.4, 2.2, 2.4, 0x6a5440, { y: 1.0 }), cyl(0.25, 0.22, 2, 8, IRON, { y: 3.2, x: -0.6 })];
  for (const z of [-0.4, 0.4]) out.push(beam([0.8, 2, z], [8, 8, z * 0.3], 0.12, 0x5a5e62, 5));
  for (let i = 1; i < 6; i++) out.push(beam([0.8 + i * 1.2, 2 + i * 1.0, 0.36 - i * 0.04], [0.8 + i * 1.2, 2 + i * 1.0, -0.36 + i * 0.04], 0.05, 0x5a5e62, 4));
  out.push(beam([8, 8, 0], [8, 2, 0], 0.02, 0x2a2a2a, 3), box(1.6, 1.0, 1.0, STONE, { x: 8, y: 1.0 }));
  return out;
}

// ---- the water, by stage ----
// A dugout canoe with its fisher; a small boat with a net; a sailing boat;
// a steam trawler. (On the water's surface, y = 0.)
// (A boat's open hull, bow toward +x: at each station along it (x, its half beam, its sheer:
// the gunwale's height, its keel's depth), the planking outside, the boat's inside a little
// within it (darker toward the bilge), a rail along each gunwale.)
type Station = readonly [x: number, beam: number, sheer: number, keel: number];
function openHull(st: readonly Station[], outside: Paint, inside: Paint, rail: Paint, railR: number): G[] {
  const K = 4;
  const skin = (shrink: number, lift: number) => st.map(([x, b, sh, k]) => Array.from({ length: 2 * K + 1 }, (_, j): V3 => {
    const t = (j - K) / K, a = Math.abs(t);
    return [x, k + lift + (sh - k - lift) * a ** 1.7, Math.sign(t) * b * shrink * a ** 0.55];
  }));
  const out = [grid(skin(1, 0), outside), grid(skin(0.86, 0.14), Array.from({ length: 2 * K + 1 }, (_, j) => (Math.abs(j - K) <= 1 ? 0x2e241a : inside)))];
  for (const side of [-1, 1]) out.push(tube(st.map(([x, b, sh]): V3 => [x, sh, side * b]), st.map(() => railR), rail, 4, 1));
  return out;
}
// A dugout: one log hollowed, long and narrow, its ends drawn up to points; the fisher
// seated in it, paddling; a basket for the catch.
function canoe(): G[] {
  const st: Station[] = [[-2.6, 0.03, 0.62, 0.42], [-2.1, 0.26, 0.46, 0.06], [-1.0, 0.48, 0.38, -0.16], [0.6, 0.5, 0.38, -0.18], [1.9, 0.3, 0.44, 0.02], [2.7, 0.03, 0.66, 0.44]];
  return [...openHull(st, DARK_WOOD, 0x6e563c, 0x4a382a, 0.035),
    // (Seated on a thwart at the gunwale, paddling: the paddle through both hands, its blade down in the water beside the boat.)
    ...worker({ skirt: 'knee', legs: 'bare', sleeves: 'long', belt: 0x4a3424, shoes: 0x3a2a1e }, WORK, WORK, SKINS[2], (hL, hR) => {
      const top = hL.clone().add(new THREE.Vector3(0.03, 0.14, -0.04)), dir = hR.clone().sub(top).normalize(), tip = hR.clone().addScaledVector(dir, 0.3).add(new THREE.Vector3(-0.06, 0, 0));
      return [rodLp(vv(top), vv(tip), 0.011, TIMBER), boxLp(0.07, 0.16, 0.012, TIMBER, { x: tip.x, y: tip.y - 0.14, z: tip.z })];
    }, 'straw', 'short', 0.2).map((g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(-0.5, 0.106, 0))),
    box(0.12, 0.04, 0.92, 0x4a382a, { x: -0.55, y: 0.4 }),
    cyl(0.16, 0.2, 0.22, 7, 0xb89a62, { x: 1.2, y: 0.08 }), box(0.06, 0.03, 0.72, 0x4a382a, { x: -1.4, y: 0.33 })];
}
// A fishing boat under sail: a planked hull with a high stem and stern, a lighter rail,
// thwarts across; a mast stayed fore and aft, a lateen sail of pale canvas on its slanting
// yard, filled by the wind (bellied to leeward, not a flat triangle); a steering oar on the
// quarter; a heap of net and a basket amidships.
function sailboat(): G[] {
  const st: Station[] = [[-3.7, 0.04, 1.5, 1.05], [-3.2, 0.5, 1.12, 0.3], [-1.8, 0.98, 0.9, -0.22], [0.4, 1.18, 0.84, -0.32], [2.3, 0.9, 0.95, -0.2], [3.5, 0.42, 1.25, 0.25], [4.1, 0.04, 1.75, 1.15]];
  const SAIL = 0xe6dcc2, ROPE = 0x4a4034;
  const out = openHull(st, DARK_WOOD, TIMBER, 0x8e7250, 0.06);
  for (const [x, w] of [[-2.2, 0.8], [-0.4, 1.06], [1.9, 0.9]] as const) out.push(box(0.26, 0.05, 2 * w, 0x8e7250, { x, y: 0.62 }));
  // (The mast, its stays, the yard.)
  const top: V3 = [0.7, 7.0, 0], tack: V3 = [3.2, 1.9, 0.1], peak: V3 = [-1.9, 7.6, -0.1], clew: V3 = [-2.9, 1.5, 0.95];
  out.push(cyl(0.11, 0.07, 6.9, 6, TIMBER, { x: 0.7, y: 0.1 }), beam(top, [4.0, 1.75, 0], 0.02, ROPE, 3), beam(top, [-3.6, 1.5, 0], 0.02, ROPE, 3),
    tube([tack, [0.7, 5.0, 0], peak], [0.05, 0.08, 0.04], TIMBER, 5, 2), beam(clew, [-3.2, 1.15, 0.5], 0.018, ROPE, 3));
  // (The sail: from the yard down to its clew, bellied.)
  const N = 6;
  out.push(grid(Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j): V3 => {
    const u = i / N, v = j / N, yx = tack[0] + (peak[0] - tack[0]) * u, yy = tack[1] + (peak[1] - tack[1]) * u, belly = 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * Math.sin(Math.PI * v) ** 0.8;
    return [yx + (clew[0] - yx) * v, yy + (clew[1] - yy) * v - 0.25 * Math.sin(Math.PI * v) * u, (clew[2] * v) + belly];
  })), Array.from({ length: N + 1 }, (_, j) => (j % 2 ? SAIL : 0xdcd0b4))));
  // (The steering oar, the net, the basket.)
  out.push(beam([-2.6, 1.5, -0.75], [-3.9, -0.5, -1.0], 0.04, TIMBER, 4), box(0.5, 0.04, 0.2, TIMBER, { x: -3.95, y: -0.55, z: -1.0, rz: 1.0 }),
    fleece([0.9, 0.5, 0.35], [0.7, 0.24, 0.45], 0x5a6a4a, 0.3, 1), cyl(0.2, 0.26, 0.3, 7, 0xb89a62, { x: -1.1, y: 0.3, z: -0.3 }));
  return out;
}
// (A skin through rows of points, each row joined to the next point by
// point: indexed, so smooth-shaded; `paint` one, or one per column.)
function grid(rows: readonly (readonly V3[])[], paint: Paint | readonly Paint[]): G {
  const pos: number[] = [], idx: number[] = [], paints: Paint[] = [], n = rows[0]!.length;
  for (const row of rows) row.forEach((p, j) => { pos.push(...p); paints.push(Array.isArray(paint) ? (paint as readonly Paint[])[j]! : (paint as Paint)); });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return finish(g, paints);
}
// (A side outline, x and y, given its thickness across: from z0 to z1.)
const prism = (pts: readonly (readonly [number, number])[], z0: number, z1: number, c: Paint): G =>
  P(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), c);
// (A drum lying across the deck, its axis along z.)
// (A flat pane, facing z: a window.)
const pane = (w: number, h: number, c: Paint, o: Tf) => P(new THREE.PlaneGeometry(w, h), c, o);
const drum = (r: number, w: number, n: number, c: Paint, x: number, y: number, z = 0) => P(new THREE.CylinderGeometry(r, r, w, n).rotateX(Math.PI / 2), c, { x, y, z });
// A modern stern trawler, 13 m: a navy hull with sheer (the bow raised and
// flared, its stem raked, a transom), red below the waterline, a white
// sheer strake; the bulwarks round a green deck. Forward the white
// deckhouse, the wheelhouse on it (its windows raked forward, a visor),
// the mast with radar and yard, the exhaust stack; aft the working deck:
// the trawl winch, the fish hold's hatch, the net drum with its net, and
// the orange A-frame gantry over the stern, the otter boards hung on it,
// the warps run up to its blocks.
function trawler(): G[] {
  const NAVY = 0x22405e, RED = 0x9a2e26, WHITE = 0xeeece6, DECK = 0x6c7a6c, ORANGE = 0xe8702a, GLASS = 0x1c2830, WIRE = 0x2a2a2a, NET = 0x2f6b4f;
  const STERN = -6.2, BOW = 6.6;
  const sheer = (x: number) => 1.95 + Math.max(0, x - 0.5) ** 2 * 0.035 + Math.max(0, -x - 4) ** 2 * 0.05;
  const beamAt = (x: number) => x > 1 ? Math.max(0.07, 2.35 * Math.sqrt(Math.max(0, 1 - ((x - 1) / (BOW - 1)) ** 2.2))) : 2.35 - Math.max(0, -x - 4) ** 2 * 0.07;
  const waterAt = (x: number) => x > 1 ? 2.2 * Math.max(0, 1 - ((x - 1) / 5.3) ** 2) ** 0.7 : 2.2 - Math.max(0, -x - 4) ** 2 * 0.1;
  const keel = (x: number) => -0.9 + Math.max(0, x - 2) ** 2 * 0.03 + Math.max(0, -3 - x) ** 2 * 0.06;
  const deckAt = (x: number) => sheer(x) - 0.85;
  // (The stem raked: low down the bow draws back.)
  const rake = (x: number, y: number) => x - (Math.max(0, x - 4) / (BOW - 4)) * 0.11 * (sheer(x) - y);
  // A station's side, keel to rail (z ≥ 0): bilge, the waterline's red and
  // navy, the flare, the white strake under the rail.
  const side = (x: number): [number, number][] => {
    const bs = beamAt(x), bw = Math.max(0.05, Math.min(waterAt(x), bs)), ys = sheer(x), yk = keel(x);
    return [[Math.min(0.12, bw * 0.5), yk], [bw * 0.8, yk * 0.45], [bw * 0.98, 0.24], [bw, 0.28], [bw + (bs - bw) * 0.65, ys * 0.55], [bs * 0.996, ys - 0.46], [bs, ys - 0.42], [bs, ys]];
  };
  const SIDE_PAINT = [RED, RED, RED, NAVY, NAVY, NAVY, WHITE, WHITE];
  const stations = [STERN, -5.6, -4.6, -3.2, 1, 2.6, 3.8, 4.8, 5.6, 6.15, BOW];
  const ring = (x: number): V3[] => { const s = side(x); return [...[...s].reverse().map(([z, y]): V3 => [rake(x, y), y, -z]), ...s.map(([z, y]): V3 => [rake(x, y), y, z])]; };
  const hullSkin = grid(stations.map(ring), [...[...SIDE_PAINT].reverse(), ...SIDE_PAINT]);
  // (The transom, and the stem's narrow face.)
  const across = (x: number) => grid([side(x).map(([z, y]): V3 => [rake(x, y), y, -z]), side(x).map(([z, y]): V3 => [rake(x, y), y, z])], SIDE_PAINT);
  const transom = across(STERN), stem = across(BOW);
  // The deck, the bulwarks' inside and their capping rail.
  const inner = (x: number) => Math.max(0, beamAt(x) - 0.1);
  const deck = grid(stations.map((x): V3[] => [[rake(x, deckAt(x)), deckAt(x), -inner(x)], [rake(x, deckAt(x)), deckAt(x), inner(x)]]), DECK);
  const bulwarks = [-1, 1].flatMap((s) => [
    grid(stations.map((x): V3[] => [[rake(x, deckAt(x)), deckAt(x), s * inner(x)], [x, sheer(x), s * inner(x)]]), 0xd8d4c8),
    grid(stations.map((x): V3[] => [[x, sheer(x) + 0.01, s * inner(x)], [x, sheer(x) + 0.01, s * beamAt(x)]]), WHITE),
  ]);
  const aft = STERN + 0.1;
  const sternBulwark = [box(0.1, sheer(aft) - deckAt(aft), 2 * inner(aft), 0xd8d4c8, { x: aft, y: deckAt(aft) }), box(0.14, 0.04, 2 * beamAt(STERN), WHITE, { x: STERN + 0.05, y: sheer(STERN) })];
  const out: G[] = [hullSkin, transom, stem, deck, ...bulwarks, ...sternBulwark];
  // The deckhouse: white, three windows a side, two ahead; a life ring each side.
  out.push(box(3.9, 2.3, 3.5, WHITE, { x: 1.75, y: 1.0 }));
  for (const s of [-1, 1]) {
    for (const x of [0.5, 1.5, 2.5]) out.push(pane(0.55, 0.36, GLASS, { x, y: 2.63, z: s * 1.76 }));
    out.push(pane(0.6, 0.4, GLASS, { x: 3.71, y: 2.6, z: s * 0.75, ry: Math.PI / 2 }));
    out.push(P(new THREE.TorusGeometry(0.26, 0.07, 3, 6), ORANGE, { x: 3.2, y: 2.0, z: s * 1.78 }));
  }
  // The wheelhouse on it: its front raked forward, the windows all round, the visor roof.
  out.push(prism([[0.5, 3.3], [3.1, 3.3], [3.45, 4.95], [0.5, 4.95]], -1.4, 1.4, WHITE));
  out.push(prism([[0.45, 4.1], [3.27, 4.1], [3.4, 4.66], [0.45, 4.66]], -1.43, 1.43, GLASS));
  for (const z of [-0.72, 0, 0.72]) out.push(beam([3.28, 4.1, z], [3.41, 4.66, z], 0.04, WHITE, 4));
  for (const s of [-1, 1]) for (const x of [1.4, 2.4]) out.push(pane(0.08, 0.56, WHITE, { x, y: 4.38, z: s * 1.44 }));
  out.push(prism([[0.35, 4.95], [3.62, 4.95], [3.68, 5.08], [0.35, 5.08]], -1.55, 1.55, 0xd2d2ce));
  // The mast on its roof: radar, a yard, the masthead light; a forestay to the stemhead post.
  out.push(cyl(0.1, 0.07, 3.3, 6, WHITE, { x: 1.7, y: 5.08 }), box(0.3, 0.3, 0.3, 0x3a3a3e, { x: 1.7, y: 6.05 }), box(0.22, 0.07, 1.9, WIRE, { x: 1.7, y: 6.36 }),
    beam([1.7, 7.4, -0.85], [1.7, 7.4, 0.85], 0.05, WHITE, 4), cyl(0.09, 0.09, 0.18, 6, 0xf4e8a0, { x: 1.7, y: 8.38 }));
  out.push(cyl(0.08, 0.06, 2.4, 5, WHITE, { x: 5.6, y: deckAt(5.6) }), beam([1.7, 8.2, 0], [5.6, deckAt(5.6) + 2.35, 0], 0.025, WIRE, 3));
  // The exhaust stack aft of the wheelhouse, raked: white, its top black; the liferafts beside it.
  const lean = 0.14, stackH = 2.0, cap = 0.35;
  out.push(cyl(0.42, 0.38, stackH, 7, WHITE, { x: 0.05, y: 3.3, rz: lean, sz: 0.7 }),
    cyl(0.38, 0.38, cap, 7, WIRE, { x: 0.05 - Math.sin(lean) * stackH, y: 3.3 + Math.cos(lean) * stackH, rz: lean, sz: 0.7 }));
  for (const s of [-1, 1]) out.push(P(new THREE.CylinderGeometry(0.26, 0.26, 0.9, 7).rotateZ(Math.PI / 2), WHITE, { x: 0.2, y: 3.56, z: s * 1.2 }));
  // The trawl winch against the deckhouse: two drums of wire, orange flanges.
  const wy = deckAt(-0.9);
  out.push(box(1.0, 0.45, 2.6, 0x4a4e52, { x: -0.9, y: wy }));
  for (const s of [-1, 1]) out.push(drum(0.36, 0.72, 6, 0x3a3a3e, -0.9, wy + 0.85, s * 0.75), drum(0.55, 0.06, 8, ORANGE, -0.9, wy + 0.85, s * 0.38), drum(0.55, 0.06, 8, ORANGE, -0.9, wy + 0.85, s * 1.12));
  // The fish hold's hatch.
  out.push(box(1.4, 0.28, 1.4, 0xb8bcb8, { x: -2.4, y: deckAt(-2.4) }), box(1.2, 0.1, 1.2, 0x3e6a8a, { x: -2.4, y: deckAt(-2.4) + 0.28 }));
  // The net drum on its stands, wound with net; more net heaped behind it, its floats.
  const dx = -4.2, dy = deckAt(dx) + 1.0;
  out.push(drum(0.75, 2.5, 10, NET, dx, dy), drum(0.95, 0.08, 10, ORANGE, dx, dy, -1.29), drum(0.95, 0.08, 10, ORANGE, dx, dy, 1.29));
  for (const s of [-1, 1]) out.push(box(0.5, 1.0, 0.12, 0x4a4e52, { x: dx, y: deckAt(dx), z: s * 1.4 }));
  out.push(fleece([-5.35, deckAt(-5.35) + 0.2, 0], [0.55, 0.28, 1.0], NET, 0.25, 0));
  for (const [x, z] of [[-5.1, -0.5], [-5.5, 0.35], [-5.0, 0.7]] as const) out.push(P(new THREE.IcosahedronGeometry(0.16, 0), ORANGE, { x, y: deckAt(x) + 0.42, z }));
  // The A-frame gantry over the stern, its back stays; the blocks; the otter boards hung at the quarters.
  const top = 6.0, gx = -6.45, gy = deckAt(-5.7);
  for (const s of [-1, 1]) {
    out.push(beam([-5.7, gy, s * 1.85], [gx, top, s * 1.6], 0.13, ORANGE, 5), beam([-4.6, deckAt(-4.6), s * 2.0], [gx + 0.15, top - 0.6, s * 1.62], 0.08, ORANGE, 5));
    out.push(box(0.3, 0.4, 0.22, 0x3a3a3e, { x: gx, y: top - 0.55, z: s * 1.4 }));
    out.push(beam([-0.9, wy + 1.15, s * 0.75], [gx, top - 0.3, s * 1.4], 0.03, WIRE, 3), beam([gx, top - 0.5, s * 1.45], [-6.35, 3.75, s * 2.2], 0.03, WIRE, 3));
    out.push(box(0.9, 1.3, 0.12, 0x5a3a30, { x: -6.3, y: 2.45, z: s * 2.22, rx: s * -0.12 }), box(0.94, 0.08, 0.16, ORANGE, { x: -6.3, y: 3.72, z: s * 2.22 + s * 0.16, rx: s * -0.12 }));
  }
  out.push(beam([gx, top, -1.75], [gx, top, 1.75], 0.15, ORANGE, 5), beam([gx, top, 0], [1.7, 7.6, 0], 0.025, WIRE, 3));
  return out;
}

// ---- oil, by stage ----
function derrick(): G[] {
  const h = 12, out: G[] = [box(4, 0.4, 4, TIMBER)];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) out.push(beam([a * 1.7, 0.4, b * 1.7], [a * 0.35, h, b * 0.35], 0.12, TIMBER, 4));
  for (let y = 2.2; y < h; y += 2.2) { const r = 1.7 - (1.35 * y) / h; out.push(...[[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].map(([a, b, c, d]) => beam([a! * r, y, b! * r], [c! * r, y, d! * r], 0.07, TIMBER, 4))); }
  out.push(box(1, 0.8, 1, IRON, { y: h }), box(3.4, 2.4, 2.4, 0x6a5a48, { x: 4.2 }), cyl(0.3, 0.25, 4, 8, IRON, { x: 5, y: 2.4 }), P(new THREE.CylinderGeometry(2.6, 2.6, 0.05, 8), 0x141312, { x: -4, y: 0.03, sz: 0.6 }));
  return out;
}
// A pumpjack: the base, the samson post, the walking beam with its horse's
// head over the well, the crank and counterweights; paint (leaf).
function pumpjack(): G[] {
  return [box(7, 0.5, 2, 0x6a6a6a), ...[-0.7, 0.7].map((z) => beam([-1.2, 0.5, z], [0, 4.2, z * 0.2], 0.14, COAT, 5)), ...[-0.7, 0.7].map((z) => beam([1.2, 0.5, z], [0, 4.2, z * 0.2], 0.14, COAT, 5)),
    box(6.8, 0.5, 0.5, COAT, { x: 0.3, y: 4.2 }), P(new THREE.CylinderGeometry(1.3, 1.3, 0.6, 5, 1, false, -0.6, 1.6).rotateX(Math.PI / 2), COAT, { x: 3.7, y: 3.6 }),
    beam([3.9, 2.4, 0], [3.9, 0.5, 0], 0.04, 0x3a3a3a, 4), cyl(0.3, 0.3, 0.8, 8, IRON, { x: 3.9 }),
    ...[-0.75, 0.75].map((z) => box(1.8, 1.2, 0.3, 0x3a3a3a, { x: -2.6, y: 1.6, z })), box(1.6, 1.6, 1.0, 0x5a5e62, { x: -2.6, y: 0.5 })];
}
function oilTank(): G[] { return [cyl(3.2, 3.2, 4.5, 10, 0xdcdcd8), cone(3.25, 0.9, 10, 0xc8c8c4, { y: 4.5 }), cyl(3.24, 3.24, 0.12, 10, 0xb8b8b4, { y: 2.2 }), beam([3.2, 0, 0], [3.2, 4.8, 0.6], 0.05, STEEL, 3)]; }

// ---- plantations: what grows in their rows ----
// (A leafy mass: a lumpy crown.)
const crown = (c: V3, r: V3, paint: Paint, lump = 0.22) => fleece(c, r, paint, lump, 2);
// (Points written as plain arrays.)
const v = (a: readonly number[]): V3 => [a[0]!, a[1]!, a[2]!];
// ---- the resources in the wild ----
// Rock breaking out of the ground, a vein of its ore (leaf) through it;
// faceted, as the land's rocks are. (`whole`: the rock is all ore, coal
// and iron: the leaf colour throughout, a little lighter on top.)
function outcrop(whole = false): G[] {
  const rock = (c: V3, r: V3) => rockLp(c, r, (p) => (whole ? coat(p.y > c[1] + r[1] * 0.4 ? 1.15 : 0.9) : Math.abs(Math.sin(p.x * 3.1 + p.y * 4.7 + p.z * 2.3)) < 0.35 ? COAT : p.y > c[1] + r[1] * 0.5 ? 0x8a8478 : 0x7a7468), 0.2);
  return [rock([0, 0.7, 0], [1.5, 1.1, 1.2]), rock([1.6, 0.4, 0.8], [0.8, 0.6, 0.7]), rock([-1.2, 0.3, -0.9], [0.7, 0.45, 0.6])];
}
// A lumpy rock of few facets, each lit flat and painted one colour (not
// smooth as the animals are): a vein crosses it facet by facet.
function rockLp(c: V3, r: V3, paint: Paint | ((p: THREE.Vector3) => Paint), lump: number): G {
  const g = fleece(c, r, 0xffffff, lump, 0);
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  const pos = g.getAttribute('position'), col = g.getAttribute('color') as THREE.BufferAttribute, mask = g.getAttribute('leafMask') as THREE.BufferAttribute;
  const m = new THREE.Vector3(), k = new THREE.Color();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    m.set(0, 0, 0);
    for (let j = 0; j < 3; j++) m.x += pos.getX(i + j) / 3, m.y += pos.getY(i + j) / 3, m.z += pos.getZ(i + j) / 3;
    const pt = typeof paint === 'function' ? paint(m) : paint;
    for (let j = 0; j < 3; j++) {
      if (typeof pt === 'number') { k.setHex(pt); col.setXYZ(i + j, k.r, k.g, k.b); mask.setX(i + j, 0); }
      else { col.setXYZ(i + j, pt.coat, pt.coat, pt.coat); mask.setX(i + j, 1); }
    }
  }
  return g;
}
// Weathered boulders (stone, not yet cut).
function boulders(): G[] { return [[0, 0, 1.3, 1.0], [1.8, 0.6, 0.9, 0.7], [-1.0, 1.4, 0.7, 0.55], [0.6, -1.5, 0.6, 0.5]].map(([x, z, r, h]) => rockLp([x!, h! * 0.6, z!], [r!, h!, r! * 0.85], (p) => (p.y > h! * 0.9 ? 0xb8b2a4 : 0xa49e90), 0.15)); }
// A fish, its head toward +x, at (x, up, z): four sides, four sections, its
// ends points (no caps), its back `back` and its belly `belly`; a tail fin,
// two triangles each side: 28 triangles. (`deep`: its body's depth to its
// length, a tuna's deeper; `fork`: how far the tail's lobes reach.)
const fishAt = (x: number, up: number, z: number, back: number, belly: number, deep = 1, fork = 0.07): G[] => {
  const paint = (p: THREE.Vector3) => (p.y > up + 0.01 * deep ? back : belly);
  const body = loft([S(x - 0.25, up - 0.03, 0.005, 0.005), S(x - 0.12, up, 0.04 * deep, 0.03), S(x + 0.08, up + 0.03 * deep, 0.07 * deep, 0.035), S(x + 0.26, up, 0.005, 0.005)].map((s) => ({ ...s, z })), 4, paint, undefined, false);
  const t = [x - 0.25, up - 0.03, z, x - 0.25 - fork, up - 0.03 + fork * 1.2, z, x - 0.32, up - 0.03, z, x - 0.25, up - 0.03, z, x - 0.32, up - 0.03, z, x - 0.25 - fork, up - 0.03 - fork * 1.2, z];
  // (Both windings: seen from either side.)
  const back2 = [0, 2, 1, 3, 5, 4].flatMap((i) => [t[i * 3]!, t[i * 3 + 1]!, t[i * 3 + 2]!]);
  return [body, P(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...t, ...back2], 3)), back)];
};
// A few fish swimming together just under the surface, all one way (they
// roam: rural/models.ts), larger than life so they read from the board:
// salmon, silver with a blue-grey back, in the cool seas; tuna, fewer and
// bigger, deep-bodied, dark blue over silver, their tails forked wide, in
// the warm; trout, small, olive over gold, in lakes.
export const FISH_PER_SHOAL = { salmonShoal: 5, tunaShoal: 3, troutShoal: 5 } as const;
// (The swimmers: the shoals and the whale.)
export const SWIMMERS = ['salmonShoal', 'tunaShoal', 'troutShoal', 'whale'] as const;
const SHOAL = [[0, -0.08, 0], [-0.6, -0.12, 0.32], [-0.55, -0.1, -0.36], [-1.15, -0.14, 0.05], [-1.1, -0.09, -0.62]] as const;
const shoal = (n: number, scale: number, colors: readonly (readonly [number, number])[], deep = 1, fork = 0.07): G[] => {
  const big = new THREE.Matrix4().makeScale(scale, scale, scale);
  return SHOAL.slice(0, n).flatMap(([x, y, z], i) => fishAt(x, y, z, colors[i % colors.length]![0], colors[i % colors.length]![1], deep, fork).map((g) => g.applyMatrix4(big)));
};
function salmonShoal(): G[] { return shoal(5, 3, [[0x5a7488, 0xc8beba], [0x667e90, 0xd2c4c0]]); }
function tunaShoal(): G[] { return shoal(3, 4.6, [[0x1e2c48, 0xb4bcc4], [0x24345a, 0xbcc4cc]], 1.35, 0.12); }
function troutShoal(): G[] { return shoal(5, 2.4, [[0x5e6234, 0xc8b070], [0x666a3a, 0xbca868]]); }
// A whale (a humpback), its head toward +x, its back at the surface (it
// dives and comes up for air as it swims: rural/models.ts SWIM): dark over
// a pale belly, long pale flippers, its flukes spread flat.
function whale(): G[] {
  const up = -0.3, paint = (p: THREE.Vector3) => (p.y > up - 0.02 ? 0x2e3842 : 0x8a949c);
  const body = loft(smooth([S(-1.35, up + 0.02, 0.035, 0.05), S(-0.95, up, 0.12, 0.13), S(-0.2, up, 0.22, 0.28), S(0.45, up - 0.01, 0.22, 0.26), S(0.95, up - 0.04, 0.1, 0.13), S(1.1, up - 0.05, 0.02, 0.03)], 2), 6, paint, undefined, false);
  const flat = (pts: readonly number[], c: number) => {
    const back = [];
    for (let i = 0; i < pts.length; i += 9) back.push(...pts.slice(i, i + 3), ...pts.slice(i + 6, i + 9), ...pts.slice(i + 3, i + 6));
    return P(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...pts, ...back], 3)), c);
  };
  // (The flukes: two lobes either side of the tail stock; the flippers, long and narrow, a little down.)
  const y = up + 0.02;
  const flukes = flat([-1.32, y, 0, -1.62, y, 0.38, -1.5, y, 0.05, -1.32, y, 0, -1.5, y, -0.05, -1.62, y, -0.38], 0x2e3842);
  const flippers = flat([0.45, up - 0.1, 0.2, 0.05, up - 0.2, 0.62, 0.3, up - 0.1, 0.22, 0.45, up - 0.1, -0.2, 0.3, up - 0.1, -0.22, 0.05, up - 0.2, -0.62], 0xb8c0c4);
  const big = new THREE.Matrix4().makeScale(3, 3, 3);
  return [body, flukes, flippers].map((g) => g.applyMatrix4(big));
}
// Crabs on a rock just out of the water, walking round its top, each
// facing the way it goes (round from +x toward +z, as they turn: claws
// ahead, its shell broad across). Only the crabs move (rural/models.ts
// SWIM: they turn round the rock's middle).
function crabRock(): G[] {
  const out: G[] = [rockLp([0, -0.05, 0], [0.9, 0.32, 0.7], (p) => (p.y > 0.12 ? 0x7a7466 : 0x5a564a), 0.2)];
  for (const [a, r] of [[0.4, 0.42], [2.5, 0.36], [4.4, 0.46]] as const) {
    const c = Math.cos(a), sn = Math.sin(a), at = (u: number, w: number): V3 => [(r + u) * c - w * sn, 0.27, (r + u) * sn + w * c];
    out.push(ellipsoid(at(0, 0), [0.13, 0.05, 0.1], CRAB, 6, [0, -a, 0]), ...[-1, 1].map((k) => ellipsoid(at(k * 0.08, 0.15), [0.04, 0.035, 0.06], CRAB, 5, [0, -a, 0])));
  }
  // (Twice life size again: crabs are small, and must read beside the shoals.)
  const big = new THREE.Matrix4().makeScale(2, 2, 2);
  return out.map((g) => g.applyMatrix4(big));
}
// (A crab's shell: rural/models.ts finds the crabs by it.)
export const CRAB = 0xc0442c;
// Coral on a reef, just under the surface: branching red, pink and orange
// coral and pale brain coral on the reef's dark rock.
function coralBed(): G[] {
  const out: G[] = [fleece([0, -0.55, 0], [1.6, 0.25, 1.3], 0x4a4e44, 0.2, 2)];
  const cols = [0xe8443a, 0xf08ab0, 0xf0a030];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39, r = 0.2 + (i % 4) * 0.33, x = Math.cos(a) * r, z = Math.sin(a) * r, c = cols[i % 3]!;
    out.push(tube([[x, -0.4, z], [x + 0.12, -0.18, z + 0.06], [x + 0.2, -0.02, z - 0.05]], [0.08, 0.055, 0.03], c, 4, 1), tube([[x + 0.12, -0.18, z + 0.06], [x - 0.06, -0.04, z + 0.18]], [0.045, 0.025], c, 4, 1));
  }
  for (const [x, z] of [[0.7, 0.6], [-0.8, -0.3], [0.1, -0.9]] as const) out.push(ellipsoid([x, -0.14, z], [0.26, 0.12, 0.24], 0xd8b88a, 6));
  // (Larger than life, as the oyster beds: it must read through the water.)
  const big = new THREE.Matrix4().makeScale(1.6, 1.6, 1.6);
  return out.map((g) => g.applyMatrix4(big));
}
// Oil under the sea, known: a dark sheen spreading on the water.
function oilSlick(): G[] {
  return [P(new THREE.CylinderGeometry(1.6, 1.6, 0.02, 10), 0x16161c, { y: 0.03, sz: 0.6 }), P(new THREE.CylinderGeometry(0.9, 0.9, 0.02, 9), 0x34344a, { x: 0.9, y: 0.04, z: 0.3, sz: 0.7 })];
}
// An offshore oil platform: yellow legs down into the sea, a grey deck, a
// derrick on it, a crane, the gas flare out on its boom.
function oilRig(): G[] {
  const out: G[] = [];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) out.push(cyl(0.35, 0.3, 6.5, 6, 0xd8a02a, { x: a * 2.6, y: -3, z: b * 2.2 }));
  out.push(beam([-2.6, 0.6, -2.2], [2.6, 0.6, 2.2], 0.12, 0xd8a02a, 4), beam([2.6, 0.6, -2.2], [-2.6, 0.6, 2.2], 0.12, 0xd8a02a, 4));
  out.push(box(7, 0.6, 6, 0x6e6e6a, { y: 3.4 }), box(3, 1.6, 2.4, 0xd8d4c8, { x: -1.8, y: 4, z: -1.4 }), box(1.6, 0.1, 1.6, 0x3a5a3a, { x: -1.8, y: 5.62, z: -1.4 }));
  const h = 7, b0 = 4;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) out.push(beam([1.2 + a * 1.1, b0, 1 + b * 1.1], [1.2 + a * 0.25, b0 + h, 1 + b * 0.25], 0.08, 0xb83a2a, 4));
  for (let y = 1.8; y < h; y += 1.8) { const r = 1.1 - (0.85 * y) / h; out.push(...[[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].map(([a, b, c, d]) => beam([1.2 + a! * r, b0 + y, 1 + b! * r], [1.2 + c! * r, b0 + y, 1 + d! * r], 0.05, 0xe8e4dc, 4))); }
  out.push(beam([3.2, 4, -2.6], [7.2, 6.2, -3.2], 0.14, 0x9a9a96, 4), cone(0.35, 1.0, 6, 0xf08a2a, { x: 7.2, y: 6.2, z: -3.2 }), cone(0.2, 0.6, 5, 0xffd060, { x: 7.2, y: 6.6, z: -3.2 }));
  out.push(beam([-3, 3.7, 2.4], [-1.4, 7, 2.6], 0.1, 0xd8a02a, 4));
  return out;
}
// An oyster bed: shells on the reef rocks, at the surface.
function oysters(): G[] {
  const out: G[] = [fleece([0, -0.1, 0], [1.6, 0.35, 1.3], 0x6a6a5a, 0.25, 2)];
  for (let i = 0; i < 10; i++) { const a = i * 2.39, r = 0.3 + (i % 4) * 0.3; out.push(ellipsoid([Math.cos(a) * r, 0.18, Math.sin(a) * r], [0.16, 0.05, 0.12], 0xd8d0c4, 7, [0, a, 0.2])); }
  return out;
}
// A pine with resin weeping from its wounds, amber at its foot.
function resinPine(): G[] {
  return [cyl(0.35, 0.3, 1.6, 9, 0x6a4a30), P(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 9), 0xc49a68, { y: 1.6 }),
    ...[[0.36, 0.9, 0.1], [-0.2, 0.7, 0.3], [0.1, 1.2, -0.34]].map((c) => ellipsoid(v(c), [0.06, 0.14, 0.05], 0xe0902a, 6)), ...[[0.8, 0.1, 0.3], [-0.6, 0.1, 0.6], [0.2, 0.1, -0.8]].map((c) => P(new THREE.OctahedronGeometry(0.16, 0).translate(c[0]!, c[1]!, c[2]!), 0xe8922a))];
}
// A worked resource's own touches: a wine press and casks; cocoon trays; tusks; bales of cotton; baskets of leaf; a salt heap.
function winePress(): G[] { return [cyl(0.9, 0.95, 0.7, 12, DARK_WOOD), beam([-0.8, 0.7, 0], [-0.8, 2.4, 0], 0.08, TIMBER), beam([0.8, 0.7, 0], [0.8, 2.4, 0], 0.08, TIMBER), box(2.0, 0.3, 0.3, TIMBER, { y: 2.3 }), cyl(0.08, 0.08, 1.4, 6, IRON, { y: 0.9 }), ...[[1.8, 0.6], [2.4, -0.4], [1.6, -1.0]].map(([x, z]) => P(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 12).rotateZ(Math.PI / 2), 0x7a5a3a, { x: x!, y: 0.42, z: z! }))]; }
function cocoonTrays(): G[] { return [...[0.5, 1.0, 1.5].map((y) => box(2.0, 0.06, 1.0, 0xb08a52, { y })), ...[[-1, -0.5], [1, -0.5], [-1, 0.5], [1, 0.5]].map(([x, z]) => box(0.06, 1.6, 0.06, TIMBER, { x: x! * 0.95, z: z! * 0.45 })), ...Array.from({ length: 18 }, (_, i) => ellipsoid([-0.8 + (i % 6) * 0.32, 0.56 + Math.floor(i / 6) * 0.5, (i % 2 ? 0.2 : -0.2)], [0.06, 0.04, 0.04], 0xf4f0e6, 5))]; }
function tuskPile(): G[] { return Array.from({ length: 6 }, (_, i) => horn([[0, 0.12 + (i % 3) * 0.16, -0.6 + i * 0.24], [0.8, 0.2 + (i % 3) * 0.16, -0.6 + i * 0.24], [1.4, 0.45 + (i % 3) * 0.16, -0.5 + i * 0.24]], 0.1, 0xf0e8d4, 7)); }
function cottonBales(): G[] { return [[0, 0], [1.3, 0.2], [0.6, 1.1], [0.6, 0.5]].map(([x, z], i) => box(1.1, 0.8, 0.8, 0xe8e2d4, { x: x!, y: i === 3 ? 0.8 : 0, z: z! })); }
function teaBaskets(): G[] { return [[0, 0], [0.7, 0.3], [0.2, 0.8]].flatMap(([x, z]) => [cyl(0.25, 0.32, 0.45, 10, 0xb08a52, { x: x!, z: z! }), crown([x!, 0.48, z!], [0.27, 0.08, 0.27], 0x4a7a32, 0.2)]); }
// (Coffee: sacks of beans stacked, and a tray of them drying.)
function coffeeSacks(): G[] { return [...[[0, 0.22, 0], [0.75, 0.22, 0.1], [0.38, 0.6, 0.05]].map(([x, y, z]) => ellipsoid([x!, y!, z!], [0.42, 0.24, 0.3], 0xb89a6a)), box(1.5, 0.06, 1.0, 0x8a6a42, { x: -1.5, y: 0.3 }), box(1.4, 0.05, 0.9, 0x5a3a26, { x: -1.5, y: 0.35 }), ...[[-2.2, -0.45], [-0.8, -0.45], [-2.2, 0.45], [-0.8, 0.45]].map(([x, z]) => box(0.06, 0.3, 0.06, TIMBER, { x: x!, z: z! }))]; }
function saltHeaps(): G[] { return [cone(1.0, 0.9, 12, 0xf2eee6), cone(0.8, 0.7, 12, 0xeae6de, { x: 1.6, z: 0.6 }), ...[0, 1].flatMap((i) => [box(2.4, 0.05, 1.6, 0xd8e0e0, { x: -2.2, z: (i - 0.5) * 1.8 }), box(2.6, 0.18, 0.12, 0x9a8a6a, { x: -2.2, z: (i - 0.5) * 1.8 + 0.85 })])]; }

// ---- the registry ----
export const KIT = {
  // animals
  horse: () => creature('horse'), wildHorse: () => creature('wildHorse'), cow: () => creature('cow'), pied: () => creature('pied'), ox: () => creature('ox'), sheep: () => creature('sheep'), mouflon: () => creature('mouflon'),
  deer: () => creature('deer'), stag: () => creature('stag'), elephant: () => creature('elephant'), fox: () => creature('fox'),
  // people (two variants each: skins, builds)
  farmer: () => workerModel('farmer', 0), farmerB: () => workerModel('farmer', 1), reaper: () => workerModel('reaper', 2), herder: () => workerModel('herder', 3), herderB: () => workerModel('herder', 4),
  hunter: () => workerModel('hunter', 0), gunHunter: () => workerModel('gunHunter', 2), picker: () => workerModel('picker', 1), pickerB: () => workerModel('picker', 3), miner: () => workerModel('miner', 0), woodcutter: () => workerModel('woodcutter', 3),
  // the farm
  plough: () => plough(), ploughTeam, haycart, windpump, stoneSilo: () => silo(false), steelSilo: () => silo(true), tractor, combine,
  trough, shelter, stooks, rick, bales,
  // neglect
  shack, brokenCart,
  // the forest
  tent, hideRack, lodge, sawmill, campfire,
  // mine and quarry
  adit, headframe, steamHeadframe, smelter, oreHeap, oreCart, treadCrane, steamCrane,
  // water and oil
  canoe, sailboat, trawler, derrick, pumpjack, oilTank,
  // the wild
  outcrop: () => outcrop(), oreRock: () => outcrop(true), boulders, oysters, resinPine,
  // the sea
  salmonShoal, tunaShoal, troutShoal, whale, crabRock, coralBed, oilSlick, oilRig,
  // worked touches
  winePress, cocoonTrays, tuskPile, cottonBales, teaBaskets, coffeeSacks, saltHeaps,
} satisfies Record<string, () => G[]>;
export type KitModel = keyof typeof KIT;
export const KIT_MODELS = Object.keys(KIT) as KitModel[];
// Animals and people are figures (drawn larger than life: FIGURE_BOOST).
export const FIGURES: ReadonlySet<KitModel> = new Set<KitModel>(['horse', 'wildHorse', 'cow', 'pied', 'ox', 'sheep', 'mouflon', 'deer', 'stag', 'elephant', 'fox', 'farmer', 'farmerB', 'reaper', 'herder', 'herderB', 'hunter', 'gunHunter', 'picker', 'pickerB', 'miner', 'woodcutter', 'ploughTeam', 'haycart']);
// (The people among them.)
const PEOPLE: ReadonlySet<KitModel> = new Set<KitModel>(['farmer', 'farmerB', 'reaper', 'herder', 'herderB', 'hunter', 'gunHunter', 'picker', 'pickerB', 'miner', 'woodcutter']);
export const SPECIES_OF: Partial<Record<KitModel, Species>> = { horse: 'horse', wildHorse: 'wildHorse', cow: 'cow', pied: 'pied', ox: 'ox', sheep: 'sheep', mouflon: 'mouflon', deer: 'deer', stag: 'stag', elephant: 'elephant', fox: 'fox' };
// How much larger than life a kit model is drawn (so it reads from the
// board beside the crops, themselves drawn about four times true): people
// and animals most, then machines and small things, plants, and the large
// works (windpumps, silos, headframes, lodges) least.
// (People less: at FIGURE_BOOST they stood as tall as the homestead's walls. Animals at the people's measure, tried 2026-12-02, were specks from the board and no taller than the grass.)
export const FIGURE_BOOST = 6.5, PERSON_BOOST = 3.2, SMALL_BOOST = 4, PLANT_BOOST = 3, KIT_BOOST = 3.2, WILD_BOOST = 5;
const SMALL: ReadonlySet<KitModel> = new Set<KitModel>(['plough', 'tractor', 'combine', 'trough', 'brokenCart', 'stooks', 'rick', 'bales', 'hideRack', 'oreHeap', 'oreCart', 'winePress', 'cocoonTrays', 'tuskPile', 'cottonBales', 'teaBaskets', 'coffeeSacks', 'saltHeaps', 'canoe']);
const PLANTS: ReadonlySet<KitModel> = new Set<KitModel>(['resinPine']);
// (The wild's rock, shells and fish: drawn as large as the resources' props were.)
const WILD: ReadonlySet<KitModel> = new Set<KitModel>(['outcrop', 'oreRock', 'boulders', 'oysters', 'salmonShoal', 'tunaShoal', 'troutShoal', 'whale', 'crabRock', 'coralBed', 'oilSlick', 'resinPine', 'campfire']);
export const kitBoost = (k: KitModel): number => (PEOPLE.has(k) ? PERSON_BOOST : FIGURES.has(k) ? FIGURE_BOOST : WILD.has(k) ? WILD_BOOST : SMALL.has(k) ? SMALL_BOOST : PLANTS.has(k) ? PLANT_BOOST : KIT_BOOST);
export const FENCE_BOOST = SMALL_BOOST;
// The works built on a level floor: on a slope each stands level with the
// highest ground under it on a foundation (cityProps.ts), and is sited
// where its ground is flattest (rural/layout.ts). What else stands still
// (carts, heaps, tents, rock) sits down into the slope.
export const WORKS: ReadonlySet<KitModel> = new Set<KitModel>(['windpump', 'stoneSilo', 'steelSilo', 'shelter', 'shack', 'lodge', 'sawmill', 'headframe', 'steamHeadframe', 'smelter', 'treadCrane', 'steamCrane', 'derrick', 'pumpjack', 'oilTank']);
export const isWorks = (m: string): boolean => WORKS.has(m as KitModel);
// A kit model in tile steps.
export function kitModel(k: KitModel): G[] {
  const m = new THREE.Matrix4().makeScale(CREATURE_SCALE, CREATURE_SCALE, CREATURE_SCALE);
  return KIT[k]().map((g) => g.applyMatrix4(m));
}
