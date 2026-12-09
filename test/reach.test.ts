import { describe, it, expect } from 'vitest';
import { Game } from '../src/game.ts';

// Ranged attacks: how far a unit shoots (rules.ts reach) and what it has a
// line to, as in Civ V and VI (hills and woods in between block it, unless
// it stands on hills; mountains always; hills add no range); and fire is
// never answered.

// An empty small world (every player flagged human: no AI moves), and a
// way to set a tile's ground.
function world(): Game {
  const g = new Game({ size: 'small', seed: 7 });
  for (const p of g.players) p.isHuman = true;
  for (const u of [...g.units]) g.removeUnit(u);
  return g;
}
// (A unit stood exactly there: createUnit finds it a free tile near.)
const put = (g: Game, type: Parameters<Game['createUnit']>[0], owner: number, t: number) => { const u = g.createUnit(type, owner, t); u.tile = t; return u; };
const flatten = (g: Game, ts: readonly number[]) => { for (const t of ts) { g.relief[t] = 'flat'; g.feature[t] = null; g.biome[t] = 'prairie'; } };
// Three land tiles in a row a, b, c (b next to a, c next to b, not to a), and the land round them.
function line(g: Game): [number, number, number] {
  for (const tile of g.tiles) {
    const a = tile.id;
    if (g.isWater(a)) continue;
    for (const b of tile.neighbors) for (const c of g.tiles[b]!.neighbors) {
      if (c === a || g.tiles[a]!.neighbors.includes(c)) continue;
      const all = [a, b, c, ...tile.neighbors, ...g.tiles[b]!.neighbors, ...g.tiles[c]!.neighbors];
      if (all.some((t) => g.isWater(t))) continue;
      flatten(g, all);
      return [a, b, c];
    }
  }
  throw new Error('no line of land');
}

describe('RG: reach', () => {
  it('an archer (reach 2) shoots two tiles over open ground, a slinger (reach 1) only next to it', () => {
    const g = world(), [a, , c] = line(g);
    expect(g.fireReach(put(g, 'archer', 0, a)).has(c)).toBe(true);
    const s = put(g, 'slinger', 0, a);
    expect(g.fireReach(s).has(c)).toBe(false);
    expect(g.fireReach(s).has(g.tiles[a]!.neighbors[0]!)).toBe(true);
  });
  it('woods, hills or mountains in between block it (Civ V and VI: no line of sight)', () => {
    for (const ground of ['forest', 'hills', 'mountains'] as const) {
      const g = world(), [a, b, c] = line(g);
      const archer = put(g, 'archer', 0, a);
      // (Every tile between the two: one clear way straight out would be enough.)
      const through = [...g.tiles[a]!.neighbors].filter((n) => g.tiles[c]!.neighbors.includes(n));
      for (const t of through) if (ground === 'forest') g.biome[t] = 'temperateForest'; else g.relief[t] = ground;
      expect(g.fireReach(archer).has(c), ground).toBe(false);
      // (The tile next to it is in reach whatever it is.)
      expect(g.fireReach(archer).has(b), ground).toBe(true);
    }
  });
  it('what stands on the target\'s own tile does not matter: a unit in a wood or on a hill two tiles off is hit', () => {
    for (const ground of ['forest', 'hills'] as const) {
      const g = world(), [a, , c] = line(g);
      if (ground === 'forest') g.biome[c] = 'temperateForest'; else g.relief[c] = ground;
      expect(g.fireReach(put(g, 'archer', 0, a)).has(c), ground).toBe(true);
    }
  });
  it('from hills it sees over woods and hills, never over mountains, and reaches no further (Civ V and VI)', () => {
    for (const ground of ['forest', 'hills', 'mountains'] as const) {
      const g = world(), [a, , c] = line(g);
      g.relief[a] = 'hills';
      const through = [...g.tiles[a]!.neighbors].filter((n) => g.tiles[c]!.neighbors.includes(n));
      for (const t of through) if (ground === 'forest') g.biome[t] = 'temperateForest'; else g.relief[t] = ground;
      expect(g.fireReach(put(g, 'archer', 0, a)).has(c), ground).toBe(ground !== 'mountains');
    }
    // (Hills add no range: a slinger, reach 1, still shoots only the tiles beside it; an archer nothing three tiles off.)
    const g = world(), [a, , c] = line(g);
    g.relief[a] = 'hills';
    expect(g.fireReach(put(g, 'slinger', 0, a)).has(c)).toBe(false);
    const reach = g.fireReach(put(g, 'archer', 0, a));
    for (const t of reach) expect(g.tilesWithinMap(a, 3).get(t)).toBeLessThanOrEqual(2);
  });
  it('it shoots from where it stands at an enemy within reach, unanswered, and stays put', () => {
    const g = world(), [a, , c] = line(g);
    const archer = put(g, 'archer', 0, a), foe = g.createUnit('warrior', 1, c);
    archer.tile = a; foe.tile = c;
    g.declareWar(0, 1);
    g.goTo(archer, c);
    expect(archer.tile).toBe(a);
    expect(archer.hp).toBe(100);
    expect(archer.moves).toBe(0);
    expect(foe.hp).toBeLessThanOrEqual(100);
  });
  it('closing in is a fight both ways, and the attacker moves in if it wins', () => {
    const g = world(), [a, b] = line(g);
    const rifle = put(g, 'rifleman', 0, a), foe = put(g, 'warrior', 1, b);
    g.declareWar(0, 1);
    g.attack(rifle, b, 'melee');
    expect(foe.dead).toBe(true);
    expect(rifle.tile).toBe(b);
  });
});

describe('RG2: reach is never less than the next tile', () => {
  it('every unit that shoots has a reach of at least 1', async () => {
    const { UNITS } = await import('../src/rules.ts');
    const { canShoot } = await import('../src/unitClasses.ts');
    for (const k of Object.keys(UNITS) as (keyof typeof UNITS)[]) if (canShoot(k)) expect((UNITS[k] as { reach?: number }).reach ?? 1, k).toBeGreaterThanOrEqual(1);
  });
  it('a shooter of reach 1 can fire on every tile next to it, whatever the ground there (up a hill, into woods, onto a mountain)', () => {
    for (const ground of ['hills', 'forest', 'mountains'] as const) {
      const g = world(), [a] = line(g);
      const musket = put(g, 'musketman', 0, a);
      for (const n of g.tiles[a]!.neighbors) if (ground === 'forest') g.biome[n] = 'temperateForest'; else g.relief[n] = ground;
      for (const n of g.tiles[a]!.neighbors) expect(g.fireReach(musket).has(n), `${ground} next to it`).toBe(true);
    }
  });
});
