// The opening's picture (main.ts): seen from space, in the wide frame of a film. A moon fills the foreground, dark,
// and sinks out of the frame as the view climbs over it; beyond it stands the world, a thin crescent lit from behind,
// and over the world's limb the sun rises, its glare spreading red across the dark. Three bodies in a line, and
// behind them the stars that do stand behind the sun on such a day (introStars.ts): fixed to the sun, as far things
// are, and rising with it as the view climbs. It runs to the game's theme (Strauss's Also sprach Zarathustra: FANFARES, seconds into our rendering
// of it). Drawn by a small shader on a canvas of its own, each pixel working out what it sees; the faces of the moon
// and the world from maps of them (MAPS), the rest from nothing.
// The fanfares' chords (seconds into public/music/strauss-zarathustra.m4a), and the long last chord's beginning and end.
import { INTRO_STARS } from './introStars.ts';

export const FANFARES = [28.6, 48, 67.4] as const, CLIMAX = [74.7, 90.2] as const, FILM_END = 108;

// The maps (public/intro): the moon and the world as they stood to this view at the full moon of 23 November 1999,
// 07:04 UT, the ecliptic's north up like the stars: the moon's far side, its northern part (all the frame ever
// holds of it); the world's face turned to the moon, its middle off Mexico's western coast, of which the lit crescent
// shows the north (its night is left dark). Made from NASA's maps (the Lunar Reconnaissance Orbiter's mosaic, the
// Blue Marble).
const MAPS = ['moon', 'earth-day'] as const, MAP_UNIFORM = ['uMoonMap', 'uDay'] as const;
const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
const FRAG = `precision highp float;
uniform vec2 uRes;
uniform float uMoon;  // the moon's upper limb (heights of the film's frame from its middle, up)
uniform float uWorld; // the world's upper limb
uniform float uSun;   // the sun's middle over the world's limb (under 0: behind it)
uniform float uGlow;  // the fanfares' glare, 0..1
uniform float uFade;  // all of it, 0 (black) .. 1
uniform float uSeed;
uniform sampler2D uMoonMap, uDay; // the moon's far side and the world's face, as seen from here (MAPS)
uniform float uMaps;                      // 0 until they are fetched, then 1
float hash(vec2 q) { vec3 k = fract(vec3(q.xyx) * 0.1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
float noise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 x) { float t = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { t += a * noise(x); x = x * 2.03 + 7.1; a *= 0.5; } return t / 0.9375; }
void main() {
  // (The film's frame: 2.2 wide to 1 tall, black above and below it on a taller screen.)
  float tall = min(uRes.y, uRes.x / 2.2);
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / (0.5 * tall);
  if (abs(p.y) > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  const float RW = 0.57, RM = 2.7, RS = 0.125;
  const vec4 MOON_MAP = vec4(-0.84, 0.33, 0.84, 1.0); // (the part of the moon's disc its map holds: left, bottom, right, top)
  vec2 cw = vec2(0.0, uWorld - RW), cs = vec2(0.0, uWorld + uSun), cm = vec2(0.0, uMoon - RM);
  float dw = length(p - cw), ds = length(p - cs), dm = length(p - cm);
  float inWorld = 1.0 - smoothstep(RW - 0.0025, RW + 0.0025, dw), inMoon = 1.0 - smoothstep(RM - 0.003, RM + 0.003, dm);
  // (How much of the sun's disc stands over the world's limb, and so how strong its light is.)
  float up = clamp((uSun + RS) / (2.0 * RS), 0.0, 1.0), power = up * (0.72 + 0.55 * uGlow);
  // (The stars are drawn before this, under it: 'hid' is how much of them this pixel covers.)
  float disc = smoothstep(RS, RS * 0.9, ds);
  float hid = 1.0 - (1.0 - disc) * (1.0 - inWorld) * (1.0 - inMoon);
  // The sun's disc: white, a pink edge.
  vec3 col = vec3(0.0);
  col = mix(col, mix(vec3(1.0, 0.5, 0.46), vec3(1.0, 0.975, 0.94), smoothstep(RS, RS * 0.55, ds)) * (1.0 + 0.5 * uGlow), disc);
  // The world: a sphere lit from behind and above, so a crescent along its upper limb, wider as the sun climbs; its
  // lit ground mottled (cloud and land), the air over its limb blue.
  vec2 w = (p - cw) / RW;
  vec3 n = vec3(w, sqrt(max(0.0, 1.0 - dot(w, w))));
  float lift = clamp((uSun + 0.14) / 0.3, 0.0, 1.0), seen = smoothstep(-0.2, -0.1, uSun);
  float lit = max(dot(n, normalize(vec3(0.0, 0.34 + 0.5 * lift, -1.0))), 0.0);
  // (Its face, seen almost edge on at the crescent: seas dark and blue, land lighter, and over both the clouds,
  // white, in drawn-out bands and curls.)
  vec2 e = vec2(n.x, n.z) * vec2(5.0, 7.0);
  vec2 curl = vec2(fbm(e * 0.7 + 4.0), fbm(e * 0.7 + 19.0)) - 0.5;
  float cloud = smoothstep(0.42, 0.72, fbm((e + 2.2 * curl) * vec2(1.0, 2.2) + 8.0) + 0.12 * sin(n.z * 9.0 + 3.0 * curl.x));
  float land = smoothstep(0.5, 0.6, fbm(e * 0.55 + 31.0));
  vec2 wAt = w * 0.5 + 0.5;
  vec3 day = texture2D(uDay, wAt).rgb;
  day = mix(vec3(dot(day, vec3(0.3, 0.5, 0.2))), day, 0.6) * 1.7 + vec3(0.04, 0.08, 0.13);
  vec3 face = mix(mix(mix(vec3(0.3, 0.42, 0.62), vec3(0.6, 0.56, 0.46), land), day, uMaps), vec3(1.05), cloud);
  vec3 ground = mix(vec3(0.78, 0.82, 0.9), vec3(1.0, 0.86, 0.78), exp(-ds * 3.2)) * face * (0.92 + 0.16 * fbm(w * 22.0 + 3.0));
  vec3 world = ground * pow(lit, 0.8) * 2.1 * seen + vec3(0.003, 0.004, 0.008);
  col = mix(col, world, inWorld);
  float top = max((p.y - cw.y) / max(dw, 0.0001), 0.0);
  col += vec3(0.5, 0.6, 0.9) * 0.3 * exp(-max(dw - RW, 0.0) * 60.0) * (1.0 - inWorld) * top * top * seen * (0.4 + 0.6 * up);
  // The sun's glare, over all of it: tight and white at the disc, red further out, a dull red far across the frame.
  float r = ds / RS;
  vec3 glare = vec3(1.0, 0.92, 0.86) * exp(-r * r * 0.5) * 1.1 + vec3(1.0, 0.3, 0.28) * exp(-r * 0.85) * 0.95 + vec3(0.6, 0.14, 0.12) * exp(-r * 0.27) * 0.22;
  col += glare * power * mix(1.0, 0.42, inWorld);
  // (And its ghost in the lens: a faint red patch across the middle of the frame from it.)
  col += vec3(0.5, 0.09, 0.07) * exp(-dot(p - vec2(0.0, -0.55 * cs.y - 0.16), p - vec2(0.0, -0.55 * cs.y - 0.16)) * 26.0) * 0.07 * power;
  // The moon, in front of it all: its far side, dark, its craters and rays only just seen, a little lighter toward its limb.
  if (inMoon > 0.0) {
    vec2 q = (p - cm) / RM;
    // (Before its map is here: seas of chance.)
    vec2 m = (p - cm) * 1.1;
    float shade = 0.35 + 1.0 * smoothstep(0.25, 0.8, fbm(m + 11.0) * 0.6 + fbm(m * 2.6 + 30.0) * 0.4);
    if (uMaps > 0.0) {
      float lum = dot(texture2D(uMoonMap, (q - MOON_MAP.xy) / (MOON_MAP.zw - MOON_MAP.xy)).rgb, vec3(0.3, 0.5, 0.2));
      shade = mix(shade, 0.12 + 3.0 * lum * lum, uMaps);
    }
    vec3 moon = vec3(0.02, 0.032, 0.056) * shade + vec3(0.008, 0.014, 0.028) * smoothstep(RM - 0.35, RM, dm);
    col = mix(col, moon + glare * power * 0.06, inMoon);
  }
  // (The film itself: darker to its corners, a grain.)
  col *= 1.0 - 0.22 * dot(p * vec2(0.42, 0.8), p * vec2(0.42, 0.8));
  col += (hash(gl_FragCoord.xy + uSeed) - 0.5) * 0.022;
  gl_FragColor = vec4(max(col, 0.0) * uFade, hid);
}`;
// The stars: points, each at its place from the sun's middle, as bright and as wide as its magnitude, in its colour.
const STAR_VERT = `attribute vec4 s; // right, up (the film's units, from the sun); magnitude; colour (B-V)
uniform vec2 uRes;
uniform vec2 uSunAt;
uniform float uDpr;
varying vec3 vCol;
void main() {
  float tall = min(uRes.y, uRes.x / 2.2);
  vec2 p = s.xy + uSunAt;
  float flux = pow(10.0, -0.4 * (s.z - 6.0));
  float size = uDpr * (1.5 + 1.1 * clamp(log(flux) / 2.3, 0.0, 2.0));
  float t = clamp((s.w + 0.3) / 1.9, 0.0, 1.0);
  vec3 tint = t < 0.4 ? mix(vec3(0.72, 0.8, 1.0), vec3(1.0, 0.98, 0.95), t / 0.4) : mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.76, 0.52), (t - 0.4) / 0.6);
  vCol = tint * min(1.0, 0.6 * pow(flux, 0.36)) * (1.0 - 0.22 * dot(p * vec2(0.42, 0.8), p * vec2(0.42, 0.8)));
  gl_Position = vec4(p * tall / uRes, 0.0, 1.0);
  gl_PointSize = size * 2.0;
}`;
const STAR_FRAG = `precision mediump float;
uniform float uFade;
varying vec3 vCol;
void main() {
  vec2 d = (gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vCol * exp(-dot(d, d) * 4.5) * uFade, 1.0);
}`;

export interface IntroFilm {
  /** The picture `t` seconds into the theme (under 0: before it, the stars alone). */
  at(t: number): void;
}

const ramp = (a: number, b: number, x: number): number => Math.min(1, Math.max(0, (x - a) / (b - a)));
const ease = (x: number): number => x * x * (3 - 2 * x);
// The sun's height over the world's limb through the piece: a sliver as the moon uncovers it, climbing; clear of the
// limb at the third fanfare, and a little on.
const SUN: readonly (readonly [number, number])[] = [[0, -0.11], [FANFARES[0], -0.045], [FANFARES[1], 0.03], [FANFARES[2] - 0.5, 0.1], [FANFARES[2] + 4, 0.136], [FILM_END, 0.18]];
function sunAt(t: number): number {
  if (t <= SUN[0]![0]) return SUN[0]![1];
  for (let i = 1; i < SUN.length; i++) if (t <= SUN[i]![0]) return SUN[i - 1]![1] + (SUN[i]![1] - SUN[i - 1]![1]) * ease(ramp(SUN[i - 1]![0], SUN[i]![0], t));
  return SUN[SUN.length - 1]![1];
}
// (The view climbing: the moon sinking out of the frame, the world settling a little lower in it.)
const moonAt = (t: number): number => 0.66 + (-1.32 - 0.66) * ease(ease(ramp(0.5, 31.5, t)));
const worldAt = (t: number): number => 0.44 + (0.26 - 0.44) * ease(ramp(2, 36, t));

/** The opening's picture on a canvas put into `host` (which it fills). */
export function mountIntroFilm(host: HTMLElement): IntroFilm {
  const canvas = document.createElement('canvas');
  host.append(canvas);
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return { at: () => undefined };
  const shader = (type: number, src: string): WebGLShader => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const program = (vert: string, frag: string): WebGLProgram | null => {
    const pr = gl.createProgram()!;
    gl.attachShader(pr, shader(gl.VERTEX_SHADER, vert)); gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(pr);
    return gl.getProgramParameter(pr, gl.LINK_STATUS) ? pr : null;
  };
  const prog = program(VERT, FRAG), starProg = program(STAR_VERT, STAR_FRAG);
  if (!prog || !starProg) return { at: () => undefined };
  const quad = gl.createBuffer(), stars = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, stars);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(INTRO_STARS.map((v, i) => (i % 4 < 2 ? v / 1000 : v / 10))), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p'), starAt = gl.getAttribLocation(starProg, 's');
  gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(at); gl.enableVertexAttribArray(starAt);
  const u = (name: string) => gl.getUniformLocation(prog, name), us = (name: string) => gl.getUniformLocation(starProg, name);
  gl.enable(gl.BLEND);
  // The maps, fetched while the first screen waits for its key: the picture does without them until both are here.
  let mapsAt: number | null = null, got = 0;
  gl.useProgram(prog);
  MAPS.forEach((name, i) => {
    const img = new Image();
    img.onload = () => {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (++got === MAPS.length) mapsAt = performance.now();
    };
    img.src = `${import.meta.env.BASE_URL}intro/${name}.webp`;
    gl.uniform1i(u(MAP_UNIFORM[i]!), i);
  });
  return {
    at(t) {
      if (!canvas.isConnected || canvas.clientWidth === 0) return;
      const k = Math.min(devicePixelRatio, 2), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      // (A fanfare's glare: up in a moment, down over some seconds; the last chord's, up and held.)
      let glow = 0.85 * ease(ramp(CLIMAX[0], CLIMAX[1], t));
      for (const f of FANFARES) if (t >= f - 0.15) glow = Math.max(glow, ramp(f - 0.15, f + 0.1, t) * Math.exp(-Math.max(0, t - f) / 3.2));
      const fade = 1 - ease(ramp(FILM_END - 3.5, FILM_END - 0.5, t));
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      // The stars first, each adding its light; then the picture over them, hiding them where a body stands.
      gl.useProgram(starProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, stars); gl.vertexAttribPointer(starAt, 4, gl.FLOAT, false, 0, 0);
      gl.uniform2f(us('uRes'), w, h); gl.uniform2f(us('uSunAt'), 0, worldAt(t) + sunAt(t)); gl.uniform1f(us('uDpr'), k); gl.uniform1f(us('uFade'), fade);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, INTRO_STARS.length / 4);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(u('uRes'), w, h);
      gl.uniform1f(u('uMoon'), moonAt(t));
      gl.uniform1f(u('uWorld'), worldAt(t));
      gl.uniform1f(u('uSun'), sunAt(t));
      gl.uniform1f(u('uGlow'), glow);
      gl.uniform1f(u('uSeed'), Math.floor(performance.now() / 70) % 89);
      gl.uniform1f(u('uFade'), fade);
      gl.uniform1f(u('uMaps'), mapsAt === null ? 0 : ease(ramp(0, 800, performance.now() - mapsAt)));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
