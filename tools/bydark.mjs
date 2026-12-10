// Two things that start and are over by dark, on a village with a street (doingsSave).
// Somebody is being looked for: a child wanders off in the afternoon and stays where they went; somebody from their
// house goes round the places a child might be, calling at each, and finds them at the last; they walk home together,
// and the clock dawdles meanwhile. Then the kettle: a hard frost freezes the well, whoever comes for water goes to the
// bakery for the kettle while somebody else stands by with the bucket, and the well is open again.
// Saves a picture of each stage, with a close-up, and fails if a check does or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/bydark.mjs            -> tools/out/bydark-*.png
//   node tools/bydark.mjs search     (or kettle: one of them)
import { open } from './drive.mjs';
import { doingsSave } from './scene.mjs';
import { MOMENTS } from '../src/life.js';

const out = n => new URL('./out/bydark-' + n + '.png', import.meta.url).pathname;
const only = process.argv[2] || '';
const g = await open({ width: 1500, height: 900 });
const D = x => g.ev('window.diorama.' + x);
const step = s => D(`step(${s})`);
const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
let bad = 0;
const check = (ok, what, more = '') => { console.log((ok ? '  ok    ' : '  FAIL  ') + what + (more ? '  (' + more + ')' : '')); if (!ok) bad++; };
async function close(name, x, y, w = 240, h = 150) {
  await g.lookAt(x, y); await g.wait(150);
  const [px, py] = await D(`toPage(${x - w / 2}, ${y - h / 2})`), [qx, qy] = await D(`toPage(${x + w / 2}, ${y + h / 2})`);
  await g.shot(out(name), { x: px, y: py, width: qx - px, height: qy - py, scale: 2 });
}
// run the scene a little at a time until something is so (or the time is up); says how long it took, or -1
async function until(test, secs, each = 0.25) {
  for (let t = 0; t < secs; t += each) { await step(each); if (await g.ev(`(() => { const d = window.diorama, h = d.hunt(); return !!(${test}); })()`)) return t + each; }
  return -1;
}
// where somebody is, and what they are doing
const whereIs = async name => { const f = (await g.info()).folk.find(s => s.startsWith(name + ' ') || s.startsWith(name + ':')), m = f && /: (.*) @(\d+),(\d+)$/.exec(f); return m ? { doing: m[1], x: +m[2], y: +m[3] } : null; };
const hour = async () => (await g.info()).time;
// the usual street, with a swing as well, so that there are three places a child of the middle house might be; and a
// village that has seen everything else already, or the first time of each thing would be all its diary had room for
function scene() {
  const s = doingsSave();
  s.items.push(['oak', 706, 256, 993, 'swing', 0, 0]);
  s.found = Object.keys(MOMENTS).filter(k => k !== 'search' && k !== 'kettle').map(k => 'moment:' + k);
  return s;
}

try {
  if (!only || only === 'search') {
    console.log('somebody is being looked for');
    await g.start({ ...scene(), time: 15.2 });
    await set(15.2); await step(1);
    await D('setDay(3)');                                // (not the day everybody moved in, which is all a diary has room for)
    let kid = null;
    for (let t = 0; t < 30 && !kid; t += 0.5) { kid = await D(`send('lost')`); if (!kid) await step(0.5); }
    const h0 = await D('hunt()');
    check(!!kid, 'a child wanders off', kid ? kid + ', to ' + h0.place + '; to be tried: ' + h0.tries.join(', ') : 'nobody free in 30 s');
    if (kid) {
      const t1 = await until('h && h.there', 80);
      let k = await whereIs(kid);
      check(t1 > 0, 'and gets there, and stays', t1 > 0 ? k.doing + ', after ' + t1 + ' s' : JSON.stringify(await D('hunt()')));
      await close('search-0-gone', k.x, k.y - 10);
      const line = (await D('news()')).line;
      check(line.includes('not home yet'), 'the day\'s line says so', line);
      const t2 = await until('h && h.out', 40);
      const h1 = await D('hunt()'), from = await hour();
      check(t2 > 0, 'somebody at home notices, and sets out', t2 > 0 ? h1.seeker + ' after ' + t2 + ' s, at ' + from.toFixed(1) + ': ' + await g.status() : JSON.stringify(h1));
      check((await D('moments()')).includes('moment:search'), 'and it is in the field notes');
      // round the places: what is called at each
      const said = new Set();
      let shown = false, t3 = -1;
      for (let t = 0; t < 200; t += 0.25) {
        await step(0.25);
        const says = (await D('news()')).says;
        for (const s of says) said.add(s);
        if (says.length && !shown) { shown = true; const s = await whereIs(h1.seeker); if (s) { await close('search-1-calling', s.x, s.y - 12); await g.shot(out('search-1-calling-wide')); } }
        const h = await D('hunt()');
        if (!h || h.found) { t3 = t; break; }
      }
      const h2 = await D('hunt()');
      console.log('   said:', [...said].join(' | '));
      check(t3 >= 0 && h2 && h2.found === h1.seeker, 'they try the other places first, and find them at the last', h2 ? 'found by ' + h2.found + ' after ' + t3 + ' s' : 'no search left');
      check([...said].some(s => s.includes(kid + '!')), 'calling at each', [...said].filter(s => s.startsWith(h1.seeker)).join(' | '));
      await step(0.4);
      k = await whereIs(kid);
      if (k) { await close('search-2-found', k.x, k.y - 12); await g.shot(out('search-2-found-wide')); }
      console.log('   status:', await g.status());
      const t4 = await until('h && h.down', 20);
      await step(3);
      k = await whereIs(kid);
      const s = await whereIs(h1.seeker);
      if (k && s) await close('search-3-home', (k.x + s.x) / 2, (k.y + s.y) / 2 - 10);
      check(t4 > 0 && k && s && Math.hypot(k.x - s.x, k.y - s.y) < 40, 'down they come, and home together', k && s ? kid + ' ' + k.doing + ', ' + h1.seeker + ' ' + s.doing + ', ' + Math.round(Math.hypot(k.x - s.x, k.y - s.y)) + ' px apart' : '');
      const t5 = await until('!h', 120);
      const to = await hour();
      check(t5 > 0, 'and it is over', 'from ' + from.toFixed(1) + ' to ' + to.toFixed(1) + ' by the clock');
      check(to < 19.5, 'by dark, or near enough', to.toFixed(1));
      const d = await D('diary()');
      // (unless the day already had two things of more note: a new village puts up its board and paces out a hall the same afternoon)
      const full = (d.today || []).length > 1 && d.today.every(e => e[0] >= 5);
      check(full || (d.today || []).some(e => e[1].includes('was late home')), 'the diary has it' + (full ? ', or had a fuller day' : ''), JSON.stringify(d.today));
      const who = d.who.find(w => w.name === h1.seeker), child = d.who.find(w => w.name === kid);
      check(who && who.touched.includes('went looking for ' + kid), 'and so does whoever went looking', who ? who.touched + ' ' + (child ? child.touched : '') : '');
    }
  }

  if (!only || only === 'kettle') {
    console.log('the kettle');
    await g.start({ ...scene(), time: 7.2 });
    await set(7.2); await step(1);
    await D('setDay(3)');
    const all = await D('items()'), wi = all.findIndex(i => i.type === 'well'), well = all[wi];
    await D('frost()');
    const form = async () => (await D('items()'))[wi];
    check((await form()).form === 'frozen', 'a hard frost, and the well is frozen', well.form + ' -> ' + (await form()).form);
    check((await D('news()')).line === 'The well is frozen.', 'the day\'s line says so', (await D('news()')).line);
    await close('kettle-0-frozen', well.x, well.y - 8);
    const folk = async re => (await g.info()).folk.filter(s => re.test(s));
    let sent = null, t1 = -1;
    for (let t = 0; t < 120; t += 0.25) {
      if (!sent && (sent = await D(`send('water')`))) console.log('   sent', sent);
      await step(0.25);
      if ((await folk(/off for the kettle/)).length) { t1 = t; break; }
    }
    check(t1 >= 0, 'whoever comes for water goes for the kettle, and not the axe', (await folk(/kettle/)).join('; '));
    const t2 = await until(`d.info().folk.some(s => /bringing the kettle/.test(s))`, 60);
    await step(1.5);
    const who = (await folk(/bringing the kettle/))[0], m = who && /@(\d+),(\d+)$/.exec(who);
    if (m) await close('kettle-1-carried', +m[1], +m[2] - 10);
    check(t2 > 0, 'out of the bakery with it, steaming', who || '');
    const t3 = await until(`d.info().folk.some(s => /thawing the well/.test(s))`, 80);
    await step(1.6);
    const by = await folk(/thawing the well|waiting with the bucket/);
    check(t3 > 0 && by.length === 2, 'two of them at the well: one with the kettle, one with the bucket', by.join('; '));
    await close('kettle-2-steam', well.x, well.y - 12);
    await g.shot(out('kettle-2-steam-wide'));
    const t4 = await until(`d.items()[${wi}].form !== 'frozen'`, 30);
    check(t4 > 0 && (await form()).form === well.form, 'steam, a wait, and it is open, and the well it was', (await form()).form + ' after ' + t4 + ' s: ' + await g.status());
    const t5 = await until(`d.items()[${wi}].uses > ${well.uses}`, 30);
    await step(0.3);
    await close('kettle-3-bucket', well.x, well.y - 12);
    check(t5 > 0, 'and the bucket goes down again', 'buckets drawn ' + well.uses + ' -> ' + (await form()).uses);
    check((await D('moments()')).includes('moment:kettle'), 'in the field notes');
    const d = await D('diary()');
    // (the day's line may go to something weightier: a new village digs things up and puts up its board the same morning)
    const kept = d.who.filter(w => [w.top, w.late].some(e => e && e[1].includes('kettle'))).map(w => w.touched);
    check(kept.length > 0, 'and whoever did it is remembered for it', kept.join(' ') + ' Today: ' + JSON.stringify(d.today));
    // knocked open by you before they are back with it: found done, as before
    for (let t = 0; t < 30 && (await form()).form !== 'frozen'; t++) { await D('frost()'); await step(1); }      // (not while somebody is at it)
    check((await form()).form === 'frozen', 'frozen again');
    for (let k = 0; k < 3; k++) await D(`touch(${wi})`);
    check((await form()).form === well.form, 'three knocks from you still open it', (await form()).form);
  }
  if (g.errors.length) { console.error('page errors:', g.errors); bad++; }
  console.log(bad ? bad + ' failed' : 'all as it should be');
  if (bad) process.exitCode = 1;
} finally {
  await g.close();
}
