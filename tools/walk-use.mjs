// node tools/walk-use.mjs — exercise Walk against a private build.
// Freeze the clock where useful, but always use the real walker and scene.
import assert from 'node:assert/strict';
import { open } from './drive.mjs';
import { demoSave } from './scene.mjs';
import { privateBuild, SOFT_GL } from './private.mjs';

const server = await privateBuild();
let g;
const shot = async name => { await ev('diorama.walkStep(.01)'); return g.shot(new URL('./out/walk-use-'+name+'.png',import.meta.url).pathname); };
const ev = code => g.ev(code);
const expect = async (label, setup='') => assert.equal(await ev(setup+'; w.offer()?.label'),label,setup || label);
const key = async key => {
  for (const type of ['keyDown','keyUp']) await g.send('Input.dispatchKeyEvent',{type,key});
};
try {
  g = await open({ base:server.base, width:1100, height:760, scale:1, args:SOFT_GL });
  const items = [
    ['oak',560,320,17,'treehouse',0,0], ['square',500,294,8,'built',0,12],
    ['pond',620,365,5,'rink',0,4], ['spring',488,371,10,'warm',0,0],
    ['fire',550,380,21,'ring',0,2], ['woodpile',550,352,22,'few',0,4],
    ['well',635,280,23,'frozen',0,0], ['lantern',618,301,25,'post',0,0],
    ['cabin',550,260,13,'homestead',0,0,{style:0,folk:[[0,0],[1,0],[2,1]]}],
    ['fort',653,325,14,'wall',0,7]
  ];
  await g.start(demoSave({items}),'#day');
  await ev("diorama.hold(true); diorama.weather('clear'); diorama.setDay(2); diorama.walk(true)");
  await ev(`
    const w = diorama.walk3d, me = w.me;
    const [tree,sq,pond,spring,fire,pile,well,post,home,fort] = diorama.items().map((_,k)=>diorama.item(k));
    const run = (n=6,draw=false) => {
      for(let i=1;i<=n;i++) w.frame(1/30,1/30,draw && i===n);
    };
    const stand = (x,y,yaw=0,pitch=.26,dist=64) => {
      w.pose({x,y,yaw,pitch,dist}); w.face(0,-1); run(2); w.buildAll(); run(5);
    };
    const act = () => { w.act(); run(); };
    home.vils.forEach(v=>v.hide=true);
    stand(569,326,.35,.18,48);
  `);
  await expect('Ride the swing');
  await key('e');
  await ev('run(60,true)');
  assert.ok(await ev('tree.by===me && Math.abs(me.swing)>.7'));
  await shot('swing');
  await expect('Hop off');
  await ev('w.walkTo(575,338); run(35)');
  assert.equal(await ev('tree.by===me || me.swing!=null'),false);
  await expect('Climb up','stand(558,330,.1,.18,55)');
  await expect('Climb down','act(); run(58,true)');
  assert.ok(await ev('tree.loft===me && me.z===17'));
  await shot('loft');
  await ev('act(); run(40)');
  assert.ok(await ev('!tree.loft && me.z===0'));
  await expect('Sit down','stand(478,315,2.2,.31,53)');
  await expect('Stand up','act(); run(15,true)');
  assert.equal(await ev('sq.walkSeat'),0);
  await shot('bench');
  await ev('act()');
  assert.ok(await ev('sq.walkSeat==null'));
  await expect('Try the bread','stand(473,294)');
  await ev('act()');
  assert.equal(await ev('me.held'),'loaf');
  for (const from of ['stand(459,371); w.face(1,0)', 'stand(516,371); w.face(-1,0)', 'stand(488,387)']) {
    await expect('Take a dip',from+'; run()');
  }
  await expect('Get out','act(); run(10,true)');
  assert.equal(await ev('me.pose'),'bath');
  await shot('spring');
  await expect('Put on skates','act(); stand(620,365)');
  await expect('Take off skates','act()');
  assert.equal(await ev('me.pose'),'skate');
  await ev('w.walkTo(620,325); run(90)');
  assert.notEqual(await ev('me.pose'),'skate');
  await expect('Sit down','stand(pond.ice.bench[0],pond.ice.bench[1]+5)');
  await expect('Stand up','act(); run(12)');
  await expect('Take a log','act(); stand(550,358)');
  await ev('act(); w.walkTo(550,370); run(45); w.face(0,1); run()');
  assert.equal(await ev('me.held'),'wood');
  await expect('Add the log');
  await expect('Light the fire','act()');
  assert.deepEqual(await ev('[pile.uses,fire.uses,fire.form,me.held]'),[3,3,'laid',null]);
  await expect('Warm your hands','act()');
  await ev('act(); w.pose({yaw:2.3,pitch:.24,dist:54}); run(12,true)');
  assert.ok(await ev("me.warming && fire.form==='lit'"));
  await shot('fire');
  await expect('Sit by the fire','stand(535,383)');
  await expect('Stand up','act(); run(12)');
  assert.equal(await ev('fire.walkSeat'),0);
  await expect('Break the ice','act(); stand(635,286)');
  await ev('act(); act(); act()');
  assert.notEqual(await ev('well.form'),'frozen');
  await expect('Build up the wall','stand(653,331)');
  await ev('act()');
  assert.equal(await ev('fort.form'),'fort');
  console.log('Swing, loft, bench, stalls, spring, skates, fire and well passed.');

  const pet = await ev(`
    const pet = home.dog || home.cat;
    Object.assign(pet,{hide:false,x:600,y:293,z:0});
    stand(600,299,-1.3,.27,44);
    home.dog ? 'dog' : 'cat'
  `);
  await expect('Pet the '+pet);
  await ev('act(); run(7,true)');
  assert.ok(await ev('pet.pet>0 && me.reach>0'));
  await shot('pet');
  await ev('pet.hide=true');
  // A moved villager must still be the one we walk up to. Put somebody
  // else at the original spot while the walker is on the way.
  const point = await ev(`
    const [a,b] = home.vils;
    Object.assign(a,{hide:false,x:600,y:292,z:0,pose:'front',frame:2});
    stand(604,312,.04,.3,73); run(1,true);
    w.project(a,5);
  `);
  assert.ok(point);
  await g.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point[0]+5,y:point[1]});
  await g.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point[0],y:point[1]});
  await g.wait(240);
  assert.equal(await ev("document.querySelector('.walk-tip:not([hidden])')?.textContent"),'Say hello');
  await g.clickPage(...point);
  assert.equal(await ev('w.state().doing'),'going over to something');
  await ev('Object.assign(b,{hide:false,x:a.x,y:a.y,z:0}); a.x=575; run(115,true)');
  assert.ok(await ev('a.chat===me && b.chat!==me'));
  await shot('hello');
  await ev(`
    a.hide=b.hide=true;
    const child = home.vils.find(v=>v.kid);
    Object.assign(child,{hide:false,x:588,y:290,z:0,greet:1,lob:true,thrown:false,chat:me});
    stand(582,298,-.6,.28,58); diorama.walkStep(.18);
  `);
  await expect('Throw one back');
  await ev('w.act(); diorama.walkStep(.55)');
  assert.equal(await ev('w.state().balls'),1);
  await shot('return');
  await ev('diorama.walkStep(.8); child.hide=true; stand(569,326); tree.by=a; act()');
  assert.ok(await ev('tree.by===a && !me.swing'));
  await ev('tree.by=null; act(); diorama.walk(false)');
  assert.ok(await ev('!tree.by && me.swing==null'));
  console.log('Hover, moving target, occupied seat and return to map passed.');
  // Wait with the walker at the stop, ride a full loop, then dismount
  // automatically when the sleigh pulls up again.
  await ev('diorama.walk(true)');
  const ride = await ev(`
    diorama.ride(true); diorama.step(.15);
    const stop = diorama.ride().stop;
    stand(stop[0],stop[1]+4);
    const waitFor = test => {
      for(let i=0;i<240;i++) {
        diorama.step(.25); run(5);
        if(test()) return true;
      }
      return false;
    };
    waitFor(()=>diorama.ride()?.phase==='wait');
    const cart = diorama.ride().sleigh;
    stand(cart[0],cart[1]+5,.44,.29,65);
    waitFor(()=>w.offer()?.label==='Climb aboard');
  `);
  assert.ok(ride,JSON.stringify(await ev('diorama.ride()')));
  await ev('act()');
  assert.ok(await ev('me.riding && diorama.ride().riders.includes("You")'));
  assert.ok(await ev('waitFor(()=>diorama.ride()?.phase==="round")'));
  await ev('diorama.walkStep(3)');
  assert.ok(await ev('me.riding && Math.abs(me.x-diorama.ride().sleigh[0])<1'));
  await shot('sleigh');
  assert.ok(await ev('waitFor(()=>!me.riding)'));
  console.log('Sleigh, passenger seat and automatic dismount passed.');
  await g.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await g.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const tap = async ([x,y]) => {
    await g.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await g.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await g.wait(100);
  };
  const lamp = await ev('stand(612,313,0,.24,75); run(2,true); w.project(post,8)');
  assert.ok(lamp && lamp[0]>0 && lamp[0]<390,JSON.stringify(lamp));
  const out = await ev('!!post.out');
  await tap(lamp);
  await ev('run(40); diorama.walkStep(.2)');
  assert.equal(await ev('!!post.out'),!out);
  await shot('touch');
  const button = await ev(`(() => {
    const b = document.querySelector('#walk-do').getBoundingClientRect();
    return [b.x+b.width/2,b.y+b.height/2];
  })()`);
  await tap(button);
  assert.equal(await ev('!!post.out'),out);
  console.log('Touching a lamp and using the action button on a phone-sized screen passed.');
  assert.deepEqual(g.errors,[]);
} finally {
  if (g?.errors.length) console.error(g.errors);
  await g?.close(); server.close();
}
