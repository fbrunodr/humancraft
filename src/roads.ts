// Roads between cities (design doc "Cities: Feel & Play", city look v1).
// A road is where one was laid, tile by tile (game.ts road: by workers),
// and on a city's own tile; road tiles next to each other join. Routes
// (what the computer's workers plan, what the dev pages lay) take the
// cheapest land way: flat open ground is cheap, forests and hills cost
// more, mountains and water are never crossed (rivers run on tile edges,
// so they never block a route). Pure: the same world gives the same roads.

import * as THREE from 'three';
import type { Game } from './game.ts';
import { USE, isTown } from './cities.ts';

export const ROAD_HALF_WIDTH = 0.03; // half width of a road between cities (tile steps)
const MAX_ROUTE = 14;         // tiles: no planned link between two cities longer than this (as the crow flies)

export interface Road {
  a: number;      // city ids (-1: a stretch the workers laid)
  b: number;
  tiles: number[]; // from a's center to b's center
}

// Cost of stepping onto a tile (undefined: impassable).
function stepCost(g: Game, t: number): number | undefined {
  if (g.isWater(t)) return undefined;
  const r = g.relief[t];
  if (r === 'mountains') return undefined; // (no one walks them, and no road is laid there)
  return g.moveCost(t) + (r === 'hills' ? 1 : 0);
}

// The roads as they are: those laid on the tiles (game.ts road: by the
// workers), each stretch from a city or a fork to the next. A tile's road
// joins every road beside it: two roads side by side are one.
export function planRoads(g: Game): Road[] {
  const nbrs = (t: number) => g.tiles[t]!.neighbors.filter((n) => g.hasRoad(n));
  const stop = (t: number) => g.use[t] === USE.center || nbrs(t).length !== 2;
  const seen = new Set<number>(), key = (a: number, b: number) => (a < b ? a * g.N + b : b * g.N + a);
  const roads: Road[] = [];
  const walk = (a: number, b: number) => {
    const tiles = [a, b];
    seen.add(key(a, b));
    for (let prev = a, cur = b; !stop(cur); ) {
      const next = nbrs(cur).find((n) => n !== prev)!;
      if (seen.has(key(cur, next))) break;
      seen.add(key(cur, next));
      tiles.push(next);
      prev = cur; cur = next;
    }
    roads.push({ a: -1, b: -1, tiles });
  };
  const nodes: number[] = [];
  for (let t = 0; t < g.N; t++) if (g.road[t] === 1 || (g.use[t] === USE.center && nbrs(t).length)) nodes.push(t);
  // (From the cities, the ends and the forks first; then what is left: rings.)
  for (const t of nodes) if (stop(t)) for (const n of nbrs(t)) if (!seen.has(key(t, n))) walk(t, n);
  for (const t of nodes) for (const n of nbrs(t)) if (!seen.has(key(t, n))) walk(t, n);
  return roads;
}

// Where a civ's roads would best run (what the computer's workers lay):
// its own cities joined with the least road. The nearest two (by the
// cheapest land route) first, then the next nearest not yet joined
// through others, until none is left to join (Kruskal's way, as
// linkCities below); each route following the roads there are and those
// already planned, which cost next to nothing, so the network forks
// rather than running two roads side by side. No second way between two
// cities already joined: a worker's charges are few, and a road joins a
// city to the rest whichever way it runs. Never over water, mountains or
// another civ's land (unless a road runs there already); no single link
// longer than MAX_ROUTE as the crow flies. The tiles, per civ.
export function civRoads(g: Game): Map<number, Set<number>> {
  const out = new Map<number, Set<number>>();
  const owners = [...new Set(g.cities.map((c) => c.owner))].sort((a, b) => a - b);
  for (const owner of owners) {
    const cities = g.cities.filter((c) => c.owner === owner).sort((a, b) => a.id - b.id);
    const plan = new Set<number>();
    out.set(owner, plan);
    if (cities.length < 2) continue;
    // (Its workers lay road on its own land and no one's.)
    const open = (t: number): number | undefined => {
      const o = g.ownerOf(t);
      return o >= 0 && o !== owner && !g.hasRoad(t) ? undefined : stepCost(g, t);
    };
    const links: { a: number; b: number; d: number }[] = [];
    for (let i = 0; i < cities.length; i++) for (let j = i + 1; j < cities.length; j++) {
      if (g.approxDist(cities[i]!.tile, cities[j]!.tile) > MAX_ROUTE) continue;
      const r = route(g, cities[i]!.tile, cities[j]!.tile, open);
      if (r) links.push({ a: i, b: j, d: r.cost });
    }
    links.sort((x, y) => x.d - y.d || x.a - y.a || x.b - y.b);
    const group = cities.map((_, i) => i), find = (i: number): number => { while (group[i] !== i) i = group[i] = group[group[i]!]!; return i; };
    for (const { a, b } of links) {
      const ra = find(a), rb = find(b);
      if (ra === rb) continue;
      const r = route(g, cities[a]!.tile, cities[b]!.tile, (t) => { const c = open(t); return c === undefined ? undefined : g.hasRoad(t) || plan.has(t) ? 0.2 : c; });
      if (!r) continue;
      group[ra] = rb;
      for (const t of r.tiles) if (g.use[t] !== USE.center) plan.add(t);
    }
  }
  return out;
}

// Every city joined by road to every other it can reach by land, with the
// least road: the cities nearest each other (by the cheapest land route)
// joined first, then the next nearest that aren't yet joined through
// others, until none is left to join (Kruskal's way; cities with the sea,
// a lake or a mountain range wholly between them stay apart). A route goes
// along roads already laid where it can, so the network forks rather than
// running two roads side by side. Laid on the tiles as workers lay them
// (game.ts road), in place of whatever roads there were: for the dev pages'
// ready-made worlds, where no worker ever works. Returns how many tiles.
export function linkCities(g: Game): number {
  const cities = [...g.cities].sort((a, b) => a.id - b.id);
  g.road.fill(0);
  // (From a tile over all the land it reaches: the cost to each tile, and the way back.)
  const spread = (from: number, cost: (t: number) => number | undefined, until = -1): { dist: Float64Array; came: Int32Array } => {
    const dist = new Float64Array(g.N).fill(Infinity), came = new Int32Array(g.N).fill(-1);
    const heap: [number, number][] = [[0, from]];
    dist[from] = 0;
    const push = (e: [number, number]) => { let i = heap.push(e) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p]![0] <= e[0]) break; heap[i] = heap[p]!; i = p; } heap[i] = e; };
    const pop = (): [number, number] => {
      const top = heap[0]!, last = heap.pop()!;
      if (heap.length) {
        let i = 0;
        for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1]![0] < heap[c]![0]) c++; if (heap[c]![0] >= last[0]) break; heap[i] = heap[c]!; i = c; }
        heap[i] = last;
      }
      return top;
    };
    while (heap.length) {
      const [d, t] = pop();
      if (d > dist[t]!) continue;
      if (t === until) break;
      for (const n of g.tiles[t]!.neighbors) {
        const c = cost(n);
        if (c === undefined) continue;
        if (d + c < dist[n]!) { dist[n] = d + c; came[n] = t; push([d + c, n]); }
      }
    }
    return { dist, came };
  };
  const land = (t: number) => stepCost(g, t);
  const links: { a: number; b: number; d: number }[] = [];
  cities.forEach((c, i) => {
    const { dist } = spread(c.tile, land);
    for (let j = i + 1; j < cities.length; j++) { const d = dist[cities[j]!.tile]!; if (Number.isFinite(d)) links.push({ a: i, b: j, d }); }
  });
  links.sort((x, y) => x.d - y.d || x.a - y.a || x.b - y.b);
  const group = cities.map((_, i) => i), find = (i: number): number => { while (group[i] !== i) i = group[i] = group[group[i]!]!; return i; };
  let laid = 0;
  for (const { a, b } of links) {
    const ra = find(a), rb = find(b);
    if (ra === rb) continue;
    group[ra] = rb;
    // (Along the roads there are, where they serve: they cost next to nothing to follow.)
    const to = cities[b]!.tile, { came } = spread(cities[a]!.tile, (t) => { const c = land(t); return c === undefined ? undefined : g.hasRoad(t) ? 0.2 : c; }, to);
    for (let t = came[to]!; t >= 0 && t !== cities[a]!.tile; t = came[t]!) if (g.use[t] !== USE.center && !g.road[t]) { g.road[t] = 1; laid++; }
  }
  g.roadVersion++;
  return laid;
}

// Cheapest land route between two tiles (Dijkstra with a distance bound,
// `cost` the price of stepping onto a tile, undefined: no way), or null.
function route(g: Game, from: number, to: number, cost: (t: number) => number | undefined): { tiles: number[]; cost: number } | null {
  const limit = g.approxDist(from, to) * 2 + 4;
  const dist = new Map<number, number>([[from, 0]]);
  const came = new Map<number, number>();
  const open: [number, number][] = [[0, from]];
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i]![0] < open[bi]![0]) bi = i;
    const [d, t] = open.splice(bi, 1)[0]!;
    if (t === to) break;
    if (d > (dist.get(t) ?? Infinity)) continue;
    for (const n of g.tiles[t].neighbors) {
      if (g.approxDist(n, from) > limit) continue;
      const c = n === to ? 1 : cost(n);
      if (c === undefined) continue;
      const nd = d + c;
      if (nd < (dist.get(n) ?? Infinity)) { dist.set(n, nd); came.set(n, t); open.push([nd, n]); }
    }
  }
  if (!came.has(to)) return null;
  const tiles = [to];
  for (let t = to; t !== from; ) { t = came.get(t)!; tiles.push(t); }
  return { tiles: tiles.reverse(), cost: dist.get(to)! };
}

// The roads as drawn: one graph of points joined by smooth curves.
//   A point for every tile that carries road: a road tile's, a town tile's (its center or a borough). Where it
//   stands is the caller's to say (`at`: a road tile's painted middle, the middle of a town tile's buildings;
//   the tile's own center otherwise).
//   An edge between a road tile and every road or town tile beside it. A town's tiles are not joined to each
//   other: a road comes to each town tile it lies beside, and ends at that tile's point, among its buildings.
//   At a point, the edges lying straightest across it are paired and run through as one line (roadPiece: the
//   main line; on a hex, more pairs straight across cross it); every other edge ends there, on the line it
//   meets. Strung through their pairs from point to point, the edges make the lines.
//   A line is a centripetal Catmull-Rom curve through its points (no loop or cusp, however unevenly they lie).
// Houses come first: a town is laid out with no regard to its roads, which lie under whatever stands on them
// (cityProps.ts). `on`: the tile each point of a line belongs to (the nearer of the two its stretch joins).
// `level`: render.ts lays a line a hair over or under those it crosses or meets (a crossing line over the main
// one, one ending on it under).
export interface RoadLine { a: number; b: number; points: THREE.Vector3[]; on: number[]; ends: [number | null, number | null]; level: number }

// A tile's piece: its main lines (pairs of sides), its branches (a side, the main line it joins and which
// end of it it heads for) and its spur (a lone side). Sides: indices into the tile's neighbours.
export interface RoadPiece { mains: [number, number][]; branches: { side: number; main: number; toward: 0 | 1 }[]; spur: number | null }
export function roadPiece(sides: readonly number[], around: number): RoadPiece {
  const apart = (i: number, j: number) => Math.min((j - i + around) % around, (i - j + around) % around), straight = Math.floor(around / 2);
  let left = [...sides];
  const take = (gap: number): [number, number] | null => {
    for (let x = 0; x < left.length; x++) for (let y = x + 1; y < left.length; y++) if (apart(left[x]!, left[y]!) === gap) {
      const pair: [number, number] = [left[x]!, left[y]!];
      left = left.filter((v) => v !== pair[0] && v !== pair[1]);
      return pair;
    }
    return null;
  };
  const mains: [number, number][] = [];
  if (sides.length >= 2) for (let gap = straight; gap >= 1 && !mains.length; gap--) { const m = take(gap); if (m) mains.push(m); }
  // (More lines straight across, on a hex: they cross the first.)
  if (around % 2 === 0) for (let m = mains.length ? take(straight) : null; m; m = take(straight)) mains.push(m);
  // (A branch joins the main line it meets most gently, heading for that line's further end.)
  const branches = !mains.length ? [] : left.map((side) => {
    let best = 0, score = -1;
    mains.forEach((m, k) => { const sc = Math.max(apart(side, m[0]), apart(side, m[1])); if (sc > score) { score = sc; best = k; } });
    const m = mains[best]!;
    return { side, main: best, toward: (apart(side, m[0]) >= apart(side, m[1]) ? 0 : 1) as 0 | 1 };
  });
  return { mains, branches, spur: !mains.length && sides.length === 1 ? sides[0]! : null };
}

export function roadLines(g: Game, at: (t: number) => THREE.Vector3 = (t) => g.tiles[t]!.center): RoadLine[] {
  const town = (t: number) => isTown(g.use[t]);
  // The edges: each tile's, as the sides (indices into its neighbours) they leave it by.
  const sidesOf = new Map<number, number[]>();
  const join = (a: number, b: number) => {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const i = g.tiles[x]!.neighbors.indexOf(y), l = sidesOf.get(x);
      if (l) { if (!l.includes(i)) l.push(i); } else sidesOf.set(x, [i]);
    }
  };
  for (let t = 0; t < g.N; t++) {
    // (A town's tiles are not joined to each other: only roads come to them.)
    if (!g.road[t] || town(t)) continue;
    if (!sidesOf.has(t)) sidesOf.set(t, []);
    for (const n of g.tiles[t]!.neighbors) if (g.hasRoad(n)) join(t, n);
  }
  // Each point's lines through it: which side each side runs on to (none: it ends there), and how it lies.
  const onward = new Map<number, Map<number, number>>(), lies = new Map<number, Map<number, number>>();
  for (const [t, sides] of sidesOf) {
    const piece = roadPiece([...sides].sort((x, y) => x - y), g.tiles[t]!.neighbors.length), on = new Map<number, number>(), lv = new Map<number, number>();
    piece.mains.forEach(([i, j], k) => { on.set(i, j); on.set(j, i); lv.set(i, k); lv.set(j, k); });
    piece.branches.forEach((br, k) => lv.set(br.side, -1 - 0.3 * k));
    onward.set(t, on); lies.set(t, lv);
  }
  const key = (a: number, b: number) => (a < b ? a * g.N + b : b * g.N + a), done = new Set<number>();
  const sideTo = (a: number, b: number) => g.tiles[a]!.neighbors.indexOf(b);
  // A line from `a` out by `b`, on through each point's pairing to where it ends (or comes round to itself).
  const string = (a: number, b: number): { tiles: number[]; level: number } => {
    const tiles = [a, b];
    let level = lies.get(a)?.get(sideTo(a, b)) ?? 0;
    done.add(key(a, b));
    for (let prev = a, cur = b; ; ) {
      const inBy = sideTo(cur, prev), out = onward.get(cur)?.get(inBy);
      const lv = lies.get(cur)?.get(inBy) ?? 0;
      // (Over the main line where it crosses one; under, where it only ends on one.)
      if (lv > 0 || (lv < 0 && level === 0 && out === undefined)) level = lv;
      if (out === undefined) break;
      const next = g.tiles[cur]!.neighbors[out]!;
      if (done.has(key(cur, next))) break;
      done.add(key(cur, next));
      tiles.push(next);
      prev = cur; cur = next;
    }
    return { tiles, level };
  };
  const strokes: { tiles: number[]; level: number }[] = [];
  // (From each end first: a side that runs on to none; then whatever is left: rings.)
  for (const [t, sides] of sidesOf) for (const i of sides) {
    const n = g.tiles[t]!.neighbors[i]!;
    if (!done.has(key(t, n)) && onward.get(t)?.get(i) === undefined) strokes.push(string(t, n));
  }
  for (const [t, sides] of sidesOf) for (const i of sides) {
    const n = g.tiles[t]!.neighbors[i]!;
    if (!done.has(key(t, n))) strokes.push(string(t, n));
  }
  // The curve through a line's points.
  const SAMPLES = 10;
  const out: RoadLine[] = [];
  for (const st of strokes) {
    const P = st.tiles.map((t) => at(t)), n = P.length, ring = n > 3 && st.tiles[0] === st.tiles[n - 1];
    // (Beyond an end: the end mirrored through, so the line leaves it straight; round a ring, its own points.)
    const pt = (i: number): THREE.Vector3 => (i >= 0 && i < n ? P[i]! : ring ? P[i < 0 ? n - 2 + (i + 1) : i - n + 1]! : i < 0 ? P[0]!.clone().multiplyScalar(2).sub(P[1]!) : P[n - 1]!.clone().multiplyScalar(2).sub(P[n - 2]!));
    const points: THREE.Vector3[] = [], on: number[] = [];
    for (let i = 0; i + 1 < n; i++) {
      const p0 = pt(i - 1), p1 = pt(i), p2 = pt(i + 1), p3 = pt(i + 2);
      const t0 = 0, t1 = t0 + Math.sqrt(p0.distanceTo(p1)) || 1e-6, t2 = t1 + Math.sqrt(p1.distanceTo(p2)), t3 = t2 + (Math.sqrt(p2.distanceTo(p3)) || 1e-6);
      const mix = (a: THREE.Vector3, b: THREE.Vector3, ta: number, tb: number, t: number) => a.clone().multiplyScalar((tb - t) / (tb - ta)).addScaledVector(b, (t - ta) / (tb - ta));
      for (let k = i === 0 ? 0 : 1; k <= SAMPLES; k++) {
        const t = t1 + ((t2 - t1) * k) / SAMPLES;
        const a1 = mix(p0, p1, t0, t1, t), a2 = mix(p1, p2, t1, t2, t), a3 = mix(p2, p3, t2, t3, t);
        const b1 = mix(a1, a2, t0, t2, t), b2 = mix(a2, a3, t1, t3, t);
        points.push(mix(b1, b2, t1, t2, t).normalize());
        on.push(k * 2 <= SAMPLES ? st.tiles[i]! : st.tiles[i + 1]!);
      }
    }
    if (points.length > 1) out.push({ a: -1, b: -1, points, on, ends: [null, null], level: st.level });
  }
  // (A road on its own tile, joined to nothing: a short length of it across its point.)
  for (const [t, sides] of sidesOf) {
    if (sides.length) continue;
    const c = at(t), d = g.tiles[t]!.center.clone().lerp(g.tiles[g.tiles[t]!.neighbors[0]!]!.center, 0.15).sub(g.tiles[t]!.center);
    out.push({ a: -1, b: -1, points: [c.clone().sub(d).normalize(), c.clone(), c.clone().add(d).normalize()], on: [t, t, t], ends: [null, null], level: 0 });
  }
  return out;
}
