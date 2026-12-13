import * as THREE from 'three';

export function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.12, -0.36, -0.55, -0.1, -0.55, 0.18);
  s.bezierCurveTo(-0.55, 0.45, -0.3, 0.56, -0.15, 0.5);
  s.bezierCurveTo(-0.05, 0.47, 0, 0.38, 0, 0.32);
  s.bezierCurveTo(0, 0.38, 0.05, 0.47, 0.15, 0.5);
  s.bezierCurveTo(0.3, 0.56, 0.55, 0.45, 0.55, 0.18);
  s.bezierCurveTo(0.55, -0.1, 0.12, -0.36, 0, -0.5);
  return s;
}

// ---------- sound: everything is synthesized, no audio files ----------
export function createSfx(state) {
  let ctx = null;
  let master = null;
  const ensure = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  // browsers only allow audio after the visitor touches the page
  ['pointerdown', 'keydown'].forEach((t) => addEventListener(t, ensure, { passive: true }));
  const on = () => state.settings.sound && ensure();

  function tone(freq, { dur = 0.18, type = 'sine', vol = 0.25, at = 0, slide = 0 } = {}) {
    if (!on()) return;
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }
  const midi = (n) => 440 * 2 ** ((n - 69) / 12);

  const api = {
    pop: () => tone(620, { dur: 0.12, type: 'triangle', slide: 1.7, vol: 0.18 }),
    open: () => {
      tone(523, { dur: 0.14, type: 'triangle', vol: 0.16 });
      tone(784, { dur: 0.2, type: 'triangle', vol: 0.14, at: 0.07 });
    },
    close: () => tone(520, { dur: 0.12, type: 'triangle', slide: 0.7, vol: 0.12 }),
    collect: () => {
      tone(880, { dur: 0.1, type: 'triangle', vol: 0.18 });
      tone(1320, { dur: 0.16, type: 'triangle', vol: 0.15, at: 0.06 });
    },
    gold: () => [0, 4, 7, 12].forEach((n, i) => tone(midi(84 + n), { dur: 0.2, type: 'triangle', vol: 0.14, at: i * 0.05 })),
    bad: () => tone(240, { dur: 0.35, type: 'sawtooth', vol: 0.07, slide: 0.55 }),
    hop: () => tone(380, { dur: 0.16, type: 'sine', slide: 2.1, vol: 0.18 }),
    meow: () => {
      tone(700, { dur: 0.32, type: 'sine', slide: 1.35, vol: 0.12 });
      tone(930, { dur: 0.25, type: 'sine', slide: 0.75, vol: 0.1, at: 0.24 });
    },
    flip: () => tone(1046, { dur: 0.06, type: 'square', vol: 0.04 }),
    win: () => [0, 4, 7, 12, 16].forEach((n, i) => tone(midi(72 + n), { dur: 0.32, type: 'triangle', vol: 0.16, at: i * 0.11 })),
    tick: () => tone(1180, { dur: 0.06, type: 'square', vol: 0.05 }),
    swatch: () => tone(988, { dur: 0.08, type: 'sine', vol: 0.12 }),
  };

  // music box: an original little tune
  const melody = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 76, 74, 72, 76, 79, 76, 77, 81, 84, 81, 79, 77, 76, 74, 72, null, 67, null];
  let timer = null;
  let step = 0;
  api.isPlaying = () => timer !== null;
  api.music = (play) => {
    if (play && timer === null) {
      step = 0;
      const next = () => {
        const n = melody[step % melody.length];
        if (n) {
          tone(midi(n), { dur: 0.9, type: 'sine', vol: 0.11 });
          tone(midi(n + 12), { dur: 0.45, type: 'sine', vol: 0.025 });
          if (step % 4 === 0) tone(midi(n - 24), { dur: 1.2, type: 'triangle', vol: 0.045 });
        }
        step++;
        timer = setTimeout(next, 340);
      };
      next();
    } else if (!play && timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  return api;
}

// ---------- floating sprites: hearts, gold hearts, music notes, sparkles ----------
function spriteTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function heartPath(g, cx, cy, s) {
  g.beginPath();
  g.moveTo(cx, cy + s * 0.35);
  g.bezierCurveTo(cx - s * 0.1, cy + s * 0.2, cx - s * 0.55, cy, cx - s * 0.55, cy - s * 0.25);
  g.bezierCurveTo(cx - s * 0.55, cy - s * 0.55, cx - s * 0.15, cy - s * 0.6, cx, cy - s * 0.3);
  g.bezierCurveTo(cx + s * 0.15, cy - s * 0.6, cx + s * 0.55, cy - s * 0.55, cx + s * 0.55, cy - s * 0.25);
  g.bezierCurveTo(cx + s * 0.55, cy, cx + s * 0.1, cy + s * 0.2, cx, cy + s * 0.35);
}
const drawHeartSprite = (fill, shine) => (g) => {
  heartPath(g, 32, 36, 54);
  g.fillStyle = fill;
  g.fill();
  g.fillStyle = shine;
  g.beginPath();
  g.ellipse(20, 22, 6, 4, -0.6, 0, Math.PI * 2);
  g.fill();
};

export function createParticles(scene) {
  const textures = {
    heart: spriteTexture(drawHeartSprite('#ff6f8a', 'rgba(255,255,255,.7)')),
    gold: spriteTexture(drawHeartSprite('#ffc94a', 'rgba(255,255,255,.8)')),
    note: spriteTexture((g) => {
      g.fillStyle = '#fff3e0';
      g.beginPath();
      g.ellipse(22, 46, 10, 8, -0.4, 0, Math.PI * 2);
      g.fill();
      g.fillRect(29, 10, 5, 36);
      g.beginPath();
      g.moveTo(29, 10);
      g.quadraticCurveTo(48, 14, 50, 30);
      g.quadraticCurveTo(44, 20, 34, 20);
      g.fill();
    }),
    star: spriteTexture((g) => {
      g.fillStyle = '#fff6d8';
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 9 : 28;
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
      }
      g.fill();
    }),
    cloud: spriteTexture((g) => {
      g.fillStyle = '#8d90a8';
      [[22, 36, 14], [36, 30, 16], [46, 38, 11]].forEach(([x, y, r]) => {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      });
    }),
  };
  const pool = [];
  const tmp = new THREE.Vector3();

  function emit(pos, { count = 6, kind = 'heart', spread = 0.4, up = 1.2, size = 0.22, life = 1.2 } = {}) {
    for (let i = 0; i < count; i++) {
      let p = pool.find((q) => !q.alive);
      if (!p) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
        s.renderOrder = 10;
        scene.add(s);
        p = { s, alive: false, v: new THREE.Vector3() };
        pool.push(p);
      }
      p.s.material.map = textures[kind];
      p.s.material.needsUpdate = true;
      p.alive = true;
      p.age = 0;
      p.life = life * (0.8 + Math.random() * 0.4);
      p.size = size * (0.7 + Math.random() * 0.6);
      p.s.position.copy(pos).add(tmp.set((Math.random() - 0.5) * spread, Math.random() * 0.2, (Math.random() - 0.5) * spread));
      p.v.set((Math.random() - 0.5) * 0.6, up * (0.7 + Math.random() * 0.6), (Math.random() - 0.5) * 0.6);
      p.s.visible = true;
    }
  }
  function update(dt) {
    for (const p of pool) {
      if (!p.alive) continue;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        p.alive = false;
        p.s.visible = false;
        continue;
      }
      p.s.position.addScaledVector(p.v, dt);
      p.v.multiplyScalar(1 - dt * 1.6);
      const grow = k < 0.15 ? (k / 0.15) * 1.25 : 1.25 - (k - 0.15) * 0.35;
      p.s.scale.setScalar(p.size * grow);
      p.s.material.opacity = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
    }
  }
  return { emit, update };
}
