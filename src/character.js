import * as THREE from 'three';

const std = (color, rough = 0.75) => new THREE.MeshStandardMaterial({ color, roughness: rough });
function add(parent, geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function limb(parent, r, len, material, x, y) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  parent.add(pivot);
  add(pivot, new THREE.CapsuleGeometry(r, len, 4, 12), material, 0, -len / 2 - r * 0.3, 0);
  return pivot;
}

// A chibi kid in a cat-ear hoodie. Faces +z.
export function makeCharacter() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skin = std('#f6d5bf', 0.7);
  const outfit = std('#f4a7b9', 0.85);
  outfit.side = THREE.DoubleSide;
  const outfitDark = std('#e48ea3', 0.85);
  const pants = std('#6d7fa6');
  const shoe = std('#3b2b27', 0.5);
  const hair = std('#5a3a2e', 0.6);
  const eyeMat = std('#2a1d1a', 0.25);
  const white = new THREE.MeshBasicMaterial({ color: '#e6e6e6' }); // just under the bloom threshold
  const blush = new THREE.MeshBasicMaterial({ color: '#ff8f9c', transparent: true, opacity: 0.55 });
  const inner = std('#ffd1dc');

  // legs + round shoes
  const legL = limb(body, 0.085, 0.14, pants, -0.1, 0.36);
  const legR = limb(body, 0.085, 0.14, pants, 0.1, 0.36);
  [legL, legR].forEach((l) => add(l, new THREE.SphereGeometry(0.1, 16, 12), shoe, 0, -0.28, 0.03).scale.set(1, 0.6, 1.35));

  // hoodie body with a front pocket
  add(body, new THREE.CapsuleGeometry(0.23, 0.18, 8, 20), outfit, 0, 0.6, 0).scale.set(1, 1, 0.9);
  add(body, new THREE.SphereGeometry(0.12, 16, 12), outfitDark, 0, 0.5, 0.17).scale.set(1.3, 0.55, 0.4);

  // arms + hands
  const armL = limb(body, 0.07, 0.17, outfit, -0.27, 0.76);
  const armR = limb(body, 0.07, 0.17, outfit, 0.27, 0.76);
  [armL, armR].forEach((a) => add(a, new THREE.SphereGeometry(0.072, 12, 10), skin, 0, -0.3, 0));

  // big round head
  const head = new THREE.Group();
  head.position.set(0, 1.08, 0);
  body.add(head);
  add(head, new THREE.SphereGeometry(0.36, 32, 24), skin).scale.set(1.04, 0.96, 1);
  // fringe: a slice of a slightly bigger sphere over the forehead, plus two side locks
  hair.side = THREE.DoubleSide;
  const fringe = add(head, new THREE.SphereGeometry(0.372, 32, 12, Math.PI / 2 - 1.0, 2.0, 0.75, 0.62), hair, 0, 0, 0, false);
  fringe.scale.set(1.04, 0.96, 1);
  [-1, 1].forEach((s) => {
    const lock = add(head, new THREE.CapsuleGeometry(0.05, 0.12, 4, 10), hair, s * 0.3, -0.04, 0.17, false);
    lock.rotation.z = s * 0.15;
  });
  // hood: a sphere cap tipped back so the face shows
  const hood = add(head, new THREE.SphereGeometry(0.39, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.62), outfit);
  hood.rotation.x = -0.75;

  // cat ears on the hood
  const ears = new THREE.Group();
  head.add(ears);
  [-1, 1].forEach((s) => {
    const e = add(ears, new THREE.ConeGeometry(0.11, 0.2, 16), outfit, s * 0.24, 0.37, -0.08);
    e.rotation.z = -s * 0.45;
    const i = add(ears, new THREE.ConeGeometry(0.06, 0.12, 12), inner, s * 0.245, 0.36, -0.02, false);
    i.rotation.z = -s * 0.45;
  });

  // face
  const eyes = new THREE.Group();
  head.add(eyes);
  [-1, 1].forEach((s) => {
    add(eyes, new THREE.SphereGeometry(0.052, 16, 12), eyeMat, s * 0.125, -0.01, 0.325, false).scale.set(0.9, 1.25, 0.6);
    add(eyes, new THREE.SphereGeometry(0.018, 8, 6), white, s * 0.125 + 0.018, 0.025, 0.352, false);
    add(eyes, new THREE.SphereGeometry(0.009, 6, 4), white, s * 0.125 - 0.012, -0.03, 0.352, false);
  });
  const mouth = add(head, new THREE.TorusGeometry(0.035, 0.009, 6, 16, Math.PI), eyeMat, 0, -0.105, 0.345, false);
  mouth.rotation.z = Math.PI;
  [-1, 1].forEach((s) => add(head, new THREE.SphereGeometry(0.05, 12, 8), blush, s * 0.2, -0.08, 0.29, false).scale.set(1.3, 0.6, 0.3));

  const meshes = [];
  root.traverse((o) => o.isMesh && meshes.push(o));

  let blinkIn = 2 + Math.random() * 3;
  let blinkLeft = 0;
  let hopT = -1;
  let phase = 0;
  let lookIn = 0;
  let lookYaw = 0;
  let lookGoal = 0;

  return {
    root,
    meshes,
    setOutfit(color, showEars) {
      outfit.color.set(color);
      outfitDark.color.set(color).multiplyScalar(0.86);
      ears.visible = showEars;
    },
    hop() {
      if (hopT < 0) hopT = 0;
      return hopT === 0;
    },
    get hopping() {
      return hopT >= 0;
    },
    update(dt, speed, t, dizzy = false) {
      const amt = Math.min(speed / 2.4, 1.4);
      const still = 1 - Math.min(amt, 1);
      phase += dt * (4 + speed * 3.4);
      const swing = Math.sin(phase) * 0.8 * amt;
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.9;
      armR.rotation.x = swing * 0.9;
      armL.rotation.z = -0.12 - still * 0.05 * Math.sin(t * 2);
      armR.rotation.z = 0.12 + still * 0.05 * Math.sin(t * 2);

      // bounce while walking, breathe while standing, squash and stretch on a hop
      let y = Math.abs(Math.sin(phase)) * 0.07 * amt;
      let sq = 1 + Math.sin(t * 2.2) * 0.015 * still;
      if (hopT >= 0) {
        hopT += dt;
        const k = hopT / 0.5;
        if (k >= 1) hopT = -1;
        else {
          y += Math.sin(k * Math.PI) * 0.38;
          sq = k < 0.15 ? 1 - 0.18 * Math.sin((k / 0.15) * Math.PI) : 1 + 0.08 * Math.sin(((k - 0.15) / 0.85) * Math.PI);
          armL.rotation.z = -0.9 * Math.sin(k * Math.PI);
          armR.rotation.z = 0.9 * Math.sin(k * Math.PI);
        }
      }
      body.position.y = y;
      body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      body.rotation.x = 0.07 * Math.min(amt, 1);

      // blink every few seconds
      blinkIn -= dt;
      if (blinkIn < 0) {
        blinkIn = 2.2 + Math.random() * 3;
        blinkLeft = 0.13;
      }
      blinkLeft -= dt;
      eyes.scale.y = blinkLeft > 0 ? 0.12 : dizzy ? 0.5 + 0.3 * Math.sin(t * 20) : 1;

      // glance around when standing still, wobble when dizzy
      if (amt < 0.1) {
        lookIn -= dt;
        if (lookIn < 0) {
          lookIn = 1.8 + Math.random() * 3;
          lookGoal = (Math.random() - 0.5) * 0.9;
        }
      } else lookGoal = 0;
      lookYaw += (lookGoal - lookYaw) * (1 - Math.exp(-4 * dt));
      head.rotation.y = lookYaw;
      head.rotation.z = dizzy ? Math.sin(t * 9) * 0.25 : Math.sin(t * 1.3) * 0.035 * still;
    },
  };
}
