// The lie of the land (src/land.js): every new world has ground with a shape of its own, and an old one is flat.
//
//   npm run dev                      (in another terminal)
//   node tools/land.mjs              the checks, then the pictures -> tools/out/land-*.png; fails if a check does
//   node tools/land.mjs checks       what a new world is given, that it is the same at every load and flat in a scene from
//                                    before; real clicks on a bank and beside it (a house, a pine, ice); the way round a bank
//   node tools/land.mjs ground       the bare ground of six worlds, whole, with every plot bought so that nothing hides it
//                                    (land-<world>.png), and the first of them close to at each time of day
//   node tools/land.mjs ground 31 77 those worlds only
//   node tools/land.mjs village      a village with a street on a world with land: from above, by day and at dusk
//   node tools/land.mjs walk         the same village walked into in 3D, from six places (on a build of its own; slow)
import { open } from './drive.mjs';
import { demoSave, doingsSave } from './scene.mjs';

const args = process.argv.slice(2), parts = args.filter(a => !(+a > 0)), nums = args.map(Number).filter(n => n > 0);
const want = p => !parts.length || parts.includes(p);
const worlds = nums.length ? nums : [11, 204, 3777, 52001, 618033, 999331];
const out = n => new URL('./out/land-' + n, import.meta.url).pathname;
const all = [];
for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) all.push([c, r]);
const TV = { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false }, MAP = { width: 5600, height: 3800, deviceScaleFactor: 0.2, mobile: false };
const bare = n => ({ ...demoSave({ items: [], plots: all }), world: n, land: 1 });
// a village with a street (doingsSave), on a world with land and with every plot bought
const village = n => { const s = doingsSave(); s.world = n; s.land = 1; s.claimed = s.claimed.map(() => 1); return s; };

let failed = 0;
const check = (ok, what, more = '') => { console.log((ok ? '  ok    ' : '  FAIL  ') + what + (more ? '  ' + more : '')); if (!ok) failed++; };

if (want('checks') || want('ground') || want('village')) {
  const g = await open({ width: TV.width, height: TV.height, scale: 1 });
  const d = s => g.ev('window.diorama.' + s);
  try {
    if (want('checks')) {
      console.log('a new world');
      await g.start();
      const l = await d('land()');
      check(l.kind === 1 && l.lo < -5 && l.hi > 15, 'an empty field has land with a shape', JSON.stringify(l));
      check(await g.ev('(() => { let s = 0; for (let y = 242; y < 400; y += 4) for (let x = 450; x < 672; x += 4) s = Math.max(s, window.diorama.land(x, y).slope, Math.abs(window.diorama.land(x, y).h)); return s; })()') === 0, 'the four plots it starts with are level');
      await g.tool('pine'); await g.click(560, 320); await g.wait(2600);
      const sv = await g.savedGame();
      check(sv && sv.land === 1 && sv.world === l.world, 'the world is saved with its number and its land', sv ? 'land ' + sv.land + ', world ' + sv.world : 'no save');
      const pts = '[[100, 100], [300, 500], [900, 200], [1000, 560], [620, 90]].map(p => window.diorama.land(p[0], p[1]).h).join(" ")';
      const was = await g.ev(pts);
      await g.send('Page.reload'); await g.wait(1500);
      check(await g.ev(pts) === was, 'and is the same land when it is opened again', was);

      console.log('by its number');
      await g.start(bare(11));
      const a = await g.ev(pts);
      await g.start(bare(11));
      check(await g.ev(pts) === a, 'world 11 has the same land at every load', a);
      await g.start(bare(12));
      check(await g.ev(pts) !== a, 'and world 12 another');

      console.log('a scene from before');
      await g.start(demoSave());
      const o = await d('land()');
      check(o.kind === 0 && o.lo === 0 && o.hi === 0 && await g.ev(pts) === '0 0 0 0 0', 'a save with no land in it is flat', JSON.stringify(o));
      await g.tool('pine'); await g.click(590, 310); await g.wait(2600);
      check((await g.savedGame()).land === undefined, 'and stays so when it is saved again');

      console.log('on a bank, with real clicks');
      await g.start(bare(11), '#day');
      const [bx, by] = await g.ev('(() => { for (let y = 120; y < 520; y += 4) for (let x = 120; x < 1000; x += 4) if (window.diorama.land(x, y).slope > 0.7) return [x, y]; })()');
      await g.lookAt(bx, by);
      await g.tool('cabin'); await g.click(bx, by + 6);
      check((await g.info()).items.length === 0 && /level ground/.test(await g.status()), 'a house will not go on a bank', '"' + await g.status() + '"');
      await g.hover(bx - 30, by + 8); await g.wait(300);
      await g.shot(out('bank.png'), null, false);
      await g.tool('pine'); await g.click(bx, by);
      check((await g.info()).items.join() === 'pine:sapling', 'a pine will');
      await g.tool('pond'); await g.click(bx + 40, by + 1); await g.wait(200);
      const ice = await d(`iceAt(${bx}, ${by})`), near = await d('ice()');
      check(near.cells > 20 && !ice.ice, 'ice takes on the level ground beside it and not on the bank', near.cells + ' cells');
      await g.lookAt(560, 320);
      await g.tool('cabin'); await g.click(560, 300);
      check((await g.info()).items.includes('cabin:new'), 'a house goes on level ground');

      console.log('the way round');
      // pairs of spots a bank lies between: the way people take is longer than the straight line, and nowhere near as steep
      const ways = await g.ev(`(() => { const D = window.diorama, out = []; for (let y = 60; y < 600 && out.length < 12; y += 36) for (let x = 60; x < 1000 && out.length < 12; x += 36) {
        const worst = (x0, y0, x1, y1) => { let s = 0; const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2)); for (let k = 0; k <= n; k++) s = Math.max(s, D.land(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n).slope); return s; };
        if (worst(x, y, x + 120, y) < 0.8 || D.land(x, y).slope > 0.2 || D.land(x + 120, y).slope > 0.2) continue;
        const r = D.route(x, y, x + 120, y); let s = 0, len = 0;
        for (let k = 1; k < r.length; k++) { s = Math.max(s, worst(r[k - 1][0], r[k - 1][1], r[k][0], r[k][1])); len += Math.hypot(r[k][0] - r[k - 1][0], r[k][1] - r[k - 1][1]); }
        out.push([x, y, +worst(x, y, x + 120, y).toFixed(2), +s.toFixed(2), Math.round(len)]); } return out; })()`);
      const eased = ways.filter(w => w[3] < w[2] - 0.2).length;
      check(ways.length >= 4 && eased >= ways.length * 0.6, 'across a bank, people take an easier way than straight over it', eased + ' of ' + ways.length + ' (straight, taken, length): ' + ways.slice(0, 6).map(w => w.slice(2).join('/')).join(' '));
    }

    if (want('ground')) {
      console.log('the ground of ' + worlds.length + ' worlds');
      for (const [k, n] of worlds.entries()) {
        await g.start(bare(n), '#day');
        await d(`weather('clear')`); await d('step(8)');
        const l = await d('land()');
        // how much of the map is how steep: level enough for a house, a slope, a bank
        const steep = await g.ev(`(() => { let a = 0, b = 0, c = 0; for (let y = 2; y < 640; y += 4) for (let x = 2; x < 1120; x += 4) { const s = window.diorama.land(x, y).slope; if (s < 0.12) a++; else if (s < 0.35) b++; else c++; } const n = a + b + c; return [a, b, c].map(v => Math.round(v / n * 100) + '%').join(' '); })()`);
        console.log('  world', n, '| from', l.lo, 'to', l.hi, '| level, sloping, bank:', steep);
        await g.send('Emulation.setDeviceMetricsOverride', MAP);
        await g.wait(900);
        await g.shot(out(n + '.png'), null, false);
        await g.send('Emulation.setDeviceMetricsOverride', TV);
        await g.wait(300);
        if (k === 0) for (const light of ['dawn', 'day', 'dusk', 'night']) {
          await g.setTime({ dawn: 7.4, day: 12.5, dusk: 16.9, night: 22 }[light]);
          await g.lookAt(300, 200);
          await g.wait(500);
          await g.shot(out(n + '-' + light + '.png'));
        }
      }
    }

    if (want('village')) {
      console.log('a village on it');
      await g.start(village(worlds[0]), '#day');
      await d(`weather('clear')`); await d('step(240)');      // long enough for trails to wear in
      for (const [name, x, y] of [['village', 560, 330], ['village-west', 330, 380]]) { await g.lookAt(x, y); await g.wait(300); await g.shot(out(name + '.png')); }
      await g.send('Emulation.setDeviceMetricsOverride', MAP); await g.wait(900);
      await g.shot(out('village-map.png'), null, false);
      await g.send('Emulation.setDeviceMetricsOverride', TV); await g.wait(300);
      await g.setTime(16.9); await g.lookAt(560, 330); await g.wait(500);
      await g.shot(out('village-dusk.png'));
      const i = await g.info();
      console.log('  people', i.villagers, '| worn cells', i.worn);
    }
    if (g.errors.length) { console.error('page errors:', g.errors); failed++; }
  } finally { await g.close(); }
}

if (parts.includes('walk')) {
  const { privateBuild, SOFT_GL } = await import('./private.mjs');
  const own = process.env.LIVE ? null : await privateBuild();
  const g = await open({ base: own ? own.base : undefined, width: 1200, height: 760, scale: 1, args: SOFT_GL });
  try {
    console.log('walking on it');
    await g.start(village(worlds[0]), '#day');
    await g.ev('window.diorama.step(40)');
    await g.ev('window.diorama.walk(true)');
    await g.wait(2600);
    const views = [
      { n: '1-street', x: 560, y: 330, yaw: 0, pitch: 0.42, dist: 150 },
      { n: '2-house', x: 300, y: 200, yaw: 1.2, pitch: 0.2, dist: 110 },
      { n: '3-rise', x: 250, y: 480, yaw: -1.2, pitch: 0.25, dist: 130 },
      { n: '4-east', x: 820, y: 420, yaw: -0.6, pitch: 0.3, dist: 160 },
      { n: '5-edge', x: 60, y: 300, yaw: 1.57, pitch: 0.25, dist: 130 },
      { n: '6-high', x: 560, y: 330, yaw: 0, pitch: 0.9, dist: 420 }
    ];
    for (const v of views) {
      await g.ev(`window.diorama.walk3d.pose(${JSON.stringify(v)})`);
      await g.ev('window.diorama.walk3d.buildAll()');
      await g.wait(900);
      await g.shot(out('walk-' + v.n + '.png'));
      const h = await g.ev(`window.diorama.land(${v.x}, ${v.y}).h`), w = await g.ev('window.diorama.walk()');
      check(w.up !== null && Math.abs(w.up - h) < 0.6, 'at ' + v.x + ', ' + v.y + ' the walker stands on the land', 'ground ' + h + ', walker ' + w.up);
    }
    // somewhere the ground rises behind the walker: the camera, set low, has to look down more steeply to see them
    const [ux, uy, rise] = await g.ev(`(() => { const D = window.diorama; let best = null; for (let y = 60; y < 520; y += 8) for (let x = 80; x < 1040; x += 8) { const d = D.land(x, y + 56).h - D.land(x, y).h; if (!best || d > best[2]) best = [x, y, d]; } return best; })()`);
    await g.ev(`window.diorama.walk3d.pose(${JSON.stringify({ x: ux, y: uy, yaw: 0, pitch: 0.1, dist: 130 })})`);
    await g.ev('window.diorama.walk3d.buildAll()');
    await g.wait(2500);
    await g.shot(out('walk-7-under.png'));
    const w = await g.ev('window.diorama.walk()');
    check(w.over > 0.05, 'under a rise of ' + Math.round(rise) + ' at ' + ux + ', ' + uy + ' the camera lifts to see over it', 'by ' + w.over);
    if (g.errors.length) { console.error('page errors:', g.errors); failed++; }
  } finally { await g.close(); if (own) own.close(); }
}
if (failed) { console.error(failed + ' failed'); process.exitCode = 1; }
