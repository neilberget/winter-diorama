// The village waltz, its memories and Watch getting there in time. Uses a disposable profile and build.
// npm run waltz       or node tools/waltz.mjs score (the music and memory checks on their own)
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { privateBuild } from './private.mjs';
import { doingsSave, demoSave } from './scene.mjs';
import { compose, motif, note, PENTA, CH } from '../src/waltz.js';
import { makeMemory } from '../src/memory.js';

const phrase = [74, 76, 74, 76, 78];
assert.deepEqual(motif([74, 74, 76, 74, 76, 78]), phrase);
const row = motif(Array(10).fill(74), 31);
assert.ok(row.length === 5 && row[0] === 74 && new Set(row).size >= 2);
assert.deepEqual(compose(phrase, 31), compose(phrase, 31));
assert.notDeepEqual(compose(phrase, 31), compose(phrase, 77));
for (let i = 0; i < 1000; i++) {
  const pine = [...phrase.slice(0, 3), PENTA[i % 10], PENTA[Math.floor(i / 10) % 10]];
  const { tune, chords } = compose(pine, i);
  assert.deepEqual(tune.slice(0, 2).flat().map(n => n[1]), pine);
  assert.deepEqual(tune.slice(8, 10), tune.slice(0, 2));
  assert.equal(tune.length, 16);
  for (const [j, bar] of tune.entries()) {
    assert.ok(bar.length && CH[chords[j]]);
    assert.ok(bar.every(([b, m]) => b >= 0 && b < 3 && m >= 62 && m <= 85));
  }
}
let time = 0, day = 0;
const make = () => makeMemory({ clock: () => time, day: () => day, name: n => ['Maren', 'Ilo'][n], world: () => 31, changed() {} });
const a = make(), v = { x: 0, y: 0, who: 0 };
a.begin('lamps', v, {}, 90, 0);
assert.equal(a.active.get(v).due, 11);
time = 15; a.finish(v);
const b = make();
b.restore(JSON.parse(JSON.stringify(a.keep())), []);
b.begin('lamps', v, {}, 90, 0);
assert.ok(b.active.get(v).due - time > 11);
b.cancel(v);
assert.equal(b.past.lamps.count, 1);
b.begin('water', v, { dead: true }, 20, 40);
b.finish(v);
assert.ok(!b.past.water);
day = 3;
b.remember('lamps', { who: 1 });
assert.match(b.recall(), /day 1.*Maren.*day 4.*Ilo/);
day = 5; b.remember('smith', v);
assert.match(b.story('smith'), /Maren, who lit a street lamp on day 1, became the smith on day 6/);
console.log('Scores, returns, cancellations and timing across a save passed.');
if (process.argv[2] === 'score') process.exit(0);

const own = await privateBuild();
let g;
const out = n => new URL('./out/waltz-' + n + '.png', import.meta.url).pathname;
const d = code => g.ev('window.diorama.' + code);
const press = async id => g.clickPage(...await g.ev(`(() => { const r = document.getElementById('${id}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]; })()`));
const screen = (width, height) => g.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
try {
  g = await open({ base: own.base, width: 1200, height: 780, scale: 1 });
  await g.start({ ...demoSave({ items: [] }), world: 31 });
  assert.equal((await d('memory()')).score, null);
  await g.tool('pine');
  await g.lookAt(560, 320); await g.wait(200);
  const positions = [[490, 280], [565, 292], [520, 315], [610, 315], [650, 280], [470, 360], [622, 370]];
  const notes = [];
  for (const [x, y] of positions) {
    const { camX, LW } = await d('view2d()');
    notes.push(note((x - camX) / LW));
    await g.click(x, y);
    if (motif(notes)) break;
  }
  const planted = await d('memory()');
  assert.deepEqual(planted.pines, notes);
  assert.deepEqual(planted.score.pine, motif(notes));
  await press('btn-notes'); await press('notes-page');
  await g.wait(2600);
  assert.ok((await d('memory()')).playing, 'the last pine starts the village waltz');
  await g.shot(out('first'));
  await press('btn-music');
  assert.ok(await g.ev('document.getElementById("play-waltz").disabled'));
  assert.equal((await d('memory()')).playing, false);
  await press('btn-music'); await press('play-waltz');
  await g.wait(2800);
  assert.ok((await d('memory()')).playing, 'the music can be heard again');
  assert.deepEqual((await g.savedGame()).memory.pines, notes);
  await g.send('Page.reload');
  await g.wait(1200);
  assert.deepEqual((await d('memory()')).score, planted.score);
  console.log('Real placements, mute, replay and the saved waltz passed.', planted.score.pine);

  // Start from just one household. Check the destination is framed BEFORE
  // each action and held afterwards, including the second light on a round.
  for (const [kind, job, place] of [
    ['lamps', 'lamps', [['lantern', 570, 330, 41, 'post'], ['lantern', 625, 330, 42, 'post']]],
    ['water', 'water', [['well', 575, 330, 41, 'roofed']]],
    ['hill', 'hill', [['hill', 555, 330, 41, 'run']]]
  ]) {
    // Either side of the climb should be the same distance from the door.
    // Start early enough that the sleigh can't claim the director's attention.
    const hill = kind === 'hill';
    const home = ['cabin', hill ? 555 : 500, hill ? 291 : 330, 3, hill ? 'homestead' : 'new', 0, 0, { style: 0 }];
    await g.start({ ...demoSave({ items: [home, ...place.map(i => [...i, 0, 0])] }), time: hill ? 8.5 : kind === 'lamps' ? 16 : 10 });
    const scene = await g.ev(`(() => {
      const d = window.diorama, who = d.send('${job}');
      d.weather('clear'); d.watch(true);
      let before = false, after = 0, t = 0;
      for (; t < 36; t += 0.25) {
        d.step(0.25);
        const m = d.memory(), s = m.shot;
        if (s?.kind !== '${kind}' || s.who !== who || !s.inFrame) continue;
        if (!s.complete) before = true;
        else if (m.past[s.kind].count >= ${place.length} && ++after >= 5) break;
      }
      return {who, before, after, t, lamps: d.info().lamps, past: d.memory().past};
    })()`);
    console.log(kind, scene);
    assert.ok(scene.who && scene.before && scene.after >= 5, kind + ' anticipated and held');
    await g.shot(out(kind), null, false);
  }

  // An old save has a wood but no notes. Watch a few days with no user intervention.
  await g.start({ ...doingsSave(), world: 77 });
  const old = await d('memory()');
  assert.ok(old.score && old.pines.length <= 10);
  const watch = await g.ev(`(() => {
    const d = window.diorama, before = new Set(), completed = [], visits = {};
    d.hold(true); d.watch(true);
    for (let i = 0; i < 1800; i++) {
      d.step(0.5);
      const s = d.memory().shot;
      if (!s || !s.inFrame) continue;
      const key = s.kind + ' ' + s.who;
      if (!s.complete) { before.add(key); visits[s.kind] = (visits[s.kind] || 0) + 1; }
      else if (before.delete(key)) completed.push(key);
    }
    d.watch(false); d.hold(false);
    return {visits, completed, past: d.memory().past};
  })()`);
  console.log('Outings in frame, then held through the finish', watch);
  assert.ok(Object.keys(watch.past).length > 0);
  await g.wait(900);
  await press('btn-notes'); await press('notes-page');
  await g.shot(out('village'));
  for (const width of [390, 320]) {
    await screen(width, 730); await g.wait(300); await g.shot(out(width));
    assert.ok(await g.ev(`['notes','keepsake','diary-body'].every(id=>{const el=document.getElementById(id);return el.clientWidth>0 && el.clientWidth>=el.scrollWidth})`));
  }
  assert.deepEqual(g.errors, []);
} finally { if (g) await g.close(); own.close(); }
