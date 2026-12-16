// A pail left out for a night makes a hollow shell of ice. Keep its bank
// position, not the centre of the pond (that can move with every stroke).
import { mk, R, hash2 } from './util.js';

export const wax = ['#ffb55d', '#ff8193', '#72dcff', '#9defb4', '#c5a0ff', '#fff096'];
const paint = new Map();
function picture(stage, hue) {
  const key = stage + hue;
  if (paint.has(key)) return paint.get(key);
  const img = mk(11, 13), g = img.getContext('2d'), glow = [];
  const bar = (x,y,w,h,c) => R(g,x,y,w,h,c);
  bar(1,11,9,2,'#a7bbd5');
  if (stage === 'pail') {
    bar(2,5,7,7,'#604451'); bar(1,4,9,2,'#996641');
    bar(2,4,7,1,'#76bdd7'); bar(3,6,4,5,'#b37b52');
    for (const y of [7,10]) bar(2,y,7,1,'#544954');
    bar(2,2,1,3,'#554152'); bar(8,2,1,3,'#554152'); bar(3,1,5,1,'#554152');
  } else {
    bar(1,5,9,6,'#6ca6c6'); bar(2,4,7,8,'#9fdbef');
    bar(3,6,5,5,stage === 'lit' ? wax[hue] : '#70abc9');
    bar(1,4,9,1,'#f0ffff'); bar(2,5,1,4,'#dcfaff'); bar(7,9,2,2,'#c9efff');
    if (stage === 'lit') {
      bar(4,3,3,3,'#ffac43'); bar(5,2,1,5,'#fff9d4');
      for (let x = 3; x <= 7; x++) for (let y = 6; y <= 9; y++) {
        const d = Math.abs(x-5)+Math.abs(y-7);
        if (d < 4) glow.push([x,y,d<2 ? '#fff3c5' : wax[hue]]);
      }
      for (let y=2;y<=5;y++) glow.push([5,y,'#fff7bb',0,hue]);
      glow.push([3,5,'#dcffff'],[4,5,'#fff6dd'],[7,9,'#d2faff'],[6,10,'#badfff']);
    }
  }
  const pic = { img, glow };
  paint.set(key, pic);
  return pic;
}

export function iceLights(G) {
  const rows = p => p.candles || [];
  const lit = () => G.hour() >= 16.3 && G.hour() < 21 && G.storm() < .65;
  const active = p => lit() && rows(p).some(l => l.lit);
  const valid = (p,l) => !p.dead && p.ice && !G.ice.at(l.x,l.y) && G.ice.gap(p,l.x,l.y) < 9 &&
    G.ice.pondAt(l.ix,l.iy) === p && !G.blocked(l.x,l.y) && G.owned(l.x,l.y);
  function site(p, near) {
    const spots = rows(p);
    let best, high = -Infinity;
    for (let k=0; k<(near ? 1 : 18); k++) {
      const a = (k + hash2(p.seed, 713)) * Math.PI / 9;
      const b = G.ice.bank(p, near?.x ?? p.x + 120*Math.cos(a), near?.y ?? p.y + 60*Math.sin(a), 5);
      const d = (x,y) => Math.hypot(x-b.x,2*(y-b.y));
      if (!valid(p,b) || (near && d(near.x,near.y)>11) || (p.ice.bench && d(...p.ice.bench)<18) ||
          G.items().some(t => !t.flat && d(t.x,t.y)<9)) continue;
      const space = Math.min(80,...spots.map(l => d(l.x,l.y)));
      if (space < 19) continue;
      const score = space + (b.y < p.y ? 15 : 0) + (G.onPath(b.x,b.y,14) ? 10 : 0);
      if (score>high) { high=score; best=b; }
    }
    return best;
  }
  function plan(v,p) {
    if (p.dead || !p.ice || p.lighting || p.ice.n < 260 || G.storm()>.5 || p.form==='drifted') return;
    const list=rows(p), first=list[0], h=G.hour();
    if (!first) {
      if (!v.kid || h<13 || h>19 || p.uses<3 || hash2(v.who+G.world(),p.seed+703)>.63) return;
      const edge=G.ice.bank(p,v.c.x,v.c.y);
      if (!G.onPath(edge.x,edge.y,24) && G.wearAt(edge.x,edge.y)<.32 && p.uses<9) return;
      return 'pail';
    }
    if (!lit() || h>19.8 || first.day>=G.day()) return;
    if (!first.lit) return 'kindle';
    if (list.length>=6 || list.some(l=>l.who===v.who) || G.clock()<(p.another || 0)) return;
    return 'bring';
  }
  function start(v,p) {
    const kind=plan(v,p);
    if (!kind) return;
    const spot=kind==='kindle' ? rows(p)[0] : site(p);
    if (spot) return {kind,spot};
  }
  function finish(p,job,who) {
    const {kind,spot}=job;
    if (!valid(p,spot) || (kind!=='pail' && !lit())) return false;
    const list=p.candles ??= [];
    if (kind==='kindle') {
      if (list[0]!==spot || spot.lit || spot.day>=G.day()) return false;
      spot.lit=true;
    } else {
      if (kind==='pail' ? list.length : !list[0]?.lit || list.length>=6) return false;
      const hue = (p.seed+list.length*5)%wax.length;
      list.push({...spot,who,hue,day:G.day(),lit:kind!=='pail'});
    }
    p.another=G.clock()+10;
    G.touched();
    return true;
  }
  // In Walk, come down to the bank with a light in your hand.
  function carrying(me) {
    return lit() && G.ponds().some(p=>active(p) && rows(p).length<6 && !rows(p).some(l=>l.who===-1) &&
      Math.hypot(p.x-me.x,(p.y-me.y)*2)<155 && G.ice.gap(p,me.x,me.y)<76);
  }
  function offer(me) {
    if (!lit() || G.ice.at(me.x,me.y)) return;
    for (const p of G.ponds()) {
      const list=rows(p);
      if (!active(p) || list.length>=6 || list.some(l=>l.who===-1) || p.lighting || G.ice.gap(p,me.x,me.y)>12) continue;
      const spot=site(p,me);
      if (spot) return {label:'Leave an ice lantern', act() {
        if (p.lighting || !finish(p,{kind:'bring',spot},-1)) return;
        G.gift(spot);
      }};
    }
  }
  let placed=[];
  function update() {
    placed.length=0;
    for (const p of G.ponds()) for (const l of rows(p)) {
      const stage=l.lit && lit() ? 'lit' : !l.lit && l.day===G.day() ? 'pail' : 'ice';
      if (l.stage!==stage) Object.assign(l,picture(stage,l.hue),{stage,ax:5,ay:12,z:0,small:true,born:-9});
      placed.push(l);
    }
  }
  function sync() {
    for (const p of G.ponds()) if (p.candles) p.candles=p.candles.filter(l=>valid(p,l));
    update();
  }
  function keep() {
    return G.ponds().filter(p=>rows(p).length).map(p=>[p.seed,rows(p).map(({x,y,ix,iy,day,hue,who,lit})=>({x,y,ix,iy,day,hue,who,lit}))]);
  }
  function restore(saved,all) {
    if (!Array.isArray(saved)) return;
    for (const row of saved) {
      if (!Array.isArray(row) || !Array.isArray(row[1])) continue;
      const p=all.find(i=>i.type==='pond' && i.seed===row[0]);
      if (!p) continue;
      p.candles=[];
      for (const l of row[1].slice(0,6)) {
        if (!l || ![l.x,l.y,l.ix,l.iy].every(Number.isFinite) || ![l.day,l.hue,l.who].every(Number.isSafeInteger) ||
            l.day<0 || l.hue<0 || l.hue>=wax.length || l.who< -1 || typeof l.lit!=='boolean') continue;
        const {x,y,ix,iy,day,hue,who,lit}=l;
        p.candles.push({x,y,ix,iy,day,hue,who,lit});
      }
    }
  }
  return {plan,start,finish,offer,carrying,active,keep,restore,update,sync,all:()=>placed};
}
