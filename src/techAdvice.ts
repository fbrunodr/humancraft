// What to research next (or which politics to take up), for a player who
// would rather be told: a short list of the items that can be started now,
// each marked for the aims it serves best (the pickers: sheets.ts).
//
// Every aim (ADVICE) puts all the techs in one order, once, from what they
// are (never from the game in play): a tech's place is its cost, cut by what
// it holds for that aim (SERVES: up to half of it off). So a cheaper, earlier
// tech comes before a dearer one, and of two that cost about the same the one
// that serves the aim better comes first: following one aim's advice alone
// never runs far ahead down one branch while cheap techs wait behind. An aim
// advises the first tech of its order still unknown, or the first step toward
// it; one tech may be the advice of several.
import { BUILDINGS, WONDERS, type BuildingKey, type Output } from './cities.ts';
import { unitDef } from './rules.ts';
import { TECH_KEYS, techDef, techPath, type TechKey } from './techs.ts';
import { POLITICS_KEYS, politicsDef, politicsPath, policyDef, governmentDef, type PoliticsKey, type GovernmentKey, type PolicyKey } from './politics.ts';
import type { Effect } from './effects.ts';
import type { UnitKey } from './rules.ts';
import type { WonderKey } from './cities.ts';
import type { IconKey } from './icons.ts';

export const ADVICE_KEYS = ['military', 'science', 'economy', 'growth', 'culture'] as const;
export type AdviceKey = (typeof ADVICE_KEYS)[number];
export const ADVICE: Record<AdviceKey, { readonly name: string; readonly icon: IconKey; readonly aim: string }> = {
  military: { name: 'Military', icon: 'spear', aim: 'an army and its defences' },
  science:  { name: 'Science', icon: 'science', aim: 'learning faster' },
  economy:  { name: 'Economy', icon: 'gold', aim: 'gold and trade' },
  growth:   { name: 'Growth', icon: 'food', aim: 'food and production' },
  culture:  { name: 'Culture', icon: 'culture', aim: 'culture, faith and cohesion' },
};
// The yields each aim is after (military: none; its own things below).
const YIELDS: Record<AdviceKey, readonly (keyof Output)[]> = { military: [], science: ['science'], economy: ['gold'], growth: ['food', 'prod'], culture: ['culture', 'faith', 'cohesion'] };
// The buildings an army is raised and a city held with.
const MARTIAL: ReadonlySet<BuildingKey> = new Set<BuildingKey>(['barracks', 'stable', 'walls']);
// How much of a tech's cost what it holds for an aim can take off, and what it must hold to take all of that.
const SERVES = 0.5, FULL = 2.5;

// What a set of yields is worth to an aim.
const worth = (o: Partial<Output> | undefined, a: AdviceKey, each = 1): number => (o ? YIELDS[a].reduce((s, y) => s + (o[y] ?? 0), 0) * each : 0);
// What an item holds for an aim: its units, buildings and wonders, and what it adds of itself.
interface Holds { readonly units?: readonly UnitKey[] | undefined; readonly buildings?: readonly BuildingKey[] | undefined; readonly wonders?: readonly WonderKey[] | undefined; readonly effects?: readonly Effect[] | undefined }
function effectWorth(e: Effect, a: AdviceKey): number {
  switch (e.k) {
    case 'yield': return YIELDS[a].includes(e.y) ? e.pct / 8 : 0;
    case 'improvement': case 'resource': case 'specialist': case 'luxury': case 'capital': return worth(e.o, a, 0.7);
    case 'growth': return a === 'growth' ? -e.pct / 8 : 0;
    case 'upkeep': case 'buildingUpkeep': case 'buyCost': return a === 'economy' ? -e.pct / 15 : 0;
    case 'wealth': return a === 'economy' ? e.pct / 15 : 0;
    case 'combat': case 'homeDefense': case 'vsCities': case 'cityStrength': return a === 'military' ? e.pct / 12 : 0;
    case 'moves': case 'heal': case 'freeUnits': case 'fortified': return a === 'military' ? 0.8 : 0;
    case 'missions': case 'tithe': return a === 'culture' ? 0.6 : 0;
    case 'prod': return (a === 'military' ? e.target !== 'building' && e.target !== 'wonder' && e.target !== 'settler' : a === 'growth' && e.target !== 'military') ? e.pct / 25 : 0;
  }
}
function holds(d: Holds, a: AdviceKey): number {
  let s = 0;
  for (const u of d.units ?? []) if (a === 'military' && !unitDef(u).civilian) s += 1;
  for (const b of d.buildings ?? []) {
    const B = BUILDINGS[b];
    if (a === 'military') { if (MARTIAL.has(b)) s += 0.8; continue; }
    s += worth(B.yields, a, 0.5) + worth(B.perCitizens?.yields, a, 1) + worth(B.perImprovement?.yields, a, 0.6) + worth(B.percent, a, 0.05);
  }
  for (const w of d.wonders ?? []) s += worth(WONDERS[w].yields, a, 0.12) + (a === 'culture' ? 0.3 : 0);
  for (const e of d.effects ?? []) s += effectWorth(e, a);
  return s;
}
export const serves = (k: TechKey, a: AdviceKey): number => holds(techDef(k), a);
// (Politics: its policies' effects, to slot; its governments', and their slots for an army's policies.)
export function servesPolitics(k: PoliticsKey, a: AdviceKey): number {
  const d = politicsDef(k);
  const policies = (d.policies ?? []).flatMap((x: PolicyKey) => policyDef(x).effects);
  const govs = (d.governments ?? []).reduce((s: number, x: GovernmentKey) => s + 0.8 * governmentDef(x).effects.reduce((t, e) => t + effectWorth(e, a), 0) + (a === 'military' ? 0.3 * governmentDef(x).slots.military : a === 'economy' ? 0.3 * governmentDef(x).slots.economic : a === 'culture' ? 0.3 * governmentDef(x).slots.social : 0), 0);
  return holds({ units: d.units, buildings: d.buildings, wonders: d.wonders, effects: policies }, a) + govs;
}

// The two trees a civ advances along, each with its items, what they cost and need, and what they hold for an aim.
export type AdviceKind = 'tech' | 'politics';
interface Tree<K extends string> { readonly keys: readonly K[]; cost(k: K): number; needs(k: K): readonly K[]; path(goal: K, have: ReadonlySet<K>): K[]; serves(k: K, a: AdviceKey): number }
const TECHS: Tree<TechKey> = { keys: TECH_KEYS, cost: (k) => techDef(k).cost, needs: (k) => techDef(k).needs, path: techPath, serves };
const POLITICS: Tree<PoliticsKey> = { keys: POLITICS_KEYS, cost: (k) => politicsDef(k).cost, needs: (k) => politicsDef(k).needs, path: politicsPath, serves: servesPolitics };
// Each item's place in an aim's order (1: first).
const orders = new Map<string, ReadonlyMap<string, number>>();
function orderOf<K extends string>(tree: Tree<K>, name: AdviceKind, a: AdviceKey): ReadonlyMap<K, number> {
  let o = orders.get(`${name}|${a}`) as ReadonlyMap<K, number> | undefined;
  if (!o) {
    const at = (k: K) => tree.cost(k) * (1 - SERVES * Math.min(1, tree.serves(k, a) / FULL));
    o = new Map([...tree.keys].sort((x, y) => at(x) - at(y) || tree.keys.indexOf(x) - tree.keys.indexOf(y)).map((k, i) => [k, i + 1]));
    orders.set(`${name}|${a}`, o);
  }
  return o;
}
export const techOrder = (a: AdviceKey): ReadonlyMap<TechKey, number> => orderOf(TECHS, 'tech', a);
export const politicsOrder = (a: AdviceKey): ReadonlyMap<PoliticsKey, number> => orderOf(POLITICS, 'politics', a);
// The items a civ could start now.
function startableOf<K extends string>(tree: Tree<K>, have: ReadonlySet<K>): K[] { return tree.keys.filter((k) => !have.has(k) && tree.needs(k).every((n) => have.has(n))); }
// What each aim advises now: the first item of its order the civ does not have, or (that one still out of reach) the
// first step toward it that can be started. An item may be the advice of several aims.
function adviceOf<K extends string>(tree: Tree<K>, name: AdviceKind, have: ReadonlySet<K>): Map<K, AdviceKey[]> {
  const out = new Map<K, AdviceKey[]>();
  for (const a of ADVICE_KEYS) {
    const goal = [...orderOf(tree, name, a).keys()].find((k) => !have.has(k));
    const next = goal === undefined ? undefined : tree.path(goal, have)[0];
    if (next !== undefined) out.set(next, [...(out.get(next) ?? []), a]);
  }
  return out;
}
export const startable = (have: ReadonlySet<TechKey>): TechKey[] => startableOf(TECHS, have);
export const advice = (have: ReadonlySet<TechKey>): Map<TechKey, AdviceKey[]> => adviceOf(TECHS, 'tech', have);
export const startablePolitics = (have: ReadonlySet<PoliticsKey>): PoliticsKey[] => startableOf(POLITICS, have);
export const advicePolitics = (have: ReadonlySet<PoliticsKey>): Map<PoliticsKey, AdviceKey[]> => adviceOf(POLITICS, 'politics', have);
