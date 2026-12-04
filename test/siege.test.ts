// Sieges (scripts/siege.ts): what it takes to beat a garrison, which heals
// every turn it holds. A city adds a fifth to its garrison's strength,
// walls a half: two of a kind take an open city from one of the same
// more often than not; walls never make it easier, and three take it.

import { describe, it, expect } from 'vitest';
import { siege } from '../scripts/siege.ts';
import { GARRISON_HEAL } from '../src/game.ts';

const run = (n: number, walls: boolean) => siege({ attacker: 'spearman', n, garrison: 'spearman', walls, heal: GARRISON_HEAL }, 3000).won;

describe('SG1: what a garrison holds against', () => {
  it('two take an open city from one, more often than not', () => expect(run(2, false)).toBeGreaterThan(0.52));
  it('one alone does not', () => expect(run(1, false)).toBeLessThan(0.3));
  it('walls make it no easier for two, and three take it', () => {
    expect(run(2, true)).toBeLessThanOrEqual(run(2, false));
    expect(run(2, true)).toBeGreaterThan(0.3);
    expect(run(3, true)).toBeGreaterThan(0.6);
  });
});
