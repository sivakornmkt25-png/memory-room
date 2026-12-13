import * as THREE from 'three';

const std = (color, rough = 0.9) => new THREE.MeshStandardMaterial({ color, roughness: rough });
function add(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// A small ginger cat that wanders the open middle of the room. Faces +z.
export function makeCat() {
  const root = new THREE.Group();
  const fur = std('#f0b27a');
  const stripe = std('#d98a4e');
  const cream = std('#fff1e0');
  const dark = std('#2a1d1a', 0.3);
  const pink = std('#ff9aa2', 0.8);

  const body = new THREE.Group();
  root.add(body);
  add(body, new THREE.CapsuleGeometry(0.13, 0.2, 6, 14), fur, 0, 0.22, 0).rotation.x = Math.PI / 2;
  add(body, new THREE.SphereGeometry(0.1, 12, 10), cream, 0, 0.17, 0.05).scale.set(1, 0.7, 1.6);
  // stripes: half rings over the back (the body runs along z, so the rings stay in the xy plane)
  [-0.08, 0.02].forEach((z) => add(body, new THREE.TorusGeometry(0.128, 0.016, 6, 18, Math.PI), stripe, 0, 0.22, z));

  const head = new THREE.Group();
  head.position.set(0, 0.36, 0.22);
  body.add(head);
  add(head, new THREE.SphereGeometry(0.14, 20, 16), fur).scale.set(1.1, 0.95, 1);
  add(head, new THREE.SphereGeometry(0.06, 12, 10), cream, 0, -0.045, 0.11).scale.set(1.35, 0.8, 0.7);
  [-1, 1].forEach((s) => {
    const e = add(head, new THREE.ConeGeometry(0.055, 0.1, 12), fur, s * 0.08, 0.12, 0);
    e.rotation.z = -s * 0.3;
    const i = add(head, new THREE.ConeGeometry(0.03, 0.06, 10), pink, s * 0.078, 0.115, 0.02);
    i.rotation.z = -s * 0.3;
  });
  const eyes = [-1, 1].map((s) => {
    const e = add(head, new THREE.SphereGeometry(0.022, 10, 8), dark, s * 0.055, 0.015, 0.125);
    e.scale.set(1, 1.2, 0.6);
    return e;
  });
  add(head, new THREE.SphereGeometry(0.014, 8, 6), pink, 0, -0.018, 0.16);

  const legs = [[-0.07, 0.1], [0.07, 0.1], [-0.07, -0.1], [0.07, -0.1]].map(([x, z]) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.14, z);
    body.add(leg);
    add(leg, new THREE.CylinderGeometry(0.04, 0.035, 0.12, 10), fur, 0, -0.06, 0);
    add(leg, new THREE.SphereGeometry(0.042, 10, 8), cream, 0, -0.12, 0.01).scale.set(1, 0.65, 1.25);
    return leg;
  });
  const tail = [];
  for (let i = 0; i < 7; i++) tail.push(add(body, new THREE.SphereGeometry(0.042 - i * 0.003, 10, 8), i > 4 ? stripe : fur));

  const meshes = [];
  root.traverse((o) => o.isMesh && meshes.push(o));

  let mode = 'sit';
  let modeT = 2;
  let happyT = 0;
  let blink = 3;
  let phase = 0;
  const target = new THREE.Vector3();
  let yaw = 0;
  const pickTarget = () => target.set(-1.8 + Math.random() * 4.6, 0, -1.6 + Math.random() * 4.6);

  return {
    root,
    meshes,
    pet() {
      happyT = 1.8;
      mode = 'sit';
      modeT = 3;
    },
    update(dt, t, playerPos) {
      const pos = root.position;
      let speed = 0;
      modeT -= dt;
      if (happyT > 0) happyT -= dt;
      else if (mode === 'sit' && modeT < 0) {
        mode = 'walk';
        pickTarget();
      }
      if (mode === 'walk' && happyT <= 0) {
        const dx = target.x - pos.x;
        const dz = target.z - pos.z;
        const d = Math.hypot(dx, dz);
        // step aside if the player is in the way
        const px = playerPos.x - pos.x;
        const pz = playerPos.z - pos.z;
        if (d < 0.08 || px * px + pz * pz < 0.3) {
          mode = 'sit';
          modeT = 2.5 + Math.random() * 4;
        } else {
          speed = 0.7;
          pos.x += (dx / d) * speed * dt;
          pos.z += (dz / d) * speed * dt;
          const want = Math.atan2(dx, dz);
          yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * (1 - Math.exp(-6 * dt));
        }
      }
      root.rotation.y = yaw;

      phase += dt * speed * 14;
      legs.forEach((l, i) => (l.rotation.x = Math.sin(phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.5 * (speed > 0 ? 1 : 0)));
      const hop = happyT > 0 ? Math.abs(Math.sin(happyT * 7)) * 0.08 : 0;
      body.position.y = Math.abs(Math.sin(phase)) * 0.015 + hop;
      body.scale.y = speed > 0 ? 1 : 1 + Math.sin(t * 2) * 0.02;

      // look at the player when they're close
      const px = playerPos.x - pos.x;
      const pz = playerPos.z - pos.z;
      const near = px * px + pz * pz < 4;
      const lookAt = near ? Math.atan2(px, pz) - yaw : 0;
      const wrapped = Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(lookAt), Math.cos(lookAt))));
      head.rotation.y += (wrapped - head.rotation.y) * (1 - Math.exp(-5 * dt));
      head.rotation.z = happyT > 0 ? Math.sin(t * 6) * 0.2 : 0;

      blink -= dt;
      if (blink < 0) blink = 2 + Math.random() * 4;
      const closed = blink < 0.12 || happyT > 0;
      eyes.forEach((e) => (e.scale.y = closed ? 0.2 : 1.2));

      // tail curls up and sways, faster when happy
      const sway = happyT > 0 ? 3 : 1;
      // an arc that leaves the back, rises, and curls forward at the tip
      tail.forEach((s, i) => {
        const a = (i / (tail.length - 1)) * Math.PI * 0.95;
        s.position.set(
          Math.sin(t * 2.5 * sway + i * 0.6) * i * 0.014,
          0.24 + Math.sin(a) * 0.17 + i * 0.012,
          -0.25 - Math.sin(a * 0.6) * 0.14 + (1 - Math.cos(a)) * 0.04,
        );
      });
    },
  };
}
