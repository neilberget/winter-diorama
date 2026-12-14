// Four stitches to one world pixel. Cache by the map frame, which already encodes
// direction, trade, clothing, animation and whatever is being carried.
import { mk, sprite, R } from '../util.js';
import { outfit, TRADES, person } from '../sprites.js';
import { pixels } from './kit.js';

const pictures = new WeakMap();
const ink = '#342238', boot = '#55303b';
function tint(hex, amount) {
  const channels = hex.slice(1).match(/../g).map(h => parseInt(h, 16));
  return 'rgb(' + channels.map(v => Math.round(v * (1 - Math.abs(amount)) + Math.max(0, amount) * 255)).join() + ')';
}

const cap = [
  '.....WWo..........',
  '....WWWWo.........',
  '....WWWWoo........',
  '.....WWoo.........',
  '.....oooollw......',
  '....H++llllHHw....',
  '...H++lllllHHHw...',
  '..H++lllllHHHHHw..',
  '.H++lllllHHHHHHHw.',
  '.HlllllllHHHHHwww.',
  'llllllllllllllllww',
  'llHlHlHlHwHwHwHwww',
  'llHlHlHlHwHwHwHwww',
  'wwwwwwwwwwwwwwwwww'
];
const faces = {
  front: [
    '.hhhhFFFFFFFFhFfhh',
    '.ghFFFFFFFFFFFFfgh',
    'FhhFFFiFFFFFiFFfhh',
    'fffFFFiFFFFFiFFfff',
    'fffFppFFFuFFppFfff',
    '.hhfFFFFaaFFFFffh.'
  ],
  side: [
    '.hhhhhhhhFFFFFhfh.',
    '.hggghhhhFFFFFFfh.',
    '.hhhhfhhFFFFFiFFF.',
    '.hhhfffhFFFFFiFFFu',
    '.hghhffhFFFppFFFf.',
    '..hhhhhhfFFFFFFf..'
  ],
  back: [
    '.hhggghhhghhhhhh..',
    '.hggghhhghhhghhhh.',
    'fhhghhhhghhhhhhhhf',
    'ffhhhhhhhhhhhhhhff',
    'ffhghhhghhhhhhhhff',
    '.hhhahhhhaahhaahh.'
  ]
};
const scarf = [
  'ssssssssssssSSSr',
  'SssssssSSSSSSSSr',
  'SSSSSSSSSSSSSSSr',
  'rrrrrrrrrrrrrrrr',
  'rrrrrrrrrrrrrrrr'
];
// Deep folds, the wool itself and the warm edge turned towards the light.
const wool = {
  '#a8443f': ['#711f3c','#b23541','#ec5340','#ff935b'],
  '#3d7f86': ['#1d505f','#31858b','#64c3c0','#c7f6df'],
  '#c99a45': ['#75313a','#b2542e','#e89533','#ffbe49']
};
const ramp = hex => wool[hex] || [tint(hex,-.52), tint(hex,-.25), hex, tint(hex,.32)];

export function figure(e, pose, dir, img) {
  const cached = pictures.get(img);
  if (cached) return cached;
  const { who, kid, trade, held, frame } = e;
  const c = mk(68,68), g = c.getContext('2d'), o = outfit(who,trade);
  const job = !kid && TRADES[trade];
  const [w,H,l,shine] = o.H === '#a8443f' ? wool[o.H] : [tint(o.H,-.38),o.H,tint(o.H,.22),tint(o.H,.47)];
  const [edge,fold,main,high] = ramp(o.J);
  const [deep,teal,aqua] = o.S === '#3d7f86' ? wool[o.S] : [tint(o.S,-.34),o.S,tint(o.S,.32)];
  const pal = { ...o, w,H,l,'+':shine, i:ink, W:'#ffefd1', o:'#d9b893', g:tint(o.h,.32),
    u:tint(o.f,-.13), p:'#f38266', a:'#963d39', r:deep, S:teal, s:aqua };
  const box = (x,y,width,height,col) => R(g,x,y,width,height,col);
  const stamp = (rows,x,y) => g.drawImage(sprite(rows,pal),x,y);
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

  // Boots stay planted while the upper body bobs.
  for (const s of [-1,1]) {
    const spread = pose === 'skate' && frame ? 6 : 3.5;
    const x = side ? s * (stride ? stride * 4 : 1) - 2 : s*spread - 2.5;
    const y = stride === s ? -2 : 0, toe = side || s > 0 ? 1 : -1;
    box(x,hem-3,5,y-hem+2,'#242640');
    box(x+1,hem-3,2,y-hem,'#433a55');
    box(x,y-5,5,1,fold);
    box(x,y-4,5,4,boot);
    box(x+toe,y-2,5,2,boot);
    box(x+(toe<0?-1:0),y-3,5,1,'#8d4944');
    box(x+(toe>0?1:0),y-3,2,1,'#b87154');
    box(x+(toe<0?-1:0),y-1,6,1,ink);
    if (pose === 'skate') box(x-1,y,7,1,'#d7efff');
  }

  g.translate(0, hem + (stride === 1 ? -1 : 0));
  const neck = kid ? -10 : -12;
  const lamp = held === 'lantern' && !ski && !acting && !fallen && !raised;
  const sleeve = (x,y) => {
    box(x+1,y,4,10,edge);
    box(x,y+1,4,8,fold);
    box(x,y+1,3,7,main);
    box(x+1,y+1,2,4,high);
    box(x,y+7,4,1,'#ffd67b');
    box(x,y+8,5,3,ink);
    box(x+1,y+8,3,2,'#8d4944');
    box(x+1,y+10,3,2,boot);
  };
  if (side && !lamp) sleeve(stride*3,neck+2);
  box(-7,neck+3,14,-neck-2,edge);
  box(-7,neck+3,13,-neck-3,fold);
  box(-6,neck+3,11,-neck-4,main);
  box(-6,neck+3,7,-neck-5,high);
  box(-6,-2,12,1,'#ffd67b');
  if (!back) {
    const seam = side ? 4 : 0;
    box(seam,neck+4,1,-neck-6,fold);
    for (let y=neck+5; y < -2; y+=3) {
      box(seam,y,2,2,edge);
      box(seam,y,1,1,'#ffefd1');
    }
    if (!side) for (const x of [-6,3]) {
      box(x,-5,3,1,fold);
      box(x,-6,3,1,'#ffd67b');
    }
    if (job?.apron) { box(side ? 3 : -4,neck+5,side ? 3 : 8, -neck-6,job.apron); box(0,neck+3,3,4,job.apron); }
    if (job?.badge) box(3,neck+4,2,2,job.badge);
  } else { box(-4,neck+4,8,1,fold); box(-3,neck+5,6,1,high); }
  if (!side && !raised) {
    sleeve(-10,neck+3+stride);
    if (!lamp) sleeve(5,neck+3-stride);
  }
  if (side && !acting) sleeve(-3-stride*3,neck+2);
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
  // The scarf moves with the stride but stays tied under the chin.
  for (let i=0; i<9; i++) {
    const x = back ? 3 : (side ? -8 : -4) - Math.floor(i*(side && stride ? .9 : .6));
    const y = neck+1 + (side ? Math.floor(i*.42) : i);
    box(x,y,4,1,deep);
    box(x,y,3,1,i===7 ? '#c7f6df' : teal);
    if (i<6) box(x,y,1,1,aqua);
  }
  g.translate(bent ? 5 : 0, neck + (bent ? 4 : 0));
  stamp(faces[side || bent ? 'side' : back ? 'back' : 'front'], -9,-7);
  stamp(cap,-9,-21);
  stamp(scarf,-8,-1);

  if (lamp) {
    // Raise the lantern by its handle, clear of the feet and the swinging arm.
    const x = side ? 10 : 14, y = 8 + stride;
    box(6,3,4,y-2,fold); box(7,4,3,y-4,main);
    box(x-6,y-4,6,4,edge); box(x-6,y-5,5,4,main);
    box(x-6,y-5,4,1,high); box(x-5,y-5,1,4,'#ffd67b');
    box(x-4,y-4,4,4,boot); box(x-3,y-4,3,1,'#8d4944'); box(x-1,y-3,2,3,ink);
    box(x-2,y-1,1,3,ink); box(x+2,y-1,1,3,ink); box(x-1,y-2,3,1,ink);
    box(x-3,y+1,7,7,ink); box(x-2,y+2,5,5,'#f9822a');
    box(x-1,y+2,3,4,'#ffda69'); box(x,y+3,2,3,'#fffee5');
    box(x-2,y,5,1,boot); box(x-2,y+7,4,1,'#8d4944');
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

// A tiny eye, muzzle and collar on the village pets. The map animation
// supplies the ears, paws and tail, including the direction of each frame.
export function pet(e) {
  const { img } = e, dog = e.c?.dog === e;
  if (!dog && e.c?.cat !== e) return null;
  if (img.height === 4) return null;  // curled up
  if (pictures.has(img)) return pictures.get(img);
  const c = mk(img.width*2, img.height*2), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img,0,0,c.width,c.height);
  if (e.dir < 0) { g.translate(c.width,0); g.scale(-1,1); }
  if (dog) {
    R(g,c.width-4,3,1,1,'#191726');
    R(g,c.width-8,5,4,1,'#aa3d37');
    R(g,c.width-5,6,1,1,'#ffcf70');
  } else {
    const sit = img.width === 6, x = sit ? 0 : 10, y = sit ? 2 : 4;
    const eye = e.kind % 5 === 0 ? '#ffe698' : '#261f2f';
    R(g,x+1,y+1,1,1,eye);
    R(g,x+4,y+1,1,1,eye);
    R(g,x+2,y+2,2,1,'#bf7274');
  }
  pictures.set(img,c);
  return c;
}
