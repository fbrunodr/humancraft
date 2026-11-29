import type { BuildingKey, EraIndex, WonderKey, ImprovementKey } from './cities.ts';
import type { UnitKey } from './rules.ts';
import type { GovernmentKey } from './politics.ts';
import { onImprovement, perSpecialist, prodPct, yieldPct, pct, count, type Effect } from './effects.ts';

// The technology tree, after Civ VI's (a deep web, strictly: each tech
// needs one or more before it): each costs science, belongs to an era (a
// civ's era is the latest it has a tech of: game.ts) and unlocks units,
// buildings and wonders to build, reveals strategic resources (resources.ts
// reveal) and improves the land (effects.ts improvement: what used to come
// with each era). Everyone researches the same tree; only the pace
// differs. No tech names a need it already rests on through another of its
// needs (test/trees.test.ts): the tree shows every link it has. The tree
// and each tech's place on its sheet (`at`) were drawn by hand (2026-11-28). Costs are flat (not scaled by a civ's size: a wide civ pays its
// cities' upkeep instead, economy.ts).

export const TECH_KEYS = [
  // Ancient
  'sailing', 'mysticism', 'agriculture', 'domestication', 'hunting', 'mining', 'writing', 'irrigation', 'archery', 'masonry',
  // Classical
  'celestialNavigation', 'philosophy', 'mathematics', 'calendar', 'horsebackRiding', 'construction', 'ironWorking', 'poetry', 'currency', 'artisanship',
  // Medieval
  'compass', 'theology', 'alchemy', 'drainage', 'machinery', 'fortification', 'universities', 'cropRotation', 'chivalry', 'metalCasting',
  // Renaissance
  'advancedHulls', 'patronage', 'chemistry', 'banking', 'printingPress', 'physics', 'cartography', 'thermometer', 'engineering', 'gunpowder',
  // Industrial
  'biology', 'steamPower', 'economics', 'fertilizer', 'ballistics', 'rifling', 'railroad', 'thermodynamics', 'scientificMethod', 'flight', 'explosives',
  // Modern
  'atomicTheory', 'electricity', 'refrigeration', 'combustion', 'medicine', 'telecommunications', 'aerodynamics', 'jetPropulsion', 'electronics', 'massProduction', 'motorizedWarfare',
  // Information
  'massMedia', 'rocketry', 'robotics', 'composites', 'replaceableParts', 'publicHealth', 'globalization', 'satellites', 'advancedAlgorithms', 'geneticEngineering', 'artificialGeneralIntelligence', 'artificialSuperintelligence',
] as const;
export type TechKey = typeof TECH_KEYS[number];

export interface TechDef {
  readonly name: string;
  readonly era: EraIndex;
  readonly cost: number;
  readonly needs: readonly TechKey[];
  readonly at: readonly [number, number];   // its place on the tree's sheet: the column within its era, the row (laid out by hand)
  readonly units?: readonly UnitKey[];
  readonly buildings?: readonly BuildingKey[];
  readonly wonders?: readonly WonderKey[];
  readonly governments?: readonly GovernmentKey[];
  readonly effects?: readonly Effect[];
}

// All costs are scaled by this (the game's pace: tune here).
export const TECH_COST_SCALE = 2.5;
// And by era (a civ's science grows faster than the costs above: the first
// techs come in a few turns, the last in many).
const ERA_COST: Record<EraIndex, number> = { 0: 0.14, 1: 0.36, 2: 0.7, 3: 1.8, 4: 3.8, 5: 5.7, 6: 5.0 };
const t = (name: string, era: EraIndex, cost: number, at: readonly [number, number], needs: readonly TechKey[], unlocks: Omit<TechDef, 'name' | 'era' | 'cost' | 'needs' | 'at'> = {}): TechDef => ({ name, era, cost: Math.round(cost * TECH_COST_SCALE * ERA_COST[era]), needs, at, ...unlocks });

// The last tech: it rests on every branch's end, and whoever discovers it first wins the game (game.ts checkVictory).
export const FINAL_TECH: TechKey = 'artificialSuperintelligence';

export const TECHS: Record<TechKey, TechDef> = {
  // ---- Ancient ----
  sailing: t('Sailing', 0, 45, [0, 0], [], { units: ['galley'], buildings: ['lighthouse'], wonders: ['greatLighthouse'], effects: [onImprovement('boats', { food: 1 })] }), // (land units embark: game.ts)
  mysticism: t('Mysticism', 0, 45, [0, 1], [], { buildings: ['shrine'], wonders: ['stonehenge'] }), // (each religion's temple: religion.ts)
  agriculture: t('Agriculture', 0, 45, [0, 3], [], { buildings: ['granary'], effects: [onImprovement('farm', { food: 1 })] }),
  domestication: t('Domestication', 0, 45, [0, 4], [], { units: ['horseman'], buildings: ['stable'], effects: [onImprovement('pasture', { food: 1 })] }), // (reveals Horses)
  hunting: t('Hunting', 0, 45, [0, 5], [], { wonders: ['templeOfArtemis'], effects: [onImprovement('camp', { food: 1 })] }),
  mining: t('Mining', 0, 45, [0, 6], [], { effects: [onImprovement('mine', { prod: 1 }), onImprovement('quarry', { prod: 1 })] }),
  writing: t('Writing', 0, 55, [1, 2], [], { buildings: ['library'] }),
  irrigation: t('Irrigation', 0, 55, [1, 3], ['agriculture'], { buildings: ['waterMill'], wonders: ['hangingGardens'], effects: [onImprovement('wetland', { food: 1 })] }),
  archery: t('Archery', 0, 55, [1, 5], ['hunting'], { units: ['archer'] }),
  masonry: t('Masonry', 0, 55, [1, 6], ['mining'], { units: ['spearman'], buildings: ['barracks', 'walls'], wonders: ['pyramids'] }),
  // ---- Classical ----
  celestialNavigation: t('Celestial Navigation', 1, 50, [0, 0], ['sailing'], { units: ['trireme'], buildings: ['shipyard', 'harbor'], wonders: ['colossus'] }),
  philosophy: t('Philosophy', 1, 50, [0, 1], ['writing', 'mysticism'], { buildings: ['amphitheater'], wonders: ['parthenon', 'templeOfSolomon'], effects: [yieldPct('science', 5)] }),
  mathematics: t('Mathematics', 1, 50, [0, 2], ['writing'], { units: ['catapult'], wonders: ['greatLibrary'] }),
  calendar: t('Calendar', 1, 50, [0, 4], ['irrigation'], { effects: [onImprovement('plantation', { food: 1 })] }),
  horsebackRiding: t('Horseback Riding', 1, 50, [0, 5], ['domestication', 'archery'], { units: ['chariotArcher'] }),
  construction: t('Construction', 1, 50, [0, 6], ['masonry'], { buildings: ['workshop', 'aqueduct'], wonders: ['colosseum', 'petra'] }),
  ironWorking: t('Iron Working', 1, 50, [0, 7], ['masonry'], { units: ['swordsman'], wonders: ['statueOfZeus', 'terracottaArmy'] }), // (reveals Iron)
  poetry: t('Poetry', 1, 60, [1, 1], ['philosophy'], { buildings: ['odeon'] }),
  currency: t('Currency', 1, 60, [1, 3], ['mathematics'], { buildings: ['market', 'countingHouse', 'caravanserai'] }),
  artisanship: t('Artisanship', 1, 60, [1, 5], ['construction', 'horsebackRiding'], { units: ['compositeBowman', 'horseArcher'], wonders: ['mausoleum', 'apadana'] }),
  // ---- Medieval ----
  compass: t('Compass', 2, 60, [0, 0], ['celestialNavigation'], { units: ['galleass', 'cog'], effects: [onImprovement('boats', { food: 1 })] }),
  theology: t('Theology', 2, 60, [0, 1], ['poetry'], { wonders: ['hagiaSophia', 'staveChurch'] }), // (each religion's cathedral: religion.ts)
  alchemy: t('Alchemy', 2, 60, [0, 2], ['mathematics', 'philosophy'], { buildings: ['academy'] }),
  drainage: t('Drainage', 2, 60, [0, 4], ['calendar'], { wonders: ['machuPicchu'], effects: [onImprovement('wetland', { food: 1 })] }),
  machinery: t('Machinery', 2, 60, [0, 5], ['artisanship'], { units: ['crossbowman'], effects: [yieldPct('prod', 5)] }),
  fortification: t('Fortification', 2, 60, [0, 6], ['construction'], { units: ['pikeman', 'trebuchet'], effects: [pct('cityStrength', 25)] }),
  universities: t('Universities', 2, 75, [1, 2], ['alchemy', 'theology'], { buildings: ['guildHall', 'university'] }),
  cropRotation: t('Crop Rotation', 2, 75, [1, 4], ['drainage'], { wonders: ['chichenItza'], effects: [onImprovement('farm', { food: 1 }), onImprovement('pasture', { food: 1 })] }),
  chivalry: t('Chivalry', 2, 75, [1, 6], ['fortification', 'machinery'], { units: ['knight'], effects: [onImprovement('camp', { gold: 1 })] }),
  metalCasting: t('Metal Casting', 2, 75, [1, 7], ['ironWorking', 'construction'], { units: ['longswordsman'], buildings: ['smithy'], wonders: ['leaningTower'] }),
  // ---- Renaissance ----
  advancedHulls: t('Advanced Hulls', 3, 100, [0, 0], ['universities', 'compass'], { units: ['explorer', 'caravel', 'frigate'] }), // (the deep ocean opens: game.ts)
  patronage: t('Patronage', 3, 100, [0, 1], ['theology'], { wonders: ['florenceCathedral', 'stPeters'], effects: [perSpecialist('artist', { culture: 1 })] }),
  chemistry: t('Chemistry', 3, 100, [0, 2], ['universities'], { effects: [onImprovement('mine', { prod: 1 })] }),
  banking: t('Banking', 3, 100, [0, 3], ['currency', 'universities'], { buildings: ['bank'], wonders: ['forbiddenCity'], effects: [perSpecialist('merchant', { gold: 1 }), onImprovement('plantation', { gold: 1 })] }),
  printingPress: t('Printing Press', 3, 100, [0, 5], ['machinery'], { wonders: ['tajMahal'], effects: [perSpecialist('scientist', { science: 1 }), yieldPct('culture', 5)] }),
  physics: t('Physics', 3, 100, [0, 6], ['metalCasting', 'chivalry'], { units: ['fieldCannon', 'lancer'], effects: [yieldPct('science', 5)] }),
  cartography: t('Cartography', 3, 115, [1, 0], ['advancedHulls'], { units: ['shipOfTheLine', 'privateer'], effects: [onImprovement('boats', { gold: 1 })] }),
  thermometer: t('Thermometer', 3, 115, [1, 2], ['chemistry'], { buildings: ['observatory'], effects: [yieldPct('science', 5)] }),
  engineering: t('Engineering', 3, 115, [1, 6], ['physics'], { wonders: ['temploMayor', 'himejiCastle'], effects: [onImprovement('quarry', { prod: 1 }), prodPct('building', 10)] }),
  gunpowder: t('Gunpowder', 3, 115, [1, 1], ['chemistry'], { units: ['musketman', 'cannon'], wonders: ['stBasils'] }), // (reveals Niter)
  // ---- Industrial ----
  biology: t('Biology', 4, 175, [0, 0], ['cartography'], { buildings: ['museum'], wonders: ['neuschwanstein'], effects: [pct('growth', -10)] }),
  steamPower: t('Steam Power', 4, 175, [0, 2], ['thermometer', 'gunpowder'], { units: ['ironclad', 'cruiser'], buildings: ['factory'], effects: [onImprovement('mine', { prod: 1 })] }), // (reveals Coal)
  economics: t('Economics', 4, 175, [0, 3], ['banking', 'printingPress', 'patronage'], { buildings: ['stockExchange', 'publicSchool'], effects: [yieldPct('gold', 5)] }),
  fertilizer: t('Fertilizer', 4, 175, [0, 4], ['cropRotation', 'chemistry'], { effects: [onImprovement('farm', { food: 1 }), onImprovement('plantation', { gold: 1 })] }),
  ballistics: t('Ballistics', 4, 175, [0, 6], ['engineering'], { units: ['gatlingGun', 'cavalry'] }),
  rifling: t('Rifling', 4, 195, [1, 1], ['gunpowder'], { units: ['rifleman'], wonders: ['brandenburgGate'] }),
  railroad: t('Railroad', 4, 195, [1, 2], ['steamPower'], { units: ['greatWarInfantry'], buildings: ['railwayStation'], effects: [onImprovement('camp', { prod: 1 })] }),
  thermodynamics: t('Thermodynamics', 4, 195, [1, 3], ['economics', 'steamPower'], { wonders: ['eiffelTower'], effects: [yieldPct('prod', 5)] }),
  scientificMethod: t('Scientific Method', 4, 215, [2, 0], ['biology'], { wonders: ['sagradaFamilia'], effects: [yieldPct('science', 10)] }),
  flight: t('Flight', 4, 215, [2, 2], ['railroad', 'rifling'], { units: ['airship'] }),
  explosives: t('Explosives', 4, 215, [2, 5], ['ballistics', 'fertilizer', 'thermodynamics'], { units: ['artillery', 'machineGun'], effects: [onImprovement('quarry', { prod: 1 }), pct('vsCities', 15)] }),
  // ---- Modern ----
  atomicTheory: t('Atomic Theory', 5, 300, [0, 1], ['scientificMethod'], { units: ['atomicBomb'], buildings: ['researchLab'] }),
  electricity: t('Electricity', 5, 300, [0, 3], ['thermodynamics'], { wonders: ['empireState'], effects: [yieldPct('science', 5), yieldPct('prod', 5)] }),
  refrigeration: t('Refrigeration', 5, 300, [0, 4], ['thermodynamics'], { effects: [onImprovement('pasture', { food: 1 }), onImprovement('boats', { food: 1 }), onImprovement('wetland', { food: 1 })] }),
  combustion: t('Combustion', 5, 300, [0, 5], ['explosives'], { units: ['landship', 'destroyer'], buildings: ['powerPlant'], effects: [onImprovement('well', { prod: 1 })] }), // (reveals Oil)
  medicine: t('Medicine', 5, 365, [1, 0], ['scientificMethod'], { buildings: ['hospital'], effects: [count('heal', 10), pct('growth', -10)] }),
  telecommunications: t('Telecommunications', 5, 365, [2, 1], ['atomicTheory'], { buildings: ['broadcastTower'], wonders: ['sydneyOperaHouse'] }), // (the United Nations: game.ts)
  aerodynamics: t('Aerodynamics', 5, 335, [1, 2], ['flight', 'combustion'], { units: ['fighter', 'bomber'] }),
  jetPropulsion: t('Jet Propulsion', 5, 365, [2, 2], ['aerodynamics'], { units: ['jetFighter', 'helicopter', 'heavyBomber'] }),
  electronics: t('Electronics', 5, 365, [1, 3], ['electricity'], { units: ['submarine', 'antiAircraft'], wonders: ['tokyoTower'] }),
  massProduction: t('Mass Production', 5, 365, [1, 4], ['refrigeration', 'electricity', 'combustion'], { units: ['infantry', 'battleship', 'carrier'], wonders: ['maracana'], effects: [prodPct('all', 10)] }),
  motorizedWarfare: t('Motorized Warfare', 5, 365, [1, 5], ['combustion'], { units: ['tank', 'antiTank', 'marine'], effects: [{ k: 'fortified' }] }),
  // ---- Information ----
  massMedia: t('Mass Media', 6, 455, [0, 1], ['telecommunications'], { wonders: ['cern'], effects: [yieldPct('culture', 10), yieldPct('cohesion', 10)] }),
  rocketry: t('Rocketry', 6, 455, [0, 2], ['jetPropulsion'], { units: ['nuclearMissile', 'rocketArtillery', 'nuclearSubmarine'], wonders: ['launchComplex39'] }),
  robotics: t('Robotics', 6, 455, [0, 3], ['electronics', 'massProduction'], { units: ['drone', 'mobileSAM'], effects: [prodPct('all', 10)] }),
  composites: t('Composites', 6, 455, [0, 4], ['massProduction'], { units: ['modernArmor', 'stealthFighter', 'attackHelicopter'], effects: [prodPct('military', 10)] }),
  replaceableParts: t('Replaceable Parts', 6, 455, [0, 5], ['massProduction', 'motorizedWarfare'], { units: ['mechanizedInfantry', 'paratrooper', 'specialForces'] }),
  publicHealth: t('Public Health', 6, 455, [0, 0], ['medicine'], { effects: [pct('growth', -10), yieldPct('cohesion', 5)] }),
  globalization: t('Globalization', 6, 485, [1, 1], ['massMedia'], { wonders: ['burjKhalifa'], effects: [yieldPct('gold', 10), onImprovement('well', { gold: 1 })] }),
  satellites: t('Satellites', 6, 485, [1, 2], ['robotics', 'rocketry', 'massMedia'], { units: ['guidedMissile', 'missileCruiser', 'stealthBomber'], wonders: ['fastTelescope'], effects: [yieldPct('gold', 5)] }),
  advancedAlgorithms: t('Advanced Algorithms', 6, 485, [1, 3], ['robotics'], { effects: [yieldPct('science', 15)] }),
  geneticEngineering: t('Genetic Engineering', 6, 485, [1, 4], ['replaceableParts', 'composites'], { effects: [onImprovement('farm', { food: 1 })] }),
  artificialGeneralIntelligence: t('Artificial General Intelligence', 6, 535, [3, 2], ['globalization', 'advancedAlgorithms', 'satellites', 'geneticEngineering'], { governments: ['technocracy'], effects: [yieldPct('food', 5), yieldPct('prod', 5), yieldPct('gold', 5), yieldPct('science', 5), yieldPct('culture', 5), yieldPct('faith', 5), yieldPct('cohesion', 5)] }),
  artificialSuperintelligence: t('Artificial Superintelligence', 6, 560, [4, 0], ['artificialGeneralIntelligence', 'publicHealth']), // (the last tech: FINAL_TECH)
};
export const techDef = (k: TechKey): TechDef => TECHS[k];

// The techs to research, in an order that works, to reach `goal` (it last),
// skipping those already known.
export function techPath(goal: TechKey, known: ReadonlySet<TechKey>): TechKey[] {
  const out: TechKey[] = [];
  const visit = (k: TechKey) => {
    if (known.has(k) || out.includes(k)) return;
    for (const n of techDef(k).needs) visit(n);
    out.push(k);
  };
  visit(goal);
  return out;
}

// ---- what improves the land ----
// The techs that improve an improvement (an `improvement` effect), in the
// tree's order (by era): each adds to its yield and takes its look a stage
// on (its farms tidier, its mines deeper: rural/stages.ts), so a civ sees
// its land worked better as it learns.
const stageTechs = new Map<ImprovementKey, TechKey[]>();
for (const k of TECH_KEYS) for (const e of TECHS[k].effects ?? []) {
  if (e.k !== 'improvement') continue;
  const l = stageTechs.get(e.imp) ?? [];
  if (!l.includes(k)) l.push(k);
  stageTechs.set(e.imp, l);
}
for (const l of stageTechs.values()) l.sort((a, b) => TECHS[a].era - TECHS[b].era);
export const STAGE_TECHS = (imp: ImprovementKey): readonly TechKey[] => stageTechs.get(imp) ?? [];
// How many of them a civ knows: its improvement's stage (0: none yet).
export const improvementStage = (techs: ReadonlySet<TechKey>, imp: ImprovementKey): number => STAGE_TECHS(imp).filter((k) => techs.has(k)).length;
