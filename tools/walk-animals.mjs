// node tools/walk-animals.mjs
// The real team on a visit, then a still sheet of the animals, facing both ways.
// Use a fresh dev server so the sheet can import the game's cached sprites.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { open } from './drive.mjs';
import { SOFT_GL } from './private.mjs';
import { demoSave } from './scene.mjs';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
await server.listen();
let g;
async function view(name,x,y,yaw,pitch,dist) {
  const pose = JSON.stringify({ x,y,yaw,pitch,dist });
  const info = await g.ev(`(() => {
    const w = diorama.walk3d;
    w.pose(${pose}); w.frame(.02,.02,false); w.buildAll(); w.frame(.02,.02);
    return w.info();
  })()`);
  assert.equal(info.queued,0);
  console.log(name,info.models,'models of',info.shown);
  await g.shot(new URL('./out/walk-animals-'+name+'.png',import.meta.url).pathname);
  return info;
}
try {
  g = await open({ base:server.resolvedUrls.local[0], width:1280, height:790, scale:1, args:SOFT_GL });
  const plots = [];
  for (let x=2; x<8; x++) for (let y=2; y<6; y++) plots.push([x,y]);
  const items = [['barn',480,300,903,'built',600,18], ['square',655,360,5,'built',0,12],
    ['board',590,351,7,'pinned',0,3], ['feeder',569,351,9,'busy',0,5],
    ['cabin',410,219,11,'homestead',0,0], ['cabin',532,220,23,'homestead',0,0],
    ['pond',700,268,17,'hockey',0,9], ['pond',590,421,42,'fishing',0,6],
    ['pine',565,320,16,'grown'], ['pine',593,319,29,'grown'], ['pine',609,328,42,'grown']];
  await g.start({ ...demoSave({items,plots}), posted:{wood:'Kaisa',path:'Tove',well:'Maren'} },'#day');
  await g.ev("diorama.hold(true); diorama.weather('clear'); diorama.setDay(2); diorama.step(5); diorama.ride(true); diorama.walk(true)");
  const ride = await g.ev(`(() => {
    for (let i=0; i<140 && diorama.ride()?.phase !== 'wait'; i++) diorama.step(.5);
    return diorama.ride();
  })()`);
  assert.equal(ride?.phase,'wait');
  const [x,y] = ride.sleigh;
  await view('sleigh',x+12,y+10,.26,.22,65);
  await view('market',641,366,-.27,.28,76);
  await view('birds',580,356,.12,.21,57);
  await view('rink',700,282,.26,.34,91);
  await view('fishing',595,429,-.36,.28,64);
  const round = await g.ev(`(() => {
    for (let i=0; i<160 && diorama.ride()?.phase==='wait'; i++) {
      diorama.step(.25);
      diorama.walk3d.frame(.02,.02,false);
    }
    return diorama.ride();
  })()`);
  if (round?.phase === 'round') {
    console.log('passengers',round.riders);
    await view('riders',round.sleigh[0]+9,round.sleigh[1]+11,-.51,.35,74);
  }
  const before = await view('yard',480,332,0,.31,86);
  // Hold the simulation here. Feed the real frame choices through the yard
  // for a close look without waiting for a bear or a herd to arrive.
  const { count, added } = await g.ev(`(async () => {
    const S = await import('/src/sprites.js');
    const { animalGeometry } = await import('/src/walk/models-animals.js');
    let count = 0;
    const check = (make, poses) => {
      for (const pose of poses) {
        const right = animalGeometry(S.animalFrame(make(pose,1)));
        const left = animalGeometry(S.animalFrame(make(pose,-1)));
        right.computeBoundingBox();
        const { min,max } = right.boundingBox;
        if (left !== right || !['x','y','z'].every(k => max[k]-min[k] > 1)) throw Error('bad pose '+pose);
        count++;
      }
    };
    for (const type of ['sheep','cow','donkey','hen','goat'])
      for (let n=0; n<(type==='sheep'||type==='hen' ? 3 : 1); n++)
        check((p,d)=>S.stock(type,n,p,d),['stand','walk0','walk1','eat']);
    for (let n=0; n<4; n++) {
      check((p,d)=>S.dog(n,p,d),['walk0','walk1','sit','nap']);
      check((p,d)=>S.horse(n,p,d),['stand','trot0','trot1']);
    }
    for (let n=0; n<5; n++) check((p,d)=>S.cat(n,p,d),['walk0','walk1','sit','loaf']);
    for (const stag of [true,false]) check((p,d)=>S.deer(stag,p,d),['up','step','graze']);
    check(S.bear,['walk0','walk1','rear','soak']);
    check(S.hare,['sit','run']); check(S.squirrel,[0,1]); check((p,d)=>S.FOXI[d<0?1:0],['fox']);
    for (const birds of [S.BIRD,S.TIT]) check((p,d)=>Array.isArray(birds[p]) ? birds[p][d<0?1:0] : birds[p],Object.keys(birds));
    const barn = diorama.item(diorama.items().findIndex(it=>it.type==='barn'));
    const outside = barn.stock.filter(a=>!a.hide && a.lag<=0).length;
    barn.stock = [];
    const row = (y,pics) => pics.forEach(([x,img]) => barn.stock.push({ x,y,z:0,img,sh:true,lag:0 }));
    row(320,[[454,S.stock('cow',0,'stand',1)],[473,S.stock('goat',0,'stand',1)],
      [490,S.stock('donkey',0,'stand',-1)],[506,S.stock('sheep',0,'stand',-1)]]);
    row(328,[[455,S.stock('sheep',2,'eat',1)],[469,S.stock('hen',0,'stand',1)],
      [476,S.stock('hen',1,'eat',1)],[486,S.stock('hen',2,'walk1',-1)],[500,S.stock('cow',0,'eat',-1)]]);
    row(390,[[451,S.bear('walk0',1)],[471,S.deer(true,'up',1)],[489,S.deer(false,'graze',-1)],[508,S.bear('rear',-1)]]);
    row(400,[[453,S.dog(2,'sit',1)],[464,S.FOXI[0]],[473,S.cat(0,'sit',-1)],
      [487,S.hare('sit',-1)],[496,S.squirrel(1,-1)],[506,S.cat(1,'walk0',-1)]]);
    return { count, added: barn.stock.length - outside };
  })()`);
  console.log(count,'poses in both directions');
  const yard = await view('barn',480,336,.23,.32,65);
  assert.equal(yard.models,before.models + added,'models missing from the sheet');
  await view('wild',480,409,.15,.27,68);
  await view('reverse',473,384,Math.PI-.32,.41,74);
  await g.setTime(17.6);
  await view('dusk',468,406,-.46,.18,46);
  assert.deepEqual(g.errors,[]);
} finally {
  await g?.close();
  await server.close();
}
