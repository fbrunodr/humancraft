import { describe, it, expect } from 'vitest';
import { TUTORIALS } from '../src/tutorials.ts';
import { GUIDE } from '../src/guide.ts';
import { HUMAN } from '../src/game.ts';

// The tutorials (the user's ask of 2026-12-03): each scene builds from the game's own rules, begins with its first step
// still to do, points at a topic of the guide, and leaves the player something to act with.
describe('U1: the tutorials', () => {
  for (const t of TUTORIALS) {
    it(`${t.name}: its scene builds, its steps wait to be done, its guide topic exists`, () => {
      const { game: g, steps } = t.build();
      expect(steps.length).toBeGreaterThan(2);
      expect(GUIDE.some((x) => x.key === t.guide)).toBe(true);
      expect(g.over).toBeNull();
      expect(g.units.some((u) => u.owner === HUMAN)).toBe(true);
      // (No step that asks for an act is done before the player acts.)
      for (const [i, s] of steps.entries()) if (s.until) expect(s.until(g, []), `step ${i + 1}`).toBe(false);
      for (const s of steps) if (s.look !== undefined) expect(s.look).toBeGreaterThanOrEqual(0);
      // (The turn can be ended without the scene breaking.)
      g.endTurn();
      expect(g.turn).toBe(2);
    });
  }
  it('every topic of the guide has something to say', () => {
    for (const t of GUIDE) { expect(t.parts.length).toBeGreaterThan(0); for (const [h, b] of t.parts) { expect(h.length).toBeGreaterThan(2); expect(b.length).toBeGreaterThan(30); } }
  });
});
