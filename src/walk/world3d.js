// The clearing in three dimensions, with a figure of your own walking about in it.
//
// Nothing here changes the scene: main.js goes on running it exactly as before, and this only draws it, from behind
// whoever is walking, in place of the view from above. G (scene3 in main.js) is how it reads the scene.
//
// The look: drawn small and blown up without smoothing, as the 2D view is, with a finer grid for things seen up close.
// The ground is the 2D ground itself (snow, paths, trails, ponds), laid flat. Whatever has a model (models.js)
// is a model; everything else, and everyone, is its own 2D picture stood upright and turned to face you, as figures in a
// paper theatre are. They are lit the way the ground is, so they sit in the same light.
import * as THREE from 'three';
import { tex, lambert, pixels, DZ } from './kit.js';
import { HRX, HRY, look, sled, sledEnd } from '../sprites.js';
import { modelFor, hasModel } from './models.js';
import { figure, pet } from './figures.js';
import { skyline } from './skyline.js';
import { finish, softShade } from './finish.js';
import { lightStrands, strand, strandGeometry } from './lights.js';
import { footprints } from './footprints.js';
import { bootprints } from './bootprints.js';
import { makeWalker } from './walker.js';

const SRGB = THREE.SRGBColorSpace;
const FAR = 1300;
// The 2D view is drawn at three-quarters: height as it is, depth halved (a round pond is 38 across and 19 deep). So here,
// where depth is seen as depth, a world y counts double: a point (x, y) on the map is (x, DZ * y) on the ground.
export function makeWorld3D(G, canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 2, FAR * 2);
  const present = finish(renderer, scene, camera);
  const paintSky = skyline(scene);

  /* ---------- light ---------- */
  const amb = new THREE.HemisphereLight(0xffffff, 0xffffff, Math.PI);         // (three.js divides all light by pi, the sky's too)
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  // Anchor the shadow map to the landscape. Only static scenery casts into it. Small
  // moving figures have their own contact shadows, so panning needs no shadow pass.
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.autoUpdate = false;
  let shadowDirty = true, shadowTime = -1;
  const shadowDir = new THREE.Vector3(), shadowCenter = new THREE.Vector3();
  Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 210, bottom: -210, near: 1, far: 1400 });
  sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.25;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(amb, sun, sun.target);
  // lamps and lit windows near the walker: a fixed number, so that the shaders are not made again as they come and go
  const LAMPS = 6, lamps = [];
  for (let i = 0; i < LAMPS; i++) { const l = new THREE.PointLight(0xffc070, 0, 60, 1.2); scene.add(l); lamps.push(l); }
  scene.fog = new THREE.Fog(0xcbd6ea, 320, FAR);

  /* ---------- ground ---------- */
  // The 2D ground, composed afresh now and then, as a texture: smooth far off (or it shimmers), crisp close to.
  const gc = document.createElement('canvas'); gc.width = G.WW; gc.height = G.WH;
  const gg = gc.getContext('2d');
  const groundTex = new THREE.CanvasTexture(gc);
  groundTex.colorSpace = SRGB; groundTex.magFilter = THREE.NearestFilter; groundTex.minFilter = THREE.LinearMipmapLinearFilter;
  groundTex.anisotropy = 4;
  const ground = new THREE.Mesh(undefined, new THREE.MeshLambertMaterial({ map: groundTex }));
  const paintBoots = bootprints(ground.material, G);
  ground.receiveShadow = true;
  scene.add(ground);
  // past the edge of the world, more snow, under the haze
  const beyondMat = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle('#dfe8f4', SRGB) });
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(FAR * 6, FAR * 6).rotateX(-Math.PI / 2), beyondMat);
  // (it lies as low as the lowest ground on the map, or it would show through every hollow)
  const FLOOR = G.land.on ? G.land.lo : 0;
  beyond.position.set(G.WW / 2, FLOOR - 0.6, G.WH * DZ / 2);
  beyond.receiveShadow = true;
  scene.add(beyond);
  // and where the land has a shape (src/land.js), an apron round the map that carries the ground at its edge out and
  // down to that floor, so the world does not end in a step
  const EASE = 320, APRON = 400, AP = 16;
  if (G.land.on) {
    const geo = new THREE.PlaneGeometry(G.WW + APRON * 2, G.WH * DZ + APRON * 2, (G.WW + APRON * 2) / AP, (G.WH * DZ + APRON * 2) / AP);
    geo.rotateX(-Math.PI / 2); geo.translate(G.WW / 2, 0, G.WH * DZ / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), inside = x > 1 && z > 1 && x < G.WW - 1 && z < G.WH * DZ - 1;
      pos.setY(i, inside ? FLOOR - 0.5 : landAt(x, z / DZ) - 0.4);      // (under the map it only has to keep out of sight)
    }
    geo.computeVertexNormals();
    const apron = new THREE.Mesh(geo, beyondMat);
    apron.receiveShadow = true;
    scene.add(apron);
  }
  // The ground as the 2D view has it, but with no pictures of hills in it: here the hills are real.
  const base3 = document.createElement('canvas'); base3.width = G.WW; base3.height = G.WH;
  const b3 = base3.getContext('2d');
  let groundAt = -1, groundKey = -1, hillKey = null;
  function paintGround(now, force) {
    if (!force && now - groundAt < 0.4) return;
    groundAt = now;
    G.bake();
    if (G.groundStamp() !== groundKey) {
      groundKey = G.groundStamp();
      G.groundWithoutHills(b3);
      for (const h of G.hills()) if (h.form !== 'fresh') {          // a run worn down the near side
        for (let gy = -1; gy <= 18; gy++) {
          const X = Math.round(h.x + Math.sin(gy * 0.3 + h.seed) * 0.6), Y = h.y + gy;
          b3.fillStyle = '#c6d6ec'; b3.fillRect(X - 1, Y, 3, 1);
          b3.fillStyle = '#b3c6e2'; b3.fillRect(X + 2, Y, 1, 1);
        }
      }
      shapeHills();
    }
    gg.drawImage(base3, 0, 0);
    gg.drawImage(G.ground.dust, 0, 0);
    gg.drawImage(G.ground.wear, 0, 0);
    gg.fillStyle = 'rgba(168,188,220,0.7)';
    for (const p of G.prints()) {
      if (p.boot) {
        // A faint centre for the part of the trail beyond the detailed snow.
        gg.globalAlpha = .62 * Math.max(0, 1 - p.age / G.printLife);
        gg.fillRect(p.x - .5, p.y - .5, 1, 1);
        gg.globalAlpha = 1;
      } else gg.fillRect(p.x, p.y, p.size || 1, 1);
    }
    for (const p of G.tracks()) gg.fillRect(p.x, p.y, 1, 1);
    groundTex.needsUpdate = true;
  }
  // Somebody on a hill is drawn in 2D where the picture of the hill has them, lifted by its height: so where they really
  // stand is further down the map than their y says. This finds it: the ground y whose lifted picture is at y.
  function standing(x, y) {
    let g = y;
    for (const p of G.hills()) {
      if (Math.abs(x - p.x) > 40 || y < p.y - 45 || y > p.y + 22) continue;
      for (let i = 0; i < 6; i++) g = y + G.hillAt(x - p.x, g - p.y);
    }
    return g;
  }
  // How high the ground is at a point on the map: the lie of the land (src/land.js; none, in a world from before there
  // was any), and on top of it any hill that has been put down. Past the edge of the map the land eases off to the
  // level of its lowest ground.
  function landAt(x, y) {
    if (!G.land.on) return 0;
    const out = Math.hypot(Math.max(0, -x, x - G.WW), Math.max(0, -y, y - G.WH) * DZ);
    if (!out) return G.land.h(x, y);
    const t = Math.min(1, out / EASE);
    const h = G.land.h(x, y);
    return h + (FLOOR - h) * t * t * (3 - 2 * t);
  }
  function hillOver(x, y) {
    let h = 0;
    for (const p of G.hills()) { const k = G.hillAt(x - p.x, y - p.y); if (k > h) h = k; }
    return h;
  }
  const heightAt = (x, y) => landAt(x, y) + hillOver(x, y);
  // A building on sloping ground stands level at the height of its doorstep, on a bank of snow of its own that fills
  // in under whichever side the land falls away from.
  const bankMat = new THREE.MeshLambertMaterial({ color: new THREE.Color().setStyle('#e9f0f9', SRGB) });
  function footing(it, m) {
    const s = G.land.on && G.spec(it.type);
    if (!s || s.rx < 16 || !it.wall && it.type !== 'cabin') return;
    const top = landAt(it.x, it.y);
    let low = top;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) low = Math.min(low, landAt(it.x + dx * (s.rx + 2), it.y + s.cy + dy * (s.ry + 2)));
    if (top - low < 0.6) return;
    const b = new THREE.Mesh(new THREE.BoxGeometry(s.rx * 2 + 4, top - low + 2, (s.ry * 2 + 3) * DZ), bankMat);
    b.position.set(0, -(top - low + 2) / 2 + 0.15, s.cy * DZ);
    b.castShadow = b.receiveShadow = true;
    m.add(b);
  }
  function shapeHills() {
    const key = G.land.n + ':' + G.land.kind + ':' + G.hills().map(h => h.x + ',' + h.y).join(';');
    if (key === hillKey) return;
    hillKey = key;
    // Keep the fine four-unit grid across hills. Flat expanses need no intermediate
    // vertices. Picking the rows and columns together avoids cracks at their edges.
    function grid(length, centers, radius) {
      const a = [0];
      for (let p = 4; p < length; p += 4) {
        if ((G.land.on && p % 8 === 0) || centers.some(c => Math.abs(c-p) <= radius+4)) a.push(p);
      }
      return a.concat(length);
    }
    const xs = grid(G.WW, G.hills().map(p => p.x), HRX);
    const zs = grid(G.WH * DZ, G.hills().map(p => p.y * DZ), HRY * DZ);
    const groundGeo = new THREE.PlaneGeometry(1,1,xs.length-1,zs.length-1);
    ground.geometry.dispose();
    ground.geometry = groundGeo;
    const { position, uv } = groundGeo.attributes;
    let i = 0;
    for (const z of zs) for (const x of xs) {
      position.setXYZ(i, x, heightAt(x, z / DZ), z);
      uv.setXY(i++, x / G.WW, 1 - z / (G.WH * DZ));
    }
    groundGeo.computeVertexNormals();
    groundGeo.computeBoundingSphere();
  }

  /* ---------- things standing on the snow ---------- */
  // A sprite stood upright: a unit square whose normals point at the sky, so it takes the light as the ground under it does.
  const card = new THREE.PlaneGeometry(1, 1);
  card.translate(0.5, 0.5, 0);
  { const n = card.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
  // and the same, with the picture the other way round (a card turned over would show its back, which three.js lights
  // as if it faced the ground: so it is never turned over, only given this)
  const cardM = card.clone();
  { const u = cardM.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); }
  const cardMats = new WeakMap();
  const cardMat = img => {
    let m = cardMats.get(img);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ map: tex(img), alphaTest: 0.5, side: THREE.FrontSide, shadowSide: THREE.DoubleSide });
      softShade(m);
      cardMats.set(img, m);
    }
    return m;
  };
  // A short, feathered contact shadow plus a longer one reaching away from the light.
  const shade = document.createElement('canvas');
  shade.width = shade.height = 48;
  const pen = shade.getContext('2d');
  for (let i = 0; i < 48; i++) for (let j = 0; j < 48; j++) {
    const x = (i - 24) / 24, z = j / 48;
    const foot = Math.max(0,1 - Math.hypot(x,(z-.78)*4));
    const tail = Math.max(0,1 - Math.hypot(x*1.4,(z-.43)*1.9));
    pen.fillStyle = 'rgba(22,25,59,' + Math.min(.7, foot*.85 + tail*.36) + ')';
    pen.fillRect(i,j,1,1);
  }
  const blobGeo = new THREE.PlaneGeometry(2,1).translate(0,.28,0).rotateX(-Math.PI/2);
  const blobMat = new THREE.MeshBasicMaterial({ map: tex(shade), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  const recs = new Map();                                 // entity -> what stands for it in the scene
  let frameNo = 0;
  function makeCard(e) {
    const holder = new THREE.Group(), mesh = new THREE.Mesh(card, cardMat(e.img));
    mesh.receiveShadow = true;
    holder.add(mesh);
    return { holder, mesh, img: null, kind: 'card', flip: 1 };
  }
  function setCard(r, img, ax, ay, mirror = false, scale = 1) {
    if (r.img === img && r.ax === ax && r.ay === ay && r.mirror === mirror) return;
    r.img = img; r.ax = ax; r.ay = ay; r.mirror = mirror;
    r.mesh.material = cardMat(img);
    r.mesh.geometry = mirror ? cardM : card;
    r.mesh.scale.set(img.width * scale, img.height * scale, 1);
    r.mesh.position.set(mirror ? ax - img.width * scale : -ax, ay - img.height * scale, 0);      // (mirrored about the anchor)
  }
  function blobFor(r, size) {
    if (!size) return;
    if (!r.blob) { r.blob = new THREE.Mesh(blobGeo, blobMat); scene.add(r.blob); }
    r.blob.scale.set(size * 1.3, 1, size * (6 - direction.y * 4));
    r.blob.rotation.y = Math.atan2(direction.x,direction.z);
  }
  function drop(e) {
    const r = recs.get(e);
    if (!r) return;
    if (r.kind === 'model') shadowDirty = true;
    scene.remove(r.holder);
    if (r.blob) scene.remove(r.blob);
    recs.delete(e);
  }

  // Models are made a few at a time, so that walking in on a big village does not stop the world while they are built.
  const queue = [];
  function placeItem(it) {
    let r = recs.get(it);
    if (r && r.key !== it.img) {                          // its picture changed: so may its model
      if (r.kind === 'model') { drop(it); r = null; }
      else { r.key = it.img; r.tried = false; }
    }
    if (!r) {
      r = makeCard(it); r.key = it.img; r.item = true;
      recs.set(it, r); scene.add(r.holder);
    }
    if (r.kind === 'card') {
      if (!r.tried && !r.queued) { r.queued = true; queue.push(it); }
      r.holder.visible = !it.flat;                        // (flat things are in the ground already)
      setCard(r, it.img, it.ax, it.ay);
      r.holder.position.set(it.x, heightAt(it.x, it.y), it.y * DZ);
      r.holder.rotation.y = yaw;
    } else {
      const p = r.holder.position, h = heightAt(it.x, it.y);
      if (p.x !== it.x || p.y !== h || p.z !== it.y * DZ) shadowDirty = true;
      p.set(it.x, h, it.y * DZ);
    }
    r.seen = frameNo;
  }
  function buildSome(budget) {
    const until = performance.now() + budget;
    while (queue.length && performance.now() < until) {
      const it = queue.shift(), r = recs.get(it);
      if (!r || r.kind !== 'card') continue;
      r.queued = false; r.tried = true;
      const m = modelFor(it);
      if (!m) continue;
      scene.remove(r.holder);
      const foliage = it.type === 'pine' || it.type === 'oak' || it.type === 'yule';
      m.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = !o.userData.noShadow;
        o.receiveShadow = o.castShadow && !o.userData.noReceive;
        if (o.castShadow && !foliage) {
          if (Array.isArray(o.material)) o.material.forEach(softShade);
          else softShade(o.material);
        }
      });
      const n = { holder: m, kind: 'model', key: it.img, seen: frameNo, item: true };
      m.position.set(it.x, heightAt(it.x, it.y), it.y * DZ);
      footing(it, m);
      recs.set(it, n); scene.add(m);
      shadowDirty = true;
    }
  }

  // Walkers are drawn as the 2D view draws them, but the 2D view only ever sees them from the south: here somebody
  // walking away from you shows you their back, whichever way that is on the map.
  const camF = new THREE.Vector2(), camR = new THREE.Vector2();
  function facing(r, e, fx, fy) {
    // fx, fy: the way e faces on the map. Returns the view-relative pose: 'back', 'front' or a side, with dir.
    fy *= DZ;
    const away = fx * camF.x + fy * camF.y, right = fx * camR.x + fy * camR.y;
    if (Math.abs(away) > Math.abs(right) * 1.1) return { name: away > 0 ? 'back' : 'front', dir: 1 };
    return { name: 'side', dir: right < 0 ? -1 : 1 };
  }
  function placeMover(e, kind, now) {
    let r = recs.get(e);
    if (!r) { r = makeCard(e); recs.set(e, r); scene.add(r.holder); r.px = e.x; r.py = e.y; r.fx = 0; r.fy = 1; }
    const dx = e.x - r.px, dy = e.y - r.py, d = Math.hypot(dx, dy);
    r.px = e.x; r.py = e.y;
    if (d > 0.05 && d < 20) { r.fx = r.fx * 0.6 + dx / d * 0.4; r.fy = r.fy * 0.6 + dy / d * 0.4; r.moving = now; }
    let img = e.img, ax = e.ax, ay = e.ay, mirror = false, pose = e.pose, dir = e.dir, scale = 1;
    if (kind === 'person' && !e.asIs && e.pose && (e.pose === 'front' || e.pose === 'back' || e.pose === 'side')) {
      // what way are they facing on the map? the way they are going, or, standing, the way the 2D picture has them
      let fx = r.fx, fy = r.fy;
      if (now - (r.moving || -9) > 0.4) { fx = e.pose === 'side' ? e.dir : 0; fy = e.pose === 'front' ? 1 : e.pose === 'back' ? -1 : 0; }
      const f = facing(r, e, fx, fy);
      let name = f.name, carry = e.held;
      if (e.ski) { name = 'ski' + name; carry = null; }
      pose = name; dir = f.dir;
      img = G.person(e.who, e.kid, name, e.frame || 0, f.dir, carry, e.trade);
    } else if (kind === 'beast' && e.dir) {
      // seen side on: turned to the way it faces, as it looks from here
      let fx = r.fx, fy = r.fy;
      if (now - (r.moving || -9) > 0.4) { fx = e.dir; fy = 0; }
      const right = fx * camR.x + fy * DZ * camR.y;
      if (Math.abs(right) > 0.15) r.flip = right < 0 ? -1 : 1;
      mirror = r.flip !== (e.dir < 0 ? -1 : 1);
    }
    if (kind === 'person' && img.width === 17 && pose && pose !== 'bath') {
      img = figure(e, pose, dir, img);
      scale = .25;
    } else if (kind === 'beast') {
      const detailed = pet(e);
      if (detailed) { img = detailed; scale = .5; }
    }
    setCard(r, img, ax, ay, mirror, scale);
    // Snow reflected up into faces, keeping eyes and scarf visible in the blue hour.
    if (kind === 'person' || kind === 'beast') {
      const m = r.mesh.material;
      m.emissiveMap = m.map;
      m.emissive.setScalar(.048 + lit.L * .24);
    }
    const gy = e.walker ? e.y : standing(e.x, e.y), h = heightAt(e.x, gy);
    r.holder.position.set(e.x, h + (e.z || 0), gy * DZ);
    r.holder.rotation.y = yaw;
    // The walker is absent from the village's light list. Give their hand lantern
    // the last (weakest) slot, on the side the picture shows as the camera turns.
    if (e === walker.me && e.held === 'lantern' && !e.asIs) {
      const lamp = lamps[LAMPS - 1], side = dir * 3.5;
      lamp.position.set(e.x + camR.x * side, h + 3.6, gy * DZ + camR.y * side);
      lamp.color.setRGB(.92, .60, .23, SRGB);
      lamp.intensity = Math.PI * 2.65 * lit.L;
      lamp.distance = 18;
    }
    blobFor(r, kind === 'person' ? 2.6 : kind === 'beast' ? Math.max(2, img.width * scale / 2 - 1) : 0);
    if (r.blob) { r.blob.position.set(e.x, h + 0.06, gy * DZ); r.blob.visible = !e.z && !hillOver(e.x, gy); }
    r.seen = frameNo;
  }

  /* ---------- what people have with them: a sled on its rope, a ball of snow, snow in the air, a word ---------- */
  // None of these is an entity of the scene's own: the view from above draws them as part of whoever has them. Here each
  // gets a stand-in, kept for as long as the thing it stands for is the same object.
  const proxies = new WeakMap();
  function thing(key, img, ax, ay, x, y, z, real, toCam = 0) {
    let e = proxies.get(key);
    if (!e) proxies.set(key, e = { thing: true });
    e.img = img; e.ax = ax; e.ay = ay; e.x = x; e.y = y; e.z = z; e.walker = real;
    placeMover(e, 'thing', now);
    if (toCam) { const r = recs.get(e); r.holder.position.x += Math.sin(yaw) * toCam; r.holder.position.z += Math.cos(yaw) * toCam; }
  }
  const sub = (o, k) => o['_' + k] || (o['_' + k] = {});      // a key of its own for a part of something
  // balls of snow are round, as a snowman's are: one sphere, used for all of them
  const orbGeo = new THREE.SphereGeometry(1, 10, 8), orbMat = lambert('#f8fbff'), orbs = new Map();
  function orb(key, x, gy, up, r) {
    let m = orbs.get(key);
    if (!m) { m = new THREE.Mesh(orbGeo, orbMat); m.receiveShadow = true; scene.add(m); orbs.set(key, m); }
    m.position.set(x, heightAt(x, gy) + up, gy * DZ); m.scale.setScalar(r);
    m.userData.seen = frameNo;
  }
  const ropeMat = new THREE.LineBasicMaterial({ color: new THREE.Color().setStyle('#6f5340', SRGB) }), ropes = [];
  let ropeN = 0;
  function rope(ax, ay, az, bx, by, bz) {
    let l = ropes[ropeN++];
    if (!l) { l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), ropeMat); l.frustumCulled = false; scene.add(l); ropes.push(l); }
    const p = l.geometry.attributes.position;
    p.setXYZ(0, ax, ay, az); p.setXYZ(1, bx, by, bz); p.needsUpdate = true;
    l.visible = true;
  }
  const dotsImg = (() => {                                // somebody saying something to somebody else: the bubble the view from above has
    const c = document.createElement('canvas'); c.width = 8; c.height = 7;
    const g = c.getContext('2d');
    g.fillStyle = '#f4f8fd'; g.fillRect(0, 1, 8, 4); g.fillRect(1, 0, 6, 6); g.fillRect(2, 6, 2, 1);
    g.fillStyle = '#5a6ea6'; for (let k = 0; k < 3; k++) g.fillRect(1 + k * 2, 2, 1, 1);
    return c;
  })();
  function gear(e) {
    const real = !!e.walker, gy = real ? e.y : standing(e.x, e.y);
    if (e.tow) {                                          // a sled dragged along behind (seen end on, when it is going straight away or coming straight at you)
      const s = e.tow, sy = real ? s.y : standing(s.x, s.y), dx = e.x - s.x, dz = (gy - sy) * DZ, away = dx * camF.x + dz * camF.y, right = dx * camR.x + dz * camR.y;
      const end = Math.abs(away) > Math.abs(right) * 1.6, dir = right < 0 ? -1 : 1;
      thing(s, end ? sledEnd() : sled(dir), end ? 3 : 5, end ? 2 : 4, s.x, s.y, 0, real);
      const l = Math.hypot(dx, dz) || 1;
      rope(s.x + dx / l * 4, heightAt(s.x, sy) + 2, sy * DZ + dz / l * 4, e.x, heightAt(e.x, gy) + 5, gy * DZ);
    }
    if (e.sled) {                                         // and under whoever is on one
      const s = e.sled, dir = real ? s.dir : (s.dir * camR.x < 0 ? -1 : 1);
      thing(sub(e, 'sled'), s.end ? sledEnd() : sled(dir), s.end ? 3 : 5, s.end ? 2 : 4, e.x, e.y, s.lift || 0, real, 0.7);
    }
    if (e.prop) { const p = e.prop, r = p.s || p.r * 0.9, py = real ? p.y : standing(p.x, p.y); orb(p, p.x, py, r * 0.92, r); }
    if (e.bubble > 0) thing(sub(e, 'dots'), dotsImg, 4, 7, e.x, e.y, (e.z || 0) + (e.kid ? 13 : 15), real);
  }
  // snow in the air: kicked up, shovelled, shaken off a tree. The scene keeps these as points on the picture from above
  // (a height folded into y, and the y they will land at), which is turned back into a place and a height here.
  const NBIT = 600, bitPos = new Float32Array(NBIT * 3), bitGeo = new THREE.BufferGeometry();
  bitGeo.setAttribute('position', new THREE.BufferAttribute(bitPos, 3));
  const bitMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1, sizeAttenuation: false, fog: true });
  const bitPts = new THREE.Points(bitGeo, bitMat);
  bitPts.frustumCulled = false;
  scene.add(bitPts);
  function loose() {
    let n = 0;
    for (const list of [G.bits(), G.plops()]) for (const p of list) {
      if (n >= NBIT || p.c) continue;
      bitPos[n * 3] = p.x; bitPos[n * 3 + 1] = heightAt(p.x, p.end) + Math.max(0, p.end - p.y); bitPos[n * 3 + 2] = p.end * DZ;
      n++;
    }
    bitGeo.setDrawRange(0, n);
    bitGeo.attributes.position.needsUpdate = true;
    bitMat.color.copy(scene.fog.color).multiplyScalar(1.12);
    for (const b of G.balls()) {                          // and snowballs on their way to somebody
      const x = b.x0 + (b.x1 - b.x0) * b.t, y = b.y0 + 6 + (b.y1 + 4 - b.y0 - 6) * b.t;
      orb(b, x, y, 5 + Math.sin(b.t * Math.PI) * 9, 0.9);
    }
  }

  // Past the edge of the map, a ring of woods, so the world ends in trees and not at the edge of a rectangle.
  const backdrop = [];
  {
    let seed = 7001;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const W = G.WW, D = G.WH * DZ;
    for (let i = 0; i < 520; i++) {
      const x = -260 + rnd() * (W + 520), z = -260 + rnd() * (D + 520), out = Math.max(-x, x - W, -z, z - D);
      if (out < 24 + rnd() * 30) continue;
      // a dozen trees, used over and over (each different picture is a model made afresh; the same one is shared)
      const form = rnd() < 0.15 ? 'ancient' : 'grown', seed = 1000 + Math.floor(rnd() * 12), L = look('pine', form, seed);
      const it = { type: 'pine', form, seed, uses: 0, lights: 0, x, y: z / DZ, img: L.img, ax: L.ax ?? (L.img.width >> 1), ay: L.ay ?? L.img.height, h: L.h ?? L.img.height };
      let o = modelFor(it);
      if (!o) { const r = makeCard(it); setCard(r, L.img, it.ax, it.ay); o = r.holder; o.userData.card = true; }
      else o.traverse(m => { if (m.isMesh) m.receiveShadow = true; });
      o.position.set(x, landAt(x, z / DZ) - 0.4, z);
      o.rotation.y += rnd() * 0.6 - 0.3;
      scene.add(o); backdrop.push(o);
    }
  }
  // Strings of lights hung from one thing to another: a wire with a sag in it and a bulb every few pixels, as in 2D, but
  // hanging in the air between the two. A hook is a point on the picture; its height is how far it is above the thing's foot.
  const wires = new Map(), wireMat = new THREE.LineBasicMaterial({ color: new THREE.Color().setStyle('#454a60', SRGB) });
  function removeWire(obj) {
    scene.remove(obj);
    for (const item of obj.children) item.geometry.dispose();
  }
  function placeStrings() {
    const seen = new Set();
    for (const s of G.strings()) {
      const A = G.hook(s.a, s.b.x), B = G.hook(s.b, s.a.x);
      if (!A || !B) continue;
      seen.add(s);
      const key = [A.x, A.y, B.x, B.y, s.set, s.a.y, s.b.y].join();
      const w = wires.get(s);
      if (w && w.key === key) continue;
      if (w) removeWire(w.obj);
      const a = new THREE.Vector3(A.x, s.a.y - A.y + heightAt(s.a.x, s.a.y), s.a.y * DZ), b = new THREE.Vector3(B.x, s.b.y - B.y + heightAt(s.b.x, s.b.y), s.b.y * DZ);
      const len = a.distanceTo(b), sag = Math.min(12, 2 + len * 0.07), n = Math.max(8, Math.ceil(len)), pts = [], bulbs = [];
      const set = G.lightSets[(s.set - 1) % G.lightSets.length];
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = new THREE.Vector3().lerpVectors(a, b, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        pts.push(p);
        if (i % 4 === 2 && i < n - 1) bulbs.push([p.x, p.y - .38, p.z, set[(i >> 2) % set.length]]);
      }
      const obj = new THREE.Group();
      obj.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
      obj.add(strand(strandGeometry(bulbs)));
      scene.add(obj);
      wires.set(s, { key, obj });
    }
    for (const [s, w] of wires) if (!seen.has(s)) { removeWire(w.obj); wires.delete(s); }
  }

  /* ---------- the walker, and the camera that follows them ---------- */
  let yaw = 0, pitch = .18, dist = 106;                    // the camera: which way it looks, how far down, how far back
  let swoop = null;                                       // coming down out of the view from above, or going back up
  // Watch comes down now and then to follow one of the villagers about (src/kiosk.js): then the camera trails them,
  // nobody is steered, and the walker stays wherever they were (if anyone ever went for a walk at all).
  let follow = null, snap = false;
  let over = 0;                                           // how much further down the camera looks, to see over rising ground
  const groundPlan = footprints(G, DZ);
  const walker = makeWalker(G, { DZ, ground: groundPlan });
  const target = new THREE.Vector3(), v3 = new THREE.Vector3();
  function trail(dt) {
    const e = follow, gy = standing(e.x, e.y), tx = e.x, ty = heightAt(e.x, gy) + 8 + (e.z || 0), tz = gy * DZ;
    const k = snap ? 1 : Math.min(1, dt * 2.5);      // eased, so a change of subject is a pan and not a cut, and steps of a whole pixel do not judder
    snap = false;
    target.set(target.x + (tx - target.x) * k, target.y + (ty - target.y) * k, target.z + (tz - target.z) * k);
    // round behind them, slowly, while they are going somewhere; a slow drift round them while they stand
    const r = recs.get(e);
    if (r && now - (r.moving || -9) < 0.5) {
      let dd = Math.atan2(-r.fx, -r.fy * DZ) - yaw;
      while (dd > Math.PI) dd -= Math.PI * 2;
      while (dd < -Math.PI) dd += Math.PI * 2;
      yaw += dd * Math.min(1, dt * 0.45);
    } else yaw += dt * 0.035;
  }
  function aim(dt) {
    if (follow) trail(dt);
    else target.set(walker.x, heightAt(walker.x, walker.y) + 9, walker.y * DZ);
    // drifts round behind the walker while they walk, unless you are looking round yourself
    if (!follow && walker.moving && !dragging && walker.ahead !== null && now - lookedAt > 1.2) {
      let want = walker.ahead, dd = want - yaw;
      while (dd > Math.PI) dd -= Math.PI * 2;
      while (dd < -Math.PI) dd += Math.PI * 2;
      if (Math.abs(dd) < Math.PI * 0.75) yaw += dd * Math.min(1, dt * 1.4);
    }
    // Where the land rises between the walker and the camera, the camera looks down more steeply, until it sees over.
    if (G.land.on) {
      let more = 0;
      const hid = p => { for (const t of [0.3, 0.55, 0.8, 1]) { const d = dist * t * Math.cos(p); if (target.y + dist * t * Math.sin(p) < heightAt(target.x + Math.sin(yaw) * d, (target.z + Math.cos(yaw) * d) / DZ) + 5) return true; } return false; };
      while (more < 1 && pitch + more < 1.35 && hid(pitch + more)) more += 0.04;
      over += (more - over) * Math.min(1, dt * (more > over ? 6 : 1.5));
    }
    const ch = Math.cos(pitch + over), sh = Math.sin(pitch + over);
    const px = target.x + Math.sin(yaw) * dist * ch, pz = target.z + Math.cos(yaw) * dist * ch;
    const py = target.y + dist * sh + clearance(dt, dist * ch, dist * sh);
    if (swoop) {
      const k = Math.min(1, (now - swoop.t0) / swoop.secs), u = k * k * (3 - 2 * k);
      const from = swoop.down ? swoop.high : { x: px, y: py, z: pz, tx: target.x, ty: target.y, tz: target.z };
      const to = swoop.down ? { x: px, y: py, z: pz, tx: target.x, ty: target.y, tz: target.z } : swoop.high;
      camera.position.set(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u, from.z + (to.z - from.z) * u);
      camera.lookAt(from.tx + (to.tx - from.tx) * u, from.ty + (to.ty - from.ty) * u, from.tz + (to.tz - from.tz) * u);
      if (k >= 1) { const done = swoop.done; swoop = null; if (done) done(); }
    } else {
      camera.position.set(px, py, pz);
      camera.lookAt(target);
    }
    camF.set(-Math.sin(yaw), -Math.cos(yaw)); camR.set(Math.cos(yaw), -Math.sin(yaw));
  }
  // where the view from above would be, as a camera high over the middle of it
  function above() {
    const v = G.view2d(), h = v.LH * 2.2;
    return { x: v.x, y: h * 0.9, z: (v.y + v.LH * 0.2) * DZ, tx: v.x, ty: 0, tz: v.y * DZ };
  }

  // Let foreground objects cover the walker normally. Ease the eye up if a roof or
  // a crown would swallow the camera itself. Measure from the unadjusted boom so the
  // correction cannot turn itself on and off. Never change yaw or the player's input.
  let lift = 0;
  function clearance(dt, reach, rise) {
    const sx = Math.sin(yaw), sz = Math.cos(yaw);
    let want = 0;
    for (const b of groundPlan.tall) {
      const dx = b.x - target.x, dz = b.z - target.z;
      const along = dx*sx + dz*sz, across = Math.abs(dx*sz - dz*sx);
      const tree = !b.w && b.it.type !== 'cabin';
      const radius = tree ? b.radius + 3 : b.w ? 4 : 16;
      const side = Math.abs(sz)*b.w + Math.abs(sx)*b.d + radius;
      const depth = Math.abs(sx)*b.w + Math.abs(sz)*b.d + radius;
      if (along + depth < reach*.25 || along-depth > reach+24 || across > side+20) continue;
      // A tree half way down the street may briefly obscure you. A house fills
      // the whole view, so start rising a little earlier and look over its ridge.
      const near = THREE.MathUtils.smoothstep((along+depth)/reach, tree ? .55 : .25, tree ? .92 : .69);
      const edge = 1 - THREE.MathUtils.smoothstep(across-side, 0, 20);
      const past = 1 - THREE.MathUtils.smoothstep(along-depth-reach, 0, 24);
      const top = heightAt(b.it.x, b.it.y) + b.height + 4 - target.y;
      const above = top / Math.max(.48, Math.min(1, along/reach)) - rise;
      want = Math.max(want, Math.min(above, dist*.8) * near * edge * past);
    }
    // Fast in, slower out. Start at the right height while descending from overhead.
    const change = THREE.MathUtils.damp(lift, want, want > lift ? 10 : 3.5, dt) - lift;
    lift = swoop ? want : lift + THREE.MathUtils.clamp(change, -dt*dist, dt*dist*1.6);
    return lift;
  }
  function detailByDistance() {
    for (const r of recs.values()) {
      if (r.kind !== 'model') continue;
      const m = r.holder, d = m.position.distanceToSquared(camera.position);
      if (m.userData.tips) m.userData.tips.visible = d < 330 * 330;
      m.visible = d < (scene.fog.far + 100) ** 2 || swoop !== null;
    }
  }

  /* ---------- pointer and keys ---------- */
  let dragging = null, lookedAt = -9, now = 0;
  canvas.addEventListener('pointerdown', ev => {
    if (!on || follow) return;
    canvas.setPointerCapture(ev.pointerId);
    dragging = { x: ev.clientX, y: ev.clientY, moved: 0, id: ev.pointerId };
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', ev => {
    if (!dragging || ev.pointerId !== dragging.id) return;
    const dx = ev.clientX - dragging.x, dy = ev.clientY - dragging.y;
    dragging.x = ev.clientX; dragging.y = ev.clientY; dragging.moved += Math.abs(dx) + Math.abs(dy);
    yaw -= dx * 0.006; pitch = Math.max(0.01, Math.min(1.25, pitch + dy * 0.004));
    lookedAt = now;
  });
  const letGo = ev => {
    if (!dragging || ev.pointerId !== dragging.id) return;
    const tap = dragging.moved < 6;
    dragging = null; canvas.style.cursor = '';
    if (tap && ev.type === 'pointerup') tapAt(ev.clientX, ev.clientY);
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener('wheel', ev => { if (!on || follow) return; ev.preventDefault(); dist = Math.max(40, Math.min(460, dist * Math.exp(ev.deltaY * 0.0012))); }, { passive: false });
  // A tap: on someone or something, go and touch it; on the snow, walk there.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function tapAt(cx, cy) {
    const b = canvas.getBoundingClientRect();
    ndc.set((cx - b.left) / b.width * 2 - 1, -((cy - b.top) / b.height * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const targets = [ground], owners = new Map();
    for (const [item, r] of recs) {
      if (item.thing || !r.holder.visible) continue;
      targets.push(r.holder);
      owners.set(r.holder, item);
    }
    const hits = ray.intersectObjects(targets, true);
    for (const h of hits) {
      // At low camera angles even small rises can hide a target.
      if (h.object === ground) { walker.goTo(h.point.x, h.point.z / DZ, null); return; }
      let holder = h.object;
      while (holder && holder.visible && !owners.has(holder)) holder = holder.parent;
      if (!owners.has(holder)) continue;
      const item = owners.get(holder), r = recs.get(item);
      if (r.kind === 'card') {
        // Only the painted pixels count, never the empty space around the walker.
        const p = pixels(r.img);
        if (!p.at(Math.floor(h.uv.x*p.w), Math.floor((1-h.uv.y)*p.h))) continue;
      }
      if (item === walker.me) walker.touch();
      else walker.goTo(item.x, item.walker === undefined && item.pose ? standing(item.x, item.y) : item.y + 2, item);
      return;
    }
    const t = ray.ray.direction.y < -0.001 ? -ray.ray.origin.y / ray.ray.direction.y : -1;
    if (t > 0) walker.goTo(ray.ray.origin.x + ray.ray.direction.x * t, (ray.ray.origin.z + ray.ray.direction.z * t) / DZ, null);
  }
  const keys = new Set();
  const KEYS = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r' };
  window.addEventListener('keydown', ev => {
    if (!on || follow || ev.metaKey || ev.ctrlKey || ev.altKey || ev.target instanceof HTMLInputElement) return;
    const k = ev.key.toLowerCase();
    if (KEYS[k]) { keys.add(KEYS[k]); ev.preventDefault(); }
    else if (k === 'shift') keys.add('run');
    else if (k === 'e' || k === ' ' || k === 'enter') { if (ev.target instanceof HTMLButtonElement) return; walker.touch(); ev.preventDefault(); }
    else if (k === 'c') walker.dress();
    else if (k === 'q') { yaw += 0.35; lookedAt = now; }
    else if (k === 'r') { yaw -= 0.35; lookedAt = now; }
  });
  window.addEventListener('keyup', ev => { const k = ev.key.toLowerCase(); if (KEYS[k]) keys.delete(KEYS[k]); if (k === 'shift') keys.delete('run'); });
  window.addEventListener('blur', () => keys.clear());

  /* ---------- size ---------- */
  const fullBudget = 420000, lowBudget = 125000;
  let size = '', slowFrames = 0, pixelBudget = fullBudget;
  function fit() {
    const w = canvas.clientWidth || 800, h = canvas.clientHeight || 600;
    // Independent of the zoom upstairs. Keep integer-sized pixels at normal window sizes
    // and bound both the fill rate and the size of the colour/depth buffers on big screens.
    const px = Math.max(Math.min(2, Math.max(w, h) / 500), 1, Math.sqrt(w * h / pixelBudget));
    const W = Math.ceil(w / px), H = Math.ceil(h / px), k = W + 'x' + H;
    if (k === size) return;
    size = k;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }

  /* ---------- the light now, as the 2D view has it ---------- */
  const direction = new THREE.Vector3(), lampList = [];
  function light(t) {
    const li = G.light(), time = G.time(), night = li.night;
    const d = (time - G.sunrise) / (G.sunset - G.sunrise);
    const twilight = Math.max(0, 1 - Math.min(Math.abs(time - G.sunrise), Math.abs(time - G.sunset)) / 1.45);
    // Use the whole fade at either end of the daylight curve. The direction can
    // switch hemispheres safely once the last direct light is gone.
    const day = li.sun[0] > 0;
    const el = day ? Math.max(.09, .54 * Math.sin(Math.PI * d)) : .17;
    const az = day ? 1.16 - 2.32 * d : .22 - .078 * (time < 12 ? time + 5 : time - 19);
    direction.set(Math.sin(az) * Math.cos(el), Math.sin(el), (day ? 1 : -1) * Math.cos(az) * Math.cos(el));

    // Blue skylight on top and muted snow bounce underneath. Reserve some headroom for
    // bright roofs and snowbanks facing the sun. Moonlight is cooler and much more oblique.
    const [r,g,b] = li.amb;
    amb.color.setRGB((r + 16*night) / 255, (g + 13*night) / 255, (b - 13*night) / 255, SRGB);
    amb.groundColor.copy(amb.color).multiplyScalar(.64);
    amb.groundColor.r *= 1.35;
    const mn = night * li.moon;
    sun.color.setRGB(...li.sun.map((v, i) => v / 100 * [.59,.56,.45][i] + mn * [.053,.064,.104][i]));
    sun.intensity = Math.PI / Math.max(.36, Math.sin(el));
    sun.position.copy(target).addScaledVector(direction, 600);
    sun.target.position.copy(target);
    // Redraw when a change would actually move a shadow. Throttle construction bursts.
    if (shadowTime < 0 || (shadowDirty && now - shadowTime > .15) ||
        direction.distanceToSquared(shadowDir) > .000025 || target.distanceToSquared(shadowCenter) > 32*32) {
      sun.shadow.needsUpdate = true;
      shadowTime = now; shadowDirty = false; shadowDir.copy(direction); shadowCenter.copy(target);
    }
    const mist = G.sky.mist;
    scene.fog.near = 85 * (1 - .65 * mist);
    scene.fog.far = 870 * (1 - .66 * mist);
    scene.fog.color.setRGB((r + li.sun[0] * .59 + 44*night + 60*twilight) / 255,
      (g + li.sun[1] * .64 + 42*night + 32*twilight) / 255,
      (b + li.sun[2] * .65 + 21*night) / 255, SRGB);
    paintSky(G, li, direction, twilight);

    // Keep the six strongest nearby sources. A street lamp reaches further than a
    // window, and shouldn't go out when several rooms in the same house light up.
    const Lk = li.L;
    lampList.length = 0;
    if (Lk > .01) for (const l of G.lights(t)) {
      const dx = l.x - target.x, dz = l.y * DZ - target.z, dist2 = dx*dx + dz*dz;
      if (dist2 > 260*260) continue;
      const score = (dist2 + 144) / (l.rx * Math.max(1, l.c[0]));
      let i = lampList.length;
      while (i && lampList[i-1].score > score) i--;
      if (i >= LAMPS) continue;
      lampList.splice(i, 0, { l, score });
      if (lampList.length > LAMPS) lampList.pop();
    }
    for (let i = 0; i < LAMPS; i++) {
      const p = lamps[i], l = lampList[i]?.l;
      if (!l) { p.intensity = 0; continue; }
      const h = l.up || 7, z = l.y * DZ + (l.dz || 0);
      p.position.set(l.x, h + heightAt(l.x, z / DZ), z);
      p.color.setRGB(l.c[0] / 210, l.c[1] / 205, l.c[2] / 160, SRGB);
      p.intensity = Math.PI * Lk * (l.rx >= 35 ? 15 : 6);
      p.distance = l.rx * 1.28;
    }
    return { t, dark: night, L: Lk };
  }

  /* ---------- snow in the air ---------- */
  const white = new THREE.Color(0xffffff);
  const NFLAKE = 3000, flakePos = new Float32Array(NFLAKE * 3), flakeSeed = new Float32Array(NFLAKE * 3);
  for (let i = 0; i < NFLAKE; i++) { flakeSeed[i * 3] = Math.random(); flakeSeed[i * 3 + 1] = Math.random(); flakeSeed[i * 3 + 2] = Math.random(); }
  const flakeGeo = new THREE.BufferGeometry();
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1, sizeAttenuation: false, fog: true }));
  flakes.frustumCulled = false;
  scene.add(flakes);
  function snow(t) {
    const n = G.still ? 0 : Math.round(NFLAKE * Math.min(1, (G.sky.fall || 0) * 0.62));
    flakes.material.color.copy(scene.fog.color).lerp(white, .65);
    flakeGeo.setDrawRange(0, n);
    const B = 200, wind = (G.sky.wind || 0) * 0.6;
    for (let i = 0; i < n; i++) {
      const a = flakeSeed[i * 3], b = flakeSeed[i * 3 + 1], c = flakeSeed[i * 3 + 2];
      const fall = 9 + c * 12, y = 145 - (t * fall + b * 145) % 145;
      const x = ((a * B * 2 + t * wind + Math.sin(t * (0.6 + c) + a * 40) * 4) % (B * 2) + B * 2) % (B * 2);
      const z = ((c * 977 % 1) * B * 2);
      flakePos[i * 3] = target.x - B + x; flakePos[i * 3 + 1] = y - 25 + target.y; flakePos[i * 3 + 2] = target.z - B + z;
    }
    flakeGeo.attributes.position.needsUpdate = true;
  }

  /* ---------- every frame ---------- */
  let on = false, fps = 0, lastNow = 0, lit = { t: 0, dark: 0, L: 0 };
  function frame(dt, wall, draw = true) {                  // (draw: false runs a step without the picture, for a script in a hurry)
    now += dt; frameNo++;
    // Ignore loading, hidden tabs and scripted simulation steps. On a sustained slow
    // device step down once, keeping integer pixel art and the same light and detail.
    if (pixelBudget === fullBudget && draw && !swoop && !queue.length && wall > 0 && wall < .25) {
      slowFrames = Math.max(0, slowFrames + (wall > .036 ? 1 : -1));
      if (slowFrames > 24) pixelBudget = lowBudget;
    }
    fit();
    groundPlan.refresh();
    if (!follow) walker.update(dt, keys, yaw, dragging);
    aim(dt);
    const t = G.clock();
    lit = light(t);
    paintGround(now, G.groundStamp() !== groundKey);
    for (const it of G.items()) if (!it.away && (!it.flat || hasModel(it.type))) placeItem(it);
    ropeN = 0;
    for (const v of G.people()) if (!v.hide) { placeMover(v, 'person', now); gear(v); }
    for (const o of G.dogs()) if (!o.hide) placeMover(o, 'beast', now);
    for (const o of G.cats()) if (!o.hide) placeMover(o, 'beast', now);
    for (const o of G.herd()) if (o.lag <= 0) placeMover(o, 'beast', now);
    const fox = G.fox();
    if (fox) placeMover(fox, 'beast', now);
    for (const o of G.others()) if (o.img) placeMover(o, o.who !== undefined && o.pose ? 'person' : o.dir ? 'beast' : 'thing', now);
    if (!follow) { placeMover(walker.me, 'person', now); gear(walker.me); }
    const pl = walker.pile();                             // a snowman as far as it has got
    if (pl) { orb(pl, pl.x, pl.y, 3.1, 3.5); if (pl.n > 1) orb(sub(pl, 'two'), pl.x, pl.y, 6.5, 2.4); }
    loose();
    for (let i = ropeN; i < ropes.length; i++) ropes[i].visible = false;
    for (const [k, m] of orbs) if (m.userData.seen !== frameNo) { scene.remove(m); orbs.delete(k); }
    for (const b of backdrop) {
      b.visible = b.position.distanceToSquared(camera.position) < (scene.fog.far + 40) ** 2;
      if (b.userData.tips) b.userData.tips.visible = b.position.distanceToSquared(camera.position) < 330 * 330;
      if (b.userData.card) b.rotation.y = yaw;
    }
    for (const [e, r] of recs) {
      if (r.seen !== frameNo) drop(e);
      else if (r.holder.userData.update) r.holder.userData.update(e, lit);
    }
    placeStrings();
    buildSome(on ? 6 : 0);
    snow(t);
    if (draw) {
      detailByDistance();
      paintBoots(target, t);
      lightStrands(G.still ? 0 : t, lit.L, canvas.height, scene.fog);
      present(lit.L);
    }
    const real = performance.now();
    if (lastNow) fps = fps * 0.95 + 1000 / Math.max(1, real - lastNow) * 0.05;
    lastNow = real;
  }

  return {
    // o.follow: somebody to follow about, for Watch, instead of a walker to steer
    enter(o = {}) {
      on = true; size = ''; lift = 0;
      for (const v of G.people()) v.route = null;
      if (!o.follow) { slowFrames = 0; pixelBudget = fullBudget; }
      follow = o.follow || null; snap = true;
      if (follow) { yaw = 0; pitch = 0.4; dist = 125; trail(0); }
      else { walker.arrive(G.view2d()); yaw = 0; pitch = .18; dist = 106; }
      paintGround(0, true);
      const high = above();
      swoop = { down: true, t0: now, secs: G.still ? 0.01 : 1.6, high };
    },
    leave() {
      on = false; keys.clear();
      for (const v of G.people()) v.route = null;
      if (follow) G.lookAt(follow.x, follow.y - 10); else { walker.leave(); G.lookAt(walker.x, walker.y - 10); }
      follow = null;
    },
    // what there is to do where the walker stands (a label for the button), doing it, and a line about it
    route: (m, x, y) => groundPlan.route(m, x, y, true),
    offer: () => walker.offer(), act: () => walker.touch(), hint: () => walker.hint(), busy: () => walker.busy(), pile: () => walker.pile(),
    state: () => walker.state(), face: (x, y) => walker.turn(x, y), driftBy: (x, y, r) => G.driftAt(x, y, r),
    // where somebody's head is on the page (null if it is out of the picture): for the words over it
    project(e, up = 13) {
      const gy = e.walker ? e.y : standing(e.x, e.y);
      v3.set(e.x, heightAt(e.x, gy) + (e.z || 0) + up, gy * DZ).project(camera);
      if (v3.z > 1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.05) return null;
      const b = canvas.getBoundingClientRect();
      return [b.left + (v3.x + 1) / 2 * b.width, b.top + (1 - v3.y) / 2 * b.height];
    },
    // follow somebody else (eased over to them)
    follow(e) { if (e) follow = e; },
    following: () => follow,
    fps: () => fps,
    frame,
    me: walker.me,                                       // (the view from above shows them too, standing where they left off)
    info: () => ({ x: Math.round(walker.x), y: Math.round(walker.y), up: recs.get(walker.me) ? +recs.get(walker.me).holder.position.y.toFixed(1) : null, over: +over.toFixed(2), lift: +lift.toFixed(1), yaw: +yaw.toFixed(2), pitch: +pitch.toFixed(2), dist: Math.round(dist), fps: Math.round(fps),
      following: follow ? follow.name || '?' : null, shown: recs.size, models: [...recs.values()].filter(r => r.kind === 'model').length, queued: queue.length, doing: walker.doing() }),
    // for scripts: put the camera somewhere, and the walker
    pose(o) { swoop = null; if (o.yaw !== undefined) yaw = o.yaw; if (o.pitch !== undefined) pitch = o.pitch; if (o.dist !== undefined) dist = o.dist; if (o.x !== undefined) walker.put(o.x, o.y); lookedAt = now; },
    walkTo: (x, y) => walker.goTo(x, y, null),
    buildAll() { while (queue.length) buildSome(1000); }
  };
}
