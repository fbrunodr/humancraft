// What a fight sounds like: which recordings (sfx.ts BANKS) play, and when,
// for the units fighting and the way they fight (unitClasses.ts
// AttackStyle; the animation's own times: unitView.ts Play). Men at close
// quarters roar as they go in, their blows each weapon's own (a club's
// thud, a sword's ring, a spear's thrust), with grunts between and a cry
// from who falls; horsemen come at a gallop; what is shot sounds as what
// shoots it, when the animation looses it (shotSound), and again where it
// lands; machines run their engines.

import type { UnitKey } from './rules.ts';
import { UNIT_CLASS, type AttackStyle, type Projectile } from './unitClasses.ts';
import { bayonets, cuts, isMachine, rides, thrusts } from './unitModels.ts';
import type { Bank } from './sfx.ts';

// Plays a take from a bank, `delay` seconds from now, `gain` loud, cut at `len` seconds.
export type PlayTake = (bank: Bank, delay: number, gain?: number, len?: number) => void;

// A unit's blows at close quarters.
export function strikeOf(u: UnitKey): Bank | null {
  const c = UNIT_CLASS[u];
  if (c === 'warship') return 'ram';
  if (isMachine(u) || c === 'armor' || c === 'steamship' || c === 'gunship' || c === 'submarine' || c === 'carrier') return null;
  if (u === 'warrior' || u === 'scout' || c === 'archer' || c === 'mountedArcher' || c === 'civilian') return 'blunt';
  if (cuts(u)) return 'sword';
  if (thrusts(u) || bayonets(u) || c === 'antiCav') return 'thrust';
  return c === 'melee' || c === 'cavalry' ? 'sword' : 'blunt';
}

// What a unit's shot sounds like (by its own weapon; else by what flies).
const SHOT: Partial<Record<UnitKey, Bank>> = {
  slinger: 'sling', crossbowman: 'crossbow', catapult: 'engine', trebuchet: 'engine',
  musketman: 'musket', gatlingGun: 'mg', machineGun: 'mg', mechanizedInfantry: 'mg',
  cannon: 'cannon', fieldCannon: 'cannon', galleass: 'cannon', frigate: 'cannon', shipOfTheLine: 'cannon', privateer: 'cannon', caravel: 'cannon', ironclad: 'cannon',
  artillery: 'artillery', landship: 'artillery', tank: 'artillery', modernArmor: 'artillery', antiTank: 'artillery',
  destroyer: 'artillery', battleship: 'artillery', cruiser: 'artillery',
  rocketArtillery: 'rocket', mobileSAM: 'rocket', missileCruiser: 'rocket', attackHelicopter: 'rocket', guidedMissile: 'rocket', nuclearMissile: 'rocket',
  submarine: 'rocket', nuclearSubmarine: 'rocket', stealthFighter: 'rocket', drone: 'rocket',
  antiAircraft: 'aa', fighter: 'mg', jetFighter: 'mg', helicopter: 'mg',
};
const BY_KIND: Record<Projectile, Bank> = { arrow: 'bow', stone: 'engine', shell: 'cannon', bullet: 'rifle', bomb: 'whistle' };
export const shotOf = (u: UnitKey | null, kind: Projectile): Bank => (kind === 'bomb' ? 'whistle' : (u && SHOT[u]) ?? BY_KIND[kind]);
// Where it lands.
const LAND: Partial<Record<Projectile, readonly [Bank, number]>> = { arrow: ['arrowhit', 0.45], stone: ['rock', 0.9], shell: ['explosion', 0.8], bomb: ['explosion', 1] };

// Men who shout as they fight (not a crew shut in its machine).
const voiced = (u: UnitKey): boolean => {
  const c = UNIT_CLASS[u];
  return !isMachine(u) && (c === 'melee' || c === 'antiCav' || c === 'gunline' || c === 'archer' || c === 'mountedArcher' || c === 'cavalry' || c === 'warship' || c === 'recon' || c === 'civilian');
};
// An aircraft's engine, by what it is.
const AIR: Partial<Record<UnitKey, Bank>> = {
  jetFighter: 'jet', stealthFighter: 'jet', stealthBomber: 'jet', helicopter: 'heli', attackHelicopter: 'heli',
  guidedMissile: 'rocket', nuclearMissile: 'rocket',
};

// No more of one bank than one in this long (seconds): twenty muskets going off together are one volley.
const APART: Partial<Record<Bank, number>> = { explosion: 0.3, arrowhit: 0.12, rock: 0.2, musket: 0.1, rifle: 0.09, mg: 0.2, bow: 0.1, cannon: 0.15, artillery: 0.15, aa: 0.2, rocket: 0.15 };
const lastAt = new Map<Bank, number>();
function once(bank: Bank, delay: number): boolean {
  const gap = APART[bank];
  if (gap === undefined) return true;
  const t = performance.now() / 1000 + delay;
  if (Math.abs(t - (lastAt.get(bank) ?? -9)) < gap) return false;
  lastAt.set(bank, t);
  return true;
}

// What the animation looses, lands and bursts (unitView.ts Volleys.sound), `delay` seconds from now.
export function shotSound(what: 'shot' | 'land' | 'explosion' | 'flak' | 'nuke', kind: Projectile | null, by: UnitKey | null, delay: number, play: PlayTake): void {
  const d = Math.max(0, delay);
  if (what === 'shot' && kind) { const b = shotOf(by, kind); if (once(b, d)) play(b, d, kind === 'arrow' ? 0.7 : 1); }
  else if (what === 'land' && kind) { const l = LAND[kind]; if (l && once(l[0], d)) play(l[0], d, l[1]); }
  else if (what === 'explosion') { if (once('explosion', d)) play('explosion', d, 1); }
  else if (what === 'flak') { if (once('aa', d)) play('aa', d, 0.6); }
  else if (what === 'nuke') { play('nuke', d, 1.6); play('explosion', d, 1.2); }
}

// A fight as it starts: who, how, and the animation's times (seconds its `dur`; `go` and `strike`, shares of it: the
// way in, and the while they are at it), who falls in it. `rate`: the clock's (a quarter: the units page, slowed).
export interface Fight {
  attacker: UnitKey; defender: UnitKey | null; style: AttackStyle; dur: number;
  go: readonly [number, number]; strike: readonly [number, number]; close: boolean; attackerFalls: boolean; defenderFalls: boolean;
}
// The winners cheer when it is over (unitAnim.ts CHEER): men who have destroyed their foe and still stand, this long after the fight's end.
const CHEER_AT = 0.15;
export function fightSounds(f: Fight, play: PlayTake, rate = 1): void {
  const at = (sec: number): number => sec / rate, r = Math.random;
  const a = f.attacker, d = f.defender, men = voiced(a);
  if ((f.defenderFalls && !f.attackerFalls && men) || (f.attackerFalls && !f.defenderFalls && d !== null && voiced(d))) {
    play('cheer', at(f.dur + CHEER_AT), 0.9);
    play('cheer', at(f.dur + CHEER_AT + 0.25 + r() * 0.3), 0.6);
  }
  if (f.style === 'sortie') {
    const bed = AIR[a] ?? 'prop';
    play(bed, 0, bed === 'rocket' ? 0.8 : 0.7, at(Math.min(f.dur, 6.5)));
    return;
  }
  if (f.style === 'roll') play('tank', 0, 0.6, at(f.dur * 0.9));
  if (f.style === 'charge' && rides(a, 0)) {
    play('gallop', 0, 0.8, at(f.go[1] * f.dur + 1.4));
    play('neigh', at(0.25 + r() * 0.3), 0.6);
    if (r() < 0.6) play('neigh', at(f.strike[0] * f.dur + 1 + r() * 1.5), 0.45);
  }
  if (f.close) {
    // The roar as they go in, one voice over it.
    if (men) {
      play('crowd', at(f.go[0] * f.dur), 0.5, at(Math.min(7, f.dur * 0.8)));
      play('cry', at(f.go[0] * f.dur + 0.15), 0.8);
      if (d && voiced(d)) play('cry', at(f.go[1] * f.dur * 0.7 + r() * 0.3), 0.6);
    }
    // Blow on blow while they are at it, each side's own weapon; grunts between.
    const mine = strikeOf(a), theirs = d ? strikeOf(d) : null;
    const from = Math.max(f.strike[0], f.go[1] * 0.85) * f.dur, to = f.strike[1] * f.dur;
    let side = 0;
    for (let t = from; t < to; t += (mine === 'ram' ? 1.1 : 0.24) + r() * (mine === 'ram' ? 0.7 : 0.3)) {
      const b = side++ % 2 === 0 ? mine ?? theirs : theirs ?? mine;
      if (b) play(b, at(t), 0.5 + r() * 0.4);
    }
    if (men) for (let t = from + 0.4; t < to; t += 0.9 + r() * 0.8) play('grunt', at(t), 0.4 + r() * 0.2);
    // Who falls is heard to.
    const fallen = (f.defenderFalls && d !== null && voiced(d)) || (f.attackerFalls && men);
    if (fallen) { play('grunt', at(to - 0.5), 0.8); play('grunt', at(to - 0.1), 0.7); }
    return;
  }
  // A firing line walking in: its men call out as they come.
  if (f.style === 'advance' && men) play('cry', at(f.go[0] * f.dur + 0.1), 0.45);
}
