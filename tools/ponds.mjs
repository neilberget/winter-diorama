// Ponds you paint. The Pond tool is dragged with a real mouse: a puddle from one dab, a long mere, a pond with a tree
// left on an island and a path it stops at; two sheets painted into one; ice until the land holds no more; the shovel's
// bite, and a mere cut in two. Then people are sent out to skate on what was painted, and watched to see that they keep
// to the ice and go the length of it; all of it is there after a reload; a scene from before ice was painted gets its
// round pond back as it was; and hockey is played on a painted pond with room for two goals, and stops when the shovel
// takes the room away. Saves a picture of each stage and fails if a check does or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/ponds.mjs             -> tools/out/ponds-*.png
//   node tools/ponds.mjs paint       (or skate, old, hockey: one of them)
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';

const out = n => new URL('./out/ponds-' + n + '.png', import.meta.url).pathname;
const only = process.argv[2] || '';
const g = await open({ width: 1500, height: 900 });
const D = x => g.ev('window.diorama.' + x);
const step = s => D(`step(${s})`);
let bad = 0;
const check = (ok, what, more = '') => { console.log((ok ? '  ok    ' : '  FAIL  ') + what + (more ? '  (' + more + ')' : '')); if (!ok) bad++; };
async function close(name, x, y, w = 300, h = 170) {
  await g.lookAt(x, y); await g.wait(150);
  const [px, py] = await D(`toPage(${x - w / 2}, ${y - h / 2})`), [qx, qy] = await D(`toPage(${x + w / 2}, ${y + h / 2})`);
  await g.shot(out(name), { x: px, y: py, width: qx - px, height: qy - py, scale: 2 });
}
const ice = () => D('ice()');
const brief = i => i.cells + ' of ' + i.cap + ' cells; ' + i.ponds.map(p => p.form + ' ' + p.n + ' at ' + p.x + ',' + p.y + ' deep ' + p.deep + (p.span ? ' span ' + p.span : '')).join(' | ');
// eight plots in a row of four by two (world x 336 to 784, y 240 to 400), two houses with families, a few trees, a path
const PLOTS = [[3, 3], [4, 3], [5, 3], [6, 3], [3, 4], [4, 4], [5, 4], [6, 4]];
const ITEMS = [
  ['cabin', 400, 280, 3, 'homestead', 0, 0, { style: 0 }], ['cabin', 520, 276, 8, 'settled', 0, 0, { style: 1 }],
  ['pine', 700, 300, 15, 'grown', 0, 0], ['pine', 730, 262, 17, 'grown', 0, 0], ['pine', 760, 290, 19, 'grown', 0, 0], ['oak', 356, 330, 21, 'grown', 0, 0],
  ['lantern', 460, 300, 23, 'new', 0, 0]
];
// a path from each door down to a lane along the middle
const PATHS = [[[400, 288], [400, 316]], [[520, 284], [520, 316]], [[380, 316], [560, 316]]];
const scene = () => ({ ...demoSave({ flakes: 300, items: ITEMS, plots: PLOTS }), time: 10 });
// drag the brush round a rough oval, a few times over, to fill it in
const oval = (x, y, rx, ry) => { const p = []; for (const k of [1, 0.55, 0.15]) for (let a = 0; a <= 6.4; a += 0.5) p.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); return p; };

try {
  /* ---------- painting ---------- */
  if (!only || only === 'paint' || only === 'skate') {
    console.log('painting');
    await g.start(scene(), '#day');
    await g.tool('path');
    for (const p of PATHS) await g.drag(p);
    const paths = (await g.info()).pathCells;
    await g.tool('pond');
    await g.lookAt(560, 340);
    await g.hover(600, 372); await g.wait(150);
    await g.shot(out('brush'), undefined, false);
    let i = await ice();
    check(i.cells === 0 && i.ponds.length === 0, 'no ice to begin with', brief(i));

    await g.click(600, 372);                               // one dab: a puddle
    i = await ice();
    check(i.ponds.length === 1 && i.ponds[0].n > 25 && i.ponds[0].n < 110, 'one dab is a puddle', brief(i));
    check((await g.info()).items.filter(t => t === 'pond:fresh').length === 1, 'and it is a pond like any other');

    await g.drag([[380, 372], [430, 380], [480, 372], [530, 380]], 10);      // a long mere, well clear of the puddle
    i = await ice();
    const mere = i.ponds.find(p => p.box[2] - p.box[0] > 120);
    check(i.ponds.length === 2 && !!mere, 'a drag is a long mere, and a pond of its own', brief(i));
    check(mere && mere.box[3] - mere.box[1] < 40, 'which is long and not round', mere ? 'box ' + mere.box : '');
    await close('mere', 480, 372);

    // the two painted into one: the puddle has been skated on, and the pond they become has that to its name
    await g.ev(`(() => { const d = window.diorama, k = d.items().map((t, n) => [t, n]).filter(e => e[0].type === 'pond' && e[0].x > 570)[0][1]; d.item(k).uses = 2; })()`);
    await g.drag([[528, 378], [565, 374], [598, 372]], 10);
    i = await ice();
    check(i.ponds.length === 1 && i.ponds[0].uses === 2, 'painted into each other, they are one pond, with the skating of both', brief(i));

    // round a tree: it stays, on an island
    await g.lookAt(640, 330);
    const its = await D('items()'), pine = its.find(t => t.type === 'pine' && t.x === 700);
    await g.drag([[676, 302], [700, 290], [724, 302], [700, 310], [676, 302]], 8);
    i = await ice();
    const at = await D('iceAt(700, 299)'), by = await D('iceAt(700, 310)');
    check(i.ponds.length === 2 && !!pine && !at.ice && by.ice, 'ice goes round a tree and leaves it standing', JSON.stringify(at) + ' ' + JSON.stringify(by));
    await close('island', 716, 318);

    // across a path: the ice stops at it, and the path is as it was
    await g.lookAt(520, 340);
    await g.drag([[470, 345], [470, 300]], 10);
    const onPath = await D('iceAt(470, 316)');
    check(!onPath.ice && (await g.info()).pathCells === paths, 'ice stops at a path, and the path is as it was', JSON.stringify(onPath) + ', path cells ' + (await g.info()).pathCells + ' of ' + paths);

    // past the stakes: nothing
    const was = (await ice()).cells;
    await g.click(560, 420);
    check((await ice()).cells === was && (await g.status()).includes('stakes'), 'none past the stakes', await g.status());

    // until the land holds no more
    for (let k = 0; k < 6; k++) await g.drag(oval(610, 340, 44, 14), 3);
    i = await ice();
    check(i.cells <= i.cap && i.cells > i.cap - 12, 'ice until the land holds no more', brief(i));
    await g.click(380, 350);
    check((await g.status()).includes('holds no more ice'), 'and then it says so', await g.status());
    console.log('   working the ice out afresh takes', await D('iceCost()'), 'ms');
    await g.shot(out('painted'));

    /* ---------- the shovel ---------- */
    await g.tool('shovel');
    await g.lookAt(480, 350);
    const before = await ice(), m0 = before.ponds.reduce((a, p) => p.n > a.n ? p : a);
    await g.drag([[430, 362], [430, 396]], 8);             // down through the mere: two ponds where there was one
    i = await ice();
    check(i.ponds.length === before.ponds.length + 1 && i.cells < before.cells, 'the shovel cuts a mere in two', brief(i));
    check(i.ponds.some(p => p.uses === m0.uses) && i.ponds.filter(p => p.uses === 0).length >= 1, 'the bigger part is the pond it was, the other a new one');
    const cellsP = (await g.info()).pathCells;
    await g.drag([[426, 368], [366, 370], [366, 378], [426, 380], [426, 374], [366, 374]], 8);      // and the small end of it, all gone
    i = await ice();
    check(!i.ponds.some(p => p.x < 425 && p.y > 360), 'dug right out, a pond is gone', brief(i));
    check((await g.info()).pathCells === cellsP, 'and the shovel in the ice leaves the path alone');
    await close('cut', 440, 372);

    /* ---------- skating ---------- */
    console.log('skating');
    await g.ev(`document.getElementById('btn-play').textContent === 'Play' && document.getElementById('btn-play').click()`);
    const seenBy = {}, range = {};
    let offIce = 0, most = 0, went = 0;
    for (let t = 0; t < 150; t += 0.5) {
      if (t % 6 === 0 && went < 6 && await D(`send('skate')`)) went++;
      await step(0.5);
      const sk = await D('skaters()');
      most = Math.max(most, sk.length);
      for (const v of sk) {
        seenBy[v.name] = (seenBy[v.name] || 0) + 1;
        const r = range[v.name] || (range[v.name] = [v.x, v.x, v.pond]);
        r[0] = Math.min(r[0], v.x); r[1] = Math.max(r[1], v.x);
        if (v.gap > 7) offIce++;                             // (the first and last strides are over the bank's lip, and no further)
      }
      if (t === 40 || t === 41) await g.shot(out('skating'));
    }
    i = await ice();
    console.log('   ', Object.entries(range).map(([n, r]) => n + ' ' + Math.round(r[0]) + '..' + Math.round(r[1]) + ' (' + seenBy[n] + ')').join(', '));
    check(Object.keys(seenBy).length >= 2, 'people go out on painted ice', Object.keys(seenBy).join(', ') + '; ' + most + ' at once');
    check(offIce === 0, 'and keep to it', offIce + ' sightings off the ice');
    const big = i.ponds.reduce((a, p) => p.n > a.n ? p : a), far = Object.values(range).filter(r => r[2] === i.ponds.indexOf(big)).map(r => r[1] - r[0]);
    check(far.length && Math.max(...far) > (big.box[2] - big.box[0]) * 0.5, 'somebody skates most of the length of the big one', 'widest ' + Math.round(Math.max(0, ...far)) + ' of ' + (big.box[2] - big.box[0]));
    check(i.ponds.some(p => p.uses > 0), 'and it counts as skated on', brief(i));
    await close('skated', big.x, big.y, 340, 180);
    await g.setTime(22.5); await g.wait(300);
    await close('night', big.x, big.y, 340, 180);

    /* ---------- there after a reload ---------- */
    await g.setTime(11);
    await g.ev('window.dispatchEvent(new Event("pagehide"))');
    const saved = await g.savedGame(), b4 = await ice();
    check(Array.isArray(saved.ice) && saved.ice.length > 2, 'the save keeps the ice as it was painted', saved.ice.length / 2 + ' runs');
    await g.start(saved, '#day');
    i = await ice();
    check(i.cells === b4.cells && i.ponds.length === b4.ponds.length && i.ponds.every((p, k) => p.n === b4.ponds[k].n && p.form === b4.ponds[k].form && p.uses === b4.ponds[k].uses && p.x === b4.ponds[k].x && p.y === b4.ponds[k].y),
      'all of it there after a reload: every pond, its shape, its form and its skating', brief(i));
    await g.shot(out('reload'));
  }

  /* ---------- a scene from before ice was painted ---------- */
  if (!only || only === 'old') {
    console.log('an old scene');
    await g.start(demoSave(), '#day');
    let i = await ice();
    const p = i.ponds[0];
    check(i.ponds.length === 1 && Math.abs(p.n - 567) < 60, 'its round pond is one pond of the old size', brief(i));
    check(p && Math.abs((p.box[0] + p.box[2]) / 2 - 620) < 6 && Math.abs((p.box[1] + p.box[3]) / 2 - 366) < 4 && p.box[2] - p.box[0] > 62 && p.box[2] - p.box[0] < 92 && p.box[3] - p.box[1] > 30 && p.box[3] - p.box[1] < 46, 'where it was, and as big', p ? 'box ' + p.box : '');
    check(p && p.span > 0, 'with room for hockey, as every round pond had', p ? 'span ' + p.span : '');
    await close('old', 620, 366, 200, 120);
    await g.tool('pond');
    await g.lookAt(600, 340);
    await g.drag([[590, 372], [560, 376], [530, 372]], 8); // and it can be painted on to like any other
    i = await ice();
    check(i.ponds.length === 1 && i.ponds[0].n > p.n + 40, 'and can be painted on to', brief(i));
    await close('old-more', 590, 366, 240, 120);
  }

  /* ---------- hockey ---------- */
  if (!only || only === 'hockey') {
    console.log('hockey');
    await g.start(scene(), '#day');
    await g.tool('pond');
    await g.lookAt(520, 340);
    await g.drag(oval(600, 350, 46, 17), 4);
    let i = await ice();
    check(i.ponds.length === 1 && i.ponds[0].span >= 18, 'a painted pond with room for two goals', brief(i));
    await g.click(380, 372);                               // and a puddle, which has none
    i = await ice();
    check(i.ponds.some(p => !p.span), 'a puddle has not', brief(i));
    // make them both hockey ponds in the save, and open it: only the one with room stays one
    await g.ev('window.dispatchEvent(new Event("pagehide"))');
    const saved = await g.savedGame();
    for (const it of saved.items) if (it[0] === 'pond') { it[4] = 'hockey'; it[6] = 9; }
    await g.start(saved, '#day');
    i = await ice();
    check(i.ponds.filter(p => p.form === 'hockey').length === 1 && i.ponds.find(p => p.form === 'hockey').span > 0 && i.ponds.some(p => p.form === 'rink' && !p.span), 'hockey is only where there is room for it', brief(i));
    const rink = i.ponds.find(p => p.form === 'hockey');
    let on = 0, off = 0, puckOff = 0, pucks = 0;
    for (let t = 0; t < 90; t += 0.5) {
      if (t % 4 === 0) await D(`send('hockey')`);
      await step(0.5);
      const sk = (await D('skaters()')).filter(v => v.doing === 'playing hockey');
      on = Math.max(on, sk.length);
      for (const v of sk) if (!(v.deep > 0)) off++;
      for (const k of await D('pucks()')) { pucks++; if (!(k[2] > 0)) puckOff++; }
      if (t === 45) await close('hockey', rink.x, rink.y, 240, 130);
    }
    check(on >= 1 && pucks > 0, 'children play hockey on it', on + ' at once, the puck seen ' + pucks + ' times');
    check(puckOff === 0, 'and the puck stays on the ice', puckOff + ' sightings off it');
    await g.tool('shovel');
    await g.lookAt(rink.x, rink.y);
    for (let x = rink.x + 50; x > rink.x - 12; x -= 9) await g.drag([[x, rink.y - 22], [x, rink.y + 22]], 8);      // the whole of one end, and past the middle
    i = await ice();
    check(!i.ponds.some(p => p.form === 'hockey'), 'with one end dug away it is a rink again', brief(i));
    await close('no-goals', rink.x, rink.y, 240, 130);
  }
  if (g.errors.length) { console.error('page errors:', g.errors); bad++; }
} finally {
  await g.close();
}
console.log(bad ? bad + ' check(s) failed' : 'all checks passed');
process.exitCode = bad ? 1 : 0;
