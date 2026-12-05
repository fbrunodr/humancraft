import type { BuildingKey, EraIndex, WonderKey } from './cities.ts';
import type { UnitKey } from './rules.ts';
import { capital, prodPct, yieldPct, pct, count, moves, onImprovement, perSpecialist, perLuxury, type Effect } from './effects.ts';

// Politics: how a society governs itself. A tree like the techs' (a deep
// web), paid for with cohesion (cities.ts): each item needs those before it
// and unlocks governments, policies (cards a government has slots for),
// some buildings, wonders and units; Civil Rights also makes half of the
// civ's units women (SUFFRAGE_CIVIC; unitModels.ts), and Theology lets a
// city build its religions' cathedrals (religion.ts). The tree and each
// item's place on its sheet (`at`) were drawn by hand (2026-12-05). Unlike identity (identity.ts),
// nothing here is for good: governments and policies can be changed at any
// time, for free.

// ---------- policies ----------

// A policy fills a slot of its kind; a wildcard slot takes any.
export type PolicySlot = 'military' | 'economic' | 'social' | 'wildcard';
export const POLICY_KINDS = ['military', 'economic', 'social'] as const;
export type PolicyKind = typeof POLICY_KINDS[number];

export interface PolicyDef {
  readonly name: string;
  readonly kind: PolicyKind;
  readonly effects: readonly Effect[];
}
const mil = (name: string, ...effects: Effect[]): PolicyDef => ({ name, kind: 'military', effects });
const eco = (name: string, ...effects: Effect[]): PolicyDef => ({ name, kind: 'economic', effects });
const soc = (name: string, ...effects: Effect[]): PolicyDef => ({ name, kind: 'social', effects });

export const POLICIES = {
  // ---- military ----
  discipline:        mil('Discipline', pct('combat', 10)),
  warriorCode:       mil('Warrior Code', prodPct('military', 25)),
  levy:              mil('Levy', count('freeUnits', 2)),
  palisades:         mil('Palisades', pct('cityStrength', 25)),
  maneuver:          mil('Maneuver', prodPct('mounted', 50)),
  phalanx:           mil('Phalanx', pct('homeDefense', 20)),
  legion:            mil('Legion', prodPct('melee', 40)),
  siegecraft:        mil('Siegecraft', pct('vsCities', 25)),
  archeryRanges:     mil('Archery Ranges', prodPct('ranged', 40)),
  veterancy:         mil('Veterancy', count('heal', 10)),
  feudalLevy:        mil('Feudal Levy', count('freeUnits', 3), prodPct('military', 10)),
  chivalry:          mil('Chivalry', prodPct('mounted', 30), pct('combat', 5)),
  castellans:        mil('Castellans', pct('cityStrength', 40), pct('homeDefense', 15)),
  professionalArmy:  mil('Professional Army', pct('combat', 10), prodPct('military', 15)),
  condottieri:       mil('Condottieri', pct('buyCost', -25)),
  holyWar:           mil('Holy War', pct('vsCities', 20), pct('combat', 5)),
  standingArmy:      mil('Standing Army', count('freeUnits', 4)),
  drillManuals:      mil('Drill Manuals', pct('combat', 15)),
  siegeTrains:       mil('Siege Trains', prodPct('siege', 50), pct('vsCities', 15)),
  traceItalienne:    mil('Trace Italienne', pct('cityStrength', 50)),
  grandeArmee:       mil('Grande Armée', prodPct('military', 40)),
  conscription:      mil('Conscription', count('freeUnits', 6), prodPct('military', 15)),
  generalStaff:      mil('General Staff', pct('combat', 15), count('heal', 10)),
  totalWar:          mil('Total War', pct('combat', 20), prodPct('military', 20), yieldPct('gold', -10)),
  railMobilization:  mil('Rail Mobilization', moves(1)),
  blitzkrieg:        mil('Blitzkrieg', moves(1, true), pct('combat', 10)),
  militaryResearch:  mil('Military Research', yieldPct('science', 5), prodPct('military', 25)),
  defenseInDepth:    mil('Defense in Depth', pct('homeDefense', 40), pct('cityStrength', 40)),
  warEconomy:        mil('War Economy', prodPct('military', 50), yieldPct('culture', -10)),
  signalsIntelligence: mil('Signals Intelligence', pct('combat', 15), pct('homeDefense', 25)),
  // ---- economic ----
  urbanPlanning:     eco('Urban Planning', yieldPct('prod', 10)),
  landSurveyors:     eco('Land Surveyors', pct('growth', -10)),
  colonization:      eco('Colonization', prodPct('settler', 50)),
  sacredKingship:    eco('Sacred Kingship', capital({ gold: 2, faith: 2 })),
  tribute:           eco('Tribute', capital({ gold: 3 })),
  caravansaries:     eco('Caravansaries', yieldPct('gold', 15)),
  corvee:            eco('Corvée', prodPct('wonder', 25)),
  stateGranaries:    eco('State Granaries', pct('growth', -15)),
  coinage:           eco('Coinage', yieldPct('gold', 10), pct('buyCost', -10)),
  monumentalWorks:   eco('Monumental Works', prodPct('building', 20)),
  naturalPhilosophy: eco('Natural Philosophy', yieldPct('science', 10)),
  serfdom:           eco('Serfdom', yieldPct('food', 10)),
  townCharters:      eco('Town Charters', yieldPct('gold', 10), yieldPct('prod', 5)),
  bureaucracy:       eco('Bureaucracy', pct('upkeep', -25)),
  guildSystem:       eco('Guild System', perSpecialist('engineer', { prod: 1 }), yieldPct('prod', 5)),
  manorialism:       eco('Manorialism', onImprovement('mine', { prod: 1 })),
  mercantilism:      eco('Mercantilism', yieldPct('gold', 20)),
  colonialOffices:   eco('Colonial Offices', pct('upkeep', -30)),
  jointStock:        eco('Joint-Stock Companies', pct('buildingUpkeep', -30), yieldPct('gold', 5)),
  rationalism:       eco('Rationalism', yieldPct('science', 15)),
  enclosure:         eco('Enclosure', onImprovement('farm', { food: 1 })),
  luxuryTrade:       eco('Luxury Trade', perLuxury({ gold: 2 })),
  freeMarket:        eco('Free Market', yieldPct('gold', 25)),
  laissezFaire:      eco('Laissez-faire', pct('buyCost', -20), yieldPct('gold', 10)),
  publicWorks:       eco('Public Works', prodPct('building', 30)),
  scientificManagement: eco('Scientific Management', yieldPct('prod', 15)),
  fiveYearPlan:      eco('Five-Year Plan', yieldPct('prod', 20), yieldPct('gold', -10)),
  economicPlanning:  eco('Economic Planning', pct('upkeep', -35), pct('buildingUpkeep', -20)),
  researchGrants:    eco('Research Grants', yieldPct('science', 20)),
  consumerism:       eco('Consumerism', yieldPct('gold', 20), yieldPct('culture', 5)),
  publicHousing:     eco('Public Housing', pct('growth', -20), prodPct('building', 15)),
  renewableEnergy:   eco('Renewable Energy', yieldPct('prod', 15), pct('buildingUpkeep', -20)),
  deregulation:      eco('Deregulation', yieldPct('gold', 30), yieldPct('cohesion', -5)),
  skilledImmigration: eco('Skilled Immigration', yieldPct('science', 15), pct('growth', -10)),
  endowments:        eco('Endowments', perSpecialist('scientist', { science: 2 }), perSpecialist('artist', { culture: 2 })),
  // ---- social ----
  oralTradition:     soc('Oral Tradition', yieldPct('culture', 15)),
  ancestorWorship:   soc('Ancestor Worship', yieldPct('faith', 20)),
  councilOfElders:   soc('Council of Elders', yieldPct('cohesion', 15)),
  inspiration:       soc('Inspiration', yieldPct('science', 10)),
  literaryTradition: soc('Literary Tradition', yieldPct('culture', 15), perSpecialist('artist', { culture: 1 })),
  scripture:         soc('Scripture', yieldPct('faith', 25), pct('missions', 25)),
  civicPride:        soc('Civic Pride', capital({ culture: 3, cohesion: 2 })),
  citizenship:       soc('Citizenship', yieldPct('cohesion', 15), pct('growth', -5)),
  aesthetics:        soc('Aesthetics', yieldPct('culture', 10), yieldPct('faith', 10)),
  frontierSettlement: soc('Frontier Settlement', prodPct('settler', 30)),
  monasticism:       soc('Monasticism', yieldPct('faith', 15), yieldPct('science', 5)),
  pilgrimage:        soc('Pilgrimage', pct('missions', 50), count('tithe', 1)),
  meritocracy:       soc('Meritocracy', yieldPct('cohesion', 20)),
  courtlyCulture:    soc('Courtly Culture', yieldPct('culture', 15)),
  almshouses:        soc('Almshouses', pct('growth', -15)),
  scholasticism:     soc('Scholasticism', perSpecialist('scientist', { science: 2 })),
  humanism:          soc('Humanism', yieldPct('culture', 15), yieldPct('science', 5)),
  freePress:         soc('Free Press', yieldPct('cohesion', 15), yieldPct('culture', 10)),
  academiesOfArt:    soc('Academies of Art', perSpecialist('artist', { culture: 2 })),
  enlightenment:     soc('Enlightenment', yieldPct('science', 10), yieldPct('cohesion', 10)),
  religiousTolerance: soc('Religious Tolerance', yieldPct('faith', 10), yieldPct('cohesion', 10)),
  nationalism:       soc('Nationalism', yieldPct('cohesion', 25), pct('homeDefense', 10)),
  publicEducation:   soc('Public Education', yieldPct('science', 15)),
  grandOpera:        soc('Grand Opera', yieldPct('culture', 25)),
  urbanHygiene:      soc('Urban Hygiene', pct('growth', -20)),
  propaganda:        soc('Propaganda', yieldPct('cohesion', 20), yieldPct('culture', 10)),
  equalRights:       soc('Equal Rights', yieldPct('science', 10), yieldPct('culture', 10), yieldPct('prod', 5)),
  socialWelfare:     soc('Social Welfare', pct('growth', -15), yieldPct('cohesion', 15)),
  massCulture:       soc('Mass Culture', yieldPct('culture', 30)),
  civilRights:       soc('Civil Rights', yieldPct('cohesion', 30)),
  patronsOfTheArts:  soc('Patrons of the Arts', perSpecialist('artist', { culture: 1 }), prodPct('wonder', 15)),
  ruleOfLaw:         soc('Rule of Law', yieldPct('cohesion', 15), pct('buildingUpkeep', -15)),
  culturalExchange:  soc('Cultural Exchange', yieldPct('culture', 20), yieldPct('science', 5)),
  conservation:      soc('Conservation', yieldPct('food', 10), yieldPct('cohesion', 15)),
  universalDeclaration: soc('Universal Declaration', yieldPct('cohesion', 35)),
  asylum:            soc('Asylum', pct('growth', -20), yieldPct('culture', 10)),
  socialCredit:      soc('Social Credit', yieldPct('cohesion', 30), yieldPct('culture', -10)),
  meltingPot:        soc('Melting Pot', yieldPct('culture', 25), yieldPct('faith', 10)),
  charitableFoundations: soc('Charitable Foundations', yieldPct('cohesion', 20), pct('upkeep', -20)),
} satisfies Record<string, PolicyDef>;
export type PolicyKey = keyof typeof POLICIES;
export const POLICY_KEYS = Object.keys(POLICIES) as PolicyKey[];
export const policyDef = (k: PolicyKey): PolicyDef => POLICIES[k];
export const fits = (k: PolicyKey, slot: PolicySlot): boolean => slot === 'wildcard' || policyDef(k).kind === slot;

// ---------- governments ----------

// Slots of each kind and the government's own bonus. The slots keep whichever
// policies still fit. Moving up to a government of a higher tier costs
// nothing; throwing one over for another of its own tier unsettles the
// people (REFORM.same: their cities make that much less cohesion, for those
// turns), and going back to one of a lower tier far more (REFORM.back).
export interface GovernmentDef {
  readonly name: string;
  readonly tier: 0 | 1 | 2 | 3;
  readonly slots: Readonly<Record<PolicySlot, number>>;
  readonly effects: readonly Effect[];
}
const gov = (name: string, tier: GovernmentDef['tier'], [military, economic, social, wildcard]: readonly [number, number, number, number], ...effects: Effect[]): GovernmentDef =>
  ({ name, tier, slots: { military, economic, social, wildcard }, effects });

export const GOVERNMENTS = {
  chiefdom:          gov('Chiefdom', 0, [1, 1, 0, 0]),
  autocracy:         gov('Autocracy', 1, [2, 1, 0, 1], capital({ food: 1, prod: 1, gold: 1, science: 1, culture: 1, faith: 1, cohesion: 1 }), prodPct('wonder', 15)),
  oligarchy:         gov('Oligarchy', 1, [1, 1, 1, 1], pct('combat', 10)),
  classicalRepublic: gov('Classical Republic', 1, [0, 2, 1, 1], yieldPct('culture', 10), yieldPct('cohesion', 10)),
  monarchy:          gov('Monarchy', 2, [3, 1, 1, 1], prodPct('military', 25), pct('homeDefense', 25)),
  theocracy:         gov('Theocracy', 2, [2, 1, 2, 1], yieldPct('faith', 20), pct('missions', 25)),
  merchantRepublic:  gov('Merchant Republic', 2, [1, 2, 2, 1], yieldPct('gold', 15), pct('upkeep', -15)),
  absoluteMonarchy:  gov('Absolute Monarchy', 2, [3, 2, 1, 1], pct('cityStrength', 25), prodPct('wonder', 15), capital({ cohesion: 3 })),
  constitutionalMonarchy: gov('Constitutional Monarchy', 2, [2, 2, 2, 1], yieldPct('gold', 10), yieldPct('cohesion', 10), pct('homeDefense', 15)),
  democracy:         gov('Democracy', 3, [1, 3, 2, 2], yieldPct('gold', 15), yieldPct('science', 10), pct('upkeep', -25)),
  communism:         gov('Communism', 3, [2, 3, 2, 1], yieldPct('prod', 20), pct('upkeep', -15)),
  fascism:           gov('Fascism', 3, [4, 2, 1, 1], pct('combat', 20), prodPct('military', 30)),
  technocracy:       gov('Technocracy', 3, [1, 2, 3, 2], yieldPct('science', 20), prodPct('building', 15)),
} satisfies Record<string, GovernmentDef>;
export type GovernmentKey = keyof typeof GOVERNMENTS;
export const REFORM = { same: { cost: 0.25, turns: 8 }, back: { cost: 0.5, turns: 15 } } as const;
// What changing from one government to another costs (null: nothing).
export function reformOf(from: GovernmentKey, to: GovernmentKey): { readonly cost: number; readonly turns: number } | null {
  const a = GOVERNMENTS[from].tier, b = GOVERNMENTS[to].tier;
  return from === to || b > a ? null : b === a ? REFORM.same : REFORM.back;
}
export const GOVERNMENT_KEYS = Object.keys(GOVERNMENTS) as GovernmentKey[];
export const governmentDef = (k: GovernmentKey): GovernmentDef => GOVERNMENTS[k];
export const SLOT_KINDS: readonly PolicySlot[] = ['military', 'economic', 'social', 'wildcard'];

// ---------- the politics tree ----------

export const POLITICS_KEYS = [
  // Ancient
  'ancestralRites', 'customaryLaw', 'chieftaincy', 'tribalCouncil', 'ritualFeasts', 'earlyEmpire', 'heroCults',
  // Classical
  'poetry', 'politicalPhilosophy', 'standingLegions', 'recordedHistory', 'monetaryPolicy', 'citizenship', 'militaryTraining',
  // Medieval
  'theology', 'civilService', 'feudalism', 'canonLaw', 'guilds', 'commonLaw', 'knighthood',
  // Renaissance
  'absolutism', 'patronage', 'mercantilism', 'humanism', 'socialContract', 'colonialism', 'charteredCompanies',
  // Industrial
  'defenseDoctrine', 'tradeUnions', 'constitutionalism', 'freeTrade', 'nationalism', 'agrarianReform', 'liberalism',
  // Modern
  'totalWar', 'classStruggle', 'civilRights', 'socialWelfare', 'propaganda', 'internationalism',
  // Information
  'informationWarfare', 'environmentalism', 'humanRights', 'privatization', 'surveillanceState', 'multiculturalism', 'philanthropy',
] as const;
export type PoliticsKey = typeof POLITICS_KEYS[number];

export interface PoliticsDef {
  readonly name: string;
  readonly era: EraIndex;
  readonly cost: number;
  readonly needs: readonly PoliticsKey[];
  readonly at: readonly [number, number];   // its place on the tree's sheet: the column within its era, the row (laid out by hand, 2026-12-05)
  readonly policies?: readonly PolicyKey[];
  readonly governments?: readonly GovernmentKey[];
  readonly buildings?: readonly BuildingKey[];
  readonly wonders?: readonly WonderKey[];
  readonly units?: readonly UnitKey[];
}
// All costs are scaled by this (the game's pace: tune here).
export const POLITICS_COST_SCALE = 2.5;
// And by era (a civ's cohesion grows faster than the costs above).
const ERA_COST: Record<EraIndex, number> = { 0: 0.5, 1: 0.8, 2: 1.1, 3: 1.6, 4: 2.1, 5: 2.7, 6: 3.4 };
const c = (name: string, era: EraIndex, cost: number, at: readonly [number, number], needs: readonly PoliticsKey[], unlocks: Omit<PoliticsDef, 'name' | 'era' | 'cost' | 'at' | 'needs'> = {}): PoliticsDef =>
  ({ name, era, cost: Math.round(cost * POLITICS_COST_SCALE * ERA_COST[era]), at, needs, ...unlocks });
// The civic with which half of a civ's units are women (unitModels.ts).
export const SUFFRAGE_CIVIC: PoliticsKey = 'civilRights';

export const POLITICS: Record<PoliticsKey, PoliticsDef> = {
  // ---- Ancient ----
  ancestralRites:      c('Ancestral Rites', 0, 25, [0, 0], [], { policies: ['ancestorWorship', 'oralTradition'] }),
  customaryLaw:        c('Customary Law', 0, 20, [0, 1], [], { policies: ['discipline', 'urbanPlanning'] }),
  chieftaincy:         c('Chieftaincy', 0, 25, [0, 2], [], { policies: ['warriorCode', 'tribute'] }),
  tribalCouncil:       c('Tribal Council', 0, 30, [0, 3], [], { policies: ['councilOfElders', 'landSurveyors'] }),
  ritualFeasts:        c('Ritual Feasts', 0, 42, [1, 0], ['ancestralRites'], { policies: ['inspiration', 'sacredKingship'] }),
  earlyEmpire:         c('Early Empire', 0, 42, [1, 2], ['chieftaincy', 'customaryLaw'], { policies: ['colonization', 'caravansaries', 'levy'], buildings: ['courthouse'] }),
  heroCults:           c('Hero Cults', 0, 42, [1, 3], ['tribalCouncil'], { governments: ['autocracy'], policies: ['palisades', 'corvee'] }),
  // ---- Classical ----
  poetry:              c('Poetry', 1, 65, [0, 0], ['ritualFeasts'], { policies: ['literaryTradition', 'aesthetics'], buildings: ['odeon'] }),
  politicalPhilosophy: c('Political Philosophy', 1, 65, [0, 2], ['earlyEmpire', 'heroCults'], { governments: ['oligarchy'], policies: ['civicPride', 'naturalPhilosophy'], buildings: ['forum'] }),
  standingLegions:     c('Standing Legions', 1, 65, [0, 3], ['heroCults'], { policies: ['legion', 'siegecraft', 'archeryRanges'] }),
  recordedHistory:     c('Recorded History', 1, 75, [1, 0], ['poetry', 'politicalPhilosophy'], { policies: ['scripture', 'monumentalWorks'] }),
  monetaryPolicy:      c('Monetary Policy', 1, 75, [1, 1], ['politicalPhilosophy'], { policies: ['coinage', 'stateGranaries'] }),
  citizenship:         c('Citizenship', 1, 75, [1, 2], ['politicalPhilosophy'], { governments: ['classicalRepublic'], policies: ['citizenship', 'frontierSettlement'] }),
  militaryTraining:    c('Military Training', 1, 75, [1, 3], ['standingLegions'], { policies: ['phalanx', 'veterancy', 'maneuver'] }),
  // ---- Medieval ----
  theology:            c('Theology', 2, 95, [0, 0], ['recordedHistory'], { policies: ['monasticism', 'pilgrimage'], wonders: ['hagiaSophia', 'staveChurch'] }),
  civilService:        c('Civil Service', 2, 95, [0, 1], ['recordedHistory', 'monetaryPolicy'], { policies: ['bureaucracy', 'meritocracy'], wonders: ['angkorWat'] }),
  feudalism:           c('Feudalism', 2, 95, [0, 3], ['militaryTraining'], { governments: ['monarchy'], policies: ['serfdom', 'feudalLevy', 'manorialism'] }),
  canonLaw:            c('Canon Law', 2, 105, [1, 0], ['theology'], { governments: ['theocracy'], policies: ['holyWar', 'scholasticism'], wonders: ['notreDame'] }),
  guilds:              c('Guilds', 2, 105, [1, 1], ['civilService'], { policies: ['townCharters', 'guildSystem'] }),
  commonLaw:           c('Common Law', 2, 105, [1, 2], ['citizenship', 'civilService'], { policies: ['almshouses', 'courtlyCulture'] }),
  knighthood:          c('Knighthood', 2, 105, [1, 3], ['feudalism'], { policies: ['chivalry', 'castellans'] }),
  // ---- Renaissance ----
  absolutism:          c('Absolutism', 3, 125, [0, 0], ['canonLaw'], { governments: ['absoluteMonarchy'], policies: ['standingArmy', 'traceItalienne'], buildings: ['chancery'] }),
  patronage:           c('Patronage', 3, 125, [0, 1], ['guilds'], { policies: ['academiesOfArt', 'patronsOfTheArts'], wonders: ['florenceCathedral', 'stPeters'] }),
  mercantilism:        c('Mercantilism', 3, 125, [0, 2], ['guilds'], { governments: ['merchantRepublic'], policies: ['mercantilism', 'luxuryTrade'] }),
  humanism:            c('Humanism', 3, 125, [0, 3], ['commonLaw'], { policies: ['humanism', 'rationalism'] }),
  socialContract:      c('Social Contract', 3, 125, [0, 4], ['commonLaw', 'knighthood'], { policies: ['freePress', 'religiousTolerance'] }),
  colonialism:         c('Colonialism', 3, 135, [1, 2], ['mercantilism'], { policies: ['colonialOffices', 'jointStock'] }),
  charteredCompanies:  c('Chartered Companies', 3, 135, [1, 3], ['mercantilism', 'humanism'], { policies: ['condottieri', 'professionalArmy'] }),
  // ---- Industrial ----
  defenseDoctrine:     c('Defense Doctrine', 4, 195, [0, 0], ['absolutism'], { policies: ['drillManuals', 'siegeTrains', 'defenseInDepth'] }),
  tradeUnions:         c('Trade Unions', 4, 195, [0, 1], ['patronage'], { policies: ['publicWorks', 'scientificManagement'] }),
  constitutionalism:   c('Constitutionalism', 4, 195, [0, 2], ['colonialism'], { governments: ['constitutionalMonarchy'], policies: ['enlightenment', 'publicEducation'], wonders: ['bigBen'] }),
  freeTrade:           c('Free Trade', 4, 195, [0, 4], ['charteredCompanies', 'socialContract'], { policies: ['freeMarket', 'laissezFaire'] }),
  nationalism:         c('Nationalism', 4, 210, [1, 0], ['defenseDoctrine'], { policies: ['nationalism', 'conscription', 'grandeArmee'], wonders: ['statueOfLiberty'] }),
  agrarianReform:      c('Agrarian Reform', 4, 210, [1, 1], ['tradeUnions'], { policies: ['enclosure', 'urbanHygiene'] }),
  liberalism:          c('Liberalism', 4, 210, [1, 4], ['freeTrade'], { policies: ['grandOpera', 'ruleOfLaw'] }),
  // ---- Modern ----
  totalWar:            c('Total War', 5, 280, [0, 0], ['nationalism'], { governments: ['fascism'], policies: ['totalWar', 'generalStaff', 'warEconomy'] }),
  classStruggle:       c('Class Struggle', 5, 280, [0, 1], ['agrarianReform', 'constitutionalism'], { governments: ['communism'], policies: ['fiveYearPlan', 'economicPlanning'] }),
  civilRights:         c('Civil Rights', 5, 280, [0, 2], ['constitutionalism', 'liberalism'], { governments: ['democracy'], policies: ['civilRights', 'equalRights'] }),
  socialWelfare:       c('Social Welfare', 5, 280, [0, 4], ['liberalism'], { policies: ['socialWelfare', 'publicHousing'] }),
  propaganda:          c('Propaganda', 5, 300, [1, 1], ['totalWar', 'classStruggle'], { policies: ['propaganda', 'massCulture'], buildings: ['ministry'], wonders: ['cristoRedentor'] }),
  internationalism:    c('Internationalism', 5, 300, [1, 3], ['civilRights', 'socialWelfare'], { policies: ['researchGrants', 'culturalExchange'] }),
  // ---- Information ----
  informationWarfare:  c('Information Warfare', 6, 380, [0, 0], ['propaganda'], { policies: ['blitzkrieg', 'militaryResearch', 'railMobilization'] }),
  environmentalism:    c('Environmentalism', 6, 380, [0, 1], ['propaganda', 'internationalism'], { policies: ['renewableEnergy', 'conservation'] }),
  humanRights:         c('Human Rights', 6, 380, [0, 2], ['civilRights'], { policies: ['universalDeclaration', 'asylum'] }),
  privatization:       c('Privatization', 6, 380, [0, 3], ['internationalism'], { policies: ['consumerism', 'deregulation'] }),
  surveillanceState:   c('Surveillance State', 6, 410, [1, 0], ['informationWarfare'], { policies: ['signalsIntelligence', 'socialCredit'] }),
  multiculturalism:    c('Multiculturalism', 6, 410, [1, 2], ['humanRights'], { policies: ['meltingPot', 'skilledImmigration'] }),
  philanthropy:        c('Philanthropy', 6, 410, [1, 3], ['humanRights'], { policies: ['endowments', 'charitableFoundations'] }),
};
export const politicsDef = (k: PoliticsKey): PoliticsDef => POLITICS[k];

export function politicsPath(goal: PoliticsKey, known: ReadonlySet<PoliticsKey>): PoliticsKey[] {
  const out: PoliticsKey[] = [];
  const visit = (k: PoliticsKey) => {
    if (known.has(k) || out.includes(k)) return;
    for (const n of politicsDef(k).needs) visit(n);
    out.push(k);
  };
  visit(goal);
  return out;
}
