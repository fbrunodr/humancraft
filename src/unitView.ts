import * as THREE from 'three';
import { unitSheet, SHEET, UNIT_SHEET, FACE, FACE_VARIANTS, FACES_END } from './unitSheet.ts';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Billboard } from './billboards.ts';
import type { ArchCiv } from './architecture.ts';
import { unitDef, domainOf, type UnitKey } from './rules.ts';
import { UNIT_CLASS, firesAtClose, returnFire, type AttackStyle, type Projectile } from './unitClasses.ts';
import type { Fight as FightHeard } from './battleSound.ts';
import { CARRIER_DECK, IN_FLIGHT, UNIT_LOOK, figuresFor, formationSlots, unitModel, variantOf, rides, headOffset, hairModel, transportModel, muzzleOf, wearsHelmet, womenShare, isMachine, colsOf, GEAR, HAIR_BY, HAIR_STYLES, STRIKE, GUARD, DRAW, whirls, bowman, cuts, thrusts, draws, longArms } from './unitModels.ts';
import { mulberry32 } from './rng.ts';
import { clustered } from './lod.ts';
import { HIP, GUN_L, GUN_R, elbowAt, handAt } from './people.ts';
import { pairUp, type P2 } from './duel.ts';
import { orderSlots, reforms, type Order } from './formation.ts';
import { AFTER, SINK, WRECK, armOf, deathBend, deathLegs, deathTurn, dropOf, flingOf, legsOf, machinePose, nextBlow, poseOf, poseTurn, rearShift, sunk, type Cue, type Work } from './unitAnim.ts';

// The units on the globe, as figurines (unitModels.ts): a fighting unit is a
// formation of up to a dozen figures (FORMATION), one fewer for every 8 HP
// it has lost; the others a small party. Each stands on its tile's dry
// ground: the formation is placed where every figure is out of the water
// (another spot or facing on the tile, or closer ranks). A unit that moves
// marches to its new tile, legs swinging, turned the way it goes. A soft
// shadow lies under each figure (they cast none into the sun's shadow map,
// which would then be redrawn whenever one moved). Above each unit flies
// its flag (made by the caller), which alone shows from far away.
// In a fight (fight()) the attacker plays its attack's style (its class
// against the defender's: unitClasses.ts): a melee unit walks in, cavalry
// gallops in, riflemen fire and then go in with the bayonet, each figure
// at a figure of the defender's, to strike it at its weapon's reach
// (duel.ts); archers loose volleys of arrows, engines lob stones, guns fire
// bursts or shells (Volleys), armour rolls in firing. The units attacked
// shoot back (archers, guns) and strike whoever comes at them. The figures
// the fight costs (one for every 8 HP lost) fall as it goes on; a unit
// killed in a fight is shown until the fight is over.

// A figure's height, in tile steps (the distance between tile centers):
// big enough that a formation fills much of its tile.
const FIGURE = 0.16;
// How loose a formation stands on the globe (its spacing, times), and how
// close it may close up to keep its feet dry.
const LOOSE = [1.4, 1.15, 0.9, 0.65] as const;
// How long a march takes (seconds per tile step, and at least).
const MARCH = 1.3, MARCH_MIN = 0.7;
// A figure finding its place in its formation (reforming): how fast it
// walks there, and how much faster the further it has to go (figure
// heights a second, and per figure height away); how fast it turns
// (radians a second: a man, a machine).
const SHUFFLE = 1.1, SHUFFLE_FAR = 0.6, TURN = 3.6, TURN_MACHINE = 1.3;
// A figure's weight (carry): how quickly it closes on where it is meant
// to be (the spring's rate, a second), and how hard it can speed up or
// slow down (figure heights a second, a second): a man, a horse, a machine.
const INERTIA = { foot: [5.5, 9], horse: [4.6, 9], machine: [3, 4.5] } as const;
// Further than this from where it is meant to be (figure heights), it is put there.
const SNAP = 25;
// Nearer than this to where it is meant to be, and slower than this (figure
// heights, a second), it has come to rest there.
const REST = 1e-6;
// A unit at rest seen smaller than NEAR_PX is posed afresh at most this
// often (seconds): it only breathes and fidgets, too slightly to show the
// steps between.
const POSE_EVERY = 1 / 50;
// Running faster than this (figure heights a second), a figure kicks up dust.
const DUSTY = 3;
// A figure's legs by how fast it goes over the ground (figure heights a
// second): how hard they swing (none standing), how quick their beat
// (radians a second): longer and quicker strides as it speeds up.
const walkOf = (speed: number): number => (speed < 0.35 ? 0 : Math.min(1.4, 0.5 + 0.13 * speed));
const cadenceOf = (speed: number): number => 8 + 1.2 * Math.min(speed, 7);
// How far out to its side a figure's right shoulder is (model units: people.ts), where its striking arm turns out.
const SHOULDER_X = 0.128;
// The flag's height over the ground (figure heights).
const FLAG_LIFT = 1.7;
// A figure stands on dry ground: the water there no deeper than this (world units).
const DRY = 0.00005;
// The figures are drawn while at least this many pixels tall; in their finer bodies (unitModels.ts unitModel `fine`) while this many.
const MIN_PX = 3, NEAR_PX = 40, FAR_PX = 14;
// Under this many pixels tall a figure is drawn in its tiny model: its far one, its vertices gathered on a grid of
// TINY_CELLS to its height (lod.ts clustered: each limb's on their own, so it still moves), and without its hair.
const TINY_PX = 11, TINY_CELLS = 7;
// In sight: over the horizon (its direction · the camera's position, the
// globe's radius 1, less a margin for the hills), within this many figure
// heights of the screen.
const HORIZON = 0.95, SEEN_REACH = 6;
// A fight: how long (seconds; a melee longer, durOf), and how far a melee
// unit charges (a share of the way to the enemy's tile).
export const FIGHT = 4.2;
// An aircraft on a sortie: how high it flies (figure heights: all the way, from over its base to over it again; its
// climb and its landing are only the blink it takes to appear there, CLIMB of its flight, or on a small map it
// seemed to land wherever it went),
// how wide it turns beyond its target (tile steps; less on a short hop: a share of the way), and how long the
// flight lasts (seconds: so much, and more for each tile out, to a most).
const CRUISE = 4, CLIMB = 0.03, BANK = 1.1, BANK_SHARE = 0.45, SORTIE = [4.4, 0.5, 8.5] as const;
// A fighter's attack run (a helicopter's): it comes down so far over its target (figure heights), over this share of
// its flight either side of it. And how an aircraft leans into a turn: by so much for the turn it is in (most: LEAN_MOST
// radians), taking up the lean and letting it go at LEAN_RATE a second.
// Brought down: it falls over this share of its flight, from this far short of its target (a share of the way there).
// A fighter gone up to meet an aircraft meets it this far along its way to its target, and the guns fire when it is this far.
const FALL_SPAN = 0.09, DOWN_AT = 0.88, MEET_AT = 0.72, FLAK_AT = 0.8;
const DIVE = 2, DIVE_SPAN = 0.2, LEAN = 6, LEAN_MOST = 0.95, LEAN_RATE = 5;
const CHARGE = 0.42, UNDEFENDED_CHARGE = 0.62;
// Ships that fight with guns along their sides (a broadside), turning beam-on to the enemy.
const BROADSIDE: ReadonlySet<UnitKey> = new Set<UnitKey>(['galleass', 'frigate', 'privateer', 'shipOfTheLine', 'ironclad', 'cruiser', 'battleship']);

// How a fight plays out, over its FIGHT seconds (shares of it): how far the
// unit goes in (a share of CHARGE: 0 stays put), when it sets out and has
// arrived, when it falls back; when its arms strike (or, aiming, `aim`:
// weapons raised the whole time); its shots (Volleys); `fly`: how high it
// climbs on the way (figure heights: aircraft); `close`: its figures go
// each at one of the enemy's, all the way (duel.ts); `dur`: how long the
// fight lasts (seconds; FIGHT if not given); `answered`: an assault made
// by fire (the defender fights back, by fire if it can).
export interface Play { readonly dive?: number; readonly arc?: boolean; readonly answered?: boolean; readonly dur?: number; readonly fly?: number; readonly close?: boolean; readonly charge: number; readonly go: readonly [number, number]; readonly back: number; readonly strike: readonly [number, number]; readonly aim: boolean; readonly shots: readonly { readonly t: number; readonly kind: Projectile }[] }
const still = (shots: Play['shots']): Play => ({ charge: 0, go: [0, 0], back: 1, strike: [0, 0], aim: true, shots });
export const PLAYS: Record<AttackStyle, Play> = {
  // (A melee: a short run in, then a long while at it, as Civ V plays it, before falling back.)
  melee: { dur: 7, close: true, charge: 1, go: [0.04, 0.26], back: 0.8, strike: [0.18, 0.8], aim: false, shots: [] },
  charge: { dur: 6.6, close: true, charge: 1.25, go: [0.03, 0.2], back: 0.8, strike: [0.13, 0.8], aim: false, shots: [] },
  volley: still([{ t: 1 / 3, kind: 'arrow' }, { t: 2 / 3, kind: 'arrow' }]),
  lob: still([{ t: 0.3, kind: 'stone' }]),
  shell: still([{ t: 0.28, kind: 'shell' }, { t: 0.6, kind: 'shell' }]),
  fire: still([{ t: 0.25, kind: 'bullet' }, { t: 0.45, kind: 'bullet' }, { t: 0.65, kind: 'bullet' }]),
  // (Gunmen closing in: walking forward in their line, firing as they come, to short range; still firing there.)
  advance: { dur: 7, answered: true, charge: 0.75, go: [0.06, 0.5], back: 0.86, strike: [0, 0], aim: false, shots: [0.1, 0.24, 0.38, 0.52, 0.64, 0.76].map((t) => ({ t, kind: 'bullet' as const })) },
  roll: { charge: 0.6, go: [0, 0.55], back: 0.8, strike: [0, 0], aim: false, shots: [{ t: 0.25, kind: 'shell' }, { t: 0.6, kind: 'bullet' }] },
  // (Out to the target, high, over it and round, and home: flight. A fighter or a helicopter: strafing as it comes in, its guns' bursts.)
  sortie: { fly: CRUISE, dive: DIVE, charge: 1 / CHARGE, go: [0, 0.4], back: 0.6, strike: [0, 0], aim: false, shots: [{ t: 0.26, kind: 'bullet' }, { t: 0.32, kind: 'bullet' }, { t: 0.38, kind: 'bullet' }] },
};
// A bomber's sortie (an airship's, a drone's): over the target it lets its
// bombs go, a stick of three, which fall straight down from under it and
// burst on the ground; then it turns for home. (It fired a shell and a
// bullet from the air at its target, as a gun on the ground would.)
const BOMB_RUN: Play = { fly: CRUISE, charge: 1 / CHARGE, go: [0, 0.42], back: 0.66, strike: [0, 0], aim: false, shots: [{ t: 0.43, kind: 'bomb' }, { t: 0.49, kind: 'bomb' }, { t: 0.55, kind: 'bomb' }] };
// A missile or a bomb is not an aircraft that goes out and comes back: it
// is the thing that strikes. It leaves its launcher and flies its own
// path to the target tile, up and over and down (`arc`: its height rises
// and falls back to the ground there), nose first all the way, and bursts
// where it comes down; nothing comes home. (`fly`: how high its path
// goes, figure heights: a guided missile flat and fast, a bomb lobbed, a
// nuclear missile far up.)
const munitionRun = (fly: number, dur: number): Play => ({ arc: true, dur, fly, charge: 1 / CHARGE, go: [0.04, 0.8], back: 9, strike: [0, 0], aim: false, shots: [] });
const MUNITION_RUNS: Partial<Record<UnitKey, Play>> = { guidedMissile: munitionRun(2.2, 3.2), atomicBomb: munitionRun(4.5, 4.2), nuclearMissile: munitionRun(8, 5) };
export const munitionOf = (type: UnitKey | undefined): Play | null => (type ? MUNITION_RUNS[type] ?? null : null);
export const sortieOf = (type: UnitKey | undefined): Play => (type && UNIT_CLASS[type] === 'bomber' ? BOMB_RUN : PLAYS.sortie);
// A defender charging an advancing gun line, once it has halted at short
// range (as long a fight as the advance's: its figures come on as an
// attacker's do, duel.ts).
const COUNTER: Play = { dur: 7, close: true, charge: 1.1, go: [0.5, 0.62], back: 0.86, strike: [0.6, 0.86], aim: false, shots: [] };
// How long a fight against `attack` lasts (seconds: both sides).
// Whether a unit is an aircraft on its sortie (not a missile on its arc).
const aloft = (s: { fight: { play: Play } | null }): boolean => !!s.fight && !!s.fight.play.fly && !s.fight.play.arc;
export const durOf = (attack: Play): number => attack.dur ?? FIGHT;
// Where a play is at `t` (a share of the fight): how far out (0..1, of its
// charge), whether it is moving (legs) and striking (arms), whether it has
// turned to fall back.
export function playAt(p: Play, t: number): { out: number; moving: boolean; strike: number; back: boolean } {
  const [g0, g1] = p.go;
  const out = t < g0 ? 0 : t < g1 ? smooth((t - g0) / (g1 - g0)) : t < p.back ? 1 : 1 - smooth((t - p.back) / (1 - p.back));
  const moving = p.charge > 0 && ((t >= g0 && t < g1) || t > p.back);
  const strike = p.aim ? Math.min(1, t * 4) * (t < 0.85 ? 1 : (1 - t) / 0.15) : t > p.strike[0] && t < p.strike[1] ? 1 : 0;
  return { out, moving, strike, back: p.charge > 0 && t > p.back };
}
// How far out a melee's figure is, `t` into the fight, having set out
// `delay` late (a share): out as its play goes, then home again a little
// late too (but home as the fight ends: each runs back at its own pace).
export function figureOut(p: Play, t: number, delay: number): { out: number; back: boolean } {
  const turn = p.back + delay * 0.4;
  if (t < turn) return { out: playAt(p, Math.max(0, t - delay)).out, back: false };
  return { out: 1 - smooth(Math.min(1, (t - turn) / (1 - turn))), back: true };
}
// How far a path bows to one side, `out` along it.
export const bow = (curve: number, out: number): number => curve * Math.sin(Math.PI * out);
// A defender standing its ground (it strikes whoever comes at it).
const DEFEND: Play = { charge: 0, go: [0, 0], back: 1, strike: [0.2, 0.8], aim: false, shots: [] };
export const playOf = (style: AttackStyle | null): Play => (style ? PLAYS[style] : DEFEND);
// A defender against `attack`: come at, it strikes back from when the
// attackers arrive until they fall back (firing once at them as they come,
// if it has time); shot at, it never fires back: it takes cover (unitAnim.ts).
// (Gunmen and crewed guns fight at close quarters by fire: shooting at
// whoever comes at them, as they come and once they are upon them. An
// assault by fire is answered by fire, by those who can shoot; the rest
// take cover.)
export function defendPlay(attack: Play, type: UnitKey): Play {
  const kind = returnFire(type);
  if (!attack.close) {
    if (!attack.answered || !kind) return { ...DEFEND, strike: [0, 0] };
    return { ...DEFEND, strike: [0, 0], shots: [0.18, 0.34, 0.5, 0.66, 0.8].map((t) => ({ t, kind })) };
  }
  const met = attack.go[1];
  if (firesAtClose(type) && kind) {
    const shots: { t: number; kind: Projectile }[] = [];
    for (let t = Math.max(0.05, met - 0.15); t < attack.back; t += 0.11) shots.push({ t, kind });
    return { charge: 0, go: [0, 0], back: 1, strike: [0, 0], aim: false, shots };
  }
  return { charge: 0, go: [0, 0], back: 1, strike: [met - 0.04, attack.back], aim: false, shots: kind && met > 0.2 ? [{ t: met - 0.18, kind }] : [] };
}
// When a figure struck down in a fight against `attack` falls (a share of
// the fight; `r` 0..1 spreads them out): in a melee while the two sides
// are at it; shot at, as the shots come down.
export function fallShare(attack: Play, side: 'attacker' | 'defender', r: number): number {
  if (attack.close) return attack.go[1] + 0.05 + r * (attack.back - attack.go[1] - 0.12);
  return Math.min(0.95, side === 'defender' ? (attack.shots[0]?.t ?? 0.3) + 0.15 + r * 0.4 : 0.55 + r * 0.3);
}
// Whether a unit's figures fight body and soul (people and horses: a
// machine, a ship or an aircraft is taken away at the end of the fight).
export const falls = (type: UnitKey): boolean => !isMachine(type) && domainOf(unitDef(type)) === 'land';


// How many figures a unit shows (unitModels.ts): its formation thinned as
// it is hurt, its party, or (embarked) its boat.
const figuresOf = (u: ShownUnit): number => {
  const look = UNIT_LOOK[u.type];
  return u.embarked ? 1 : look.party === 'formation' ? figuresFor(u.hp, look.count) : look.count;
};

const FLAT = [0, 0, 0, 0, 0, 0, 0, 0, 0] as const;
// (The shader's aPose, then the aim and how far aimed (aAnim.w, aSkinTone.w), the guard and draw (aMore.xy), the striking arm out (aMore.w): bend, twist, crouch, elbow; aim, aimed; guard, draw; out.)
type Bends = readonly [number, number, number, number, number, number, number, number, number];

export interface ShownUnit {
  readonly id: number;
  readonly type: UnitKey;
  readonly civ: ArchCiv;
  readonly color: string;
  readonly tile: number;
  readonly hp: number;
  readonly suffrage: boolean; // its civ has women's suffrage (half its figures women)
  readonly embarked?: boolean; // a land unit on the water (shown as its boat)
  readonly fortified?: boolean; // dug in: ranks closed up, crouched behind shields, weapons levelled
  readonly work?: Work | null;  // a worker at work on its tile: what it does there (unitAnim.ts)
}
export interface UnitViewEnv {
  readonly center: (t: number) => THREE.Vector3;               // a tile's center (unit vector)
  readonly ground: (dir: THREE.Vector3) => { ground: number; water: number }; // heights above radius 1
  readonly step: number;                                        // tile step (radians)
  readonly heard?: (f: FightHeard, tile: number) => void;           // a fight has begun on `tile`: what it will sound like (battleSound.ts)
  readonly blast?: (at: THREE.Vector3, reach: number) => void;  // a nuclear weapon has gone off at `at`, its blast `reach` tiles round (the view's part: the flash, the ground wave)
}

// A figure: its slot in the formation, its looks, where it stands now
// (and its up). In a melee: where it stood, where it goes (`goal`), whom
// it faces (`foe`), which way it faces now (null: its unit's way), how
// late it sets out (a share of the fight); when it falls (seconds; never:
// Infinity).
// Its place in each order (formation.ts) is its slot's (`slot`, an index
// into the order's places), jittered (`jx`, `jz`); where that is now
// (`at`, a unit vector) and how far off it the figure still is (`off`:
// it walks there); which way it faces now (`head`, a tangent: it turns
// that way at its pace), how fast it is going (figure heights a second)
// and where its legs are in their beat (`gait`, radians). `fresh`: not yet
// stood anywhere.
interface Figure {
  jx: number; jz: number; slot: number; at: THREE.Vector3; off: THREE.Vector3; still: boolean; head: THREE.Vector3; last: THREE.Vector3; speed: number; gait: number; fresh: boolean; turning: boolean; eased: boolean; // (still: stood at its place, nothing to redo; turning: not yet turned the way it means to face; eased: that way its own, at ease)
  variant: number; female: boolean; skin: THREE.Color; hair: number; hairColor: THREE.Color; phase: number; pos: THREE.Vector3; to: THREE.Vector3; vel: THREE.Vector3; up: THREE.Vector3; // (pos: where it is drawn, following `to`, where it is meant to be, with its weight: `vel`)
  home: THREE.Vector3 | null; goal: THREE.Vector3 | null; foe: THREE.Vector3 | null; face: THREE.Vector3 | null; delay: number; curve: number; fall: number;
  beat: number | null; // where it is in its round of blows (null: its phase says)
  shot: number; smoke: number; dust: number; // when it last fired (its recoil); when it next smokes (a burning wreck), kicks up dust (running)
  // In a melee: the enemy figure it is at (its foe struck down, it turns to
  // another); where it stands to strike it now (`reach`: walking towards
  // `goal`), and how far from its foe that is (world units).
  foeFig: Figure | null; reach: THREE.Vector3 | null; gap: number;
  held: boolean; // its place set by the fight (stepped up to a foe), not by its formation
  keys?: readonly [string, string, boolean, string]; // its model's (UnitView.key), seen far and near, whether embarked, and seen tiny
  hairKey?: string;
  slots: Slots; // where it is drawn (its body, hair and shadow: instances held from frame to frame)
}
// (`enemy`: the figures of the unit it is at grips with, in a melee.)
// (`reach`: how far it goes in, times its play's charge: further at a tile no one defends, into a city's streets.)
// (`counter`: the unit it will charge once an advancing gun line has halted (a defender that can't fire back).)
interface Fight { at: THREE.Vector3; home: THREE.Vector3; t0: number; play: Play; fired: number; attack: Play; side: 'attacker' | 'defender'; won: boolean; enemy: Figure[]; reach: number; counter: Shown | null; advance?: boolean;
  // An aircraft met on its way (cover): the guns that fire on it as it comes over, and whether they have; the aircraft a fighter
  // has gone up to meet, and whether it has fired on it; the share of its flight at which it is brought down, if it is.
  flak?: Shown[]; flakFired?: boolean; prey?: Shown; preyFired?: boolean; down?: number }
// A figure struck down, lying where it fell (then sinking away).
// (A machine's: a wreck burning, on land or at sea.)
interface Corpse { slots: Slots; wreck: Wreck | null; smoke: number; key: string; hair: number; hairColor: THREE.Color; skin: THREE.Color; phase: number; color: THREE.Color; pos: THREE.Vector3; up: THREE.Vector3; face: THREE.Vector3; fall: number; beat: number; horse: boolean; lift: readonly [number, number] }
const unfought = () => ({ home: null, goal: null, foe: null, face: null, delay: 0, curve: 0, fall: Infinity, beat: null, shot: -Infinity, smoke: 0, dust: 0, foeFig: null, reach: null, gap: 0, held: false });
// What a machine struck down leaves: a wreck on land, or a ship going down
// (aircraft and figures leave none).
type Wreck = 'land' | 'sea';
const wreckOf = (u: ShownUnit): Wreck | null => {
  if (u.embarked) return 'sea';
  const dom = domainOf(unitDef(u.type));
  return dom === 'sea' ? 'sea' : dom === 'land' && isMachine(u.type) ? 'land' : null;
};
// The outcome of a fight, if known: the defending unit, the HP each side is left with.
export interface FightResult { readonly defender: number; readonly attackerHp: number; readonly defenderHp: number }
interface Shown {
  unit: ShownUnit;
  dir: THREE.Vector3;          // where it stands (unit vector)
  forward: THREE.Vector3;      // the way it faces (tangent)
  figures: Figure[];
  spread: number;              // ranks closed up to fit (1: full spacing)
  order: Order;                // how its figures stand (formation.ts)
  laid: { fwd: THREE.Vector3; spread: number; n: number; order: Order } | null; // the formation as last laid out
  alt: number;                 // how high it flies now (figure heights: aircraft on a sortie)
  pitch?: number;              // a missile or a bomb in flight: its nose up from level (radians), the way it flies
  tilt?: [pitch: number, lean: number] | undefined; // an aircraft on its sortie: its nose up from level, and its lean into its turn (radians)
  spent?: boolean;             // it has struck: drawn no more
  march: { from: THREE.Vector3; to: THREE.Vector3; t0: number; dur: number } | null;
  route: number[];             // tiles it steps through on its way, still to march (game.ts onStep), the last its new tile
  // A fight: the enemy's spot, how it plays (PLAYS), the shots fired so
  // far; the attack being made, its side, whether its side wins. Over: the
  // same, a while longer (its figures cheer or stand easy: unitAnim.ts).
  fight: Fight | null;
  after: Fight | null;
  gone: boolean;               // no longer in the game (shown until its fight is over)
  flag: Billboard;
  k: number;                   // its place among the units on its tile (0: the middle)
  near: boolean;               // seen close: its people in their finer bodies
  tiny: boolean;               // seen a few pixels tall: in their tiny models (TINY_PX)
  far: boolean;                // seen too small to make out its people's poses (and not busy)
  flagAt: THREE.Vector3;       // where its flag was last stood (it is moved when the unit is)
  seen: boolean;
  // Its figures as last drawn still hold good (each in its instances):
  // nothing has moved it since (layout, dress or a new colour undo it).
  clean: boolean;
  posed: number;               // when its figures were last posed (seconds)
  posedFar: boolean;           // and whether standing still, seen far (Shown.far)
}

// A long gun's other hand (RIG.support): where the gun arms are made (the
// right hand on the stock, the left under the barrel, their elbows alike:
// people.ts GUN_R, GUN_L), the gun's pitch as made (as unitModels.ts
// rests it), and where along the gun (from the right hand, in its turning
// plane) the left hand holds it: out at its middle, as a musket is aimed.
const GUN_HAND_R = handAt(-1, GUN_R), GUN_HAND_L = handAt(1, GUN_L), GUN_ELBOW = elbowAt(1, GUN_L);
const GUN_REST = Math.atan2(GUN_HAND_L.z - GUN_HAND_R.z, GUN_HAND_L.y - GUN_HAND_R.y), GUN_HANDS = Math.hypot(GUN_HAND_L.y - GUN_HAND_R.y, GUN_HAND_L.z - GUN_HAND_R.z);
const GUN_HOLD = 0.2;
const f3 = (x: number) => x.toFixed(4);
const UNIT_VERTEX_DECL = /* glsl */ `
  attribute vec4 aLimb;     // (side, pivot, amplitude; flags: unitModels.ts RIG)
  attribute vec4 aRig;      // a lower piece's middle joint (knee, elbow) at y, z; a weapon's grip at y, z
  attribute float aRest;    // how far forward of upright a weapon points as made (radians)
  attribute vec4 aAnim;     // per figure: its legs' beat (radians), its legs, its striking arm (unitAnim.ts legsOf, armOf); how its weapon points (radians from upright, forward)
  attribute vec4 aSkinTone; // per figure: its skin; how far its weapon is aimed (0: as it is made and carried)
  attribute vec4 aPose;     // per figure: its body above the hips bent forward, turned; its crouch; its striking elbow bent (radians)
  attribute vec4 aMore;     // per figure: its shield raised, its bowstring drawn, how burnt (0..1); its striking arm carried out to its side (radians; - across it)
  uniform float uTime;
  varying float vFlatN;     // a flat face's corner (no normal of its own: shareCorners)
  vec2 rot2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
  // (A point or direction turned with the body above the hips.)
  vec3 bodyBend(vec3 p, float c1, float s1, float c2, float s2) {
    p = vec3(c1 * p.x + s1 * p.z, p.y, -s1 * p.x + c1 * p.z);
    return vec3(p.x, c2 * p.y - s2 * p.z, s2 * p.y + c2 * p.z);
  }`;
// The limb's turn now (radians, about the x axis through its pivot):
// marching, swinging to and fro; striking, thrust forward again and again.
// Its lower piece bends first about its middle joint: a knee as the leg
// swings forward on the march (and both as the figure crouches, the
// thighs forward), the striking arm's elbow as its pose says, a free
// arm's a little on the march.
const UNIT_LIMB = /* glsl */ `
  float beat = aAnim.x; // (its legs' beat: the caller keeps it going)
  bool isSkirt = mod(floor(aLimb.w / 128.0), 2.0) > 0.5;
  bool isLeg = aLimb.z > 0.0 && abs(aLimb.x) < 1.5 && aLimb.y < ${(HIP + 0.01).toFixed(2)} && !isSkirt;
  bool isStrike = aLimb.x > ${(STRIKE - 0.5).toFixed(1)} && aLimb.x < ${(GUARD - 0.5).toFixed(1)};
  bool isGuard = aLimb.x > ${(GUARD - 0.5).toFixed(1)} && aLimb.x < ${(DRAW - 0.5).toFixed(1)};
  bool isDraw = aLimb.x > ${(DRAW - 0.5).toFixed(1)};
  float marching = aAnim.y > 1.5 ? 0.0 : aAnim.y;
  float rigFlags = aLimb.w;
  float isTeam = mod(rigFlags, 2.0), isSkin = mod(floor(rigFlags / 2.0), 2.0), isLower = mod(floor(rigFlags / 4.0), 2.0), isGrip = mod(floor(rigFlags / 8.0), 2.0);
  // (A rotor or a propeller turning about its hub while the machine moves.)
  // (A wheel rolling more slowly.)
  float spinY = mod(floor(rigFlags / 16.0), 2.0), spinZ = mod(floor(rigFlags / 32.0), 2.0), spinX = mod(floor(rigFlags / 64.0), 2.0);
  float spinA = (aAnim.y > 0.05 && aAnim.y < 1.5) ? uTime * (spinX > 0.5 ? 9.0 : 31.0) : 0.0, spinC = cos(spinA), spinS = sin(spinA);
  float jointA = isLeg ? 2.0 * aPose.z + marching * 0.95 * max(0.0, -cos(beat) * aLimb.x)
               : isStrike ? -aPose.w : isDraw ? -2.3 * aMore.y : -0.35 * marching;
  jointA *= aLimb.z > 0.0 ? isLower : 0.0; // (a limb that never moves keeps its forearm as it is: what it holds stays in hand)
  // (A body that bends smoothly: each corner at a joint bent as much as it hangs from the lower piece.)
  // (aRig.z: how much it hangs from the lower piece; aRig.w: from the limb at all.)
  bool blended = mod(floor(rigFlags / 256.0), 2.0) > 0.5;
  float blendOn = blended ? aRig.w : 1.0;
  if (blended) jointA *= aRig.z;
  float jointC = cos(jointA), jointS = sin(jointA);
  // (A weapon turned in the hand to point as aimed, however the arm is.)
  float hit = aAnim.z > 1.5 ? aAnim.z - 3.0 : aAnim.z * (0.6 + 0.4 * sin(uTime * 7.0 + aAnim.x)); // (past 1.5: a stance's arm, exactly)
  float limbA = aLimb.z <= 0.0 ? 0.0 : isGuard ? -aMore.x * aLimb.z : isDraw ? -aMore.y * aLimb.z : isStrike ? -hit * aLimb.z
                                     : (aAnim.y > 1.5 ? aAnim.y - 3.0 : sin(beat) * aAnim.y) * aLimb.x * aLimb.z // (past 1.5: a stance's stride, exactly)
                                       - (isLeg ? aPose.z * blendOn : 0.0);
  // (A skirt: its sides with their own leg, its front middle with the leg
  // further forward, its back with the one further back (a leg forward
  // turns by -|swing|); all crouched with the thighs; nothing at the waist.)
  if (isSkirt) {
    float swing = (aAnim.y > 1.5 ? aAnim.y - 3.0 : sin(beat) * aAnim.y) * aLimb.z;
    limbA = aRig.y * (aRig.x * swing * aLimb.x + (1.0 - aRig.x) * (position.z >= 0.0 ? -abs(swing) : 1.4 * abs(swing)) - aPose.z);
  }
  float limbC = cos(limbA), limbS = sin(limbA);
  // (The striking arm carried out to its side, or across the body, about its shoulder: a cut on a slant.)
  float outA = isStrike ? -aMore.w * blendOn : 0.0, outC = cos(outA), outS = sin(outA);
  float gripA = isGrip > 0.5 ? aSkinTone.w * (aAnim.w - aRest - limbA - jointA) : 0.0, gripC = cos(gripA), gripS = sin(gripA);
  // (A long gun's other arm (RIG.support): its hand put on the gun, out
  // along it, wherever the gun arm and the gun now are; the shoulder and
  // the elbow (kept down) turned to reach it. In the plane the arms turn
  // in (y, z: .x, .y here); the gun lies across the body, so the forearm
  // is moved over to it too (UNIT_VERTEX).)
  // (Out at the gun's middle if it can reach so far; else as far out as it
  // reaches (the gun low, at the hip): the hand slid back along it.)
  bool isSupport = mod(floor(rigFlags / 512.0), 2.0) > 0.5 && aLimb.z > 0.0;
  float supportAt = ${f3(GUN_HANDS)};
  if (isSupport) {
    float limbR = -hit * aLimb.z, jointR = -aPose.w;
    vec2 S = vec2(aLimb.y, 0.0), E0 = vec2(${f3(GUN_ELBOW.y)}, ${f3(GUN_ELBOW.z)}), G = vec2(${f3(GUN_HAND_R.y)}, ${f3(GUN_HAND_R.z)}), H0 = vec2(${f3(GUN_HAND_L.y)}, ${f3(GUN_HAND_L.z)});
    vec2 Gnow = S + rot2(E0 + rot2(G - E0, jointR) - S, limbR);
    float gunA = ${f3(GUN_REST)} + aSkinTone.w * (aAnim.w - ${f3(GUN_REST)} - limbR - jointR) + jointR + limbR;
    float l1 = length(E0 - S), l2 = length(H0 - E0);
    vec2 v = vec2(cos(gunA), sin(gunA)), P = Gnow - S;
    float pv = dot(P, v), reach = 0.98 * (l1 + l2), disc = pv * pv - dot(P, P) + reach * reach;
    supportAt = disc > 0.0 ? clamp(-pv + sqrt(disc), ${f3(GUN_HANDS * 0.5)}, ${f3(GUN_HOLD)}) : ${f3(GUN_HANDS)};
    vec2 T = Gnow + supportAt * v, ST = T - S;
    float d = clamp(length(ST), abs(l1 - l2) + 0.0001, l1 + l2 - 0.0001);
    float bend = acos(clamp((l1 * l1 + d * d - l2 * l2) / (2.0 * l1 * d), -1.0, 1.0)), toT = atan(ST.y, ST.x);
    vec2 Ea = S + l1 * vec2(cos(toT + bend), sin(toT + bend)), Eb = S + l1 * vec2(cos(toT - bend), sin(toT - bend));
    vec2 E1 = Ea.x < Eb.x ? Ea : Eb;
    float ls = atan(E1.y - S.y, E1.x - S.x) - atan(E0.y - S.y, E0.x - S.x);
    limbA = ls;
    jointA = (atan(T.y - E1.y, T.x - E1.x) - atan(H0.y - E0.y, H0.x - E0.x) - ls) * isLower * (blended ? aRig.z : 1.0);
    limbC = cos(limbA); limbS = sin(limbA); jointC = cos(jointA); jointS = sin(jointA);
  }
  // (Above the hips, not a leg: the body, its arms, head and hair.)
  // (Eased in across the waist, not cut there: a body in one piece (an
  // imported one: its tunic and skirt run past the hips) stretches, not tears.)
  // (A leg's corner that hangs partly from the pelvis (blended) goes partly with it.)
  // (Whatever hangs from a shoulder (an arm, and what it holds: a shield,
  // a spear's butt, a hanging hand) goes wholly with the body, however low
  // it reaches: else it shears where it passes the hips.)
  bool fromShoulder = aLimb.y > ${(HIP + 0.2).toFixed(2)} && !isSkirt;
  float upper = fromShoulder ? 1.0 : (isLeg ? 1.0 - blendOn : 1.0) * smoothstep(${(HIP - 0.07).toFixed(2)}, ${(HIP + 0.03).toFixed(2)}, position.y);
  float twC = cos(upper * aPose.y), twS = sin(upper * aPose.y), bnC = cos(upper * aPose.x), bnS = sin(upper * aPose.x);`;
const UNIT_NORMAL = /* glsl */ `
  vFlatN = dot(objectNormal, objectNormal) < 0.25 ? 1.0 : 0.0;
  if (vFlatN > 0.5) objectNormal = vec3(0.0, 1.0, 0.0);
  ${UNIT_LIMB}
  if (spinY > 0.5) objectNormal.xz = vec2(spinC * objectNormal.x - spinS * objectNormal.z, spinS * objectNormal.x + spinC * objectNormal.z);
  if (spinZ > 0.5) objectNormal.xy = vec2(spinC * objectNormal.x - spinS * objectNormal.y, spinS * objectNormal.x + spinC * objectNormal.y);
  if (spinX > 0.5) objectNormal.yz = vec2(spinC * objectNormal.y - spinS * objectNormal.z, spinS * objectNormal.y + spinC * objectNormal.z);
  objectNormal.yz = vec2(gripC * objectNormal.y - gripS * objectNormal.z, gripS * objectNormal.y + gripC * objectNormal.z);
  objectNormal.yz = vec2(jointC * objectNormal.y - jointS * objectNormal.z, jointS * objectNormal.y + jointC * objectNormal.z);
  objectNormal.xy = vec2(outC * objectNormal.x - outS * objectNormal.y, outS * objectNormal.x + outC * objectNormal.y);
  objectNormal.yz = vec2(limbC * objectNormal.y - limbS * objectNormal.z, limbS * objectNormal.y + limbC * objectNormal.z);
  objectNormal = bodyBend(objectNormal, twC, twS, bnC, bnS);`;
const UNIT_VERTEX = /* glsl */ `
  {
    // (A long gun's other forearm moved across to where it holds the gun: RIG.support.)
    if (isSupport) transformed.x += isLower * (blended ? aRig.z : 1.0) * (supportAt - ${f3(GUN_HANDS)}) * ${f3((GUN_HAND_L.x - GUN_HAND_R.x) / GUN_HANDS)};
    vec2 sp = spinY > 0.5 ? transformed.xz - aRig.zw : spinX > 0.5 ? transformed.yz - aRig.zw : transformed.xy - aRig.zw;
    sp = vec2(spinC * sp.x - spinS * sp.y, spinS * sp.x + spinC * sp.y) + aRig.zw;
    if (spinY > 0.5) transformed.xz = sp; else if (spinZ > 0.5) transformed.xy = sp; else if (spinX > 0.5) transformed.yz = sp;
    vec2 gyz = transformed.yz - aRig.zw;
    if (isGrip > 0.5) transformed.yz = aRig.zw + vec2(gripC * gyz.x - gripS * gyz.y, gripS * gyz.x + gripC * gyz.y);
    vec2 jyz = transformed.yz - aRig.xy;
    if (isLower > 0.5) transformed.yz = aRig.xy + vec2(jointC * jyz.x - jointS * jyz.y, jointS * jyz.x + jointC * jyz.y);
    vec2 oxy = transformed.xy - vec2(${(-SHOULDER_X).toFixed(3)}, aLimb.y);
    transformed.xy = vec2(${(-SHOULDER_X).toFixed(3)}, aLimb.y) + vec2(outC * oxy.x - outS * oxy.y, outS * oxy.x + outC * oxy.y);
    vec2 yz = transformed.yz - vec2(aLimb.y, 0.0);
    transformed.yz = vec2(aLimb.y, 0.0) + vec2(limbC * yz.x - limbS * yz.y, limbS * yz.x + limbC * yz.y);
    transformed = bodyBend(transformed - vec3(0.0, ${HIP.toFixed(2)}, 0.0), twC, twS, bnC, bnS) + vec3(0.0, ${HIP.toFixed(2)}, 0.0);
    transformed.y += abs(sin(beat)) * 0.03 * (aAnim.y > 1.5 ? 0.0 : aAnim.y);
  }`;

// The figures' material: the props' look (smooth-shaded, painted), the
// owner's colour on the team parts (the instance colour), each figure's
// skin, and the limbs swinging on the march (`time`: seconds).
// (`texture`: a painted texture (public/ path): sampled where a corner has
// texture coordinates, not where it has none (-1).)
// A figure's skin tone carrying which of its faces it has (0..FACE_VARIANTS-1):
// in the fine part of its blue, a thousandth of the tone at most (every
// per-figure attribute is in use: the GPU takes sixteen).
const FACE_CODE = 1024;
export function faceTone(skin: THREE.Color, face: number): THREE.Color {
  skin.b = (Math.floor(skin.b * FACE_CODE) + (Math.floor(face) % FACE_VARIANTS + 0.5) / FACE_VARIANTS) / FACE_CODE;
  return skin;
}
// How much smaller than a man a woman on foot is drawn.
export const WOMAN_SCALE = 0.93;
const textures = new Map<string, THREE.Texture>();
const textureOf = (path: string): THREE.Texture => {
  let map = textures.get(path);
  if (!map) {
    if (path === UNIT_SHEET) {
      // (The units' pixel sheet, drawn in code: its pixels kept hard close up, blended far off.)
      map = new THREE.DataTexture(unitSheet(), SHEET, SHEET, THREE.RGBAFormat);
      map.magFilter = THREE.NearestFilter;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.generateMipmaps = true;
      map.needsUpdate = true;
    } else map = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}${path}`);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    textures.set(path, map);
  }
  return map;
};
export function makeUnitMaterial(time: { value: number }, texture?: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  if (texture) mat.map = textureOf(texture);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIT_VERTEX_DECL}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${UNIT_NORMAL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${UNIT_VERTEX}`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        ${texture ? 'vTint = vec3(1.0);' : ''}
        #ifdef USE_INSTANCING_COLOR
          vec2 isTeamV = vec2(mod(aLimb.w, 2.0), mod(floor(aLimb.w / 2.0), 2.0)); // (team, skin: the flags)
          ${texture ? `// (Textured: the tint (the owner's colour, the skin's tone) apart, laid on where the texture's alpha says: the fragment shader.)
          vTint = mix(mix(vec3(1.0), aSkinTone.rgb, isTeamV.y), instanceColor.rgb, isTeamV.x);
          vColor.rgb = mix(color.rgb, vec3(1.0), isTeamV.y * (1.0 - isTeamV.x));`
    : 'vColor.rgb = mix(mix(color.rgb, aSkinTone.rgb, isTeamV.y), color.rgb * instanceColor.rgb, isTeamV.x);'}
          vColor.rgb *= 1.0 - 0.78 * aMore.z; // (burnt: a wreck)
        #endif`);
    // (A flat face's corners: no offset along the normal where the shadow map is looked up (the figures are not in it: no acne to keep off).)
    shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex
      .replace('transformNormalByInverseViewMatrix( transformedNormal, viewMatrix )', '(vFlatN > 0.5 ? vec3(0.0) : transformNormalByInverseViewMatrix( transformedNormal, viewMatrix ))'));
    // (A flat face's normal from how its points change across the screen,
    // as flatShading has it: the face's own, turned to the camera, as a
    // double-sided face's normal is.)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFlatN;')
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
        vec3 faceNormal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        vec3 normal = vFlatN > 0.5 ? faceNormal : normalize(vNormal) * faceDirection;
        vec3 nonPerturbedNormal = normal;`);
    // (A pixel's alpha: how much of the tint it takes; 0 its own colour (an eye's white, undyed cloth, a device's paint).)
    if (texture) {
      // (Each figure its own face of its civ's and sex's: so many along the sheet from the model's (FACE_VARIANTS), as its skin tone carries: faceTone.)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <uv_vertex>', `#include <uv_vertex>
        #if defined( USE_MAP ) && defined( USE_INSTANCING_COLOR )
          if (uv.x >= 0.0 && uv.y < ${(FACES_END / SHEET).toFixed(6)}) vMapUv.x += floor(fract(aSkinTone.b * ${FACE_CODE.toFixed(1)}) * ${FACE_VARIANTS.toFixed(1)}) * ${(FACE / SHEET).toFixed(6)};
        #endif`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <map_fragment>', `
        vec3 tint = vTint;
        #ifdef USE_MAP
          if (vMapUv.x >= 0.0) { vec4 texel = texture2D(map, vMapUv); diffuseColor.rgb *= texel.rgb; tint = mix(vec3(1.0), vTint, texel.a); }
        #endif
        diffuseColor.rgb *= tint;`);
    }
  };
  mat.customProgramCacheKey = () => (texture ? 'unit-figure-textured' : 'unit-figure');
  return mat;
}
// A model's corners shared between its faces (an indexed geometry): the
// vertex shader, which poses every corner, then runs about once a corner,
// not three times a face (a model's corners are about a quarter of its
// faces' three each). A flat face's corners lose their normal (0: the
// fragment shader takes the face's from the screen, as flatShading does),
// so they are shared with the faces round them; a smooth face (a barrel, a
// wheel) keeps its own.
export function shareCorners(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.index) return geo;
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  if (nor) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      n.crossVectors(b.sub(a), c.sub(a));
      if (n.lengthSq() < 1e-20) continue;
      n.normalize();
      let flat = true;
      for (let k = 0; k < 3 && flat; k++) flat = v.fromBufferAttribute(nor, i + k).dot(n) > 0.999;
      if (flat) for (let k = 0; k < 3; k++) nor.setXYZ(i + k, 0, 0, 0);
    }
  }
  const shared = mergeVertices(geo, 1e-6);
  shared.userData = geo.userData;
  return shared;
}
// A model's geometry made ready for `cap` instances (their gait and skin).
export function prepareUnitGeometry(geo: THREE.BufferGeometry, cap: number): THREE.BufferGeometry {
  geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  geo.setAttribute('aSkinTone', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  geo.setAttribute('aPose', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  geo.setAttribute('aMore', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
  return geo;
}

export class UnitView {
  readonly group = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly material: THREE.MeshStandardMaterial;
  private readonly shadowGeo = new THREE.CircleGeometry(0.5, 10).rotateX(-Math.PI / 2);
  private readonly shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  private readonly batches = new Map<string, Batch>();
  private frameNo = 0;
  // (Scratch values for drawing, made once.)
  private readonly scratch = {
    m: new THREE.Matrix4(), q: new THREE.Quaternion(), basis: new THREE.Matrix4(), scale: new THREE.Vector3(), x: new THREE.Vector3(), z: new THREE.Vector3(),
    color: new THREE.Color(), head: new THREE.Vector3(), tip: new THREE.Quaternion(), turned: new THREE.Quaternion(), lift3: new THREE.Vector3(), stepped: new THREE.Vector3(),
    euler: new THREE.Euler(), heading: new THREE.Vector3(), gap: new THREE.Vector3(), d: new THREE.Vector3(), want: new THREE.Vector3(),
  };
  private readonly shown = new Map<number, Shown>();
  private corpses: Corpse[] = [];
  readonly volleys: Volleys;
  readonly size: number; // a figure's height, world units
  private now = 0; // the time of the frame drawn last (seconds)
  private readonly frustum = new THREE.Frustum();
  private readonly projView = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();

  constructor(private readonly env: UnitViewEnv, private readonly makeFlag: (u: ShownUnit) => Billboard) {
    this.size = FIGURE * env.step;
    this.material = makeUnitMaterial(this.time);
    this.volleys = new Volleys(this.size);
    this.group.add(this.volleys.lines);
  }

  // The units to show now (those in sight). A unit on a new tile marches
  // there (after its fight, if it is fighting); one gone is taken away (once
  // its fight is over).
  sync(units: readonly ShownUnit[], now: number): void {
    for (const s of this.shown.values()) s.seen = false;
    // (Units sharing a tile stand apart: the first in the middle.)
    const onTile = new Map<number, number>();
    for (const u of units) {
      const k = onTile.get(u.tile) ?? 0;
      onTile.set(u.tile, k + 1);
      let s = this.shown.get(u.id);
      if (s && s.unit.color !== u.color) s.clean = false;
      if (!s || s.unit.type !== u.type || s.unit.civ !== u.civ || s.unit.suffrage !== u.suffrage) {
        if (s) this.drop(s);
        s = this.add(u, k);
      } else if (s.unit.tile !== u.tile) {
        // (Embarking or landing: its figures become its boat, or come back out.)
        const swap = (s.unit.embarked ?? false) !== (u.embarked ?? false);
        s.unit = u;
        if (swap) this.dress(s, false);
        s.k = k;
        // (Along the tiles it stepped through, if they lead here; else straight.)
        if (s.route[s.route.length - 1] !== u.tile) s.route = [u.tile];
        // (Already marching: it goes on along the route as it gets there.)
        // (It won its fight and takes the ground: it goes on from where it fought, not back to where it stood first.)
        if (s.fight) { s.fight.advance = true; this.marchOn(s, s.fight.at.clone(), s.fight.t0 + durOf(s.fight.attack)); }
        else if (!s.march) this.marchOn(s, s.dir.clone(), now);
      } else {
        const hurt = s.unit.hp !== u.hp, dug = (s.unit.fortified ?? false) !== (u.fortified ?? false);
        s.unit = u;
        if (hurt || s.k !== k) { s.k = k; if (!s.march && !s.fight) this.settle(s, k); }
        else if (dug && !s.march && !s.fight) this.layout(s);
      }
      // (Its flag anew: it shows the unit's health and whether it is selected.)
      // (Where the old one stood: it is moved only when the unit is.)
      const was = s.flag;
      s.flag = this.makeFlag(u);
      s.flag.position.copy(was.position);
      was.dispose();
      s.seen = true;
    }
    for (const s of this.shown.values()) {
      if (s.seen) continue;
      if (s.fight) { s.gone = true; s.flag.visible = false; } else this.drop(s);
    }
  }

  // The tile a unit is shown on (undefined: not shown), and whether it is on the march or fighting (or cheering after).
  tileOf(id: number): number | undefined { return this.shown.get(id)?.unit.tile; }
  // (In a fight, or just out of one: its attack still playing.)
  inFight(id: number): boolean { const s = this.shown.get(id); return !!s && (s.fight !== null || s.after !== null); }
  busy(id: number): boolean { const s = this.shown.get(id); return !!s && (s.march !== null || s.route.length > 0 || s.fight !== null || s.after !== null); }

  // A unit steps from one tile to the next (game.ts onStep): it will march
  // through it on its way (sync, as its new tile shows).
  step(id: number, from: number, to: number): void {
    const s = this.shown.get(id);
    if (!s) return;
    // (A step not on from where its route ends (or it stands) starts the route anew.)
    if ((s.route[s.route.length - 1] ?? s.unit.tile) !== from) s.route = [];
    s.route.push(to);
  }
  // On to the next tile of its route from `from` (a spot), from `t0`: the
  // middle of a tile on the way, its own spot on its last.
  private marchOn(s: Shown, from: THREE.Vector3, t0: number): void {
    const t = s.route.shift()!;
    const to = s.route.length ? this.env.center(t).clone() : this.spot(s.unit, s.k, s.forward).dir;
    s.march = { from, to, t0, dur: Math.max(MARCH_MIN, (MARCH * from.angleTo(to)) / this.env.step) };
  }

  // Turns a unit shown to face a tile (and stands it there anew).
  turnTo(id: number, tile: number): void {
    const s = this.shown.get(id);
    if (!s || s.fight) return;
    this.face(s, this.env.center(tile).clone().sub(s.dir));
    for (const f of s.figures) f.fresh = true;
    this.settle(s, s.k);
  }

  // A fight: the attacker charges at the tile (or, ranged, looses arrows at
  // it); every unit shown there strikes back where it stands. (Call before
  // the sync that follows it: the fallen are still shown.)
  fight(attacker: number, tile: number, style: AttackStyle, now: number, result?: FightResult): void {
    const a = this.shown.get(attacker), chosen = munitionOf(a?.unit.type) ?? (style === 'sortie' ? sortieOf(a?.unit.type) : PLAYS[style]);
    // (A sortie lasts as its way is long.)
    const play = a && chosen.fly && !chosen.arc ? this.sortie(chosen, a.dir.angleTo(this.env.center(tile))) : chosen;
    const defenders = [...this.shown.values()].filter((s) => s.unit.tile === tile && s !== a && !s.gone); // (not one already gone, shown till its fight is over)
    // (The unit the rules say defended, if it is shown and not already gone;
    // it fights with the rest even when it is not found on the tile by its
    // own, as a ship struck in port is not: without a fight of its own the
    // lines below had nothing to write to, and the turn stopped there.)
    const named = result ? this.shown.get(result.defender) : undefined;
    if (named && !named.gone && named !== a && !defenders.includes(named)) defenders.push(named);
    const main = (named && !named.gone && named !== a ? named : undefined) ?? defenders[0];
    const at = main?.dir.clone() ?? this.env.center(tile).clone();
    // (The defenders turned to the attacker first: the attackers' figures go where theirs then stand.)
    // (Who wins: the attacker if the defender is destroyed and it is not; the defenders if it is.)
    const aWins = result !== undefined && result.defenderHp <= 0 && result.attackerHp > 0, dWins = result !== undefined && result.attackerHp <= 0;
    for (const d of defenders) {
      this.startFight(d, a?.dir.clone() ?? at, defendPlay(play, d.unit.type), now, play, 'defender', dWins);
      if (a) { this.faceFoe(d, a.dir.clone().sub(d.dir)); this.layout(d); }
    }
    if (a) this.startFight(a, at, play, now, play, 'attacker', aWins);
    // (What met it on its way, told just before: cover.)
    const met = this.covers.get(attacker);
    this.covers.delete(attacker);
    if (a && met && play.fly && !play.arc) this.meet(a, met.fighter, met.guns, now);
    // (A missile or a bomb: off its launcher, the weapon alone from here on.)
    if (a && play.arc) for (const g of a.figures) { g.variant = IN_FLIGHT; delete (g as { keys?: unknown }).keys; }
    if (a && !main) a.fight!.reach = UNDEFENDED_CHARGE;
    if (a && main) { a.fight!.enemy = main.figures; main.fight!.enemy = a.figures; }
    // (An assault by fire answered by a defender that can't fire back: it charges the gun line once that has halted.)
    if (a && main && play.answered && !returnFire(main.unit.type) && falls(main.unit.type) && !main.unit.embarked && !a.unit.embarked) main.fight!.counter = a;
    const melee = a !== undefined && main !== undefined && play.close === true && !a.unit.embarked && !main.unit.embarked;
    if (melee) this.pairUp(a, main);
    if (result && a) this.doom(a, result.attackerHp, play, 'attacker', now);
    if (result && main) this.doom(main, result.defenderHp, play, 'defender', now);
    if (melee) { this.struck(a, main); this.struck(main, a); }
    if (a) this.env.heard?.({
      attacker: a.unit.type, defender: main?.unit.type ?? null, style, dur: durOf(play), go: play.go, strike: play.strike, close: melee,
      attackerFalls: result !== undefined && result.attackerHp <= 0, defenderFalls: result !== undefined && result.defenderHp <= 0,
    }, tile);
  }

  // An aircraft on its way to strike `tile` met by what guards it (game.ts onCover; told before its strike, fight):
  // the fighter that goes up to it, the guns that fire on it. Brought down (`down`), its flight is shown here, as far
  // as it gets: it falls short of its target, burning, and its wreck lies where it struck the ground.
  private readonly covers = new Map<number, { fighter: number | null; guns: number[] }>();
  cover(attacker: number, tile: number, fighter: number | null, guns: readonly number[], down: boolean, now: number): void {
    const a = this.shown.get(attacker);
    if (!a) return;
    if (!down) { this.covers.set(attacker, { fighter, guns: [...guns] }); return; }
    const at = this.env.center(tile).clone(), play = this.sortie({ ...PLAYS.sortie, dive: 0, shots: [] }, a.dir.angleTo(at));
    this.startFight(a, at, play, now, play, 'attacker', false);
    a.fight!.down = play.go[1] * DOWN_AT;
    // (A missile or a bomb: off its launcher, the weapon alone.)
    if (munitionOf(a.unit.type)) for (const g of a.figures) { g.variant = IN_FLIGHT; delete (g as { keys?: unknown }).keys; }
    this.meet(a, fighter, guns, now);
  }
  private meet(a: Shown, fighter: number | null, guns: readonly number[], now: number): void {
    const f = a.fight!, over = f.play.go[1];
    f.flak = guns.map((id) => this.shown.get(id)).filter((g): g is Shown => g !== undefined && !g.gone);
    const up = fighter === null ? undefined : this.shown.get(fighter);
    if (!up || up.gone) return;
    // (The fighter flies to where the aircraft will be, to be there as it is; then round and home, as any sortie.)
    const where = this.flight(f, over * MEET_AT), play = this.sortie({ ...PLAYS.sortie, dive: 0, shots: [] }, Math.max(this.env.step * 0.5, up.dir.angleTo(where)));
    const timed = { ...play, dur: Math.max(2, (over * MEET_AT * durOf(f.play)) / play.go[1]) };
    this.startFight(up, where, timed, now, timed, 'attacker', false);
    up.fight!.prey = a;
  }

  private startFight(s: Shown, at: THREE.Vector3, play: Play, now: number, attack: Play, side: 'attacker' | 'defender', won: boolean): void {
    const home = s.fight?.home ?? s.dir.clone();
    s.fight = { at, home, t0: now, play, fired: 0, attack, side, won, enemy: [], reach: CHARGE, counter: null };
    s.after = null;
    s.march = null;
    for (const f of s.figures) Object.assign(f, unfought());
  }

  // A melee: each of the attacker's figures paired with one of the
  // defender's (duel.ts, on the plane where the attacker stands), to go at.
  private pairUp(a: Shown, d: Shown): void {
    const c = a.dir, fwd = d.dir.clone().sub(c), size = this.size;
    fwd.addScaledVector(c, -fwd.dot(c)).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, c).normalize();
    const flat = (v: THREE.Vector3): P2 => { const w = v.clone().sub(c); return { x: w.dot(right) / size, z: w.dot(fwd) / size }; };
    // (The defenders where they are going to stand, turned to the attacker.)
    const duels = pairUp(a.figures.map((f) => flat(f.up)), d.figures.map((f) => flat(f.at)), a.unit.type, d.unit.type, mulberry32(a.unit.id * 31 + d.unit.id));
    duels.forEach((duel, i) => {
      const f = a.figures[i]!, foe = d.figures[duel.foe]!;
      f.home = f.up.clone();
      f.goal = c.clone().addScaledVector(right, duel.to.x * size).addScaledVector(fwd, duel.to.z * size).normalize();
      f.foe = foe.at.clone();
      f.foeFig = foe;
      f.reach = f.goal.clone();
      f.gap = f.goal.distanceTo(foe.at);
      f.delay = duel.delay;
      f.curve = duel.curve;
      if (!foe.foeFig) foe.foeFig = f;
      if (!foe.foe) { foe.foe = f.goal.clone(); foe.beat = f.phase / (Math.PI * 2) + 0.5; }
    });
  }

  // In a melee, each of a unit's figures doomed to fall falls as the blow
  // of the enemy figure at grips with it lands (if that one is still on
  // its feet then): its own foe, or for a defender whoever came at it.
  private struck(s: Shown, enemy: Shown): void {
    const f = s.fight!, e = enemy.fight!, dur = durOf(f.attack);
    for (const g of s.figures) {
      if (!Number.isFinite(g.fall)) continue;
      const k = f.side === 'attacker' ? g.foeFig : enemy.figures.find((h) => h.foeFig === g) ?? null;
      if (!k) continue;
      const from = e.t0 + (e.side === 'attacker' ? e.play.go[1] + k.delay : e.play.strike[0]) * dur, until = e.t0 + (e.side === 'attacker' ? e.play.back : e.play.strike[1]) * dur;
      const land = nextBlow(Math.max(g.fall - 0.25, from + 0.3), from, k.beat ?? k.phase / (Math.PI * 2));
      if (land < k.fall && land < until) g.fall = land;
    }
  }

  // The figures a fight costs a unit, left with `hp` (all, if none), fall
  // as it goes on (the last of the formation: those it loses).
  private doom(s: Shown, hp: number, attack: Play, side: 'attacker' | 'defender', now: number): void {
    const look = UNIT_LOOK[s.unit.type], rand = mulberry32(s.unit.id * 13 + Math.floor(now * 10));
    const keep = hp <= 0 ? 0 : look.party === 'formation' && !s.unit.embarked ? figuresFor(hp, look.count) : s.figures.length;
    // (Shot at, a figure falls as the shot aimed at it lands (fighting());
    // failing that, as the fight ends.)
    // (Struck by a missile or a bomb: they fall as it bursts.)
    s.figures.forEach((f, i) => { if (i >= keep) f.fall = now + (attack.close ? fallShare(attack, side, rand()) : attack.arc && side === 'defender' ? attack.go[1] + 0.02 : 0.97) * durOf(attack); });
  }

  // Every frame: marching and fighting units move on, and every figure is
  // drawn where it stands. `pxPerUnit`: screen pixels per world unit at
  // distance 1 (figures too small to see are not drawn).
  // (Each figure keeps its instances from frame to frame (Slots): only those
  // that change are written and sent to the GPU. A unit seen too small to
  // make out stands still (far), so once drawn so it is left as it is
  // (Shown.clean); a ship or machine rides the swell or smokes, never still.
  // One at rest, not seen close, is posed only every POSE_EVERY.)
  update(now: number, camera: THREE.Camera, pxPerUnit: number): void {
    const dt = Math.max(0, Math.min(0.1, now - this.now));
    this.time.value = now;
    this.now = now;
    const stamp = ++this.frameNo;
    this.frustum.setFromProjectionMatrix(this.projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const w = this.scratch;
    for (const s of this.shown.values()) {
      if (s.fight) this.fighting(s, now, dt);
      else if (s.march && now >= s.march.t0) {
        const t = Math.min(1, (now - s.march.t0) / s.march.dur);
        s.dir.copy(s.march.from).lerp(s.march.to, t).normalize();
        this.face(s, w.heading.copy(s.march.to).sub(s.march.from));
        if (t >= 1) {
          if (s.route.length) this.marchOn(s, s.march.to.clone(), s.march.t0 + s.march.dur);
          else { s.march = null; this.settle(s, s.k); }
        } else this.layout(s);
      }
      if (!this.shown.has(s.unit.id)) continue;
      // (The ground under its flag sampled again only when it has moved.)
      if (!s.flagAt.equals(s.dir)) {
        const ground = this.env.ground(s.dir);
        s.flagAt.copy(s.dir);
        s.flag.position.copy(s.dir).multiplyScalar(1 + Math.max(ground.ground, ground.water) + FLAG_LIFT * this.size);
      }
      // (Out of sight, behind the globe or off the screen: neither drawn nor
      // moved, unless it is on its way somewhere or fighting. So too one
      // seen too small to make out (FAR_PX): its figures stand as they are.)
      const seen = s.dir.dot(camera.position) > HORIZON && this.frustum.intersectsSphere(this.sphere.set(s.flag.position, SEEN_REACH * this.size));
      s.flag.visible = seen && !s.gone;
      const px = seen ? (this.size * pxPerUnit) / camera.position.distanceTo(s.flag.position) : 0;
      s.far = px < FAR_PX && !s.fight && !s.after && !s.march;
      if (!s.far && (seen || s.fight || s.march)) this.stride(s, now, dt);
      if (px < MIN_PX) continue;
      // (Close enough to be seen in detail: its people in their finer bodies.)
      s.near = px >= NEAR_PX;
      s.tiny = px < TINY_PX;
      this.draw(s, now, stamp);
    }
    // (The dead, until they have sunk away.)
    this.corpses = this.corpses.filter((c) => this.gone(c, now) < 1);
    for (const c of this.corpses) this.drawCorpse(c, now, stamp);
    // (Instances no longer drawn given up: each batch's last moved into the gap.)
    for (const b of this.batches.values()) {
      for (let i = b.owners.length - 1; i >= 0; i--) if (b.owners[i]!.stamp !== stamp) b.release(i);
      b.send();
    }
    this.volleys.update(now);
  }

  // A unit's figures drawn: each in its instances (held from frame to
  // frame), written anew unless they still hold good.
  private draw(s: Shown, now: number, stamp: number): void {
    const w = this.scratch, wreck = wreckOf(s.unit);
    const machine = isMachine(s.unit.type), still = s.far && !wreck;
    // (At rest, not seen close: posed afresh only every POSE_EVERY seconds, its stir too slight to show between.)
    const keep = s.clean && ((still && s.posedFar) || (!still && !s.near && now - s.posed < POSE_EVERY && this.atRest(s)));
    let strike = 0, colored = false;
    for (const f of s.figures) {
      if (s.spent) continue; // (a missile that has struck: gone)
      const key = this.key(s, f), hairKey = f.hair >= 0 && !s.tiny ? (f.hairKey ??= `hair|${f.hair}`) : null;
      let fresh = this.hold(f.slots.body, key, stamp);
      if (hairKey) fresh = this.hold(f.slots.hair, hairKey, stamp) || fresh;
      fresh = this.hold(f.slots.shadow, SHADOW, stamp) || fresh;
      if (keep && !fresh) continue;
      if (!colored) { colored = true; w.color.set(s.unit.color); strike = this.pose(s, now).strike; }
      const { m, q, basis, scale, x, z, tip, turned, lift3, stepped, head } = w;
      const [lift, back] = headOffset(s.unit.type, f.variant), walk = walkOf(f.speed);
      // (Model axes: x = up × forward, y up, z forward; struck down, tipped over.)
      x.crossVectors(f.up, f.head).normalize();
      z.crossVectors(x, f.up).normalize();
      q.setFromRotationMatrix(basis.makeBasis(x, f.up, z));
      // (People and horses posed as they act (unitAnim.ts); struck down,
      // falling. A rider's body doesn't bend: he sits his horse.)
      const body = falls(s.unit.type) && !s.unit.embarked, horse = rides(s.unit.type, f.variant), beat = f.beat ?? f.phase / (Math.PI * 2);
      let at = f.pos, legs = walk, arm = strike, bends: Bends = FLAT, char = 0;
      turned.copy(q);
      if (body && now > f.fall) {
        turned.multiply(deathTurn(tip, now - f.fall, beat, horse));
        const fold = deathBend(now - f.fall, beat);
        legs = deathLegs(now - f.fall, horse); arm = 3 + fold.arm; bends = horse ? FLAT : [fold.bend, 0, fold.crouch, 0.6, fold.aim, 1, 0.4, 0, 0];
        if (!horse) at = stepped.copy(f.pos).addScaledVector(f.up, -dropOf(fold.crouch) * this.size);
      } else if (body && s.far) {
        // (Too small to make out: standing as it would, no breath nor fidget.)
        legs = walk; arm = strike;
      } else if (body) {
        const p = poseOf(this.cue(s, f, now), now, f.phase, beat, walk, horse, whirls(s.unit.type), s.unit.fortified === true && !s.march, bowman(s.unit.type), s.march ? null : s.unit.work ?? null);
        turned.multiply(poseTurn(tip, p));
        // (Crouched, lower: the legs fold under it.)
        const [ry, rz] = rearShift(p);
        at = stepped.copy(f.pos).addScaledVector(z, (p.lunge + rz) * this.size).addScaledVector(f.up, (p.rise + ry - dropOf(p.crouch)) * this.size);
        // (Walking to its place while it acts: its legs walk.)
        legs = p.walk === 0 && walk > 0.3 ? walk : legsOf(p); arm = armOf(p); bends = horse ? [0, 0, 0, p.elbow, p.aim, p.aimed, p.guard, p.draw, p.out] : [p.bend, p.twist, p.crouch, p.elbow, p.aim, p.aimed, p.guard, p.draw, p.out];
      } else if (wreck) {
        // (A machine: its recoil, the swell or the ground under it; struck, a burning wreck.)
        const mp = machinePose(wreck === 'sea', now - f.shot, now, f.phase, f.speed, now > f.fall ? now - f.fall : -1);
        turned.multiply(tip.setFromEuler(w.euler.set(mp.pitch, 0, mp.roll, 'YXZ')));
        at = stepped.copy(f.pos).addScaledVector(z, -mp.back * this.size).addScaledVector(f.up, -mp.drop * this.size);
        char = mp.char;
        arm = flingOf(now - f.shot); // (an engine's throwing arm, if it has one)
        if (now > f.fall) f.smoke = this.volleys.burn(at, now, f.smoke, wreck === 'sea', f.phase);
      } else if (s.pitch) {
        // (A missile or a bomb in flight: its nose the way it goes, up as it climbs, down as it falls.)
        turned.multiply(tip.setFromEuler(w.euler.set(-s.pitch, 0, 0, 'YXZ')));
      }
      // (An aircraft in flight: its nose down as it dives and up as it pulls out, its wings leant into its turn.)
      if (s.tilt) turned.multiply(tip.setFromEuler(w.euler.set(-s.tilt[0], 0, s.tilt[1], 'YXZ')));
      // (A woman on foot a little smaller, her hair with her.)
      const tall = f.female && !horse && lift === 0 && back === 0 ? WOMAN_SCALE : 1;
      this.put(f.slots.body, at, w.color, f.gait, f.skin, legs, arm, bends, char, tall);
      if (hairKey) this.put(f.slots.hair, head.copy(at).add(lift3.set(0, lift * this.size, back * this.size).applyQuaternion(turned)), f.hairColor, f.gait, f.skin, legs, 0, bends, 0, tall);
      // Its shadow: a soft disc on the ground under it (longer under a horse).
      // (On the ground under it, however high it flies: smaller the higher.)
      const high = 1 / (1 + 0.5 * s.alt);
      m.compose(stepped.copy(f.pos).addScaledVector(f.up, (0.002 - s.alt) * this.size), q, scale.set(this.size * high * (machine ? 0.8 : 0.42), 1, this.size * high * (machine ? 1.4 : horse ? 0.95 : 0.42)));
      f.slots.shadow.b!.matrix(f.slots.shadow.i, m);
    }
    if (!keep) { s.clean = true; s.posed = now; s.posedFar = still; }
  }
  // A unit standing at rest: not fighting nor marching, each of its
  // figures stood at its place, still, turned as it means to face.
  private atRest(s: Shown): boolean {
    if (s.fight || s.after || s.march) return false;
    for (const f of s.figures) if (!f.still || f.turning || f.vel.x !== 0 || f.vel.y !== 0 || f.vel.z !== 0) return false;
    return true;
  }

  // A corpse drawn: sinking away (a wreck burning first).
  private drawCorpse(c: Corpse, now: number, stamp: number): void {
    const w = this.scratch, { q, basis, x, z, tip, turned, lift3, stepped, head } = w;
    this.hold(c.slots.body, c.key, stamp);
    if (c.hair >= 0) this.hold(c.slots.hair, `hair|${c.hair}`, stamp);
    const since = now - c.fall, fold = deathBend(since, c.beat);
    x.crossVectors(c.up, c.face).normalize();
    z.crossVectors(x, c.up).normalize();
    q.setFromRotationMatrix(basis.makeBasis(x, c.up, z));
    turned.copy(q).multiply(deathTurn(tip, since, c.beat, c.horse));
    if (c.wreck) {
      // (A wreck: burning, then sunk away.)
      const mp = machinePose(c.wreck === 'sea', -1, now, c.phase, 0, since);
      q.multiply(tip.setFromEuler(w.euler.set(mp.pitch, 0, mp.roll, 'YXZ')));
      turned.copy(q);
      const at = stepped.copy(c.pos).addScaledVector(c.up, -(mp.drop + 0.6 * this.gone(c, now)) * this.size);
      this.put(c.slots.body, at, c.color, 0, c.skin, 0, 0, FLAT, 1);
      if (this.gone(c, now) < 0.5) c.smoke = this.volleys.burn(at, now, c.smoke, c.wreck === 'sea', c.phase);
      return;
    }
    const at = stepped.copy(c.pos).addScaledVector(c.up, -0.5 * this.size * sunk(since)), bends: Bends = c.horse ? FLAT : [fold.bend, 0, fold.crouch, 0.6, fold.aim, 1, 0.4, 0, 0];
    this.put(c.slots.body, at, c.color, c.phase, c.skin, deathLegs(since, c.horse), 3 + fold.arm, bends, 0);
    if (c.hair >= 0) this.put(c.slots.hair, head.copy(at).add(lift3.set(0, c.lift[0] * this.size, c.lift[1] * this.size).applyQuaternion(turned)), c.hairColor, c.phase, c.skin, 3, 0, bends, 0);
  }

  // A figure's instance in the batch of model `key`, held this frame: kept
  // if it already has one there (true if it is new, to be written).
  private hold(slot: Slot, key: string, stamp: number): boolean {
    slot.stamp = stamp;
    if (slot.b && slot.b.key === key) return false;
    if (slot.b) slot.b.release(slot.i);
    this.batch(key).take(slot);
    return true;
  }
  // An instance written: where it stands and how it is turned (`turned`,
  // the scratch quaternion), its colour, its legs' beat, skin and pose.
  private put(slot: Slot, pos: THREE.Vector3, c: THREE.Color, gait: number, skin: THREE.Color, walk: number, strike: number, body: Bends, char: number, tall = 1): void {
    const w = this.scratch;
    slot.b!.write(slot.i, w.m.compose(pos, w.turned, w.scale.setScalar(this.size * tall)), c, gait, skin, walk, strike, body, char);
  }

  // A fight going on, as its play says: out, striking, back home; its
  // shots loosed on time. Over, the fallen leave.
  private fighting(s: Shown, now: number, dt: number): void {
    const f = s.fight!, t = (now - f.t0) / durOf(f.attack);
    if (t >= 1) {
      s.fight = null;
      s.after = f;
      s.alt = 0;
      s.pitch = 0;
      s.tilt = undefined;
      // (Struck and still here, as on the Units page, where nothing is spent: back on its launcher.)
      if (s.spent && !s.gone) { s.spent = false; for (const g of s.figures) { g.variant = 0; delete (g as { keys?: unknown }).keys; } }
      // (The fallen stay where they lie.)
      const wreck = wreckOf(s.unit);
      if ((falls(s.unit.type) && !s.unit.embarked) || wreck) {
        for (const g of s.figures) {
          if (g.fall > now) continue;
          const [lift, back] = headOffset(s.unit.type, g.variant);
          this.corpses.push({ slots: slotsOf(), wreck: falls(s.unit.type) && !s.unit.embarked ? null : wreck, smoke: g.smoke, key: this.key(s, g), hair: g.hair, hairColor: g.hairColor, skin: g.skin, phase: g.phase, color: new THREE.Color(s.unit.color), pos: g.pos.clone(), up: g.up.clone(),
            face: g.head.clone(), fall: g.fall, beat: g.beat ?? g.phase / (Math.PI * 2), horse: rides(s.unit.type, g.variant), lift: [lift, back] });
        }
      }
      for (const g of s.figures) Object.assign(g, unfought());
      if (s.gone) { this.drop(s); return; }
      s.dir.copy(f.advance ? f.at : f.home);
      s.laid = null; // (each walks back to its place from wherever the fight left it)
      if (!s.march) this.settle(s, s.k);
      return;
    }
    const p = f.play, { out, back } = playAt(p, t);
    if (p.arc) {
      // Up, over and down to the ground at the target; its nose along its path; a trail behind it; and where it lands, the burst.
      const fly = p.fly ?? 0, across = Math.max(1e-9, f.home.angleTo(f.at));
      s.alt = fly * 4 * out * (1 - out);
      s.pitch = Math.atan2(fly * this.size * 4 * (1 - 2 * out), across);
      if (!s.spent && out > 0.02 && out < 1) for (const g of s.figures) g.smoke = this.volleys.trail(g.pos, now, g.smoke);
      if (!s.spent && t >= p.go[1]) {
        s.spent = true;
        const h = this.env.ground(f.at);
        const where = f.at.clone().normalize().multiplyScalar(1 + Math.max(h.ground, h.water)), nuke = unitDef(s.unit.type).nuke;
        if (nuke) { this.volleys.mushroom(where, now, this.env.step / this.size, nuke); this.env.blast?.(where, nuke); } else this.volleys.burst(where, now, 1);
      }
    } else if (p.fly) {
      s.alt = this.height(p, t);
      const aim = (g: Figure): THREE.Vector3 => g.pos.clone();
      // (The guns under it open up as it comes over: tracers up at it, their shells bursting round it.)
      if (f.flak && !f.flakFired && t > p.go[1] * FLAK_AT && s.figures[0]) {
        f.flakFired = true;
        const mark = aim(s.figures[0]);
        for (const [i, gun] of f.flak.entries()) (this.volleys.by = gun.unit.type, this.volleys).loose(gun.figures.map((g) => g.pos.clone().addScaledVector(g.up, 0.7 * this.size)), mark, this.size * 1.5, now + 0.05 * i, 31 * i + s.unit.id, 'bullet', [], mark.length());
        for (let k = 0; k < 3 + 2 * f.flak.length; k++) {
          const r = (n: number): number => frac(Math.sin((k + 1) * 12.9898 * n + s.unit.id) * 43758.5453) - 0.5;
          this.volleys.flak(mark.clone().add(new THREE.Vector3(r(1), r(2), r(3)).multiplyScalar(3 * this.size)), now + 0.12 + 0.11 * k);
        }
      }
      // (A fighter up to meet an aircraft: its guns on it as they close.)
      if (f.prey && !f.preyFired && t > p.go[1] - 0.07 && f.prey.figures[0]) {
        f.preyFired = true;
        const mark = aim(f.prey.figures[0]);
        this.volleys.by = s.unit.type;
        for (let k = 0; k < 3; k++) this.volleys.loose(s.figures.map((g) => g.pos.clone()), mark, this.size, now + 0.09 * k, 17 * k + s.unit.id, 'bullet', [], mark.length());
        this.volleys.flak(mark, now + 0.25);
      }
      // (Brought down: it falls, burning, nose first, and strikes the ground short of its target.)
      if (f.down !== undefined && t > f.down) {
        const fall = Math.min(1, (t - f.down) / FALL_SPAN);
        s.alt *= 1 - fall * fall;
        for (const g of s.figures) g.smoke = this.volleys.burn(g.pos, now, g.smoke, false, g.phase);
        if (fall >= 1 && !s.spent) {
          s.spent = true;
          const h = this.env.ground(s.dir);
          this.volleys.burst(s.dir.clone().multiplyScalar(1 + Math.max(h.ground, h.water)), now, 1);
          for (const g of s.figures) g.fall = now;
          f.t0 = now - durOf(f.attack); // (its flight is over)
        }
      }
    }
    else s.alt = 0;
    // (Its counter-charge: from here it fights as an attacker closing in, each figure at one of the gun line's.)
    const foe = f.counter;
    if (foe && t >= COUNTER.go[0] && foe.fight) {
      f.counter = null;
      Object.assign(f, { side: 'attacker', play: COUNTER, attack: COUNTER });
      this.pairUp(s, foe);
      this.struck(foe, s);
    }
    this.retarget(s, now);
    if (f.side === 'defender' && f.attack.close && t > f.play.strike[0] + 0.03 && t < f.play.strike[1]) this.join(s, now);
    if (s.figures.some((g) => g.goal)) this.duel(s, t, dt);
    else {
      if (p.fly && !p.arc) {
        // (An aircraft flies: out over its target, round beyond it and home, its nose always along its way.)
        const e = 0.008, before = this.flight(f, Math.max(0, t - e)), here = this.flight(f, t), after = this.flight(f, Math.min(1, t + e));
        s.dir.copy(here);
        this.face(s, after.clone().sub(before));
        // (Its nose along its way up and down; its wings leant into the turn it is making.)
        const was = here.clone().sub(before), will = after.clone().sub(here), turn = Math.atan2(was.clone().cross(will).dot(here), was.dot(will));
        const lean = Math.max(-LEAN_MOST, Math.min(LEAN_MOST, LEAN * turn)), had = s.tilt?.[1] ?? 0;
        const climb = Math.atan2((this.height(p, Math.min(1, t + e)) - this.height(p, Math.max(0, t - e))) * this.size, Math.max(1e-9, before.angleTo(after)));
        const falling = f.down !== undefined && t > f.down ? Math.min(1, (t - f.down) / FALL_SPAN) : 0;
        s.tilt = [t < CLIMB || t > 1 - CLIMB ? 0 : falling ? -0.9 * falling : climb, falling ? had + 4 * dt : had + (lean - had) * Math.min(1, LEAN_RATE * dt)];
      } else {
        s.dir.copy(f.home).lerp(f.at, f.reach * p.charge * out).normalize();
        if (back) this.face(s, f.home.clone().sub(f.at)); else this.faceFoe(s, f.at.clone().sub(f.home));
      }
      this.layout(s);
      // (Each turned to whoever comes at it.)
      for (const g of s.figures) g.face = g.foeFig ? this.tangent(g.up, g.foeFig.up.clone().sub(g.up)) : g.foe ? this.tangent(g.up, g.foe.clone().sub(g.up)) : null;
    }
    const shot = p.shots[f.fired];
    if (shot && t > shot.t) {
      f.fired++;
      // (Shooting, not coming on: the enemy's figures doomed to fall by this
      // shot (theirs shared out among the shots) are each aimed at, and
      // fall as it lands.)
      const marks = !f.attack.close ? f.enemy.filter((g) => Number.isFinite(g.fall)).sort((x, y) => x.fall - y.fall) : [];
      const n = p.shots.length, mine = marks.filter((_, k) => Math.floor((k * n) / marks.length) === f.fired - 1);
      const shooters = s.figures.map((_, i) => i).filter((i) => s.figures[i]!.fall > now);
      const aims: (THREE.Vector3 | null)[] = s.figures.map(() => null);
      mine.forEach((g, k) => { const i = shooters[k % Math.max(1, shooters.length)]; if (i !== undefined) aims[i] = g.pos.clone().addScaledVector(g.up, 0.45 * this.size); });
      // (At close quarters (gunmen firing at whoever has come at them): each at its own foe, point-blank.)
      // (Or a foe that has come close: a charge against a gun line.)
      s.figures.forEach((g, i) => { const e = g.foeFig; if (!aims[i] && e && e.fall > now && (f.attack.close || e.up.distanceTo(g.up) < 2.5 * this.size)) aims[i] = e.pos.clone().addScaledVector(e.up, 0.45 * this.size); });
      // (From the air: at the ground under it, and from under the aircraft, not over it.)
      // (A machine's shot leaves its muzzle: unitModels.ts muzzleOf.)
      const aloft = s.alt > 0, h = aloft ? this.env.ground(f.at) : null, muzzle = s.unit.embarked ? null : muzzleOf(s.unit.type);
      this.volleys.by = s.unit.type;
      const { fire, land } = this.volleys.loose(s.figures.map((g) => (muzzle && !aloft ? g.pos.clone().addScaledVector(g.up, muzzle[0] * this.size).addScaledVector(g.head, muzzle[1] * this.size) : g.pos.clone().addScaledVector(g.up, (aloft ? 0.15 : 0.75) * this.size))), f.at, this.env.step * 0.12, now, f.fired * 7 + s.unit.id, shot.kind, aims,
        h ? f.at.length() * (1 + Math.max(h.ground, h.water)) : undefined, muzzle !== null && !aloft);
      s.figures.forEach((g, i) => { if (g.fall > now) g.shot = fire[i] ?? now; });
      mine.forEach((g, k) => { const i = shooters[k % Math.max(1, shooters.length)]; const t = i === undefined ? undefined : land[i]; if (t !== undefined) g.fall = t; });
    }
  }

  // A melee's attacking figures, `t` into the fight: each out to its goal
  // (or as far as it got before it fell), facing it, then its foe, then
  // turned about to go home.
  // (Turned to a new foe, it walks over to it.)
  private duel(s: Shown, t: number, dt: number): void {
    const p = s.fight!.play, afloat = this.afloat(s.unit), d = new THREE.Vector3(), side = new THREE.Vector3(), now = this.now;
    for (const f of s.figures) {
      if (!f.goal || !f.home) continue;
      const reach = f.reach ?? f.goal;
      if (now < f.fall) {
        d.copy(f.goal).sub(reach);
        const len = d.length(), step = SHUFFLE * this.size * dt;
        if (len > step) reach.addScaledVector(d, step / len); else reach.copy(f.goal);
      }
      const fo = figureOut(p, Math.min(t, (f.fall - s.fight!.t0) / durOf(s.fight!.attack)), f.delay);
      // (Taking the ground: no walk back; it holds where it struck.)
      const hold = fo.back && s.fight!.advance === true, out = hold ? 1 : fo.out, back = hold ? false : fo.back;
      side.crossVectors(f.goal.clone().sub(f.home), f.home).normalize();
      this.place(s, f, d.copy(f.home).lerp(reach, out).addScaledVector(side, bow(f.curve, out) * this.size).normalize(), afloat);
      f.off.copy(f.up).sub(f.at); // (from here it walks to its place once the fight is over)
      const foe = f.foeFig?.up ?? f.foe ?? f.goal;
      f.face = this.tangent(f.up, back ? f.home.clone().sub(reach) : out < 0.98 ? f.goal.clone().sub(f.home) : foe.clone().sub(f.up));
    }
  }
  // In a melee, a defender's figure no one has come at (a rear rank) steps
  // up to the nearest attacker within a few paces and joins in, standing at
  // striking distance from it: the fight becomes one press, as in Civ V.
  private join(s: Shown, now: number): void {
    const enemy = s.fight!.enemy;
    for (const f of s.figures) {
      if (f.foeFig || now > f.fall) continue;
      let best: Figure | null = null, bd = (3 * this.size) ** 2;
      for (const g of enemy) {
        if (g.fall <= now || !g.goal) continue;
        const dd = f.up.distanceToSquared(g.up);
        if (dd < bd) { bd = dd; best = g; }
      }
      if (!best) continue;
      f.foeFig = best;
      f.beat = (best.beat ?? best.phase / (Math.PI * 2)) + 0.5;
      // (To arm's length of it, a little to one side of whoever is already at it.)
      const away = f.up.clone().sub(best.up), reach = 0.75 * this.size;
      away.addScaledVector(best.up, -away.dot(best.up));
      if (away.length() > reach) {
        f.at.copy(best.up).addScaledVector(away.normalize(), reach).normalize();
        f.off.copy(f.up).sub(f.at);
        f.still = false; f.turning = true;
        f.held = true;
      }
    }
  }
  // In a melee, a figure whose foe is struck down (and has had a moment to
  // fall) turns to another: an attacker to the nearest enemy still on his
  // feet, going to stand at striking distance from it (whose own foe, if
  // down, it becomes); a defender to whoever else has come at it. With no
  // one left, it stands ready (its cue: unengaged).
  private retarget(s: Shown, now: number): void {
    const enemy = s.fight!.enemy;
    if (!enemy.length) return;
    for (const f of s.figures) {
      const foe = f.foeFig;
      if (!foe || now > f.fall || foe.fall + 0.35 > now) continue;
      let best: Figure | null = null, bd = (5 * this.size) ** 2;
      for (const g of enemy) {
        if (g.fall <= now || (!f.goal && g.foeFig !== f)) continue;
        const dd = f.up.distanceToSquared(g.up);
        if (dd < bd) { bd = dd; best = g; }
      }
      if (!best) continue;
      f.foeFig = best;
      f.beat = (best.beat ?? best.phase / (Math.PI * 2)) + 0.5;
      if (f.goal) {
        const away = f.up.clone().sub(best.up);
        away.addScaledVector(best.up, -away.dot(best.up));
        if (away.lengthSq() < 1e-14) continue;
        f.goal = best.up.clone().addScaledVector(away.normalize(), f.gap).normalize();
        if (!best.foeFig || best.foeFig.fall + 0.35 <= now) best.foeFig = f;
      }
    }
  }
  // A figure's cue in its fight now (unitAnim.ts), or null if it isn't in
  // one (or the fight is long over, or it has marched off).
  private cue(s: Shown, f: Figure, now: number): Cue | null {
    const c = s.fight ?? s.after;
    if (!c) return null;
    const sec = now - c.t0;
    const dur = durOf(c.attack);
    if (!s.fight && (sec > dur + AFTER || (s.march && now >= s.march.t0))) { s.after = null; return null; }
    // (Its foe struck down and no other to turn to: it stands ready.)
    const engaged = f.foeFig ? f.foeFig.fall + 0.35 > now : f.goal !== null || f.foe !== null;
    const rear = s.order === 'line' && (orderSlots(s.unit.type, s.figures.length, 'line')[f.slot]?.[1] ?? 0) < 0;
    return { rear, cut: cuts(s.unit.type), thrust: thrusts(s.unit.type), bow: draws(s.unit.type), bayonet: longArms(s.unit.type), sec, dur, play: c.play, attack: c.attack, side: c.side, engaged, delay: f.delay, fall: f.fall - c.t0, won: c.won };
  }
  // How far a corpse has sunk away (0..1): the dead after a while, wrecks
  // when they have burnt out.
  private gone(c: Corpse, now: number): number {
    const since = now - c.fall;
    return c.wreck ? Math.max(0, Math.min(1, (since - WRECK) / (2 * SINK))) : sunk(since);
  }
  // `v` made tangent at `at` (unit length), or null if it has no length there.
  private tangent(at: THREE.Vector3, v: THREE.Vector3): THREE.Vector3 | null {
    v.addScaledVector(at, -v.dot(at));
    return v.lengthSq() > 1e-14 ? v.normalize() : null;
  }

  // How a unit moves now: marching (legs), striking (arms).
  private pose(s: Shown, now: number): { walk: number; strike: number } {
    if (s.fight) {
      const { moving, strike } = playAt(s.fight.play, (now - s.fight.t0) / durOf(s.fight.attack));
      return { walk: moving ? (s.fight.play.charge > 1 ? 1.4 : 1) : 0, strike };
    }
    return { walk: s.march && now >= s.march.t0 ? 1 : 0, strike: 0 };
  }

  // Turned to fight an enemy that way: a ship with guns along its sides
  // turns its side to it (whichever is the nearer turn), the others face it.
  // A sortie's play for a flight of `L` (radians) out: as long as its way is; over its target when it has flown that
  // share of its whole way (so it flies at one speed, out, round and home), its guns and bombs timed by that.
  private sortie(p: Play, L: number): Play {
    const R = this.bank(L), over = L / (L + Math.PI * R + Math.hypot(L, 2 * R)), k = over / p.go[1];
    return { ...p, dur: Math.min(SORTIE[2], SORTIE[0] + SORTIE[1] * (L / this.env.step)), go: [0, over], back: Math.min(0.98, p.back * k), shots: p.shots.map((x) => ({ ...x, t: x.t * k })) };
  }
  // How wide an aircraft turns beyond a target `L` away.
  private bank(L: number): number { return Math.min(BANK_SHARE * L, BANK * this.env.step); }
  // How high an aircraft on a sortie flies, `t` into it (figure heights): level all the way, but for a fighter's run at
  // its target, down and up again.
  private height(p: Play, t: number): number {
    const x = (t - p.go[1]) / DIVE_SPAN, dip = p.dive && Math.abs(x) < 1 ? (p.dive * (1 + Math.cos(Math.PI * x))) / 2 : 0;
    return ((p.fly ?? 0) - dip) * smooth(Math.min(1, t / CLIMB, (1 - t) / CLIMB));
  }
  // Where an aircraft on a sortie is, `t` into it (a share of the flight): straight out from its base, over its
  // target as the play's going out ends (go: its guns and bombs are timed by that), a half circle beyond it, and a
  // long curve home that comes in along the way it left. (Gathering way as it leaves, losing it as it lands.)
  private flight(f: Fight, t: number): THREE.Vector3 {
    const L = Math.max(1e-9, f.home.angleTo(f.at)), R = this.bank(L), over = f.play.go[1];
    const ahead = f.at.clone().addScaledVector(f.home, -f.at.dot(f.home)).normalize(), side = f.home.clone().cross(ahead);
    const gather = (x: number): number => (x * x * (3 - x)) / 2;
    let along: number, aside: number;
    if (t < over) { along = L * gather(t / over); aside = 0; }
    else {
      const v = (t - over) / (1 - over), turn = Math.PI * R, share = turn / (turn + Math.hypot(L, 2 * R));
      if (v < share) { const phi = (Math.PI * v) / share; along = L + R * Math.sin(phi); aside = R * (1 - Math.cos(phi)); }
      else { const w = 1 - gather(1 - (v - share) / (1 - share)); along = L * (1 - w); aside = 2 * R * (1 - w * w * (3 - 2 * w)); }
    }
    return f.home.clone().multiplyScalar(Math.cos(along)).addScaledVector(ahead, Math.sin(along)).addScaledVector(side, aside).normalize();
  }

  private faceFoe(s: Shown, toward: THREE.Vector3): void {
    if (BROADSIDE.has(s.unit.type) && !s.unit.embarked) {
      const beam = toward.clone().cross(s.dir);
      this.face(s, beam.dot(s.forward) >= 0 ? beam : beam.negate());
    } else this.face(s, toward);
  }
  // Turned along `heading` (made tangent at the unit's spot).
  private face(s: Shown, heading: THREE.Vector3): void {
    heading.addScaledVector(s.dir, -heading.dot(s.dir));
    if (heading.lengthSq() > 1e-14) s.forward.copy(heading.normalize());
  }

  // (Made once per figure: far, near and tiny.)
  private key(s: Shown, f: Figure): string {
    // (Kept until it embarks or lands.)
    if (!f.keys || f.keys[2] !== (s.unit.embarked === true)) {
      const of = `${s.unit.type}|${s.unit.civ}|${f.variant}|${f.female ? 1 : 0}`;
      f.keys = s.unit.embarked ? [`transport|${s.unit.civ}|0|0|1`, `transport|${s.unit.civ}|0|0|1`, true, `transport|${s.unit.civ}|0|0|2`]
        : [`${of}|0`, `${of}|1`, false, `${of}|2`];
    }
    return s.tiny ? f.keys[3] : f.keys[s.near ? 1 : 0];
  }

  dispose(): void {
    for (const s of this.shown.values()) s.flag.dispose();
    for (const b of this.batches.values()) b.dispose();
    this.material.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.volleys.dispose();
  }

  // ---- placing ----

  private add(u: ShownUnit, k: number): Shown {
    const rand = mulberry32(u.id * 7919 + 1);
    const a = rand() * Math.PI * 2, c = this.env.center(u.tile);
    const east = new THREE.Vector3(0, 1, 0).cross(c);
    if (east.lengthSq() < 1e-8) east.set(1, 0, 0);
    east.normalize();
    const north = c.clone().cross(east);
    const s: Shown = {
      unit: u, dir: c.clone(), forward: east.multiplyScalar(Math.cos(a)).addScaledVector(north, Math.sin(a)).normalize(),
      figures: [], spread: LOOSE[0], order: 'block', laid: null, alt: 0, march: null, route: [], fight: null, after: null, gone: false, flag: this.makeFlag(u), k, seen: true, near: false, tiny: false, far: false, flagAt: new THREE.Vector3(), clean: false, posed: -Infinity, posedFar: false,
    };
    this.shown.set(u.id, s);
    this.settle(s, k);
    return s;
  }

  private drop(s: Shown): void {
    s.flag.dispose();
    this.shown.delete(s.unit.id);
  }

  // Stands a unit on its tile: where and facing which way every figure is
  // on dry ground, the ranks closed up if need be.
  private settle(s: Shown, k: number): void {
    const { dir, forward, spread } = this.spot(s.unit, k, s.forward);
    s.dir.copy(dir);
    s.forward.copy(forward);
    s.spread = spread;
    this.dress(s);
    this.layout(s);
  }

  // The figures of a unit, in ranks (the front rank full first; a hurt
  // formation loses men from the back), each with its own skin, hair, gait
  // and (for horses) coat.
  // (Dressed anew, as its strength changes, the figures it keeps go on
  // from where they stand, as they were moving.)
  private dress(s: Shown, keep = true): void {
    const u = s.unit, rand = mulberry32(u.id * 104729 + 3), old = keep ? s.figures : [];
    const motion = (i: number, phase: number) => {
      const o = old[i];
      return o ? { at: o.at, off: o.off, still: false, head: o.head, last: o.last, speed: o.speed, gait: o.gait, fresh: o.fresh, turning: true, eased: false, pos: o.pos, to: o.to, vel: o.vel, up: o.up }
        : { at: new THREE.Vector3(), off: new THREE.Vector3(), still: false, head: s.forward.clone(), last: new THREE.Vector3(), speed: 0, gait: phase, fresh: true, turning: true, eased: false, pos: new THREE.Vector3(), to: new THREE.Vector3(), vel: new THREE.Vector3(), up: new THREE.Vector3() };
    };
    // (Embarked: its one boat.)
    if (u.embarked) { s.figures = [{ jx: 0, jz: 0, slot: 0, variant: 0, female: false, skin: new THREE.Color(), hair: -1, hairColor: new THREE.Color(), phase: 0, ...motion(0, 0), ...unfought(), slots: slotsOf() }]; s.clean = false; return; }
    // (The slots jittered apart from the looks: a figure keeps its looks as the formation thins.)
    const exact = orderSlots(u.type, figuresOf(u), 'block');
    s.figures = formationSlots(u.type, u.hp, mulberry32(u.id * 7 + 5)).map(([x, z], i) => {
      const variant = variantOf(u.type, i, rand), looks = figureLooks(u.type, u.civ, womenShare(u.type, u.suffrage), rand), phase = rand() * Math.PI * 2;
      return { jx: x - exact[i]![0], jz: z - exact[i]![1], slot: i, variant, ...looks, phase, ...motion(i, phase), ...unfought(), slots: slotsOf() };
    });
    s.clean = false;
  }

  // Where each figure stands now: around the unit's spot, on the ground
  // (ships and boats on the water; aircraft up as high as they fly).
  // Its order as it is doing now (formation.ts); laid out anew (turned,
  // reordered, closed up, thinned), each figure goes to the place nearest
  // it and walks there from where it stands (fresh ones are stood there).
  private layout(s: Shown): void {
    const right = new THREE.Vector3().crossVectors(s.forward, s.dir).normalize();
    // (Fortified, at rest: its ranks closed up.)
    const order = this.orderOf(s), places = s.unit.embarked ? [[0, 0] as const] : orderSlots(s.unit.type, s.figures.length, order);
    const spread = s.spread * (s.unit.fortified && order === 'block' && !s.fight ? 0.78 : 1);
    const dirs = s.figures.map((f, i) => this.figureDir(s.dir, s.forward, right, (places[i]![0] + f.jx) * spread, (places[i]![1] + f.jz) * spread));
    s.clean = false;
    const l = s.laid, anew = !l || l.order !== order || l.spread !== spread || l.n !== s.figures.length || l.fwd.dot(s.forward) < 0.9999;
    s.order = order;
    s.laid = { fwd: s.forward.clone(), spread, n: s.figures.length, order };
    if (anew) {
      if (s.figures.some((f) => f.fresh)) s.figures.forEach((f, i) => { f.slot = i; });
      else {
        // (Nearest first: each figure to the free place nearest it.)
        const pairs: [number, number, number][] = [];
        s.figures.forEach((f, i) => dirs.forEach((d, j) => pairs.push([f.up.distanceToSquared(d), i, j])));
        pairs.sort((a, b) => a[0] - b[0]);
        const took = new Set<number>(), given = new Set<number>();
        for (const [, i, j] of pairs) if (!took.has(i) && !given.has(j)) { took.add(i); given.add(j); s.figures[i]!.slot = j; }
      }
    }
    const afloat = this.afloat(s.unit);
    for (const f of s.figures) {
      if (f.held) continue;
      f.at.copy(dirs[f.slot]!);
      f.still = false; f.turning = true;
      if (f.fresh) { f.fresh = false; f.off.set(0, 0, 0); f.head.copy(s.forward); this.place(s, f, f.at, afloat); f.pos.copy(f.to); f.vel.set(0, 0, 0); f.last.copy(f.pos); }
      else if (anew) f.off.copy(f.up).sub(f.at);
    }
  }
  // How a unit's figures stand now: in a column on the march, in a line
  // shooting where they stand, else in their ranks.
  private orderOf(s: Shown): Order {
    if (!reforms(s.unit.type) || s.unit.embarked) return 'block';
    if (s.march && this.now >= s.march.t0) return 'column';
    const p = s.fight?.play;
    // (Shooting: in line, standing or walking forward as it fires.)
    return p && !p.close && p.fly === undefined && p.shots.length ? 'line' : 'block';
  }
  // Every frame: each figure (but those running at a foe, or struck down)
  // walks on towards its place; then how fast each is going sets its legs'
  // beat, and it turns towards where it goes (going fast enough) or else
  // the way it faces.
  private stride(s: Shown, now: number, dt: number): void {
    const afloat = this.afloat(s.unit), d = this.scratch.d, want = this.scratch.want, rate = (isMachine(s.unit.type) ? TURN_MACHINE : TURN) * dt;
    for (const f of s.figures) {
      const running = s.fight !== null && f.goal !== null, down = now > f.fall;
      // (One stood at its place, its place unmoved, needn't be stood there again: the ground isn't sampled for it.)
      if (!running && !down && !f.still) {
        const len = f.off.length();
        if (len > 1e-9) {
          const step = (SHUFFLE + (SHUFFLE_FAR * len) / this.size) * this.size * dt;
          f.off.multiplyScalar(Math.max(0, len - step) / len);
        } else f.still = true;
        this.place(s, f, d.copy(f.at).add(f.off).normalize(), afloat);
      }
      if (dt <= 0) continue;
      this.carry(s, f, dt);
      d.copy(f.pos).sub(f.last);
      const inst = d.length() / this.size / dt;
      f.speed += (inst - f.speed) * Math.min(1, dt * 6);
      f.last.copy(f.pos);
      f.gait = (f.gait + dt * cadenceOf(f.speed)) % (Math.PI * 2);
      if (down) continue;
      // (Running on dry ground: dust kicked up behind it, more under a horse.)
      if (f.speed > DUSTY && !afloat && now >= f.dust && s.alt === 0) {
        const horse = rides(s.unit.type, f.variant) || isMachine(s.unit.type);
        this.volleys.dust(f.pos.clone().addScaledVector(d.normalize(), -0.3 * this.size), now, horse ? 1.6 : 1);
        f.dust = now + (horse ? 0.07 : 0.13) * (0.7 + 0.6 * Math.random());
      }
      // (Stood at its place, turned its own way at ease: nothing to redo.)
      const easy = !s.fight && !s.march && !s.unit.fortified && !s.unit.work && f.speed < 0.3;
      if (f.still && !f.turning && easy && f.eased && f.vel.x === 0 && f.vel.y === 0 && f.vel.z === 0) continue;
      f.eased = easy;
      // (Turned at its pace, on the ground where it stands.)
      // (An aircraft in flight has its nose along its way, at once: nothing in the air turns at a walker's pace.)
      const flying = aloft(s);
      want.copy(flying ? s.forward : f.speed > 0.8 && inst > 0.4 ? d : f.face ?? s.forward);
      // (At ease, each stands its own way, a little off its file's line.)
      if (easy) want.applyAxisAngle(f.up, 0.35 * (frac(f.phase * 1.7) - 0.5));
      want.addScaledVector(f.up, -want.dot(f.up));
      f.head.addScaledVector(f.up, -f.head.dot(f.up)).normalize();
      if (want.lengthSq() < 1e-14) continue;
      want.normalize();
      if (flying) { f.head.copy(want); f.turning = false; continue; }
      const ang = Math.acos(Math.max(-1, Math.min(1, f.head.dot(want))));
      f.turning = ang > rate;
      if (!f.turning) { f.head.copy(want); continue; }
      const sign = Math.sign(this.scratch.gap.crossVectors(f.head, want).dot(f.up)) || 1;
      f.head.applyAxisAngle(f.up, sign * rate).normalize();
    }
  }
  // A figure's weight: it follows where it is meant to be (`to`) as a
  // body does, gathering speed and slowing down (a spring, critically
  // damped, its pull no more than its legs can give: INERTIA), never
  // snapping there. (Far off, put there: a unit set down anew.)
  private carry(s: Shown, f: Figure, dt: number): void {
    const gap = this.scratch.gap.subVectors(f.to, f.pos);
    // (An aircraft in flight is where its flight has it: no legs to gather speed with.)
    if (aloft(s)) { f.pos.copy(f.to); f.vel.set(0, 0, 0); return; }
    if (gap.length() > SNAP * this.size) { f.pos.copy(f.to); f.vel.set(0, 0, 0); return; }
    // (Come to rest there, as near as makes no difference: stood there.)
    if (gap.lengthSq() < (REST * this.size) ** 2 && f.vel.lengthSq() < (REST * this.size) ** 2) { f.pos.copy(f.to); f.vel.set(0, 0, 0); return; }
    const [w, most] = INERTIA[isMachine(s.unit.type) ? 'machine' : rides(s.unit.type, 0) ? 'horse' : 'foot'];
    // (In small steps, so a slow frame doesn't overshoot.)
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      gap.subVectors(f.to, f.pos);
      const acc = gap.multiplyScalar(w * w).addScaledVector(f.vel, -2 * w), cap = most * this.size;
      if (acc.length() > cap) acc.setLength(cap);
      f.vel.addScaledVector(acc, h);
      f.pos.addScaledVector(f.vel, h);
    }
    // (On the ground: as high as where it is meant to be.)
    f.pos.setLength(f.to.length());
  }
  // A figure stood at `d` (a unit vector).
  private place(s: Shown, f: Figure, d: THREE.Vector3, afloat: boolean): void {
    const h = this.env.ground(d);
    f.up.copy(d);
    // (Aircraft at sea stand on their carrier's deck.)
    const deck = afloat && domainOf(unitDef(s.unit.type)) === 'air' ? CARRIER_DECK * this.size : 0;
    f.to.copy(d).multiplyScalar(1 + (afloat ? Math.max(h.ground, h.water) : Math.max(h.ground, h.water - 0.0004)) + deck + s.alt * this.size);
  }
  // Afloat: ships, boats, and aircraft on a carrier (their tile water).
  private afloat(u: ShownUnit): boolean {
    const dom = domainOf(unitDef(u.type));
    if (dom === 'air') { const h = this.env.ground(this.env.center(u.tile)); return h.water > h.ground; }
    return u.embarked === true || dom === 'sea';
  }

  private figureDir(c: THREE.Vector3, forward: THREE.Vector3, right: THREE.Vector3, x: number, z: number): THREE.Vector3 {
    return c.clone().addScaledVector(right, -x * this.size).addScaledVector(forward, z * this.size).normalize();
  }

  // A spot on a unit's tile where all its figures stand dry (ships: all
  // afloat): the middle
  // first (the k-th unit on a tile a little off it), facing its way or
  // turned, then spots further out; failing that, closer ranks; failing
  // that, the spot with the most figures dry.
  private spot(u: ShownUnit, k: number, facing: THREE.Vector3): { dir: THREE.Vector3; forward: THREE.Vector3; spread: number } {
    const c = this.env.center(u.tile), look = UNIT_LOOK[u.type], afloat = this.afloat(u);
    const n = figuresOf(u);
    const cols = colsOf(u.type, look.count), rows = Math.ceil(n / cols);
    const east = new THREE.Vector3(0, 1, 0).cross(c);
    if (east.lengthSq() < 1e-8) east.set(1, 0, 0);
    east.normalize();
    const north = c.clone().cross(east);
    const tangent = (a: number) => east.clone().multiplyScalar(Math.cos(a)).addScaledVector(north, Math.sin(a));
    const face = facing.clone().addScaledVector(c, -facing.dot(c)).normalize();
    const faceA = Math.atan2(face.dot(north), face.dot(east));
    const centres: THREE.Vector3[] = [];
    const ring = (r: number, m: number, a0: number) => { for (let i = 0; i < m; i++) centres.push(c.clone().addScaledVector(tangent(a0 + (i / m) * Math.PI * 2), r * this.env.step).normalize()); };
    if (k === 0) centres.push(c.clone());
    ring(0.14 + 0.06 * Math.min(k, 2), 6, k * 0.7);
    ring(0.26, 8, 0.3);
    let best = { dir: c.clone(), forward: face, spread: LOOSE[0] as number }, bestDry = -1;
    for (const spread of LOOSE) {
      for (const at of centres) {
        for (const turn of [0, Math.PI / 3, -Math.PI / 3, Math.PI / 2, -Math.PI / 2, Math.PI]) {
          const a = faceA + turn;
          const fwd = tangent(a).addScaledVector(at, -tangent(a).dot(at)).normalize();
          const right = new THREE.Vector3().crossVectors(fwd, at).normalize();
          let dry = 0;
          for (let i = 0; i < n; i++) {
            const r = Math.floor(i / cols), col = i % cols;
            const x = (col - (cols - 1) / 2) * look.spacing[0] * spread, z = ((rows - 1) / 2 - r) * look.spacing[1] * spread;
            const h = this.env.ground(this.figureDir(at, fwd, right, x, z));
            if ((h.water - h.ground <= DRY) !== afloat) dry++; // (afloat: in the water)
          }
          if (dry > bestDry) { bestDry = dry; best = { dir: at.clone(), forward: fwd, spread }; }
          if (dry === n) return best;
        }
      }
    }
    return best;
  }

  // ---- drawing ----

  // A model's material: the figures' own, or one with the model's texture.
  private readonly textured = new Map<string, THREE.MeshStandardMaterial>();
  private materialOf(geo: THREE.BufferGeometry): THREE.MeshStandardMaterial {
    const t = geo.userData['texture'] as string | undefined;
    if (!t) return this.material;
    let m = this.textured.get(t);
    if (!m) this.textured.set(t, m = makeUnitMaterial(this.time, t));
    return m;
  }
  // The batch of a model (type|civ|variant|sex|fine, hair|style, or the
  // shadows' SHADOW): its instanced mesh, made as first needed.
  private batch(key: string): Batch {
    let b = this.batches.get(key);
    if (b) return b;
    if (key === SHADOW) b = new Batch(key, this.shadowGeo, this.shadowMat, false);
    else {
      const [a, n, c, d, e] = key.split('|') as [string, string, string | undefined, string | undefined, string | undefined];
      const whole = shareCorners(a === 'hair' ? hairModel(HAIR_STYLES[Number(n)]!) : a === 'transport' ? transportModel() : unitModel(a as UnitKey, n as ArchCiv, Number(c), d === '1', e === '1'));
      // (Tiny, `e` 2: gathered on a coarse grid, what moves apart kept apart.)
      const geo = e === '2' ? clustered(whole, TINY_CELLS, ['aLimb', 'aRig', 'aRest']) : whole;
      b = new Batch(key, geo, this.materialOf(geo), true);
    }
    this.batches.set(key, b);
    this.group.add(b.mesh);
    b.onGrow = (old, next) => { this.group.remove(old); this.group.add(next); };
    return b;
  }
}

// An instance held by a figure in a model's batch (`b`, at `i`), and the
// frame it was last drawn (instances not drawn in a frame are given up).
interface Slot { b: Batch | null; i: number; stamp: number }
interface Slots { readonly body: Slot; readonly hair: Slot; readonly shadow: Slot }
const slotsOf = (): Slots => ({ body: { b: null, i: 0, stamp: 0 }, hair: { b: null, i: 0, stamp: 0 }, shadow: { b: null, i: 0, stamp: 0 } });
// The shadows' batch.
const SHADOW = 'shadow';

// A model's instances (one instanced mesh): held by figures, packed at its
// front (one given up: the last moved into its place). Only the instances
// written in a frame are sent to the GPU (the span from the first to the last).
class Batch {
  mesh: THREE.InstancedMesh;
  readonly owners: Slot[] = [];
  private lo = Infinity;
  private hi = -1;
  private attrs: THREE.BufferAttribute[] = [];
  private anim!: Float32Array; private skin!: Float32Array; private pose!: Float32Array; private more!: Float32Array; private color!: Float32Array; private mat!: Float32Array;
  onGrow: (old: THREE.InstancedMesh, next: THREE.InstancedMesh) => void = () => {};

  constructor(readonly key: string, private readonly geo: THREE.BufferGeometry, private readonly material: THREE.Material, private readonly figure: boolean) {
    this.mesh = this.make(64);
  }
  private make(cap: number): THREE.InstancedMesh {
    if (this.figure) prepareUnitGeometry(this.geo, cap);
    const mesh = new THREE.InstancedMesh(this.geo, this.material, cap);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false; // (it stays where its group puts it)
    mesh.userData['stat'] = 'units';
    mesh.count = 0;
    mesh.visible = false;
    this.mat = mesh.instanceMatrix.array as Float32Array;
    this.attrs = [mesh.instanceMatrix];
    if (this.figure) {
      mesh.setColorAt(0, new THREE.Color());
      mesh.receiveShadow = true;
      const g = this.geo, at = (k: string) => g.getAttribute(k) as THREE.InstancedBufferAttribute;
      this.color = mesh.instanceColor!.array as Float32Array;
      this.anim = at('aAnim').array as Float32Array; this.skin = at('aSkinTone').array as Float32Array; this.pose = at('aPose').array as Float32Array; this.more = at('aMore').array as Float32Array;
      this.attrs.push(mesh.instanceColor!, at('aAnim'), at('aSkinTone'), at('aPose'), at('aMore'));
    } else mesh.renderOrder = 3;
    return mesh;
  }
  // An instance taken by `slot` (at the end).
  take(slot: Slot): void {
    const n = this.owners.length;
    if (n === this.mesh.instanceMatrix.count) this.grow(n * 2);
    slot.b = this;
    slot.i = n;
    this.owners.push(slot);
  }
  // The instance at `i` given up: the last moved into its place.
  release(i: number): void {
    const last = this.owners.length - 1, gone = this.owners[i]!;
    if (gone.b === this && gone.i === i) gone.b = null;
    if (i !== last) {
      const moved = this.owners[last]!;
      this.owners[i] = moved;
      moved.i = i;
      for (const a of this.attrs) a.array.copyWithin(i * a.itemSize, last * a.itemSize, (last + 1) * a.itemSize);
      this.touch(i);
    }
    this.owners.pop();
  }
  private grow(cap: number): void {
    const old = this.mesh, olds = this.attrs.map((a) => a.array), n = this.owners.length;
    this.mesh = this.make(cap);
    this.attrs.forEach((a, k) => a.array.set(olds[k]!.subarray(0, n * a.itemSize)));
    old.dispose();
    this.onGrow(old, this.mesh);
    this.lo = 0; this.hi = Math.max(this.hi, n - 1);
  }
  private touch(i: number): void {
    if (i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
  }
  // A shadow's matrix.
  matrix(i: number, m: THREE.Matrix4): void {
    m.toArray(this.mat, i * 16);
    this.touch(i);
  }
  // A figure's instance: its matrix, its (team) colour, its legs' beat, its
  // skin, how it walks and strikes and how its body bends (Bends), how burnt.
  write(i: number, m: THREE.Matrix4, c: THREE.Color, gait: number, skin: THREE.Color, walk: number, strike: number, body: Bends, char: number): void {
    m.toArray(this.mat, i * 16);
    const j = i * 4, k = i * 3;
    this.color[k] = c.r; this.color[k + 1] = c.g; this.color[k + 2] = c.b;
    this.anim[j] = gait; this.anim[j + 1] = walk; this.anim[j + 2] = strike; this.anim[j + 3] = body[4];
    this.skin[j] = skin.r; this.skin[j + 1] = skin.g; this.skin[j + 2] = skin.b; this.skin[j + 3] = body[5];
    this.pose[j] = body[0]; this.pose[j + 1] = body[1]; this.pose[j + 2] = body[2]; this.pose[j + 3] = body[3];
    this.more[j] = body[6]; this.more[j + 1] = body[7]; this.more[j + 2] = char; this.more[j + 3] = body[8];
    this.touch(i);
  }
  // The frame's instances counted, and those written (or moved) sent to the GPU.
  send(): void {
    const n = this.owners.length;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (this.hi >= n) this.hi = n - 1;
    if (this.hi >= this.lo) {
      for (const a of this.attrs) {
        a.clearUpdateRanges();
        a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize);
        a.needsUpdate = true;
      }
    }
    this.lo = Infinity;
    this.hi = -1;
  }
  dispose(): void {
    this.mesh.dispose();
    if (this.figure) this.geo.dispose();
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const frac = (x: number) => x - Math.floor(x);

// A figure's own looks, drawn from its civ's: a woman (with odds `women`)
// or a man, skin tone, hair style (by sex; fewer under a helmet: a beard,
// long hair, or none showing) and hair colour.
export function figureLooks(type: UnitKey, civ: ArchCiv, women: number, rand: () => number): { female: boolean; skin: THREE.Color; hair: number; hairColor: THREE.Color } {
  const g = GEAR[civ], pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
  const female = rand() < women, helmet = wearsHelmet(type, civ), styles = HAIR_BY[female ? 'woman' : 'man'];
  const style = pick(helmet ? styles.helmet : styles.bare);
  // (Machines: no one shows.)
  const none = isMachine(type) || (style === 'bald' && helmet);
  // (An imported body has its own hair.)
  return { female: female && !isMachine(type), skin: faceTone(new THREE.Color(pick(g.skin)), rand() * FACE_VARIANTS), hair: none ? -1 : HAIR_STYLES.indexOf(style), hairColor: new THREE.Color(pick(g.hair)) };
}

// Arrows in flight: each volley a dozen, from the archers to around the
// target, arcing high; drawn as short dark strokes. Positions in world
// units; up: the local vertical at each arrow (the direction from the
// globe's center, or a fixed up given as `flatUp`).
// What flies, by kind: how high it arcs (a share of the distance), how
// long it takes (seconds, and up to so much longer), how long a streak it
// draws (figure heights), its colour.
const ONE_STROKE: readonly (readonly [number, number])[] = [[0, 0]];
const BOMB_STROKES: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
const FLIGHT: Record<Projectile, { arc: number; dur: number; jitter: number; len: number; color: number }> = {
  arrow: { arc: 0.3, dur: 0.55, jitter: 0.15, len: 0.35, color: 0x2a2018 },
  stone: { arc: 0.6, dur: 1.0, jitter: 0.2, len: 0.14, color: 0x5a554c },
  shell: { arc: 0.1, dur: 0.35, jitter: 0.1, len: 0.2, color: 0x16161a },
  bullet: { arc: 0.01, dur: 0.14, jitter: 0.06, len: 0.55, color: 0xf2d27a },
  // (A bomb: let go, not fired: straight down from under the aircraft, slower than a shell, short and dark.)
  bomb: { arc: 0, dur: 0.62, jitter: 0.08, len: 0.3, color: 0x1a1a1c },
};
// Smoke and fire (Volleys): soft round puffs, each growing, rising and
// fading over its life. A gun fired: a flash at the muzzle and a puff of
// white smoke left hanging; a shell landing: a burst of fire and a cloud
// of dark smoke; a stone: a burst of dust.
interface Puff { at: THREE.Vector3; t0: number; life: number; size0: number; size1: number; alpha: number; color: number; rise: number }
const PUFF_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec4 aTint;
  uniform float uHalfHeight;
  varying vec4 vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * length(modelMatrix[0].xyz) * projectionMatrix[1][1] * uHalfHeight / -mv.z; // (sizes as the model is scaled)
    vTint = aTint;
  }`;
const PUFF_FRAGMENT = /* glsl */ `
  varying vec4 vTint;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    // (Lumpy: brighter towards the top, softer at the edge.)
    float lump = 0.85 + 0.15 * sin(c.x * 17.0 + c.y * 11.0) * sin(c.y * 13.0 - c.x * 7.0);
    gl_FragColor = vec4(vTint.rgb * (1.05 - 0.25 * c.y) , vTint.a * smoothstep(1.0, 0.35, d) * lump);
  }`;

export class Volleys {
  // What is heard of it (the game's: render.ts): a volley as it goes off, what lands, what bursts; each at its time (seconds, as `now`).
  // (`kind`: what flies; `by`: the unit that looses it, set by who calls loose.)
  sound: ((what: 'shot' | 'land' | 'explosion' | 'flak' | 'nuke', at: number, kind: Projectile | null, by: UnitKey | null) => void) | null = null;
  by: UnitKey | null = null;
  readonly lines: THREE.LineSegments;
  private readonly arrows: { from: THREE.Vector3; to: THREE.Vector3; t0: number; dur: number; kind: Projectile }[] = [];
  private readonly puffs: Puff[] = [];
  private readonly smoke: THREE.Points;
  private static readonly PUFFS = 1024;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private static readonly CAP = 512;

  constructor(private readonly size: number, private readonly flatUp: THREE.Vector3 | null = null) {
    this.pos = new Float32Array(Volleys.CAP * 6);
    this.col = new Float32Array(Volleys.CAP * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true }));
    this.lines.frustumCulled = false;
    this.lines.userData['stat'] = 'units';
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Volleys.PUFFS * 3), 3));
    pg.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(Volleys.PUFFS), 1));
    pg.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(Volleys.PUFFS * 4), 4));
    const half = { value: 400 };
    this.smoke = new THREE.Points(pg, new THREE.ShaderMaterial({ vertexShader: PUFF_VERTEX, fragmentShader: PUFF_FRAGMENT, uniforms: { uHalfHeight: half }, transparent: true, depthWrite: false }));
    this.smoke.frustumCulled = false;
    this.smoke.onBeforeRender = (renderer) => { half.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y / 2; };
    this.lines.add(this.smoke);
  }

  // Smoke or fire at `at` from `t0` (seconds) for `life`, growing from
  // size0 to size1 (figure heights), rising `rise` figure heights a second.
  private puff(at: THREE.Vector3, t0: number, life: number, size0: number, size1: number, alpha: number, color: number, rise: number): void {
    if (this.puffs.length < Volleys.PUFFS) this.puffs.push({ at: at.clone(), t0, life, size0, size1, alpha, color, rise });
  }

  // A volley from each of `from` at the spot `at` (scattered `spread` round it).
  // (Some may be aimed, each at its own mark: `aims`, by shooter. Returns
  // when each shot goes off, and when it lands.)
  // (`level`: how far from the globe's middle the mark lies, when it is not
  // at the shooters' own height: what an aircraft lets fall lands on the
  // ground under it, not in the air beside it.)
  loose(from: readonly THREE.Vector3[], at: THREE.Vector3, spread: number, now: number, seed: number, kind: Projectile = 'arrow', aims: readonly (THREE.Vector3 | null)[] = [], level?: number, atMuzzle = false): { fire: number[]; land: number[] } {
    const rand = mulberry32(seed * 9973 + 5), k = FLIGHT[kind];
    const up = this.flatUp ?? at.clone().normalize();
    const e = new THREE.Vector3(1, 0, 0).cross(up);
    if (e.lengthSq() < 1e-8) e.set(0, 0, 1);
    e.normalize();
    const n = up.clone().cross(e);
    const ground = this.flatUp ? at : at.clone().multiplyScalar(level !== undefined ? level / at.length() : from[0] ? from[0].length() / at.length() : 1);
    const fire: number[] = [], land: number[] = [];
    for (const [i, f] of from.entries()) {
      if (this.arrows.length >= Volleys.CAP) break;
      const aim = aims[i];
      const scattered = ground.clone().addScaledVector(e, (rand() - 0.5) * 2 * spread).addScaledVector(n, (rand() - 0.5) * 2 * spread);
      const to = aim ? aim.clone() : scattered;
      const t0 = now + rand() * 0.15, dur = k.dur + rand() * k.jitter;
      fire.push(t0);
      land.push(t0 + dur);
      this.arrows.push({ from: f.clone(), to, t0, dur, kind });
      // (A gun: its flash and smoke at the muzzle, a little way towards the mark.)
      if (kind === 'bullet' || kind === 'shell') {
        // (Or at where it was loosed from itself, `atMuzzle`: a machine's own muzzle.)
        const muzzle = atMuzzle ? f.clone() : f.clone().lerp(to, (0.35 * this.size) / Math.max(1e-6, f.distanceTo(to)));
        this.puff(muzzle, t0, 0.12, kind === 'shell' ? 0.7 : 0.4, kind === 'shell' ? 0.9 : 0.5, 1, 0xffc860, 0);
        this.puff(muzzle, t0 + 0.03, kind === 'shell' ? 2.6 : 1.8, kind === 'shell' ? 0.5 : 0.25, kind === 'shell' ? 1.8 : 1.0, 0.55, 0xe8e6e0, 0.25);
      }
      // (Where a shell or a stone lands: fire and smoke, or dust.)
      // (Raised off the ground by half their size: a puff is drawn at its middle's depth, and the ground before it would hide its lower half.)
      const lifted = (h: number) => to.clone().addScaledVector(this.flatUp ?? to.clone().normalize(), h * this.size);
      if (kind === 'shell') {
        this.puff(lifted(0.7), t0 + dur, 0.3, 0.8, 1.6, 1, 0xff9a30, 0.4);
        this.puff(lifted(1.0), t0 + dur + 0.05, 2.8, 0.6, 2.4, 0.65, 0x3a3632, 0.5);
      } else if (kind === 'stone') this.puff(lifted(0.6), t0 + dur, 1.6, 0.4, 1.5, 0.55, 0xb09a78, 0.3);
      // (A bomb bursting: a flash, a ball of fire, a tall column of black smoke, earth thrown up round it.)
      else if (kind === 'bomb') {
        this.puff(lifted(0.5), t0 + dur, 0.14, 1.2, 2.0, 1, 0xfff0b0, 0);
        this.puff(lifted(0.8), t0 + dur + 0.03, 0.45, 1.0, 2.4, 1, 0xff8a28, 0.6);
        this.puff(lifted(1.2), t0 + dur + 0.1, 3.4, 0.9, 3.2, 0.7, 0x2e2a28, 0.7);
        this.puff(lifted(0.4), t0 + dur + 0.05, 1.4, 0.6, 2.2, 0.5, 0xa89878, 0.25);
      }
    }
    if (fire.length) { this.sound?.('shot', Math.min(...fire), kind, this.by); this.sound?.('land', Math.min(...land), kind, this.by); }
    return { fire, land };
  }

  // A missile's trail: a puff of white smoke left behind it every so often (returns when the next is due).
  trail(at: THREE.Vector3, now: number, next: number): number {
    if (now < next) return next;
    this.puff(at, now, 1.1, 0.25, 0.9, 0.5, 0xeeece6, 0.1);
    return now + 0.045;
  }
  // A missile or a bomb bursting on the ground at `at`, `big` times a
  // bomb's: a flash, a ball of fire, earth thrown up, and smoke climbing
  // over it (a nuclear one's in a tall column with its cap).
  burst(at: THREE.Vector3, now: number, big: number): void {
    this.sound?.('explosion', now, null, null);
    const up = (this.flatUp ?? at).clone().normalize(), lifted = (h: number) => at.clone().addScaledVector(up, h * this.size);
    this.puff(lifted(0.6 * big), now, 0.16, 1.6 * big, 3.2 * big, 1, 0xfff4c0, 0);
    this.puff(lifted(0.9 * big), now + 0.04, 0.6, 1.4 * big, 3.4 * big, 1, 0xff8a28, 0.7);
    this.puff(lifted(0.5 * big), now + 0.06, 1.8, 0.9 * big, 3.0 * big, 0.55, 0xa89878, 0.3);
    this.puff(lifted(1.4 * big), now + 0.12, 4.0, 1.2 * big, 4.2 * big, 0.75, 0x2e2a28, 0.8);
    if (big > 1) for (let k = 0; k < 7; k++) this.puff(lifted(1.5 * big + k * 0.9 * big), now + 0.2 + 0.12 * k, 5.5, (k === 6 ? 2.6 : 1.1) * big, (k === 6 ? 5.5 : 2.2) * big, 0.8, k === 6 ? 0x4a4440 : 0x3a3430, 0.9);
  }

  // A nuclear weapon going off on the ground at `at` (`tile`: a tile's breadth, in figure heights; `reach`: tiles its
  // blast reaches): a ball of light over the whole tile, the fireball swelling and darkening, dust driven out along
  // the ground, a stem of smoke climbing, and its cap spreading over it, which stands a long while.
  mushroom(at: THREE.Vector3, now: number, tile: number, reach: number): void {
    this.sound?.('nuke', now, null, null);
    const up = (this.flatUp ?? at).clone().normalize(), big = 0.75 + 0.25 * reach, T = tile * big;
    const lifted = (h: number) => at.clone().addScaledVector(up, h * this.size);
    const e = new THREE.Vector3(1, 0, 0).cross(up).normalize(), n = up.clone().cross(e);
    this.puff(lifted(0.3 * T), now, 0.6, 2.4 * T, 6 * T, 1, 0xffffff, 0);
    this.puff(lifted(0.3 * T), now + 0.08, 2.6, 1.0 * T, 3.0 * T, 1, 0xffd070, 0.5);
    this.puff(lifted(0.35 * T), now + 0.5, 3.6, 1.4 * T, 3.0 * T, 0.9, 0xe0601c, 0.7);
    // (The dust driven out: a ring of it, low, going with the ground wave.)
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, out = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a));
      this.puff(lifted(0.08 * T).addScaledVector(out, 0.7 * T * this.size), now + 0.25, 4, 0.6 * T, 1.4 * T, 0.5, 0xb09a7c, 0.05);
    }
    // (The stem, and the cap over it.)
    for (let k = 0; k < 9; k++) this.puff(lifted((0.3 + 0.22 * k) * T), now + 0.5 + 0.16 * k, 10 - 0.3 * k, 0.45 * T, 0.75 * T, 0.88, k % 2 ? 0x4a423c : 0x5c5048, 0.12);
    for (let k = 0; k < 6; k++) {
      const a = (k / 5) * Math.PI * 2, out = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a));
      this.puff(lifted(2.3 * T).addScaledVector(out, (k ? 0.5 : 0) * T * this.size), now + 1.9 + 0.08 * k, 10, 0.9 * T, 2.0 * T, 0.9, k % 2 ? 0x6a5e54 : 0x544a44, 0.1);
    }
    this.puff(lifted(2.2 * T), now + 1.8, 2.4, 0.9 * T, 1.8 * T, 0.8, 0xff9a30, 0.1);
  }

  // An anti-aircraft shell bursting in the air at `at`: a flash and a small dark puff that hangs there.
  flak(at: THREE.Vector3, now: number): void {
    this.sound?.('flak', now, null, null);
    this.puff(at, now, 0.12, 0.5, 1.1, 1, 0xfff0b0, 0);
    this.puff(at, now + 0.03, 1.6, 0.6, 1.5, 0.7, 0x2a2826, 0.08);
  }

  // Dust kicked up at `at` (a runner's feet), `big` times a man's.
  dust(at: THREE.Vector3, now: number, big: number): void {
    const up = (this.flatUp ?? at).clone().normalize();
    this.puff(at.clone().addScaledVector(up, 0.25 * big * this.size), now, 0.9, 0.2 * big, 0.65 * big, 0.32, 0xb8a888, 0.35);
  }

  // A wreck burning at `at`: flames licking up and a column of black smoke
  // (a ship's paler, steam and smoke), a puff every so often; returns when
  // the next is due (pass it back as `next`).
  burn(at: THREE.Vector3, now: number, next: number, sea: boolean, seed: number): number {
    if (now < next) return next;
    const up = (this.flatUp ?? at).clone().normalize(), r = frac(Math.sin(now * 91.7 + seed * 13.1) * 43758.5);
    const side = new THREE.Vector3(1, 0, 0).cross(up).normalize().multiplyScalar((r - 0.5) * 0.4 * this.size);
    const base = at.clone().addScaledVector(up, 0.45 * this.size).add(side);
    if (r < 0.6) this.puff(base, now, 0.45, 0.35, 0.6, 0.9, r < 0.3 ? 0xff7a20 : 0xffb040, 0.8);
    this.puff(base.addScaledVector(up, 0.2 * this.size), now, 3.2, 0.35, 1.8, sea ? 0.45 : 0.6, sea ? 0x6a6662 : 0x262422, 0.55);
    return now + 0.16 + 0.1 * r;
  }

  update(now: number): void {
    let n = 0;
    for (let i = this.arrows.length - 1; i >= 0; i--) if (now > this.arrows[i]!.t0 + this.arrows[i]!.dur) this.arrows.splice(i, 1);
    const p = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Color(), side = new THREE.Vector3(), over = new THREE.Vector3();
    for (const a of this.arrows) {
      const t = (now - a.t0) / a.dur;
      if (t < 0) continue;
      const k = FLIGHT[a.kind];
      const at = (u: number, out: THREE.Vector3) => {
        out.copy(a.from).lerp(a.to, u);
        up.copy(this.flatUp ?? out).normalize();
        return out.addScaledVector(up, 4 * u * (1 - u) * k.arc * a.from.distanceTo(a.to));
      };
      at(t, p);
      at(Math.min(1, t + 0.06), q);
      const d = q.sub(p).normalize().multiplyScalar(k.len * this.size);
      c.setHex(k.color);
      // (A bomb is a body, not a streak: a bundle of strokes side by side, so it shows as it falls.)
      const strokes = a.kind === 'bomb' ? BOMB_STROKES : ONE_STROKE;
      if (a.kind === 'bomb') { side.crossVectors(d, up).normalize().multiplyScalar(0.035 * this.size); over.crossVectors(d, side).normalize().multiplyScalar(0.035 * this.size); }
      for (const [sx, sy] of strokes) {
        if (n >= Volleys.CAP) break;
        const x = p.x + sx * side.x + sy * over.x, y = p.y + sx * side.y + sy * over.y, z = p.z + sx * side.z + sy * over.z;
        this.pos.set([x, y, z, x + d.x, y + d.y, z + d.z], n * 6);
        this.col.set([c.r, c.g, c.b, c.r, c.g, c.b], n * 6);
        n++;
      }
    }
    this.lines.geometry.setDrawRange(0, n * 2);
    (this.lines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.lines.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    // The smoke: each puff grown, risen and faded as far as its life has gone.
    for (let i = this.puffs.length - 1; i >= 0; i--) if (now > this.puffs[i]!.t0 + this.puffs[i]!.life) this.puffs.splice(i, 1);
    const g = this.smoke.geometry, pp = g.getAttribute('position') as THREE.BufferAttribute, ps = g.getAttribute('aSize') as THREE.BufferAttribute, pt = g.getAttribute('aTint') as THREE.BufferAttribute;
    let m = 0;
    for (const f of this.puffs) {
      const u = (now - f.t0) / f.life;
      if (u < 0) continue;
      up.copy(this.flatUp ?? f.at).normalize();
      p.copy(f.at).addScaledVector(up, f.rise * (now - f.t0) * this.size);
      pp.setXYZ(m, p.x, p.y, p.z);
      ps.setX(m, (f.size0 + (f.size1 - f.size0) * Math.sqrt(u)) * this.size);
      c.setHex(f.color);
      pt.setXYZW(m, c.r, c.g, c.b, f.alpha * (1 - u) * Math.min(1, u * 12 + 0.3));
      m++;
    }
    g.setDrawRange(0, m);
    pp.needsUpdate = ps.needsUpdate = pt.needsUpdate = true;
  }

  dispose(): void {
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
    this.smoke.geometry.dispose();
    (this.smoke.material as THREE.Material).dispose();
  }
}
