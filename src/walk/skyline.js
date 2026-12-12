// One strip all the way around the valley. Store the drawing, not its colours: the weather and
// hour can change every frame without painting or uploading another panorama.
import * as THREE from 'three';
import { hash2, vnoise } from '../util.js';

function valley() {
  const w = 4096, h = 256, data = new Uint8Array(w * h * 4);
  // Wrap the hills at the seam. Three ranges, the last one covered in firs.
  const ridge = (x, step, seed) => {
    const i = Math.floor(x / step), f = x / step - i, mask = w / step - 1;
    return hash2(i & mask, seed) * (1 - f) + hash2((i + 1) & mask, seed) * f;
  };
  for (let x = 0; x < w; x++) {
    const peak = 29 + 62 * ridge(x, 128, 8) + 20 * ridge(x, 32, 4) + 7 * ridge(x, 8, 2) + 3 * hash2(x, 2);
    const slope = 16 + 39 * ridge(x, 128, 1) + 14 * ridge(x, 32, 9) + 4 * ridge(x, 4, 1);
    const trees = 7 + 19 * ridge(x, 64, 32) + 6 * ridge(x, 8, 12)
      + (1 - Math.abs(x % 6 - 3) / 3) * (4 + 12 * hash2(x / 6 | 0, 2));
    for (let y = 0; y < h; y++) {
      const i = (y * w + x) * 4, dust = hash2(x, y);
      const crag = ridge(x + y * 0.48, 8, 6) + 0.35 * dust;
      let shade = 0;
      if (y < peak) shade = 0.35 + 0.06 * crag - (peak - y < 15 * crag && crag > 0.64 ? 0.24 : 0);
      if (y < slope) shade = 0.56 + 0.1 * crag;
      if (y < trees) shade = 0.85 + 0.15 * dust;
      data[i] = 255 * shade;
      data[i + 1] = 255 * (0.65 * vnoise(x / 72, y / 11) + 0.25 * vnoise(x / 16, y / 4) + 0.1 * dust);
      data[i + 2] = dust > 0.995 ? 128 + hash2(y, x) * 127 : 0;
      data[i + 3] = dust * 255;
    }
  }
  const map = new THREE.DataTexture(data, w, h);
  map.wrapS = THREE.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

// Draw at the far plane, behind the opaque scene. The same direction lights the snow and
// places the sun or moon in the sky. Colours here are mixed in the artist's sRGB palette.
export function skyline(scene) {
  const u = {
    drawing: { value: valley() }, horizon: { value: new THREE.Color() }, source: { value: new THREE.Vector3() },
    night: { value: 0 }, twilight: { value: 0 }, phase: { value: 0 }, cover: { value: 0 }, disc: { value: 0 },
    mist: { value: 0 }, aurora: { value: 0 }, clock: { value: 0 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = vec3(position.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -1.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D drawing;
      uniform vec3 horizon, source;
      uniform float night, twilight, phase, cover, mist, aurora, clock, disc;
      void main() {
        vec3 d = normalize(ray);
        float x = atan(d.x, -d.z) * 0.15915494 + 0.5, y = max(0., d.y);
        vec4 ink = texture2D(drawing, vec2(x, y * 2.55));
        float height = smoothstep(0., 0.32, y);
        vec3 top = mix(vec3(.27,.50,.78), vec3(.073,.097,.21), night);
        top = mix(top, vec3(.30,.30,.55), twilight);
        vec3 low = mix(vec3(.96,.91,.81), vec3(.63,.54,.62), night);
        low = mix(low, vec3(1.,.65,.44), twilight);
        vec3 col = mix(low, top, sqrt(height));
        float clear = 1. - cover;
        float clouds = smoothstep(.51,.78,ink.g) * (1. - smoothstep(.27,.39,y));
        col = mix(col, low, clouds * (.19 + twilight * .19));
        float ribbon = y - .16 - .034 * sin(x*68. + clock*.04) - .014*sin(x*171.);
        col += vec3(.045,.29,.19) * aurora * clear * smoothstep(-.02,.01,ribbon)
          * exp(-max(0.,ribbon)*13.) * (.64 + .36 * sin(x*630.));
        float stars = ink.b * night * clear * smoothstep(.05,.22,y) * (1. - smoothstep(.32,.39,y));
        col += stars * (.68 + .18 * sin(ink.a*487. + clock*1.4));
        // A softly lit disc with a cut-out for the current lunar phase.
        float r = distance(d, source) * 39.;
        float full = 1. - abs(phase - 4.) * .25;
        float strength = (source.z > 0. ? 1. : full) * disc * clear;
        col += vec3(1.,.78,.51) * strength * (.38*exp(-.63*r) + .13*exp(-.17*r));
        float dx = dot(d,normalize(cross(source, vec3(0.,1.,0.)))) * 39.;
        float limb = sqrt(max(0., 1. - r*r + dx*dx));
        if (r < 1. && (source.z > 0. || (phase < 4. ? dx : -dx) > (1.-2.*full)*limb))
          col = mix(col, vec3(1.,.96,.82) - .045 * ink.g, clear * disc);
        col = mix(col, mix(horizon,top,.45), cover * .76);
        if (ink.r > 0.) {
          vec3 hills = mix(low, mix(top,horizon,.30), ink.r);
          col = mix(hills, horizon, .22 + cover * .48);
        }
        col = mix(horizon, col, smoothstep(0.,.038,y) * (1. - mist));
        col += (ink.a - .5) * .026 * smoothstep(0., .018, y);
        gl_FragColor = sRGBTransferEOTF(vec4(col, 1.));
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  sky.frustumCulled = false;
  sky.renderOrder = 100;
  scene.add(sky);
  return (G, li, direction, twilight) => {
    u.source.value.copy(direction);
    u.horizon.value.copy(scene.fog.color).convertLinearToSRGB();
    u.night.value = li.night;
    u.disc.value = Math.min(1, li.sun[0] / 60 + li.night);
    u.twilight.value = twilight;
    u.cover.value = G.sky.over;
    u.mist.value = G.sky.mist;
    u.aurora.value = G.sky.aurora;
    u.phase.value = (G.sky.day + (G.time() < 12 ? 7 : 8)) % 8;
    u.clock.value = G.clock();
  };
}
