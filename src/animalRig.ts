// The animals' bones and how they move. A modelled animal, imported with its skeleton,
// is brought down to eighteen bones: its body; its neck, in two; its head; its tail, in two; each leg's upper
// part, cannon and foot. What it does is written here as poses of those bones: a walk (its feet set down
// and carried by where they should be on the ground, each leg bent to reach there: the foot that stands does
// not slide), grazing (its neck lowered until its muzzle meets the grass), looking about (its head up, turned
// one way and the other). Each pose is a row of a small picture, the bones' matrices side by side; the
// countryside's material reads its row for each vertex (propMaterial.ts: ROAM), so a herd is still drawn as one.
//
// Lengths in metres, in the animal's own frame (creatures.ts): x toward its head, y up, z to its side.

import * as THREE from 'three';

export const BONES = 18;
export const BODY = 0, NECK1 = 1, NECK2 = 2, HEAD = 3, TAIL1 = 4, TAIL2 = 5, LEGS = 6;
// (The legs in order: fore and fore, hind and hind; each pair's two sides.)
// The rows of an animal: its walk (a cycle: the last row is the first again), grazing, looking about.
export const WALK_ROWS = 17, PAUSE_ROWS = 64, BLOCK_ROWS = WALK_ROWS + 2 * PAUSE_ROWS;
// (How many animals the picture has room for.)
export const BLOCKS = 12, RIG_WIDTH = BONES * 3, RIG_HEIGHT = BLOCKS * BLOCK_ROWS;

export interface Rig {
  // Each bone's pivot (BONES of them, x y z).
  readonly pivots: readonly number[];
  // Its muzzle's tip.
  readonly muzzle: readonly [number, number, number];
}
// A stride's length, of the legs' height; the share of a stride a foot stands; how high a foot is carried.
const STRIDE = 1.15, DUTY = 0.62, LIFT_FORE = 0.11, LIFT_HIND = 0.075;
// (When each leg sets down, of a stride: hind, then the fore of its side, then the other side's: a walk.)
const LEG_PHASE = [0.25, 0.75, 0, 0.5] as const;

const SHOULDER_SLIDE = 0.07;
interface Turn { pitch?: number; yaw?: number }
interface Pose {
  body: { dx?: number; dy?: number; pitch?: number };
  neck1?: Turn; neck2?: Turn; head?: Turn; tail1?: Turn; tail2?: Turn;
  // (How far its neck is drawn out, metres: a neck at rest is an S, and straightens to reach the grass.)
  stretch?: number;
  // (Each leg's fetlock: how far forward of and above where it stands at rest; and its foot's pitch.)
  legs?: readonly { dx: number; dy: number; foot: number }[];
}
const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
const about = (p: THREE.Vector3, q: THREE.Quaternion): THREE.Matrix4 =>
  new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
const turned = (t: Turn | undefined): THREE.Quaternion =>
  new THREE.Quaternion().setFromAxisAngle(Y, t?.yaw ?? 0).multiply(new THREE.Quaternion().setFromAxisAngle(Z, t?.pitch ?? 0));
const pitched = (a: number): THREE.Quaternion => new THREE.Quaternion().setFromAxisAngle(Z, a);

// The bones' matrices for a pose: each takes a point of the animal at rest to where the pose has it.
function solve(rig: Rig, pose: Pose): THREE.Matrix4[] {
  const P = (b: number) => new THREE.Vector3(rig.pivots[b * 3]!, rig.pivots[b * 3 + 1]!, rig.pivots[b * 3 + 2]!);
  const S: THREE.Matrix4[] = [];
  const bp = pose.body.pitch ?? 0;
  S[BODY] = new THREE.Matrix4().makeTranslation(pose.body.dx ?? 0, pose.body.dy ?? 0, 0).multiply(about(P(BODY), pitched(bp)));
  S[NECK1] = S[BODY]!.clone().multiply(about(P(NECK1), turned(pose.neck1)));
  const along = P(HEAD).sub(P(NECK1)).normalize().multiplyScalar((pose.stretch ?? 0) / 2), out = new THREE.Matrix4().makeTranslation(along.x, along.y, along.z);
  S[NECK2] = S[NECK1]!.clone().multiply(out).multiply(about(P(NECK2), turned(pose.neck2)));
  S[HEAD] = S[NECK2]!.clone().multiply(out).multiply(about(P(HEAD), turned(pose.head)));
  S[TAIL1] = S[BODY]!.clone().multiply(about(P(TAIL1), turned(pose.tail1)));
  S[TAIL2] = S[TAIL1]!.clone().multiply(about(P(TAIL2), turned(pose.tail2)));
  const back = S[BODY]!.clone().invert();
  for (let l = 0; l < 4; l++) {
    const b = LEGS + l * 3, top = P(b), knee = P(b + 1), fet = P(b + 2), leg = pose.legs?.[l] ?? { dx: 0, dy: 0, foot: 0 };
    // Where its fetlock should be, seen from the body at rest; the leg bent in its own upright plane to reach it:
    // a fore leg's knee forward, a hind leg's hock back.
    const want = new THREE.Vector3(fet.x + leg.dx, fet.y + leg.dy, fet.z).applyMatrix4(back);
    const l1 = Math.hypot(knee.x - top.x, knee.y - top.y), l2 = Math.hypot(fet.x - knee.x, fet.y - knee.y);
    // A fore leg that stands does not give at the knee: where the ground is nearer than the leg is long, its
    // shoulder rides up along the leg instead, a little (as a shoulder blade does, under the skin; SHOULDER_SLIDE
    // of the leg's length at most). Lifted, it bends.
    const slide = new THREE.Vector3();
    if (l < 2) {
      const dx = want.x - top.x, dy = want.y - top.y, dd = Math.hypot(dx, dy), short = Math.min(SHOULDER_SLIDE * (l1 + l2), Math.max(0, (l1 + l2) * 0.999 - dd)) * (1 - smooth(0, 0.04 * (l1 + l2), leg.dy));
      slide.set((-dx / dd) * short, (-dy / dd) * short, 0);
      top.add(slide); knee.add(slide); fet.add(slide);
    }
    const d = Math.min(Math.max(Math.hypot(want.x - top.x, want.y - top.y), Math.abs(l1 - l2) * 1.01), (l1 + l2) * 0.9995);
    const phi = Math.atan2(want.y - top.y, want.x - top.x), a1 = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const ka = phi + (l < 2 ? a1 : -a1), kx = top.x + l1 * Math.cos(ka), ky = top.y + l1 * Math.sin(ka);
    const t1 = ka - Math.atan2(knee.y - top.y, knee.x - top.x);
    const t2 = Math.atan2(top.y + d * Math.sin(phi) - ky, top.x + d * Math.cos(phi) - kx) - Math.atan2(fet.y - knee.y, fet.x - knee.x) - t1;
    const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
    S[b] = S[BODY]!.clone().multiply(new THREE.Matrix4().makeTranslation(slide.x, slide.y, 0)).multiply(about(top.clone().sub(slide), pitched(wrap(t1))));
    S[b + 1] = S[b]!.clone().multiply(about(knee.clone().sub(slide), pitched(wrap(t2))));
    S[b + 2] = S[b + 1]!.clone().multiply(about(fet.clone().sub(slide), pitched(wrap(leg.foot - bp - t1 - t2))));
  }
  return S;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// (The legs' height: their tops' mean.)
const legsOf = (rig: Rig) => [0, 1, 2, 3].reduce((a, l) => a + rig.pivots[(LEGS + l * 3) * 3 + 1]! / 4, 0);
export const strideOf = (rig: Rig): number => STRIDE * legsOf(rig);

// The walk at `t` of a stride (0 to 1).
function walk(rig: Rig, t: number): Pose {
  const tall = legsOf(rig), stance = DUTY * STRIDE * tall;
  const legs = [0, 1, 2, 3].map((l) => {
    const u = (t + LEG_PHASE[l]!) % 1;
    if (u < DUTY) return { dx: stance * (0.5 - u / DUTY), dy: 0, foot: 0 };
    const v = (u - DUTY) / (1 - DUTY);
    return { dx: stance * (smooth(0, 1, v) - 0.5), dy: (l < 2 ? LIFT_FORE : LIFT_HIND) * tall * Math.sin(Math.PI * v) ** 1.3, foot: -1.1 * Math.sin(Math.PI * v) * (1 - v) };
  });
  const w = 4 * Math.PI * t;
  return { body: { dy: tall * (-0.012 + 0.006 * Math.cos(w)) }, neck1: { pitch: 0.035 * Math.sin(w) }, head: { pitch: -0.03 * Math.sin(w + 0.6) }, tail1: { yaw: 0.12 * Math.sin(2 * Math.PI * t) }, tail2: { yaw: 0.12 * Math.sin(2 * Math.PI * t - 0.8) }, legs };
}
// How far down its neck must go for its muzzle to meet the grass (found by halving), no further than it bends.
// A neck alone does not reach the ground: as a horse does, it lowers its chest too, one fore foot set
// forward and the other back (GRAZE_STEP, of the legs' height), its body tipped down in front (GRAZE_TIP).
const GRAZE_TIP = 0.03, GRAZE_STEP = [0.24, -0.1] as const;
// (Its neck no further down than straight down; drawn out by at most GRAZE_STRETCH of its length; its face, grazing, GRAZE_FACE below level.)
// (Its neck slopes down no steeper than GRAZE_SLOPE under level, drawn out by GRAZE_DRAWN of its length whenever it grazes.)
const GRAZE_STRETCH = 0.5, GRAZE_FACE = 1.2, GRAZE_SLOPE = 1.2, GRAZE_UNFOLD = 0.75, GRAZE_DRAWN = 0.2;
interface Graze { readonly neck: number; readonly head: number; readonly stretch: number }
const grazeNeck = (z: Graze, g: number): Pose => ({ body: { pitch: -GRAZE_TIP * g }, neck1: { pitch: -0.62 * z.neck * g }, neck2: { pitch: -0.38 * z.neck * g }, head: { pitch: z.head * g }, stretch: z.stretch * g });
function grazeReach(rig: Rig): Graze {
  const pv = (b: number) => [rig.pivots[b * 3]!, rig.pivots[b * 3 + 1]!] as const;
  const n = pv(NECK1), h = pv(HEAD), len = Math.hypot(h[0] - n[0], h[1] - n[1]);
  const most = Math.min(2.2, Math.atan2(h[1] - n[1], h[0] - n[0]) + GRAZE_SLOPE), face = Math.atan2(rig.muzzle[1] - h[1], rig.muzzle[0] - h[0]);
  // (Its head unfolds from its neck by no more than GRAZE_UNFOLD: turned further at that one joint, the skin behind its ears caves in.)
  const at = (a: number, k: number): Graze => ({ neck: a, head: Math.min(GRAZE_UNFOLD, Math.max(0, a - GRAZE_FACE - face)), stretch: k * len });
  const low = (z: Graze) => new THREE.Vector3(...rig.muzzle).applyMatrix4(solve(rig, grazeNeck(z, 1))[HEAD]!).y;
  const want = 0.03 * legsOf(rig);
  // (An elephant does not put its head down: its trunk hangs to the grass as it stands.)
  if (rig.muzzle[1] < 0.2 * legsOf(rig)) return { neck: 0, head: 0, stretch: 0 };
  for (let k = GRAZE_DRAWN; ; k += 0.05) {
    if (low(at(most, k)) > want && k + 0.05 <= GRAZE_STRETCH) continue;
    if (low(at(most, k)) > want) return at(most, k);
    let a0 = 0, a1 = most;
    for (let i = 0; i < 24; i++) { const m = (a0 + a1) / 2; if (low(at(m, k)) > want) a0 = m; else a1 = m; }
    return at(a1, k);
  }
}
// Grazing, `s` of it done (0 to 1): it sets its fore feet apart (a step each, lifted: not slid), its head goes
// down, crops (small nods, a slow sweep from side to side), comes up again, and its feet step back together.
function graze(rig: Rig, s: number, reach: Graze): Pose {
  const g = smooth(0.03, 0.17, s) * (1 - smooth(0.85, 0.97, s)), p = grazeNeck(reach, g), tall = legsOf(rig);
  p.head!.pitch! += 0.07 * g * Math.sin(2 * Math.PI * 7 * s);
  p.neck1!.yaw = 0.16 * g * Math.sin(2 * Math.PI * 1.5 * s);
  const swish = Math.sin(2 * Math.PI * 4 * s) * smooth(0.3, 0.4, s) * (1 - smooth(0.6, 0.7, s));
  p.tail1 = { yaw: 0.3 * swish }; p.tail2 = { yaw: 0.4 * swish };
  // (A step: out between s0 and s1, back between s2 and s3.)
  const stepped = (d: number, s0: number, s1: number, s2: number, s3: number) => {
    const out = smooth(s0, s1, s), home = smooth(s2, s3, s), air = Math.sin(Math.PI * out) + Math.sin(Math.PI * home);
    return { dx: d * tall * (out - home), dy: 0.07 * tall * air, foot: -0.5 * air };
  };
  if (reach.neck > 0) p.legs = [stepped(GRAZE_STEP[0], 0.0, 0.07, 0.93, 1.0), stepped(GRAZE_STEP[1], 0.06, 0.13, 0.87, 0.94), { dx: 0, dy: 0, foot: 0 }, { dx: 0, dy: 0, foot: 0 }];
  return p;
}
// Looking about: its head a little higher, turned to one side, held, then the other.
function look(_rig: Rig, s: number): Pose {
  const e = smooth(0, 0.14, s) * (1 - smooth(0.86, 1, s));
  const yaw = 0.95 * (smooth(0.1, 0.24, s) * (1 - smooth(0.42, 0.56, s)) - smooth(0.56, 0.7, s) * (1 - smooth(0.86, 0.97, s)));
  const swish = Math.sin(2 * Math.PI * 4 * s) * smooth(0.45, 0.5, s) * (1 - smooth(0.7, 0.8, s));
  return { body: {}, neck1: { pitch: 0.14 * e, yaw: 0.25 * yaw }, neck2: { pitch: 0.05 * e, yaw: 0.3 * yaw }, head: { pitch: -0.12 * e, yaw: 0.45 * yaw }, tail1: { yaw: 0.3 * swish }, tail2: { yaw: 0.4 * swish } };
}
// (For the dev pages: a clip's pose as matrices.)
export function rigPose(rig: Rig, clip: 'walk' | 'graze' | 'look', t: number): THREE.Matrix4[] {
  return solve(rig, clip === 'walk' ? walk(rig, t) : clip === 'graze' ? graze(rig, t, grazeReach(rig)) : look(rig, t));
}

// The picture: RIG_WIDTH across (three texels a bone: its matrix's three rows), a row a pose; each animal a
// block of BLOCK_ROWS. Half floats, read smoothly from one row to the next.
const data = new Uint16Array(RIG_WIDTH * RIG_HEIGHT * 4);
let texture: THREE.DataTexture | null = null;
const RIG = { value: null as THREE.Texture | null };
export function rigTexture(): { value: THREE.Texture | null } {
  if (!texture) {
    texture = new THREE.DataTexture(data, RIG_WIDTH, RIG_HEIGHT, THREE.RGBAFormat, THREE.HalfFloatType);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    RIG.value = texture;
  }
  return RIG;
}
// Writes an animal's rows into its block (`scale`: the model's units a metre). Its stride, metres.
export function bakeRig(block: number, rig: Rig, scale: number): number {
  if (block < 0 || block >= BLOCKS) throw new Error(`rig block ${block}`);
  const reach = grazeReach(rig);
  const row = (r: number, S: THREE.Matrix4[]) => {
    for (let b = 0; b < BONES; b++) {
      const e = S[b]!.elements;
      for (let k = 0; k < 3; k++) {
        const o = ((block * BLOCK_ROWS + r) * RIG_WIDTH + b * 3 + k) * 4;
        data[o] = THREE.DataUtils.toHalfFloat(e[k]!); data[o + 1] = THREE.DataUtils.toHalfFloat(e[4 + k]!);
        data[o + 2] = THREE.DataUtils.toHalfFloat(e[8 + k]!); data[o + 3] = THREE.DataUtils.toHalfFloat(e[12 + k]! * scale);
      }
    }
  };
  for (let r = 0; r < WALK_ROWS; r++) row(r, solve(rig, walk(rig, (r % (WALK_ROWS - 1)) / (WALK_ROWS - 1))));
  for (let r = 0; r < PAUSE_ROWS; r++) row(WALK_ROWS + r, solve(rig, graze(rig, r / (PAUSE_ROWS - 1), reach)));
  for (let r = 0; r < PAUSE_ROWS; r++) row(WALK_ROWS + PAUSE_ROWS + r, solve(rig, look(rig, r / (PAUSE_ROWS - 1))));
  if (texture) texture.needsUpdate = true;
  return strideOf(rig);
}
// How a vertex's bones are packed for the material (its `gait`): its two bones and its animal's block in
// one number, the first bone's weight in the other (2 and over: no unboned walker's is).
export const packBones = (block: number, b0: number, b1: number, w0: number): [number, number] => [b0 + 32 * b1 + 1024 * block, 2 + 0.996 * w0];
