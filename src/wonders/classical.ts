// The Classical era's wonders (wonderModels.ts), each on its 7 × 7 site, in
// site units (kit.ts), the front +z.

import type { Models } from './kit.ts';
import { colosseum, greatLibrary, apadana, parthenon, terracottaArmy } from './classicalA.ts';
import { colossus, mausoleum, petra, statueOfZeus, templeOfSolomon } from './classicalB.ts';

export const CLASSICAL: Models<'parthenon' | 'apadana' | 'colosseum' | 'greatLibrary' | 'terracottaArmy' | 'petra' | 'colossus' | 'mausoleum' | 'statueOfZeus' | 'templeOfSolomon'> = {
  parthenon,
  apadana,
  colosseum,
  greatLibrary,
  terracottaArmy,
  petra,
  colossus,
  mausoleum,
  statueOfZeus,
  templeOfSolomon,
};

// How large each stands in a town: the longest side of its footprint (tile
// steps; wonderModels.ts townSpan, TOWN_SPAN its default). A wonder small in
// life stands small (a stave church by a cathedral), a vast one large.
export const CLASSICAL_SPAN: Partial<Record<keyof typeof CLASSICAL, number>> = {
  colosseum: 0.34,
  parthenon: 0.38,
  apadana: 0.4,
  greatLibrary: 0.3,
  mausoleum: 0.19,
  statueOfZeus: 0.36,
  templeOfSolomon: 0.32,
};
