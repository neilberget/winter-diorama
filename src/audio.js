// Sound: a music-box waltz in D that loops with variations, a little wind, and short synthesised effects.
// Everything is generated with Web Audio; there are no audio files. Nothing plays until start() runs from a user gesture.

import { BEAT, CH, BARS1, BARS2, TUNE1, TUNE2, PENTA, note } from './waltz.js';

const AC = window.AudioContext || window.webkitAudioContext;
let ac = null, master, musicG, musicWet, sfxG, sfxWet, noiseBuf, windG, windF;
let musicOn = true, sfxOn = true, night = false;
let doorBell = false, tunes = 1, gale = 0;
let barN = 0, nextT = 0, windT = 0, lastChirp = -1, lastCoin = -1;
let memory, requested = false, villageAt = -Infinity, local = null, intro = -1;
let lesson = null, phrase = null, lastPhrase = null, skate = false, iceBar = 0, recital = 0;
const SLOW = 60 / 70;
const strikes = [];

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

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
// Remember only the next few note times. The diary follows the audio clock, including
// when the tab is asleep or the simulation has been paused.
function markPhrase(k, t) {
  for (const [j, [b]] of memory.score.tune[k].entries()) strikes.push({ at: t + b * BEAT, i: k * 3 + j });
  if (strikes.length > 10) strikes.splice(0, strikes.length - 10);
}

// Echoes of the village belong to the music bus, even when the effects are off.
function colours(k, t, ch, low) {
  const { smith, lamps, water, hill } = memory.past;
  const soft = low ? 0.6 : 1;
  if (doorBell && [2, 3, 10, 11].includes(k)) sleighBell(t, soft * 0.68, -0.35, musicG, musicWet);
  if (smith && [5, 6, 11].includes(k)) {
    for (const b of [1, 1.5, 2]) hammer(t + b * BEAT, b === 1, 0.32, musicG, musicWet, soft * 0.5);
  }
  if (lamps && (k === 8 || k === 9)) {
    for (const [b, m] of memory.score.tune[k]) bell(m + 12, t + b * BEAT + 0.05, 0.16 * soft, musicG, musicWet, -0.38);
  }
  if (water && k === 4) for (const b of [1, 2]) bell(ch[1][b] + 12, t + b * BEAT, 0.24 * soft, musicG, musicWet, 0.28);
  if (hill && k === 12) ch[1].forEach((m, j) => tone('triangle', mtof(m), t + (2 - j) * BEAT / 2, 0.004, 0.05 * soft, 0.25, musicG, musicWet, -0.2));
}

function bar(i, t0) {
  // The original waltzes keep alternating. A village's own tune takes the second pass.
  const k = i % 16, pass = Math.floor(i / 16) % 3, two = tunes > 1 && Math.floor(i / 48) % 2 === 1;
  if (!k) {
    local = pass === 1 ? memory?.score : null;
    if (local) villageAt = t0;
  }
  if (pass === 2 && k < 2 && memory?.score) {
    // The grove on its own again, an octave lower, before the waltz rests.
    markPhrase(k, t0);
    for (const [b, m] of memory.score.tune[k]) bell(m - 12, t0 + b * BEAT, 0.53, musicG, musicWet);
    return;
  }
  const chords = local ? local.chords : two ? BARS2 : BARS1, tune = local ? local.tune : two ? TUNE2 : TUNE1;
  const ch = CH[chords[k]];
  if (local && k % 8 < 2) markPhrase(k % 8, t0);
  const hum = () => (Math.random() - 0.5) * 0.014;
  tone('triangle', mtof(ch[0]), t0, 0.02, 0.13, 1.5, musicG);
  for (const b of [1, 2]) ch[1].forEach((m, j) => tone('sine', mtof(m), t0 + b * BEAT + j * 0.012 + hum() + 0.01, 0.006, 0.034, 0.5, musicG, musicWet));
  if (pass < 2) {
    // Before there is a local tune, the second pass plays an octave down.
    const low = (pass === 1 && !local) || night;
    for (const [b, m] of tune[k]) bell(m - (low ? 12 : 0), t0 + b * BEAT + hum() + 0.01, low ? 0.7 : 0.85, musicG, musicWet);
    if (local) colours(k, t0, ch, low);
  } else if (Math.random() < 0.6) {
    // third time the tune rests and a few high notes answer the chords
    const m = ch[1][Math.floor(Math.random() * 3)] + 24;
    bell(m, t0 + (1 + Math.floor(Math.random() * 2)) * BEAT + BEAT / 2, 0.32, musicG, musicWet);
  }
}
// Keep the village's actual melody, with time between strokes on the ice.
function iceWaltz(k, t) {
  const score = memory?.score, [bass,chord] = CH[(score?.chords || BARS1)[k]];
  tone('sine', mtof(bass), t, .09, .12, 2.2, musicG, musicWet);
  chord.forEach((m,i) => tone('triangle', mtof(m), t + (1+i*.5)*SLOW, .05, .04, .96, musicG, musicWet, -.2));
  for (const [b,n] of (score?.tune || TUNE1)[k]) bell(n-12, t + b*SLOW, .6, musicG, musicWet, .15);
}
function pump() {
  if (!ac) return;
  const now = ac.currentTime;
  if (now >= windT) {
    windT = now + (2.5 + Math.random() * 3) * (1 - gale * 0.6);
    windG.gain.setTargetAtTime(0.012 + Math.random() * 0.04 + gale * (0.16 + Math.random() * 0.1), now, 1.4);
    windF.frequency.setTargetAtTime(260 + Math.random() * 420 + gale * 260, now, 1.8);
  }
  if (!musicOn) { nextT = 0; return; }
  if (nextT < now) nextT = now + 0.08;
  while (nextT < now + 0.4) {
    let beat = BEAT;
    if (requested) {
      recital = 16; iceBar = 0; phrase = null;
      barN = Math.floor(barN / 48) * 48 + 16;
      intro = 0; villageAt = nextT; requested = false; lesson = null;
    }
    if (intro >= 0) {
      // The sound of planting, on its own for two bars before the same notes come back as bells.
      markPhrase(intro, nextT);
      for (const [b, n] of memory.score.tune[intro]) {
        const t = nextT + b * BEAT;
        tone('triangle', mtof(n), t, 0.004, 0.17, 0.4, musicG, musicWet, -0.12);
        tone('sine', mtof(n), t + 0.01, 0.01, 0.034, 1.4, musicG, musicWet, -0.12);
      }
      if (++intro === 2) intro = -1;
    } else if (lesson) {
      // Let the waltz wait two bars. The smaller voice answers an octave up.
      const reply = lesson.reply;
      if (!reply) lesson.start = nextT;
      lesson.notes.forEach((m, i) => bell(reply ? m : m - 12, nextT + i * BEAT, reply ? .56 : .7, musicG, musicWet, reply ? .22 : -.22));
      if (reply) lesson = null;
      else lesson.reply = true;
    } else if (recital) {
      bar(barN++, nextT);
      recital--;
    } else if (phrase) {
      // Same three pitches, but the child answers the bells in a softer reed voice.
      const { notes, child } = phrase;
      notes.forEach((m,i) => {
        const t = nextT + i * BEAT;
        if (child) {
          tone('triangle', mtof(m), t, .08, .12, .95, musicG, musicWet, .18);
          tone('sine', mtof(m+12), t, .12, .025, .6, musicG, musicWet, .18);
        } else bell(m, t, .63, musicG, musicWet, -.18);
      });
      lastPhrase = { notes, child, at: nextT };
      phrase = null;
    } else if (skate || iceBar % 4) {
      beat = SLOW;
      iceWaltz(iceBar++ % 16, nextT);
    } else {
      iceBar = 0;
      bar(barN++, nextT);
    }
    nextT += beat * 3;
  }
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

function sleighBell(t, v, pan, dest, wet) {
  for (let i = 0; i < 4; i++) tone('sine', 3100 + i * 430 + Math.random() * 90, t + i * 0.012, 0.002, 0.022 * v, 0.16, dest, wet, pan);
}
function hammer(t, first, pan, dest, wet, v) {
  const f = (first ? 1560 : 1480) + Math.random() * 60;
  tone('sine', f, t, 0.001, (first ? 0.07 : 0.05) * v, 0.22, dest, wet, pan);
  tone('sine', f * 2.76, t, 0.001, 0.025 * v, 0.09, dest, wet, pan);
  tone('triangle', 260, t, 0.001, 0.05 * v, 0.03, dest, null, pan, 140);
}

export const Snd = {
  start,
  listen(m) { memory = m; },
  skating(on) { skate = on; },
  phrase(notes, child = false) {
    if (!musicOn || ac?.state !== 'running' || requested || recital || intro >= 0) return;
    if (!child && (phrase || ac.currentTime - lastPhrase?.at < 14)) return;
    phrase = { notes, child };
  },
  playingNow() { return { skate, iceBar, lastPhrase, phrase, bpm: iceBar ? 70 : 92 }; },
  lesson(notes) {
    if (!musicOn || ac?.state !== 'running' || requested || intro >= 0 || lesson) return;
    const cue = lesson = { notes, reply: false, start: Infinity };
    return () => (ac.currentTime - cue.start) / BEAT;
  },
  waltz() { if (musicOn && memory?.score) requested = true; },
  queued() { return requested || (ac && ac.currentTime < villageAt); },
  playing() { return !!ac && musicOn && ac.currentTime >= villageAt && ac.currentTime - villageAt < 54 * BEAT; },
  sounding() {
    if (!ac || !musicOn) return -1;
    const t = ac.currentTime;
    return strikes.find(s => s.at <= t && t - s.at < 0.42)?.i ?? -1;
  },
  setMusic(on) {
    musicOn = on;
    if (!on) {
      recital = iceBar = 0; phrase = lastPhrase = null;
      requested = false; intro = -1; lesson = null; villageAt = -Infinity; strikes.length = 0;
      if (local) barN = Math.floor(barN / 48) * 48 + 16;
    }
    if (ac) setBus(musicG, musicWet, on, 0.3);
  },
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
      case 'hill':                                        // a great deal of snow, settling
        noise(t, 0.05, 0.5, 0.16, 'lowpass', 700, 180, 0.6, sfxG, pan);
        tone('sine', mtof(m - 12), t + 0.05, 0.03, 0.14, 0.5, sfxG, sfxWet, pan, mtof(m - 5));
        break;
      case 'well':                                        // stone set down, and a drop a long way below
        tone('sine', 130, t, 0.003, 0.32, 0.22, sfxG, null, pan, 60);
        tone('sine', mtof(m + 12), t + 0.34, 0.004, 0.12, 0.3, sfxG, sfxWet, pan, mtof(m + 5));
        break;
      case 'feeder':                                      // a post knocked in, and an early caller
        for (const d of [0, 0.11]) tone('triangle', 520, t + d, 0.002, 0.12, 0.05, sfxG, null, pan, 300);
        for (let i = 0; i < 2; i++) tone('sine', 4200 - i * 500, t + 0.3 + i * 0.09, 0.005, 0.04, 0.06, sfxG, sfxWet, pan);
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
    if (doorBell) for (const [d, f] of [[0.03, 2637], [0.11, 3136]]) tone('sine', f, t + d, 0.002, 0.03, 0.3, sfxG, sfxWet, pan);
  },

  /* what people get up to */
  chop(x) {                                               // an axe into standing wood
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('triangle', 210 + Math.random() * 30, t, 0.002, 0.14, 0.08, sfxG, sfxWet, pan, 120);
    noise(t, 0.001, 0.05, 0.09, 'bandpass', 1100, 500, 2, sfxG, pan);
  },
  split(x) {                                              // a log coming apart on the block
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('triangle', 330 + Math.random() * 60, t, 0.002, 0.11, 0.07, sfxG, sfxWet, pan, 180);
    noise(t, 0.001, 0.06, 0.07, 'bandpass', 1900, 900, 2, sfxG, pan);
  },
  stack(x) {
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    for (const [d, f] of [[0, 260], [0.07, 310]]) tone('sine', f, t + d, 0.002, 0.07, 0.06, sfxG, null, pan, f * 0.7);
  },
  timber(x) {                                             // a slow creak before it goes
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    for (let i = 0; i < 5; i++) tone('sawtooth', 120 + i * 14, t + i * 0.16, 0.01, 0.018, 0.1, sfxG, null, pan, 90);
  },
  thud(x) {
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('sine', 95, t, 0.004, 0.34, 0.28, sfxG, null, pan, 42);
    noise(t, 0.01, 0.45, 0.1, 'lowpass', 900, 240, 0.6, sfxG, pan);
  },
  ignite(x) {
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    noise(t, 0.25, 0.7, 0.09, 'bandpass', 300, 1100, 0.8, sfxG, pan);
    [62, 69, 74].forEach((n, i) => bell(n, t + 0.4 + i * 0.12, 0.4, sfxG, sfxWet, pan));
  },
  crackle(x, dt) {                                        // called every frame a fire is in view
    if (!live() || Math.random() > dt * 6) return;
    noise(ac.currentTime + 0.01, 0.001, 0.02 + Math.random() * 0.03, 0.02 + Math.random() * 0.035, 'bandpass', 1400 + Math.random() * 2600, 0, 3, sfxG, pos(x));
  },
  murmur(x, who) {                                        // a few soft syllables, pitched to the person
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x), f = 190 + (who % 5) * 34;
    for (let i = 0; i < 4; i++) tone('triangle', f * (1 + Math.random() * 0.22), t + i * 0.13, 0.02, 0.03, 0.08, sfxG, sfxWet, pan, f * 0.92);
  },
  bead(x, k) {                                            // one more turn of lights
    if (!live()) return;
    bell(PENTA[4 + (k % 5)] + 12, ac.currentTime + 0.01, 0.28, sfxG, sfxWet, pos(x));
  },
  toss(x) {
    if (!live()) return;
    noise(ac.currentTime + 0.01, 0.04, 0.12, 0.04, 'bandpass', 900, 2200, 1.2, sfxG, pos(x));
  },
  bell(on) { doorBell = on; },
  tunes(n) { tunes = n; },
  wind(storm) { gale = storm; },
  scoop(x) {                                              // a shovel going in, and the snow landing
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    noise(t, 0.02, 0.16, 0.07, 'bandpass', 2400, 900, 0.8, sfxG, pan); noise(t + 0.34, 0.01, 0.1, 0.05, 'lowpass', 600, 260, 0.6, sfxG, pan);
  },
  tap(x) { if (live()) tone('triangle', 620 + Math.random() * 80, ac.currentTime + 0.01, 0.002, 0.04, 0.04, sfxG, null, pos(x), 420); },
  paper(x) { if (live()) for (let i = 0; i < 4; i++) noise(ac.currentTime + 0.01 + i * 0.06 + Math.random() * 0.03, 0.003, 0.04, 0.05, 'highpass', 3200, 5200, 0.8, sfxG, pos(x)); },
  // One bar of the waltz, sung: the tune on soft vowels, and the chord under it for as many as are singing.
  sing(i, x, n) {
    if (!live()) return;
    const k = i % 16, t = ac.currentTime + 0.03, pan = pos(x), ch = CH[(memory?.score?.chords || BARS1)[k]];
    const tune = memory?.score?.tune || TUNE1;
    const voice = (m, at, len, v, d) => {
      const f = mtof(m) * (1 + d);
      tone('triangle', f, t + at, 0.09, v, len, sfxG, sfxWet, pan + d * 20); tone('sine', f * 2, t + at, 0.12, v * 0.32, len * 0.8, sfxG, null, pan);
    };
    tune[k].forEach(([b, m], j) => { const end = tune[k][j + 1] ? tune[k][j + 1][0] : 3, len = (end - b) * BEAT * 0.92; voice(m - 12, b * BEAT, len, 0.06, 0.002); if (n > 2) voice(m - 12, b * BEAT + 0.015, len, 0.04, -0.004); });
    ch[1].slice(0, Math.min(3, n - 1)).forEach((m, j) => voice(m - 12, j * 0.03, BEAT * 2.7, 0.026, 0.003 * (j - 1)));
  },
  // One bar of the waltz as the hall plays it: a fiddle, and feet on the boards.
  reel(i, x) {
    if (!live()) return;
    const k = i % 16, t = ac.currentTime + 0.03, pan = pos(x);
    const tune = memory?.score?.tune || TUNE1;
    tune[k].forEach(([b, m], j) => {
      const end = tune[k][j + 1] ? tune[k][j + 1][0] : 3, len = (end - b) * BEAT * 0.9, f = mtof(m - 12);
      tone('sawtooth', f, t + b * BEAT, 0.05, 0.022, len, sfxG, sfxWet, pan); tone('triangle', f * 1.005, t + b * BEAT, 0.06, 0.03, len, sfxG, null, pan);
    });
    for (const b of [0, 1, 2]) noise(t + b * BEAT, 0.004, 0.07, b ? 0.02 : 0.045, 'lowpass', 280, 120, 0.8, sfxG, pan);
  },
  toll(x) {                                               // the tower bell: low, and a long time dying away
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    bell(50, t, 1.1, sfxG, sfxWet, pan); bell(57, t + 0.01, 0.4, sfxG, sfxWet, pan);
    tone('sine', mtof(50), t, 0.006, 0.16, 3.2, sfxG, sfxWet, pan); tone('sine', mtof(50) * 2.4, t, 0.004, 0.04, 1.1, sfxG, null, pan);
  },
  sleigh(x, v) {
    if (!live()) return;
    sleighBell(ac.currentTime + 0.01, v, pos(x), sfxG, sfxWet);
  },
  trot(x, v) {                                            // harness bells on the beat of the hooves, and the hooves, muffled by snow
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    for (let i = 0; i < 3; i++) tone('sine', 2900 + i * 470 + Math.random() * 120, t + i * 0.014, 0.002, 0.012 * v, 0.11, sfxG, sfxWet, pan);
    for (const d of [0, 0.16]) noise(t + d, 0.004, 0.07, 0.03 * v, 'lowpass', 420, 180, 0.6, sfxG, pan);
  },
  snort(x) { if (live()) for (let i = 0; i < 5; i++) noise(ac.currentTime + 0.01 + i * 0.045, 0.008, 0.05, 0.06, 'bandpass', 520 - i * 50, 300, 1.2, sfxG, pos(x)); },      // a horse blowing
  tiptoe(x, k) {                                        // a plucked note for each hop
    if (!live()) return;
    tone('triangle', mtof([50, 57, 54, 57, 49, 57, 52, 57][k % 8] + 12), ac.currentTime + 0.01, 0.003, 0.07, 0.16, sfxG, sfxWet, pos(x));
    noise(ac.currentTime + 0.01, 0.003, 0.06, 0.03, 'lowpass', 900, 400, 0.6, sfxG, pos(x));
  },
  hoot(x) { if (live()) for (const [d, l] of [[0, 0.16], [0.28, 0.1], [0.44, 0.4]]) tone('sine', 350, ac.currentTime + 0.01 + d, 0.05, 0.1, l, sfxG, sfxWet, pos(x), 320); },
  knock(x) { if (live()) for (const d of [0, 0.16, 0.32]) { tone('sine', 240, ac.currentTime + 0.01 + d, 0.002, 0.2, 0.06, sfxG, null, pos(x), 140); noise(ac.currentTime + 0.01 + d, 0.001, 0.03, 0.08, 'bandpass', 700, 0, 3, sfxG, pos(x)); } },
  boop(x) { if (live()) tone('sine', 420, ac.currentTime + 0.01, 0.004, 0.14, 0.14, sfxG, sfxWet, pos(x), 660); },
  ice(x) {                                                // the long falling note of ice under strain
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('sine', 1500, t, 0.004, 0.12, 0.5, sfxG, sfxWet, pan, 240); noise(t, 0.001, 0.05, 0.06, 'highpass', 3000, 1800, 1, sfxG, pan);
  },
  splat() { if (live()) { noise(ac.currentTime + 0.01, 0.004, 0.2, 0.22, 'lowpass', 1400, 260, 0.7, sfxG); tone('sine', 130, ac.currentTime + 0.01, 0.003, 0.2, 0.14, sfxG, null, 0, 60); } },
  huff(x) { if (live()) for (const d of [0, 0.3]) noise(ac.currentTime + 0.01 + d, 0.06, 0.2, 0.12, 'bandpass', 340, 180, 1.6, sfxG, pos(x)); },
  glint(x) { if (live()) [81, 85, 88].forEach((n, i) => bell(n, ac.currentTime + 0.02 + i * 0.07, 0.35, sfxG, sfxWet, pos(x))); },
  shimmer() {                                             // the aurora, if it made a sound
    if (!live()) return;
    const t = ac.currentTime + 0.02, m = [62, 66, 69, 73, 76][Math.floor(Math.random() * 5)] + 12;
    tone('sine', mtof(m), t, 1.4, 0.02, 2.6, sfxG, sfxWet, Math.random() - 0.5); tone('sine', mtof(m) * 1.003, t, 1.6, 0.016, 2.4, sfxG, sfxWet, Math.random() - 0.5);
  },
  /* the barn's animals. v is how loud, 0 to 1: one that is touched speaks up, one in the background keeps it down */
  baa(x, v = 1, n = 0) {                                  // a sheep: one wavering note, each in its own voice
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x), f = [470, 410, 350][n % 3] * (0.97 + Math.random() * 0.06);
    for (let i = 0; i < 5; i++) { tone('sawtooth', f * (i % 2 ? 1.05 : 1), t + i * 0.085, 0.03, 0.02 * v, 0.1, sfxG, sfxWet, pan, f * 0.93); tone('triangle', f * (i % 2 ? 1.05 : 1), t + i * 0.085, 0.03, 0.045 * v, 0.1, sfxG, null, pan, f * 0.93); }
  },
  bleat(x, v = 1) {                                       // a goat: higher, shorter, and more of a complaint
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x), f = 640 + Math.random() * 50;
    for (let i = 0; i < 6; i++) { tone('sawtooth', f * (i % 2 ? 1.08 : 1), t + i * 0.055, 0.015, 0.018 * v, 0.06, sfxG, sfxWet, pan, f * 0.9); tone('triangle', f * (i % 2 ? 1.08 : 1), t + i * 0.055, 0.015, 0.04 * v, 0.06, sfxG, null, pan, f * 0.9); }
  },
  moo(x, v = 1) {                                         // a cow: low, up a little, and a long way down
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('triangle', 132, t, 0.18, 0.1 * v, 0.35, sfxG, sfxWet, pan, 176); tone('triangle', 176, t + 0.5, 0.05, 0.1 * v, 0.75, sfxG, sfxWet, pan, 118);
    tone('sawtooth', 132, t, 0.18, 0.016 * v, 0.35, sfxG, null, pan, 176); tone('sawtooth', 176, t + 0.5, 0.05, 0.016 * v, 0.75, sfxG, null, pan, 118);
  },
  bray(x, v = 1) {                                        // a donkey: in on the high note, out on the low one, twice
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    for (const d of [0, 0.62]) {
      tone('sawtooth', 560, t + d, 0.05, 0.02 * v, 0.2, sfxG, sfxWet, pan, 760); tone('triangle', 560, t + d, 0.05, 0.04 * v, 0.2, sfxG, null, pan, 760);
      tone('sawtooth', 300, t + d + 0.27, 0.04, 0.026 * v, 0.3, sfxG, sfxWet, pan, 210); tone('triangle', 300, t + d + 0.27, 0.04, 0.05 * v, 0.3, sfxG, null, pan, 210);
    }
  },
  cluck(x, v = 1) {
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    for (let i = 0; i < 3; i++) tone('triangle', 780 + Math.random() * 260, t + i * 0.12 + Math.random() * 0.03, 0.004, 0.05 * v, 0.045, sfxG, sfxWet, pan, 520);
  },
  crow(x, v = 1) {                                        // the cock, at first light: four notes, and the last one held
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    for (const [d, f, f2, len] of [[0, 620, 760, 0.1], [0.16, 820, 860, 0.09], [0.3, 800, 840, 0.12], [0.48, 980, 640, 0.55]]) { tone('sawtooth', f, t + d, 0.02, 0.016 * v, len, sfxG, sfxWet, pan, f2); tone('triangle', f, t + d, 0.02, 0.045 * v, len, sfxG, sfxWet, pan, f2); }
  },
  /* the well, the bird table, and the ice */
  cheep(x) {                                              // a small bird: two thin notes, the second lower
    if (!live() || ac.currentTime - lastChirp < 0.35) return;
    lastChirp = ac.currentTime;
    const t = ac.currentTime + 0.01, pan = pos(x), f = 4300 + Math.random() * 600;
    tone('sine', f, t, 0.004, 0.03, 0.05, sfxG, sfxWet, pan); tone('sine', f * 0.8, t + 0.08, 0.004, 0.03, 0.07, sfxG, sfxWet, pan);
  },
  winch(x) {                                              // a windlass turning: a dry creak, up and back
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('sawtooth', 190, t, 0.03, 0.014, 0.16, sfxG, null, pan, 240); tone('sawtooth', 235, t + 0.2, 0.03, 0.012, 0.14, sfxG, null, pan, 185);
  },
  drip(x) {                                               // water, a long way down
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('sine', 880, t, 0.003, 0.1, 0.09, sfxG, sfxWet, pan, 1500); tone('sine', 620, t + 0.13, 0.003, 0.06, 0.12, sfxG, sfxWet, pan, 1100);
  },
  splash(x) {                                             // a bucket coming up full
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    noise(t, 0.01, 0.22, 0.07, 'bandpass', 1300, 500, 0.9, sfxG, pan); tone('sine', 700, t + 0.05, 0.004, 0.06, 0.1, sfxG, sfxWet, pan, 1200);
  },
  clack(x) {                                              // a stick on the puck
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('triangle', 900 + Math.random() * 200, t, 0.001, 0.11, 0.035, sfxG, sfxWet, pan, 500); noise(t, 0.001, 0.03, 0.05, 'bandpass', 2400, 0, 2, sfxG, pan);
  },
  anvil(x, first) {                                       // a hammer on iron: bright, short, and a little different every time
    if (!live()) return;
    hammer(ac.currentTime + 0.01, first, pos(x), sfxG, sfxWet, 1);
  },
  rocket(x) {                                             // a rocket going up: a thin rising whistle, and the hiss of its fuse
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    tone('sine', 620 + Math.random() * 120, t, 0.05, 0.022, 0.75, sfxG, sfxWet, pan, 1500 + Math.random() * 300);
    noise(t, 0.03, 0.7, 0.03, 'bandpass', 2400, 5200, 1.2, sfxG, pan);
  },
  boom(x, big) {                                          // and bursting: a soft thump a long way up, then the crackle coming down
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x), k = big ? 1.25 : 1;
    tone('sine', 120, t, 0.004, 0.2 * k, 0.5, sfxG, sfxWet, pan, 44);
    noise(t, 0.004, 0.55, 0.16 * k, 'lowpass', 1100, 180, 0.7, sfxG, pan);
    for (let i = 0; i < (big ? 14 : 9); i++) noise(t + 0.18 + Math.random() * 0.9, 0.002, 0.04, 0.018 + Math.random() * 0.02, 'highpass', 3600, 6000, 0.8, sfxG, pan);
  },
  bark(x) {
    if (!live()) return;
    const t = ac.currentTime + 0.01, pan = pos(x);
    for (const d of [0, 0.17]) { tone('sawtooth', 420, t + d, 0.006, 0.04, 0.07, sfxG, sfxWet, pan, 230); noise(t + d, 0.004, 0.05, 0.03, 'bandpass', 1200, 700, 1.5, sfxG, pan); }
  }
};
