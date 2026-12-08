// Which flora of its biome (and feature) each tile shows. A pure function of
// the map: a land tile's is its look's (the map's: one look of each kind of
// land to a continent, mapgen.ts; terrain.ts KIND_LOOKS); water and features
// use their first variant that fits the tile.

import type { Globe } from './goldberg.ts';
import type { MapData } from './mapgen.ts';
import { BIOMES, kindOf, lookFlora } from './terrain.ts';
import { components } from './mapRules.ts';
import { isWaterKey } from './mapRules.ts';
import { BIOME_FLORA, FEATURE_FLORA, type Variant } from './floraData.ts';

export interface Flora {
  landmass: Int32Array;   // per tile, -1 on water
  variant: Int16Array;    // index into BIOME_FLORA[biome].variants (every tile)
  featureVariant: Int16Array; // index into FEATURE_FLORA[feature].variants, -1 without a feature
}

export function buildFlora(globe: Globe, map: MapData): Flora {
  const N = globe.tiles.length;
  const land = (t: number) => !isWaterKey(map.biome[t]);
  const landmass = new Int32Array(N).fill(-1);
  components(globe, land).forEach((m, i) => { for (const t of m) landmass[t] = i; });
  const firstMatch = (vs: readonly Variant[], t: number) => {
    const i = vs.findIndex((v) => (!v.biomes || v.biomes.includes(map.biome[t]))
      && (v.maxTemp === undefined || map.temperature[t] <= v.maxTemp));
    return i >= 0 ? i : vs.length - 1;
  };
  const variant = new Int16Array(N), featureVariant = new Int16Array(N).fill(-1);
  for (let t = 0; t < N; t++) {
    const kind = kindOf(map.biome[t]);
    variant[t] = kind ? lookFlora(kind, map.look[t]) : firstMatch(BIOME_FLORA[map.biome[t]].variants, t);
    const f = map.feature[t];
    // (A bog's is its taiga's look's: one to each.)
    if (f) featureVariant[t] = f === 'bog' ? Math.min(variant[t]!, FEATURE_FLORA.bog.variants.length - 1) : firstMatch(FEATURE_FLORA[f].variants, t);
  }
  return { landmass, variant, featureVariant };
}

export const biomeVariant = (map: MapData, flora: Flora, t: number): Variant =>
  BIOME_FLORA[map.biome[t]].variants[flora.variant[t]];
export const featureVariant = (map: MapData, flora: Flora, t: number): Variant | null => {
  const f = map.feature[t];
  return f ? FEATURE_FLORA[f].variants[flora.featureVariant[t]] : null;
};

// The look's name ("Savanna", "Cypress swamp") for the maps' tools (the
// game names the kind of land alone), or null where there is nothing to name.
export function floraLabel(map: MapData, flora: Flora, t: number): string | null {
  const fv = featureVariant(map, flora, t);
  if (fv && fv.mix.length) return fv.name;
  const bv = biomeVariant(map, flora, t);
  return bv.mix.length && bv.name !== BIOMES[map.biome[t]].name ? bv.name : null;
}
