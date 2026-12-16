// npm run friends checks one street. npm run lab -- 4 8 compares four
// unprompted villages over eight days, using the game in a private browser.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';
import { demoSave } from './scene.mjs';
import { friendships, decoration } from '../src/neighbours.js';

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
console.log('Daily contact, bounded friendships, missing neighbours and worn paths passed.');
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
async function frameStreet() {
  for (let k=0;k<3;k++) for (const type of ['keyDown','keyUp']) await g.send('Input.dispatchKeyEvent',{type,key:'+',text:'+'});
  await g.lookAt(560,300);
}
async function runLab() {
  const runs = Number(process.argv[3] || 3), length = Number(process.argv[4] || 6);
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
    const save = street(seed);
    if (i % 2) save.items[2][1] = 545;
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
      }
      return {day:d.info().day,pairs:d.friends().filter(p=>p.days>=2),lights:d.lights(),first,oak:d.item(2).form};
    })()`);
    assert.ok(result.day >= length);
    assert.deepEqual(g.errors,[]);
    const {pairs,lights,first} = result;
    rows.push({seed,days:length,oak:result.oak,friendships:pairs.length,firstFriend:first.friend,firstLights:first.lights,
      firstBow:first.bow,trees:lights.lit.filter(s=>s.startsWith('oak:')||s.startsWith('pine:')).length,
      homes:lights.lit.filter(s=>s.startsWith('cabin:')).length,garlands:lights.strings.length});
    console.log(seed, pairs.map(p=>p.names.join(' & ')), first);
    // The reload saves the actual street and restores real-time rendering.
    // Photograph each finished village in the same evening light.
    await reload();
    assert.deepEqual(await ev('diorama.lights()'),lights);
    await g.setTime(17.2);
    await frameStreet();
    await picture('lab-'+seed);
    assert.deepEqual(g.errors,[]);
  }
  console.table(rows);
}
async function checkStreet() {
  const save = street(31);
  await g.start(save,'#day');
  assert.deepEqual(await ev('diorama.friends()'),[]);
  assert.equal(await ev("diorama.send('decorate')"),null);
  save.friends = memory;
  await g.start(save,'#dusk');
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
  if (lab) await runLab(); else await checkStreet();
} finally {
  if (g) await g.close();
  own.close();
}
