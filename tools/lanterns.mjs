// Test with a private development build, a disposable profile and a fixed draw.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';
import { demoSave } from './scene.mjs';
import { wildlife } from '../src/wildlife.js';
import { friendTune } from '../src/waltz.js';

let day = 1;
const wild = wildlife(()=>day,()=>{});
wild.remember('deer',0,4);
wild.remember('deer',0,4);
assert.equal(wild.favourite('deer',0),undefined);
day++;
wild.remember('deer',0,4);
assert.equal(wild.favourite('deer',0).who,4);
assert.equal(wild.favourite('deer',1),undefined);
wild.remember('deer',0,4,false);
assert.equal(wild.favourite('deer',0),undefined);
wild.restore([null,{},...wild.keep(),...wild.keep()],new Set([4]),[]);
assert.equal(wild.keep().length,1);
wild.forget(4);
assert.equal(wild.keep().length,0);
assert.deepEqual(friendTune(27,1,4),friendTune(27,4,1));

const pines = [[455,305],[473,317],[658,331],[648,306],[539,267],[579,265],[557,288],[661,361]]
  .map(([x,y],i)=>['pine',x,y,20+i,'grown',0,0]);
const home = (x,n) => ['cabin',x,283,3+n,'homestead',0,0,{style:n,folk:[[n,0],[n+1,0],[n+2,1],[n+3,1]]}];
const village = { ...demoSave({items:[home(500,0),home(621,4),['pond',560,344,5,'rink',0,12],...pines]}),
  memory:{pines:[76,74,69,74,78]},world:27 };
const own = await privateBuild();
let g;
const ev = code => g.ev(code);
const out = name => new URL('./out/'+name+'.png',import.meta.url).pathname;
async function picture(name) {
  await ev('diorama.hold(false); new Promise(resolve => requestAnimationFrame(() => { diorama.hold(true); resolve(true); }))');
  await g.shot(out(name),null,false);
}
async function zoom(x,y) {
  for (let k=0;k<4;k++) for (const type of ['keyDown','keyUp']) await g.send('Input.dispatchKeyEvent',{type,key:'+',text:'+'});
  await g.lookAt(x,y);
}
async function start(save,hour,day) {
  await g.start(save,'#dusk');
  await ev('window.d=diorama;d.hold(true);d.weather("clear");d.setDay('+day+')');
  await g.setTime(hour);
}
async function reload() {
  await g.send('Page.reload');
  for (let i=0;i<100;i++) {
    await g.wait(90);
    if (await ev('!window.d && !!window.diorama')) {
      await ev('window.d=diorama;d.hold(true);d.weather("clear")');
      return;
    }
  }
  throw new Error(JSON.stringify(g.errors));
}
async function skate() {
  await start(village,15,3);
  const who = await ev('d.send("candle")');
  console.log('Child',who,await ev('[d.item(2).uses,d.item(2).ice.n]'));
  assert.ok(who);
  await ev('d.step(22)');
  console.log('Before dusk',await ev('d.candles()'));
  assert.equal(await ev('d.candles()[0]?.stage'),'pail');
  await g.setTime(18);
  assert.equal(await ev('d.send("candle")'),null);
  await reload();
  await g.setTime(15);
  assert.equal(await ev('d.setDay(4);d.step(.2);d.candles()[0]?.stage'),'ice');
  await g.setTime(18);
  await zoom(560,339);
  assert.ok(await ev('d.send("candle")'));
  await ev('for(let i=0;i<100 && !d.music().skate;i++) d.step(.4)');
  console.log('First light',await ev('[d.candles(),d.skaters(),d.music()]'));
  assert.equal(await ev('d.candles()[0]?.stage'),'lit');
  assert.ok(await ev('d.music().skate'));
  await ev('d.step(1)');
  await g.wait(2600);
  assert.equal(await ev('d.music().bpm'),70);
  await picture('ice-first');
  await ev('d.walk(true)');
  assert.equal(await ev('d.walk3d.pose({x:560,y:311});d.walkStep(.3);d.walk3d.me.held'),'lantern');
  const offer = await ev(`(() => {
    const w = d.walk3d;
    for (let a=0;a<6.3;a+=.18) {
      w.pose({x:560+43*Math.cos(a),y:344+22*Math.sin(a)});
      d.walkStep(.12);
      if (w.offer()?.label==='Leave an ice lantern') { w.act(); d.walkStep(.1); return true; }
    }
    return false;
  })()`);
  assert.ok(offer);
  assert.equal(await ev('d.candles().filter(l=>l.who===-1).length'),1);
  await ev('d.walk(false);for(let i=0;i<260 && (d.candles().length<4 || d.skaters().length<2);i++) d.step(.5)');
  console.log('After friends arrived',await ev('[d.candles(),d.skaters().length]'));
  assert.ok(await ev('d.candles().length>=3'));
  await picture('ice-skate');
  await ev('d.walk(true)');
  await ev('d.walk3d.pose({x:560,y:364,yaw:0,pitch:.18,dist:78});d.walk3d.buildAll();d.walkStep(.3)');
  await g.wait(850);
  await g.shot(out('ice-walk'));
  await ev('d.walk(false)');
  const list = await ev('d.candles()');
  await reload();
  await g.setTime(18);
  assert.deepEqual(await ev('d.step(.2);d.candles()'),list);
  await g.setTime(12);
  assert.ok(await ev('d.step(.3);d.candles().every(l=>l.stage==="ice") && !d.music().skate'));
  await g.tool('shovel');
  await g.lookAt(560,344);
  const strokes = [[560,344],[520,344]];
  for (let y=324;y<=364;y+=6) strokes.push([520,y],[600,y],[520,y]);
  await g.drag(strokes,5);
  assert.equal(await ev('d.ice().cells'),0);
  assert.deepEqual(await ev('d.step(.3);d.candles()'),[]);
}
async function unprompted() {
  await start(village,15,7);
  await ev('d.step(105)');
  assert.ok(await ev('d.candles()[0]?.stage==="pail"'));
  await g.setTime(17.5);
  await ev('d.setDay(8);d.step(110)');
  const set = await ev('d.candles()');
  console.log('Unprompted lights',set.map(l=>l.who));
  assert.ok(set.length>=2 && set.every(l=>l.stage==='lit'));
}
async function visitors() {
  const cabin = home(500,0);
  cabin[4]='new'; cabin[7].folk=[[0,0]];
  const save = {...demoSave({items:[cabin,['feeder',567,325,47,'stocked',0,4],['bakery',620,275,55,'built',0,0],...pines]}),world:27};
  save.wildlife = [{kind:'deer',id:1,who:0,score:75,last:2},{kind:'feeder',id:47,who:0,score:45,last:2}];
  await start(save,5.5,3);
  await ev('d.step(27)');
  console.log('Waiting at dawn',await ev('d.wildlife()'));
  assert.ok(await ev('d.wildlife().deer.some(v=>v.door===0 && v.wait>0)'));
  await zoom(500,289);
  await picture('ice-dawn');
  await g.setTime(9);
  await ev('d.send("table")');
  const seen = await ev(`(() => {
    let followed=false, greeting=false;
    for(let i=0;i<160;i++) {
      d.step(.25);
      const s=d.wildlife();
      if (s.following.includes(0)) followed=true;
      if (s.deer.some(v=>v.welcome)) greeting=true;
    }
    return {followed,greeting,ties:d.wildlife().ties};
  })()`);
  console.log('Table',seen);
  assert.ok(seen.greeting && seen.followed);
  assert.ok(seen.ties.some(t=>t.kind==='deer' && t.score>=60));
  await reload();
  await g.setTime(9);
  assert.deepEqual(await ev('d.wildlife().ties'),seen.ties);
  assert.ok(await ev('d.send("open")'));
  const visit = await ev(`(() => {
    let crumbs=false;
    for(let i=0;i<420;i++){
      d.step(1);
      const s=d.wildlife();
      if (s.crumbs.length) crumbs=true;
      if (s.ties.some(t=>t.kind==='bakery')) return {crumbs,ties:s.ties};
    }
    return d.wildlife();
  })()`);
  console.log('At the bakery',visit);
  assert.ok(visit.crumbs && visit.ties.some(t=>t.kind==='bakery' && t.who===0));
  // A second successful visit is enough to anticipate this baker on the third morning.
  for (const day of [4,5]) {
    await reload();
    await g.setTime(9);
    assert.ok(await ev('d.setDay('+day+');d.send("open")'));
    const learnt = await ev(`(() => {
      for(let i=0;i<210;i++) {
        d.step(1);
        const s=d.wildlife();
        if (${day}===4 && s.ties.some(t=>t.kind==='bakery' && t.who===0 && t.score>=60)) return true;
        if (${day}===5 && s.fox?.bakery===55 && !s.crumbs.length) return true;
      }
      return d.wildlife();
    })()`);
    assert.equal(learnt,true);
  }
}
try {
  g = await open({base:own.base,width:1180,height:760,scale:1,args:SOFT_GL});
  await g.send('Page.addScriptToEvaluateOnNewDocument',{source:`let seed=45;Math.random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296`});
  if (process.argv[2]!=='animals') { await skate(); await unprompted(); }
  if (process.argv[2]!=='ice') await visitors();
  assert.deepEqual(g.errors,[]);
} finally {
  if (g?.errors.length) console.log(g.errors.slice(0,3));
  if (g) await g.close();
  own.close();
}
