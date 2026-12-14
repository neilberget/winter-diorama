// node tools/walk-play.mjs
// Run the real village jobs. Look at both ends of the arc and the climb,
// including two children using the treehouse at the same time.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const server = await privateBuild();
let g;
const shot = name => g.shot(new URL('./out/walk-play-'+name+'.png',import.meta.url).pathname);
try {
  g = await open({ base:server.base, width:1140, height:780, scale:1, args:SOFT_GL });
  for (const form of ['swing','treehouse']) {
    const items = [['oak',560,330,17,form,0,0],['cabin',526,296,19,'homestead',0,0,
      {style:0,folk:[[0,0],[2,1],[3,1],[1,0]]}]];
    await g.start(demoSave({items}),'#day');
    const jobs = form === 'treehouse' ? ['swing','loft'] : ['swing'];
    const names = await g.ev(`(() => {
      diorama.hold(true); diorama.weather('clear');
      return ${JSON.stringify(jobs)}.map(k => diorama.send(k));
    })()`);
    assert.ok(names.every(Boolean),'send the children out');
    await g.ev('diorama.walk(true)');
    await g.ev(`
      const w = diorama.walk3d, tree = diorama.item(0);
      w.pose({x:554,y:336,yaw:.07,pitch:.15,dist:65});
      w.frame(.02,.02,false); w.buildAll(); w.frame(.02,.02);
      const until = test => {
        for (let i=0;i<750;i++) {
          if (test()) { w.frame(0,0); return true; }
          diorama.step(.032);
          w.frame(1/30,1/30,false);
        }
        return false;
      };
    `);
    if (form === 'treehouse') {
      assert.ok(await g.ev('until(()=>tree.loft?.z > 6)'), 'someone on the ladder');
      await shot('ladder');
      assert.ok(await g.ev('until(()=>tree.loft?.z === 17)'), 'up on the deck');
    }
    const ends = await g.ev(`(() => {
      if (!until(()=>tree.by?.swing != null)) return null;
      const rider = tree.by;
      const ends = [];
      for (const dir of [-1,1]) {
        if (!until(()=>rider.swing*dir > .97)) return null;
        const feet = w.project(rider,-1), head = w.project(rider,7);
        ends.push({x:feet[0],lean:head[0]-feet[0]});
      }
      return ends;
    })()`);
    console.log(form,names,ends);
    assert.ok(ends && ends[1].x-ends[0].x > 85, 'the seat travels across the screen');
    assert.ok(ends[0].lean > 12 && ends[1].lean < -12, 'the rider tilts with the ropes');
    await shot(form+'-out');
    assert.ok(await g.ev('until(()=>tree.by?.swing < -.97)'));
    await shot(form+'-back');
    await g.ev('w.pose({yaw:.92,pitch:.15,dist:63}); w.frame(.02,.02)');
    await shot(form+'-side');
    // Change only the height of the rider. The seat must stay put, even when
    // the game is paused and frames are still being drawn.
    const moved = await g.ev(`(() => {
      const v = tree.by, before = w.project(v,-1);
      v.kid = false;
      w.frame(.02,.02);
      const after = w.project(v,-1);
      return Math.hypot(before[0]-after[0],before[1]-after[1]);
    })()`);
    assert.ok(moved < .01);
    await shot(form+'-adult');
    await g.ev('tree.by.kid = true');
    assert.ok(await g.ev('until(()=>!tree.by)'), 'the rider gets off');
    if (form === 'treehouse') assert.ok(await g.ev('until(()=>!tree.loft)'), 'the climber comes down');
    await shot(form+'-empty');
  }
  assert.deepEqual(g.errors,[]);
} finally {
  await g?.close();
  server.close();
}
