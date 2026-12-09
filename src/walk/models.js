// Which 3D model stands for an item. Each family of models lives in a file of its own and exports MODELS: a map from an
// item's type to a function (it) => THREE.Object3D, or null where it has nothing for that form (the world then shows the
// item's 2D sprite, standing upright, in its place). A model is made again whenever the item's 2D picture changes, which
// is whenever its form, its lights or anything else that shows changes.
//
// Something flat (a pond, a hill, the spring, the square) is painted into the ground, and also gets a model if its family
// has one for it: the flag on a hill, say. Return null for forms that need nothing standing.
//
// Every mesh in a model casts and takes shadows, unless it says userData.noShadow (glass, flames, anything that glows),
// or userData.noReceive (casts, but takes none: the cards of a bare tree's branches, which would speckle each other).
//
// A model may carry userData.update(it, now) to be called every frame while it is in the scene (lit windows, turning
// sails, a flickering fire), where now is { t (seconds), dark (0 day to 1 night), L (how lit lamps and windows are) }.
import { MODELS as HOUSES } from './models-houses.js';
import { MODELS as TREES } from './models-trees.js';
import { MODELS as WORKS } from './models-works.js';
import { MODELS as PROPS } from './models-props.js';

const ALL = { ...PROPS, ...TREES, ...WORKS, ...HOUSES };
// Flat things (ponds, hills, the hot spring) are part of the ground, and only stand in the scene if they have a model.
export const hasModel = type => !!ALL[type];
export function modelFor(it) {
  const f = ALL[it.type];
  if (!f) return null;
  try { return f(it) || null; } catch (e) { console.error('model for ' + it.type + ':' + it.form, e); return null; }
}
