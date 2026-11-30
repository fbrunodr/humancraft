// Guarantees of the props and their variants (propCatalog.ts, floraData.ts,
// flora.ts), from the "Props & Biome Variants" design doc.

import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world.ts';
import { buildFlora } from '../src/flora.ts';
import { BIOMES, KIND_KEYS, KIND_LOOKS, biomeDef, kindOf, zoneLooks, type BiomeKey, type Zone } from '../src/terrain.ts';
import { BIOME_FLORA, FEATURE_FLORA, type Variant } from '../src/floraData.ts';
import { isWaterKey } from '../src/mapRules.ts';
import { CATALOG_KINDS, buildCatalogGeometry, triangles } from '../src/propCatalog.ts';
import type { MapSizeKey } from '../src/rules.ts';

const allSets = [...Object.values(BIOME_FLORA), ...Object.values(FEATURE_FLORA)];
const allVariants: Variant[] = allSets.flatMap((s) => [...s.variants]);

describe('prop catalog', () => {
  // (Leaf cards, the fluffy crowns' crossed quads, are counted apart: a
  // crown's clumps may take up to three times their solid triangles. The
  // mangrove may take more: its arching stilt roots.)
  // (The jungle's trees: their buttress roots and a crown of three lobes.)
  // (And the saguaro, six-sided with its arms; the prickly pear, its pads rounded; and the termite mound, a model made elsewhere and baked in
  // (src/models), hidden from afar: render.ts.)
  const SOLID_EXCEPTIONS: Partial<Record<string, number>> = { mangrove: 80, saguaro: 70, pricklyPear: 100, termiteMound: 320, jungleTree: 48, kapok: 44 };
  it('V4: every prop stays within 40 solid triangles (but the exceptions), and 120 of leaf cards', () => {
    const over = CATALOG_KINDS.flatMap((k) => {
      const g = buildCatalogGeometry(k), card = g.getAttribute('cardUv');
      let cards = 0;
      for (let i = 0; i < card.count; i += 3) if (card.getZ(i) > 0.5) cards++;
      const solid = triangles(g) - cards;
      return solid > (SOLID_EXCEPTIONS[k] ?? 40) || cards > 120 ? [`${k}: ${solid} solid, ${cards} card triangles`] : [];
    });
    expect(over).toEqual([]);
  });

  it('V4: every variant mix sums to 100%', () => {
    const bad = allVariants.filter((v) => v.mix.length > 0)
      .map((v) => [v.name, v.mix.reduce((a, [, s]) => a + s, 0)] as const).filter(([, s]) => s !== 100);
    expect(bad).toEqual([]);
  });

  // (Kept in the catalog, off the maps since each kind of land has three looks at most: the trees and grasses of the looks that went.)
  const SHELVED = ['larch', 'joshuaTree', 'araucaria', 'kauri'];
  it('every prop is used by some variant (bananas: by their resource, and turf, the carpet of grass: render.ts), but the shelved', () => {
    const used = new Set<string>([...allVariants.flatMap((v) => v.mix.map(([k]) => k)), 'banana', 'turf', ...SHELVED]);
    expect(CATALOG_KINDS.filter((k) => !used.has(k))).toEqual([]);
  });
});

const MAPS: [MapSizeKey, number][] = [
  ...Array.from({ length: 30 }, (_, i): [MapSizeKey, number] => ['small', i + 1]),
  ...Array.from({ length: 4 }, (_, i): [MapSizeKey, number] => ['medium', i + 1]),
];

describe('flora', () => {
  const seen = new Set<Variant>();
  const problems = { continent: [] as string[], cover: [] as string[], hot: [] as string[], feature: [] as string[] };
  const HOT = 21; // (mapgen.ts HOT)
  for (const [size, seed] of MAPS) {
    const { globe, map } = generateWorld(size, seed);
    const f = buildFlora(globe, map);
    const N = globe.tiles.length;
    const at = `${size} ${seed}`;
    for (let t = 0; t < N; t++) {
      const b = map.biome[t];
      seen.add(BIOME_FLORA[b].variants[f.variant[t]]!);
      const ft = map.feature[t];
      if (ft) {
        const fv = FEATURE_FLORA[ft].variants[f.featureVariant[t]]!;
        seen.add(fv);
        if (fv.biomes && !fv.biomes.includes(b)) problems.feature.push(`${at}: tile ${t} ${fv.name} over ${b}`);
      }
      const kind = kindOf(b);
      if (!kind) continue;
      const l = KIND_LOOKS[kind][map.look[t]!]!;
      if (l.biome !== b) problems.continent.push(`${at}: tile ${t} is ${b}, its look ${l.biome}`);
      // (A mountain's temperature is its height's: its land is its foot's.)
      if (map.relief[t] === 'mountains') continue;
      const zone: Zone = map.temperature[t]! >= HOT ? 'hot' : 'cool';
      if (l.zone && l.zone !== zone) problems.hot.push(`${at}: tile ${t} ${b} (${l.zone}) at ${map.temperature[t]!.toFixed(1)} °C`);
      // The tile's look is the one assigned to its continent.
      const ord = map.lookOrder[zone][kind];
      if (map.look[t] !== ord[map.continent[t]! % ord.length]) problems.continent.push(`${at}: tile ${t} shows look ${map.look[t]} of ${kind}, not its continent's`);
    }
    // The looks assigned to the continents: as many of a kind's (in a climate) as it has, or as there are
    // continents. (Assigned, not shown: a continent may have no land of the climate its look is for.)
    for (const kind of KIND_KEYS) for (const zone of ['hot', 'cool'] as const) {
      const all = zoneLooks(kind, zone), ord = map.lookOrder[zone][kind];
      if ([...ord].sort().join() !== [...all].sort().join()) problems.cover.push(`${at}: ${kind} (${zone}) orders ${ord} of ${all}`);
      const assigned = new Set(Array.from({ length: map.continents }, (_, c) => ord[c % ord.length]));
      if (assigned.size !== Math.min(map.continents, all.length)) problems.cover.push(`${at}: ${kind} (${zone}) assigns ${assigned.size} looks to ${map.continents} continents`);
    }
    if (map.continents < 1 || map.continent.some((c, t) => (c >= map.continents) || ((c < 0) !== isWaterKey(map.biome[t]!)))) problems.cover.push(`${at}: a land tile without a continent`);
  }

  it('V1: a tile shows its continent\'s look of its kind of land; the hot climates\' looks there only, the cool ones\' likewise', () => {
    expect(problems.continent).toEqual([]);
    expect(problems.hot).toEqual([]);
    expect(problems.feature).toEqual([]);
  });
  it('V2: looks assigned to the continents = min(continents, a kind\'s looks in a climate)', () => expect(problems.cover).toEqual([]));
  it('a kind\'s looks are its biomes\' floras, one each: at most three to a kind and climate', () => {
    for (const k of KIND_KEYS) {
      for (const b of new Set(KIND_LOOKS[k].map((l) => l.biome))) {
        expect(biomeDef(b).kind).toBe(k);
        expect(BIOME_FLORA[b].variants.length, b).toBe(KIND_LOOKS[k].filter((l) => l.biome === b).length);
      }
      for (const zone of ['hot', 'cool'] as const) expect(zoneLooks(k, zone).length, `${k} ${zone}`).toBeLessThanOrEqual(3);
    }
    const land = (Object.keys(BIOMES) as BiomeKey[]).filter((b) => !BIOMES[b].water);
    expect(land.filter((b) => !KIND_KEYS.some((k) => KIND_LOOKS[k].some((l) => l.biome === b)))).toEqual([]);
  });
  it('V3: every variant appears on some map', () => {
    expect(allVariants.filter((v) => v.mix.length > 0 && !seen.has(v)).map((v) => v.name)).toEqual([]);
  });
  it('is a pure function of the map', () => {
    const { globe, map } = generateWorld('small', 3);
    expect(buildFlora(globe, map)).toEqual(buildFlora(globe, map));
  });

});
