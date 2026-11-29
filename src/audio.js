// Sound: a music-box waltz in D that loops with variations, a little wind, and short synthesised effects.
// Everything is generated with Web Audio; there are no audio files. Nothing plays until start() runs from a user gesture.

const AC = window.AudioContext || window.webkitAudioContext;
let ac = null, master, musicG, musicWet, sfxG, sfxWet, noiseBuf, windG, windF;
let musicOn = true, sfxOn = true, night = false;
let barN = 0, nextT = 0, windT = 0, lastChirp = -1, lastCoin = -1;

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

/* ---------- the tune ---------- */
const BPM = 92, BEAT = 60 / BPM;
// root (bass) and three chord notes around middle C
const CH = {
  D: [50, [62, 66, 69]], G: [43, [62, 67, 71]], Bm: [47, [62, 66, 71]],
  A: [45, [61, 64, 69]], Fs: [42, [61, 66, 69]], Em: [40, [59, 64, 67]]
};
const BARS = ['D', 'D', 'G', 'D', 'Bm', 'G', 'A', 'A', 'D', 'Fs', 'G', 'D', 'Em', 'A', 'D', 'D'];
// melody, one entry per bar: [beat, midi note]
const TUNE = [
  [[0, 69], [1, 74], [2, 78]],
  [[0, 81], [2, 78]],
  [[0, 79], [2, 76]],
  [[0, 78]],
  [[0, 74], [1, 78], [2, 83]],
  [[0, 83], [2, 79]],
  [[0, 76], [1, 81], [2, 79]],
  [[0, 76]],
  [[0, 69], [1, 74], [2, 78]],
  [[0, 81], [2, 85]],
  [[0, 83], [1.5, 81], [2, 79]],
  [[0, 78], [2, 74]],
  [[0, 76], [1, 79], [2, 83]],
  [[0, 81], [1, 79], [2, 76]],
  [[0, 74]],
  [[2, 69]]
];
// D major pentatonic: placing things plays one of these, low on the left of the field and high on the right
const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83];
const note = x => PENTA[Math.max(0, Math.min(9, Math.floor(x * 10)))];

/* ---------- voices ---------- */
function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function out(node, dest, wet, pan) {
  if (pan && ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(p); node = p;
  }
  node.connect(dest);
  if (wet) node.connect(wet);
}
function tone(type, f, t, a, peak, dec, dest, wet, pan, f2) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + dec);
  env(g, t, a, peak, dec);
  o.connect(g); out(g, dest, wet, pan);
  o.start(t); o.stop(t + a + dec + 0.05);
}
function bell(m, t, vel, dest, wet, pan) {
  const f = mtof(m);
  tone('sine', f, t, 0.004, 0.26 * vel, 1.5, dest, wet, pan);
  tone('sine', f * 3.01, t, 0.003, 0.05 * vel, 0.32, dest, wet, pan);
  tone('triangle', f * 2, t, 0.004, 0.03 * vel, 0.7, dest, null, pan);
}
function noise(t, a, dur, peak, type, f1, f2, q, dest, pan) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true;
  fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f1, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + dur);
  env(g, t, a, peak, dur);
  s.connect(fl); fl.connect(g); out(g, dest, null, pan);
  s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05);
}

/* ---------- music ---------- */
function bar(i, t0) {
  const k = i % 16, pass = Math.floor(i / 16) % 3, ch = CH[BARS[k]];
  const hum = () => (Math.random() - 0.5) * 0.014;
  tone('triangle', mtof(ch[0]), t0, 0.02, 0.13, 1.5, musicG);
  for (const b of [1, 2]) ch[1].forEach((m, j) => tone('sine', mtof(m), t0 + b * BEAT + j * 0.012 + hum() + 0.01, 0.006, 0.034, 0.5, musicG, musicWet));
  if (pass < 2) {
    // first time through as written, second time an octave down; at night it always sits low and soft
    const low = pass === 1 || night;
    for (const [b, m] of TUNE[k]) bell(m - (low ? 12 : 0), t0 + b * BEAT + hum() + 0.01, low ? 0.7 : 0.85, musicG, musicWet);
  } else if (Math.random() < 0.6) {
    // third time the tune rests and a few high notes answer the chords
    const m = ch[1][Math.floor(Math.random() * 3)] + 24;
    bell(m, t0 + (1 + Math.floor(Math.random() * 2)) * BEAT + BEAT / 2, 0.32, musicG, musicWet);
  }
}
function pump() {
  if (!ac) return;
  const now = ac.currentTime;
  if (now >= windT) {
    windT = now + 2.5 + Math.random() * 3;
    windG.gain.setTargetAtTime(0.012 + Math.random() * 0.04, now, 1.4);
    windF.frequency.setTargetAtTime(260 + Math.random() * 420, now, 1.8);
  }
  if (!musicOn) { nextT = 0; return; }
  if (nextT < now) nextT = now + 0.08;
  while (nextT < now + 0.4) { bar(barN++, nextT); nextT += BEAT * 3; }
}

function start() {
  if (!AC) return;
  if (ac) { if (ac.state === 'suspended' && !document.hidden) ac.resume(); return; }
  ac = new AC();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
  master = ac.createGain(); master.gain.value = 0.85;
  master.connect(comp); comp.connect(ac.destination);

  // one shared echo; each bus has its own send so muting a bus silences its tail too
  const dl = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter();
  dl.delayTime.value = 0.42; fb.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 2200;
  dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(master);

  const bus = (on, wetAmt) => {
    const g = ac.createGain(), w = ac.createGain();
    g.gain.value = on ? 1 : 0; w.gain.value = on ? wetAmt : 0;
    g.connect(master); w.connect(dl);
    return [g, w];
  };
  [musicG, musicWet] = bus(musicOn, 0.3);
  [sfxG, sfxWet] = bus(sfxOn, 0.22);

  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // wind: filtered noise that swells and drops on its own
  const ws = ac.createBufferSource();
  ws.buffer = noiseBuf; ws.loop = true;
  windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 400; windF.Q.value = 0.7;
  windG = ac.createGain(); windG.gain.value = 0.0001;
  ws.connect(windF); windF.connect(windG); windG.connect(sfxG);
  ws.start();

  if (ac.state === 'suspended') ac.resume();
  setInterval(pump, 100);
  pump();
  document.addEventListener('visibilitychange', () => { if (document.hidden) ac.suspend(); else ac.resume(); });
}

function setBus(g, w, on, wetAmt) {
  if (!ac) return;
  g.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.03);
  w.gain.setTargetAtTime(on ? wetAmt : 0, ac.currentTime, 0.03);
}

/* ---------- effects ---------- */
const live = () => ac && sfxOn;
const pos = x => (x - 0.5) * 1.3;                       // 0..1 across the field -> stereo position

export const Snd = {
  start,
  setMusic(on) { musicOn = on; if (ac) setBus(musicG, musicWet, on, 0.3); },
  setSfx(on) { sfxOn = on; if (ac) setBus(sfxG, sfxWet, on, 0.22); },
  setNight(n) { night = n; },

  place(type, x) {
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x), m = note(x);
    noise(t, 0.004, 0.11, 0.15, 'bandpass', 1500, 500, 0.8, sfxG, pan);      // the crunch of snow
    switch (type) {
      case 'pine':
        tone('triangle', mtof(m), t + 0.02, 0.004, 0.2, 0.4, sfxG, sfxWet, pan);
        break;
      case 'oak':
        tone('triangle', mtof(m - 12), t + 0.02, 0.004, 0.24, 0.3, sfxG, sfxWet, pan);
        tone('sine', mtof(m), t + 0.02, 0.003, 0.06, 0.15, sfxG, null, pan);
        break;
      case 'rock':
        tone('sine', 150, t, 0.003, 0.36, 0.2, sfxG, null, pan, 55);
        noise(t, 0.003, 0.08, 0.18, 'lowpass', 500, 200, 0.7, sfxG, pan);
        break;
      case 'cabin':
        for (let i = 0; i < 3; i++) {
          tone('sine', 190, t + i * 0.1, 0.003, 0.28, 0.09, sfxG, null, pan, 110);
          noise(t + i * 0.1, 0.002, 0.05, 0.18, 'bandpass', 420, 0, 3, sfxG, pan);
        }
        [62, 66, 69, 74].forEach((n, i) => bell(n, t + 0.36 + i * 0.09, 0.6, sfxG, sfxWet, pan));
        break;
      case 'lantern':
        bell(m + 12, t + 0.02, 0.7, sfxG, sfxWet, pan);
        bell(m + 19, t + 0.11, 0.4, sfxG, sfxWet, pan);
        break;
      case 'snowman':
        [0, 4, 7].forEach((d, i) => tone('sine', mtof(m - 12 + d) * 1.5, t + i * 0.09, 0.004, 0.22, 0.14, sfxG, sfxWet, pan, mtof(m - 12 + d)));
        break;
      case 'pond':
        tone('sine', mtof(m), t, 0.02, 0.14, 0.7, sfxG, sfxWet, pan, mtof(m + 12));
        bell(m + 12, t + 0.14, 0.5, sfxG, sfxWet, pan);
        break;
    }
  },
  remove(x) {
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    noise(t, 0.01, 0.16, 0.14, 'highpass', 2600, 900, 0.7, sfxG, pan);
    tone('triangle', mtof(note(x)), t, 0.004, 0.14, 0.22, sfxG, null, pan, mtof(note(x) - 12));
  },
  nope() {
    if (!live()) return;
    const t = ac.currentTime + 0.01;
    tone('triangle', 196, t, 0.003, 0.12, 0.07, sfxG);
    tone('triangle', 165, t + 0.09, 0.003, 0.12, 0.09, sfxG);
  },
  tick() {
    if (!live()) return;
    tone('sine', 880, ac.currentTime + 0.005, 0.002, 0.07, 0.04, sfxG);
  },
  chirp(x) {
    if (!live() || ac.currentTime - lastChirp < 0.5) return;
    lastChirp = ac.currentTime;
    const t = ac.currentTime + 0.01, pan = pos(x), f = 3000 + Math.random() * 700;
    for (let i = 0; i < 3; i++) tone('sine', f * (1 + i * 0.06), t + i * 0.085, 0.006, 0.045, 0.05, sfxG, sfxWet, pan, f * 1.32);
  },
  coin(x) {                                               // a snowflake earned: barely there, since it happens a lot
    if (!live() || ac.currentTime - lastCoin < 0.35) return;
    lastCoin = ac.currentTime;
    tone('sine', 1760, ac.currentTime + 0.01, 0.003, 0.03, 0.12, sfxG, sfxWet, pos(x), 2093);
  },
  arrive() {
    if (!live()) return;
    const t = ac.currentTime + 0.05;
    [74, 78, 81, 86].forEach((n, i) => bell(n, t + i * 0.1, 0.55, sfxG, sfxWet));
  },
  plop(x) {
    if (!live()) return;
    noise(ac.currentTime + 0.01, 0.004, 0.12, 0.05, 'lowpass', 520, 220, 0.6, sfxG, pos(x));
  },
  swish(x) {
    if (!live()) return;
    noise(ac.currentTime + 0.01, 0.12, 0.28, 0.03, 'bandpass', 2800, 4800, 1.4, sfxG, pos(x));
  },
  door(x) {
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('sine', 230, t, 0.003, 0.12, 0.06, sfxG, null, pan, 150);
    noise(t, 0.002, 0.04, 0.08, 'bandpass', 800, 0, 2, sfxG, pan);
  }
};
