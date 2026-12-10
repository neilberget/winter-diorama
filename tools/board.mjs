// The notice board, what it sends for, and callings: a village with a street that is short of a hill and a bird table
// puts up its board and pins its notices; the board is opened with a real click; a hill is put down and a notice comes
// down; fireworks are sent for and let off that evening; and four days are run to see who ends up the baker.
// Fails if a check does, or the page logs an error.
//
//   npm run dev                      (in another terminal)
//   node tools/board.mjs             -> tools/out/board-*.png, each with a close-up
//   node tools/board.mjs sheet       -> tools/out/board-sheet.png: the board with none to three notices, and everyone with a calling in every pose
import { writeFileSync } from 'node:fs';
import { open } from './drive.mjs';
import { demoSave, doingsSave } from './scene.mjs';

const out = n => new URL('./out/board-' + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1500, height: 900 });
const step = s => g.ev(`window.diorama.step(${s})`);
const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
const board = () => g.ev('window.diorama.board()');
let bad = 0;
const check = (what, ok, got) => { console.log((ok ? 'ok    ' : 'WRONG ') + what + (ok ? '' : ': ' + JSON.stringify(got))); if (!ok) bad++; };
async function close(name, x, y, w = 150, h = 100) {
  await g.lookAt(x, y); await g.wait(120);
  const [px, py] = await g.ev(`window.diorama.toPage(${x - w / 2}, ${y - h / 2})`), [qx, qy] = await g.ev(`window.diorama.toPage(${x + w / 2}, ${y + h / 2})`);
  await g.shot(out(name), { x: px, y: py, width: qx - px, height: qy - py, scale: 2 });
}
const press = async sel => {
  const p = await g.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (!p) throw new Error('nothing at ' + sel);
  await g.clickPage(...p);
};
try {
  if (process.argv[2] === 'sheet') {
    const items = [];
    [0, 1, 2, 3].forEach((n, k) => items.push(['board', 500 + k * 30, 320, k * 7 + 3, n ? 'pinned' : 'bare', 0, n]));
    await g.start({ ...demoSave({ items }), time: 12 });
    await set(12); await step(1); await g.wait(300);
    await close('sheet-boards', 545, 312, 150, 50);
    // everyone with a calling, and somebody with none, from the front, the side and behind, at work and carrying
    const url = await g.ev(`import('/src/sprites.js').then(m => {
      const trades = [null, ...Object.keys(m.TRADES)], poses = [['front', 2, null], ['side', 2, null], ['back', 2, null], ['side', 0, null], ['chop', 1, null], ['side', 2, 'loaf'], ['side', 2, 'pole'], ['sit', 0, null]];
      const K = 6, c = document.createElement('canvas'); c.width = poses.length * 19 * K; c.height = trades.length * 19 * K * 2;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#e8eef8'; x.fillRect(0, 0, c.width, c.height);
      trades.forEach((t, r) => [3, 6].forEach((who, w) => poses.forEach(([p, f, carry], k) => x.drawImage(m.person(who, false, p, f, 1, carry, t), k * 19 * K + K, (r * 2 + w) * 19 * K + K, 17 * K, 17 * K))));
      return c.toDataURL();
    })`);
    writeFileSync(out('sheet-callings'), Buffer.from(url.split(',')[1], 'base64'));
    console.log('saved', out('sheet-callings'), '(rows: nobody, baker, smith, storekeeper, innkeeper, lamplighter; two people each)');
  } else {
    // the village with a street, less its hill and its bird tables, and with the newer goings-on already in its notes
    const save = doingsSave();
    save.items = save.items.filter(i => i[0] !== 'hill' && i[0] !== 'feeder');
    save.found = [...(save.found || []), 'moment:water', 'moment:lamps', 'moment:sledding'];
    save.flakes = 400;
    await g.start(save);
    await g.lookAt(545, 330); await g.wait(300);

    await press('#btn-notes'); await g.wait(300);
    check('the field notes open on a village that has drawn water and been sledding', !(await g.ev(`document.getElementById('notes').hidden`)) && await g.ev(`document.querySelectorAll('#notes-body .note').length`) > 150, g.errors);
    await press('#notes-close');

    await set(8.2);
    console.log('   sent', await g.ev(`window.diorama.send('board')`), 'to put up a board');
    for (let k = 0; k < 30 && !(await board()).up; k++) await step(4);
    let b = await board();
    check('somebody puts up a notice board', b.up, b);
    const [bx, by] = b.at;
    await step(3); await g.wait(200);
    await g.shot(out('1-up')); await close('1-up-close', bx, by - 6, 200, 120);

    for (let k = 0; k < 40 && (await board()).notices.length < 3; k++) { await g.ev(`window.diorama.send('pin')`); await step(6); }
    b = await board();
    check('and three notices go up on it, signed', b.notices.length === 3 && b.notices.every(n => n[1]), b.notices);
    check('one of them the hill, and one the bird table', b.notices.some(n => n[0] === 'hill') && b.notices.some(n => n[0] === 'table'), b.notices);
    await g.wait(200);
    await close('2-pinned-close', bx, by - 6, 200, 120);

    await g.tool('move');
    await g.lookAt(bx, by); await g.wait(150);
    await g.click(bx, by - 8); await g.wait(300);
    check('a touch opens it', !(await g.ev(`document.getElementById('board').hidden`)) && await g.ev(`document.querySelectorAll('#board-wants .slip').length`) === 3, await g.ev(`document.getElementById('board-wants').textContent`));
    console.log('   wanted:', await g.ev(`[...document.querySelectorAll('#board-wants .slip')].map(e => e.textContent).join(' / ')`));
    console.log('   send for:', await g.ev(`[...document.querySelectorAll('#board-sends .send')].map(e => e.textContent + (e.disabled ? ' (no)' : '')).join(' / ')`));
    await g.shot(out('3-panel'));

    const before = (await g.info()).flakes;
    await press('#board-sends li:nth-child(4) .send'); await g.wait(200);
    b = await board();
    check('fireworks can be sent for, and are paid for', 'fireworks' in b.sent && (await g.info()).flakes <= before - 80 + 6, [b.sent, before, (await g.info()).flakes]);
    await g.shot(out('4-sent'));
    await press('#board-close');

    // a hill, and the notice for it comes down
    const had = (await g.info()).flakes;
    await g.tool('hill'); await g.lookAt(372, 448); await g.wait(150); await g.click(372, 448); await step(5); await g.wait(200);
    b = await board();
    check('a hill put down, and its notice comes down with thanks', !b.notices.some(n => n[0] === 'hill') && b.granted.includes('hill') && (await g.info()).flakes > had, [b.notices, b.granted, await g.status()]);
    console.log('   status:', await g.status());

    // that evening (the clock is left to run from the afternoon, so that people are up and about)
    await set(18.5);
    for (let k = 0; k < 40 && !((await board()).fireworks || {}).on; k++) await step(2);
    b = await board();
    check('after dark the fireworks begin', b.fireworks && b.fireworks.on, b.fireworks);
    const [fx, fy] = b.fireworks ? b.fireworks.at : [500, 380];
    // (a picture each time there is a good deal in the sky: between rockets there is nothing to see)
    for (const n of [1, 2, 3]) {
      await step(2.5);
      for (let k = 0; k < 80 && ((await board()).fireworks || {}).stars < 70; k++) await step(0.1);
      await g.lookAt(fx, fy - 70); await g.wait(250);
      await g.shot(out('5-fireworks-' + n));
      if (n === 2) await close('5-fireworks-close', fx, fy - 70, 320, 220);
    }
    const i = await g.info();
    console.log('   watching:', i.folk.filter(f => f.includes('fireworks')).length, 'of', i.villagers, 'at', i.time);
    check('and people come out to watch', i.folk.filter(f => f.includes('fireworks')).length > 2, i.folk);
    for (let k = 0; k < 60 && (await board()).fireworks; k++) await step(2);
    b = await board();
    check('until the last of them', !b.fireworks && !('fireworks' in b.sent), b);
    check('which goes in the field notes', (await g.ev('window.diorama.moments()')).includes('moment:fireworks'));

    // four days, to see who takes to what
    await step(4 * 300);
    b = await board();
    console.log('   callings after four days:', b.callings, 'and on the way:', JSON.stringify(b.turns));
    check('somebody has a calling', b.callings.length > 0, b);
    const kept = await g.savedGame();
    check('and it is saved with their house', kept.items.some(it => it[0] === 'cabin' && it[7].folk.some(f => f[2])), kept.items.filter(it => it[0] === 'cabin').map(it => it[7].folk));
    // and all of it is still there when the page is opened again
    const was = await board();
    await g.wait(2600);
    await g.ev('location.reload()');
    for (let k = 0; k < 100; k++) { await g.wait(150); try { if (await g.ev('!!window.diorama && !!window.diorama.board')) break; } catch (e) { /* between pages */ } }
    await g.wait(400); await step(3);
    const now = await board();
    check('opened again, the board, its notices and the callings are as they were', now.up && now.notices.length === was.notices.length && now.granted.length === was.granted.length && now.callings.join() === was.callings.join(), [was, now]);
    // somebody with a calling pointed at
    const who = (await g.info()).folk.map(f => f.split(':')[0].replace(' (child)', '')).find(n => now.callings.some(c => c.startsWith(n + ' ')));
    console.log('   with a calling:', now.callings.join(', '));
    await set(7.2); await step(20); await g.lookAt(545, 330); await g.wait(250);
    await g.shot(out('6-morning'));
    console.log('   ', (await g.info()).folk.filter(f => !f.includes('indoors')).join('\n    '));
  }
  if (g.errors.length) { console.error('page errors:', g.errors); bad++; }
  if (bad) process.exitCode = 1;
} finally {
  await g.close();
}
