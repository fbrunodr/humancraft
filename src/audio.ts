// The game's sound. The soundtrack is one list for the whole game, not one
// an era: pieces most people know, each a public-domain score rendered to a
// file (public/music; who set each score and what instruments play it:
// public/music/CREDITS.txt). They play in a shuffled order, every piece once
// before any comes again, a few seconds of quiet between two, the game's
// theme (THEME) always the first. A browser
// plays nothing until the player has clicked or pressed something: the
// music waits for that.

export interface Track { readonly file: string; readonly title: string; readonly by: string }
export const TRACKS: readonly Track[] = [
  { file: 'bach-prelude-c', title: 'Prelude in C major, BWV 846', by: 'Johann Sebastian Bach' },
  { file: 'bach-air', title: 'Air, from the Orchestral Suite No. 3', by: 'Johann Sebastian Bach' },
  { file: 'bach-goldberg-aria', title: 'Goldberg Variations: Aria', by: 'Johann Sebastian Bach' },
  { file: 'bach-cello', title: 'Cello Suite No. 1: Prelude', by: 'Johann Sebastian Bach' },
  { file: 'pachelbel-canon', title: 'Canon in D', by: 'Johann Pachelbel' },
  { file: 'vivaldi-concerto', title: 'Concerto in A minor, RV 356', by: 'Antonio Vivaldi' },
  { file: 'mozart-nachtmusik', title: 'Eine kleine Nachtmusik: Allegro', by: 'Wolfgang Amadeus Mozart' },
  { file: 'mozart-romanze', title: 'Eine kleine Nachtmusik: Romanze', by: 'Wolfgang Amadeus Mozart' },
  { file: 'mozart-turca', title: 'Rondo alla turca', by: 'Wolfgang Amadeus Mozart' },
  { file: 'beethoven-elise', title: 'Für Elise', by: 'Ludwig van Beethoven' },
  { file: 'beethoven-moonlight', title: 'Moonlight Sonata: Adagio sostenuto', by: 'Ludwig van Beethoven' },
  { file: 'chopin-nocturne', title: 'Nocturne in E-flat major, Op. 9 No. 2', by: 'Frédéric Chopin' },
  { file: 'schumann-traumerei', title: 'Träumerei', by: 'Robert Schumann' },
  { file: 'liszt-consolation', title: 'Consolation No. 3', by: 'Franz Liszt' },
  { file: 'gounod-ave-maria', title: 'Ave Maria', by: 'Charles Gounod' },
  { file: 'tchaikovsky-swan', title: 'Swan Lake: Scène', by: 'Pyotr Ilyich Tchaikovsky' },
  { file: 'grieg-aase', title: 'Peer Gynt: The Death of Åse', by: 'Edvard Grieg' },
  { file: 'grieg-anitra', title: 'Peer Gynt: Anitra\'s Dance', by: 'Edvard Grieg' },
  { file: 'satie-gymnopedie', title: 'Gymnopédie No. 1', by: 'Erik Satie' },
  { file: 'debussy-clair', title: 'Clair de lune', by: 'Claude Debussy' },
  { file: 'debussy-arabesque', title: 'Arabesque No. 1', by: 'Claude Debussy' },
  { file: 'strauss-zarathustra', title: 'Also sprach Zarathustra: Introduction', by: 'Richard Strauss' },
];

// The game's theme: the first piece heard each time the game is opened; after it, one of the list like the rest.
const THEME = 'strauss-zarathustra';

const KEY = 'civ.sound';
const GAP = 4000;                       // (ms of quiet between two pieces)
const DEFAULT = 0.5;

export interface Music {
  /** The piece playing (or about to), if any has started. */
  readonly now: Track | null;
  /** How far into the game's theme the music is (seconds), while it is the theme that plays; null otherwise. */
  readonly themeTime: number | null;
  /** 0 (silent: nothing is fetched or played) to 1. */
  volume: number;
  /** On to the next piece: at once, or after `quiet` ms of silence. */
  next(quiet?: number): void;
}

function stored(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { music?: unknown };
    if (typeof raw.music === 'number' && raw.music >= 0 && raw.music <= 1) return raw.music;
  } catch { /* (no storage: the default) */ }
  return DEFAULT;
}

/** Start the soundtrack (once, at the game's start). */
export function startMusic(): Music {
  const el = new Audio();
  el.preload = 'auto';
  let volume = stored(), now: Track | null = null, queue: Track[] = [], wait = 0, held = false;
  el.volume = volume;

  // The order: all of them shuffled, the first never the one just heard.
  const draw = (): Track => {
    if (!now) { const theme = TRACKS.find((t) => t.file === THEME); if (theme) return theme; }
    if (!queue.length) {
      queue = [...TRACKS];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j]!, queue[i]!];
      }
      if (queue.length > 1 && queue[queue.length - 1] === now) queue.unshift(queue.pop()!);
    }
    return queue.pop()!;
  };
  // (A refusal is the browser waiting for the player's first click or key.)
  const play = (): void => {
    if (volume <= 0 || document.hidden) return;
    el.play().then(() => { held = false; }, () => { held = true; });
  };
  const advance = (): void => {
    clearTimeout(wait);
    now = draw();
    el.src = `${import.meta.env.BASE_URL}music/${now.file}.m4a`;
    play();
  };
  el.addEventListener('ended', () => { wait = window.setTimeout(advance, GAP); });
  // (A file that will not load: on to the next, not at once, so a dead
  // connection is not hammered.)
  el.addEventListener('error', () => { wait = window.setTimeout(advance, GAP * 3); });
  const wake = (): void => { if (held) play(); };
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
  // Silent while the game is not in front.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) el.pause();
    else if (now && !el.ended) play();
  });
  if (volume > 0) advance();

  return {
    get now() { return now; },
    get themeTime() { return now?.file === THEME && !el.paused && !el.ended && el.currentTime > 0 ? el.currentTime : null; },
    get volume() { return volume; },
    set volume(v: number) {
      volume = Math.min(1, Math.max(0, v));
      el.volume = volume;
      try { localStorage.setItem(KEY, JSON.stringify({ music: volume })); } catch { /* (not remembered) */ }
      if (volume <= 0) el.pause();
      else if (!now) advance();
      else if (el.paused && !el.ended) play();
    },
    next(quiet = 0) {
      if (volume <= 0) return;
      if (quiet <= 0) { advance(); return; }
      el.pause();
      clearTimeout(wait);
      wait = window.setTimeout(advance, quiet);
    },
  };
}
