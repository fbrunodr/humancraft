// The material and instanced geometry shared by every prop (flora and
// buildings): render.ts and the design sheet.

import { SEASON_GLSL, SEASON_COLORS } from './seasons.ts';
import * as THREE from 'three';
import { GRADE_GLSL } from './terrainMaterial.ts';
import { rigTexture, RIG_WIDTH, RIG_HEIGHT, BLOCK_ROWS, WALK_ROWS, PAUSE_ROWS } from './animalRig.ts';

// How far leaves sway in the wind (a share of their height in the model).
const WIND = 0.04;

// The stalks on a crop's card (rural/models.ts, cropTuft): slim tapering
// blades of varied height, darker at the foot (in the crop's shade) and
// lighter at the tip, transparent between them. Made once, in code.
// A card texture drawn in code: W × H texels, transparent but white
// between the strokes (the blurred mipmaps seen from afar stay light), each
// stroke (draw(rand, stroke)) a line of texels from (x0, y0) to (x1, y1),
// `w` texels across, in a shade of white. Row 0 is v 0.
type Stroke = (x0: number, y0: number, x1: number, y1: number, w: number, shade: number) => void;
function drawnTexture(W: number, H: number, salt: number, draw: (rand: () => number, stroke: Stroke) => void): THREE.DataTexture {
  const data = new Uint8Array(W * H * 4).fill(232);
  for (let o = 3; o < data.length; o += 4) data[o] = 0;
  let h = salt;
  const rand = () => { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return (h >>> 8) / 16777216; };
  draw(rand, (x0, y0, x1, y1, w, shade) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1, v = Math.round(255 * shade);
    for (let i = 0; i <= n; i++) {
      const cx = x0 + ((x1 - x0) * i) / n, cy = y0 + ((y1 - y0) * i) / n;
      for (let y = Math.floor(cy - w / 2); y <= cy + w / 2; y++) for (let x = Math.floor(cx - w / 2); x <= cx + w / 2; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H || Math.hypot(x - cx, y - cy) > w / 2 + 0.3) continue;
        const o = (y * W + x) * 4;
        data[o] = data[o + 1] = data[o + 2] = v;
        data[o + 3] = 255;
      }
    }
  });
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// A palm frond (propCatalog.ts, frond): a rib up the middle (v along it),
// leaflets either side slanting toward the tip, longest a third of the way
// along, none at the very tip.
let frondTex: THREE.DataTexture | null = null;
const frondTexture = (): THREE.DataTexture => (frondTex ??= drawnTexture(64, 128, 0xf20d, (rand, stroke) => {
  stroke(32, 0, 32, 124, 2.2, 0.7);
  for (let y = 8; y < 120; y += 4.6) {
    const t = y / 128, reach = 29 * Math.sin(Math.PI * Math.min(1, t * 1.2)) * (0.8 + 0.2 * rand());
    // (Leaflets droop from the rib, thin, light between them.)
    for (const side of [-1, 1]) stroke(32, y, 32 + side * reach, y + reach * 0.9 + 3 * rand(), 1.5, 0.78 + 0.22 * rand());
  }
}));

// A conifer's branch (propCatalog.ts, tier): a twig up the middle (v from
// the trunk out), sprigs of needles along it, shorter toward the tip.
let needleTex: THREE.DataTexture | null = null;
const needleTexture = (): THREE.DataTexture => (needleTex ??= drawnTexture(64, 128, 0x9ee1, (rand, stroke) => {
  stroke(32, 0, 32, 126, 2, 0.55);
  for (let y = 2; y < 124; y += 3.2) {
    const t = y / 128, reach = 30 * (1 - 0.75 * t) * (0.75 + 0.25 * rand());
    for (const side of [-1, 1]) {
      const x1 = 32 + side * reach, y1 = y + reach * 0.45;
      stroke(32, y, x1, y1, 1.8, 0.75 + 0.25 * rand());
      // (needles off each sprig)
      for (let k = 0.3; k < 1; k += 0.22) stroke(32 + side * reach * k, y + reach * 0.45 * k, 32 + side * reach * (k + 0.12), y + reach * 0.45 * k + 4, 1.1, 0.7 + 0.3 * rand());
    }
  }
}));

const BLADE_W = 64, BLADE_H = 128, BLADES = 22;
let bladeTex: THREE.DataTexture | null = null;
function bladeTexture(): THREE.DataTexture {
  if (bladeTex) return bladeTex;
  const W = BLADE_W, H = BLADE_H, data = new Uint8Array(W * H * 4).fill(232);
  for (let o = 3; o < data.length; o += 4) data[o] = 0;
  let h = 0xb1ade;
  const rand = () => { h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return (h >>> 8) / 16777216; };
  for (let n = 0; n < BLADES; n++) {
    const x0 = 3 + rand() * (W - 6), top = H * (0.55 + 0.45 * rand()), lean = (rand() - 0.5) * 10, w0 = 1.6 + 1.2 * rand();
    for (let y = 0; y < top; y++) {
      const t = y / top, cx = x0 + lean * t * t, half = w0 * (1 - 0.85 * t);
      const shade = Math.round(255 * (0.6 + 0.4 * Math.min(1, t * 1.4)));
      for (let x = Math.floor(cx - half); x <= cx + half; x++) {
        if (x < 0 || x >= W) continue;
        const o = (y * W + x) * 4; // (row 0 is v 0, the foot)
        data[o] = data[o + 1] = data[o + 2] = shade;
        data[o + 3] = 255;
      }
    }
  }
  bladeTex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  bladeTex.generateMipmaps = true;
  bladeTex.minFilter = THREE.LinearMipmapLinearFilter;
  bladeTex.magFilter = THREE.LinearFilter;
  bladeTex.needsUpdate = true;
  return bladeTex;
}

// A fence's card (rural/models.ts fenceCard): three kinds in bands up the
// texture (v: a third each, from the foot): woven wattle hurdles on stakes,
// posts and two rails, posts and three strands of wire. A unit of u is a
// bay (rural/models.ts): a post at each end (half of it at each edge, so
// bays side by side share a whole post where they meet) and one midway;
// the rails and wattle run edge to edge, unbroken from bay to bay.
let fenceTex: THREE.DataTexture | null = null;
export const FENCE_BANDS = ['wattle', 'rails', 'wire'] as const;
function fenceTexture(): THREE.DataTexture {
  if (fenceTex) return fenceTex;
  const W = 128, B = 42, H = 128;
  fenceTex = drawnTexture(W, H, 0xfe4ce, (rand, stroke) => {
    // (Each band: its foot at y0, B texels tall; the end posts straight
    // (halves that meet), the middle one a little out of true.)
    const posts = (y0: number, top: number, w: number, shade: number, at: readonly number[]) => {
      for (const x of [0, W]) stroke(x, y0, x, y0 + top, w, shade);
      for (const x of at) stroke(x + (rand() - 0.5) * 2, y0, x + (rand() - 0.5) * 2, y0 + top, w * 0.85, shade);
    };
    // Wattle: hurdles of rods woven between stakes, close set, under the stakes' tops.
    for (let y = 3; y < B * 0.8; y += 3.4) stroke(0, y + (rand() - 0.5), W, y + (rand() - 0.5), 2.4, 0.78 + 0.18 * rand());
    posts(0, B * 0.9, 3.6, 0.7, [W * 0.25, W * 0.5, W * 0.75]);
    // Rails: posts, two slim rails.
    for (const y of [B * 0.45, B * 0.8]) stroke(0, B + y, W, B + y, 3.2, 0.95);
    posts(B, B * 0.95, 4, 0.78, [W * 0.5]);
    // Wire: posts, three strands.
    for (const y of [B * 0.33, B * 0.6, B * 0.86]) stroke(0, 2 * B + y, W, 2 * B + y, 1.1, 1);
    posts(2 * B, B * 0.95, 3.4, 0.75, [W * 0.5]);
  });
  fenceTex.wrapS = THREE.RepeatWrapping;
  return fenceTex;
}

const LEAF_TEX = 128;
// A tree's far model's pictures: how many views of it, how much of a square of the sheet each fills, and how
// bright the sheet holds a leaf's full light (under 1: a spray's tips are lighter than that).
export const IMPOSTOR_VIEWS = 3, IMPOSTOR_FILL = 0.9, IMPOSTOR_GAIN = 0.8;
// A crown's leaf card (propCatalog.ts, clumpCards) as a bough: twigs out
// from the card's middle, forking, and on them clumps of small round
// leaves (several to a clump, overlapping: a mass of foliage, not single
// leaves on a stem, which read as a fern's frond, spiky), the largest at
// the twigs' ends, so the bough's outline is lobed and round; each leaf
// its own shade from deep to light (lighter in the outer clumps, where the
// light reaches; the instance's leaf colour shows through), sky showing
// between the clumps. A crown of them reads as boughs with depth, not as
// one soft ball. Made once, in code.
let sprayTex: THREE.DataTexture | null = null;
const sprayTexture = (): THREE.DataTexture => (sprayTex ??= drawnTexture(LEAF_TEX, LEAF_TEX, 0x5b7a9, (rand, stroke) => {
  const N = LEAF_TEX, c = N / 2, TWIGS = 7;
  // (The twigs first, then the clumps over them, the inner ones first.)
  const clumps: [number, number, number, number][] = [];
  const twig = (x: number, y: number, a: number, len: number, w: number, forks: number) => {
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const nx = x + Math.cos(a) * len / steps, ny = y + Math.sin(a) * len / steps;
      stroke(x, y, nx, ny, w, 0.32);
      x = nx; y = ny; a += (rand() - 0.5) * 0.4;
      if (forks > 0 && i >= 1 && i < steps - 1) twig(x, y, a + (rand() < 0.5 ? -1 : 1) * (0.6 + 0.4 * rand()), len * 0.5, w * 0.7, forks - 1);
      if (i >= 1) clumps.push([x, y, (i === steps - 1 ? 0.085 : 0.06) * N * (0.85 + 0.3 * rand()), Math.hypot(x - c, y - c) / (N / 2)]);
    }
  };
  for (let k = 0; k < TWIGS; k++) twig(c, c, (k / TWIGS) * Math.PI * 2 + (rand() - 0.5) * 0.5, (0.3 + 0.08 * rand()) * N, 1.8, 1);
  clumps.sort((p, q) => p[3] - q[3]);
  for (const [x, y, r, out] of clumps) for (let n = 0; n < 9; n++) {
    const a = rand() * Math.PI * 2, d = r * Math.sqrt(rand()), lx = x + Math.cos(a) * d, ly = y + Math.sin(a) * d;
    stroke(lx, ly, lx + (rand() - 0.5) * 1.5, ly + (rand() - 0.5) * 1.5, 4.6 + 2 * rand(), Math.min(1, 0.42 + 0.34 * out + 0.26 * rand()));
  }
}));

// Prop material: per-vertex colors, with the leaf parts (leafMask) taking
// each instance's leaf color (leafTint), times the instance's color.
// `bounce`: light bounced off the sunlit ground onto walls (buildings, whose
// walls would otherwise sit dark under a high sun), on the sunny side only:
// a wall turned from the sun keeps its shade. `saturation`: how much color
// the lit result keeps. `sunDir` (on the globe, the sun's direction, kept up
// to date by the caller): the planet's shadow, worked out: no direct sun
// where the sun is below a prop's horizon.
//
// What flora does to its vertices: the leaves stir in the wind, a farm's
// crops (cardUv z 2) shrink away with distance from the eye (the camera, uEye).
export interface FloraUniforms {
  time: { value: number };
  patch?: { value: number }; // a tile's radius, upside down (the rains' patches: seasons.ts)
  year?: { value: number }; // the land's year (seasons.ts landPhase): none, a plant keeps its summer's look
  flat?: { value: number };  // 1 where there is no globe (the Gallery): each plant's latitude then rides with its kind (leafTint.a: kind + degrees north / 100)
  cropFar?: { value: number };
  eye?: { value: THREE.Vector3 };
  barkScale?: { value: number }; // the models' scale against their catalog's size (the bark's grain is in the catalog's)
}
const FLORA_VERTEX_DECL = `
  attribute float leafMask;
  attribute vec3 cardUv;
  varying vec4 vBark;
  varying float vBare;
  uniform float uTime; uniform float uCropFar; uniform vec3 uEye; uniform float uSeasonFlat;
  ${SEASON_GLSL}`;
// A plant through the year (seasons.ts), by where it stands and what it is
// (leafTint.a: PLANT): its leaves' colour now (leafNow), and how much of
// its crown is bare (vBare: that share of its leaves cut away, in clumps).
// Each plant a little ahead of or behind its neighbours, and its autumn's
// own colour between gold and red.
const FLORA_SEASON = `
  vec3 leafNow = leafTint.rgb;
  vBare = 0.0;
  float seasonGone = 0.0; // (1: not there this season, FLORA_VERTEX)
  #ifdef USE_INSTANCING
    if (leafTint.a > 0.5) {
      vec3 so = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
      float kind = floor(leafTint.a + 0.0005);
      Season sn;
      if (uSeasonFlat > 0.5) sn = seasonOf(fract(leafTint.a) * 100.0, 0.0); else sn = seasonAt(so);
      float sh = fract(dot(so, vec3(4100.0, 3700.0, 2900.0)));
      float yh = seasonGrowing(sn, 0.2) + (sh - 0.5) * 0.05, yl = seasonGrowing(sn, 0.0) + (sh - 0.5) * 0.05;
      float snow = smoothstep(0.12, -0.08, sn.warmth);
      if (kind < 1.5) {
        float bare = max(smoothstep(0.6, 0.68, yh), 1.0 - smoothstep(-0.06, 0.0, yh)) * sn.cold;
        leafNow = mix(leafNow, leafNow * vec3(1.3, 1.25, 0.8) + vec3(0.015, 0.03, 0.0), seasonFlush(yh) * sn.cold);
        leafNow = mix(leafNow, mix(${SEASON_COLORS.gold}, ${SEASON_COLORS.red}, fract(sh * 7.31)), smoothstep(0.42, 0.5, yh) * sn.cold);
        leafNow = mix(leafNow, ${SEASON_COLORS.twig}, bare);
        leafNow = mix(leafNow, ${SEASON_COLORS.snow}, 0.4 * snow * bare);
        vBare = 0.9 * bare;
      } else if (kind < 2.5) {
        float dry = seasonDormant(yl) * sn.rain;
        leafNow = mix(leafNow, ${SEASON_COLORS.yellowed}, 0.7 * dry);
        vBare = 0.55 * dry;
      } else if (kind < 3.5) {
        leafNow = mix(leafNow, leafNow * vec3(1.1, 1.2, 0.8), seasonFlush(yh) * sn.cold);
        leafNow = mix(leafNow, ${SEASON_COLORS.straw}, 0.8 * seasonDormant(yh) * sn.cold);
        leafNow = mix(leafNow, ${SEASON_COLORS.snow}, 0.75 * snow);
      } else if (kind < 4.5 || kind > 5.5) {
        // (The plains' grass and herbs: there only where and while their ground is under grass, yellowing with it.)
        vec2 grassy = seasonPlains(sn, kind > 5.5 && kind < 6.5 ? 1.0 : 0.0, kind > 6.5 ? 1.0 : 0.0, kind < 4.5 ? 1.0 : 0.0);
        leafNow = mix(leafNow, ${SEASON_COLORS.straw}, 0.6 * grassy.y);
        // (Its tile's rain rides with its kind: leafTint.a's fraction, render.ts.)
        seasonGone = 1.0 - step(0.5, seasonGrass(clamp(seasonWet(uSeasonFlat > 0.5 ? 0.5 : fract(leafTint.a) / 0.99, so), 0.1, 0.9), grassy.x));
      } else {
        leafNow = mix(leafNow, ${SEASON_COLORS.snow}, 0.5 * snow);
      }
    }
  #endif`;
// (A leaf card's clump gone, where the crown is bare: `bare` of them.)
const BARE_CUT = (bare: string) => `(${bare} > 0.01 && vCard.z < 1.5 && fract(sin(dot(floor(vCard.xy * 9.0), vec2(12.9898, 78.233))) * 43758.5453) < ${bare})`;
const FLORA_VERTEX = `
  vBark = vec4(position, leafMask);
  vec2 swayOff = vec2(0.0); // how far the wind has moved this vertex (the shadow is looked up where it stood: makePropMaterial)
  #ifdef USE_INSTANCING
    // Wind: leaves sway with their height in the model, each prop in its own phase.
    {
      transformed *= 1.0 - seasonGone;
      vec3 o = instanceMatrix[3].xyz;
      float ph = dot(o, vec3(4100.0, 3700.0, 2900.0));
      float gust = sin(uTime * 1.7 + ph) + 0.5 * sin(uTime * 2.9 + ph * 1.3);
      // (Every leaf card sways, a bush's bursts of berries too, whatever their colour.)
      // (But stone, ice and coral, card mark -2: they take the instance's colour as leaves do, and stand still.)
      float sway = max(leafMask, step(0.5, cardUv.z) * step(cardUv.z, 1.5)) * step(-1.5, cardUv.z);
      // (Seen from far, a crown is one solid: a bare one a good deal smaller.)
      if (leafMask > 0.5 && cardUv.z < 0.5) transformed.xz *= 1.0 - 0.45 * vBare;
      // (Its shadow is cast from where it stands at rest, NO_SWAY: the shadow map is not drawn anew as it sways.)
      #ifndef NO_SWAY
        swayOff = sway * transformed.y * ${WIND.toFixed(3)} * gust * vec2(1.0, 0.6);
        transformed.xz += swayOff;
      #endif
      // (The turf is its tile's, as its trees are: shown from any distance, in a far model far off, render.ts.)
      // (A farm's crops alone, card mark 2, are drawn smaller as they go out of sight. It took every card past
      // that mark with them: a palm's fronds and a conifer's needles shrank into their trees from afar.)
      if (cardUv.z > 1.5 && cardUv.z < 2.5) {
        float far = distance((modelMatrix * vec4(o, 1.0)).xyz, uEye) / uCropFar;
        transformed *= 1.0 - smoothstep(0.6, 1.0, far);
      }
    }
  #endif`;
// Bark, on a flora model's wood (what is neither leaf nor card: trunks,
// limbs, logs, stumps), worked out per pixel in the model's own space (no
// texture to draw): a quiet mottle, its patches longer up the stem than
// across it, a finer grain over it; a few parts in a hundred lighter or
// darker, never stripes. Faded out where finer than the pixels.
const BARK_GLSL = /* glsl */ `
  varying vec4 vBark;
  uniform float uBarkScale;
  float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float bNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), u.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float barkShade(vec3 p) {
    vec3 q = p / uBarkScale * vec3(1300.0, 420.0, 1300.0);
    float show = 1.0 - smoothstep(0.3, 1.0, max(fwidth(q.x) + fwidth(q.z), fwidth(q.y)));
    float n = 0.5 * (bNoise(q.xy + q.z * 1.7) + bNoise(q.zy * 1.1 + q.x * 0.6 + 11.3));
    float grain = bNoise(q.xy * 3.1 + q.z * 4.3 + 5.7);
    return 1.0 + show * (0.34 * (n - 0.5) + 0.12 * (grain - 0.5));
  }`;
// The card textures (uLeaves, uBlades, uFronds, uNeedles), for CARD_TEXEL.
// The trees' far models' pictures (render.ts bakes them: impostorCards below), one sheet for all.
export const IMPOSTOR: { value: THREE.Texture | null } = { value: null };
export const IMPOSTOR_ROWS = { value: 1 };
export const cardTextures = (): Record<string, THREE.IUniform> => ({
  uImpostor: IMPOSTOR, uImpostorRows: IMPOSTOR_ROWS,
  uLeaves: { value: sprayTexture() }, uBlades: { value: bladeTexture() }, uFronds: { value: frondTexture() }, uNeedles: { value: needleTexture() }, uFences: { value: fenceTexture() },
});
const floraUniforms = (f: FloraUniforms): Record<string, THREE.IUniform> => ({
  uTime: f.time, uYear: f.year ?? { value: Math.PI / 2 }, uPatch: f.patch ?? { value: 50 }, uSeasonFlat: f.flat ?? { value: 0 }, uCropFar: f.cropFar ?? { value: 1e9 }, uEye: f.eye ?? { value: new THREE.Vector3() }, uBarkScale: f.barkScale ?? { value: 1 }, ...cardTextures(),
});
// A card's texel: a fence (z 5, rural/models.ts), a conifer's needles (z
// 4), a palm's frond (z 3), a crop's stalks (z 2, rural/models.ts) or a
// crown's leaves;
// far off, its leaves are kept from fading away in the blurred mipmaps.
export const CARD_TEXEL = `
  uniform sampler2D uLeaves; uniform sampler2D uBlades; uniform sampler2D uFronds; uniform sampler2D uNeedles; uniform sampler2D uFences; uniform sampler2D uImpostor;
  vec4 cardTexel(vec3 card) {
    // (A far model's card, mark 8 and 9: its tree's picture. Read two levels sharper than its size on screen
    // asks, and its outline kept whole: in the blurred levels a small tree's picture fades into the empty
    // sheet round it.)
    if (card.z > 7.5) { vec4 it = texture2D(uImpostor, card.xy, -2.0); it.a = min(1.0, it.a * 1.8); return it; }
    vec4 lt = card.z > 5.5 ? texture2D(uBlades, card.xy) : card.z > 4.5 ? texture2D(uFences, card.xy) : card.z > 3.5 ? texture2D(uNeedles, card.xy) : card.z > 2.5 ? texture2D(uFronds, card.xy) : card.z > 1.5 ? texture2D(uBlades, card.xy) : texture2D(uLeaves, card.xy);
    vec2 dx = dFdx(card.xy) * ${LEAF_TEX}.0, dy = dFdy(card.xy) * ${LEAF_TEX}.0;
    lt.a *= 1.0 + 0.3 * max(0.5 * log2(max(dot(dx, dx), dot(dy, dy))), 0.0);
    return lt;
  }`;

// The countryside's beasts and people roam (`roam`, a model's: the radius
// of its walk, model units; 0 for what stands still), each in its own phase
// (by where it stands). Given room (`wander`, an instance's: the circle it
// may go about in, model units, all of it on its own ground: rural/models.ts
// wanderIn), from one spot in it to the next: it stops a while (to graze, to
// work), turns toward the next spot, walks there. Else round a small loop
// of its own, a few steps at a time. Turned the way it walks. A swimmer
// (`roam` negative: a shoal of fish, a whale) never stops: round a smooth
// closed loop of its own in its circle (a wobbling ellipse, its own size,
// tilt, way round and pace), facing along it; its `gait` its pace and, for
// a whale, how far it rises to breathe now and then.
// uRoamTime: seconds.
const ROAM_DECL = `
  attribute float roam;
  attribute vec2 gait;
  attribute float wander;
  uniform float uRoamTime;
  uniform sampler2D uRig;
  float rgWalk = 0.0, rgPhase = 0.0, rgPause = 0.0;
  float roamHash(float n, float h) { return fract(sin(n * 91.3458 + h * 47.453) * 43758.5453); }
  // (The n-th spot of its wanders: anywhere in its circle, evenly.)
  vec2 roamSpot(float n, float h) { float a = roamHash(n, h) * 6.2831853, r = sqrt(roamHash(n + 0.5, h)); return vec2(cos(a), sin(a)) * r * wander; }
  // (The angle walked so far, signed by which way round; the loop's offset;
  // and the legs' swing now: 0 at rest, ±1 mid-stride.)
  float roamAngle(out vec3 off, out float swing) {
    off = vec3(0.0); swing = 0.0;
    #ifdef USE_INSTANCING
      if (roam == 0.0) return 0.0;
      vec3 o = instanceMatrix[3].xyz;
      float h = fract(sin(dot(o, vec3(12.9898, 78.233, 37.719)) * 1e4) * 43758.5453);
      if (gait.y > 1.5) {
        // A boned animal (animalRig.ts). It stands a good while at a spot, grazing or looking about, then
        // walks to the next along a curve that leaves the way it faced and arrives the way it will face (so it
        // never turns where it stands), at an easy pace: the nearer the spot, the longer it stays. Its stride
        // follows the way walked, so a standing foot stays where it stands.
        float stride = roam * 2.0, block = floor(gait.x / 1024.0) * ${BLOCK_ROWS}.0;
        float T = 20.0 + 14.0 * h, kk = uRoamTime / T + h * 31.0, n = floor(kk), f = fract(kk);
        float way = 0.0, s = 0.0, f0 = 0.5;
        float ang = 0.0;
        if (wander > 0.0) {
          // Its way: round a smooth closed loop of its own within its circle (a wobbling ellipse: its own size, tilt
          // and way round), a stretch of it at a time. A loop has no corners: it never turns faster than the loop
          // bends, as it did between spots picked anywhere (a spot behind it meant a turn on the spot, walking).
          float R = 0.8 * wander, dirn = roamHash(1.0, h) < 0.5 ? -1.0 : 1.0;
          float ea = 0.7 + 0.15 * roamHash(2.0, h), eb = 0.6 + 0.2 * roamHash(3.0, h), ec = 0.08 * roamHash(4.0, h), ed = 0.08 * roamHash(5.0, h);
          float pe = 6.2831853 * roamHash(6.0, h), pf = 6.2831853 * roamHash(7.0, h), q = 6.2831853 * roamHash(8.0, h), cq = cos(q), sq = sin(q);
          // (Where it stands before and after this stretch, along the loop: about an eighth of the way round each time.)
          float t0 = dirn * (n * 0.8 + 0.35 * roamHash(n + 0.75, h)) + 6.2831853 * h, t1 = dirn * ((n + 1.0) * 0.8 + 0.35 * roamHash(n + 1.75, h)) + 6.2831853 * h;
          float L = max(R * 0.7 * abs(t1 - t0), 1e-7);
          float fw = clamp(1.5 * L / (stride / 1.25) / T, 0.06, 0.7);
          f0 = 1.0 - fw;
          s = clamp((f - f0) / fw, 0.0, 1.0);
          float e = s * s * (3.0 - 2.0 * s), t = mix(t0, t1, e);
          vec2 p = vec2(ea * cos(t) + ec * sin(2.0 * t + pe), eb * sin(t) + ed * cos(2.0 * t + pf));
          vec2 v = vec2(0.0);
          // (The way walked so far: the loop's length from where it stood, summed along it.)
          for (int i = 0; i <= 8; i++) {
            float u = mix(t0, t, float(i) / 8.0);
            v = vec2(-ea * sin(u) + 2.0 * ec * cos(2.0 * u + pe), eb * cos(u) - 2.0 * ed * sin(2.0 * u + pf));
            way += length(v) * (i == 0 || i == 8 ? 1.0 : (i - 2 * (i / 2) == 1 ? 4.0 : 2.0));
          }
          way *= R * abs(t - t0) / 24.0;
          p = R * vec2(cq * p.x - sq * p.y, sq * p.x + cq * p.y);
          v = dirn * vec2(cq * v.x - sq * v.y, sq * v.x + cq * v.y);
          off = vec3(p.x, 0.0, p.y);
          ang = atan(v.y, v.x);
        } else {
          // (No room: round its small loop, a few steps at a time.)
          float side = h < 0.5 ? -1.0 : 1.0;
          f0 = 0.7;
          s = clamp((f - f0) / (1.0 - f0), 0.0, 1.0);
          float th = (n + s * s * (3.0 - 2.0 * s)) * 1.6;
          off = vec3(roam * sin(th), 0.0, side * roam * (1.0 - cos(th)));
          way = roam * th;
          ang = side * th;
        }
        rgWalk = smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.92, 1.0, s));
        rgPhase = (block + 0.5 + fract(way / stride + 7.0 * h) * ${WALK_ROWS - 1}.0) / ${RIG_HEIGHT}.0;
        rgPause = (block + ${WALK_ROWS}.0 + (roamHash(n + 0.25, h) < 0.62 ? 0.0 : ${PAUSE_ROWS}.0) + 0.5 + clamp(f / f0, 0.0, 1.0) * ${PAUSE_ROWS - 1}.0) / ${RIG_HEIGHT}.0;
        return ang;
      }
      if (roam < 0.0 && gait.y < 0.0) {
        // (A turner: round where it stands, slowly, always from +x toward +z,
        // the way its model faces: the crabs round their rock.)
        return uRoamTime * 6.2831853 / ((30.0 + 12.0 * roamHash(9.0, h)) * max(gait.x, 0.1)) + 6.2831853 * h;
      }
      if (roam < 0.0) {
        // p(t) = R · turn(q) · (a cos t + c sin(2t + e), b sin t + d cos(2t + f)): the second terms small, so it never doubles back.
        float R = wander > 0.0 ? wander : -2.0 * roam, way = roamHash(1.0, h) < 0.5 ? -1.0 : 1.0;
        float a = 0.62 + 0.2 * roamHash(2.0, h), b = 0.45 + 0.3 * roamHash(3.0, h), c = 0.12 * roamHash(4.0, h), d = 0.12 * roamHash(5.0, h);
        float e = 6.2831853 * roamHash(6.0, h), f = 6.2831853 * roamHash(7.0, h), q = 6.2831853 * roamHash(8.0, h);
        // (Its pace: gait.x, a shoal's 1.)
        float t = way * uRoamTime * 6.2831853 / ((24.0 + 16.0 * roamHash(9.0, h)) * max(gait.x, 0.1)) + 6.2831853 * h;
        vec2 p = vec2(a * cos(t) + c * sin(2.0 * t + e), b * sin(t) + d * cos(2.0 * t + f));
        vec2 v = way * vec2(-a * sin(t) + 2.0 * c * cos(2.0 * t + e), b * cos(t) - 2.0 * d * sin(2.0 * t + f));
        float cq = cos(q), sq = sin(q);
        p = R * vec2(cq * p.x - sq * p.y, sq * p.x + cq * p.y);
        v = vec2(cq * v.x - sq * v.y, sq * v.x + cq * v.y);
        // (A diver, gait.y its rise: up for air a few seconds in every twenty or so.)
        float k = fract(uRoamTime / (18.0 + 8.0 * roamHash(10.0, h)) + h);
        off = vec3(p.x, gait.y * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.28, 0.42, k)), p.y);
        return atan(v.y, v.x);
      }
      if (wander > 0.0) {
        // A leg: a pause (its first part), a turn, then the walk to the next spot, slowing at the end.
        float k = uRoamTime / (8.0 + 6.0 * h) + h * 31.0, n = floor(k), f = fract(k);
        vec2 z = roamSpot(n - 1.0, h), a = roamSpot(n, h), b = roamSpot(n + 1.0, h);
        float s = smoothstep(0.45, 1.0, f);
        vec2 p = mix(a, b, s);
        off = vec3(p.x, 0.0, p.y);
        float a0 = atan(a.y - z.y, a.x - z.x), a1 = atan(b.y - a.y, b.x - a.x), d = a1 - a0;
        d -= 6.2831853 * floor((d + 3.14159265) / 6.2831853);
        // (The legs swing once a stride, twice the small loop's radius: about a body's length.)
        swing = sin(s * length(b - a) / (roam * 2.0) * 6.2831853) * smoothstep(0.45, 0.55, f) * (1.0 - smoothstep(0.92, 1.0, f));
        return a0 + d * smoothstep(0.3, 0.45, f);
      }
      float side = h < 0.5 ? -1.0 : 1.0;
      float k = uRoamTime / (5.0 + 4.0 * h) + h * 17.0;
      float s = smoothstep(0.55, 1.0, fract(k)), th = (floor(k) + s) * 0.8;
      off = vec3(roam * sin(th), 0.0, side * roam * (1.0 - cos(th)));
      // (A stride is half the walk's radius: the legs swing once a stride, only while walking.)
      swing = sin(th * 2.0 * 3.14159265) * 4.0 * s * (1.0 - s) * step(0.001, fract(k) - 0.55);
      return side * th;
    #else
      return 0.0;
    #endif
  }
  vec3 roamTurn(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c); }
  // A boned animal's vertex (animalRig.ts): the matrix of its pose now, its two bones' mixed by its weight,
  // as three rows. Its pose: a row of its pause (grazing or looking about: rgPause) mixed with its walk's (rgPhase) by rgWalk.
  void rigBone(float bone, out vec4 r0, out vec4 r1, out vec4 r2) {
    float u = (bone * 3.0 + 0.5) / ${RIG_WIDTH}.0, du = 1.0 / ${RIG_WIDTH}.0;
    if (rgWalk < 0.999) { r0 = texture2D(uRig, vec2(u, rgPause)); r1 = texture2D(uRig, vec2(u + du, rgPause)); r2 = texture2D(uRig, vec2(u + 2.0 * du, rgPause)); }
    if (rgWalk > 0.001) {
      vec4 w0 = texture2D(uRig, vec2(u, rgPhase)), w1 = texture2D(uRig, vec2(u + du, rgPhase)), w2 = texture2D(uRig, vec2(u + 2.0 * du, rgPhase));
      if (rgWalk < 0.999) { r0 = mix(r0, w0, rgWalk); r1 = mix(r1, w1, rgWalk); r2 = mix(r2, w2, rgWalk); } else { r0 = w0; r1 = w1; r2 = w2; }
    }
  }
  void rigRows(out vec4 r0, out vec4 r1, out vec4 r2) {
    float rem = gait.x - 1024.0 * floor(gait.x / 1024.0), b1 = floor(rem / 32.0), b0 = rem - 32.0 * b1, w = (gait.y - 2.0) / 0.996;
    rigBone(b0, r0, r1, r2);
    if (w < 0.995) { vec4 q0, q1, q2; rigBone(b1, q0, q1, q2); r0 = mix(q0, r0, w); r1 = mix(q1, r1, w); r2 = mix(q2, r2, w); }
  }`;
const ROAM_NORMAL = `
  { vec3 off; float sw; float ra = roamAngle(off, sw);
    if (gait.y > 1.5) { vec4 r0, r1, r2; rigRows(r0, r1, r2); objectNormal = normalize(vec3(dot(r0.xyz, objectNormal), dot(r1.xyz, objectNormal), dot(r2.xyz, objectNormal))); }
    objectNormal = roamTurn(objectNormal, ra); }`;
// (The legs swing forward and back from the hips, alternately, then the walker turns and moves along its loop.)
const ROAM_VERTEX = `
  { vec3 off; float sw; float ra = roamAngle(off, sw);
    if (gait.y > 1.5) { vec4 r0, r1, r2; rigRows(r0, r1, r2); vec4 p = vec4(transformed, 1.0); transformed = vec3(dot(r0, p), dot(r1, p), dot(r2, p)); }
    else transformed.x += gait.y * gait.x * 0.55 * sw;
    transformed = roamTurn(transformed, ra) + off; }`;
// The roaming models' depth, for their shadows to walk with them.
export function makeRoamDepthMaterial(time: { value: number }): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uRoamTime'] = time;
    shader.uniforms['uRig'] = rigTexture();
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${ROAM_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${ROAM_VERTEX}`);
  };
  mat.customProgramCacheKey = () => 'roam-depth';
  return mat;
}

// The depth flora is drawn into the sun's shadow map with ('real' shadows,
// render.ts): the same vertices (wind, crops by distance), its cards cut
// out to their leaves and stalks (a card would otherwise cast a square).
export function makeFloraDepthMaterial(flora: FloraUniforms): THREE.MeshDepthMaterial {
  const mat = new THREE.MeshDepthMaterial();
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, floraUniforms(flora));
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        #define NO_SWAY
        ${FLORA_VERTEX_DECL}
        attribute vec4 leafTint;
        varying vec3 vCard;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCard = cardUv;
        ${FLORA_SEASON}
        ${FLORA_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCard;
        varying float vBare;
        ${CARD_TEXEL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vCard.z > 0.5 && (cardTexel(vCard).a < 0.5 || ${BARE_CUT('vBare')})) discard;`);
  };
  mat.customProgramCacheKey = () => 'flora-depth';
  return mat;
}

// Built surfaces (makePropMaterial `surfaces`): a texture worked out per
// pixel, in the model's own axes (its walls upright, its roofs' slopes)
// at the world's size (a storey: uStorey), from what each face is: walls
// of brick, stone, plaster or timber, roofs of clay tiles, slate or
// thatch, flat tops of fine grit, each told by its colour and slope (no
// texture to draw or load). Faded out where it would be finer than the
// pixels.
const SURFACE_VERTEX = /* glsl */ `
  #ifdef USE_INSTANCING
    vec3 sScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  #else
    vec3 sScale = vec3(1.0);
  #endif
  vSurfP = position * sScale;
  vSurfN = normalize(objectNormal / sScale);
`;
const SURFACE_FRAGMENT = /* glsl */ `
float sHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// Courses of h by blocks of w, every other course shifted half a block:
// its mortar (1 on a joint, j its width as a share), the block's id.
float sCourses(vec2 q, float w, float h, float j, out vec2 id) {
  float row = floor(q.y / h);
  float x = q.x / w + 0.5 * mod(row, 2.0);
  id = vec2(floor(x), row);
  vec2 f = vec2(fract(x), fract(q.y / h));
  vec2 e = min(f, 1.0 - f) / vec2(j * h / w, j);
  return 1.0 - smoothstep(0.5, 1.0, min(e.x, e.y));
}
// How much of a pattern of this period shows (none where finer than the pixels).
float sShow(float coord, float period) { return 1.0 - smoothstep(0.25, 0.7, fwidth(coord) / period); }
float surfaceShade(vec3 c, vec3 P, vec3 N) {
  float S = uStorey;
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float lum = dot(c, vec3(0.3, 0.59, 0.11)), sat = hi > 0.0 ? (hi - lo) / hi : 0.0, gr = c.g / max(c.r, 1e-3);
  bool red = c.r >= hi && c.r > c.b * 1.4;
  vec2 id;
  if (abs(N.y) < 0.3) {
    // A wall: along it (u) and up (v).
    vec2 t = normalize(vec2(-N.z, N.x) + 1e-5);
    vec2 q = vec2(dot(P.xz, t), P.y);
    if (lum < 0.03) return 1.0; // (windows, doors: dark glass and wood)
    if (red && gr < 0.33 && sat > 0.5) {
      // Brick: small courses, pale mortar, each brick its own fired shade.
      float h = S / 9.0, show = sShow(q.y, h);
      float m = sCourses(q, 2.2 * h, h, 0.12, id);
      return 1.0 + show * (mix((sHash(id) - 0.5) * 0.32, 0.3, m));
    }
    if (red && gr >= 0.33 && sat > 0.55 && lum < 0.22) {
      // Timber: boards across, a dark seam between, the grain along them.
      float h = S / 6.0, show = sShow(q.y, h);
      float seam = 1.0 - smoothstep(0.0, 0.08, min(fract(q.y / h), 1.0 - fract(q.y / h)));
      float grain = sNoise(vec2(q.x / (h * 4.0), q.y / (h * 0.15)));
      return 1.0 + show * (-0.3 * seam + 0.16 * (grain - 0.5) + 0.1 * (sHash(vec2(0.0, floor(q.y / h))) - 0.5));
    }
    if (sat < 0.38 && lum < 0.5) {
      // Stone: dressed blocks, each its own shade, dark joints.
      float h = S / 7.0, show = sShow(q.y, h);
      float m = sCourses(q + vec2(0.0, 0.0), h * (1.4 + 0.6 * sHash(vec2(floor(q.y / h), 7.0))), h, 0.07, id);
      float n = sNoise(q / (h * 0.35));
      return 1.0 + show * (mix((sHash(id) - 0.5) * 0.4 + 0.16 * (n - 0.5), -0.5, m));
    }
    // Plaster: a soft mottle and fine grit.
    float show = sShow(q.y, S * 0.08);
    float mottle = sNoise(q / (S * 0.7)) - 0.5, grit = sNoise(q / (S * 0.05)) - 0.5;
    return 1.0 + 0.24 * mottle + show * 0.16 * grit;
  }
  if (N.y > 0.3 && N.y < 0.95) {
    // A roof: across its slope (u) and down it (v).
    vec2 d = normalize(N.xz);
    vec3 down = normalize(vec3(d.x, 0.0, d.y) * N.y - vec3(0.0, 1.0 - N.y * N.y, 0.0));
    vec2 q = vec2(dot(P.xz, vec2(-d.y, d.x)), -dot(P, down));
    if (red && gr < 0.55) {
      // Clay tiles: rows of them, each darker at its lower lip (the next row's shadow).
      float h = S / 6.0, show = sShow(q.y, h);
      float m = sCourses(q, h * 0.9, h, 0.06, id);
      float lip = fract(q.y / h);
      return 1.0 + show * (0.22 * (lip - 0.5) + (sHash(id) - 0.5) * 0.16 - 0.15 * m);
    }
    if (red && gr >= 0.55) {
      // Thatch: straw down the slope, in bundles, the courses' edges dark.
      float h = S / 4.0, show = sShow(q.x, S * 0.05);
      float straw = sNoise(vec2(q.x / (S * 0.025), q.y / (S * 0.6)));
      float edge = smoothstep(0.75, 1.0, fract(q.y / h));
      return 1.0 + show * (0.24 * (straw - 0.5)) - sShow(q.y, h) * 0.14 * edge;
    }
    if (c.g >= c.r && c.g > c.b * 1.15) {
      // Turf (green): grass in tufts, no courses, darker in its hollows.
      float tuft = sNoise(q / (S * 0.12)), clump = sNoise(q / (S * 0.6));
      return 1.0 + sShow(q.x, S * 0.12) * 0.22 * (tuft - 0.5) + 0.18 * (clump - 0.5);
    }
    // Slate (or any other roof): small dark-jointed slates.
    float h = S / 7.0, show = sShow(q.y, h);
    float m = sCourses(q, h * 1.3, h, 0.08, id);
    return 1.0 + show * ((sHash(id) - 0.5) * 0.2 - 0.3 * m);
  }
  // Flat (a terrace, a top, a paved yard): fine grit.
  vec2 q = P.xz;
  return 1.0 + sShow(q.x, S * 0.1) * 0.1 * (sNoise(q / (S * 0.1)) - 0.5) + 0.06 * (sNoise(q / S) - 0.5);
}
`;

// A house's weather (makePropMaterial `weather`, with `surfaces`): what shows of a wall's or a roof's surface from
// where towns are looked at, when a brick is finer than a pixel: plaster and paint in patches lighter and darker,
// a roof's own blotches (no streaks of rain: they read as dirt); the fine grit only near. Each house its own (vSurfP is
// shifted by where it stands: SURFACE_SEED).
const SURFACE_SEED = /* glsl */ `
  #ifdef USE_INSTANCING
    vSurfP += (fract(sin(instanceMatrix[3].xyz * 91731.7) * 43758.5453) - 0.5) * uStorey * 40.0;
  #endif
`;
const WEATHER_FRAGMENT = /* glsl */ `
float weatherShade(vec3 c, vec3 P, vec3 N) {
  float S = uStorey;
  if (dot(c, vec3(0.3, 0.59, 0.11)) < 0.03) return 1.0; // (windows, doors: dark glass and wood)
  if (abs(N.y) < 0.3) {
    vec2 t = normalize(vec2(-N.z, N.x) + 1e-5);
    vec2 q = vec2(dot(P.xz, t), P.y);
    float mottle = 0.6 * sNoise(q / (S * 0.9)) + 0.4 * sNoise(q / (S * 0.28)) - 0.5;
    float grit = sShow(q.y, S * 0.05) * 0.14 * (sNoise(q / (S * 0.05)) - 0.5);
    return 1.0 + 0.26 * mottle + grit;
  }
  vec2 q = P.xz;
  float blotch = 0.6 * sNoise(q / (S * 0.8)) + 0.4 * sNoise(q / (S * 0.25)) - 0.5;
  return 1.0 + 0.24 * blotch + sShow(q.x, S * 0.06) * 0.12 * (sNoise(q / (S * 0.06)) - 0.5);
}
`;

// `flora` (trees, shrubs, ground cover): smooth shading over the models'
// clump normals (propCatalog.ts: fluffy foliage), crowns darker underneath
// (leafShade), and the leaves stirring in the wind (`time`, seconds, kept
// up to date by the caller). Buildings stay flat-shaded.
// `flora.cropFar` (world units): a farm's crops (cardUv z 2) shrink into
// the ground as they near this distance from the camera, and are gone past
// it (the painted plots go on alone, at no cost).
// `smooth`: smooth-shaded over the models' own normals (people, animals,
// plants: rural/kit.ts), not flat; with `roam` (its clock), the beasts and
// people among them walk about.
// `surfaces` (world units a storey, cityProps' houses as placed): built
// surfaces textured (SURFACE_FRAGMENT).
// How much darker than baked a crown is underneath (1: as baked, propCatalog.ts UNDERSIDE_SHADE): chosen by eye.
export const CROWN_TUNE = { value: 2.5 };
// The animals' textures, one sheet (creatures.ts: each its square): loaded when first asked for, where there is a page to load it.
const ANIMALS: { value: THREE.Texture | null } = { value: null };
function animalSheet(): { value: THREE.Texture | null } {
  if (!ANIMALS.value && typeof document !== 'undefined') {
    // (Asked for by its address, so that this file can be read where there are no pictures to load: tests, scripts.)
    const t = new THREE.TextureLoader().load(new URL('./models/animals.webp', import.meta.url).href);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    ANIMALS.value = t;
  }
  return ANIMALS;
}
export function makePropMaterial(bounce = 0, saturation = 0.6, sunDir?: THREE.Vector3, flora?: FloraUniforms, smooth = false, roam?: { value: number }, surfaces?: number, weather = false): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: smooth ? 0.85 : 1, flatShading: !flora && !smooth, side: THREE.DoubleSide });
  const day = sunDir !== undefined;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uCrownShade'] = CROWN_TUNE;
    if (smooth && !flora) shader.uniforms['uAnimals'] = animalSheet();
    if (day) shader.uniforms['uSunDir'] = { value: sunDir };
    if (flora) Object.assign(shader.uniforms, floraUniforms(flora));
    if (roam) { shader.uniforms['uRoamTime'] = roam; shader.uniforms['uRig'] = rigTexture(); }
    if (surfaces) shader.uniforms['uStorey'] = { value: surfaces };
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${roam ? ROAM_NORMAL : ''}`)
      .replace('#include <common>', `#include <common>
        ${surfaces ? 'varying vec3 vSurfP; varying vec3 vSurfN;' : ''}
        ${surfaces && weather ? 'uniform float uStorey;' : ''}
        ${roam ? ROAM_DECL : ''}
        ${flora ? FLORA_VERTEX_DECL : 'attribute float leafMask; attribute vec3 cardUv;'}
        attribute float leafShade;
        uniform float uCrownShade;
        attribute vec4 leafTint;
        varying vec3 vCard;
        varying float vDay;
        ${flora ? 'varying vec3 vInst;' : ''}
        ${day ? 'uniform vec3 uSunDir;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCard = cardUv;
        ${surfaces ? SURFACE_VERTEX : ''}
        ${surfaces && weather ? SURFACE_SEED : ''}
        ${flora ? FLORA_VERTEX : ''}
        ${roam ? ROAM_VERTEX : ''}`)
      .replace('#include <shadowmap_vertex>', !flora ? '#include <shadowmap_vertex>' : `
        // A swaying leaf looks its shadow up where it stands at rest, where the shadow map was drawn (it is
        // not drawn anew each frame): a crown's own shade sways with it, and does not stand still across it.
        #ifdef USE_SHADOWMAP
          vec4 swayedWorld = worldPosition;
          {
            vec4 rest = vec4(transformed - vec3(swayOff.x, 0.0, swayOff.y), 1.0);
            #ifdef USE_INSTANCING
              rest = instanceMatrix * rest;
            #endif
            worldPosition = modelMatrix * rest;
          }
        #endif
        #include <shadowmap_vertex>
        #ifdef USE_SHADOWMAP
          worldPosition = swayedWorld;
        #endif`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        ${flora ? FLORA_SEASON : 'vec3 leafNow = leafTint.rgb; float seasonGone = 0.0;'}
        #ifdef USE_INSTANCING_COLOR
          vColor.xyz = mix(color.xyz, leafNow, leafMask) * instanceColor.xyz * (1.0 - min(0.85, leafShade * uCrownShade));
          ${flora ? 'vInst = instanceColor.xyz;' : ''}
        #endif
        vDay = 1.0;
        ${day ? `#ifdef USE_INSTANCING
          // The sun's height over this prop's horizon (the globe is centered on the origin).
          vDay = smoothstep(-0.03, 0.08, dot(normalize((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz), uSunDir));
        #else
          // (Merged models, placed in the world: by where each vertex stands.)
          vDay = smoothstep(-0.03, 0.08, dot(normalize((modelMatrix * vec4(position, 1.0)).xyz), uSunDir));
        #endif` : ''}`);
    let frag = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vDay;
        varying vec3 vCard;
        ${flora ? 'varying float vBare; varying vec3 vInst;' : ''}
        ${surfaces ? `varying vec3 vSurfP; varying vec3 vSurfN; uniform float uStorey; ${SURFACE_FRAGMENT} ${weather ? WEATHER_FRAGMENT : ''}` : ''}
        ${flora ? `uniform float uImpostorRows; ${CARD_TEXEL} ${BARK_GLSL}` : ''}
        ${GRADE_GLSL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= vDay;
        reflectedLight.directSpecular *= vDay;`)
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          outgoingLight += diffuseColor.rgb * ${bounce.toFixed(3)} * vDay * smoothstep(-0.1, 0.4, dot(normal, directionalLights[0].direction));
          ${flora ? `// (Leaves seen against the sun glow with its light through them.)
          if (vCard.z > 0.5 && vCard.z < 1.5) outgoingLight += diffuseColor.rgb * vec3(1.0, 0.85, 0.45) * 0.7 * vDay * pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 2.0);` : ''}
        #else
          outgoingLight += diffuseColor.rgb * ${bounce.toFixed(3)} * vDay;
        #endif
        outgoingLight = grade(outgoingLight, ${saturation.toFixed(3)}) * 0.9;
        #include <opaque_fragment>`);
    // (A card's two sides share its outward normal, so light never falls
    // into the clump; a flat leaf's (vCard.z -1) share its normal up.)
    // (A textured animal, card mark 7: its skin from the animals' sheet.)
    if (smooth && !flora) frag = frag.replace('#include <color_fragment>', `#include <color_fragment>
        if (vCard.z > 6.5 && vCard.z < 7.5) diffuseColor.rgb *= texture2D(uAnimals, vCard.xy).rgb;`).replace('#include <common>', `#include <common>
        uniform sampler2D uAnimals;`);
    if (surfaces) frag = frag.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= ${weather ? 'weatherShade' : 'surfaceShade'}(diffuseColor.rgb, vSurfP, normalize(vSurfN));`);
    if (flora) frag = frag.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (abs(vCard.z) > 0.5) normal *= faceDirection;
        // (The turf is lit from above on both sides, as a farm's crops and the ground under it are: no card darker for the way it faces.)
        if (vCard.z > 5.5 && vCard.z < 6.5) normal = normalize(mat3(viewMatrix) * normalize(cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition));`);
    if (flora) frag = frag.replace('#include <color_fragment>', `#include <color_fragment>
        // (Wood, a trunk, a limb, a log: bark.)
        if (vBark.w < 0.5 && abs(vCard.z) < 0.5) diffuseColor.rgb *= barkShade(vBark.xyz);
        // A leaf card: its leaves cut out of it; seen edge-on it thins out
        // and goes (no hard edges).
        if (vCard.z > 7.5) {
          // A tree's far model: its picture on a card (impostorCards), its leaves in this tree's own colour
          // (the picture holds their light and shade, IMPOSTOR_GAIN of it), its wood as painted. A card
          // seen nearly edge-on thins away, pixel by pixel: the one lying flat from the side, the upright
          // ones from above.
          vec4 it = cardTexel(vCard);
          vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          float facing = abs(dot(fn, normalize(vViewPosition)));
          float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + 0.61);
          if (it.a < 0.4 || dn > smoothstep(0.1, 0.45, facing)) discard;
          // (Wood is brown in the picture, leaves grey: by how far its red stands over its blue.)
          float leafy = 1.0 - smoothstep(0.12, 0.28, (it.r - it.b) / max(it.r, 0.001));
          // (A bare crown: its leaves gone in clumps, as its near model's are.)
          if (leafy > 0.5 && vBare > 0.01 && fract(sin(dot(floor(vCard.xy * vec2(${IMPOSTOR_VIEWS * 14}.0, uImpostorRows * 14.0)), vec2(12.9898, 78.233))) * 43758.5453) < vBare) discard;
          diffuseColor.rgb = mix(it.rgb * vInst, diffuseColor.rgb * it.r, leafy) * ${(1 / IMPOSTOR_GAIN).toFixed(3)};
        } else if (vCard.z > 5.5) {
          // Turf: blades of grass that rise out of the ground they stand on.
          // Its foot is not drawn but thins away into the ground under it
          // (a blade's share of the pixels, and less toward the foot: taken
          // or left pixel by pixel), so no clump has an edge; its tips are
          // lighter and a little strawier than its foot.
          vec4 lt = texture2D(uBlades, vCard.xy);
          float keep = lt.a * smoothstep(0.0, 0.38, vCard.y) * 1.25;
          if (keep < 0.08 + 0.92 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;
          diffuseColor.rgb *= mix(vec3(1.12), vec3(1.75, 1.62, 1.15), smoothstep(0.1, 1.0, vCard.y));
        } else if (vCard.z > 0.5) {
          vec4 lt = cardTexel(vCard);
          vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          float facing = abs(dot(fn, normalize(vViewPosition)));
          // (Nearly edge-on, a crown's card is a sliver: gone.)
          if ((vCard.z < 1.5 && facing < 0.16) || lt.a < mix(0.97, 0.5, smoothstep(0.12, 0.4, facing)) || ${BARE_CUT('vBare')}) discard;
          diffuseColor.rgb *= lt.r;
          // (A spray's heart lies inside the crown, in its shade; its tips in the light.)
          if (vCard.z < 1.5) diffuseColor.rgb *= mix(0.62, 1.14, smoothstep(0.1, 0.95, length(vCard.xy - 0.5) * 2.0));
        }`);
    shader.fragmentShader = frag;
  };
  // Distinct programs per bounce, saturation and sun.
  mat.customProgramCacheKey = () => `prop-${bounce}-${saturation}-${day}-${!!flora}-${smooth}-${!!roam}-${surfaces ?? 0}-${weather}`;
  return mat;
}

// A geometry sharing a prop model's buffers, with its own per-instance leaf
// colors and walkers' circles (ROAM: 0, their small loop).
export function instanceGeometry(model: THREE.BufferGeometry, capacity: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(model.attributes)) g.setAttribute(name, attr);
  // (rgb, and how the plant answers the seasons: seasons.ts PLANT; none, not at all.)
  g.setAttribute('leafTint', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4));
  g.setAttribute('wander', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
  return g;
}

// A tree's far model, for when it is a few pixels tall: its crown as one
// solid octahedron (8 triangles) fitted to the leaves: as tall as they
// reach, widest at the height where they spread widest (low for a conifer,
// midway for a broadleaf), a little slimmer than their outline (cards let
// light through), darker underneath like the crown. The trunk is left out.
export function farGeometry(model: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = model.getAttribute('position'), mask = model.getAttribute('leafMask');
  let cx = 0, cz = 0, n = 0, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (mask.getX(i) < 0.5) continue;
    cx += pos.getX(i); cz += pos.getZ(i); n++;
    y0 = Math.min(y0, pos.getY(i)); y1 = Math.max(y1, pos.getY(i));
  }
  if (n === 0) { y0 = 0; y1 = 1; n = 1; }
  cx /= n; cz /= n;
  let rx = 0, rz = 0, spread = 0, ym = (y0 + y1) / 2;
  for (let i = 0; i < pos.count; i++) {
    if (mask.getX(i) < 0.5) continue;
    const dx = pos.getX(i) - cx, dz = pos.getZ(i) - cz, r = Math.hypot(dx, dz);
    rx = Math.max(rx, Math.abs(dx)); rz = Math.max(rz, Math.abs(dz));
    if (r > spread) { spread = r; ym = pos.getY(i); }
  }
  ym = Math.min(Math.max(ym, y0 + 0.15 * (y1 - y0)), y0 + 0.75 * (y1 - y0));
  const k = 0.85;
  const top = [cx, y1, cz], bot = [cx, y0, cz];
  const ring = [[cx + k * rx, ym, cz], [cx, ym, cz + k * rz], [cx - k * rx, ym, cz], [cx, ym, cz - k * rz]];
  const p: number[] = [], shade: number[] = [];
  for (let s = 0; s < 4; s++) {
    const a = ring[s]!, b = ring[(s + 1) % 4]!;
    p.push(...top, ...b, ...a); shade.push(0, 0, 0);
    p.push(...bot, ...a, ...b); shade.push(0.35, 0.15, 0.15);
  }
  const g = new THREE.BufferGeometry();
  const V = p.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(V * 3).fill(1), 3));
  g.setAttribute('leafMask', new THREE.Float32BufferAttribute(new Array(V).fill(1), 1));
  g.setAttribute('leafShade', new THREE.Float32BufferAttribute(shade, 1));
  g.setAttribute('cardUv', new THREE.Float32BufferAttribute(new Array(V * 3).fill(0), 3));
  g.computeVertexNormals();
  return g;
}

// ---------- trees far off: their own pictures ----------
//
// A tree's far model is the tree itself, drawn once into a sheet from
// above and from two sides (render.ts bakeImpostors, with the material
// below: the near model as it is drawn, leaf by leaf, its sprays' shade
// and its crown's underside, and darker the deeper into the crown a leaf
// lies: the shade a crown casts on itself, which a far model cannot work
// out), and shown on three cards: one lying flat in its crown, two upright
// and crossed. Six triangles, and from above or from the side what shows is
// the near model's own outline and pattern of light, so a tree that changes
// model changes nothing the eye can find.

// What a model is drawn into the sheet with. uAxis: toward the eye; a leaf uNear along it is in full light, one uFar in uDeep of it.
export function makeImpostorBakeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...cardTextures(), uAxis: { value: new THREE.Vector3(0, 1, 0) }, uNear: { value: 1 }, uFar: { value: 0 }, uDeep: { value: 0.5 }, uCrownShade: CROWN_TUNE },
    vertexShader: `
      attribute vec3 color; attribute float leafMask; attribute float leafShade; attribute vec3 cardUv;
      uniform vec3 uAxis; uniform float uNear; uniform float uFar; uniform float uCrownShade;
      varying vec3 vCol; varying vec3 vCard; varying float vLeaf; varying float vShade; varying float vDepth;
      void main() {
        vCol = color; vCard = cardUv; vLeaf = leafMask;
        vShade = 1.0 - min(0.85, leafShade * uCrownShade);
        vDepth = clamp((dot(position, uAxis) - uFar) / max(uNear - uFar, 1e-9), 0.0, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vCol; varying vec3 vCard; varying float vLeaf; varying float vShade; varying float vDepth;
      uniform float uDeep;
      ${CARD_TEXEL}
      void main() {
        float sh = vShade;
        if (vCard.z > 0.5) {
          vec4 lt = cardTexel(vCard);
          if (lt.a < 0.5) discard;
          sh *= lt.r;
          if (vCard.z < 1.5) sh *= mix(0.62, 1.14, smoothstep(0.1, 0.95, length(vCard.xy - 0.5) * 2.0));
        }
        sh *= mix(uDeep, 1.0, vDepth);
        gl_FragColor = vec4(mix(vCol, vec3(1.0), step(0.5, vLeaf)) * sh * ${IMPOSTOR_GAIN.toFixed(2)}, 1.0);
      }`,
  });
}

// Where a model is seen from for its pictures, and the cards that show them: its middle and reach across
// (cx, cz, r: a square that holds it however it is turned), its height, and its leaves' span of heights.
export interface ImpostorBox { cx: number; cz: number; r: number; top: number; lo: number; hi: number }
export function impostorBox(model: THREE.BufferGeometry): ImpostorBox {
  const pos = model.getAttribute('position'), mask = model.getAttribute('leafMask');
  model.computeBoundingBox();
  const b = model.boundingBox!, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
  let r = 1e-9, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    r = Math.max(r, Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz));
    if (mask.getX(i) > 0.5) { lo = Math.min(lo, pos.getY(i)); hi = Math.max(hi, pos.getY(i)); }
  }
  if (!(hi > lo)) { lo = 0; hi = b.max.y; }
  return { cx, cz, r, top: Math.max(b.max.y, 1e-9), lo, hi };
}
// A tree's far model: its three cards, each showing its square of the sheet (row `row` of `rows`).
export function impostorCards(box: ImpostorBox, row: number, rows: number): THREE.BufferGeometry {
  const { cx, cz, r, top, lo, hi } = box, yc = lo + 0.6 * (hi - lo), f = IMPOSTOR_FILL / 2;
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [];
  // (s, t: across and up a view, -1 to 1; `at`: where that is in the model; `n`: the card's light, a dome's over it.)
  const card = (view: number, at: (s: number, t: number) => [number, number, number], n: (s: number, t: number) => [number, number, number]) => {
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(...at(s, t));
      uv.push((view + 0.5 + s * f) / IMPOSTOR_VIEWS, (row + 0.5 + t * f) / rows, 8);
      const v = n(s, t), l = Math.hypot(...v) || 1;
      nrm.push(v[0] / l, v[1] / l, v[2] / l);
    }
  };
  card(0, (s, t) => [cx + s * r, yc, cz - t * r], (s, t) => [0.7 * s, 1, -0.7 * t]);
  card(1, (s, t) => [cx + s * r, (top / 2) * (1 + t), cz], (s, t) => [0.8 * s, 0.6 + 0.5 * t, 0]);
  card(2, (s, t) => [cx, (top / 2) * (1 + t), cz - s * r], (s, t) => [0, 0.6 + 0.5 * t, -0.8 * s]);
  const g = new THREE.BufferGeometry(), V = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(V * 3).fill(1), 3));
  g.setAttribute('leafMask', new THREE.Float32BufferAttribute(new Array(V).fill(1), 1));
  g.setAttribute('leafShade', new THREE.Float32BufferAttribute(new Array(V).fill(0), 1));
  g.setAttribute('cardUv', new THREE.Float32BufferAttribute(uv, 3));
  return g;
}
