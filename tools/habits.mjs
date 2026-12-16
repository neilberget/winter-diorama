// npm run habits, or node tools/habits.mjs model for just the learning checks.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { demoSave, doingsSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';
import { favourite, experience, inclination, readTastes, grazing, feintChance, landed } from '../src/habits.js';

const c = { seed: 4 }, adult = { c, who: 0, me: [0, 0] }, child = { c, who: 1, kid: true, me: [1, 1] };
c.vils = [adult, child];
assert.equal(inclination(child, 'ice'), 1);
for (const day of [0, 0]) experience(adult, 'ice', day, true, 1);
assert.equal(favourite(adult), undefined);
experience(adult, 'ice', 1, true, 1);
assert.equal(favourite(adult), 'ice');
const borrowed = inclination(child, 'ice');
assert.ok(borrowed > 1 && !favourite(child));
for (let i = 1; i <= 6; i++) {
  experience(child, 'ice', i, true, -1);
  experience(child, 'hill', i, true, 1);
}
assert.equal(favourite(child), 'hill');
assert.ok(inclination(child, 'ice') < 1 && inclination(child, 'hill') <= 2);
const old = [2, 1];
for (let n = 0; n < 40; n++) landed(old, 1, !!(n % 2), !!(n % 2));
assert.equal(feintChance(old), .85);
for (let n = 0; n < 40; n++) landed(old, 1, !!(n % 2), !(n % 2));
assert.equal(feintChance(old), .15);
assert.equal(old[7][2], 1);
const bad = [3, 0, null, null, null, null, { birds: ['oops'], ice: [30, 2, 1] }, {}];
readTastes(bad);
assert.deepEqual(bad[6], { ice: [30, 2, 1] });
assert.equal(bad[7], null);

const wood = grazing(() => {}), trees = [{x:50,y:50},{x:220,y:120}];
const visits = () => Array.from({length:1000}, (_, i) => wood.choose(trees, (i+.5)/1000)).filter(t => t === trees[0]).length;
assert.equal(visits(), 500);
wood.record(trees[0], 1);
const quiet = visits();
wood.record(trees[0], -1);
const scared = visits();
assert.ok(quiet > 750 && scared < 200 && scared > 0);
for (let i = 0; i < 100; i++) wood.record({x:i%10*50, y:Math.floor(i/10)*40}, .5);
assert.equal(wood.keep().length, 32);
wood.restore([null, ['a', -1], ['1,1', 500]]);
assert.deepEqual(wood.keep(), []);
console.log('Family tastes, changing snowball habits and bounded memory passed. Visits per 1000 draws', {quiet, scared});
if (process.argv[2] === 'model') process.exit(0);

const own = await privateBuild();
let g;
const ev = code => g.ev(code);
const out = name => new URL('./out/habits-' + name + '.png', import.meta.url).pathname;
async function reload() {
  await g.send('Page.reload');
  await g.wait(1300);
  assert.ok(await ev('!!window.diorama'));
}
try {
  g = await open({ base: own.base, width: 1100, height: 760, scale: 1, args: SOFT_GL });
  // Open snow on the west side of the trees. Use a real arrival at dawn.
  const items = Array.from({length:8}, (_, i) => ['pine', 500, 250+i*20, 1+7*i, 'grown', 0, 0]);
  await g.start(demoSave({items}), '#dawn');
  const deer = await ev(`(() => {
    const d = diorama;
    d.hold(true); d.weather('clear');
    for (let i=0; i<160; i++) {
      d.step(.5);
      const a = d.habits().herd.find(o => o.wait > 7);
      if (a) return a;
    }
  })()`);
  assert.ok(deer);
  await ev('diorama.walk(true)');
  const visit = await ev(`(() => {
    const d = diorama, w = d.walk3d, deer = ${JSON.stringify(deer)};
    // Stand to one side. On the trail west of the first deer the next one
    // can run straight into the walker and send the whole herd home.
    const side = deer.y < 303 ? -12 : 12;
    w.pose({ x:deer.x-6, y:deer.y+side, yaw:.12, pitch:.15, dist:44 });
    w.face(6,-2*side); w.buildAll();
    d.walkStep(1);
    const before = d.habits().herd[0];
    d.walkStep(6);
    return {before, after:d.habits().herd, offer:w.offer()};
  })()`);
  assert.ok(visit.before && visit.after.length, JSON.stringify(visit));
  console.log('Standing still at dawn', visit.before.x, visit.after[0].x, visit.offer);
  assert.equal(visit.before.x, deer.x);
  assert.equal(visit.offer?.label, 'Hold out a mitten');
  await g.shot(out('visitor'));
  for (const type of ['keyDown','keyUp']) await g.send('Input.dispatchKeyEvent', {type, key:'e'});
  await ev('for(let i=0; i<7; i++) diorama.walkStep(.1)');
  assert.ok(await ev('diorama.walk3d.me.offering && diorama.walk3d.me.reach > .9'));
  await g.shot(out('nose'));
  assert.ok((await ev('diorama.moments()')).includes('moment:nose'));
  const lines = await ev('diorama.diary().lines');
  assert.ok(lines.some(l => l.includes('mitten')), lines.join(' '));
  const memory = await ev('diorama.habits().grazing');
  assert.ok(memory.some(a => a[1] >= 50));
  await reload();
  assert.deepEqual(await ev('diorama.habits().grazing'), memory);
  await ev('document.getElementById("btn-notes").click()');
  assert.ok(await ev(`[...document.querySelectorAll('.note.known')].some(e => e.textContent.includes('A cold nose') && e.querySelector('canvas'))`));
  await ev('document.getElementById("notes-close").click(); diorama.hold(true)');
  const back = await ev(`(() => {
    for (let i=0; i<160; i++) {
      diorama.step(.5);
      const a = diorama.habits().herd.find(o => o.wait>7);
      if (a) return a;
    }
  })()`);
  assert.ok(back);
  await g.click(back.x, back.y - 6);
  const startled = await ev('diorama.habits()');
  assert.ok(startled.herd.every(d => d.run) && startled.grazing.some(a => a[1] < 0));
  console.log('The deer, field note, diary, save and overhead startle passed.');

  // A child has tried the family swing once. Walking there doesn't count.
  // Finish a real second turn, then check the household story by name.
  const folk = [[0,0,null,null,null,null,{ swing:[63,2,1] }],[1,0],[2,1,null,null,null,null,{ swing:[34,1,1] }],[3,1]];
  await g.start(demoSave({items:[
    ['cabin', 510, 300, 3, 'homestead', 0, 0, {style:0, folk}],
    ['oak', 575, 328, 17, 'swing', 0, 0]
  ]}), '#day');
  const family = await ev(`(() => {
    const d = diorama;
    d.hold(true); d.setDay(3); d.weather('clear');
    const name = d.send('swing');
    d.step(4);
    const before = d.habits().people.find(v => v.name === name);
    for (let i=0; i<35 && !d.habits().people.find(v => v.name === name)?.favourite; i++) d.step(1);
    const after = d.habits().people.find(v => v.name === name);
    return {name, before:before.favourite, after:after?.favourite, diary:d.diary().lines};
  })()`);
  console.log('The family swing', family);
  assert.ok(family.name && !family.before && family.after === 'swing');
  assert.ok(family.diary.some(l => l.includes(family.name + ' has taken after Maren. Both love the swing.')));
  await ev('diorama.hold(false); document.getElementById("btn-notes").click(); document.getElementById("notes-page").click()');
  await g.shot(out('swing'));

  // Old homes, no assigned favourites or scripted jobs. Run several normal days.
  await g.start({ ...doingsSave(), world: 77 });
  const first = await ev('diorama.hold(true); diorama.habits()');
  assert.ok(first.people.every(v => !v.favourite) && first.grazing.length === 0);
  const village = await ev(`(async () => {
    const d = diorama;
    for (let i=0; i<14 && d.info().day<6; i++) d.step(180);
    // Paint one real frame, then keep the snapshot fixed until the reload.
    d.hold(false);
    await new Promise(requestAnimationFrame);
    d.hold(true);
    return { ...d.habits(), day:d.info().day, lines:d.diary().lines };
  })()`);
  const fans = village.people.filter(v => v.favourite);
  const rivals = village.people.filter(v => v.snow);
  console.log('Days, favourites and snowball players', village.day, fans.map(v => [v.name, v.favourite]), rivals.map(v => v.name));
  console.log(village.lines.filter(l => /taken a liking|taken after/.test(l)));
  assert.ok(fans.length && fans.every(v => v.tastes[v.favourite][1] >= 2));
  assert.ok(rivals.length >= 2);
  await ev('document.getElementById("btn-notes").click(); document.getElementById("notes-page").click()');
  await g.wait(400);
  await g.shot(out('diary'));
  await reload();
  const returned = await ev('diorama.habits().people');
  for (const v of fans) assert.equal(returned.find(o => o.who === v.who)?.favourite, v.favourite);
  for (const v of rivals) assert.deepEqual(returned.find(o => o.who === v.who)?.snow, v.snow);
  assert.deepEqual(g.errors, []);
  console.log('Village learning and reload passed.');
} finally {
  if (g) await g.close();
  own.close();
}
