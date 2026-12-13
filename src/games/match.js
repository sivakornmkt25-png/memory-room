// Memory match on the laptop: 6 pairs of little pictures.
// The SVGs are fixed strings written here, never visitor text.
const ICONS = {
  heart: ['หัวใจ', '<path d="M24 41s-15-9.2-15-20a8.5 8.5 0 0 1 15-5.4A8.5 8.5 0 0 1 39 21c0 10.8-15 20-15 20z" fill="#e8606a"/><ellipse cx="17" cy="17" rx="3" ry="2" fill="#fff" opacity=".6" transform="rotate(-35 17 17)"/>'],
  star: ['ดาว', '<polygon points="24,6 29.5,18 42,19 32.5,27.5 35.5,40.5 24,33.5 12.5,40.5 15.5,27.5 6,19 18.5,18" fill="#f2c14e" stroke="#e0a92e" stroke-width="1.5" stroke-linejoin="round"/>'],
  moon: ['พระจันทร์', '<path d="M31 7a17 17 0 1 0 11 28A14 14 0 0 1 31 7z" fill="#8f7bc4"/><circle cx="36" cy="14" r="1.6" fill="#f2c14e"/><circle cx="40" cy="22" r="1.1" fill="#f2c14e"/>'],
  flower: ['ดอกไม้', '<g fill="#f4a7b9"><circle cx="24" cy="13" r="7.5"/><circle cx="34.5" cy="20.5" r="7.5"/><circle cx="30.5" cy="33" r="7.5"/><circle cx="17.5" cy="33" r="7.5"/><circle cx="13.5" cy="20.5" r="7.5"/></g><circle cx="24" cy="24" r="6" fill="#f2c14e"/>'],
  cat: ['แมว', '<polygon points="11,22 13,6 22,15" fill="#f0b27a"/><polygon points="37,22 35,6 26,15" fill="#f0b27a"/><circle cx="24" cy="27" r="14" fill="#f0b27a"/><circle cx="19" cy="26" r="2" fill="#3b2b27"/><circle cx="29" cy="26" r="2" fill="#3b2b27"/><path d="M22 31q2 2 4 0" stroke="#3b2b27" stroke-width="1.5" fill="none" stroke-linecap="round"/><circle cx="24" cy="29.5" r="1.3" fill="#ff9aa2"/>'],
  cake: ['คัพเค้ก', '<path d="M13 26h22l-3 15H16z" fill="#7fa6c9"/><path d="M17 26v15M24 26v15M31 26v15" stroke="#6a8fb3" stroke-width="1.5"/><path d="M11 27a13 11 0 0 1 26 0z" fill="#fbe3dc"/><circle cx="24" cy="12" r="3.5" fill="#d9534f"/>'],
};
const svg = (inner) => `<svg viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function matchGameView({ ui, sfx, state, save, onWin }) {
  const { h } = ui;
  const keys = Object.keys(ICONS);
  const deck = shuffle([...keys, ...keys]);
  let first = null;
  let lock = false;
  let moves = 0;
  let found = 0;
  let started = 0;
  let timer = null;

  const best = state.best.match;
  const movesEl = h('b', { text: '0' });
  const timeEl = h('b', { text: '0:00' });
  const result = h('div', { class: 'match-result', role: 'status' });
  const grid = h('div', { class: 'match-grid' });

  const tick = () => {
    if (!grid.isConnected) return clearInterval(timer);
    timeEl.textContent = fmt((performance.now() - started) / 1000);
  };

  function flip(card) {
    if (lock || card.classList.contains('up')) return;
    if (!started) {
      started = performance.now();
      timer = setInterval(tick, 500);
    }
    card.classList.add('up');
    card.setAttribute('aria-label', ICONS[card.dataset.k][0]);
    sfx.flip();
    if (!first) {
      first = card;
      return;
    }
    moves++;
    movesEl.textContent = moves;
    if (first.dataset.k === card.dataset.k) {
      first.classList.add('matched');
      card.classList.add('matched');
      first = null;
      found++;
      sfx.collect();
      if (found === keys.length) win();
    } else {
      lock = true;
      const a = first;
      first = null;
      setTimeout(() => {
        [a, card].forEach((c) => {
          c.classList.remove('up');
          c.setAttribute('aria-label', 'การ์ดคว่ำ');
        });
        lock = false;
      }, 750);
    }
  }

  function win() {
    clearInterval(timer);
    const secs = Math.round((performance.now() - started) / 1000);
    const isBest = !best || moves < best.moves || (moves === best.moves && secs < best.secs);
    if (isBest) {
      state.best.match = { moves, secs };
      save(state);
    }
    sfx.win();
    onWin?.();
    result.replaceChildren(
      h('p', { class: 'result-title', text: isBest ? 'สถิติใหม่!' : 'จับคู่ครบแล้ว' }),
      h('p', { class: 'muted', text: `เปิด ${moves} ครั้ง ใช้เวลา ${fmt(secs)}${!isBest ? ` · ดีที่สุด ${best.moves} ครั้ง` : ''}` }),
    );
    result.classList.add('show');
  }

  deck.forEach((k) => {
    const card = h('button', { class: 'card', type: 'button', 'aria-label': 'การ์ดคว่ำ', onclick: () => flip(card) });
    card.dataset.k = k;
    card.innerHTML = `<span class="card-inner"><span class="card-face card-back"></span><span class="card-face card-front">${svg(ICONS[k][1])}</span></span>`;
    grid.append(card);
  });

  return h(
    'div',
    { class: 'match' },
    ui.head('มินิเกมบนแล็ปท็อป', 'จับคู่การ์ด'),
    h(
      'p',
      { class: 'match-stats' },
      'เปิดไป ', movesEl, ' ครั้ง · ', timeEl,
      best ? h('span', { class: 'muted', text: ` · ดีที่สุด ${best.moves} ครั้ง` }) : null,
    ),
    grid,
    result,
    h(
      'footer',
      { class: 'sheet-actions' },
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', type: 'button', onclick: () => ui.open(matchGameView({ ui, sfx, state, save, onWin })) }, 'สับการ์ดใหม่'),
    ),
  );
}
