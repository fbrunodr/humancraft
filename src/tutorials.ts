// The tutorials: each a small prepared game and a handful of steps that
// walk the player through one system of it (main.ts shows the steps in a
// panel and moves on as each is done). A scene is built from the game's own
// rules (sandbox.ts), so what the player does in it is the real thing. Its
// rivals stand still unless said otherwise (`live`): nothing happens that
// the step in hand did not ask for. Each points at its topic of the guide
// (guide.ts) for the rest.
//
// They are also the quick way to see a late system at work (aircraft,
// anti-aircraft fire, a nuclear strike) without playing hours to reach it.
import { Game, HUMAN, SIEGE_VS_CITY, SIEGE_VS_UNITS, type City, type Unit } from './game.ts';
import type { GameEvent } from './gameLog.ts';
import { BOROUGH_AT, type EraIndex } from './cities.ts';
import type { UnitKey } from './rules.ts';
import { FAITH_KEYS, pathTraits, traitDef } from './identity.ts';
import type { ReligionKey } from './religion.ts';
import { foundCity, grow, setEra } from './sandbox.ts';

// A step: what the panel says, where the camera looks as it begins, and what ends it (the events of the game since it
// began, the game as it stands; none: the player says when, with Next).
export interface TutorialStep { readonly say: string; readonly look?: number | undefined; readonly until?: (g: Game, since: readonly GameEvent[]) => boolean }
export interface TutorialScene { readonly game: Game; readonly steps: readonly TutorialStep[] }
export interface Tutorial { readonly key: string; readonly name: string; readonly what: string; readonly guide: string; build(): TutorialScene }

const RIVAL = 1;
const mine = (kind: GameEvent['kind'], ok: (e: GameEvent) => boolean = () => true) => (_g: Game, since: readonly GameEvent[]): boolean => since.some((e) => e.kind === kind && e.player === HUMAN && ok(e));
const land = (g: Game, t: number): boolean => !g.isWater(t) && g.relief[t] !== 'mountains';

// A world with the player's capital founded where its settler began, no one else on the map, all of it known; the
// rivals passive (or playing on: `live`). `coast`: a start beside the shallow sea (a seed that has one).
function world(o: { era?: EraIndex; coast?: boolean; live?: boolean; found?: boolean } = {}): { g: Game; home: City | null; start: number } {
  for (const seed of [5, 7, 11, 13, 21, 34, 55, 89]) {
    const g = new Game({ size: 'small', seed, civ: 'Romans' });
    if (!o.live) for (const p of g.players) p.isHuman = true;
    const settler = g.units.find((u) => u.owner === HUMAN && u.type === 'settler')!;
    let start = settler.tile;
    if (o.coast) {
      const site = g.tilesWithin(start, 6).find((t) => g.canFoundCity(t, HUMAN) && g.tiles[t]!.neighbors.some((n) => g.biome[n] === 'shallowSea'));
      if (site === undefined) continue;
      start = site;
    }
    if (o.found === false) return { g, home: null, start };
    for (const u of [...g.units]) g.removeUnit(u);
    const home = foundCity(g, start, HUMAN);
    if (!home) continue;
    if (o.era !== undefined) for (const p of g.players) setEra(g, p.id, o.era);
    g.players[HUMAN]!.gold = 3000;
    // (A garrison: no city of the player's stands empty.)
    g.createUnit(o.era !== undefined && o.era >= 5 ? 'infantry' : 'warrior', HUMAN, start);
    g.explored.fill(1);
    return { g, home, start };
  }
  throw new Error('no world for a tutorial');
}
// A rival's city some way off the player's (between `near` and `far` tiles), the two civs having met.
function rivalCity(g: Game, home: City, near: number, far: number): City {
  const sites = g.tilesWithin(home.tile, far + 3).filter((t) => g.canFoundCity(t, RIVAL) && g.tileCity[t] === -1).sort((a, b) => Math.abs(g.approxDist(a, home.tile) - (near + far) / 2) - Math.abs(g.approxDist(b, home.tile) - (near + far) / 2));
  for (const t of sites) { const c = foundCity(g, t, RIVAL); if (c) { g.met[HUMAN]![RIVAL] = 1; g.met[RIVAL]![HUMAN] = 1; return c; } }
  throw new Error('no place for a rival city');
}
// A unit put exactly on a tile (createUnit would take the nearest free one).
function put(g: Game, type: UnitKey, owner: number, t: number): Unit { const u = g.createUnit(type, owner, t); return u; }
// The land tiles next to `from`, nearest `toward` first.
const toward = (g: Game, from: number, to: number): number[] => g.tiles[from]!.neighbors.filter((t) => land(g, t)).sort((a, b) => g.approxDist(a, to) - g.approxDist(b, to));
// (The scene set: its units fresh, all of it in sight, the notices of its making gone.)
const ready = (g: Game): void => { for (const u of g.units) u.moves = g.maxMoves(u.type, u.owner); g.seeAll = true; g.updateVisibility(); g.messages.splice(0); };

export const TUTORIALS: readonly Tutorial[] = [
  { key: 'first', name: 'Your first city', what: 'Found a city, set it to work, choose a research, end the turn', guide: 'turn', build() {
    const { g } = world({ found: false });
    const start = g.units.find((u) => u.owner === HUMAN && u.type === 'settler')!.tile;
    return { game: g, steps: [
      { say: 'You begin with a Settler and a Warrior. Click the Settler to select it, then found your city with the flag button in its panel (or press B).', look: start, until: (x) => x.cities.some((c) => c.owner === HUMAN) },
      { say: 'This is your capital. It owns the ring of tiles around it. Click the city, then choose what it builds from the list in its panel: a Warrior or a Worker is a good first choice.', until: (x) => x.cities.some((c) => c.owner === HUMAN && c.building !== null) },
      { say: 'The big button at the bottom right always says what the game still asks of you. It now asks for a research: click it and pick a technology from the list. The badges mark what each aim would choose.', until: (x) => x.players[HUMAN]!.research !== null },
      { say: 'It asks for politics next, in the same way: these unlock governments and policies. Pick one.', until: (x) => x.players[HUMAN]!.studying !== null },
      { say: 'Give your Warrior something to do: right-click a tile to send it there, or fortify it in the city. When the button reads End turn, click it (or press Enter).', until: (x) => x.turn > 1 },
      { say: 'Your city has made its yields, and the others have moved. Hover any tile to read what it gives, or press Y to see every tile\'s yields at once. That is the whole rhythm of the game; the Guide (the book, top right) explains each system.' },
    ] };
  } },
  { key: 'land', name: 'Citizens, boroughs and workers', what: 'Place a citizen, spread the town, improve the land', guide: 'cities', build() {
    const { g, home } = world({ era: 0 });
    const c = home!;
    grow(g, c, BOROUGH_AT[0]! - 2);
    c.pop++; c.idle++; // (one more, for the player to place)
    const spot = toward(g, c.tile, c.tile).find((t) => g.tileCity[t] === c.id && g.builtAt(t) === null && g.improvementAt(t, HUMAN) !== null) ?? toward(g, c.tile, c.tile)[0]!;
    put(g, 'worker', HUMAN, spot);
    ready(g);
    return { game: g, steps: [
      { say: 'This city has a citizen with no work. Click the city: the tiles a citizen can work are highlighted. Click one to put the citizen there.', look: c.tile, until: (x) => x.cityById.get(c.id)!.idle === 0 || !x.toPlace(c) },
      { say: `The city now has ${BOROUGH_AT[0]} citizens, enough to spread its town. The highlighted tiles next to the center can take a borough: hover one to see the land it would open, then click it.`, look: c.tile, until: mine('boroughFounded') },
      { say: 'The borough took every free tile beside it: look at the border. This is the only way a city gains land. Citizens work tiles next to the town, so each borough opens new land to them.' },
      { say: 'Now the Worker. Select it, move it onto an unimproved tile of yours if it is not on one, and give it the Improve order in its panel. It builds what that land takes: a farm, a mine, a pasture.', until: mine('improve') },
      { say: 'The work takes a few turns: end the turn until it is done. A worker builds three improvements, then goes on laying roads and repairing. Press Y to watch the tile\'s yield rise once the improvement stands.', until: (x) => x.turn > 3 },
    ] };
  } },
  { key: 'battle', name: 'Battles and taking a city', what: 'Shoot, close in, break a garrison with a siege engine, walk in', guide: 'combat', build() {
    const { g, home } = world({ era: 1 });
    const foe = rivalCity(g, home!, 4, 5);
    g.declareWar(HUMAN, RIVAL);
    put(g, 'spearman', RIVAL, foe.tile);
    // (The Warrior on open ground if there is any beside the city: the first fight shown is one between bare strengths.)
    const front = toward(g, foe.tile, home!.tile).sort((a, b) => g.defenseBonus(a) - g.defenseBonus(b));
    const field = put(g, 'warrior', RIVAL, front[0]!);
    const camp = g.tilesWithin(front[0]!, 2).filter((t) => land(g, t) && g.approxDist(t, foe.tile) >= 2 && g.approxDist(t, foe.tile) <= 3.2 && !g.unitsAt(t).length).sort((a, b) => g.approxDist(a, front[0]!) - g.approxDist(b, front[0]!));
    const archer = put(g, 'archer', HUMAN, camp[0]!);
    put(g, 'swordsman', HUMAN, camp[1] ?? camp[0]!);
    put(g, 'catapult', HUMAN, camp[2] ?? camp[0]!);
    ready(g);
    return { game: g, steps: [
      { say: 'You are at war. An enemy Warrior stands outside its city. Select your Archer and point at the Warrior: the card shows both strengths and what the volley will leave it with. Right-click to shoot: an archer fires from where it stands and takes nothing back.', look: archer.tile, until: mine('attack', (e) => e.data['unit'] === 'archer') },
      { say: 'Now close in. Select your Swordsman and right-click the same Warrior: hand to hand both sides take losses, and the winner takes the tile.', look: field.tile, until: (x) => field.dead || x.turn > 4 },
      { say: 'The city is held by a garrison. Arrows do not reach it: select the Archer and hover the city to see why. Only siege engines, ships and aircraft fire into a city.' },
      { say: `Move your Catapult within two tiles of the city and right-click the city. Against a garrison a siege engine has +${SIEGE_VS_CITY} strength; against troops in the field, ${SIEGE_VS_UNITS}. End turns and fire again until the garrison is gone.`, look: foe.tile, until: (x) => x.bestDefender(foe.tile, HUMAN, 'melee') === null },
      { say: 'Nothing holds the city now. Walk any land unit of yours into it to take it.', look: foe.tile, until: (x) => x.cityById.get(foe.id)?.owner === HUMAN },
      { say: 'The city is yours: keep it, or raze it from its panel. An empty city is anyone\'s who walks in, so leave a unit in every city you care about.' },
    ] };
  } },
  { key: 'sea', name: 'Ships and ports', what: 'Leave port, embark an army, fight at sea, see what a docked ship cannot do', guide: 'sea', build() {
    const { g, home } = world({ era: 1, coast: true });
    const c = home!;
    g.declareWar(HUMAN, RIVAL);
    const galley = put(g, 'trireme', HUMAN, c.tile);
    const beside = toward(g, c.tile, c.tile)[0]!;
    const army = put(g, 'swordsman', HUMAN, beside);
    const sea = g.tilesWithin(c.tile, 4).filter((t) => g.biome[t] === 'shallowSea' && g.approxDist(t, c.tile) >= 2.5);
    const raider = put(g, 'galley', RIVAL, sea[0] ?? g.tiles[c.tile]!.neighbors.find((n) => g.isWater(n))!);
    ready(g);
    return { game: g, steps: [
      { say: 'Your Trireme is docked in your city. Docked, a ship can only move: it neither attacks nor defends. Select it (click the city until the ship is selected) and right-click a water tile next to the city to put to sea.', look: c.tile, until: (x) => x.isWater(galley.tile) },
      { say: 'An enemy Galley is close. From the water your ship fights: right-click the Galley to ram and board it. If the turn is spent, end it and attack next turn.', look: raider.tile, until: (x) => raider.dead || galley.dead || x.turn > 5 },
      { say: 'Land units go to sea too. Select your Swordsman and right-click a water tile beside it: embarking ends its move, and embarked it defends with 17 less strength, so escort it.', look: army.tile, until: (x) => x.isEmbarked(army) || army.dead },
      { say: 'A city is a port when its center or any borough touches a lake or the shallow sea; only a port builds ships. Ships enter only your own towns. If an enemy held every water tile around this city, no new ship could leave it, or even be built: a blockade.' },
    ] };
  } },
  { key: 'air', name: 'Aircraft, anti-aircraft and the bomb', what: 'Strike with a bomber, meet flak and fighters, rebase, fire a missile, drop the bomb', guide: 'air', build() {
    const { g, home } = world({ era: 6 });
    const c = home!;
    const foe = rivalCity(g, c, 5, 6);
    g.declareWar(HUMAN, RIVAL);
    put(g, 'infantry', RIVAL, foe.tile);
    put(g, 'fighter', RIVAL, foe.tile);
    const guard = toward(g, foe.tile, c.tile)[0]!;
    put(g, 'antiAircraft', RIVAL, guard);
    // (A lone enemy on the far side, out of the guns' and the fighters' reach.)
    const lone = g.tilesWithin(c.tile, 3).filter((t) => land(g, t) && g.tileCity[t] !== c.id && g.approxDist(t, foe.tile) > 7.5 && g.approxDist(t, c.tile) >= 2).sort((a, b) => g.approxDist(b, foe.tile) - g.approxDist(a, foe.tile))[0]
      ?? g.tilesWithin(c.tile, 4).filter((t) => land(g, t) && g.tileCity[t] !== c.id).sort((a, b) => g.approxDist(b, foe.tile) - g.approxDist(a, foe.tile))[0]!;
    const target = put(g, 'infantry', RIVAL, lone);
    for (const k of ['bomber', 'jetFighter', 'guidedMissile', 'atomicBomb'] as const) put(g, k, HUMAN, c.tile);
    // (A second city of the player's, to rebase to.)
    const second = g.tilesWithin(c.tile, 6).filter((t) => g.canFoundCity(t, HUMAN) && g.tileCity[t] === -1 && g.approxDist(t, foe.tile) > 5).sort((a, b) => g.approxDist(a, c.tile) - g.approxDist(b, c.tile))[0];
    const base = second !== undefined ? foundCity(g, second, HUMAN) : null;
    ready(g);
    const air = (k: UnitKey) => (e: GameEvent): boolean => e.data['unit'] === k;
    return { game: g, steps: [
      { say: 'Aircraft stand in your cities and strike from there. Click your city until the Bomber is selected, then point at the lone enemy Infantry: the card shows what the bombs will do. Nothing answers a strike. Right-click to bomb it.', look: target.tile, until: mine('attack', air('bomber')) },
      { say: 'That tile had no cover. The enemy city has: an Anti-Aircraft Gun beside it and a Fighter based in it. End the turn, select the Bomber and point at the city without clicking. The tinted tiles are sky under the gun, and the card shows what its fire would do. What no card shows is fighters: the first aircraft to strike within an enemy fighter\'s range is met by it, before the guns, and a Bomber met by both does not come home. Send your Jet Fighter at the city first.', look: foe.tile, until: (_x, since) => since.some((e) => e.kind === 'intercept' && e.data['unit'] === 'fighter') },
      { say: 'The enemy Fighter rose to meet yours, and a fighter flies only once a turn. Now the Bomber meets only the gun. Guns fire on every aircraft, so it will be hurt as the card says, but it gets through. Right-click the city.', look: foe.tile, until: mine('attack', air('bomber')) },
      { say: 'A Guided Missile is too fast for fighters, though guns fire on it, and it is spent when it strikes. Select it in your city and right-click the Anti-Aircraft Gun.', look: guard, until: mine('attack', air('guidedMissile')) },
      { say: 'Last, the Atomic Bomb. It is carried by an aircraft, so fighters and guns can bring it down before it goes off. The card shows the guns; the Fighter you have to remember. If it has not flown this turn, send your Jet Fighter ahead again. Then right-click the city.', look: foe.tile, until: (_x, since) => since.some((e) => e.kind === 'nuke') },
      { say: 'Look at what is left: every unit round the target wrecked, half the city\'s people dead, the land burnt for years, and everyone struck will remember it. Stealth aircraft pass fighters and take half from guns; helicopters fly under fighters.' },
      ...(base ? [{ say: `One more thing: aircraft do not move over the map, they rebase. Select an aircraft that has not flown this turn and right-click ${base.name}: it moves there, up to twice its range, and its turn is spent.`, look: base.tile, until: mine('rebase') }] : []),
    ] };
  } },
  { key: 'faith', name: 'Religion', what: 'Raise a missionary, spread your faith, declare a state religion', guide: 'religion', build() {
    const { g, home } = world({ era: 1 });
    const c = home!, me = g.players[HUMAN]!;
    me.identityPoints = 1e6;
    g.adoptTrait(me, pathTraits('devotion')[0]!);
    const faith = FAITH_KEYS.find((k) => g.canAdopt(me, k));
    if (faith) g.adoptTrait(me, faith);
    me.identityPoints = 0;
    me.faith = 2000;
    const r: ReligionKey | undefined = faith ? traitDef(faith).religion : undefined;
    const other = rivalCity(g, c, 3, 4);
    grow(g, c, 3);
    ready(g);
    return { game: g, steps: [
      { say: `Your people founded ${r ? traitDef(faith!).name : 'a religion'}: your capital is its holy city. Open the Religion sheet from the faith figure in the top bar and make it your state religion. The first time costs nothing.`, look: c.tile, until: (x) => x.players[HUMAN]!.stateReligion !== null },
      { say: 'Every city of yours that follows the state religion now makes more culture and cohesion. Religions spread only by missionaries. Click your city and raise a Missionary from its panel: it costs faith, not production.', look: c.tile, until: (x) => x.units.some((u) => u.owner === HUMAN && u.religion !== null) },
      { say: `Walk the Missionary to ${other.name}, the neighbouring city: civilians cross borders at peace. Standing in it or beside it, give the Preach order. Whether the city takes the faith is a matter of chance; a city never loses a religion it holds.`, look: other.tile, until: mine('preached') },
      { say: 'A civilization that shares your state religion thinks better of you, and one of a rival creed worse. Changing your state religion later unsettles your people for some turns, so choose it with care.' },
    ] };
  } },
  { key: 'state', name: 'Government, policies and identity', what: 'Adopt a government, slot a policy, take a trait', guide: 'government', build() {
    const { g, home } = world({ era: 1 });
    const me = g.players[HUMAN]!;
    me.identityPoints = 400;
    grow(g, home!, 4);
    ready(g);
    return { game: g, steps: [
      { say: 'Your politics have unlocked new governments. Open Government in the top bar, go to the Governments tab and adopt one. Moving up a tier costs nothing.', look: home!.tile, until: mine('government') },
      { say: 'A government has slots for policies. On the My government tab, click an empty slot and then a card to fill it. Policies can be swapped at any time for free.', until: mine('policies') },
      { say: 'Changing to another government of the same tier unsettles your people, and going back to an older one far more: the Adopt button says what each change would cost.' },
      { say: 'Culture earns identity points, and you have some to spend. The big button asks you to adopt a trait: do so. Traits are for good, and each one on a path closes a slot of the opposite path.', until: mine('trait') },
    ] };
  } },
  { key: 'deals', name: 'Diplomacy', what: 'Read what a rival thinks of you and why, and offer it a deal', guide: 'diplomacy', build() {
    const { g, home } = world({ era: 1, live: true });
    const other = rivalCity(g, home!, 5, 6);
    grow(g, home!, 3);
    grow(g, other, 3);
    ready(g);
    return { game: g, steps: [
      { say: `You have met the ${g.players[RIVAL]!.name}. Open Diplomacy in the top bar and click them: every reason they hold for or against you is listed with its weight, beside how your power compares.`, look: other.tile },
      { say: 'Offer them a deal from that page: open borders for open borders is a common first one. A deal trades things given at once or things that last, never both. Whether they sign depends on how it balances and on what they think of you.', until: (_x, since) => since.some((e) => e.kind === 'tradeProposed' || e.kind === 'trade') },
      { say: 'At peace your armies may not cross their land without open borders. Attacking them is a declaration of war; a war must last some turns before peace, and a peace is a truce that is costly to break.' },
      { say: 'Late in the game the United Nations vote on a leader of the world. Friends vote for you: regard built over the whole game is how a diplomatic victory is won.' },
    ] };
  } },
];
