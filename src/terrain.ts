// Terrain gameplay rules. A tile's terrain is three independent layers:
//   biome   - from climate (temperature × rainfall), or the kind of water
//   relief  - flat, hills or mountains, laid over any land biome
//   feature - optional local extra: wetlands, oasis, volcano, reef, ...
// How each layer looks lives in look.ts.

export interface Yields {
  readonly food: number;
  readonly prod: number;
  readonly gold: number;
}

const y = (food: number, prod: number, gold: number): Yields => ({ food, prod, gold });

// What the player learns: eight kinds of land. A biome is one of a kind's
// looks (steppe, scrub and savanna are all Plains): every biome of a kind
// plays the same, by construction, sharing the kind's one line of rules.
export interface KindDef {
  readonly name: string;
  readonly yields: Yields;
  readonly move: number;    // movement cost for land units
  readonly defense: number; // fraction, e.g. 0.25 = +25%
}
// Yields are lean, after Civ IV: most land feeds itself and little more; a
// site is made by its resources (resources.ts), rivers and coast.
export const KINDS = {
  ice:       { name: 'Ice',       yields: y(0, 0, 0), move: 3, defense: 0 },
  tundra:    { name: 'Tundra',    yields: y(1, 0, 0), move: 1, defense: 0 },
  taiga:     { name: 'Taiga',     yields: y(1, 1, 0), move: 2, defense: 0.25 },
  grassland: { name: 'Grassland', yields: y(2, 0, 0), move: 1, defense: 0 },
  plains:    { name: 'Plains',    yields: y(1, 1, 0), move: 1, defense: 0 },
  forest:    { name: 'Forest',    yields: y(1, 1, 0), move: 2, defense: 0.25 },
  desert:    { name: 'Desert',    yields: y(0, 0, 0), move: 1, defense: 0 },
  jungle:    { name: 'Jungle',    yields: y(1, 0, 0), move: 2, defense: 0.25 },
} satisfies Record<string, KindDef>;
export type KindKey = keyof typeof KINDS;
export const KIND_KEYS = Object.keys(KINDS) as KindKey[];

export interface BiomeDef extends KindDef {
  readonly water: boolean;
  readonly kind: KindKey | null; // null on water
  readonly look: string;         // the biome's own name, where its kind has several (maps' tools, not the game)
}
const land = (kind: KindKey, look: string): BiomeDef => ({ ...KINDS[kind], water: false, kind, look });
const water = (name: string, yields: Yields): BiomeDef => ({ name, yields, water: true, kind: null, look: name, move: 1, defense: 0 });

export const BIOMES = {
  // water
  // (No citizen works the deep ocean: it lies beyond every town's reach. It yields nothing.)
  ocean:               water('Deep ocean', y(0, 0, 0)),
  shallowSea:          water('Shallow sea', y(1, 0, 1)),
  lake:                water('Lake', y(2, 0, 1)),
  seaIce:              water('Sea ice', y(0, 0, 0)),
  // cold
  iceSheet:            land('ice', 'Ice sheet'),
  tundra:              land('tundra', 'Tundra'),
  taiga:               land('taiga', 'Taiga'),
  // temperate
  coldDesert:          land('desert', 'Cool desert'),
  steppe:              land('plains', 'Steppe'),
  prairie:             land('grassland', 'Grassland'),
  temperateForest:     land('forest', 'Forest'),
  mediterranean:       land('plains', 'Scrub'),
  // tropical
  hotDesert:           land('desert', 'Hot desert'),
  savanna:             land('plains', 'Savanna'),
  jungle:              land('jungle', 'Rainforest'),
} satisfies Record<string, BiomeDef>;
export type BiomeKey = keyof typeof BIOMES;
export const biomeDef = (k: BiomeKey): BiomeDef => BIOMES[k];
export const kindOf = (k: BiomeKey): KindKey | null => (BIOMES[k] as BiomeDef).kind;

// The looks of each kind of land. A kind that lies in both the hot and the
// cool climates, and looks too different in the two to share a flora
// (acacias and palms never under snow), has looks for each (`zone`); three
// at most to a kind and zone. A continent shows one of them, another
// continent another (mapgen.ts), so that with three continents a map shows
// them all. A look is a biome and, where a biome has several, which of its
// floras (floraData.ts, in this order).
export type Zone = 'hot' | 'cool';
export interface LookDef { readonly biome: BiomeKey; readonly zone?: Zone }
const cool = (biome: BiomeKey): LookDef => ({ biome, zone: 'cool' }), hot = (biome: BiomeKey): LookDef => ({ biome, zone: 'hot' });
export const KIND_LOOKS: Record<KindKey, readonly LookDef[]> = {
  ice:       [{ biome: 'iceSheet' }],
  tundra:    [{ biome: 'tundra' }, { biome: 'tundra' }],
  taiga:     [{ biome: 'taiga' }, { biome: 'taiga' }],
  grassland: [cool('prairie'), cool('prairie'), hot('prairie'), hot('prairie')],
  plains:    [cool('steppe'), cool('mediterranean'), hot('savanna'), hot('savanna')],
  forest:    [{ biome: 'temperateForest' }, { biome: 'temperateForest' }],
  desert:    [cool('coldDesert'), cool('coldDesert'), hot('hotDesert'), hot('hotDesert'), hot('hotDesert')],
  jungle:    [{ biome: 'jungle' }],
};
// The year's mean (°C) from which a kind of land shows its hot looks. (A
// desert sooner than the rest: the dry belt lies outside the tropics, about
// 20 to 35° from the equator, and is a desert of dunes there, not of sagebrush.)
export const HOT_FROM: Record<KindKey, number> = { ice: 21, tundra: 21, taiga: 21, grassland: 21, plains: 21, forest: 21, jungle: 21, desert: 15 };
export const zoneAt = (kind: KindKey, temp: number): Zone => (temp >= HOT_FROM[kind] ? 'hot' : 'cool');
// A kind's looks for a zone (indices into its list).
export const zoneLooks = (kind: KindKey, zone: Zone): number[] =>
  KIND_LOOKS[kind].flatMap((l, i) => (!l.zone || l.zone === zone ? [i] : []));
// Which of its biome's floras a look is (0 or 1): its place among its kind's looks of the same biome.
export const lookFlora = (kind: KindKey, look: number): number =>
  KIND_LOOKS[kind].slice(0, look).filter((l) => l.biome === KIND_LOOKS[kind][look]!.biome).length;

export interface ReliefDef {
  readonly name: string;
  readonly bonus: Yields;          // added to the biome's yields
  readonly override: Yields | null; // replaces them entirely
  readonly move: number;
  readonly defense: number;
}

export const RELIEFS = {
  flat:      { name: 'Flat',      bonus: y(0, 0, 0), override: null,       move: 1, defense: 0 },
  // (Hills change no yield: they slow, they shelter, and they are where mines are dug: cities.ts stands.)
  hills:     { name: 'Hills',     bonus: y(0, 0, 0), override: null,       move: 2, defense: 0.5 },
  mountains: { name: 'Mountains', bonus: y(0, 0, 0), override: y(0, 0, 0), move: 3, defense: 1.0 },
} satisfies Record<string, ReliefDef>;
export type ReliefKey = keyof typeof RELIEFS;

export interface FeatureDef {
  readonly name: string;
  readonly yields: Yields; // replaces biome and relief yields
  readonly onWater: boolean;
  readonly move: number;
  readonly defense: number;
}

// Marsh, swamp and mangrove are one thing to the player, a Wetland, in three
// looks: one line of rules. (A peat bog is its own: drained before it is worked, cities.ts.)
// (Each by its own name: the player tells them apart on the map, and each is drained to its own land.)
const wetland = (name: string): FeatureDef => ({ name, yields: y(1, 0, 0), onWater: false, move: 3, defense: 0 });
export const FEATURES = {
  marsh:      wetland('Marsh'),
  swamp:      wetland('Swamp'),
  mangrove:   wetland('Mangrove'),
  bog:        { name: 'Peat bog',   yields: y(0, 1, 0), onWater: false, move: 3, defense: 0 },
  floodplain: { name: 'Floodplain', yields: y(2, 0, 1), onWater: false, move: 1, defense: 0 },
  oasis:      { name: 'Oasis',      yields: y(2, 0, 2), onWater: false, move: 1, defense: 0 },
  // (A volcano is a mountain: no one crosses it and no one works it.)
  volcano:    { name: 'Volcano',    yields: y(0, 0, 0), onWater: false, move: 3, defense: 0.5 },
  glacier:    { name: 'Glacier',    yields: y(0, 0, 0), onWater: false, move: 4, defense: 0.5 },
  reef:       { name: 'Coral reef', yields: y(1, 1, 1), onWater: true,  move: 1, defense: 0 },
  kelp:       { name: 'Kelp forest', yields: y(1, 1, 0), onWater: true, move: 1, defense: 0 },
} satisfies Record<string, FeatureDef>;
export type FeatureKey = keyof typeof FEATURES;
export const featureDef = (k: FeatureKey): FeatureDef => FEATURES[k];

export interface TileTerrain {
  readonly biome: BiomeKey;
  readonly relief: ReliefKey;
  readonly feature: FeatureKey | null;
}

// ---------- pure rules ----------

export const isWaterBiome = (b: BiomeKey): boolean => BIOMES[b].water;

export function terrainYield(t: TileTerrain): Yields {
  if (t.feature) return FEATURES[t.feature].yields;
  const r = RELIEFS[t.relief];
  if (r.override) return r.override;
  const b = BIOMES[t.biome].yields;
  return y(b.food + r.bonus.food, b.prod + r.bonus.prod, b.gold + r.bonus.gold);
}

// A tile beside a river gets fresh water and trade: +1 gold. Not where no one lives or works: a mountain, a glacier,
// a volcano yield nothing, river or no.
export const RIVER_GOLD = 1;
export const riverGold = (t: TileTerrain, river: boolean): number => (river && t.relief !== 'mountains' && t.feature !== 'glacier' && t.feature !== 'volcano' ? RIVER_GOLD : 0);

export function terrainMoveCost(t: TileTerrain): number {
  return Math.max(BIOMES[t.biome].move, RELIEFS[t.relief].move, t.feature ? FEATURES[t.feature].move : 1);
}

// Whether a tile stands in the way of a shot crossing it (Civ V's and VI's line of sight): hills and woods do,
// unless the shooter stands on hills and so sees over them; mountains always do. Open ground and water never.
export function terrainBlocksFire(t: TileTerrain, fromHills: boolean): boolean {
  if (t.relief === 'mountains' || t.feature === 'volcano') return true;
  const b = BIOMES[t.biome], wooded = !b.water && b.move >= 2 && b.defense > 0;
  return (t.relief === 'hills' || wooded) && !fromHills;
}

export function terrainDefense(t: TileTerrain): number {
  // Mountains have no vegetation cover, so the biome's bonus does not apply.
  const biome = t.relief === 'mountains' ? 0 : BIOMES[t.biome].defense;
  return biome + RELIEFS[t.relief].defense + (t.feature ? FEATURES[t.feature].defense : 0);
}

export function terrainName(t: TileTerrain): string {
  const b = BIOMES[t.biome];
  if (b.water) return t.feature ? `${FEATURES[t.feature].name} (${b.name})` : b.name;
  const base = t.relief === 'flat' ? b.name : `${b.name} ${RELIEFS[t.relief].name.toLowerCase()}`;
  return t.feature ? `${FEATURES[t.feature].name} · ${base}` : base;
}

// ---------- where features may appear (shared by the generator and tests) ----------

export interface FeatureRule {
  readonly biomes: readonly BiomeKey[];
  readonly reliefs: readonly ReliefKey[];
  readonly seaNeighbor?: 'required' | 'forbidden';   // shallow sea / ocean next to it
  readonly waterNeighbor?: 'forbidden';              // any water (incl. lakes) next to it
}

const ALL_LAND: readonly BiomeKey[] = (Object.keys(BIOMES) as BiomeKey[]).filter((b) => !BIOMES[b].water);
const LAND_NO_ICE = ALL_LAND.filter((b) => b !== 'iceSheet');

// Each wetland is the wet form of one kind of land, which is what it lies on and what it is drained to (cities.ts):
// a marsh in grassland, a swamp in a forest, a mangrove in a jungle, a peat bog in the taiga. So a wetland's look
// says what is under it.
export const WETLAND_KIND = { marsh: 'grassland', swamp: 'forest', mangrove: 'jungle', bog: 'taiga' } as const satisfies Partial<Record<FeatureKey, KindKey>>;
export type WetlandKey = keyof typeof WETLAND_KIND;
export const isWetland = (f: FeatureKey | null | undefined): f is WetlandKey => f != null && f in WETLAND_KIND;
const ofKind = (k: KindKey): BiomeKey[] => ALL_LAND.filter((b) => BIOMES[b].kind === k);
// Where the generator lets a wetland form (mapgen.ts), by the land the climate made there: the tile then becomes
// its wetland's own kind of land (WETLAND_KIND).
export const WETLAND_SITES: Record<WetlandKey, readonly BiomeKey[]> = {
  marsh: LAND_NO_ICE.filter((b) => b !== 'hotDesert' && b !== 'coldDesert'),
  swamp: ['temperateForest', 'jungle'],
  mangrove: ['jungle', 'savanna'],
  // Peat builds up only where it is cool and wet enough that dead moss never rots.
  bog: ['tundra', 'taiga', 'temperateForest', 'prairie'],
};

export const FEATURE_RULES: Record<FeatureKey, FeatureRule> = {
  marsh:      { biomes: ofKind('grassland'), reliefs: ['flat'] },
  swamp:      { biomes: ofKind('forest'), reliefs: ['flat'] },
  mangrove:   { biomes: ofKind('jungle'), reliefs: ['flat'], seaNeighbor: 'required' },
  bog:        { biomes: ofKind('taiga'), reliefs: ['flat'] },
  floodplain: { biomes: LAND_NO_ICE, reliefs: ['flat'] },
  // (Palms by a pool: in a desert warm enough for them, never where it snows: mapgen.ts OASIS_MIN_TEMP.)
  oasis:      { biomes: ['hotDesert', 'coldDesert'], reliefs: ['flat'], waterNeighbor: 'forbidden' },
  volcano:    { biomes: ALL_LAND, reliefs: ['mountains'] },
  glacier:    { biomes: ALL_LAND, reliefs: ['mountains'] },
  reef:       { biomes: ['shallowSea'], reliefs: ['flat'] },
  kelp:       { biomes: ['shallowSea'], reliefs: ['flat'] },
};

// Whether `feature` may sit on this terrain, given what touches the tile.
// (`siting`: as the generator asks, of the land the climate made, before a wetland's tile becomes its own kind.)
export function featureAllowed(feature: FeatureKey, t: TileTerrain, touchesSea: boolean, touchesWater: boolean, siting = false): boolean {
  const r = FEATURE_RULES[feature], biomes = siting && isWetland(feature) ? WETLAND_SITES[feature] : r.biomes;
  if (!biomes.includes(t.biome) || !r.reliefs.includes(t.relief)) return false;
  if (r.seaNeighbor === 'required' && !touchesSea) return false;
  if (r.seaNeighbor === 'forbidden' && touchesSea) return false;
  if (r.waterNeighbor === 'forbidden' && touchesWater) return false;
  return true;
}
