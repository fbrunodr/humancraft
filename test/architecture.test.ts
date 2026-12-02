// Guarantees of the town's architecture (architecture.ts, houses.ts): every
// civ has a style for every height, every slot a town can need has a model,
// and no model has faces that flicker.
// (Was also AR1's and AR4's densities: what each holds, when each unlocks.
// Cities have no densities now: their era and size set their heights,
// cityDress.ts.)

import { describe, it, expect } from 'vitest';
import { ARCH_CIVS, ARCH_ERAS, SLOTS, STYLES, eraOfFloors, pairsOf, styleFloors, styleOf } from '../src/architecture.ts';
import { FLOORS, FOOTPRINTS, FOOTPRINT_CELLS, CELL } from '../src/town/geometry.ts';
import { HOUSE_VARIANTS, houseGeometry, houseKind } from '../src/houses.ts';
import { triangles, part, CATALOG_KINDS, buildCatalogGeometry } from '../src/propCatalog.ts';
import { BUILDING_KINDS, buildBuildingGeometry } from '../src/buildingCatalog.ts';
import { coplanarClashes } from '../src/coplanar.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

describe('AR1: heights and eras', () => {
  it('the era each height is named for comes in order', () => {
    for (let i = 1; i < FLOORS.length; i++) expect(ARCH_ERAS.indexOf(eraOfFloors(FLOORS[i]!))).toBeGreaterThan(ARCH_ERAS.indexOf(eraOfFloors(FLOORS[i - 1]!)));
  });
});

describe('AR2: every slot has a model', () => {
  it(`all ${SLOTS.length} (civ, footprint, height) slots: a style that builds that height`, () => {
    const bad = SLOTS.filter((s) => !styleFloors(styleOf(s.civ, s.floors)).includes(s.floors)).map((s) => `${s.civ} ${s.fp} ${s.floors}`);
    expect(bad).toEqual([]);
  });
  it('every style serves some civ and every civ has a style for every height', () => {
    for (const st of STYLES) expect(pairsOf(st).length, st).toBeGreaterThan(0);
    for (const c of ARCH_CIVS) for (const f of FLOORS) expect(STYLES).toContain(styleOf(c, f));
  });
  it('each model builds, stays on its lot, stands up, and keeps within 790 triangles (a skyscraper 875)', () => {
    const bad: string[] = [];
    for (const st of STYLES) for (const f of styleFloors(st)) for (const fp of FOOTPRINTS) for (let v = 0; v < HOUSE_VARIANTS; v++) {
      const k = houseKind(st, fp, f, v), g = houseGeometry(k);
      g.computeBoundingBox();
      const b = g.boundingBox!, [cw, cd] = FOOTPRINT_CELLS[fp], lw = (cw * CELL) / 2, ld = (cd * CELL) / 2;
      // (Eaves may overhang the lot's edge a little.)
      if (b.max.x > lw * 1.08 || -b.min.x > lw * 1.08 || b.max.z > ld * 1.08 || -b.min.z > ld * 1.08) bad.push(`${k}: off its lot`);
      // (Shrubs and trees may sit a little into the ground.)
      if (b.max.y < 0.004 || b.min.y < -0.002) bad.push(`${k}: height ${b.min.y.toFixed(4)}..${b.max.y.toFixed(4)}`);
      // (A shop's front or a works' stacks a little more; a skyscraper a quarter
      // more: its taller variants, and few of them stand in a city.)
      if (triangles(g) > (f === 12 ? 875 : 790)) bad.push(`${k}: ${triangles(g)} triangles`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
});

describe('AR5: no faces fight for the same pixels', () => {
  it('the check finds two overlapping squares in one plane, in different colors, and nothing in one color or a hair apart', () => {
    const sq = (c: number, z = 0, x = 0) => part(new THREE.PlaneGeometry(0.01, 0.01), c, new THREE.Matrix4().makeTranslation(x, 0, z));
    expect(coplanarClashes(mergeGeometries([sq(0xff0000), sq(0x00ff00, 0, 0.005)])!).length).toBeGreaterThan(0);
    expect(coplanarClashes(mergeGeometries([sq(0xff0000), sq(0xff0000, 0, 0.005)])!)).toHaveLength(0);
    expect(coplanarClashes(mergeGeometries([sq(0xff0000), sq(0x00ff00, 0.0001, 0.005)])!)).toHaveLength(0);
    expect(coplanarClashes(mergeGeometries([sq(0xff0000), sq(0x00ff00, 0, 0.01)])!)).toHaveLength(0); // only touching
  });
  it('no lot model, building or prop has overlapping coplanar faces in different colors (they flicker)', () => {
    const bad: string[] = [];
    for (const st of STYLES) for (const f of styleFloors(st)) for (const fp of FOOTPRINTS) for (let v = 0; v < HOUSE_VARIANTS; v++) {
      const k = houseKind(st, fp, f, v), c = coplanarClashes(houseGeometry(k, false), 1);
      if (c.length) bad.push(`${k}: ${c[0]!.colorA} on ${c[0]!.colorB} in plane ${c[0]!.plane}`);
    }
    for (const k of BUILDING_KINDS) { const c = coplanarClashes(buildBuildingGeometry(k), 1); if (c.length) bad.push(`${k}: ${c[0]!.colorA} on ${c[0]!.colorB}`); }
    for (const k of CATALOG_KINDS) { const c = coplanarClashes(buildCatalogGeometry(k), 1); if (c.length) bad.push(`${k}: ${c[0]!.colorA} on ${c[0]!.colorB}`); }
    expect(bad.slice(0, 10)).toEqual([]);
  });
});

// (Was AR6: city halls. A painted city has none.)

// (Wonders allowed more than AR7's 7500 triangles: the Eiffel Tower's
// lattice, St Basil's curves, and those not yet reworked to the budget.)
const TRI_CAP_EXCEPT: Partial<Record<string, number>> = { eiffelTower: 12000, stBasils: 14000, neuschwanstein: 9000, sagradaFamilia: 15000, burjKhalifa: 8000, cern: 8000, sydneyOperaHouse: 15000 };

describe('AR7: wonders on their site', () => {
  it('every wonder (and the scaffolding) builds within its site (no farther than SITE_MAX from its middle, on no more ground than a square site and a half), stands up, keeps within 7500 triangles (showpieces, yet of a piece with the town; a few not yet brought down allowed more), and has no faces fighting', async () => {
    const { SITE_HALF, SITE_MAX, SITE_MODELS, groundsBox, wonderGeometry, wonderGrounds, wonderModelKind } = await import('../src/wonderModels.ts');
    const { CRAG_DEPTH, ISLET_DEPTH } = await import('../src/wonders/kit.ts');
    const { WONDERS } = await import('../src/cities.ts');
    const bad: string[] = [];
    for (const m of SITE_MODELS) {
      const k = wonderModelKind(m), g = wonderGeometry(k);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      const hx = Math.max(b.max.x, -b.min.x), hz = Math.max(b.max.z, -b.min.z);
      if (Math.max(hx, hz) > SITE_MAX + 1e-6) bad.push(`${k}: off its site (${Math.max(hx, hz).toFixed(4)} > ${SITE_MAX})`);
      if (hx * hz > 1.5 * SITE_HALF * SITE_HALF + 1e-9) bad.push(`${k}: on too much ground (${(hx * hz / (SITE_HALF * SITE_HALF)).toFixed(2)} square sites)`);
      // (A wonder on the sea: its islet's rock goes on down to the sea floor.)
      // (A wonder that digs into the ground: down to its deepest sink's floor.)
      const dug = Math.max(0, ...(wonderGrounds(m)?.sinks ?? []).map((sk) => sk.depth));
      // (One on the bare ground beside its city: its crag's foot down into the hill.)
      const beside = m === 'scaffold' ? undefined : WONDERS[m].beside;
      const floor = beside === 'sea' ? -0.002 - ISLET_DEPTH : beside === 'land' ? -0.002 - Math.max(dug, CRAG_DEPTH) : -0.002 - dug;
      // (Its grounds within its site too.)
      if (Math.max(...groundsBox(m)) > SITE_MAX + 1e-6) bad.push(`${k}: grounds off its site`);
      // (One dug into the ground need not rise over it: the Terracotta Army's pits.)
      if ((b.max.y < 0.02 && dug === 0) || b.min.y < floor) bad.push(`${k}: height ${b.min.y.toFixed(4)}..${b.max.y.toFixed(4)}`);
      if (triangles(g) > (TRI_CAP_EXCEPT[m] ?? 7500)) bad.push(`${k}: ${triangles(g)} triangles`);
      const c = coplanarClashes(g, 1);
      if (c.length) bad.push(`${k}: ${c[0]!.colorA} on ${c[0]!.colorB} in plane ${c[0]!.plane} at ${c[0]!.at.map((v) => v.toFixed(4))}`);
    }
    expect(bad.slice(0, 20)).toEqual([]);
  });
});
