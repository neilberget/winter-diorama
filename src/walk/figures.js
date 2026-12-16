// A villager faces +Z. Keep the origin on the snow and bend at the hips, shoulders
// and neck. People share the pieces of their outfits, including when you press C.
import { THREE, parts } from './kit.js';
import { outfit, TRADES } from '../sprites.js';
import { heldGeometry, twoHands, glass } from './models-held.js';

const ink = '#322535', cream = '#fff0d5', welt = '#df9c55', boot = '#65383b';
const sides = [-1,1];
const mix = (hex, a) => '#' + hex.slice(1).match(/../g).map(h =>
  Math.round(parseInt(h,16)*(1-Math.abs(a))+Math.max(a,0)*255).toString(16).padStart(2,'0')).join('');

// Clip one step off each corner of a layer of knitting.
function layer(b,y,w,h,d,col,x=0,z=0) {
  b.box(x,y,z,w-.76,h,d,col).box(x,y+.01,z,w,h-.02,d-.78,col);
}
function head(o, bath) {
  const b = parts(), hair = o.h, tuft = mix(hair,.085);
  b.box(0,.06,0,3.94,2.19,3.22,o.F).box(0,-.13,.21,3.35,.28,2.57,o.f);
  b.box(0,.09,-1.25,4.01,2.28,1.42,hair).box(0,-.16,-1.24,3.5,.5,1.22,hair);
  for (const s of sides) {
    // An ear, a curl over it, a fringe under the hat and a rosy cheek.
    b.box(s*1.91,.48,.02,.56,.89,.85,o.f).box(s*1.98,.57,.22,.43,.64,.66,o.F);
    b.box(s*1.83,1.27,-.32,.53,.93,2.47,hair).box(s*1.89,.19,-.89,.41,1.42,.84,hair);
    b.box(s*1.8,1.15,1.17,.44,1.15,.94,hair).box(s*1.44,1.66,1.58,.54,.54,.22,hair);
    b.box(s*.91,.79,1.63,.36,.62,.12,ink);
    b.box(s*1.32,.46,1.63,.55,.29,.1,'#e27c69').box(s*1.96,.49,1.27,.09,.28,.49,'#dc7d6b');
  }
  b.box(0,1.92,1.58,3.44,.37,.18,hair).box(-.56,1.71,1.64,.82,.35,.17,hair);
  b.box(-.64,1.77,1.74,.36,.26,.06,tuft);
  for (const [x,y,w] of [[-1.36,.8,.52],[-.94,.56,.33],[.23,.29,.5],[1.27,.87,.54]])
    b.box(x,y,-1.96,w,2.05-y,.07,tuft);
  b.box(0,.59,1.62,.43,.35,.31,o.f).box(0,.68,1.79,.43,.26,.16,mix(o.F,.12));
  b.box(0,.26,1.63,.52,.14,.1,'#8a423f');
  if (bath) {
    layer(b,2,4.18,.52,3.75,o.T);
    layer(b,2.49,3.39,.39,3.11,o.T);
    b.drum(0,-.27,0,3.57,2.43,.14,'#8fc0c6').drum(0,-.14,0,2.96,2.01,.14,'#badfe2');
    for (const s of sides) b.box(s*2.05,-.03,0,1.22,.46,2.16,o.F);
    return b.geometry();
  }

  const hat = o.H, low = mix(hat,-.29), mid = mix(hat,-.12), light = mix(hat,.21);
  layer(b,1.99,4.55,.28,4.28,low);
  layer(b,2.2,4.62,.76,4.33,hat);
  // Raised ribs on the turned-up brim and a little sewn-on label at the temple.
  for (const s of sides) for (let i=-3; i<=3; i++) {
    b.box(i*.52,2.26,s*2.16,.29,.58,.11,light);
    b.box(s*2.31,2.26,i*.49,.11,.58,.26,light);
  }
  b.box(1.48,2.14,2.24,.61,.58,.14,cream).box(1.48,2.31,2.32,.26,.23,.04,low);
  layer(b,2.94,4.29,.58,3.97,mid,0,-.08);
  layer(b,3.48,3.78,.52,3.48,hat,-.14,-.18);
  layer(b,3.94,2.82,.38,2.7,light,-.31,-.31);
  layer(b,4.26,1.84,.36,1.66,hat,-.52,-.47);
  b.box(-.78,4.5,-.56,1.48,.83,1.2,'#e7ccb0').box(-.78,4.68,-.56,1.19,.81,1.47,cream)
    .box(-.78,5.37,-.56,.77,.31,.82,cream);
  return b.geometry();
}

function coat(o, neck, job) {
  const b = parts(), light = mix(o.J,.21), dark = mix(o.j,-.19);
  layer(b,-.22,3.47,.45,2.77,dark);
  layer(b,.15,3.43,neck-.46,2.77,o.J);
  layer(b,-.02,3.51,.18,2.85,light);
  b.box(0,.14,1.4,.19,neck-.54,.08,o.j);
  for (const s of sides) {
    b.box(.95*s,.31,1.4,.74,.57,.11,o.j).box(.95*s,.71,1.41,.83,.22,.18,light);
    b.box(s*.89,.31,-1.38,.16,neck-.72,.09,o.j);
  }
  b.box(0,.57,-1.41,2.17,.28,.14,o.j);
  for (const x of [-.92,.92]) b.box(x,.6,-1.49,.19,.21,.06,welt);
  for (let y=.46; y<neck-.78; y+=.65) b.box(.14,y,1.49,.29,.26,.14,'#ffda82');
  if (job?.apron) {
    const a = job.apron;
    b.box(0,-.34,1.53,2.97,neck-.85,.12,a).box(0,neck-1.27,1.53,1.63,.92,.12,a);
    b.box(0,.29,1.61,1.6,.65,.1,mix(a,-.14));
    b.box(0,neck-1.42,-1.43,2.96,.28,.12,a);
    for (const s of sides) b.box(0,neck-1.21,-1.55,.29,1.3,.15,a,[0,0,2.73*s]);
  }
  if (job?.badge) b.box(.93,neck-1.31,1.55,.57,.57,.16,job.badge,[0,0,Math.PI/4]);

  // Two turns about the neck. The short end hangs over the buttons, the long
  // one trails down the back where you see it when following somebody.
  const stripe = mix(o.S,.36), deep = mix(o.S,-.28);
  layer(b,neck-.88,4,.53,3.44,deep);
  layer(b,neck-.71,4.1,.59,3.61,o.S);
  layer(b,neck-.24,4.17,.47,3.65,mix(o.S,.12));
  for (const s of sides) {
    const n = s>0 ? 1.41 : neck+.39;
    b.box(-.77,neck-.44,1.59*s,.88,n,.33,o.S,[Math.PI,0,s*.17]);
    for (const u of [n-.52,n-.25]) b.box(-.77-Math.sin(s*.17)*u,neck-.44-.985*u,1.59*s,.89,.14,.38,stripe);
  }
  return b.geometry();
}

function sleeve(o,len) {
  const b = parts();
  b.box(0,-len+.43,0,1.09,len-.13,1.66,o.J).box(0,.23,0,.91,.39,1.27,o.J);
  b.box(0,-len+.34,0,1.16,.38,1.76,o.j).box(0,-len+.46,0,1.18,.15,1.77,welt);
  b.box(0,-len-.43,0,1,.86,1.16,boot).box(0,-len-.19,.61,.68,.53,.35,'#935046');
  return b.geometry();
}
function trouser(length) {
  const b = parts();
  b.box(0,-length+.51,0,1.12,length-.13,1.29,'#34314b');
  b.box(0,-length+.19,0,1.24,.84,1.52,boot).box(0,-length+.87,0,1.32,.22,1.59,'#985744');
  b.box(0,-length+.17,.69,1.26,.54,1.03,boot).box(0,-length,.24,1.31,.27,2.06,ink);
  return b.geometry();
}

const wardrobe = new Map(), empty = new THREE.BufferGeometry();
function clothes(e) {
  const o = outfit(e.who,e.trade), neck = e.kid ? 2.48 : 3.2, leg = e.kid ? 2.15 : 2.82, arm = e.kid ? 2.1 : 2.6;
  return { neck, leg, arm, head: head(o,false), coat: coat(o,neck,!e.kid && TRADES[e.trade]),
    sleeve: sleeve(o,arm), boot: trouser(leg), get bath() { return this.wet || (this.wet = head(o,true)); } };
}

// Articulated about the hips. Nothing is built during a step, even the first
// time someone turns their back to the camera. All joints point down at rest.
export function figure(material) {
  const root = new THREE.Group(), hips = new THREE.Group(), chest = new THREE.Group();
  root.add(hips); hips.add(chest);
  const mesh = parent => {
    const m = new THREE.Mesh(empty,material);
    parent.add(m);
    return m;
  };
  const jacket = mesh(chest), face = mesh(chest), held = mesh(chest);
  const arms = sides.map(() => mesh(chest)), legs = sides.map(() => mesh(hips));
  const shoes = sides.map(() => mesh(hips)), poles = sides.map(() => mesh(chest));
  let who, kid, trade, suit, lampY, gait = 0;
  function dress(e) {
    who = e.who; kid = e.kid; trade = e.trade;
    const key = who+'|'+Number(kid)+'|'+(trade || '');
    if (!wardrobe.has(key)) wardrobe.set(key,clothes(e));
    suit = wardrobe.get(key);
    jacket.geometry = suit.coat;
    for (const leg of legs) leg.geometry = suit.boot;
    for (const arm of arms) arm.geometry = suit.sleeve;
  }
  // Local position of a mitten in the frame of the coat.
  function hand(i,out) {
    return out.set(0,-suit.arm,0).applyQuaternion(arms[i].quaternion).add(arms[i].position);
  }
  function pose(e,dt,spot) {
    if (who !== e.who || kid !== e.kid || trade !== e.trade) dress(e);
    const onSwing = spot?.stroke != null, climbing = spot?.climb != null;
    const { neck, leg } = suit, p = onSwing ? 'sit' : climbing ? 'upback' : e.pose, f = e.frame;
    const walk = p === 'side' || p === 'front' || p === 'back', bath = p === 'bath', fallen = p === 'lie';
    const seated = e.sled || e.riding || p === 'sit' || (e.seat && e.z > 0);
    const ski = walk && e.ski, skate = p === 'skate', raised = p === 'up' || p === 'upback';
    const push = !!e.prop, bend = p === 'bend', shovel = p === 'scoop', chop = p === 'chop', toss = p === 'throw';
    const carry = shovel ? 'shovel' : chop ? 'axe' : toss ? (f ? null : 'snowball') :
      ski || push || bath || fallen || bend || e.riding || e.sled || climbing || onSwing ? null : e.held;
    const both = twoHands.has(carry);
    const striding = (walk || skate) && f !== 2 && !seated;
    const beat = striding ? f ? -1 : 1 : 0;
    if (striding && e.walker && e.stride != null) gait = e.stride;
    else gait = THREE.MathUtils.damp(gait,beat,23,dt);
    const step = climbing ? Math.sin(spot.climb*Math.PI/2) : striding ? gait : 0;
    // Reach low and close in with both mittens for a small ball of snow.
    const low = push ? 1-THREE.MathUtils.smoothstep(e.prop.s || e.prop.r*.9,.9,3.5) : 0;
    const reach = walk && !push && !seated && !carry ? (e.warming ? 1 : e.reach || 0) : 0;
    const lean = bend ? .89 : push ? .38+low*(kid ? .42 : .6) : shovel && !f ? .62 : chop && f ? .46 :
      onSwing ? 0 : seated ? -.09 : ski || skate ? .18 : .07*Math.abs(step)+reach*(e.offering ? .06 : .24);
    const tilt = Math.abs(step)*.62;
    const height = seated ? .81 : climbing ? leg : ski || skate ? leg+.32 : leg*Math.cos(tilt)+Math.sin(tilt)*.93;
    hips.position.set(0,bath ? .33-neck : fallen ? 2.07 : height,fallen ? 2.4 : 0);
    hips.rotation.x = fallen ? -Math.PI/2 : 0;
    chest.rotation.set(lean,step*.09,skate ? -.12*step : 0);
    jacket.visible = !bath;
    face.geometry = bath ? suit.bath : suit.head;
    face.position.set(0,neck,.06);
    face.rotation.set(onSwing ? .15*spot.stroke : -lean*.46-(raised ? .16 : 0),-step*.11,0);

    for (let i=0; i<2; i++) {
      const s = sides[i], boot = legs[i], arm = arms[i], shoe = shoes[i], pole = poles[i];
      const stride = s*step, slide = ski ? stride*1.18 : skate ? stride*.6 : 0;
      const x = s*(.82+(skate ? .72*Math.max(0,-stride) : 0));
      boot.visible = arm.visible = !bath;
      boot.position.set(x,climbing ? .72*Math.max(0,stride) : 0,seated ? .52 : slide);
      const kick = onSwing ? -1.31-.48*spot.stroke : seated ? -Math.PI/2 :
        climbing ? -.22-.17*stride : ski || skate ? 0 : -.62*stride;
      boot.rotation.set(kick,skate ? s*.31 : 0,fallen ? s*(e.sweep == null ? .34 : .07+.63*e.sweep) : 0);
      shoe.visible = !!(ski || skate);
      if (shoe.visible) {
        shoe.geometry = heldGeometry(ski ? 'ski'+who%3 : 'blade');
        shoe.position.set(x,-height+.03,slide);
        shoe.rotation.y = boot.rotation.y;
      }

      arm.position.set(s*1.96,neck-1.03,0);
      let pitch = .53*stride, out = .08;
      if (onSwing) { pitch = -Math.PI; out = Math.asin(.72/suit.arm); }
      else if (climbing) { pitch = -2.14+.48*stride; out = 0; }
      else if (fallen) { pitch = 0; out = e.sweep == null ? (e.dir < 0 ? .95 : 1.76) : .29+2.08*e.sweep; }
      else if (raised && !carry) { pitch = -.32; out = 2.59; }
      else if (reach && e.offering) {
        if (i === 0) { pitch = (kid ? -1.59 : -1.12)*reach; out = -.2*reach; }
      }
      else if (reach && (e.warming || i === 1)) { pitch = -1.58*reach; out = -.2*reach; }
      else if (ski) { pitch = -.72+.52*stride; out = .31; }
      else if (skate && !carry) { pitch = .46*stride; out = 1.08; }
      else if (push) { pitch = -1.58+(kid ? 0 : .1)*low; out = -.22-(kid ? .32 : .22)*low; }
      else if (both) { pitch = -1.32; out = -.35; }
      else if (i === 1 && toss) { pitch = f ? -1.73 : -3.53; out = .34; }
      else if (i === 1 && chop) { pitch = f ? -1.32 : -2.89; out = .22; }
      else if (i === 1 && shovel) { pitch = f ? -1.66 : -1.13; out = .21; }
      else if (i === 1 && carry) { pitch = carry === 'lantern' || carry === 'pole' ? -1.66 : -1.04; out = .29; }
      else if (i === 0 && e.tow) { pitch = .66; out = .29; }
      else if (seated) { pitch = -.64; out = -.12; }
      else if (bend) pitch = -.24;
      arm.rotation.set(pitch,0,s*out,'XYZ');
      pole.visible = !!ski;
      if (ski) {
        pole.geometry = heldGeometry('skiPole');
        hand(i,pole.position);
        pole.rotation.set(.19+.43*stride,0,s*.16);
        pole.scale.y = (height+pole.position.y)/5.4;
      }
    }

    const item = carry && heldGeometry(carry);
    held.visible = !!item;
    if (item) {
      held.geometry = item;
      lampY = carry === 'pole' ? 6.35 : carry === 'lantern' ? -1.53 : null;
      held.material = lampY == null ? material : glass;
      hand(1,held.position);
      if (both) { held.position.x = 0; held.position.z += .47; }
      // Keep the blade on the snow at either height, including a child's reach.
      const h = height + held.position.y*Math.cos(lean) - held.position.z*Math.sin(lean);
      const scoop = f ? .48 : Math.acos(-Math.min(1,h/5.94))-lean;
      held.rotation.set(shovel ? scoop : chop ? (f ? 1.53 : -.24) : -lean,0,0);
      held.scale.y = carry === 'hockey' ? h/4.46 : 1;
    }
  }
  // The rope and light follow their actual attachments even when turning.
  root.userData.pose = pose;
  root.userData.hand = (out,i=0) => chest.localToWorld(hand(i,out));
  root.userData.lamp = out => held.visible && lampY != null ? held.localToWorld(out.set(0,lampY,0)) : null;
  return root;
}
