import { save } from './store.js';

// Small DOM builder. Text always goes in through textContent, never innerHTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const fmtDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const today = () => new Date().toISOString().slice(0, 10);
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function downscale(file, max = 900) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('not an image'));
    };
    img.src = url;
  });
}

export function createUI({ state, onMemoryChange, sfx }) {
  const modal = document.getElementById('modal');
  const sheet = modal.querySelector('.sheet');
  const toastEl = document.getElementById('toast');
  let open = false;
  let toastTimer;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
  }
  function show(view, cls = '') {
    sheet.className = `sheet ${cls}`;
    sheet.replaceChildren(view);
    sheet.scrollTop = 0;
    if (!open) {
      modal.classList.add('open');
      open = true;
      sfx?.open();
    }
    (sheet.querySelector('[autofocus]') || sheet.querySelector('button'))?.focus({ preventScroll: true });
  }
  function close() {
    if (!open) return;
    modal.classList.remove('open');
    open = false;
    sfx?.close();
    document.activeElement?.blur();
  }
  modal.addEventListener('pointerdown', (e) => e.target === modal && close());
  addEventListener('keydown', (e) => open && e.key === 'Escape' && close());

  // Saves, and undoes the change if the browser is out of space.
  function commit(change, undo) {
    change();
    if (save(state)) return true;
    undo();
    toast('บันทึกไม่สำเร็จ พื้นที่เก็บในเบราว์เซอร์เต็ม ลองใช้รูปที่เล็กลงหรือน้อยลง');
    return false;
  }

  const closeBtn = () => h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'ปิด', onclick: close }, '×');
  const head = (eyebrow, title) =>
    h('header', { class: 'sheet-head' }, h('div', {}, h('p', { class: 'eyebrow', text: eyebrow }), h('h2', { text: title })), closeBtn());

  // ----- letters -----
  function mailboxView() {
    const letters = [...state.letters].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return h(
      'div',
      { class: 'mailbox' },
      head('กล่องจดหมายรัก', letters.length ? `${letters.length} ฉบับ` : 'ยังว่างอยู่'),
      letters.length
        ? h(
            'ul',
            { class: 'envelopes' },
            letters.map((l) =>
              h(
                'li',
                {},
                h(
                  'button',
                  { class: 'envelope', type: 'button', onclick: () => show(readView(l.id), 'paper') },
                  h('span', { class: 'flap', 'aria-hidden': 'true' }),
                  h('span', { class: 'seal', 'aria-hidden': 'true' }),
                  h('span', { class: 'env-to', text: `ถึง ${l.to || 'เธอ'}` }),
                  h('span', { class: 'env-title', text: l.title || 'ไม่มีหัวเรื่อง' }),
                  h('span', { class: 'env-meta', text: [l.from && `จาก ${l.from}`, fmtDate(l.date)].filter(Boolean).join(' · ') }),
                ),
              ),
            ),
          )
        : h('p', { class: 'empty', text: 'ยังไม่มีจดหมายเลย ลองเขียนฉบับแรกดูไหม' }),
      h(
        'footer',
        { class: 'sheet-actions' },
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn primary', type: 'button', onclick: () => show(editView(null), 'paper') }, 'เขียนจดหมายใหม่'),
      ),
    );
  }

  function readView(id) {
    const l = state.letters.find((x) => x.id === id);
    if (!l) return mailboxView();
    return h(
      'div',
      {},
      h(
        'header',
        { class: 'sheet-head' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => show(mailboxView()) }, '← กล่องจดหมาย'),
        closeBtn(),
      ),
      h(
        'article',
        { class: 'letter unfold' },
        h('p', { class: 'letter-date', text: fmtDate(l.date) }),
        h('h2', { class: 'letter-title', text: l.title || 'ไม่มีหัวเรื่อง' }),
        h('p', { class: 'letter-to', text: `ถึง ${l.to || 'เธอ'}` }),
        h('div', { class: 'letter-body', text: l.body }),
        h('p', { class: 'letter-from', text: `จาก ${l.from || 'ฉัน'}` }),
      ),
      h(
        'footer',
        { class: 'sheet-actions' },
        h(
          'button',
          {
            class: 'btn ghost danger',
            type: 'button',
            onclick: () => {
              if (!confirm('ลบจดหมายฉบับนี้ใช่ไหม ลบแล้วกู้คืนไม่ได้')) return;
              const before = state.letters;
              if (commit(() => (state.letters = before.filter((x) => x.id !== id)), () => (state.letters = before))) show(mailboxView());
            },
          },
          'ลบ',
        ),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn primary', type: 'button', onclick: () => show(editView(id), 'paper') }, 'แก้ไข'),
      ),
    );
  }

  function editView(id) {
    const l = id ? state.letters.find((x) => x.id === id) : null;
    const field = (label, input) => h('label', { class: 'field' }, h('span', { text: label }), input);
    const to = h('input', { name: 'to', value: l?.to ?? '', placeholder: 'เธอ', maxlength: 60 });
    const from = h('input', { name: 'from', value: l?.from ?? '', placeholder: 'ฉัน', maxlength: 60 });
    const title = h('input', { name: 'title', value: l?.title ?? '', placeholder: 'เช่น วันที่เราเจอกัน', maxlength: 80, autofocus: !l });
    const date = h('input', { name: 'date', type: 'date', value: l?.date ?? today() });
    const body = h('textarea', { name: 'body', rows: 10, placeholder: 'เขียนสิ่งที่อยากบอก…', autofocus: !!l });
    body.value = l?.body ?? '';
    const error = h('p', { class: 'error', role: 'alert' });

    const back = () => show(l ? readView(l.id) : mailboxView(), l ? 'paper' : '');
    return h(
      'form',
      {
        class: 'letter-form',
        onsubmit: (e) => {
          e.preventDefault();
          if (!body.value.trim()) {
            error.textContent = 'ยังไม่ได้เขียนข้อความเลย';
            body.focus();
            return;
          }
          const data = {
            to: to.value.trim(),
            from: from.value.trim(),
            title: title.value.trim(),
            date: date.value,
            body: body.value.replace(/\s+$/, ''),
          };
          let savedId = id;
          const ok = l
            ? (() => {
                const prev = { ...l };
                return commit(() => Object.assign(l, data), () => Object.assign(l, prev));
              })()
            : commit(
                () => state.letters.push({ id: (savedId = newId()), ...data }),
                () => state.letters.pop(),
              );
          if (ok) {
            toast('บันทึกจดหมายแล้ว');
            show(readView(savedId), 'paper');
          }
        },
      },
      head(l ? 'แก้ไขจดหมาย' : 'จดหมายฉบับใหม่', l ? l.title || 'ไม่มีหัวเรื่อง' : 'เขียนถึงใครสักคน'),
      h('div', { class: 'row' }, field('ถึง', to), field('จาก', from)),
      h('div', { class: 'row' }, field('หัวเรื่อง', title), field('วันที่', date)),
      field('ข้อความ', body),
      error,
      h(
        'footer',
        { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', type: 'button', onclick: back }, 'ยกเลิก'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn primary', type: 'submit' }, 'บันทึก'),
      ),
    );
  }

  // ----- memory frames -----
  function memoryView(i) {
    const m = state.memories[i];
    return h(
      'div',
      { class: 'memory' },
      head(`ความทรงจำ ${i + 1} จาก ${state.memories.length}`, m.title || 'ยังไม่มีชื่อ'),
      m.image ? h('img', { class: 'memory-photo', src: m.image, alt: m.title }) : h('div', { class: 'memory-photo placeholder', text: 'ยังไม่มีรูป' }),
      m.date && h('p', { class: 'memory-date', text: fmtDate(m.date) }),
      h('p', { class: `memory-text${m.text ? '' : ' muted'}`, text: m.text || 'ยังไม่ได้เขียนอะไรไว้ กดแก้ไขเพื่อเล่าความทรงจำนี้' }),
      h(
        'footer',
        { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', type: 'button', disabled: i === 0, onclick: () => show(memoryView(i - 1)) }, '← ก่อนหน้า'),
        h('button', { class: 'btn ghost', type: 'button', disabled: i === state.memories.length - 1, onclick: () => show(memoryView(i + 1)) }, 'ถัดไป →'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn primary', type: 'button', onclick: () => show(memoryEdit(i)) }, 'แก้ไข'),
      ),
    );
  }

  function memoryEdit(i) {
    const m = state.memories[i];
    let image = m.image;
    const field = (label, input) => h('label', { class: 'field' }, h('span', { text: label }), input);
    const title = h('input', { value: m.title, maxlength: 40, autofocus: true });
    const date = h('input', { type: 'date', value: m.date });
    const text = h('textarea', { rows: 6, placeholder: 'เล่าว่าวันนั้นเกิดอะไรขึ้น…' });
    text.value = m.text;
    const preview = h('div', { class: 'photo-preview' });
    const removeBtn = h('button', { class: 'btn ghost danger', type: 'button' }, 'เอารูปออก');
    const renderPreview = () => {
      preview.replaceChildren(image ? h('img', { src: image, alt: '' }) : h('span', { text: 'ยังไม่มีรูป' }));
      removeBtn.hidden = !image;
    };
    removeBtn.addEventListener('click', () => {
      image = null;
      renderPreview();
    });
    const file = h('input', {
      type: 'file',
      accept: 'image/*',
      class: 'visually-hidden',
      id: `photo-${i}`,
      onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try {
          image = await downscale(f);
          renderPreview();
        } catch {
          toast('เปิดไฟล์นี้ไม่ได้ ลองเลือกรูปอื่น');
        }
      },
    });
    renderPreview();

    return h(
      'form',
      {
        onsubmit: (e) => {
          e.preventDefault();
          const prev = { ...m };
          const ok = commit(
            () => Object.assign(m, { title: title.value.trim(), date: date.value, text: text.value.replace(/\s+$/, ''), image }),
            () => Object.assign(m, prev),
          );
          if (ok) {
            onMemoryChange(i);
            toast('บันทึกความทรงจำแล้ว');
            show(memoryView(i));
          }
        },
      },
      head('แก้ไขความทรงจำ', m.title || 'ยังไม่มีชื่อ'),
      h('div', { class: 'photo-row' }, preview, h('div', { class: 'photo-actions' }, file, h('label', { class: 'btn', for: `photo-${i}` }, 'เลือกรูป'), removeBtn)),
      h('div', { class: 'row' }, field('ชื่อความทรงจำ', title), field('วันที่', date)),
      field('เรื่องราว', text),
      h(
        'footer',
        { class: 'sheet-actions' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => show(memoryView(i)) }, 'ยกเลิก'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn primary', type: 'submit' }, 'บันทึก'),
      ),
    );
  }

  return {
    openMailbox: () => show(mailboxView()),
    openMemory: (i) => show(memoryView(i)),
    open: show,
    close,
    toast,
    head,
    h,
    isOpen: () => open,
  };
}
