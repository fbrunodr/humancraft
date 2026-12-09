// The Guide as a tree of pages (the Guide sheet: sheets.ts). Twelve folders,
// in the order a first game meets them; under each, its sub-folders and the
// pages of the things it holds. Every node is a page of its own: a folder's
// is its rules (guide.ts: written, from the rules' own constants) and its
// children; a thing's (a land, a resource, a unit, a technology, a wonder)
// is made here from the game's own data, so what the rules say is what the
// page says. A name in a page is a link to that thing's page.
import {
  BUILDINGS, ERAS, IMPROVEMENTS, IMPROVE_TURNS, LAND_STEPS, SPECIALISTS, WONDERS, clearingOf, plansFor,
  type BuildingKey, type ImprovementKey, type LandStep, type Output, type WonderKey, OUTPUT_KEYS,
  ZERO, addOut,
} from './cities.ts';
import { describe } from './effects.ts';
import { GUIDE, type GuideTopic } from './guide.ts';
import { PATHS, PATH_KEYS, TRAITS, TRAIT_KEYS } from './identity.ts';
import { icon, resourceIcon, unitIcon, type IconKey } from './icons.ts';
import { OCEAN_TECH } from './game.ts';
import { SITE_MODELS } from './wonderModels.ts';
import { GOVERNMENTS, POLICIES, POLITICS } from './politics.ts';
import { RELIGIONS } from './religion.ts';
import { RESOURCES, RESOURCE_IMPROVEMENT, RESOURCE_KEYS, type ResourceKey } from './resources.ts';
import { UNITS, UPGRADES, domainOf, unitDef, type UnitDef, type UnitKey } from './rules.ts';
const U = (u: UnitKey): UnitDef => unitDef(u);
import { STAGE_TECHS, TECHS, type TechKey } from './techs.ts';
import { BIOMES, FEATURES, KINDS, KIND_KEYS, RELIEFS, WETLAND_KIND, kindOf, type BiomeKey, type FeatureKey, type KindKey, type TileTerrain } from './terrain.ts';
import { UNIT_CLASS, type UnitClass } from './unitClasses.ts';
import { ARCH_CIVS } from './architecture.ts';
import { WONDER_LORE } from './wonderLore.ts';

export interface GuidePage {
  readonly key: string;
  readonly name: string;
  readonly icon: IconKey;
  readonly parent: string | null;
  readonly what: string;         // one line: beside its name in its folder's list
  readonly body: () => string;   // its text (HTML of our own making)
  readonly kids: string[];
}

const PAGES = new Map<string, GuidePage>();
const ROOTS: string[] = [];
function page(key: string, parent: string | null, name: string, icon: IconKey, what: string, body: () => string): void {
  PAGES.set(key, { key, name, icon, parent, what, body, kids: [] });
  if (parent) PAGES.get(parent)!.kids.push(key); else ROOTS.push(key);
}

// ---- how a page is written ----
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];
export const guideLink = (key: string, label?: string): string => `<a data-do="guide" data-key="${key}">${label ?? PAGES.get(key)?.name ?? key}</a>`;
const h = (title: string, text: string): string => `<h4>${title}</h4><p>${text}</p>`;
const plain = (x: string): string => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const table = (head: readonly string[], rows: readonly (readonly string[])[]): string =>
  `<table class="gt"><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const facts = (rows: readonly (readonly [string, string])[]): string =>
  `<dl class="gf">${rows.filter(([, v]) => v !== '').map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const YIELD_WORD: Record<string, string> = { food: 'food', prod: 'production', gold: 'gold', science: 'science', culture: 'culture', faith: 'faith', cohesion: 'cohesion' };
const yields = (o: Partial<Output> | { food: number; prod: number; gold: number }, sign = false): string => {
  const parts = OUTPUT_KEYS.filter((k) => ((o as Partial<Output>)[k] ?? 0) !== 0).map((k) => `${sign && (o as Partial<Output>)[k]! > 0 ? '+' : ''}${(o as Partial<Output>)[k]} ${YIELD_WORD[k]}`);
  return parts.length ? parts.join(', ') : 'nothing';
};
const list = (items: readonly string[]): string => (items.length ? items.join(', ') : '');
const rules = (topic: string, only?: readonly string[]): string => {
  const t = GUIDE.find((x) => x.key === topic) as GuideTopic;
  return t.parts.filter(([title]) => !only || only.includes(title)).map(([title, text]) => h(plain(title), plain(text))).join('');
};
const techOf = <K extends string>(field: 'units' | 'buildings' | 'wonders' | 'governments', k: K): TechKey | null =>
  keys(TECHS).find((t) => ((TECHS[t] as unknown as { [f: string]: unknown })[field] as readonly string[] | undefined)?.includes(k)) ?? null;
const politicsOf = (field: 'buildings' | 'wonders' | 'governments' | 'policies', k: string): string | null =>
  keys(POLITICS).find((p) => ((POLITICS[p] as unknown as { [f: string]: unknown })[field] as readonly string[] | undefined)?.includes(k)) ?? null;
const tech = (k: TechKey | null): string => (k ? guideLink(`techs/${k}`, TECHS[k].name) : '');
const from = (field: 'buildings' | 'wonders' | 'governments', k: string): string => {
  const t = techOf(field, k), p = politicsOf(field, k);
  return t ? tech(t) : p ? `${POLITICS[p as keyof typeof POLITICS].name} (${guideLink('state/politics', 'politics')})` : 'the start';
};

// ---- 1. the turn ----
page('turn', null, 'Playing a turn', 'hourglass', 'What a turn is and what the game asks of you', () => rules('turn'));

// ---- 2. land ----
const LAND_OF: Record<KindKey, BiomeKey> = Object.fromEntries(KIND_KEYS.map((k) => [k, keys(BIOMES).find((b) => kindOf(b) === k)!])) as Record<KindKey, BiomeKey>;
const WET_KEYS = keys(WETLAND_KIND);
const landKey = (t: TileTerrain): string => (t.feature ? `land/${t.feature}` : `land/${kindOf(t.biome)}`);
const stepLine = (t: TileTerrain): string => {
  const c = clearingOf(t);
  return c ? `${LAND_STEPS[c.step].name} (${LAND_STEPS[c.step].turns} ${LAND_STEPS[c.step].turns === 1 ? 'turn' : 'turns'}, ${tech(LAND_STEPS[c.step].tech)}): becomes ${guideLink(landKey(c.land))}` : '';
};
const takes = (t: TileTerrain): string => list(plansFor(t).map((p) => `${guideLink(`workers/${p.k}`, IMPROVEMENTS[p.k].name)}${p.steps.length ? ` (after ${p.steps.map((s) => LAND_STEPS[s].name.toLowerCase()).join(', then ')})` : ''}`));
const resLink = (r: ResourceKey): string => `<span class="gres">${icon(resourceIcon(r))}${guideLink(`resources/${r}`, RESOURCES[r].name)}</span>`;
const foundOn = (ok: (r: ResourceKey) => boolean): string => list(RESOURCE_KEYS.filter(ok).map((r) => resLink(r)));
// (The land's scale, drawn: what a worker turns each land into.)
function landChart(): string {
  const box = (x: number, y: number, name: string, cls: string, key: string) =>
    `<a data-do="guide" data-key="${key}"><rect class="${cls}" x="${x - 62}" y="${y - 20}" width="124" height="40" rx="7"/><text class="n" x="${x}" y="${y + 5}">${name}</text></a>`;
  const arrow = (d: string, cls: string, label: string, lx: number, ly: number) => `<path class="e ${cls}" d="${d}" marker-end="url(#gc-${cls})"/><text class="l ${cls}" x="${lx}" y="${ly}">${label}</text>`;
  return `<div class="gchart"><svg viewBox="0 0 980 380" role="img" aria-label="What a worker turns each land into">
    <defs><marker id="gc-c" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="mc" d="M0 0L10 5L0 10z"/></marker>
    <marker id="gc-r" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="mr" d="M0 0L10 5L0 10z"/></marker></defs>
    <text class="row" x="12" y="24">Cold</text><text class="row" x="12" y="150">Temperate</text><text class="row" x="560" y="290">Hot</text>
    ${arrow('M438 62 H314', 'c', 'cut', 376, 54)}${arrow('M314 80 H438', 'r', 'replant', 376, 98)}${arrow('M688 71 H564', 'c', 'drain', 626, 62)}
    ${arrow('M184 192 H308', 'r', 'irrigate', 246, 184)}${arrow('M308 210 H184', 'c', 'strip', 246, 228)}
    ${arrow('M558 192 H434', 'c', 'cut', 496, 184)}${arrow('M434 210 H558', 'r', 'replant', 496, 228)}${arrow('M808 201 H684', 'c', 'drain', 746, 192)}
    ${arrow('M371 304 V223', 'c', 'drain', 346, 268)}
    ${arrow('M560 312 L428 225', 'c', 'cut', 520, 262)}${arrow('M410 228 L556 324', 'r', 'replant', 452, 292)}${arrow('M808 326 H684', 'c', 'drain', 746, 317)}
    ${box(250, 71, 'Tundra', 'bare', 'land/tundra')}${box(500, 71, 'Taiga', 'wood', 'land/taiga')}${box(750, 71, 'Peat bog', 'wet', 'land/bog')}
    ${box(120, 201, 'Plains', 'open', 'land/plains')}${box(371, 201, 'Grassland', 'open', 'land/grassland')}${box(622, 201, 'Forest', 'wood', 'land/forest')}${box(872, 201, 'Swamp', 'wet', 'land/swamp')}
    ${box(371, 326, 'Marsh', 'wet', 'land/marsh')}${box(622, 326, 'Jungle', 'wood', 'land/jungle')}${box(872, 326, 'Mangrove', 'wet', 'land/mangrove')}
  </svg><p class="gnote"><span class="c">Clearing</span> (${keys(LAND_STEPS).filter((s) => s === 'cut' || s === 'strip' || s === 'drain').map((s) => `${s} needs ${TECHS[LAND_STEPS[s].tech!].name}`).join(', ')}) and <span class="r">building up</span> (irrigate needs ${TECHS[LAND_STEPS.irrigate.tech!].name}, replant ${TECHS[LAND_STEPS.replant.tech!].name}). Desert, ice, mountains and water are never changed.</p></div>`;
}
page('land', null, 'Land', 'grid', 'The kinds of land, and what a worker turns each into', () =>
  h('One scale', 'Open land comes in three steps: Plains, Grassland, and a wood (Forest, Jungle or Taiga). Each wetland sits on one kind of land: a marsh on Grassland, a swamp on Forest, a mangrove on Jungle, a peat bog on Taiga.')
  + landChart()
  + h('Changing the land', `A worker can change the land it stands on, one step at a time. These steps do not use up the worker's improvements. ${keys(LAND_STEPS).map((s) => `${LAND_STEPS[s].name}: ${LAND_STEPS[s].turns} ${LAND_STEPS[s].turns === 1 ? 'turn' : 'turns'}${LAND_STEPS[s].gold ? `, ${LAND_STEPS[s].gold} gold` : ''}${LAND_STEPS[s].pay.prod ? `, and the nearest city takes ${LAND_STEPS[s].pay.prod} production` : ''} (${TECHS[LAND_STEPS[s].tech!].name})`).join('. ')}. Plains can only be irrigated next to a river or a lake. A wood can only be replanted where one was cut, and it grows back as the same kind.`)
  + h('What you cannot clear', 'You cannot cut a wood that has deer, furs, ivory or amber on it, because their camp needs the trees. You cannot drain a wetland that has rice on it, because rice is farmed in the water.')
  + h('Under a town', 'The tile under a city, a borough or a wonder yields as if it were already drained and cleared of trees. The land itself is not changed: if the city is destroyed, its ruins sit on the original land.')
  + h('Hills and mountains', `Relief is a second property of a tile and never changes. Hills do not change what a tile yields. They cost ${RELIEFS.hills.move} moves to enter, give a defender +${Math.round(100 * RELIEFS.hills.defense)}%, and are where mines go. Mountains cannot be entered or worked. Volcanoes and glaciers are mountains with a different look.`)
  + h('Rivers', 'A tile beside a river gives 1 gold more, and its plains can be irrigated.'));
page('land/kinds', 'land', 'Kinds of land', 'grid', 'The eight kinds every land tile is one of', () =>
  table(['Kind', 'Yields', 'To enter', 'Defence', 'Takes'], KIND_KEYS.map((k) => [guideLink(`land/${k}`, KINDS[k].name), yields(KINDS[k].yields), String(KINDS[k].move), KINDS[k].defense ? `+${Math.round(100 * KINDS[k].defense)}%` : '', takes({ biome: LAND_OF[k], relief: 'flat', feature: null })])));
for (const k of KIND_KEYS) {
  const flat: TileTerrain = { biome: LAND_OF[k], relief: 'flat', feature: null }, hills: TileTerrain = { ...flat, relief: 'hills' };
  page(`land/${k}`, 'land/kinds', KINDS[k].name, 'grid', `${yields(KINDS[k].yields)}`, () => facts([
    ['Yields', yields(KINDS[k].yields)],
    ['To enter', `${KINDS[k].move} ${KINDS[k].move === 1 ? 'move' : 'moves'}`],
    ['Defence', KINDS[k].defense ? `+${Math.round(100 * KINDS[k].defense)}% to a unit defending there` : 'none'],
    ['Improvements, flat', takes(flat) || 'none'],
    ['Improvements, hills', takes(hills) || 'none'],
    ['A worker can', stepLine(flat) || (k === 'plains' ? `${LAND_STEPS.irrigate.name} beside a river or a lake (${tech(LAND_STEPS.irrigate.tech)}): becomes ${guideLink('land/grassland')}` : 'not change it')],
    ['Its wetland', list(WET_KEYS.filter((w) => WETLAND_KIND[w] === k).map((w) => guideLink(`land/${w}`, FEATURES[w].name)))],
    ['Resources found here', foundOn((r) => RESOURCES[r].biomes.some((b) => kindOf(b) === k))],
  ]));
}
page('land/wetlands', 'land', 'Wetlands', 'grid', 'Marsh, swamp, mangrove and peat bog', () =>
  h('Wet land', `A wetland can be used in two ways. A marsh, a swamp or a mangrove takes a ${guideLink('workers/wetland', 'wetland harvest')} as it is, which keeps the wetland. Or a worker drains it, which leaves the land it sat on, to be improved like any other land of that kind. Draining removes a harvest already built there. A peat bog takes nothing until it is drained. A wetland with rice cannot be drained.`)
  + table(['Wetland', 'Lies in', 'Yields', 'To enter', 'Drained, it is'], WET_KEYS.map((w) => [guideLink(`land/${w}`, FEATURES[w].name), guideLink(`land/${WETLAND_KIND[w]}`), yields(FEATURES[w].yields), String(FEATURES[w].move), guideLink(`land/${WETLAND_KIND[w]}`)])));
const featurePage = (f: FeatureKey, parent: string): void => {
  const d = FEATURES[f], wet = (WET_KEYS as string[]).includes(f);
  if (f === 'volcano' || f === 'glacier') {
    page(`land/${f}`, parent, d.name, 'grid', 'A mountain', () => `<p>A ${d.name.toLowerCase()} is a mountain with a different look. Like any mountain it cannot be entered, worked or improved.</p>`);
    return;
  }
  page(`land/${f}`, parent, d.name, 'grid', yields(d.yields), () => facts([
    ['Yields', `${yields(d.yields)} (in place of its land's)`],
    ['To enter', `${d.move} ${d.move === 1 ? 'move' : 'moves'}`],
    ['Defence', d.defense ? `+${Math.round(100 * d.defense)}%` : 'none'],
    ['Lies in', wet ? guideLink(`land/${WETLAND_KIND[f as keyof typeof WETLAND_KIND]}`) : ''],
    ['A worker can', wet ? `${LAND_STEPS.drain.name} (${LAND_STEPS.drain.turns} turns, ${tech(LAND_STEPS.drain.tech)}): becomes ${guideLink(`land/${WETLAND_KIND[f as keyof typeof WETLAND_KIND]}`)}` : ''],
    ['Improvements', f === 'floodplain' || f === 'oasis' ? guideLink('workers/farm', 'Farm') : f === 'reef' || f === 'kelp' ? guideLink('workers/boats', 'Fishing boats') : wet ? (f === 'bog' ? 'none until drained' : `${guideLink('workers/wetland', 'Wetland harvest')}, or drain it and improve the land`) : 'none'],
    ['Resources found here', foundOn((r) => (RESOURCES[r] as { features?: readonly FeatureKey[] }).features?.includes(f) ?? false)],
  ]));
};
for (const w of WET_KEYS) featurePage(w, 'land/wetlands');
page('land/features', 'land', 'Other features', 'grid', 'Floodplain, oasis, volcano, glacier, reef and kelp', () =>
  table(['Feature', 'Yields', 'To enter'], (['floodplain', 'oasis', 'volcano', 'glacier', 'reef', 'kelp'] as const).map((f) => (f === 'volcano' || f === 'glacier' ? [guideLink(`land/${f}`, FEATURES[f].name), 'nothing', 'cannot be entered'] : [guideLink(`land/${f}`, FEATURES[f].name), yields(FEATURES[f].yields), String(FEATURES[f].move)]))));
for (const f of ['floodplain', 'oasis', 'volcano', 'glacier', 'reef', 'kelp'] as const) featurePage(f, 'land/features');
page('land/waters', 'land', 'Waters', 'grid', 'Lake, shallow sea, deep ocean, sea ice', () =>
  h('Water', `Citizens can work lakes and the shallow sea next to their town. The deep ocean is out of every town's reach and yields nothing. Ships can cross it after you research ${tech(OCEAN_TECH)}.`)
  + table(['Water', 'Yields'], keys(BIOMES).filter((b) => BIOMES[b].water).map((b) => [BIOMES[b].name, yields(BIOMES[b].yields)])));

// ---- 3. resources ----
const KIND_NAME = { bonus: 'Bonus', luxury: 'Luxury', strategic: 'Strategic' } as const;
const whereFound = (r: ResourceKey): string => {
  const d = RESOURCES[r] as { biomes: readonly BiomeKey[]; reliefs: readonly string[]; features?: readonly FeatureKey[] };
  const lands = [...new Set(d.biomes.map((b) => (BIOMES[b].water ? BIOMES[b].name : guideLink(`land/${kindOf(b)}`, KINDS[kindOf(b)!].name))))];
  return list([...lands, ...(d.features ?? []).map((f) => guideLink(`land/${f}`, FEATURES[f].name))]) + (d.reliefs.includes('hills') ? (d.reliefs.includes('flat') ? ' (flat or hills)' : ' (hills)') : '');
};
page('resources', null, 'Resources', 'gems', 'Bonus, luxury and strategic resources', () => rules('resources')
  + h('Its improvement', 'A tile with a resource you can see takes only that resource\'s improvement. A mine or a quarry still needs open ground, so trees over ore must be cut first. A plantation, a pasture or a camp is built on the land as it is.'));
for (const kind of ['bonus', 'luxury', 'strategic'] as const) {
  const of = RESOURCE_KEYS.filter((r) => RESOURCES[r].kind === kind);
  page(`resources/${kind}`, 'resources', `${KIND_NAME[kind]} resources`, 'gems', `${of.length} of them`, () =>
    table(['Resource', 'On its tile', 'Found in', 'Improvement'], of.map((r) => [resLink(r), yields(RESOURCES[r].yields, true), whereFound(r), guideLink(`workers/${RESOURCE_IMPROVEMENT[r]}`, IMPROVEMENTS[RESOURCE_IMPROVEMENT[r]].name)])));
  for (const r of of) {
    const d = RESOURCES[r] as { name: string; yields: Output; empire?: Output; reveal?: TechKey };
    page(`resources/${r}`, `resources/${kind}`, d.name, resourceIcon(r), yields(d.yields, true), () => facts([
      ['Kind', guideLink(`resources/${kind}`, KIND_NAME[kind])],
      ['On its tile', yields(d.yields, true)],
      ['To your whole civilization', d.empire ? `${yields(d.empire, true)} for the first copy, more in later eras` : ''],
      ['Found in', whereFound(r)],
      ['Revealed by', tech(d.reveal ?? null)],
      ['Improvement', guideLink(`workers/${RESOURCE_IMPROVEMENT[r]}`, IMPROVEMENTS[RESOURCE_IMPROVEMENT[r]].name)],
      ['Needed by', list([...keys(UNITS).filter((u) => U(u).needs === r).map((u) => guideLink(`war/${u}`, U(u).name)), ...keys(BUILDINGS).filter((b) => (BUILDINGS[b] as { resource?: string }).resource === r).map((b) => BUILDINGS[b].name)])],
    ]));
  }
}

// ---- 4. cities ----
page('cities', null, 'Cities', 'building', 'Founding, citizens, boroughs, buildings and wonders', () => rules('cities') + rules('land'));
page('cities/specialists', 'cities', 'Specialists', 'person', 'Citizens at work in a building', () =>
  h('Specialists', 'A citizen can work in a building that has room for a specialist, as an alternative to working a tile.')
  + table(['Specialist', 'Yields', 'Works in'], keys(SPECIALISTS).map((k) => [SPECIALISTS[k].name, yields(SPECIALISTS[k].yields, true), list(keys(BUILDINGS).filter((b) => (BUILDINGS[b] as { specialists?: { kind: string } }).specialists?.kind === k).map((b) => BUILDINGS[b].name))])));
page('cities/buildings', 'cities', 'Buildings', 'building', `All ${keys(BUILDINGS).length}, with what each needs and gives`, () =>
  table(['Building', 'Cost', 'From', 'Needs', 'Gives'], keys(BUILDINGS).map((b) => {
    const d = BUILDINGS[b] as { name: string; cost: number; desc: string; requires?: BuildingKey; needs?: string; resource?: ResourceKey };
    return [d.name, String(d.cost), from('buildings', b), list([d.requires ? BUILDINGS[d.requires].name : '', d.needs ? `a ${d.needs}` : '', d.resource ? resLink(d.resource) : ''].filter(Boolean)), d.desc];
  })));
const wonderEra = (w: WonderKey): number => { const t = techOf('wonders', w), p = politicsOf('wonders', w); return t ? TECHS[t].era : p ? POLITICS[p as keyof typeof POLITICS].era : 0; };
page('cities/wonders', 'cities', 'Wonders', 'star', `The ${keys(WONDERS).length} wonders, by era`, () =>
  h('Wonders', 'Each wonder can be built only once in the whole world: the first city to finish it gets it. A wonder takes a tile of its own, in the city or next to it.')
  + table(['Wonder', 'Era', 'Cost', 'Gives'], keys(WONDERS).sort((a, b) => wonderEra(a) - wonderEra(b)).map((w) => [guideLink(`cities/wonders/${w}`, WONDERS[w].name), ERAS[wonderEra(w)]!.name, String(WONDERS[w].cost), WONDERS[w].desc])));
for (const w of keys(WONDERS).sort((a, b) => wonderEra(a) - wonderEra(b))) {
  page(`cities/wonders/${w}`, 'cities/wonders', WONDERS[w].name, 'star', ERAS[wonderEra(w)]!.name, () =>
    ((SITE_MODELS as readonly string[]).includes(w) ? `<div class="gstage" data-stage="wonder" data-key="${w}"></div>` : '') + `<p class="lore">${WONDER_LORE[w]}</p>` + facts([['Era', ERAS[wonderEra(w)]!.name], ['Cost', `${WONDERS[w].cost} production`], ['From', from('wonders', w)], ['In the game', WONDERS[w].desc]]));
}

// ---- 5. workers ----
page('workers', null, 'Workers', 'prod', 'Improvements, roads, forts and the land itself', () => rules('workers')
  + h('Where each improvement can go', 'Each improvement needs a certain kind of land. The worker\'s panel lists every improvement its tile could take. Some are ready to build. Some need the land cleared first: order one and the worker clears the land, then builds. Some need a technology you do not have yet.'));
const standsOn: Record<ImprovementKey, string> = {
  farm: `${guideLink('land/grassland')} or ${guideLink('land/plains')}, flat or hills; a ${guideLink('land/floodplain', 'floodplain')}; an ${guideLink('land/oasis', 'oasis')}`,
  mine: `Hills of ${guideLink('land/plains')}, ${guideLink('land/tundra')} or ${guideLink('land/desert')}; on its resource, those lands flat as well`,
  quarry: `Flat ${guideLink('land/tundra')} or ${guideLink('land/desert')}; on its resource, plains too`,
  camp: `${guideLink('land/forest')} or ${guideLink('land/taiga')}, flat or hills; on its resource, any land`,
  wetland: `A ${guideLink('land/marsh', 'marsh')}, a ${guideLink('land/swamp', 'swamp')} or a ${guideLink('land/mangrove', 'mangrove')}, as it is. Draining the wetland removes it`,
  boats: 'Shallow sea and lakes, reefs and kelp; built by a worker afloat',
  pasture: 'Only on its resources, on the land as it is', plantation: 'Only on its resources, on the land as it is', well: 'Only on oil, on land or under the shallow sea',
};
for (const k of keys(IMPROVEMENTS)) {
  // (What it adds when first built: its first tech's.)
  const first = STAGE_TECHS(k)[0], adds = (TECHS[first!]?.effects ?? []).reduce((o, e) => (e.k === 'improvement' && e.imp === k ? addOut(o, e.o) : o), ZERO);
  page(`workers/${k}`, 'workers', IMPROVEMENTS[k].name, 'prod', yields(adds, true), () => facts([
    ['Adds', yields(adds, true)],
    ['Takes', `${IMPROVE_TURNS[k]} turns and one of the worker's improvements`],
    ['Stands on', standsOn[k]],
    ['First built with', tech(STAGE_TECHS(k)[0] ?? null)],
    ['Made better by', list(STAGE_TECHS(k).slice(1).map((t) => tech(t)))],
    ['Resources it works', list(RESOURCE_KEYS.filter((r) => RESOURCE_IMPROVEMENT[r] === k).map((r) => resLink(r)))],
  ]));
}

// ---- 6. yields ----
page('yields', null, 'Yields', 'gold', 'Food, production, gold, science, culture, faith, cohesion', () => rules('yields'));

// ---- 7. technologies ----
const unlocks = (t: TechKey): string => {
  const d = TECHS[t];
  return list([
    ...(d.units ?? []).map((u) => guideLink(`war/${u}`, U(u).name)), ...(d.buildings ?? []).map((b) => BUILDINGS[b].name),
    ...(d.wonders ?? []).map((w) => guideLink(`cities/wonders/${w}`, WONDERS[w].name)), ...(d.governments ?? []).map((g) => GOVERNMENTS[g].name),
    ...keys(LAND_STEPS).filter((s: LandStep) => LAND_STEPS[s].tech === t).map((s) => LAND_STEPS[s].name),
    ...RESOURCE_KEYS.filter((r) => (RESOURCES[r] as { reveal?: TechKey }).reveal === t).map((r) => `reveals ${resLink(r)}`),
    ...(d.effects ?? []).map(describe),
  ]);
};
page('techs', null, 'Technologies', 'science', `The ${keys(TECHS).length} technologies, era by era`, () => rules('research'));
ERAS.forEach((era, e) => {
  const of = keys(TECHS).filter((t) => TECHS[t].era === e);
  page(`techs/era${e}`, 'techs', `${era.name} era`, 'science', `${of.length} technologies`, () =>
    table(['Technology', 'Needs', 'Unlocks'], of.map((t) => [guideLink(`techs/${t}`, TECHS[t].name), list(TECHS[t].needs.map((n) => tech(n))), unlocks(t)])));
  for (const t of of) {
    page(`techs/${t}`, `techs/era${e}`, TECHS[t].name, 'science', era.name, () => facts([
      ['Era', guideLink(`techs/era${e}`, era.name)],
      ['Needs', list(TECHS[t].needs.map((n) => tech(n))) || 'nothing'],
      ['Unlocks', unlocks(t) || 'nothing of its own'],
      ['Leads to', list(keys(TECHS).filter((x) => TECHS[x].needs.includes(t)).map((x) => tech(x)))],
    ]));
  }
});

// ---- 8. the state ----
const fx = (effects: readonly Parameters<typeof describe>[0][] | undefined): string => (effects ?? []).map(describe).join(' · ');
page('state', null, 'The state', 'government', 'Politics, governments, policies and identity', () => rules('government') + rules('research', ['The trees']));
page('state/politics', 'state', 'Politics', 'government', `The second tree: ${keys(POLITICS).length} steps, paid for with cohesion`, () =>
  table(['Politics', 'Era', 'Needs', 'Opens'], keys(POLITICS).map((p) => {
    const d = POLITICS[p] as { name: string; era: number; needs: readonly (keyof typeof POLITICS)[]; policies?: readonly (keyof typeof POLICIES)[]; governments?: readonly (keyof typeof GOVERNMENTS)[]; buildings?: readonly BuildingKey[]; wonders?: readonly WonderKey[]; effects?: readonly Parameters<typeof describe>[0][] };
    return [d.name, ERAS[d.era]!.name, list(d.needs.map((n) => POLITICS[n].name)), list([...(d.governments ?? []).map((g) => GOVERNMENTS[g].name), ...(d.policies ?? []).map((x) => POLICIES[x].name), ...(d.buildings ?? []).map((b) => BUILDINGS[b].name), ...(d.wonders ?? []).map((w) => guideLink(`cities/wonders/${w}`, WONDERS[w].name)), ...(d.effects ?? []).map(describe)])];
  })));
page('state/governments', 'state', 'Governments', 'government', `The ${keys(GOVERNMENTS).length} governments and their policy slots`, () =>
  table(['Government', 'From', 'Military', 'Economic', 'Social', 'Wildcard', 'Gives'], keys(GOVERNMENTS).map((g) => {
    const d = GOVERNMENTS[g];
    return [d.name, from('governments', g), String(d.slots.military), String(d.slots.economic), String(d.slots.social), String(d.slots.wildcard), fx(d.effects) || 'no bonus'];
  })));
page('state/policies', 'state', 'Policies', 'government', `The ${keys(POLICIES).length} policies, by kind`, () =>
  (['military', 'economic', 'social'] as const).map((kind) => `<h4>${kind[0]!.toUpperCase()}${kind.slice(1)}</h4>` + table(['Policy', 'From', 'Gives'], keys(POLICIES).filter((p) => POLICIES[p].kind === kind).map((p) => {
    const at = politicsOf('policies', p);
    return [POLICIES[p].name, at ? POLITICS[at as keyof typeof POLITICS].name : '', fx(POLICIES[p].effects)];
  }))).join(''));
page('state/identity', 'state', 'Identity', 'identity', `Ten paths and their ${TRAIT_KEYS.length} traits`, () => rules('identity')
  + PATH_KEYS.map((p) => `<h4>${PATHS[p].name} <small>against ${PATHS[PATHS[p].opposite].name}</small></h4><p>${PATHS[p].desc}</p>` + table(['Trait', 'From', 'Gives'], TRAIT_KEYS.filter((t) => TRAITS[t].path === p).map((t) => [TRAITS[t].name, ERAS[TRAITS[t].era]!.name, fx(TRAITS[t].effects) || (TRAITS[t].religion ? `Founds ${RELIGIONS[TRAITS[t].religion!].name}` : '')]))).join(''));

// ---- 9. religion ----
page('religion', null, 'Religion', 'religion', 'Faith in cities, missionaries, state religion', () => rules('religion')
  + h('The religions', 'A religion is founded by the first civilization that takes its faith as an identity trait.')
  + table(['Religion', 'Its temple', 'Its great house', 'Founded by the trait'], keys(RELIGIONS).map((r) => [RELIGIONS[r].name, RELIGIONS[r].temple, RELIGIONS[r].cathedral, TRAIT_KEYS.filter((t) => TRAITS[t].religion === r).map((t) => TRAITS[t].name).join(', ')])));

// ---- 10. units and war ----
const CLASS_NAME: Record<UnitClass, string> = {
  civilian: 'Civilians', recon: 'Scouts', melee: 'Melee', antiCav: 'Spears and pikes', gunline: 'Muskets and rifles', archer: 'Archers', mountedArcher: 'Mounted archers', gun: 'Crewed guns',
  engine: 'Siege engines', artillery: 'Artillery', cavalry: 'Cavalry', antiTank: 'Anti-tank', armor: 'Armour', warship: 'Warships', steamship: 'Steamships', gunship: 'Gunships',
  submarine: 'Submarines', carrier: 'Carriers', fighter: 'Fighters', bomber: 'Bombers', helicopter: 'Helicopters', antiAir: 'Anti-aircraft',
};
const unitRow = (u: UnitKey): string[] => {
  const d = U(u);
  return [guideLink(`war/${u}`, d.name), CLASS_NAME[UNIT_CLASS[u]], d.civilian ? '' : String(d.melee), d.rangedAtk ? `${d.rangedAtk}${(d.reach ?? 1) > 1 ? ` at ${d.reach}` : ''}` : '', String(d.mv), String(d.cost), tech(techOf('units', u))];
};
page('war', null, 'Units and war', 'spear', 'Battles, the sea, the air, and every unit', () => rules('combat'));
page('war/sea', 'war', 'The sea', 'carrier', 'Embarking, ports, docked ships, blockade', () => rules('sea'));
page('war/air', 'war', 'The air', 'bomb', 'Bases, fighters, bombers, anti-aircraft, nuclear weapons', () => rules('air'));
const GROUPS: readonly (readonly [string, string, IconKey, (u: UnitKey) => boolean])[] = [
  ['land', 'Land units', 'spear', (u) => !U(u).civilian && domainOf(U(u)) === 'land'],
  ['ships', 'Ships', 'carrier', (u) => !U(u).civilian && domainOf(U(u)) === 'sea'],
  ['aircraft', 'Aircraft and missiles', 'bomb', (u) => !U(u).civilian && domainOf(U(u)) === 'air'],
  ['civilians', 'Civilians', 'person', (u) => U(u).civilian === true],
];
for (const [g, name, icon, ok] of GROUPS) {
  const of = keys(UNITS).filter(ok);
  page(`war/${g}`, 'war', name, icon, `${of.length} units`, () => table(['Unit', 'Class', 'Strength', 'Shoots', 'Moves', 'Cost', 'From'], of.map(unitRow)));
  for (const u of of) {
    const d = U(u), next = UPGRADES[u], prev = keys(UPGRADES).find((x) => UPGRADES[x] === u);
    const against = ([['vsMounted', 'mounted units'], ['vsArmor', 'armour'], ['vsRanged', 'archers, guns and siege'], ['vsShips', 'ships'], ['vsAir', 'aircraft']] as const).filter(([f]) => d[f]).map(([f, w]) => `+${d[f]} against ${w}`);
    page(`war/${u}`, `war/${g}`, d.name, unitIcon(u), CLASS_NAME[UNIT_CLASS[u]], () => `<div class="gstage" data-stage="unit" data-key="${u}"></div>` + (d.desc ? `<p>${d.desc}</p>` : '') + facts([
      ['Class', CLASS_NAME[UNIT_CLASS[u]]],
      ['Strength', d.civilian ? '' : String(d.melee)],
      ['Shoots with', d.rangedAtk ? `${d.rangedAtk}, from ${d.reach ?? 1} ${(d.reach ?? 1) === 1 ? 'tile' : 'tiles'} away` : ''],
      ['Against aircraft', d.antiAir ? `${d.antiAir}, within ${d.aaRange ?? 1} tiles` : ''],
      ['Bonuses', list(against)],
      ['Moves', String(d.mv)],
      ['Cost', `${d.cost} production`],
      ['From', tech(techOf('units', u)) || 'the start'],
      ['Needs', d.needs ? resLink(d.needs) : ''],
      ['Upgrades from', prev ? guideLink(`war/${prev}`, U(prev).name) : ''],
      ['Upgrades to', next ? guideLink(`war/${next}`, U(next).name) : ''],
    ]));
  }
}

// ---- 11. diplomacy ----
page('diplomacy', null, 'Diplomacy', 'diplomacy', 'Regard, deals, borders, war and peace, the United Nations', () => rules('diplomacy'));
page('diplomacy/civs', 'diplomacy', 'Civilizations', 'flag', `The ${ARCH_CIVS.length} civilizations`, () =>
  h('Who is in the world', 'Every civilization plays by the same rules. They differ in where they start, in how their cities and people look, and in the identity they build during the game.')
  + `<p>${ARCH_CIVS.join(' · ')}</p>`);

// ---- 12. victory ----
page('victory', null, 'Victory', 'star', 'The four ways to win', () => rules('victory'));

// ---- reading the tree ----
// (Keys of the guide as it was, still asked for: the tutorials' and the sheets' own.)
const WAS: Record<string, string> = { combat: 'war', sea: 'war/sea', air: 'war/air', government: 'state', research: 'techs', identity: 'state/identity', boroughs: 'cities' };
export const GUIDE_ROOTS: readonly string[] = ROOTS;
export const guidePage = (key: string): GuidePage => PAGES.get(key) ?? PAGES.get(WAS[key] ?? '') ?? PAGES.get('turn')!;
/** A page's ancestors, the outermost first. */
export function guidePath(key: string): GuidePage[] {
  const out: GuidePage[] = [];
  for (let p: GuidePage | undefined = guidePage(key); p; p = p.parent ? PAGES.get(p.parent) : undefined) out.unshift(p);
  return out;
}
/** The pages whose name holds `q` (most 40), a page whose name begins with it first. */
export function guideFind(q: string): GuidePage[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  return [...PAGES.values()].filter((p) => p.name.toLowerCase().includes(s)).sort((a, b) => Number(b.name.toLowerCase().startsWith(s)) - Number(a.name.toLowerCase().startsWith(s)) || a.name.localeCompare(b.name)).slice(0, 40);
}
export const guideCount = (): number => PAGES.size;
