// The clearing in three dimensions, with a figure of your own walking about in it.
//
// Nothing here changes the scene: main.js goes on running it exactly as before, and this only draws it, from behind
// whoever is walking, in place of the view from above. G (scene3 in main.js) is how it reads the scene.
//
// The look: drawn small and blown up without smoothing, as the 2D view is, with a finer grid for things seen up close.
// The same painted ground carries both the standing models and the moving ones. Upright cards stand in
// for scenery while the models are being built.
import * as THREE from 'three';
import { tex, lambert, pixels, DZ, VERTEX, parts } from './kit.js';
import { HRX, HRY, look, animalFrame } from '../sprites.js';
import { modelFor, hasModel } from './models.js';
import { figure } from './figures.js';
import { animalGeometry } from './models-animals.js';
import { sledGeometry, cutterGeometry, DECK, HITCH } from './models-sleds.js';
import { skyline } from './skyline.js';
import { finish, softShade } from './finish.js';
import { lightStrands, strand, strandGeometry } from './lights.js';
import { footprints } from './footprints.js';
import { bootprints } from './bootprints.js';
import { wax } from '../ice-lights.js';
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
    return { holder, mesh, img: null, kind: 'card' };
  }
  function setCard(r, img, ax, ay) {
    if (r.img === img && r.ax === ax && r.ay === ay) return;
    r.img = img; r.ax = ax; r.ay = ay;
    r.mesh.material = cardMat(img);
    r.mesh.scale.set(img.width, img.height, 1);
    r.mesh.position.set(-ax, ay - img.height, 0);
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
  const queue = [], treeSpots = new Map();
  function placeItem(it) {
    let r = recs.get(it);
    if (r && (r.key !== it.img || r.ice !== it.ice)) {   // a pond can change shape without changing its picture
      if (r.kind === 'model') { drop(it); r = null; }
      else { r.key = it.img; r.ice = it.ice; r.tried = false; }
    }
    if (!r) {
      r = makeCard(it); r.key = it.img; r.ice = it.ice;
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
      r.holder.userData.occupants?.(it,treeSpots);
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
      const n = { holder: m, kind: 'model', key: it.img, ice: it.ice, seen: frameNo };
      m.position.set(it.x, heightAt(it.x, it.y), it.y * DZ);
      footing(it, m);
      recs.set(it, n); scene.add(m);
      m.userData.occupants?.(it,treeSpots);
      shadowDirty = true;
    }
  }

  /* ---------- moving models ---------- */
  // Keep the object (including its tap target) as the pose changes. Only static
  // scenery casts into the shadow map. Movers get a little pool of shade at their feet.
  const coats = VERTEX.clone();
  softShade(coats);
  function moving(key, geo, x, y, z, size, build) {
    let r = recs.get(key);
    if (r?.kind === 'card') {
      if (!geo && !build) { placeCard(key); return; }
      drop(key); r = null;
    }
    if (!r) {
      const holder = build ? build(coats) : geo ? new THREE.Mesh(geo, coats) : modelFor(key.it);
      if (!holder) { placeCard(key); return; }
      holder.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = !m.userData.noShadow; } });
      r = { holder, kind: 'moving' };
      recs.set(key, r); scene.add(holder);
    }
    if (geo) r.holder.geometry = geo;
    r.seen = frameNo;
    const h = heightAt(x, y);
    r.holder.position.set(x, h + z, y * DZ);
    blobFor(r, size);
    if (r.blob) {
      r.blob.position.set(x, h+.07, y*DZ);
      r.blob.visible = !!size && z < 1.5 && !hillOver(x,y);
    }
    return r;
  }
  function animal(e) {
    const frame = animalFrame(e.img);
    if (!frame) {
      if (recs.get(e)?.kind === 'moving') drop(e);
      placeCard(e);
      return;
    }
    const y = standing(e.x, e.y);
    const r = moving(e, animalGeometry(frame), e.x, y, e.z || 0, e.sh === false ? 0 : e.shade || e.img.width*.34);
    r.role = frame.type;
    const dir = e.dir || frame.dir, dx = e.x - (r.x ?? e.x), dz = (y - (r.y ?? y))*DZ, d = Math.hypot(dx,dz);
    // A pause keeps the last heading, unless the animal actually turns to look at something.
    if (e.facing != null && frame.type === 'deer') {
      const prev = r.holder.rotation.y, delta = e.facing - prev;
      r.holder.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * .3;
      r.moved = true;
    } else if (d > .012 && d < 12) {
      const a = -Math.atan2(dz, dx), prev = r.holder.rotation.y;
      const delta = Math.atan2(Math.sin(a-prev), Math.cos(a-prev));
      r.holder.rotation.y = r.moved ? prev + delta * Math.min(1, .31 + d*.19) : a;
      r.moved = true;
    } else if (r.dir !== dir || d >= 12) {
      r.holder.rotation.y = dir < 0 ? Math.PI : 0;
      r.moved = false;
    }
    r.dir = dir; r.x = e.x; r.y = y;
    if (e.pet > 0 && !follow) {
      const a = -Math.atan2((walker.y-y)*DZ,walker.x-e.x), prev = r.holder.rotation.y;
      r.holder.rotation.y += Math.atan2(Math.sin(a-prev),Math.cos(a-prev))*.32;
    }
    if (frame.type === 'squirrel') r.holder.rotation.z = e.phase === 'up' ? 1.36 : e.phase === 'down' ? -1.36 : 0;
  }

  // In the map a bird's height is folded into its y. Find the two perches in the
  // landscape and fly the same eased arc between them, even across a change of level.
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  function perch(out, spot, x, y) {
    if (spot.following) return out.set(x,heightAt(x,y),y*DZ);
    const it = spot.on || spot;
    let h = heightAt(it.x, it.y), z = it.y * DZ;
    if (it.type === 'cabin') {
      const chimney = recs.get(it)?.holder.userData.perch;
      if (chimney) return out.set(it.x+chimney[0], h+chimney[1], z+chimney[2]);
      return out.set(it.x+it.chim[0], h-it.chim[1], z-12);
    }
    if (!spot.on) {
      const tree = recs.get(it)?.holder, tip = tree?.userData.tip || 0, angle = tree?.rotation.y || 0;
      return out.set(it.x+tip*Math.cos(angle), h+it.h-.62, z-tip*Math.sin(angle));
    }
    if (it.type === 'feeder') {
      if (y >= it.y) return out.set(x,heightAt(x,y),y*DZ);
      const roof = y <= it.y-12;
      return out.set(x,h+(roof ? 12.8 : 8),z+(roof ? 0 : it.form === 'busy' ? 3.44 : 1.71));
    }
    const reach = it.hw * (it.type === 'pine' ? 1-(it.y-y)/it.h : .65);
    return out.set(x,h+it.y-y,z+Math.sqrt(Math.max(0,reach*reach-(x-it.x)**2)));
  }
  function bird(b) {
    const r = moving(b, animalGeometry(animalFrame(b.img)), b.x, b.y, 0, 0);
    r.role = 'bird';
    r.pickable = b.p >= 1 && !!(b.f || b.at);
    const dest = b.f ? b.s : b.at || b.to;
    if (dest && !b.exit) perch(to, dest, b.f ? b.tx : b.x, b.f ? b.ty : b.y);
    else to.set(b.x,heightAt(b.x,b.y)+30,b.y*DZ);
    if (b.p < 1) {
      if (b.from) perch(from,b.from,b.fx,b.fy);
      else from.set(b.fx,to.y+105,to.z-210);
      if (b.exit) to.set(b.f ? b.tx : b.exit[0],from.y+105,from.z-210);
      const p = b.p*b.p*(3-2*b.p);
      r.holder.position.lerpVectors(from,to,p);
      r.holder.position.y += Math.sin(b.p*Math.PI)*(b.arc ?? 10);
      r.holder.rotation.y = -Math.atan2(to.z-from.z,to.x-from.x);
    } else {
      r.holder.position.copy(to);
      r.holder.rotation.y = b.dir < 0 ? Math.PI : 0;
    }
  }

  // People stand on the same ground as their boots. A turn of the camera never
  // changes the direction of a face, a pair of skis or a tool in someone's hand.
  function placePerson(e, dt) {
    const me = e === walker.me, y = me ? e.y : standing(e.x,e.y);
    const spot = treeSpots.get(e);
    const r = moving(e,null,e.x,y,e.z || 0,spot || e.sled || e.riding || e.pose === 'bath' ? 0 : 2.6,figure);
    r.role = 'person';
    const m = r.holder, dx = e.x-(r.x ?? e.x), dz = (y-(r.y ?? y))*DZ;
    r.x = e.x; r.y = y;
    if (spot) {
      // Use the tree's actual position and turn, including on sloping ground.
      spot.getWorldPosition(m.position);
      spot.getWorldQuaternion(m.quaternion);
      if (spot.userData.approach) m.position.lerp(v3.set(e.x,heightAt(e.x,y),y*DZ),spot.userData.approach);
      r.moving = -9;
      m.userData.pose(e,dt,spot.userData);
      return;
    }
    const p = e.pose, d = Math.hypot(dx,dz);
    const target = e.greet > 0 && e.chat || e.gaze > 0 && e.gazeAt || e.prop;
    if (me && !e.prop) r.angle = Math.atan2(walker.face.x,walker.face.y);
    else if (e.seat && e.z > 0) r.angle = Math.PI;
    else if (target) r.angle = Math.atan2(target.x-e.x,(target.y-e.y)*DZ);
    else if (d > .015 && d < 20 && !e.riding) {
      const a = Math.atan2(dx,dz), prev = r.angle ?? a;
      r.angle = prev + Math.atan2(Math.sin(a-prev),Math.cos(a-prev)) * Math.min(1,dt*14);
      r.moving = now;
    } else if (r.angle === undefined || now-(r.moving ?? -9) > .24 || d >= 20) {
      if (p === 'back' || p === 'upback') r.angle = Math.PI;
      else if (p === 'front' || p === 'up' || p === 'bath') r.angle = 0;
      else if (p !== 'skate' && p !== 'lie') r.angle = e.dir*Math.PI/2;
    }
    m.rotation.set(0,r.angle ?? 0,0);
    // The map puts a sitter just beyond the backrest. Rest their hips on the seat.
    if (e.seat && e.z > 0) { m.position.z += 3; m.position.y += .88; }
    m.userData.pose(e,dt);
  }

  // A bubble is still a picture, as is the fallback for an unknown visitor.
  function placeCard(e) {
    let r = recs.get(e);
    if (!r) { r = makeCard(e); recs.set(e,r); scene.add(r.holder); }
    setCard(r,e.img,e.ax,e.ay);
    const y = e.walker ? e.y : standing(e.x,e.y);
    r.holder.position.set(e.x,heightAt(e.x,y)+(e.z || 0),y*DZ);
    r.holder.rotation.y = yaw;
    r.seen = frameNo;
  }

  function handLights() {
    if (!lit.L) return;
    for (let i=0; i<lampList.length; i++) {
      const v = lampList[i].l.carrier;
      if (v && !recs.get(v)?.holder.userData.lamp(lamps[i].position)) lamps[i].intensity = 0;
    }
    // The walker isn't in the village list. Lend their lantern the weakest slot.
    const lamp = lamps[LAMPS-1];
    if (!follow && recs.get(walker.me).holder.userData.lamp(lamp.position)) {
      lamp.color.setRGB(.92,.60,.23,SRGB);
      lamp.intensity = Math.PI * 2.65 * lit.L;
      lamp.distance = 18;
    }
  }

  /* ---------- what people have with them: a sled on its rope, a ball of snow, snow in the air, a word ---------- */
  // None of these is an entity of the scene's own: the view from above draws them as part of whoever has them. Here each
  // gets a stand-in, kept for as long as the thing it stands for is the same object.
  const sub = (o, k) => o['_' + k] || (o['_' + k] = {});      // a key of its own for a part of something
  // balls of snow are round, as a snowman's are: one sphere, used for all of them
  const orbGeo = new THREE.SphereGeometry(1, 10, 8), orbMat = lambert('#f8fbff'), orbs = new Map();
  function orbMesh(key, r) {
    let m = orbs.get(key);
    if (!m) { m = new THREE.Mesh(orbGeo, orbMat); m.receiveShadow = true; scene.add(m); orbs.set(key, m); }
    m.scale.setScalar(r);
    m.userData.seen = frameNo;
    return m;
  }
  function orb(key, x, gy, up, r) {
    orbMesh(key,r).position.set(x, heightAt(x, gy) + up, gy * DZ);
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
  // The sled's heading comes from its tow line or velocity, never from the camera.
  // Sample under the runners at both ends so they follow the hill. The hitch and
  // the seat use that same transform, including when they leave the jump together.
  const hitch = new THREE.Vector3(), grip = new THREE.Vector3();
  function sledFor(e, gy) {
    const tow = e.tow, s = tow || e.sled, puller = tow ? e : s.to;
    const x = tow ? s.x : e.x, y = tow ? e.walker ? s.y : standing(x,s.y) : gy;
    const air = tow ? 0 : s.lift ?? Math.max(0,e.z-2);
    const r = moving(sub(e,'sled'), sledGeometry(s.load), x, y, air, 3.86);
    r.pickable = !!(e.walker && tow);
    r.role = 'sled';
    const m = r.holder;
    let dx = s.fx, dz = s.fz;
    if (puller) {
      const py = puller === e ? gy : standing(puller.x,puller.y);
      dx = puller.x-x; dz = (py-y)*DZ;
    } else if (!e.walker && r.x !== undefined) {
      dx = x-r.x; dz = (y-r.y)*DZ;
    }
    if (Math.hypot(dx,dz) > .02) r.angle = -Math.atan2(dz,dx);
    else if (r.angle === undefined) r.angle = puller ? (s.dir < 0 ? Math.PI : 0) : -Math.PI/2;
    r.x = x; r.y = y;
    const a = r.angle, u = Math.cos(a)*3.6, v = -Math.sin(a)*3.6/DZ;
    const slope = air ? 0 : Math.atan2(heightAt(x+u,y+v)-heightAt(x-u,y-v),7.2);
    m.rotation.set(0,a,slope,'YXZ');
    if (puller) {
      const hand = recs.get(puller)?.holder.userData.hand(grip);
      hitch.set(HITCH,2.34,0).applyQuaternion(m.quaternion).add(m.position);
      if (hand) rope(hitch.x,hitch.y,hitch.z,hand.x,hand.y,hand.z);
    }
    if (!tow) {
      const rider = recs.get(e).holder;
      rider.position.set(-.72,DECK,0).applyQuaternion(m.quaternion).add(m.position);
      rider.quaternion.copy(m.quaternion);
      rider.rotateY(Math.PI/2);
    }
  }
  function team(rig) {
    const { cutter, horse, hx, hy, sx, sy } = rig;
    const a = -Math.atan2((hy-sy)*DZ,hx-sx);
    const cart = moving(cutter,cutterGeometry(),sx,sy,0,8).holder;
    const pony = moving(horse,animalGeometry(animalFrame(horse.img)),hx,hy,horse.z,5.6).holder;
    recs.get(cutter).role = 'sleigh'; recs.get(horse).role = 'horse';
    cart.rotation.y = pony.rotation.y = a;
    // Shafts at either flank, then reins up to the driver's mittens.
    for (const s of [-1,1]) for (const reins of [false,true]) {
      if (reins) { from.set(8.47,7.61,s*2); to.set(3.94,7.64,s*2.23); }
      else { from.set(11,4.26,s*3.5); to.set(-.5,6,s*2.34); }
      from.applyQuaternion(cart.quaternion).add(cart.position);
      to.applyQuaternion(pony.quaternion).add(pony.position);
      rope(from.x,from.y,from.z,to.x,to.y,to.z);
    }
    rig.call?.seats.forEach((v,k,seats) => {
      const rider = v?.riding && recs.get(v);
      if (!rider) return;
      const side = k && seats[1] && seats[2] ? (k === 2 ? 2.4 : -2.4) : 0;
      rider.holder.rotation.y = a + Math.PI/2;
      rider.holder.position.set(k === 0 ? -8 : -1.87,5.12,side)
        .applyQuaternion(cart.quaternion).add(cart.position);
    });
  }
  function gear(e) {
    const real = !!e.walker, gy = real ? e.y : standing(e.x, e.y);
    if (e.tow || e.sled) sledFor(e,gy);
    if (e.prop) {
      const p = e.prop, r = p.s || p.r*.9;
      // The village draws even a tiny ball seven units ahead. In Walk keep its
      // near side in reach as it grows. The player's ball has live collisions.
      if (real || e.pose === 'bend') orb(p,p.x,real ? p.y : standing(p.x,p.y),r*.92,r);
      else {
        const a = recs.get(e).angle, reach = 2.5+r;
        orb(p,e.x+reach*Math.sin(a),gy+reach*Math.cos(a)/DZ,r*.92,r);
      }
    }
    if (e.bubble > 0) {
      const dot = sub(e,'dots');
      Object.assign(dot, { thing: true, img: dotsImg, ax: 4, ay: 7, x: e.x, y: e.y, z: (e.z || 0)+(e.kid ? 13 : 15), walker: real });
      placeCard(dot);
    }
  }
  // The pitched handle stays on the pail until it is lifted off the frozen cup.
  const pail = parts().drum(0,0,0,3,3,5,'#a77248',10).drum(0,5,0,2.6,2.6,.1,'#6bb4dc');
  for (const y of [1,4]) pail.drum(0,y,0,3.12,3.12,.55,'#665762',10);
  for (const x of [-2.9,2.9]) pail.box(x,4,0,.38,4,.38,'#5d4351');
  const bucket = pail.box(0,8,0,6,.46,.46,'#75524a').geometry();
  const cup = parts().drum(0,0,0,3.4,3.4,1.4,'#97cce5',8);
  for (let i=0;i<8;i++) {
    const a = i*Math.PI/4;
    cup.box(Math.sin(a)*3,1,Math.cos(a)*3,2.4,3+i%3*.35,.85,
      {t:'#eeffff',s:i%2 ? '#9bcedc' : '#c1f4ff'},[0,a,0]);
  }
  const shell = cup.geometry(), bright = new THREE.MeshBasicMaterial({vertexColors:true});
  const flames = wax.map(colour => parts().drum(0,1.4,0,2.65,2.65,2.2,colour,8)
    .box(0,3.6,0,1.8,1.55,1.8,'#ffac49').box(0,4.8,0,.9,1.8,.9,'#fffac7').geometry());
  const streaks = wax.map(colour => parts().box(0,0,0,4,.05,.66,colour)
    .box(-.4,0,1.3,3,.05,.5,colour).box(.6,0,2.8,1.9,.05,.36,colour).geometry());
  function candle(l) {
    moving(l,l.stage === 'pail' ? bucket : shell,l.x,l.y,0,3).pickable = false;
    if (l.stage !== 'lit') return;
    const flame = moving(sub(l,'fire'),flames[l.hue],l.x,l.y,0,0);
    const gleam = moving(sub(l,'gleam'),streaks[l.hue],l.ix,l.iy,.32,0);
    flame.pickable = gleam.pickable = false;
    flame.holder.material = gleam.holder.material = bright;
    gleam.holder.rotation.y = Math.atan2(l.ix-l.x,DZ*(l.iy-l.y));
    flame.holder.scale.y = 1+.043*Math.sin(l.x+G.clock()*6);
  }
  const crusts = parts().box(-2,0,0,2,1,1.5,'#b56835').box(1,0,-1,1,.7,1,'#cc8e4a').box(2,0,1,.8,.5,.8,'#d7a365').geometry();
  const puck = parts().drum(0,0,0,1,1,.52,'#231e2c').geometry();
  // snow in the air: kicked up, shovelled, shaken off a tree. The scene keeps these as points on the picture from above
  // (a height folded into y, and the y they will land at), which is turned back into a place and a height here.
  const NBIT = 600, bitPos = new Float32Array(NBIT * 3), bitGeo = new THREE.BufferGeometry();
  bitGeo.setAttribute('position', new THREE.BufferAttribute(bitPos, 3));
  const bitCol = new Float32Array(NBIT * 3), tint = new THREE.Color();
  bitGeo.setAttribute('color',new THREE.BufferAttribute(bitCol,3));
  const bitMat = new THREE.PointsMaterial({ vertexColors: true, size: 1.5, sizeAttenuation: false, fog: true });
  const bitPts = new THREE.Points(bitGeo, bitMat);
  bitPts.frustumCulled = false;
  scene.add(bitPts);
  function loose() {
    let n = 0;
    // Snow and seed land at end. A spark rises from its fixed groundY.
    for (const list of [G.bits(), G.plops(), G.sparks()]) for (const p of list) {
      const y = p.groundY ?? p.end;
      if (y == null || n >= NBIT || G.still) continue;
      bitPos[n*3] = p.x; bitPos[n*3+1] = heightAt(p.x,y) + Math.max(0,y-p.y); bitPos[n*3+2] = y * DZ;
      if (p.groundY != null) tint.setRGB(1.4,.9-.7*p.age/p.life,.06);
      else if (p.c) tint.setRGB(p.c[0]/255,p.c[1]/255,p.c[2]/255,SRGB);
      else tint.copy(scene.fog.color).multiplyScalar(1.12);
      tint.toArray(bitCol,n*3);
      n++;
    }
    bitGeo.setDrawRange(0, n);
    bitGeo.attributes.position.needsUpdate = bitGeo.attributes.color.needsUpdate = true;
    // The map folds a treehouse throw's height into y. Take the release point
    // once, from the actual mitten, so the ball starts up on the balcony.
    for (const b of G.balls()) {
      const m = orbMesh(b,.9), data = m.userData;
      if (!data.release) {
        const y = b.y0+6;
        data.release = recs.get(b.from)?.holder.userData.hand(new THREE.Vector3(),1)
          || new THREE.Vector3(b.x0,heightAt(b.x0,y)+5,y*DZ);
        data.end = new THREE.Vector3(b.x1,heightAt(b.x1,b.y1+4)+5,(b.y1+4)*DZ);
      }
      m.position.lerpVectors(data.release,data.end,b.t);
      m.position.y += Math.sin(b.t*Math.PI)*9;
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
  const bowMat = VERTEX.clone();
  bowMat.emissive.setStyle('#651d13', SRGB);   // a little light from the bulbs either side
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
      const key = [A.x, A.y, B.x, B.y, s.set, s.a.y, s.b.y, s.paper?.set].join();
      const w = wires.get(s);
      if (w && w.key === key) continue;
      if (w) removeWire(w.obj);
      const a = new THREE.Vector3(A.x, s.a.y - A.y + heightAt(s.a.x, s.a.y), s.a.y * DZ), b = new THREE.Vector3(B.x, s.b.y - B.y + heightAt(s.b.x, s.b.y), s.b.y * DZ);
      // Hook a garland higher on the trunk or extend the finial on a low
      // lantern. Leave room for the tails of the bow and a passing woolly hat.
      const spruce = s.ribbon && parts();
      if (spruce) for (const [p, it] of [[a, s.a], [b, s.b]]) {
        const lift = 20 + heightAt(it.x, it.y) - p.y;
        if (lift <= 0) continue;
        if (it.type === 'lantern') {
          spruce.box(p.x, p.y - .25, p.z, .78, lift + .6, .78, '#343449');
          spruce.box(p.x, p.y + lift, p.z, 1.25, 1.25, 1.25, '#e5b05b');
        }
        p.y += lift;
      }
      const len = a.distanceTo(b), sag = Math.min(s.ribbon ? 4 : 12, 2 + len * 0.07), n = Math.max(8, Math.ceil(len)), pts = [], bulbs = [];
      const set = G.lightSets[(s.set - 1) % G.lightSets.length];
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = new THREE.Vector3().lerpVectors(a, b, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        pts.push(p);
        if (i % 4 === 2 && i < n - 1) bulbs.push([p.x, p.y - .38, p.z, set[(i >> 2) % set.length]]);
      }
      const obj = new THREE.Group();
      obj.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
      if (spruce) {
        const angle = -Math.atan2(b.z - a.z, b.x - a.x);
        for (let i = 1; i < pts.length; i += 2) {
          const p = pts[i];
          spruce.box(p.x, p.y - .6, p.z, 2.7, 1.1, 1.1, { t:'#769781', s:i % 4 === 1 ? '#295849' : '#3e7459' }, [0, angle, i % 4 === 1 ? .24 : -.24]);
        }
        const mid = pts[n >> 1], bow = parts();
        for (const side of [-1,1]) {
          bow.box(side * 1.6, -1, 0, 2.4, 2, 1.7, { t:'#ed7866', s:'#bb3533' }, [0,0,side * .18]);
          bow.box(side * 1.65, -3.5, 0, 1.05, 3.6, .65, '#b93431', [0,0,side * .36]);
        }
        bow.box(0,-.65,0,1.3,1.4,2.1,'#efb852');
        const knot = new THREE.Mesh(bow.geometry(), bowMat);
        knot.position.copy(mid); knot.rotation.y = angle;
        for (const bulb of bulbs) bulb[1] -= .65;
        if (s.paper) for (const i of [0,1]) {
          const p = pts[Math.round(n * (i ? .75 : .25))];
          spruce.box(p.x, p.y - 2, p.z, .21, 2, .21, '#b08b54');
          bulbs.push([p.x, p.y - 3.2, p.z, G.lightSets[s.paper.set - 1][i], 2]);
        }
        obj.add(new THREE.Mesh(spruce.geometry(), VERTEX), knot);
      }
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
  let follow = null, snap = false, atRest = false, settling = 0;
  let over = 0;                                           // how much further down the camera looks, to see over rising ground
  const groundPlan = footprints(G, DZ);
  const walker = makeWalker(G, { DZ, ground: groundPlan, recs });
  const target = new THREE.Vector3(), v3 = new THREE.Vector3();
  function trail(dt) {
    const e = follow, gy = standing(e.x, e.y), tx = e.x, ty = heightAt(e.x, gy) + 8 + (e.z || 0), tz = gy * DZ;
    const k = snap ? 1 : Math.min(1, dt * 2.5);      // eased, so a change of subject is a pan and not a cut, and steps of a whole pixel do not judder
    snap = false;
    target.set(target.x + (tx - target.x) * k, target.y + (ty - target.y) * k, target.z + (tz - target.z) * k);
    // round behind them, slowly, while they are going somewhere; a slow drift round them while they stand
    const r = recs.get(e);
    if (r && now - (r.moving || -9) < 0.5) {
      let dd = r.holder.rotation.y + Math.PI - yaw;
      while (dd > Math.PI) dd -= Math.PI * 2;
      while (dd < -Math.PI) dd += Math.PI * 2;
      yaw += dd * Math.min(1, dt * 0.45);
    } else yaw += dt * 0.035;
  }
  function aim(dt) {
    if (follow) trail(dt);
    else {
      // Ease the change of place when getting on or off a seat. Keep the
      // usual direct response for footsteps and for steering a sled.
      v3.set(walker.x, heightAt(walker.x, walker.y) + 9 + (walker.me.sled ? 0 : walker.me.z), walker.y * DZ);
      if (atRest !== walker.resting()) { atRest = walker.resting(); settling = .36; }
      settling -= dt;
      target.lerp(v3, snap || settling <= 0 ? 1 : 1-Math.exp(-14*dt));
      snap = false;
    }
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
    unpoint();
    canvas.setPointerCapture(ev.pointerId);
    dragging = { x: ev.clientX, y: ev.clientY, moved: 0, id: ev.pointerId };
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', ev => {
    if (!dragging && on && !follow && ev.pointerType === 'mouse' && (ev.movementX || ev.movementY)) {
      pointAt(ev.clientX,ev.clientY);
      return;
    }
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
  canvas.addEventListener('wheel', ev => { if (!on || follow) return; unpoint(); ev.preventDefault(); dist = Math.max(40, Math.min(460, dist * Math.exp(ev.deltaY * 0.0012))); }, { passive: false });
  // A tap: on someone or something, go and touch it; on the snow, walk there.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function onSnow(x,y) {
    const item = G.surface(x,y);
    return { x,y, item: item?.type === 'hill' ? null : item };
  }
  function pick(cx, cy) {
    const b = canvas.getBoundingClientRect();
    ndc.set((cx - b.left) / b.width * 2 - 1, -((cy - b.top) / b.height * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const targets = [ground], owners = new Map();
    for (const [item, r] of recs) {
      if (item.thing || r.pickable === false || !r.holder.visible) continue;
      targets.push(r.holder);
      owners.set(r.holder, item);
    }
    const hits = ray.intersectObjects(targets, true);
    for (const h of hits) {
      // At low camera angles even small rises can hide a target.
      if (h.object === ground) return onSnow(h.point.x,h.point.z / DZ);
      let holder = h.object, part;
      while (holder && holder.visible && !owners.has(holder)) {
        if (holder.userData.part) part = holder.userData.part;
        holder = holder.parent;
      }
      if (!owners.has(holder)) continue;
      const item = owners.get(holder), r = recs.get(item), mat = h.object.material;
      // See through the empty corners of sprites and cut-out leaves.
      const img = r.kind === 'card' ? r.img : mat.alphaTest && mat.map?.image;
      if (img?.getContext && h.uv) {
        const p = pixels(img);
        if (!p.at(Math.floor(h.uv.x*p.w), Math.floor((1-h.uv.y)*p.h))) continue;
      }
      const x = h.point.x, y = h.point.z/DZ;
      if (item.type === 'fire' && Math.abs(x-item.x) > 11) part = x < item.x ? 0 : 1;
      if (r.role === 'sled') return { item: walker.me, part: 'sled', x, y };
      if (item.type === 'hill' || item.type === 'pond' && !part || item.type === 'square' && h.point.y-heightAt(x,y) < .6) return onSnow(x,y);
      return { item,part,x,y };
    }
    const t = ray.ray.direction.y < -0.001 ? -ray.ray.origin.y / ray.ray.direction.y : -1;
    if (t > 0) return onSnow(ray.ray.origin.x + ray.ray.direction.x * t, (ray.ray.origin.z + ray.ray.direction.z * t) / DZ);
  }
  function tapAt(x,y) {
    const hit = pick(x,y);
    if (!hit) return;
    if (hit.part === 'sled') walker.takeSled();
    else if (hit.item === walker.me) walker.touch();
    else walker.goTo(hit.x,hit.y,hit.item ? hit : null);
  }
  // Only cast after the pointer settles. The cost of testing all the tiny
  // pieces of a tree shouldn't be paid every frame while looking around.
  const tip = document.createElement('div');
  tip.className = 'walk-tip'; tip.hidden = true;
  document.body.appendChild(tip);
  let hover, pointed;
  function unpoint() {
    clearTimeout(hover);
    tip.hidden = true; pointed = null;
    if (!dragging) canvas.style.cursor = '';
  }
  function pointAt(x,y) {
    unpoint();
    hover = setTimeout(() => {
      const hit = pick(x,y), label = hit?.item && walker.preview(hit);
      if (!label) return;
      pointed = { hit, at: recs.get(hit.item)?.holder.position.clone(), eye: camera.position.clone() };
      canvas.style.cursor = 'pointer';
      tip.textContent = label; tip.hidden = false;
      tip.style.left = Math.max(4,Math.min(innerWidth-tip.offsetWidth-4,x+13))+'px';
      tip.style.top = (y > 40 ? y-32 : y+18)+'px';
    },85);
  }
  canvas.addEventListener('pointerleave',unpoint);
  const keys = new Set();
  const KEYS = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r' };
  window.addEventListener('keydown', ev => {
    if (!on || follow || ev.metaKey || ev.ctrlKey || ev.altKey || ev.target instanceof HTMLInputElement) return;
    unpoint();
    const k = ev.key.toLowerCase();
    if (KEYS[k]) { keys.add(KEYS[k]); ev.preventDefault(); }
    else if (k === 'shift') keys.add('run');
    else if (k === 'e' || k === ' ' || k === 'enter') { if (ev.repeat || ev.target instanceof HTMLButtonElement) return; walker.touch(); ev.preventDefault(); }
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
    coats.color.setScalar(1 + lit.L*.85);             // a little snow light on the darker coats at dusk
    paintGround(now, G.groundStamp() !== groundKey);
    treeSpots.clear();
    for (const it of G.items()) if (!it.away && (!it.flat || hasModel(it.type))) placeItem(it);
    ropeN = 0;
    for (const it of G.stalls()) placeItem(it);
    buildSome(on ? 6 : 0);
    for (const v of G.people()) if (!v.hide) placePerson(v,dt);
    for (const v of G.people()) if (!v.hide) gear(v);
    for (const o of G.dogs()) if (!o.hide) animal(o);
    for (const o of G.cats()) if (!o.hide) animal(o);
    for (const o of G.herd()) if (o.lag <= 0) animal(o);
    const fox = G.fox();
    if (fox) animal(fox);
    for (const o of G.yard()) if (o.hay) placeItem(o); else animal(o);
    for (const o of G.visitors()) {
      if (o.it) {
        moving(o,null,o.x,standing(o.x,o.y),o.z,3.4);
        recs.get(o).role = 'visitor';
      }
      else animal(o);
    }
    for (const b of G.birds()) bird(b);
    for (const b of G.tits()) bird(b);
    for (const l of G.candles.all()) candle(l);
    for (const w of G.works()) if (G.fresh(w)) {
      const c = w.scraps;
      moving(c,crusts,c.x,c.y,0,0).pickable = false;
    }
    const rig = G.team();
    if (!follow) { placePerson(walker.me,dt); gear(walker.me); }
    if (rig) team(rig);
    for (const p of G.ponds()) if (p.puck) moving(p.puck,puck,p.puck.x,p.puck.y,.05,0).role = 'puck';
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
      if (r.seen !== frameNo) { drop(e); continue; }
      r.holder.userData.update?.(e, lit);
      if (r.nudge > 0) {
        r.nudge = Math.max(0,r.nudge-dt);
        r.holder.rotation.z = Math.sin(r.nudge*42)*r.nudge*.12;
      }
    }
    if (pointed) {
      const { hit, at, eye } = pointed, pos = recs.get(hit.item)?.holder.position;
      if (eye.distanceToSquared(camera.position) > 1 || at && (!pos || at.distanceToSquared(pos) > 1)
          || walker.preview(hit) !== tip.textContent) unpoint();
    }
    placeStrings();
    snow(t);
    if (draw) {
      handLights();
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
      on = false; keys.clear(); dragging = null; unpoint();
      for (const v of G.people()) v.route = null;
      if (follow) G.lookAt(follow.x, follow.y - 10); else { walker.leave(); G.lookAt(walker.x, walker.y - 10); }
      follow = null;
    },
    // what there is to do where the walker stands (a label for the button), doing it, and a line about it
    route: (m, x, y) => groundPlan.route(m, x, y, true), clear: groundPlan.clear,
    offer: () => walker.offer(), act: () => walker.touch(), hint: () => walker.hint(), busy: () => walker.busy(), pile: () => walker.pile(),
    state: () => walker.state(), face: (x, y) => walker.turn(x, y), driftBy: (x, y, r) => G.driftAt(x, y, r),
    // where somebody's head is on the page (null if it is out of the picture): for the words over it
    project(e, up = 13) {
      const m = recs.get(e)?.holder;
      if (!m) return null;
      m.localToWorld(v3.set(0,up+1,0));
      v3.project(camera);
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
      following: follow ? follow.name || '?' : null, shown: recs.size, models: [...recs.values()].filter(r => r.kind === 'model' || r.kind === 'moving').length, queued: queue.length, doing: walker.doing() }),
    // for scripts: put the camera somewhere, and the walker
    pose(o) { swoop = null; if (o.yaw !== undefined) yaw = o.yaw; if (o.pitch !== undefined) pitch = o.pitch; if (o.dist !== undefined) dist = o.dist; if (o.x !== undefined) { walker.put(o.x, o.y); snap = true; } lookedAt = now; },
    walkTo: (x, y) => walker.goTo(x, y, null),
    buildAll() { while (queue.length) buildSome(1000); }
  };
}
