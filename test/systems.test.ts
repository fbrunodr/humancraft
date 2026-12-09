import { describe, it, expect } from 'vitest';
import { Game, HUMAN, MIN_WAR } from '../src/game.ts';
import { TECH_KEYS, techDef, techPath } from '../src/techs.ts';
import { POLITICS_KEYS, politicsDef, GOVERNMENT_KEYS, POLICY_KEYS } from '../src/politics.ts';
import { TRAIT_KEYS, FAITH_KEYS, PATH_KEYS, PATHS, MAX_TRAITS, traitDef, traitCost, pathTraits, pathLevels } from '../src/identity.ts';
import { RELIGION_KEYS } from '../src/religion.ts';
import * as THREE from 'three';
import { RESOURCES, RESOURCE_KEYS, RESOURCE_IMPROVEMENT, LUXURY_KEYS, CONTINENT_SHARE, CONTINENT_LAND, empireBonus, type ResourceKey } from '../src/resources.ts';
import { IMPROVEMENTS, WONDER_KEYS, MAX_CITY_WONDERS, wonderBeside, type ImprovementKey } from '../src/cities.ts';
import { STAGE_TECHS } from '../src/techs.ts';
import { stageLook } from '../src/rural/stages.ts';
import { KIT_MODELS, kitModel } from '../src/rural/kit.ts';
import { unitModel } from '../src/unitModels.ts';
import { cityUpkeep } from '../src/economy.ts';
import { BOROUGH_AT, CITY_REACH } from '../src/cities.ts';
import { UNITS, BUILDINGS, WONDERS, GAME_SPEEDS, type BuildKey, type BuildingKey, type MapSizeKey, type MapScriptKey } from '../src/rules.ts';
import type { Item, Offer } from '../src/deals.ts';

// The game's systems: research, politics (governments and policies),
// identity (traits, faiths), religion, resources, borders, upkeep,
// diplomacy, trade and the record.

const fresh = () => {
  const g = new Game({ size: 'small', seed: 5 });
  for (const p of g.players) p.isHuman = true;
  return g;
};
const settle = (g: Game, owner: number) => g.foundCity(g.units.find((u) => u.owner === owner && u.type === 'settler')!)!;

describe('S0: the game\'s speed', () => {
  it('a slower game is longer and everything costs more to make, by its pace; the map\'s rules do not change', () => {
    const q = new Game({ size: 'small', seed: 5 }), s = new Game({ size: 'small', seed: 5, speed: 'standard' });
    expect(q.pace).toBe(1);
    expect(s.pace).toBe(GAME_SPEEDS.standard.pace);
    expect(s.turnLimit).toBe(Math.round(q.turnLimit * s.pace));
    expect(s.costOf('warrior')).toBe(Math.round(q.costOf('warrior') * s.pace));
    expect(s.techCost('agriculture')).toBe(Math.round(q.techCost('agriculture') * s.pace));
    expect(s.nextTraitCost(s.players[0]!)).toBe(Math.round(q.nextTraitCost(q.players[0]!) * s.pace));
    const cq = q.foundCity(q.units.find((u) => u.owner === 0 && u.type === 'settler')!)!, cs = s.foundCity(s.units.find((u) => u.owner === 0 && u.type === 'settler')!)!;
    expect(s.growthCostOf(cs, 2)).toBe(Math.round(q.growthCostOf(cq, 2) * s.pace));
    expect(s.missionaryCost).toBe(Math.round(q.missionaryCost * s.pace));
    // (What happens on the map is the same.)
    expect(s.maxMoves('warrior', 0)).toBe(q.maxMoves('warrior', 0));
    expect(s.unitStrength(s.units[0]!, 'melee', 'atk', s.units[0]!.tile)).toBe(q.unitStrength(q.units[0]!, 'melee', 'atk', q.units[0]!.tile));
  });
});

describe('S1: the trees hold together', () => {
  it('every tech and politics item needs only earlier ones, of its era or before, without cycles', () => {
    for (const k of TECH_KEYS) for (const n of techDef(k).needs) expect(techDef(n).era, `${k} needs ${n}`).toBeLessThanOrEqual(techDef(k).era);
    for (const k of POLITICS_KEYS) for (const n of politicsDef(k).needs) expect(politicsDef(n).era, `${k} needs ${n}`).toBeLessThanOrEqual(politicsDef(k).era);
    for (const k of TECH_KEYS) expect(techPath(k, new Set()).at(-1)).toBe(k);
  });
  it('there are about 70 techs, 80 policies and 80 traits', () => {
    expect(TECH_KEYS.length).toBeGreaterThanOrEqual(70);
    expect(POLICY_KEYS.length).toBeGreaterThanOrEqual(75);
    expect(TRAIT_KEYS.length).toBeGreaterThanOrEqual(80);
  });
  it('everything buildable is unlocked by exactly one tech or politics item, or from the start', () => {
    // (A missionary is never built: it is raised with faith.)
    const start = new Set<BuildKey>(['warrior', 'slinger', 'scout', 'settler', 'worker', 'monument', 'missionary']);
    const count = new Map<string, number>();
    const add = (ks: readonly string[] | undefined) => { for (const k of ks ?? []) count.set(k, (count.get(k) ?? 0) + 1); };
    for (const k of TECH_KEYS) { const d = techDef(k); add(d.units); add(d.buildings); add(d.wonders); }
    for (const k of POLITICS_KEYS) { const d = politicsDef(k); add(d.units); add(d.buildings); add(d.wonders); }
    // (Nor each religion's temple and cathedral: a tech for the kind, in a city that holds the religion: religion.ts.)
    for (const k of [...Object.keys(UNITS), ...Object.keys(BUILDINGS), ...Object.keys(WONDERS)]) {
      expect(count.get(k) ?? 0, k).toBe(start.has(k as BuildKey) || BUILDINGS[k as BuildingKey]?.religion ? 0 : 1);
    }
  });
  it('every government but the first is unlocked once, by politics (Technocracy by a tech); every policy by politics, once', () => {
    for (const gv of GOVERNMENT_KEYS.filter((x) => x !== 'chiefdom')) expect(POLITICS_KEYS.filter((c) => politicsDef(c).governments?.includes(gv)).length + TECH_KEYS.filter((c) => techDef(c).governments?.includes(gv)).length, gv).toBe(1);
    for (const pk of POLICY_KEYS) expect(POLITICS_KEYS.filter((c) => politicsDef(c).policies?.includes(pk)).length, pk).toBe(1);
  });
  it('each path has its eight traits (two Classical, a Renaissance fork); each religion its faith; Meditation founds Hinduism', () => {
    for (const p of PATH_KEYS) {
      expect(pathTraits(p).map((k) => traitDef(k).tier), p).toEqual([0, 1, 1, 2, 3, 3, 4, 5]);
      expect(PATHS[PATHS[p].opposite].opposite).toBe(p);
    }
    expect(traitDef('meditation').religion).toBe('hinduism');
    expect(new Set(FAITH_KEYS.map((k) => traitDef(k).religion)).size).toBe(RELIGION_KEYS.length);
  });
});

describe('S2: research, politics and identity', () => {
  it('a goal is reached through what it needs; finishing unlocks what it promises; science carries over', () => {
    const g = fresh(), p = g.players[HUMAN]!;
    const c = settle(g, HUMAN);
    g.setResearch(p, 'irrigation');
    expect(p.research).toBe('agriculture');
    expect(p.researchQueue).toEqual(['irrigation']);
    expect(g.canBuild(c, 'library')).toBe(false);
    (g as unknown as { addScience: (p: unknown, n: number) => void }).addScience(p, techDef('agriculture').cost + techDef('irrigation').cost + 7);
    expect(p.techs.has('agriculture') && p.techs.has('irrigation')).toBe(true);
    expect(g.canBuild(c, 'granary')).toBe(true);
    expect(p.research).toBeNull();
    expect(p.scienceBank).toBe(7);
  });
  it('cohesion pays for politics, which unlocks governments and policies', () => {
    const g = fresh(), p = g.players[HUMAN]!;
    settle(g, HUMAN);
    g.setPolitics(p, 'politicalPhilosophy');
    (g as unknown as { addCohesion: (p: unknown, n: number) => void }).addCohesion(p, 10_000);
    expect(p.politics.has('politicalPhilosophy')).toBe(true);
    expect(g.governmentsOf(p)).toContain('oligarchy');
    expect(g.setGovernment(p, 'oligarchy')).toBe(true);
    expect(g.setPolicy(p, 'military', 0, 'urbanPlanning')).toBe(false);
    expect(g.setPolicy(p, 'economic', 0, 'urbanPlanning')).toBe(true);
    expect(g.setPolicy(p, 'wildcard', 0, 'discipline')).toBe(true);
    expect(g.effectsOf(p).filter((e) => e.k === 'combat').length).toBe(2); // (Oligarchy, Discipline)
  });
  it('a trait costs more than the last; a pair of paths shares seven slots; the fork is one of two; eras gate', () => {
    for (let n = 1; n < 40; n++) expect(traitCost(n)).toBeGreaterThan(traitCost(n - 1));
    const g = fresh(), p = g.players[HUMAN]!;
    settle(g, HUMAN);
    p.identityPoints = 1e9;
    expect(g.adoptTrait(p, 'warriorEthos')).toBe(true);
    expect(g.canAdopt(p, 'hearth')).toBe(true);           // (both sides of the slider)
    expect(g.canAdopt(p, 'battleHardened')).toBe(false);  // (Classical: not yet)
    p.era = 5;
    for (const k of ['battleHardened', 'spoilsOfWar', 'garrisonState'] as const) expect(g.adoptTrait(p, k)).toBe(true);
    expect(g.canAdopt(p, 'grandBatteries')).toBe(true);
    expect(g.adoptTrait(p, 'shockTroops')).toBe(true);
    expect(g.canAdopt(p, 'grandBatteries')).toBe(false);  // (the fork's other)
    // Five Martial: Concord keeps its first two slots only.
    expect(g.adoptTrait(p, 'hearth')).toBe(true);
    expect(g.adoptTrait(p, 'goodNeighbors')).toBe(true);
    expect(g.canAdopt(p, 'commonPurpose')).toBe(false);   // (closed by Martial)
    expect(g.canAdopt(p, 'militaryIndustry')).toBe(false); // (would close Good Neighbors)
    expect(g.effectsOf(p).some((e) => e.k === 'freeUnits')).toBe(true);
  });
  it('nothing caps a civ\'s traits but its paths\' own slots: seven a pair, 35 in all', () => {
    const g = fresh(), p = g.players[HUMAN]!;
    settle(g, HUMAN);
    p.identityPoints = 1e12;
    p.era = 5;
    for (let i = 0; i < 60; i++) { const k = TRAIT_KEYS.find((x) => g.canAdopt(p, x)); if (!k) break; g.adoptTrait(p, k); }
    expect([...p.identity].filter((k) => !traitDef(k).religion).length).toBe(MAX_TRAITS);
    expect(MAX_TRAITS).toBe(35);
    for (const pk of PATH_KEYS) expect(pathLevels(p.identity)[pk] + pathLevels(p.identity)[PATHS[pk].opposite]).toBeLessThanOrEqual(7);
  });
  it('the first to adopt a faith founds its religion; a civ adopts one faith; a founded one is taken', () => {
    const g = fresh();
    const [a, b] = [g.players[0]!, g.players[1]!];
    for (const p of [a, b]) { settle(g, p.id); p.identityPoints = 1e6; g.adoptTrait(p, 'spirituality'); }
    expect(g.adoptTrait(a, 'meditation')).toBe(true);
    expect(g.religions.get('hinduism')?.founder).toBe(a.id);
    expect(g.canAdopt(a, 'covenant')).toBe(false);
    expect(g.canAdopt(b, 'meditation')).toBe(false);
    expect(g.adoptTrait(b, 'covenant')).toBe(true);
    expect(g.religions.get('judaism')?.founder).toBe(b.id);
    expect(g.canAdopt(a, 'inquiry')).toBe(true);          // (Reason: the other side of the slider)
  });
});

describe('S3: resources are scarce and fair', () => {
  it('every start has food and a luxury close by, and Horses or Iron within reach of a second city', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = new Game({ size: 'small', seed });
      for (const s of g.world.starts) {
        const near = (r: number) => g.tilesWithin(s, r).map((t) => g.resources[t]).filter((x): x is ResourceKey => x !== null);
        expect(near(2).filter((r) => RESOURCES[r].kind === 'bonus').length, `seed ${seed} start ${s}: bonus`).toBeGreaterThanOrEqual(1);
        expect(near(3).some((r) => LUXURY_KEYS.includes(r)), `seed ${seed} start ${s}: luxury`).toBe(true);
        // (One of the two: the other is to be found, traded for or taken.)
        expect(near(6).includes('horses') || near(6).includes('iron'), `seed ${seed} start ${s}: horses or iron`).toBe(true);
      }
    }
  });
  it('every continent with a civ on it, or a large one, has its share of each strategic resource', () => {
    // (A cluster for each civ starting there, two at least: no continent where an era's arms cannot be had.)
    const runs: [MapSizeKey, number, MapScriptKey][] = [['small', 1, 'continents'], ['small', 2, 'continents'], ['medium', 3, 'continents'], ['large', 2, 'continents'], ['large', 764093, 'earth']];
    for (const [size, seed, script] of runs) {
      const g = new Game({ size, seed, script });
      const mass = new Int32Array(g.N).fill(-1), land: number[] = [];
      for (let t = 0; t < g.N; t++) {
        if (mass[t] !== -1 || g.isWater(t)) continue;
        const id = land.length, stack = [t];
        let n = 0;
        mass[t] = id;
        while (stack.length) { const u = stack.pop()!; n++; for (const v of g.tiles[u]!.neighbors) if (mass[v] === -1 && !g.isWater(v)) { mass[v] = id; stack.push(v); } }
        land.push(n);
      }
      const civs = land.map((_, c) => g.world.starts.filter((s) => mass[s] === c).length);
      for (const k of RESOURCE_KEYS.filter((r) => RESOURCES[r].kind === 'strategic')) for (let c = 0; c < land.length; c++) {
        if (!civs[c] && land[c]! < CONTINENT_LAND) continue;
        // (Its clusters there: its tiles in groups that touch.)
        const seen = new Set<number>();
        let clusters = 0;
        for (let t = 0; t < g.N; t++) {
          if (g.resources[t] !== k || mass[t] !== c || seen.has(t)) continue;
          clusters++;
          const stack = [t];
          seen.add(t);
          while (stack.length) for (const v of g.tiles[stack.pop()!]!.neighbors) if (g.resources[v] === k && !seen.has(v)) { seen.add(v); stack.push(v); }
        }
        expect(clusters, `${size} ${script} seed ${seed}: ${k} on a continent of ${land[c]} tiles and ${civs[c]} civs`).toBeGreaterThanOrEqual(Math.max(CONTINENT_SHARE.least, civs[c]!));
      }
    }
  });
  it('about one land tile in twelve holds a resource (Civ IV-like scarcity)', () => {
    for (const seed of [2, 9]) {
      const g = new Game({ size: 'medium', seed });
      let land = 0, have = 0;
      for (let t = 0; t < g.N; t++) {
        if (g.isWater(t) || g.biome[t] === 'iceSheet') continue;
        land++;
        if (g.resources[t]) have++;
      }
      expect(have / land, `seed ${seed}`).toBeGreaterThan(0.05);
      expect(have / land, `seed ${seed}`).toBeLessThan(0.11);
    }
  });
  it('a strategic resource is hidden until its tech reveals it', () => {
    const g = fresh(), p = g.players[HUMAN]!;
    const t = g.resources.findIndex((r) => r === 'iron');
    expect(t).toBeGreaterThanOrEqual(0);
    expect(g.resourceFor(t, HUMAN)).toBeNull();
    p.techs.add('ironWorking');
    expect(g.resourceFor(t, HUMAN)).toBe('iron');
    const w = g.resources.findIndex((r) => r === 'wheat' || r === 'salmon' || r === 'tuna');
    expect(g.resourceFor(w, HUMAN)).not.toBeNull();
  });
});

describe('S4: borders and upkeep', () => {
  it('a city\'s land grows only as its town does: a borough takes the tiles beside it that no one owns', () => {
    const g = fresh();
    const c = settle(g, HUMAN);
    const owned = () => g.tileCity.reduce((n, x) => n + (x === c.id ? 1 : 0), 0);
    // (At first: the tiles round its center, no farther.)
    const first = owned();
    expect(g.tilesWithin(c.tile, 3).filter((t) => g.tileCity[t] === c.id).every((t) => g.tilesWithin(c.tile, 1).includes(t))).toBe(true);
    // (Turns alone move no border, however long.)
    for (let i = 0; i < 3; i++) { g.endTurn(); g.over = null; }
    expect(owned()).toBe(first);
    // (A borough does: the tiles beside it, and only those.)
    c.pop = BOROUGH_AT[0]!;
    const spot = g.boroughSpots(c)[0];
    if (spot === undefined) return;
    const free = g.tiles[spot]!.neighbors.filter((t) => g.tileCity[t] === -1);
    expect(g.foundBorough(c, spot)).toBe(true);
    for (const t of free) expect(g.tileCity[t]).toBe(c.id);
    expect(owned()).toBe(first + free.length);
    const land = free.find((t) => !g.isWater(t) && g.relief[t] !== 'mountains' && !g.isPentagon(t));
    if (land !== undefined) expect(g.canFoundCity(land, 1)).toBe(false);
    // (Citizens only work within reach.)
    for (const o of g.growthOptions(c)) if (o.kind === 'rural') expect(g.tilesWithin(c.tile, CITY_REACH)).toContain(o.tile);
  });
  it('each city costs more than the last, a far one more than a near one; a courthouse halves it', () => {
    const total = (n: number) => Array.from({ length: n - 1 }, () => cityUpkeep(5, n - 1, false, 0)).reduce((a, b) => a + b, 0);
    expect(total(4) - total(3)).toBeGreaterThan(total(3) - total(2));
    expect(cityUpkeep(9, 3, false, 0)).toBeGreaterThan(cityUpkeep(3, 3, false, 0));
    expect(cityUpkeep(6, 3, true, 0)).toBeCloseTo(cityUpkeep(6, 3, false, 0) / 2);
  });
  it('techs improve the land: a worked farm yields more after Crop Rotation', () => {
    const g = fresh(), p = g.players[HUMAN]!;
    const c = settle(g, HUMAN);
    const farm = g.tilesWithin(c.tile, 1).find((t) => g.tileCity[t] === c.id && t !== c.tile && g.optionYield({ kind: 'rural', tile: t, improvement: 'farm' }, HUMAN) && !g.isWater(t) && g.relief[t] === 'flat' && !g.feature[t] && ['prairie', 'steppe', 'mediterranean', 'savanna'].includes(g.biome[t]!));
    if (farm === undefined) return;
    g.build(farm, 'farm');
    const before = g.workedYield(farm, HUMAN).food;
    p.techs.add('cropRotation');
    expect(g.workedYield(farm, HUMAN).food).toBe(before + 1);
  });
});

describe('S5: diplomacy', () => {
  it('all start at peace; units at peace block the way; attacking declares war; peace waits MIN_WAR turns', () => {
    const g = fresh();
    expect(g.atWar(0, 1)).toBe(false);
    const open = (x: number) => !g.isWater(x) && g.relief[x] !== 'mountains' && !g.cityByTile.has(x) && !g.units.some((u) => u.tile === x);
    const t = g.tiles.findIndex((tile) => open(tile.id) && tile.neighbors.filter(open).length >= 3);
    const a = g.createUnit('warrior', 0, t);
    const nb = g.tiles[t]!.neighbors.find(open)!;
    g.createUnit('warrior', 1, nb);
    expect(g.isForeignBlocked(nb, 0)).toBe(true);
    expect(g.findPath(a, nb)).toBeNull();
    g.attack(a, nb);
    expect(g.atWar(0, 1)).toBe(true);
    expect(g.canMakePeace(0, 1)).toBe(false);
    g.turn += MIN_WAR;
    expect(g.makePeace(0, 1)).toBe(true);
    expect(g.atWar(0, 1)).toBe(false);
  });
});

describe('S7: luxuries and trade', () => {
  // Two civs, met and at peace, each a city whose land holds only `goods`.
  const twoCivs = (mine: ResourceKey, theirs: ResourceKey) => {
    const g = fresh();
    const a = settle(g, 0), b = settle(g, 1);
    g.met[0]![1] = g.met[1]![0] = 1;
    g.players[1]!.isHuman = false;
    for (let t = 0; t < g.N; t++) if (g.tileCity[t] >= 0) g.resources[t] = null;
    // (Each improved for it: a resource counts once its improvement is built.)
    const plant = (c: typeof a, r: ResourceKey, n: number) => g.tilesWithin(c.tile, 2).filter((t) => g.tileCity[t] === c.id && t !== c.tile).slice(0, n).forEach((t) => { g.resources[t] = r; g.build(t, RESOURCE_IMPROVEMENT[r]); });
    plant(a, mine, 2);
    plant(b, theirs, 2);
    return g;
  };
  // (A lasting deal from the player to the other civ: a resource or nothing, and gold a turn, each way.)
  const items = (resource: ResourceKey | null, gold = 0): Item[] => [...(resource ? [{ k: 'resource', resource } as const] : []), ...(gold ? [{ k: 'goldPerTurn', n: gold } as const] : [])];
  const deal = (give: Item[], get: Item[]): Offer => ({ from: 0, to: 1, give, get });

  it('the first copy of each luxury gives the whole civilization its bonus, once, mostly cohesion', () => {
    for (const k of LUXURY_KEYS) expect(RESOURCES[k].empire?.cohesion ?? 0, k).toBeGreaterThan(0);
    const g = twoCivs('silk', 'wine');
    const p = g.players[0]!;
    expect(g.luxuriesOf(0)).toEqual(['silk']);
    expect(g.luxuryYield(p)).toEqual(empireBonus('silk', p.era));
    g.endTurn(); g.over = null;
    expect(p.ledger.luxuries.cohesion).toBe(empireBonus('silk', p.era).cohesion);
    // (It grows with the era.)
    expect(empireBonus('silk', 5).cohesion).toBeGreaterThan(empireBonus('silk', 0).cohesion);
  });

  it('spare copies trade for goods or gold; a civ keeps one; the goods count as the taker\'s', () => {
    const g = twoCivs('silk', 'wine');
    expect(g.spareResources(0).get('silk')).toBe(1);
    expect(g.tradeable(0, 1)).toEqual(['silk']);
    // (A computer refuses to give for nothing.)
    expect(g.propose(deal(items(null), items('wine')))).toBe('declined');
    expect(g.propose(deal(items('silk'), items('wine')))).toBe('signed');
    expect(g.hasResource(1, 'silk')).toBe(true);
    expect(g.luxuriesOf(0).sort()).toEqual(['silk', 'wine']);
    expect(g.tradeable(0, 1)).toEqual([]);
    expect(g.spareResources(0).get('silk')).toBeUndefined();
    // (No second deal for the copy it keeps.)
    expect(g.offerBlock(deal(items('silk'), items(null, 1)))).not.toBeNull();
  });

  it('a spare copy promised in a letter not yet answered is not sold again meanwhile', () => {
    const g = twoCivs('silk', 'wine');
    g.players[1]!.isHuman = true; // (the letter waits for an answer)
    const letter = deal(items('silk'), items('wine'));
    expect(g.propose(letter)).toBe('offered');
    expect(g.promised(0)).toEqual(['silk']);
    expect(g.tradeable(0, 2)).not.toContain('silk');
    expect(g.offerBlock(letter)).toBeNull(); // (its own promise does not stand in its way)
    expect(g.answerOffer(0, true)).toBe(true);
    expect(g.hasResource(1, 'silk')).toBe(true);
  });

  it('a deal ends with war, or when the giver loses its spare copy', () => {
    let g = twoCivs('silk', 'wine');
    g.propose(deal(items('silk'), items('wine')));
    g.declareWar(0, 1);
    expect(g.deals.length).toBe(0);
    expect(g.hasResource(1, 'silk')).toBe(false);
    g = twoCivs('silk', 'wine');
    g.propose(deal(items('silk'), items('wine')));
    // (One of its own two: silk may lie wild elsewhere on the map.)
    g.resources[g.resources.findIndex((r, t) => r === 'silk' && g.tileCity[t] >= 0)] = null;
    g.endTurn(); g.over = null;
    expect(g.deals.length).toBe(0);
    expect(g.events.some((e) => e.kind === 'tradeEnded')).toBe(true);
  });

  it('gold a turn is paid while the deal holds', () => {
    const g = twoCivs('silk', 'wine');
    g.players[1]!.gold = 100;
    g.players[0]!.gold = 0;
    expect(g.propose(deal(items('silk'), items(null, 1)))).toBe('signed');
    g.endTurn(); g.over = null;
    expect(g.players[0]!.ledger.trade).toBe(1);
  });
});

describe('S6: the record', () => {
  it('every player\'s actions and each turn\'s accounts are recorded', () => {
    const g = new Game({ size: 'small', seed: 7 });
    g.players[0]!.isHuman = false;
    for (let i = 0; i < 40; i++) { g.over = null; g.endTurn(); }
    const kinds = new Set(g.events.map((e) => e.kind));
    for (const k of ['start', 'turn', 'summary', 'research', 'politics', 'trait', 'cityFounded', 'unitCreated', 'move'] as const) expect(kinds.has(k), k).toBe(true);
    expect(new Set(g.events.filter((e) => e.kind === 'summary').map((e) => e.player)).size).toBe(g.players.length);
  });
});

describe('S8: worked land: each resource its improvement; techs take it on a stage', () => {
  it('a resource decides its tile\'s improvement: cattle are pastured, never farmed; rice in paddies; ores mined', () => {
    expect(RESOURCE_IMPROVEMENT.cattle).toBe('pasture');
    expect(RESOURCE_IMPROVEMENT.rice).toBe('wetland');
    expect(RESOURCE_IMPROVEMENT.iron).toBe('mine');
    const g = fresh();
    const c = settle(g, HUMAN);
    const t = g.tilesWithin(c.tile, 1).find((x) => x !== c.tile && !g.isWater(x) && g.relief[x] === 'flat' && g.improvementAt(x) === 'farm');
    if (t === undefined) return;
    g.resources[t] = 'cattle';
    expect(g.improvementAt(t)).toBe('pasture');
    // (A citizen may work it before a worker improves it.)
    const option = g.growthOptions(c).find((o) => o.kind === 'rural' && o.tile === t);
    if (option?.kind === 'rural') expect(option.improvement).toBeNull();
    // (A strategic its owner has not revealed works as its land.)
    g.resources[t] = 'horses';
    expect(g.improvementAt(t)).toBe('farm');
    g.players[HUMAN]!.techs.add('domestication');
    expect(g.improvementAt(t)).toBe('pasture');
  });
  it('every improvement a resource needs has techs that improve it, in the tree\'s order; each raises its yield and its stage', () => {
    for (const imp of new Set(Object.values(RESOURCE_IMPROVEMENT))) {
      const st = STAGE_TECHS(imp);
      expect(st.length, imp).toBeGreaterThan(0);
      for (let i = 1; i < st.length; i++) expect(techDef(st[i]!).era).toBeGreaterThanOrEqual(techDef(st[i - 1]!).era);
    }
    const g = fresh();
    const c = settle(g, HUMAN);
    const t = g.tilesWithin(c.tile, 1).find((x) => x !== c.tile && !g.isWater(x) && g.relief[x] === 'flat' && g.improvementAt(x) === 'farm');
    if (t === undefined) return;
    g.resources[t] = 'cattle';
    g.build(t, 'pasture');
    const before = g.workedYield(t, HUMAN), s0 = g.stageAt(t, HUMAN);
    g.players[HUMAN]!.techs.add('domestication');
    expect(g.stageAt(t, HUMAN)).toBe(s0 + 1);
    expect(g.workedYield(t, HUMAN).food).toBe(before.food + 1);
  });
  it('every stage of every improvement shows models the kit has', () => {
    for (const imp of Object.keys(IMPROVEMENTS) as ImprovementKey[]) {
      for (let st = 0; st <= STAGE_TECHS(imp).length; st++) {
        for (const res of [null, ...RESOURCE_KEYS.filter((r) => RESOURCE_IMPROVEMENT[r] === imp)]) {
          const look = stageLook(imp, st, res);
          for (const th of look.things) expect(KIT_MODELS, `${imp} ${st} ${th.model}`).toContain(th.model);
          for (const m of look.herd?.models ?? []) expect(KIT_MODELS).toContain(m);
          if (look.plants) expect(look.plants.colors.length).toBeGreaterThan(0);
        }
      }
    }
  });
  it('the animals, the workers and the units\' figures build, with no stray vertex', () => {
    const finite = (gs: readonly THREE.BufferGeometry[]) => gs.every((g) => { const p = g.getAttribute('position'); for (let i = 0; i < p.count * 3; i++) if (!Number.isFinite((p.array as Float32Array)[i])) return false; return true; });
    for (const k of KIT_MODELS) expect(finite(kitModel(k)), k).toBe(true);
    for (const type of Object.keys(UNITS) as (keyof typeof UNITS)[]) expect(finite([unitModel(type, 'Romans', 0, false), unitModel(type, 'Chinese', 1, true)]), type).toBe(true);
  });
});

describe(`wonders: at most ${MAX_CITY_WONDERS} in a city`, () => {
  it('a city with its seven (in it or beside it) may start no other; one with six may', () => {
    const g = new Game({ size: 'small', seed: 5 }), c = settle(g, HUMAN);
    const keys = WONDER_KEYS.filter((k) => !wonderBeside(k));
    // (Six in the city, then a seventh beside it: on a tile of the city's.)
    for (const k of keys.slice(0, 6)) g.wondersBuilt.set(k, c.tile);
    const next = keys[6]!, tech = (k: typeof next) => g.unlocked(g.players[c.owner]!).has(k);
    for (const k of TECH_KEYS) g.players[c.owner]!.techs.add(k);
    expect(tech(next)).toBe(true);
    expect(g.wonderRoom(c)).toBe(true);
    const beside = g.tiles[c.tile].neighbors.find((t) => g.tileCity[t] === c.id)!;
    g.wondersBuilt.set(keys[7]!, beside);
    expect(g.wonderRoom(c)).toBe(false);
    expect(g.canBuild(c, next)).toBe(false);
    expect(g.startWonder(c, next, c.tile)).toBe(false);
    expect(g.placeWonder(c, next, c.tile)).toBe(false);
  });
});

describe('Motorized Warfare: walls obsolete', () => {
  it('every city defends as walled, walls can no longer be built, and those standing come down', () => {
    const g = new Game({ size: 'small', seed: 5 }), c = settle(g, HUMAN), p = g.players[HUMAN]!;
    c.buildings.add('walls');
    const hp = g.cityMaxHp(c);
    for (const k of TECH_KEYS) p.techs.add(k);
    expect(g.wallsObsolete(HUMAN)).toBe(true);
    expect(g.walled(c)).toBe(true);
    expect(g.canBuild(c, 'walls')).toBe(false);
    g.endTurn();
    expect(c.buildings.has('walls')).toBe(false);
    expect(g.cityMaxHp(c)).toBe(hp);
  });
});
