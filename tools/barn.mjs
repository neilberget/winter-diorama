// Watches a village build a barn and the animals come to it. Saves a picture at each stage, each with a close-up of
// the barn and its yard, and fails if a check does or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/barn.mjs              -> tools/out/barn-*.png   (six households, most of them families: pacing it out, raising it, who turns up)
//   node tools/barn.mjs day          -> a barn that has stood a while, through a day: feeding, the yard, dusk, the lamp at night
//   node tools/barn.mjs sheet        -> every animal in every pose, enlarged, on snow
import { open } from './drive.mjs';
import { farmSave } from './scene.mjs';

const kind = process.argv[2] || '';
const out = n => new URL('./out/barn-' + (kind ? kind + '-' : '') + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1500, height: 900 });
let bad = 0;
const check = (what, ok, extra = '') => { console.log(ok ? 'ok   ' : 'WRONG', what, extra); if (!ok) bad++; };
const barnOf = async () => (await g.ev(`window.diorama.items().filter(i => i.type === 'barn')`))[0];
const stock = async () => (await g.ev('window.diorama.stock()'))[0] || { stock: [] };
// the whole view, and the barn and its yard four times as large
const shots = async name => {
  const b = await barnOf();
  await g.wait(250);
  await g.shot(out(name));
  if (!b) return;
  const [x0, y0] = await g.ev(`window.diorama.toPage(${b.x - 95}, ${b.y - 70})`), [x1, y1] = await g.ev(`window.diorama.toPage(${b.x + 95}, ${b.y + 50})`);
  await g.shot(out(name + '-close'), { x: x0, y: y0, width: x1 - x0, height: y1 - y0, scale: 4 });
};
const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
const step = s => g.ev(`window.diorama.step(${s})`);
try {
  if (kind === 'sheet') {
    await g.start(farmSave(600));
    await g.ev(`Promise.all([import('/src/sprites.js'), import('/src/works.js')]).then(([S, K]) => {
      const c = document.createElement('canvas'); c.width = 300; c.height = 180;
      c.style.cssText = 'position:fixed;left:0;top:0;width:1500px;height:900px;image-rendering:pixelated;z-index:99';
      const x = c.getContext('2d'); x.fillStyle = '#eaf1f9'; x.fillRect(0, 0, 300, 180);
      [['sheep', 0], ['sheep', 1], ['sheep', 2], ['goat', 0], ['cow', 0], ['donkey', 0], ['hen', 0], ['hen', 1], ['hen', 2]].forEach(([kd, n], row) => {
        ['stand', 'walk0', 'walk1', 'eat'].forEach((p, k) => { for (const d of [1, -1]) { const im = S.stock(kd, n, p, d), X = 4 + k * 38 + (d < 0 ? 19 : 0), Y = 16 + row * 16; x.fillStyle = '#bfcfe6'; x.fillRect(X + 1, Y - 1, im.width - 2, 1); x.drawImage(im, X, Y - im.height); } });
      });
      [0, 1, 2].forEach(k => { const im = S.hay(k); x.drawImage(im, 4 + k * 16, 172 - im.height); });
      ['front', 'side', 'back'].forEach((p, k) => x.drawImage(S.person(3, false, p, 2, 1, 'hay'), 56 + k * 18, 158));
      [['site', 2], ['rising', 5], ['rising', 8], ['rising', 11], ['rising', 14], ['rising', 17], ['built', 18]].forEach(([f, n], k) => { const L = K.workLook('barn', f, n); x.drawImage(L.img, 160 + (k % 2) * 68, 2 + (k >> 1) * 44 - (k === 6 ? 0 : 0)); });
      document.body.appendChild(c);
    })`);
    await g.wait(200);
    await g.shot(out('all'), { x: 0, y: 0, width: 1500, height: 900 });
  } else if (kind === 'day') {
    await g.start({ ...farmSave(600), time: 7.2 });
    await g.lookAt(520, 350);
    for (const [name, h, secs] of [['1-first-light', 7.2, 4], ['2-morning', 8.0, 50], ['3-fed', 9, 30], ['4-midday', 11.5, 60], ['5-afternoon', 14.4, 45], ['6-dusk', 16.4, 14], ['7-evening', 17.6, 20], ['8-night', 21, 6]]) {
      await g.ev(`window.diorama.weather('clear')`);      // a blizzard keeps everyone in, people and animals both
      await set(h); await step(secs);
      await shots(name);
      const s = await stock(), i = await g.info();
      console.log(name.padEnd(14), 'at', i.time.toFixed(1) + 'h', 'hay', s.hay, '|', s.stock.join('; '));
      for (const f of i.folk.filter(f => /animals|hello/.test(f))) console.log('   ', f);
      if (name === '4-midday') check('at midday they are all out', s.stock.length === 9 && s.stock.every(a => !a.includes('indoors')));
      if (name === '8-night') check('at night they are all in', s.stock.every(a => a.includes('indoors')));
    }
    const seen = await g.ev('window.diorama.moments()');
    check('somebody fed them', seen.includes('moment:feed'), seen.filter(k => /feed|perch|stock/.test(k)).join(', '));
    console.log('the goat', seen.includes('moment:perch') ? 'found the boulder' : 'did not get up on the boulder this time');
  } else {
    await g.start(farmSave());
    await g.lookAt(520, 350);
    let was = '', mins = 0, b = null;
    for (; mins < 50 && !(b && b.form === 'built') && !g.errors.length; mins++) {
      await step(60);
      b = await barnOf();
      const now = b ? b.form + ' ' + (b.form === 'built' ? '' : b.uses >> 1) : '';
      if (now !== was) { was = now; console.log('minute', mins + 1, 'at', (await g.info()).time.toFixed(1) + 'h: barn', b.form, '(' + b.uses + ' loads) at', b.x + ',' + b.y); await g.lookAt(b.x, b.y - 10); await shots((mins + 1) + '-' + b.form); }
    }
    check('the village built a barn', !!b && b.form === 'built', 'in ' + mins + ' minutes');
    const others = await g.ev(`window.diorama.items().filter(i => ['belfry', 'hall', 'sauna'].includes(i.type)).map(i => i.type)`);
    check('with families about, the barn came first', !others.length, others.join(', '));
    let n = 0;
    for (let k = 0; k < 40 && n < 9 && !g.errors.length; k++) {
      await step(30);
      const s = await stock();
      if (s.stock.length !== n) { n = s.stock.length; console.log('after', (k + 1) * 30, 'seconds more, at', (await g.info()).time.toFixed(1) + 'h:', s.stock.join('; ')); await shots('came-' + n); }
    }
    check('all nine animals came', n === 9, n + ' of them');
    check('it is in the field notes', (await g.ev('window.diorama.moments()')).includes('moment:stock'));
  }
  check('no page errors', !g.errors.length, g.errors.join('; '));
} finally { await g.close(); }
process.exitCode = bad ? 1 : 0;
