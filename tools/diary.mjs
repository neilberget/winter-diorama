// The village's diary, and what each person is remembered for. An empty field is planted with real clicks and a house
// built, to see the first lines written; the diary is opened on the second page of the field notes; the day's line is
// said at bedtime. Then a village with a street, its square a load short of finished, is run for three days: the
// square is finished, the lamps are lit, people are pointed at with a real pointer, and all of it is there after a
// reload. Fails if a check does, or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/diary.mjs             -> tools/out/diary-*.png
//   node tools/diary.mjs first       (or village, or quiet, for one part of it)
import { open } from './drive.mjs';
import { demoSave, doingsSave } from './scene.mjs';

const out = n => new URL('./out/diary-' + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1500, height: 900 });
const step = s => g.ev(`window.diorama.step(${s})`);
const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
const diary = () => g.ev('window.diorama.diary()');
const only = process.argv[2] || '';
let bad = 0;
const check = (what, ok, got) => { console.log((ok ? 'ok    ' : 'WRONG ') + what + (ok ? '' : ': ' + JSON.stringify(got))); if (!ok) bad++; };
const press = async sel => {
  const p = await g.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (!p) throw new Error('nothing at ' + sel);
  await g.clickPage(...p);
};
const page = () => g.ev(`({ title: document.getElementById('notes-title').textContent, count: document.getElementById('notes-count').textContent, lines: [...document.querySelectorAll('#diary-body li')].map(e => e.textContent), today: document.querySelectorAll('#diary-body .today').length, hidden: document.getElementById('diary-body').hidden })`);
// the day's line, said as the village goes to bed: run the evening until it has been
// (at about the pace it really goes by: the line waits for a gap in whatever else is being said, and has until the
// small hours to find one, which is a quarter of a minute by the clock on the wall)
async function bedtime() {
  await set(21.3);
  for (let k = 0; k < 90 && !(await diary()).said; k++) { await g.wait(400); await step(0.5); }
  await g.wait(150);
  return g.status();
}
try {
  if (!only || only === 'quiet') {
    // a household already at home, late in an evening with nothing in it: the day gets the weather for its line
    const save = demoSave({ items: [['cabin', 560, 310, 3, 'settled', 0, 0, { style: 0, folk: [[0, 0], [1, 0]] }]] });
    save.time = 21.42;
    save.diary = [[0, [8, 'Maren and Ilo moved into the log cabin.']]];
    await g.start(save);
    await g.ev('window.diorama.setDay(1)');
    check('a house with its people already in it writes nothing on opening', (await diary()).lines.length === 1, await diary());
    for (let k = 0; k < 60 && (await diary()).lines.length < 2; k++) { await g.wait(300); await step(0.5); }
    const d = await diary();
    console.log('   ', d.lines.join('\n    '));
    check('a day with nothing in it gets the weather', d.lines.length === 2 && /^Day 2\. (A clear, cold day|A bright day, and a hard frost|Blue shadows on the snow all day|A few flakes, on and off|Grey, with a little snow in the air|It snowed most of the day|Snow, steadily, all day|It blew all day\. Nobody went far|Mist, and not much to be seen)\.$/.test(d.lines[1]) && d.today[0][0] === 1, [d.lines, d.today]);
    for (let k = 0; k < 60 && !(await diary()).said; k++) { await g.wait(300); await step(0.5); }
    check('which is not said aloud, except while watching', !/^Day 2/.test(await g.status()), await g.status());
  }
  if (!only || only === 'first') {
    await g.start(demoSave({ items: [] }));
    await g.lookAt(560, 320); await g.wait(300);
    check('an empty field has an empty diary', (await diary()).lines.length === 0, await diary());
    await g.tool('pine');
    for (const [x, y] of [[480, 290], [500, 300], [470, 312]]) await g.click(x, y);
    await g.tool('oak'); await g.click(640, 300);
    let d = await diary();
    check('what is put down is the day\'s line, for want of another', d.lines.length === 1 && d.lines[0] === 'Day 1. New today: three pines and an oak.', d.lines);
    await g.tool('cabin'); await g.click(560, 310); await step(1);
    d = await diary();
    console.log('   ', d.lines.join('\n    '));
    check('until somebody moves in, which is worth more', d.lines.length === 1 && /^Day 1\. \w+ moved into the [a-z -]+: the first to live here\.$/.test(d.lines[0]), d.lines);
    check('and they are remembered for it', d.who.length === 1 && d.who[0].top && /^moved into/.test(d.who[0].top[1]) && / who moved into .* today\.$/.test(d.who[0].touched), d.who);

    await press('#btn-notes'); await g.wait(200);
    await press('#notes-page'); await g.wait(200);
    let p = await page();
    check('the diary is the second page of the field notes', !p.hidden && p.title === 'Village diary' && p.count === 'Day 1' && p.lines.length === 1 && p.today === 1, p);
    await g.shot(out('1-first'));
    await press('#notes-page'); await g.wait(150);
    check('and the notes are a press away', await g.ev(`!document.getElementById('notes-body').hidden && document.getElementById('diary-body').hidden && document.getElementById('notes-title').textContent === 'Field notes'`));
    await press('#notes-close');

    const said = await bedtime();
    check('at bedtime the day\'s line is said', /^Day 1\. \w+ moved into/.test(said), said);
    // two more days of one person and a few trees
    await step(600);
    d = await diary();
    console.log('   after three days:\n    ' + d.lines.join('\n    '));
    console.log('   ', d.who.map(w => w.about).join(' / '));
    const days = d.lines.map(l => +l.match(/^Day (\d+)\. \S/)[1]);
    check('never more than a line a day, in order', days.every((n, k) => !k || n > days[k - 1]), days);
  }
  if (!only || only === 'village') {
    // the village with a street; its square wants one more load of cobbles
    const save = doingsSave();
    const sq = save.items.find(i => i[0] === 'square'); sq[4] = 'rising'; sq[6] = 11;
    save.found = [...(save.found || []), 'moment:water'];
    // The test jumps from the morning to bedtime in seconds. A sleigh still
    // finishing its round can otherwise speak over the line about the square.
    save.sleigh = { last: 0, visits: 1 };
    await g.start(save);
    await g.lookAt(545, 330); await g.wait(300);
    let d = await diary();
    console.log('   on opening:\n    ' + d.lines.join('\n    '));
    check('a village opened for the first time has its households in the diary', d.lines.length === 1 && d.who.length > 12 && d.who.every(w => w.top), [d.lines, d.who.length]);

    // the square is finished by whoever carries the last load
    for (let k = 0; k < 60 && !(await g.info()).items.includes('square:built'); k++) await step(5);
    d = await diary();
    console.log('   ', d.lines[d.lines.length - 1]);
    check('the square is finished, and the diary says who laid the last stone', /The square was finished\. \w+ laid the last stone\./.test(d.lines[d.lines.length - 1]), d.lines);
    const mason = d.who.find(w => w.top && /laid the last stone of the square/.test(w.top[1]));
    check('and they are remembered for it', !!mason && /Laid the last stone of the square today\.$/.test(mason.about), d.who.map(w => w.top));
    console.log('   ', mason && mason.about, '/', mason && mason.touched);

    // the lamps, from the afternoon on, so that somebody is up to light them
    await set(16.0);
    for (let k = 0; k < 50 && !(await diary()).who.some(w => w.late && w.late[1] === 'lit the lamps'); k++) { await g.ev(`window.diorama.send('lamps')`); await step(4); }
    d = await diary();
    const lighter = d.who.find(w => w.late && w.late[1] === 'lit the lamps');
    check('whoever lit the lamps is remembered for that', !!lighter, d.who.map(w => w.late));
    console.log('   ', lighter && lighter.about);

    // somebody out of doors, pointed at with a real pointer
    await set(10.5); await step(40);
    let seen = null;
    for (let k = 0; k < 12 && !seen; k++) {
      await step(3);
      const f = (await g.info()).folk.map(s => s.match(/^(\w+)(?: \(child\))?: (.*) @(\d+),(\d+)$/)).filter(m => m && m[2] !== 'indoors' && m[2]);
      for (const m of f) {
        await g.lookAt(+m[3], +m[4]); await g.wait(120);
        await g.hover(+m[3], +m[4] - 6); await g.wait(200);
        const s = await g.status();
        if (s.startsWith(m[1]) && /\. [A-Z].* (today|yesterday|two days ago|on day \d+)\.$/.test(s)) { seen = s; await g.shot(out('2-pointed'), undefined, false); break; }
      }
    }
    check('pointing at somebody says what they are remembered for', !!seen, await g.status());
    console.log('   ', seen);
    await g.move(2, 2);

    const said = await bedtime();
    check('at bedtime the day\'s line is said', /^Day 1\. .*The square was finished/.test(said), said);
    await g.shot(out('3-bedtime'));

    // three days of it
    await step(3 * 300);
    d = await diary();
    console.log('   after four days:\n    ' + d.lines.join('\n    '));
    const days = d.lines.map(l => +l.match(/^Day (\d+)\. \S/)[1]);
    check('a line for each day, in order', days.length >= 3 && days.every((n, k) => !k || n > days[k - 1]), days);
    console.log('   who:\n    ' + d.who.map(w => w.about).join('\n    '));
    await g.lookAt(545, 330);
    await press('#btn-notes'); await g.wait(200); await press('#notes-page'); await g.wait(250);
    const p = await page();
    check('the page has them all', p.lines.length === d.lines.length && p.count === 'Day ' + ((await g.info()).day + 1), p);
    await g.shot(out('4-page'));
    await press('#notes-close');

    // watching: the caption says who the view is on, with their news
    await g.ev('window.diorama.watch(true)');
    const caps = new Set();
    await set(11);
    for (let k = 0; k < 40; k++) { await step(2); await g.wait(120); const s = await g.status(); if (s) caps.add(s); }
    console.log('   captions while watching:\n    ' + [...caps].slice(0, 12).join('\n    '));
    await g.ev('window.diorama.watch(false)');

    // and all of it is there when the page is opened again
    // While we wait for autosave, somebody can finish another job. Freeze
    // the world at the point of comparison and keep it there through pagehide.
    await g.wait(2600);
    const was = await g.ev('window.diorama.hold(true); window.diorama.diary()');
    const kept = await g.savedGame();
    check('the diary is in the save', Array.isArray(kept.diary) && kept.diary.length === was.lines.length, kept.diary);
    await g.ev('location.reload()');
    for (let k = 0; k < 100; k++) { await g.wait(150); try { if (await g.ev('!!window.diorama && !!window.diorama.diary')) break; } catch (e) { /* between pages */ } }
    await g.wait(400);
    const now = await diary();
    check('opened again, the diary is as it was', now.lines.join('|') === was.lines.join('|'), [was.lines, now.lines]);
    check('and so is what everyone is remembered for', JSON.stringify(now.who.map(w => [w.name, w.top, w.late])) === JSON.stringify(was.who.map(w => [w.name, w.top, w.late])), now.who.filter((w, k) => JSON.stringify([w.top, w.late]) !== JSON.stringify([was.who[k].top, was.who[k].late])));
  }
  if (g.errors.length) { console.error('page errors:', g.errors); bad++; }
  if (bad) process.exitCode = 1;
} finally {
  await g.close();
}
