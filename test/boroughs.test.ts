import { describe, it, expect } from 'vitest';
import { terrainYield } from '../src/terrain.ts';
import { resourceDef } from '../src/resources.ts';
import { Game, HUMAN, type City } from '../src/game.ts';
import { BOROUGH_AT, POP_MAX, UNEMPLOYED_COHESION, USE, WONDERS, fromYields, wonderBeside, boroughsFor, type WonderKey } from '../src/cities.ts';

// The town spreads (cities.ts): a borough beside the center at each size of
// BOROUGH_AT, citizens working the land next to the town, one wonder to a
// tile, citizens without work.

const fresh = (seed = 5) => {
  const g = new Game({ size: 'small', seed });
  for (const p of g.players) p.isHuman = true;
  const c = g.foundCity(g.units.find((u) => u.owner === HUMAN && u.type === 'settler')!)!;
  // (Its land out to two tiles, as its culture would bring it.)
  for (const t of g.tilesWithin(c.tile, 2)) if (g.tileCity[t] === -1) g.tileCity[t] = c.id;
  return { g, c };
};
// Grows the city to `pop`, the governor placing its citizens (no borough founded).
const grow = (g: Game, c: City, pop: number) => { while (c.pop < pop) { c.pop++; c.idle++; } g.autoPlace(c); };
const employed = (g: Game, c: City) => 1 + g.cityTiles(c, USE.rural).length + g.specialistCount(c);

describe('B1: reach', () => {
  it('a new city\'s citizens work only the tiles beside its center', () => {
    const { g, c } = fresh();
    const ring = new Set(g.tiles[c.tile]!.neighbors);
    expect(g.reach(c).every((t) => ring.has(t))).toBe(true);
    for (const o of g.growthOptions(c)) if (o.kind === 'rural') expect(ring.has(o.tile)).toBe(true);
  });
  it('a borough opens the land behind it, and only that', () => {
    const { g, c } = fresh();
    grow(g, c, BOROUGH_AT[0]);
    const t = g.governorBorough(c)!;
    const before = new Set(g.reach(c)), opens = g.boroughOpens(c, t);
    expect(g.foundBorough(c, t)).toBe(true);
    const after = g.reach(c);
    expect(after.includes(t)).toBe(false);
    for (const x of after) expect(before.has(x) || g.tiles[t]!.neighbors.includes(x)).toBe(true);
    for (const x of opens) expect(after.includes(x)).toBe(true);
    expect(after.filter((x) => !before.has(x)).length).toBeLessThanOrEqual(3);
  });
});

describe('B2: boroughs', () => {
  it('none is due before the first size, one at it, and only beside the center', () => {
    const { g, c } = fresh();
    grow(g, c, BOROUGH_AT[0] - 1);
    expect(g.boroughDue(c)).toBe(false);
    expect(g.foundBorough(c, g.boroughSpots(c)[0]!)).toBe(false);
    grow(g, c, BOROUGH_AT[0]);
    expect(g.boroughDue(c)).toBe(true);
    const far = g.tilesWithin(c.tile, 2).find((t) => !g.tiles[c.tile]!.neighbors.includes(t) && t !== c.tile)!;
    expect(g.foundBorough(c, far)).toBe(false);
    expect(g.foundBorough(c, g.boroughSpots(c)[0]!)).toBe(true);
    expect(g.boroughDue(c)).toBe(false);
    expect(g.boroughs(c).length).toBe(1);
  });
  it('a citizen who worked the tile is out of work, and counted still', () => {
    const { g, c } = fresh();
    grow(g, c, BOROUGH_AT[0]);
    const worked = g.boroughSpots(c).find((t) => g.use[t] === USE.rural);
    if (worked === undefined) return;
    const pop = c.pop, idle = c.idle;
    g.foundBorough(c, worked);
    expect(c.pop).toBe(pop);
    expect(c.idle).toBe(idle + 1);
    expect(employed(g, c) + c.idle).toBe(c.pop);
  });
  it('works its land with no citizen and no improvement; a city that shrinks keeps it', () => {
    const { g, c } = fresh();
    grow(g, c, BOROUGH_AT[0]);
    const t = g.boroughSpots(c).find((x) => !g.resources[x])!;
    const bare = fromYields(terrainYield(g.terrainAt(t)));
    g.foundBorough(c, t);
    const y = g.tileOutput(t);
    expect([y.food, y.prod]).toEqual([bare.food, bare.prod]);
    expect(g.use[t]).toBe(USE.urban);
    while (c.pop > 2) g.removeCitizen(c);
    expect(g.boroughs(c)).toEqual([t]);
    expect(g.boroughDue(c)).toBe(false);
  });
  it('the sizes give six, and the governor founds them all at the largest size', () => {
    expect(boroughsFor(POP_MAX)).toBe(6);
    const { g, c } = fresh();
    while (c.pop < POP_MAX) { c.pop++; c.idle++; }
    g.autoBorough(c);
    g.autoPlace(c);
    expect(g.boroughs(c).length).toBe(Math.min(6, g.boroughs(c).length + g.boroughSpots(c).length));
    expect(g.boroughDue(c)).toBe(false);
    expect(employed(g, c) + c.idle).toBe(c.pop);
  });
});

describe('B3: citizens without work', () => {
  it('each takes cohesion from its city, and eats', () => {
    const { g, c } = fresh();
    grow(g, c, 4);
    const before = g.cityYields(c);
    c.pop += 2; c.idle += 2;
    const after = g.cityYields(c);
    expect(after.cohesion).toBe(Math.max(0, before.cohesion - 2 * UNEMPLOYED_COHESION));
    expect(after.surplus).toBeLessThan(before.surplus);
  });
  it('a city with no work left goes on growing', () => {
    const { g, c } = fresh();
    grow(g, c, 12);
    expect(c.idle).toBeGreaterThan(0); // (six tiles at most beside the center, no building for a specialist)
    expect(employed(g, c) + c.idle).toBe(c.pop);
  });
});

describe('B4: one wonder to a tile', () => {
  const town = (Object.keys(WONDERS) as WonderKey[]).filter((k) => !wonderBeside(k) && WONDERS[k].site === 'any');
  it('the center holds one; a second needs a borough', () => {
    const { g, c } = fresh();
    expect(g.wonderSpots(c, town[0]!)).toEqual([c.tile]);
    expect(g.placeWonder(c, town[0]!, c.tile)).toBe(true);
    expect(g.wonderSpots(c, town[1]!)).toEqual([]);
    grow(g, c, BOROUGH_AT[0]);
    const t = g.governorBorough(c)!;
    g.foundBorough(c, t);
    expect(g.wonderSpots(c, town[1]!)).toEqual([t]);
    expect(g.placeWonder(c, town[1]!, t)).toBe(true);
    expect(g.wonderSpots(c, town[2]!)).toEqual([]);
    expect(g.use[t]).toBe(USE.urban);
  });
  it('a wonder beside the city opens the land round it, and its tile never becomes a borough', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { g, c } = fresh(seed);
      const k = (Object.keys(WONDERS) as WonderKey[]).find((w) => wonderBeside(w) === 'land' && g.wonderSpots(c, w).length > 0);
      if (!k) continue;
      const t = g.wonderSpots(c, k)[0]!;
      const before = g.reach(c).length;
      expect(g.placeWonder(c, k, t)).toBe(true);
      expect(g.reach(c).length).toBeGreaterThanOrEqual(before);
      expect(g.reach(c).includes(t)).toBe(false);
      expect(g.tiles[t]!.neighbors.filter((n) => n !== c.tile && !g.tiles[c.tile]!.neighbors.includes(n)).every((n) => g.reach(c).includes(n))).toBe(true);
      grow(g, c, BOROUGH_AT[0]);
      expect(g.boroughSpots(c).includes(t)).toBe(false);
      // (It works the land under it, and adds its own.)
      const y = g.tileOutput(t), bare = fromYields(terrainYield(g.terrainAt(t)));
      expect(y.food).toBe(bare.food + WONDERS[k].yields.food + (g.resourceFor(t, HUMAN) ? resourceDef(g.resourceFor(t, HUMAN)!).yields.food : 0));
      return;
    }
    throw new Error('no seed had a place for a wonder beside the city');
  });
});

describe('B5: a resource under the town', () => {
  it('is the civ\'s, and yields, under a borough', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { g, c } = fresh(seed);
      grow(g, c, BOROUGH_AT[0]);
      const t = g.boroughSpots(c).find((x) => g.resourceFor(x, HUMAN));
      if (t === undefined) continue;
      const r = g.resourceFor(t, HUMAN)!;
      const had = g.resourceCopies(HUMAN).get(r) ?? 0;
      g.foundBorough(c, t);
      expect(g.resourceCopies(HUMAN).get(r)).toBe(had + 1);
      const y = g.tileOutput(t), bare = fromYields(terrainYield(g.terrainAt(t))), res = resourceDef(r).yields;
      expect([y.food, y.prod]).toEqual([bare.food + res.food, bare.prod + res.prod]);
      return;
    }
    throw new Error('no seed had a resource beside the first city');
  });
});
