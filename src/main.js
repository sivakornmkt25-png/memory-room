import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { load, save } from './store.js';
import { createUI } from './ui.js';
import { makeCharacter } from './character.js';
import { makeCat } from './cat.js';
import { createSfx, createParticles, heartShape } from './fx.js';
import { createHeartGame } from './games/hearts.js';
import { matchGameView } from './games/match.js';
import './style.css';

const V3 = THREE.Vector3;
const { lerp, clamp } = THREE.MathUtils;
const state = load();

// phones and tablets: lighter rendering so it stays smooth and cool
const isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
document.documentElement.classList.toggle('touch', isTouch);

// ---------- renderer, scene, camera, glow ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#231b24');
scene.fog = new THREE.Fog('#231b24', 18, 32);
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 100);

const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: isTouch ? 2 : 4 }),
);
composer.setPixelRatio(renderer.getPixelRatio());
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.4, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- lights ----------
const hemi = new THREE.HemisphereLight('#ffe9d2', '#5a4a5e', 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffd9a8', 2.1);
sun.position.set(5, 9, 6);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
sun.shadow.normalBias = 0.03;
scene.add(sun);

// ---------- helpers ----------
function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: o.rough ?? 0.85,
    metalness: o.metal ?? 0,
    map: o.map ?? null,
    emissive: o.emissive ?? '#000000',
    emissiveIntensity: o.ei ?? 1,
    flatShading: o.flat ?? false,
    transparent: o.opacity != null,
    opacity: o.opacity ?? 1,
  });
}
function add(geo, material, x, y, z, parent = scene, o = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = o.cast ?? true;
  m.receiveShadow = o.receive ?? true;
  parent.add(m);
  return m;
}
// y is the bottom of the box; edges are softly rounded unless round: false
function box(w, h, d, color, x, y, z, o = {}) {
  const material = color instanceof THREE.Material ? color : mat(color, o);
  const r = Math.min(0.03, Math.min(w, h, d) * 0.3);
  const geo = o.round === false || r < 0.006 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, r);
  return add(geo, material, x, y + h / 2, z, o.parent ?? scene, o);
}
function cyl(rt, rb, h, color, x, y, z, o = {}) {
  const material = color instanceof THREE.Material ? color : mat(color, o);
  return add(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 24), material, x, y + h / 2, z, o.parent ?? scene, o);
}
const colliders = [];
const collide = (minX, maxX, minZ, maxZ) => colliders.push({ minX, maxX, minZ, maxZ });
const isFree = (x, z, pad) => colliders.every((c) => x < c.minX - pad || x > c.maxX + pad || z < c.minZ - pad || z > c.maxZ + pad);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- the room ----------
const floorTex = canvasTexture(512, 512, (g) => {
  const tones = ['#b07f55', '#a97850', '#b88a5f', '#a5744c'];
  const ph = 64;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = tones[i % 4];
    g.fillRect(0, i * ph, 512, ph);
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(80,50,30,${Math.random() * 0.08})`;
      g.fillRect(Math.random() * 512, i * ph + Math.random() * ph, 40 + Math.random() * 120, 1);
    }
    g.fillStyle = 'rgba(60,35,20,.35)';
    g.fillRect(0, i * ph, 512, 2);
    const off = (i * 173) % 512;
    g.fillRect(off, i * ph, 2, ph);
    g.fillRect((off + 256) % 512, i * ph, 2, ph);
  }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(3, 3);
box(10, 0.2, 8, mat('#ffffff', { map: floorTex, rough: 0.7 }), 0, -0.2, 0, { cast: false, round: false });

const wallMat = mat('#efdcc6');
box(10.4, 3.2, 0.2, wallMat, 0, 0, -4.1, { cast: false, round: false });
box(0.2, 3.2, 8.2, wallMat, -5.1, 0, 0, { cast: false, round: false });
box(0.2, 3.2, 8.2, wallMat, 5.1, 0, 0, { cast: false, round: false });
box(10, 1.0, 0.03, '#e4ccb2', 0, 0, -3.985, { cast: false, round: false });
box(0.03, 1.0, 8, '#e4ccb2', -4.985, 0, 0, { cast: false, round: false });
box(0.03, 1.0, 8, '#e4ccb2', 4.985, 0, 0, { cast: false, round: false });
box(10, 0.04, 0.05, '#d4b996', 0, 1.0, -3.97, { cast: false });

// window: dusk sky by day, stars by night
const daySky = canvasTexture(256, 192, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#7d6aa8');
  grd.addColorStop(0.55, '#f0a487');
  grd.addColorStop(1, '#f8d39a');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff1cf';
  g.beginPath();
  g.arc(w * 0.68, h * 0.72, 22, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,240,230,.55)';
  [[40, 50, 60], [150, 36, 80], [90, 96, 50]].forEach(([x, y, cw]) => {
    g.beginPath();
    g.ellipse(x, y, cw / 2, 8, 0, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = '#5b4a6e';
  g.fillRect(0, h - 22, w, 22);
});
const nightSky = canvasTexture(256, 192, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#141530');
  grd.addColorStop(1, '#3a3266');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff6dc';
  for (let i = 0; i < 70; i++) {
    g.globalAlpha = 0.4 + Math.random() * 0.6;
    g.beginPath();
    g.arc(Math.random() * w, Math.random() * (h - 30), Math.random() * 1.4 + 0.3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.beginPath();
  g.arc(w * 0.3, h * 0.3, 18, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1d1c3d';
  g.beginPath();
  g.arc(w * 0.3 + 8, h * 0.3 - 5, 16, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#231f45';
  g.fillRect(0, h - 22, w, 22);
});
box(1.7, 1.25, 0.08, '#8a6446', -3.6, 1.35, -3.97, { cast: false });
const paneMat = new THREE.MeshBasicMaterial({ map: daySky });
const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.05), paneMat);
pane.position.set(-3.6, 1.975, -3.92);
scene.add(pane);
box(0.05, 1.05, 0.03, '#8a6446', -3.6, 1.45, -3.9, { cast: false });
box(1.5, 0.05, 0.03, '#8a6446', -3.6, 1.95, -3.9, { cast: false });
box(1.9, 0.06, 0.22, '#8a6446', -3.6, 1.3, -3.88, { cast: false });
// curtains + rod
cyl(0.02, 0.02, 2.3, '#8a6446', -3.6, 2.68, -3.86, { cast: false }).rotation.z = Math.PI / 2;
[-4.55, -2.65].forEach((x) => {
  for (let k = 0; k < 3; k++) cyl(0.07, 0.09, 1.55, '#f3b8b0', x - 0.1 + k * 0.1, 1.15, -3.84 + (k % 2) * 0.03, { cast: false, seg: 12 });
});
const windowGlow = new THREE.PointLight('#ffb27a', 4, 5.5, 2);
windowGlow.position.set(-3.6, 2.0, -3.2);
scene.add(windowGlow);

// bed
box(2.2, 0.42, 3.2, '#8a6446', -3.75, 0, -2.4);
box(2.2, 1.15, 0.14, '#7a5636', -3.75, 0, -3.93);
box(2.04, 0.24, 3.0, '#fbf6ee', -3.75, 0.42, -2.42);
box(1.4, 0.18, 0.55, '#fffaf2', -3.75, 0.66, -3.5);
box(2.1, 0.12, 1.95, '#e3a29b', -3.75, 0.63, -1.82);
box(2.1, 0.1, 0.25, '#f3c8bd', -3.75, 0.66, -2.84);
// a plush bear on the pillow
const bear = mat('#c99a6e');
add(new THREE.SphereGeometry(0.13, 16, 12), bear, -3.2, 0.95, -3.45);
add(new THREE.SphereGeometry(0.11, 16, 12), bear, -3.2, 1.15, -3.45);
[-1, 1].forEach((s) => add(new THREE.SphereGeometry(0.045, 10, 8), bear, -3.2 + s * 0.08, 1.24, -3.47));
add(new THREE.SphereGeometry(0.04, 10, 8), mat('#f3e1cf'), -3.2, 1.12, -3.35);
collide(-4.85, -2.65, -3.95, -0.8);

// nightstand + music box
box(0.6, 0.55, 0.5, '#9b7151', -2.25, 0, -3.65);
const musicBox = new THREE.Group();
musicBox.position.set(-2.25, 0.55, -3.62);
scene.add(musicBox);
box(0.28, 0.14, 0.2, '#c96f5a', 0, 0, 0, { parent: musicBox });
box(0.3, 0.02, 0.22, '#e6b35a', 0, 0.0, 0, { parent: musicBox, metal: 0.5, rough: 0.4 });
const lidPivot = new THREE.Group();
lidPivot.position.set(0, 0.14, -0.1);
musicBox.add(lidPivot);
box(0.28, 0.05, 0.2, '#c96f5a', 0, 0, 0.1, { parent: lidPivot });
const dancer = add(new THREE.ExtrudeGeometry(heartShape(), { depth: 0.1, bevelEnabled: false }), mat('#ffb3c1', { emissive: '#ff8fa3', ei: 0.4 }), 0, 0.2, 0, musicBox);
dancer.scale.setScalar(0.12);
dancer.geometry.center();
dancer.visible = false;
cyl(0.012, 0.012, 0.08, '#e6b35a', 0.15, 0.05, 0, { parent: musicBox, metal: 0.6 }).rotation.z = Math.PI / 2;
collide(-2.55, -1.95, -3.9, -3.4);

// desk, chair, lamp, laptop
const wood = mat('#9b7151', { rough: 0.7 });
box(2.0, 0.07, 0.9, wood, 3.65, 0.72, -3.45);
[[2.72, -3.85], [4.58, -3.85], [2.72, -3.05], [4.58, -3.05]].forEach(([x, z]) => box(0.07, 0.72, 0.07, wood, x, 0, z));
box(0.25, 0.08, 0.32, '#5f7fa6', 4.25, 0.79, -3.55);
box(0.22, 0.06, 0.3, '#d98c6f', 4.26, 0.87, -3.55);
cyl(0.06, 0.06, 0.12, '#fbf6ee', 4.45, 0.79, -3.1);
cyl(0.11, 0.13, 0.03, '#4a3a33', 3.85, 0.79, -3.75);
cyl(0.015, 0.015, 0.48, '#4a3a33', 3.85, 0.82, -3.75);
const shadeMat = new THREE.MeshStandardMaterial({ color: '#ffe2b5', emissive: '#ffbe73', emissiveIntensity: 0.5, side: THREE.DoubleSide });
add(new THREE.CylinderGeometry(0.1, 0.2, 0.22, 24, 1, true), shadeMat, 3.85, 1.38, -3.75, scene, { cast: false });
const lamp = new THREE.PointLight('#ffbe73', 2.2, 7, 2);
lamp.position.set(3.85, 1.3, -3.65);
scene.add(lamp);

const laptop = new THREE.Group();
laptop.position.set(3.15, 0.79, -3.4);
scene.add(laptop);
const laptopMeshes = [box(0.5, 0.025, 0.34, '#d9d4cf', 0, 0, 0, { parent: laptop, metal: 0.3, rough: 0.4 })];
const screenPivot = new THREE.Group();
screenPivot.position.set(0, 0.025, -0.16);
screenPivot.rotation.x = -0.28;
laptop.add(screenPivot);
laptopMeshes.push(box(0.5, 0.33, 0.02, '#d9d4cf', 0, 0, 0, { parent: screenPivot, metal: 0.3, rough: 0.4 }));
const screenTex = canvasTexture(256, 168, (g, w, h) => {
  g.fillStyle = '#fbe3dc';
  g.fillRect(0, 0, w, h);
  const cols = ['#e8606a', '#f2c14e', '#8f7bc4', '#7fa6c9'];
  for (let i = 0; i < 8; i++) {
    const x = 26 + (i % 4) * 54, y = 30 + Math.floor(i / 4) * 64;
    g.fillStyle = i % 3 === 0 ? '#fff' : cols[i % 4];
    g.beginPath();
    g.roundRect(x, y, 42, 52, 8);
    g.fill();
  }
});
laptopMeshes.push(add(new THREE.PlaneGeometry(0.44, 0.28), new THREE.MeshBasicMaterial({ map: screenTex }), 0, 0.165, 0.011, screenPivot, { cast: false }));
box(0.5, 0.06, 0.5, '#b4876a', 3.6, 0.45, -2.6);
[[3.38, -2.82], [3.82, -2.82], [3.38, -2.38], [3.82, -2.38]].forEach(([x, z]) => box(0.05, 0.45, 0.05, '#8a6446', x, 0, z));
box(0.5, 0.5, 0.05, '#b4876a', 3.6, 0.51, -2.36);
collide(2.65, 4.65, -3.95, -2.95);
collide(3.32, 3.88, -2.9, -2.3);

// bookshelf
const shelfWood = mat('#8a6446');
box(0.05, 2.2, 1.6, shelfWood, 4.97, 0, 0.6);
box(0.42, 2.2, 0.05, shelfWood, 4.78, 0, -0.2);
box(0.42, 2.2, 0.05, shelfWood, 4.78, 0, 1.4);
const bookColors = ['#c4554d', '#5f7fa6', '#e2b25c', '#7c9a6e', '#d98c6f', '#6b5a8e', '#f0e0c8'];
[0, 0.55, 1.1, 1.65, 2.16].forEach((y, row) => {
  box(0.42, 0.04, 1.6, shelfWood, 4.78, y, 0.6);
  if (row === 4) return;
  let z = -0.14;
  while (z < 1.25) {
    const w = 0.05 + Math.random() * 0.06;
    const h = 0.28 + Math.random() * 0.16;
    if (Math.random() > 0.12) box(0.28, h, w, bookColors[Math.floor(Math.random() * bookColors.length)], 4.82, y + 0.04, z + w / 2);
    z += w + 0.01;
  }
});
collide(4.55, 5, -0.25, 1.45);

// standing mirror (wardrobe)
const mirror = new THREE.Group();
mirror.position.set(4.9, 0, -1.5);
mirror.rotation.y = -Math.PI / 2;
scene.add(mirror);
const mirrorMeshes = [box(0.72, 1.6, 0.07, '#d8b277', 0, 0, 0, { parent: mirror, metal: 0.45, rough: 0.35 })];
const glassTex = canvasTexture(128, 256, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, '#dfeefa');
  grd.addColorStop(1, '#b9d2e8');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.beginPath();
  g.moveTo(20, 0); g.lineTo(55, 0); g.lineTo(0, 110); g.lineTo(0, 40);
  g.fill();
  g.beginPath();
  g.moveTo(80, 0); g.lineTo(92, 0); g.lineTo(0, 190); g.lineTo(0, 165);
  g.fill();
});
mirrorMeshes.push(add(new THREE.PlaneGeometry(0.6, 1.46), mat('#ffffff', { map: glassTex, rough: 0.15, metal: 0.2 }), 0, 0.8, 0.04, mirror, { cast: false }));
collide(4.6, 5, -1.9, -1.1);

// rug
cyl(1.8, 1.8, 0.02, '#c7705c', 0, 0, 0.6, { cast: false, seg: 64 });
cyl(1.45, 1.45, 0.025, '#e6a585', 0, 0, 0.6, { cast: false, seg: 64 });
cyl(1.0, 1.0, 0.03, '#c7705c', 0, 0, 0.6, { cast: false, seg: 64 });

// plants
function plant(x, z, s = 1) {
  cyl(0.24 * s, 0.18 * s, 0.42 * s, '#c98b6b', x, 0, z);
  const leaf = mat('#6f9a63', { flat: true, rough: 0.9 });
  [[0, 0.62, 0, 0.3], [0.16, 0.82, 0.05, 0.24], [-0.14, 0.86, -0.06, 0.22], [0.02, 1.05, 0.02, 0.2]].forEach(([dx, y, dz, r]) =>
    add(new THREE.IcosahedronGeometry(r * s, 0), leaf, x + dx * s, y * s, z + dz * s),
  );
  collide(x - 0.3 * s, x + 0.3 * s, z - 0.3 * s, z + 0.3 * s);
}
plant(-4.45, 3.3, 1.1);
plant(4.4, 2.5, 1.0);
plant(-1.6, -3.65, 0.55);

// heart jar on a little round table: starts the catch-the-hearts game
cyl(0.36, 0.36, 0.045, '#9b7151', 2.4, 0.56, 3.0);
cyl(0.04, 0.04, 0.56, '#8a6446', 2.4, 0, 3.0);
cyl(0.2, 0.22, 0.03, '#8a6446', 2.4, 0, 3.0);
const jarMeshes = [
  cyl(0.15, 0.14, 0.3, mat('#eaf4ff', { rough: 0.1, opacity: 0.35 }), 2.4, 0.605, 3.0, { cast: false }),
  cyl(0.16, 0.16, 0.05, '#c96f5a', 2.4, 0.905, 3.0),
];
const jarHearts = [];
const jarHeartGeo = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.2, bevelEnabled: false });
jarHeartGeo.center();
[[-0.05, 0.68, 0.02, '#ff6f8a'], [0.05, 0.7, -0.03, '#ffc94a'], [0, 0.8, 0.04, '#ff8fa3'], [-0.03, 0.86, -0.04, '#ff6f8a']].forEach(([x, y, z, c]) => {
  const m = add(jarHeartGeo, mat(c, { emissive: c, ei: 0.5 }), 2.4 + x, y, 3.0 + z, scene, { cast: false });
  m.scale.setScalar(0.1);
  jarHearts.push(m);
});
collide(2.02, 2.78, 2.62, 3.38);

// string lights
const bulbs = [];
const wirePts = [];
for (let i = 0; i <= 22; i++) {
  const t = i / 22;
  const x = -4.9 + t * 9.8;
  const y = 2.95 - Math.sin(t * Math.PI * 3) ** 2 * 0.22;
  wirePts.push(new V3(x, y, -3.96));
  if (i > 0 && i < 22) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ color: i % 3 ? '#ffd59a' : '#ffb3a0' }));
    b.position.set(x, y - 0.05, -3.93);
    b.userData.base = b.material.color.clone();
    scene.add(b);
    bulbs.push(b);
  }
}
scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wirePts), new THREE.LineBasicMaterial({ color: '#4a3a33' })));

// ---------- memory frames ----------
const memoryX = [-1.25, 0.35, 1.95];
const frames = [];
const imageCache = new Map();
function drawHeart(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y + s * 0.35);
  g.bezierCurveTo(x - s * 0.1, y + s * 0.2, x - s * 0.55, y, x - s * 0.55, y - s * 0.25);
  g.bezierCurveTo(x - s * 0.55, y - s * 0.55, x - s * 0.15, y - s * 0.6, x, y - s * 0.3);
  g.bezierCurveTo(x + s * 0.15, y - s * 0.6, x + s * 0.55, y - s * 0.55, x + s * 0.55, y - s * 0.25);
  g.bezierCurveTo(x + s * 0.55, y, x + s * 0.1, y + s * 0.2, x, y + s * 0.35);
  g.fill();
}
function drawPlaceholder(g, i, x, y, w, h) {
  const looks = [['#f6cfc8', '#e48f88'], ['#a9d6e3', '#f3d9a4'], ['#2d2f57', '#6b5a8e']][i % 3];
  const grd = g.createLinearGradient(0, y, 0, y + h);
  grd.addColorStop(0, looks[0]);
  grd.addColorStop(1, looks[1]);
  g.fillStyle = grd;
  g.fillRect(x, y, w, h);
  if (i % 3 === 0) {
    g.fillStyle = 'rgba(255,255,255,.85)';
    drawHeart(g, x + w * 0.42, y + h * 0.52, 120);
    g.fillStyle = 'rgba(196,85,77,.75)';
    drawHeart(g, x + w * 0.6, y + h * 0.6, 80);
  } else if (i % 3 === 1) {
    g.fillStyle = '#fff3d6';
    g.beginPath();
    g.arc(x + w * 0.7, y + h * 0.3, 34, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.8)';
    g.lineWidth = 6;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      for (let px = 0; px <= w; px += 10) {
        const py = y + h * (0.62 + k * 0.1) + Math.sin(px / 28 + k) * 7;
        px === 0 ? g.moveTo(x + px, py) : g.lineTo(x + px, py);
      }
      g.stroke();
    }
  } else {
    g.fillStyle = '#fff6dc';
    for (let k = 0; k < 40; k++) {
      g.beginPath();
      g.arc(x + Math.random() * w, y + Math.random() * h * 0.75, Math.random() * 2.4 + 0.6, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.arc(x + w * 0.28, y + h * 0.28, 30, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = looks[0];
    g.beginPath();
    g.arc(x + w * 0.28 + 12, y + h * 0.28 - 6, 26, 0, Math.PI * 2);
    g.fill();
  }
}
function drawFrame(i) {
  const f = frames[i];
  const m = state.memories[i];
  const g = f.canvas.getContext('2d');
  const W = f.canvas.width;
  g.fillStyle = '#fbf4e6';
  g.fillRect(0, 0, W, f.canvas.height);
  const px = 22, py = 22, pw = W - 44, ph = 370;
  if (m.image) {
    let img = imageCache.get(m.image);
    if (!img) {
      img = new Image();
      img.onload = () => drawFrame(i);
      img.src = m.image;
      imageCache.set(m.image, img);
    }
    if (img.complete && img.naturalWidth) {
      const s = Math.max(pw / img.naturalWidth, ph / img.naturalHeight);
      const sw = pw / s, sh = ph / s;
      g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, px, py, pw, ph);
    } else {
      g.fillStyle = '#efe3cf';
      g.fillRect(px, py, pw, ph);
    }
  } else drawPlaceholder(g, i, px, py, pw, ph);
  g.fillStyle = '#3b2b27';
  g.textAlign = 'center';
  g.font = '34px Sriracha, "Mitr", sans-serif';
  g.fillText(m.title || 'ยังไม่มีชื่อ', W / 2, 446, W - 40);
  f.tex.needsUpdate = true;
}
memoryX.forEach((x, i) => {
  const group = new THREE.Group();
  group.position.set(x, 1.95, -3.95);
  scene.add(group);
  const outer = box(1.0, 1.2, 0.06, mat('#7a5233', { rough: 0.55 }), 0, -0.6, 0, { parent: group, cast: false });
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 504;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const pic = add(new THREE.PlaneGeometry(0.86, 1.03), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), 0, 0, 0.032, group, { cast: false });
  frames.push({ canvas, tex, outer, pic });
  drawFrame(i);
});
document.fonts?.load('34px Sriracha').then(() => frames.forEach((_, i) => drawFrame(i))).catch(() => {});

// ---------- love-letter mailbox ----------
const mailRed = mat('#c4554d', { rough: 0.55 });
const mbX = -4.35, mbZ = 1.3;
const post = box(0.14, 0.95, 0.14, '#7a5233', mbX, 0, mbZ);
const mbBody = box(0.5, 0.4, 0.75, mailRed, mbX, 0.95, mbZ);
const mbTop = add(new THREE.CylinderGeometry(0.25, 0.25, 0.75, 24, 1, false, -Math.PI / 2, Math.PI), mailRed, mbX, 1.35, mbZ);
mbTop.rotation.x = -Math.PI / 2;
const heartFace = add(new THREE.ShapeGeometry(heartShape()), mat('#fbe3dc', { emissive: '#ffb3a0', ei: 0.25 }), mbX + 0.253, 1.18, mbZ + 0.12, scene, { cast: false });
heartFace.scale.setScalar(0.22);
heartFace.rotation.y = Math.PI / 2;
const flag = box(0.03, 0.32, 0.06, '#f2c14e', mbX + 0.27, 1.05, mbZ - 0.25);
box(0.03, 0.08, 0.16, '#f2c14e', mbX + 0.27, 1.29, mbZ - 0.17);
collide(mbX - 0.28, mbX + 0.28, mbZ - 0.4, mbZ + 0.4);
const mbGlow = new THREE.PointLight('#ff9d8a', 1.4, 2.8, 2);
mbGlow.position.set(mbX + 0.6, 1.5, mbZ);
scene.add(mbGlow);
const floatHeart = new THREE.Mesh(
  new THREE.ExtrudeGeometry(heartShape(), { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 }),
  new THREE.MeshStandardMaterial({ color: '#f07c74', emissive: '#e0574f', emissiveIntensity: 0.8, roughness: 0.4 }),
);
floatHeart.scale.setScalar(0.28);
floatHeart.geometry.center();
floatHeart.position.set(mbX, 2.0, mbZ);
scene.add(floatHeart);

// ---------- characters, effects, sound ----------
const sfx = createSfx(state);
const particles = createParticles(scene);
const hero = makeCharacter();
hero.setOutfit(state.settings.outfit, state.settings.ears);
hero.root.position.set(0.3, 0, 1.6);
scene.add(hero.root);
const cat = makeCat();
cat.root.position.set(1.4, 0, 1.0);
scene.add(cat.root);

const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.16, 0.22, 32),
  new THREE.MeshBasicMaterial({ color: '#fff3e0', transparent: true, opacity: 0, depthWrite: false }),
);
marker.rotation.x = -Math.PI / 2;
marker.position.y = 0.015;
scene.add(marker);

const dustCount = 140;
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 9.6;
  dustPos[i * 3 + 1] = 0.2 + Math.random() * 2.7;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 7.8;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustMat = new THREE.PointsMaterial({ color: '#ffe2b0', size: 0.035, transparent: true, opacity: 0.55, depthWrite: false });
scene.add(new THREE.Points(dustGeo, dustMat));

// ---------- UI ----------
const ui = createUI({ state, onMemoryChange: (i) => drawFrame(i), sfx });
const { h } = ui;
const promptEl = document.getElementById('prompt');
const promptText = promptEl.querySelector('span');
let introDone = false;
document.getElementById('start').addEventListener('click', () => {
  document.getElementById('intro').classList.add('hide');
  introDone = true;
  sfx.open();
});

const persist = () => save(state);
const game = createHeartGame({
  scene, hero, particles, sfx, isFree,
  onEnd: (score) => {
    const prevBest = state.best.hearts;
    const isBest = score > prevBest;
    if (isBest) {
      state.best.hearts = score;
      persist();
      sfx.win();
      particles.emit(hero.root.position.clone().setY(1.6), { count: 14, kind: 'gold', spread: 0.8, size: 0.26 });
    }
    ui.open(
      h(
        'div',
        { class: 'result' },
        ui.head('เก็บหัวใจ', isBest ? 'สถิติใหม่!' : 'หมดเวลาแล้ว'),
        h('p', { class: 'big-score' }, h('b', { text: score }), ' ดวง'),
        h('p', { class: 'muted center', text: isBest ? (prevBest ? `ทำลายสถิติเดิม ${prevBest} ดวง` : 'สถิติแรกของห้องนี้') : `สถิติดีที่สุด ${prevBest} ดวง` }),
        h(
          'footer',
          { class: 'sheet-actions' },
          h('button', { class: 'btn ghost', type: 'button', onclick: ui.close }, 'พอแล้ว'),
          h('span', { class: 'spacer' }),
          h('button', { class: 'btn primary', type: 'button', onclick: () => { ui.close(); game.start(); } }, 'เล่นอีกครั้ง'),
        ),
      ),
    );
  },
});

const OUTFITS = [
  ['ชมพูพีช', '#f4a7b9'], ['ฟ้าพาสเทล', '#a7c7f4'], ['เขียวมิ้นต์', '#a8dcc0'], ['เหลืองนม', '#f6d88a'],
  ['ลาเวนเดอร์', '#c7b4ec'], ['ครีม', '#f3e6d3'], ['แดงเชอร์รี่', '#e0646a'], ['กรมท่า', '#4f5d85'],
];
function wardrobeView() {
  const s = state.settings;
  const swatches = OUTFITS.map(([name, c]) =>
    h('button', {
      class: `swatch${s.outfit === c ? ' on' : ''}`, type: 'button', style: `--c:${c}`, 'aria-label': name, title: name,
      onclick: (e) => {
        s.outfit = c;
        hero.setOutfit(c, s.ears);
        persist();
        sfx.swatch();
        e.currentTarget.parentElement.querySelectorAll('.swatch').forEach((b) => b.classList.toggle('on', b === e.currentTarget));
        nameEl.textContent = name;
      },
    }),
  );
  const nameEl = h('span', { text: (OUTFITS.find(([, c]) => c === s.outfit) || OUTFITS[0])[0] });
  const ears = h('input', {
    type: 'checkbox', class: 'toggle',
    onchange: (e) => {
      s.ears = e.target.checked;
      hero.setOutfit(s.outfit, s.ears);
      persist();
      sfx.pop();
    },
  });
  ears.checked = s.ears;
  return h(
    'div',
    { class: 'wardrobe' },
    ui.head('กระจกแต่งตัว', 'เลือกเสื้อฮู้ด'),
    h('p', { class: 'muted' }, 'สี: ', nameEl),
    h('div', { class: 'swatches' }, swatches),
    h('label', { class: 'switch-row' }, h('span', { text: 'หูแมวบนฮู้ด' }), ears),
    h('footer', { class: 'sheet-actions' }, h('span', { class: 'spacer' }), h('button', { class: 'btn primary', type: 'button', onclick: ui.close }, 'เสร็จแล้ว')),
  );
}

function toggleMusic() {
  const play = !sfx.isPlaying();
  sfx.music(play);
  dancer.visible = play;
  if (play && !state.settings.sound) ui.toast('เสียงปิดอยู่ กดปุ่มลำโพงมุมขวาบนเพื่อเปิดเสียง');
}

// ---------- things you can walk up to ----------
const interactables = [
  {
    label: () => 'เปิดกล่องจดหมาย',
    anchor: new V3(mbX, 2.35, mbZ), reach: new V3(mbX + 0.75, 0, mbZ),
    meshes: [post, mbBody, mbTop, heartFace, flag, floatHeart], glow: [mailRed],
    action: () => ui.openMailbox(),
  },
  ...frames.map((f, i) => ({
    label: () => `ดู “${state.memories[i].title || 'ความทรงจำ'}”`,
    anchor: new V3(memoryX[i], 2.75, -3.9), reach: new V3(memoryX[i], 0, -3.25),
    meshes: [f.outer, f.pic], glow: [f.outer.material],
    action: () => ui.openMemory(i),
  })),
  {
    label: () => (sfx.isPlaying() ? 'ปิดกล่องดนตรี' : 'เปิดกล่องดนตรี'),
    anchor: new V3(-2.25, 1.2, -3.62), reach: new V3(-2.25, 0, -2.95),
    meshes: musicBox.children.filter((o) => o.isMesh), glow: [],
    action: toggleMusic,
  },
  {
    label: () => 'เล่นจับคู่การ์ด',
    anchor: new V3(3.15, 1.4, -3.4), reach: new V3(2.85, 0, -2.4),
    meshes: laptopMeshes, glow: [],
    action: () => ui.open(matchGameView({ ui, sfx, state, save, onWin: () => particles.emit(hero.root.position.clone().setY(1.6), { count: 10, size: 0.24 }) })),
  },
  {
    label: () => (state.best.hearts ? `เล่นเก็บหัวใจ · สถิติ ${state.best.hearts}` : 'เล่นเก็บหัวใจ'),
    anchor: new V3(2.4, 1.35, 3.0), reach: new V3(2.4, 0, 2.3),
    meshes: jarMeshes, glow: [],
    action: () => game.start(),
  },
  {
    label: () => 'แต่งตัว',
    anchor: new V3(4.85, 1.9, -1.5), reach: new V3(4.05, 0, -1.5),
    meshes: mirrorMeshes, glow: [],
    action: () => ui.open(wardrobeView()),
  },
  {
    label: () => 'ลูบหัวน้องแมว',
    anchor: new V3(), reach: new V3(),
    meshes: cat.meshes, glow: [], dynamic: true,
    action: () => {
      cat.pet();
      sfx.meow();
      particles.emit(cat.root.position.clone().setY(0.6), { count: 6, size: 0.18 });
    },
  },
];
const meshToTarget = new Map();
interactables.forEach((it) => it.meshes.forEach((m) => meshToTarget.set(m, it)));
const catTarget = interactables.at(-1);

// ---------- HUD buttons: day/night, sound ----------
const nightBtn = document.getElementById('btnNight');
const soundBtn = document.getElementById('btnSound');
function syncHudButtons() {
  nightBtn.classList.toggle('on', state.settings.night);
  nightBtn.setAttribute('aria-label', state.settings.night ? 'เปลี่ยนเป็นกลางวัน' : 'เปลี่ยนเป็นกลางคืน');
  soundBtn.classList.toggle('on', state.settings.sound);
  soundBtn.setAttribute('aria-label', state.settings.sound ? 'ปิดเสียง' : 'เปิดเสียง');
}
nightBtn.addEventListener('click', () => {
  state.settings.night = !state.settings.night;
  persist();
  syncHudButtons();
  sfx.pop();
});
soundBtn.addEventListener('click', () => {
  state.settings.sound = !state.settings.sound;
  persist();
  syncHudButtons();
  sfx.pop();
});
syncHudButtons();

// ---------- input ----------
const keys = new Set();
const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
let moveTarget = null;
let pendingInteract = null;
let nearest = null;

function heroHop() {
  if (hero.hop()) {
    sfx.hop();
    particles.emit(hero.root.position.clone().setY(1.7), { count: 3, size: 0.18, up: 0.9 });
  }
}

addEventListener('keydown', (e) => {
  if (ui.isOpen() || e.target.closest?.('input, textarea, button')) return;
  const k = e.key.toLowerCase();
  if (MOVE_KEYS.includes(k)) {
    keys.add(k);
    moveTarget = pendingInteract = null;
    e.preventDefault();
  } else if (k === 'shift') keys.add(k);
  else if (k === 'e' || k === 'enter') {
    if (nearest) interact(nearest);
  } else if (k === ' ') {
    e.preventDefault();
    nearest ? interact(nearest) : heroHop();
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new V3(0, 1, 0), 0);
const pickable = [...meshToTarget.keys(), ...hero.meshes];
renderer.domElement.addEventListener('pointerdown', (e) => {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(pickable, false)[0];
  if (hit && hero.meshes.includes(hit.object)) {
    heroHop();
    return;
  }
  if (hit && !game.active) {
    const it = meshToTarget.get(hit.object);
    moveTarget = it.reach.clone();
    pendingInteract = it;
  } else {
    const p = raycaster.ray.intersectPlane(groundPlane, new V3());
    if (!p) return;
    p.x = clamp(p.x, -4.7, 4.7);
    p.z = clamp(p.z, -3.7, 3.75);
    moveTarget = p;
    pendingInteract = null;
  }
  marker.position.x = moveTarget.x;
  marker.position.z = moveTarget.z;
  marker.material.opacity = 0.9;
  stuckTime = 0;
});
promptEl.addEventListener('click', () => nearest && interact(nearest));

function interact(it) {
  keys.clear();
  moveTarget = pendingInteract = null;
  velocity.set(0, 0, 0);
  it.action();
}

// ---------- on-screen joystick ----------
const joyEl = document.getElementById('joystick');
const knob = joyEl.querySelector('.knob');
const joy = { x: 0, z: 0, active: false, id: null, cx: 0, cy: 0 };
const JOY_RANGE = 44;
function joyMove(e) {
  let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
  const d = Math.hypot(dx, dy);
  if (d > JOY_RANGE) {
    dx = (dx / d) * JOY_RANGE;
    dy = (dy / d) * JOY_RANGE;
  }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  joy.x = dx / JOY_RANGE;
  joy.z = dy / JOY_RANGE;
}
function joyEnd(e) {
  if (e.pointerId !== joy.id) return;
  joy.active = false;
  joy.id = null;
  joy.x = joy.z = 0;
  knob.style.transform = '';
  joyEl.classList.remove('active');
}
joyEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const r = joyEl.getBoundingClientRect();
  joy.cx = r.left + r.width / 2;
  joy.cy = r.top + r.height / 2;
  joy.active = true;
  joy.id = e.pointerId;
  try {
    joyEl.setPointerCapture(e.pointerId);
  } catch {
    /* dragging still works without capture */
  }
  joyEl.classList.add('active');
  moveTarget = pendingInteract = null;
  joyMove(e);
});
joyEl.addEventListener('pointermove', (e) => e.pointerId === joy.id && joyMove(e));
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);
['gesturestart', 'gesturechange'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault()));
addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  keys.clear();
  joyEnd({ pointerId: joy.id });
});

// ---------- movement ----------
const RADIUS = 0.28;
const velocity = new V3();
let yaw = 0;
let stuckTime = 0;
let lastDist = Infinity;

function resolveCollisions(p) {
  p.x = clamp(p.x, -4.7, 4.7);
  p.z = clamp(p.z, -3.7, 3.75);
  for (const c of colliders) {
    const cx = clamp(p.x, c.minX, c.maxX);
    const cz = clamp(p.z, c.minZ, c.maxZ);
    const dx = p.x - cx, dz = p.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= RADIUS * RADIUS) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      p.x = cx + (dx / d) * RADIUS;
      p.z = cz + (dz / d) * RADIUS;
    } else {
      const gaps = [p.x - c.minX, c.maxX - p.x, p.z - c.minZ, c.maxZ - p.z];
      const m = Math.min(...gaps);
      if (m === gaps[0]) p.x = c.minX - RADIUS;
      else if (m === gaps[1]) p.x = c.maxX + RADIUS;
      else if (m === gaps[2]) p.z = c.minZ - RADIUS;
      else p.z = c.maxZ + RADIUS;
    }
  }
}

const wish = new V3();
function updateHero(dt, t) {
  const pos = hero.root.position;
  wish.set(0, 0, 0);
  if (!ui.isOpen()) {
    if (keys.has('w') || keys.has('arrowup')) wish.z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) wish.z += 1;
    if (keys.has('a') || keys.has('arrowleft')) wish.x -= 1;
    if (keys.has('d') || keys.has('arrowright')) wish.x += 1;
  }
  let joyRun = false;
  if (joy.active && !ui.isOpen() && Math.hypot(joy.x, joy.z) > 0.15) {
    wish.set(joy.x, 0, joy.z);
    joyRun = wish.length() > 0.9;
  }
  if (wish.lengthSq() === 0 && moveTarget) {
    const dx = moveTarget.x - pos.x, dz = moveTarget.z - pos.z;
    const d = Math.hypot(dx, dz);
    const arrivedNearThing = pendingInteract && Math.hypot(pendingInteract.reach.x - pos.x, pendingInteract.reach.z - pos.z) < 0.35;
    if (d < 0.1 || arrivedNearThing) {
      const it = pendingInteract;
      moveTarget = pendingInteract = null;
      if (it && !game.active) interact(it);
    } else {
      wish.set(dx / d, 0, dz / d);
      stuckTime = d < lastDist - 0.002 ? 0 : stuckTime + dt;
      lastDist = d;
      if (stuckTime > 0.6) moveTarget = pendingInteract = null;
    }
  } else lastDist = Infinity;
  if (wish.lengthSq() > 0) wish.normalize();

  let speed = keys.has('shift') || joyRun ? 4.2 : 2.4;
  if (game.dizzy) speed *= 0.45;
  velocity.lerp(wish.multiplyScalar(speed), 1 - Math.exp(-12 * dt));
  pos.addScaledVector(velocity, dt);
  resolveCollisions(pos);

  const v = velocity.length();
  if (v > 0.15) {
    const target = Math.atan2(velocity.x, velocity.z);
    yaw += Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)) * (1 - Math.exp(-14 * dt));
  }
  hero.root.rotation.y = yaw;
  hero.update(dt, v, t, game.dizzy);
}

// ---------- camera ----------
const camTarget = new V3();
const camOffset = new V3(0, 6.6, 8.0);
const camOffsetTall = new V3(0, 8.4, 6.2);
function updateCamera(dt, snap = false) {
  const p = hero.root.position;
  const tall = camera.aspect < 0.8;
  const goal = tall
    ? new V3(clamp(p.x, -3.5, 3.5), 0.7, p.z * 0.6 - 0.3)
    : new V3(p.x * (camera.aspect < 1.3 ? 0.85 : 0.65), 0.7, p.z * 0.45 - 0.4);
  if (snap) camTarget.copy(goal);
  else camTarget.lerp(goal, 1 - Math.exp(-4 * dt));
  const pullBack = tall ? 1.15 : camera.aspect < 1.3 ? 1 + (1.3 - camera.aspect) * 1.25 : 1;
  camera.position.copy(camTarget).addScaledVector(tall ? camOffsetTall : camOffset, pullBack);
  camera.lookAt(camTarget);
}

// ---------- prompt + highlight ----------
const proj = new V3();
function updateInteraction(dt) {
  const p = hero.root.position;
  catTarget.reach.copy(cat.root.position);
  catTarget.anchor.copy(cat.root.position).setY(0.85);
  nearest = null;
  if (!game.active) {
    let best = 1.15;
    for (const it of interactables) {
      const d = Math.hypot(it.reach.x - p.x, it.reach.z - p.z) - (it.dynamic ? 0.35 : 0);
      if (d < best) {
        best = d;
        nearest = it;
      }
    }
  }
  for (const it of interactables) {
    const goal = it === nearest ? 0.22 : 0;
    it.glow.forEach((m) => {
      m.emissive.set('#ff9a7a');
      m.emissiveIntensity += (goal - m.emissiveIntensity) * (1 - Math.exp(-8 * dt));
    });
  }
  if (nearest && !ui.isOpen() && introDone) {
    proj.copy(nearest.anchor).project(camera);
    promptEl.style.left = `${(proj.x * 0.5 + 0.5) * innerWidth}px`;
    promptEl.style.top = `${(-proj.y * 0.5 + 0.5) * innerHeight}px`;
    promptText.textContent = nearest.label();
    promptEl.classList.add('show');
  } else promptEl.classList.remove('show');
}

// ---------- day / night ----------
const LOOK = {
  day: { hemi: 1.15, hemiSky: new THREE.Color('#ffe9d2'), sun: 2.1, sunColor: new THREE.Color('#ffd9a8'), win: 4, winColor: new THREE.Color('#ffb27a'), lamp: 2.2, bulbs: 1.2, bg: new THREE.Color('#231b24'), dust: 0.55, bloom: 0.35 },
  night: { hemi: 0.32, hemiSky: new THREE.Color('#8f9be0'), sun: 0.5, sunColor: new THREE.Color('#9fb4ff'), win: 1.6, winColor: new THREE.Color('#8fa2ff'), lamp: 3, bulbs: 2.4, bg: new THREE.Color('#121020'), dust: 0.85, bloom: 0.6 },
};
let nightK = state.settings.night ? 1 : 0;
function applyLook(dt) {
  nightK += ((state.settings.night ? 1 : 0) - nightK) * (1 - Math.exp(-3 * dt));
  const k = nightK, d = LOOK.day, n = LOOK.night;
  hemi.intensity = lerp(d.hemi, n.hemi, k);
  hemi.color.lerpColors(d.hemiSky, n.hemiSky, k);
  sun.intensity = lerp(d.sun, n.sun, k);
  sun.color.lerpColors(d.sunColor, n.sunColor, k);
  windowGlow.intensity = lerp(d.win, n.win, k);
  windowGlow.color.lerpColors(d.winColor, n.winColor, k);
  lamp.intensity = lerp(d.lamp, n.lamp, k);
  shadeMat.emissiveIntensity = lerp(0.5, 0.9, k);
  scene.background.lerpColors(d.bg, n.bg, k);
  scene.fog.color.copy(scene.background);
  dustMat.opacity = lerp(d.dust, n.dust, k);
  bloom.strength = lerp(d.bloom, n.bloom, k);
  const sky = k > 0.5 ? nightSky : daySky;
  if (paneMat.map !== sky) {
    paneMat.map = sky;
    paneMat.needsUpdate = true;
  }
  return lerp(d.bulbs, n.bulbs, k);
}

// ---------- loop ----------
let last = performance.now();
let noteIn = 0;
updateCamera(0, true);
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const t = now / 1000;

  updateHero(dt, t);
  cat.update(dt, t, hero.root.position);
  if (!ui.isOpen()) game.update(dt, t); // the round pauses while a panel is open
  updateCamera(dt);
  updateInteraction(dt);
  particles.update(dt);
  const bulbGain = applyLook(dt);

  floatHeart.position.y = 2.0 + Math.sin(t * 2) * 0.07;
  floatHeart.rotation.y += dt * 1.2;
  jarHearts.forEach((m, i) => (m.rotation.y = t * 1.5 + i));
  marker.material.opacity = Math.max(0, marker.material.opacity - dt * 1.2);
  bulbs.forEach((b, i) => b.material.color.copy(b.userData.base).multiplyScalar(bulbGain * (0.8 + 0.25 * Math.sin(t * 1.6 + i * 1.7))));
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3 + 1] += Math.sin(t * 0.6 + i) * 0.0009;
    dustPos[i * 3] += Math.cos(t * 0.4 + i * 1.3) * 0.0006;
  }
  dustGeo.attributes.position.needsUpdate = true;

  // music box: lid opens, a little heart spins, notes float up
  const playing = sfx.isPlaying();
  lidPivot.rotation.x += ((playing ? -1.2 : 0) - lidPivot.rotation.x) * (1 - Math.exp(-6 * dt));
  dancer.rotation.y += dt * 2;
  if (playing) {
    noteIn -= dt;
    if (noteIn < 0) {
      noteIn = 0.55;
      particles.emit(new V3(-2.25, 0.95, -3.6), { kind: 'note', count: 1, up: 0.6, size: 0.16, life: 1.8, spread: 0.2 });
    }
  }

  composer.render();
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

// handy for debugging from the console
window.__room = { hero, cat, game, state, interactables, ui };
