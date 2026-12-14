// At map resolution a boot is a single dot. Give the nearby snow a finer
// layer, sampled on the ground itself so prints follow slopes and shadows.
import { THREE, DZ } from './kit.js';
import { mk, sprite } from '../util.js';

export function bootprints(material, G) {
  // A recessed toe and heel, with a little lip of powder around the sole.
  const sole = sprite([
    '..ppwww.',
    '..ddds..',
    '.dsssbsw',
    '.dsbbbbw',
    '.dbpbbpw',
    '.sbbbbp.',
    '.sbbppw.',
    '..pbpp..',
    '..ppbpw.',
    '..dsssw.',
    '.pdbbbp.',
    '..sbbpp.',
    '..wppw..',
    '...ww...'
  ], { d: '#627da7', s: '#809abf', b: '#99b1d2', p: '#c0d2e8', w: '#ffffff' });
  const span = 128, px = 4, size = span * px;
  const c = mk(size, size), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.magFilter = THREE.NearestFilter;
  map.anisotropy = 4;
  const region = new THREE.Vector4(G.WW / span, -G.WH * DZ / span, 0, 0);
  material.onBeforeCompile = shader => {
    shader.uniforms.bootMap = { value: map };
    shader.uniforms.bootRegion = { value: region };
    shader.fragmentShader = `
      uniform sampler2D bootMap;
      uniform vec4 bootRegion;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 here = vMapUv * bootRegion.xy + bootRegion.zw;
      vec4 snow = texture2D(bootMap, here, -.5);
      float edge = max(abs(here.x - .5), abs(here.y - .5));
      diffuseColor.rgb = mix(diffuseColor.rgb, snow.rgb, snow.a * (1. - smoothstep(.4, .5, edge)));
    `);
  };

  // Follow the walker in whole world units. Keep the same texture between
  // footfalls, with occasional refreshes for settling snow and older prints.
  const fadeAt = 17;
  let first, last, cx = 0, cz = 0, refreshed = -1;
  return (target, now) => {
    const prints = G.prints();
    const newest = prints.findLast(p => p.boot);
    if (!newest && !last) return;
    const oldest = prints.find(p => p.boot);
    if (newest === last && oldest === first) {
      const fading = oldest.age >= fadeAt && now - refreshed >= .4;
      if (!fading && Math.abs(target.x - cx) < 8 && Math.abs(target.z - cz) < 8) return;
    }
    last = newest;
    first = oldest;
    refreshed = now;
    cx = Math.round(target.x);
    cz = Math.round(target.z);
    region.z = .5 - cx / span;
    region.w = .5 + (G.WH * DZ - cz) / span;
    g.resetTransform();
    g.clearRect(0, 0, size, size);
    for (const p of prints) {
      if (!p.boot) continue;
      const x = p.x - cx, z = p.y * DZ - cz;
      if (Math.abs(x) > span / 2 + 2 || Math.abs(z) > span / 2 + 2) continue;
      g.setTransform(1, 0, 0, 1, size / 2 + x * px, size / 2 + z * px);
      g.rotate(p.angle);
      g.scale(p.boot, Math.abs(p.boot));
      g.globalAlpha = THREE.MathUtils.clamp((G.printLife - p.age) / (G.printLife - fadeAt), 0, 1);
      g.drawImage(sole, -sole.width / 2, -sole.height / 2);
    }
    map.needsUpdate = true;
  };
}
