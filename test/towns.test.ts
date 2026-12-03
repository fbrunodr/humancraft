import { describe, it, expect } from 'vitest';
import { Game, HUMAN, MAP_TECH, type City } from '../src/game.ts';
import { BOROUGH_AT, USE } from '../src/cities.ts';
import { reformOf, REFORM } from '../src/politics.ts';
import { regard, CULTURE_SWAY } from '../src/diplomacy.ts';

// The town rules (the user's list of 2026-12-03): a town is a city's center
// and its boroughs; a port is a town with a tile beside the water; ships dock
// in their own towns, where they neither attack nor defend; moves inside a
// town are free. And with them: Satellites show the map, a change of
// government unsettles the people, culture counts in what civs make of each other.

// A city of the player's with a borough, one of the town's tiles beside the shallow sea.
function port(): { g: Game; city: City; borough: number; water: number; dock: number } | null {
  for (const seed of [5, 7, 11, 13, 21, 34, 55]) {
    const g = new Game({ size: 'small', seed });
    for (const p of g.players) p.isHuman = true;
    const s = g.units.find((u) => u.owner === HUMAN && u.type === 'settler')!;
    const site = g.tilesWithin(s.tile, 6).find((t) => g.canFoundCity(t, HUMAN) && g.tiles[t]!.neighbors.some((n) => g.biome[n] === 'shallowSea'));
    if (site === undefined) continue;
    s.tile = site;
    const city = g.foundCity(s)!;
    for (const u of [...g.units]) g.removeUnit(u);
    city.pop = BOROUGH_AT[0]!;
    const borough = g.boroughSpots(city)[0];
    if (borough === undefined || !g.foundBorough(city, borough)) continue;
    const dock = [city.tile, borough].find((t) => g.tiles[t]!.neighbors.some((n) => g.biome[n] === 'shallowSea'))!;
    const water = g.tiles[dock]!.neighbors.find((n) => g.biome[n] === 'shallowSea')!;
    g.declareWar(1, HUMAN);
    return { g, city, borough, water, dock };
  }
  return null;
}

describe('T1: a town is its center and its boroughs', () => {
  it('a move from one of a town\'s tiles to the next is free, to anyone; out of it, it costs as ever', () => {
    const s = port();
    if (!s) return;
    const { g, city, borough } = s;
    const w = g.createUnit('warrior', HUMAN, city.tile), foe = { type: 'warrior' as const };
    expect(g.stepCost(w, city.tile, borough)).toBe(0);
    expect(g.stepCost(foe, borough, city.tile)).toBe(0);
    const out = g.tiles[borough]!.neighbors.find((n) => !g.isWater(n) && g.use[n] !== USE.urban && g.use[n] !== USE.center && g.relief[n] !== 'mountains');
    if (out !== undefined) expect(g.stepCost(w, borough, out)).toBeGreaterThan(0);
    const moves = w.moves;
    g.goTo(w, borough);
    expect(w.tile).toBe(borough);
    expect(w.moves).toBe(moves);
  });
  it('a city is a port when any tile of its town lies beside the water; ships dock on a town\'s tiles, their own only', () => {
    const s = port();
    if (!s) return;
    const { g, city, borough, water } = s;
    expect(g.cityCoast(city)).toBe(true);
    const ship = g.createUnit('galley', HUMAN, city.tile);
    expect(ship.tile).toBe(city.tile);
    expect(g.isDocked(ship)).toBe(true);
    expect(g.canEnter(ship, borough)).toBe(true);
    expect(g.canEnter({ type: 'galley', owner: 1 }, borough)).toBe(false);
    expect(g.canEnter({ type: 'galley', owner: 1 }, city.tile)).toBe(false);
    // (The next one raised stands beside it: a borough or the water.)
    const next = g.musterTile(city, 'galley');
    expect(next === borough || (next !== null && g.isWater(next))).toBe(true);
    // (No land but a town's.)
    const land = g.tiles[city.tile]!.neighbors.find((n) => !g.isWater(n) && n !== borough);
    if (land !== undefined) expect(g.canEnter(ship, land)).toBe(false);
    expect(g.canEnter(ship, water)).toBe(true);
  });
});

describe('T2: ships and towns at war', () => {
  it('a docked ship does not attack; from the water it does', () => {
    const s = port();
    if (!s) return;
    const { g, dock, water } = s;
    const ship = g.createUnit('galley', HUMAN, dock);
    const out = g.tiles[water]!.neighbors.find((n) => g.biome[n] === 'shallowSea' && g.tiles[n]!.neighbors.includes(water)) ?? water;
    const foe = g.createUnit('galley', 1, water);
    expect(foe.tile).toBe(water);
    expect(g.attackBlockAt(ship, water, 'melee')).toMatch(/docked/);
    g.removeUnit(foe);
    ship.tile = water;
    const foe2 = g.createUnit('galley', 1, out);
    if (foe2.tile !== water && g.tiles[water]!.neighbors.includes(foe2.tile)) expect(g.attackBlockAt(ship, foe2.tile, 'melee')).toBeNull();
  });
  it('a ship boards the troops in a borough and stays on the water; an empty borough it cannot attack; a docked ship defends nothing', () => {
    const s = port();
    if (!s) return;
    const { g, city, borough } = s;
    const sea = g.tiles[borough]!.neighbors.find((n) => g.biome[n] === 'shallowSea');
    if (sea === undefined) return;
    const raider = g.createUnit('galley', 1, sea);
    g.createUnit('galley', HUMAN, borough); // (docked: no defender)
    expect(g.bestDefender(borough, 1, 'melee')).toBeNull();
    expect(g.attackBlockAt(raider, borough, 'melee')).toMatch(/no troops/);
    const guard = g.createUnit('warrior', HUMAN, borough);
    expect(guard.tile).toBe(borough);
    expect(g.attackBlockAt(raider, borough, 'melee')).toBeNull();
    guard.hp = 1;
    g.attack(raider, borough, 'melee');
    if (!raider.dead) { expect(raider.tile).toBe(sea); expect(g.tileCity[borough]).toBe(city.id); }
  });
  it('a city taken: the ships docked in its town that are not the taker\'s are lost', () => {
    const s = port();
    if (!s) return;
    const { g, city, borough } = s;
    const docked = g.createUnit('galley', HUMAN, borough);
    const from = g.tiles[city.tile]!.neighbors.find((n) => !g.isWater(n) && n !== borough && g.relief[n] !== 'mountains');
    if (from === undefined) return;
    const taker = g.createUnit('warrior', 1, from);
    taker.tile = from;
    g.attack(taker, city.tile, 'melee');
    expect(city.owner).toBe(1);
    expect(docked.dead).toBe(true);
  });
});

describe('T3: the smaller rules of the same day', () => {
  it('Satellites show a civ the whole map', () => {
    const g = new Game({ size: 'small', seed: 5 }), p = g.players[HUMAN]!;
    expect(g.explored.some((x) => x === 0)).toBe(true);
    (g as unknown as { learn(p: unknown, k: string): void }).learn(p, MAP_TECH);
    expect(g.explored.every((x) => x === 1)).toBe(true);
  });
  it('a government of a higher tier costs nothing; another of its tier unsettles the people; an older one far more', () => {
    expect(reformOf('chiefdom', 'autocracy')).toBeNull();
    expect(reformOf('autocracy', 'oligarchy')).toBe(REFORM.same);
    expect(reformOf('monarchy', 'autocracy')).toBe(REFORM.back);
    expect(REFORM.back.cost).toBeGreaterThan(REFORM.same.cost);
    const g = new Game({ size: 'small', seed: 5 }), p = g.players[HUMAN]!;
    (g as unknown as { governmentsOf(p: unknown): string[] }).governmentsOf = () => ['chiefdom', 'autocracy', 'oligarchy'];
    expect(g.setGovernment(p, 'autocracy')).toBe(true);
    expect(p.reform).toBe(0);
    expect(g.setGovernment(p, 'oligarchy')).toBe(true);
    expect(p.reform).toBe(REFORM.same.turns);
    expect(g.setGovernment(p, 'chiefdom')).toBe(true);
    expect(p.reformCost).toBe(REFORM.back.cost);
    g.endTurn(); g.over = null;
    expect(p.reform).toBe(REFORM.back.turns - 1);
  });
  it('a civ of far more culture is looked up to, one of far less looked down on; near alike, neither', () => {
    const g = new Game({ size: 'small', seed: 5 });
    g.turn = 200;
    const a = g.players[0]!, b = g.players[1]!;
    const culture = (of: number, toward: number) => regard(g, of, toward).reasons.find((r) => /culture/i.test(r.text))?.value ?? 0;
    a.culture = 100; b.culture = 100 * CULTURE_SWAY[1] + 1; g.diploVersion++;
    expect(culture(0, 1)).toBe(2);
    expect(culture(1, 0)).toBe(-2);
    b.culture = 110; g.diploVersion++;
    expect(culture(0, 1)).toBe(0);
  });
});
