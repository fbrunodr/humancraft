// What grows where: each biome and feature has one or two looks (variants),
// each a mix of props (catalog kinds) with shares in % (summing to 100,
// tested) and a density in props per flat tile: at most three to a kind of
// land and climate (terrain.ts KIND_LOOKS), each told from the others from
// far away. Which look a tile shows is its continent's (mapgen.ts; terrain.ts
// KIND_LOOKS lists them, a biome's variants here in that order). A look never changes a rule.
//
// Placement modifiers (hills, mountains, river banks, coasts, lake shores,
// forest edges) live in vegetation.ts; their mixes are here.

import type { CatalogKind, Layer } from './propCatalog.ts';
import type { ImprovementKey } from './cities.ts';
import type { BiomeKey, FeatureKey } from './terrain.ts';

// A retint of the prop's leaf color: one color, or several picked per instance.
export type Tint = number | readonly number[];
// kind, share (%), leaf tint, size multiplier (stunted trees).
export type Entry = readonly [kind: CatalogKind, share: number, leaf?: Tint | undefined, size?: number | undefined];

export interface Variant {
  name: string;
  biomes?: readonly BiomeKey[];   // features: only over these biomes
  maxTemp?: number;               // °C (water and features: the first variant that fits is used)
  trees?: number;                 // how many times its listed canopy trees it carries (vegetation.ts TREE_DENSITY)
  closed?: true;                  // a closed canopy: no grove of ferns or shrubs opens a clearing in it (vegetation.ts)
  density: number;
  mix: readonly Entry[];
}
export interface FloraSet { variants: readonly Variant[] }

const MOSS = 0x6a9a3a;
// A rainforest canopy is deep wet greens, with a tree in eight in fresh yellow-green leaf.
const RAINFOREST = [0x3a6e2c, 0x447a30, 0x4f8a36, 0x356428, 0x5a9a3c, 0x447a30, 0x3a6e2c, 0xa6c84e] as const;
// The monsoon's forest: the same trees in a drier leaf.
const MONSOON = [0x6f8f3a, 0x86983e, 0x5f8236, 0x9a9a40] as const;
const LAUREL = 0x3f6a35;
const AUTUMN = [0xd2602a, 0xe0a030, 0xb8382a, 0xc8b040] as const;
const DRY = [0x9a9a40, 0xb08a3a, 0x8a9a45] as const;
const GOLDEN = 0xd0b060, GREEN_GRASS = 0x8ab04a, SPINIFEX = 0xc8a050;
const FEATHER = 0xb8c088, LICHEN = 0xc0c8a0, DWARF_WILLOW = 0x7a9a5a, TWISTED = 0x7a8a40;
const STUNTED = 0.6;

type Extra = Partial<Pick<Variant, 'biomes' | 'maxTemp' | 'closed' | 'trees'>>;
const v = (name: string, density: number, mix: readonly Entry[], extra: Extra = {}): Variant =>
  ({ name, density, mix, ...extra });
const none = (name: string): FloraSet => ({ variants: [v(name, 0, [])] });

export const BIOME_FLORA: Record<BiomeKey, FloraSet> = {
  ocean: { variants: [
    v('Cold ocean', 0.7, [['iceFloe', 100]], { maxTemp: -1 }),
    v('Open ocean', 0, []),
  ] },
  shallowSea: none('Shallow sea'),
  lake: { variants: [v('Lake', 35, [['lilyPads', 100]])] },
  seaIce: { variants: [v('Sea ice', 9, [['iceFloe', 100]])] },
  iceSheet: { variants: [v('Ice sheet', 7, [['iceSerac', 70], ['boulder', 20], ['tor', 10]])] },
  tundra: { variants: [
    v('Shrub tundra', 70, [['spruce', 3, undefined, STUNTED], ['shrub', 30, DWARF_WILLOW], ['heather', 10], ['grassTuft', 20], ['moss', 27], ['boulder', 10]]),
    v('Fell field', 45, [['heather', 5], ['grassTuft', 15], ['moss', 45, LICHEN], ['boulder', 30], ['tor', 5]]),
  ] },
  taiga: { variants: [
    v('Dark spruce', 140, [['spruce', 50], ['fir', 20], ['birch', 4], ['berryBush', 4], ['moss', 12], ['snag', 4], ['fallenLog', 4], ['boulder', 2]], { trees: 1 }),
    v('Birch fringe', 120, [['spruce', 25], ['pine', 5], ['birch', 35], ['berryBush', 8], ['shrub', 7], ['grassTuft', 10], ['moss', 2], ['fallenLog', 5], ['boulder', 3]], { trees: 1.5 }),
  ] },
  coldDesert: { variants: [
    v('Sagebrush', 45, [['juniper', 8], ['sagebrush', 55], ['grassTuft', 22, FEATHER], ['boulder', 15]]),
    v('Gobi', 25, [['saxaul', 25], ['dryBush', 20], ['grassTuft', 20, FEATHER], ['boulder', 35]]),
  ] },
  steppe: { variants: [
    v('Steppe', 85, [['shrub', 5], ['grassTuft', 72, FEATHER], ['flowers', 15], ['boulder', 8]]),
  ] },
  // (The cool climates' two, then the hot climates' two: terrain.ts KIND_LOOKS.)
  prairie: { variants: [
    v('Meadow', 115, [['oak', 4], ['beechMaple', 2], ['shrub', 9], ['grassTuft', 50], ['flowers', 31], ['boulder', 4]], { trees: 0.6 }),
    v('Pampas', 105, [['shrub', 5], ['pampasGrass', 30], ['grassTuft', 55], ['flowers', 7], ['boulder', 3]]),
    v('Tallgrass', 105, [['palm', 6], ['fanPalm', 4], ['shrub', 8], ['tallGrass', 62, GREEN_GRASS], ['flowers', 15], ['boulder', 5]], { trees: 0.6 }),
    v('Wooded grassland', 105, [['jungleTree', 2, MONSOON], ['bamboo', 2], ['shrub', 9], ['tallGrass', 68, GREEN_GRASS], ['flowers', 14], ['boulder', 5]], { trees: 0.8 }),
  ] },
  temperateForest: { variants: [
    v('Oak-beech', 140, [['oak', 30], ['beechMaple', 28], ['birch', 5], ['shrub', 10], ['berryBush', 2], ['fernClump', 12], ['flowers', 5], ['fallenLog', 5], ['boulder', 3]], { trees: 2 }),
    v('Maple-birch', 140, [['beechMaple', 35, AUTUMN], ['birch', 18], ['pine', 10], ['spruce', 5], ['shrub', 8], ['berryBush', 3], ['fernClump', 10], ['fallenLog', 6], ['boulder', 5]], { trees: 2 }),
  ] },
  temperateRainforest: { variants: [
    v('Mossy rainforest', 190, [['giantCedar', 10], ['southernBeech', 10], ['beechMaple', 22, MOSS], ['treeFern', 14], ['bamboo', 8], ['fernClump', 20], ['moss', 8], ['fallenLog', 5], ['snag', 1], ['boulder', 2]], { trees: 1.8 }),
  ] },
  mediterranean: { variants: [
    v('Scrub', 105, [['olive', 20], ['cypress', 8], ['stonePine', 8], ['shrub', 26, LAUREL], ['flowers', 10], ['grassTuft', 17], ['boulder', 9], ['tor', 2]], { trees: 0.3 }),
  ] },
  hotDesert: { variants: [
    v('Dunes', 7, [['dryBush', 80], ['grassTuft', 20, SPINIFEX]]),
    v('Stony desert', 24, [['saguaro', 10], ['pricklyPear', 10], ['dryBush', 30], ['boulder', 35], ['tor', 15]]),
    v('Succulent desert', 25, [['dragonTree', 8], ['euphorbia', 20], ['dryBush', 42], ['boulder', 20], ['tor', 10]]),
  ] },
  savanna: { variants: [
    v('Savanna', 95, [['acacia', 22], ['baobab', 2], ['shrub', 9], ['tallGrass', 61, GOLDEN], ['termiteMound', 2], ['boulder', 3], ['tor', 1]], { trees: 0.4 }),
    v('Cerrado', 95, [['beechMaple', 12, DRY], ['fanPalm', 8], ['shrub', 30, TWISTED], ['tallGrass', 45, GOLDEN], ['termiteMound', 3], ['boulder', 2]], { trees: 0.45 }),
    v('Outback', 85, [['eucalyptus', 15], ['shrub', 15], ['tallGrass', 61, SPINIFEX], ['termiteMound', 4], ['boulder', 3], ['tor', 2]], { trees: 0.7 }),
  ] },
  monsoonForest: { variants: [
    v('Monsoon forest', 150, [['jungleTree', 40, MONSOON], ['beechMaple', 5, DRY], ['bamboo', 14], ['palm', 10], ['shrub', 13], ['tallGrass', 12], ['termiteMound', 1], ['fallenLog', 5]], { trees: 1.1 }),
  ] },
  jungle: { variants: [
    // (Three tiers: a dark skirt of ferns, shrubs and tree ferns; the canopy; an emergent here and there.)
    v('Rainforest', 240, [['jungleTree', 54, RAINFOREST], ['kapok', 4], ['palm', 8], ['treeFern', 7], ['shrub', 9, LAUREL], ['fernClump', 15], ['fallenLog', 3]], { closed: true, trees: 0.65 }),
  ] },
};

// Feature variants: the first one whose biomes match is used.
export const FEATURE_FLORA: Record<FeatureKey, FloraSet> = {
  marsh: { variants: [
    v('Tropical marsh', 105, [['papyrus', 45], ['reeds', 25], ['lilyPads', 15], ['tallGrass', 15, GREEN_GRASS]], { biomes: ['jungle', 'monsoonForest', 'savanna'] }),
    v('Temperate marsh', 105, [['reeds', 40], ['cattail', 25], ['grassTuft', 20], ['lilyPads', 10], ['willow', 5]]),
  ] },
  swamp: { variants: [
    v('Swamp forest', 130, [['jungleTree', 30, RAINFOREST], ['fanPalm', 20], ['reeds', 15], ['lilyPads', 15], ['fernClump', 15], ['fallenLog', 5]], { biomes: ['jungle'], trees: 0.8 }),
    v('Cypress swamp', 120, [['baldCypress', 40], ['reeds', 15], ['lilyPads', 15], ['fernClump', 10], ['stump', 10], ['snag', 5], ['fallenLog', 5]], { trees: 1.2 }),
  ] },
  mangrove: { variants: [v('Mangrove', 120, [['mangrove', 75], ['reeds', 10], ['coconutPalm', 8], ['stump', 7]])] },
  // (A bog shows the land it lies in, as it would be once drained, cities.ts:
  // wooded in the taiga and the forests, open on the prairie. The maps put
  // bogs on these three only.)
  bog: { variants: [
    v('Spruce bog', 95, [['spruce', 28, undefined, STUNTED], ['pine', 10, undefined, STUNTED], ['birch', 8], ['moss', 25], ['cottonGrass', 17], ['snag', 7], ['fallenLog', 5]], { biomes: ['taiga'] }),
    v('Wooded fen', 100, [['willow', 22], ['birch', 16], ['beechMaple', 6], ['moss', 18], ['reeds', 14], ['cottonGrass', 12], ['heather', 7], ['snag', 5]], { biomes: ['temperateForest'] }),
    v('Fen meadow', 90, [['cottonGrass', 25], ['grassTuft', 25], ['reeds', 20], ['flowers', 15], ['willow', 8], ['moss', 7]]),
  ] },
  floodplain: { variants: [
    v('Gallery floodplain', 70, [['tallGrass', 35, GOLDEN], ['reeds', 25], ['palm', 20], ['shrub', 15], ['poplar', 5]],
      { biomes: ['hotDesert', 'coldDesert', 'steppe', 'savanna', 'mediterranean'], trees: 0.7 }),
    v('Green floodplain', 70, [['tallGrass', 35, GREEN_GRASS], ['willow', 15], ['reeds', 15], ['flowers', 15], ['poplar', 10], ['cattail', 10]], { trees: 0.7 }),
  ] },
  oasis: { variants: [
    v('Date palm oasis', 70, [['palm', 60], ['shrub', 15], ['reeds', 15], ['tallGrass', 10, GREEN_GRASS]], { trees: 0.8 }),
  ] },
  // Mountain features: the mix of the slopes between the tree line and the
  // bare upper part (vegetation.ts).
  volcano: { variants: [v('Volcano', 14, [['boulder', 55], ['tor', 20], ['snag', 25]])] },
  glacier: { variants: [v('Glacier', 12, [['iceSerac', 60], ['scree', 40]])] },
  reef: { variants: [v('Coral reef', 70, [['coralHeads', 55], ['branchingCoral', 45]])] },
  kelp: { variants: [v('Kelp forest', 95, [['kelp', 100]])] },
};

// ---- placement modifiers' mixes ----
export const MOUNTAIN_SLOPES: Variant = v('Mountain slopes', 25, [['spruce', 30, undefined, STUNTED], ['boulder', 35], ['scree', 35]]);
// River banks, by the climate of the biome they cross.
export type BankClimate = 'temperate' | 'dry' | 'tropical' | 'cold';
export const BANK_CLIMATE: Record<BiomeKey, BankClimate> = {
  ocean: 'temperate', shallowSea: 'temperate', lake: 'temperate', seaIce: 'cold', iceSheet: 'cold',
  tundra: 'cold', taiga: 'cold', coldDesert: 'dry', steppe: 'dry', prairie: 'temperate',
  temperateForest: 'temperate', temperateRainforest: 'temperate', mediterranean: 'dry',
  hotDesert: 'dry', savanna: 'dry', monsoonForest: 'tropical', jungle: 'tropical',
};
export const RIVER_BANKS: Record<BankClimate, readonly Entry[]> = {
  temperate: [['willow', 40], ['poplar', 20], ['reeds', 25], ['cattail', 15]],
  dry: [['palm', 30], ['poplar', 10], ['reeds', 30], ['shrub', 10], ['tallGrass', 20, GREEN_GRASS]],
  tropical: [['palm', 35], ['reeds', 35], ['fernClump', 30]],
  cold: [['willow', 15, DWARF_WILLOW, STUNTED], ['shrub', 40, DWARF_WILLOW], ['reeds', 20], ['cottonGrass', 25]],
};
// Sea coasts: coconut palms leaning out to sea on warm coasts; wind-bent
// pines leaning inland and driftwood elsewhere.
export const WARM_COAST_TEMP = 19; // °C, the year's mean
export const COASTS: Record<'warm' | 'cool', readonly Entry[]> = {
  warm: [['coconutPalm', 70], ['shrub', 30]],
  cool: [['pine', 45], ['shrub', 30], ['fallenLog', 25]],
};
export const LAKE_SHORES: Record<'warm' | 'cool', readonly Entry[]> = {
  warm: [['papyrus', 50], ['reeds', 50]],
  cool: [['reeds', 50], ['cattail', 50]],
};
// Forest edges facing open land: fewer canopy trees, more shrubs.
export const FOREST_FRINGE: readonly Entry[] = [['shrub', 15], ['berryBush', 5]];
export const HILL_ROCKS: readonly Entry[] = [['boulder', 3], ['tor', 2]];

// Flora yields to cities: the share of each layer's props that stays on a
// rural tile (fields keep hedgerow trees; camps much of their forest). Built
// tiles keep whatever stands clear of their buildings and streets
// (cityProps.floraClear); `urban` is that share for a rural tile with no
// improvement.
export const FLORA_KEEP: Record<'urban' | ImprovementKey, Record<Layer, number>> = {
  urban:   { Canopy: 0.06, Understory: 0.04, Ground: 0, Accent: 0 },
  // (No tree nor shrub stands in a field, a paddy or a plantation's rows.)
  farm:    { Canopy: 0, Understory: 0, Ground: 0.08, Accent: 0.3 },
  mine:    { Canopy: 0.35, Understory: 0.35, Ground: 0.35, Accent: 0.6 },
  quarry:  { Canopy: 0.35, Understory: 0.35, Ground: 0.35, Accent: 0.6 },
  camp:    { Canopy: 0.55, Understory: 0.45, Ground: 0.6, Accent: 1 }, // (a logging camp's cut: stumps where its trees stood)
  wetland: { Canopy: 0, Understory: 0, Ground: 0.08, Accent: 0.3 }, // (paddies and peat beds: cleared as fields are)
  boats:   { Canopy: 1, Understory: 1, Ground: 1, Accent: 1 },
  pasture: { Canopy: 0.25, Understory: 0.1, Ground: 0.3, Accent: 0.5 },
  plantation: { Canopy: 0, Understory: 0, Ground: 0.08, Accent: 0.3 },
  well:    { Canopy: 0.4, Understory: 0.4, Ground: 0.4, Accent: 0.6 },
};
