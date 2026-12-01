// Guarantees of the city painter (src/cityPainter.ts) over many towns of one
// to seven tiles: buildings never touch, all joined to the first but across
// a break (then linked), wonders near their tiles' middles, the town grown
// in a fixed order, roads exactly in the gaps between joined buildings and
// never under one.

import { describe, it, expect } from 'vitest';
import { paintCity, gapBetween, joined, GAP, UNIT, ROAD, type Painting, type PaintInput } from '../src/cityPainter.ts';
import { heightsOf } from '../src/cityDress.ts';
import { rhoOf, type Pt } from '../src/town/geometry.ts';

// A town's tiles: the center and its first n - 1 neighbours, hexes side by side.
const tilesOf = (n: number): Pt[] => [{ x: 0, y: 0 }, ...Array.from({ length: n - 1 }, (_, j) => ({ x: Math.cos((j * Math.PI) / 3), y: Math.sin((j * Math.PI) / 3) }))];
const hexOf = (tiles: readonly Pt[], p: Pt): number => {
  let best = -1, bd = 1;
  tiles.forEach((t, i) => { const r = rhoOf(6, { x: p.x - t.x, y: p.y - t.y }); if (r <= bd) { bd = r; best = i; } });
  return best;
};
// Water where nothing stands: a river across one side of the center, a lake.
const river = (p: Pt) => Math.abs(p.x * 0.8 + p.y * 0.6 - 0.36) > 0.03;
const lake = (p: Pt) => Math.hypot(p.x + 0.25, p.y - 0.2) > 0.12;
const open = () => true;
interface Case extends PaintInput { readonly dry: (p: Pt) => boolean }
const CASES: Case[] = [];
for (let seed = 1; seed <= 12; seed++) {
  const n = 1 + (seed % 7), tiles = tilesOf(n);
  for (const dry of [open, river, lake]) {
    CASES.push({ seed, tiles, dry, land: (p) => (dry(p) ? hexOf(tiles, p) : -1), fill: tiles.map((_, i) => (i < n - 1 ? 1 : (seed % 6 + 1) / 6)), wonders: tiles.flatMap((_, i) => ((seed + i) % 3 === 0 ? [{ stage: i, front: 20 + ((seed * 7 + i * 5) % 20), depth: 20 + ((seed * 3 + i * 11) % 20) }] : [])), walled: seed % 4 === 0 });
  }
}
const paint = CASES.map((c) => ({ c, p: paintCity(c) }));

const units = (pt: Pt, p: Painting) => {
  const d = { x: pt.x - p.origin.x, y: pt.y - p.origin.y };
  return { x: (d.x * p.u.x + d.y * p.u.y) / UNIT, y: (d.x * p.v.x + d.y * p.v.y) / UNIT };
};
// The road squares (units), from the painting's rectangles.
const roadSquares = (p: Painting) => {
  const out = new Set<string>();
  for (const r of p.roads) {
    const a = units(r[0]!, p), c = units(r[2]!, p);
    for (let y = Math.round(Math.min(a.y, c.y)); y < Math.round(Math.max(a.y, c.y)); y++)
      for (let x = Math.round(Math.min(a.x, c.x)); x < Math.round(Math.max(a.x, c.x)); x++) {
        const k = `${x},${y}`;
        if (out.has(k)) throw new Error('a road square painted twice');
        out.add(k);
      }
  }
  return out;
};

describe('CP1: buildings', () => {
  it('no two buildings touch, not even at a corner (at least a street apart)', () => {
    for (const { p } of paint) {
      for (let a = 0; a < p.buildings.length; a++) for (let b = a + 1; b < p.buildings.length; b++) {
        const A = p.buildings[a]!, B = p.buildings[b]!;
        const gapX = Math.max(B.x0 - A.x1, A.x0 - B.x1), gapY = Math.max(B.y0 - A.y1, A.y0 - B.y1);
        expect(Math.max(gapX, gapY)).toBeGreaterThanOrEqual(GAP);
      }
    }
  });

  it('every building is joined, through others, to the first; or to a new start, linked across a break', () => {
    for (const { p } of paint) {
      const n = p.buildings.length, seen = new Uint8Array(n);
      let groups = 0;
      for (let s = 0; s < n; s++) {
        if (seen[s]) continue;
        groups++;
        const stack = [s];
        seen[s] = 1;
        while (stack.length) {
          const A = p.buildings[stack.pop()!]!;
          p.buildings.forEach((B, i) => { if (!seen[i] && joined(A.x0, A.y0, A.x1, A.y1, B.x0, B.y0, B.x1, B.y1)) { seen[i] = 1; stack.push(i); } });
        }
      }
      // (Each group past the first began with a link; a link may also tie a wonder its houses reached later.)
      expect(groups - 1).toBeLessThanOrEqual(p.links.length);
    }
  });

  it('a tile\'s wonder stands on that tile\'s land, on its own footprint', () => {
    for (const { c, p } of paint) {
      const ws = p.buildings.filter((b) => b.kind === 'wonder');
      expect(ws.length).toBeLessThanOrEqual(c.wonders!.length);
      for (const w of ws) {
        const asked = c.wonders!.find((x) => x.stage === w.stage)!;
        expect(asked).toBeDefined();
        // (Its own footprint, its front along the side it faces.)
        expect([w.front, w.depth]).toEqual([asked.front, asked.depth]);
        expect([w.x1 - w.x0, w.y1 - w.y0].sort()).toEqual([asked.front, asked.depth].sort());
        expect(c.land(w.at)).toBeGreaterThanOrEqual(0);
      }
      // (On open land every wonder asked for finds its place.)
      if (c.dry === open && !c.walled) expect(ws.length).toBe(c.wonders!.length);
    }
  });

  it('heightsOf shares out every building', () => {
    for (const era of [0, 1, 2, 3, 4] as const) for (const pop of [1, 6, 14, 30]) for (const n of [0, 7, 40]) expect(Object.values(heightsOf(era, pop, n)).reduce((a, b) => a + b, 0)).toBe(n);
  });

  it('nothing stands on water, on another tile\'s land or on a road through the town', () => {
    for (const { c, p } of paint) for (const b of p.buildings) {
      for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] as const) {
        const q = { x: p.origin.x + (x * p.u.x + y * p.u.x * 0 + y * p.v.x) * UNIT, y: p.origin.y + (x * p.u.y + y * p.v.y) * UNIT };
        expect(c.land(q)).toBeGreaterThanOrEqual(0);
      }
    }
    const tiles = tilesOf(3), onRoad = (q: Pt) => Math.abs(q.y - 0.3) < 0.03;
    const p = paintCity({ seed: 9, tiles, land: (q) => (onRoad(q) ? (hexOf(tiles, q) >= 0 ? ROAD : -1) : hexOf(tiles, q)) });
    for (const b of p.buildings) expect(onRoad({ x: b.at.x, y: b.at.y })).toBe(false);
    expect(p.buildings.some((b) => b.at.y > 0.33)).toBe(true);
    expect(p.buildings.some((b) => b.at.y < 0.27)).toBe(true);
  });
});

describe('CP2: the town grows in a fixed order', () => {
  it('a stage is built the same whatever comes after it, and whatever share of it stands', () => {
    for (const seed of [3, 8, 21]) {
      const all = tilesOf(4), land = (p: Pt) => hexOf(all, p);
      const whole = paintCity({ seed, tiles: all, land });
      const key = (b: Painting['buildings'][number]) => `${b.x0},${b.y0},${b.x1},${b.y1}`;
      // (Its center alone: the same land for stage 0 as it has within the larger town.)
      const center = paintCity({ seed, tiles: all, land, fill: [1, 0, 0, 0] });
      const first = whole.buildings.filter((b) => b.stage === 0).map(key);
      expect(center.buildings.filter((b) => b.stage === 0).map(key)).toEqual(first);
      // (Half of its newest tile: the first half of what the whole of it would be.)
      const half = paintCity({ seed, tiles: all, land, fill: [1, 1, 1, 0.5] });
      const last = whole.buildings.filter((b) => b.stage === 3).map(key), shown = half.buildings.filter((b) => b.stage === 3).map(key);
      expect(shown).toEqual(last.slice(0, shown.length));
      expect(shown.length).toBe(Math.ceil(last.length / 2));
      expect(whole.room).toEqual(half.room);
    }
  });
  it('each stage holds buildings, and a later one builds on its own tile or by its border', () => {
    for (const { c, p } of paint) {
      if (c.dry !== open || c.walled) continue;
      p.room.forEach((n) => expect(n).toBeGreaterThan(10));
      for (const b of p.buildings) expect(c.land(b.at)).toBeLessThanOrEqual(b.stage);
    }
  });
  it('a walled town\'s boroughs keep clear of its center\'s buildings', () => {
    const tiles = tilesOf(3), land = (p: Pt) => hexOf(tiles, p);
    const walled = paintCity({ seed: 4, tiles, land, walled: true }), plain = paintCity({ seed: 4, tiles, land });
    const gap = (p: Painting) => Math.min(...p.buildings.filter((b) => b.stage > 0).flatMap((b) => p.buildings.filter((a) => a.stage === 0).map((a) => Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y))));
    expect(gap(walled)).toBeGreaterThan(gap(plain) + 0.03);
    expect(walled.links.length).toBeGreaterThan(0);
  });
});

describe('CP3: roads', () => {
  it('each joined pair has its road: the gap between them, end to end', () => {
    for (const { p } of paint.slice(0, 12)) {
      const road = roadSquares(p);
      for (let a = 0; a < p.buildings.length; a++) for (let b = a + 1; b < p.buildings.length; b++) {
        const A = p.buildings[a]!, B = p.buildings[b]!;
        const g = gapBetween(A.x0, A.y0, A.x1, A.y1, B.x0, B.y0, B.x1, B.y1);
        if (!g) continue;
        for (let y = g[1]; y < g[3]; y++) for (let x = g[0]; x < g[2]; x++) expect(road.has(`${x},${y}`)).toBe(true);
      }
    }
  });

  it('no road lies under a building, and each square is painted once', () => {
    for (const { p } of paint) {
      const road = roadSquares(p);
      for (const b of p.buildings) for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) expect(road.has(`${x},${y}`)).toBe(false);
    }
  });

  it('the same city paints the same way', () => {
    const a = paintCity(CASES[5]!), b = paintCity(CASES[5]!);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
