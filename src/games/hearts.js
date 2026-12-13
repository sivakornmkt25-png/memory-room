import * as THREE from 'three';
import { heartShape } from '../fx.js';

const GAME_SECONDS = 30;

// Hearts rain into the room; walk into them to collect. Gold = +3, rain clouds = -2 and a dizzy moment.
export function createHeartGame({ scene, hero, particles, sfx, isFree, onEnd }) {
  const hud = document.getElementById('gameHud');
  const scoreEl = document.getElementById('ghScore');
  const timeEl = document.getElementById('ghTime');
  const barEl = document.getElementById('ghBar');
  const countdownEl = document.getElementById('countdown');

  const heartGeo = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 });
  heartGeo.center();
  const mats = {
    heart: new THREE.MeshStandardMaterial({ color: '#ff6f8a', emissive: '#ff3f6a', emissiveIntensity: 0.55, roughness: 0.35 }),
    gold: new THREE.MeshStandardMaterial({ color: '#ffd36a', emissive: '#ffae00', emissiveIntensity: 1.1, roughness: 0.25, metalness: 0.3 }),
  };
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#9196ad', roughness: 1 });
  const cloudTemplate = new THREE.Group();
  [[0, 0, 0, 0.22], [0.2, 0.04, 0, 0.17], [-0.2, 0.02, 0, 0.16], [0.05, 0.14, 0, 0.15]].forEach(([x, y, z, r]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), cloudMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    cloudTemplate.add(m);
  });
  const ringGeo = new THREE.RingGeometry(0.24, 0.32, 32);

  const items = [];
  let running = false;
  let starting = false;
  let countdown = 0;
  let time = 0;
  let score = 0;
  let spawnIn = 0;
  let dizzy = 0;

  function spawn() {
    const r = Math.random();
    const kind = r < 0.12 ? 'gold' : r < 0.24 ? 'cloud' : 'heart';
    let x = 0, z = 0;
    for (let i = 0; i < 25; i++) {
      x = -4.3 + Math.random() * 8.6;
      z = -3.3 + Math.random() * 6.8;
      if (isFree(x, z, 0.4)) break;
    }
    const obj = kind === 'cloud' ? cloudTemplate.clone() : new THREE.Mesh(heartGeo, mats[kind]);
    if (kind !== 'cloud') {
      obj.scale.setScalar(kind === 'gold' ? 0.4 : 0.34);
      obj.castShadow = true;
    }
    obj.position.set(x, 6.5, z);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: kind === 'cloud' ? '#6f7390' : kind === 'gold' ? '#ffc94a' : '#ff8fa3', transparent: true, opacity: 0, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.02, z);
    scene.add(obj, ring);
    items.push({ obj, ring, kind, falling: true, t: 0, vy: 2.4 + Math.random() * 1.2 });
  }
  function remove(i) {
    const it = items[i];
    scene.remove(it.obj, it.ring);
    it.ring.material.dispose();
    items.splice(i, 1);
  }
  function render() {
    scoreEl.textContent = score;
    timeEl.textContent = Math.ceil(time);
    barEl.style.transform = `scaleX(${time / GAME_SECONDS})`;
  }
  function finish() {
    running = false;
    while (items.length) remove(items.length - 1);
    hud.classList.remove('show');
    onEnd(score);
  }

  return {
    get active() {
      return running || starting;
    },
    get dizzy() {
      return dizzy > 0;
    },
    start() {
      if (running || starting) return;
      score = 0;
      time = GAME_SECONDS;
      spawnIn = 0;
      dizzy = 0;
      starting = true;
      countdown = 3;
      hud.classList.add('show');
      render();
      sfx.tick();
    },
    update(dt, t) {
      if (dizzy > 0) dizzy -= dt;
      if (starting) {
        const before = Math.ceil(countdown);
        countdown -= dt;
        const now = Math.ceil(countdown);
        countdownEl.textContent = countdown > 0 ? String(now) : 'เริ่ม!';
        countdownEl.classList.add('show');
        if (now !== before && countdown > 0) sfx.tick();
        if (now !== before && countdown <= 0) sfx.open();
        if (countdown <= -0.6) {
          starting = false;
          running = true;
          countdownEl.classList.remove('show');
        }
        return;
      }
      if (!running) return;

      time -= dt;
      spawnIn -= dt;
      if (spawnIn <= 0) {
        spawn();
        // it gets busier as time runs out
        spawnIn = Math.max(0.32, 0.72 - (GAME_SECONDS - time) * 0.013);
      }
      const hp = hero.root.position;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const p = it.obj.position;
        it.t += dt;
        if (it.falling) {
          p.y -= it.vy * dt;
          it.vy += 3 * dt;
          const k = THREE.MathUtils.clamp((6.5 - p.y) / 6, 0, 1);
          it.ring.material.opacity = 0.15 + k * 0.6;
          it.ring.scale.setScalar(1.8 - k * 0.8);
          if (p.y <= 0.45) {
            p.y = 0.45;
            it.falling = false;
            it.t = 0;
            if (it.kind !== 'cloud') particles.emit(p, { kind: 'star', count: 3, up: 0.8, size: 0.14, life: 0.6 });
          }
        } else {
          p.y = 0.45 + Math.sin(it.t * 4) * 0.06;
          if (it.t > 3.2) {
            const s = Math.max(0, 1 - (it.t - 3.2) / 0.5);
            it.obj.scale.multiplyScalar(s > 0 ? 0.92 : 0);
            it.ring.material.opacity = s * 0.6;
            if (s <= 0) {
              remove(i);
              continue;
            }
          }
        }
        it.obj.rotation.y += dt * (it.kind === 'cloud' ? 0.6 : 2.2);

        const dx = p.x - hp.x;
        const dz = p.z - hp.z;
        if (p.y < 1.5 && dx * dx + dz * dz < 0.36) {
          if (it.kind === 'cloud') {
            score = Math.max(0, score - 2);
            dizzy = 1.4;
            sfx.bad();
            particles.emit(p, { kind: 'cloud', count: 4, up: 0.5, size: 0.3 });
          } else {
            const gold = it.kind === 'gold';
            score += gold ? 3 : 1;
            gold ? sfx.gold() : sfx.collect();
            particles.emit(p, { kind: gold ? 'gold' : 'heart', count: gold ? 10 : 5, size: gold ? 0.26 : 0.2 });
            if (gold) hero.hop();
          }
          remove(i);
        }
      }
      if (time <= 0) {
        time = 0;
        render();
        finish();
        return;
      }
      render();
    },
  };
}
