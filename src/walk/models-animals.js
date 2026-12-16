// Small jointed silhouettes in the colours of the map. Local +X is nose first, +/-Z the two flanks.
// Bake the pieces together once per pose. Turning round uses the very same mesh, with the other flank showing.
import { parts } from './kit.js';
import { DOGS, CATS, BEAR, DEER, COATS, WOOL, FEATHERS } from '../sprites.js';

const ink = '#241c28', ivory = '#efe6da', sides = [-1, 1];

// A beam joining two points in profile, for legs, necks and tails.
function limb(b, x, y, X, Y, z, w, d, colour) {
  b.box(x, y, z, w, Math.hypot(X-x, Y-y), d, colour, [0, 0, Math.atan2(x-X, Y-y)]);
}
function legs(b, frame, rear, front, h, spread, width, coat, foot) {
  const stride = frame === 'walk0' || frame === 'trot0' || frame === 'up' ? 1 :
    frame === 'walk1' || frame === 'trot1' || frame === 'step' ? -1 : 0;
  for (const s of sides) for (const x of [rear, front]) {
    const step = stride * s * (x === front ? 1 : -1), toe = x + step * h * .28;
    const y = step < 0 ? h * .11 : 0, z = s * spread;
    limb(b, toe, y + width*.46, x, h+.24, z, width*.86, width*.9, coat);
    b.box(toe+.07, y, z, width*1.13, width*.68, width, foot);
  }
}
// The eyes sit on the corners so they read both head on and in profile.
function eyes(b, x, y, z, size, colour = ink) {
  for (const s of sides) b.box(x-size*.2,y,s*(z-size*.2),size*1.25,size,size*1.25,colour);
}

function pet(b, { type, pose, n }) {
  const dog = type === 'dog', fox = type === 'fox';
  const [fur, dark, bib = '#eadfd8'] = dog ? DOGS[n % DOGS.length] : fox ? ['#c8703a','#9c5230',ivory] : CATS[n % CATS.length];
  const sit = pose === 'sit', nap = pose === 'nap' || pose === 'loaf';
  const x = nap ? 1.6 : sit ? .65 : 2.3, y = nap ? .42 : sit ? 3.25 : 2.32;
  if (nap) {
    b.box(-.55,0,0,4.9,1.95,3.4,fur).box(-.66,1.94,0,3.6,.51,2.72,fur);
    b.box(-1.16,.02,1.8,3.55,.92,.76,dark).box(1,.02,1.81,1.2,.76,.72,bib);
  } else if (sit) {
    b.box(-.85,0,0,2.7,2.3,2.8,fur).box(.1,1.2,0,2.17,2.9,2.26,fur);
    b.box(1.16,1.49,0,.27,1.75,1.35,bib);
    for (const s of sides) b.box(.88,0,.78*s,.8,1.9,.7,fur).box(1.12,0,.78*s,.85,.45,.74,bib);
    b.box(-2.65,.03,.4,1.9,.68,.73,dark).box(-3.72,.12,.4,.63,.75,.72,dark);
  } else {
    b.box(-.23,1.28,0,4.85,1.97,2.2,{s:fur,b:dark}).box(-.4,3.24,0,3.74,.29,1.84,fur);
    b.box(1.84,1.37,0,.83,1.69,2.24,bib);
    if (!dog && !fox) for (const a of [-1.57,-.72]) b.box(a,2.65,0,.47,.63,2.25,dark);
    legs(b, pose, -1.93,1.45,1.56,.74,.69,fur,fox ? ink : dark);
    if (fox) {
      limb(b,-2.27,2.66,-4.96,2.3,0,1.54,1.48,fur);
      b.box(-3.67,1.42,0,1.98,.62,1.61,dark);
      for (const s of sides) b.box(x-.05,y+.11,s*1.28,1.59,.67,.36,bib);
      limb(b,-4.7,2.32,-5.93,3.18,0,1.27,1.27,ivory);
    } else {
      const wave = pose === 'walk1' ? .54 : -.24;
      limb(b,-2.34,2.5,-3.55,3.62,wave*.4,.62,.65,dark);
      b.box(-3.55,3.35,wave*.5,.65,dog ? 1.04 : 2.15,.67,dark);
      if (!dog) b.box(-3.28,5.21,wave*.5,.74,.56,.66,fur);
    }
  }
  b.box(x,y,0,2.38,2.08,2.6,fur).box(x,y+2.06,0,1.93,.25,2.18,fur);
  for (const s of sides) {
    if (dog) b.box(x-.51,y+.98,s*1.31,1.06,1.47,.48,dark);
    else b.box(x-.41,y+1.97,s*.93,.88,.87,.77,fur).box(x-.43,y+2.82,s, .54,.4,.44,fox ? ink : dark);
  }
  eyes(b,x+1.09,y+.98,1.19,nap ? .19 : .48,!dog && !fox && !n ? '#ffda75' : ink);
  const length = dog || fox ? 1.06 : .49;
  b.box(x+1.12+length/2,y+.17,0,length,.78,1.48,bib);
  b.box(x+1.18+length,y+.64,0,.34,.4,.61,dog || fox ? ink : '#d98f85');
  if (dog && !nap) b.box(x-.41,y-.26,0,1.89,.42,2.59,'#af3530').box(x+.46,y-.56,0,.39,.67,.56,'#ffcf70');
}

function deer(b, { n: stag, pose }) {
  const { b: coat, B: hoof, w, l, a } = DEER, down = pose === 'graze';
  legs(b,pose,-4,1.96,3,1.24,.83,coat,hoof);
  b.box(-1,2.83,0,8.32,3.17,3.3,coat).box(-1,5.93,0,7.42,.52,3.03,l);
  b.box(-1,3.15,0,7.68,2.47,3.67,coat);
  for (const s of sides) b.box(-3.91,2.09,s*1.41,1.71,2.04,.96,coat);
  b.box(-1,2.33,0,6.2,.73,3.7,w).box(-5.49,4.39,0,1.29,1.23,1.36,w);
  for (const s of sides) for (const [x,y] of [[-4.25,5],[-3.2,4.53],[-2,5.1]]) b.box(x,y,s*1.84,.55,.48,.09,'#dbc09b');
  const sniff = pose === 'sniff', x = down ? 5.15 : sniff ? 6.04 : 4.25, y = down ? .78 : sniff ? 3.45 : 7.54;
  limb(b,2.1,4.72,x,y+1.23,0,2.1,2.21,coat);
  b.box(x,y,0,2.73,2.25,2.38,coat).box(x+1.52,y-.22,0,1.39,1.22,1.65,w);
  b.box(x+2.13,y-.18,0,.69,.68,1.28,ink);
  eyes(b,x+1.24,y+1,1.1,.51);
  for (const s of sides) {
    b.box(x-.63,y+1.64,s*1.1,1.22,1.52,.55,DEER.e,[s*.72,0,.37]);
    if (!stag) continue;
    const z = s*.68;
    b.box(x,y+1.96,z,.49,1.78,.52,a,[s*.4,0,.23]);
    b.box(x-.41,y+3.42,z*1.9,2.58,.49,.56,a);
    for (const k of [-1,0,1]) b.box(x-.41+k,y+3.8,z*1.9,.42,k ? 1.49 : .93,.46,a,[s*.21,0,-k*.18]);
  }
}

function smallGame(b, { type, pose }) {
  const hare = type === 'hare', sit = pose === 'sit', fur = hare ? '#f3f6fb' : '#a8623a', dark = hare ? '#c3d0e4' : '#7d4528';
  const x = sit ? 1.28 : 2, y = sit ? 2.05 : 1.38;
  b.box(-.48,.56,0,sit ? 3.5 : 4.25,1.9,2.26,fur).box(-1.15,2.44,0,1.9,.44,1.82,fur);
  b.box(x,y,0,1.98,1.73,1.99,fur).box(x+1,y+.24,0,.59,.62,1.11,fur);
  b.box(x+1.31,y+.57,0,.29,.35,.42,hare ? '#aa7676' : ink);
  eyes(b,x+.87,y+.91,.91,.43);
  for (const s of sides) {
    const ear = hare ? 1.84 : .57, tilt = sit ? .24+s*.17 : .85;
    limb(b,x-.5,y+1.4,x-.5-tilt*ear,y+1.4+ear,s*.63,.59,.51,fur);
    if (hare) b.box(x-.5-tilt*ear,y+1.31+ear,s*.63,.57,.49,.55,'#4a4650');
    const dx = hare ? sit ? -.3 : .72 : (pose ? .4 : -.4)*s;
    b.box(-1.33-dx,0,s*.81,1.35,1, .77,dark).box(1.26+dx,0,s*.71,.89,.89,.6,dark);
  }
  if (hare) b.box(-2.5,1.1,0,1.29,1.27,1.14,'#fffaff');
  else {
    limb(b,-2,1.44,-3.37,2.95,0,1.06,1.19,dark);
    b.box(-3.34,2.23,0,1.38,2.19,1.39,fur).box(-2.51,3.68,0,1.44,1.2,1.31,fur);
  }
}

function bear(b, { pose }) {
  const { b: fur, B, l, m } = BEAR, rear = pose === 'rear', soak = pose === 'soak';
  const x = rear || soak ? 1.27 : 5.84, y = rear ? 9.54 : soak ? 1.41 : 5.23;
  if (rear) {
    b.box(0,1.83,0,5.2,8.31,6.46,fur).box(2.61,3.45,0,1.26,5.77,4.2,l);
    b.box(-.77,3.07,0,5.35,5.4,6.94,fur);
    for (const s of sides) b.box(0,0,s*1.94,2.95,2.96,2.24,B).box(1.44,6.43,s*3.86,3.74,2.41,2.05,fur)
      .box(3.48,6.36,s*3.86,1.48,2.07,1.86,B);
  } else if (soak) {
    b.drum(0,0,0,4.68,4.62,.32,'#9dcbd2').box(.12,.26,0,5.33,2.16,7,fur);
  } else {
    legs(b,pose,-5.54,2.94,3.35,2.17,2.05,fur,B);
    b.box(-1.4,3.14,0,13.63,4.44,5.89,fur).box(-2,7.52,0,11.42,.95,5.45,l);
    b.box(-1.2,2.45,0,10.42,4.17,6.45,fur).box(-3.44,8.42,0,6.88,.76,4.54,l);
    for (const s of sides) {
      b.box(-5.69,2.27,s*2.27,3.59,4.69,2.38,fur).box(2.62,2.39,s*2.36,3.37,4.93,2.26,fur);
      b.box(-1.6,2.34,s*3.31,4.94,1.22,.47,B);
      b.box(-4.16,6.86,s*3.28,2.91,.77,.61,l);
    }
    b.box(-8.04,5,0,1.6,1.88,1.9,B);
  }
  b.box(x,y,0,5.43,4.21,5.8,fur).box(x+2.81,y+.34,0,2.47,1.9,3.41,m);
  b.box(x+.36,y+4.06,0,3.54,.69,3.53,l);
  for (const s of sides) b.box(x+1.36,y+.53,s*2.76,1.98,1.47,.91,l);
  b.box(x+3.98,y+1.29,0,.72,1.06,1.97,ink);
  for (const s of sides) b.box(x-.94,y+3.76,s*2.12,1.45,1.36,1.37,B);
  eyes(b,x+2.53,y+2.29,2.79,.88);
}

/* ---------- the barn ---------- */
function sheep(b, { n, pose }) {
  const [wool, shade, face] = WOOL[n % WOOL.length], eat = pose === 'eat';
  legs(b,pose,-3.23,1.01,2.42,1.38,.86,face,ink);
  // A fleece built up in tufts, including the forelock and bobtail.
  b.box(-1.1,1.88,0,7.78,4.86,4.93,{s:wool,b:shade});
  for (let i=0; i<3; i++) {
    const x = -3.49+2.4*i;
    b.box(x,6.64,0,2.29,i === 1 ? 1.2 : .87,4.01,wool);
    for (const s of sides) b.box(x,2.75+i%2*.42,2.4*s,2.26,3.2,.89,{s:wool,b:shade});
  }
  b.box(-5.1,3.9,0,1.55,1.94,1.94,shade);
  const y = eat ? .43 : 3.62;
  b.box(3.4,y,0,2.69,3.08,2.69,face).box(3.04,y+2.7,0,2.51,.83,2.92,wool);
  b.box(4.74,y-.04,0,.97,1.12,1.91,ink);
  for (const s of sides) b.box(3.25,y+1.8,s*1.73,1.22,.85,1.42,face);
  eyes(b,4.68,y+1.54,1.18,.49,'#fbe0a5');
}

function cow(b, { pose }) {
  const fur = '#9a5b3a', brown = '#733f28', milk = '#f0e6d4', pink = '#e3b9a4';
  const eat = pose === 'eat', y = eat ? .76 : 5.54;
  legs(b,pose,-5,2.73,3.35,1.89,1.19,fur,ink);
  b.box(-1,3.46,0,11.18,4.87,5.42,{s:fur,b:brown}).box(-1,8.29,0,10.14,.7,4.32,fur);
  b.box(-1,2.95,0,9.86,1,4.68,brown).box(-4.29,8.27,0,1.74,.74,4.36,milk);
  b.box(-4.04,2.15,0,2.14,1.08,2.3,pink);
  b.box(-6.76,2.03,0,.61,5.67,.64,brown).box(-6.88,1.3,0,.98,1.7,1.01,ink);
  for (const s of sides) {
    b.box(-3.89,5.1,s*2.72,3,2.4,.07,milk).box(-3.64,7.48,s*2.72,1.92,1,.07,milk);
    b.box(.58,3.09,s*2.72,2.2,2.9,.07,milk).box(1.5,5.39,s*2.72,1.56,1.46,.11,milk);
    b.box(5.32,y+2.43,s*2.37,1.34,.79,1.69,brown);
    b.box(5.09,y+3.17,s*1.31,.75,1.67,.77,ivory,[s*.46,0,.2]);
  }
  limb(b,3,6.28,5.64,y+1.65,0,3.12,3.19,fur);
  b.box(5.66,y,0,3.63,3.7,3.98,fur).box(7.42,y-.56,0,2.07,1.92,3.92,pink);
  b.box(7.49,y+1.32,0,.12,2.01,1.01,milk);
  for (const s of sides) b.box(8.45,y+.19,s*.95,.17,.54,.56,brown);
  eyes(b,7.37,y+1.77,1.8,.6);
}

function goat(b, { pose }) {
  const fur = '#d2b07a', dark = '#a98552', y = pose === 'eat' ? .85 : 5.31;
  legs(b,pose,-3.33,1.57,3.31,1.1,.86,fur,ink);
  b.box(-.87,3,0,7.23,3.07,3.17,{s:fur,b:dark}).box(-.86,2.82,0,5.54,.61,2.83,dark);
  limb(b,-3.97,5.38,-5.29,6.48,0,.87,1,dark);
  limb(b,1.75,4.5,3.82,y+1.2,0,1.95,2.07,fur);
  b.box(3.99,y,0,2.65,2.42,2.61,fur).box(5.42,y,0,.91,.95,1.93,dark);
  b.box(5.81,y+.4,0,.37,.51,1.4,ink).box(5,y-(y<1 ? .75 : 1.59),0,.81,y<1 ? .85 : 1.66,1.12,ivory);
  for (const s of sides) {
    limb(b,3.91,y+2.13,2.7,y+3.98,s*.78,.56,.53,ivory);
    b.box(3.52,y+1.59,s*1.52,1.11,.56,1.1,dark);
  }
  eyes(b,5.21,y+1.21,1.23,.5);
}

function equine(b, { type, pose, n }) {
  const horse = type === 'horse', eats = pose === 'eat';
  const [coat, dark, mane] = horse ? COATS[n % COATS.length] : ['#8f8b90','#6e6a72','#3d383f'];
  const length = horse ? 11.36 : 8.91, x = horse ? 5.69 : 4.21, y = eats ? .99 : horse ? 9.04 : 7.04;
  legs(b,pose,-length*.44,length*.35,4.45,horse ? 1.61 : 1.36,horse ? 1.25 : 1.04,coat,ink);
  b.box(-.62,4,0,length,horse ? 4.15 : 3.31,horse ? 4.48 : 3.89,{s:coat,b:dark});
  for (const s of sides) {
    b.box(-length*.44,3.37,s*(horse ? 1.7 : 1.48),2.55,2.96,1.24,coat);
    b.box(length*.34,3.49,s*(horse ? 1.62 : 1.43),1.86,2.39,1.19,coat);
    b.box(x+3.12,y-.42,s*1.09,.39,.36,.26,ink);
  }
  b.box(-.66,horse ? 8.06 : 7.26,0,length*.82,.47,horse ? 3.75 : 3.27,coat);
  b.box(-.81,3.81,0,length*.76,.64,horse ? 4.5 : 3.92,horse ? dark : ivory);
  limb(b,-length*.5,7,-length*.61,5,0,horse ? 1.79 : .77,horse ? 1.69 : .84,mane);
  b.box(-length*.61,1.82,0,horse ? 1.74 : .85,3.51,horse ? 1.86 : 1,mane);
  limb(b,x-2.55,5.7,x,y+1.43,0,2.74,2.84,coat);
  limb(b,x-3.46,7.09,x-1.37,y+2.36,0,1.06,1.37,mane);
  b.box(x,y,0,3.17,2.85,2.83,coat);
  limb(b,x+.61,y+1.3,x+2.88,y-.11,0,1.75,2.31,horse ? coat : ivory);
  b.box(x+2.73,y-.67,0,1.47,1.38,2.18,horse ? dark : ivory);
  for (const s of sides) {
    b.box(x-.52,y+2.46,s*.84,.88,horse ? 1.48 : 2.76,.64,dark,[s*.26,0,.16]);
    b.box(x+3.43,y+.03,s*.71,.24,.36,.4,ink);
  }
  eyes(b,x+1.47,y+1.38,1.32,.52);
  if (horse) {
    b.box(-.5,3.85,0,1.1,4.46,4.66,'#39292b').box(-.5,8.29,0,2.23,.53,4.99,'#a8443f');
    limb(b,4.51,5.73,2.54,9,0,.85,3.57,'#a8443f');
    for (const s of sides) b.box(3.87,7.21,s*2.27,.89,.84,.36,'#efbd52');
    b.box(x+2.36,y-.42,0,.46,1.94,2.49,'#573837');
  }
}

function hen(b, { n, pose }) {
  const [fur, dark, tail] = FEATHERS[n % FEATHERS.length], cock = !n, eat = pose === 'eat';
  const red = '#c2403a', gold = '#e0a040', y = eat ? .5 : cock ? 3.25 : 2.18;
  b.box(-.2,1.05,0,3.14,cock ? 2.54 : 1.83,2.46,fur);
  for (const s of sides) {
    const x = (pose === 'walk1' ? -.4 : .32)*s;
    b.box(x,0,s*.53,.38,1.18,.36,gold).box(x+.15,0,s*.53,.84,.27,.4,gold);
    b.box(-.45,1.35,s*1.26,1.92,1.16,.41,dark);
    limb(b,-1.1,1.62,-2.64,cock ? 4.61 : 2.91,s*.54,.86,.76,tail);
  }
  if (cock) limb(b,1,1.87,1.51,y+.8,0,1.23,1.38,fur);
  b.box(1.53,y,0,1.55,1.55,1.71,fur).box(2.49,y+.16,0,.76,.57,.69,gold);
  b.box(1.56,y+1.53,0,1.27,cock ? .88 : .53,.76,red);
  if (cock) b.box(2.05,y-.56,0,.54,.83,.72,red);
  eyes(b,2.14,y+.83,.79,.36);
}

function bird(b, { type, pose }) {
  const red = type === 'cardinal', peck = pose === 'peck', fly = pose === 'up' || pose === 'down';
  const coat = red ? '#c03933' : '#e3c552', wing = red ? '#912739' : '#6c84a6', y = peck ? .08 : 1.22;
  b.box(-.23,.38,0,2.02,1.48,1.53,coat).box(-1.46,.74,0,1.47,.43,.87,wing);
  b.box(.78,y,0,1.36,1.12,1.39,red ? coat : ivory).box(.76,y+.89,0,1.42,.49,1.44,red ? coat : '#262a36');
  if (red) b.box(.52,y+1.36,0,.69,.5,.86,coat);
  b.box(1.63,y+.35,0,.61,.41,.47,red ? '#f29036' : ink);
  eyes(b,1.36,y+.64,.66,.31);
  for (const s of sides) {
    if (!fly) b.box(-.44,.83,s*.78,1.53,.81,.3,wing).box(0,0,s*.41,.29,.48,.19,ink);
    else b.box(-.29,1.17,s*.52,1.39,2.09,.41,wing,[s*(pose === 'up' ? .87 : 2.27),0,0]);
  }
}

const shapes = { dog: pet, cat: pet, fox: pet, deer, hare: smallGame, squirrel: smallGame, bear,
  sheep, goat, cow, donkey: equine, horse: equine, hen, cardinal: bird, tit: bird };
const poses = new Map();
export function animalGeometry(frame) {
  let geo = poses.get(frame.key);
  if (!geo) {
    const b = parts();
    shapes[frame.type](b, frame);
    geo = b.geometry();
    poses.set(frame.key, geo);
  }
  return geo;
}
