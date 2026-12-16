// Two generations on one real rink. Use a private build and a throwaway Chrome profile.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { demoSave, DEMO_ITEMS } from './scene.mjs';
import { privateBuild } from './private.mjs';
import { skatingTune } from '../src/waltz.js';
import { readTastes } from '../src/habits.js';

const folk = [[0, 0, null, null, null, null, { ice: [63, 2, 1] }], [1, 0], [2, 1], [3, 1]];
const home = ['cabin', 500, 300, 3, 'homestead', 0, 0, {style:0, folk}];
const pond = ['pond', 584, 346, 5, 'rink', 0, 0];
const pines = [76, 74, 69, 74, 78];
const save = { ...demoSave({ items: [home, pond, ...DEMO_ITEMS.slice(2).filter(i => i[0] !== 'rock')] }), time: 9, world: 27, memory:{ pines } };
const bad = [2, 1];
bad[8] = { day: 1, teacher: 0, pond: 5, way: -1, notes: [74, 76, 800] };
readTastes(bad);
assert.equal(bad[8], null);

const own = await privateBuild();
let g;
const ev = code => g.ev(code);
async function picture(name) {
  await ev('diorama.hold(false); new Promise(resolve => requestAnimationFrame(() => { diorama.hold(true); resolve(true); }))');
  await g.shot(new URL('./out/lesson-' + name + '.png', import.meta.url).pathname, null, false);
}
async function reload() {
  await ev('diorama.watch(false)');
  await g.send('Page.reload');
  await g.wait(750);
  await ev('diorama.hold(true); diorama.weather("clear")');
}
async function start(day, watch) {
  const result = await ev(`(() => {
    const d = diorama;
    d.hold(true); d.weather('clear'); d.setDay(${day});
    const who = d.send('lesson');
    if (${watch}) { d.step(7); d.watch(true); }
    let framed = false;
    for (let i=0; i<120; i++) {
      d.step(.2);
      const a = d.item(1).lesson, s = d.memory().shot;
      if (s?.kind === 'lesson' && s.inFrame && !s.complete) framed = true;
      if (a?.length >= 64) return { who, framed, pupil:a.pupil.name, ice:a.pupil.ice && a.lead.ice,
        gap:Math.hypot(a.pupil.x - a.lead.x, (a.pupil.y - a.lead.y)*2), trail:a.trail.length };
    }
    return { who, memory:d.memory(), jobs:d.item(0).vils.map(v => v.doing) };
  })()`);
  console.log('At the bend', result);
  assert.ok(result.ice && result.gap > 6 && result.gap < 15 && result.trail > 1);
  assert.ok(!watch || result.framed);
  return result;
}
try {
  g = await open({ base:own.base, width:1080, height:720, scale:1 });
  await g.start(save);
  await ev(`diorama.hold(true);
    window.tones = [];
    const set = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function(f,t) {
      if (f > 100) tones.push([Math.round(69 + 12*Math.log2(f/440)),t]);
      return set.call(this,f,t);
    };`);
  await g.clickPage(...await ev(`(() => { const r = document.getElementById('btn-sfx').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]; })()`));
  await g.wait(180);
  const first = await start(2, true);
  assert.equal(first.who, 'Maren');
  assert.equal(first.pupil, 'Tove');
  await picture('first');
  await ev('diorama.step(3.5)');
  const learned = await ev('diorama.habits().people[2].lesson');
  assert.deepEqual(learned, { teacher:0, day:2, pond:5, notes:skatingTune(27,0,pines), way:-1 });
  assert.equal(await ev('diorama.memory().shot?.complete'), true);
  await g.wait(5300); // allow the Watch welcome to clear and the two bars to be scheduled
  await picture('solo');
  const tones = await ev('tones');
  const melody = [...learned.notes.map(m => m - 12), ...learned.notes];
  assert.ok(tones.some(([, t]) => melody.every((pitch, i) =>
    tones.some(([n, at]) => n === pitch && Math.abs(at - t - i * 60 / 92) < .001))), 'call and reply scheduled on the beat');
  console.log('Music box call and reply', melody);

  await reload();
  assert.deepEqual(await ev('diorama.habits().people[2].lesson'), learned);
  assert.equal(await ev("diorama.send('lesson')"), null);
  const second = await start(4, false);
  assert.equal(second.who, 'Tove');
  assert.equal(second.pupil, 'Anders');
  await ev("document.getElementById('btn-music').click()");
  for (let k = 0; k < 5; k++) for (const type of ['keyDown','keyUp'])
    await g.send('Input.dispatchKeyEvent', {type, key:'+', text:'+'});
  await g.lookAt(584,337);
  await picture('second');
  await ev('diorama.step(3.5)');
  await picture('answer');
  const passed = await ev('diorama.habits().people[3].lesson');
  assert.deepEqual(passed, { ...learned, teacher:2, day:4 });
  await reload();
  const saved = await ev('({story:diorama.memory().past.lesson, lines:diorama.diary().lines, pupil:diorama.habits().people[3].lesson})');
  console.log('After reload', saved);
  assert.deepEqual(saved.pupil, passed);
  assert.deepEqual(saved.story.learnt, [2,0]);
  assert.equal(saved.story.count, 2);
  assert.ok(saved.lines.some(l => /Maren.*Tove.*day 3.*Tove.*Anders/.test(l)));
  assert.equal(await ev("diorama.setDay(7); diorama.send('lesson')"), null);

  await g.start(save);
  await start(2, false);
  await ev('diorama.item(1).dead = true; diorama.step(1)');
  assert.ok(await ev(`!diorama.item(1).lesson && !diorama.memory().outings.some(a => a.kind === 'lesson') &&
    !diorama.memory().past.lesson && !diorama.habits().people[2].lesson`));
  console.log('Interrupted lesson cleared without a memory.');

  // Let them choose their own outings in a fresh household. No invitation or saved preferences.
  const fresh = structuredClone(save);
  fresh.items[0][7].folk[0] = [0,0];
  await g.send('Page.addScriptToEvaluateOnNewDocument', { source:`(() => {
    let seed = 42;
    Math.random = () => (seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296;
  })()` });
  await g.start(fresh, '#day');
  const natural = await ev(`(() => {
    const d = diorama;
    d.hold(true); d.weather('clear');
    const days = [];
    for (let n=0; n<14; n++) {
      d.setDay(n);
      d.step(170);
      const m = d.memory();
      days.push([n, ...d.habits().people.map(o => o.tastes?.ice?.[0] ?? null), m.past.lesson?.count || 0]);
      if (m.past.lesson?.learnt) break;
    }
    return days;
  })()`);
  console.log('Unprompted lessons',natural);
  assert.equal(natural.at(-1).at(-1), 2, 'two lessons in a household left to its own devices');
  assert.deepEqual(g.errors, []);
} finally {
  if (g) await g.close();
  own.close();
}
