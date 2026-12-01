// The Renaissance era's wonders (wonderModels.ts), each on its 7 × 7 site, in
// site units (kit.ts), the front +z.

import type { Models } from './kit.ts';
import { florenceCathedral, stPeters, temploMayor } from './renaissanceB.ts';
import { forbiddenCity, himejiCastle, stBasils, tajMahal } from './renaissanceA.ts';

export const RENAISSANCE: Models<'tajMahal' | 'stBasils' | 'himejiCastle' | 'forbiddenCity' | 'florenceCathedral' | 'temploMayor' | 'stPeters'> = {
  tajMahal,
  stBasils,
  himejiCastle,
  forbiddenCity,
  florenceCathedral,
  temploMayor,
  stPeters,
};

// How large each stands in a town: the longest side of its footprint (tile
// steps; wonderModels.ts townSpan, TOWN_SPAN its default). A wonder small in
// life stands small (a stave church by a cathedral), a vast one large.
export const RENAISSANCE_SPAN: Partial<Record<keyof typeof RENAISSANCE, number>> = {
  // (The tomb on its wide plinth; the small cathedral, tall for its ground; the keep on its hill; the palace's long court.)
  tajMahal: 0.26,
  stBasils: 0.17,
  himejiCastle: 0.24,
  forbiddenCity: 0.42,
  // (Long churches, vast in life: their domes kept large.)
  florenceCathedral: 0.32,
  stPeters: 0.33,
  // (A pyramid some 100 m across at its foot, in its walled court: a little under the default.)
  temploMayor: 0.2,
};
