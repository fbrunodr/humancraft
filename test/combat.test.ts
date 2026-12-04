import { describe, expect, it } from 'vitest';
import { BLOW, DIE, WOUNDED, blow, blows, combatStrength, expect as foresee, fightRounds, matchup, points, wounds } from '../src/game.ts';
import { UNITS, unitDef, type UnitKey } from '../src/rules.ts';
import { mulberry32 } from '../src/rng.ts';

// What a fight costs: one blow each way, its weight set by the difference
// between the two strengths alone (game.ts blow).
describe('CB1: a blow follows the difference in strength', () => {
  it('between equals each loses a third; 10 points make it half as much again, 17 twice, 28 a unit at a stroke', () => {
    expect(blow(0)).toBe(BLOW);
    expect(BLOW).toBe(33);
    const table: [number, number, number][] = [[-20, 15, 73], [-10, 22, 49], [-5, 27, 40], [0, 33, 33], [5, 40, 27], [10, 49, 22], [15, 60, 18], [20, 73, 15], [28, 101, 11]];
    for (const [edge, dealt, taken] of table) expect([edge, blows(edge, 'melee').defender, blows(edge, 'melee').attacker]).toEqual([edge, dealt, taken]);
    expect(blow(17) / blow(0)).toBeCloseTo(2, 0);
  });
  it('fire is never answered; fighters meeting an aircraft are answered at half weight; no blow misses', () => {
    expect(blows(0, 'ranged')).toEqual({ attacker: 0, defender: 33 });
    expect(blows(0, 'dogfight')).toEqual({ attacker: 17, defender: 33 });
    expect(blow(-200)).toBe(1);
  });
  it('luck is a die on each side: the result with equal dice is the one foreseen, and never further than the dice reach', () => {
    const rng = mulberry32(7), seen = new Set<number>();
    const f = foresee(100, 100, 40, 40, 'melee');
    expect([f.attacker, f.defender]).toEqual([67, 67]);
    for (let i = 0; i < 500; i++) {
      const out = fightRounds(100, 100, 40, 40, 'melee', rng);
      seen.add(out.defender);
      expect(out.defender).toBeGreaterThanOrEqual(f.defenderRange[0]);
      expect(out.defender).toBeLessThanOrEqual(f.defenderRange[1]);
      expect(out.attacker).toBeGreaterThanOrEqual(f.attackerRange[0]);
      expect(out.attacker).toBeLessThanOrEqual(f.attackerRange[1]);
    }
    expect(seen.size).toBe(2 * DIE - 1);
    expect([100 - f.defenderRange[1], 100 - f.defenderRange[0]]).toEqual([blow(1 - DIE), blow(DIE - 1)]);
  });
  it('two that would fall together: the attacker is left standing', () => {
    const out = fightRounds(10, 10, 40, 40, 'melee', mulberry32(1));
    expect(out.defender).toBeLessThanOrEqual(0);
    expect(out.attacker).toBe(1);
  });
});

describe('CB2: strength is points on one scale', () => {
  it('a unit loses a point of strength for every 10 HP it is missing, 10 at most', () => {
    expect([100, 96, 90, 55, 10, 1].map(wounds)).toEqual([0, 0, 1, 5, 9, WOUNDED]);
    expect(combatStrength('warrior', 'melee', 50, 8)).toBe(unitDef('warrior').melee + 8 - 5);
  });
  it('a share more is the points that weigh the same', () => {
    expect([0.25, 0.5, 1].map(points)).toEqual([6, 10, 17]);
  });
  it('every strength fits the scale, and a line of infantry climbs it 10 an era', () => {
    for (const k of Object.keys(UNITS) as UnitKey[]) {
      const T = unitDef(k);
      for (const s of [T.melee, T.rangedAtk ?? 0, T.antiAir ?? 0]) { expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(110); expect(Number.isInteger(s)).toBe(true); }
    }
    expect((['warrior', 'swordsman', 'longswordsman', 'musketman', 'rifleman', 'infantry', 'mechanizedInfantry'] as const).map((k) => unitDef(k).melee)).toEqual([20, 35, 45, 55, 65, 75, 85]);
  });
  it('the fights the rules were weighed by', () => {
    const fire = (a: UnitKey, d: UnitKey, bonus = 0): number => blows(unitDef(a).rangedAtk! + matchup(a, d, 'atk') - unitDef(d).melee - matchup(d, a, 'def') - bonus, 'ranged').defender;
    const clash = (a: UnitKey, d: UnitKey, bonus = 0): [number, number] => { const c = blows(unitDef(a).melee + matchup(a, d, 'atk') - unitDef(d).melee - matchup(d, a, 'def') - bonus, 'melee'); return [c.defender, c.attacker]; };
    expect(fire('archer', 'warrior')).toBe(40);
    expect(fire('archer', 'swordsman')).toBe(22);
    expect(clash('swordsman', 'spearman', 8)).toEqual([36, 30]);
    expect(clash('knight', 'crossbowman')).toEqual([101, 11]);
    expect(clash('knight', 'pikeman')).toEqual([23, 47]);
    expect(clash('rifleman', 'musketman')).toEqual([49, 22]);
    expect(fire('artillery', 'infantry')).toBe(14);
    expect(clash('tank', 'antiTank')).toEqual([42, 26]);
    expect(fire('bomber', 'infantry')).toBe(49);
  });
});
