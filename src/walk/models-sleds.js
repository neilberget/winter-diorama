// Both kinds of sled face +X, like the horse. The deck height and the hitch are also
// used to seat a rider and tie the rope to the bow as it tips over the brow of a hill.
import { parts } from './kit.js';

export const DECK = 2.16, HITCH = 4.68;
const rail = '#a8443f', red = '#c35244', gold = '#d9b25a', iron = '#3a3640';
const sleds = new Map();
let carriage;
export function sledGeometry(load) {
  const key = load ? 'fir' : 'empty';
  if (sleds.has(key)) return sleds.get(key);
  const b = parts();
  for (const s of [-1,1]) {
    const z = 2.38*s;
    b.box(-.49,0,z,8.69,.57,.54,rail).box(-.49,.45,z,8.68,.17,.56,red);
    b.box(3.64,.21,z,.58,1.85,.56,rail,[0,0,-.66]).box(HITCH,1.44,z,.63,1.41,.56,red);
    b.box(HITCH,2.79,z,.65,.23,.58,gold);
    for (const x of [-3.17,2.24]) {
      b.box(x,.58,z,.71,.91,.54,'#8b5638');
      b.box(x,1.29,2.95*s,.35,.32,.12,gold);
    }
  }
  for (const x of [-3.17,2.24]) b.box(x,1.24,0,.82,.44,5.86,'#8e6046');
  b.box(HITCH,2.1,0,.52,.51,4.76,'#b38350');
  for (let i=-2; i<=2; i++) {
    b.box(-.61,1.65,i*1.18,8.27,DECK-1.65,1.06,{s:'#8a5637',e:'#a26943',t:i%2 ? '#c18d57' : '#d99e65'});
    for (const x of [-3.17,2.24]) b.box(x,DECK,i*1.18,.27,.04,.27,'#664235');
  }
  if (load) fir(b);
  const geo = b.geometry();
  sleds.set(key,geo);
  return geo;
}

function fir(b) {
  // The midwinter fir, lashed down on the way into the village.
  b.box(-2,3.61,0,12,1.02,1,'#5a4033');
  for (let i=0; i<5; i++) {
    const x = -5.15+i*2.05, w = 5.57-i*.86;
    b.box(x,DECK,0,2.76,w*.73,w,{s:'#1f4038',t:'#3a6650'});
    for (const s of [-1,1]) b.box(x-.28,2.65,s*w*.41,2.55,w*.43,w*.44,'#2a5544',[0,s*.42,0]);
  }
  for (const x of [-2.99,1.12]) {
    const h = x < 0 ? 5.73 : 4.47;
    b.box(x,h,0,.29,.25,5.58,gold);
    for (const z of [-2.79,2.79]) b.box(x,DECK,z,.29,h-DECK+.25,.28,gold);
  }
}

export function cutterGeometry() {
  if (carriage) return carriage;
  const b = parts();
  for (const s of [-1,1]) {
    const z = s*3.57;
    b.box(-.41,0,z,23.25,.74,.73,iron).box(10.67,.04,z,.77,2.82,.73,iron,[0,0,-.78]);
    b.box(12.5,1.89,z,.77,2.14,.73,iron);
    for (const x of [-8,0,8]) b.box(x,.59,z,1.06,1.95,.86,iron);
    b.box(0,2.38,s*4.66,24,3.14,.73,rail).box(0,5.46,s*4.66,24.5,.61,.83,gold);
    b.box(-11,5.55,s*4.66,2.94,2.19,.75,rail).box(-11.72,7.62,s*4.66,1.53,.91,.75,gold);
    b.box(10.76,5.83,s*4.66,2,1.78,.74,red).box(10.76,7.51,s*4.66,2.33,.55,.85,gold);
    for (let i=-9; i<=9; i+=3) b.box(i,4.36,s*5.05,.67,.65,.21,gold,[0,0,.78]);
  }
  b.box(0,2,0,23.6,1.41,9.47,'#763338');
  for (const x of [-8,-1.87,5.21]) {
    b.box(x,3.36,0,3.95,1.16,8.87,'#6e3f34').box(x,4.5,0,4,.62,8.91,'#873740');
    b.box(x-1.81,4.97,0,.52,1.62,8.65,'#693c32');
  }
  b.box(-11.73,3,0,1.24,5.51,9.47,rail).box(-11.73,8.44,0,1.33,.55,10.12,gold);
  b.box(11.34,3.22,0,1.27,4.48,9.49,red).box(11.34,7.62,0,1.35,.48,9.58,gold);
  // The driver in the same teal coat, woollen scarf and fur hat as on the map.
  b.box(5.57,5.06,0,2.96,3.38,3.92,'#2f565d').box(5.68,8.14,0,3.37,.97,4.31,'#c99a45');
  b.box(5.76,9,0,3.43,2.59,3.75,'#e0b592').box(7.11,8.8,0,1.25,1.46,3.92,'#e9e4da');
  b.box(5.7,11.17,0,4.08,1.34,4.26,'#5a4636').box(5.33,12.48,0,3.23,.75,3.81,'#6d5142');
  for (const s of [-1,1]) {
    b.box(7.39,10.48,s*1.35,.41,.49,.46,iron).box(6.82,10.48,s*1.87,.48,.54,.26,iron);
    b.box(4.48,9.1,s*1.81,1.49,2.11,.53,'#6a4636').box(6.65,9.54,s*1.94,.68,.47,.26,'#d78564');
    b.box(5.7,11.19,s*2.15,4.08,.52,.22,'#835541');
    b.box(6.6,6.84,s*2.01,3.68,1.16,1.19,'#366c71').box(8.47,6.94,s*2.01,1,1.17,1.21,'#875540');
    b.box(11,8,s*3.51,1.56,.53,1.54,iron).box(11,8.51,s*3.51,1.13,1.65,1.14,'#ffe5a3');
    b.box(11,10.14,s*3.51,1.63,.52,1.65,iron);
  }
  return carriage = b.geometry();
}
