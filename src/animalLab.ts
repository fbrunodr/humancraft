// The animals' page (dev tool, /animals.html): a boned animal close up. Wandering as the countryside's do
// (the same model and material: a herd on open ground, a grid under it to see whether a standing foot
// slides), or one of its clips alone, turning over in place (worked out here, bone by bone: animalRig.ts).

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { creature, CREATURE_SCALE, type Species } from './creatures.ts';
import { rigPose, strideOf, type Rig } from './animalRig.ts';
import { makePropMaterial, makeRoamDepthMaterial, instanceGeometry } from './propMaterial.ts';
import { ruralGeometry } from './rural/models.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfe3e6);
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
camera.position.set(9, 5, 11);
const orbit = new OrbitControls(camera, canvas);
orbit.target.set(0, 0.9, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f78, 1.5));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
sun.position.set(6, 12, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 40 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8fa867, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(60, 120, 0x5d7040, 0x7d9558);
grid.position.y = 0.002;
scene.add(grid);

const clock = { value: 0 };
const roamMat = makePropMaterial(0.25, 0.85, undefined, undefined, true, clock), stillMat = makePropMaterial(0.25, 0.85, undefined, undefined, true);
const roamDepth = makeRoamDepthMaterial(clock);
const SPECIES: Species[] = ['wildHorse', 'horse', 'cow', 'pied', 'ox', 'sheep', 'mouflon', 'deer', 'stag', 'elephant', 'fox'];
const state = { species: 'wildHorse' as Species, mode: 'wander' as 'wander' | 'walk' | 'graze' | 'look', slow: false, herd: 3, at: null as number | null };
let shown: THREE.Object3D | null = null, step: ((t: number) => void) | null = null;

function build(): void {
  if (shown) scene.remove(shown);
  step = null;
  if (state.mode === 'wander') {
    // (As the game draws it: the countryside's model, instanced, its wanders the material's.)
    const model = ruralGeometry(`rural|${state.species}`), geo = instanceGeometry(model, state.herd);
    const mesh = new THREE.InstancedMesh(geo, roamMat, state.herd), k = 1 / CREATURE_SCALE, m = new THREE.Matrix4();
    const tint = geo.getAttribute('leafTint') as THREE.InstancedBufferAttribute, wander = geo.getAttribute('wander') as THREE.InstancedBufferAttribute;
    for (let i = 0; i < state.herd; i++) {
      const a = i * 2.4, r = state.herd === 1 ? 0 : 3 + 1.5 * Math.sqrt(i);
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(r * Math.cos(a), 0, r * Math.sin(a)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7), new THREE.Vector3(k, k, k)));
      mesh.setColorAt(i, new THREE.Color(0xffffff));
      tint.setXYZW(i, 0.5, 0.36, 0.22, 0);
      wander.setX(i, 6 / k);
    }
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.customDepthMaterial = roamDepth;
    shown = mesh;
  } else {
    const g = creature(state.species)[0]!, rig = g.userData['bones'] as Rig | undefined, packed = (g.userData['rig'] as { gait: Float32Array } | undefined)?.gait;
    const mesh = new THREE.Mesh(g, stillMat);
    mesh.castShadow = true;
    shown = mesh;
    if (rig && packed) {
      const rest = (g.getAttribute('position') as THREE.BufferAttribute).clone(), pos = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
      const mode = state.mode, stride = strideOf(rig), period = mode === 'walk' ? 1.25 : 9;
      step = (t) => {
        const u = (t / period) % 1, S = rigPose(rig, mode, u);
        for (let i = 0; i < pos.count; i++) {
          const x = packed[i * 2]! % 1024, b1 = Math.floor(x / 32), b0 = x - 32 * b1, w = (packed[i * 2 + 1]! - 2) / 0.996;
          v.fromBufferAttribute(rest, i);
          a.copy(v).applyMatrix4(S[b0]!); b.copy(v).applyMatrix4(S[b1]!);
          pos.setXYZ(i, a.x * w + b.x * (1 - w), a.y * w + b.y * (1 - w), a.z * w + b.z * (1 - w));
        }
        pos.needsUpdate = true;
        g.computeVertexNormals();
        // (Walking, the ground goes by under it at its pace: a standing foot should keep its square.)
        grid.position.x = mode === 'walk' ? -((t / period) * stride) % 0.5 : 0;
      };
    }
  }
  scene.add(shown);
}

const sel = document.querySelector<HTMLSelectElement>('#species')!;
for (const s of SPECIES) sel.add(new Option(s, s));
sel.addEventListener('change', () => { state.species = sel.value as Species; build(); });
const buttons = [...document.querySelectorAll<HTMLButtonElement>('button[data-mode]')];
const setMode = (m: typeof state.mode) => { state.mode = m; buttons.forEach((b) => b.classList.toggle('active', b.dataset['mode'] === m)); build(); };
buttons.forEach((b) => b.addEventListener('click', () => setMode(b.dataset['mode'] as typeof state.mode)));
const slow = document.querySelector<HTMLButtonElement>('#slow')!;
slow.addEventListener('click', () => { state.slow = !state.slow; slow.classList.toggle('active', state.slow); });
document.querySelector<HTMLInputElement>('#herd')!.addEventListener('input', (e) => { state.herd = +(e.target as HTMLInputElement).value; build(); });
build();

let last = performance.now();
function frame(now: number): void {
  const dt = (now - last) / 1000;
  last = now;
  if (state.at === null) clock.value += dt * (state.slow ? 0.25 : 1);
  else clock.value = state.at;
  const w = innerWidth, h = innerHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  step?.(clock.value);
  grid.position.x = step ? grid.position.x : 0;
  orbit.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// (Dev: a mode, a fixed time, a view: for stills.)
(window as unknown as { __animals: unknown }).__animals = {
  species: (sp: Species) => { state.species = sp; sel.value = sp; build(); }, mode: setMode, at: (t: number | null) => { state.at = t; }, herd: (n: number) => { state.herd = n; build(); },
  cam: (x: number, y: number, z: number, tx = 0, ty = 0.9, tz = 0) => { camera.position.set(x, y, z); orbit.target.set(tx, ty, tz); },
};
