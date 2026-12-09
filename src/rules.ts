// Units, civilizations and map sizes. Terrain rules live in terrain.ts,
// city rules and buildings in cities.ts.

import { BUILDINGS, WONDERS, type BuildingDef, type BuildingKey, type WonderDef, type WonderKey } from './cities.ts';
import type { ArchCiv } from './architecture.ts';
import type { StrategicKey } from './resources.ts';
export { BUILDINGS, WONDERS, type BuildingKey, type WonderKey };

export interface UnitDef {
  name: string;
  icon: string;
  // Its strengths, on one scale for the whole game (about 0 to 100; only
  // the difference between two of them counts: game.ts blow). `melee`: its
  // Strength, what it closes in with and what it defends with against
  // anything, fire too (an aircraft's: how it fights and lasts in the air).
  // `rangedAtk`: what it shoots with, from the tile next to its target,
  // without moving in, its target never firing back (none if it can't; an
  // aircraft's: its strike on the ground). A unit that can shoot may still
  // close in instead (game.ts attack: an assault), and take a city so.
  // `antiAir`: what its guns for the sky fire with on an aircraft (aaRange).
  // How far it shoots (`reach`, tiles; 1 if not given), at what it has a
  // line to (game.ts fireReach, as in Civ V and VI: hills and woods in
  // between block it unless it stands on hills, mountains always).
  melee: number;
  rangedAtk?: number;
  antiAir?: number;
  reach?: number;
  mv: number;
  cost: number;
  civilian?: boolean;
  improves?: boolean; // a worker: builds its civ's improvements (game.ts improve)
  preaches?: boolean; // a missionary: converts a city to its civ's religion (game.ts preach); raised with faith, never built
  sight?: number;
  desc?: string;
  needs?: StrategicKey; // a strategic resource the civ must own (resources.ts)
  siege?: boolean;  // its fire reaches a city's garrison (no other land unit's does: game.ts breaches), stronger there (SIEGE_VS_CITY); weaker against units (SIEGE_VS_UNITS)
  mounted?: boolean; // on horseback or wheels (anti-cavalry holds them off; some bonuses are theirs)
  armored?: boolean; // armour (mounted, but spears and pikes can't hold it: only anti-tank guns)
  // Counters (game.ts matchup): strength added against
  vsMounted?: number; // horse and chariot (not armour), attacking or defending
  vsArmor?: number;   // armour, attacking or defending
  vsRanged?: number;  // archers, guns and siege engines, attacking them (a charge rides them down)
  vsShips?: number;   // ships, attacking or defending
  vsAir?: number;     // aircraft, intercepting them
  carries?: number;   // aircraft it carries (a carrier: they base on it and go with it)
  aaRange?: number;   // anti-aircraft: enemy aircraft flying within this many tiles of it are fired on
  stealth?: boolean;  // an aircraft fighters can't intercept
  missile?: boolean;  // spent in its one strike (fighters can't catch it; anti-aircraft fire can)
  paradrop?: number;  // from its own city, dropped on any free land within this many tiles (its turn spent)
  amphibious?: boolean; // attacks from the water (embarked), straight onto the shore
  nuke?: number;      // a nuclear weapon: its blast reaches this many tiles round the target (game.ts detonate); spent
  domain?: Domain;    // where it goes (default land)
  range?: number;     // an aircraft's reach: tiles it strikes out to from its base (and rebases twice as far)
}
// Land units walk (and, once their civ has Sailing, embark on the
// water: game.ts), ships sail the water and their civ's coastal cities,
// aircraft fly from cities.
export type Domain = 'land' | 'sea' | 'air';
export const domainOf = (d: UnitDef): Domain => d.domain ?? 'land';

// The units, in lines that upgrade era to era (UPGRADES), each with its
// counter: melee infantry; anti-cavalry (spears and pikes, then anti-tank
// guns) against horse; mounted (horse, then armour) fast and riding down
// archers and engines; ranged (bows, then crossbows and machine guns);
// siege engines against walls (catapult, trebuchet, cannon, artillery).
// At sea: ships that ram and board (galley, trireme, caravel, then ironclad
// and destroyer) and ships that bombard (galleass, frigate, battleship).
// In the air: fighters (which also intercept bombers), bombers, the
// helicopter; anti-aircraft guns guard the sky round them; a carrier takes
// aircraft to sea.
export const UNITS = {
  settler:  { name: 'Settler',  icon: 'S', melee: 1, mv: 1, cost: 30, civilian: true, desc: 'Founds a city. Costs 1 population.' },
  worker:   { name: 'Worker',   icon: 'B', melee: 1, mv: 2, cost: 20, civilian: true, improves: true, desc: 'Improves the tile it stands on: farms, mines, pastures, camps and the rest, a few turns each. Embarked, it builds fishing boats on the water it floats on.' },
  missionary: { name: 'Missionary', icon: 'M', melee: 1, mv: 2, cost: 30, civilian: true, preaches: true, desc: 'Preaches its civ\'s religion in a city it stands in or beside, anyone\'s, and is spent. Raised with faith by the founder of a religion.' },
  scout:    { name: 'Scout',    icon: 'R', melee: 10, mv: 2, cost: 30, sight: 3, desc: 'Fast explorer. Cannot attack.' },
  // ---- Ancient ----
  warrior:  { name: 'Warrior',  icon: 'W', melee: 20, mv: 1, cost: 30 },
  spearman: { name: 'Spearman', icon: 'P', melee: 25, mv: 1, cost: 50, vsMounted: 10, desc: 'Good defender; +10 against mounted units.' },
  slinger:  { name: 'Slinger',  icon: 'A', melee: 5, rangedAtk: 15, mv: 1, cost: 35, desc: 'Ranged: slings stones at units in the field, unanswered; they do not reach a city\'s garrison. Weak at close quarters.' },
  archer:   { name: 'Archer',   icon: 'A', melee: 15, rangedAtk: 25, reach: 2, mv: 1, cost: 60, desc: 'Ranged: shoots units in the field, unanswered; its fire does not reach a city\'s garrison. Weak at close quarters.' },
  horseman: { name: 'Horseman', icon: 'H', melee: 28, mv: 2, cost: 65, needs: 'horses', mounted: true, vsRanged: 10, desc: 'Fast; +10 attacking ranged and siege units. Needs Horses.' },
  chariotArcher: { name: 'Chariot Archer', icon: 'A', melee: 18, rangedAtk: 25, mv: 2, cost: 70, mounted: true, needs: 'horses', desc: 'Fast ranged: shoots without moving in. Needs Horses.' },
  // ---- Classical ----
  horseArcher: { name: 'Horse Archer', icon: 'A', melee: 25, rangedAtk: 33, mv: 2, cost: 110, mounted: true, needs: 'horses', desc: 'Fast ranged: shoots from the saddle without moving in. Needs Horses.' },
  swordsman: { name: 'Swordsman', icon: 'W', melee: 35, mv: 1, cost: 85, needs: 'iron', desc: 'Strong infantry. Needs Iron.' },
  compositeBowman: { name: 'Composite Bowman', icon: 'A', melee: 20, rangedAtk: 32, reach: 2, mv: 1, cost: 90, desc: 'Ranged: shoots units in the field, unanswered; its fire does not reach a city\'s garrison. Weak at close quarters.' },
  catapult: { name: 'Catapult', icon: 'G', melee: 20, rangedAtk: 35, reach: 2, mv: 1, cost: 90, siege: true, desc: 'Siege: the only fire from land that reaches a city\'s garrison, +17 against it, -17 against units in the field.' },
  // ---- Medieval ----
  longswordsman: { name: 'Longswordsman', icon: 'W', melee: 45, mv: 1, cost: 140, needs: 'iron', desc: 'Heavy infantry. Needs Iron.' },
  pikeman: { name: 'Pikeman', icon: 'P', melee: 40, mv: 1, cost: 100, vsMounted: 17, desc: 'Holds the line; +17 against mounted units.' },
  crossbowman: { name: 'Crossbowman', icon: 'A', melee: 30, rangedAtk: 40, reach: 2, mv: 1, cost: 110, desc: 'Ranged: shoots units in the field, unanswered; its fire does not reach a city\'s garrison. Weak at close quarters.' },
  knight: { name: 'Knight', icon: 'K', melee: 48, mv: 2, cost: 150, needs: 'horses', mounted: true, vsRanged: 10, desc: 'Heavy cavalry; +10 attacking ranged and siege units. Needs Horses.' },
  trebuchet: { name: 'Trebuchet', icon: 'G', melee: 30, rangedAtk: 45, reach: 2, mv: 1, cost: 140, siege: true, desc: 'Siege: the only fire from land that reaches a city\'s garrison, +17 against it, -17 against units in the field.' },
  // ---- Renaissance ----
  explorer: { name: 'Explorer', icon: 'R', melee: 30, mv: 3, cost: 70, sight: 3, desc: 'A fast explorer that sees far. Cannot attack.' },
  fieldCannon: { name: 'Field Cannon', icon: 'A', melee: 40, rangedAtk: 50, reach: 2, mv: 1, cost: 180, desc: 'Ranged: a light gun against units.' },
  musketman: { name: 'Musketman', icon: 'M', melee: 55, rangedAtk: 45, mv: 1, cost: 170, desc: 'Gunpowder infantry.' },
  lancer: { name: 'Lancer', icon: 'K', melee: 55, mv: 2, cost: 200, needs: 'horses', mounted: true, vsMounted: 5, vsRanged: 10, desc: 'Shock cavalry; +5 against mounted units, +10 attacking ranged and siege units. Needs Horses.' },
  cannon: { name: 'Cannon', icon: 'G', melee: 40, rangedAtk: 55, reach: 2, mv: 1, cost: 210, siege: true, needs: 'niter', desc: 'Siege: the only fire from land that reaches a city\'s garrison, +17 against it, -17 against units in the field. Needs Niter.' },
  // ---- Industrial ----
  greatWarInfantry: { name: 'Great War Infantry', icon: 'I', melee: 70, rangedAtk: 60, mv: 1, cost: 310, desc: 'Trench infantry.' },
  rifleman: { name: 'Rifleman', icon: 'R', melee: 65, rangedAtk: 55, mv: 1, cost: 250, desc: 'Line infantry.' },
  gatlingGun: { name: 'Gatling Gun', icon: 'A', melee: 50, rangedAtk: 60, reach: 2, mv: 1, cost: 230, desc: 'Ranged and a stout defender.' },
  cavalry: { name: 'Cavalry', icon: 'K', melee: 62, mv: 3, cost: 280, needs: 'horses', mounted: true, vsRanged: 10, desc: 'Fast; +10 attacking ranged and siege units. Needs Horses.' },
  artillery: { name: 'Artillery', icon: 'G', melee: 50, rangedAtk: 70, reach: 2, mv: 1, cost: 330, siege: true, needs: 'niter', desc: 'Siege: the only fire from land that reaches a city\'s garrison, +17 against it, -17 against units in the field. Needs Niter.' },
  machineGun: { name: 'Machine Gun', icon: 'A', melee: 60, rangedAtk: 70, reach: 2, mv: 1, cost: 310, antiAir: 62, aaRange: 1, desc: 'Ranged and a stout defender. Fires on enemy aircraft striking it or the tiles next to it.' },
  // ---- Modern ----
  marine: { name: 'Marine', icon: 'I', melee: 73, rangedAtk: 63, mv: 2, cost: 410, amphibious: true, desc: 'Amphibious: attacks straight from the water onto the shore.' },
  infantry: { name: 'Infantry', icon: 'I', melee: 75, rangedAtk: 65, reach: 2, mv: 2, cost: 370, desc: 'Modern infantry.' },
  antiTank: { name: 'Anti-Tank Gun', icon: 'P', melee: 62, rangedAtk: 65, reach: 2, mv: 2, cost: 310, vsMounted: 17, vsArmor: 17, desc: 'Ranged; +17 against armour and mounted units.' },
  landship: { name: 'Landship', icon: 'T', melee: 75, mv: 2, cost: 390, needs: 'oil', mounted: true, armored: true, vsRanged: 10, desc: 'Early armour; +10 attacking ranged and siege units. Needs Oil.' },
  tank: { name: 'Tank', icon: 'T', melee: 85, mv: 3, cost: 450, needs: 'oil', mounted: true, armored: true, vsRanged: 10, desc: 'Armour; +10 attacking ranged and siege units. Needs Oil.' },
  // ---- at sea ----
  galley: { name: 'Galley', icon: 'N', melee: 25, mv: 3, cost: 70, domain: 'sea', desc: 'An oared warship: rams and boards ships at sea. Sails the water and its own coastal cities.' },
  trireme: { name: 'Trireme', icon: 'N', melee: 32, mv: 3, cost: 100, domain: 'sea', desc: 'A ramming warship.' },
  galleass: { name: 'Galleass', icon: 'N', melee: 30, rangedAtk: 40, reach: 2, mv: 3, cost: 130, domain: 'sea', desc: 'Ranged: its guns bombard ships and the coast.' },
  cog: { name: 'Cog', icon: 'N', melee: 40, mv: 3, cost: 130, domain: 'sea', desc: 'A sturdy sailing warship with fighting castles.' },
  caravel: { name: 'Caravel', icon: 'N', melee: 50, mv: 4, cost: 170, domain: 'sea', sight: 3, desc: 'A fast ship for the open ocean; sees far.' },
  frigate: { name: 'Frigate', icon: 'N', melee: 45, rangedAtk: 55, reach: 2, mv: 4, cost: 210, domain: 'sea', needs: 'iron', desc: 'Ranged: broadsides against ships and the coast. Needs Iron.' },
  ironclad: { name: 'Ironclad', icon: 'N', melee: 65, mv: 4, cost: 290, domain: 'sea', needs: 'coal', desc: 'A steam warship in armour. Needs Coal.' },
  destroyer: { name: 'Destroyer', icon: 'N', melee: 80, mv: 5, cost: 390, domain: 'sea', antiAir: 68, aaRange: 1, needs: 'oil', desc: 'A fast steel warship. Its guns fire on enemy aircraft striking it or the tiles next to it. Needs Oil.' },
  privateer: { name: 'Privateer', icon: 'N', melee: 50, mv: 5, cost: 190, domain: 'sea', desc: 'A fast raider: boards and takes ships.' },
  shipOfTheLine: { name: 'Ship of the Line', icon: 'N', melee: 55, rangedAtk: 62, reach: 2, mv: 4, cost: 250, domain: 'sea', needs: 'iron', desc: 'Ranged: three decks of guns against ships and the coast. Needs Iron.' },
  cruiser: { name: 'Cruiser', icon: 'N', melee: 60, rangedAtk: 70, reach: 3, mv: 5, cost: 330, domain: 'sea', needs: 'coal', desc: 'Ranged: steam and steel, its guns against ships and the coast. Needs Coal.' },
  submarine: { name: 'Submarine', icon: 'N', melee: 65, mv: 4, cost: 350, domain: 'sea', vsShips: 10, desc: 'Attacks only ships, +10 against them.' },
  carrier: { name: 'Carrier', icon: 'N', melee: 65, mv: 4, cost: 410, domain: 'sea', carries: 3, needs: 'oil', desc: 'Carries up to 3 aircraft: they base on it and go where it goes. Cannot attack. Needs Oil.' },
  battleship: { name: 'Battleship', icon: 'N', melee: 70, rangedAtk: 80, reach: 3, mv: 4, cost: 490, domain: 'sea', needs: 'oil', desc: 'Ranged: great guns against ships and the coast. Needs Oil.' },
  // ---- in the air ----
  airship: { name: 'Airship', icon: 'B', melee: 30, rangedAtk: 60, mv: 1, cost: 290, domain: 'air', siege: true, range: 5, desc: 'An early bomber: strikes from its city out to 5 tiles; its bombs reach a city\'s garrison, +17 against it.' },
  fighter: { name: 'Fighter', icon: 'F', melee: 80, rangedAtk: 72, mv: 1, cost: 370, domain: 'air', range: 5, needs: 'oil', desc: 'Strikes from its city out to 5 tiles; meets one enemy aircraft a turn that strikes within its range. Needs Oil.' },
  bomber: { name: 'Bomber', icon: 'B', melee: 65, rangedAtk: 85, mv: 1, cost: 450, domain: 'air', siege: true, range: 7, needs: 'oil', desc: 'Strikes from its city out to 7 tiles; its bombs reach a city\'s garrison, +17 against it. Needs Oil.' },
  heavyBomber: { name: 'Heavy Bomber', icon: 'B', melee: 70, rangedAtk: 95, mv: 1, cost: 570, domain: 'air', siege: true, range: 9, needs: 'oil', desc: 'Strikes from its city out to 9 tiles; its bombs reach a city\'s garrison, +17 against it. Needs Oil.' },
  jetFighter: { name: 'Jet Fighter', icon: 'F', melee: 100, rangedAtk: 90, mv: 1, cost: 530, domain: 'air', range: 7, needs: 'oil', desc: 'Strikes out to 7 tiles; meets one enemy aircraft a turn that strikes within its range. Needs Oil.' },
  helicopter: { name: 'Helicopter', icon: 'F', melee: 70, rangedAtk: 80, mv: 1, cost: 450, domain: 'air', range: 3, vsArmor: 10, needs: 'oil', desc: 'Strikes out to 3 tiles; +10 against armour. Flies too low for fighters; guns reach it. Needs Oil.' },
  antiAircraft: { name: 'Anti-Aircraft Gun', icon: 'P', melee: 50, rangedAtk: 45, reach: 2, mv: 2, cost: 310, antiAir: 68, aaRange: 2, desc: 'Guards the sky: fires on every enemy aircraft striking a tile within 2 of it.' },
  // ---- Information ----
  mechanizedInfantry: { name: 'Mechanized Infantry', icon: 'I', melee: 85, rangedAtk: 75, reach: 2, mv: 3, cost: 530, desc: 'Infantry in armoured carriers.' },
  specialForces: { name: 'Special Forces', icon: 'I', melee: 75, rangedAtk: 70, reach: 2, mv: 3, cost: 490, sight: 3, desc: 'Fast elite infantry that sees far.' },
  paratrooper: { name: 'Paratrooper', icon: 'I', melee: 78, rangedAtk: 68, reach: 2, mv: 2, cost: 530, paradrop: 6, desc: 'From its own city, drops on any free land within 6 tiles.' },
  modernArmor: { name: 'Modern Armour', icon: 'T', melee: 95, mv: 4, cost: 650, needs: 'oil', mounted: true, armored: true, vsRanged: 10, desc: 'Armour; +10 attacking ranged and siege units. Needs Oil.' },
  rocketArtillery: { name: 'Rocket Artillery', icon: 'G', melee: 60, rangedAtk: 90, reach: 3, mv: 2, cost: 570, siege: true, desc: 'Siege: the only fire from land that reaches a city\'s garrison, +17 against it, -17 against units in the field.' },
  mobileSAM: { name: 'Mobile SAM', icon: 'P', melee: 65, rangedAtk: 60, reach: 3, mv: 3, cost: 490, antiAir: 85, aaRange: 3, desc: 'Guards the sky: fires on every enemy aircraft striking a tile within 3 of it.' },
  missileCruiser: { name: 'Missile Cruiser', icon: 'N', melee: 80, rangedAtk: 95, reach: 3, mv: 5, cost: 650, domain: 'sea', antiAir: 85, aaRange: 1, needs: 'oil', desc: 'Ranged: missiles against ships and the coast. Fires on enemy aircraft striking it or the tiles next to it. Needs Oil.' },
  nuclearSubmarine: { name: 'Nuclear Submarine', icon: 'N', melee: 80, mv: 5, cost: 610, domain: 'sea', vsShips: 10, desc: 'Attacks only ships, +10 against them.' },
  stealthFighter: { name: 'Stealth Fighter', icon: 'F', melee: 110, rangedAtk: 100, mv: 1, cost: 670, domain: 'air', range: 8, stealth: true, needs: 'oil', desc: 'Strikes out to 8 tiles; meets one enemy aircraft a turn that strikes within its range; fighters can\'t intercept it, and guns hit it half as hard. Needs Oil.' },
  stealthBomber: { name: 'Stealth Bomber', icon: 'B', melee: 80, rangedAtk: 105, mv: 1, cost: 690, domain: 'air', siege: true, range: 10, stealth: true, needs: 'oil', desc: 'Strikes out to 10 tiles; its bombs reach a city\'s garrison, +17 against it; fighters can\'t intercept it, and guns hit it half as hard. Needs Oil.' },
  attackHelicopter: { name: 'Attack Helicopter', icon: 'F', melee: 80, rangedAtk: 92, mv: 1, cost: 610, domain: 'air', range: 4, vsArmor: 10, needs: 'oil', desc: 'Strikes out to 4 tiles; +10 against armour. Flies too low for fighters; guns reach it. Needs Oil.' },
  drone: { name: 'Drone', icon: 'F', melee: 50, rangedAtk: 78, mv: 1, cost: 310, domain: 'air', range: 6, desc: 'A cheap unmanned aircraft: strikes out to 6 tiles.' },
  guidedMissile: { name: 'Guided Missile', icon: 'B', melee: 60, rangedAtk: 100, mv: 1, cost: 250, domain: 'air', range: 8, missile: true, desc: 'Strikes once out to 8 tiles, and is spent. Fighters can\'t catch it; anti-aircraft fire can.' },
  atomicBomb: { name: 'Atomic Bomb', icon: 'B', melee: 60, rangedAtk: 100, mv: 1, cost: 910, domain: 'air', range: 8, nuke: 1, desc: 'Flown out to 8 tiles and dropped: wrecks every unit on and round the target, halves a city, burns its land for years. Fighters and anti-aircraft fire can stop it. Spent.' },
  nuclearMissile: { name: 'Nuclear Missile', icon: 'B', melee: 70, rangedAtk: 110, mv: 1, cost: 1210, domain: 'air', range: 12, nuke: 2, missile: true, desc: 'Strikes out to 12 tiles: a blast two tiles round the target, wrecking units, halving cities and burning the land. Only anti-aircraft fire can stop it. Spent.' },
} satisfies Record<string, UnitDef>;
export type UnitKey = keyof typeof UNITS;
// What each unit can be upgraded to (game.ts upgrade), once unlocked.
export const UPGRADES: Partial<Record<UnitKey, UnitKey>> = {
  warrior: 'swordsman', swordsman: 'longswordsman', longswordsman: 'musketman', musketman: 'rifleman', rifleman: 'greatWarInfantry', greatWarInfantry: 'infantry', infantry: 'mechanizedInfantry',
  scout: 'explorer', explorer: 'specialForces', slinger: 'archer', antiAircraft: 'mobileSAM', marine: 'paratrooper',
  spearman: 'pikeman', pikeman: 'musketman',
  archer: 'compositeBowman', compositeBowman: 'crossbowman', crossbowman: 'fieldCannon', fieldCannon: 'gatlingGun', gatlingGun: 'machineGun',
  horseman: 'knight', chariotArcher: 'horseArcher', horseArcher: 'cavalry', knight: 'lancer', lancer: 'cavalry', cavalry: 'landship', landship: 'tank', tank: 'modernArmor',
  catapult: 'trebuchet', trebuchet: 'cannon', cannon: 'artillery', artillery: 'rocketArtillery',
  galley: 'trireme', trireme: 'cog', cog: 'caravel', caravel: 'privateer', privateer: 'ironclad', ironclad: 'destroyer',
  galleass: 'frigate', frigate: 'shipOfTheLine', shipOfTheLine: 'cruiser', cruiser: 'battleship', battleship: 'missileCruiser', submarine: 'nuclearSubmarine',
  atomicBomb: 'nuclearMissile', airship: 'bomber', bomber: 'heavyBomber', heavyBomber: 'stealthBomber', fighter: 'jetFighter', jetFighter: 'stealthFighter', helicopter: 'attackHelicopter',
};
export const unitDef = (k: UnitKey): UnitDef => UNITS[k];

export type BuildKey = UnitKey | BuildingKey | WonderKey;
export const isUnitKey = (k: BuildKey): k is UnitKey => k in UNITS;
export const isWonder = (k: BuildKey): k is WonderKey => k in WONDERS;
export const buildDef = (k: BuildKey): UnitDef | BuildingDef | WonderDef => (isUnitKey(k) ? UNITS[k] : isWonder(k) ? WONDERS[k] : BUILDINGS[k]);

export interface CivDef {
  name: ArchCiv;
  color: string;
  cities: string[];
}

// What is a civ's is called so ("an Egyptian farm"): every civ's adjective.
export const CIV_ADJECTIVE: Record<ArchCiv, string> = {
  Romans: 'Roman', Egyptians: 'Egyptian', Babylonians: 'Babylonian', Chinese: 'Chinese', Aztecs: 'Aztec', Persians: 'Persian',
  Greeks: 'Greek', Mongols: 'Mongol', Indians: 'Indian', English: 'English', Japanese: 'Japanese', French: 'French',
  Germans: 'German', Russians: 'Russian', Spanish: 'Spanish', Vikings: 'Viking', Hebrews: 'Hebrew', Ethiopians: 'Ethiopian',
};
// (By a civ's name as a game holds it; a name that is none of theirs stands as it is.)
export const civAdjective = (name: string): string => (CIV_ADJECTIVE as Record<string, string>)[name] ?? name;

// The civs (architecture.ts ARCH_CIVS, each with its own buildings), in the
// order a game takes them: the first is the human's, the rest rivals, as
// many as the map has starts.
export const CIVS: readonly CivDef[] = [
  { name: 'Romans', color: '#e03131', cities: ['Rome', 'Antium', 'Cumae', 'Neapolis', 'Ravenna', 'Arretium', 'Mediolanum', 'Arpinum', 'Circei', 'Setia'] },
  { name: 'Egyptians', color: '#f5c518', cities: ['Thebes', 'Memphis', 'Heliopolis', 'Elephantine', 'Alexandria', 'Pi-Ramesses', 'Giza', 'Byblos', 'Akhetaten', 'Abydos'] },
  { name: 'Babylonians', color: '#a259ff', cities: ['Babylon', 'Ur', 'Nineveh', 'Uruk', 'Nippur', 'Lagash', 'Eridu', 'Kish', 'Larsa', 'Sippar'] },
  { name: 'Chinese', color: '#ff5fb7', cities: ['Beijing', 'Xian', 'Luoyang', 'Nanjing', 'Kaifeng', 'Chengdu', 'Hangzhou', 'Anyang', 'Wuhan', 'Guangzhou'] },
  { name: 'Aztecs', color: '#ff8a1f', cities: ['Tenochtitlan', 'Texcoco', 'Tlacopan', 'Tlatelolco', 'Xochimilco', 'Chalco', 'Coyoacan', 'Tula', 'Cholula', 'Azcapotzalco'] },
  { name: 'Persians', color: '#22d3ee', cities: ['Persepolis', 'Pasargadae', 'Susa', 'Ecbatana', 'Tarsus', 'Gordium', 'Bactra', 'Sardis', 'Rhagae', 'Nisa'] },
  { name: 'Greeks', color: '#f1f3f5', cities: ['Athens', 'Sparta', 'Corinth', 'Argos', 'Knossos', 'Mycenae', 'Pharsalos', 'Ephesus', 'Delphi', 'Rhodes'] },
  { name: 'Mongols', color: '#8d5a3b', cities: ['Karakorum', 'Beshbalik', 'Turfan', 'Hsia', 'Old Sarai', 'Almarikh', 'Kashgar', 'Khotan', 'Kara Khoto', 'Uliastai'] },
  { name: 'Indians', color: '#00e676', cities: ['Delhi', 'Pataliputra', 'Varanasi', 'Agra', 'Calcutta', 'Lahore', 'Bombay', 'Vijayanagara', 'Madras', 'Ujjain'] },
  { name: 'English', color: '#c2255c', cities: ['London', 'York', 'Nottingham', 'Hastings', 'Canterbury', 'Coventry', 'Warwick', 'Dover', 'Bristol', 'Oxford'] },
  { name: 'Japanese', color: '#ffffff', cities: ['Kyoto', 'Osaka', 'Tokyo', 'Nara', 'Kamakura', 'Edo', 'Nagasaki', 'Sendai', 'Kanazawa', 'Hiroshima'] },
  { name: 'French', color: '#4263eb', cities: ['Paris', 'Orleans', 'Lyon', 'Tours', 'Chartres', 'Reims', 'Rouen', 'Bordeaux', 'Marseille', 'Avignon'] },
  { name: 'Germans', color: '#5c7cfa', cities: ['Berlin', 'Leipzig', 'Hamburg', 'Bremen', 'Frankfurt', 'Bonn', 'Nuremberg', 'Cologne', 'Munich', 'Dresden'] },
  { name: 'Russians', color: '#adb5bd', cities: ['Moscow', 'Novgorod', 'Kiev', 'Vladimir', 'Smolensk', 'Pskov', 'Tver', 'Kazan', 'Yaroslavl', 'Suzdal'] },
  { name: 'Spanish', color: '#ffd43b', cities: ['Madrid', 'Seville', 'Toledo', 'Cordoba', 'Barcelona', 'Valencia', 'Granada', 'Salamanca', 'Burgos', 'Zaragoza'] },
  { name: 'Vikings', color: '#1098ad', cities: ['Trondheim', 'Kaupang', 'Hedeby', 'Uppsala', 'Birka', 'Ribe', 'Roskilde', 'Bergen', 'Jorvik', 'Dublin'] },
  { name: 'Hebrews', color: '#74c0fc', cities: ['Jerusalem', 'Hebron', 'Shiloh', 'Bethel', 'Beersheba', 'Samaria', 'Jericho', 'Megiddo', 'Hazor', 'Gezer'] },
  { name: 'Ethiopians', color: '#2b8a3e', cities: ['Aksum', 'Adulis', 'Lalibela', 'Gondar', 'Yeha', 'Harar', 'Debre Berhan', 'Matara', 'Qohaito', 'Tigray'] },
];

// Tile counts chosen to match Civilization VI map sizes (a Goldberg globe of
// frequency n has 10n² + 2 tiles).
export interface MapSize {
  name: string;
  n: number;
  players: number; // including the human
  civEquivalent: string;
}

export const MAP_SIZES = {
  small:  { name: 'Small',  n: 18, players: 6,  civEquivalent: 'Civ VI Small (66×42 = 2,772 tiles)' },
  medium: { name: 'Medium', n: 21, players: 8,  civEquivalent: 'Civ VI Standard (84×54 = 4,536 tiles)' },
  large:  { name: 'Large',  n: 24, players: 10, civEquivalent: 'Civ VI Large (96×60 = 5,760 tiles)' },
} satisfies Record<string, MapSize>;
export type MapSizeKey = keyof typeof MAP_SIZES;

// The game's speed (as in Civilization): how long it is. A speed's pace
// multiplies the last turn and what everything costs to make (research,
// politics, traits, what cities build, their growth and their borders,
// what faith and upgrades cost), so a game takes that much longer, era by
// era. What happens on the map does not change: a unit moves and fights,
// heals, and a truce lasts as on any speed. So the slower the game, the
// more an army gets done within an era: wars have the room to be won.
export interface GameSpeed { readonly name: string; readonly pace: number; readonly what: string }
export const GAME_SPEEDS = {
  quick:    { name: 'Quick',    pace: 1,   what: 'a game in an evening' },
  standard: { name: 'Standard', pace: 1.5, what: 'half as long again: room for wars to be won' },
} satisfies Record<string, GameSpeed>;
export type GameSpeedKey = keyof typeof GAME_SPEEDS;
export const DEFAULT_SPEED: GameSpeedKey = 'quick';
export const tileCount = (n: number): number => 10 * n * n + 2;

// Map scripts: where the land comes from (mapgen.ts). Continents are grown
// from the seed; the Earth is the real one (earth.ts).
export const MAP_SCRIPTS = {
  continents: { name: 'Continents' },
  earth: { name: 'Earth', only: 'large' },
} satisfies Record<string, { name: string; only?: MapSizeKey }>; // (`only`: the one size of map it is made for)
export type MapScriptKey = keyof typeof MAP_SCRIPTS;
export const isMapScript = (s: string): s is MapScriptKey => s in MAP_SCRIPTS;

// Food for the next citizen (lighter than Civ V's: tiles are lean, terrain.ts).
export const growthCost = (pop: number): number => Math.floor(12 + 6 * (pop - 1) + Math.pow(pop - 1, 1.5));
