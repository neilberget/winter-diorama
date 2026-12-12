// Projecting sills and frames catch the light from the window and cast small shadows
// on the wall. Batch all the trim of a building, including the dropped snow at its eaves.
import { THREE, parts, VERTEX, tex } from './kit.js';
import { hash2, mk, R } from '../util.js';

const glass = new Map();
export function windowLight(w, h, flat = false) {
  const key = w + ':' + h + ':' + flat;
  if (glass.has(key)) return glass.get(key);
  const W = w * 4, H = h * 4, c = mk(W,H), g = c.getContext('2d');
  const shades = ['#b75a31','#d57939','#ea9846','#f8b255','#ffc669','#ffda81','#ffe898','#fff1b7'];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const hot = 1 - Math.hypot((x/W - .45)*1.18, (y/H - .60)*.88);
    const k = Math.floor(8*hot + hash2(x,y)*.9);
    R(g,x,y,1,1,shades[Math.min(7,k)]);
  }
  // Gathered curtains, a bit of reflected light along the edge of each pane.
  for (let y = 0; y < H; y++) {
    const n = Math.round(W * (.035 + .14 * Math.max(0, 1 - y / H * 1.65)));
    for (const x of [0, W-n]) {
      R(g,x,y,n,1,'#ad5636');
      R(g,x+1,y,Math.max(0,n-2),1,'#de7938');
    }
  }
  R(g,0,0,W,1,'#8c482d');
  R(g,1,H-2,W-2,2,'#e89041');
  if (flat && w >= 4) {
    R(g, W/2-1, 0, 2, H, '#714137');
    R(g, 0, Math.floor(H*.4), W, 2, '#714137');
  }
  const map = tex(c);
  glass.set(key,map);
  return map;
}

export function sash(b, x, y, z, w, h, wood) {
  // Origin at the bottom left of the opening. The overlay of lit glass lies at z + .12.
  const cx = x + w/2, dark = '#49303a', edge = '#82604b';
  const bar = (u,v,width,height,d,c) => b.box(u,v,z+d/2,width,height,d,c);
  bar(cx,y,w,h,.05,'#394760');
  bar(cx,y+h*.58,w,h*.42,.06,'#546984');
  bar(cx,y+h-.55,w,.55,.07,'#27324a');
  for (let i = 0; i < 3; i++) bar(x+w*.27-i*.35,y+h*.73-i*.33,w*.18,.33,.08,'#899cb6');
  for (const u of [x-.42,x+w+.42]) {
    bar(u,y-.65,.85,h+1.4,.76,wood);
    bar(u+.28,y-.55,.22,h+1.2,.79,edge);
  }
  bar(cx,y+h,w+2.3,.86,1.05,{ s: dark, t: wood, e: wood });
  bar(cx,y+h+.6,w+2.5,.24,1.12,edge);
  bar(cx,y-.72,w+1.8,.72,.85,wood);
  if (w >= 4) {
    bar(cx,y,.46,h,.44,dark);
    bar(cx,y+h*.61,w,.42,.42,dark);
    bar(cx-.14,y,.13,h,.47,edge);
  }
  bar(cx,y-1.56,w+2.9,.84,1.6,{ s: dark, e: wood });
  bar(cx,y-1.22,w+3.2,.6,1.72,{ s: '#bdcde3', e: '#d7e3f4', t: '#f6faff' });
  bar(cx-.55,y-.64,w+1.2,.22,1.38,'#ebf4ff');
}

// Iron straps, brass latch and a deep lintel. Leave the painted door itself visible.
export function doorway(b, sheet, frame, z = 0) {
  const [u, v, w, h] = sheet.doorAt;
  const x = u - sheet.ax, y = sheet.ay - v - h, iron = '#382e38';
  for (const side of [x-.56, x+w+.56]) {
    b.box(side, y, z+.43, 1, h, .9, frame);
    b.box(side-.32, y, z+.87, .24, h, .14, '#856349');
  }
  b.box(x+w/2, y+h, z+.58, w+3, 1.15, 1.3, { s: iron, e: frame, t: '#bda786' });
  for (const dy of [2, h-3]) {
    b.box(x+.9, y+dy, z+.15, 2.5, .45, .44, iron);
    b.box(x+1.76, y+dy+.1, z+.4, .32, .26, .15, '#b18450');
  }
  b.box(x+w-1.5, y+h/2-2.6, z+.2, .9, 2, .45, iron);
  b.ball(x+w-1.5, y+h/2-1.1, z+.56, .53, '#dba458', null, 7);
}

export function eave(b, x0, x1, y, z) {
  for (let x = x0 + 1; x < x1-1; x += 2) {
    const n = hash2(x*7, y*3);
    if (n < .45) continue;
    const drop = .26 + n * .72;
    b.box(x,y-drop,z,2.1,drop+.68,.75,{ t:'#f8fbff', s:'#cad9ed', e:'#e2eafa' });
    if (n < .74) continue;
    const length = .65 + hash2(x,7) * 2.9;
    b.box(x-.3,y-drop-length,z,.37,length,.37,'#bfcee6');
    b.box(x-.37,y-drop-length-.5,z,.18,length+.5,.4,'#ecf6ff');
    b.box(x+.41,y-drop-length*.47,z,.23,length*.47,.38,'#dfedff');
  }
}

export function trim(b) {
  return new THREE.Mesh(b.geometry(), VERTEX);
}
