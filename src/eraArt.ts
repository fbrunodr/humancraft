import type { EraIndex } from './cities.ts';

// The screen a civ is shown as it enters an era (main.ts): a painting of
// the age over the era's name. The paintings are
// in the public domain (their painters long dead), from museums' open
// collections; each is named on the screen, with who painted it and where
// it hangs. (public/eras: scaled down to 2200 px across.)
// An era with no painting yet is announced on plain stone.
export interface EraArt { readonly file: string; readonly title: string; readonly by: string; readonly year: string; readonly at: string }
export const ERA_ART: Partial<Record<EraIndex, EraArt>> = {
  1: { file: 'classical.webp', title: 'The Course of Empire: The Consummation of Empire', by: 'Thomas Cole', year: '1836', at: 'New-York Historical Society' },
  2: { file: 'medieval.webp', title: 'The Harvesters', by: 'Pieter Bruegel the Elder', year: '1565', at: 'The Metropolitan Museum of Art' },
  3: { file: 'renaissance.webp', title: 'The Entrance to the Grand Canal, Venice', by: 'Canaletto', year: 'c. 1730', at: 'Museum of Fine Arts, Houston' },
  4: { file: 'industrial.webp', title: 'The Iron Rolling Mill', by: 'Adolph Menzel', year: '1875', at: 'Alte Nationalgalerie, Berlin' },
  5: { file: 'modern.webp', title: 'New York', by: 'George Bellows', year: '1911', at: 'National Gallery of Art, Washington' },
};
