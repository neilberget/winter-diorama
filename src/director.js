// These are shared with the offline shot simulator in tools/director.mjs.
// The caller still has to clamp the new position to the edge of the world.
export function glideStep(cam, tx, ty, T, max, dt) {
  const w = 2 / T, k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
  let cx = cam.x - tx, cy = cam.y - ty;
  const l = Math.hypot(cx, cy), lim = max * T;
  if (l > lim) { cx *= lim / l; cy *= lim / l; }
  const ax = (cam.vx + w * cx) * dt, ay = (cam.vy + w * cy) * dt, gx = cam.x - cx, gy = cam.y - cy;
  cam.vx = (cam.vx - w * ax) * e; cam.vy = (cam.vy - w * ay) * e;
  return { x: gx + (cx + ax) * e, y: gy + (cy + ay) * e };
}

export function approach(x,y) {
  const share = Math.max(0,Math.min(.36,(Math.hypot(x,y)-24)/160));
  return { x: x*share, y: y*share };
}

// Work in the frame of the destination. How much of the trip lies beyond
// the safe rectangle? How quickly is the camera already closing that gap?
export function shotFeatures(cam, target, actor, view, left) {
  const x = target.x-cam.x, y = target.y-cam.y;
  const w = view.w/2-48, h = view.h/2-56;
  const gap = Math.hypot(Math.max(0,Math.abs(x)-w),Math.max(0,Math.abs(y)-h));
  const distance = Math.hypot(x,y), speed = (cam.vx*x+cam.vy*y)/Math.max(1,distance);
  const spread = Math.hypot(actor.x-target.x,actor.y-target.y);
  return [1, (left-gap/60-3)/3, distance/300, speed/60, Math.min(w,h)/120, spread/120,
    Math.min(left,4)/4, Math.max(0,2-left)/2];
}

export function probability(row, weights) {
  let dot = 0;
  for (let i=0;i<row.length;i++) dot += row[i]*weights[i];
  return 1/(1+Math.exp(-dot));
}
