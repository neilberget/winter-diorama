// Saved worlds: the list of them, kept in localStorage, and the two panels that go with it (New and Open).
//
// Each world is one saved game under its own key. The first one lives under the plain key, where the only save used
// to be kept, so a scene from before worlds had names is simply the first world. INDEX holds their names:
//   { current: id, list: [{ id, name, at: when it was last open, day, pic: a small picture }] }
// A save with no entry in the list is given one, so losing the list never loses a world.
export const SAVE_KEY = 'winter-diorama-save-v1';
const INDEX = 'winter-diorama-worlds';
const MAX_NAME = 28;
const keyOf = id => id ? SAVE_KEY + ':' + id : SAVE_KEY;
// #show in the address (or #show=6, for six hours) opens a world kept for a screen left on: it is watched from the
// start and begun again every few hours (see "watching" in main.js). It is a world like the others, in the list as
// On Show, but opening it this way does not make it the one you come back to.
const SHOW_ID = 'show';
const ASKS = /^#show(?:=(\d+(?:\.\d+)?))?$/, asked = ASKS.exec(location.hash);
const SHOW = asked ? +asked[1] || 4 : 0;                   // how many hours a show runs before it starts over; 0 when this is not one

const NAMES = ['Fox Hollow', 'Lantern Hill', 'Quiet Pines', 'Cardinal Wood', 'Long Evening', 'Skaters’ Rest', 'Owl Light', 'Hush', 'Bramble End', 'Snowmelt', 'Three Chimneys',
  'Deer Gate', 'Woodsmoke', 'Half Moon', 'Little Thaw', 'Candle Row', 'The Far Side', 'Juniper Bend', 'Blue Hour', 'Hearthside', 'Mitten Lane', 'Old Orchard'];

/* ---------- the list ---------- */
// Read afresh each time and written straight back, since another tab may have changed it.
function read() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(INDEX)); } catch (e) { /* unreadable: made again from the saves below */ }
  const ok = w => w && typeof w.id === 'string' && typeof w.name === 'string';
  const ix = { current: d && d.current, list: d && Array.isArray(d.list) ? d.list.filter(ok) : [] };
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k !== SAVE_KEY && !k.startsWith(SAVE_KEY + ':')) continue;
      const id = k.slice(SAVE_KEY.length + 1);
      if (!ix.list.some(w => w.id === id)) ix.list.push({ id, name: free(id ? 'Found again' : 'First Snow', ix.list), at: 0 });
    }
  } catch (e) { /* storage is switched off */ }
  return ix;
}
function write(ix) {
  try { localStorage.setItem(INDEX, JSON.stringify(ix)); return true; } catch (e) { return false; }
}
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const taken = (name, list, id) => list.some(w => w.id !== id && same(w.name, name));
function free(name, list) {
  let n = 1, s = name;
  while (taken(s, list)) s = name + ' ' + ++n;
  return s;
}
const tidy = s => s.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

// The world this page has open. Settled once, at the start: another tab opening a different one does not change it.
const here = (() => {
  const ix = read();
  if (SHOW) {
    if (!ix.list.some(w => w.id === SHOW_ID)) { ix.list.push({ id: SHOW_ID, name: free('On Show', ix.list), at: Date.now() }); write(ix); }
    return SHOW_ID;
  }
  // (the show's world is only yours if you opened it yourself: a first visit after a show starts on snow of its own)
  let w = ix.list.find(w => w.id === ix.current) || ix.list.filter(w => w.id !== SHOW_ID).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  if (!w) ix.list.push(w = { id: '', name: 'First Snow', at: Date.now() });
  ix.current = w.id;
  write(ix);
  return w.id;
})();

export const Worlds = {
  key: keyOf(here),
  show: SHOW,
  asks: hash => ASKS.test(hash),                           // is this address a show's?
  name: () => (read().list.find(w => w.id === here) || { name: 'First Snow' }).name,
  many: () => read().list.length > 1,
  // note how this world stands: what the list shows of it
  touch(about) {
    const ix = read(), w = ix.list.find(w => w.id === here);
    if (w) { Object.assign(w, about, { at: Date.now() }); write(ix); }
  }
};

/* ---------- the panels ---------- */
// W: save() (true if it worked), about() ({ day, pic }), tick(), renamed(), and shut(), which closes anything else that is open
export function makeWorldPanels(W) {
  const $ = id => document.getElementById(id);
  const newEl = $('new-world'), openEl = $('open-world'), form = $('new-form'), input = $('new-name'), listEl = $('open-list');
  const btnNew = $('btn-new'), btnOpen = $('btn-open');
  const tell = (id, s) => { $(id).textContent = s || ''; };
  input.maxLength = MAX_NAME;

  // Worlds are changed by starting the page again on another one: nothing of the old scene can be left behind.
  // Where the save does not go through, stay: leaving would lose what has happened since the last one that did.
  function go(id, where, add) {
    if (!W.save()) { tell(where, 'There is no room left to save this world. Delete another one first.'); return; }
    Worlds.touch(W.about());
    const ix = read();
    if (add) ix.list.push(add);
    ix.current = id;
    if (!write(ix)) { tell(where, 'There is no room left to save. Delete a world first.'); return; }
    if (SHOW) history.replaceState(null, '', location.pathname + location.search);      // or the page would come back as the show
    location.reload();
  }

  function show(el, on, back) {
    el.hidden = !on;
    if (!on && back) back.focus();
  }
  const close = () => {
    if (!newEl.hidden) show(newEl, false, btnNew);
    if (!openEl.hidden) show(openEl, false, btnOpen);
  };

  let idea = '';
  btnNew.addEventListener('click', () => {
    W.tick();
    if (!newEl.hidden) return close();
    W.shut(); close();
    const list = read().list, left = NAMES.filter(n => !taken(n, list));
    idea = left.length ? left[Math.floor(Math.random() * left.length)] : free('New Snow', list);
    input.value = ''; input.placeholder = idea;
    tell('new-say', ''); tell('new-kept', Worlds.name() + ' is kept as it is. Open brings it back.');
    show(newEl, true);
    input.focus();
  });
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const name = tidy(input.value) || idea, list = read().list;
    if (taken(name, list)) { tell('new-say', 'There is already a world called ' + name + '.'); input.select(); return; }
    const id = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    go(id, 'new-say', { id, name, at: Date.now() });
  });
  input.addEventListener('input', () => tell('new-say', ''));

  btnOpen.addEventListener('click', () => {
    W.tick();
    if (!openEl.hidden) return close();
    W.shut(); close();
    Worlds.touch(W.about());
    tell('open-say', '');
    list();
    show(openEl, true);
    listEl.querySelector('.world-go').focus();
  });
  for (const id of ['new-close', 'open-close']) $(id).addEventListener('click', close);
  window.addEventListener('keydown', ev => { if (ev.key === 'Escape') close(); });

  const ago = at => {
    if (!at) return '';
    const midnight = t => new Date(t).setHours(0, 0, 0, 0), n = Math.round((midnight(Date.now()) - midnight(at)) / 864e5);
    return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 30 ? n + ' days ago' : 'on ' + new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const btn = (text, label) => { const b = el('button', 'btn', text); b.type = 'button'; b.setAttribute('aria-label', label); return b; };

  function list() {
    listEl.textContent = '';
    const all = read().list.sort((a, b) => (b.id === here) - (a.id === here) || (b.at || 0) - (a.at || 0));
    for (const w of all) listEl.append(row(w));
  }

  function row(w) {
    const mine = w.id === here, li = el('li', 'world' + (mine ? ' here' : ''));
    const goB = el('button', 'world-go'), pic = el('span', 'world-pic'), words = el('span', 'world-words');
    goB.type = 'button';
    if (w.pic) { const img = el('img'); img.src = w.pic; img.alt = ''; pic.append(img); }
    words.append(el('b', '', w.name), el('small', '', [w.day ? 'Day ' + w.day : '', mine ? 'open now' : w.at ? 'last open ' + ago(w.at) : ''].filter(Boolean).join(', ')));
    goB.append(pic, words);
    if (mine) goB.setAttribute('aria-current', 'true');
    goB.addEventListener('click', () => { W.tick(); if (mine) close(); else go(w.id, 'open-say'); });
    const ren = btn('Rename', 'Rename ' + w.name);
    ren.addEventListener('click', () => rename(w, li));
    li.append(goB, ren);
    if (!mine) {
      const del = btn('Delete', 'Delete ' + w.name);
      let armed = false, timer = 0;
      const disarm = () => { armed = false; clearTimeout(timer); del.textContent = 'Delete'; del.classList.remove('sure'); tell('open-say', ''); };
      del.addEventListener('click', () => {
        if (!armed) {
          armed = true; del.textContent = 'Sure?'; del.classList.add('sure');
          tell('open-say', 'Delete ' + w.name + ' for good? Press again to confirm.');
          timer = setTimeout(disarm, 4000);
          return;
        }
        disarm();
        // the save goes first, or it would be found again
        try { localStorage.removeItem(keyOf(w.id)); } catch (e) { /* storage is switched off */ }
        const ix = read();
        ix.list = ix.list.filter(v => v.id !== w.id);
        write(ix);
        list();
        listEl.querySelector('.world-go').focus();
      });
      li.append(del);
    }
    return li;
  }

  function rename(w, li) {
    const f = el('form', 'world-edit'), box = el('input', 'field'), ok = el('button', 'btn', 'Save');
    box.value = w.name; box.maxLength = MAX_NAME; box.setAttribute('aria-label', 'New name for ' + w.name);
    ok.type = 'submit';
    f.append(box, ok);
    li.textContent = ''; li.append(f);
    tell('open-say', '');
    const back = v => { const r = row(v); li.replaceWith(r); r.querySelector('.btn').focus(); tell('open-say', ''); };
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const name = tidy(box.value), ix = read(), v = ix.list.find(v => v.id === w.id);
      if (!v) return list();
      if (!name) { box.focus(); return; }
      if (taken(name, ix.list, w.id)) { tell('open-say', 'There is already a world called ' + name + '.'); box.select(); return; }
      v.name = name;
      write(ix);
      if (w.id === here) W.renamed();
      back(v);
    });
    box.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); back(w); } });      // only leaves the name alone; the panel stays
    box.focus(); box.select();
  }

  return { close };
}
