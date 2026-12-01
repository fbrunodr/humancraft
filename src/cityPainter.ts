// The city painter: what a city's town shows, grown from its middle rather
// than drawn by hand, over its center tile and then, one after another in
// the order they were founded, its boroughs (a `stage` each). Buildings are
// rectangles of a grid (UNIT; SIZES): a building 10 or 13 units a side, a
// wonder its own footprint (asked for; as large as one standing beside a
// city: one to a tile).
// Guarantees (test/cityPainter.test.ts):
//   1. no two buildings touch, not even at a corner: at least GAP apart;
//   2. two buildings are joined when their facing sides are exactly GAP
//      apart and overlap (side by side, not corner to corner);
//   3. every building is joined, through others, to the first, which stands
//      as near the middle as it fits in the largest stretch of the center's
//      land; but where water (or the town's own walls) parts its land, the
//      town starts again on the far side as near itself as it can, and the
//      two are linked (`links`: a bridge, a gate);
//   4. a tile's wonder stands as near that tile's middle as it fits, the
//      first thing built there;
//   5. the town grows in a fixed order: each stage is built to the last
//      building its land holds before the next begins, the same buildings
//      in the same places whatever comes after. How much of it stands is
//      asked for per stage (`fill`), so a town grows toward its newest
//      borough and is never drawn anew as it does;
//   6. roads fill the gap between each joined pair, from the end of one
//      building to the end of the other, the corners where they meet, and
//      every gap inside the town (on dry ground); painted once (a set of
//      grid squares), never under a building.
//
// Pure: the tiles' middles in the painting's frame (the center's canonical
// hex, tile steps, inradius 0.5), a seed, and the land test. Each city turns
// the grid its own way, so towns differ.

import { mulberry32 } from './rng.ts';
import { pointInPoly, rhoOf, type Pt } from './town/geometry.ts';
import { MAX_CITY_WONDERS } from './cities.ts';

// A cell as the city is drawn (lot models' 0.0225 tile steps, drawn larger
// so a town reads from the board beside the trees: render.ts TREE_SCALE),
// and the grid's unit: a fifth of it.
export const CITY_CELL = 0.0225 * 1.3 * 1.25;
export const UNITS_PER_CELL = 5;
export const UNIT = CITY_CELL / UNITS_PER_CELL;
// A street's width (units): the gap between two joined buildings.
export const GAP = 2;
// (As many as a city may have: cities.ts.)
export const MAX_WONDERS = MAX_CITY_WONDERS;
export type Kind = 'building' | 'skyscraper' | 'wonder';
// A building's height (floors; a skyscraper's is its own).
export type Height = 1 | 2 | 3 | 4;
export const HEIGHTS: readonly Height[] = [4, 3, 2, 1];
// Each kind's rectangles (units, either way round), the first most often.
// (`skyscraper`: a large lot, laid out among the others at a fixed pace
// whatever the era, LARGE below: a hall or a palace stands on it until the
// Modern era raises a tower there. cityDress.ts.)
export const SIZES: Record<Kind, readonly (readonly [number, number])[]> = {
  building: [[10, 10], [10, 13], [13, 10], [13, 13]],
  skyscraper: [[17, 17]],
  wonder: [[32, 32]],
};

// A building: its rectangle on the grid (units, [x0, x1) × [y0, y1)), its
// middle and front in the tile (front: the way it faces, toward a road;
// `front` its width along that side, `depth` back from it, units), and the
// stage it was built in (the town's tile it belongs to: 0 the center).
export interface Painted {
  readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number;
  readonly at: Pt;
  readonly yaw: number;
  readonly front: number; readonly depth: number;
  readonly stage: number;
  readonly kind: 'building' | 'wonder';
}
export interface Painting {
  readonly buildings: readonly Painted[];
  readonly roads: readonly (readonly Pt[])[];   // rectangles in the tile, merged from the road squares
  readonly reach: number;                       // the farthest a building reaches from the middle (tile steps)
  readonly room: readonly number[];             // how many buildings each stage's land holds (its wonder among them)
  // Where the town started again across water or its walls: from the new
  // start's middle to the nearest building's it had (tile steps).
  readonly links: readonly (readonly [Pt, Pt])[];
  // The grid: its middle and axes in the tile (for tests and tools).
  readonly origin: Pt; readonly u: Pt; readonly v: Pt;
  readonly unit: number;                        // a grid unit (tile steps)
}
export interface PaintInput {
  readonly seed: number;
  // The town's tiles' middles (the center's first, at 0 0), in the order founded.
  readonly tiles: readonly Pt[];
  // The town's tile whose land a point is (its place in `tiles`), land that
  // may be built on; -1 anywhere else (water, a beach, another tile's land:
  // buildings keep INSET from it); ROAD on a road through the town's land
  // (nothing stands on it, but buildings come up to it).
  readonly land: (p: Pt) => number;
  // Walled: its walls stand round the center's buildings, and its boroughs
  // keep clear of them (the town starts again outside: a link through a gate).
  readonly walled?: boolean;
  // How much of each stage stands (0 to 1 of what its land holds; 1 where not given).
  readonly fill?: readonly number[];
  // The wonders, each on its stage's tile: its footprint (units: `front` along its front, `depth` back from it).
  readonly wonders?: readonly { readonly stage: number; readonly front: number; readonly depth: number }[];
}

export const ROAD = -2;
// A city's walls stand this far out from its center's buildings, and its
// boroughs keep this far from the walls (tile steps).
export const WALL_ROOM = 0.035;
const WALL_CLEAR = 0.035;
// Gaps in a town this narrow or less (units, each side) are paved over.
const CLOSE = 3;
// Land kept round every building: in from its tile's border, the water and
// the beach (tile steps), and a margin of grid squares besides.
const INSET = 0.05, LAND_STEP = 0.02, MARGIN_ROOM = 0.013;
// How much a building lined up with its neighbours is passed over.
const STAGGER = 0.01;
// The grid reaches this far past the town's tiles' middles (tile steps).
const SPAN = 0.62;
// Two joined buildings overlap along their facing sides by this much at least (units).
const OVERLAP = 3;
// The town starts again (a link) only across a real break: this far at least from what stands (units).
const BREAK = 6;
// The fewest buildings a stage with any land shows.
const FEWEST = 3;
const NEVER = 255;
// How far out the center's own buildings stand (share of its inradius).
const RIM = 0.92;
// The largest piece of paving (units a side).
const PAVE = 12;

export function paintCity(inp: PaintInput): Painting {
  const rand = mulberry32(inp.seed);
  const turn = rand() * (Math.PI / 2);
  const u = { x: Math.cos(turn), y: Math.sin(turn) }, v = { x: -u.y, y: u.x };
  const origin = { x: (rand() - 0.5) * UNIT, y: (rand() - 0.5) * UNIT };
  const U = UNIT, MARGIN = Math.ceil(MARGIN_ROOM / U);
  const span = SPAN + inp.tiles.reduce((a, t) => Math.max(a, Math.hypot(t.x, t.y)), 0);
  const H = Math.ceil((span * Math.SQRT2) / U), N = 2 * H, stages = inp.tiles.length;
  const toTile = (x: number, y: number): Pt => ({ x: origin.x + (x * u.x + y * v.x) * U, y: origin.y + (x * u.y + y * v.y) * U });

  // The land, sampled every LAND_STEP round the town's tiles: whose it is,
  // and from which stage on each spot may be built (all the land within
  // INSET of it the town's by then; never, where any is not land at all).
  const LH = Math.ceil(span / LAND_STEP), LS = 2 * LH, owner = new Int8Array(LS * LS).fill(-1);
  for (let j = 0; j < LS; j++) for (let i = 0; i < LS; i++) {
    const p = { x: (i - LH + 0.5) * LAND_STEP, y: (j - LH + 0.5) * LAND_STEP };
    if (inp.tiles.some((t) => Math.hypot(p.x - t.x, p.y - t.y) < SPAN + INSET)) owner[j * LS + i] = inp.land(p);
  }
  const R = Math.ceil(INSET / LAND_STEP), from = new Uint8Array(LS * LS).fill(NEVER);
  for (let j = 0; j < LS; j++) for (let i = 0; i < LS; i++) {
    let s = owner[j * LS + i]!;
    for (let dj = -R; dj <= R && s >= 0; dj++) for (let di = -R; di <= R && s >= 0; di++) {
      if (di * di + dj * dj > R * R) continue;
      const x = i + di, y = j + dj, o = x >= 0 && y >= 0 && x < LS && y < LS ? owner[y * LS + x]! : -1;
      if (o !== ROAD) s = o < 0 ? -1 : Math.max(s, o);
    }
    if (s >= 0) from[j * LS + i] = s;
  }
  const at = (a: Int8Array | Uint8Array, none: number, p: Pt) => {
    const i = Math.floor(p.x / LAND_STEP) + LH, j = Math.floor(p.y / LAND_STEP) + LH;
    return i >= 0 && j >= 0 && i < LS && j < LS ? a[j * LS + i]! : none;
  };
  // On the grid: land at all, and the stage from which a building may cover
  // each square (the squares MARGIN round it free by then too).
  const land = new Uint8Array(N * N), raw = new Uint8Array(N * N), since = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const p = toTile(i - H + 0.5, j - H + 0.5);
    land[j * N + i] = at(owner, -1, p) >= 0 ? 1 : 0;
    raw[j * N + i] = at(from, NEVER, p);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let s = 0;
    for (let dj = -MARGIN; dj <= MARGIN; dj++) for (let di = -MARGIN; di <= MARGIN; di++) {
      const a = i + di, b = j + dj;
      s = Math.max(s, a >= 0 && b >= 0 && a < N && b < N ? raw[b * N + a]! : NEVER);
    }
    // (Its center keeps within its own hexagon too, short of the rim: its walls stand round it on its own land.)
    since[j * N + i] = s === 0 && rhoOf(6, toTile(i - H + 0.5, j - H + 0.5)) > RIM ? (stages > 1 ? 1 : NEVER) : s;
  }
  // Sums over the grid, to ask whether a rectangle is all allowed at once.
  const sums = (ok: (q: number) => boolean) => {
    const s = new Int32Array((N + 1) * (N + 1));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) s[(j + 1) * (N + 1) + i + 1] = (ok(j * N + i) ? 1 : 0) + s[j * (N + 1) + i + 1]! + s[(j + 1) * (N + 1) + i]! - s[j * (N + 1) + i]!;
    return s;
  };
  const area = (s: Int32Array, x0: number, y0: number, x1: number, y1: number) => {
    const a = Math.max(0, x0 + H), b = Math.max(0, y0 + H), c = Math.min(N, x1 + H), d = Math.min(N, y1 + H);
    if (c <= a || d <= b) return 0;
    return s[d * (N + 1) + c]! - s[b * (N + 1) + c]! - s[d * (N + 1) + a]! + s[b * (N + 1) + a]!;
  };
  let allowed = sums((q) => since[q] === 0);
  const fits = (x0: number, y0: number, w: number, h: number) =>
    x0 >= -H && y0 >= -H && x0 + w <= H && y0 + h <= H && area(allowed, x0, y0, x0 + w, y0 + h) === w * h;

  // The middle the town grows from: that of the largest stretch of the
  // center's land (4-connected squares where a building may stand).
  const piece = new Int32Array(N * N).fill(-1);
  let largest = -1, largestSize = 0;
  for (let st = 0, label = 0; st < N * N; st++) {
    if (since[st] !== 0 || piece[st]! >= 0) continue;
    const stack = [st];
    piece[st] = label;
    let size = 0;
    while (stack.length) {
      const q = stack.pop()!, qi = q % N, qj = (q - qi) / N;
      size++;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const ni = qi + di, nj = qj + dj, nq = nj * N + ni;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N || since[nq] !== 0 || piece[nq]! >= 0) continue;
        piece[nq] = label;
        stack.push(nq);
      }
    }
    if (size > largestSize) { largestSize = size; largest = label; }
    label++;
  }
  let mx = 0, my = 0;
  for (let q = 0; q < N * N; q++) if (piece[q] === largest) { mx += (q % N) - H + 0.5; my += Math.floor(q / N) - H + 0.5; }
  if (largestSize > 0) { mx /= largestSize; my /= largestSize; }

  // Taken: every building's rectangle grown by GAP (nothing may stand there: guarantee 1).
  // (`along`: a wonder's front runs along x, its face then ±y; or along y.)
  interface Lot { kind: 'building' | 'wonder'; stage: number; x0: number; y0: number; w: number; h: number; shut: boolean; along?: 'x' | 'y' }
  const taken = new Uint8Array(N * N), placed: Lot[] = [], links: [Lot, Lot][] = [];
  const clear = (x0: number, y0: number, w: number, h: number) => {
    for (let j = y0; j < y0 + h; j++) for (let i = x0; i < x0 + w; i++) if (taken[(j + H) * N + i + H]) return false;
    return true;
  };
  const take = (l: Lot) => {
    for (let j = l.y0 - GAP; j < l.y0 + l.h + GAP; j++) for (let i = l.x0 - GAP; i < l.x0 + l.w + GAP; i++) if (i >= -H && j >= -H && i < H && j < H) taken[(j + H) * N + i + H] = 1;
    placed.push(l);
  };
  const joins = (x0: number, y0: number, w: number, h: number) => placed.reduce((a, p) => a + (joined(x0, y0, x0 + w, y0 + h, p.x0, p.y0, p.x0 + p.w, p.y0 + p.h) ? 1 : 0), 0);
  // Where a w × h rectangle may go beside p: GAP away on one of its sides,
  // overlapping it along that side; aligned with it (a row) or slid along it
  // (a lane that jogs).
  const beside = (p: Lot, w: number, h: number): [number, number][] => {
    const out: [number, number][] = [];
    for (let s = OVERLAP - h; s <= p.h - OVERLAP; s++) out.push([p.x0 + p.w + GAP, p.y0 + s], [p.x0 - GAP - w, p.y0 + s]);
    for (let s = OVERLAP - w; s <= p.w - OVERLAP; s++) out.push([p.x0 + s, p.y0 + p.h + GAP], [p.x0 + s, p.y0 - GAP - h]);
    return out;
  };
  const [SW, SH] = SIZES.building[0]!;
  // (A building with no room left beside it for even the smallest is not asked again, until the land grows.)
  const hasRoom = (p: Lot) => beside(p, SW, SH).some(([x, y]) => fits(x, y, SW, SH) && clear(x, y, SW, SH));
  // How far apart two rectangles stand (units; 0 if they overlap).
  const apart = (x0: number, y0: number, w: number, h: number, p: Lot) => Math.hypot(Math.max(0, p.x0 - (x0 + w), x0 - (p.x0 + p.w)), Math.max(0, p.y0 - (y0 + h), y0 - (p.y0 + p.h)));
  // A fresh start for a w × h rectangle, joined to nothing: the spot that
  // scores best (`score`), `far` at least from everything standing.
  const start = (w: number, h: number, far: number, score: (cx: number, cy: number, near: number) => number): { x: number; y: number; near: Lot | null } | null => {
    let best: { x: number; y: number; near: Lot | null } | null = null, bs = -Infinity;
    for (let y = -H; y + h <= H; y++) for (let x = -H; x + w <= H; x++) {
      if (!fits(x, y, w, h) || !clear(x, y, w, h)) continue;
      let near: Lot | null = null, nd = Infinity;
      for (const p of placed) { const d = apart(x, y, w, h, p); if (d < nd) { nd = d; near = p; } }
      if (nd < far) continue;
      const sc = score(x + w / 2, y + h / 2, nd);
      if (sc > bs) { bs = sc; best = { x, y, near }; }
    }
    return best;
  };

  const r = mulberry32(inp.seed ^ 0x9e3779b9);
  const room: number[] = [];
  const gridOf = (p: Pt): Pt => { const x = p.x - origin.x, y = p.y - origin.y; return { x: (x * u.x + y * u.y) / U, y: (x * v.x + y * v.y) / U }; };
  for (let stage = 0; stage < stages; stage++) {
    const before = placed.length;
    if (stage > 0) { allowed = sums((q) => since[q]! <= stage); for (const p of placed) p.shut = false; }
    // Its wonder first: as near its tile's middle as it fits.
    const wonder = inp.wonders?.find((x) => x.stage === stage);
    if (wonder) {
      // (Either way round, whichever stands nearer the middle of its tile.)
      const m = gridOf(inp.tiles[stage]!), near = (cx: number, cy: number) => -Math.hypot(cx - m.x, cy - m.y);
      const ways = ([['x', wonder.front, wonder.depth], ['y', wonder.depth, wonder.front]] as const).flatMap(([along, w, h]) => { const spot = start(w, h, 0, near); return spot ? [{ along, w, h, spot, d: Math.hypot(spot.x + w / 2 - m.x, spot.y + h / 2 - m.y) }] : []; });
      const best = ways.sort((a, b) => a.d - b.d)[0];
      if (best) {
        const lot: Lot = { kind: 'wonder', stage, x0: best.spot.x, y0: best.spot.y, w: best.w, h: best.h, shut: false, along: best.along };
        if (best.spot.near && joins(lot.x0, lot.y0, lot.w, lot.h) === 0) links.push([lot, best.spot.near]);
        take(lot);
      }
    }
    for (let k = 0; ; k++) {
      // (A size drawn for it, the first most often; another if that one finds no room.
      // A large lot in its turn: more of them in the center, the first few dozen buildings.)
      const large = placed.length > 0 && (stage === 0 ? k < 26 && k % 4 === 2 : k % 8 === 4);
      const sizes = large ? [...SIZES.skyscraper, ...SIZES.building] : SIZES.building, first = large ? 0 : r() < 0.4 ? 0 : 1 + Math.floor(r() * (sizes.length - 1)), jitter = r();
      let done = false;
      for (const p of placed) if (!p.shut && !hasRoom(p)) p.shut = true;
      for (const [w, h] of [sizes[first]!, ...sizes.filter((_, i) => i !== first)]) {
        let best: [number, number] | null = null, bs = -Infinity, n = 0;
        if (!placed.length) {
          // The first: as near the middle as it fits, in the largest stretch of land.
          for (let y = -H; y + h <= H; y++) for (let x = -H; x + w <= H; x++) {
            if (piece[(y + H) * N + x + H] !== largest || !fits(x, y, w, h)) continue;
            const sc = -Math.hypot(x + w / 2 - mx, y + h / 2 - my);
            if (sc > bs) { bs = sc; best = [x, y]; }
          }
        } else for (const p of placed) {
          if (p.shut) continue;
          for (const [x0, y0] of beside(p, w, h)) {
            if (!fits(x0, y0, w, h) || !clear(x0, y0, w, h)) continue;
            const cx = x0 + w / 2, cy = y0 + h / 2, d = Math.hypot(cx - mx, cy - my) * U;
            // Near the middle, joining more neighbours (the town fills in),
            // and staggered against the ones beside it rather than squared up
            // in rows (a grown town, not a grid).
            const aligned = placed.some((q) => q.x0 === x0 || q.y0 === y0 || q.x0 + q.w === x0 + w || q.y0 + q.h === y0 + h) ? 1 : 0;
            // (A draw of its own for each spot, the same whatever else is asked: guarantee 5.)
            const draw = Math.abs(Math.sin((x0 * 12.9898 + y0 * 78.233 + (n++) * 0.37 + jitter * 43.7) * 43758.5453)) % 1;
            const sc = -d + 0.012 * joins(x0, y0, w, h) - STAGGER * aligned + 0.03 * draw;
            if (sc > bs) { bs = sc; best = [x0, y0]; }
          }
        }
        if (!best) continue;
        take({ kind: 'building', stage, x0: best[0], y0: best[1], w, h, shut: false });
        done = true;
        break;
      }
      if (done) continue;
      // No room beside anything: across a break (water, the walls), the
      // town starts again as near itself as it can; else this stage is full.
      if (!placed.length) break;
      const spot = start(SW, SH, BREAK, (_cx, _cy, near) => -near);
      if (!spot) break;
      const lot: Lot = { kind: 'building', stage, x0: spot.x, y0: spot.y, w: SW, h: SH, shut: false };
      if (spot.near) links.push([lot, spot.near]);
      take(lot);
    }
    room.push(placed.length - before);
    // Its walls, round what the center holds: the boroughs keep off them.
    if (stage === 0 && inp.walled && stages > 1) {
      const ring = hullRound(placed.flatMap((p) => [toTile(p.x0, p.y0), toTile(p.x0 + p.w, p.y0), toTile(p.x0 + p.w, p.y0 + p.h), toTile(p.x0, p.y0 + p.h)]), WALL_ROOM + WALL_CLEAR);
      if (ring) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (pointInPoly(toTile(i - H + 0.5, j - H + 0.5), ring)) since[j * N + i] = NEVER;
    }
  }

  // What stands of it: of each stage, its first share (`fill`), its wonder always.
  const shown: Lot[] = [];
  for (let stage = 0, k = 0; stage < stages; k += room[stage]!, stage++) {
    const all = placed.slice(k, k + room[stage]!), f = Math.min(1, Math.max(0, inp.fill?.[stage] ?? 1));
    shown.push(...all.slice(0, Math.min(all.length, Math.max(FEWEST, Math.ceil(f * all.length)))));
  }
  const stands = new Set(shown);

  // Roads: the gap between each joined pair (guarantee 6), as grid squares.
  const road = new Uint8Array(N * N);
  const mark = (x0: number, y0: number, x1: number, y1: number) => {
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (i >= -H && j >= -H && i < H && j < H) road[(j + H) * N + i + H] = 1;
  };
  for (let a = 0; a < shown.length; a++) for (let b = a + 1; b < shown.length; b++) {
    const p = shown[a]!, q = shown[b]!;
    const strip = gapBetween(p.x0, p.y0, p.x0 + p.w, p.y0 + p.h, q.x0, q.y0, q.x0 + q.w, q.y0 + q.h);
    if (strip) mark(...strip);
  }
  // The corners where roads meet (a road on one side across and one along).
  const inBuilding = new Uint8Array(N * N);
  for (const p of shown) for (let j = p.y0; j < p.y0 + p.h; j++) for (let i = p.x0; i < p.x0 + p.w; i++) inBuilding[(j + H) * N + i + H] = 1;
  const rd = (i: number, j: number) => (i >= 0 && j >= 0 && i < N && j < N ? road[j * N + i]! : 0);
  const corners: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (road[j * N + i] || inBuilding[j * N + i]) continue;
    const across = [1, 2].some((k) => rd(i - k, j) || rd(i + k, j)), along = [1, 2].some((k) => rd(i, j - k) || rd(i, j + k));
    if (across && along) corners.push(j * N + i);
  }
  for (const k of corners) road[k] = 1;
  // Everything inside painted too, so the town has no gaps: the buildings
  // and roads closed (grown by CLOSE squares, then shrunk back: narrow gaps
  // between them fill, the town's outline stays), and the holes enclosed
  // within; never on water.
  const grow = (a: Uint8Array, on: 0 | 1): Uint8Array => {
    // (Along the rows, then down the columns: a square of CLOSE either way.)
    const pass = (src: Uint8Array, dx: number, dy: number) => {
      const out = new Uint8Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let hit = false;
        for (let d = -CLOSE; d <= CLOSE && !hit; d++) {
          const x = i + d * dx, y = j + d * dy;
          hit = (x >= 0 && y >= 0 && x < N && y < N ? src[y * N + x]! : 0) === on;
        }
        out[j * N + i] = (on ? hit : !hit) ? 1 : 0;
      }
      return out;
    };
    return pass(pass(a, 1, 0), 0, 1);
  };
  const town = new Uint8Array(N * N);
  for (let q = 0; q < N * N; q++) town[q] = road[q] || inBuilding[q] ? 1 : 0;
  const closed = grow(grow(town, 1), 0);
  const outside = new Uint8Array(N * N), stack: number[] = [];
  for (let q = 0; q < N; q++) for (const k of [q, (N - 1) * N + q, q * N, q * N + N - 1]) if (!closed[k] && !outside[k]) { outside[k] = 1; stack.push(k); }
  while (stack.length) {
    const q = stack.pop()!, qi = q % N, qj = (q - qi) / N;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ni = qi + di, nj = qj + dj, nq = nj * N + ni;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N || closed[nq] || outside[nq]) continue;
      outside[nq] = 1;
      stack.push(nq);
    }
  }
  for (let q = 0; q < N * N; q++) if (!outside[q] && !inBuilding[q] && land[q]) road[q] = 1;
  // Merged into rectangles: runs along each row, then runs of equal rows.
  const roads: Pt[][] = [];
  const done = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!road[j * N + i] || done[j * N + i]) continue;
    // (No larger than PAVE a side: a piece of paving must follow the ground under it, and a large one would dip under its bumps.)
    let w = 1;
    while (w < PAVE && i + w < N && road[j * N + i + w] && !done[j * N + i + w]) w++;
    let h = 1;
    grow: for (; h < PAVE && j + h < N; h++) for (let x = i; x < i + w; x++) if (!road[(j + h) * N + x] || done[(j + h) * N + x]) break grow;
    for (let y = j; y < j + h; y++) for (let x = i; x < i + w; x++) done[y * N + x] = 1;
    const x0 = i - H, y0 = j - H, x1 = x0 + w, y1 = y0 + h;
    roads.push([toTile(x0, y0), toTile(x1, y0), toTile(x1, y1), toTile(x0, y1)]);
  }

  // Each building faces the joined neighbour nearest the middle (its road
  // there), or out.
  const middle = (p: Lot) => ({ x: p.x0 + p.w / 2, y: p.y0 + p.h / 2 });
  const rel = (p: Lot) => ({ x: p.x0 + p.w / 2 - mx, y: p.y0 + p.h / 2 - my });
  const buildings: Painted[] = shown.map((p) => {
    const m = middle(p);
    let face: { x: number; y: number } | null = null, fd = Infinity;
    for (const q of shown) {
      if (q === p || !joined(p.x0, p.y0, p.x0 + p.w, p.y0 + p.h, q.x0, q.y0, q.x0 + q.w, q.y0 + q.h)) continue;
      const mq = middle(q), rq = rel(q), d = Math.hypot(rq.x, rq.y);
      const f = { x: Math.abs(mq.x - m.x) > Math.abs(mq.y - m.y) ? Math.sign(mq.x - m.x) : 0, y: Math.abs(mq.x - m.x) > Math.abs(mq.y - m.y) ? 0 : Math.sign(mq.y - m.y) };
      // (A wonder's front is one of its two sides of that length: it faces a neighbour there, or none.)
      if (p.along && (p.along === 'x' ? f.y === 0 : f.x === 0)) continue;
      if (d < fd) { fd = d; face = f; }
    }
    const rr = rel(p);
    // (With none: a building faces out; a wonder in toward the middle of the town.)
    if (p.along) face ??= p.along === 'x' ? { x: 0, y: -Math.sign(rr.y) || 1 } : { x: -Math.sign(rr.x) || 1, y: 0 };
    face ??= Math.abs(rr.x) > Math.abs(rr.y) ? { x: Math.sign(rr.x) || 1, y: 0 } : { x: 0, y: Math.sign(rr.y) || 1 };
    const dir = { x: face.x * u.x + face.y * v.x, y: face.x * u.y + face.y * v.y };
    return {
      x0: p.x0, y0: p.y0, x1: p.x0 + p.w, y1: p.y0 + p.h,
      at: toTile(m.x, m.y), yaw: Math.atan2(dir.y, dir.x),
      front: face.x ? p.h : p.w, depth: face.x ? p.w : p.h,
      stage: p.stage, kind: p.kind,
    };
  });
  const reach = shown.reduce((a, p) => Math.max(a, ...[[p.x0, p.y0], [p.x0 + p.w, p.y0], [p.x0, p.y0 + p.h], [p.x0 + p.w, p.y0 + p.h]].map(([x, y]) => Math.hypot(toTile(x!, y!).x, toTile(x!, y!).y))), 0);
  const mid = (p: Lot) => { const m = middle(p); return toTile(m.x, m.y); };
  return { buildings, roads, reach, room, links: links.filter(([a, b]) => stands.has(a) && stands.has(b)).map(([a, b]) => [mid(a), mid(b)] as const), origin, u, v, unit: U };
}

// The outline of points (their convex hull, by Andrew's monotone chain),
// `room` out from it all round; null under three points.
export function hullRound(points: readonly Pt[], room: number): Pt[] | null {
  if (points.length < 3) return null;
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Pt[]) => { const h: Pt[] = []; for (const q of list) { while (h.length >= 2 && cross(h[h.length - 2]!, h[h.length - 1]!, q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  const hull = [...half(pts), ...half([...pts].reverse())];
  // (Each corner out along its corners' bisector, `room` from both sides.)
  const n = hull.length;
  return hull.map((q, i) => {
    const a = hull[(i + n - 1) % n]!, b = hull[(i + 1) % n]!;
    const na = { x: q.y - a.y, y: a.x - q.x }, nb = { x: b.y - q.y, y: q.x - b.x }, la = Math.hypot(na.x, na.y) || 1, lb = Math.hypot(nb.x, nb.y) || 1;
    const m = { x: na.x / la + nb.x / lb, y: na.y / la + nb.y / lb }, lm = Math.hypot(m.x, m.y) || 1, cos = Math.max(0.3, (m.x / lm) * (na.x / la) + (m.y / lm) * (na.y / la));
    // (The hull runs counter-clockwise: its sides' outward normals point right of them.)
    return { x: q.x + (m.x / lm) * room / cos, y: q.y + (m.y / lm) * room / cos };
  });
}

// Whether two rectangles are joined: facing sides exactly GAP apart,
// overlapping along them.
export function joined(ax0: number, ay0: number, ax1: number, ay1: number, bx0: number, by0: number, bx1: number, by1: number): boolean {
  return gapBetween(ax0, ay0, ax1, ay1, bx0, by0, bx1, by1) !== null;
}
// The road between two joined rectangles: the gap between their facing
// sides, from the end of one to the end of the other ([x0, y0, x1, y1],
// units), or null if they are not joined.
export function gapBetween(ax0: number, ay0: number, ax1: number, ay1: number, bx0: number, by0: number, bx1: number, by1: number): [number, number, number, number] | null {
  const overX = Math.min(ax1, bx1) - Math.max(ax0, bx0), overY = Math.min(ay1, by1) - Math.max(ay0, by0);
  if (overY > 0 && (bx0 - ax1 === GAP || ax0 - bx1 === GAP)) {
    const x0 = bx0 - ax1 === GAP ? ax1 : bx1;
    return [x0, Math.min(ay0, by0), x0 + GAP, Math.max(ay1, by1)];
  }
  if (overX > 0 && (by0 - ay1 === GAP || ay0 - by1 === GAP)) {
    const y0 = by0 - ay1 === GAP ? ay1 : by1;
    return [Math.min(ax0, bx0), y0, Math.max(ax1, bx1), y0 + GAP];
  }
  return null;
}
