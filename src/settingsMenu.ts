// The settings menu: a small gear button in the bottom-right corner (beside
// the page's View bar, where it has one) that opens the graphics options:
// shadows and tone mapping, each on or off, and the rendering resolution. Shared by the game, the City Lab and World view; the choices
// are remembered in this browser (and only there: a convenience, the game
// works the same without them).

import { YEAR, LAG } from './seasons.ts';
import { RESOLUTIONS, resolutionPixels, type GlobeRenderer, type Resolution } from './render.ts';

export interface Settings { shadows: boolean; toneMapping: boolean; resolution: Resolution }
// The resolution choices as shown.
const RESOLUTION_WORD: Record<Resolution, string> = { 1: 'Full', 0.75: 'Three quarters', 0.5: 'Half', 0.33: 'A third', 0.25: 'A quarter' };
// (With the map's size in pixels on this screen: what the choice comes to here.)
export const resolutionName = (r: Resolution): string => { const [w, h] = resolutionPixels(r); return `${RESOLUTION_WORD[r]} · ${w} × ${h}`; };
export const isResolution = (x: unknown): x is Resolution => RESOLUTIONS.some((r) => r === x);
const KEY = 'civ.settings';

export function loadSettings(view: GlobeRenderer): Settings {
  const s: Settings = { shadows: view.shadows, toneMapping: view.toneMapped, resolution: view.resolution };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof Settings, unknown>>;
    if (typeof raw.shadows === 'boolean') s.shadows = raw.shadows;
    if (typeof raw.toneMapping === 'boolean') s.toneMapping = raw.toneMapping;
    // (`scale`: the share of the screen's resolution. Before it, `resolution` held pixels per CSS pixel, 2 the
    // sharpest: the nearest share to what that came to on this screen.)
    const old = (raw as { resolution?: unknown; scale?: unknown });
    if (isResolution(old.scale)) s.resolution = old.scale;
    else if (typeof old.resolution === 'number') {
      const was = Math.min(1, old.resolution / Math.min(devicePixelRatio, 2));
      s.resolution = [...RESOLUTIONS].sort((a, b) => Math.abs(a - was) - Math.abs(b - was))[0]!;
    }
  } catch { /* (no storage: the defaults) */ }
  return s;
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify({ shadows: s.shadows, toneMapping: s.toneMapping, scale: s.resolution })); } catch { /* (no storage: not remembered) */ }
}

export function mountSettings(view: GlobeRenderer): void {
  const s = loadSettings(view);
  view.setShadows(s.shadows);
  view.setToneMapping(s.toneMapping);
  view.setResolution(s.resolution);

  const wrap = document.createElement('div');
  wrap.id = 'settings';
  wrap.innerHTML = `
    <button id="settingsBtn" class="panel" title="Settings" aria-label="Settings" aria-expanded="false">⚙</button>
    <div id="settingsMenu" class="panel hidden" role="menu">
      <h4>Graphics</h4>
      <label><input type="checkbox" id="setShadows"> Shadows</label>
      <label><input type="checkbox" id="setTone"> Tone mapping</label>
      <label title="The day's blue sky, in place of the evening's"><input type="checkbox" id="setBlueSky"> Blue sky</label>
      <label title="The map drawn at less than the screen's resolution: smoother on a modest graphics card">Resolution <select id="setRes">${RESOLUTIONS.map((r) => `<option value="${r}">${resolutionName(r)}</option>`).join('')}</select></label>
    </div>`;
  // The dock in the bottom-right corner: the View bar (if the page has one), then the gear.
  const dock = document.createElement('div');
  dock.id = 'dock';
  const views = document.getElementById('views');
  if (views) dock.append(views);
  // The turn of the year (seasons.ts), set by hand: to look the seasons over. [ and ] step it.
  const season = document.createElement('label');
  season.id = 'seasonBar';
  season.className = 'panel';
  season.title = 'The turn of the year, of 32: the sun, the sky and the land by season ([ and ] step it)';
  season.innerHTML = `Season <input type="range" id="setYear" min="0" max="${YEAR - 1}" step="1"><output id="setYearOut"></output>`;
  dock.append(season);
  const yearIn = season.querySelector<HTMLInputElement>('#setYear')!, yearOut = season.querySelector<HTMLOutputElement>('#setYearOut')!;
  const NAMES = ['spring', 'summer', 'autumn', 'winter'] as const;
  const showYear = (x: number) => { yearIn.value = String(x); yearOut.textContent = `${x} · north's ${NAMES[Math.floor((((x - LAG + YEAR / 8) % YEAR) + YEAR) % YEAR / (YEAR / 4))]}`; };
  const setYear = (x: number) => { const k = ((x % YEAR) + YEAR) % YEAR; view.setYear(k); showYear(k); };
  showYear(view.year);
  yearIn.addEventListener('input', () => setYear(Number(yearIn.value)));
  yearIn.addEventListener('change', () => yearIn.blur());
  document.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range' || e.target instanceof HTMLSelectElement) return;
    if (e.key === '[') setYear(view.year - 1); else if (e.key === ']') setYear(view.year + 1);
  });
  dock.append(wrap);
  document.body.append(dock);
  const btn = wrap.querySelector<HTMLButtonElement>('#settingsBtn')!, menu = wrap.querySelector<HTMLDivElement>('#settingsMenu')!;
  const shadows = wrap.querySelector<HTMLInputElement>('#setShadows')!, tone = wrap.querySelector<HTMLInputElement>('#setTone')!;
  const res = wrap.querySelector<HTMLSelectElement>('#setRes')!;
  res.value = String(s.resolution);
  shadows.checked = s.shadows;
  tone.checked = s.toneMapping;
  const open = (on: boolean) => { menu.classList.toggle('hidden', !on); btn.setAttribute('aria-expanded', String(on)); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); open(menu.classList.contains('hidden')); btn.blur(); });
  // (A click anywhere else, or Escape, closes it.)
  document.addEventListener('click', (e) => { if (!wrap.contains(e.target as Node)) open(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
  // (The sky is the renderer's own to remember.)
  const blue = wrap.querySelector<HTMLInputElement>('#setBlueSky')!;
  blue.checked = view.blueSky;
  blue.addEventListener('change', () => view.setBlueSky(blue.checked));
  shadows.addEventListener('change', () => { s.shadows = shadows.checked; view.setShadows(s.shadows); saveSettings(s); });
  tone.addEventListener('change', () => { s.toneMapping = tone.checked; view.setToneMapping(s.toneMapping); saveSettings(s); });
  res.addEventListener('change', () => {
    const r = Number(res.value);
    if (!isResolution(r)) return;
    s.resolution = r; view.setResolution(r); saveSettings(s);
  });
}
