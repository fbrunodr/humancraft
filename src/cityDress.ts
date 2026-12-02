// What a painted city is made of (cityPainter.ts lays it out): how many
// buildings a city of its size and era has and how many of them
// skyscrapers (3 × 3, from the Modern era; every other building is 2 × 2),
// how tall each stands (the era's tallest nearest the middle, more of
// them as the city grows), which model each is in its civ's style, its
// wonders fitted to their squares, its roads' colour, its walls. The game
// (cityProps.ts) and the City samples page (citySamples.ts) both dress
// cities with it, so the samples are what the game shows.
//
// In the tile's canonical hex (tile steps); models in their own units with
// the scale that stands them in tile steps.

import { paintCity, hullRound, CITY_CELL, SIZES, UNIT, UNITS_PER_CELL, WALL_ROOM, type Height, type Painted, type Painting } from './cityPainter.ts';
import { CELL, LOT_SIZE, type Floors, type Footprint, type Pt } from './town/geometry.ts';
import { HOUSE_VARIANTS, houseKind } from './houses.ts';
import { styleOf, type ArchCiv } from './architecture.ts';
import { townSpan, wonderModelKind, type SiteModel } from './wonderModels.ts';
import { modelGeometry, type LotModelKind } from './buildingCatalog.ts';
import type { RGB } from './rural/look.ts';
import { mulberry32 } from './rng.ts';

export interface CityLook {
  readonly civ: ArchCiv;
  readonly era: DressEra;
  readonly pop: number;
  // The town's tiles' middles (the center's first, at 0 0; its boroughs in
  // the order founded), and how much of each is built (cityPainter.ts `fill`).
  readonly tiles: readonly Pt[];
  readonly fill: readonly number[];
  // Each tile's wonder (built, or 'scaffold' for one going up), or none.
  readonly wonders: readonly (SiteModel | null)[];
  readonly walled: boolean;
  readonly seed: number;
  // The town's tile whose dry land a point is (its place in `tiles`), or -1.
  readonly land: (p: Pt) => number;
  // More land, taken only if the center holds too little on `land` (cityProps.ts: its beach).
  readonly spare?: (p: Pt) => number;
}
export interface DressedBuilding {
  readonly model: LotModelKind;
  readonly at: Pt;
  readonly yaw: number;                   // its front, in the tile
  readonly hw: number; readonly hd: number; // its footprint's half extents (model units, stretched)
  readonly scale: number;                 // model units → tile steps
  readonly sx: number; readonly sz: number; // stretched across its front, and deep (1: as built)
  readonly variant: number;               // a random draw of its own (shade)
  readonly stage: number;                 // the town's tile it was built with (0: the center)
}
export interface DressedCity {
  readonly painting: Painting;
  readonly buildings: readonly DressedBuilding[];
  readonly roadRgb: RGB;
  readonly wall: readonly Pt[] | null;    // a closed ring (first point repeated)
}

// A city's walls: round the buildings of its center (the outline of all their corners,
// WALL_ROOM out from it), in pieces no longer than WALL_PIECE (a tower at
// every other joint: cityProps.ts). Closed: the first point repeated.
const WALL_PIECE = 0.13;
function wallRound(p: Painting): Pt[] | null {
  const at = (x: number, y: number): Pt => ({ x: p.origin.x + (x * p.u.x + y * p.v.x) * p.unit, y: p.origin.y + (x * p.u.y + y * p.v.y) * p.unit });
  const out = hullRound(p.buildings.filter((b) => b.stage === 0).flatMap((b) => [at(b.x0, b.y0), at(b.x1, b.y0), at(b.x1, b.y1), at(b.x0, b.y1)]), WALL_ROOM);
  if (!out) return null;
  const n = out.length;
  const ring: Pt[] = [];
  out.forEach((a, i) => {
    const b = out[(i + 1) % n]!, k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / WALL_PIECE));
    for (let j = 0; j < k; j++) ring.push({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k });
  });
  return [...ring, ring[0]!];
}
// The eras a city is dressed for, the game's seven in four: Ancient,
// Classical and Medieval, Renaissance and Industrial, Modern and Information
// (cityProps.ts DRESS_ERA). Each builds a floor higher than the last, but
// the Modern era, which raises skyscrapers over the Industrial's four floors.
export type DressEra = 0 | 1 | 2 | 3 | 4;
export const DRESS_ERA_NAME: readonly string[] = ['Ancient', 'Classical–Medieval', 'Renaissance', 'Industrial', 'Modern–Information'];
// Roads by era: dirt, paving, asphalt.
const ROAD_RGB: Record<DressEra, RGB> = { 0: [0.55, 0.49, 0.39], 1: [0.47, 0.45, 0.42], 2: [0.47, 0.45, 0.42], 3: [0.47, 0.45, 0.42], 4: [0.3, 0.3, 0.31] };
// Skyscrapers: one per this many citizens, from the Modern era (none
// before) and from this size (none in a smaller city).
const SKYSCRAPER_PER = 3;
const SKYSCRAPER_FROM = 10;

// The heights each era builds (floorsOf below; the Buildings page shows them).
export const ERA_HEIGHTS: Record<DressEra, readonly Floors[]> = { 0: [1], 1: [1, 2], 2: [1, 2, 3], 3: [2, 3, 4], 4: [2, 3, 4, 12] };
// The first era that builds a height.
export const firstEra = (f: Floors): DressEra => ([0, 1, 2, 3, 4] as const).find((e) => ERA_HEIGHTS[e].includes(f)) ?? 4;
// The house model for a painted rectangle (front × depth, units): the
// footprint of whole cells that covers it (UNITS_PER_CELL units a cell),
// squeezed to it across its floor plan where it falls short (by a sixth at most).
export function fitHouse(front: number, depth: number): { fp: Footprint; sx: number; sz: number } {
  const cf = Math.ceil(front / UNITS_PER_CELL), cd = Math.ceil(depth / UNITS_PER_CELL);
  return { fp: `b${cf}${cd}` as Footprint, sx: front / (UNITS_PER_CELL * cf), sz: depth / (UNITS_PER_CELL * cd) };
}

const box = new Map<LotModelKind, readonly [number, number]>();
const halfExtents = (k: LotModelKind): readonly [number, number] => {
  let r = box.get(k);
  if (!r) {
    const g = modelGeometry(k);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    r = [Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)];
    box.set(k, r);
  }
  return r;
};

// How many of a city's n buildings stand at each height, by its era and
// size (`tall`: a share that grows with the city): Classical–Medieval, the
// tall share two floors, the rest one; Renaissance, half of it three
// floors, the rest of it and a fifth more two, the rest one; Industrial
// and on, half of it four, the rest of it three, the rest two.
export function heightsOf(era: DressEra, pop: number, n: number): Record<Height, number> {
  const tall = Math.min(0.8, Math.max(0.15, pop / 20));
  // (Shares, tallest first, each the share at that height or taller.)
  const upTo: [Height, number][] = era === 0 ? [[1, 1]] : era === 1 ? [[2, tall], [1, 1]] : era === 2 ? [[3, tall * 0.5], [2, tall + 0.2], [1, 1]] : [[4, tall * 0.5], [3, tall], [2, 1]];
  const out: Record<Height, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let done = 0;
  for (const [h, share] of upTo) { const k = Math.min(n, Math.round(n * share)) - done; out[h] = Math.max(0, k); done += out[h]; }
  return out;
}

// How much of its rectangle a wonder fills, across and deep.
const WONDER_FIT = 0.95;
// A center with room for fewer buildings than this builds on its spare land too (its beach).
const CRAMPED = 8;

export function dressCity(c: CityLook): DressedCity {
  // The town on its land, stage by stage (cityPainter.ts), as much of each
  // as asked; then its buildings' heights by its era and size, the tallest
  // nearest the middle; then its walls round its center.
  // (Each wonder's rectangle: its model's own shape, as large as it stands in a town, a hair of room round it.)
  const sized = c.wonders.map((w) => {
    if (!w) return null;
    const [hw, hd] = halfExtents(wonderModelKind(w)), scale = townSpan(w) / (2 * Math.max(hw, hd));
    const units = (half: number) => Math.max(6, Math.ceil((2 * half * scale) / (WONDER_FIT * UNIT)));
    return { scale, front: units(hw), depth: units(hd) };
  });
  const ask = (land: (p: Pt) => number) => paintCity({ seed: c.seed, tiles: c.tiles, land, fill: c.fill, walled: c.walled, wonders: sized.flatMap((w, i) => (w ? [{ stage: i, front: w.front, depth: w.depth }] : [])) });
  let painting = ask(c.land);
  if (c.spare && (painting.room[0] ?? 0) < CRAMPED) { const p = ask(c.spare); if ((p.room[0] ?? 0) > (painting.room[0] ?? 0)) painting = p; }
  // Heights: each building's rank from the middle (with a draw of its own,
  // so lower ones mix in among the tall), the tallest shares first.
  const houses = painting.buildings.map((b, n) => ({ b, n })).filter((x) => x.b.kind === 'building');
  const rank = houses.map(({ b, n }) => ({ n, b, d: Math.hypot(b.at.x, b.at.y) * (0.75 + 0.5 * mulberry32(c.seed * 131 + n * 7 + 3)()) })).sort((a, b) => a.d - b.d);
  const want = c.era >= 4 && c.pop >= SKYSCRAPER_FROM ? Math.floor(c.pop / SKYSCRAPER_PER) : 0;
  const floors = new Map<number, Floors>();
  // (Skyscrapers: the nearest the middle of those on the largest lots.)
  let towers = 0;
  for (const x of rank) if (towers < want && x.b.front >= SIZES.skyscraper[0]![0] && x.b.depth >= SIZES.skyscraper[0]![1]) { floors.set(x.n, 12); towers++; }
  const rest = rank.filter((x) => !floors.has(x.n)), heights = heightsOf(c.era, c.pop, rest.length);
  let k = 0;
  for (const h of [4, 3, 2, 1] as const) for (let i = 0; i < heights[h]; i++) { const x = rest[k++]; if (x) floors.set(x.n, h); }
  for (; k < rest.length; k++) floors.set(rest[k]!.n, 1);
  const buildings = painting.buildings.map((b: Painted, n): DressedBuilding => {
    const rand = mulberry32(c.seed * 31 + n + 1);
    if (b.kind === 'wonder') {
      const model = wonderModelKind(c.wonders[b.stage]!);
      const [hw, hd] = halfExtents(model);
      // (In its rectangle, a hair inside, never stretched.)
      const scale = Math.min(sized[b.stage]!.scale, WONDER_FIT * Math.min((b.front * painting.unit) / (2 * hw), (b.depth * painting.unit) / (2 * hd)));
      return { model, at: b.at, yaw: b.yaw, hw, hd, scale, sx: 1, sz: 1, variant: rand(), stage: b.stage };
    }
    const { fp, sx, sz } = fitHouse(b.front, b.depth), fl = floors.get(n) ?? 1;
    const model = houseKind(styleOf(c.civ, fl), fp, fl, Math.floor(rand() * HOUSE_VARIANTS));
    const [hw, hd] = LOT_SIZE[fp];
    return { model, at: b.at, yaw: b.yaw, hw: hw * sx, hd: hd * sz, scale: CITY_CELL / CELL, sx, sz, variant: rand(), stage: b.stage };
  });
  return { painting, buildings, roadRgb: ROAD_RGB[c.era], wall: c.walled ? wallRound(painting) : null };
}
