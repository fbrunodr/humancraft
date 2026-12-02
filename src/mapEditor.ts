// Map editor (/map_editor.html): paint a map's land, lakes, relief and
// biomes tile by tile, one painting per map size (mapPaint.ts). Saves to
// src/maps/<map>.json through the dev server (vite.config.ts); world view
// and the game read it from there.

import './style.css';
import './topbar.ts';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Globe } from './goldberg.ts';
import { globeFor } from './globes.ts';
import { latLon } from './geo.ts';
import { ball, components } from './mapRules.ts';
import {
  FLAT, HILLS, LAKE, LAND, MOUNTAINS, PAINTABLE_BIOMES, PAINTED, SEA, load, paintingFor, resample, store,
  type PaintFile, type PaintedScript, type Painting,
} from './mapPaint.ts';
import { CIVS, MAP_SCRIPTS, MAP_SIZES, tileCount, type MapSizeKey } from './rules.ts';
import { biomeDef, kindOf, lookFlora, KIND_LOOKS, KINDS } from './terrain.ts';
import { BIOME_FLORA } from './floraData.ts';
import { cornerGraph } from './rivers.ts';
import type { BiomeKey } from './terrain.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);
const SIZES = Object.keys(MAP_SIZES) as MapSizeKey[];
const MAPS = Object.keys(PAINTED) as PaintedScript[];
const isSize = (s: string): s is MapSizeKey => s in MAP_SIZES;
const isMap = (s: string): s is PaintedScript => s in PAINTED;
const map: PaintedScript = isMap(params.get('map') ?? '') ? params.get('map') as PaintedScript : MAPS[0]!;
let size: MapSizeKey = isSize(params.get('size') ?? '') ? params.get('size') as MapSizeKey : 'medium';

// ---------- the paintings ----------

// Every size's painting, as stored or (for a size never painted) resampled
// from the largest painted one; `saved` holds the sizes the file has.
const file: PaintFile = { ...PAINTED[map] };
const paintings = new Map<MapSizeKey, Painting>();
const dirty = new Set<MapSizeKey>();
const painting = (s: MapSizeKey): Painting => {
  let p = paintings.get(s);
  if (!p) { p = paintingFor(file, s); paintings.set(s, p); }
  return p;
};

// ---------- colours ----------

const BIOME_COLOR: Record<(typeof PAINTABLE_BIOMES)[number], string> = {
  iceSheet: '#f4f7fa', tundra: '#9aa58f', taiga: '#2f5d43', coldDesert: '#b9ad8a', steppe: '#c2c27a', prairie: '#9cc061',
  temperateForest: '#3f8a3a', temperateRainforest: '#22704a', mediterranean: '#a6a85a', hotDesert: '#e3cf91',
  savanna: '#c9b45a', monsoonForest: '#5f9a2f', jungle: '#1f7a2a',
};
const SEA_COLOR = new THREE.Color('#1d3f73'), LAKE_COLOR = new THREE.Color('#5aa0d8'), LAND_COLOR = new THREE.Color('#87a86a');
const HILL_TINT = new THREE.Color('#7a6648'), MOUNTAIN_TINT = new THREE.Color('#5d5955'), PEAK = new THREE.Color('#e9e6e1'), LAVA = new THREE.Color('#ff5a1f');
// (A biome's looks: its colour, each a shade apart, so that they are told apart on the flat map.)
function lookColor(b: BiomeKey, look: number): THREE.Color {
  const c = new THREE.Color(BIOME_COLOR[b as keyof typeof BIOME_COLOR]), kind = kindOf(b);
  if (look < 0 || !kind) return c;
  const f = lookFlora(kind, look);
  return f === 0 ? c : f === 1 ? c.offsetHSL(0.03, 0.05, -0.1) : c.offsetHSL(-0.04, 0.08, 0.08);
}
function tileColor(p: Painting, t: number, out: THREE.Color): THREE.Color {
  if (p.terrain[t] === SEA) return out.copy(SEA_COLOR);
  if (p.terrain[t] === LAKE) return out.copy(LAKE_COLOR);
  const b = p.biome[t];
  out.copy(b ? lookColor(b, p.look[t]!) : LAND_COLOR);
  if (p.relief[t] === HILLS) out.lerp(HILL_TINT, 0.35);
  if (p.relief[t] === MOUNTAINS) out.lerp(MOUNTAIN_TINT, 0.7);
  return out;
}

// ---------- the scene ----------

const canvas = $<HTMLCanvasElement>('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene();
scene.background = new THREE.Color('#05070c');
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
camera.position.set(0, 0.6, 3.4);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.minDistance = 1.15;
controls.maxDistance = 6;
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.addEventListener('change', () => { controls.rotateSpeed = 0.25 * (camera.position.length() - 1); });
controls.rotateSpeed = 0.25 * (camera.position.length() - 1);

// The reference image, under the tiles.
const refMat = new THREE.MeshBasicMaterial({ color: '#0c1220' });
const refGeo = new THREE.SphereGeometry(0.996, 128, 64);
{
  const pos = refGeo.getAttribute('position'), uv = refGeo.getAttribute('uv') as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const [la, lo] = latLon(v.fromBufferAttribute(pos, i).normalize());
    // (The seam keeps its row's u: either side of 180° is the same.)
    uv.setXY(i, (lo + 180) / 360, (la + 90) / 180);
  }
}
scene.add(new THREE.Mesh(refGeo, refMat));

const tileMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1 });
const edgeMat = new THREE.LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45 });
let tiles: THREE.Mesh | null = null, edges: THREE.LineSegments | null = null;
let faceTile = new Int32Array(0), tileVerts: [number, number][] = [];

// One fan of triangles per tile, its own vertices so it takes one colour.
function build(globe: Globe): void {
  if (tiles) { scene.remove(tiles, edges!); tiles.geometry.dispose(); edges!.geometry.dispose(); }
  const pos: number[] = [], line: number[] = [], faces: number[] = [];
  tileVerts = [];
  for (const t of globe.tiles) {
    const start = pos.length / 3, cs = t.corners.map((c) => globe.triCenters[c]!);
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i]!, b = cs[(i + 1) % cs.length]!;
      pos.push(t.center.x, t.center.y, t.center.z, a.x, a.y, a.z, b.x, b.y, b.z);
      faces.push(t.id);
      line.push(a.x * 1.0005, a.y * 1.0005, a.z * 1.0005, b.x * 1.0005, b.y * 1.0005, b.z * 1.0005);
    }
    tileVerts.push([start, pos.length / 3]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3));
  tiles = new THREE.Mesh(g, tileMat);
  edges = new THREE.LineSegments(lg, edgeMat);
  faceTile = Int32Array.from(faces);
  scene.add(tiles, edges);
}
const col = new THREE.Color();
function recolor(list?: Iterable<number>): void {
  if (!tiles) return;
  const p = painting(size), attr = tiles.geometry.getAttribute('color') as THREE.BufferAttribute;
  for (const t of list ?? globeFor(size).tiles.map((x) => x.id)) {
    tileColor(p, t, col);
    const [a, b] = tileVerts[t]!;
    // (Mountains: a pale peak at the center.)
    for (let v = a; v < b; v++) {
      const c = p.terrain[t] === LAND && p.relief[t] === MOUNTAINS && (v - a) % 3 === 0 ? (p.volcanoes.includes(t) ? LAVA : PEAK) : col;
      attr.setXYZ(v, c.r, c.g, c.b);
    }
  }
  attr.needsUpdate = true;
}

// ---------- tools ----------

type Tool = { kind: 'terrain'; v: number } | { kind: 'relief'; v: number } | { kind: 'volcano' } | { kind: 'start'; v: 'set' | 'remove' } | { kind: 'biome'; v: BiomeKey | null; look: number } | { kind: 'river'; v: 'draw' | 'erase' };
let tool: Tool = { kind: 'terrain', v: LAND };
let drawing: number[] | null = null; // the river being drawn (one of the painting's own): see rivers, below
const toolButtons: [HTMLButtonElement, Tool][] = [];
function addTool(row: string, label: string, color: string, t: Tool): void {
  const b = document.createElement('button');
  b.innerHTML = `<i style="background:${color}"></i>${label}`;
  b.addEventListener('click', () => { tool = t; markTool(); b.blur(); });
  $(row).append(b);
  toolButtons.push([b, t]);
}
const sameTool = (a: Tool, b: Tool) => a.kind === b.kind && (a as { v?: unknown }).v === (b as { v?: unknown }).v && (a as { look?: number }).look === (b as { look?: number }).look;
const markTool = () => {
  for (const [b, t] of toolButtons) b.classList.toggle('on', sameTool(t, tool));
  const hint = document.getElementById('riverHint');
  if (hint) hint.textContent = tool.kind !== 'river' ? '' : tool.v === 'draw' ? 'Click from the source toward the mouth: each click runs the river on along the tile borders to the corner nearest it. Enter or Esc ends it; the next click starts another. End on a river already drawn to make a tributary.' : 'Click a river to remove it.';
  if (tool.kind !== 'river' || tool.v !== 'draw') drawing = null;

};
addTool('terrainTools', 'Sea', `#${SEA_COLOR.getHexString()}`, { kind: 'terrain', v: SEA });
addTool('terrainTools', 'Land', `#${LAND_COLOR.getHexString()}`, { kind: 'terrain', v: LAND });
addTool('terrainTools', 'Lake', `#${LAKE_COLOR.getHexString()}`, { kind: 'terrain', v: LAKE });
addTool('reliefTools', 'Flat', `#${LAND_COLOR.getHexString()}`, { kind: 'relief', v: FLAT });
addTool('reliefTools', 'Hills', `#${LAND_COLOR.clone().lerp(HILL_TINT, 0.35).getHexString()}`, { kind: 'relief', v: HILLS });
addTool('reliefTools', 'Mountains', `#${LAND_COLOR.clone().lerp(MOUNTAIN_TINT, 0.7).getHexString()}`, { kind: 'relief', v: MOUNTAINS });
addTool('reliefTools', 'Volcano', '#ff6a2a', { kind: 'volcano' });
addTool('biomeTools', 'Auto (climate)', `#${LAND_COLOR.getHexString()}`, { kind: 'biome', v: null, look: -1 });
// (Named as a kind of land and its look: "Plains · Savanna".)
const paintName = (b: BiomeKey, look = -1) => {
  const d = biomeDef(b), kind = kindOf(b);
  if (look >= 0 && kind) { const f = BIOME_FLORA[b].variants[lookFlora(kind, look)]?.name ?? d.look; return f === d.name ? d.name : `${d.name} · ${f}`; }
  return d.look === d.name ? d.name : `${d.name} · ${d.look}`;
};
// (Every look of every kind, each its own paint: the land as it was meant, not as its continent would have it.)
for (const kind of Object.keys(KINDS) as (keyof typeof KINDS)[]) KIND_LOOKS[kind].forEach((l, i) => addTool('biomeTools', paintName(l.biome, i), `#${lookColor(l.biome, i).getHexString()}`, { kind: 'biome', v: l.biome, look: i }));
void PAINTABLE_BIOMES;
addTool('startTools', 'Set start', '#ffd24a', { kind: 'start', v: 'set' });
addTool('startTools', 'Remove start', '#7a2a2a', { kind: 'start', v: 'remove' });
addTool('riverTools', 'Draw river', '#3aa0ff', { kind: 'river', v: 'draw' });
addTool('riverTools', 'Erase river', '#7a2a2a', { kind: 'river', v: 'erase' });
markTool();

function apply(p: Painting, t: number): void {
  // (A volcano is a mountain: painted as anything else, it is one no more.)
  const at = p.volcanoes.indexOf(t);
  if (at >= 0 && tool.kind !== 'biome' && tool.kind !== 'river' && tool.kind !== 'start') p.volcanoes.splice(at, 1);
  switch (tool.kind) {
    case 'terrain':
      p.terrain[t] = tool.v;
      if (tool.v !== LAND) { p.relief[t] = FLAT; p.biome[t] = null; p.look[t] = -1; }
      break;
    case 'relief': p.terrain[t] = LAND; p.relief[t] = tool.v; break;
    case 'biome': p.terrain[t] = LAND; p.biome[t] = tool.v; p.look[t] = tool.look; break;
    case 'volcano': p.terrain[t] = LAND; p.relief[t] = MOUNTAINS; p.volcanoes.push(t); break;
    case 'river': case 'start': break; // (set by a click, not painted: riverClick, startClick)
  }
}

// ---------- undo ----------

interface Snapshot { size: MapSizeKey; terrain: Uint8Array; relief: Uint8Array; biome: (BiomeKey | null)[]; look: Int8Array; rivers: number[][]; volcanoes: number[]; starts: Record<string, number> }
const snap = (s: MapSizeKey): Snapshot => { const p = painting(s); return { size: s, terrain: p.terrain.slice(), relief: p.relief.slice(), biome: p.biome.slice(), look: p.look.slice(), rivers: p.rivers.map((r) => [...r]), volcanoes: [...p.volcanoes], starts: { ...p.starts } }; };
const undos: Snapshot[] = [], redos: Snapshot[] = [];
function restore(from: Snapshot[], to: Snapshot[]): void {
  const s = from.pop();
  if (!s) return;
  to.push(snap(s.size));
  const p = painting(s.size);
  p.terrain.set(s.terrain); p.relief.set(s.relief); p.look.set(s.look); s.biome.forEach((b, i) => { p.biome[i] = b; });
  p.rivers = s.rivers.map((r) => [...r]);
  p.volcanoes = [...s.volcanoes];
  p.starts = { ...s.starts };
  drawing = null;
  dirty.add(s.size);
  if (s.size !== size) switchSize(s.size); else { recolor(); drawRivers(); drawStarts(); changed(); }
}
const record = () => { undos.push(snap(size)); if (undos.length > 200) undos.shift(); redos.length = 0; };

// ---------- painting with the mouse ----------

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function tileUnder(e: PointerEvent | MouseEvent): number {
  if (!tiles) return -1;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(tiles, false)[0];
  if (hit) hitPoint.copy(hit.point).normalize();
  return hit?.faceIndex != null ? faceTile[hit.faceIndex]! : -1;
}
let brush = 1, stroking = false, last = -1;
// Paints the brush at t, and along the way from the last tile painted (the
// pointer skips tiles when it moves fast).
function paintAt(t: number): void {
  if (t < 0) return;
  const globe = globeFor(size), p = painting(size), touched = new Set<number>();
  const at = (x: number) => { for (const y of ball(globe, x, brush - 1).tiles) touched.add(y); };
  for (let cur = last; cur >= 0 && cur !== t;) {
    const goal = globe.tiles[t]!.center;
    let next = cur, best = globe.tiles[cur]!.center.dot(goal);
    for (const nb of globe.tiles[cur]!.neighbors) { const d = globe.tiles[nb]!.center.dot(goal); if (d > best) { best = d; next = nb; } }
    if (next === cur) break;
    cur = next;
    at(cur);
  }
  at(t);
  last = t;
  for (const x of touched) apply(p, x);
  recolor(touched);
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const t = tileUnder(e);
  if (t < 0) return;
  if (tool.kind === 'river') { riverClick(t); return; }
  if (tool.kind === 'start') { startClick(t); return; }
  if (e.altKey) { pick(t); return; }
  record();
  stroking = true;
  last = -1;
  canvas.setPointerCapture(e.pointerId);
  paintAt(t);
});
canvas.addEventListener('pointermove', (e) => {
  const t = tileUnder(e);
  if (stroking) paintAt(t);
  hover(t);
});
const endStroke = () => { if (!stroking) return; stroking = false; dirty.add(size); changed(); };
canvas.addEventListener('pointerup', endStroke);
canvas.addEventListener('pointercancel', endStroke);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- rivers ----------

// A river runs along tile borders, from corner to corner (rivers.ts). Drawing one: each click carries it on, by the
// shortest way along the borders, to the corner of the clicked tile nearest the pointer.
let hitPoint = new THREE.Vector3();
const riverMat = new THREE.MeshBasicMaterial({ color: '#3aa0ff', side: THREE.DoubleSide }), riverTipMat = new THREE.PointsMaterial({ color: '#ffffff', size: 6, sizeAttenuation: false });
let riverLines: THREE.Mesh | null = null, riverTip: THREE.Points | null = null;
function drawRivers(): void {
  if (riverLines) { scene.remove(riverLines); riverLines.geometry.dispose(); }
  if (riverTip) { scene.remove(riverTip); riverTip.geometry.dispose(); riverTip = null; }
  // (Each stretch a band along its tile border, a fifth of a border wide: a line is a pixel, and lost among the borders.)
  const globe = globeFor(size), pos: number[] = [], half = globe.avgEdgeAngle * 0.07;
  const side = new THREE.Vector3(), mid = new THREE.Vector3(), along = new THREE.Vector3();
  for (const r of painting(size).rivers) for (let i = 0; i + 1 < r.length; i++) {
    const a = globe.triCenters[r[i]!]!, b = globe.triCenters[r[i + 1]!]!;
    side.crossVectors(mid.addVectors(a, b), along.subVectors(b, a)).normalize().multiplyScalar(half);
    const at = (p: THREE.Vector3, k: number) => pos.push((p.x + side.x * k) * 1.002, (p.y + side.y * k) * 1.002, (p.z + side.z * k) * 1.002);
    at(a, 1); at(b, 1); at(b, -1); at(a, 1); at(b, -1); at(a, -1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  riverLines = new THREE.Mesh(g, riverMat);
  scene.add(riverLines);
  // (The end of the river being drawn: where the next click carries on from.)
  if (drawing?.length) {
    const p = globe.triCenters[drawing[drawing.length - 1]!]!, tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute([p.x * 1.003, p.y * 1.003, p.z * 1.003], 3));
    riverTip = new THREE.Points(tg, riverTipMat);
    scene.add(riverTip);
  }
}
// The shortest way along tile borders from corner a to corner b (both ends included), or null.
function borderWay(globe: Globe, a: number, b: number): number[] | null {
  const g = cornerGraph(globe), came = new Int32Array(globe.tris.length).fill(-1), queue = [a];
  came[a] = a;
  for (let i = 0; i < queue.length; i++) {
    const x = queue[i]!;
    if (x === b) { const path = [b]; for (let y = b; y !== a;) { y = came[y]!; path.push(y); } return path.reverse(); }
    for (let k = 0; k < 3; k++) { const y = g.neighbors[x * 3 + k]!; if (y >= 0 && came[y]! < 0) { came[y] = x; queue.push(y); } }
  }
  return null;
}
function riverClick(t: number): void {
  const globe = globeFor(size), p = painting(size);
  const corner = globe.tiles[t]!.corners.reduce((a, b) => (globe.triCenters[b]!.distanceToSquared(hitPoint) < globe.triCenters[a]!.distanceToSquared(hitPoint) ? b : a));
  if (tool.kind !== 'river') return;
  if (tool.v === 'erase') {
    // (The river passing nearest the click, if one passes within a tile of it.)
    let best = -1, bestD = (globe.avgEdgeAngle * 1.2) ** 2;
    p.rivers.forEach((r, i) => { for (const c of r) { const d = globe.triCenters[c]!.distanceToSquared(hitPoint); if (d < bestD) { bestD = d; best = i; } } });
    if (best < 0) return;
    record();
    p.rivers.splice(best, 1);
  } else if (!drawing) {
    record();
    drawing = [corner];
    p.rivers.push(drawing);
  } else {
    const way = borderWay(globe, drawing[drawing.length - 1]!, corner);
    if (!way || way.length < 2) return;
    record();
    // (record() copied the rivers: the one being drawn is still the painting's own.)
    for (const c of way.slice(1)) drawing.push(c);
  }
  dirty.add(size);
  drawRivers();
  changed();
}
function endRiver(): void {
  if (!drawing) return;
  // (A river of one corner is no river.)
  if (drawing.length < 2) { const p = painting(size); p.rivers.splice(p.rivers.indexOf(drawing), 1); }
  drawing = null;
  drawRivers();
  changed();
}

// ---------- starting places ----------

// Where each civ begins when the map is played with true starting places: a disc of the civ's colour on its tile.
let startMarks: THREE.Mesh | null = null;
const startMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
function drawStarts(): void {
  if (startMarks) { scene.remove(startMarks); startMarks.geometry.dispose(); }
  const globe = globeFor(size), pos: number[] = [], colors: number[] = [], c = new THREE.Color(), rim = new THREE.Color('#ffffff');
  const e = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3();
  for (const [name, t] of Object.entries(painting(size).starts)) {
    const civ = CIVS.find((x) => x.name === name), mid = globe.tiles[t]?.center;
    if (!civ || !mid) continue;
    c.set(civ.color);
    e.crossVectors(up, mid).normalize(); n.crossVectors(mid, e).normalize();
    // (A white rim, the civ's colour within.)
    for (const [r, col, lift] of [[0.6, rim, 1.003], [0.45, c, 1.004]] as const) for (let k = 0; k < 16; k++) {
      const a0 = (k / 16) * 2 * Math.PI, a1 = ((k + 1) / 16) * 2 * Math.PI, rad = r * globe.avgEdgeAngle;
      for (const a of [null, a0, a1]) {
        p.copy(mid);
        if (a !== null) p.addScaledVector(e, Math.cos(a) * rad).addScaledVector(n, Math.sin(a) * rad);
        pos.push(p.x * lift, p.y * lift, p.z * lift); colors.push(col.r, col.g, col.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  startMarks = new THREE.Mesh(g, startMat);
  scene.add(startMarks);
}
function startClick(t: number): void {
  if (tool.kind !== 'start') return;
  const p = painting(size);
  if (tool.v === 'remove') {
    const here = Object.keys(p.starts).filter((k) => p.starts[k] === t);
    if (!here.length) return;
    record();
    for (const k of here) delete p.starts[k];
  } else {
    // (On land; one civ to a tile. Set again, a civ's place moves.)
    if (p.terrain[t] !== LAND || Object.values(p.starts).includes(t)) return;
    record();
    p.starts[$<HTMLSelectElement>('startCiv').value] = t;
  }
  dirty.add(size);
  drawStarts();
  changed();
}

// Alt+click: the tile's paint becomes the tool (biome, else relief, else terrain).
function pick(t: number): void {
  const p = painting(size);
  tool = p.terrain[t] !== LAND ? { kind: 'terrain', v: p.terrain[t]! }
    : p.biome[t] ? { kind: 'biome', v: p.biome[t]!, look: p.look[t]! }
    : p.relief[t] ? { kind: 'relief', v: p.relief[t]! } : { kind: 'terrain', v: LAND };
  markTool();
}

function hover(t: number): void {
  const el = $('hover');
  if (t < 0) { el.classList.add('hidden'); return; }
  const p = painting(size), [la, lo] = latLon(globeFor(size).tiles[t]!.center);
  const what = p.terrain[t] === SEA ? 'Sea' : p.terrain[t] === LAKE ? 'Lake'
    : `${p.volcanoes.includes(t) ? 'Volcano' : ['Flat', 'Hills', 'Mountains'][p.relief[t]!]} · ${p.biome[t] ? paintName(p.biome[t]!, p.look[t]!) + (p.look[t]! < 0 ? ' (look by continent)' : '') : 'biome by climate'}`;
  const begins = Object.keys(p.starts).filter((k) => p.starts[k] === t).join(', ');
  el.innerHTML = `${what}${begins ? ` · <b>${begins} begin here</b>` : ''}<br><small>tile ${t} · ${Math.abs(la).toFixed(1)}°${la >= 0 ? 'N' : 'S'} ${Math.abs(lo).toFixed(1)}°${lo >= 0 ? 'E' : 'W'}</small>`;
  el.classList.remove('hidden');
}

// ---------- stats and warnings ----------

function changed(): void {
  const p = painting(size), globe = globeFor(size), N = globe.tiles.length;
  let land = 0, hills = 0, mountains = 0, lone = 0;
  for (let t = 0; t < N; t++) {
    if (p.terrain[t] !== LAND) continue;
    land++;
    if (p.relief[t] === HILLS) hills++;
    if (p.relief[t] === MOUNTAINS) {
      mountains++;
      if (!globe.tiles[t]!.neighbors.some((nb) => p.terrain[nb] === LAND && p.relief[nb] === MOUNTAINS)) lone++;
    }
  }
  const lakes = components(globe, (t) => p.terrain[t] === LAKE).length;
  const seas = components(globe, (t) => p.terrain[t] === SEA);
  const pct = (a: number, b: number) => `${b ? ((100 * a) / b).toFixed(1) : '0'}%`;
  const warn = (s: string) => `<div class="warn">⚠ ${s}</div>`;
  $('stats').innerHTML = `<b>${MAP_SCRIPTS[map].name} · ${MAP_SIZES[size].name}</b> <small>${tileCount(MAP_SIZES[size].n).toLocaleString()} tiles${file[size] ? '' : ' · not painted yet (resampled)'}</small>
    <div>Land ${pct(land, N)} of tiles <small>(random maps 35–40%)</small></div>
    <div>Hills ${pct(hills, land)} · mountains ${pct(mountains, land)} of land <small>(12–18%, 5–9%)</small></div>
    <div>Starting places ${Object.keys(p.starts).length} of ${CIVS.length} civs</div>
    <div>Volcanoes painted ${p.volcanoes.length} <small>(the game adds a few of its own)</small></div>
    <div>Lakes ${lakes} · rivers drawn ${p.rivers.length}${p.rivers.length ? '' : ' <small>(none: the game makes its own)</small>'}</div>
    ${seas.length > 1 ? warn(`${seas.length - 1} sea${seas.length > 2 ? 's' : ''} cut off from the ocean: a channel will be cut to ${seas.length > 2 ? 'them' : 'it'} (or paint them as lakes)`) : ''}
    ${lone ? warn(`${lone} lone mountain${lone > 1 ? 's' : ''} (ranges read better)`) : ''}`;
  $('save').classList.toggle('dirty', dirty.size > 0);
  $('saveInfo').textContent = dirty.size ? `unsaved: ${[...dirty].map((s) => MAP_SIZES[s].name).join(', ')}` : '';
}

// ---------- sizes, saving ----------

function switchSize(s: MapSizeKey): void {
  size = s;
  $<HTMLSelectElement>('size').value = s;
  const url = new URL(location.href);
  url.searchParams.set('size', s);
  history.replaceState(null, '', url);
  $<HTMLAnchorElement>('preview').href = `world_view.html?size=${s}&map=${map}&seed=1`;
  drawing = null;
  build(globeFor(s));
  recolor();
  drawRivers();
  drawStarts();
  changed();
}

async function save(): Promise<void> {
  const out: PaintFile = {};
  for (const s of SIZES) {
    if (dirty.has(s)) out[s] = store(painting(s));
    else if (file[s]) out[s] = file[s];
  }
  const res = await fetch(`/__map/save?name=${map}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(out) });
  if (!res.ok) { $('saveInfo').textContent = `save failed: ${await res.text()}`; return; }
  Object.assign(file, out);
  dirty.clear();
  changed();
  $('saveInfo').textContent = `saved · src/maps/${map}.json`;
}

$<HTMLSelectElement>('map').innerHTML = MAPS.map((m) => `<option value="${m}"${m === map ? ' selected' : ''}>${MAP_SCRIPTS[m].name}</option>`).join('');
$<HTMLSelectElement>('map').addEventListener('change', (e) => {
  const url = new URL(location.href);
  url.searchParams.set('map', (e.target as HTMLSelectElement).value);
  location.href = url.toString();
});
$<HTMLSelectElement>('size').innerHTML = SIZES.map((s) => `<option value="${s}">${MAP_SIZES[s].name} (${tileCount(MAP_SIZES[s].n).toLocaleString()} tiles)</option>`).join('');
$<HTMLSelectElement>('size').addEventListener('change', (e) => { switchSize((e.target as HTMLSelectElement).value as MapSizeKey); (e.target as HTMLElement).blur(); });
$<HTMLSelectElement>('startCiv').innerHTML = CIVS.map((x) => `<option value="${x.name}">${x.name}</option>`).join('');
$<HTMLSelectElement>('copyFrom').innerHTML = SIZES.map((s) => `<option value="${s}">${MAP_SIZES[s].name}</option>`).join('');
$('copy').addEventListener('click', () => {
  const from = $<HTMLSelectElement>('copyFrom').value as MapSizeKey;
  if (from === size) return;
  record();
  const q = resample(painting(from), globeFor(from), globeFor(size)), p = painting(size);
  p.terrain.set(q.terrain); p.relief.set(q.relief); p.look.set(q.look); q.biome.forEach((b, i) => { p.biome[i] = b; });
  dirty.add(size); recolor(); changed();
});
$('clear').addEventListener('click', () => {
  record();
  const p = painting(size);
  p.terrain.fill(SEA); p.relief.fill(FLAT); p.biome.fill(null); p.look.fill(-1); p.rivers = []; p.volcanoes = []; p.starts = {}; drawing = null;
  dirty.add(size); recolor(); drawRivers(); drawStarts(); changed();
});
$('save').addEventListener('click', () => { void save(); });
const brushEl = $<HTMLInputElement>('brush');
const setBrush = (b: number) => { brush = Math.max(1, Math.min(6, b)); brushEl.value = String(brush); $('brushV').textContent = String(brush); };
brushEl.addEventListener('input', () => setBrush(Number(brushEl.value)));
$<HTMLInputElement>('opacity').addEventListener('input', (e) => {
  tileMat.opacity = Number((e.target as HTMLInputElement).value) / 100;
  tileMat.depthWrite = tileMat.opacity > 0.99;
});
$<HTMLInputElement>('refFile').addEventListener('change', (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  new THREE.TextureLoader().load(URL.createObjectURL(f), (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    refMat.map = tex; refMat.color.set('#ffffff'); refMat.needsUpdate = true;
    if (tileMat.opacity > 0.99) { tileMat.opacity = 0.5; tileMat.depthWrite = false; $<HTMLInputElement>('opacity').value = '50'; }
  });
});
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); void save(); }
  else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) restore(redos, undos); else restore(undos, redos); }
  else if (!mod && 'wasd'.includes(e.key.toLowerCase())) held.add(e.key.toLowerCase());
  else if (e.key === 'Enter' || e.key === 'Escape') endRiver();
  else if (e.key === '[') setBrush(brush - 1);
  else if (e.key === ']') setBrush(brush + 1);
});
addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
addEventListener('blur', () => held.clear());
addEventListener('beforeunload', (e) => { if (dirty.size) e.preventDefault(); });

// The saved paintings are what the world view shows (load() checks each against its globe).
for (const s of SIZES) if (file[s]) load(file[s]!, globeFor(s).tiles.length);

function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
switchSize(size);
// WASD: turn the globe (W shows what lies north, A west), slower up close.
const held = new Set<string>(), orbit = new THREE.Spherical(), clock = new THREE.Clock();
function turn(dt: number): void {
  if (!held.size) return;
  const step = 0.6 * dt * (camera.position.length() - 1);
  orbit.setFromVector3(camera.position);
  if (held.has('w')) orbit.phi -= step;
  if (held.has('s')) orbit.phi += step;
  if (held.has('a')) orbit.theta -= step;
  if (held.has('d')) orbit.theta += step;
  orbit.makeSafe();
  camera.position.setFromSpherical(orbit);
}
renderer.setAnimationLoop(() => { turn(Math.min(0.05, clock.getDelta())); controls.update(); renderer.render(scene, camera); });
if (import.meta.env.DEV) Object.assign(window, { __editor: { paintings, globeFor } });
