import { describe, expect, it } from 'vitest';
import { Game, blows, type Unit } from '../src/game.ts';
import { unitDef } from '../src/rules.ts';

// War in the air (game.ts airCover): what guards a tile against an aircraft
// striking it. A sky with the player's base, a target some way off, and an
// enemy city near the target for its fighters.
function sky() {
  const g = new Game({ size: 'small', seed: 5 });
  for (const p of g.players) p.isHuman = true;
  for (const u of [...g.units]) g.removeUnit(u);
  const land = (x: number) => !g.isWater(x) && g.relief[x] !== 'mountains' && !g.cityByTile.has(x) && !g.isPentagon(x);
  for (const t of g.tiles) {
    if (!land(t.id) || !g.canFoundCity(t.id, 0)) continue;
    const near = g.tilesWithinMap(t.id, 6);
    const target = [...near].find(([x, d]) => d === 4 && land(x) && g.tiles[x]!.neighbors.filter(land).length >= 4)?.[0];
    if (target === undefined) continue;
    const site = [...g.tilesWithinMap(target, 3)].find(([x, d]) => d >= 2 && land(x) && (near.get(x) ?? 9) >= 4 && g.canFoundCity(x, 1))?.[0];
    if (site === undefined) continue;
    const home = g.foundCity(g.createUnit('settler', 0, t.id))!, base = g.foundCity(g.createUnit('settler', 1, site))!;
    g.declareWar(0, 1);
    const foe = g.createUnit('infantry', 1, target);
    const beside = g.tiles[target]!.neighbors.filter((x) => land(x) && x !== base.tile && !g.unitsAt(x).length);
    // (A tile out of every gun's reach of the target, yet near the player's base: on an aircraft's way, not under it.)
    const onTheWay = g.tiles[home.tile]!.neighbors.find((x) => land(x) && (g.tilesWithinMap(target, 3).get(x) === undefined))!;
    const fly = (type: Parameters<Game['createUnit']>[0], at = target): Unit => { const u = g.createUnit(type, 0, home.tile); g.goTo(u, at); return u; };
    return { g, home, base, target, foe, beside, onTheWay, fly };
  }
  throw new Error('no sky');
}

describe('AR1: guns guard the tiles within their reach', () => {
  it('a gun fires on an aircraft striking a tile within its reach; one on the way there, out of reach of the target, does not', () => {
    const { g, target, beside, onTheWay, fly } = sky();
    const gun = g.createUnit('antiAircraft', 1, onTheWay);
    expect(g.tilesWithinMap(gun.tile, unitDef('antiAircraft').aaRange!).has(target)).toBe(false);
    expect(fly('bomber').hp).toBe(100);
    gun.tile = beside[0]!;
    const hit = fly('bomber');
    expect(hit.hp).toBeLessThan(100);
    expect(gun.hp).toBe(100);
  });
  it('every gun fires, on every aircraft that comes; a destroyer covers the tiles next to it', () => {
    const { g, target, beside, fly } = sky();
    g.createUnit('antiAircraft', 1, beside[0]!);
    const one = 100 - fly('bomber').hp;
    g.createUnit('antiAircraft', 1, beside[1]!);
    const b = g.createUnit('bomber', 0, g.cities[0]!.tile), seen = g.airForeseen(b, target, false);
    expect(seen.by.map((x) => x.unit.type)).toEqual(['antiAircraft', 'antiAircraft']);
    expect(seen.by[0]!.takes).toBe(blows(unitDef('antiAircraft').antiAir! - unitDef('bomber').melee, 'ranged').defender);
    // (The second burst falls on a bomber already hurt: harder.)
    expect(seen.by[1]!.takes).toBeGreaterThan(seen.by[0]!.takes);
    g.goTo(b, target);
    expect(100 - (b.dead ? 0 : b.hp)).toBeGreaterThan(one);
    expect(unitDef('destroyer').aaRange).toBe(1);
    expect(unitDef('destroyer').antiAir).toBeGreaterThan(0);
  });
  it('a gun that is the target fires its one burst: nothing else answers a strike', () => {
    const { g, target, foe, home } = sky();
    g.removeUnit(foe);
    const gun = g.createUnit('antiAircraft', 1, target);
    const b = g.createUnit('bomber', 0, home.tile), seen = g.airForeseen(b, target, false);
    expect(seen.by.length).toBe(1);
    const worst = blows(unitDef('antiAircraft').antiAir! + 5 - unitDef('bomber').melee, 'ranged').defender;
    g.goTo(b, target);
    expect(100 - b.hp).toBeLessThanOrEqual(worst);
    expect(gun.hp).toBeLessThan(100);
  });
});

describe('AR2: fighters meet one aircraft a turn', () => {
  it('a fighter meets the first aircraft to strike within its range, both hurt; the next comes through; next turn it flies again', () => {
    const { g, base, fly } = sky();
    const f = g.createUnit('fighter', 1, base.tile);
    const first = fly('bomber');
    expect(first.dead || first.hp < 100).toBe(true);
    expect(f.hp).toBeLessThan(100);
    expect(f.intercepted).toBe(true);
    expect(fly('bomber').hp).toBe(100);
    for (const p of g.players) { void p; g.endTurn(); }
    expect(f.intercepted).toBe(false);
  });
  it('of several, the strongest as it stands goes up: a hurt jet before a whole fighter, a whole fighter before a hurt one', () => {
    const { g, base, target, home } = sky();
    const a = g.createUnit('fighter', 1, base.tile), b = g.createUnit('fighter', 1, base.tile), jet = g.createUnit('jetFighter', 1, base.tile);
    a.hp = 40;
    jet.hp = 40;
    const bomber = g.createUnit('bomber', 0, home.tile);
    expect(g.airCover(bomber, target).fighter).toBe(jet);
    g.removeUnit(jet);
    expect(g.airCover(bomber, target).fighter).toBe(b);
  });
  it('stealth aircraft, missiles and helicopters get past fighters; guns reach them, a stealth aircraft at half weight', () => {
    const { g, base, target, beside, home } = sky();
    g.createUnit('jetFighter', 1, base.tile);
    g.createUnit('mobileSAM', 1, beside[0]!);
    for (const k of ['stealthBomber', 'guidedMissile'] as const) {
      const u = g.createUnit(k, 0, home.tile), cover = g.airCover(u, target);
      expect(cover.fighter, k).toBeNull();
      expect(cover.guns.length, k).toBe(1);
      g.removeUnit(u);
    }
    const heli = g.createUnit('attackHelicopter', 0, home.tile);
    expect(g.airCover(heli, target).fighter).toBeNull();
    g.removeUnit(heli);
    const s = g.createUnit('stealthBomber', 0, home.tile), full = blows(unitDef('mobileSAM').antiAir! - unitDef('stealthBomber').melee, 'ranged').defender;
    expect(g.airForeseen(s, target, false).by[0]!.takes).toBe(Math.round(full / 2));
    const plain = g.createUnit('heavyBomber', 0, home.tile);
    expect(g.airCover(plain, target).fighter).not.toBeNull();
  });
});

describe('AR3: the strike, and what the player is shown', () => {
  it('fighters first, then the guns, then the bombs of what is left: a bomber into a fighter and a gun does not come home', () => {
    const { g, base, target, beside, foe, home } = sky();
    g.createUnit('fighter', 1, base.tile);
    g.createUnit('antiAircraft', 1, beside[0]!);
    const b = g.createUnit('bomber', 0, home.tile), seen = g.airForeseen(b, target, false);
    expect(seen.by.map((x) => x.unit.type)).toEqual(['fighter', 'antiAircraft']);
    expect(seen.hp).toBe(0);
    g.goTo(b, target);
    if (b.dead) expect(foe.hp).toBe(100);
  });
  it('an aircraft destroys troops it brings to nothing, and never moves in', () => {
    const { target, foe, fly } = sky();
    foe.hp = 5;
    const b = fly('bomber');
    expect(foe.dead).toBe(true);
    expect(b.tile).not.toBe(target);
  });
  it('the player is shown only the cover in sight', () => {
    const { g, base, target, beside, home } = sky();
    g.createUnit('fighter', 1, base.tile);
    g.createUnit('antiAircraft', 1, beside[0]!);
    const b = g.createUnit('bomber', 0, home.tile);
    g.visible.fill(0);
    expect(g.airForeseen(b, target).by).toEqual([]);
    g.visible[beside[0]!] = 1;
    expect(g.airForeseen(b, target).by.map((x) => x.unit.type)).toEqual(['antiAircraft']);
  });
});
