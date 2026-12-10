// Midwinter: a village with a street and a square counts the days on its board; two days before, somebody cuts a
// tree and brings it in on a sled; it is dressed; on the night everyone walks to it with lanterns and it is lit; it
// is lit again the next evening, and then it comes down. Also that a storm puts the night off, and that it is all
// there after a reload. Fails if a check does, or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/midwinter.mjs         -> tools/out/midwinter-*.png, each with a close-up
//   node tools/midwinter.mjs small   -> the same night in a village of two houses with no square: midwinter-small-*.png
//   node tools/midwinter.mjs show    -> a show (#show) whose last night is midwinter, and the snow after it: midwinter-show-*.png
//   node tools/midwinter.mjs sheet   -> tools/out/midwinter-sheet-*.png: the tree at every stage, by day and by night
import { open } from './drive.mjs';
import { demoSave, doingsSave } from './scene.mjs';

const mode = process.argv[2] || '';
const out = n => new URL('./out/midwinter-' + (mode && mode !== 'sheet' ? mode + '-' : '') + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1500, height: 900 });
const step = s => g.ev(`window.diorama.step(${s})`);
const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
const mid = n => g.ev(`window.diorama.midwinter(${n === undefined ? '' : n})`);
const hour = () => g.ev(`+document.getElementById('time').value`);
let bad = 0;
const check = (what, ok, got) => { console.log((ok ? 'ok    ' : 'WRONG ') + what + (ok ? '' : ': ' + JSON.stringify(got))); if (!ok) bad++; };
async function close(name, x, y, w = 200, h = 130) {
  await g.lookAt(x, y); await g.wait(150);
  const [px, py] = await g.ev(`window.diorama.toPage(${x - w / 2}, ${y - h / 2})`), [qx, qy] = await g.ev(`window.diorama.toPage(${x + w / 2}, ${y + h / 2})`);
  await g.shot(out(name), { x: px, y: py, width: qx - px, height: qy - py, scale: 2 });
}
const doing = async word => (await g.info()).folk.find(f => f.includes(word));
const where = f => f.split('@')[1].split(',').map(Number);
// run on, a little at a time, until something is so (or too long has gone by)
async function until(test, secs, each = 2) { for (let t = 0; t < secs; t += each) { const v = await test(); if (v) return v; await step(each); } return test(); }

// the night itself, from the first lantern to the last carol: pictures of each part, and what there was to count
async function night(mx, my) {
  await set(17.3);
  let m = await until(async () => { const m = await mid(); return m.rite && m; }, 40, 1) || await mid();
  // (if they do not, say what the evening was like: the weather is the scene's own, and so is who is awake)
  check('at dusk the lanterns come out', !!m.rite && m.rite.stage === 'muster', [m, await hour(), await g.ev('window.diorama.sky()'), await g.ev('window.diorama.at()'), (await g.info()).folk.filter(f => !f.includes('indoors')).length]);
  if (!m.rite) return m;
  const [fx, fy] = m.rite.from;
  m = await until(async () => { const m = await mid(); return (!m.rite || m.rite.stage !== 'muster' || m.rite.t > 14) && m; }, 60, 1);
  await g.wait(200);
  await close('5-muster', fx, fy + 6, 220, 140);
  m = await until(async () => { const m = await mid(); return (!m.rite || m.rite.stage !== 'muster') && m; }, 70, 1);
  check('and they set off together, in a line', !!m.rite && m.rite.stage === 'walk' && m.rite.line > 2, m.rite);
  if (!m.rite) return m;
  const n = m.rite.line;
  m = await until(async () => { const m = await mid(); return (!m.rite || m.rite.stage !== 'walk' || m.rite.head > Math.min(m.rite.len * 0.55, 150)) && m; }, 60, 0.5);
  if (m.rite) { await g.wait(200); await g.lookAt(...m.rite.at); await g.wait(200); await g.shot(out('6-procession')); await close('6-procession-close', m.rite.at[0], m.rite.at[1] - 4, 300, 190); }
  m = await until(async () => { const m = await mid(); return (!m.rite || m.rite.stage === 'ring') && m; }, 200, 1);
  check('everyone in the line reaches the tree', !!m.rite && m.rite.stage === 'ring' && m.rite.ringed >= n, m.rite);
  m = await until(async () => { const m = await mid(); return (!m.rite || m.rite.lit && m.rite.t > 7) && m; }, 30, 0.5);
  check('and it is lit, with all of them round it', m.tree && m.tree.form === 'lit' && !!m.rite && m.rite.lit, m);
  await g.wait(200);
  await g.lookAt(mx, my); await g.wait(200);
  await g.shot(out('7-lit')); await close('7-lit-close', m.tree.at[0], m.tree.at[1] - 8, 260, 170);
  m = await until(async () => { const m = await mid(); return !m.rite && m; }, 60, 1);
  check('then it is over, and the next is twelve days off', !m.rite && m.in === 12 && m.line === 'It is midwinter.', m);
  console.log('   the evening ended at', (await hour()).toFixed(2), 'with', n, 'in the line; people took', (await g.info()).earned.people);
  return m;
}

try {
  if (mode === 'sheet') {
    const items = [];
    [0, 2, 4].forEach((n, k) => items.push(['yule', 470 + k * 34, 330, k * 7 + 3, 'stood', 0, n]));
    items.push(['yule', 572, 330, 31, 'dressed', 0, 6], ['yule', 606, 330, 37, 'lit', 0, 6], ['pine', 640, 330, 41, 'grown', 0, 0], ['pine', 664, 330, 43, 'festive', 0, 0], ['cabin', 520, 280, 5, 'settled', 0, 0]);
    await g.start({ ...demoSave({ items }), time: 12, mid: { day: 3, done: -1 } });
    await set(12); await step(1); await g.wait(300);
    await close('sheet-day', 566, 316, 240, 70);
    await set(20); await step(1); await g.wait(300);
    await close('sheet-night', 566, 316, 240, 70);
  } else if (mode === 'small') {
    // two houses, a board, a few trees: no square to stand the tree in, and not enough wood to cut one from
    const items = [['cabin', 500, 290, 3, 'settled', 0, 0, { style: 0 }], ['cabin', 620, 300, 8, 'homestead', 0, 0, { style: 2 }], ['board', 560, 330, 13, 'bare', 0, 0], ['lantern', 540, 318, 9, 'new', 0, 0], ['pine', 460, 282, 15, 'grown', 0, 0], ['pine', 474, 304, 17, 'grown', 0, 0], ['pine', 660, 262, 19, 'grown', 0, 0], ['pond', 600, 372, 21, 'fresh', 0, 0]];
    await g.start({ ...demoSave({ items }), time: 8, mid: { day: 0, done: -1 } });
    await set(8.2);
    console.log('   sent', await g.ev(`window.diorama.send('yule')`), 'for a tree');
    let m = await until(async () => { const m = await mid(); return m.tree && m; }, 240);
    check('with no wood to spare, a tree is still brought in, and stood by the board', !!m.tree && (await g.info()).items.filter(i => i === 'pine:stump').length === 0, m);
    if (m.tree) {
      await step(4); await g.wait(200);
      await close('1-stood', m.tree.at[0], m.tree.at[1] - 6);
      m = await night(560, 320);
    }
  } else if (mode === 'show') {
    // a show with a quarter of an hour left of its eighteen minutes, on a village that is already there
    const save = { ...doingsSave(), shown: 1080 - 900, time: 21.5 };
    await g.start(null);
    await g.ev(`localStorage.setItem('winter-diorama-save-v1:show', ${JSON.stringify(JSON.stringify(save))})`);
    await g.send('Page.navigate', { url: 'http://localhost:5173/#show=0.3' });
    await g.wait(300);
    await g.ev('location.reload()');
    for (let i = 0; i < 100 && !(await g.ev('!!window.diorama').catch(() => false)); i++) await g.wait(100);
    await g.wait(3000);
    check('the show is on the village', (await g.info()).items.length > 40 && (await g.ev('document.body.className')).includes('watching'), (await g.info()).items.length);
    let m = await until(async () => { const m = await mid(); return m.last && m; }, 120, 4);
    check('at the first midnight with three days left, its last night is set for two days on', m.last && m.in === 2, m);
    m = await until(async () => { const m = await mid(); return m.tree && m; }, 900, 6);
    check('a tree goes up for it', !!m.tree, m);
    m = await until(async () => { const m = await mid(); return m.rite && m; }, 1200, 4);
    check('the last night comes, and the show has waited for it', !!m.rite && (await g.savedGame()) !== null, m);
    m = await until(async () => { const m = await mid(); return m.rite && m.rite.stage === 'ring' && m.rite.lit && m; }, 300, 2);
    await g.wait(300); await g.shot(out('1-lit'), null, false);
    m = await until(async () => { const m = await mid(); return m.spent && m; }, 120, 2);
    const a = await g.savedGame();
    check('when it is over the snow is a little more than a minute off',      // (76 where the save is from just before the lanterns went home)
          m.spent && a && 1080 - a.shown <= 78 && 1080 - a.shown > 20, [m, a && a.shown]);
    await step(30); await g.wait(400);
    await g.shot(out('2-snow'), null, false);
    check('and it is snowing hard as they go home', (await g.ev('window.diorama.sky().kind')) === 'snow' || (await g.ev('window.diorama.sky().kind')) === 'blizzard', await g.ev('window.diorama.sky()'));
    await step(45);
    check('then the show is snowed under', (await g.status()).includes('Snowed under'), await g.status());
    await g.wait(4500); await g.shot(out('3-burying'), null, false);
  } else {
    const save = doingsSave();
    save.flakes = 400;
    await g.start(save);
    await g.lookAt(520, 330); await g.wait(300);
    let m = await mid();
    check('a scene from before there was a midwinter has one nine days off', m.in === 9 && m.line === 'Midwinter is in nine days.', m);

    // two days to go: somebody goes for a tree
    await mid(2);
    await set(8.2);
    const pines = (await g.info()).items.filter(i => i === 'pine:grown').length;
    console.log('   sent', await g.ev(`window.diorama.send('yule')`), 'for a tree');
    const f = await until(() => doing('bringing in the midwinter tree'), 200, 1);
    const now = (await g.info()).items;
    check('somebody cuts a pine and sets off back with it', !!f && now.filter(i => i === 'pine:grown').length < pines && now.includes('pine:stump'), [f, pines, now.filter(i => i.startsWith('pine')).join(' ')]);
    if (f) { await step(3); const at = where(await doing('bringing in the midwinter tree') || f); await g.wait(200); await close('1-sled', at[0], at[1] - 6, 180, 110); }
    m = await until(async () => { const m = await mid(); return m.tree && m; }, 300);
    check('and stands it in the square', !!m.tree && m.tree.form === 'stood' && Math.abs(m.tree.at[0] - 500) < 30 && Math.abs(m.tree.at[1] - 364) < 20, m);
    const [tx, ty] = m.tree ? m.tree.at : [500, 370];
    await step(3); await g.wait(200);
    await g.lookAt(tx, ty - 20); await g.shot(out('2-stood')); await close('2-stood-close', tx, ty - 10);

    // a day to go: whoever is passing dresses it
    await mid(1);
    await set(9);
    m = await until(async () => { const m = await mid(); return m.tree.uses >= 3 && m; }, 500, 4);
    check('people passing hang things on it', m.tree.uses >= 3, m);
    await g.wait(200); await close('3-dressing', tx, ty - 10);
    await g.wait(2600);                                    // (it is saved every couple of seconds)
    await g.ev('location.reload()');
    for (let i = 0; i < 100 && !(await g.ev('!!window.diorama').catch(() => false)); i++) await g.wait(100);
    m = await mid();
    check('after a reload the tree and the count are as they were', m.tree && m.tree.uses >= 3 && m.in === 1 && m.line === 'Midwinter is tomorrow.', m);
    for (let k = 0; k < 60 && (await mid()).tree.form === 'stood'; k++) { if ((await hour()) > 15.5) await set(9); await g.ev(`window.diorama.send('dress')`); await step(5); }
    m = await mid();
    check('six turns and it is dressed', m.tree.form === 'dressed', m);
    await g.wait(200); await close('4-dressed', tx, ty - 10);

    // the board says how long
    const [bx, by] = (await g.ev('window.diorama.board()')).at;
    await g.lookAt(bx, by); await g.wait(200);
    await g.click(bx, by - 8);
    await g.wait(300);
    check('the board says so when it is opened', (await g.ev(`document.getElementById('board-mid').textContent`)) === 'Midwinter is tomorrow.' && !(await g.ev(`document.getElementById('board').hidden`)), await g.ev(`document.getElementById('board-mid').textContent`));
    await g.shot(out('4-board'));
    await g.ev(`document.getElementById('board-close').click()`);

    // a storm on the night puts it off
    await mid(0);
    await set(16.7);                                       // (it blows up over a few seconds, and has to be blowing before the lanterns are lit)
    await g.ev(`window.diorama.weather('blizzard')`);
    // (a blizzard lasts 30 to 46 seconds, and the evening needs 37 to get past the hour the lanterns would come out:
    // a short one used to be over in time for them, about one run in six, so it is set blowing again part of the way)
    await step(25);
    await g.ev(`window.diorama.weather('blizzard')`);
    await step(35);
    for (let k = 0; k < 40 && (await hour()) < 19.8 && (await hour()) > 12; k++) await step(4);
    m = await mid();
    check('a blizzard on the night puts it off until the next', !m.rite && m.in === 1 && m.done < 0, m);
    await g.ev(`window.diorama.weather('clear')`);
    await step(30);

    // the night
    await mid(0);
    const flakes = (await g.info()).flakes;
    m = await night(tx, ty - 20);
    check('and it paid a little', (await g.info()).flakes > flakes, [(await g.info()).flakes, flakes]);
    check('it is in the field notes', (await g.ev('window.diorama.moments()')).includes('moment:midwinter'), await g.ev('window.diorama.moments()'));
    const book = await g.ev('window.diorama.diary()');
    console.log('   the diary:', book.lines.slice(-2).join(' / '));
    check('and in the diary', book.lines.some(l => /Midwinter\. They walked to the tree with lanterns and it was lit/.test(l)), book.lines);

    // the day after it is only dressed; that evening it is lit again; two days after it comes down
    await step(20);
    await until(async () => (await hour()) > 9 && (await hour()) < 12, 400, 4);
    m = await mid();
    check('next morning the candles are out', m.tree && m.tree.form === 'dressed' && m.in === 11, m);
    await set(18.5); await step(4);
    m = await mid();
    check('and lit again that evening', m.tree && m.tree.form === 'lit', m);
    await g.wait(200); await g.lookAt(tx, ty - 20); await g.wait(200); await g.shot(out('8-after'));
    await until(async () => (await hour()) > 8.5 && (await hour()) < 12 && (await mid()).in === 10, 600, 4);
    m = await until(async () => { await g.ev(`window.diorama.send('undress')`); const m = await mid(); return !m.tree && m; }, 240, 4);
    check('two days on, somebody takes it down', !m.tree && m.in === 10, m);
    check('frames are still being drawn', await g.ev(`new Promise(r => { let n = 0; const t = performance.now(); (function f() { n++; if (performance.now() - t > 1000) r(n); else requestAnimationFrame(f); })(); })`) > 20);
  }
  check('the page logged no errors', g.errors.length === 0, g.errors);
} finally {
  await g.close();
}
process.exit(bad ? 1 : 0);
