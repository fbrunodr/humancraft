import './game.css';
import { Game, HUMAN, type City, type Unit } from './game.ts';
import { loadSettings, saveSettings, resolutionName, isResolution } from './settingsMenu.ts';
import { Minimap } from './minimap.ts';
import { icon, type IconKey } from './icons.ts';
import { TECH_KEYS } from './techs.ts';
import { POLITICS_KEYS } from './politics.ts';
import { TRAIT_KEYS } from './identity.ts';
import { LEVELS, DEFAULT_LEVEL } from './aiPolicy.ts';
import { aiTurn } from './ai.ts';
import { TUTORIALS, type TutorialScene, type Tutorial } from './tutorials.ts';
import { saveGame, loadGame, saveInfo } from './save.ts';
import { VERSION } from './version.ts';
import { trueStartsOf } from './mapPaint.ts';
import { putSave, getSave, downloadSave, pickSave, AUTOSAVE } from './saveStore.ts';
import { GlobeRenderer, RESOLUTIONS, type DebugView, type Selection, type TileMark } from './render.ts';
import { UI, assertNever, attackInput, modeOf, wonderPicked, tip, noticeLook, type Action, type Placing, type NextStep } from './ui.ts';
import { Sheets } from './sheets.ts';
import { gameLogId } from './gameLog.ts';
import { USE, ERAS, type EraIndex } from './cities.ts';
import { ERA_ART } from './eraArt.ts';
import { startMusic } from './audio.ts';
import { creditsHtml } from './credits.ts';
import { mountIntroFilm, FANFARES, FILM_END } from './introFilm.ts';
import { nextMenuArt } from './menuArt.ts';
import { startEffects, type Sound } from './sfx.ts';
import type { ArchCiv } from './architecture.ts';
import { CIVS, MAP_SCRIPTS, MAP_SIZES, GAME_SPEEDS, DEFAULT_SPEED, type GameSpeedKey, isMapScript, tileCount, unitDef, domainOf, isWonder, type MapScriptKey, type MapSizeKey } from './rules.ts';
import { canShoot } from './unitClasses.ts';

// The soundtrack, from the first screen on (audio.ts).
const music = startMusic();
// The sound effects (sfx.ts). Every button pressed is heard.
const effects = startEffects();
// (A letter torn up: its own sound.)
addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('button, select, [data-sheet], [data-notice]')) effects.play(e.target.closest('[data-do="tradeCancel"]') ? 'tear' : 'click'); }, true);
const isMapSize = (s: string): s is MapSizeKey => s in MAP_SIZES;

// The dev tools (each its own page), and what each is for.
const DEV_TOOLS: readonly { href: string; name: string; what: string }[] = [
  { href: 'gallery.html', name: 'Gallery', what: 'Every prop, plant and animal' },
  { href: 'buildings.html', name: 'Buildings', what: 'Houses and city buildings, civ by civ' },
  { href: 'units.html', name: 'Units', what: 'Every unit, its animations, and battles' },
  { href: 'wonders.html', name: 'Wonders', what: 'The wonders, side by side' },
  { href: 'city_lab.html', name: 'City lab', what: 'Cities of every civ on a globe' },
  { href: 'city_lab.html?stress', name: 'Stress test', what: 'The heaviest scene, for the frame rate' },
  { href: 'city_samples.html', name: 'City samples', what: 'Painted cities, one beside another' },
  { href: 'world_view.html', name: 'World view', what: 'A generated world, with no game on it' },
  { href: 'map_editor.html', name: 'Map editor', what: 'Draw a map by hand' },
  { href: 'icons.html', name: 'Icons', what: 'Every pictogram, and what it stands for' },
];
const isCiv = (s: string): s is ArchCiv => CIVS.some((c) => c.name === s);

// The intro's lines (the first screens, below).
const INTRO: readonly string[] = [
  'Ten thousand years ago, a people chose a place and stayed.',
  'What they build, grow and believe from here is yours to decide.',
  'One world, a whole globe of it. No two histories alike.',
];
// Tips for new players (what one who knows Civilization would get wrong here): shown on the first screen, one at a time.
const TIPS: readonly string[] = [
  '<b>Right button to move.</b> Select a unit with the left button; send it with the right.',
  '<b>Cities do not defend themselves.</b> An empty city falls to whoever walks in. Keep a unit in it.',
  '<b>Land grows by boroughs.</b> A wonder built beside a city claims the land around it, too.',
  '<b>You are the software running in your brain.</b> The mind is tightly coupled to your body, so take care of your health.',
];

// The start screen: Play (then the game's setup: who to play as, the world, the rivals) or the dev tools.
function showStartScreen(): void {
  // (The screen: the globe behind (drawn: game.css), and what is shown over it, `menu`, written anew from screen to screen.)
  const shell = document.getElementById('start')!;
  shell.innerHTML = '<div class="sky"></div><div class="globe"></div><div class="body"></div>';
  // (The opening's picture, behind its words: introFilm.ts.)
  const film = mountIntroFilm(shell.querySelector<HTMLElement>('.sky')!);
  // (A painting behind the menu, another each time: menuArt.ts, game.css.)
  shell.classList.add('art');
  const painting = nextMenuArt(), paintingUrl = `${import.meta.env.BASE_URL}menu/${painting.file}.webp`;
  shell.style.setProperty('--art', `url("${paintingUrl}")`);
  shell.style.setProperty('--art-keep', painting.keep);
  // (Fetched while the opening plays. The menu waits for it: never the menu with its picture still to come.)
  const art = new Promise<void>((done) => { const img = new Image(); img.onload = img.onerror = () => done(); img.src = paintingUrl; });
  const LOADING = 2000;
  const menu = shell.querySelector<HTMLElement>('.body')!;
  const params = new URLSearchParams(location.search);
  // (What is chosen is kept while going back and forth.)
  let size: MapSizeKey = 'small', script: MapScriptKey = 'continents', speed: GameSpeedKey = DEFAULT_SPEED, level = DEFAULT_LEVEL, trueStarts = true, civ: ArchCiv | 'random' = 'random', seedText = params.get('seed') ?? String(Math.floor(Math.random() * 1e6));
  const pLevel = Number(params.get('level') ?? NaN);
  if (Number.isInteger(pLevel) && pLevel >= 0 && pLevel < LEVELS.length) level = pLevel;
  const pSize = params.get('size'), pMap = params.get('map'), pCiv = params.get('civ');
  if (pSize && isMapSize(pSize)) size = pSize;
  const pSpeed = params.get('speed');
  if (pSpeed && pSpeed in GAME_SPEEDS) speed = pSpeed as GameSpeedKey;
  if (pMap && isMapScript(pMap)) script = pMap;
  if (pCiv && isCiv(pCiv)) civ = pCiv;
  const on = (sel: string, f: (b: HTMLElement) => void) => menu.querySelectorAll<HTMLElement>(sel).forEach((b) => b.addEventListener('click', () => f(b)));

  // The first screen: the name alone, waiting for a key. (A browser plays no sound until the player has done
  // something: the key, or the click, is what starts the music, audio.ts, at the theme's first bar.)
  function title(): void {
    front('title');
    menu.innerHTML = '<div class="front"><p class="press">Press any key</p></div>';
    // (The stars, until the key.)
    let waiting = true;
    const stars = (): void => { if (!waiting) return; film.at(-1); requestAnimationFrame(stars); };
    stars();
    const go = (e: Event): void => {
      if (e instanceof KeyboardEvent && (e.metaKey || e.ctrlKey || e.altKey || ['Shift', 'Tab', 'CapsLock'].includes(e.key))) return;
      removeEventListener('keydown', go); menu.removeEventListener('pointerdown', go);
      waiting = false;
      intro();
    };
    addEventListener('keydown', go); menu.addEventListener('pointerdown', go);
  }
  // The intro: a sunrise over the limb of a dark world, to the game's theme (introFilm.ts): a line of words in each
  // of its first stretches (the second with the trumpets' first call, the third on the first fanfare), on the second
  // fanfare whose production it is, the game's name at the third fanfare, held through the last chord; then the menu, at once. Any key
  // or click goes on to it. Its clock is the music's own where the music plays (the picture keeps to the fanfares
  // whenever the piece really started), the wall's otherwise. Shown every time.
  const LINES_AT = [[6, 16.5], [19.2, 27], [FANFARES[0], FANFARES[0] + 13.5], [FANFARES[1], FANFARES[1] + 13.5]] as const;
  function intro(): void {
    front('title');
    menu.innerHTML = `<div class="front film"><ol class="intro">${INTRO.map((l) => `<li>${l}</li>`).join('')}<li class="by">A Francisco Bruno production</li></ol><h1 class="filmname">Human craft</h1><button class="skip">Skip ›</button></div>`;
    const lines = [...menu.querySelectorAll<HTMLElement>('.intro li')], name = menu.querySelector<HTMLElement>('.filmname')!;
    // (Not at once: the key or the click that opened it may come again, a key held or a double click.)
    const since = performance.now();
    let over = false;
    const done = (e?: Event): void => {
      if (over || (e && performance.now() - since < 700)) return;
      over = true;
      removeEventListener('keydown', done); menu.removeEventListener('pointerdown', done);
      // (A breath between the film and the menu, always: a word that it is loading, on black, LOADING at the least and
      // for as long as the menu's picture is still to come. Then the menu, at once.)
      menu.innerHTML = '<div class="loading">Loading…</div>';
      shell.dataset['front'] = 'wait';
      // (The theme ends with its film: silence through the wait, then another piece with the menu. The music running
      // on unbroken while the picture jumped felt wrong.)
      music.next(LOADING);
      void Promise.all([art, new Promise((r) => setTimeout(r, LOADING))]).then(home);
    };
    const frame = (): void => {
      if (over) return;
      const t = music.themeTime ?? (performance.now() - since) / 1000;
      film.at(t);
      lines.forEach((l, i) => l.classList.toggle('on', t >= LINES_AT[i]![0] && t < LINES_AT[i]![1]));
      name.classList.toggle('on', t >= FANFARES[2] - 0.1 && t < FILM_END - 4);
      if (t >= FILM_END) { done(); return; }
      requestAnimationFrame(frame);
    };
    frame();
    addEventListener('keydown', done); menu.addEventListener('pointerdown', done);
  }
  // (Which of the first screens is up: where the globe behind stands, game.css.)
  const front = (k: 'title' | 'home' | 'launch'): void => { shell.dataset['front'] = k; };

  // The menu's frame, the same on every page of it: the game's name and the list to the left, and to the right the
  // tips (the menu itself) or a page's pane of dark glass; the painting behind stays where it is.
  type Page = 'play' | 'load' | 'learn' | 'credits' | 'tools';
  const DEV = import.meta.env.DEV || params.has('dev');
  // (The game left off: kept at the end of every turn. Read once.)
  const left = getSave(AUTOSAVE).then((text) => { const info = text === null ? null : saveInfo(text); return text !== null && info?.current ? { text, info } : null; }).catch(() => null);
  function page(active: Page | null, heading = '', body = '', back: () => void = home): void {
    front('home');
    const item = (k: Page, label: string): string => `<button data-go="${k}"${active === k ? ' class="on"' : ''}>${label}</button>`;
    menu.innerHTML = `<div class="front${active ? ' paged' : ''}"><div class="col">
      <div class="name"><h1 class="word">Human craft</h1><p>${VERSION}</p></div>
      <nav class="items"><button data-go="continue" hidden></button>${item('play', 'New game')}${item('load', 'Load a saved game')}<hr>${item('learn', 'Tutorials')}${item('credits', 'Credits')}${DEV ? item('tools', 'Dev tools') : ''}</nav>
      <p class="note" id="loadNote" hidden></p>
    </div>${active
      ? `<section class="pane"><header><button class="back" data-back>‹ Back</button><h2>${heading}</h2><span class="esc"><kbd>Esc</kbd></span></header><div class="panebody">${body}</div></section>`
      : `<aside class="tips"><h3>Tips for new players</h3><p></p><div class="dots">${TIPS.map(() => '<i></i>').join('')}</div></aside>`}
      <p class="artcap">${painting.by} · ${painting.title} · ${painting.year}</p></div>`;
    on('[data-go="play"]', setup);
    on('[data-go="learn"]', learn);
    on('[data-go="credits"]', credits);
    on('[data-go="tools"]', tools);
    on('[data-go="load"]', () => { void pickSave().then((text) => { if (text !== null) load(text); }); });
    on('[data-back]', back);
    void left.then((kept) => {
      const b = menu.querySelector<HTMLElement>('[data-go="continue"]');
      if (!b || !kept) return;
      b.textContent = 'Continue';
      b.append(Object.assign(document.createElement('small'), { textContent: `${kept.info.civ} · turn ${kept.info.turn}` }));
      b.classList.add('first');
      b.hidden = false;
      b.addEventListener('click', () => load(kept.text));
    });
  }
  // (A saved game, loaded: the world made again from its seed, its state put back.)
  function load(text: string): void {
    const info = saveInfo(text), note = document.getElementById('loadNote');
    const say = (m: string) => { if (note) { note.textContent = m; note.hidden = false; } };
    if (!info) { say('That is not a saved game.'); return; }
    if (!info.current) {
      // (Where the game is served by version (…/humancraft/v0.3/), the save's own version is a step away: ../?rules=N.)
      say(`That game was saved with ${info.made}; this is ${VERSION}. It plays under v${info.version} of the game only.`);
      if (note && /\/v\d+\.\d+\/$/.test(location.pathname)) {
        const a = document.createElement('a');
        a.href = `../?rules=${info.version}`;
        a.textContent = ` Open v${info.version} of the game, and load it there.`;
        note.append(a);
      }
      return;
    }
    launch(`Turn ${info.turn} · you lead the`, info.civ, 'Restoring the game', () => ({ game: loadGame(text) }));
  }
  // The way into a game: what is being done said as it is done, each step a block of work with the screen drawn
  // between: the game made (or read, or a lesson set), the globe's ground and all that stands on it built, the
  // interface and the first view. (The second is nearly all of the wait.)
  function launch(lead: string, name: string, first: string, make: () => { game: Game; lesson?: { tutorial: Tutorial; scene: TutorialScene } }): void {
    front('launch');
    const steps = [first, 'Sculpting the terrain', 'Opening the first turn'], DONE = [3, 82, 100];
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)]!.replace(/<[^>]+>/g, '');
    menu.innerHTML = `<div class="front launch"><div class="box"><span class="lead">${lead}</span><h1>${name}</h1>
      <ol class="steps">${steps.map((x) => `<li>${x}</li>`).join('')}</ol><div class="bar"><i></i></div><p class="tip">${tip}</p></div></div>`;
    const lis = [...menu.querySelectorAll<HTMLElement>('.steps li')], bar = menu.querySelector<HTMLElement>('.bar i')!;
    const at = (k: number): Promise<void> => {
      lis.forEach((li, i) => { li.className = i < k ? 'done' : i === k ? 'now' : ''; });
      bar.style.width = `${k === 0 ? 0 : DONE[k - 1]!}%`;
      // (Drawn before the work goes on: a frame, and the one after it.)
      return new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => r())); });
    };
    void (async () => {
      await at(0);
      const made = make();
      await at(1);
      const view = new GlobeRenderer(document.getElementById('c') as HTMLCanvasElement, made.game);
      await at(2);
      startGame(made.game, made.lesson ?? null, view);
      shell.remove();
    })();
  }

  function home(): void {
    page(null);
    // (The tips: one at a time, the next after a while or at a click.)
    const tips = menu.querySelector<HTMLElement>('.tips')!, tipText = tips.querySelector('p')!;
    let tip = Math.floor(Math.random() * TIPS.length);
    const showTip = (): void => { tipText.innerHTML = TIPS[tip]!; tips.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === tip)); };
    const nextTip = (): void => { tip = (tip + 1) % TIPS.length; showTip(); };
    showTip();
    // (A click begins the wait anew: the tip clicked to is shown its full time.)
    let turning = 0;
    const wait = (): void => { clearInterval(turning); turning = window.setInterval(() => { if (!tips.isConnected) clearInterval(turning); else if (!document.hidden) nextTip(); }, 6500); };
    tips.addEventListener('click', () => { nextTip(); wait(); });
    wait();
  }
  // Who made what the game is built with (credits.ts; in a game: its menu's page).
  function credits(): void {
    page('credits', 'Credits', `<div class="credits">${creditsHtml()}</div>`);
  }
  // The tutorials: a small prepared game to each system (tutorials.ts), in the order to take them.
  function learn(): void {
    page('learn', 'Tutorials', `<ol class="path">${TUTORIALS.map((t) => `<li><a href="#" data-learn="${t.key}"><span><b>${t.name}</b>${t.what}</span></a></li>`).join('')}</ol>`);
    on('[data-learn]', (b) => {
      const t = TUTORIALS.find((x) => x.key === b.dataset['learn']);
      if (!t) return;
      launch('Tutorial', t.name, 'Setting the lesson', () => { const scene = t.build(); return { game: scene.game, lesson: { tutorial: t, scene } }; });
    });
  }
  function tools(): void {
    page('tools', 'Dev tools', `<div class="toollist"><a href="#" data-go="ahead"><b>A game under way</b><span>A world played on by its civs to some turn, then yours</span></a>${DEV_TOOLS.map((t) => `<a href="${t.href}"><b>${t.name}</b><span>${t.what}</span></a>`).join('')}</div>`);
    on('[data-go="ahead"]', ahead);
  }
  // A game under way: a world made from a seed and played on by its civs, the player's own among them, up to a turn
  // (drawn anywhere in the game's length, unless given), then handed over: a game to look at as it stands at any age,
  // with no hours of play before. (One that ends first, or leaves the player's civ dead, is played again to a turn before that.)
  function ahead(): void {
    let aSize: MapSizeKey = 'small';
    page('tools', 'A game under way', `      <span class="label">World</span>
      <div class="sizes">${(Object.keys(MAP_SIZES) as MapSizeKey[]).filter((k) => k !== 'large').map((k) => `<button data-size="${k}"><b>${MAP_SIZES[k].name}</b><span>${MAP_SIZES[k].players} civs</span></button>`).join('')}</div>
      <span class="label">Turn <small>· empty: any, to the game's end</small></span>
      <div class="seedrow"><input id="aturn" type="text" inputmode="numeric" placeholder="any"></div>
      <span class="label">Seed</span>
      <div class="seedrow"><input id="aseed" type="text" inputmode="numeric" value="${Math.floor(Math.random() * 1e6)}"></div>
      <button id="ago" class="primary">Play it on</button>`, tools);
    const mark = () => menu.querySelectorAll<HTMLElement>('[data-size]').forEach((b) => b.classList.toggle('active', b.dataset['size'] === aSize));
    mark();
    on('[data-size]', (b) => { const k = b.dataset['size'] ?? ''; if (isMapSize(k)) { aSize = k; mark(); } });
    on('#ago', () => {
      const seed = Number((document.getElementById('aseed') as HTMLInputElement).value) || 1, asked = Number((document.getElementById('aturn') as HTMLInputElement).value) || 0;
      const as = CIVS[Math.floor(Math.random() * CIVS.length)]!.name;
      const make = (): Game => { const g = new Game({ size: aSize, seed, script: 'continents', level: DEFAULT_LEVEL, civ: as, speed: DEFAULT_SPEED }); g.players[HUMAN]!.isHuman = false; return g; };
      front('launch');
      menu.innerHTML = '<div class="loading">Shaping the world…</div>';
      const say = (m: string) => { const el = menu.querySelector('.loading'); if (el) el.textContent = m; };
      const pause = () => new Promise<void>((r) => { setTimeout(r, 0); });
      void (async () => {
        await pause();
        let g = make(), goal = asked > 0 ? Math.min(asked, g.turnLimit - 1) : 2 + Math.floor(Math.random() * (g.turnLimit - 2));
        for (;;) {
          while (g.turn < goal && !g.over && g.players[HUMAN]!.alive) {
            aiTurn(g, g.players[HUMAN]!);
            g.endTurn();
            if (g.turn % 2 === 0) { say(`The ${as} and their rivals play on: turn ${g.turn} of ${goal}…`); await pause(); }
          }
          if (!g.over && g.players[HUMAN]!.alive) break;
          // (It ended first: again, to a turn before its end.)
          goal = 1 + Math.floor(Math.random() * Math.max(1, g.turn - 3));
          g = make();
        }
        // (Handed over: its units wait for orders, none still on an errand of the AI's.)
        const me = g.players[HUMAN]!;
        me.isHuman = true;
        for (const u of g.units) if (u.owner === HUMAN) { u.goal = null; u.goalMode = null; u.aiTarget = null; }
        g.updateVisibility();
        g.log(`You lead the ${me.name} from turn ${g.turn}.`);
        startGame(g);
        shell.remove();
      })();
    });
  }
  function setup(): void {
    const sizes = (Object.keys(MAP_SIZES) as MapSizeKey[]).map((k) => {
      const s = MAP_SIZES[k];
      return `<button data-size="${k}"><b>${s.name}</b><span>${tileCount(s.n).toLocaleString()} tiles · ${s.players} civs</span></button>`;
    }).join('');
    const offered = Object.keys(MAP_SCRIPTS) as MapScriptKey[];
    const scripts = offered.map((k) => `<button data-script="${k}">${MAP_SCRIPTS[k].name}</button>`).join('');
    page('play', 'New game', `      <span class="label">Play as</span>
      <div class="civs"><button data-civ="random"><i class="any">?</i>Random</button>${CIVS.map((c) => `<button data-civ="${c.name}"><i style="background:${c.color}"></i>${c.name}</button>`).join('')}</div>
      <span class="label">World</span>
      <div class="sizes">${sizes}</div>
      ${offered.length > 1 ? `<span class="label">Lands</span>
      <div class="scripts">${scripts}</div>` : ''}
      <span class="label">Speed</span>
      <div class="scripts">${(Object.keys(GAME_SPEEDS) as GameSpeedKey[]).map((k) => `<button data-speed="${k}">${GAME_SPEEDS[k].name}</button>`).join('')}</div>
      <span class="label" data-true>Starting places</span>
      <div class="scripts" data-true><button data-starts="true">True locations</button><button data-starts="fair">Balanced</button></div>
      <span class="label">Rivals</span>
      <div class="scripts">${LEVELS.map((l, i) => `<button data-level="${i}">${l.name}</button>`).join('')}</div>
      <span class="label">Seed <small>· the same seed makes the same world</small></span>
      <div class="seedrow"><input id="seed" type="text" inputmode="numeric" value="${seedText.replace(/[^0-9]/g, '')}"><button id="dice">Another</button></div>
      <button id="go" class="primary">Begin</button>`);
    // (A map made for one size of world is played on that size: the Earth on the large one.)
    const only = (): MapSizeKey | undefined => (MAP_SCRIPTS[script] as { only?: MapSizeKey }).only;
    const mark = () => {
      if (only()) size = only()!;
      // (True starting places, where the map has them painted for this size; then only the civs that have one can be played.)
      const places = trueStartsOf(script, size), hasTrue = Object.keys(places).length >= 2;
      // (By its style: the card's own rules for labels and rows would show a merely `hidden` one.)
      menu.querySelectorAll<HTMLElement>('[data-true]').forEach((el) => { el.style.display = hasTrue ? '' : 'none'; });
      menu.querySelectorAll<HTMLElement>('[data-starts]').forEach((b) => b.classList.toggle('active', (b.dataset['starts'] === 'true') === trueStarts));
      if (hasTrue && trueStarts && civ !== 'random' && places[civ] === undefined) civ = 'random';
      menu.querySelectorAll<HTMLButtonElement>('[data-civ]').forEach((b) => { b.disabled = hasTrue && trueStarts && b.dataset['civ'] !== 'random' && places[b.dataset['civ'] ?? ''] === undefined; });
      menu.querySelectorAll<HTMLButtonElement>('[data-size]').forEach((b) => { b.disabled = only() !== undefined && b.dataset['size'] !== only(); });
      menu.querySelectorAll<HTMLElement>('[data-civ]').forEach((b) => b.classList.toggle('active', b.dataset['civ'] === civ));
      menu.querySelectorAll<HTMLElement>('[data-size]').forEach((b) => b.classList.toggle('active', b.dataset['size'] === size));
      menu.querySelectorAll<HTMLElement>('[data-script]').forEach((b) => b.classList.toggle('active', b.dataset['script'] === script));
      menu.querySelectorAll<HTMLElement>('[data-level]').forEach((b) => b.classList.toggle('active', Number(b.dataset['level']) === level));
      menu.querySelectorAll<HTMLElement>('[data-speed]').forEach((b) => b.classList.toggle('active', b.dataset['speed'] === speed));
    };
    mark();
    const seedBox = document.getElementById('seed') as HTMLInputElement;
    seedBox.addEventListener('input', () => { seedText = seedBox.value; });
    on('[data-civ]', (b) => { const c = b.dataset['civ'] ?? ''; civ = isCiv(c) ? c : 'random'; mark(); });
    on('[data-level]', (b) => { level = Number(b.dataset['level']); mark(); });
    on('[data-starts]', (b) => { trueStarts = b.dataset['starts'] === 'true'; mark(); });
    on('[data-speed]', (b) => { const s = b.dataset['speed'] ?? ''; if (s in GAME_SPEEDS) { speed = s as GameSpeedKey; mark(); } });
    on('[data-script]', (b) => { const s = b.dataset['script'] ?? ''; if (isMapScript(s)) { script = s; mark(); } });
    on('[data-size]', (b) => { const s = b.dataset['size'] ?? ''; if (isMapSize(s)) { size = s; mark(); } });
    on('#dice', () => { seedBox.value = seedText = String(Math.floor(Math.random() * 1e6)); });
    on('#go', () => {
      const seed = Number(seedBox.value) || 1;
      // (Random: any civ, drawn here, not by the seed: the same seed makes the same world whoever plays it.)
      const places = trueStartsOf(script, size), real = trueStarts && Object.keys(places).length >= 2;
      const pool = real ? CIVS.filter((c) => places[c.name] !== undefined) : CIVS;
      const as = civ === 'random' ? pool[Math.floor(Math.random() * pool.length)]!.name : civ;
      launch('You lead the', as, 'Making the world', () => ({ game: new Game({ size, seed, script, level, civ: as, speed, ...(real ? { trueStarts: true } : {}) }) }));
    });
  }
  // (Esc: back to the first screen.)
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.isConnected) menu.querySelector<HTMLElement>('[data-back]')?.click(); });
  // (Opened with a world or a civ in the address, a dev's shortcut: straight to the menu.)
  if (['seed', 'size', 'map', 'civ', 'level', 'speed'].some((k) => params.has(k))) home(); else title();
}

function startGame(game: Game, lesson: { tutorial: Tutorial; scene: TutorialScene } | null = null, made: GlobeRenderer | null = null): void {
  const sizeKey = game.options.size, seed = game.seed;
  // (Its view, where the menu's way in has made it already, to say so between the two.)
  const view = made ?? new GlobeRenderer(document.getElementById('c') as HTMLCanvasElement, game);
  view.take = (bank, delay, gain, len) => effects.sample(bank, delay, gain, len);
  view.allowWalk = false; // (the ground is walked on the dev pages only: V is a missionary's key here)
  const ui = new UI(game, act);
  // (Dev: the game to look at from the console: select a unit, redraw.)
  if (import.meta.env.DEV) Object.assign(window, { __game: { game, view, refresh: () => refresh(), select: (u: Unit) => { sel = { kind: 'unit', unit: u }; refresh(); }, selectCity: (c: City) => { selectCity(c); refresh(); } } });
  // The record of the game (gameLog.ts): sent to the dev server each turn
  // (logs/<id>.jsonl), downloadable from the Log sheet.
  const logId = gameLogId(sizeKey, seed);
  let logged = 0;
  const flushLog = () => {
    if (!import.meta.env.DEV || logged >= game.events.length) return;
    const lines = game.events.slice(logged).map((e) => JSON.stringify(e)).join('\n') + '\n';
    logged = game.events.length;
    void fetch(`/__log?game=${encodeURIComponent(logId)}`, { method: 'POST', body: lines }).catch(() => { /* (no dev server: kept in memory) */ });
  };
  const downloadLog = () => {
    const blob = new Blob([game.events.map((e) => JSON.stringify(e)).join('\n') + '\n'], { type: 'application/x-ndjson' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${logId}.jsonl`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const sheets = new Sheets(game, () => refresh());
  ui.onMilitaryOpen = () => sheets.close();
  view.onTileHover = onHover;
  view.onTileClick = onClick;
  // Dev-only handle for profiling from the browser console or test scripts.
  if (import.meta.env.DEV) Object.assign(window, { __globe: { game, view } });
  const minimap = new Minimap(game, view, document.getElementById('minimap')!);

  // The lenses (over the minimap): the hex grid, the tiles' yields, the
  // resources' medallions, the strategic view (the land as a flat map).
  const lensBox = document.getElementById('lenses')!;
  const LENSES: readonly { key: string; icon: IconKey; name: string; sub: string; on: () => boolean; toggle: () => void }[] = [
    { key: 'grid', icon: 'grid', name: 'Hex grid', sub: 'H', on: () => view.gridOn, toggle: () => view.setGrid(!view.gridOn) },
    { key: 'yields', icon: 'food', name: 'Yields', sub: 'Y · what each tile gives, from close by', on: () => view.yieldsOn, toggle: () => view.setYields(!view.yieldsOn) },
    { key: 'resources', icon: 'gem', name: 'Resources', sub: 'Their medallions on the map, from close by', on: () => view.resourcesOn, toggle: () => view.setResourceIcons(!view.resourcesOn) },
    { key: 'strategic', icon: 'map', name: 'Strategic view', sub: 'M · the land as a flat map', on: () => view.view === 'strategic', toggle: () => setView(view.view === 'strategic' ? 'normal' : 'strategic') },
  ];
  const drawLenses = () => {
    const html = LENSES.map((l) => `<button data-lens="${l.key}" class="${l.on() ? 'active' : ''}" ${tip(l.name, l.sub)}>${icon(l.icon)}</button>`).join('');
    if (lensBox.dataset['html'] !== html) { lensBox.dataset['html'] = html; lensBox.innerHTML = html; }
  };
  lensBox.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-lens]');
    LENSES.find((l) => l.key === b?.dataset['lens'])?.toggle();
    drawLenses();
  });

  // Views of the land (render.ts): the game's, the strategic one, and the
  // debug ones (height map with contours, water by source, the painting's
  // tiles), from the menu or with J.
  const VIEWS: DebugView[] = ['normal', 'height', 'water', 'paint'];
  const VIEW_NAME: Record<DebugView, string> = { normal: 'The world', strategic: 'Strategic', height: 'Debug: heights', water: 'Debug: water', paint: 'Debug: painted tiles', overdraw: 'Debug: overdraw', quads: 'Debug: quad waste' };
  const setView = (m: DebugView) => { view.setView(m); drawLenses(); };
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'j') setView(VIEWS[(VIEWS.indexOf(view.view) + 1) % VIEWS.length]!);
    else if (k === 'm') setView(view.view === 'strategic' ? 'normal' : 'strategic');
    else if (k === 'y') view.setYields(!view.yieldsOn);
    // (H is the renderer's own: the buttons follow.)
    setTimeout(drawLenses);
  });

  // The menu (the top bar's button, or Esc with nothing selected): graphics
  // (remembered in this browser: settingsMenu.ts), the interface, the keys.
  const settings = loadSettings(view);
  view.setShadows(settings.shadows);
  view.setToneMapping(settings.toneMapping);
  view.setResolution(settings.resolution);
  const menuBox = document.getElementById('menu')!, fpsBox = document.getElementById('fps')!;
  const pref = (k: string): boolean => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
  const setPref = (k: string, on: boolean) => { try { localStorage.setItem(k, on ? '1' : '0'); } catch { /* (not remembered) */ } };
  fpsBox.classList.toggle('hidden', !pref('civ.fps'));
  const KEYS: readonly [string, string][] = [
    ['Drag', 'move across the globe'], ['Wheel', 'zoom (the view tilts as it nears the ground)'],
    ['Right-drag', 'turn and tilt'], ['<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>', 'move'],
    ['<kbd>Q</kbd><kbd>E</kbd>', 'turn'], ['<kbd>T</kbd><kbd>G</kbd> · <kbd>Z</kbd><kbd>X</kbd>', 'tilt · zoom'],
    ['Click', 'select (again: the next thing on the tile)'], ['Right-click', 'move or attack (<kbd>Shift</kbd>: the other way of attacking)'],
    ['<kbd>Enter</kbd>', 'what needs doing next, then end the turn'], ['<kbd>Shift</kbd><kbd>Enter</kbd>', 'end the turn now'],
    ['<kbd>N</kbd> <kbd>Tab</kbd>', 'next unit'], ['<kbd>C</kbd>', 'centre on the selection'],
    ['<kbd>B</kbd>', 'found a city'], ['<kbd>I</kbd> <kbd>L</kbd> <kbd>O</kbd>', 'a worker: improve the land · lay a road · build a fort'],
    ['<kbd>V</kbd>', 'a missionary: preach in the city it stands in or beside'],
    ['<kbd>F</kbd>', 'fortify (a civilian: sleep until woken)'], ['<kbd>Space</kbd>', 'skip the unit\'s turn'],
    ['<kbd>P</kbd>', 'pillage'],
    ['<kbd>H</kbd> <kbd>Y</kbd> <kbd>M</kbd>', 'hex grid · yields · strategic view'],
    ['<kbd>Esc</kbd>', 'close, cancel, deselect; then this menu'], ['<kbd>J</kbd>', 'debug views of the land'],
  ];
  // The menu: this game in broad and what to do with it, a button to a line;
  // the settings, the controls and the log each a page of their own, with a
  // way back.
  type MenuPage = 'main' | 'settings' | 'controls' | 'log' | 'credits';
  const openMenu = (on: boolean, page: MenuPage = 'main') => {
    menuBox.classList.toggle('hidden', !on);
    if (!on) return;
    const back = '<div class="acts"><button data-page="main">Back to the menu</button></div>';
    const head = (title: string) => `<h2>${title}</h2>`;
    let body: string;
    if (page === 'settings') {
      body = `${head('Settings')}
      <span class="label">Graphics</span>
      <div class="opts">
        <label class="opt">Shadows <input type="checkbox" data-set="shadows" ${settings.shadows ? 'checked' : ''}></label>
        <label class="opt">Tone mapping <input type="checkbox" data-set="tone" ${settings.toneMapping ? 'checked' : ''}></label>
        <label class="opt">Resolution <select data-set="res">${RESOLUTIONS.map((r) => `<option value="${r}" ${r === settings.resolution ? 'selected' : ''}>${resolutionName(r)}</option>`).join('')}</select></label>
        <label class="opt">Clouds <input type="checkbox" data-set="clouds" ${view.clouds ? 'checked' : ''}></label>
        <label class="opt">Blue sky <input type="checkbox" data-set="blueSky" ${view.blueSky ? 'checked' : ''}></label>
      </div>
      <span class="label">Sound</span>
      <div class="sound">
        <label class="opt">Effects <input type="range" data-set="effects" min="0" max="100" step="5" value="${Math.round(effects.volume * 100)}"></label>
        <label class="opt">Music <input type="range" data-set="music" min="0" max="100" step="5" value="${Math.round(music.volume * 100)}"></label>
        ${music.now && music.volume > 0 ? `<div class="opt piece"><small>${music.now.by} · ${music.now.title}</small><button data-menu="piece">Next piece</button></div>` : ''}
      </div>
      <span class="label">Interface</span>
      <div class="opts">
        <label class="opt">Frame rate counter <input type="checkbox" data-set="fps" ${fpsBox.classList.contains('hidden') ? '' : 'checked'}></label>
        <label class="opt">View of the land <select data-set="view">${(Object.keys(VIEW_NAME) as DebugView[]).filter((v) => view.costViews || (v !== 'overdraw' && v !== 'quads')).map((v) => `<option value="${v}" ${v === view.view ? 'selected' : ''}>${VIEW_NAME[v]}</option>`).join('')}</select></label>
      </div>${back}`;
    } else if (page === 'controls') {
      body = `${head('Controls')}<div class="keys">${KEYS.map(([k, what]) => `<span>${k}</span><span>${what}</span>`).join('')}</div>${back}`;
    } else if (page === 'credits') {
      body = `${head('Credits')}${creditsHtml()}${back}`;
    } else if (page === 'log') {
      // (Your own last actions, the newest first; the whole record is every player's.)
      const text = (x: string) => x.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      const mine = game.events.filter((e) => e.player === HUMAN && e.kind !== 'move' && e.kind !== 'summary').slice(-40).reverse();
      const rows = mine.map((e) => `<tr><td class="num">${e.turn}</td><td>${e.kind}</td><td><small>${text(JSON.stringify(e.data))}</small></td></tr>`).join('');
      body = `${head('Log')}<p class="note">Every action of every player, human and computer, is recorded each turn: moves, research, politics, identity, policies, battles, cities, diplomacy, and a summary of each civilization's accounts. ${game.events.length.toLocaleString()} events so far.</p>
      <div class="acts"><button data-menu="log">Save the full log <small>JSON lines</small></button><button data-page="main">Back to the menu</button></div>
      <span class="label">Your recent actions</span>
      ${rows ? `<table class="grid"><tr><th class="num">Turn</th><th>Kind</th><th>Details</th></tr>${rows}</table>` : '<p class="note">None yet.</p>'}`;
    } else {
      // (This game, in broad: who, on what world, against whom, how far in.)
      const me = game.players[HUMAN]!, o = game.options, size = MAP_SIZES[o.size];
      const facts: readonly [string, string][] = [
        ['Civilization', `<span class="swatch" style="background:${me.color}"></span>${me.name}`],
        ['Turn', `${game.turn} of ${game.turnLimit}`],
        // (The world: a row of its own, so it reads on one line.)
        ['World', `${size.name} · ${tileCount(size.n).toLocaleString()} tiles · ${game.players.length} civilizations`],
        ['Lands', MAP_SCRIPTS[o.script ?? 'continents'].name],
        ['Rivals', LEVELS[Math.min(LEVELS.length - 1, Math.max(0, o.level ?? DEFAULT_LEVEL))]!.name],
        ['Speed', GAME_SPEEDS[o.speed ?? DEFAULT_SPEED].name],
        ['Seed', String(o.seed)],
      ];
      body = `<h2>Human craft <small>${VERSION}</small></h2>
      <div class="facts">${facts.map(([k, v]) => `<div${k === 'World' ? ' class="wide"' : ''}><small>${k}</small><b>${v}</b></div>`).join('')}</div>
      <div class="acts"><button data-menu="close" class="primary">Back to the game</button><button data-menu="save">Save the game</button>
        <button data-page="settings">Settings</button><button data-page="controls">Controls</button><button data-page="log">Log</button><button data-page="credits">Credits</button>
        <button data-menu="new" class="danger">Leave the game</button></div>`;
    }
    menuBox.innerHTML = `<div class="card ${page}">${body}</div>`;
  };
  document.getElementById('menuBtn')!.addEventListener('click', () => openMenu(menuBox.classList.contains('hidden')));
  menuBox.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const to = t.closest<HTMLElement>('[data-page]')?.dataset['page'];
    if (to === 'main' || to === 'settings' || to === 'controls' || to === 'log' || to === 'credits') { openMenu(true, to); return; }
    if (t === menuBox || t.dataset['menu'] === 'close') openMenu(false);
    else if (t.dataset['menu'] === 'piece') { music.next(); openMenu(true, 'settings'); }
    else if (t.dataset['menu'] === 'new') location.reload();
    else if (t.closest<HTMLElement>('[data-menu]')?.dataset['menu'] === 'log') downloadLog();
    else if (t.dataset['menu'] === 'save') downloadSave(`human-craft-${game.players[HUMAN]!.name.toLowerCase()}-turn-${game.turn}.json`, saveGame(game));
  });
  menuBox.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement | HTMLSelectElement, on = t instanceof HTMLInputElement && t.checked;
    switch (t.dataset['set']) {
      case 'shadows': settings.shadows = on; view.setShadows(on); break;
      case 'tone': settings.toneMapping = on; view.setToneMapping(on); break;
      case 'res': { const r = Number(t.value); if (isResolution(r)) { settings.resolution = r; view.setResolution(r); } break; }
      case 'clouds': view.setClouds(on); break;
      case 'blueSky': view.setBlueSky(on); break;
      case 'fps': fpsBox.classList.toggle('hidden', !on); setPref('civ.fps', on); break;
      case 'view': setView(t.value as DebugView); break;
      // (Its own memory: audio.ts. The page again, for the piece's name.)
      case 'music': openMenu(true, 'settings'); break;
      case 'effects': effects.play('built'); break; // (how loud it is now)
    }
    saveSettings(settings);
  });
  // (The music follows the slider as it is dragged.)
  menuBox.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset['set'] === 'music') music.volume = Number(t.value) / 100;
    if (t.dataset['set'] === 'effects') effects.volume = Number(t.value) / 100;
  });
  document.getElementById('hud')!.classList.remove('hidden');

  let sel: Selection = null;
  let hover = -1;
  // Placement: while the selected city has a citizen to place, the map
  // shows where it can go.
  let placing: Placing = null;
  const placingCity = (): City | null =>
    (sel?.kind === 'city' && sel.city.owner === HUMAN && (game.boroughDue(sel.city) || game.toPlace(sel.city) || wonderPicked(placing)) ? sel.city : null);
  const PLACE_COLOR: Record<'rural' | 'wonder' | 'borough' | 'opens', number> = { rural: 0x8ce99a, wonder: 0xf5d76e, borough: 0xe8a35a, opens: 0x6ab7ff };
  // (The tiles the selected city's citizens work: a click on one takes its citizen off, to be placed again.)
  const WORKED_COLOR = 0xffc94d;
  const REACH_COLOR = 0xe8604a;
  const COVER_COLOR = 0xd9a400; // (the sky guarded against the selected aircraft)
  // (A citizen waiting to be placed: the tiles it could work are shown at once, whatever the governor would pick;
  // a specialist's place is taken from the panel.)
  // (A borough to found comes first: where it goes decides what land there is to work.)
  const defaultPlacing = (c: City): Placing => (c.owner !== HUMAN ? null : game.boroughDue(c) ? 'borough' : game.toPlace(c) ? 'rural' : null);

  // Select a city; if it has something to place, start placing it.
  function selectCity(c: City): void {
    sel = { kind: 'city', city: c };
    placing = defaultPlacing(c);
  }

  // Legal tiles for what is being placed (the governor's pick stands out).
  function marks(): TileMark[] {
    const out: TileMark[] = [];
    // The mountain of the wonder the selected city is building.
    if (sel?.kind === 'city' && sel.city.wonderTile !== null && sel.city.wonderTile !== sel.city.tile && sel.city.owner === HUMAN) out.push({ tile: sel.city.wonderTile, color: PLACE_COLOR.wonder, opacity: 0.6 });
    // The tiles the selected shooter can fire on from where it stands (its enemies there brighter).
    if (sel?.kind === 'unit' && sel.unit.owner === HUMAN && sel.unit.moves > 0 && canShoot(sel.unit.type) && domainOf(unitDef(sel.unit.type)) !== 'air') {
      for (const t of game.fireReach(sel.unit)) out.push({ tile: t, color: REACH_COLOR, opacity: game.isEnemyOccupied(t, HUMAN) ? 0.7 : 0.22 });
    }
    // The sky an aircraft of the player's would fly into: the tiles in its range under an enemy gun in sight. (Not
    // where the enemy's fighters reach: those no one sees waiting. game.ts airCover.)
    if (sel?.kind === 'unit' && sel.unit.owner === HUMAN && sel.unit.moves > 0 && domainOf(unitDef(sel.unit.type)) === 'air') {
      const range = game.tilesWithinMap(sel.unit.tile, unitDef(sel.unit.type).range ?? 1), guns = new Set<number>();
      for (const v of game.units) {
        const V = unitDef(v.type);
        if (v.owner === HUMAN || !game.atWar(HUMAN, v.owner) || !game.visible[v.tile] || !V.aaRange || !V.antiAir) continue;
        for (const t of game.tilesWithinMap(v.tile, V.aaRange).keys()) if (range.has(t)) guns.add(t);
      }
      for (const t of guns) out.push({ tile: t, color: COVER_COLOR, opacity: 0.45 });
    }
    if (sel?.kind === 'city' && sel.city.owner === HUMAN && !wonderPicked(placing)) for (const t of game.cityTiles(sel.city, USE.rural)) out.push({ tile: t, color: WORKED_COLOR, opacity: 0.95 });
    const c = placingCity();
    if (!c || !placing) return out;
    const w = wonderPicked(placing);
    if (w) {
      const pick = game.governorWonderSpot(c, w);
      for (const t of game.wonderSpots(c, w)) out.push({ tile: t, color: PLACE_COLOR.wonder, opacity: t === pick ? 0.95 : 0.5 });
      return out;
    }
    // Where its borough could go (the land the one under the pointer would open, shown with it).
    if (placing === 'borough') {
      const pick = game.governorBorough(c), spots = game.boroughSpots(c);
      for (const t of spots) out.push({ tile: t, color: PLACE_COLOR.borough, opacity: t === hover ? 1 : t === pick ? 0.8 : 0.5 });
      if (spots.includes(hover)) for (const t of game.boroughOpens(c, hover)) out.push({ tile: t, color: PLACE_COLOR.opens, opacity: 0.7 });
      return out;
    }
    const pick = game.governorPick(c);
    for (const o of game.growthOptions(c)) {
      if (o.kind !== 'rural' || placing !== 'rural') continue;
      out.push({ tile: o.tile, color: PLACE_COLOR.rural, opacity: pick?.kind === 'rural' && pick.tile === o.tile ? 0.95 : 0.5 });
    }
    return out;
  }

  const needsOrders = (u: Unit) => u.owner === HUMAN && u.moves > 0 && !u.fortified && !u.skipped && u.goal == null && u.work === null;

  // Cities told to make wealth: not asked again what to build.
  const wealthy = new Set<number>();
  // What the turn still asks of the player, most pressing first (the big
  // button says it and goes to it); nothing left: the turn's end.
  function nextStep(): { step: NextStep; go: () => void } {
    const p = game.players[HUMAN]!, anyway = '<kbd>Shift</kbd><kbd>Enter</kbd> ends the turn anyway';
    const ask = (label: string, go: () => void) => ({ step: { label, sub: anyway, ready: false }, go });
    if (game.over) return { step: { label: 'Game over', sub: '', ready: true }, go: () => { /* (nothing left to do) */ } };
    if (!p.research && TECH_KEYS.some((k) => !p.techs.has(k))) return ask('Choose research', () => sheets.showPicker('tech'));
    if (!p.studying && POLITICS_KEYS.some((k) => !p.politics.has(k))) return ask('Choose politics', () => sheets.showPicker('politics'));
    if (TRAIT_KEYS.some((k) => game.canAdopt(p, k))) return ask('Adopt a trait', () => sheets.show('identity'));
    const spreads = game.cities.find((c) => c.owner === HUMAN && game.boroughDue(c));
    if (spreads) return ask('Found a borough', () => { selectCity(spreads); view.focusOn(spreads.tile); });
    const grown = game.cities.find((c) => c.owner === HUMAN && game.toPlace(c));
    if (grown) return ask('Place a citizen', () => { selectCity(grown); view.focusOn(grown.tile); });
    const idle = game.cities.find((c) => c.owner === HUMAN && !c.building && !wealthy.has(c.id));
    if (idle) return ask('Choose production', () => { selectCity(idle); view.focusOn(idle.tile); });
    if (game.units.some(needsOrders)) return ask('A unit needs orders', () => selectNextUnit());
    return { step: { label: 'End turn', sub: 'Enter', ready: true }, go: () => endTurn() };
  }

  function endTurn(): void {
    ui.newTurn();
    const before = game.events.length;
    game.endTurn();
    flushLog();
    // (A letter came from another civilization: it is put before the player.)
    if (game.dealOffers.length && !game.over) sheets.showLetters();
    // (Kept at the end of every turn: the game can be gone back to from the first screen.)
    // (Not a tutorial's: the game left off stays the player's own.)
    if (!lesson) void putSave(AUTOSAVE, saveGame(game)).catch(() => {});
    sel = null;
    // (An attack on the player's units or cities while the others moved: the camera goes there, to see it fought.)
    const struck = game.events.slice(before).find((e) => (e.kind === 'attack' && e.data['defenderOwner'] === HUMAN) || (e.kind === 'cityCaptured' && e.data['from'] === HUMAN));
    const battle = struck ? Number(struck.data['tile']) : -1;
    // A city that grew asks for its citizen first.
    const grown = game.cities.find((c) => c.owner === HUMAN && (game.boroughDue(c) || game.toPlace(c)));
    if (grown) { selectCity(grown); view.focusOn(grown.tile); } else selectNextUnit();
    if (battle >= 0) view.focusOn(battle);
  }

  function previewPath(): number[] | null {
    if (sel?.kind !== 'unit' || sel.unit.owner !== HUMAN || hover < 0 || hover === sel.unit.tile) return null;
    const p = game.findPath(sel.unit, hover);
    return p ? [sel.unit.tile, ...p] : null;
  }

  const TUTOR_VIEW = 1.55;
  // A tutorial's panel: the step in hand, moved on from when what it asks is done (or, where it asks nothing, by Next).
  const tutorBox = lesson ? Object.assign(document.createElement('div'), { id: 'tutor' }) : null;
  let stepAt = 0, stepFrom = game.events.length, stepShown = -1;
  if (tutorBox && lesson) {
    (document.getElementById('hud') ?? document.body).appendChild(tutorBox);
    tutorBox.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tutor]') : null;
      if (!b) return;
      const n = lesson.scene.steps.length;
      switch (b.dataset['tutor']) {
        case 'next': if (stepAt < n - 1) { stepAt++; stepFrom = game.events.length; } break;
        case 'back': if (stepAt > 0) { stepAt--; stepFrom = game.events.length; } break;
        case 'look': { const t = lesson.scene.steps[stepAt]!.look; if (t !== undefined) view.focusOn(t); break; }
        case 'guide': sheets.showGuide(lesson.tutorial.guide); break;
        case 'leave': location.href = location.pathname + '?noguard'; return;
        default: break;
      }
      refresh();
    });
  }
  function tutor(): void {
    if (!tutorBox || !lesson) return;
    const steps = lesson.scene.steps;
    // (Done: on to the next, and to any after it that are done already.)
    while (stepAt < steps.length - 1 && steps[stepAt]!.until?.(game, game.events.slice(stepFrom))) { stepAt++; stepFrom = game.events.length; }
    const s = steps[stepAt]!, last = stepAt === steps.length - 1;
    // (The first step: the camera down at the scene, near enough to make out its units; later ones only turn to where they point.)
    if (stepShown !== stepAt) { if (s.look !== undefined) { if (stepShown < 0) view.lookAt(s.look, TUTOR_VIEW); else view.focusOn(s.look); } stepShown = stepAt; }
    tutorBox.innerHTML = `<div class="thead"><b>${lesson.tutorial.name}</b><small>${stepAt + 1} / ${steps.length}</small></div>
      <p>${s.say}</p>
      <div class="tfoot">${stepAt > 0 ? '<button data-tutor="back">Back</button>' : ''}${s.look !== undefined ? '<button data-tutor="look">Show me</button>' : ''}<span class="grow"></span>
        <button data-tutor="guide">${icon('book')} Guide</button>${last ? '<button class="primary" data-tutor="leave">Finish</button>' : `<button class="${s.until ? '' : 'primary'}" data-tutor="next">${s.until ? 'Skip' : 'Next'}</button>`}</div>`;
  }

  // A new era entered: a card over the dimmed map, the era's painting in it and its name under it, until the player goes on
  // (its Continue button, Enter, Space or Escape). (Not in a tutorial, whose scenes are set in an era, nor for the era a game
  // is taken up in.)
  let eraSeen: EraIndex = game.players[HUMAN]!.era;
  function showEra(era: EraIndex): void {
    document.getElementById('era')?.remove();
    const art = ERA_ART[era], el = document.createElement('div');
    el.id = 'era';
    el.innerHTML = `<div class="card"><small>A new era</small>${art ? `<figure><img alt="" src="${import.meta.env.BASE_URL}eras/${art.file}"><figcaption>${art.title} · ${art.by}, ${art.year} · ${art.at}</figcaption></figure>` : ''}`
      + `<h1>The ${ERAS[era].name} Era</h1><button class="primary">Continue</button></div>`;
    const close = (): void => { el.remove(); removeEventListener('keydown', key, true); };
    const key = (e: KeyboardEvent): void => { e.stopPropagation(); e.preventDefault(); if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') close(); };
    addEventListener('keydown', key, true);
    el.querySelector('button')!.addEventListener('click', close);
    document.body.append(el);
    // (The painting comes in once it has loaded.)
    const img = el.querySelector('img');
    if (img) { if (img.complete) el.classList.add('in'); else img.addEventListener('load', () => el.classList.add('in')); } else el.classList.add('in');
  }
  // The news heard as it comes: a discovery, a city founded, something built (one sound a kind at a time).
  let heard = game.messages[game.messages.length - 1];
  const NEWS: Partial<Record<string, Sound>> = { science: 'discovery', flag: 'found', hammer: 'built' };
  function hearNews(): void {
    const from = heard ? game.messages.lastIndexOf(heard) + 1 : 0, kinds = new Set<Sound>();
    for (const m of game.messages.slice(from)) { const s = NEWS[noticeLook(m.text)[0]]; if (s && (s !== 'found' || m.text.startsWith('Founded '))) kinds.add(s); /* (the player's own cities only) */ }
    heard = game.messages[game.messages.length - 1];
    let k = 0;
    for (const s of kinds) effects.play(s, 0.35 * k++);
  }
  function refresh(): void {
    hearNews();
    const era = game.players[HUMAN]!.era;
    if (era > eraSeen) { eraSeen = era; if (!lesson && !game.over) { showEra(era); effects.play('era', 0.2); } }
    if (sel?.kind === 'unit' && sel.unit.dead) sel = null;
    if (sel?.kind === 'city' && sel.city.owner !== HUMAN) sel = { kind: 'tile', tile: sel.city.tile };
    const pc = placingCity();
    if (!pc) placing = null;
    else if (wonderPicked(placing)) { /* picking a wonder's tile */ }
    else if (placing === null) placing = defaultPlacing(pc);
    view.syncWorld(sel);
    view.syncOverlay(sel, hover, previewPath(), marks());
    for (const c of game.cities) if (c.building) wealthy.delete(c.id);
    ui.render(sel, hover, nextStep().step, placing);
    tutor();
    sheets.render();
    minimap.redraw();
    drawLenses();
  }

  function selectNextUnit(): void {
    const list = game.units.filter(needsOrders);
    if (!list.length) { sel = null; return; }
    const cur = sel?.kind === 'unit' ? list.indexOf(sel.unit) : -1;
    const u = list[(cur + 1) % list.length];
    sel = { kind: 'unit', unit: u };
    view.focusOn(u.tile);
  }

  // A unit's order given: on to the next one, if this one is done for the
  // turn. (After an attack, only once the fight has played: the player
  // watches what they ordered, WATCH seconds at most.)
  const WATCH = 12;
  function afterUnitAction(u: Unit): void {
    if (!(u.dead || u.moves <= 0 || u.fortified || u.skipped)) return;
    if (!view.fighting(u.id)) { selectNextUnit(); return; }
    const since = performance.now();
    const wait = (): void => {
      // (The player moved on by themselves, or the turn did: nothing to do.)
      if (sel && !(sel.kind === 'unit' && sel.unit === u)) return;
      if (view.fighting(u.id) && performance.now() - since < WATCH * 1000) { requestAnimationFrame(wait); return; }
      selectNextUnit();
      refresh();
    };
    requestAnimationFrame(wait);
  }

  function act(a: Action): void {
    if (game.over) return;
    const unit = sel?.kind === 'unit' && sel.unit.owner === HUMAN ? sel.unit : null;
    switch (a.type) {
      case 'found':
        if (unit) {
          const city = game.foundCity(unit);
          // (A city founded: its panel opens, for what it builds first is the player's to choose.)
          if (city) selectCity(city);
        }
        break;
      case 'improve':
        if (unit && game.improve(unit, undefined, a.k)) afterUnitAction(unit);
        break;
      case 'clear':
        if (unit && game.clear(unit, null, a.step ?? game.clearingAt(unit.tile))) afterUnitAction(unit);
        break;
      case 'road':
        if (unit && game.buildRoad(unit)) afterUnitAction(unit);
        break;
      case 'fort':
        if (unit && game.buildFort(unit)) afterUnitAction(unit);
        break;
      case 'preach': {
        const c = unit ? game.preachTarget(unit) : null;
        if (unit && c && game.preach(unit, c)) selectNextUnit();
        break;
      }
      case 'fortify':
        // (A soldier fortifies; a civilian sleeps: neither asks for orders until woken. Not one at work.)
        if (unit && unit.work === null) { unit.fortified = true; unit.goal = null; afterUnitAction(unit); }
        break;
      case 'wake':
        if (unit) unit.fortified = false;
        break;
      case 'stop':
        // (What it was told before is taken back: the work left where it stands, the journey forgotten.)
        if (unit) { unit.work = null; unit.job = null; unit.goal = null; unit.goalMode = null; }
        break;
      case 'skip':
        if (unit) { unit.skipped = true; afterUnitAction(unit); }
        break;
      case 'pillage':
        if (unit && game.pillage(unit)) afterUnitAction(unit);
        break;
      case 'raze':
        if (sel?.kind === 'city' && sel.city.owner === HUMAN) game.raze(sel.city);
        break;
      case 'upgrade':
        if (unit && game.upgrade(unit)) afterUnitAction(unit);
        break;
      case 'disband':
        if (unit) { game.removeUnit(unit); game.updateVisibility(); selectNextUnit(); }
        break;
      case 'build': {
        if (sel?.kind !== 'city' || sel.city.owner !== HUMAN) break;
        const c = sel.city;
        if (a.key !== null && isWonder(a.key)) {
          // A wonder starts once its tile is picked (right away if only one fits: the city).
          const spots = game.wonderSpots(c, a.key);
          if (c.building === a.key && c.wonderTile !== null) break;
          if (spots.length === 1) game.startWonder(c, a.key, spots[0]!);
          else if (spots.length > 1) placing = { wonder: a.key };
          break;
        }
        c.building = a.key;
        c.wonderTile = null;
        if (a.key === null) wealthy.add(c.id);
        break;
      }
      case 'specialist': {
        const c = placingCity();
        if (c?.idle) game.placeGrowth(c, { kind: 'specialist', specialist: a.specialist });
        if (c) placing = defaultPlacing(c);
        break;
      }
      case 'unspecialist':
        if (sel?.kind === 'city' && sel.city.owner === HUMAN && game.unplace(sel.city, { specialist: a.specialist })) placing = defaultPlacing(sel.city);
        break;
      case 'governorPlace': {
        const c = placingCity();
        if (c && placing === 'borough') game.autoBorough(c);
        else if (c) game.autoPlace(c);
        if (c) placing = defaultPlacing(c);
        break;
      }
      case 'focus':
        if (sel?.kind === 'city' && sel.city.owner === HUMAN) sel.city.focus = a.focus;
        break;
      case 'missionary':
        if (sel?.kind === 'city') game.trainMissionary(HUMAN, sel.city, a.religion);
        break;
      case 'buy':
        if (sel?.kind === 'city' && sel.city.owner === HUMAN) game.buy(sel.city, a.currency);
        break;
      case 'endTurn':
        effects.play('endTurn');
        endTurn();
        break;
      case 'next':
        nextStep().go();
        break;
      // (From the military panel: the unit selected and brought into view.)
      case 'selectUnit': {
        const u = game.units.find((x) => x.id === a.id && x.owner === HUMAN && !x.dead);
        const at = u;
        if (at) { sel = { kind: 'unit', unit: at }; placing = null; view.focusOn(at.tile); }
        break;
      }
      // (From the cities' sheet: the city selected and brought into view, the sheet put away.)
      case 'selectCity': {
        const c = game.cities.find((x) => x.id === a.id && x.owner === HUMAN);
        if (c) { selectCity(c); view.focusOn(c.tile); sheets.close(); }
        break;
      }
      default:
        assertNever(a);
    }
    refresh();
  }

  function onHover(t: number): void {
    hover = t;
    view.syncOverlay(sel, hover, previewPath(), marks());
    ui.render(sel, hover, nextStep().step, placing);
  }

  function onClick(t: number, button: number): void {
    if (game.over) return;
    if (button === 2) {
      if (sel?.kind === 'unit' && sel.unit.owner === HUMAN && t !== sel.unit.tile) {
        // (Shift held: it attacks the other way, closing in instead of shooting.)
        const u = sel.unit;
        const mode = game.isEnemyOccupied(t, u.owner) ? modeOf(game, u, t) : null;
        // (Told to shoot a garrison its fire cannot reach: it stays where it is, the card saying why.)
        if (mode === 'ranged' && game.attackBlockAt(u, t, mode)?.startsWith('cannot fire into a city')) return;
        game.goTo(u, t, mode);
        afterUnitAction(u);
      }
    } else if (button === 0) {
      // Placing: a click on a highlighted tile places the citizen there.
      const c = placingCity();
      const w = wonderPicked(placing);
      if (c && placing === 'borough') {
        if (game.foundBorough(c, t)) { placing = defaultPlacing(c); refresh(); return; }
      } else if (c && w) {
        if (game.startWonder(c, w, t)) { placing = defaultPlacing(c); refresh(); return; }
      } else {
        const o = c && placing === 'rural' ? game.growthOptions(c).find((x) => x.kind === 'rural' && x.tile === t) : undefined;
        if (c && o) {
          game.placeGrowth(c, o);
          placing = defaultPlacing(c);
          refresh();
          return;
        }
      }
      // A tile the selected city's citizen works: the citizen comes off it, to be placed again.
      if (sel?.kind === 'city' && sel.city.owner === HUMAN && !w && placing !== 'borough' && game.unplace(sel.city, { tile: t })) { placing = 'rural'; refresh(); return; }
      // Clicking cycles through own units on the tile, then the city.
      const options: Selection[] = game.unitsAt(t).filter((u) => u.owner === HUMAN).map((unit) => ({ kind: 'unit', unit }));
      const city = game.cityByTile.get(t);
      // Another civilization's city, once met: its page in the diplomacy sheet. (Its center only, and with none of the
      // player's units on it: a borough is ground units stand and are picked on.)
      if (city && game.explored[t] && !options.length && city.owner !== HUMAN && game.players[city.owner]!.alive && game.met[HUMAN]![city.owner]) { sel = { kind: 'city', city }; placing = null; refresh(); sheets.showCiv(city.owner); return; }
      if (city && game.explored[t]) options.push({ kind: 'city', city });
      const idx = options.findIndex((o) =>
        (o?.kind === 'unit' && sel?.kind === 'unit' && o.unit === sel.unit) ||
        (o?.kind === 'city' && sel?.kind === 'city' && o.city === sel.city));
      const next = options.length ? options[(idx + 1) % options.length] : { kind: 'tile' as const, tile: t };
      if (next?.kind === 'city') selectCity(next.city); else sel = next;
    }
    refresh();
  }

  // (Shift swaps a unit's attack: the hint shows which, as it changes.)
  const swap = (on: boolean) => { if (attackInput.swap !== on) { attackInput.swap = on; onHover(hover); } };
  addEventListener('keydown', (e) => { if (e.key === 'Shift') swap(true); });
  addEventListener('keyup', (e) => { if (e.key === 'Shift') swap(false); });
  addEventListener('blur', () => swap(false));
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const keyActions: Record<string, Action> = {
      ' ': { type: 'skip' }, f: { type: 'fortify' }, b: { type: 'found' }, i: { type: 'improve' }, p: { type: 'pillage' },
      l: { type: 'road' }, o: { type: 'fort' }, v: { type: 'preach' }, x: { type: 'clear' },
    };
    if (e.key === 'Enter') { e.preventDefault(); if (!menuBox.classList.contains('hidden')) openMenu(false); else act({ type: e.shiftKey ? 'endTurn' : 'next' }); return; }
    if (!menuBox.classList.contains('hidden')) { if (e.key === 'Escape') openMenu(false); return; }
    const a = keyActions[e.key];
    if (a) { e.preventDefault(); act(a); return; }
    if (e.key === 'n' || e.key === 'Tab') { e.preventDefault(); selectNextUnit(); refresh(); }
    else if (e.key === 'Escape') {
      // Close a sheet first; then cancel picking a wonder's tile ; otherwise deselect; then the military panel; then the menu.
      if (sheets.isOpen) sheets.close();
      else if (wonderPicked(placing) && sel?.kind === 'city') placing = defaultPlacing(sel.city);
      else if (sel) { sel = null; placing = null; }
      else if (ui.closeMilitary()) { /* (the military panel, as a sheet would be) */ }
      else openMenu(true);
      refresh();
    }
    else if (e.key === 'c' && sel && sel.kind !== 'tile') { view.focusOn(sel.kind === 'unit' ? sel.unit.tile : sel.city.tile); }
  });

  // Debug: ?reveal shows the whole map; ?look=<key>[+<key>...] flies to the
  // first tile matching every key (biome, relief or feature), e.g. hotDesert+hills.
  const debug = new URLSearchParams(location.search);
  if (debug.has('reveal')) game.explored.fill(1);
  // A game in progress is never left by accident: a two-finger swipe (the
  // browser's back gesture) is stopped by the page's overscroll rule
  // (style.css); leaving or reloading asks first (?noguard: not, for tests).
  if (!debug.has('noguard')) addEventListener('beforeunload', (e) => { if (!game.over) e.preventDefault(); });
  const lookFor = debug.get('look');

  game.log(`Welcome! ${game.players.length - 1} rival civilizations share this world of ${game.N.toLocaleString()} tiles.`);
  selectNextUnit();
  // Debug: ?turns=N lets the AI play the human's first N turns, governors
  // placing every citizen (to look at a grown empire).
  const autoTurns = Number(debug.get('turns') ?? 0);
  if (autoTurns > 0) {
    const me = game.players[HUMAN]!;
    me.isHuman = false; // the AI's rules for building and placing, for now
    for (const c of game.cities) if (c.owner === HUMAN) c.building = null;
    for (let i = 0; i < autoTurns && !game.over; i++) game.endTurn(); // endTurn runs the AI for every non-human player
    me.isHuman = true;
    const capital = game.cities.find((c) => c.owner === HUMAN);
    sel = null;
    if (capital) view.lookAt(capital.tile, Number(debug.get('dist') ?? 1.35));
  }
  refresh();
  if (lookFor) {
    const keys = lookFor.split(/[+ ]/);
    const t = game.tiles.findIndex((_, i) => keys.every((k) => game.biome[i] === k || game.relief[i] === k || game.feature[i] === k));
    if (t >= 0) {
      game.explored.fill(1);
      for (const x of game.tilesWithin(t, 3)) game.visible[x] = 1;
      refresh();
      view.lookAt(t, Number(debug.get('dist') ?? 1.12));
    }
  }
}

// (A button clicked keeps no focus: Enter and Space are the game's keys, not the last button's.)
document.addEventListener('click', (e) => { if (e.target instanceof Element) e.target.closest('button')?.blur(); });
showStartScreen();
