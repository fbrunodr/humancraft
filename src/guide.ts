// The guide: every system of the game explained, a topic to each (the Guide
// sheet: sheets.ts; the tutorials point at these: tutorials.ts). Written
// from the rules' own constants, so a figure changed there is changed here.
import { BOROUGH_AT, CITY_REACH, FOOD_PER_CITIZEN, MAX_CITY_WONDERS, UNEMPLOYED_COHESION } from './cities.ts';
import {
  AIR_PER_CITY, CITY_DEFENSE, EMBARK_TECH, FALLOUT, FIELD_HEAL, FORTIFY_BONUS, FORT_DEFENSE, GARRISON_HEAL, GOLD_PER_PROD, MAP_TECH, MIN_WAR, OCEAN_TECH, ROAD_TURNS,
  SIEGE_VS_CITY, SIEGE_VS_UNITS, BLOW, DIE, WOUNDED, TRUCE_TURNS, UNITS_PER_SOURCE, UN_EVERY, UN_SHARE, UN_TECH, VICTORIES, WALLS_DEFENSE, WORKER_CHARGES, DEAL_TURNS,
} from './game.ts';
import { PAIR_SLOTS } from './identity.ts';
import { REFORM } from './politics.ts';
import { CONVERSION_COST, CONVERSION_TURNS, MISSIONARIES_MOST, SECULAR_BONUS, STATE_BONUS } from './religion.ts';
import { techDef } from './techs.ts';
import type { IconKey } from './icons.ts';

export interface GuideTopic { readonly key: string; readonly name: string; readonly icon: IconKey; readonly parts: readonly (readonly [string, string])[] }
const pct = (x: number): string => `${Math.round(100 * x)}%`;
const tech = (k: Parameters<typeof techDef>[0]): string => techDef(k).name;

export const GUIDE: readonly GuideTopic[] = [
  { key: 'turn', name: 'The turn', icon: 'hourglass', parts: [
    ['What a turn is', 'Every civilization moves in turn. In yours you give orders to your units and cities; when you end it, your cities make their yields, grow and build, and the others play.'],
    ['The big button', 'The button at the bottom right always says what the game still asks of you: a research to choose, a citizen to place, a city with nothing to build, a unit without orders. Click it to go there. When nothing is left it reads End turn (Enter). Shift+Enter ends the turn whatever is still asked.'],
    ['Looking at the map', 'Hover a tile to read what it is and what it gives. Y shows every tile\'s yields over the map. Click a unit or a city to select it; right-click a tile to send the selected unit there, or to attack what stands on it.'],
  ] },
  { key: 'cities', name: 'Cities and citizens', icon: 'building', parts: [
    ['Founding', 'A Settler founds a city on the tile it stands on. The city owns the tiles around its center from the first turn.'],
    ['Citizens', `A city has as many citizens as its size. Each one works a tile next to the town and brings in what that tile yields, or sits in a building as a specialist. A citizen eats ${FOOD_PER_CITIZEN} food a turn; the food left over fills the city's store, and a full store adds a citizen.`],
    ['Placing them', `When a city grows, the game asks where the new citizen goes: click a highlighted tile, or let the governor choose for the city's focus. Click a worked tile to take its citizen off and place it again. A citizen with no work costs ${UNEMPLOYED_COHESION} cohesion a turn.`],
    ['Production', `A city builds one thing at a time, a unit, a building or a wonder, with its production. Gold finishes it at once (${GOLD_PER_PROD} gold for each point still missing), and faith buys religious buildings. A city holds at most ${MAX_CITY_WONDERS} wonders.`],
  ] },
  { key: 'land', name: 'Land and boroughs', icon: 'grid', parts: [
    ['A city\'s land', 'A city starts with the ring of tiles around its center. Its land grows in one way only: with its town.'],
    ['Boroughs', `At ${BOROUGH_AT.slice(0, -1).join(', ')} and ${BOROUGH_AT[BOROUGH_AT.length - 1]} citizens a city may spread its town onto a tile next to its center: a borough. The borough takes every tile beside it that no one owns yet, and opens the land next to it to the city's citizens. What stood on the borough's tile is built over.`],
    ['Reach', `Citizens work only tiles next to the town (its center and boroughs), never farther than ${CITY_REACH} tiles from the center. Where you put a borough decides which land the city can use.`],
    ['Inside a town', 'Moving from one tile of a town to the next costs no moves, for your units and for an enemy\'s who has got in.'],
  ] },
  { key: 'workers', name: 'Workers and improvements', icon: 'prod', parts: [
    ['Improving land', `A Worker improves the tile it stands on. Its panel lists every improvement that tile could take: those it can build at once, and those whose ground must be cleared first (a wood cut, grass stripped, a wetland drained), which it clears and then builds on one order. Each worker builds ${WORKER_CHARGES} improvements, then goes on clearing land, laying roads and repairing for as long as it lives.`],
    ['What an improvement does', 'An improved tile yields more when a citizen works it, and an improved resource gives its resource to your civilization. Technologies make each kind of improvement yield more over time, so another civilization\'s farm may give more than yours.'],
    ['On the water', `Fishing boats are built from the water: the worker embarks (from ${tech(EMBARK_TECH)}) and builds on the tile it floats on.`],
    ['Roads and forts', `A road takes ${ROAD_TURNS} turns to lay; along roads a step costs half a move, and a city joined to your capital by road earns more. A fort gives the unit in it +${FORT_DEFENSE} strength defending.`],
    ['Pillage', 'An enemy unit on your improved tile or borough can pillage it: it yields nothing until a worker repairs it.'],
  ] },
  { key: 'resources', name: 'Resources', icon: 'gems', parts: [
    ['Three kinds', 'Bonus resources (wheat, cattle, fish) add yields to their tile. Luxuries (wine, silk, gems) also give your whole civilization a bonus for the first copy you hold. Strategic resources (horses, iron, coal, oil) are needed to build certain units and buildings.'],
    ['Strategic resources are scarce', `Each strategic resource is hidden until the technology that reveals it. Each source you have improved supplies ${UNITS_PER_SOURCE} units; lose the source and you can build no more.`],
    ['Holding them', 'A resource counts once its tile is yours and improved. Tiles come only with your towns, so settle and spread your boroughs toward what you need.'],
  ] },
  { key: 'yields', name: 'The seven yields', icon: 'gold', parts: [
    ['Food and production', 'Food grows a city. Production builds what the city is making.'],
    ['Gold', 'Gold pays the upkeep of your cities, buildings and units, buys things at once, and is traded in deals. A treasury that cannot pay makes your cities work less.'],
    ['Science', 'Science fills the technology you are researching.'],
    ['Cohesion', 'Cohesion fills the politics you are taking up, which unlock governments and policies.'],
    ['Culture', 'Culture earns identity points, spent on the traits of your people. The culture you have made in all also colours how other civilizations see you.'],
    ['Faith', 'Faith raises missionaries and buys religious buildings.'],
  ] },
  { key: 'research', name: 'Research and politics', icon: 'science', parts: [
    ['Choosing', 'When the game asks, a short list shows what you can start now, what each unlocks and how many turns it takes. Badges mark the choice each aim would make: Military, Science, Economy, Growth, Culture. Following one aim keeps to cheap, early steps first, so you never run far ahead down one branch.'],
    ['The trees', 'The Tech tree and Politics tree buttons open the whole tree. Click any item there, however far, and the game works toward it through everything it needs.'],
    ['What they unlock', `Technologies unlock units, buildings, wonders, improvements and resources. Politics unlock governments and policies. ${tech(MAP_TECH)} shows you the whole map.`],
  ] },
  { key: 'identity', name: 'Identity', icon: 'identity', parts: [
    ['Traits', 'Culture earns identity points; each trait costs more than the last, and a trait once taken is for good.'],
    ['Paths', `Traits belong to ten paths in five opposed pairs. Each pair shares ${PAIR_SLOTS} slots: every trait taken on one side closes the last open slot of the other, so you may go all the way down one path or part of the way down both.`],
    ['Faiths', 'The Devotion path also holds the faiths. The first civilization in the world to adopt one founds its religion.'],
  ] },
  { key: 'government', name: 'Government and policies', icon: 'government', parts: [
    ['Governments', 'A government gives a bonus of its own and slots for policies: military, economic, social and wildcard. Higher tiers have more slots.'],
    ['Policies', 'A policy sits in a slot of its kind, or in a wildcard, and can be swapped at any time for free.'],
    ['Changing government', `Moving up to a government of a higher tier costs nothing. Changing to another of the same tier unsettles your people: ${pct(REFORM.same.cost)} less cohesion for ${REFORM.same.turns} turns. Going back to a lower tier costs ${pct(REFORM.back.cost)} for ${REFORM.back.turns} turns.`],
  ] },
  { key: 'religion', name: 'Religion', icon: 'religion', parts: [
    ['In cities', 'A city may hold several religions and never loses one. Religions spread only by missionaries, raised with faith in a city that holds theirs.'],
    ['Missionaries', `A missionary preaches in the city it stands in or beside; whether the city takes the religion is a matter of chance. You may have ${MISSIONARIES_MOST} of a religion out at once.`],
    ['State religion', `Make a religion one of your cities holds your state religion and every city of yours that follows it makes +${STATE_BONUS.culture} culture and +${STATE_BONUS.cohesion} cohesion. A secular state instead earns +${SECULAR_BONUS.culture} culture and +${SECULAR_BONUS.cohesion} cohesion for each religion a city holds past its first.`],
    ['Changing it', `Your first state religion costs nothing. Every later change unsettles your people: ${pct(CONVERSION_COST)} less cohesion for ${CONVERSION_TURNS} turns.`],
    ['With others', 'Civilizations that share your state religion think better of you; those of a rival creed think worse.'],
  ] },
  { key: 'combat', name: 'Units and battles', icon: 'spear', parts: [
    ['One to a tile', 'A tile holds one fighting unit of yours, and beside it one civilian. Units of yours can swap places.'],
    ['Two ways to attack', 'A unit that closes in fights hand to hand: both sides take losses, and it takes the tile if it wins. A unit that shoots does so from a distance and takes nothing back, but never moves in.'],
    ['Line of fire', 'A unit that shoots hits anything within its range that it has a clear line to. Hills and woods in between block the shot, unless the shooter itself stands on hills; mountains always block it. The tile next to it is always in reach, and what the target stands on does not matter.'],
    ['What a fight costs', `Only the difference between the two strengths counts. Between equals each side loses ${BLOW} of its 100 health. Every 10 points of advantage make a unit deal half as much again and take a third less; 17 points double it. Each side also rolls a die from 1 to ${DIE}, added to its strength for that fight. A hurt unit loses 1 strength for every 10 health it is missing, ${WOUNDED} at most. Point at an enemy with a unit selected to see what the fight will leave each side with.`],
    ['What makes a unit stronger', `Hills, woods and rivers help the defender. A unit that fortifies defends with +${FORTIFY_BONUS} strength. Classes counter each other: spears stop horse, horse rides down archers. A unit that rests heals ${GARRISON_HEAL} a turn in a city of yours and ${FIELD_HEAL} on your own land.`],
    ['Taking a city', `A city has no strength of its own: its garrison defends it, with +${CITY_DEFENSE} strength behind its streets and +${WALLS_DEFENSE} behind walls. Arrows and bullets from land troops do not reach a garrison. Siege engines do, with +${SIEGE_VS_CITY} strength against it (and ${SIEGE_VS_UNITS} against troops in the field), and so do ships and aircraft. Once the garrison is gone, a unit that walks in takes the city.`],
    ['After', 'A captured city can be kept or razed. An empty city is anyone\'s who walks in, so keep a garrison.'],
  ] },
  { key: 'sea', name: 'The sea', icon: 'carrier', parts: [
    ['Embarking', `From ${tech(EMBARK_TECH)} your land units can take to the shallow sea and lakes. Embarking or landing ends the unit's move, and an embarked unit defends at half strength. The deep ocean opens with ${tech(OCEAN_TECH)}.`],
    ['Ports', 'A city is a port when its center or any borough lies beside a lake or the shallow sea. Only a port builds ships, a Lighthouse, a Shipyard or a Harbor.'],
    ['Docking', 'Ships sail the water and enter only towns of your own. On a town\'s tile a ship is docked: it can move, and nothing else. It neither attacks nor defends, and is lost if an enemy takes the tile or the city.'],
    ['Ships against towns', 'A ship on the water fires on the troops in a town or boards them. It cannot board a borough with no troops in it, and stays on the water after winning there. It can board a city\'s center and take the city.'],
    ['Blockade', 'A new ship appears on the city\'s center, or on a borough or water tile next to it. With the town full and every water tile held by an enemy, the ship cannot be built and its production is lost.'],
  ] },
  { key: 'air', name: 'The air', icon: 'bomb', parts: [
    ['Bases', `Aircraft stand only in your cities (${AIR_PER_CITY} to a city) and on carriers. They do not move over the map: each turn one either strikes a target within its range or rebases to another city or carrier within twice its range.`],
    ['Fighters and bombers', 'A bomber hits hard and reaches a city\'s garrison; nothing it strikes fires back. A fighter covers every tile within its range: the strongest one there meets an enemy aircraft striking it, before the strike lands, and both are hurt. A fighter flies so once a turn, so fighters sent in first clear the way for the bombers behind them.'],
    ['Anti-aircraft', 'Anti-aircraft guns, Mobile SAMs, machine guns at shorter reach, and destroyers and missile cruisers for the tiles next to them, guard the tiles within their reach: each fires on every enemy aircraft that strikes there, after the fighters, and takes nothing back. With an aircraft selected, the sky under the guns you can see is tinted, and the card shows what their fire would do. Fighters are never shown: you learn where they are when they meet you.'],
    ['Stealth, missiles and helicopters', 'Stealth aircraft get past fighters and take half from guns. Missiles get past fighters, not past guns, and are spent in their strike. Helicopters fly under fighters; guns reach them.'],
    ['Nuclear weapons', `A nuclear weapon wrecks every unit around its target, anyone's, kills half the people of each city there and burns the land for ${FALLOUT} turns. It is an act of war on everyone it strikes, and they remember it.`],
    ['From the sky and the sea', 'Paratroopers drop from a city of yours onto free land some tiles away. Marines attack straight from the water onto the shore.'],
  ] },
  { key: 'diplomacy', name: 'Diplomacy', icon: 'diplomacy', parts: [
    ['What they think of you', 'Each civilization you have met holds a regard for you, the sum of named reasons you can read line by line: a shared faith, close borders, wars declared, deals kept, your culture beside theirs. It also weighs your power against its own. Its mood and its acts follow from both.'],
    ['Deals', `A deal trades things given at once (gold, technologies, maps, cities) or things that last (resources, gold a turn, open borders, a defensive pact), never both in one. Lasting deals run ${DEAL_TURNS} turns. Whether a deal is taken depends on how it balances and on their regard. Trade itself raises their regard, by how large it is beside their economy: resources and gold a turn for as long as they flow, a deal settled at once for a while after. A token exchange counts for nothing, and neither does gold swapped for gold.`],
    ['Borders', 'At peace, fighting units and ships may not enter another civilization\'s land without open borders. Civilians pass.'],
    ['War and peace', `Attacking is a declaration of war. A war lasts at least ${MIN_WAR} turns before peace can be made, and a peace is a truce for ${TRUCE_TURNS} turns: breaking it costs you cohesion and their trust.`],
    ['The United Nations', `Founded when the first civilization discovers ${tech(UN_TECH)}. Its council votes on a leader of the world every ${UN_EVERY} turns: each civilization has a vote for each of its citizens, no one votes for itself, and ${pct(UN_SHARE)} of the rest of the world's votes wins the game.`],
  ] },
  { key: 'victory', name: 'Victory', icon: 'star', parts: (Object.keys(VICTORIES) as (keyof typeof VICTORIES)[]).map((k) => [VICTORIES[k].name, VICTORIES[k].rule] as const) },
];
export const guideTopic = (key: string): GuideTopic => GUIDE.find((t) => t.key === key) ?? GUIDE[0]!;
