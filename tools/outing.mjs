// What there is to do out walking (the Walk button), besides walk: a sled down the hill, a snowman rolled up a ball at a
// time, a shovel on a drifted path, and a few words with whoever is about. A village with a street and a hill, entered
// from above, and each of them done with the one touch. -> tools/out/outing-*.png; fails if a check does.
//
//   node tools/outing.mjs            all of them       node tools/outing.mjs sled      (or snowman, shovel, talk, hand, jump)
// On a build of its own (see private.mjs); LIVE=1 uses `npm run dev`. Headless Chrome draws 3D slowly: allow some minutes.
import { open } from './drive.mjs';
import { doingsSave, hillSheet } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const own = process.env.LIVE ? null : await privateBuild();
const only = process.argv[2] || '';
const out = n => new URL('./out/outing-' + n + '.png', import.meta.url).pathname;
const g = await open({ base: own ? own.base : undefined, width: 1200, height: 760, scale: 1, args: SOFT_GL });
let failed = 0;
const check = (ok, what, more = '') => { console.log((ok ? '  ok    ' : '  FAIL  ') + what + (more ? '  ' + more : '')); if (!ok) failed++; };
const W = 'window.diorama.walk3d';
const state = () => g.ev(W + '.state()');
// The page's own frames are stopped (hold) and the scene is run from here, a step at a time, with only the last frame of
// each step drawn: headless Chrome draws 3D too slowly for a picture taken on the run to show what the numbers say.
const step = secs => g.ev(`window.diorama.walkStep(${secs})`);
async function until(expr, secs = 40, dt = 0.2) {
  for (let t = 0; t < secs; t += dt) { if (await g.ev('!!(' + expr + ')')) return true; await step(dt); }
  return false;
}
const shot = async n => { await g.wait(250); return g.shot(out(n)); };
const hill = [372, 448];
try {
  await g.start(doingsSave(), '#day');
  await g.ev('window.diorama.step(40)');
  await g.ev('window.diorama.walk(true)');
  await g.ev('window.diorama.hold(true)');
  await step(2.6);
  await g.ev(W + '.buildAll()');

  if (!only || only === 'sled') {
    console.log('the sled');
    await g.ev(`${W}.pose({ x: ${hill[0] + 44}, y: ${hill[1] + 6}, yaw: 0, pitch: 0.36, dist: 105 })`);
    await g.ev(`${W}.walkTo(${hill[0] + 30}, ${hill[1] + 4})`);
    check(await until(W + '.state().tow', 20), 'on the hill there is a sled on a rope behind you');
    await shot('sled-0-rope');
    await g.ev(`${W}.walkTo(${hill[0] + 1}, ${hill[1]})`);
    check(await until(W + '.state().high > 15', 40), 'pulled to the top', JSON.stringify(await state()));
    check((await g.ev(W + '.offer()'))?.label === 'Sled down', 'the button offers the sled', JSON.stringify(await g.ev(W + '.offer()')));
    await shot('sled-1-top');
    const rides = [['side', 1, 0.15], ['toward', 0.1, 1], ['away', -0.15, -1]];
    for (const [name, fx, fy] of rides) {
      if (name !== 'side') { await g.ev(`${W}.walkTo(${hill[0] + 1}, ${hill[1]})`); await until(W + '.state().high > 15 && ' + W + ".state().doing === 'standing'", 60); }
      const before = await g.ev(`window.diorama.items().find(i => i.type === 'hill').uses`);
      await g.ev(`${W}.pose({ yaw: 0, pitch: 0.36, dist: 105 })`);
      await g.ev(`${W}.face(${fx}, ${fy})`);
      await g.ev(W + '.act()');
      let top = 0;
      check(await until(W + '.state().speed > 30', 15, 0.1), name + ': off down the hill');
      await step(0.15);
      await shot('sled-2-' + name);
      for (let t = 0; t < 300; t++) { const s = await state(); top = Math.max(top, s.speed); if (s.doing !== 'sledding') break; await step(0.1); }
      const s = await state();
      check(top > 40 && s.high < 1, name + ': fast, and out onto the flat', 'top speed ' + top + ', ' + JSON.stringify(s));
      const after = await g.ev(`window.diorama.items().find(i => i.type === 'hill').uses`);
      check(after > before, name + ': the hill has had another run', before + ' -> ' + after + ' (the village sleds too)');
      await shot('sled-3-' + name + '-stopped');
      await until(W + ".state().doing === 'standing'", 10);
    }
    check((await g.ev('window.diorama.moments()')).includes('moment:ownrun'), 'in the field notes');
  }

  if (!only || only === 'snowman') {
    console.log('the snowman');
    const at = [452, 520];
    const men = () => g.ev(`window.diorama.items().filter(i => i.type === 'snowman').length`);
    const before = await men();
    await g.ev(`${W}.pose({ x: ${at[0]}, y: ${at[1]}, yaw: 0, pitch: 0.4, dist: 100 })`);
    await g.ev(`${W}.face(1, 0)`);
    await step(0.6);
    console.log('  ', JSON.stringify(await state()));
    check((await g.ev(W + '.offer()'))?.label === 'Roll a snowball', 'in open snow the button offers a snowball', JSON.stringify(await g.ev(W + '.offer()')));
    // roll it to and fro until it will grow no more
    const rollUp = async () => {
      await g.ev(W + '.act()');
      for (let k = 0; k < 30; k++) {
        await g.ev(`${W}.walkTo(${at[0] + (k % 2 ? -34 : 34)}, ${at[1] + 14 + (k % 3) * 4})`);
        await until(W + ".state().doing !== 'rolling a ball of snow' || " + W + ".hint().startsWith('Big enough')", 12);
        if ((await g.ev(W + '.hint()')).startsWith('Big enough') || (await state()).ball === null) break;
      }
      return (await state()).ball;
    };
    let s = await rollUp();
    check(s >= 3.49, 'a ball rolled big enough for the bottom', 'radius ' + s);
    await shot('snowman-0-ball');
    await g.ev(`${W}.walkTo(${at[0]}, ${at[1]})`);
    await step(1.5);
    await g.ev(W + '.act()');
    check((await state()).pile === 1, 'stood up as the bottom of a snowman', JSON.stringify(await state()));
    await step(1.2);
    await shot('snowman-1-bottom');
    const pile = await g.ev(`(() => { const p = ${W}.pile(); return [p.x, p.y]; })()`);
    for (const n of [2, 3]) {
      await g.ev(`${W}.pose({ x: ${at[0] - 20}, y: ${at[1] + 16} })`);
      await g.ev(`${W}.face(-1, 0)`);
      await step(0.5);
      s = await rollUp();
      check(s !== null && s < 3, 'a smaller one for the next', 'radius ' + s);
      if (n === 2) await shot('snowman-2-second');
      await g.ev(`${W}.walkTo(${pile[0]}, ${pile[1]})`);
      check(await until(W + '.state().ball === null', 30), 'rolled up to the rest, and on it goes', JSON.stringify(await state()));
      await step(1.2);
      if (n === 2) await shot('snowman-3-two');
    }
    const mine = await g.ev(`window.diorama.items().some(i => i.type === 'snowman' && Math.abs(i.x - ${pile[0]}) < 2 && Math.abs(i.y - ${pile[1]}) < 2)`);
    check(mine && await men() > before, 'and there is a snowman where it was built', before + ' -> ' + await men() + ' in the clearing');
    check((await g.ev('window.diorama.moments()')).includes('moment:ownman'), 'in the field notes');
    await g.ev(`${W}.pose({ yaw: 0.5, pitch: 0.3, dist: 70 })`);
    await step(1.5);
    await g.ev(W + '.buildAll()');
    await step(0.3);
    await shot('snowman-4-done');
  }

  if (!only || only === 'talk') {
    console.log('a word');
    await step(20);
    const who = await g.ev(`(() => { const f = window.diorama.info().folk.map(s => /^(\\S+)( \\(child\\))?: (.*) @(\\d+),(\\d+)$/.exec(s)).filter(m => m && m[3] !== 'indoors'); const m = f.find(m => !m[2]) || f[0]; return m ? { name: m[1], kid: !!m[2], doing: m[3], x: +m[4], y: +m[5] } : null; })()`);
    console.log('  ', JSON.stringify(who));
    if (!who) check(false, 'somebody is out of doors');
    else {
      const said = [];
      for (let turn = 0; turn < 4; turn++) {
        const p = await g.ev(`(() => { const s = window.diorama.info().folk.find(s => s.startsWith(${JSON.stringify(who.name)})); const m = /@(\\d+),(\\d+)$/.exec(s); return [+m[1], +m[2]]; })()`);
        await g.ev(`${W}.pose({ x: ${p[0] - 9}, y: ${p[1] + 1}, yaw: 0, pitch: 0.3, dist: 70 })`);
        await g.ev(`${W}.face(1, 0)`);
        await step(0.3);
        if (!turn) check((await g.ev(W + '.offer()'))?.label === 'Say hello', 'beside somebody the button offers a hello', JSON.stringify(await g.ev(W + '.offer()')));
        await g.ev(W + '.act()');
        await step(0.9);                                   // (your half at once, theirs a moment after; what they said last has gone by then)
        const words = await g.ev(`[...document.querySelectorAll('.say')].map(e => e.textContent)`);
        said.push(words.join(' / '));
        if (turn < 2) await shot('talk-' + turn);
        await step(1.1);                                   // (they stand where they are for as long as you go on talking)
      }
      console.log('   ' + said.join('\n   '));
      check(said.every(s => s.includes(' / ')) && new Set(said).size === 4, 'four turns, a line each way, each different');
      check((await g.ev('window.diorama.moments()')).includes('moment:word'), 'in the field notes');
    }
    // out of doors, and where: [name, child, x, y]
    const about = () => g.ev(`window.diorama.info().folk.map(s => /^(\\S+)( \\(child\\))?: (.*) @(\\d+),(\\d+)$/.exec(s)).filter(m => m && m[3] !== 'indoors').map(m => [m[1], !!m[2], +m[4], +m[5], m[3]])`);
    // somebody you only walk past says hello first, now and then
    await step(8);
    let hailed = null;
    for (let round = 0; round < 6 && !hailed; round++) {
      for (const [name, , x, y, doing] of await about()) {
        await g.ev(`${W}.pose({ x: ${x - 7}, y: ${y + 2}, yaw: 0, pitch: 0.3, dist: 70 })`);
        await step(0.2);
        const words = await g.ev(`[...document.querySelectorAll('.say')].map(e => e.textContent)`);
        if (words.length) { hailed = name + ' (' + doing + '): ' + words.join(' / '); await step(0.9); await shot('talk-2-passing'); break; }
      }
      if (!hailed) await step(9);
    }
    check(!!hailed, 'walk close by somebody on their way and they say hello first', hailed || '');
    // a child, now and then, throws a snowball at you and not a word
    await step(8);
    let thrown = false, tried = 0;
    for (let round = 0; round < 5 && !thrown; round++) {
      for (const [name, kid, x, y] of await about()) {
        if (!kid) continue;
        await g.ev(`${W}.pose({ x: ${x - 9}, y: ${y + 1}, yaw: 0, pitch: 0.3, dist: 70 })`);
        await g.ev(`${W}.face(1, 0)`);
        await step(0.2);
        if ((await g.ev(W + '.offer()'))?.label !== 'Say hello') continue;
        await g.ev(W + '.act()'); tried++;
        for (let t = 0; t < 12 && !thrown; t++) { await step(0.1); thrown = (await state()).balls > 0; }
        if (thrown) { await shot('talk-3-snowball'); break; }
      }
      if (!thrown) await step(62);                        // (a minute on, it is a first hello again)
    }
    check(thrown, 'a child throws a snowball at you', 'after ' + tried + ' hellos');
  }

  if (!only || only === 'shovel') {
    console.log('the shovel');
    // let it snow until the path that runs down from the square is well covered (people keep treading it open)
    const drift = () => g.ev('window.diorama.sky().drift');
    for (let k = 0; k < 6; k++) {
      await g.ev(`window.diorama.weather('snow')`);
      await g.ev('window.diorama.step(120)');
      if (await g.ev(W + '.driftBy(506, 410, 9)') > 3) break;
    }
    console.log('   snow on the paths:', (await drift()).toFixed(2), 'and on this stretch', (await g.ev(W + '.driftBy(506, 410, 9)')).toFixed(2));
    await g.ev(`${W}.pose({ x: 505, y: 404, yaw: 0.5, pitch: 0.36, dist: 80 })`);
    await g.ev(`${W}.face(0.12, 1)`);
    await step(0.6);
    console.log('  ', JSON.stringify(await state()));
    check((await g.ev(W + '.offer()'))?.label === 'Shovel', 'on a drifted path the button offers the shovel', JSON.stringify(await g.ev(W + '.offer()')));
    for (let k = 0; k < 4; k++) {
      await g.ev(W + '.act()');
      if (k === 1) { await step(0.3); await shot('shovel-0-scoop'); await step(0.3); await shot('shovel-0-thrown'); }
      await until(W + ".state().doing !== 'scoop'", 10);
      await g.ev(`${W}.walkTo(${507 + k * 2}, ${412 + k * 8})`);
      await until(W + ".state().doing === 'standing'", 6);
    }
    const left = await g.ev('window.diorama.walk3d.driftBy(506, 410, 12)'), on = await g.ev('window.diorama.walk3d.driftBy(516, 455, 12)');
    check(left < on * 0.4, 'four shovelfuls and that stretch is clear', 'snow left there ' + left.toFixed(2) + ', further down ' + on.toFixed(2));
    check((await g.ev(W + '.me.held')) === 'shovel', 'and the shovel is still in hand');
    await shot('shovel-1-dug');
  }

  if (!only || only === 'hand') {
    console.log('a hand');
    const its = await g.ev('window.diorama.items()'), table = its.findIndex(i => i.type === 'feeder' && i.form === 'busy'), lamp = its.findIndex(i => i.type === 'lantern' && i.form === 'post' && i.x === 420);
    const yours = () => g.ev('window.diorama.news().yours.join()');
    for (const [k, h, label, name] of [[table, 0, 'Fill the bird table', 'table'], [lamp, 16.3, 'Light the lamp', 'lamp']]) {
      if (h) { await g.ev(`(() => { const s = document.getElementById('time'); s.value = ${h}; s.dispatchEvent(new Event('input')); })()`); await step(0.3); }
      await g.ev(`${W}.pose({ x: ${its[k].x}, y: ${its[k].y + 6}, yaw: 0, pitch: 0.34, dist: 80 })`);
      await step(0.3);
      await g.ev(`${W}.face(0, -1)`);
      await step(0.2);
      const o = await g.ev(W + '.offer()');
      check(o?.label === label, 'in front of the ' + name + ' the button says "' + label + '"', JSON.stringify(o));
      await g.ev(W + '.act()');
      await step(0.4);
      await shot('hand-' + name);
      check((await yours()).includes(its[k].type), 'and one touch does it', await yours());
      check((await g.ev(W + '.offer()'))?.label !== label, 'after which there is nothing more to do there', JSON.stringify(await g.ev(W + '.offer()')));
    }
  }

  await g.ev('window.diorama.hold(false)');
  await g.ev('window.diorama.walk(false)');
  await g.wait(900);
  await shot('above');
  if (!only || only === 'talk') {
    console.log('and from above');
    const p = await g.ev(`(() => { const m = window.diorama.info().folk.map(s => /^(\\S+): (.*) @(\\d+),(\\d+)$/.exec(s)).find(m => m && m[2] !== 'indoors'); return m ? [+m[3], +m[4]] : null; })()`);
    if (p) {
      await g.lookAt(p[0], p[1]);
      await g.wait(200);
      const q = await g.ev(`(() => { const m = window.diorama.info().folk.map(s => /^(\\S+): (.*) @(\\d+),(\\d+)$/.exec(s)).find(m => m && m[2] !== 'indoors'); return m ? [+m[3], +m[4]] : null; })()`);
      await g.click(q[0], q[1] - 5);
      await g.wait(500);
      const words = await g.ev(`[...document.querySelectorAll('.say')].map(e => e.textContent)`);
      check(words.length === 1, 'a grown-up touched from above says a word too', words.join(' / '));
      await g.shot(out('above-word'), undefined, false);
    }
  }
  if (!only || only === 'jump') {
    console.log('a jump');
    await g.start(hillSheet(), '#day');
    await g.ev('window.diorama.walk(true)');
    await g.ev('window.diorama.hold(true)');
    await step(2.6);
    await g.ev(`${W}.pose({ x: 600, y: 330.5, yaw: 0.9, pitch: 0.3, dist: 110 })`);
    await step(0.3);
    await g.ev(`${W}.face(0, 1)`);
    await g.ev(W + '.act()');
    let up = 0, at = null;
    for (let t = 0; t < 120; t++) { await step(0.05); const s = await state(); if (s.z > up) { up = s.z; if (up > 4 && !at) { at = t; await shot('jump-0-air'); } } if (s.doing !== 'sledding') break; }
    check(up > 5, 'straight down the near side of a jump, and into the air', 'as high as ' + up);
    await g.ev('window.diorama.hold(false)');
  }
  if (g.errors.length) { console.error('page errors:', g.errors); failed++; }
  console.log(failed ? failed + ' failed' : 'all as it should be');
  if (failed) process.exitCode = 1;
} finally {
  await g.close();
  if (own) own.close();
}
