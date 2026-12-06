# Human craft

A Civilization-style 4X game played on a **Goldberg polyhedron**: a sphere
tiled with hexagons plus exactly 12 pentagons. A globe of frequency `n` has
`10n² + 2` tiles.

## Run

```sh
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # strict TypeScript, no emit
npm test           # unit tests + every map guarantee on 1,000 maps per size (~20 s)
npm run mapcheck    # deep check: 30,000 random maps per size, all CPU cores
npm run guarantees                  # print every map guarantee with its limits
npm run shots -- <dir> --sheet      # render fixed reference scenes for before/after review
npm run build
```

## Map guarantees

Every generated map must satisfy a set of rules (continents, connected seas,
polar caps, feature counts and spacing, fair starts, ...). Each rule is written
once, in `src/mapChecks.ts`: a title, a description built from the live limits
in `src/mapRules.ts`, and the check itself. `npm run guarantees` prints them.
The generator meets almost all of them by construction; if a seed cannot, it
retries with a seed derived deterministically from the original (`src/world.ts`).
Seeds that ever fail the deep check are saved in `test/regressions.json` and
re-run by `npm test` forever.

## Terrain painting

Tiles are the game truth; what is drawn is derived from them (`src/paint.ts`).
One smooth warp field, with a region-scale layer a few tiles across and finer
layers on top, bends every border, so coastlines and forest edges curve across
several tiles instead of tracing hexes. Tile weights are blurred and then
sharpened per material group, which merges same-looking tiles and rounds the
zigzag of hex outlines. Every tile keeps the majority of its area (P2, P4).
Relief is one height field (`src/relief.ts`): mountain ranges follow a ridge
skeleton bent by the same warp, and rivers carve shallow valleys. Rivers are
drawn along the painted borders with rounded turns (`src/riverCurve.ts`).
These promises (P1–P9) are tested in `test/paint.test.ts`. All of it is a
pure function of the seed, so reloads look identical.

The renderer draws a frame only when something changes (plus a slow idle tick
for water), caps the pixel ratio at 1.5, culls props by chunk and thins them
with camera distance.

The FPS counter (top right) shows frames drawn per second (about 15 while idle, since frames
are drawn only when something changes) and CPU time per frame.

URL params: `?seed=123`, `?size=small|medium|large`, `?reveal` (debug: show the whole map).

## Cities

A city is a growing patch of the globe (design doc "Cities: Feel & Play"):
its center, **urban** tiles that fill with buildings and houses, and **rural**
tiles whose improvement the terrain picks (farm, mine, camp, quarry, wetland
harvest, fishing boats). There are no workers.

- **Growth is spatial.** Each new citizen develops one tile you pick (a rural
  improvement, a new urban tile next to the core, or a specialist), or the
  city's governor picks by its focus (balanced, food, production, gold,
  science, culture, faith). Population = center + urban + rural + specialists.
- **Buildings sit on tiles.** Every urban tile (and the center) has two slots;
  two buildings of one family make a quarter (Campus, Market, Forge, Harbor,
  Temple, Theater, Garrison) with adjacency bonuses from what surrounds it.
  A building is placed on the map when it completes. Walls ring the center.
- **Wonders** take a whole tile with a terrain need, picked when started, and
  are built once in the world. **Eras** advance with science (a stand-in for
  the science system) and upgrade improvements and restyle towns.
- **War.** Centers have hit points and strike nearby enemies; a city falls
  when its HP is gone and a melee unit enters. Units pillage rural tiles;
  captured cities can be razed into ruins.

The look is derived from the same tile state: urban ground and field
patterns are painted by the terrain shader, houses, buildings, wonders and
walls are instanced props (`src/buildingCatalog.ts`, also in `/gallery.html`),
roads join cities. City guarantees live in `test/cities.test.ts`,
`test/cityLook.test.ts` and `test/war.test.ts`.

## Map sizes (matched to Civ VI)

| Size   | n  | Tiles | Civs | Civ VI equivalent           |
|--------|----|-------|------|-----------------------------|
| Small  | 17 | 2,892 | 6    | Small 66×42 = 2,772         |
| Medium | 21 | 4,412 | 8    | Standard 84×54 = 4,536      |
| Large  | 24 | 5,762 | 10   | Large 96×60 = 5,760         |

## Code layout

| File                     | Responsibility                                                     |
|--------------------------|--------------------------------------------------------------------|
| `src/goldberg.ts`        | Builds the polyhedron: tiles, ordered corners, neighbors            |
| `src/mapgen.ts`          | Continents, elevation, climate (°C, mm rain, wind, rain shadow), drainage, biomes, features |
| `src/mapRules.ts`        | Map definitions (continent, world ocean, ...) and limits per size  |
| `src/mapChecks.ts`       | One pure check per map guarantee                                    |
| `src/rivers.ts`          | Rivers along tile edges: priority-flood drainage over tile corners  |
| `src/starts.ts`          | Fair start placement                                                |
| `src/world.ts`           | Map + starts + validation, with deterministic retries               |
| `src/terrain.ts`         | Terrain gameplay: biome × relief × feature, yields, movement, defense |
| `src/rules.ts`           | Units, civs, map sizes                                              |
| `src/cities.ts`          | City rules: tile uses, improvements, buildings, quarters, wonders, eras, governor |
| `src/cityProps.ts`       | What stands on city tiles: houses, buildings, wonders, walls, ruins |
| `src/buildingCatalog.ts` | Low-poly models of houses, buildings and wonders                    |
| `src/roads.ts`           | Roads between cities                                                |
| `src/smoke.ts`           | Smoke and fire columns                                              |
| `src/game.ts`            | Game state and rules (no rendering): movement, A*, combat, cities, turns, fog |
| `src/ai.ts`              | Simple AI opponents                                                 |
| `src/look.ts`            | How each terrain looks: colors, rock, heights, shader detail, props |
| `src/paint.ts`           | Terrain painting: warp field, rounding, group sharpening, pair rules |
| `src/relief.ts`          | Height field: warped ridges, hill bumps, river valleys              |
| `src/riverCurve.ts`      | Drawn river courses: painted borders plus rounded turns             |
| `src/terrainMesh.ts`     | Watertight globe mesh (finer on hills and mountains), split per fan |
| `src/terrainMaterial.ts` | Terrain shader: painting, hex grid, procedural detail, bump, water, fog |
| `src/props.ts`           | Low-poly trees, shrubs, palms, reeds                                |
| `src/camera.ts`          | Globe camera: zoom-dependent tilt, free up close, top-down far away |
| `src/render.ts`          | Three.js scene, units, cities, borders, picking                     |
| `src/ui.ts`              | HTML panels and typed player actions                                |
| `src/main.ts`            | Start screen, input, wiring                                         |

Debug URL params: `?turns=N` lets the AI play your first N turns (to look at a grown empire); `?reveal` shows the whole map; `?look=jungle` (any biome, relief or feature key; combine with `+`, e.g. `?look=coldDesert+hills`) flies the camera to the first match.

## Versions and saves

The game's version is `vX.Y` (`src/version.ts`); a release is the git tag
of that name.

- **X, the rules' version.** Raised when the map, the rules or the shape of
  the state change, so that an older save would play differently. A save
  loads under its own X only.
- **Y, the release.** Raised with every release that keeps X: looks, the
  interface, how the computer plays, fixes. Any release of an X loads every
  save of that X. Back to 0 when X is raised.

A saved game is one JSON object. Its first fields say what it needs,
without reading the rest:

```json
{ "app": "human-craft", "version": 0, "release": 0, "turn": 42, "civ": "English", ... }
```

`version` is X and `release` is the Y it was made with. To play a save,
serve the latest tag `v<version>.*`.

`test/golden.test.ts` holds X to its word: a saved game kept in
`test/saves/` must still play out to the same state. When it fails, raise
`RULES_VERSION`, set `RELEASE` to 0, and run `npx tsx scripts/golden.ts`.

## Support

Human craft is free to play at [fbrunodr.com/humancraft](https://fbrunodr.com/humancraft), with no ads and no account.
If you enjoy it and want to help it keep growing, you can [sponsor it on GitHub](https://github.com/sponsors/fbrunodr).

## License

Human craft is licensed under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): free
to copy, share and adapt with credit, not for commercial use, and what is
made from it is shared under the same license. See `LICENSE`.

That license covers what was made for this project. The music, the sounds of
the fight, the era paintings and the ground textures are other people's work,
most of it in the public domain and some asking for credit, each under its own
terms: see `public/music/CREDITS.txt`, `public/sfx/CREDITS.txt`,
`assets/ground/CREDITS.md` and the Credits page in the game's menu.
