// node tools/walk-collision.mjs — use the real Walk controls with a row of known obstacles.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const own = await privateBuild();
const g = await open({ base: own.base, width: 1200, height: 760, scale: 1, args: process.env.GPU ? [] : SOFT_GL });
try {
  await g.start(demoSave({ items: [
    ['lantern', 465, 320, 4, 'post', 0, 0],
    ['snowman', 485, 320, 2, 'dapper', 0, 0],
    ['well', 505, 320, 4, 'roofed', 0, 0],
    ['pine', 530, 320, 8, 'grown', 0, 0],
    ['square', 580, 320, 7, 'built', 0, 12],
    ['cabin', 640, 320, 3, 'settled', 0, 0, { style: 0 }]
  ] }), '#day');
  await g.ev('diorama.walk(true)');
  await g.ev('diorama.hold(true); diorama.walkStep(2); diorama.walk3d.buildAll()');
  for (const [label, x, low, high] of [
    ['lamp', 465, 3.8, 5.5], ['snowman', 485, 5.6, 7.2], ['well', 505, 3.9, 5.5],
    ['pine', 530, 4, 13], ['fountain', 580, 2.6, 4.2], ['cabin corner', 666, 2.1, 3.7]
  ]) {
    const stop = await g.ev(`(() => {
      const w = diorama.walk3d;
      w.pose({ x: ${x}, y: 334, yaw: 0, pitch: .14, dist: 96 });
      for (const type of ['keydown', 'keyup']) {
        for (const key of ['Shift', 'w']) window.dispatchEvent(new KeyboardEvent(type, {key}));
        if (type === 'keydown') diorama.walkStep(.9);
      }
      return (w.me.y - 320)*2;
    })()`);
    assert.ok(stop >= low - .001 && stop <= high, label + ' stopped at ' + stop);
    console.log('ok   run toward ' + label);
  }

  // The shortest straight line crosses the entire building. Check every frame
  // of a tap route and the segments of a villager's route for the same journey.
  const { steps, route } = await g.ev(`(() => {
    const w = diorama.walk3d;
    w.pose({ x: 640, y: 331, yaw: 0 });
    const route = w.route(w.me, 640, 294);
    w.walkTo(640,294);
    const steps = [];
    for (let i=0; i<200; i++) {
      w.frame(1/30, 1/30, false);
      steps.push([w.me.x, w.me.y]);
      if (w.state().doing === 'standing') break;
    }
    return { steps, route };
  })()`);
  for (const [name, path] of [['tap',steps], ['villager',route]]) {
    assert.ok(path?.length, name + ' needs a route');
    let a = 640, b = 331;
    for (const [x,y] of path) {
      const n = Math.ceil(Math.hypot(x-a, (y-b)*2));
      for (let i=1; i<=n; i++) {
        const u = a + (x-a)*i/n, v = b + (y-b)*i/n;
        assert.ok(Math.abs(u-640) >= 29 || v >= 321 || v <= 301, name + ' crossed a wall');
      }
      a = x; b = y;
    }
    assert.ok(Math.hypot(a-640,(b-294)*2) < 1.5, name + ' stopped short at ' + [a,b]);
    console.log('ok   ' + name + ' around cabin');
  }
  const [up, down] = await g.ev(`(() => {
    const w = diorama.walk3d;
    w.pose({ x:640, y:264, yaw:0, pitch:.08, dist:96 });
    diorama.walkStep(2);
    const up = w.info().lift;
    w.pose({ yaw:Math.PI });
    diorama.walkStep(2);
    return [up, w.info().lift];
  })()`);
  assert.ok(up > 15 && down < 1, 'camera clearance ' + [up,down]);
  console.log('ok   camera rises over a roof and returns when clear');
  const point = await g.ev(`(() => {
    const w = diorama.walk3d;
    w.pose({ x:475, y:360, yaw:0, pitch:.45, dist:96 });
    diorama.walkStep(.5);
    return w.project({x:482, y:360, walker:true}, 3);
  })()`);
  await g.clickPage(...point);
  await g.ev('diorama.walkStep(1)');
  assert.ok(await g.ev('diorama.walk3d.me.x > 480'), 'transparent sprite edge swallowed ground click');
  console.log('ok   click on snow next to walker');
  assert.deepEqual(g.errors, []);
} finally {
  await g.close();
  own.close();
}
