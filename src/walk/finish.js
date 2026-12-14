// One pass at the game's pixel resolution. A one-pixel line inside a silhouette, shade where
// surfaces meet, and warm light picked up from the smaller mip levels of the visible picture.
// A lamp behind a wall never contributes a halo. The base picture is always sampled exactly.
import * as THREE from 'three';
import { hash2, vnoise } from '../util.js';

// The opaque picture has a spare alpha channel. Mark the materials to shade
// without another render pass, leaving the sky, terrain and lamplight alone.
function markSurface(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
    '#include <opaque_fragment>\n  gl_FragColor.a = 0.0;');
}
export function softShade(material) {
  if (material.isMeshLambertMaterial && !material.transparent) material.onBeforeCompile = markSurface;
}

// Flecks of frost and larger wind-swept patches. Sample in world space, so they stay on
// the ground as you walk. The smaller mip levels average to neutral in the distance.
function frost() {
  const n = 256, data = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fleck = hash2(x,y), patch = vnoise(x / 23,y / 8);
    const grit = fleck < .018 ? -85 : fleck > .982 ? 88 : (fleck - .5) * 60;
    data[y * n + x] = Math.max(0, Math.min(255, 128 + grit + 85 * (patch - .5)));
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = t.needsUpdate = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function finish(renderer, scene, camera) {
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1), colorSpace: THREE.SRGBColorSpace,
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.NearestFilter
  });
  const u = {
    frost: { value: frost() }, eye: { value: camera.position }, axes: { value: new THREE.Matrix3() },
    picture: { value: frame.texture }, depth: { value: frame.depthTexture },
    pixel: { value: new THREE.Vector2() }, glow: { value: 0 },
    clipping: { value: new THREE.Vector2(camera.near, camera.far) }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 at;
      varying vec3 ray;
      uniform mat3 axes;
      void main() {
        ray = axes * vec3(position.xy, -1.);
        at = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `
      varying vec2 at;
      varying vec3 ray;
      uniform vec2 pixel, clipping;
      uniform sampler2D picture, depth, frost;
      uniform vec3 eye;
      uniform float glow;
      float distanceAt(vec2 offset) {
        float z = texture2D(depth, at + offset * pixel).r;
        return clipping.x * clipping.y / mix(clipping.y, clipping.x, z);
      }
      vec3 warmth(float level) {
        vec3 c = textureLod(picture, at, level).rgb;
        return max(0., c.r - c.b * .81 - .036) * vec3(1.,.47,.13);
      }
      void main() {
        vec4 sampleAtPixel = texelFetch(picture, ivec2(gl_FragCoord.xy), 0);
        vec3 c = sampleAtPixel.rgb;
        float z = distanceAt(vec2(0.));
        vec4 delta = vec4(distanceAt(vec2(-1,0)), distanceAt(vec2(1,0)),
                          distanceAt(vec2(0,-1)), distanceAt(vec2(0,1))) - z;
        float edge = max(max(delta.x,delta.y), max(delta.z,delta.w));
        float line = smoothstep(.022, .085, edge / z);
        // Opposite pairs cancel on a plane, leaving the creases in relief.
        vec2 crease = clamp(-(delta.xz + delta.yw) / (z * .016), 0., 1.);
        float shade = .38 * line + .18 * (crease.x + crease.y);
        c *= 1. - shade * (1. - smoothstep(190.,430.,z));
        vec3 p = eye + ray * z;
        float grain = texture2D(frost, (p.xz + vec2(.39,-.93)*p.y) / 90.).r - .5;
        c *= 1. + grain * (.36 + .25*glow) * (1. - smoothstep(160.,320.,z));
        if (glow > .01) {
          vec3 bloom = .19 * warmth(2.4) + .27 * warmth(3.9) + .35 * warmth(5.3);
          c += bloom * glow * (1. - c * .82);
        }
        vec2 r = at - .5;
        c *= 1.04 - .49 * dot(r,r);
        // Lift the darkest tones to ink blue so the unlit sides still show their colours.
        c += vec3(.004,.004,.011) * (1. - c);
        // Eleven soft value steps with cooler shadows. Fade the steps with
        // distance so distant roofs and moving figures don't sparkle in fog.
        if (sampleAtPixel.a < .5 && z < 320.) {
          vec3 s = sqrt(clamp(c, 0., 1.));
          float value = dot(s, vec3(.26,.62,.12));
          float dither = mod(gl_FragCoord.x + gl_FragCoord.y, 2.) - .5;
          float band = floor(value * 11. + .5 + .11 * dither) / 11.;
          s = mix(vec3(value), s, 1.10) + .74 * (band - value);
          s += vec3(-.048,.003,.061) * (1. - value);
          float relief = max(abs(delta.x+delta.y), abs(delta.z+delta.w)) / z;
          float rim = smoothstep(.012,.047,edge/z) * smoothstep(.006,.022,relief);
          s = clamp(mix(s, vec3(.11,.105,.21), .26 * rim), .048, 1.);
          c = mix(s*s, c, smoothstep(140.,320.,z));
        }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera();
  return L => {
    const { width, height } = renderer.domElement;
    frame.setSize(width, height);
    u.pixel.value.set(1 / width, 1 / height);
    u.glow.value = L;
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    u.axes.value.setFromMatrix4(camera.matrixWorld);
    const m = u.axes.value.elements;
    for (let i = 0; i < 3; i++) {
      m[i] /= camera.projectionMatrix.elements[0];
      m[i+3] /= camera.projectionMatrix.elements[5];
    }
    renderer.setRenderTarget(null);
    renderer.render(quad, flat);
  };
}
