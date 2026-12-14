// node tools/walk-bootprints.mjs — exercise the walker's controls and the snow in a private world.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const save = demoSave({ items: [
  ['pond', 620, 350, 5, 'fresh', 0, 0],
  ['pine', 480, 315, 15, 'grown', 0, 0],
  ['hill', 495, 365, 7, 'fresh', 0, 0]
] });
// Two straight paths, one clear and one buried.
save.drift = [];
for (const y of [280, 300]) {
  for (let x = 536; x < 600; x += 2)
    for (let j = y; j < y + 8; j += 2) save.paths2.push(j / 2 * 560 + x / 2);
  for (let x = 536; x < 600; x += 4) if (y === 300)
    for (let j = y; j < y + 8; j += 4) save.drift.push((j / 4 * 280 + x / 4) * 8 + 7);
}
const own = await privateBuild();
const g = await open({ base: own.base, width: 1200, height: 760, scale: 1, args: process.env.GPU ? [] : SOFT_GL });
try {
  await g.start(save, '#day');
  await g.ev("diorama.weather('clear'); diorama.walk(true)");
  await g.ev(`diorama.hold(true); diorama.walkStep(2);
    window.w = diorama.walk3d;
    window.move = (keys, secs) => {
      const n = diorama.bootprints().length;
      for (const type of ['keydown','keyup']) {
        for (const key of keys) window.dispatchEvent(new KeyboardEvent(type, { key }));
        if (type === 'keydown') diorama.walkStep(secs);
      }
      return diorama.bootprints().slice(n);
    };`);
  assert.equal(await g.ev('diorama.bootprints().length'), 0);
  const kid = await g.ev("w.pose({x:555,y:365,yaw:0}); move(['w'], 1.8)");
  assert.ok(kid.length > 9 && kid.every(p => Math.abs(p.boot) < 1));
  for (const [i, p] of kid.entries()) {
    assert.ok((p.x - 555) * p.boot > 0 && Math.abs(p.angle) < .2);
    if (i) {
      assert.ok(kid[i-1].boot * p.boot < 0);
      assert.ok(Math.abs((kid[i-1].y - p.y) * 2 - 4.6) < .01);
    }
  }
  console.log('ok   child boots alternate along the line of travel');
  const adult = await g.ev("w.pose({yaw:0}); move(['c'], .1); move(['d', 'Shift'], .65)");
  assert.ok(adult.length >= 4 && adult.every(p => Math.abs(p.boot) === 1 && Math.abs(p.angle - Math.PI/2) < .2));
  assert.ok(adult[2].x - adult[1].x > 6 && adult[2].y !== adult[1].y);
  console.log('ok   adult running stride turns sideways');
  assert.ok(await g.ev('w.pose({x:495,y:371}); w.walkTo(495,362); move([],1).length >= 3'));
  assert.deepEqual(await g.ev('move([], .4)'), []);
  await g.ev("w.pose({x:480,y:330}); move(['w'], 1.2)");
  assert.deepEqual(await g.ev("move(['w'], .5)"), []);
  console.log('ok   tap uphill, stop, and press against a tree');
  assert.ok(await g.ev("w.pose({x:616,y:350}); move(['d'],.5).length === 0 && w.me.x > 619 && diorama.iceAt(w.me.x,w.me.y).ice"));
  assert.deepEqual(await g.ev("w.pose({x:545,y:284}); move(['d'],1)"), []);
  assert.ok(await g.ev("w.pose({x:545,y:304}); move(['d'],1).length > 2"));
  console.log('ok   no prints on ice or clear paths, prints on drifted paths');
  assert.ok(await g.ev('diorama.step(30); diorama.bootprints().length > 0'));
  assert.equal(await g.ev('diorama.step(16); diorama.bootprints().length'), 0);
  assert.ok(await g.ev("w.pose({x:555,y:365}); move(['w'],1).length > 2"));
  assert.equal(await g.ev("diorama.weather('blizzard'); diorama.step(36); diorama.bootprints().length"), 0);
  console.log('ok   prints fade with age and fill faster in falling snow');
  assert.deepEqual(g.errors, []);
} finally {
  await g.close();
  own.close();
}
