// node tools/walk-people.mjs
// Stop the village clock to compare the same people from either side. Step
// just Walk so the camera, outfits, gait, picking and lamps are all live.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const server = await privateBuild();
let g;
const view = async (name, yaw, dist=60, pitch=.22) => {
  const info = await g.ev(`(() => {
    const w = diorama.walk3d;
    w.pose({yaw:${yaw},dist:${dist},pitch:${pitch}});
    w.frame(.02,.02,false); w.buildAll(); w.frame(.02,.02);
    return w.info();
  })()`);
  assert.equal(info.queued,0);
  await g.shot(new URL('./out/walk-people-'+name+'.png',import.meta.url).pathname);
  return info;
};
const key = async (key,type='keyDown') => g.send('Input.dispatchKeyEvent',{type,key});
try {
  g = await open({ base:server.base, width:1280, height:790, scale:1, args:SOFT_GL });
  const items = [['cabin',505,266,11,'homestead',0,0],['cabin',610,265,23,'homestead',0,0],
    ['pine',542,281,37,'grown'],['pine',579,283,29,'grown'],['lantern',568,306,21,'post',0,0]];
  await g.start(demoSave({items}),'#day');
  await g.ev("diorama.hold(true); diorama.weather('clear'); diorama.walk(true)");
  await g.ev(`
    const w = diorama.walk3d, folk = [0,1].flatMap(k=>diorama.item(k).vils);
    w.pose({x:560,y:340}); w.face(0,1);
    const line = poses => {
      folk.forEach((v,i) => {
        v.hide = !poses[i];
        if (v.hide) return;
        Object.assign(v,{ x:560 + (i-(poses.length-1)/2)*11, y:331, z:0, who:i, kid:i%3===2,
          dir:1, pose:'front', frame:2, trade:null, held:null, ski:false, bubble:0, seat:false, prop:null, sweep:null },poses[i]);
      });
      for(let i=0; i<10; i++) w.frame(.033,.033,false);
      return w.info().models;
    };
    line([]);
  `);
  const alone = await view('front',.32,41,.13);
  const trades = ['baker','smith','storekeeper','innkeeper','lamplighter'].map((trade,i)=>({trade,kid:false,who:i}));
  const dressed = await g.ev('line('+JSON.stringify(trades)+')');
  assert.equal(dressed-alone.models,trades.length,'each villager should add one model');
  await view('trades',.19,65,.33);
  await view('side',1.3,48,.17);
  await view('back',Math.PI-.35,97,.32);
  await g.ev(`line([{pose:'chop',frame:0},{pose:'chop',frame:1},{pose:'throw',frame:0},
    {pose:'scoop',frame:0},{pose:'scoop',frame:1},{pose:'up'}])`);
  await view('work',.39,80,.41);
  await g.ev(`line([{ski:true,pose:'side',frame:0},{pose:'skate',frame:1,held:'hockey'},
    {pose:'lie'},{pose:'bend'},{pose:'sit'},{pose:'bath'}])`);
  await view('snow',.23,81,.43);
  await g.ev(`line([{pose:'lie',sweep:0},{pose:'lie',sweep:1},
    {prop:{x:572.5,y:331,r:1}},{prop:{x:583.5,y:331,r:4}}])`);
  await view('angels',.15,75,.74);
  for (const [i,items] of ['hay log stone wood sapling box','hat book seed loaf paper parcel','stick fish pike kettle pail shovel'].entries()) {
    await g.ev('line('+JSON.stringify(items.split(' ').map(held=>({held})))+')');
    await view('carry-'+i,0,76,.36);
  }
  await g.ev(`line([{held:'lantern'},{held:'pole',trade:'lamplighter'},{pose:'upback'},{pose:'side',dir:-1,held:'book'}])`);
  await g.setTime(19.5);
  await key('c'); await key('c','keyUp');
  await view('night',.37,57);
  assert.equal(await g.ev('w.me.who'),6);
  assert.equal(await g.ev('w.me.held'),'lantern');
  await g.setTime(12);
  await g.ev(`line([{x:548,y:331,kid:false}]); w.pose({yaw:0}); w.face(0,-1)`);
  await key('w');
  await g.ev('for (let i=0; i<5; i++) w.frame(.03,.03,false)');
  const stride = await view('stride',0,48,.18);
  assert.ok(stride.y < alone.y && await g.ev('Number.isFinite(w.me.stride)'));
  await key('w','keyUp');
  await view('hello',0);
  const hit = await g.ev('w.project(folk[0],5)');
  await g.clickPage(...hit);
  assert.equal(await g.ev('w.state().doing'),'going over to something','tap the coat');
  assert.deepEqual(g.errors,[]);
  console.log('People, trade outfits, clothing change, lantern, walking and picking passed.');
} finally {
  await g?.close();
  server.close();
}
