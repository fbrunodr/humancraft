// The paintings behind the menu (main.ts showStartScreen; public/menu): one each time the game is opened, each of
// them once before any comes again, and never the same twice running. All in the public domain; named in the credits.
export interface MenuArt {
  readonly file: string;
  readonly title: string;
  readonly by: string;
  readonly year: string;
  readonly at: string;
  /** Where the screen's frame sits on it when it must be cut (a CSS background-position). */
  readonly keep: string;
}
export const MENU_ART: readonly MenuArt[] = [
  { file: 'architects-dream', title: 'The Architect\'s Dream', by: 'Thomas Cole', year: '1840', at: 'Toledo Museum of Art', keep: 'center' },
  { file: 'dido-building-carthage', title: 'Dido Building Carthage', by: 'J. M. W. Turner', year: '1815', at: 'National Gallery, London', keep: 'center' },
  { file: 'queen-of-sheba', title: 'The Embarkation of the Queen of Sheba', by: 'Claude Lorrain', year: '1648', at: 'National Gallery, London', keep: 'center' },
  { file: 'qingming-festival', title: 'Along the River During the Qingming Festival (detail)', by: 'Zhang Zeduan', year: '12th century', at: 'Palace Museum, Beijing', keep: 'center' },
  { file: 'greece-in-its-prime', title: 'View of Greece in its Prime', by: 'Karl Friedrich Schinkel', year: '1825, in Wilhelm Ahlborn\'s copy of 1836', at: 'Alte Nationalgalerie, Berlin', keep: '60% center' },
  { file: 'view-of-delft', title: 'View of Delft', by: 'Johannes Vermeer', year: 'c. 1661', at: 'Mauritshuis, The Hague', keep: 'center 70%' },
  { file: 'quai-du-louvre', title: 'Quai du Louvre', by: 'Claude Monet', year: '1867', at: 'Kunstmuseum Den Haag', keep: 'center 45%' },
  { file: 'fatehpur-sikri', title: 'Akbar Inspecting the Building of Fatehpur Sikri (from the Akbarnama)', by: 'Balchand', year: 'c. 1604', at: 'Chester Beatty, Dublin · CC BY 4.0', keep: 'center 22%' },
];

const KEY = 'civ.menuArt';
/** This opening's painting: the next of a shuffled round kept in the browser (a new round when it runs out, not
 *  beginning with the painting the last one ended on). Without the browser's store, one by chance. */
export function nextMenuArt(): MenuArt {
  const all = MENU_ART.map((a) => a.file);
  let left: string[] = [], last = '';
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { left?: unknown; last?: unknown };
    if (Array.isArray(kept.left)) left = kept.left.filter((f): f is string => typeof f === 'string' && all.includes(f));
    if (typeof kept.last === 'string') last = kept.last;
  } catch { /* (no store: by chance) */ }
  if (left.length === 0) {
    left = [...all];
    for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [left[i], left[j]] = [left[j]!, left[i]!]; }
    if (left[0] === last && left.length > 1) left.push(left.shift()!);
  }
  const file = left.shift()!;
  try { localStorage.setItem(KEY, JSON.stringify({ left, last: file })); } catch { /* (no store) */ }
  return MENU_ART.find((a) => a.file === file)!;
}
