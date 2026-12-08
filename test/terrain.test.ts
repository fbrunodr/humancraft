import { describe, it, expect } from 'vitest';
import { buildGoldberg } from '../src/goldberg.ts';
import { BIOMES, FEATURES, FEATURE_RULES, KINDS, KIND_KEYS, RELIEFS, biomeDef, terrainMoveCost, terrainDefense, terrainName, terrainYield, type BiomeKey, type FeatureKey } from '../src/terrain.ts';
import { improvementFor } from '../src/cities.ts';
import { generateWorld } from '../src/world.ts';
import { latLon } from '../src/geo.ts';

describe('Goldberg polyhedron', () => {
  for (const n of [1, 2, 5, 17, 24]) {
    it(`n=${n}: 10n²+2 tiles, exactly 12 pentagons, symmetric neighbors`, () => {
      const g = buildGoldberg(n);
      expect(g.tiles.length).toBe(10 * n * n + 2);
      expect(g.tiles.filter((t) => t.corners.length === 5).length).toBe(12);
      expect(g.tiles.every((t) => t.corners.length === 5 || t.corners.length === 6)).toBe(true);
      for (const t of g.tiles) for (const nb of t.neighbors) expect(g.tiles[nb].neighbors).toContain(t.id);
    });
  }
});

describe('terrain rules', () => {
  it('water features only allow water biomes, land features only land', () => {
    for (const f of Object.keys(FEATURES) as FeatureKey[]) {
      for (const b of FEATURE_RULES[f].biomes) expect(BIOMES[b].water).toBe(FEATURES[f].onWater);
    }
  });

  it('no terrain combination yields negative values', () => {
    for (const b of Object.keys(BIOMES) as BiomeKey[]) {
      for (const r of Object.keys(RELIEFS) as (keyof typeof RELIEFS)[]) {
        for (const f of [null, ...Object.keys(FEATURES)] as (FeatureKey | null)[]) {
          const y = terrainYield({ biome: b, relief: r, feature: f });
          expect(Math.min(y.food, y.prod, y.gold)).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  // The player learns eight kinds of land; a biome is one of a kind's looks and never a rule of its own.
  const LAND = (Object.keys(BIOMES) as BiomeKey[]).filter((b) => !BIOMES[b].water);
  it('eight kinds of land, each biome a look of one of them', () => {
    expect(KIND_KEYS.length).toBe(8);
    expect(LAND.filter((b) => biomeDef(b).kind === null)).toEqual([]);
    expect(KIND_KEYS.filter((k) => !LAND.some((b) => biomeDef(b).kind === k))).toEqual([]);
  });
  it('the biomes of a kind play the same: name, yields, movement, defence and improvement', () => {
    const line = (b: BiomeKey) => (['flat', 'hills', 'mountains'] as const).map((relief) => {
      const t = { biome: b, relief, feature: null };
      return [terrainName(t), terrainYield(t), terrainMoveCost(t), terrainDefense(t), improvementFor(t)];
    });
    for (const k of KIND_KEYS) {
      const bs = LAND.filter((b) => biomeDef(b).kind === k);
      for (const b of bs) expect(line(b), `${b} of ${KINDS[k].name}`).toEqual(line(bs[0]!));
    }
  });
  it('marsh, swamp and mangrove yield alike under their own names; a volcano yields nothing', () => {
    expect({ ...FEATURES.marsh, name: '' }).toEqual({ ...FEATURES.swamp, name: '' });
    expect({ ...FEATURES.swamp, name: '' }).toEqual({ ...FEATURES.mangrove, name: '' });
    expect([FEATURES.marsh.name, FEATURES.swamp.name, FEATURES.mangrove.name]).toEqual(['Marsh', 'Swamp', 'Mangrove']);
    expect(terrainYield({ biome: 'tundra', relief: 'mountains', feature: 'volcano' })).toEqual({ food: 0, prod: 0, gold: 0 });
    expect(improvementFor({ biome: 'tundra', relief: 'mountains', feature: 'volcano' })).toBeNull();
  });
});

// A hill keeps the climate of its country (mapgen.ts HILL_COOL): the tropics' hills are tropical.
describe('climate of the hills', () => {
  it('no hill within 15° of the equator is of a cold or temperate kind of land (taiga, tundra, ice, forest)', () => {
    const bad: string[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { globe, map } = generateWorld('small', seed);
      for (const t of globe.tiles) {
        if (map.relief[t.id] !== 'hills' || Math.abs(latLon(t.center)[0]) > 15) continue;
        const k = biomeDef(map.biome[t.id]!).kind;
        if (k !== 'jungle' && k !== 'plains' && k !== 'grassland' && k !== 'desert') bad.push(`seed ${seed} tile ${t.id}: ${map.biome[t.id]}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('a hill is 2 °C cooler than the flat land beside it, on average (by its height it would be 18)', () => {
    const { globe, map } = generateWorld('small', 2);
    let sum = 0, n = 0;
    for (const t of globe.tiles) {
      if (map.relief[t.id] !== 'hills') continue;
      for (const nb of t.neighbors) if (map.relief[nb] === 'flat' && !BIOMES[map.biome[nb]!].water) { sum += map.temperature[nb]! - map.temperature[t.id]!; n++; }
    }
    expect(sum / n).toBeGreaterThan(1);
    expect(sum / n).toBeLessThan(3);
  });
  it('an oasis lies in a desert where the year\'s mean is 18 °C or more', () => {
    const bad: string[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { globe, map } = generateWorld('small', seed);
      for (const t of globe.tiles) if (map.feature[t.id] === 'oasis' && (biomeDef(map.biome[t.id]!).kind !== 'desert' || map.temperature[t.id]! < 17.9)) bad.push(`seed ${seed} tile ${t.id}: ${map.biome[t.id]} ${map.temperature[t.id]!.toFixed(1)}`);
    }
    expect(bad).toEqual([]);
  });
});
