// Snow-covered evergreen boughs. Each spray bends down its length and folds
// across the spine. The gaps between the needles come from the pixel art.
import { THREE } from './kit.js';
import { rng } from '../util.js';
import { softShade } from './finish.js';

const W = 512, H = 64, COUNT = 8, TILE = W / COUNT;
const pine = ['#142836', '#203e40', '#245649', '#44835d'];
const snow = ['#7596ad', '#a8c5da', '#d4e5f2', '#f7fbfa'];
const materials = new Map();

// A strip of eight 48 x 36 sprays with room between them for mipmaps.
// Paint palette indices first, with zero reserved for transparent pixels.
function needles({ greens, snow: cover }) {
  const key = (greens || pine).join() + ':' + cover;
  if (materials.has(key)) return materials.get(key);
  const rand = rng(92734), pixels = new Uint8Array(W * H);
  const tips = [[23,30], [13,28], [34,27], [6,23], [40,22], [8,16], [38,16], [15,10], [30,9], [23,10]];
  for (let k = 0; k < COUNT; k++) {
    const offset = k*TILE + 8;
    function mark(x, y, width, height, color) {
      const u = offset + Math.round(x), v = 10 + Math.round(y);
      for (let j = 0; j < height; j++) {
        const i = (v+j)*W + u;
        pixels.fill(color, i, i+Math.ceil(width));
      }
    }
    function stroke(x, y, u, v, size, color) {
      const steps = Math.max(1, Math.ceil(Math.hypot(u-x, v-y)));
      for (let i = 0; i <= steps; i++) {
        mark(x+(u-x)*i/steps-size/2, y+(v-y)*i/steps-size/2, size, size, color);
      }
    }
    // Fan out dark spines, then catch the light along one edge of each.
    for (const [x,y] of tips) {
      const z = y+rand()*4-1, start = 24+(x-24)*.14, top = Math.max(0,y-18);
      for (let i = 0; i < 8; i++) {
        const dx = (rand()-.5)*11, u = x+dx, v = z-Math.abs(dx)*1.17+rand()*3;
        stroke(start,top,u,v,3,1);
        stroke(start,top,u-.24,v-1,2,2+Math.floor(rand()*2));
        stroke(start,top,u-.77,v-3.6,1,4);
      }
    }
    // A blue underside and broken white ridges leave the ends of the sprays free.
    for (const [x,y] of tips) {
      const end = y-4-rand()*4.5+cover*9, start = 24+(x-24)*.37, top = Math.max(0,y-16);
      for (let i = 0; i < 7; i++) {
        const u = x+rand()*9-4.5, v = end-Math.abs(u-x)*.55;
        stroke(start,top+1,u,v+2,4,5);
        stroke(start,top,u,v,4,6);
        stroke(start,top,u-.58,v-rand()*2,3,rand()<.33 ? 8 : 7);
      }
      mark(x-1,end+4,2,1,6);
      mark(x-3,end+3,1,2,7);
      for (let i = 0; i < 5; i++) mark(x+rand()*8-6,end-rand()*5,rand()*3+1,1,8);
    }
  }
  // Solid swatches for the trunk and drift share the same draw as the crown.
  for (let y = 48; y < H; y++) {
    pixels.fill(9, y*W, y*W+W/2);
    pixels.fill(7, y*W+W/2, (y+1)*W);
  }
  const colors = [...(greens || pine), ...snow, '#452d34'].map(hex =>
    [...hex.slice(1).match(/../g).map(c => parseInt(c, 16)), 255]);
  const data = new Uint8Array(W*H*4);
  for (let i = 0; i < pixels.length; i++) if (pixels[i]) data.set(colors[pixels[i]-1], i*4);
  const map = new THREE.DataTexture(data, W, H);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.NearestMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: .36, side: THREE.DoubleSide });
  softShade(mat);
  materials.set(key, mat);
  return mat;
}

// One indexed mesh per tree picture, including all the different growth stages.
export function evergreen(height, profile) {
  const rand = rng(profile.seed*31+27);
  const pos = [], uv = [], normal = [], index = [];
  const n = new THREE.Vector3();
  const scale = height/38, parts = [];
  const tau = 2*Math.PI;
  function bough(a, h, length, width, drop, x = 0) {
    const tile = Math.floor(rand()*COUNT), co = Math.cos(a), si = Math.sin(a), start = pos.length/3;
    for (let row = 0; row <= 2; row++) for (let col = 0; col <= 2; col++) {
      const t = row/2, f = col-1, reach = length*t-width*.31*Math.abs(f);
      const sag = width*(.22+.18*t)*f*f;
      pos.push(x+co*reach-si*f*width, h-t*drop-sag+(row===1 ? .27*width : 0), si*reach+co*f*width);
      n.set(drop/length*co-si*f*.5, 1, drop/length*si+co*f*.5).normalize();
      normal.push(n.x, n.y, n.z);
      uv.push((tile*TILE+8.5+col*23.5)/W, (10.5+t*35)/H);
      if (row < 2 && col < 2) {
        const j = start+row*3+col;
        index.push(j,j+1,j+3, j+3,j+1,j+4);
      }
    }
  }
  function collar(y, r, top, end, u, x0 = 0, x1 = 0) {
    const start = pos.length/3;
    for (let i = 0; i < 8; i++) {
      const co = Math.cos(i*tau/8), si = Math.sin(i*tau/8);
      pos.push(x0+co*r,y,si*r, x1+co*end,top,si*end);
      n.set(co,(r-end-co*(x1-x0))/(top-y),si).normalize();
      normal.push(n.x,n.y,n.z, n.x,n.y,n.z);
      uv.push(u,.875,u,.875);
      const j = start+i*2, k = start+(i+1)%8*2;
      index.push(j,j+1,k, k,j+1,k+1);
    }
  }

  if (profile.pads) {
    // The Scots pine has a long leaning trunk and separate, spreading crowns.
    const { pads, trunkX } = profile;
    collar(0,1.24*scale,height*.9,.53*scale,.25,0,trunkX);
    for (const {x,y,rx,ry} of pads) {
      const h = height-y;
      collar(h-ry*1.5,.48*scale,h,.34*scale,.25,trunkX*(h-ry*1.5)/(height*.9),x);
      for (let i = 0; i < 13; i++) {
        const a = i*2.4+rand()*.18;
        bough(a,h+ry*(.56+rand()*.32),rx*(.97+rand()*.28),rx*.39,ry*(1.44+rand()*.5),x);
        if (i%2 === 0) bough(a+.42,h+ry,rx*.71,rx*.33,ry*1.24,x);
      }
      parts.push({ cx: x-.5, tiers: [[y-ry, y+ry]], surface: () => rx*.9 });
    }
  } else {
    const radius = profile.maxHW*1.16, layers = Math.min(13, Math.round(height/4)+1);
    // A golden-angle turn between levels keeps neighbouring branches staggered.
    // Alternate long and short sprays so the snow lies in distinct shelves.
    for (let i = 0; i < layers; i++) {
      const t = i/layers, r = radius*(1-t)**.78+scale;
      const count = Math.round((height < 20 ? 6 : 8)-3*t);
      for (let j = 0; j < count; j++) {
        const a = i*2.4+tau*j/count+rand()*.4;
        const y = (10+27*t+rand()*1.69)*scale;
        const length = r*(.94+rand()*.25), width = scale+length*.33;
        bough(a,y,length,width,(3.73+rand()*2.3)*scale);
        if (t < .91) bough(a+.51,y-.64*scale,length*.7,width*.88,(4.8+rand()*1.1)*scale);
      }
    }
    for (let i = 0; i < 8; i++) bough(i*2.4,(37.9-i*.22)*scale,1.85*scale,.95*scale,4.6*scale);
    collar(0,1.36*scale,34*scale,.45*scale,.25);

    // The same profile guides the strings of bulbs, measured from the tip down.
    const turns = Math.max(2, Math.round(height/7)), step = (height-3*scale)/turns;
    const tiers = Array.from({ length: turns }, (_, i) => [i*step, (i+1)*step]);
    const surface = y => radius*(y/height)**.78 - (.65-y/height)*scale;
    parts.push({ cx: -.5, tiers, surface });
  }
  collar(0,2.65*scale,.92*scale,.9*scale,.75);
  const geo = new THREE.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));

  return { geo, mat: needles(profile), parts, tipX: profile.pads?.at(-1).x ?? 0 };
}
