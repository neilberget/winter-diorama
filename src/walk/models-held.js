// Things carried by a villager. The origin is the mitten, or half way between
// both mittens for an armful. The same shovel goes from the path to the shoulder.
import { THREE, parts } from './kit.js';

const wood = '#8a6243', bark = '#614333', cut = '#d1a875', iron = '#3a3542', steel = '#a7b5c7', paper = '#f7ecda';
export const twoHands = new Set(['log','wood','hay','stone','box','book','pike','loaf','parcel','hat','seed','paper']);
export const glass = new THREE.MeshBasicMaterial({ vertexColors:true });
const cache = new Map();
export function heldGeometry(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const b = parts();
  switch (kind) {
    case 'lantern':
      for (const x of [-.49,.49]) b.box(x,-.9,0,.18,.99,.19,iron);
      b.box(0,0,0,1.16,.16,.22,iron).box(0,-2.53,0,1.65,.34,1.55,iron);
      b.box(0,-2.21,0,1.34,1.46,1.31,'#ffba44').box(0,-1.98,0,1.37,1.04,1.35,'#fff2ab');
      for (const x of [-.65,.65]) for (const z of [-.64,.64]) b.box(x,-2.24,z,.18,1.61,.18,'#6a3534');
      b.box(0,-.8,0,1.72,.31,1.67,iron).box(0,-.49,0,.92,.24,.96,iron);
      break;
    case 'pole':
      b.box(0,-2,0,.37,8.1,.37,wood).box(0,5.86,0,.76,.47,.72,iron);
      b.box(0,6.32,0,.72,1.29,.76,'#ffad45').box(0,7.42,0,.46,.71,.51,'#fff2a8');
      break;
    case 'axe':
      b.box(0,-.77,0,.38,4.97,.43,wood).box(0,3.23,.19,.77,.86,1.53,iron);
      b.box(0,3.04,1.11,.59,1.29,.8,steel).box(0,2.95,1.55,.32,1.49,.26,'#eef1f5');
      break;
    case 'shovel':
      b.box(0,-1.3,0,.42,5.55,.41,wood).box(0,-1.53,0,1.34,.32,.46,bark);
      b.box(0,3.68,0,2.7,2.13,.37,steel).box(0,5.67,0,2.79,.29,.49,'#566779');
      for (const x of [-1.28,1.28]) b.box(x,3.75,-.23,.22,1.89,.56,'#7c8998');
      break;
    case 'ski0': case 'ski1': case 'ski2': {
      const c = ['#a8443f','#3d6f78','#c99a45'][+kind[3]];
      b.box(0,0,0,.99,.28,10.4,c).box(0,.03,5.03,1,1.41,.3,c,[.91,0,0]);
      for (const z of [-4,3.95]) b.box(0,.27,z,1,.09,.33,paper);
      break;
    }
    case 'skiPole':
      b.box(0,-5.4,0,.17,5.86,.17,iron).box(0,-5,0,.77,.19,.75,bark);
      break;
    case 'blade':
      b.box(0,0,.23,.25,.31,2.66,steel);
      break;
    case 'hockey':
      b.box(0,0,0,.31,5.46,.36,wood,[2.52,0,0]).box(0,-4.46,4.13,.46,.69,2.24,bark);
      b.box(0,-4.47,4.71,.47,.72,.42,paper);
      break;
    case 'snowball':
      b.ball(0,.25,.08,.91,'#f8fbff');
      break;
    case 'stick':
      b.box(0,0,0,.27,4.6,.29,wood,[1.17,0,0]).box(0,1.54,4.18,.8,.79,.98,paper);
      break;
    case 'log': case 'wood':
      for (const y of kind === 'log' ? [0] : [-.36,.5]) {
        const w = kind === 'log' ? 10.85 : 4.7, r = kind === 'log' ? 1.68 : .93;
        b.box(0,y,0,w,r,r,{ s:wood,t:bark });
        for (const s of [-1,1]) b.box(s*w/2,y,0,.15,r,r,cut);
      }
      break;
    case 'stone':
      b.box(0,-.46,0,3.74,1.79,1.91,'#87848a').box(0,1.32,0,2.93,.51,1.74,'#a8a5a6');
      break;
    case 'hay':
      b.box(0,-.72,0,4.81,2.59,2.19,'#dfb65c').box(0,1.84,0,4.37,.35,2.13,'#eed48b');
      for (const x of [-1.43,1.43]) b.box(x,-.75,0,.34,2.96,2.24,'#9e7139');
      break;
    case 'box':
      b.box(0,-.71,0,4.16,1.67,2.37,wood);
      ['#e2574c','#ffd98a','#6fb7ff','#7fd08a'].forEach((c,i)=>b.box(i-.5-1,.94,0,.89,.74,1.39,c));
      break;
    case 'sapling':
      b.box(0,-1.51,0,.46,4,.45,bark);
      for (let i=0; i<3; i++) b.box(0,.65+i*.86,0,2.9-i,.93,2.9-i,i ? '#39634d' : '#234838');
      break;
    case 'book': case 'paper':
      b.box(0,-.32,0,kind === 'book' ? 3.79 : 2.42,2.12,.38,paper);
      if (kind === 'book') b.box(0,-.35,0,.43,2.18,.47,'#a8443f');
      else b.box(0,.48,.22,1.62,.2,.09,cut);
      break;
    case 'fish':
      b.box(0,-2.94,0,1.2,2.93,.83,'#8fa6bd').box(0,-3.57,0,1.79,.71,.69,'#6589a8');
      b.box(0,-.98,0,1.3,.27,.97,iron);
      break;
    case 'pike':
      b.box(0,-.44,0,9.8,1.78,1.49,'#6f8a6a').box(0,-.53,0,9.68,.64,1.52,'#c5d0b4');
      b.box(5.39,-1.03,0,1.79,3.07,.7,'#587054').box(0,1.33,0,2.34,.59,.71,'#587054');
      b.box(-3.9,.45,0,.44,.44,1.62,iron);
      break;
    case 'loaf':
      b.box(0,-.5,0,5.32,1.11,1.8,'#b9762e').box(0,.59,0,4.83,.63,1.68,'#d99a48');
      for (const x of [-1.4,0,1.4]) b.box(x,.88,0,.32,.38,1.71,'#f0cf96');
      break;
    case 'parcel':
      b.box(0,-.81,0,3.98,2.42,2.11,'#b89870').box(0,-.84,0,.37,2.49,2.16,paper);
      b.box(0,.24,0,4.04,.31,2.18,paper);
      break;
    case 'pail': case 'kettle': {
      const pot = kind === 'kettle', r = pot ? 1.32 : 1.05;
      b.drum(0,-2.68,0,r,r,1.59,pot ? '#53515c' : '#8f9bb0').drum(0,-1.28,0,r+.07,r+.07,.29,pot ? iron : '#c3ccd9');
      b.box(0,0,0,r*2,.19,.17,iron);
      for (const s of [-1,1]) b.box(r*s,-1.32,0,.18,1.44,.21,iron);
      if (pot) b.box(1,-2,0,.61,1.38,.65,iron,[0,0,-.89]);
      break;
    }
    case 'hat':
      b.drum(0,-.4,0,2.32,2.25,.36,iron).drum(0,-.06,0,1.54,1.54,2.2,iron).drum(0,0,0,1.6,1.6,.59,'#a8443f');
      break;
    case 'seed':
      b.box(0,-.8,0,3.12,2.16,1.78,'#cdb88a').box(0,1.33,0,2.24,.42,1.23,'#e6d6ae').box(0,1.74,0,.86,.68,.77,wood);
      break;
    default: return null;
  }
  const geo = b.geometry();
  cache.set(kind,geo);
  return geo;
}
