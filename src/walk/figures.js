// Four stitches to a world unit. Keep the same clothes, trade, walking frames and foot
// anchor as the little figures seen from above. The pictures are shared between villagers.
import { mk, flip, sprite, R } from '../util.js';
import { outfit, TRADES, CATS, DOGS, FOXI, dog as dogSprite, cat as catSprite } from '../sprites.js';
import { pixels } from './kit.js';

const pictures = new WeakMap();
const ink = '#241f35', boot = '#423449';
function tint(hex, amount) {
  const channels = hex.slice(1).match(/../g).map(h => parseInt(h, 16));
  return 'rgb(' + channels.map(v => Math.round(v * (1 - Math.abs(amount)) + Math.max(0, amount) * 255)).join() + ')';
}

const cap = [
  '......+++.......',
  '.....+WWWo......',
  '.....+WWoo......',
  '......ooo.......',
  '.....llllHh.....',
  '...lllHHHHhhh...',
  '..llHHHHHHHHhh..',
  '.llHHHHHHHHHhhh.',
  '.lHHlHHHHHHHhhh.',
  '.lHHHHHHHHHHhhh.',
  'hlllllllllHHHHhh',
  'lHHlHHlHHlHHHhhh',
  'hHHhHHhHHhHHhhhh',
  '.dddddddddddddd.'
];
const faces = {
  front: [
    '.ahhhhhhhhhhhha.',
    '.ahaaahaaaahhaa.',
    '.aaaFFFFFFFFhaa.',
    '.aaFFkFFFFkFFaa.',
    'ffaFFkFFFFkFFaff',
    '.faFppFFFFppFaf.',
    '..afFFFFFFFFfa..',
    '....ffFFFFff....'
  ],
  side: [
    '.ahhhhhhhhhhhha.',
    '.ahhhhaaaahhaaa.',
    '.ahhaahhFFFFFa..',
    '.ahaaffhFFFkFF..',
    '.ahhfffaFFFkFFf.',
    '.aahaaffFFppFf..',
    '..aahaaffFFFFf..',
    '....aaafffff....'
  ],
  back: [
    '.ahhhhhhhhhhhha.',
    '.ahaahhaahhahha.',
    '.ahahhaahhhahha.',
    '.ahahhhhhahhhaa.',
    'ffahhhaahhhhaaff',
    '.faahhahhaahaaf.',
    '..aaaahhaahaa...',
    '...a.a.aaa.a....'
  ]
};
const coat = [
  '....DDDDDDDD....',
  '...DjjjjjjjjD...',
  '..D+JJJJJJJjjD..',
  '..D+JJJJJJJjjD..',
  '..DlJJJJJJJjjD..',
  '..DlJJJJJJJjjD..',
  '..DlJJJJJJJjjD..',
  '.DllJJJJJJJjjjD.',
  '.DlJJJJJJJJjjjD.',
  '.DjjjjjjjjjjjjD.',
  '..DDDDDDDDDDDD..'
];
const scarf = [
  '.dssssssssssssd.',
  'dSSSSSSSSSSSSSSd',
  'dSSSSSSSSSssSSSd',
  '.dssssssSSSSssd.',
  '..dddddddddddd..'
];

// 'img' is the corresponding 17x17 pose. Use its identity for the cache, and keep
// unusual carried objects exactly as drawn in the shared prop catalogue.
export function figure(e, pose, dir, img, person) {
  const cached = pictures.get(img);
  if (cached) return cached;
  const { who, kid, trade, held, frame } = e;
  const c = mk(68, 68), g = c.getContext('2d'), o = outfit(who, trade);
  const job = !kid && TRADES[trade];
  const pal = { ...o, k: ink, p: '#cc7766', a: tint(o.h,-.28), W: '#ffefd5', '+': '#fff9ee' };
  const box = (x,y,w,h,col) => R(g, x, y, w, h, col);
  const stamp = (rows,x,y,p) => g.drawImage(sprite(rows, { ...pal, ...p }), x, y);
  const ski = pose.startsWith('ski'), base = ski ? pose.slice(3) : pose;
  const acting = pose === 'chop' || pose === 'throw' || pose === 'scoop';
  const side = base === 'side' || acting, back = base === 'back' || base === 'upback', sit = pose === 'sit';
  const raised = pose === 'up' || pose === 'upback', bent = pose === 'bend' || (pose === 'scoop' && !frame);
  const fallen = pose === 'lie';
  const stride = frame === 2 || raised || sit || bent || fallen || acting || ski ? 0 : frame ? 1 : -1;
  const hem = sit ? 0 : kid ? -7 : -9;
  g.translate(32,60);
  if (dir < 0) g.scale(-1,1);
  if (fallen) {
    g.translate(-20,-11);
    g.rotate(Math.PI/2);
  }

  // Keep the blades and runners at the foot anchor even as the body bobs.
  if (ski && side) {
    box(-18,-1,37,2,'#a8443f'); box(17,-2,4,2,'#c96f48'); box(20,-4,2,3,'#f4be75');
  }
  if (ski && !side) for (const s of [-1,1]) {
    const y = (frame ? 1 : -1) * s;
    box(s*3-2,-3+y,4,8,'#a8443f'); box(s*3-1,2+y,2,3,'#f4be75');
  }

  // Boots with turned-up cuffs. The far leg disappears behind the near one in profile.
  for (const s of [-1,1]) {
    const spread = pose === 'skate' && frame ? 6 : 3;
    const x = side ? s * (stride ? stride * 4 : 1) - 2 : s * spread - 2;
    const y = stride === s ? -2 : 0, toe = side || s > 0 ? 1 : -1;
    box(x,hem-2,4,y-hem+1,'#33354f');
    box(x+1,hem-2,1,y-hem,'#525677');
    box(x-1,y-4,6,1,'#92674b');
    box(x,y-3,4,3,boot);
    box(x+toe*2,y-2,4,2,boot);
    box(x+toe,y-1,6,1,ink);
    if (pose === 'skate') box(x-1,y,7,1,'#d7efff');
  }
  g.translate(0, hem + (stride === 1 ? -1 : 0));
  const j = tint(o.J,.24), shadow = tint(o.j,-.27), red = tint(o.S,-.32);
  const sleeve = (x,y) => {
    box(x,y,5,7,shadow); box(x+1,y,3,6,o.J); box(x+1,y+1,1,4,j);
    box(x,y+5,5,1,o.j); box(x,y+6,5,3,boot); box(x+1,y+9,3,1,ink);
    box(x+1,y+6,3,1,'#a6795a');
  };
  if (side) sleeve(stride*3,-10);
  stamp(kid ? coat : [...coat.slice(0,7), coat[5], coat[6], ...coat.slice(7)], -8, kid ? -11 : -13,
    { D: shadow, l: j, '+': tint(o.J,.37) });
  const neck = kid ? -11 : -13;
  if (!back) {
    const seam = side ? 4 : 0;
    box(seam,neck+3,1,-neck-5,o.j);
    for (let y = neck+4; y < -2; y += 3) box(seam,y,1,1,'#ffd18a');
    if (!side) for (const x of [-5,2]) box(x,-5,3,1,shadow);
    if (job?.apron) { box(side ? 3 : -4,neck+5,side ? 3 : 8, -neck-6,job.apron); box(0,neck+3,3,4,job.apron); }
    if (job?.badge) box(3,neck+4,2,2,job.badge);
  } else { box(-4,neck+4,8,1,o.j); box(-3,neck+5,6,1,j); }
  if (!side && !raised) { sleeve(-10,neck+1+stride); sleeve(5,neck+1-stride); }
  if (side && !acting) sleeve(-3-stride*3,neck+1);
  if (ski) {
    if (side) {
      for (let i=0; i<16; i++) box(2 + (frame ? 1 : -1) * (i >> 1),i-15,2,1,ink);
      box(-1,-15,5,4,boot);
    } else for (const x of [-10,8]) box(x,neck+7,2,16,ink);
  }
  if (acting) {
    // The mitten follows the handle between its two key frames.
    const down = pose === 'scoop' ? !frame : !!frame;
    const x = down ? 12 : pose === 'throw' ? -12 : 9;
    const y = neck + (down ? 6 : -4);
    for (let i=0; i<10; i++) box(Math.round(i*x/10)-2,neck+2+Math.round((y-neck-2)*i/10),5,5,o.J);
    box(x-2,y,5,5,boot);
    if (pose === 'throw') {
      if (!frame) { box(x-2,y-5,5,5,'#cee1fa'); box(x-1,y-6,4,4,'#fff'); }
    } else {
      const tip = down ? -hem-7 : y-15;
      for (let i=0; i<=12; i++) box(x + i, y + Math.round((tip+2-y)*i/12), 2, 3, '#976640');
      box(x+9,tip,8,7,'#9aabc5'); box(x+9,tip,8,2,'#e9f3ff');
      if (pose === 'chop') box(x+8,tip+5,10,2,'#53607b');
    }
  }
  if (raised) for (const x of [-11,7]) {
    box(x,neck-3,4,9,o.j); box(x+1,neck-3,2,8,o.J); box(x,neck-6,4,4,boot);
  }
  // The free end of the scarf falls over the coat, or streams behind a running child.
  const tail = back ? 4 : side ? -9 : -5;
  for (let y = 0; y < 8; y++) {
    const x = tail + (side || stride ? Math.floor((side ? -1 : stride) * y * .62) : 0);
    box(x,neck+y,4,1,red); box(x,neck+y,3,1,y === 5 ? '#f5ca92' : o.S);
  }
  g.translate(bent ? 5 : 0, neck + (bent ? 4 : 0));
  stamp(faces[side || bent ? 'side' : back ? 'back' : 'front'], -8,-8);
  stamp(cap,-8,-21,{ H: o.H, h: tint(o.H,-.17), d: tint(o.H,-.38), l: tint(o.H,.29), o: '#baa892' });
  stamp(scarf,-8,-2,{ s: tint(o.S,.21), d: red });

  if (held === 'lantern' && !ski && !acting && !fallen) {
    const x = side ? 6 : 9;
    box(x,3,1,4,ink); box(x+4,3,1,4,ink); box(x+1,2,3,1,ink);
    box(x-1,6,7,7,ink); box(x,7,5,5,'#ed923c'); box(x+1,7,3,4,'#fff1ad'); box(x+2,8,1,3,'#ffffff');
    box(x,13,5,1,'#96664b');
  } else if (held && !ski && !acting && !fallen) {
    // The difference between the loaded and empty hands gives the prop alone.
    g.resetTransform();
    const empty = pixels(person(who,kid,pose,frame,dir,null,trade)), loaded = pixels(img);
    for (let y = 0; y < 17; y++) for (let x = 0; x < 17; x++) {
      const col = loaded.at(x,y);
      if (col && col !== empty.at(x,y)) box(x*4,y*4,4,4,col);
    }
  }
  pictures.set(img,c);
  return c;
}

// A profile for each of the pets seen at street level. Their original frame identifies
// the gait, so their paws still move in time with the tracks drawn on the snow.
const heads = {
  cat: [
    '.D......D.',
    '.Dh....hD.',
    '.DdhhhdhD.',
    '.Dddddddd.',
    '.DddddGkd.',
    '.DDddddddk',
    '..DDddwww.',
    '...DDddw..'
  ],
  dog: [
    '..D.......',
    '.DDhhhhh..',
    '.DDdddddd.',
    'DDDDdddkk.',
    'DDDDdddkdw.k',
    '.DDDdddwwwkk',
    '..Ddddwwwww.',
    '...ddwwwwD..',
    '...rrrrrr...'
  ],
  fox: [
    'k......k....',
    'Dk....Dk....',
    'DdhhhhdD....',
    'Dddddddd....',
    'Ddddddkk....',
    'Dddddddddd.k',
    '.Dddwwwwwwkk',
    '..Dwwwwwww..'
  ]
};
export function pet(e) {
  const { img, kind } = e;
  const cached = pictures.get(img);
  if (cached) return cached;
  const fox = FOXI.includes(img), dog = e.c?.dog === e;
  if (!dog && !fox && e.c?.cat !== e) return null;
  const type = dog ? 'dog' : fox ? 'fox' : 'cat';
  const [d, D, w = '#e6d6b7'] = dog ? DOGS[kind % DOGS.length] : fox ? ['#dc7937','#903c2b'] : CATS[kind % CATS.length];
  const f = dog ? dogSprite : catSprite;
  const sitting = !fox && img.height === 6 && img.width < 8, curled = img.height === 4;
  const kick = !fox && img === f(kind, 'walk1', e.dir);
  const c = mk(img.width*4, img.height*4), g = c.getContext('2d');
  const pal = { d, D, w, h: tint(d,.24), G: '#ffca66', k: '#171625', r: '#b64541' };
  const box = (x,y,b,h,color) => R(g,x,y,b,h,pal[color]);
  g.translate(0,c.height);
  if (sitting) {
    box(1,-4,13,3,'D'); box(0,-6,3,3,'d');
    box(6,-10,12,9,'D'); box(7,-11,10,8,'d');
    box(10,-16,10,13,'d'); box(11,-15,2,6,'h');
    box(17,-14,4,8,'w'); box(13,-7,2,6,'D');
    box(8,-2,6,2,'D'); box(16,-2,6,2,'w');
  } else {
    const y = curled ? -9 : -12;
    box(6,y,c.width-14,8,'D'); box(7,y-1,c.width-16,7,'d');
    box(9,y-1,c.width-19,1,'h'); box(c.width-14,y+4,6,4,'w');
    if (curled) {
      box(3,-6,c.width-13,5,'d'); box(6,-3,c.width-14,3,'D');
    } else {
      for (const x of [7,c.width-15]) {
        box(x+(kick ? 4 : 0),-7,3,7,'D');
        box(x+(kick ? 0 : 4),-6,3,5,'d'); box(x+(kick ? 0 : 4),-2,4,2,fox ? 'k' : 'w');
      }
      for (let k=0; k<7; k++) {
        box(7-k,y-k-(dog ? 0 : 1),2,fox ? 7 : 4,'D');
        box(7-k,y-k,2,fox ? 5 : 2,fox && k>4 ? 'w' : 'd');
      }
    }
  }
  g.drawImage(sprite(heads[type],pal), c.width - heads[type][5].length, curled ? -11 : sitting ? -23 : -19);
  const out = (fox ? FOXI[1] === img : e.dir < 0) ? flip(c) : c;
  pictures.set(img,out);
  return out;
}
