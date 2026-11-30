// Route finding over a coarse grid (A* with a binary heap).
// cost(i) is what it costs to step into cell i, at least 1, or 0 if the cell cannot be entered.
// Returns the cells from start to goal as [column, row] pairs, or null if there is no way through.
export function findRoute(gw, gh, sx, sy, tx, ty, cost) {
  const fit = (v, n) => Math.max(0, Math.min(n - 1, v));
  sx = fit(sx, gw); sy = fit(sy, gh); tx = fit(tx, gw); ty = fit(ty, gh);
  const n = gw * gh, start = sy * gw + sx, goal = ty * gw + tx;
  if (start === goal) return [[sx, sy]];

  const g = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const hn = [], hf = [];                                // heap of nodes, ordered by their f score
  const push = (node, f) => {
    let i = hn.length;
    hn.push(node); hf.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hf[p] <= f) break;
      hn[i] = hn[p]; hf[i] = hf[p]; i = p;
    }
    hn[i] = node; hf[i] = f;
  };
  const pop = () => {
    const top = hn[0], node = hn.pop(), f = hf.pop(), len = hn.length;
    if (len) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= len) break;
        if (c + 1 < len && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= f) break;
        hn[i] = hn[c]; hf[i] = hf[c]; i = c;
      }
      hn[i] = node; hf[i] = f;
    }
    return top;
  };
  // straight-line distance on a grid that allows diagonals; never more than the true cost because every step costs at least 1
  const h = i => {
    const dx = Math.abs(i % gw - tx), dy = Math.abs(((i / gw) | 0) - ty);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  };

  g[start] = 0;
  push(start, h(start));
  while (hn.length) {
    const cur = pop();
    if (cur === goal) break;
    if (done[cur]) continue;
    done[cur] = 1;
    const cx = cur % gw, cy = (cur / gw) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
      const ni = ny * gw + nx;
      if (done[ni]) continue;
      let c = ni === goal ? 1 : cost(ni);
      if (!c) continue;
      if (dx && dy) {
        if (!cost(cy * gw + nx) || !cost(ny * gw + cx)) continue;      // no squeezing diagonally past a corner
        c *= Math.SQRT2;
      }
      const ng = g[cur] + c;
      if (ng < g[ni]) { g[ni] = ng; from[ni] = cur; push(ni, ng + h(ni)); }
    }
  }
  if (from[goal] < 0) return null;
  const out = [];
  for (let i = goal; i >= 0; i = from[i]) { out.push([i % gw, (i / gw) | 0]); if (i === start) break; }
  return out.reverse();
}
