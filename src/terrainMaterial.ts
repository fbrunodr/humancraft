import * as THREE from 'three';
import { SEASON_COLORS, SEASON_GLSL } from './seasons.ts';
import { NOISE_SIZE, noiseData } from './fineNoise.ts';
import type { ImprovementKey } from './cities.ts';
import type { CropRegion } from './rural/look.ts';
import type { BiomeKey, FeatureKey, ReliefKey } from './terrain.ts';
import { CROP_INDEX_GLSL, CROP_PALETTE, CROP_SATURATION, PLOTS_GLSL, MAX_STAGE, PLANT_ROW_W, FARM_LANE } from './rural/plots.ts';
import { WEAR_GLSL, WEAR_CODE } from './rural/wear.ts';
import { GROUND_LAYER, GROUND_TEX, groundUniform } from './groundTextures.ts';
// One repeat of the furrows' scan on a farm's ploughed plots (tile steps).
const FURROW_REPEAT = 0.045;

// The terrain material: three's MeshStandardMaterial with extra shader code.
// The look comes from the basics (the painting, the relief, the props); the
// shader keeps its own effects few and cheap.
//
// Materials come from the terrain painting (paint.ts): each pixel mixes the
// rows of up to four tiles from the tile table. Tile table rows (TILE_ROWS
// texels each):
//   0 color.rgb, wet        (water tiles: the bed's color; wet: 1 on open water)
//   1 detail                (grain, patch, strata, dunes) -> procedural surface painting
//   2 patchColor.rgb, bump  (blotches drawn by detail.y: coral, kelp, tussocks, moss)
//   3 rock.rgb, amount      (the biome's bare rock, shown where the ground is steep)
//   4 snow.rgb, beach       (snow as this tile shows it; sandy shores)
//   5 urban, group, improvement, center   (city ground, see CITY_GLSL; urban:
//                           1 on urban and center tiles; improvement: IMPROVEMENT_CODE)
//   6 owner.rgb, owned      (the owner's color: a tint seen only from afar)
//   7 center.xyz, k         (the tile's own frame, as cityProps.onTile lays
//   8 e1.xyz, crops          things on it: a point p in tile steps is at
//   9 e2.xyz, axis           center + k (p.x e1 + p.y e2); crops: CROP_CODE, a
//                           farm's palette by climate; axis: its plots' turn)
//  10 soil.rgb, grass       what the ground is made of up close (look.ts
//  11 dry, soil, sand, litter  GroundLook): the bare soil's color and the
//  12 moss, snow, paint, floodplain   shares of the cover materials (sum 1);
//                           paint: the paint view's color (paintViewColor,
//                           0xRRGGBB); floodplain: 1 on one (its old beds)
//  13-18 side.nx, ny, c, water   a farm's sides (cityProps.ts farmShape:
//                           inside where n · p ≥ c, p in its frame; water: 1
//                           along water, the painting deciding there; none:
//                           0, 0, -1, 0)
//  19 cold, rain, russet, snow   how its ground answers the seasons (seasons.ts GroundSeason)
//  20 rain, -, -, -        the plains: the rain it gets among the plains' tiles, 0 the driest .. 1 (seasons.ts seasonWet)
// Fan table rows (FAN_ROWS texels):
//   0 ids (t, A, B, C)
//   1 rounding of edges i-1, i, i+1 and A|B
//   2 rounding of B|C, river strength of edges i-1, i, i+1
//   3 warp share of edges i-1, i, i+1 and A|B
//   4 warp share of B|C, look similarity B|C and A|C, river on A|B (1) + B|C (2)
//   5 look similarity t|A, t|B, t|C, A|B (1 = same group)
//
// Per-vertex attributes:
//   ring        0 at a tile center, 1 on its edge -> hex grid line
//   unexplored  1 under fog of war -> flat dark fog, no lighting
//   dim         1 where explored but out of sight -> grayed and darkened
//   shade       baked ambient occlusion and tint
//   snow        snowline altitude (height above radius 1; NO_SNOW where none)
//   depth       water level minus ground height (> 0 under water; the water
//               surface itself is its own mesh, see water.ts)
//   bank        1 beside a river, fading away from it
//   shore       1 on a sea or lake shore's beach strip (and under the water)
//   pc0, pc1    warped distances to the fan's 5 boundaries (fanCoords in
//               paint.ts) and the fan id
//
// Noise comes from a small tiling 3D texture (one fetch per octave), sampled
// at the object-space position, so it wraps the sphere without seams.

// The paint view's colors (render.ts setView 'paint'): a map's, one per
// biome, a feature's over it, hills a little darker, mountains grayed.
const PAINT_BIOME: Record<BiomeKey, number> = {
  ocean: 0x1f4e8c, shallowSea: 0x4f9fd1, lake: 0x3c86c0, seaIce: 0xd6eef5,
  iceSheet: 0xf2f6f8, tundra: 0xa9b8a0, taiga: 0x2f5d4a,
  coldDesert: 0xc2b48a, steppe: 0xc8c27a, prairie: 0x9cc65a, temperateForest: 0x3f8a3a, mediterranean: 0xa7a35a,
  hotDesert: 0xe8cf86, savanna: 0xd4b157, jungle: 0x1f7a2b,
};
const PAINT_FEATURE: Record<FeatureKey, number> = {
  marsh: 0x6f9c7c, swamp: 0x4f6f45, mangrove: 0x3c7f6a, bog: 0x7a6a4e, floodplain: 0x8fcf6a,
  oasis: 0x4fc79a, volcano: 0x8a2f1f, glacier: 0xe6f2fb, reef: 0xff8f7a, kelp: 0x2e8f78,
};
export function paintViewColor(biome: BiomeKey, feature: FeatureKey | null, relief: ReliefKey): number {
  const c = new THREE.Color(feature ? PAINT_FEATURE[feature] : PAINT_BIOME[biome]);
  if (relief === 'hills') c.multiplyScalar(0.82);
  else if (relief === 'mountains') c.lerp(new THREE.Color(0x8a8580), 0.6);
  return c.getHex();
}

export const TEX_W = 2048;
export const TILE_ROWS = 21;
// How far a peak's snowline comes down in midwinter and climbs in midsummer (world units: a peak stands some 0.013 over its foot).
const SNOWLINE_SWING = '0.0030';
// A dirt road's colour (render.ts).
export const ROAD_DIRT = [0.66, 0.54, 0.34] as const;
// (Its grain: the sand scan, fine and stoneless, not the soil's pebbles.)
export const ROAD_GRAIN = 'sand' as const;
export const FAN_ROWS = 6;

// Noise and bump helpers, shared with the water shader (needs uNoise and tLod).
// Color grade shared by terrain, water and props: everything in sight loses
// some saturation, so the world reads natural rather than cartoonish.
// grade(c, s) keeps share s of the saturation: props (whose leaves would
// otherwise read lime) 0.6 and a little darker; the ground keeps all of its.
// A gentle curve then deepens the shades and lifts the lights (contrast).
export const GRADE_GLSL = /* glsl */ `
vec3 grade(vec3 c, float s) {
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, s);
  vec3 k = clamp(c, 0.0, 1.0);
  return mix(c, k * k * (3.0 - 2.0 * k), 0.15);
}
`;

export const NOISE_GLSL = /* glsl */ `
// (Read at an explicit level, its only one: a read that takes its level from
// the screen's derivatives cannot sit in a branch on Direct3D, whose compiler
// then runs both sides of the branch for every pixel. The same holds for
// every texture read and every fwidth below a branch in these shaders.)
float tNoise(vec3 x) { return textureLod(uNoise, x * ${(1 / NOISE_SIZE).toFixed(8)}, 0.0).r; }
float tFbm(vec3 p, int octaves) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    if (i >= octaves) break;
    s += a * tNoise(p);
    p = p * 2.03 + 1.7;
    a *= 0.5;
  }
  return s / (1.0 - 2.0 * a); // normalized to [0, 1]
}

// 1 when a pattern of this frequency is well resolved on screen, 0 when it would alias.
float tFade(float freq) { return 1.0 - smoothstep(0.35, 0.9, tLod * freq); }

// Bump mapping (Mikkelsen 2010) with unnormalized screen derivatives, so the
// height h is in world units and bump strength does not change with zoom.
vec3 tPerturb(vec3 surfPos, vec3 n, float h) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - grad);
}
`;

const PAINT_GLSL = /* glsl */ `
// ---- painting (mirror of paintAt in paint.ts, plus a GPU-only fine wiggle) ----
// How much the painting at a point is tile k's: 1 where its weight is the
// greatest of the four (the tiles' border, as the props see it: render.ts
// citySpot), crisp, a little blend for the pixels on the line.
float owned(vec4 w, int k) {
  float o = 0.0;
  for (int j = 0; j < 4; j++) if (j != k) o = max(o, w[j]);
  return smoothstep(-0.04, 0.04, w[k] - o);
}
vec4 tileRow(int t, int k) { int i = t * ${TILE_ROWS} + k; return texelFetch(uTileTex, ivec2(i % ${TEX_W}, i / ${TEX_W}), 0); }
// A direction's place in a tile's frame (tile steps; its rows 7 to 9): the inverse of onTile's projection, exactly.
vec2 tileStep(vec3 d, vec4 f0, vec4 f1, vec4 f2) { return vec2(dot(d, f1.xyz), dot(d, f2.xyz)) / (dot(d, f0.xyz) * f0.w); }
vec4 fanRow(int f, int k) { int i = f * ${FAN_ROWS} + k; return texelFetch(uFanTex, ivec2(i % ${TEX_W}, i / ${TEX_W}), 0); }
vec4 paintWeights(int fan, vec3 P, vec4 ids, out vec3 sEdge, out vec4 soft) {
  vec3 s = vPc0.xyz;
  vec4 r1 = fanRow(fan, 1);
  sEdge = s;
  soft = vec4(1.0, 0.0, 0.0, 0.0);
  if (s.x >= r1.x + uFine && s.y >= r1.y + uFine && s.z >= r1.z + uFine) return soft;
  vec4 r2 = fanRow(fan, 2), r3 = fanRow(fan, 3), r4 = fanRow(fan, 4);
  float fine = clamp((tFbm(normalize(P) * uFineFreq, 3) - 0.5) * 3.2, -1.0, 1.0) * uFine; // (on the unit sphere: paint.ts paintDelta reads the same)
  // (Not along a river (r2.yzw): its border is the river's course, riverCurve.ts.)
  s += r3.xyz * fine * vec3(ids.x < ids.y ? 1.0 : -1.0, ids.x < ids.z ? 1.0 : -1.0, ids.x < ids.w ? 1.0 : -1.0) * (1.0 - step(0.001, r2.yzw));
  // (Nor along a river between the neighbours, r4.w: 1 on A|B, 2 on B|C.)
  float uL = (vPc0.w + r3.w * fine * (ids.z < ids.y ? 1.0 : -1.0) * (1.0 - step(0.5, mod(r4.w, 2.0)))) / r1.w;
  float uR = (vPc1.x + r4.x * fine * (ids.z < ids.w ? 1.0 : -1.0) * (1.0 - step(1.5, r4.w))) / r2.x;
  sEdge = s;
  vec3 c = smoothstep(-1.0, 1.0, -s / r1.xyz);
  vec4 w = vec4(
    (1.0 - c.x) * (1.0 - c.y) * (1.0 - c.z),
    c.x * smoothstep(-1.0, 1.0, -uL),
    c.y * smoothstep(-1.0, 1.0, uL) * smoothstep(-1.0, 1.0, uR),
    c.z * smoothstep(-1.0, 1.0, -uR));
  float total = w.x + w.y + w.z + w.w;
  if (total < 1e-9) return vec4(1.0, 0.0, 0.0, 0.0);
  w /= total;
  soft = w;
  // Sharpen unlike looks against each other (sharpen() in paint.ts).
  vec4 m = fanRow(fan, 5); // t|A, t|B, t|C, A|B; r4.yz = B|C, A|C
  vec4 S = vec4(
    dot(w, vec4(1.0, m.x, m.y, m.z)),
    dot(w, vec4(m.x, 1.0, m.w, r4.z)),
    dot(w, vec4(m.y, m.w, 1.0, r4.y)),
    dot(w, vec4(m.z, r4.z, r4.y, 1.0)));
  vec4 S2 = S * S;
  vec4 q = w * S2 * S2 * S; // w · S^(SHARPEN-1), SHARPEN = 6
  return q / dot(q, vec4(1.0));
}

`;

// Ground materials (groundTextures.ts): textures planar-projected along the
// dominant axis of the ground's direction (blending across the cube's
// seams), so they wrap the sphere at one scale everywhere. Each biome shows
// its one main cover material; neighbouring biomes blend at their borders.
// gN collects the materials' normals (object space, tangent part) for
// normal_fragment_maps.
// How strongly the ground's materials stand in relief under the sun, and how much of a coarser grain they
// carry besides (the same textures read FAR_GRAIN_SCALE times their size; 0: none): chosen by eye.
export const GROUND_TUNE = { relief: { value: 1.8 }, far: { value: 1 } };
const FAR_GRAIN_SCALE = 6;
// A mine's spoil: its rock read again at this scale (a fifth: five times as large), this strongly in brightness and in relief.
const SPOIL_FAR_SCALE = '0.2', SPOIL_FAR = '1.1', SPOIL_FAR_RELIEF = '1.6';
const GROUND_GLSL = /* glsl */ `
vec3 gN;
float gGrow; // how much of the ground here is a growing cover (groundColor)
float gRain = 0.0; // how much of the plains' dry ground is under grass here, in its season (seasons.ts), and that grass's colour
vec3 gRainColor = vec3(0.0);
vec3 gPlains; float gPlainsShare; // the plains' ground alone (its dry ground and its grass), as laid into groundColor's colour, and its share
vec3 gQ, gBw;
vec3 gQx, gQy; // gQ's change to the next pixel right and up (worked out once, outside every branch)
float gTpp; // ground texels per pixel at the usual scale
// Projected along the surface's own normal (not straight down), so steep
// faces aren't smeared.
void gSetup(vec3 P, vec3 Nrm) {
  gQ = P * uGroundScale; gQx = tPx * uGroundScale; gQy = tPy * uGroundScale;
  vec3 a = abs(normalize(Nrm));
  gBw = pow(a, vec3(10.0));
  gBw /= gBw.x + gBw.y + gBw.z;
  gTpp = tLod * uGroundScale * ${GROUND_TEX}.0;
}
// (k: the texture's scale, 1 = the usual third of a tile.) From afar, where
// the mipmaps have blurred a texture to its average (some dozens of texels
// to a pixel), it isn't read at all: the average is known (brightness 1,
// flat).
vec4 gSample(float layer, out vec3 n, float k) {
  n = vec3(0.0);
  float coarse = smoothstep(12.0, 32.0, gTpp * k);
  if (coarse > 0.999) return vec4(0.5);
  vec4 s = vec4(0.0);
  float tw = 0.0;
  vec3 q = gQ * k;
  if (gBw.x > 0.02) { vec4 t = textureGrad(uGround, vec3(q.yz, layer), gQx.yz * k, gQy.yz * k); s += gBw.x * t; n += gBw.x * vec3(0.0, t.b - 0.5, t.a - 0.5); tw += gBw.x; }
  if (gBw.y > 0.02) { vec4 t = textureGrad(uGround, vec3(q.zx, layer), gQx.zx * k, gQy.zx * k); s += gBw.y * t; n += gBw.y * vec3(t.a - 0.5, 0.0, t.b - 0.5); tw += gBw.y; }
  if (gBw.z > 0.02) { vec4 t = textureGrad(uGround, vec3(q.xy, layer), gQx.xy * k, gQy.xy * k); s += gBw.z * t; n += gBw.z * vec3(t.b - 0.5, t.a - 0.5, 0.0); tw += gBw.z; }
  n *= (1.0 - coarse) / tw;
  return mix(s / tw, vec4(0.5), coarse);
}
// A material's color: its base times the texture's brightness, lighter bits
// a little warmer.
vec3 gTone(vec3 base, float lum) { float L = 2.0 * lum; return max(base * L + (L - 1.0) * vec3(0.035, 0.025, -0.03), 0.0); }
// Graded as northern land is seen: muted, toward olive and ochre.
vec3 gGrade(vec3 c) { float l = dot(c, vec3(0.3, 0.55, 0.15)); return mix(vec3(l), c, 0.62) * vec3(1.06, 1.0, 0.82); }
// How crisp the edges between materials are: crisp up close, blended from
// afar (where crisp edges would only shimmer).
float gNear() { return 1.0 - smoothstep(0.035, 0.09, tLod / (0.16 * uR0)); }
// One material's share of the ground (k: its share of 1; none read under a fiftieth): its colour laid into col, its
// relief into gN. (A function called once a material, not a loop over arrays of them: on some GPUs a loop that
// indexes arrays by its counter costs far more than what it holds.)
void gLayer(float k, float layer, vec3 base, bool snow, inout vec3 col) {
  if (k < 0.02) return;
  vec3 n;
  vec4 t = gSample(layer, n, 1.0);
  // (The same texture read ${FAR_GRAIN_SCALE} times larger, over the fine one, at every distance: from afar,
  // where the fine one has blurred away, the ground keeps a grain; up close that grain stays where it was,
  // the fine one within it. gSample drops it in its turn, far enough off.)
  if (uFarGrain > 0.01) {
    vec3 n2;
    vec4 t2 = gSample(layer, n2, 1.0 / ${FAR_GRAIN_SCALE}.0);
    t.r += uFarGrain * (t2.r - 0.5);
    n += uFarGrain * n2;
  }
  vec3 tone = gTone(base, t.r);
  // (Snow stays white.)
  col += k * (snow ? tone : gGrade(tone));
  gN += k * n;
}
vec3 groundColor(vec3 c, vec3 soilC, vec4 s0, vec4 s1, vec4 s2, vec3 P) {
  // s0 = (soil.rgb, grass), s1 = (dry, soil, sand, litter), s2 = (moss, snow, -, -)
  gN = vec3(0.0);
  // One material per biome; where tiles of different biomes meet, their
  // materials fade into each other. No patches.
  // (Each tile sends only its main material, as a share of 1, so the
  // shares here are the tiles' soft weights: a fade across borders.)
  float total = max(s1.y + s1.z + s1.x + s0.w + s2.x + s1.w + s2.y, 1e-4);
  vec3 col = vec3(0.0);
  // (Only the layers that weigh are read: one, away from borders.)
  gLayer(s1.y / total, ${GROUND_LAYER.soil}.0, soilC, false, col);
  gLayer(s1.z / total, ${GROUND_LAYER.sand}.0, mix(c, vec3(0.84, 0.75, 0.56), 0.6), false, col);
  vec3 beforePlains = col;
  gLayer(s1.x * (1.0 - gRain) / total, ${GROUND_LAYER.dry}.0, mix(c, vec3(0.6, 0.55, 0.4), 0.25), false, col);
  gLayer(s1.x * gRain / total, ${GROUND_LAYER.grass}.0, gRainColor, false, col);
  gPlains = col - beforePlains; gPlainsShare = s1.x / total;
  gLayer(s0.w / total, ${GROUND_LAYER.grass}.0, c, false, col);
  gLayer(s2.x / total, ${GROUND_LAYER.moss}.0, mix(c, vec3(0.33, 0.42, 0.2), 0.45) * 0.9, false, col);
  gLayer(s1.w / total, ${GROUND_LAYER.litter}.0, mix(mix(soilC * 0.8, vec3(0.36, 0.29, 0.18), 0.5), c, 0.15), false, col);
  gLayer(s2.y / total, ${GROUND_LAYER.snow}.0, vec3(0.92, 0.94, 0.96), true, col);
  // A little unevenness over its growing covers (grass, dry grass, moss,
  // litter): a shade lighter here, darker there, slowly, and a fine grain
  // up close. No patches: the land keeps its own colour.
  float growing = clamp((s1.x + s0.w + s2.x + s1.w) / total, 0.0, 1.0);
  gGrow = growing;
  if (growing > 0.01) {
    float lie = 0.55 * tFbm(P / (1.9 * uR0) + 3.3, 2) + 0.45 * tFbm(P / (0.42 * uR0) + 8.1, 2);
    float grain = (tFbm(P / (0.06 * uR0) + 1.7, 2) - 0.5) * tFade(1.0 / (0.06 * uR0));
    col *= 1.0 + growing * (0.28 * (lie - 0.5) + 0.14 * grain);
    gPlains *= 1.0 + growing * (0.28 * (lie - 0.5) + 0.14 * grain);
  }
  return col;
}
`;

// What the nearness of water does to the ground's growing covers (colour factors: far from any water, at its edge).
export const WATER_PULL = { dry: [1.1, 1.04, 0.9], lush: [0.74, 0.9, 0.74] };

// City ground: urban ground with winding streets, and the rural
// improvements painted over the biome (field patchworks, spoil, cut stone,
// clearings, paddies). Masks come from the soft painting weights plus noise,
// so their edges are organic like the painting's, never hexes.
const CITY_GLSL = /* glsl */ `
float cHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// Rectangular plots in a local tangent frame (size in tile radii); plots of a
// region share one of three orientations. Returns the plot's hash; f is the
// position inside the plot (0..1) and edge the distance to its border (tile radii).
float cPlots(vec3 P, vec2 size, float salt, out vec2 f, out float edge) {
  // Plane coordinates from the two world axes most across the surface here.
  vec3 an = abs(P);
  vec2 uv = (an.y > an.x && an.y > an.z ? P.xz : an.x > an.z ? P.yz : P.xy) / uR0;
  float region = floor(tNoise(P / (2.5 * uR0) + salt) * 3.0);
  float a = 0.35 + region * 0.95;
  uv = mat2(cos(a), -sin(a), sin(a), cos(a)) * uv;
  vec2 c = uv / size;
  // Rows are staggered, and some plots are split into strips, so the plots
  // never line up into a grid.
  c.x += cHash(vec2(floor(c.y), salt + 3.0)) * 3.0;
  vec2 id = floor(c);
  f = c - id;
  vec2 sz = size;
  float h0 = cHash(id + region * 37.0 + salt);
  if (h0 > 0.55) {
    float k = h0 > 0.82 ? 3.0 : 2.0;
    id = id * 4.0 + vec2(floor(f.x * k), 0.0);
    f.x = fract(f.x * k);
    sz.x /= k;
  }
  vec2 e = min(f, 1.0 - f) * sz;
  edge = min(e.x, e.y);
  return cHash(id + region * 37.0 + salt + 0.5);
}
`;

// A pillaged rural tile (burnt fields until repaired).
export const BURNT_CODE = 7;
export const IMPROVEMENT_CODE = { none: 0, farm: 1, mine: 2, camp: 3, quarry: 4, wetland: 5, boats: 6, pasture: 8, plantation: 9, well: 10 } as const satisfies Record<ImprovementKey | 'none', number>;
// A farm's crops by climate (the plots' palette, CROP_GLSL).
export const CROP_CODE = { temperate: 0, steppe: 1, mediterranean: 2, savanna: 3, tropical: 4, oasis: 5, cold: 6, paddy: 7, peat: 8, wheat: 9, maize: 10, pasture: 11, plantation: 12 } as const satisfies Record<CropRegion, number>;
// The crops' cell in the tile table holds the region and the farm's stage (STAGE_STEP apart).
export const STAGE_STEP = 16;
// (In the shader's linear space, as THREE.Color holds them.)
const hexVec = (h: number) => {
  const c = new THREE.Color(h), l = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  const f = (x: number) => (l + (x - l) * CROP_SATURATION).toFixed(3);
  return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`;
};
// The plots (rural/plots.ts) and their colours.
const CROP_GLSL = /* glsl */ `
const vec3 CROPS[${Object.keys(CROP_CODE).length * 5}] = vec3[](${(Object.keys(CROP_CODE) as CropRegion[]).sort((a, b) => CROP_CODE[a] - CROP_CODE[b]).flatMap((k) => CROP_PALETTE[k].map(hexVec)).join(', ')});
${PLOTS_GLSL}
${WEAR_GLSL}
${CROP_INDEX_GLSL}
vec3 cropColor(int region, float h, int stage) { return CROPS[region * 5 + cropIndex(h, stage)]; }
`;

export interface TerrainMaterial {
  material: THREE.MeshStandardMaterial;
  holed: THREE.MeshStandardMaterial; // the same, cut by the holes (TerrainHole): for the chunks round them
  setTime(seconds: number): void;
  setGrid(on: boolean): void; // the hex grid lines (fog of war shows them regardless)
  setView(mode: number): void; // views: 0 normal, 1 height map, 2 water (ground grayed), 3 the painting's tiles, 4 the strategic view
}

export interface PaintUniforms {
  year: { value: number }; // the land's year (seasons.ts landPhase)
  tileTex: THREE.DataTexture;
  fanTex: THREE.DataTexture;
  r0: number;       // tile inner radius (radians)
  fine: number;     // fine wiggle amplitude (radians)
  fineFreq: number; // fine wiggle frequency (noise cells per radian)
}

// A float RGBA texture TEX_W wide holding `texels` texels, read with texelFetch.
export function makeTable(texels: number): THREE.DataTexture {
  const h = Math.max(1, Math.ceil(texels / TEX_W));
  const tex = new THREE.DataTexture(new Float32Array(TEX_W * h * 4), TEX_W, h, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Tiling value noise: random values on a 64³ lattice, interpolated by the GPU.
let noiseTex: THREE.Data3DTexture | null = null;
export function noiseTexture(): THREE.Data3DTexture {
  noiseTex ??= makeNoiseTexture();
  return noiseTex;
}
function makeNoiseTexture(): THREE.Data3DTexture {
  const tex = new THREE.Data3DTexture(noiseData(), NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  tex.format = THREE.RedFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

// Fog of war: ground no one has explored lies flat at sea level, so no
// mountain, valley or coast shows through it (nor casts a shadow out of it:
// makeTerrainDepthMaterial). `unexplored` is a smooth field (render.ts
// updateFog): 0 on every explored tile, edges included, rising to 1 a
// little way into the unexplored tiles beside them, so the known land
// keeps its shape and the unknown slopes away from it with no cliff.
export const FOG_FLATTEN = /* glsl */ `
  transformed = normalize(transformed) * mix(length(transformed), 1.0, unexplored);`;

// The unknown: an old map's vellum, mottled, its hexes inked faintly (needs
// gridLine); where it meets the known land its edge is scorched dark.
// Unlit: the same at any hour, from any side. It veils the ground wholly
// from FOG_VEILED of `unexplored` up.
export const FOG_VEILED = '0.55';
// The water's depth from which its bed is hidden (see the shader).
const BED_HIDDEN = '0.006';
// A fragment that ends early, its colour (outgoingLight) known without
// light: the rest of three's own ending, as after its lighting. (Its first
// chunk under another name until the lit ending's own is rewritten.)
export const UNLIT_END = /* glsl */ `
          #include <opaque_fragment_unlit>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
          #include <premultiplied_alpha_fragment>
          #include <dithering_fragment>
          return;`;
export const FOG_GLSL = /* glsl */ `
vec3 fogVellum() {
  vec3 Q = normalize(vObjPos);
  float blot = tFbm(Q * 9.0, 3), grainF = tFbm(Q * 70.0, 2);
  vec3 fogCol = mix(vec3(0.30, 0.235, 0.15), vec3(0.47, 0.385, 0.255), blot) * (0.9 + 0.2 * grainF);
  fogCol *= 1.0 - 0.3 * gridLine;
  float scorch = smoothstep(0.0, ${FOG_VEILED}, vFog) * (1.0 - smoothstep(0.5, 1.0, vFog));
  return mix(fogCol, vec3(0.07, 0.05, 0.035), 0.75 * scorch);
}
`;

// The ground as drawn into the sun's shadow map: flattened under fog of war
// like the ground itself (`holed`: and cut where wonders dig: TerrainHoles).
export function makeTerrainDepthMaterial(holed = false): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float unexplored;
        varying vec3 vHolePos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHolePos = position;
        ${FOG_FLATTEN}`);
    if (holed) holeFragment(shader, 'vHolePos');
  };
  mat.customProgramCacheKey = () => `terrain-depth-${holed}`;
  return mat;
}

// Holes in the ground: where a wonder digs down (a pit, a basin: render.ts
// sinks), the ground's surface is not drawn (nor casts a shadow), and the
// sink drawn below shows. Each a rectangle or ellipse on the tangent plane
// at its middle c (axes u, v; half sizes hu, hv), at most MAX_HOLES in the
// world. Only the ground's chunks round them take the holed material (the
// rest keep a shader without discard: the GPU's early depth test and, on
// tile-based GPUs, hidden surface removal stay whole); the roads' and
// squares' material (which discards anyway, at its ragged edges) always
// tests them.
export interface TerrainHole { c: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; hu: number; hv: number; round: boolean }
export const MAX_HOLES = 16;
const HOLES = { uHole: { value: Array.from({ length: MAX_HOLES * 3 }, () => new THREE.Vector4()) }, uHoles: { value: 0 } };
export function setTerrainHoles(holes: readonly TerrainHole[]): void {
  const n = Math.min(MAX_HOLES, holes.length), v = HOLES.uHole.value;
  for (let i = 0; i < n; i++) {
    const h = holes[i]!, reach = Math.hypot(h.hu, h.hv) * 1.01;
    v[3 * i]!.set(h.c.x, h.c.y, h.c.z, reach * reach);
    v[3 * i + 1]!.set(h.u.x, h.u.y, h.u.z, h.hu);
    v[3 * i + 2]!.set(h.v.x, h.v.y, h.v.z, h.round ? -h.hv : h.hv);
  }
  HOLES.uHoles.value = n;
}
// (A shader's fragments at `pos`, the object's position (the globe's object
// space is world space), discarded in a hole.)
const HOLE_GLSL = /* glsl */ `
  uniform vec4 uHole[${MAX_HOLES * 3}];
  uniform int uHoles;
  bool inHole(vec3 P) {
    vec3 p = normalize(P);
    for (int i = 0; i < ${MAX_HOLES}; i++) {
      if (i >= uHoles) break;
      vec4 a = uHole[3 * i];
      vec3 d = p - a.xyz;
      if (dot(d, d) > a.w) continue;
      vec4 b = uHole[3 * i + 1], c = uHole[3 * i + 2];
      float x = dot(d, b.xyz) / b.w, y = dot(d, c.xyz) / abs(c.w);
      if (c.w < 0.0 ? x * x + y * y < 1.0 : max(abs(x), abs(y)) < 1.0) return true;
    }
    return false;
  }`;
export function holeFragment(shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }, pos: string, declare = true): void {
  shader.uniforms['uHole'] = HOLES.uHole;
  shader.uniforms['uHoles'] = HOLES.uHoles;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      ${declare ? `varying vec3 ${pos};` : ''}
      ${HOLE_GLSL}`)
    .replace('#include <clipping_planes_fragment>', `if (uHoles > 0 && inHole(${pos})) discard;
      #include <clipping_planes_fragment>`);
}

export function makeTerrainMaterial(paint: PaintUniforms): TerrainMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const uTime = { value: 0 };
  const uGrid = { value: 0 };
  const uView = { value: 0 };
  const noise = noiseTexture();
  const compile = (shader: THREE.WebGLProgramParametersWithUniforms, holed: boolean) => {
    shader.uniforms['uTime'] = uTime;
    shader.uniforms['uYear'] = paint.year;
    shader.uniforms['uPatch'] = { value: 1 / paint.r0 };
    shader.uniforms['uTileTex'] = { value: paint.tileTex };
    shader.uniforms['uFanTex'] = { value: paint.fanTex };
    shader.uniforms['uNoise'] = { value: noise };
    shader.uniforms['uR0'] = { value: paint.r0 };
    shader.uniforms['uFine'] = { value: paint.fine };
    shader.uniforms['uFineFreq'] = { value: paint.fineFreq };
    shader.uniforms['uGrid'] = uGrid;
    shader.uniforms['uView'] = uView;
    shader.uniforms['uGround'] = groundUniform();
    // (One repeat of a ground texture: a third of a tile across.)
    shader.uniforms['uGroundScale'] = { value: 1 / (0.3 * paint.r0) };
    shader.uniforms['uRelief'] = GROUND_TUNE.relief;
    shader.uniforms['uFarGrain'] = GROUND_TUNE.far;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float ring;
        attribute float unexplored;
        attribute float dim;
        attribute float shade;
        attribute float snow;
        attribute float depth;
        attribute float bank;
        attribute float shore;
        attribute vec4 pc0;
        attribute vec2 pc1;
        varying vec4 vPc0;
        varying vec2 vPc1;
        varying vec3 vObjNormal;
        varying float vRing;
        varying float vFog;
        varying float vDim;
        varying float vShade;
        varying float vSnow;
        centroid varying float vDepth; // (read inside its triangle: see terrainMesh.ts DRY)
        varying float vBank;
        varying float vShore;
        attribute float moist;
        varying float vMoist;
        varying vec3 vObjPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${FOG_FLATTEN}
        vRing = ring; vFog = unexplored; vDim = dim; vShade = shade; vSnow = snow; vDepth = depth; vBank = bank; vShore = shore; vMoist = moist;
        vPc0 = pc0; vPc1 = pc1;
        vObjPos = position; vObjNormal = normal;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;
        ${SEASON_GLSL}
        uniform highp sampler2D uTileTex;
        uniform highp sampler2D uFanTex;
        uniform highp sampler3D uNoise;
        uniform float uR0;
        uniform float uFine;
        uniform float uFineFreq;
        uniform float uGrid;
        uniform float uView;
        uniform highp sampler2DArray uGround;
        uniform float uGroundScale;
        uniform float uRelief, uFarGrain;
        varying vec4 vPc0;
        varying vec2 vPc1;
        varying float vRing;
        varying float vFog;
        varying float vDim;
        varying float vShade;
        varying float vSnow;
        centroid varying float vDepth; // (read inside its triangle: see terrainMesh.ts DRY)
        varying float vShore;
        varying float vBank;
        varying float vMoist;
        varying vec3 vObjPos;
        varying vec3 vObjNormal;
        float tLod;
        vec3 tPx, tPy; // the position's change to the next pixel right and up
        float fwRing, fwAlt, fwAbove;
        float gridLine;
        float wetGround;
        float duneWave;
        float vWet;
        float vWaterShare; // how much of the painting here is open water's (its soft weights: the shore at 1/2)
        vec4 vDetail;
        float vBump;
        ${NOISE_GLSL}
        ${GRADE_GLSL}
        ${PAINT_GLSL}
        // One of the (up to four) tiles that reach a pixel, taken into the mix: wk its weight, sk its soft
        // (unsharpened) weight, id its number. (Called once a tile, with the weights by name: a loop over the four
        // that indexes them by its counter costs far more on some GPUs than what it holds.)
        vec4 tP19; float tPw, tPmed, tPrain; // (the plains' tiles' own season rows, their weight, and how much of it answers as scrub: seasons.ts)
        vec4 tM0, tM1, tM2, tM3, tM4, tM19, tG0, tG1, tG2, tC0, tH0, tH1, tH2;
        float tLs, tLandShare, tSoftSum, tSoftWater;
        void tileIn(float wk, float sk, float id) {
          if (wk > 0.001 || sk > 0.001) {
            int tt = int(id);
            vec4 r0 = tileRow(tt, 0), r4 = tileRow(tt, 4), r10 = tileRow(tt, 10), r11 = tileRow(tt, 11), r12 = tileRow(tt, 12);
            if (wk > 0.001) {
              tM0 += wk * r0; tM1 += wk * tileRow(tt, 1); tM2 += wk * tileRow(tt, 2);
              tM3 += wk * tileRow(tt, 3); tM4 += wk * r4;
              vec4 r19 = tileRow(tt, 19);
              tM19 += wk * r19;
              if (r11.x > 0.5) { tPw += wk; tP19 += wk * r19; tPmed += wk * max(-r19.x, 0.0); tPrain += wk * tileRow(tt, 20).x; }
              tG0 += wk * r10; tG1 += wk * r11; tG2 += wk * r12;
            }
            float land = 1.0 - step(0.9, r0.a);
            tLandShare += wk * land;
            float sl = sk * land;
            if (sl > 0.001) { tC0 += sl * r0; tH0 += sl * r10; tH1 += sl * r11; tH2 += sl * r12; tLs += sl; }
            if (sk > 0.001) { vWet += sk * r0.a; tSoftSum += sk; tSoftWater += sk * step(0.9, r0.a); }
          }
        }
        ${GROUND_GLSL}
        ${CITY_GLSL}
        ${CROP_GLSL}
        ${FOG_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Wholly under fog of war (most of the screen in a game's first
        // turns): the vellum alone, unlit, and nothing of the ground under
        // it is worked out: no painting, no textures, no light, no shadow.
        // (Every screen derivative the ground needs, before the first branch.)
        tPx = dFdx(vObjPos); tPy = dFdy(vObjPos);
        tLod = length(abs(tPx) + abs(tPy)); // world units per pixel
        fwRing = fwidth(vRing); fwAlt = fwidth(length(vObjPos)); fwAbove = fwidth(vDepth);
        if (vFog >= ${FOG_VEILED}) {
          gridLine = (1.0 - smoothstep(0.0, fwRing * 1.5, 1.0 - vRing)) * (1.0 - smoothstep(0.05, 0.16, fwRing));
          vec3 outgoingLight = fogVellum();
          ${UNLIT_END}
        }
        // The bed of the deep, under water that lets nothing through
        // (water.ts: its alpha is 1 - 0.6 exp(-depth murk / 0.0009), murk 1
        // or more, so past BED_HIDDEN less than a thousandth of the bed
        // shows): dark, and no more worked out than the unknown. (In the
        // normal view only: the others show the bed, or no water. By the
        // unknown's edge the water turns to its vellum, water.ts: as opaque.)
        if (vDepth > ${BED_HIDDEN} && vFog <= 0.0 && uView < 0.5) {
          vec3 outgoingLight = vec3(0.02, 0.03, 0.05);
          ${UNLIT_END}
        }
        {
          vec3 P = vObjPos;

          // The painting: mix the materials of the tiles that reach this pixel.
          int fan = int(round(vPc1.y));
          vec4 ids = fanRow(fan, 0);
          vec3 sEdge;
          vec4 soft;
          vec4 w = paintWeights(fan, P, ids, sEdge, soft);
          // Land blends softly into land: its color and ground material take
          // the unsharpened weights, so biomes fade into each other over
          // about a tile radius. (Water tiles are left out, so the seabed
          // doesn't bleed ashore; the sharpened mix stays where water is.)
          // Wetness and coast data come from the soft (unsharpened) weights
          // too, so shores keep a gradient. (Each tile's rows read once, for all three: tileIn.)
          tM0 = vec4(0.0); tM1 = vec4(0.0); tM2 = vec4(0.0); tM3 = vec4(0.0); tM4 = vec4(0.0); tM19 = vec4(0.0); tP19 = vec4(0.0); tPw = 0.0; tPmed = 0.0; tPrain = 0.0;
          tG0 = vec4(0.0); tG1 = vec4(0.0); tG2 = vec4(0.0); tC0 = vec4(0.0); tH0 = vec4(0.0); tH1 = vec4(0.0); tH2 = vec4(0.0);
          tLs = 0.0; tLandShare = 0.0; tSoftSum = 0.0; tSoftWater = 0.0;
          vWet = 0.0;
          tileIn(w.x, soft.x, ids.x); tileIn(w.y, soft.y, ids.y); tileIn(w.z, soft.z, ids.z); tileIn(w.w, soft.w, ids.w);
          vec4 m0 = tM0, m1 = tM1, m2 = tM2, m3 = tM3, m4 = tM4, m19 = tM19;
          vec4 g0 = tG0, g1 = tG1, g2 = tG2, c0 = tC0, h0 = tH0, h1 = tH1, h2 = tH2;
          float ls = tLs, landShare = tLandShare, softSum = tSoftSum, softWater = tSoftWater;
          vWaterShare = softWater / max(softSum, 0.0001);
          float wsum = w.x * step(0.001, w.x) + w.y * step(0.001, w.y) + w.z * step(0.001, w.z) + w.w * step(0.001, w.w);
          m0 /= wsum; m1 /= wsum; m2 /= wsum; m3 /= wsum; m4 /= wsum; m19 /= wsum;
          // (The seasons of the plains' tiles here and of the others, each its own: a border between two lands whose
          // seasons differ shows each side's ground in its own season, not a strip in neither.)
          float plainsMed = tPmed / max(tPw, 0.0001);
          vec4 plainsRow = tP19 / max(tPw, 0.0001), otherRow = (tM19 - tP19) / max(wsum - tPw, 0.0001);
          plainsRow.x += plainsMed;
          otherRow.x = max(otherRow.x, 0.0);
          g0 /= wsum; g1 /= wsum; g2 /= wsum;
          if (ls > 0.001) {
            float k = landShare / wsum;
            m0.rgb = mix(m0.rgb, c0.rgb / ls, k);
            g0 = mix(g0, h0 / ls, k); g1 = mix(g1, h1 / ls, k); g2 = mix(g2, h2 / ls, k);
          }
          gSetup(P, vObjNormal);
          vDetail = m1; vBump = m2.a;
          vec4 vRock = m3;
          // Snow: a crisp, ragged edge where the interpolated cover crosses one
          // half; it slides off steep faces (bare rock shows there).
          float steepness = 1.0 - dot(normalize(vObjNormal), normalize(P));
          float snowCover = 0.0, snowEdge = -1.0;
          // The season here (seasons.ts): a peak's snowline comes down in its winter and climbs in its
          // summer; where the winter is cold enough snow lies on the land itself, from the heights down.
          Season season = seasonAt(P);
          bool snowy = m19.w > 0.01 && season.warmth < 0.3;
          float snowNoise = vSnow < 0.5 || snowy ? tFbm(P * 260.0 + 5.3, 3) : 0.5;
          if (vSnow < 0.5) {
            float edge = length(P) - 1.0 - vSnow - ${SNOWLINE_SWING} * season.cold * season.summer + 0.0016 * (snowNoise - 0.5);
            snowEdge = edge;
            snowCover = smoothstep(-0.00015, 0.00015, edge) * (1.0 - smoothstep(0.16, 0.3, steepness));
          }
          if (snowy) snowCover = max(snowCover, seasonSnow(season, snowNoise, m19.w) * (1.0 - smoothstep(0.16, 0.3, steepness)));
          // The plains' grass (seasons.ts): in its season their dry ground goes under grass, from the plains' rainier side to
          // their drier (and near water above all), all of it at the season's height; it yellows as it ends.
          gRain = 0.0;
          float plainsW = plainsRow.y + plainsRow.x + plainsMed;
          if (g1.x > 0.02 && plainsW > 0.02) {
            vec2 grassy = seasonPlains(season, plainsRow.x, plainsMed, plainsRow.y);
            if (grassy.x > 0.001) {
              float wet = clamp(seasonWet(tPrain / max(tPw, 0.0001), P) + 0.3 * vMoist + 0.1 * (tFbm(P / (0.07 * uR0) + 4.4, 2) - 0.5) * tFade(1.0 / (0.07 * uR0)), 0.1, 0.9);
              gRain = seasonGrass(wet, grassy.x) * min(1.0, 2.0 * plainsW);
              if (gRain > 0.001) gRainColor = mix(mix(${SEASON_COLORS.rainGrass}, ${SEASON_COLORS.rainGrassPale}, tNoise(P / (0.9 * uR0) + 5.1)), ${SEASON_COLORS.yellowed}, 0.5 * grassy.y * (1.0 - 0.6 * vMoist));
            }
          }
          vec3 ground = groundColor(m0.rgb, g0.rgb, g0, g1, g2, P);
          // The pull of water (surface.ts moist): its growing covers lusher near any water, drier far from it. A slow shift of its own colour, no other material.
          ground *= mix(vec3(1.0), mix(vec3(${WATER_PULL.dry.join(', ')}), vec3(${WATER_PULL.lush.join(', ')}), vMoist), gGrow);
          // (Its ground through the year: seasons.ts.)
          {
            vec3 plainsC = gPlains * mix(vec3(1.0), mix(vec3(${WATER_PULL.dry.join(', ')}), vec3(${WATER_PULL.lush.join(', ')}), vMoist), gGrow), otherC = ground - plainsC;
            float ps = clamp(gPlainsShare, 0.0, 1.0);
            ground = vec3(0.0);
            if (ps > 0.01) ground += ps * seasonGround(plainsC / ps, plainsRow, season, plainsMed, 1.0);
            if (ps < 0.99) ground += (1.0 - ps) * seasonGround(otherC / (1.0 - ps), otherRow, season, 0.0, 0.0);
          }
          vec3 snowN = vec3(0.0);
          vec4 snowT = vec4(0.5);
          if (snowCover > 0.001) snowT = gSample(${GROUND_LAYER.snow}.0, snowN, 0.5);
          diffuseColor.rgb = mix(ground, gTone(m4.rgb, snowT.r), snowCover) * vShade;
          gN = mix(gN, snowN, snowCover);
          // The owner's color, faintly, and only from afar: territory reads
          // at strategic zoom, the land keeps its own colors up close.
          {
            vec4 m6 = vec4(0.0);
            if (w.x > 0.001) m6 += w.x * tileRow(int(ids.x), 6);
            if (w.y > 0.001) m6 += w.y * tileRow(int(ids.y), 6);
            if (w.z > 0.001) m6 += w.z * tileRow(int(ids.z), 6);
            if (w.w > 0.001) m6 += w.w * tileRow(int(ids.w), 6);
            m6 /= wsum;
            float far = smoothstep(0.3, 0.9, distance(cameraPosition, P));
            if (m6.a > 0.001) diffuseColor.rgb = mix(diffuseColor.rgb, m6.rgb / max(m6.a, 1e-3) * vShade, 0.12 * m6.a * far);
          }
          // Water is geometry: vDepth > 0 under the water surface (water.ts
          // draws the surface), < 0 above it.
          float under = smoothstep(0.0, 0.00015, vDepth);
          float dry = 1.0 - under;
          float above = -vDepth;

          // River banks: greener, damper ground beside the water.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.2, 0.035) * vShade, vBank * 0.55 * dry * (1.0 - snowCover));

          // Dunes and sand ripples: warped ripples.
          duneWave = 0.0;
          if (vDetail.w > 0.01) {
            duneWave = sin(dot(P, vec3(0.31, 0.88, 0.36)) * 900.0 + tNoise(P * 40.0) * 10.0) * tFade(900.0);
            diffuseColor.rgb *= 1.0 + vDetail.w * 0.1 * duneWave;
          }

          // Strata: bands by altitude plus contour lines of a noise field.
          if (vDetail.z > 0.01) {
            float strata = sin((length(P) - 1.0) * 2600.0 + tNoise(P * 45.0) * 28.0) * tFade(500.0);
            diffuseColor.rgb *= 1.0 + vDetail.z * 0.16 * strata;
          }

          // Patches on the sea floor: coral, kelp. (Land keeps one color.)
          if (vDetail.y > 0.01) {
            float pm = smoothstep(0.5, 0.58, tFbm(P * 140.0 + 3.1, 2)) * clamp(vDetail.y * 1.4, 0.0, 1.0) * under;
            diffuseColor.rgb = mix(diffuseColor.rgb, m2.rgb, pm);
          }

          // City ground (CITY_GLSL): urban ground and rural patterns. (Only
          // where a town or a worked tile reaches: most of the globe has
          // neither, and skips all of it.)
          float urban = 0.0;
          bool townHere = false;
          for (int k = 0; k < 4; k++) {
            if (w[k] > 0.001 || soft[k] > 0.001) { vec4 r5 = tileRow(int(ids[k]), 5); townHere = townHere || r5.x > 0.5 || r5.z > 0.5 || r5.w > 0.5; }
          }
          if (townHere) {
            float uS = 0.0, cS = 0.0, quarryS = 0.0, burntS = 0.0;
            for (int k = 0; k < 4; k++) {
              if (soft[k] > 0.001) {
                vec4 r5 = tileRow(int(ids[k]), 5);
                uS += soft[k] * r5.x; cS += soft[k] * r5.w;
                int code = int(r5.z + 0.5);
                if (code == 4) quarryS += soft[k];
                else if (code == ${BURNT_CODE}) burntS += soft[k];
              }
            }
            float keep = dry * (1.0 - snowCover);
            // (Their edges' noise, only where a town or a worked tile reaches.)
            float edgeN = max(uS, max(quarryS, burntS)) > 0.02 ? tFbm(P / (0.45 * uR0) + 4.1, 2) - 0.5 : 0.0;
            if (uS > 0.02) {
              urban = smoothstep(0.36, 0.5, uS + 0.5 * edgeN) * keep;
              // No paving: the town keeps its own ground (gardens and yards
              // between the houses), just a little trodden. Streets and
              // squares are drawn over it by render.ts (src/town).
              vec3 trodden = diffuseColor.rgb * vec3(0.97, 0.95, 0.9);
              diffuseColor.rgb = mix(diffuseColor.rgb, trodden, 0.35 * urban);
            }
            float fieldMask = 1.0 - urban;
            // Farms, plantations and wetlands (paddies, peat) fill their
            // tiles as the painting has them, each tile's share of it (w)
            // with its own plots (rural/plots.ts), laid along its hex's sides.
            // (A pasture keeps the land's own grass.)
            // (A farm's straight sides reach over the painting's wiggles: its
            // soft share, not only its painted one.)
            // Which farm paints here, one only: of those whose hexagons
            // (cityProps.ts farmShape) reach it, the one it lies deepest in;
            // their shared sides are one line, so they tile the ground, no
            // gap, no overlap. (Near its water, only where the land is its own.)
            int farmK = -1;
            float deepest = -1e9;
            for (int k = 0; k < 4; k++) {
              if (w[k] < 0.001 && soft[k] < 0.001) continue;
              int me = int(ids[k]), mc = int(tileRow(me, 5).z + 0.5);
              if (mc != 1 && mc != 9) continue;
              vec4 q0 = tileRow(me, 7), q1 = tileRow(me, 8), q2 = tileRow(me, 9);
              vec2 lq = tileStep(normalize(P), q0, q1, q2);
              // (Its change to the next pixels, by hand: no fwidth in a branch.)
              vec2 lqx = tileStep(normalize(P + tPx), q0, q1, q2) - lq, lqy = tileStep(normalize(P + tPy), q0, q1, q2) - lq;
              float dep = 1.0, depW = 0.0, sh = 0.0;
              for (int j = 0; j < 6; j++) {
                vec4 sd = tileRow(me, 13 + j);
                float dd = dot(sd.xy, lq) - sd.z;
                if (sd.w > 0.5) sh = max(sh, 1.0 - smoothstep(0.1, 0.16, dd));
                else if (dd < dep) { dep = dd; depW = abs(dot(sd.xy, lqx)) + abs(dot(sd.xy, lqy)); }
              }
              if (mix(1.0, owned(w, k), sh) < 0.5 || dep < -2.0 * depW) continue;
              if (dep > deepest) { deepest = dep; farmK = k; }
            }
            for (int k = 0; k < 4; k++) {
            if (w[k] < 0.001 && soft[k] < 0.001) continue;
            int me = int(ids[k]), meCode = int(tileRow(me, 5).z + 0.5);
            if ((meCode == 1 || meCode == 9) && k != farmK) continue;
            if (meCode == 1 || meCode == 5 || meCode == 9) {
              vec4 fr0 = tileRow(me, 7), fr1 = tileRow(me, 8), fr2 = tileRow(me, 9);
              int region = int(mod(fr1.w + 0.5, ${STAGE_STEP}.0)), stage = int((fr1.w + 0.5) / ${STAGE_STEP}.0);
              // (The inverse of onTile's projection, exactly.)
              vec2 lp = tileStep(normalize(P), fr0, fr1, fr2);
              vec2 lpx = tileStep(normalize(P + tPx), fr0, fr1, fr2) - lp, lpy = tileStep(normalize(P + tPy), fr0, fr1, fr2) - lp;
              // (Its fields straight between its corners, FARM_BAND in from
              // those sides, over the painting's wiggles; near water the
              // painting decides: cityProps.ts farmShape.)
              // (hexIn: inside its straight sides, its border band along them;
              // straight: in past that band, its fields.)
              float straight = 1.0, hexIn = 1.0, shore = meCode == 5 ? 1.0 : 0.0;
              if (meCode != 5) for (int j = 0; j < 6; j++) {
                vec4 sd = tileRow(me, 13 + j);
                float dd = dot(sd.xy, lp) - sd.z, aa = 1.5 * (abs(dot(sd.xy, lpx)) + abs(dot(sd.xy, lpy)));
                if (sd.w > 0.5) shore = max(shore, 1.0 - smoothstep(0.1, 0.16, dd));
                else { hexIn *= smoothstep(-aa, 0.0, dd); straight *= smoothstep(0.0, aa, dd - ${(1.5 * FARM_LANE).toFixed(4)}); }
              }
              float mine = mix(1.0, owned(w, k), shore);
              float ca = cos(fr2.w), sa = sin(fr2.w);
              vec2 uv = vec2(ca * lp.x + sa * lp.y, -sa * lp.x + ca * lp.y);
              vec2 uvx = vec2(ca * lpx.x + sa * lpx.y, -sa * lpx.x + ca * lpx.y), uvy = vec2(ca * lpy.x + sa * lpy.y, -sa * lpy.x + ca * lpy.y);
              // (A plot's edge runs along u or v: its distance changes by a pixel as the nearer of them does.)
              float fwEdge = max(abs(uvx.x) + abs(uvy.x), abs(uvx.y) + abs(uvy.y));
              // (A paddy's plots are its flooded ground, under its water, the
              // dry ground between left wild.)
              // (Wherever the painting is most its tile's, at full strength: its
              // edge the tiles' border, a river's middle where one runs there.)
              // (A little in from the border: its soft weight at least FIELD_PAD, cityProps.ts.)
              float tile = fr0.w; // world units per tile step
              float band = smoothstep(0.565, 0.595, soft[k]);
              float farm = mine * mix(1.0, band, shore) * straight * (meCode == 5 ? 1.0 - snowCover : keep);
              if (region == ${CROP_CODE.paddy}) farm *= smoothstep(-0.00012, 0.00004, vDepth);
              vec2 f; float edge;
              float h = plotAt(uv, me, stage, f, edge);
              vec3 crop = cropColor(region, h, stage);
              crop *= 0.94 + 0.12 * fract(h * 7.3);
              if (meCode == 9 && stage >= 2) {
                // A plantation: rows of its plants on bare earth, along each plot (a first one's patches unrowed).
                float rows = step(0.45, fract(f.x * PLOT_SIZES[clamp(stage, 0, ${MAX_STAGE})].x / ${PLANT_ROW_W}));
                crop = mix(vec3(0.36, 0.29, 0.2), crop, mix(0.5, rows, tFade(6.0 / (0.08 * tile))));
              } else {
                // Furrows along each plot.
                crop *= 1.0 + 0.05 * sin(f.y * 40.0) * tFade(40.0 / (0.24 * tile));
              }
              // A neglected farm (stage 0): its crops dull, weeds and grass
              // over much of it.
              if (stage == 0) crop = mix(mix(crop, vec3(dot(crop, vec3(0.3, 0.55, 0.15))) * vec3(1.05, 0.95, 0.8), 0.5), diffuseColor.rgb / max(vShade, 0.05), 0.6 * smoothstep(0.35, 0.6, tFbm(P / (0.05 * uR0) + 5.3, 2)));
              // Between the plots: lanes of trodden earth, as its border is
              // (FARM_LANE wide: a first farm's narrower, the machine age's
              // narrower still; a pasture's paddocks keep thin lines).
              float lw = meCode == 5 ? 0.002 : 0.5 * ${FARM_LANE} * (stage <= 1 ? 0.55 : stage == 4 ? 0.375 : 1.0);
              float hedge = (1.0 - smoothstep(lw, lw + 1.5 * fwEdge, edge)) * tFade(1.0 / (0.02 * tile));
              if (meCode == 5) crop = mix(crop, vec3(0.32, 0.4, 0.2), hedge * 0.6);
              // Each plot in its crop's colour on a scan of what it is: a
              // ploughed one furrowed (the scan laid along the farm, its
              // furrows down the plots), grain on dry grass, green crops and
              // fallow on grass, peat on bare soil; the scans' own light and
              // relief (gN) over it.
              int ci = cropIndex(h, stage);
              vec3 tn = vec3(0.0);
              vec4 tex;
              if (ci == 3 && region != ${CROP_CODE.paddy}) {
                // (In the farm's frame: u across the plots, v along them; a
                // repeat FURROW_REPEAT tile steps. Its furrows softened, the
                // soil's clods through them.)
                vec2 q = uv / ${FURROW_REPEAT};
                tex = textureGrad(uGround, vec3(q, ${GROUND_LAYER.furrows}.0), uvx / ${FURROW_REPEAT}, uvy / ${FURROW_REPEAT});
                vec3 tu = normalize(ca * fr1.xyz + sa * fr2.xyz), tv = normalize(-sa * fr1.xyz + ca * fr2.xyz);
                tn = ((tex.b - 0.5) * tu + (tex.a - 0.5) * tv) * 0.6;
                float coarse = smoothstep(12.0, 32.0, tLod / ${FURROW_REPEAT} / tile * ${GROUND_TEX}.0);
                tex = mix(tex, vec4(0.5), coarse); tn *= 1.0 - coarse;
                vec3 sn;
                vec4 st = gSample(${GROUND_LAYER.soil}.0, sn, 1.0);
                tex.r = 0.5 + (tex.r - 0.5) * 0.5 + (st.r - 0.5) * 0.6;
                tn += sn * 0.5;
              } else {
                float layer = region == ${CROP_CODE.peat} ? ${GROUND_LAYER.soil}.0 : crop.g > crop.r * 1.04 || ci == 2 ? ${GROUND_LAYER.grass}.0 : ${GROUND_LAYER.dry}.0;
                tex = gSample(layer, tn, 1.0);
              }
              vec3 land = diffuseColor.rgb / max(vShade, 0.05);
              gN = mix(gN, tn, farm * (1.0 - hedge * 0.5));
              diffuseColor.rgb = mix(diffuseColor.rgb, gTone(crop, tex.r) * vShade, farm * 0.92);
              // Its border (half a lane, its own land outside the fields) and
              // its lanes: worn-out ground, packed dirt, the land's own colour
              // turned well toward a yellow earth (its soil and the roads'
              // dirt: not round a wetland's paddies).
              float pad = mine * hexIn * keep * (meCode == 5 ? 0.0 : max(1.0 - mix(1.0, band, shore) * straight, farm * hedge));
              if (pad > 0.001) {
                vec3 sn;
                vec4 st = gSample(${GROUND_LAYER.soil}.0, sn, 1.0);
                vec3 earth = mix(tileRow(me, 10).rgb, vec3(${ROAD_DIRT.join(', ')}), 0.65);
                vec3 packed = mix(land, earth, 0.68 + 0.15 * (tFbm(P / (0.05 * uR0) + 8.1, 2) - 0.5));
                // (Trodden flat: the soil's grain at half its contrast.)
                diffuseColor.rgb = mix(diffuseColor.rgb, gTone(packed, 0.5 + 0.5 * (st.r - 0.5)) * vShade, pad * 0.95);
                gN = mix(gN, sn * 0.5, pad);
              }
            } else if ((meCode == ${WEAR_CODE.mine} || meCode == ${WEAR_CODE.camp}) && farmK < 0) {
              // Worn ground (rural/wear.ts): patches over its painted land,
              // thicker toward its middle, fading out toward its border;
              // a farm's fields reaching here win.
              vec4 fr0 = tileRow(me, 7), fr1 = tileRow(me, 8), fr2 = tileRow(me, 9);
              vec2 lp = tileStep(normalize(P), fr0, fr1, fr2);
              float at = owned(w, k) * smoothstep(0.5, 0.6, soft[k]) * keep;
              vec2 wr = wearAt(meCode, lp, mod(float(me) * 7.31, 64.0)) * at;
              vec3 land = diffuseColor.rgb / max(vShade, 0.05), soil = tileRow(me, 10).rgb;
              if (meCode == ${WEAR_CODE.camp}) {
                // A camp's: trodden earth, the soil toward the roads' dirt,
                // tufts of grass still breaking through it.
                vec3 sn;
                vec4 st = gSample(${GROUND_LAYER.soil}.0, sn, 1.0);
                float tuft = smoothstep(0.42, 0.62, tFbm(P / (0.018 * uR0) + 2.2, 2));
                float a = wr.x * (1.0 - 0.45 * tuft * tFade(1.0 / (0.018 * uR0)));
                vec3 trodden = mix(land, mix(soil, vec3(${ROAD_DIRT.join(', ')}), 0.55), 0.78);
                diffuseColor.rgb = mix(diffuseColor.rgb, gTone(trodden, 0.5 + 0.6 * (st.r - 0.5)) * vShade, a * 0.92);
                gN = mix(gN, sn * 0.6, a);
              } else {
                // A mine's: grey spoil, rubble and gravel (the rock scan,
                // fine), streaked darker with ore; pale dust round it.
                vec3 rn;
                vec4 rt = gSample(${GROUND_LAYER.rock}.0, rn, 1.6);
                // (And the same rock read far larger, its creases broad enough to be seen from the board: from there the
                // fine one has blurred away, and the spoil was a flat grey blot on the land.)
                vec3 rn2;
                vec4 rt2 = gSample(${GROUND_LAYER.rock}.0, rn2, ${SPOIL_FAR_SCALE});
                rt.r += ${SPOIL_FAR} * (rt2.r - 0.5);
                rn += ${SPOIL_FAR_RELIEF} * rn2;
                float streak = smoothstep(0.55, 0.7, tFbm(P / (0.06 * uR0) + 6.6, 2));
                vec3 spoil = mix(vec3(0.5, 0.48, 0.44), soil, 0.25) * (1.0 - 0.3 * streak);
                vec3 dust = mix(land, vec3(0.6, 0.57, 0.5), 0.6);
                diffuseColor.rgb = mix(diffuseColor.rgb, dust * vShade, wr.y * (1.0 - wr.x) * 0.75);
                diffuseColor.rgb = mix(diffuseColor.rgb, gTone(spoil, 0.5 + 0.8 * (rt.r - 0.5)) * vShade, wr.x * 0.96);
                gN = mix(gN, rn, wr.x);
              }
            }
            }
            if (quarryS > 0.02) {
              // Open pits: a couple of irregular hollows per tile, of bare cut
              // stone: the rock's own scan (its grain and its relief), a
              // little darker toward a pit's middle; a dusty, trodden apron
              // round it. (No lines drawn for its benches: they read as
              // squiggles on the ground.)
              float quarry = smoothstep(0.4, 0.55, quarryS + 0.35 * edgeN) * keep * fieldMask;
              float n = tFbm(P / (0.32 * uR0) + 6.1, 2);
              float pit = smoothstep(0.585, 0.6, n);
              float dust = smoothstep(0.5, 0.585, n) * (1.0 - pit);
              vec3 qn;
              vec4 qt = gSample(${GROUND_LAYER.rock}.0, qn, 0.7);
              vec3 stone = gTone(mix(vec3(0.56, 0.53, 0.47), m3.rgb, 0.25), qt.r) * (1.0 - 0.3 * smoothstep(0.6, 0.85, n));
              vec3 c = mix(diffuseColor.rgb, gTone(vec3(0.6, 0.56, 0.47), 0.5 + 0.6 * (qt.r - 0.5)) * vShade, dust * 0.7);
              c = mix(c, stone * vShade, pit);
              diffuseColor.rgb = mix(diffuseColor.rgb, c, quarry);
              gN = mix(gN, qn, quarry * max(pit, dust * 0.6));
            }
            if (burntS > 0.02) {
              // Pillaged: scorched ground and ash, the plots still showing faintly.
              float burnt = smoothstep(0.35, 0.5, burntS + 0.35 * edgeN) * keep * fieldMask;
              vec2 f; float edge;
              float h = cPlots(P, vec2(0.38, 0.17), 0.0, f, edge);
              vec3 ash = mix(vec3(0.13, 0.12, 0.1), vec3(0.32, 0.29, 0.25), tFbm(P / (0.06 * uR0) + 2.0, 2)) * (0.9 + 0.2 * h);
              diffuseColor.rgb = mix(diffuseColor.rgb, ash * vShade, burnt * 0.9);
            }
          }

          // Rock follows the relief, not the tiles: steep slopes show it where the
          // tile allows (vRock.a), anything high enough shows it on its slopes,
          // and mountain crests are bare whatever their slope.
          float rock = 0.0;
          if (dry > 0.0) {
            float steep = steepness;
            float alt = length(P) - 1.0;
            float allow = max(vRock.a, smoothstep(0.0104, 0.0169, alt));
            float alpine = smoothstep(0.0169, 0.0234, alt);
            rock = max(smoothstep(0.09, 0.15, steep) * allow, alpine) * dry * (1.0 - snowCover) * (1.0 - vBank) * (1.0 - 0.8 * urban);
            // Its texture (the rock scan), at a larger scale than the ground cover.
            vec3 rockN = vec3(0.0);
            vec4 rockT = vec4(0.5);
            if (rock > 0.001) rockT = gSample(${GROUND_LAYER.rock}.0, rockN, 0.3);
            // Up close, rock breaks through the cover along its own crags
            // rather than fading in.
            float crag = rock + 0.45 * (rockT.g - 0.45);
            rock = mix(rock, smoothstep(0.3, 0.5, crag), gNear() * step(0.001, rock));
            // (Its rim darker: the rock stands out of the ground, shading its foot.)
            float rim = mix(1.0, 0.6 + 0.4 * smoothstep(0.35, 0.75, crag), gNear());
            // Up close, a pale cool grey (weathered stone, as in northern crags),
            // keeping a little of the tile's own tint.
            vec3 nearStone = mix(vec3(0.26, 0.27, 0.28), vRock.rgb, 0.3) * rim;
            diffuseColor.rgb = mix(diffuseColor.rgb, gTone(nearStone, rockT.r) * vShade, rock * 0.95);
            gN = mix(gN, rockN, rock);
            // Up close, snow dusts the rock from a little below the snow line
            // up: it lies on the ledges and the faces turned up to the sky,
            // the steep faces stay dark.
            if (snowEdge > -0.005) {
              float up = dot(normalize(vObjNormal + 2.5 * rockN), normalize(P));
              float dust = smoothstep(-0.005, 0.0, snowEdge) * smoothstep(0.82, 0.93, up + 0.25 * (rockT.g - 0.5));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.88, 0.92) * vShade, dust * rock);
            }
          }

          // Shores, at the real waterline: sandy coasts get a beach that runs on
          // under the water; land that dips under the water turns to silt;
          // ground just above the water is darker and glossy (wet).
          wetGround = 0.0;
          float beach = 0.0;
          if (above < 0.0015) {
            // Beaches on sea and lake shores; river banks above the water stay
            // green (faded, so a river mouth has no edge; under water the bed
            // stays sandy).
            // (The strip's inland edge is found pixel by pixel, from the painting's own share of water here, the
            // shore at a half: as round as the shore is. The vertices' strip, vShore, only says where a beach may
            // be at all: followed by itself, its edge ran along the mesh's triangles, in steps.)
            if (vShore > 0.0 || vWaterShare > 0.1) {
              float top = 0.0009 + 0.0005 * tNoise(P * 120.0 + 9.0);
              float noBank = mix(1.0 - smoothstep(0.02, 0.4, vBank), 1.0, under);
              // (Its width varies along the coast; its edge frays a little.)
              float reach = mix(0.30, 0.10, smoothstep(0.3, 0.7, tNoise(P * 14.0 + 4.2))) - 0.06 * (tFbm(P * 160.0 + 2.7, 2) - 0.5);
              float strip = smoothstep(reach - 0.035, reach + 0.035, vWaterShare) * (1.0 - snowCover);
              float sand = (1.0 - smoothstep(top * 0.6, top, above)) * strip * noBank;
              // (The sand itself: the ground's sand material, its grain and its relief, and
              // a slow mottle over it, paler where it lies dry and high.)
              if (sand > 0.001) {
                vec3 sn;
                vec4 st = gSample(${GROUND_LAYER.sand}.0, sn, 1.0);
                float mottle = tFbm(P * 380.0, 2) - 0.5;
                vec3 sandCol = gTone(vec3(0.86, 0.73, 0.45), st.r) * (0.96 + 0.16 * mottle) * mix(0.94, 1.05, smoothstep(0.0, top, above));
                diffuseColor.rgb = mix(diffuseColor.rgb, sandCol * vShade, sand * (1.0 - rock));
                gN = mix(gN, sn, sand * (1.0 - rock));
              }
              beach = sand * (1.0 - rock);
            }
            float landBed = 1.0 - smoothstep(0.3, 0.8, vWet);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55 + vec3(0.05, 0.045, 0.03), under * landBed * 0.75);
            // (No stones along a bank or on a shallow bed: the land's own ground runs to the water and under it.)
            // (The wet dark at the water's edge no narrower than a pixel and as much fainter as it was widened: at
            // its own width from far off or at a low resolution it fell on one pixel and missed the next.)
            float wetTop = max(0.00026, fwAbove * 1.25);
            float byWater = smoothstep(0.35, 0.75, max(vBank, smoothstep(0.0, 1.0, vShore)));
            // The wet strand: dark, where the water has just been.
            // (Along a bank or a shore only: flat land beside a river lies hardly higher than its
            // water as far as the river's level reaches, and was all of it wet and dark, to a straight edge where
            // that reach ends.)
            wetGround = (1.0 - smoothstep(0.00004, wetTop, above)) * (0.00026 / wetTop) * dry * byWater;
            diffuseColor.rgb *= 1.0 - 0.36 * wetGround;
          }
          // Caustics: light focused by the waves, dancing on shallow beds.
          if (vDepth > 0.0 && vDepth < 0.003) {
            vec3 q = P * 520.0;
            float c1 = tNoise(q + vec3(uTime * 0.35, 0.0, uTime * 0.2));
            float c2 = tNoise(q * 1.31 - vec3(0.0, uTime * 0.3, uTime * 0.25));
            float caustic = pow(1.0 - abs(c1 - c2), 10.0);
            diffuseColor.rgb += vec3(0.5, 0.6, 0.55) * caustic * 0.35 * under * (1.0 - smoothstep(0.0006, 0.003, vDepth)) * tFade(520.0);
          }

          // Hex grid: a thin anti-aliased line where ring reaches 1.
          float fw = fwRing;
          gridLine = 1.0 - smoothstep(0.0, fw * 1.5, 1.0 - vRing);
          // (The water surface draws its own; under fog of war, everywhere
          // alike, so the lines never trace an unexplored coast.)
          gridLine *= (1.0 - smoothstep(0.05, 0.16, fw)) * max(dry, step(0.5, vFog));
          diffuseColor.rgb *= 1.0 - 0.18 * gridLine * uGrid;

          // Out of sight (explored, not seen now): everything the ground
          // shows grayed and darkened alike, its textures, banks and farms
          // as much as its color (dim: the share of its tiles out of sight).
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))), 0.6 * vDim) * (1.0 - 0.5 * vDim);

          // Debug views: the ground's height as colors with contour lines
          // (thin every 0.0005, thick every 0.0025), so steps, terraces and
          // trenches show as bunched lines.
          if (uView > 2.5) {
            // The painting's tiles (paint view): each pixel in the color of
            // the tile that owns it (owned(): where props and farms see the
            // tile's land), every tile a little lighter or darker than its
            // neighbours, a dark line where ownership changes hands (between
            // like tiles too) and a faint one where the tile's padded inner
            // land (a farm's fill, soft weight 0.6) begins.
            int best = 0;
            for (int k = 1; k < 4; k++) if (w[k] > w[best]) best = k;
            float second = 0.0;
            for (int k = 0; k < 4; k++) if (k != best) second = max(second, w[k]);
            int bt = int(ids[best]);
            float code = tileRow(bt, 12).z;
            vec3 pc = vec3(floor(code / 65536.0), mod(floor(code / 256.0), 256.0), mod(code, 256.0)) / 255.0;
            pc = pow(pc, vec3(2.2)); // (sRGB to the linear the material works in)
            float jit = fract(sin(float(bt) * 12.9898) * 43758.5453);
            pc *= 0.85 + 0.3 * jit;
            float d = w[best] - second;
            float edge = 1.0 - smoothstep(0.0, max(fwidth(d), 1e-5) * 1.5, d);
            float sf = soft[best] - 0.6;
            float inner = 1.0 - smoothstep(0.0, max(fwidth(sf), 1e-5) * 1.2, abs(sf));
            if (uView > 3.5) {
              // The strategic view: the map's colours alone, calmer, each
              // tile in its owner's where it has one, a soft line between
              // tiles; what is out of sight grayed as ever.
              pc = pow(vec3(floor(code / 65536.0), mod(floor(code / 256.0), 256.0), mod(code, 256.0)) / 255.0, vec3(2.2));
              pc *= 0.92;
              vec4 own = tileRow(bt, 6);
              pc = mix(pc, own.rgb, 0.16 * own.a);
              pc = mix(pc, vec3(dot(pc, vec3(0.333))), 0.6 * vDim) * (1.0 - 0.45 * vDim);
              diffuseColor.rgb = mix(pc, pc * 0.4, edge);
            } else {
              pc = mix(pc, vec3(1.0), 0.35 * inner);
              diffuseColor.rgb = mix(pc, vec3(0.02), edge);
            }
          } else if (uView > 0.5) {
            float alt = length(vObjPos) - 1.0;
            vec3 hc = alt < 0.0 ? mix(vec3(0.05, 0.15, 0.45), vec3(0.45, 0.75, 0.95), clamp(1.0 + alt / 0.008, 0.0, 1.0))
              : alt < 0.01 ? mix(vec3(0.15, 0.5, 0.2), vec3(0.75, 0.8, 0.3), alt / 0.01)
              : alt < 0.025 ? mix(vec3(0.75, 0.8, 0.3), vec3(0.8, 0.45, 0.15), (alt - 0.01) / 0.015)
              : mix(vec3(0.8, 0.45, 0.15), vec3(1.0), clamp((alt - 0.025) / 0.03, 0.0, 1.0));
            float c1 = alt / 0.0005, c2 = alt / 0.0025;
            float fw1 = fwAlt / 0.0005, fw2 = fwAlt / 0.0025;
            float l1 = 1.0 - smoothstep(0.0, fw1 * 1.2, abs(fract(c1 - 0.5) - 0.5));
            float l2 = 1.0 - smoothstep(0.0, fw2 * 1.5, abs(fract(c2 - 0.5) - 0.5));
            hc *= 1.0 - 0.25 * l1 * (1.0 - smoothstep(0.2, 0.6, fw1)) - 0.5 * l2;
            if (uView > 1.5) hc = mix(vec3(dot(hc, vec3(0.333))), hc, 0.25);
            diffuseColor.rgb = hc;
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(1.0, 0.5, wetGround);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // Bumps and ripples. No branches here: the bump needs screen derivatives.
          vec3 P = vObjPos;
          float h = vBump * 0.00045 * (tFbm(P * 260.0, 2) - 0.5) * tFade(260.0)
                  + vDetail.w * 0.00012 * duneWave;
          normal = tPerturb(-vViewPosition, normal, h);
          // The ground materials' own relief (the globe sits at the origin
          // unturned: object space is world space).
          normal = normalize(normal + mat3(viewMatrix) * gN * uRelief);
        }`)
      .replace('#include <opaque_fragment>', `{
          // The unknown, where it meets the known land (deeper in, the
          // fragment ended long before: FOG_VEILED).
          if (vFog > 0.001) outgoingLight = mix(outgoingLight, fogVellum(), smoothstep(0.0, ${FOG_VEILED}, vFog));
        }
        #include <opaque_fragment>`)
      .replaceAll('#include <opaque_fragment_unlit>', '#include <opaque_fragment>');
    if (holed) holeFragment(shader, 'vObjPos', false);
  };
  mat.onBeforeCompile = (shader) => compile(shader, false);
  const holed = mat.clone();
  holed.onBeforeCompile = (shader) => compile(shader, true);
  holed.customProgramCacheKey = () => 'terrain-holed';
  return { material: mat, holed, setTime: (s) => { uTime.value = s; }, setGrid: (on) => { uGrid.value = on ? 1 : 0; }, setView: (m) => { uView.value = m; } };
}
