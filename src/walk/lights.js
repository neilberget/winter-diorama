// A string of Christmas lights is one draw. The point covers both the glass and
// its pool of light. Premultiplied blending lets the centre cover the background
// while the halo adds colour to it, still depth-tested against the branches.
import * as THREE from 'three';

const bulbs = new THREE.ShaderMaterial({
  transparent: true, premultipliedAlpha: true, depthWrite: false,
  uniforms: {
    clock: { value: 0 }, dusk: { value: 0 }, height: { value: 420 },
    mist: { value: new THREE.Vector2(85, 870) }
  },
  vertexShader: `
    uniform float clock, dusk, height;
    uniform vec2 mist;
    attribute vec4 lamp;
    varying vec3 tint;
    varying float star, paper, power, glint, span, visibility;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.);
      vec4 eye = viewMatrix * world;
      gl_Position = projectionMatrix * eye;
      float depth = max(1., -eye.z);
      float pixelScale = .5 * height * projectionMatrix[1][1] / depth;
      star = min(1., lamp.a);
      paper = step(1.5, lamp.a);
      // A little variation in both pace and phase, even on identical trees.
      float phase = dot(world.xyz, vec3(1.17, 2.51, .87));
      float rate = 1.0 + .34*sin(phase*4.71);
      float wave = sin(clock*rate*1.75 + phase);
      float peak = smoothstep(.973, 1., sin(clock*rate + phase*1.83));
      glint = peak * (.38 + .62*dusk);
      power = .22 + dusk*(.69 + .12*wave) + .34*glint;
      // Preserve the colour of the glass all the way out into the halo.
      tint = lamp.rgb / max(max(lamp.r, lamp.g), lamp.b);
      tint = mix(tint, tint*tint, .48);
      float radius = mix(.31, 1.69, star) * pixelScale;
      float extent = mix(6.8, 3.5, star);
      gl_PointSize = clamp(2.*extent*radius, 11., mix(90., 144., star));
      span = 2.*extent;
      visibility = (1. - smoothstep(mist.x, mist.y, depth)) * smoothstep(.07, .63, radius);
    }`,
  fragmentShader: `
    uniform float dusk;
    varying vec3 tint;
    varying float star, paper, power, glint, span, visibility;
    void main() {
      vec2 p = (gl_PointCoord - .5) * span;
      float r2 = dot(p,p);
      if (r2 > .25*span*span) discard;
      float r = sqrt(r2);
      vec3 glass;
      float alpha;
      vec3 glow;
      if (star > .5) {
        // Fold the five points into one facet. A warm edge surrounds the
        // ivory centre, with alternating light and dark faces on each ray.
        float a = mod(atan(p.x, .00001-p.y) + .628319, 1.256637) - .628319;
        float d = r*(cos(a) + 2.42*abs(sin(a)));
        alpha = 1.-smoothstep(.93, 1.04, d);
        glass = mix(vec3(1.,.48,.06), vec3(1.,.84,.33), step(0.,a));
        if (paper > .5) glass = tint*(.44 + .53*step(0.,a));
        glass *= .67 + .33*(1.-smoothstep(.82,.97,d));
        glass = mix(glass, vec3(1.,1.,.87), 1.-smoothstep(.08,.73,d));
        glow = mix(vec3(1.,.53,.11),tint,paper)*(.16+.84*power)*(.83*exp2(-4.*r2)+.22*exp2(-.68*r2));
        if (paper > .5) glow *= .65 - .54*alpha;
      } else {
        // Short brass socket, coloured glass, hot filament and one glint.
        float bulb = length(p*vec2(1.08,.94));
        float cap = step(abs(p.x),.41)*step(abs(p.y+1.06),.35);
        float body = 1.-smoothstep(.87,1.04,bulb);
        alpha = max(cap,body);
        float edge = 1.-smoothstep(.61,1.,bulb);
        vec3 shell = tint*(.38 + .55*edge + .35*dusk);
        vec3 filament = mix(vec3(1.,.95,.74), vec3(1.), tint.b);
        shell = mix(shell,filament,1.-smoothstep(.18,.66,bulb));
        if (length(p+vec2(.4,.47)) < .17) shell = vec3(1.,.98,.86);
        glass = mix(vec3(.14,.085,.038),shell,body);
        glow = tint * power * (.61*exp2(-.53*r2) + .19*exp2(-.115*r2) + .046*exp2(-.05*r2));
        // An occasional four-point sparkle, just a few art pixels wide.
        vec2 q = abs(p);
        float ray = max(0.,1.-min(q.x,q.y)*2.2) * max(0.,1.-r*.19);
        glow += glint * ray * mix(tint,vec3(1.),.45);
      }
      glow *= 1. - smoothstep(.23*span,.5*span,r);
      gl_FragColor = vec4((glass*alpha + glow)*visibility, alpha*visibility);
      #include <colorspace_fragment>
    }`
});

// Shared by all strands, updated once per rendered frame. No vertex uploads
// when bulbs twinkle, no new point lights or extra full-screen passes.
export function lightStrands(t, L, height, fog) {
  const u = bulbs.uniforms;
  u.clock.value = t;
  u.dusk.value = L;
  u.height.value = height;
  u.mist.value.set(fog.near, fog.far);
}

// [x, y, z, colour, star?] in local coordinates. 1 is gold, 2 is coloured paper.
export function strandGeometry(list) {
  const pos = [], lamps = [], c = new THREE.Color();
  for (const [x, y, z, hex, star] of list) {
    pos.push(x,y,z);
    c.setStyle(hex, THREE.SRGBColorSpace);
    lamps.push(c.r,c.g,c.b,star === 2 ? 2 : star ? 1 : 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('lamp', new THREE.Float32BufferAttribute(lamps, 4));
  return geo;
}

export function strand(geometry) {
  const points = new THREE.Points(geometry, bulbs);
  points.renderOrder = 2;
  points.userData.noShadow = true;
  return points;
}
