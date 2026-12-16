// An interaction belongs to the thing in the scene. Keep that identity all
// the way from the first tap to the last step, even if it runs off a little.
import { SEATS } from '../works.js';

const verbs = {
  person: 'Say hello', dog: 'Pet the dog', cat: 'Pet the cat', deer: 'Startle the deer', fox: 'Call the fox',
  squirrel: 'Chirp back', bear: 'Call to the bear', hare: 'Startle the hare', bird: 'Shoo the bird',
  cow: 'Pat the cow', donkey: 'Scratch its ears', goat: 'Pat the goat', sheep: 'Stroke the wool', hen: 'Call the hen',
  horse: 'Pat the horse', hay: 'Top up the hay', visitor: 'Pat him', puck: 'Hit the puck',
  cabin: 'Knock', hall: 'Knock', sauna: 'Knock', bakery: 'Try the bread', store: 'Pick up a parcel',
  inn: 'Ask for tea', barn: 'Call the animals', smithy: 'Tap the anvil', belfry: 'Ring the bell',
  pine: 'Shake the snow', oak: 'Shake the snow', yule: 'Jingle the ornaments', gifts: 'Shake a present',
  board: 'Read the board', snowman: 'Pat him', feeder: 'Scatter the birds',
  square: 'Make a wish', fireside: 'Sit by the fire', bench: 'Sit down', rock: 'Brush off the snow', spring: 'Take a dip',
  rinkSeat: 'Sit down', swing: 'Ride the swing', loft: 'Climb up'
};
const stops = {
  swing: ['swinging', 'Hop off'], loft: ['in the treehouse', 'Climb down'],
  rinkSeat: ['sitting', 'Stand up'], fireside: ['sitting by the fire', 'Stand up'], bench: ['sitting', 'Stand up'], rock: ['sitting', 'Stand up'], spring: ['in the spring', 'Get out'],
  sleigh: ['on a sleigh ride', 'Hop off']
};
const goods = { bakery: 'loaf', store: 'parcel', inn: 'kettle' };
const building = it => it.form === 'site' || it.form === 'rising';

export function interactions(G, { DZ, ground, recs }, me, face) {
  let rest, wood, holding, reach = 0, span = .52, warm = 0, skates = false;
  const distance = (x,y) => Math.hypot(x-me.x, (y-me.y)*DZ);
  const openSeat = it => {
    const k = it.index * 2;
    return [k,k+1].find(i => !G.people().some(v => v.at === it.sq && v.seat && v.spot === i));
  };
  const replyTo = () => {
    const r = me.returnTo;
    return r && r.until > G.clock() && !r.child.hide && distance(r.child.x,r.child.y) < 45 ? r.child : null;
  };
  const boarding = () => {
    const call = G.sleigh.call();
    return call && G.sleigh.room(call,me) >= 0 ? call : null;
  };
  // An untouched small lantern follows the sky. Once turned by hand it
  // has an explicit on/off setting, just like a street lamp.
  const darkLamp = it => it.out ?? (G.light().L < .02);
  function verb(it, role) {
    if (building(it)) return 'Knock on the frame';
    const help = G.hand(it);
    if (help) return help;
    switch (role) {
      case 'lantern': return darkLamp(it) ? 'Light it' : 'Put it out';
      case 'fort': return it.form === 'wall' && !it.by ? 'Build up the wall' : 'Pat the snow';
      case 'deer': if (it.mitten) return 'Hold out a mitten'; break;
      case 'person': if (it === replyTo()) return 'Throw one back'; break;
      case 'well': return it.form === 'wishing' ? 'Make a wish' : 'Draw water';
      case 'stall': return it.index ? 'Pick up a parcel' : 'Try the bread';
      case 'rock': if (it.form === 'seat' && !it.sat) return 'Sit down'; break;
      case 'woodpile': return wood ? 'Put the log back' : it.uses ? 'Take a log' : 'Tap the block';
      case 'fire': return it.form === 'embers' ? 'Stir the embers' : it.form === 'lit' ? 'Warm your hands' : it.form === 'laid' ? 'Light the fire' : wood ? 'Add the log' : 'Check the fire';
      case 'sleigh': return boarding() ? 'Climb aboard' : 'Wave to the driver';
      case 'pond': return skates ? 'Take off skates' : 'Put on skates';
      case 'oak': case 'pine':
        if (it.form === 'owl') return 'Wake the owl';
        if (['log', 'stump', 'felled'].includes(it.form)) return 'Brush off the snow';
        break;
    }
    return verbs[role];
  }

  // x,y are map units. Moving creatures and perches use the point actually
  // drawn at their feet. A tree can have both a swing and a ladder.
  function resolve({ item: it, part, x, y }) {
    const r = recs.get(it);
    if (!it || it === me || it.dead || it.hide || it.away || it.fall || it.thing || it.sq?.dead ||
        r?.pickable === false || (!r && it.type !== 'spring' && it.type !== 'pond')) return;
    let role = r?.role || it.type;
    if (role === 'spring') {
      ({x,y} = G.bankOf(it, me.x, me.y));
    } else if (role === 'pond' && part === 'rinkSeat') {
      if (!it.ice?.bench || !['rink','hockey','fishing'].includes(it.form)) return;
      role = part;
      x = it.ice.bench[0]; y = it.ice.bench[1]+1;
    } else if (role === 'pond') {
      if (x == null || it.form === 'drifted' || G.surface(x,y) !== it) return;
    } else if (role === 'fire' && part != null) {
      role = 'fireside';
      x = it.x + (part ? 15 : -15); y = it.y - 4/DZ;
    } else if (it.form === 'swing' || it.form === 'treehouse') {
      role = it.form === 'swing' || part === 'swing' ? 'swing' : 'loft';
      const a = r.holder.rotation.y, u = role === 'swing' ? 6 : -3.5, v = role === 'swing' ? 4.4 : 11;
      x = it.x + u*Math.cos(a) + v*Math.sin(a);
      y = it.y + (v*Math.cos(a) - u*Math.sin(a))/DZ;
    } else if (role === 'fire') {
      // Only the middle of the ring is fire. Each log beside it is a seat.
      const dx = me.x-it.x, dz = (me.y-it.y)*DZ+4, k = 8/(Math.hypot(dx,dz) || 1);
      x = it.x+dx*k; y = it.y+(dz*k-4)/DZ;
    } else if (role === 'bird' && (it.at || it.s?.on)) {
      ({x,y} = ground.edge(it.at || it.s.on,me.x,me.y));
    } else if (r?.role) {
      x = r.holder.position.x; y = r.holder.position.z/DZ;
    } else {
      ({x,y} = ground.edge(it,me.x,me.y));
      if (role === 'stall' || role === 'bench') x += Math.max(-7,Math.min(7,me.x-x));
    }
    const label = verb(it, role);
    if (!label) return;
    const d = distance(x,y);
    return { item: it, role, part, x, y, d, label };
  }

  function inReach(t, range = 15) {
    const support = t.role === 'bird' ? t.item.at || t.item.s?.on : t.item.sq || t.item;
    return t.d <= range && ground.clear(me.x,me.y,t.x,t.y,support);
  }
  function nearby() {
    let best, score = Infinity;
    function consider(pick) {
      const t = resolve(pick);
      if (!t || t.d > 15) return;
      const dot = ((t.x-me.x)*face.x + (t.y-me.y)*DZ*face.y)/(t.d || 1);
      if (dot < .45 && t.d > 4) return;
      const s = t.d + 8*(1-dot) - (t.role === 'person' ? 5 : t.role === 'bird' ? -4 : 0);
      if (s < score && inReach(t)) { best = t; score = s; }
    }
    for (const [item,r] of recs) {
      const p = r.holder.position;
      if (item.type === 'pond') { consider({ item, part: 'rinkSeat' }); continue; }
      if (Math.abs(p.x-me.x) > 56 || Math.abs(p.z-me.y*DZ) > 56 || item.flat && item.type !== 'square') continue;
      consider({ item });
      if (item.form === 'treehouse') consider({ item, part: 'swing' });
      if (item.type === 'fire') consider({ item, part: me.x < item.x ? 0 : 1 });
    }
    if (best) return best;
    const ice = G.surface(me.x,me.y);
    if (ice?.type === 'pond') return resolve({ item: ice, x: me.x, y: me.y });
    // The bank follows the irregular waterline. Between the stones and
    // the water we can be closer to the centre than the bank itself.
    for (const item of G.springs()) {
      const t = resolve({ item });
      const dx = item.x-me.x, dz = (item.y-me.y)*DZ;
      if (t && t.d <= 11 && dx*face.x+dz*face.y > .45*Math.hypot(dx,dz)) return t;
    }
  }

  // Share the villagers' claims. A change of mode, a vanished prop, an
  // ordinary step and the action button all give the place back.
  function release() {
    if (!rest) return;
    const { item, role, slot, call, k, start } = rest;
    if (slot && item[slot] === me) item[slot] = null;
    if (role === 'bench') delete item.sq.walkSeat;
    if (role === 'fireside') delete item.walkSeat;
    if (call) {
      if (call.seats[k] === me) call.seats[k] = null;
      call.on.delete(me);
    }
    [me.x,me.y] = ground.free(...(call ? [me.x,me.y+5] : start));
    me.riding = false; me.swing = null; me.z = 0; me.pose = 'front'; me.frame = 2;
    rest = null;
  }
  function stop() {
    if (rest?.role === 'loft' && rest.t > 0) rest.down = true;
    else release();
  }
  function sit(t) {
    const { item, role } = t;
    const slot = { swing: 'by', loft: 'loft', rock: 'sat' }[role];
    const call = role === 'sleigh' && boarding();
    const k = role === 'bench' ? openSeat(item) : call ? G.sleigh.claim(call,me) : null;
    if (slot && item[slot] || role === 'bench' && k == null ||
        role === 'fireside' && G.people().some(v => v.at === item && v.spot === t.part)) {
      G.say('Somebody is there already.', 2000);
      return;
    }
    if (role === 'sleigh' && !call) {
      G.speak(me, 'Hello!', 1.5); G.Snd.bead(G.pan(item.x), 2);
      return;
    }
    rest = { item, role, slot, k, call, start: [me.x,me.y], t: 0 };
    if (slot) item[slot] = me;
    if (call) { call.on.add(me); me.riding = true; }
    me.tow = null; me.held = null; skates = false; warm = reach = 0;
    me.x = t.x; me.y = t.y;
    if (role === 'bench') {
      item.sq.walkSeat = k;
      me.x = item.sq.x + SEATS[k][0]; me.y = item.y - .5;
      face.x = 0; face.y = -1;
    } else if (role === 'rinkSeat') {
      face.x = 0; face.y = 1;
    } else if (role === 'fireside') {
      item.walkSeat = t.part;
      face.x = t.part ? -1 : 1; face.y = 0;
    } else if (role === 'rock') {
      me.x = item.x; me.y = item.y;
    } else if (role === 'spring') {
      me.x += (item.x-me.x)*.53; me.y += (item.y-me.y)*.53;
      G.visit(item,role,me);
    }
    if (role !== 'spring') G.Snd.tap(G.pan(item.x));
    seated(0);
  }
  function seated(dt) {
    const { role, item, call } = rest;
    if (item.dead || item.sq?.dead || role === 'rock' && item.form !== 'seat' ||
        role === 'rinkSeat' && !['rink','hockey','fishing'].includes(item.form) || call && (call.over || call !== G.team()?.call) ||
        role === 'loft' && item.form !== 'treehouse' || role === 'swing' && !['swing','treehouse'].includes(item.form)) {
      release(); return;
    }
    rest.t += dt * (rest.down ? -1.6 : 1);
    const t = rest.t;
    me.pose = 'sit'; me.frame = 0; me.z = 0;
    switch (role) {
      case 'swing': me.swing = Math.sin(t*2.4)*Math.min(1,t/1.6); break;
      case 'loft':
        if (t <= 0 && rest.down) { release(); return; }
        rest.t = Math.min(t,1.8);
        me.z = 17*rest.t/1.8; me.pose = t < 1.8 ? 'upback' : 'front'; me.frame = 2;
        break;
      case 'sleigh': me.x = G.team().sx; me.y = G.team().sy; break;
      case 'rinkSeat': me.z = 2.81; break;
      case 'bench': me.z = 2.88; break;
      case 'rock': case 'fireside': me.z = 3; break;
      case 'spring': me.pose = 'bath'; break;
    }
  }

  function use(t) {
    const { item, role } = t, pan = G.pan(item.x);
    if (stops[role] && (role !== 'rock' || item.form === 'seat' && !item.sat)) { sit(t); return; }
    if (!G.still) reach = span = role === 'deer' && item.mitten ? 1.6 : .52;
    if (role === 'pond') {
      skates = !skates;
      G.Snd.swish(pan);
      return;
    }
    if (role === 'puck') {
      item.vx = face.x*50; item.vy = face.y*50/DZ; item.by = me;
      G.Snd.clack(pan);
      return;
    }
    if (role === 'woodpile') {
      wood = wood ? null : item.uses ? item : null;
      holding = null;
    }
    if (role === 'fire') {
      if (item.form === 'ring' || item.form === 'laid') {
        if (G.tendFire(item,wood)) wood = null;
        return;
      }
      warm = 3;
    }
    if (!wood && !building(item)) {
      const prop = role === 'stall' ? item.index ? 'parcel' : 'loaf' :
        role === 'well' && item.form !== 'frozen' && item.form !== 'wishing' ? 'pail' :
        role === 'feeder' && G.hand(item) ? 'seed' : goods[role];
      if (prop) holding = { prop, time: 5 };
    }
    if (role === 'lantern') item.out = darkLamp(item);
    if (role === 'stall') G.Snd.paper(pan);
    else G.visit(item,role,me);
    if (role === 'square' && item.form === 'built') G.speak(me,'I wish…',1.6);
    if (role === 'hall' && item.form === 'built') G.speak(me, 'Anybody home?', 1.6);
    if (role === 'sauna' && item.form === 'built') G.speak(me, 'Warm in there!', 1.6);
    if (role === 'well' && item.form === 'frozen') G.say(item.knocks === 1 ? 'A little crack.' : 'Almost through.',1600);
    if (['oak','pine'].includes(role) && ['log','stump','felled'].includes(item.form)) G.burst(t.x,t.y,5);
    if (!G.still) {
      const r = recs.get(item);
      if (r?.kind === 'model' && !item.wall && !item.flat && !['fire','cabin','square'].includes(role)) r.nudge = .45;
    }
  }
  function update(dt, moving, ice) {
    if (rest && moving && !rest.down) stop();
    if (rest) seated(dt);
    if (wood && (!wood.uses || wood.dead)) { wood = null; G.say('The last log has gone.',2000); }
    if (holding && (holding.time -= dt) <= 0) holding = null;
    if (!ice) skates = false;
    reach = Math.max(0,reach-dt);
    warm = moving ? 0 : Math.max(0,warm-dt);
    // A mitten held out for a deer stays there until it lifts its nose.
    me.reach = Math.sin(Math.PI*Math.min(reach,span-reach,.26)/.52);
    me.offering = reach > 0 && span > .52;
    me.warming = warm > 0;
  }
  return {
    resolve, nearby, inReach, use, update, stop, replyTo,
    here: what => rest && rest.item === what?.item && rest.role === resolve(what)?.role,
    get resting() { return !!rest; },
    get exit() { return rest && !rest.down ? stops[rest.role][1] : null; },
    get doing() { return rest ? stops[rest.role][0] : skates ? 'skating' : null; },
    get carry() { return wood ? 'wood' : holding?.prop; },
    get skating() { return skates; },
    clear() {
      release(); me.returnTo = null; wood = holding = null; skates = false;
      reach = warm = me.reach = 0; me.warming = me.offering = false;
    }
  };
}
