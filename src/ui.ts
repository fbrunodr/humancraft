import { unitDef, domainOf, buildDef, civAdjective, isUnitKey, isWonder, BUILDINGS, WONDERS, type BuildKey } from './rules.ts';
import { terrainName } from './terrain.ts';
import { type Part, HUMAN, BUILDABLE, PILLAGE_GOLD, UNITS_PER_SOURCE, VICTORIES, FORT_TURNS, FORT_DEFENSE, type Game, type City, type Unit } from './game.ts';
import type { Selection } from './render.ts';
import { canAssault, canShoot, type AttackMode } from './unitClasses.ts';
import { techDef } from './techs.ts';
import { politicsDef } from './politics.ts';
import { RELIGIONS, RELIGION_KEYS, type ReligionKey } from './religion.ts';
import { resourceDef, empireBonus } from './resources.ts';
import { OUTPUT_KEYS, isTown, BOROUGH_AT, POP_MAX, UNEMPLOYED_COHESION, LAND_STEPS, IMPROVEMENT_KEYS, clearingOf, stands, type ImprovementKey, type LandStep } from './cities.ts';
import { BIOMES as LANDS, featureDef, type BiomeKey as LandKey } from './terrain.ts';
const LAND_KEYS = Object.keys(LANDS) as LandKey[];
const kindName = (b: LandKey): string => LANDS[b].name;
import { icon, unitIcon, resourceIcon, YIELD_ICON, type IconKey } from './icons.ts';
import { inkOn } from './mapIcons.ts';
import { cityUpkeep, FREE_UNITS, UNIT_UPKEEP_PER } from './economy.ts';
import { total } from './effects.ts';
import { RESOURCE_IMPROVEMENT, RESOURCE_KEYS } from './resources.ts';
import {
  USE, FOCUSES, IMPROVEMENTS, ERAS, SPECIALISTS, SPECIALIST_KINDS, isFocusKey, specialistYield,
  type FocusKey, type GrowthKind, type GrowthOption, type Output, type BuildingKey, type SpecialistKind, type WonderKey,
} from './cities.ts';

export type Action =
  | { type: 'found' }
  | { type: 'improve'; k?: ImprovementKey }
  | { type: 'clear'; step?: LandStep }
  | { type: 'stop' }
  | { type: 'road' }
  | { type: 'fort' }
  | { type: 'preach' }
  | { type: 'fortify' }
  | { type: 'wake' }
  | { type: 'skip' }
  | { type: 'disband' }
  | { type: 'upgrade' }
  | { type: 'pillage' }
  | { type: 'raze' }
  | { type: 'build'; key: BuildKey | null }
  | { type: 'specialist'; specialist: SpecialistKind }
  | { type: 'unspecialist'; specialist: SpecialistKind }
  | { type: 'governorPlace' }
  | { type: 'focus'; focus: FocusKey }
  | { type: 'missionary'; religion: ReligionKey }
  | { type: 'buy'; currency: 'gold' | 'faith' }
  | { type: 'selectUnit'; id: number }
  | { type: 'selectCity'; id: number }
  | { type: 'endTurn' }
  | { type: 'next' };

// What the map shows for the selected city: where a citizen can go
// ('rural'; a specialist is placed from the panel). `{ wonder }`: picking the mountain of a wonder to start.
export type Placing = GrowthKind | 'borough' | { readonly wonder: WonderKey } | null;
export const wonderPicked = (p: Placing): WonderKey | null => (p !== null && typeof p === 'object' ? p.wonder : null);

export function assertNever(x: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(x)}`);
}

const isBuildKey = (s: string): s is BuildKey => (BUILDABLE as string[]).includes(s);

// Buttons carry their action as data attributes; parse them back into a typed Action.
function parseAction(el: HTMLElement): Action | null {
  const type = el.dataset['act'];
  switch (type) {
    case 'improve': { const k = el.dataset['k']; return k !== undefined && (IMPROVEMENT_KEYS as readonly string[]).includes(k) ? { type, k: k as ImprovementKey } : { type }; }
    case 'clear': { const k = el.dataset['step']; return k !== undefined && k in LAND_STEPS ? { type, step: k as LandStep } : { type }; }
    case 'found': case 'stop': case 'road': case 'fort': case 'fortify': case 'wake': case 'skip': case 'disband': case 'endTurn': case 'next': case 'governorPlace': case 'pillage': case 'raze': case 'preach': case 'upgrade':
      return { type };
    case 'selectUnit': case 'selectCity': {
      const id = Number(el.dataset['id']);
      return Number.isInteger(id) ? { type, id } : null;
    }
    case 'missionary': {
      const r = el.dataset['religion'] ?? '';
      return (RELIGION_KEYS as readonly string[]).includes(r) ? { type, religion: r as ReligionKey } : null;
    }
    case 'buy': {
      const c = el.dataset['currency'];
      return c === 'gold' || c === 'faith' ? { type, currency: c } : null;
    }
    case 'specialist': case 'unspecialist': {
      const k = el.dataset['specialist'] ?? '';
      return (SPECIALIST_KINDS as readonly string[]).includes(k) ? { type, specialist: k as SpecialistKind } : null;
    }
    case 'focus': {
      const focus = el.dataset['focus'] ?? '';
      return isFocusKey(focus) ? { type, focus } : null;
    }
    case 'build': {
      const key = el.dataset['key'] ?? '';
      if (key === '') return { type, key: null };
      return isBuildKey(key) ? { type, key } : null;
    }
    default:
      return null;
  }
}

const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// A tooltip (data-tip): a title, and what it means under it.
export const tip = (title: string, sub = ''): string => `data-tip="${esc(`<b>${title}</b>${sub ? `<small>${sub}</small>` : ''}`)}"`;
// Each yield: its class (a colour key, game.css) and name.
const YIELDS: Record<keyof Output, [string, string]> = {
  food: ['food', 'Food'], prod: ['prod', 'Production'], gold: ['gold', 'Gold'], science: ['sci', 'Science'], culture: ['cul', 'Culture'], faith: ['fai', 'Faith'], cohesion: ['coh', 'Cohesion'],
};
const yieldChip = (k: keyof Output, text: string) => `<span class="y ${YIELDS[k][0]}" ${tip(YIELDS[k][1])}>${icon(YIELD_ICON[k])}${text}</span>`;
// Food, production and gold always; the rest when nonzero.
export const outStr = (o: Output, sign = false) => OUTPUT_KEYS
  .filter((k) => k === 'food' || k === 'prod' || k === 'gold' || o[k] !== 0)
  .map((k) => yieldChip(k, sign ? signed(o[k]) : String(o[k]))).join('');
// A bonus: only what it adds.
export const bonusStr = (o: Output) => OUTPUT_KEYS.filter((k) => o[k] !== 0).map((k) => yieldChip(k, signed(o[k]))).join('');
const yieldStr = (food: number, prod: number, gold: number) => yieldChip('food', String(food)) + yieldChip('prod', String(prod)) + yieldChip('gold', String(gold));

export const specialistName = (k: SpecialistKind): string => SPECIALISTS[k].name;
export const optionName = (o: GrowthOption): string =>
  o.kind === 'rural' ? (o.improvement ? IMPROVEMENTS[o.improvement].name : 'Unimproved land') : specialistName(o.specialist);

// What the big button asks for next (main.ts decides): the turn's end once nothing is left.
export interface NextStep { readonly label: string; readonly sub: string; readonly ready: boolean }

// A news item's pictogram and tone, from what it says.
export function noticeLook(text: string): [IconKey, string] {
  if (/war|defeated|captured|destroyed|razed|siege|pillaged|struck|drove off|fallen|starving|nuclear|anti-aircraft|intercepted|empty/i.test(text)) return ['sword', 'war'];
  if (/^Researched|era\.$/.test(text)) return ['science', 'sci'];
  if (/known for|dopted|follows|borders|culture|founded [A-Z][a-z]+(ism|ity|am)\b/.test(text)) return ['culture', 'cul'];
  if (/grew/.test(text)) return ['person', 'good'];
  if (/[Ff]ounded/.test(text)) return ['flag', 'good'];
  if (/completed|built|drained/.test(text)) return ['hammer', 'good'];
  if (/[Tt]rade|peace|Met /.test(text)) return ['diplomacy', ''];
  return ['bell', ''];
}

// The interface's scale (game.css: zoom). The sheets and menus, which are read: whole on a window 1280 × 760 or
// larger, smaller in proportion on a smaller one, to four fifths at the least. What lies over the map as it is
// played (the bars, the trackers, the panels, the tips): HUD_SIZE of that, so the map keeps more of the screen,
// to three quarters at the least (its buttons are still to be hit).
const HUD_SIZE = 0.86;
let uiScale = 1; // (what lies over the map: the tips and the tile's card are placed by it)
const fitScale = (): void => {
  const fit = Math.min(1, innerWidth / 1280, innerHeight / 760);
  uiScale = Math.max(0.75, HUD_SIZE * fit);
  document.documentElement.style.setProperty('--ui', Math.max(0.8, fit).toFixed(3));
  document.documentElement.style.setProperty('--hud', uiScale.toFixed(3));
};
fitScale();
addEventListener('resize', fitScale);

const SHEET_BUTTONS: readonly [string, IconKey, string][] = [['government', 'government', 'Government'], ['cities', 'building', 'Cities'], ['diplomacy', 'diplomacy', 'Diplomacy']];

export class UI {
  private readonly game: Game;
  private readonly el = {
    hud: $('hud'), turn: $('turn'), yields: $('yields'), trackers: $('trackers'), notices: $('notices'), next: $('next'),
    military: $('military'), selection: $('selection'), cityside: $('cityside'), tile: $('tileinfo'), overlay: $('overlay'), tip: $('tip'),
  };
  // News: what was said since the player's turn began, less what they dismissed.
  private noticesFrom = 0;
  private readonly dismissed = new Set<number>();
  // The tile's tooltip follows the pointer, a moment after it settles on a tile.
  private pointer = { x: 0, y: 0, over: false };
  private tileShown = -1;
  private tileTimer = 0;
  // (What was last drawn in each box: redrawn only when it changed, so a button under the pointer is not replaced mid-click.)
  private readonly drawn = new Map<HTMLElement, string>();
  // The military panel (a list of the civ's units, beside the map): open or not, and its order.
  private militaryOpen = false;
  onMilitaryOpen: (() => void) | null = null;   // (main.ts: closes the sheet that is open)
  // Closes the military panel; whether it was open.
  closeMilitary(): boolean {
    if (!this.militaryOpen) return false;
    this.militaryOpen = false;
    this.renderMilitary();
    return true;
  }
  private militarySort: { by: 'unit' | 'health' | 'cost' | 'upkeep'; down: boolean } = { by: 'unit', down: false };

  constructor(game: Game, onAction: (a: Action) => void) {
    this.game = game;
    // (The military's button stands among them, after the cities': it opens a panel beside the map, not a sheet over it.)
    const sheetButton = ([k, ic, name]: (typeof SHEET_BUTTONS)[number]) => `<button data-sheet="${k}">${icon(ic)}<span>${name}</span></button>`;
    $('sheets').innerHTML = `${SHEET_BUTTONS.slice(0, 2).map(sheetButton).join('')}<button data-panel="military">${icon('shield')}<span>Military</span></button>${SHEET_BUTTONS.slice(2).map(sheetButton).join('')}<button class="iconly" data-sheet="guide" ${tip('Guide', 'How everything in the game works')}>${icon('book')}</button>`;
    $('menuBtn').innerHTML = icon('menu');
    document.body.addEventListener('click', (e) => {
      const from = e.target instanceof Element ? e.target : null;
      const note = from?.closest<HTMLElement>('[data-notice]');
      if (note) { for (const i of (note.dataset['notice'] ?? '').split(',')) this.dismissed.add(Number(i)); this.renderNotices(); return; }
      // (The military panel is one of the places to go, as the sheets are: opening it closes a sheet, opening a sheet closes it.)
      if (from?.closest('[data-panel="military"]')) { this.militaryOpen = !this.militaryOpen; if (this.militaryOpen) this.onMilitaryOpen?.(); this.renderMilitary(); return; }
      if (from?.closest('[data-sheet]')) this.closeMilitary();
      const order = from?.closest<HTMLElement>('[data-msort]')?.dataset['msort'];
      if (order === 'unit' || order === 'health' || order === 'cost' || order === 'upkeep') {
        this.militarySort = { by: order, down: this.militarySort.by === order ? !this.militarySort.down : order !== 'unit' };
        this.renderMilitary();
        return;
      }
      const target = from?.closest<HTMLElement>('[data-act]');
      if (!target || target.classList.contains('off')) return;
      const action = parseAction(target);
      if (action) { this.hideTip(); onAction(action); }
    });
    // Tooltips: anything with data-tip, shown under it (over it near the screen's foot).
    document.body.addEventListener('mouseover', (e) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null;
      if (!el) { this.hideTip(); return; }
      const box = this.el.tip;
      box.innerHTML = el.dataset['tip'] ?? '';
      box.classList.remove('hidden');
      // (Measured on the screen; placed in its own pixels, which the interface's scale shrinks.)
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), w = b.width, h = b.height;
      const below = r.bottom + 8 + h < innerHeight - 4;
      box.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) / uiScale}px`;
      box.style.top = `${(below ? r.bottom + 8 : r.top - h - 8) / uiScale}px`;
    });
    document.body.addEventListener('mousedown', () => this.hideTip());
    const canvas = $('c');
    addEventListener('pointermove', (e) => { this.pointer.x = e.clientX; this.pointer.y = e.clientY; this.pointer.over = e.target === canvas; this.placeTile(); });
    canvas.addEventListener('pointerleave', () => { this.pointer.over = false; this.placeTile(); });
    canvas.addEventListener('pointerdown', () => { this.tileShown = -2; this.placeTile(); });
  }

  private hideTip(): void { this.el.tip.classList.add('hidden'); }
  private set(box: HTMLElement, html: string): void {
    if (this.drawn.get(box) === html) return;
    this.drawn.set(box, html);
    box.innerHTML = html;
  }

  // The player's turn begins: the news starts afresh.
  newTurn(): void { this.noticesFrom = this.game.messages.length; this.dismissed.clear(); }

  render(sel: Selection, hover: number, next: NextStep, placing: Placing = null): void {
    const g = this.game;
    const me = g.players[HUMAN];
    this.set(this.el.turn, `<b>Turn ${g.turn}<small> / ${g.turnLimit}</small></b><small>${ERAS[me.era].name} era · ${g.score(HUMAN)} points</small>`);
    this.set(this.el.yields, this.empireHtml());
    this.set(this.el.trackers, this.trackersHtml());
    this.el.next.className = next.ready ? 'ready' : '';
    this.set(this.el.next, `${esc(next.label)}<small>${next.sub}</small>`);
    this.renderNotices();
    this.renderMilitary(sel);
    this.renderSelection(sel, placing);
    this.renderTile(sel, hover, placing);

    if (g.over) {
      this.el.overlay.classList.remove('hidden');
      const w = g.winner, who = w ? g.players[w.player]!.name : '';
      const told = !w ? 'Your civilization has fallen.'
        : w.how === 'conquest' ? (g.over === 'victory' ? `${g.capitalsToWin} of the ${g.players.length} first capitals are yours.` : `The ${esc(who)} hold ${g.capitalsToWin} of the ${g.players.length} first capitals.`)
        : w.how === 'science' ? (g.over === 'victory' ? 'Your people know all there is to know.' : `The ${esc(who)} were the first to know every technology.`)
        : g.over === 'victory' ? `Time is up, and yours is the greatest civilization: ${g.score(HUMAN)} points.` : `Time is up. The ${esc(who)} stand first with ${g.score(w.player)} points; you have ${g.score(HUMAN)}.`;
      this.set(this.el.overlay, `<div class="card"><h1>${g.over === 'victory' ? 'Victory' : 'Defeat'}</h1>
        <p>${w ? `<b>${VICTORIES[w.how].name}.</b> ` : ''}${told} (Turn ${g.turn})</p>
        <button id="go" class="primary" onclick="location.reload()">New game</button></div>`);
    }
  }

  private renderNotices(): void {
    const g = this.game;
    // (The same news several times over: once, with how often.)
    const items: { text: string; ids: number[] }[] = [];
    g.messages.forEach((m, i) => {
      if (i < this.noticesFrom || this.dismissed.has(i)) return;
      const same = items.find((x) => x.text === m.text);
      if (same) same.ids.push(i); else items.push({ text: m.text, ids: [i] });
    });
    this.set(this.el.notices, items.slice(-7).map(({ text, ids }) => {
      const [ic, cls] = noticeLook(text);
      return `<div class="notice ${cls}" data-notice="${ids.join(',')}" ${tip('Dismiss')}><span class="chip">${icon(ic)}</span><span>${esc(text)}${ids.length > 1 ? ` <small>×${ids.length}</small>` : ''}</span></div>`;
    }).join('')
      // (Two or more: one button for them all, those not shown too.)
      + (items.length > 1 ? `<button class="clear" data-notice="${items.flatMap((x) => x.ids).join(',')}">${icon('close')} Dismiss all</button>` : ''));
  }

  // The civ's accounts (last turn's, net of upkeep), each with what makes it
  // up; then its strategic resources and its luxuries.
  private empireHtml(): string {
    const g = this.game, p = g.players[HUMAN]!, l = p.ledger;
    const net = Math.round(l.income.gold + l.tithes + l.trade - l.cityUpkeep - l.unitUpkeep);
    // (Each opens its sheet: gold the economy, science research, cohesion politics, culture identity, faith religion.)
    const stat = (cls: string, ic: IconKey, value: string, delta: string, title: string, sub: string, neg = false, sheet = '') =>
      `<div class="stat ${cls} ${neg ? 'neg' : ''}" ${sheet ? `data-sheet="${sheet}"` : ''} ${tip(title, sub)}>${icon(ic)}<b>${value}</b>${delta ? `<small>${delta}</small>` : ''}</div>`;
    const lines = [`Cities ${signed(Math.round(l.income.gold))}`, l.tithes ? `Tithes ${signed(Math.round(l.tithes))}` : '', l.trade ? `Trade ${signed(Math.round(l.trade))}` : '',
      l.cityUpkeep ? `City upkeep −${l.cityUpkeep.toFixed(1)}` : '', l.unitUpkeep ? `Unit upkeep −${l.unitUpkeep.toFixed(1)}` : ''].filter(Boolean).join(' · ');
    const owned = g.ownedResources(HUMAN);
    const strategic = RESOURCE_KEYS.filter((k) => resourceDef(k).kind === 'strategic' && (owned.has(k) || g.resourceSources(HUMAN, k) > 0));
    const lux = g.luxuriesOf(HUMAN);
    return [
      stat('gold', 'gold', String(p.gold), `${signed(net)}`, 'Gold', `In the treasury; ${signed(net)} a turn. ${lines}${p.arrears > 0 ? `<br><span class="bad">In arrears: your cities make ${Math.round(100 * p.arrears)}% less production, science and culture</span>` : '. What you cannot pay, your cities lose in proportion'}. Click: economy`, net < 0 || p.arrears > 0, 'economy'),
      stat('sci', 'science', signed(l.income.science), '', 'Science', 'A turn, toward what you research. Click: research', false, 'research'),
      stat('coh', 'cohesion', signed(l.income.cohesion), '', 'Cohesion', 'A turn, toward your politics. Click: politics', false, 'politics'),
      stat('cul', 'culture', signed(l.income.culture), '', 'Culture', 'A turn, toward your identity\'s next trait. Click: identity', false, 'identity'),
      stat('fai', 'faith', String(p.faith), signed(l.income.faith), 'Faith', `In hand; ${signed(l.income.faith)} a turn. Buys what a city builds. Click: religion`, false, 'religion'),
      strategic.length || lux.length ? '<span class="sep"></span>' : '',
      ...strategic.map((k) => { const cap = UNITS_PER_SOURCE * g.resourceSources(HUMAN, k), used = g.resourceUsed(HUMAN, k);
        return `<span class="res" data-sheet="resources" ${tip(resourceDef(k).name, `${plural(g.resourceSources(HUMAN, k), 'source')}: each arms ${UNITS_PER_SOURCE} units that need it. ${used} of ${cap} in use. Click: resources`)}>${icon(resourceIcon(k))}${used}/${cap}</span>`; }),
      lux.length ? `<span class="res" data-sheet="resources" ${tip(plural(lux.length, 'luxury', 'luxuries'), `${lux.map((k) => resourceDef(k).name).join(', ')}. Click: resources`)}>${icon('gem')}${lux.length}</span>` : '',
    ].join('');
  }

  // The military panel: every unit of the civ, a row each (click: selected
  // and brought into view), with where it is, its health, the resource it
  // is armed with and what it costs to keep; over them, how many there are
  // and what they all cost. The fighting units, then the civilians.
  private lastSel: Selection = null;
  private renderMilitary(sel: Selection = this.lastSel): void {
    this.lastSel = sel;
    const box = this.el.military, g = this.game, p = g.players[HUMAN]!;
    document.querySelector('#sheets [data-panel="military"]')?.classList.toggle('active', this.militaryOpen);
    document.body.classList.toggle('military', this.militaryOpen);
    box.classList.toggle('hidden', !this.militaryOpen);
    if (!this.militaryOpen) { this.set(box, ''); return; }
    const mine = g.units.filter((u) => u.owner === HUMAN && !u.dead);
    const fighting = mine.filter((u) => !unitDef(u.type).civilian);
    const cities = g.cities.filter((c) => c.owner === HUMAN);
    // (Upkeep: game.ts upkeep, economy.ts unitUpkeep: the share of the fighting units that is not free pays.)
    const free = FREE_UNITS + cities.length + total(g.effectsOf(p), 'freeUnits');
    const paying = fighting.length > free ? (fighting.length - free) / fighting.length : 0;
    const upkeepOf = (u: Unit) => (unitDef(u.type).civilian ? 0 : (unitDef(u.type).cost / UNIT_UPKEEP_PER) * paying * g.inflation);
    const n1 = (x: number) => (Math.round(10 * x) / 10).toLocaleString();
    const where = (u: Unit): string => {
      const here = g.cityByTile.get(u.tile);
      if (here) return `in ${esc(here.name)}`;
      const near = cities.reduce<City | null>((a, c) => (!a || g.approxDist(u.tile, c.tile) < g.approxDist(u.tile, a.tile) ? c : a), null);
      return near ? `near ${esc(near.name)}` : 'afield';
    };
    const doing = (u: Unit): string => (u.work !== null ? 'working' : u.fortified ? (unitDef(u.type).civilian ? 'asleep' : 'fortified') : u.goal !== null ? 'on its way' : u.moves > 0 && !u.skipped ? 'awaits orders' : '');
    const { by, down } = this.militarySort;
    const key = (u: Unit): number | string => (by === 'health' ? u.hp : by === 'cost' ? unitDef(u.type).cost : by === 'upkeep' ? upkeepOf(u) : unitDef(u.type).name);
    const sorted = (us: readonly Unit[]) => [...us].sort((a, b) => {
      const x = key(a), y = key(b), d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return (down ? -d : d) || a.id - b.id;
    });
    const row = (u: Unit): string => {
      const d = unitDef(u.type), need = d.needs, up = upkeepOf(u), state = doing(u);
      const strength = [d.civilian ? '' : `strength ${d.melee}`, d.rangedAtk ? `ranged ${d.rangedAtk}` : ''].filter(Boolean).join(' · ');
      return `<tr class="${sel?.kind === 'unit' && sel.unit.id === u.id ? 'on' : ''}" data-act="selectUnit" data-id="${u.id}" ${tip(esc(d.name), `${strength || 'A civilian'}${need ? ` · armed with ${resourceDef(need).name}` : ''}. Click: go to it`)}>
        <td>${icon(unitIcon(u.type))}</td><td><b>${esc(d.name)}</b><small>${where(u)}${state ? ` · ${state}` : ''}</small></td>
        <td><div class="hp ${u.hp < 35 ? 'low' : u.hp < 70 ? 'mid' : ''}"><i style="width:${Math.max(0, Math.min(100, u.hp))}%"></i></div><small>${Math.round(u.hp)}</small></td>
        <td class="num">${need ? icon(resourceIcon(need)) : ''}</td><td class="num">${d.cost}</td><td class="num">${up > 0.04 ? `−${n1(up)}` : '—'}</td></tr>`;
    };
    const head = (k: 'unit' | 'health' | 'cost' | 'upkeep', label: string, cls = '') => `<th class="${cls} ${by === k ? 'by' : ''}" data-msort="${k}">${label}${by === k ? `<i>${down ? '▼' : '▲'}</i>` : ''}</th>`;
    const table = (us: readonly Unit[]) => `<table><tr><th></th>${head('unit', 'Unit')}${head('health', 'Health')}<th class="num" ${tip('Armed with', 'The strategic resource the unit needs')}>Needs</th>${head('cost', 'Cost', 'num')}${head('upkeep', 'Upkeep', 'num')}</tr>${sorted(us).map(row).join('')}</table>`;
    const civilians = mine.filter((u) => unitDef(u.type).civilian);
    const armed = RESOURCE_KEYS.filter((k) => resourceDef(k).kind === 'strategic' && g.resourceUsed(HUMAN, k) > 0)
      .map((k) => `<span class="res" data-sheet="resources" ${tip(resourceDef(k).name, 'Units armed with it, of those its sources can arm. Click: resources')}>${icon(resourceIcon(k))}${g.resourceUsed(HUMAN, k)}/${UNITS_PER_SOURCE * g.resourceSources(HUMAN, k)}</span>`).join('');
    this.set(box, `<div class="mhead"><h3>Military</h3><button data-panel="military" ${tip('Close')}>${icon('close')}</button></div>
      <div class="msum"><span><b>${fighting.length}</b> fighting ${fighting.length === 1 ? 'unit' : 'units'}</span><span ${tip('Upkeep', `${Math.min(free, fighting.length)} of them are kept for nothing (${FREE_UNITS} and one for each city). Click the gold for the accounts`)}><b>${p.ledger.unitUpkeep > 0.04 ? `−${n1(p.ledger.unitUpkeep)}` : '0'}</b> gold a turn</span>${armed}</div>
      <div class="mlist">${fighting.length ? table(fighting) : '<p>No fighting units.</p>'}
        ${civilians.length ? `<span class="label">Civilians</span>${table(civilians)}` : ''}</div>`);
  }

  // Its three advances, each opening its sheet: research and politics with
  // their progress (asking for a choice when none is made), identity with
  // the points toward its next trait.
  private trackersHtml(): string {
    const g = this.game, p = g.players[HUMAN]!, l = p.ledger;
    const track = (sheet: string, label: string, cls: string, ic: IconKey, name: string | null, progress: number, cost: number, rate: number, prompt: string) => {
      if (!name) return `<div class="tracker ${cls} prompt" data-sheet="${sheet}"><div class="ring">${icon(ic)}</div><div class="what"><span class="label">${label}</span><b>${prompt}</b></div></div>`;
      const turns = g.turnsTo(cost, progress, rate);
      return `<div class="tracker ${cls}" data-sheet="${sheet}"><div class="ring" style="--p:${Math.min(100, (100 * progress) / cost).toFixed(1)}">${icon(ic)}</div>
        <div class="what"><span class="label">${label}</span><b>${esc(name)}</b><small>${Number.isFinite(turns) ? plural(turns, 'turn') : 'no progress'} · ${Math.floor(progress)}/${cost}</small></div></div>`;
    };
    const tech = p.research ? techDef(p.research) : null, pol = p.studying ? politicsDef(p.studying) : null;
    const next = g.nextTraitCost(p), ready = p.identityPoints >= next;
    return [
      track('research', 'Research', 'sci', 'science', tech?.name ?? null, p.research ? (p.techProgress[p.research] ?? 0) : 0, tech && p.research ? g.techCost(p.research) : 1, l.income.science, 'Choose research'),
      track('politics', 'Politics', 'coh', 'politics', pol?.name ?? null, p.studying ? (p.politicsProgress[p.studying] ?? 0) : 0, pol && p.studying ? g.politicsCost(p.studying) : 1, l.income.cohesion, 'Choose politics'),
      track('identity', 'Identity', 'cul', 'identity', ready ? null : 'Next trait', p.identityPoints, next, l.income.culture, 'Adopt a trait'),
    ].join('');
  }

  private renderSelection(sel: Selection, placing: Placing): void {
    const box = this.el.selection, side = this.el.cityside;
    const city = sel?.kind === 'city' ? this.cityHtml(sel.city, placing) : null;
    side.classList.toggle('hidden', !city?.[1]);
    this.el.hud.classList.toggle('citymode', !!city?.[1]);
    if (city?.[1]) {
      const scroll = side.querySelector('.plist')?.scrollTop ?? 0;
      this.set(side, city[1]);
      const list = side.querySelector('.plist');
      if (list) list.scrollTop = scroll;
    }
    if (!sel || sel.kind === 'tile') { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    this.set(box, sel.kind === 'unit' ? this.unitHtml(sel.unit) : city![0]);
  }

  private unitHtml(u: Unit): string {
    const g = this.game;
    const T = unitDef(u.type);
    const mine = u.owner === HUMAN, owner = g.players[u.owner]!;
    // An order: a round button, its pictogram, its key; greyed with the reason when it cannot be given.
    const order = (act: string, ic: IconKey, title: string, sub: string, key = '', why: string | null = null, cls = '') =>
      `<button class="abtn ${cls} ${why ? 'off' : ''}" data-act="${act}" ${tip(title, why ?? sub)} ${why ? 'aria-disabled="true"' : ''}>${icon(ic)}${key ? `<kbd>${key}</kbd>` : ''}</button>`;
    const orders: string[] = [];
    if (mine) {
      if (T.preaches) {
        const c = g.preachTarget(u), why = c ? g.preachBlock(u, c) : 'It must stand in a city or beside one.';
        const creed = u.religion ? RELIGIONS[u.religion].name : 'its religion';
        orders.push(order('preach', 'faith', c ? `Preach ${creed} in ${c.name}` : `Preach ${creed}`, c ? `${g.preachChance(u, c)} in 100 that ${creed} takes root there (a city holding fewer religions takes a new one more readily, and your own more readily than another's). The missionary is spent either way` : `Brings ${creed} to the city it stands in or beside`, 'V', why));
      }
      if (u.type === 'settler') {
        // (Its bill, before it exists: what a city here would cost a turn now.)
        const me = g.players[u.owner]!, cap = me.capital === null ? undefined : g.cityById.get(me.capital), mine = g.cities.filter((c) => c.owner === u.owner).length;
        const bill = cap ? cityUpkeep(Math.round(g.approxDist(u.tile, cap.tile)), mine, false, total(g.effectsOf(me), 'upkeep')) * g.inflation : 0;
        orders.push(order('found', 'flag', 'Found a city', cap ? `Here. It would cost ${bill.toFixed(1)} gold a turn in upkeep now (its distance from the capital, and your ${plural(mine, 'city', 'cities')}), more as it grows` : 'Here: your capital, which costs no upkeep',
          'B', g.canFoundCity(u.tile, u.owner) ? null : 'Too close to another city, or no ground for one'));
      }
      if (T.improves) {
        // (On its own tile: embarked, the water it floats on.) Every improvement the tile takes, each a button: built
        // at once, or after the clearings it names (one click orders them all), or greyed for the tech it lacks.
        const t = g.improveTarget(u) ?? u.tile, plans = g.plansAt(t, u.owner), built = g.builtAt(t);
        // (What it costs the worker, said of the worker: not how many improvements the tile could take.)
        const charge = `uses 1 of this worker's ${u.charges} builds left`;
        // (Shown ready ones first; I is the one a worker takes unasked: the first plan.)
        const first = plans.find((q) => g.improveBlock(u, t, false, q.k) === null) ?? plans[0];
        [...plans].sort((x, y) => x.steps.length - y.steps.length).forEach((p) => {
          const i = p === first ? 0 : 1;
          const why = g.improveBlock(u, t, false, p.k), mend = built === p.k && g.pillaged[t]! > 0, name = IMPROVEMENTS[p.k].name;
          const before = p.steps.map((c) => LAND_STEPS[c].name.toLowerCase()).join(', then ');
          const sub = mend ? `${plural(g.improveTurns(t, u.owner, p.k), 'turn')} · free` : `${p.steps.length ? `First ${before}. ` : ''}${plural(g.improveTurns(t, u.owner, p.k), 'turn')} in all · ${charge}. Worked, the tile gives ${outStr(g.planYield(t, u.owner, p))}`;
          orders.push(`<button class="abtn wide ${why ? 'off' : p.steps.length ? 'later' : ''}" data-act="improve" data-k="${p.k}" ${tip(`${mend ? 'Repair the' : 'Build a'} ${name.toLowerCase()}`, why ?? sub)} ${why ? 'aria-disabled="true"' : ''}>${icon('hammer')}${name}${i === 0 ? '<kbd>I</kbd>' : ''}</button>`);
        });
        if (!plans.length) orders.push(order('improve', 'hammer', 'Improve the land', '', 'I', 'Nothing to build here.'));
        // (The land itself: its next clearing, and what builds it back up, each with what it turns the tile into.)
        for (const step of g.landSteps(u.tile)) {
          const d = LAND_STEPS[step], pay = d.pay.prod + d.pay.food;
          const from = g.feature[u.tile] ? featureDef(g.feature[u.tile]!).name : kindName(g.biome[u.tile]!);
          const to = step === 'replant' ? LANDS[LAND_KEYS[g.cutFrom[u.tile]! - 1]!].name : step === 'irrigate' ? 'Grassland' : kindName(clearingOf(g.terrainAt(u.tile))!.land.biome);
          const turns = g.clearStep[u.tile] === Object.keys(LAND_STEPS).indexOf(step) + 1 && g.clearLeft[u.tile] ? g.clearLeft[u.tile]! : d.turns;
          // (What stands there and could not stand on the new land is lost with it.)
          const built = g.builtAt(u.tile), after = step === 'replant' || step === 'irrigate' ? null : clearingOf(g.terrainAt(u.tile))?.land ?? null, res = g.resourceFor(u.tile, u.owner);
          const lost = built && after && !stands(built, after, res ? RESOURCE_IMPROVEMENT[res] : null) ? `. Its ${IMPROVEMENTS[built].name.toLowerCase()} is lost` : '';
          const sub = `${plural(turns, 'turn')} · ${d.gold ? `${d.gold} gold` : 'free'}. The ${from} becomes ${to}${lost}${pay ? `; your nearest city takes ${d.pay.prod ? `${d.pay.prod} production` : `${d.pay.food} food`}` : ''}`;
          orders.push(order('clear', step === 'irrigate' ? 'drop' : step === 'replant' ? 'tree' : 'axe', d.name, sub, step === g.clearingAt(u.tile) ? 'X' : '', g.stepBlock(u, step)).replace('data-act="clear"', `data-act="clear" data-step="${step}"`));
        }
        orders.push(order('fort', 'fort', 'Build a fort', `${plural(FORT_TURNS, 'turn')} · uses 1 of this worker's ${u.charges} builds left. A unit in it defends with +${FORT_DEFENSE} strength, (a city's walls give more). It stands in the tile's improvement's place: the tile has one or the other`, 'O', g.fortBlock(u)));
        orders.push(order('road', 'road', 'Lay a road', `${plural(g.roadTurns(u.tile), 'turn')} · free. Units move twice as far along roads; a city joined to the capital by road trades with it`, 'L', g.roadBlock(u)));
      }
      // (What it was told on an earlier turn can be taken back: its work left, its journey forgotten.)
      if (u.work !== null) orders.push(order('stop', 'stop', 'Stop work', 'It leaves this work and asks for orders again; what is done of it stays, for whoever takes it up'));
      else if (u.goal != null) orders.push(order('stop', 'stop', 'Stop', 'It forgets where it was going, and asks for orders again'));
      // (A civilian with nothing to do sleeps: it asks for nothing until woken, or sent somewhere.)
      if (T.civilian && u.work === null) orders.push(u.fortified ? order('wake', 'bell', 'Wake', 'Ask for orders again') : order('fortify', 'hourglass', 'Sleep', 'It asks for no orders until woken or sent somewhere', 'F'));
      if (!T.civilian) {
        orders.push(u.fortified ? order('wake', 'bell', 'Wake', 'Stand ready for orders again') : order('fortify', 'shield', 'Fortify', 'Hold this tile: stronger in defence, until woken', 'F'));
        const to = g.upgradeTarget(u);
        if (to) orders.push(order('upgrade', 'up', `Upgrade to ${unitDef(to).name}`, `${g.upgradeCost(u, to)} gold`, '', g.canUpgrade(u) ? null : `In your own territory, with moves left and ${g.upgradeCost(u, to)} gold`));
        if (g.canPillage(u)) orders.push(order('pillage', 'fire', 'Pillage', `Burn this enemy tile: it yields nothing until repaired; you take ${PILLAGE_GOLD} gold`, 'P'));
      }
      orders.push(order('skip', 'skip', 'Skip this turn', 'It will ask again next turn', '␣'), order('disband', 'close', 'Disband', 'The unit is gone for good', '', null, 'danger'));
    }
    const status = u.work !== null ? (u.job === 'clear' ? `${u.step ? LAND_STEPS[u.step].doing : 'Working the land'}: ${plural(g.clearLeft[u.work] || 1, 'turn')} left${u.plan ? `, then a ${IMPROVEMENTS[u.plan].name.toLowerCase()}` : ''}` : u.job === 'road' ? `Laying a road: ${plural(g.roadTurns(u.work), 'turn')} left` : u.job === 'fort' ? `Building a fort: ${plural(g.fortLeft[u.work] || FORT_TURNS, 'turn')} left`
      : `${u.job === 'repair' ? 'Repairing' : 'Building'} ${(() => { const k = u.job === 'repair' ? g.builtAt(u.work) : IMPROVEMENT_KEYS[g.underway[u.work]!] ?? null; return k ? `a ${IMPROVEMENTS[k].name.toLowerCase()}` : ''; })()}: ${plural(g.improveTurns(u.work, u.owner), 'turn')} left`)
      : u.fortified ? (T.civilian ? 'Asleep' : 'Fortified') : u.goal != null ? 'On its way' : '';
    const stat = (ic: IconKey, value: string, title: string, sub = '') => `<span class="chipstat" ${tip(title, sub)}>${icon(ic)}${value}</span>`;
    const stats = [
      stat('moves', `${u.moves}/${g.maxMoves(u.type, u.owner)}`, 'Moves', 'Left this turn, of its most'),
      T.improves ? stat('hammer', String(u.charges), 'Builds left', 'This worker can still build this many improvements. Clearing land, roads and repairs are free, as often as wanted') : '',
      T.civilian ? '' : stat('sword', String(T.melee), 'Strength', domainOf(T) === 'air' ? 'In the air: against fighters and anti-aircraft fire' : 'Closing in, and defending against anything'),
      T.rangedAtk ? stat('arrow', `${T.rangedAtk}${(T.reach ?? 1) > 1 ? ` <small>reach ${T.reach}</small>` : ''}`, 'Ranged strength', 'Firing from a distance, unanswered') : '',
      T.antiAir ? stat('shield', `${T.antiAir} <small>within ${T.aaRange ?? 1}</small>`, 'Anti-air strength', 'Its fire on enemy aircraft flying near') : '',
    ].join('');
    return `<div class="unitcard" style="--civ:${owner.color};--on:${inkOn(owner.color)}">
      <div class="portrait ${T.civilian ? 'civilian' : ''}">${icon(unitIcon(u.type))}</div>
      <div class="uhead"><div class="row"><h3>${esc(T.name)}</h3><small>${esc(owner.name)}</small></div>
        <div class="meter ${u.hp > 60 ? '' : u.hp > 30 ? 'mid' : 'low'}"><i style="width:${Math.max(0, u.hp)}%"></i></div><small>${u.hp} / 100 health</small></div>
      <div class="ustats">${stats}</div>
      ${status ? `<div class="status">${status}</div>` : ''}
      ${T.desc ? `<div class="desc">${esc(T.desc)}</div>` : ''}
      ${mine ? `<div class="desc">Right-click a tile to move or attack${canShoot(u.type) && canAssault(u.type) ? ' (it shoots; Shift + right-click closes in instead)' : ''}.</div>` : ''}
      ${orders.length ? `<div class="actions">${orders.join('')}</div>` : ''}</div>`;
  }

  // A city: its accounts (the selection's panel) and, its owner's, what it
  // builds (the panel on the right).
  private cityHtml(c: City, placing: Placing): [string, string] {
    const g = this.game;
    const y = g.cityYields(c);
    const mine = c.owner === HUMAN, p = g.players[c.owner]!, capital = p.capital === c.id;
    const cost = g.growthCostOf(c, c.pop);
    const grow = c.pop >= POP_MAX ? 'as large as a city grows' : g.toPlace(c) ? 'a citizen waits to be placed'
      : y.surplus > 0 ? `grows in ${plural(Math.ceil((cost - c.food) / y.surplus), 'turn')}` : y.surplus < 0 ? '<span class="bad">starving</span>' : 'not growing';
    const specialists = g.specialistCount(c);
    const rural = g.cityTiles(c, USE.rural).length;
    let place = '';
    const pickW = wonderPicked(placing);
    if (mine && pickW) {
      place = `<div class="place"><b>Where will the ${esc(WONDERS[pickW].name)} stand?</b> <small>${esc(WONDERS[pickW].desc)} Click a highlighted tile · <kbd>Esc</kbd> cancels</small></div>`;
    } else if (mine && placing === 'borough') {
      place = `<div class="place"><b>${esc(c.name)} spreads</b> <small>onto one of the ${plural(g.boroughSpots(c).length, 'highlighted tile')}: the town works that land with no farm or mine on it, and opens the land behind it</small>
        <div class="buttons"><button data-act="governorPlace" ${tip('Governor', 'Founds it where it opens the best land')}>Governor</button></div></div>`;
    } else if (mine && g.toPlace(c)) {
      const opts = g.growthOptions(c);
      const free = opts.filter((o) => o.kind === 'rural').length;
      const specs = opts.flatMap((o) => (o.kind === 'specialist' ? [o.specialist] : []));
      // (The tiles it could work are lit on the map as it is: no button to ask for them.)
      const buttons = specs.map((k) => `<button data-act="specialist" data-specialist="${k}">${specialistName(k)} ${outStr(specialistYield(k), true)}</button>`).join('');
      place = `<div class="place"><b>Place a citizen</b> <small>${free ? `on one of the ${plural(free, 'highlighted tile')}` : 'no tile is free for it'}${specs.length ? ', or as a specialist' : ''} · <kbd>Esc</kbd> leaves it to the governor</small>
        <div class="buttons">${buttons}<button data-act="governorPlace" ${tip('Governor', 'Places it by the governor\'s focus')}>Governor</button></div></div>`;
    }
    const FOCUS_ICON: Record<FocusKey, IconKey | null> = { balanced: null, food: 'food', production: 'prod', gold: 'gold', science: 'science', culture: 'culture', faith: 'faith' };
    const focus = mine
      ? `<div class="sect"><span class="label">Governor's focus</span><div class="focus">${(Object.keys(FOCUSES) as FocusKey[]).map((k) =>
          `<button data-act="focus" data-focus="${k}" class="${c.focus === k ? 'active' : ''}">${FOCUS_ICON[k] ? icon(FOCUS_ICON[k]) : ''}${FOCUSES[k].name}</button>`).join('')}</div></div>`
      : '';
    // What holds it: its garrison (a city does not defend itself).
    const holder = g.bestDefender(c.tile, -1, 'melee');
    const garrison = `<div class="mrow">${icon('shield', holder ? '' : 'bad')}<div class="txt"><b>Garrison</b><span>${holder
      ? `${esc(unitDef(holder.type).name)} · strength ${g.cityStrength(c)}${g.walled(c) ? ' behind walls' : ''}`
      : '<span class="bad">none: any enemy can walk in</span>'}</span></div><div class="meter ${holder && holder.hp > 60 ? '' : holder && holder.hp > 30 ? 'mid' : 'low'}"><i style="width:${holder ? holder.hp : 0}%"></i></div></div>`;
    const meter = (ic: IconKey, cls: string, name: string, text: string, f: number) =>
      `<div class="mrow">${icon(ic, cls)}<div class="txt"><b>${name}</b><span>${text}</span></div><div class="meter ${cls}"><i style="width:${(100 * Math.min(1, Math.max(0, f))).toFixed(1)}%"></i></div></div>`;
    const facts = `<div class="facts">
      <span>Citizens</span><b>${rural} on the land${specialists ? ` · ${plural(specialists, 'specialist')}` : ''}${c.idle ? ` · <span class="bad">${c.idle} without work</span> <small>−${c.idle * UNEMPLOYED_COHESION} cohesion</small>` : ''}${mine && rural ? '<br><small>the gold tiles: click one to move its citizen</small>' : ''}</b>
      <span>Upkeep</span><b>${capital ? 'none (capital)' : `${g.upkeepOf(c).toFixed(1)} gold a turn${c.buildings.has('courthouse') ? ' · courthouse' : ''}`}</b>
      <span>Religions</span><b>${c.religions.size ? [...c.religions].map((r) => `<span class="creed" style="--c:${RELIGIONS[r].color}">${esc(RELIGIONS[r].name)}${g.players[c.owner]!.stateReligion === r ? ' <small>state</small>' : ''}</span>`).join(' ') : 'none'}</b>
      <span>Town</span><b>${(() => { const n = g.boroughs(c).length, next = BOROUGH_AT[n]; return `${plural(n + 1, 'tile')}${next !== undefined && g.boroughSpots(c).length ? ` · spreads at ${next} citizens` : ''}`; })()}</b></div>`;
    const more: string[] = [];
    // (A missionary of each religion the city holds, raised with faith.)
    if (mine) for (const r of c.religions) {
      const why = g.missionaryBlock(HUMAN, c, r);
      more.push(`<button data-act="missionary" data-religion="${r}" class="${why ? 'off' : ''}" ${tip(`Send a missionary of ${RELIGIONS[r].name}`, why ?? 'It goes where you send it and preaches in a city that does not hold its religion, yours or another\'s; it is spent whether the city takes it or not')}>${icon('faith')} ${esc(RELIGIONS[r].name)} <small>${g.missionaryCostOf(HUMAN)} faith</small></button>`);
    }
    if (mine && g.canRaze(c)) more.push(`<button data-act="raze" class="danger" ${tip(`Raze ${esc(c.name)}`, 'Burn the city down, a citizen a turn; ruins remain')}>${icon('fire')} Raze</button>`);
    const left = `<div class="cityhead" style="--civ:${p.color};--on:${inkOn(p.color)}"><div class="pop" ${tip('Citizens')}>${c.pop}</div>
        <div class="who"><h3>${capital ? icon('star') : ''}${esc(c.name)}</h3><small>${esc(p.name)}${capital ? ' · capital' : ''}${c.razing ? ' · <span class="bad">being razed</span>' : ''}</small></div></div>
      <div class="ybar">${OUTPUT_KEYS.map((k) => yieldChip(k, String(y[k]))).join('')}</div>
      ${meter('food', 'food', 'Growth', `${c.food}/${cost} · ${signed(y.surplus)} · ${grow}`, c.food / Math.max(1, cost))}
      ${garrison}
      ${place}
      ${focus}
      <div class="sect">${facts}</div>
      ${this.buildingsHtml(c)}
      ${more.length ? `<div class="buttons">${more.join('')}</div>` : ''}`;
    if (!mine) return [left, ''];

    // What it builds, and what it could.
    const turnsFor = (k: BuildKey) => Math.max(1, Math.ceil((g.costOf(k) - (c.building === k ? c.prod : 0)) / Math.max(1, y.prod)));
    let now = 'Wealth', sub = 'production becomes gold', frac = 0;
    if (c.building) {
      const item = buildDef(c.building);
      now = item.name;
      const cost = g.costOf(c.building);
      sub = `${plural(turnsFor(c.building), 'turn')} · ${Math.min(c.prod, cost)}/${cost}`;
      frac = c.prod / cost;
      if (isWonder(c.building) && c.wonderTile !== c.tile) sub += ' · on the marked tile';
    }
    const units = BUILDABLE.filter((k) => isUnitKey(k) && g.offers(c, k));
    const blds = BUILDABLE.filter((k) => !isUnitKey(k) && !isWonder(k) && g.canBuild(c, k));
    const wonders = BUILDABLE.filter((k) => isWonder(k) && g.canBuild(c, k));
    const row = (k: BuildKey) => {
      const d = buildDef(k);
      let ic: IconKey = 'building', note: string, cls = '';
      // (A unit the city can't raise now: shown, with why.)
      const why = isUnitKey(k) ? g.unitBlock(c, k) : null;
      if (isUnitKey(k) && why !== null) {
        return `<button class="prow" disabled ${tip(esc(d.name), esc(why))}>
        <span class="pic">${icon(unitIcon(k))}</span><span class="pn"><b>${esc(d.name)}</b><small class="warn">${esc(why.split(':')[0]!)}</small></span><span class="pt"></span></button>`;
      }
      if (isUnitKey(k)) {
        const U = unitDef(k);
        ic = unitIcon(k);
        note = U.civilian ? (U.desc ?? '') : `${icon('sword')} ${U.melee}${U.rangedAtk ? ` · ${icon('arrow')} ${U.rangedAtk}` : ''} · ${icon('moves')} ${U.mv}`;
      } else if (isWonder(k)) { ic = 'star'; cls = 'wonder'; note = bonusStr(WONDERS[k].yields) || esc(d.desc ?? ''); }
      else note = `${bonusStr(BUILDINGS[k].yields)}${buildingTag(k)}` || esc(d.desc ?? '');
      return `<button class="prow ${cls} ${c.building === k ? 'active' : ''}" data-act="build" data-key="${k}" ${tip(esc(d.name), `${esc(d.desc ?? '')}${d.desc ? ' · ' : ''}${g.costOf(k)} production`)}>
        <span class="pic">${icon(ic)}</span><span class="pn"><b>${esc(d.name)}</b><small>${note}</small></span><span class="pt">${turnsFor(k)} t</span></button>`;
    };
    const buyGold = g.buyCost(c, 'gold'), buyFaith = g.buyCost(c, 'faith');
    const buy = buyGold !== null || buyFaith !== null ? `<div class="buttons">${buyGold !== null ? `<button data-act="buy" data-currency="gold" ${p.gold >= buyGold ? '' : 'disabled'}>${icon('gold')} Buy <small>${buyGold} gold</small></button>` : ''}${buyFaith !== null ? `<button data-act="buy" data-currency="faith" ${p.faith >= buyFaith ? '' : 'disabled'} ${c.building && isUnitKey(c.building) ? tip('Raise it with faith', 'It will carry your faith, whatever this city follows') : ''}>${icon('faith')} Buy <small>${buyFaith} faith</small></button>` : ''}</div>` : '';
    const right = `<div class="phead"><h4>${esc(c.name)} is building</h4><div class="now"><b>${esc(now)}</b><small>${sub}</small></div>
        <div class="meter prod"><i style="width:${(100 * Math.min(1, frac)).toFixed(1)}%"></i></div>${buy}</div>
      <div class="plist">
        ${units.length ? `<h5>Units</h5>${units.map(row).join('')}` : ''}
        ${blds.length ? `<h5>Buildings</h5>${blds.map(row).join('')}` : ''}
        ${wonders.length ? `<h5>Wonders · one in the world</h5>${wonders.map(row).join('')}` : ''}
        <h5>Other</h5><button class="prow ${c.building ? '' : 'active'}" data-act="build" data-key="" ${tip('Wealth', 'The city builds nothing: its production becomes gold')}>
          <span class="pic">${icon('gold')}</span><span class="pn"><b>Wealth</b><small>production becomes gold</small></span><span class="pt"></span></button>
      </div>`;
    return [left, right];
  }

  // The city's wonders and buildings, then its specialists.
  private buildingsHtml(c: City): string {
    const g = this.game;
    const tags: string[] = [];
    for (const w of g.cityWonders(c)) tags.push(`<span class="tag wonder" ${tip(esc(WONDERS[w].name), esc(WONDERS[w].desc))}>${icon('star')}${esc(WONDERS[w].name)}</span>`);
    for (const b of c.buildings) tags.push(`<span class="tag" ${tip(esc(BUILDINGS[b].name), esc(BUILDINGS[b].desc))}>${esc(BUILDINGS[b].name)}</span>`);
    // (A specialist: a click takes one off its work, to be placed again. A list of their own, not among the buildings.)
    const people: string[] = [];
    for (const k of SPECIALIST_KINDS) if (c.specialists[k] > 0) people.push(c.owner === HUMAN
      ? `<button class="tag" data-act="unspecialist" data-specialist="${k}" ${tip(`Take a ${specialistName(k).toLowerCase()} off its work`, 'To place the citizen elsewhere')}>${icon('person')}${c.specialists[k]} ${specialistName(k).toLowerCase()}${c.specialists[k] > 1 ? 's' : ''} ${icon('close')}</button>`
      : `<span class="tag">${icon('person')}${c.specialists[k]} ${specialistName(k).toLowerCase()}${c.specialists[k] > 1 ? 's' : ''}</span>`);
    return (tags.length ? `<div class="sect"><span class="label">In the city</span><div class="tags">${tags.join('')}</div></div>` : '')
      + (people.length ? `<div class="sect"><span class="label">Specialists</span><div class="tags">${people.join('')}</div></div>` : '');
  }

  // The tile's tooltip, by the pointer: at once while a unit is selected or
  // something is being placed (the path, the fight, the yields matter
  // then), otherwise once the pointer has rested on the tile a moment.
  private placeTile(): void {
    const box = this.el.tile;
    const show = this.pointer.over && this.tileShown >= 0 && this.drawn.get(box) !== '';
    box.classList.toggle('hidden', !show);
    if (!show) return;
    const b = box.getBoundingClientRect(), w = b.width, h = b.height;
    const x = this.pointer.x + 22 + w > innerWidth - 8 ? this.pointer.x - 16 - w : this.pointer.x + 22;
    const y = Math.min(innerHeight - h - 8, this.pointer.y + 22);
    box.style.left = `${Math.max(8, x) / uiScale}px`;
    box.style.top = `${Math.max(52 * uiScale, y) / uiScale}px`;
  }

  private renderTile(sel: Selection, t: number, placing: Placing): void {
    const box = this.el.tile;
    const g = this.game;
    if (t < 0 || !g.explored[t]) { this.set(box, ''); clearTimeout(this.tileTimer); this.tileShown = -1; this.placeTile(); return; }
    const urgent = (sel?.kind === 'unit' && sel.unit.owner === HUMAN) || placing !== null;
    if (t !== this.tileShown) {
      clearTimeout(this.tileTimer);
      if (urgent) this.tileShown = t;
      else { this.tileShown = -1; this.tileTimer = window.setTimeout(() => { this.tileShown = t; this.placeTile(); }, 380); }
    }
    const y = g.tileYield(t);
    // (A mountain by what it is, a volcano or a glacier by its name: the land it rises from is nothing to the player.)
    const land = g.terrainAt(t), name = land.relief === 'mountains' ? (land.feature ? featureDef(land.feature).name : 'Mountains') : terrainName(land);
    const owner = g.ownerOf(t);
    const lines = [`<div class="tname"><span>${name}</span><span>${g.biome[t] === 'ocean' || g.relief[t] === 'mountains' ? '' : yieldStr(y.food, y.prod, y.gold)}</span></div>`];
    const tc = g.cityById.get(g.tileCity[t]);
    if (tc) {
      const u = g.use[t];
      const o = g.tileOutput(t);
      // (A town's tile or a wonder's grounds: what it gives its city. Open land: nothing said of it but what is built there, below.)
      const what = u === USE.center ? esc(tc.name) : u === USE.urban ? `Borough of ${esc(tc.name)}${g.pillaged[t] ? ' (burnt)' : ''}` : g.wondersAt(t).length ? `Wonder's grounds of ${esc(tc.name)}` : null;
      if (what) lines.push(`${what} ${outStr(o)}`);
    }
    const res = g.resourceFor(t, HUMAN);
    if (res) { const d = resourceDef(res); lines.push(`${icon(resourceIcon(res))} <b>${esc(d.name)}</b> <small>${d.kind}</small> ${outStr(d.yields, true)}${d.kind === 'luxury' ? `<br><small>First copy ${bonusStr(empireBonus(res, g.players[HUMAN]!.era))}</small>` : d.kind === 'strategic' ? '<br><small>Owned: needed for some units and buildings</small>' : ''}`); }
    // What is built on it: its improvement, whose it is, and what it adds (as that civ has learned to work it); one being built.
    if (tc && !isTown(g.use[t]) && !g.wondersAt(t).length) {
      const b = g.builtAt(t), k = IMPROVEMENT_KEYS[g.underway[t]!] ?? null;
      if (b) lines.push(`<b>${esc(civAdjective(g.players[tc.owner]!.name))} ${IMPROVEMENTS[b].name.toLowerCase()}</b>${g.pillaged[t] ? ' <small>pillaged</small>' : ''} ${g.pillaged[t] ? '' : outStr(g.improvementYield(t, HUMAN), true)}`);
      else if (k && g.underway[t] >= 0) lines.push(`<small>${IMPROVEMENTS[k].name} being built: ${g.improveTurns(t)} turns left</small>`);
    }
    if (tc && g.use[t] === USE.wild && !g.wondersAt(t).length && !g.reach(tc).includes(t)) lines.push(g.tilesWithin(tc.tile, 2).includes(t) ? '<small>Not next to the town yet: a borough beside it would open it</small>' : '<small>Beyond its citizens\' reach: held for its resources, not worked</small>');
    for (const w of g.wondersAt(t)) lines.push(`${icon('star')} <b>${esc(WONDERS[w].name)}</b> <small>${esc(WONDERS[w].desc)}</small>`);
    const site = g.cities.find((c) => c.wonderTile === t);
    if (site && site.building && isWonder(site.building)) lines.push(`<small>${esc(WONDERS[site.building].name)} under construction</small>`);
    const pickW = wonderPicked(placing);
    if (sel?.kind === 'city' && pickW && g.wonderSpots(sel.city, pickW).includes(t)) {
      lines.push(`<span class="warn">Click: build the ${esc(WONDERS[pickW].name)} here</span> ${outStr(WONDERS[pickW].yields, true)}`);
    } else if (placing && typeof placing === 'string' && sel?.kind === 'city') {
      const opts = g.growthOptions(sel.city).filter((o) => o.kind === 'rural' && o.tile === t);
      for (const o of opts) lines.push(`<span class="${o.kind === placing ? 'warn' : ''}">${o.kind === placing ? 'Click: ' : ''}${optionName(o)} ${outStr(g.optionYield(o), true)}</span>`);
    }
    // (No one enters a mountain: it has no cost to move into nor shelter to give. Its name is all its card says, as the deep ocean's.)
    if (!g.isWater(t) && land.relief !== 'mountains') {
      const def = g.defenseBonus(t);
      lines.push(`Move cost ${g.moveCost(t)}${def ? ` · Defence +${def}` : ''}`);
    }
    if (g.fort[t]) lines.push(`${icon('fort')} <b>Fort</b> <small>a unit in it defends with +${FORT_DEFENSE} strength</small>`);
    if (g.road[t]) lines.push(`${icon('road')} Road`);
    if (owner >= 0) lines.push(`<span class="swatch" style="background:${g.players[owner].color}"></span>Territory of the ${esc(g.players[owner].name)}`);
    if (g.visible[t]) {
      const units = g.unitsAt(t);
      if (units.length) lines.push(units.map((u) => `${icon(unitIcon(u.type))} ${esc(g.players[u.owner].name)} ${unitDef(u.type).name} <small>${u.hp} hp</small>`).join('<br>'));
    }
    if (sel?.kind === 'unit' && sel.unit.owner === HUMAN && t !== sel.unit.tile) {
      const u = sel.unit;
      const path = g.findPath(u, t);
      const blocker = g.isForeignBlocked(t, u.owner) ? (g.cityByTile.get(t)?.owner ?? g.unitsAt(t).find((v) => v.owner !== u.owner)?.owner) : undefined;
      if (blocker !== undefined) lines.push(`<span class="bad">At peace with the ${esc(g.players[blocker]!.name)}: declare war (Diplomacy) to attack</span>`);
      else if (!path && !(g.isEnemyOccupied(t, u.owner) && modeOf(g, u, t) === 'ranged' && g.fireReach(u).has(t))) lines.push('<span class="bad">Unreachable</span>');
      else if (g.isEnemyOccupied(t, u.owner) && g.attackBlockAt(u, t, modeOf(g, u, t)) !== null) {
        const mode = modeOf(g, u, t), d = g.bestDefender(t, u.owner, mode);
        const other = mode === 'ranged' ? 'melee' : 'ranged';
        const can = (other === 'melee' ? canAssault(u.type) : canShoot(u.type)) && !attackInput.swap && g.attackBlockAt(u, t, other) === null;
        lines.push(`<span class="bad">${unitDef(u.type).name} ${g.attackBlockAt(u, t, mode)}${d ? ` (${unitDef(d.type).name})` : ''}</span>${can ? ` <small>(Shift: ${other === 'melee' ? 'close in' : 'shoot'})</small>` : ''}`);
      } else if (g.isEnemyOccupied(t, u.owner)) {
        // (An aircraft: what guards the tile meets it first, as far as the player can see; it strikes with what is left of it.)
        const air = domainOf(unitDef(u.type)) === 'air' ? g.airForeseen(u, t) : null, through = air ? air.hp : u.hp;
        const mode = modeOf(g, u, t), pv = through > 0 ? g.combatPreview({ ...u, hp: through }, t, mode) : null;
        const city = g.cityByTile.get(t), how = air ? 'Air strike' : mode === 'ranged' ? 'Fire' : 'Assault';
        const cover = air ? air.by.map((x) => `<div class="warn">${icon(unitIcon(x.unit.type))} ${esc(g.players[x.unit.owner]!.name)} ${unitDef(x.unit.type).name} ${x.loses ? 'meets it' : 'fires on it'}: −${x.takes}${x.loses ? ` <small>(and loses ${x.loses})</small>` : ''}</div>`).join('') : '';
        const other = canShoot(u.type) && canAssault(u.type) ? ` <small>(Shift: ${mode === 'ranged' ? 'close in' : 'shoot'})</small>` : '';
        if (air && through <= 0) lines.push(`<span class="bad">${icon('arrow')} ${how}: shot down before it strikes</span>${cover}${foreseen(`Your ${unitDef(u.type).name}`, g.airStrength(u), [], u.hp, 0, [0, 0], false)}`);
        else lines.push(pv
          ? `<span class="warn">${icon(mode === 'ranged' ? 'arrow' : 'sword')} ${how}${mode === 'ranged' && !g.fireReach(u).has(t) ? ' — out of reach: it moves closer first' : ''}</span>${other}${cover}${
            foreseen(`Your ${unitDef(u.type).name}`, pv.atk, pv.atkParts, u.hp, air ? through : pv.foreseen.attacker, air ? [through, through] : pv.foreseen.attackerRange, mode === 'ranged' && through === u.hp)}${
            foreseen(`${g.players[pv.defender.owner]!.name} ${unitDef(pv.defender.type).name}`, pv.def, pv.defParts, pv.defender.hp, pv.foreseen.defender, pv.foreseen.defenderRange, false)}`
          : city ? '<span class="warn">No garrison: walk in and it is yours</span>' : '<span class="warn">Undefended — capture!</span>');
      } else if (path) lines.push(`${icon('moves')} ${plural(g.pathTurns(u, path), 'turn')} away`);
    }
    this.set(box, lines.map((l) => `<div>${l}</div>`).join(''));
    this.placeTile();
  }
}

// One side of a fight foreseen (game.ts combatPreview): its strength and what makes it up, and its health now, what
// the fight takes of it (dice equal) and what is left, with what the dice can make of that.
function foreseen(who: string, strength: number, parts: readonly Part[], hp: number, after: number, [lo, hi]: [number, number], safe: boolean): string {
  const why = parts.slice(1).map(([name, n]) => `${esc(name)} ${n > 0 ? '+' : '−'}${Math.abs(n)}`).join(' · ');
  const end = safe ? 'unharmed' : after > 0 ? `${hp} → <b>${after}</b>${lo === hi ? '' : ` <small>(${lo === 0 ? 'destroyed' : lo} to ${hi})</small>`}` : `${hp} → <b class="bad">destroyed</b>${hi > 0 ? ` <small>(or left with up to ${hi})</small>` : ''}`;
  return `<div class="fore"><div class="who"><b>${esc(who)}</b><span class="str">${strength}</span></div>${why ? `<small>${parts[0]![1]} · ${why}</small>` : ''}`
    + `<div class="meter hp"><i style="width:${after}%"></i><u style="left:${after}%;width:${hp - after}%"></u></div><div class="end">${end}</div></div>`;
}

// The player's attack orders: Shift held (main.ts) turns a unit's attack
// from its usual way (fire, if it can shoot) to the other.
export const attackInput = { swap: false };
// How `u` would attack `t` now, Shift held or not.
export function modeOf(g: Game, u: Unit, t: number): AttackMode {
  // (A unit that can shoot shoots whatever stands there, even where its fire cannot reach it, a garrison: the player
  // is told why, and that Shift closes in. It never closes in unasked.)
  const usual = canShoot(u.type) && g.bestDefender(t, u.owner, 'ranged') ? 'ranged' : g.attackModeFor(u, t);
  if (!attackInput.swap) return usual;
  const other: AttackMode = usual === 'ranged' ? 'melee' : 'ranged';
  return (other === 'melee' ? canAssault(u.type) : canShoot(u.type)) ? other : usual;
}

// A building's specialist slots, as a small tag in the build list.
function buildingTag(k: BuildingKey): string {
  const s = BUILDINGS[k].specialists;
  return s ? ` <small>${s.slots} ${SPECIALISTS[s.kind].name.toLowerCase()}${s.slots > 1 ? 's' : ''}</small>` : '';
}
