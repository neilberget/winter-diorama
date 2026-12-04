// The greeting card: a photograph of the scene on a coloured card, with a few words under it, to save as a picture
// or hand to whatever the device shares things with. It knows nothing of the game: main.js gives it
//   photo(w, h, ox, oy)   a canvas of the scene, w by h art pixels, with nothing of the game in it: the middle of the
//                 view, or ox, oy art pixels away from it; its `ox` and `oy` say how far away it really was
//   tall()        whether the window is taller than it is wide (a card starts that way up, then)
//   world()       the name of the world, for the name of the file
//   shut()        close the other panels          tick()   the click a button makes
import { sprite } from './util.js';

const $ = id => document.getElementById(id);
const S = 4;                                             // card pixels to one art pixel of the photograph
// the photograph, in art pixels, each way up
const SHAPE = { wide: [300, 200], tall: [200, 260] };
const EDGE = 44, FOOT = 232;                             // card showing round the photograph, and under it for the words
const INKS = [
  { name: 'Berry red', card: '#8c2a30', deep: '#6f1f26', ink: '#fff4e0', dim: '#f0c9a8', line: '#e8c27a' },
  { name: 'Pine green', card: '#1f4b3b', deep: '#17392d', ink: '#fff4e0', dim: '#bcd6bf', line: '#e8c27a' },
  { name: 'Night blue', card: '#1b2444', deep: '#141b35', ink: '#eef3ff', dim: '#aab6d8', line: '#ffd98a' },
  { name: 'Snow white', card: '#f3efe6', deep: '#e2dccf', ink: '#2a3558', dim: '#6c7696', line: '#b8403a' }
];
const HOLLY = sprite([
  '...gg.......gg...',
  '..gGGg.....gGGg..',
  '.gGGGGg...gGGGGg.',
  'gGGhGGGg.gGGGhGGg',
  '.gGGhGGGgGGGhGGg.',
  '..gGGhGGrGGhGGg..',
  '...gGGGrRrGGGg...',
  '....ggrRrRrgg....',
  '.......rRr.......',
  '........r........'
], { g: '#1f5a3c', G: '#2f7d4f', h: '#4d9a6a', r: '#b8403a', R: '#e2574c' });
const FLAKE = sprite(['..x..', 'x.x.x', '.xxx.', 'xxxxx', '.xxx.', 'x.x.x', '..x..'], { x: '#ffffff' });
const FONT = '"Pixelify Sans", ui-monospace, Menlo, Consolas, monospace';

export function makeCard(W) {
  const el = $('card'), pic = $('card-pic'), words = $('card-words'), from = $('card-from'), say = $('card-say'), shareB = $('card-share');
  let shot = null, shape = 'wide', ink = 0, file = null, n = 0, ox = 0, oy = 0;

  // Draw the whole card into `pic` at full size; the page shows it smaller.
  function draw() {
    if (!shot) return;
    const K = INKS[ink], [pw, ph] = SHAPE[shape], w = pw * S + EDGE * 2, h = ph * S + EDGE + FOOT, g = pic.getContext('2d');
    pic.width = w; pic.height = h;
    g.imageSmoothingEnabled = false;
    g.fillStyle = K.card; g.fillRect(0, 0, w, h);
    g.fillStyle = K.deep;                                // a darker edge all round, like the bevel of a mount
    g.fillRect(0, 0, w, S * 2); g.fillRect(0, h - S * 2, w, S * 2); g.fillRect(0, 0, S * 2, h); g.fillRect(w - S * 2, 0, S * 2, h);
    // the photograph, a pixel of the scene to a square of four, inside a thin line
    g.fillStyle = K.line; g.fillRect(EDGE - S * 2, EDGE - S * 2, pw * S + S * 4, ph * S + S * 4);
    g.fillStyle = K.card; g.fillRect(EDGE - S, EDGE - S, pw * S + S * 2, ph * S + S * 2);
    g.drawImage(shot, 0, 0, pw, ph, EDGE, EDGE, pw * S, ph * S);
    // the words, as big as will fit between the sprigs, and who they are from under them
    const text = words.value.trim(), who = from.value.trim(), mid = w / 2, top = EDGE + ph * S, room = w - EDGE * 2 - 260;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    let size = 92;
    do { g.font = '600 ' + size + 'px ' + FONT; size -= 4; } while (size > 36 && g.measureText(text).width > room);
    const y = top + (who ? 104 : 132);
    g.fillStyle = K.deep; g.fillText(text, mid + S, y + S);
    g.fillStyle = K.ink; g.fillText(text, mid, y);
    const half = Math.max(120, g.measureText(text).width / 2);
    if (who) { g.font = '500 44px ' + FONT; g.fillStyle = K.dim; g.fillText(who, mid, y + 72); }
    // a sprig of holly either side, and a few flakes let fall across the foot of the card
    const hs = 6, hx = Math.min(half + 34, room / 2 + 20), hy = y - 62;
    g.drawImage(HOLLY, mid - hx - HOLLY.width * hs, hy, HOLLY.width * hs, HOLLY.height * hs);
    g.save(); g.translate(mid + hx + HOLLY.width * hs, hy); g.scale(-1, 1); g.drawImage(HOLLY, 0, 0, HOLLY.width * hs, HOLLY.height * hs); g.restore();
    g.globalAlpha = ink === 3 ? 0 : 0.5;
    for (const [fx, fy, fs] of [[0.06, 0.2, 4], [0.13, 0.66, 3], [0.94, 0.24, 4], [0.87, 0.7, 3], [0.2, 0.12, 2], [0.8, 0.14, 2]]) g.drawImage(FLAKE, Math.round(w * fx), Math.round(top + FOOT * fy), FLAKE.width * fs, FLAKE.height * fs);
    g.globalAlpha = 1;
    // the file, got ready now: sharing must happen in the same breath as the press that asks for it
    const turn = ++n;
    file = null;
    pic.toBlob(b => {
      if (turn !== n || !b) return;
      file = new File([b], name(), { type: 'image/png' });
      shareB.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
    }, 'image/png');
  }
  const name = () => (W.world() || 'winter').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-card.png';
  function take() { const [w, h] = SHAPE[shape]; shot = W.photo(w, h, ox, oy); ox = shot.ox; oy = shot.oy; draw(); }
  // The picture can be pulled about under the card to choose what is in it. It is taken again, not slid: the scene
  // has gone on meanwhile. (From the keys, the arrows do the same.)
  let pull = null;
  pic.addEventListener('pointerdown', ev => { if (ev.button) return; pull = [ev.clientX, ev.clientY]; pic.setPointerCapture(ev.pointerId); ev.preventDefault(); });
  pic.addEventListener('pointermove', ev => {
    if (!pull || !shot) return;
    const k = pic.width / (pic.getBoundingClientRect().width || pic.width) / S;      // art pixels to one of the page's
    ox -= (ev.clientX - pull[0]) * k; oy -= (ev.clientY - pull[1]) * k;
    pull = [ev.clientX, ev.clientY];
    take();
  });
  for (const t of ['pointerup', 'pointercancel']) pic.addEventListener(t, () => { pull = null; });
  pic.addEventListener('keydown', ev => {
    const d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[ev.key];
    if (!d || !shot) return;
    ox += d[0]; oy += d[1]; take();
    ev.preventDefault(); ev.stopPropagation();
  });
  function setShape(s) {
    shape = s;
    el.classList.toggle('tall', s === 'tall');
    $('card-wide').setAttribute('aria-pressed', String(s === 'wide')); $('card-tall').setAttribute('aria-pressed', String(s === 'tall'));
  }
  const tell = t => { say.textContent = t; };
  function close() { if (!el.hidden) { el.hidden = true; shot = null; } }
  function open() {
    W.shut();
    el.hidden = false; tell(''); ox = oy = 0;
    if (!words.value) words.value = 'Merry Christmas';
    take();
    // the lettering may not have arrived yet the first time: draw again when it has
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('600 92px "Pixelify Sans"'), document.fonts.load('500 44px "Pixelify Sans"')]).then(() => { if (!el.hidden) draw(); }, () => {});
  }

  INKS.forEach((K, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ink'; b.title = K.name; b.setAttribute('aria-label', K.name); b.setAttribute('aria-pressed', String(i === ink));
    b.style.background = K.card;
    b.addEventListener('click', () => { W.tick(); ink = i; for (const o of $('card-inks').children) o.setAttribute('aria-pressed', String(o === b)); draw(); });
    $('card-inks').appendChild(b);
  });
  $('btn-card').addEventListener('click', () => { W.tick(); if (el.hidden) { setShape(W.tall() ? 'tall' : 'wide'); open(); } else close(); });
  $('card-close').addEventListener('click', () => { W.tick(); close(); });
  $('card-wide').addEventListener('click', () => { W.tick(); setShape('wide'); take(); });
  $('card-tall').addEventListener('click', () => { W.tick(); setShape('tall'); take(); });
  $('card-again').addEventListener('click', () => { W.tick(); take(); tell('Taken again.'); });
  words.addEventListener('input', draw); from.addEventListener('input', draw);
  $('card-form').addEventListener('submit', ev => {
    ev.preventDefault(); W.tick();
    if (!file) { tell('One moment.'); return; }
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    tell('Saved as ' + file.name + '.');
  });
  shareB.addEventListener('click', () => {
    W.tick();
    if (!file) return;
    navigator.share({ files: [file], title: words.value.trim() || 'A winter card' }).then(() => tell('Sent.'), e => { if (e && e.name !== 'AbortError') tell('That could not be shared from here. Save the picture and send that.'); });
  });
  return { close, open };
}
