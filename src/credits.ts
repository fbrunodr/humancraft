// Who made what the game is built with, as its menu shows it (main.ts): the music's editions and instruments, the
// recordings, the paintings, the textures, the code it stands on. (The full lists, a line a file: CREDITS.txt in
// public/music and public/sfx. A piece with no note here is from a public-domain edition of the Mutopia Project.)
import { MENU_ART } from './menuArt.ts';
import { TRACKS } from './audio.ts';
import { ERA_ART } from './eraArt.ts';

const EDITION: Partial<Record<string, string>> = {
  'liszt-consolation': 'typeset by Ryan Prince for the Mutopia Project · CC BY 3.0',
  'pachelbel-canon': 'typeset by Michael Fischer v. Mollard for the Mutopia Project · CC BY 4.0',
  'chopin-nocturne': 'First Editions of Fryderyk Chopin\'s Music © 2017–2021 The Fryderyk Chopin Institute (nifc.pl, chopinscores.org) · CC BY 4.0',
  'bach-goldberg-aria': 'the Open Goldberg Variations, edited by Werner Schweer · public domain',
  'beethoven-moonlight': 'after the arrangement for two guitars by F. Tárrega and J. J. Olson · public domain',
  'tchaikovsky-swan': 'the suite as typeset by Eugene Gajewski, 2024 (IMSLP) · public domain',
  'strauss-zarathustra': 'set from the first edition\'s full score (Aibl, 1896) · public domain',
};
// Those who recorded the sounds of the fight and gave them to the public domain (Freesound).
const RECORDISTS = ['AdamHarvester', 'Ali_6868', 'alienbomb', 'Artmasterrich', 'bevibeldesign', 'Blankened', 'bruno.auzet', 'Christopherderp', 'CogFireStudios', 'craigsmith', 'Daleonfire', 'Dalesome', 'derplayer', 'Diramus', 'discofield', 'DUDE_X-SoundLab', 'egomassive', 'fennelliott', 'FlashTrauma', 'GameWithBepis', 'GaryQ', 'Hakren', 'InMotionAudio', 'insanity54', 'Isaac200000', 'Jace', 'janbezouska', 'Jarusca', 'jayfrosting', 'jbeetle', 'JoeDinesSound', 'joelcarrsound', 'Jofae', 'JohnBuhr', 'Jon285', 'Kastenfrosch', 'Kneeling', 'LeMudCrab', 'LilMati', 'loudernoises', 'magnuswaker', 'Max_Headroom', 'micahlg', 'michorvath', 'minituffy', 'Mixedupmoviestuff', 'mlsulli', 'modusmogulus', 'morganpurkis', 'Mozfoo', 'MrFossy', 'mrspivey', 'Mythmazter', 'nekoninja', 'NenadSimic', 'ninebilly', 'NoteSwiper', 'Nox_Sound', 'Pól', 'PorkMuncher', 'Qat', 'qubodup', 'Qvantor', 'Salsero_classic', 'saturdaysoundguy', 'shadoWisp', 'ShangusBurger', 'ShawnyBoy', 'spookymodem', 'spycrah', 'sukondi', 'SuperPhat', 'TheBuilder15', 'thefsoundman', 'Twisted_Euphoria', 'unfa', 'Vesperia94', 'vmgraw', 'Willlewis', 'worthahep88', 'wubitog'];

const esc = (x: string): string => x.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export function creditsHtml(): string {
  const by = new Map<string, typeof TRACKS[number][]>();
  for (const t of TRACKS) by.set(t.by, [...(by.get(t.by) ?? []), t]);
  const music = [...by].map(([who, ts]) => `<div><b>${esc(who)}</b>${ts.map((t) => `<span>${esc(t.title)}${EDITION[t.file] ? `<small>${esc(EDITION[t.file]!)}</small>` : ''}</span>`).join('')}</div>`).join('');
  const art = Object.values(ERA_ART).map((a) => `<div><b>${esc(a.by)}</b><span>${esc(a.title)}, ${esc(a.year)}<small>${esc(a.at)}</small></span></div>`).join('');
  return `<span class="label">Music</span>
    <p class="note">Public-domain works, rendered for this game from free editions of their scores: the Mutopia Project's, unless said.</p>
    <div class="names">${music}</div>
    <p class="note">Played on the Salamander Grand Piano by Alexander Holm (SoundFont by FreePats · CC BY 3.0) and the MuseScore General SoundFont (Frank Wen, Michael Cowgill, S. Christian Collins, Ethan Winer, Michael Schorsch · MIT), through FluidSynth.</p>
    <span class="label">Sounds of the fight</span>
    <p class="note">Recordings given to the public domain on Freesound by ${RECORDISTS.map(esc).join(', ')}.</p>
    <span class="label">Paintings</span>
    <div class="names">${art}${MENU_ART.map((a) => `<div><b>${esc(a.by)}</b><span>${esc(a.title)}, ${esc(a.year)}<small>${esc(a.at)} · behind the menu</small></span></div>`).join('')}</div>
    <span class="label">Also</span>
    <p class="note">The opening's stars from the Hipparcos and Tycho-2 catalogues (European Space Agency). Its moon and world from NASA's maps (the Lunar Reconnaissance Orbiter's mosaic, the Blue Marble · public domain). Ground textures from Poly Haven (public domain). Drawn with three.js (MIT). Set in JetBrains Mono (SIL Open Font License); the opening and the game's name in Gillius ADF by Hirwen Harendal (GPL, with the font exception).</p>`;
}
