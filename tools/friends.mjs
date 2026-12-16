// npm run friends checks one street. npm run stars follows a gift between two.
// npm run lab -- 4 8 [lanes] compares four unprompted villages in a private browser.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';
import { friendTune } from '../src/waltz.js';
import { demoSave } from './scene.mjs';
import { friendships, decoration, readPattern, readRibbon, noticeBow, starGift } from '../src/neighbours.js';

const ties = friendships();
ties.meet(1,0,1,.6);
ties.meet(0,1,1,.6);
assert.equal(ties.keep()[0].days, 1);
assert.equal(ties.closest(0,1), undefined);
ties.meet(1,0,2,1);
assert.equal(ties.closest(0,2), ties.closest(1,2));
const memory = structuredClone(ties.keep());
for (let i=2;i<30;i++) ties.meet(0,i,3,.6);
assert.equal(ties.keep().length,4);
assert.equal(ties.closest(0,3).b,1);
ties.restore([null, {}, ...memory, ...memory], new Set([0,1]));
assert.deepEqual(ties.keep(),memory);
const firstPair = ties.closest(0,3);
firstPair.set = 4;
assert.equal(ties.project({a:2,b:3}, {vils:[{who:1},{who:2}]}, {vils:[{who:0},{who:3}]}), firstPair);
ties.forget(1);
assert.equal(ties.keep().length,0);
const bare = [{x:0,y:0,lights:1},{x:72,y:0,lights:2}];
const scene = {day:()=>2, world:()=>1, lightsOpen:()=>true, cabins:()=>bare, trees:()=>[], lanterns:()=>[],
  strings:()=>[], hook:i=>i, blocked:()=>false, onIce:()=>false, onPath:()=>false, unstrung:()=>false, wearAt:()=>0};
assert.equal(decoration(scene,{},...bare),undefined);
scene.wearAt = () => 1;
assert.equal(decoration(scene,{},...bare).kind,'ribbon');
assert.equal(decoration(scene,{lit:2},...bare),undefined);
assert.equal(decoration({...scene,lightsOpen:()=>false},{},...bare),undefined);
scene.unstrung = () => true;
assert.equal(decoration(scene,{},...bare),undefined);
const oak = { type:'oak', form:'swing', x:42, y:10 };
scene.trees = () => [oak];
scene.canLight = () => true;
assert.equal(decoration(scene,{},...bare).kind,'tree');
oak.form = 'nest';
assert.equal(decoration(scene,{},...bare),undefined);
const first = { a:{seed:1}, b:{seed:2}, mx:120, my:300, set:1, ribbon:true };
const second = { a:{seed:3}, b:{seed:4}, mx:240, my:300, set:2, ribbon:true };
readRibbon(first,[1,2],{by:5,from:6,to:1,set:3,song:[6,9]});
readRibbon(second,[3,4],{by:-1,set:5});
const kid = { who:0, kid:true, me:[0,1], c:{x:60,y:300} };
assert.equal(noticeBow(kid,first,3).from,5);
assert.equal(kid.me[9].set,3);
assert.deepEqual(kid.me[9].song,[6,9]);
assert.equal(noticeBow(kid,second,3),undefined);
const pal = { who:3, c:{x:210,y:300} };
const world = { ...scene, day:()=>3, storm:()=>0, people:()=>[pal,kid], strings:()=>[first,second], friends:ties };
assert.equal(starGift(world,kid),undefined);
ties.meet(0,3,2,.75);
ties.meet(0,3,3,1);
assert.equal(starGift(world,kid),undefined);
world.day = () => 4;
assert.equal(starGift(world,kid).s,second);
second.by = true;
assert.equal(starGift(world,kid),undefined);
kid.me[9].set = 15;
readPattern(kid.me);
assert.equal(kid.me[9],null);
console.log('Daily contact, bounded friendships, paths and passing on colours passed.');
if (process.argv[2] === 'model') process.exit(0);

function street(seed) {
  const save = demoSave({items:[
    ['cabin',492,310,2,'new',0,0,{style:1,folk:[[0,0]]}],
    ['cabin',628,310,7,'new',0,0,{style:4,folk:[[1,0]]}],
    ['oak',560,295,12,'grown',0,0,{style:0}],
    ['lantern',531,319,15,'post',0,0], ['lantern',589,319,21,'post',0,0],
    ['pine',454,291,23,'young',0,0], ['pine',662,292,28,'young',0,0],
    ['pine',470,266,31,'young',0,0], ['pine',649,261,39,'young',0,0]
  ]});
  save.world = seed;
  for (let x=246; x<=314; x++) for (const y of [161,162]) save.paths2.push(y*560+x);
  return save;
}
function lanes(seed) {
  const save = demoSave({items:[
    ...[432,560,688].map((x,i) => ['cabin',x,310,2+i*5,'new',0,0,{style:[1,4,0][i],folk:[[i,0]]}]),
    ...[467,525,595,653].map((x,i) => ['lantern',x,319,14+i,'post',0,0]),
    ...[406,465,586,658,714].map((x,i) => ['pine',x,276,30+i,'young',0,0])
  ], plots:[3,4,5,6].flatMap(x => [[x,3],[x,4]])});
  save.world = seed;
  for (let x=216; x<=344; x++) for (const y of [161,162]) save.paths2.push(y*560+x);
  return save;
}
const lab = process.argv[2] === 'lab';
const own = await privateBuild();
let g;
const ev = code => g.ev(code);
const out = name => new URL('./out/friends-'+name+'.png',import.meta.url).pathname;
async function picture(name) {
  await ev('diorama.hold(false); new Promise(resolve => requestAnimationFrame(() => { diorama.hold(true); resolve(true); }))');
  await g.shot(out(name),null,false);
}
async function reload() {
  await ev('window.leavingStreet = true');
  await g.send('Page.reload');
  for (let i=0;i<100;i++) {
    await g.wait(100);
    if (await ev('!window.leavingStreet && !!window.diorama')) {
      await ev('diorama.hold(true); diorama.weather("clear")');
      return;
    }
  }
  throw new Error('Village did not reload. '+JSON.stringify(g.errors));
}
async function frameStreet(x=560, zoom=3) {
  for (let k=0;k<zoom;k++) for (const type of ['keyDown','keyUp']) await g.send('Input.dispatchKeyEvent',{type,key:'+',text:'+'});
  await g.lookAt(x,300);
}
async function runLab() {
  const runs = Number(process.argv[3] || 3), length = Number(process.argv[4] || 6);
  const wide = process.argv[5] === 'lanes';
  assert.ok([runs,length].every(n => Number.isSafeInteger(n) && n > 0));
  const rows = [];
  for (let i=0; i<runs; i++) {
    const seed = 101+i;
    // Drive the actual simulation clock at 30 Hz, without real-time frames mixed in.
    const id = await g.send('Page.addScriptToEvaluateOnNewDocument',{source:`(() => {
      let seed = ${seed};
      Math.random = () => (seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296;
      window.requestAnimationFrame = () => 0;
    })()`});
    // Alternate a tree on the verge with one close enough for a swing.
    const save = wide ? lanes(seed) : street(seed);
    if (!wide && i % 2) save.items[2][1] = 545;
    await g.start(save);
    await g.send('Page.removeScriptToEvaluateOnNewDocument',id);
    const result = await ev(`(() => {
      const d = diorama, first = {};
      for (let i=0; i<${length}*100 && d.info().day<${length}; i++) {
        d.step(15);
        const day = d.info().day+1, pairs = d.friends();
        if (pairs.some(p=>p.days>=2)) first.friend ??= day;
        if (pairs.some(p=>p.set)) first.lights ??= day;
        if (pairs.some(p=>p.ribbon)) first.bow ??= day;
        if (d.ribbons().patterns.length) first.seen ??= day;
        if (d.ribbons().bows.some(b=>b.paper)) first.gift ??= day;
      }
      return {day:d.info().day,pairs:d.friends().filter(p=>p.days>=2),lights:d.lights(),first,oak:d.item(2).form,
        ribbons:d.ribbons(),stars:d.memory().past.stars};
    })()`);
    assert.ok(result.day >= length);
    assert.deepEqual(g.errors,[]);
    const {pairs,lights,first} = result;
    rows.push({seed,days:length,...(wide ? {seen:first.seen, gift:first.gift} : {oak:result.oak}),friendships:pairs.length,firstFriend:first.friend,firstLights:first.lights,
      firstBow:first.bow,trees:lights.lit.filter(s=>s.startsWith('oak:')||s.startsWith('pine:')).length,
      homes:lights.lit.filter(s=>s.startsWith('cabin:')).length,garlands:lights.strings.length});
    console.log(seed, wide ? result.stars : pairs.map(p=>p.names.join(' & ')), first);
    if (wide) {
      const {patterns,bows} = result.ribbons;
      console.log(JSON.stringify(result.ribbons));
      for (const s of bows.filter(b => b.paper)) {
        const p = patterns.find(p => p.who === s.paper.by);
        assert.ok(p && p.to != null && (p.x !== s.x || p.y !== s.y));
        assert.deepEqual(s.paper,{by:p.who,from:p.from,to:p.to,set:p.set,song:p.song});
      }
    }
    // The reload saves the actual street and restores real-time rendering.
    // Photograph each finished village in the same evening light.
    await reload();
    assert.deepEqual(await ev('diorama.lights()'),lights);
    assert.deepEqual(await ev('diorama.ribbons().patterns'),result.ribbons.patterns);
    if (wide) {
      const gifts = result.ribbons.bows.map(b => b.paper ?? null);
      assert.deepEqual(await ev('diorama.ribbons().bows.map(b => b.paper ?? null)'),gifts);
    }
    await g.setTime(wide ? 18.15 : 17.2);
    await frameStreet(560,wide ? 1 : 3);
    await picture((wide ? 'lanes-' : 'lab-')+seed);
    assert.deepEqual(g.errors,[]);
  }
  console.table(rows);
}
async function wakeMusic() {
  // An actual click wakes Web Audio in a fresh profile. Mute only the effects.
  await g.clickPage(...await ev("(() => {const r=document.getElementById('btn-sfx').getBoundingClientRect();return [r.x+5,r.y+5]})()"));
  await g.wait(300);
}
async function checkStars() {
  const save = lanes(101);
  save.items[0][4] = 'settled';
  save.items[0][7].folk.push([3,0],[4,1]);
  save.items.push(['oak',540,336,47,'swing',0,0]);
  save.strings = [[3,4,3,null,1,[0,1]], [5,6,4,null,1,[1,2]]];
  save.friends = [{a:2,b:4,last:3,days:3,score:84}];
  await g.start(save,'#dusk');
  const seen = await ev(`(() => {
    const d = diorama;
    d.hold(true); d.weather('clear'); d.setDay(3);
    const who = d.send('swing');
    for (let i=0; i<75 && !d.ribbons().patterns.length; i++) d.step(.2);
    return {who,pattern:d.ribbons().patterns[0],news:d.news(),jobs:d.info().folk};
  })()`);
  console.log('Walk to the swing', seen);
  assert.ok(seen.news.gazing.includes(seen.who));
  assert.equal(seen.pattern.from,0);
  assert.equal(seen.pattern.set,3);
  await frameStreet(496);
  await picture('noticed');
  await reload();
  const learnt = await g.savedGame();
  assert.deepEqual(await ev('diorama.ribbons().patterns[0]'),seen.pattern);
  assert.equal(await ev('diorama.send("stars")'),null);
  await wakeMusic();
  const given = await ev(`(() => {
    const d = diorama;
    d.setDay(4);
    const who = d.send('stars');
    let framed = false;
    for (let i=0; i<160; i++) {
      d.step(.2);
      const m = d.memory();
      if (m.outings.some(o => o.kind === 'stars' && o.left < 10) && !d.watch().on) d.watch(true);
      if (m.shot?.kind === 'stars' && m.shot.inFrame) framed = true;
      if (m.past.stars) break;
    }
    d.watch(false);
    return {who,framed,ribbons:d.ribbons(),memory:d.memory().past.stars,diary:d.diary().lines.at(-1)};
  })()`);
  console.log('Gift',JSON.stringify(given));
  assert.equal(given.who,seen.who);
  assert.ok(given.framed);
  const stars = {by:4,from:0,to:2,set:3,song:[0,1]};
  assert.deepEqual(given.ribbons.bows[1].paper,stars);
  assert.equal(given.ribbons.bows[1].set,4);
  assert.equal(given.ribbons.patterns[0].to,2);
  assert.deepEqual(given.memory.pattern,[3,0,2]);
  for (let k=0;k<40 && !await ev('diorama.music().lastPhrase?.child');k++) await g.wait(100);
  console.log('Gift music',await ev('diorama.music()'));
  const phrase = await ev('diorama.music().lastPhrase');
  assert.ok(phrase?.child);
  assert.deepEqual(phrase.notes,friendTune(101,0,1));
  await reload();
  assert.deepEqual(await ev('diorama.memory().past.stars'),given.memory);
  const line = await ev(`(() => {
    const d=diorama, kinds=Object.keys(d.memory().past);
    for (let day=5; day<=5+kinds.length; day++) {
      d.setDay(day);
      if (day % kinds.length === kinds.indexOf('stars')) return d.memory().line;
    }
  })()`);
  assert.match(line,/day 4, Wren stopped under Maren.*day 5, Wren hung stars.*Tove/);
  assert.deepEqual(await ev('diorama.ribbons().bows[1].paper'),stars);
  assert.equal(await ev('diorama.send("stars")'),null);
  await g.setTime(18.5);
  await frameStreet(624);
  const y = await ev('diorama.item(5).y-diorama.item(5).ay+7');
  await g.hover(624,y);
  await picture('bow');
  assert.match(await g.status(),/Ilo and Tove tied this bow/);
  await g.hover(610,y+3);
  await picture('stars');
  assert.match(await g.status(),/Wren folded these stars for Tove in Maren/);
  await g.click(610,y+3);
  await g.move(2,2);
  assert.match(await g.status(),/Wren folded these stars for Tove in Maren/);
  await ev('diorama.walk(true)');
  await ev('diorama.walk3d.pose({x:624,y:331,yaw:.12,pitch:.08,dist:63});diorama.walk3d.buildAll();diorama.walkStep(.3)');
  await g.wait(750);
  await g.shot(out('stars-walk'));
  await ev('diorama.walk(false)');
  // Follow the actual recipient, then return once at lighting-up time.
  await g.start(learnt,'#dusk');
  await ev("diorama.hold(true);diorama.weather('clear');diorama.setDay(4);diorama.send('stars')");
  const stages = await ev(`(() => {
    const d=diorama, phases=new Set();
    for (let i=0;i<520;i++) {
      d.step(.2);
      if (!d.watch().on && d.memory().outings.some(a=>a.kind==='stars' && a.left<13)) d.watch(true);
      const s=d.memory().shot;
      if (s?.kind==='stars' && s.inFrame) phases.add(s.phase);
      if (phases.has('discovery')) break;
    }
    return [...phases];
  })()`);
  console.log('Watch',stages);
  assert.deepEqual(stages,['approach','recipient','discovery']);
  await g.setTime(19.5);
  assert.ok(await ev(`(() => {
    const d=diorama;
    if (!d.watch().on) d.watch(true);
    for (let i=0;i<400;i++) {
      d.step(.2);
      const s=d.memory().shot;
      if (s?.phase==='night' && s.inFrame) return true;
    }
    return false;
  })()`));
  await ev('diorama.watch(false)');
  // Interrupt the trip with a change of colour. The player gets the final say.
  await g.start(learnt,'#dusk');
  assert.equal(await ev('diorama.hold(true);diorama.weather("clear");diorama.setDay(4);diorama.send("stars")'),seen.who);
  assert.equal(await ev('diorama.step(3);diorama.ribbons().bows[1].busy'),4);
  await ev('diorama.hang(5,6,2);diorama.step(5)');
  assert.ok(await ev('!diorama.memory().past.stars && !diorama.memory().outings.some(o=>o.kind==="stars")'));
  await reload();
  assert.ok(await ev('!diorama.ribbons().bows[1].makers && !diorama.ribbons().bows[1].paper && diorama.ribbons().bows[1].set === 2'));
  assert.deepEqual(g.errors,[]);
  console.log('Paper stars, Watch, reload and cancellation passed.');
}
async function checkStreet() {
  const save = street(31);
  await g.start(save,'#day');
  assert.deepEqual(await ev('diorama.friends()'),[]);
  assert.equal(await ev("diorama.send('decorate')"),null);
  save.friends = memory;
  await g.start(save,'#dusk');
  await ev('diorama.hold(true)');
  await wakeMusic();
  const days = [];
  for (const day of [3,4,5,6]) {
    const result = await ev(`(() => {
      const d = diorama;
      d.hold(true); d.weather('clear'); d.setDay(${day});
      const who = d.send('decorate');
      for (let i=0; i<100; i++) {
        d.step(.4);
        if (d.friends()[0].lit === ${day}) break;
      }
      return {who,pair:d.friends()[0],lights:d.lights(), jobs:d.info().folk, diary:d.diary().lines.at(-1)};
    })()`);
    console.log(result.diary,result.lights);
    assert.equal(result.who,'Maren');
    assert.equal(result.pair.lit,day,JSON.stringify(result));
    assert.ok(result.jobs.filter(s=>s.includes('putting up lights')).length===2);
    days.push(result);
    if (day===3) {
      for (let k=0;k<40 && !await ev('diorama.music().lastPhrase');k++) await g.wait(100);
      const phrase = await ev('diorama.music().lastPhrase');
      assert.equal(phrase?.child,false);
      assert.deepEqual(phrase.notes,friendTune(31,0,1));
    }
    if (day === 5) {
      await frameStreet(); await picture('tying');
    }
    await reload();
    assert.deepEqual(await ev('diorama.lights()'),result.lights);
    assert.deepEqual(await ev('diorama.news().fresh'),[]);
    assert.equal(await ev("diorama.send('decorate')"),null);
  }
  const set = days[0].pair.set;
  assert.deepEqual(days.at(-1).lights.strings,[[3,4,set]]);
  assert.deepEqual(days.at(-1).lights.lit,[`cabin:new ${set}`,`cabin:new ${set}`,`oak:grown ${set}`]);
  await g.setTime(18.5);
  await frameStreet();
  await picture('evening');
  await ev('diorama.walk(true)');
  await ev('diorama.walk3d.pose({x:560,y:339,yaw:0,pitch:.14,dist:79});diorama.walk3d.buildAll();diorama.walkStep(.3)');
  await g.shot(out('walk'));
  await ev('diorama.walk3d.pose({x:560,y:319,yaw:.6,pitch:.1,dist:52});diorama.walkStep(.3)');
  await g.shot(out('under'));
  await ev('diorama.walk3d.pose({x:560,y:311,yaw:2.65,pitch:.1,dist:60});diorama.walkStep(.3)');
  await g.shot(out('reverse'));
  await ev('diorama.walk(false);diorama.hold(false)');
  await g.tool('shovel');
  await g.click(560,await ev('diorama.item(3).y-diorama.item(3).ay+7'));
  assert.deepEqual(await ev('diorama.lights().strings'),[]);
  await ev('diorama.hold(true);diorama.light(0,0)');
  await reload();
  assert.deepEqual((await g.savedGame()).bareSpans,[[3,4]]);
  assert.ok(await ev('diorama.item(0).bare && !diorama.item(0).lights'));
  assert.equal(await ev("diorama.setDay(8); diorama.send('decorate')"),null);

  // The player gets the last word, even halfway through the job.
  await g.start(save,'#dusk');
  await ev("diorama.hold(true);diorama.setDay(3);diorama.weather('clear');diorama.send('decorate');diorama.step(3)");
  assert.ok(await ev('!!diorama.item(0).decorating'));
  await ev('diorama.light(0,3);for(let i=0;i<80 && diorama.item(0).decorating;i++) diorama.step(.3)');
  assert.ok(await ev('diorama.item(0).lights===3 && !diorama.friends()[0].set && !diorama.item(0).decorating'));
  // Take one of the homes away with the other person still holding the box.
  await g.start(save,'#dusk');
  await ev("diorama.hold(true);diorama.setDay(3);diorama.weather('clear');diorama.send('decorate');diorama.step(3)");
  assert.ok(await ev('!!diorama.item(1).decorating'));
  await g.tool('shovel');
  await g.click(628,300);
  await ev('diorama.step(2)');
  assert.ok(await ev('!diorama.item(0).by && !diorama.item(0).decorating && !diorama.item(0).lights'));
  assert.deepEqual(await ev('diorama.friends()'),[]);
  assert.deepEqual(g.errors,[]);
  console.log('Shared palette, both ends of the garland, reloads and player choices passed.');
}
try {
  g = await open({base:own.base,width:1180,height:760,scale:1,args:SOFT_GL});
  if (lab) await runLab();
  else if (process.argv[2] === 'stars') {
    await g.send('Page.addScriptToEvaluateOnNewDocument',{source:`let seed=72;Math.random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296`});
    await checkStars();
  } else await checkStreet();
} finally {
  if (g) await g.close();
  own.close();
}
