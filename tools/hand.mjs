// What the village makes of what you do: lights you hang, and the three things you can see to for it.
// A village with a street (doingsSave). Lights go up on the inn and between two street lamps: people sent along the
// street stop under them, the save keeps them as news, and that evening somebody says who must have done it. Then the
// hands: two street lamps lit with real clicks before the lamplighter comes round, and all of them the next time; a
// bird table filled, and an empty one; a frozen well knocked open. Each is found done by whoever comes for it.
// Saves a picture of each, with a close-up, and fails if a check does or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/hand.mjs              -> tools/out/hand-*.png
//   node tools/hand.mjs lights       (or lamps, table, well: one of them)
import { open } from './drive.mjs';
import { doingsSave } from './scene.mjs';

const out = n => new URL('./out/hand-' + n + '.png', import.meta.url).pathname;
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
async function until(test, secs, each = 0.5) {
  for (let t = 0; t < secs; t += each) { await step(each); if (await g.ev(`(() => { const n = window.diorama.news(), d = window.diorama; return !!(${test}); })()`)) return t + each; }
  return -1;
}
// the same, having somebody go and do one thing as soon as anybody is indoors, awake and free to (somebody may go of their own accord first)
async function untilSent(what, test, secs) {
  let sent = null;
  for (let t = 0; t < secs; t += 0.25) {
    if (!sent && (sent = await D(`send('${what}')`))) console.log('   sent', sent);
    await step(0.25);
    if (await g.ev(`(() => { const n = window.diorama.news(), d = window.diorama; return !!(${test}); })()`)) return t + 0.25;
  }
  return -1;
}
const items = () => D('items()');
const find = async (type, form) => (await items()).findIndex(i => i.type === type && (!form || i.form === form));
const moments = async () => D('moments()');
// the scene: the usual street, with an empty bird table by a house
function scene() {
  const s = doingsSave();
  s.items.push(['feeder', 520, 232, 991, 'bare', 0, 0]);
  return s;
}

try {
  if (!only || only === 'lights') {
    console.log('lights');
    await g.start({ ...scene(), time: 12.6 });
    await set(12.6); await step(1);
    const all = await items(), inn = all.findIndex(i => i.type === 'inn'), posts = all.map((i, k) => [i, k]).filter(([i]) => i.type === 'lantern' && i.form === 'post').sort((a, b) => a[0].x - b[0].x).map(p => p[1]);
    check(await D(`light(${inn}, 1)`) === true, 'lights go up on the inn');
    check(await D(`hang(${posts[0]}, ${posts[1]}, 2)`) === '', 'and a string between two street lamps');
    let n = await D('news()');
    check(n.fresh.length === 2 && !n.due, 'both are news, and nobody has anything to say yet', n.fresh.join(', '));
    // people sent along the street: bread, the store, and children to the hill
    for (const w of ['bread', 'hill', 'store', 'hill', 'market', 'sit', 'water']) await D(`send('${w}')`);
    const t = await until('n.gazing.length', 70, 0.25);
    n = await D('news()');
    check(t > 0, 'somebody on their way past stops and looks up', t > 0 ? n.gazing.join(', ') + ' after ' + t + ' s; ' + n.says.join(' | ') : 'nobody in 70 s');
    await g.lookAt(450, 330); await g.wait(200);
    await g.shot(out('lights-1-gaze'));
    const who = (await g.info()).folk.find(f => f.startsWith(n.gazing[0] + ' ') || f.startsWith(n.gazing[0] + ':')), at = who ? who.split('@')[1].split(',').map(Number) : [450, 320];
    await close('lights-1-gaze-close', at[0], at[1] - 14);
    check((await moments()).includes('moment:gaze'), 'and it is in the field notes', await g.status());
    await step(4);
    check(!(await D('news()')).gazing.includes(n.gazing[0]), 'and after a moment goes on');
    await g.wait(2600);                                 // (a save is written every couple of seconds)
    const sv = await g.savedGame();
    check(sv.items[inn][7] && sv.items[inn][7].hung > 0 && sv.strings[0][3] > 0, 'the save keeps when each went up', JSON.stringify([sv.items[inn][7], sv.strings[0]]));
    // the evening: let the clock run from five, and see who goes to stand under them
    await set(16.9); await step(0.5);
    check((await D('news()')).due, 'by evening there is something to be said');
    const t2 = await until(`d.moments().includes('moment:whodunit')`, 90, 0.25);
    n = await D('news()');
    const line = await g.status();
    check(t2 > 0, 'somebody stands under them and says who it must have been', t2 > 0 ? line + ' ' + n.says.join(' | ') : 'nobody in 90 s');
    await g.lookAt(450, 330); await g.wait(200);
    await g.shot(out('lights-2-told'));
    await close('lights-2-told-close', 430, 320);
    check(n.fresh.length === 0 && !n.due, 'and then they are news no longer', n.fresh.join(', '));
    check(/hung the lights/.test(line), 'the line says what they think', line);
    // put up again and reloaded: still news
    await D(`light(${inn}, 3)`); await g.wait(2600);
    await g.start(await g.savedGame());
    n = await D('news()');
    check(n.fresh.length === 1, 'new lights are still news after a reload', n.fresh.join(', '));
  }

  if (!only || only === 'lamps') {
    console.log('lamps');
    await g.start({ ...scene(), time: 15.9 });
    await set(15.9); await step(1);
    let n = await D('news()');
    check(!n.hands.some(h => h[1] === 'Light the lamp'), 'before dusk the lamps want nothing');
    await set(16.15);                                    // (from here the clock is left to run: moved by hand, the lamps are simply lit)
    await step(0.3);
    n = await D('news()');
    const lamps = n.hands.filter(h => h[1] === 'Light the lamp').map(h => h[0]), all = await items();
    check(lamps.length === 5, 'at dusk every street lamp could do with a hand', lamps.length + ' of 5');
    check(/street lamps are dark/.test(n.line), 'and the line says so', n.line);
    const east = lamps.slice().sort((a, b) => all[b].x - all[a].x).slice(0, 2);
    await g.lookAt(545, 330); await g.wait(150);
    for (const k of east) await g.click(all[k].x, all[k].y - 9);       // real clicks, on the two furthest along the street
    n = await D('news()');
    const lit = (await g.info()).lamps;
    check(n.yours.length === 2, 'two clicks light two lamps, and they are yours', JSON.stringify(lit) + ' ' + n.yours.join(', '));
    await g.lookAt(545, 330); await g.wait(200);
    await g.shot(out('lamps-1-lit'));
    const t = await until(`d.moments().includes('moment:already')`, 160, 0.25);
    n = await D('news()');
    const line = await g.status();
    check(t > 0, 'the lamplighter comes round and finds them lit', t > 0 ? line + ' ' + n.says.join(' | ') + ' after ' + t + ' s' : 'not in 160 s');
    const lighter = (await g.info()).folk.find(f => f.includes('lighting the lamps')), at = lighter ? lighter.split('@')[1].split(',').map(Number) : [730, 326];
    await g.shot(out('lamps-2-found'));
    await close('lamps-2-found-close', at[0], at[1] - 10);
    const t2 = await until(`!n.yours.length && !n.hands.some(h => h[1] === 'Light the lamp')`, 120, 0.5);
    check(t2 > 0, 'and by the end of the round every lamp is lit and none is yours', JSON.stringify((await g.info()).lamps));
    const paid = (await g.info()).earned.people || 0;
    check(paid > 0, 'the round pays as it did', 'people ' + paid);

    // the next evening, all five by hand
    await g.start({ ...scene(), time: 16.15, found: ['moment:already', 'moment:lamps'] });
    await set(16.15); await step(0.3);
    const a2 = await items();
    await g.lookAt(545, 330); await g.wait(150);
    for (const h of (await D('news()')).hands.filter(h => h[1] === 'Light the lamp')) await g.click(a2[h[0]].x, a2[h[0]].y - 9);
    n = await D('news()');
    check(n.yours.length === 5 && !/lamp/.test(n.line), 'all five lit by hand, and the line has nothing to say about lamps', n.yours.length + ' yours; "' + n.line + '"');
    let said = '';
    for (let t = 0; t < 200 && !/Every one|All lit/.test(said); t += 0.5) { await step(0.5); said = (await D('news()')).says.join(' | '); }
    check(/Every one|All lit/.test(said), 'whoever goes round finds every one of them lit', said || 'nothing said in 200 s');
    await g.lookAt(545, 330); await g.wait(200);
    await g.shot(out('lamps-3-all'));
  }

  if (!only || only === 'table') {
    console.log('table');
    await g.start({ ...scene(), time: 7.6 });
    await set(7.6); await step(0.3);
    let all = await items();
    const busy = all.findIndex(i => i.type === 'feeder' && i.form === 'busy'), bare = all.findIndex(i => i.type === 'feeder' && i.form === 'bare');
    let n = await D('news()');
    check(n.hands.some(h => h[0] === busy && h[1] === 'Fill the bird table') && n.hands.some(h => h[0] === bare), 'in the morning nobody has filled the tables yet', n.line);
    await g.lookAt(460, 300); await g.wait(150);
    await g.click(all[bare].x, all[bare].y - 8);
    await g.click(all[busy].x, all[busy].y - 10);
    await step(0.2);
    all = await items(); n = await D('news()');
    check(all[bare].form === 'stocked' && all[bare].uses === 1, 'a click fills the empty one, and it has seed on it', all[bare].form + ' ' + all[bare].uses);
    check(all[busy].uses === 6 && n.yours.length === 2 && !n.hands.some(h => h[0] === busy || h[0] === bare), 'and the busy one: both are yours, and want nothing more', all[busy].uses + ' ' + n.yours.join(', '));
    await close('table-1-filled', all[bare].x, all[bare].y - 6);
    // a second click only sends the birds up, as it always did
    await g.click(all[busy].x, all[busy].y - 10);
    check((await items())[busy].uses === 6, 'a second click does not fill it twice');
    const t = await untilSent('table', `n.says.some(s => /fed them|Full already|a friend/.test(s))`, 120);
    n = await D('news()');
    const line = await g.status();
    check(t > 0, 'somebody comes with seed and finds it filled', t > 0 ? n.says.join(' | ') + ' / ' + line : 'not in 120 s');
    const who = (await g.info()).folk.find(f => f.includes('bird table')), at = who ? who.split('@')[1].split(',').map(Number) : [400, 366];
    await g.lookAt(at[0], at[1]); await g.wait(200);
    await g.shot(out('table-2-found'));
    await close('table-2-found-close', at[0], at[1] - 10);
    check((await moments()).includes('moment:already'), 'and it is in the field notes');
  }

  if (!only || only === 'well') {
    console.log('well');
    // (the village's own well, as it was before anybody had drawn from it, and before anybody is up)
    const sc = scene(), vw = sc.items.find(i => i[0] === 'well');
    vw[4] = 'new'; vw[6] = 0;
    await g.start({ ...sc, time: 6 });
    await set(6); await step(0.3);
    const all = await items(), w = all.findIndex(i => i.type === 'well');
    await g.ev(`(() => { const it = window.diorama.item(${w}); it.age = 400; it.idle = 400; })()`);      // left alone long enough
    await step(2.5);
    let n = await D('news()');
    check((await items())[w].form === 'frozen' && n.hands.some(h => h[0] === w && h[1] === 'Break the ice'), 'a well left alone freezes, and could do with a hand', n.line);
    check(n.line === 'The well is frozen.', 'and the line says so', n.line);
    await close('well-1-frozen', all[w].x, all[w].y - 6);
    for (let k = 0; k < 3; k++) { await g.click(all[w].x, all[w].y - 5); await g.wait(80); }
    const said = await g.status();
    check((await items())[w].form !== 'frozen' && (await D('news()')).yours.some(y => y.startsWith('well')), 'three knocks open it', said);
    await set(7.2); await step(0.3);
    const t = await untilSent('water', `n.says.some(s => /broke the ice|Open already/.test(s))`, 120);
    n = await D('news()');
    check(t > 0, 'whoever comes for water next sees that it is open', t > 0 ? n.says.join(' | ') + ' / ' + await g.status() : 'not in 90 s: yours ' + n.yours.join(', ') + ' ' + (await g.info()).time);
    await close('well-2-found', all[w].x, all[w].y - 6);
    check(!(await D('news()')).yours.length && (await until(`d.items()[${w}].uses > 0`, 30)) > 0, 'and draws from it as usual');
  }

  if (g.errors.length) { console.error('page errors:', g.errors); bad++; }
  console.log(bad ? bad + ' failed' : 'all passed');
  if (bad) process.exitCode = 1;
} finally {
  await g.close();
}
