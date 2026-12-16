// Remember individuals by household member number. A table has its own
// flock, a bakery its own visitors. The herd returns in the same order.
import { learn } from './habits.js';

const valid = n => Number.isSafeInteger(n) && n >= 0;
export function wildlife(today, changed) {
  let ties = [];
  function favourite(kind, id) {
    let best;
    for (const t of ties) if (t.kind === kind && t.id === id && t.score >= 60 && (!best || t.score > best.score)) best = t;
    return best;
  }
  function remember(kind, id, who, calm = true) {
    let t = ties.find(q => q.kind === kind && q.id === id && q.who === who);
    if (!t) {
      if (!calm) return;
      const rivals = ties.filter(q => q.kind === kind && q.id === id);
      const drop = rivals.length >= 4 ? rivals : ties.length >= 64 ? ties : [];
      if (drop.length) {
        const weight = q => q.score - (today()-q.last)*4;
        const weak = drop.reduce((a,b) => weight(a) < weight(b) ? a : b);
        ties.splice(ties.indexOf(weak),1);
      }
      ties.push(t = {kind,id,who,score:0,last:-1});
    }
    if (calm && today() <= t.last) return;
    t.score = learn(t.score, calm ? 1 : 0, calm ? .45 : .6);
    t.last = today();
    changed();
    return t;
  }
  function restore(data, people, items) {
    ties = [];
    if (!Array.isArray(data)) return;
    for (const q of data.slice(0,64)) {
      if (!q || ![q.id,q.who,q.score,q.last].every(valid) || q.score>100 || !people.has(q.who)) continue;
      const {kind,id,who,score,last} = q;
      if (kind==='deer' ? id>2 : !['feeder','bakery'].includes(kind) || !items.some(i => i?.type===kind && i.seed===id)) continue;
      const rivals = ties.filter(t => t.kind===kind && t.id===id);
      if (rivals.length>=4 || rivals.some(t=>t.who===who)) continue;
      ties.push({kind,id,who,score,last});
    }
  }
  return {remember, favourite, keep:()=>ties, restore,
    forget(who) { ties = ties.filter(t=>t.who!==who); },
    remove(it) { ties = ties.filter(t=>t.kind!==it.type || t.id!==it.seed); }};
}
