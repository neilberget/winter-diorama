// Trees and houses by kind, lights strung and hung by hand, and the greeting card.
//
//   npm run dev                      (in another terminal)
//   node tools/festive.mjs           -> tools/out/festive-*.png: the Lights tool and the kinds row worked with a real mouse,
//                                       by day and by night, and the greeting card (the panel, and the picture it saves)
//   node tools/festive.mjs sheet     -> tools/out/festive-sheet-*.png: every kind of tree at every age, every house design,
//                                       and everything that can be strung with every set of lights, by day and by night
import { writeFileSync } from 'node:fs';
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';

const out = n => new URL('./out/festive-' + n + '.png', import.meta.url).pathname;
const g = await open({ width: 1500, height: 900 });
const step = s => g.ev(`window.diorama.step(${s})`);
const set = h => g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`);
const press = sel => g.ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`).then(([x, y]) => g.clickPage(x, y));
// a close-up of a patch of the world (it must fit in the view: about 480 by 280 at this size of window)
async function close(name, x, y, w = 150, h = 100) {
  await g.lookAt(x, y); await g.wait(120);
  const [px, py] = await g.ev(`window.diorama.toPage(${x - w / 2}, ${y - h / 2})`), [qx, qy] = await g.ev(`window.diorama.toPage(${x + w / 2}, ${y + h / 2})`);
  await g.shot(out(name), { x: px, y: py, width: qx - px, height: qy - py, scale: 1 });
}
const savePic = (name, url) => { if (url) writeFileSync(out(name), Buffer.from(url.split(',')[1], 'base64')); return !!url; };
try {
  if (process.argv[2] === 'sheet') {
    const items = [], put = (type, x, y, form, extra, uses = 0) => items.push([type, x, y, items.length * 7 + 3, form, 0, uses, ...(extra ? [extra] : [])]);
    for (let k = 0; k < 6; k++) {                        // pines: each kind as a sapling, young, grown and ancient; then the same strung
      ['sapling', 'young', 'grown', 'ancient'].forEach((f, i) => put('pine', 190 + k * 128 + [0, 16, 42, 82][i], 130, f, { style: k }));
      ['young', 'festive', 'ancient'].forEach((f, i) => put('pine', 200 + k * 128 + [0, 30, 72][i], 215, f, { style: k, lights: k + 1 }));
    }
    for (let k = 0; k < 5; k++) {                        // the other trees likewise
      ['sapling', 'young', 'grown', 'grown'].forEach((f, i) => put('oak', 200 + k * 150 + [0, 20, 52, 92][i], 290, f, i === 3 ? { style: k, lights: k + 2 } : { style: k }));
    }
    for (let k = 0; k < 9; k++) {                        // every house design, plain, and a homestead with lights put up by hand
      put('cabin', 200 + k * 86, 385, 'settled', { style: k });
      put('cabin', 200 + k * 86, 480, k % 2 ? 'homestead' : 'settled', { style: k, lights: k % 6 + 1 });
    }
    ['belfry', 'hall', 'sauna', 'barn', 'bakery', 'smithy', 'store', 'inn'].forEach((t, k) => put(t, 190 + [0, 80, 170, 250, 345, 440, 530, 630][k], 590, 'built', { lights: k % 6 + 1 }, 30));
    const plots = [];
    for (let c = 0; c <= 9; c++) for (let r = 0; r <= 7; r++) plots.push([c, r]);
    await g.start({ ...demoSave({ items, plots }), time: 12 });
    await set(12); await step(1); await g.wait(300);
    await g.ev(`document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.bar { display: none !important; }' }))`);
    for (const [name, h] of [['day', 12], ['night', 20.5]]) {
      await set(h); await step(2); await g.wait(300);
      await close('sheet-pines-1-' + name, 362, 145, 400, 176); await close('sheet-pines-2-' + name, 746, 145, 400, 176);
      await close('sheet-trees-1-' + name, 400, 268, 440, 76); await close('sheet-trees-2-' + name, 770, 268, 300, 76);
      for (let k = 0; k < 3; k++) await close('sheet-houses-' + (k + 1) + '-' + name, 286 + k * 258, 402, 270, 184);
      await close('sheet-works-1-' + name, 330, 556, 400, 104); await close('sheet-works-2-' + name, 690, 556, 400, 104);
    }
    console.log('lights', JSON.stringify(await g.ev('window.diorama.lights()')));
  } else {
    await g.start({ ...demoSave({ plots: [[3, 3], [4, 3], [5, 3], [6, 3], [3, 4], [4, 4], [5, 4], [6, 4]] }), time: 12 });
    await set(12); await g.lookAt(560, 320); await g.wait(300);
    // kinds: a windmill, a willow by the pond, a holly, a larch and a Scots pine, chosen from the row above the tray
    for (const [tool, kind, x, y] of [['cabin', 8, 722, 306], ['cabin', 6, 396, 300], ['oak', 3, 690, 368], ['oak', 4, 500, 376], ['pine', 4, 428, 272], ['pine', 5, 700, 266]]) {
      await g.tool(tool); await press(`.kind[data-kind="${kind}"]`); await g.hover(x, y);
      if (tool === 'cabin' && kind === 8) await g.shot(out('0-ghost'), null, false);      // the row of kinds, and the windmill about to be put down
      await g.click(x, y); await g.wait(150);
    }
    await g.shot(out('1-kinds'), null, false);
    console.log('placed', (await g.ev('window.diorama.items()')).filter(i => i.style !== undefined).map(i => i.type + ':' + i.form + ' kind ' + i.style).join(', '));
    // lights: a tap on a pine and on the cabin, then strings dragged from the lantern to the oak and from the cabin to a pine
    await g.tool('lights');
    await g.click(474, 290); await g.wait(120);          // the pine by the cabin
    await g.click(520, 270); await g.wait(120);          // the cabin
    await press('.kind[data-kind="1"]');                 // every colour, for what comes next
    await g.click(648, 255); await g.wait(120);          // a pine on the far side
    await g.drag([[548, 312], [575, 300], [604, 268]]);  // lantern to oak
    await g.drag([[530, 268], [500, 280], [474, 286]]);  // cabin to pine
    await g.drag([[604, 268], [630, 262], [648, 256]]);  // oak to pine
    await g.hover(604, 268);
    console.log('status', await g.status());
    console.log('lights', JSON.stringify(await g.ev('window.diorama.lights()')));
    await g.shot(out('2-lights-day'));
    await close('2-lights-day-close', 560, 300, 260, 150);
    await set(19.5); await step(2); await g.wait(300);
    await g.lookAt(560, 320);
    await g.shot(out('3-lights-night'));
    await close('3-lights-night-close', 560, 300, 260, 150);
    // a reload keeps them
    const saved = await g.savedGame();
    console.log('saved strings', JSON.stringify(saved.strings), 'lit', saved.items.filter(i => i[7] && i[7].lights).length);
    // the card
    await g.lookAt(560, 320);
    await press('#btn-card'); await g.wait(500);
    await g.shot(out('4-card-panel'));
    savePic('4-card-wide', await g.ev(`document.getElementById('card-pic').toDataURL()`));
    await g.ev(`(() => { const f = document.getElementById('card-from'); f.value = 'From all of us at the mill'; f.dispatchEvent(new Event('input')); })()`);
    await press('#card-tall'); await press('.ink:nth-child(2)'); await g.wait(300);
    savePic('5-card-tall', await g.ev(`document.getElementById('card-pic').toDataURL()`));
    await press('#card-wide'); await press('.ink:nth-child(4)'); await g.wait(200);
    // pull the picture about: left and up, so the mill comes into it
    const [cx, cy] = await g.ev(`(() => { const r = document.getElementById('card-pic').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 3]; })()`);
    await g.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
    await g.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', buttons: 1, clickCount: 1 });
    for (let k = 1; k <= 6; k++) await g.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx - k * 22, y: cy + k * 4, button: 'left', buttons: 1 });
    await g.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx - 132, y: cy + 24, button: 'left', clickCount: 1 });
    await g.ev(`(() => { const f = document.getElementById('card-words'); f.value = 'Happy holidays from the snowy north!'; f.dispatchEvent(new Event('input')); })()`);
    await g.wait(200);
    savePic('6-card-snow', await g.ev(`document.getElementById('card-pic').toDataURL()`));
    console.log('share offered', await g.ev(`!document.getElementById('card-share').hidden`), 'view after', JSON.stringify(await g.ev(`(() => { const c = document.getElementById('scene'); return [c.width, c.height]; })()`)));
    await press('#card-close'); await g.wait(200);
    await g.shot(out('7-after-card'));
  }
  if (g.errors.length) { console.error('page errors:', g.errors); process.exitCode = 1; }
} finally {
  await g.close();
}
