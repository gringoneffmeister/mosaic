// Midnight Orchid: music and card sounds. Everything is made on the phone from strings of numbers: no files, nothing to license.
// Effects follow the site-wide mute in sfx.js. Music has its own switch.
(function (root) {
  'use strict';
  const S = root.Sfx || { muted: false }, SCALE = { dor: [0, 2, 3, 5, 7, 9, 10], aeo: [0, 2, 3, 5, 7, 8, 10], mix: [0, 2, 4, 5, 7, 9, 10] };
  let K = null, song = null, want = null; // K: the running kit · want: the theme that should be playing
  const hz = n => 440 * 2 ** ((n - 69) / 12);

  /* ---------- the kit: buses, room echo, noise, plucked strings ---------- */
  function kit(c) {
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const squash = c.createDynamicsCompressor(); squash.threshold.value = -12; squash.ratio.value = 5; squash.connect(c.destination);
    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const len = Math.floor(c.sampleRate * 1.9), ir = c.createBuffer(2, len, c.sampleRate); // a stone hall
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let y = 0; for (let i = 0; i < len; i++) { const x = i / len; y += (Math.random() * 2 - 1 - y) * (0.6 - 0.45 * x); a[i] = y * (1 - x) ** 3; } }
    const hall = c.createConvolver(); hall.buffer = ir; hall.connect(squash);
    const fx = gain(1.5, squash), music = gain(1, squash); fx.connect(gain(0.16, hall)); music.connect(gain(0.4, hall));
    return { c, fx, music, noise, gain, strings: {} };
  }
  function env(k, out, t, a, hold, r, g) {
    const e = k.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); if (hold) e.gain.setValueAtTime(g, t + a + hold);
    e.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r); e.connect(out); return e;
  }
  function tone(k, out, t, f, r, { type = 'sine', g = 0.2, a = 0.004, hold = 0, to, low, vib } = {}) {
    const o = k.c.createOscillator(), end = t + a + hold + r + 0.03; let into = env(k, out, t, a, hold, r, g); o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + hold + r);
    if (low) { const q = k.c.createBiquadFilter(); q.frequency.value = low; q.connect(into); into = q; }
    if (vib) { const l = k.c.createOscillator(), m = k.c.createGain(); l.frequency.value = 5.2; m.gain.setValueAtTime(0, t); m.gain.linearRampToValueAtTime(f * vib, t + 0.5); l.connect(m).connect(o.frequency); l.start(t); l.stop(end); }
    o.connect(into); o.start(t); o.stop(end);
  }
  function hiss(k, out, t, r, { f = 1000, to, q = 1, g = 0.2, a = 0.003, type = 'bandpass' } = {}) {
    const n = k.c.createBufferSource(), b = k.c.createBiquadFilter(); n.buffer = k.noise; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t);
    if (to) b.frequency.exponentialRampToValueAtTime(to, t + a + r);
    n.connect(b).connect(env(k, out, t, a, 0, r, g)); n.start(t, Math.random()); n.stop(t + a + r + 0.03);
  }
  function pluck(k, out, t, note, g, r = 2) { // a real string model, one recording for every three notes
    const at = Math.round(note / 3) * 3; let s = k.strings[at];
    if (!s) {
      const sr = k.c.sampleRate, N = Math.round(sr / hz(at)), L = Math.floor(sr * 2.2), b = k.c.createBuffer(1, L, sr), y = b.getChannelData(0); let p = 0, top = 0;
      for (let i = 0; i < N; i++) { p += (Math.random() * 2 - 1 - p) * 0.55; y[i] = p; }
      for (let i = N; i < L; i++) y[i] = 0.4985 * (y[i - N] + (i > N ? y[i - N - 1] : 0));
      for (let i = 0; i < N * 2; i++) top = Math.max(top, Math.abs(y[i]));
      for (let i = 0; i < L; i++) y[i] /= top;
      s = k.strings[at] = { b, f: sr / (N + 0.5) };
    }
    const n = k.c.createBufferSource(); n.buffer = s.b; n.playbackRate.value = hz(note) / s.f; n.connect(env(k, out, t, 0.002, 0, r, g)); n.start(t); n.stop(t + r + 0.05);
  }
  const bell = (k, out, t, f, g, r = 1.4) => [[1, 1, 1], [2.76, 0.4, 0.5], [5.4, 0.16, 0.25]].forEach(([m, v, l]) => tone(k, out, t, f * m, r * l, { g: g * v }));
  const boom = (k, out, t, g, f = 120, r = 0.4) => { tone(k, out, t, f, r, { g, to: f * 0.38 }); tone(k, out, t, f * 2.1, r * 0.4, { type: 'triangle', g: g * 0.4, to: f }); hiss(k, out, t, r * 0.35, { f: 420, q: 0.7, g: g * 0.5, type: 'lowpass' }); };
  const clang = (k, out, t, g, f = 1) => { for (const [m, r] of [[1130, 0.3], [1713, 0.24], [2590, 0.18], [3870, 0.12]]) tone(k, out, t, m * f, r, { type: 'triangle', g: g * 0.3 }); hiss(k, out, t, 0.05, { f: 4800, q: 0.8, g }); };

  /* ---------- effects ---------- */
  const TONE = { W: 587, U: 494, B: 196, R: 330, G: 392, C: 440 };
  const FX = {
    draw(k, o, t) { hiss(k, o, t, 0.11, { f: 1700, to: 4200, q: 1.4, g: 0.3, a: 0.02 }); hiss(k, o, t + 0.1, 0.03, { f: 2500, q: 2, g: 0.3 }); },
    // lands: each color sounds like its place
    land(k, o, t, c) {
      boom(k, o, t, 0.4, 130, 0.22);
      if (c === 'W') [0, 0.08].forEach((d, i) => bell(k, o, t + 0.05 + d, [784, 1175][i], 0.1, 0.9));
      else if (c === 'U') [0.05, 0.17, 0.26].forEach((d, i) => tone(k, o, t + d, [620, 840, 730][i], 0.1, { g: 0.2, to: [1300, 1700, 1500][i] }));
      else if (c === 'B') { tone(k, o, t + 0.03, 147, 0.7, { type: 'triangle', g: 0.2, a: 0.04 }); tone(k, o, t + 0.03, 156, 0.7, { type: 'triangle', g: 0.12, a: 0.04 }); }
      else if (c === 'R') { for (let i = 0; i < 7; i++) hiss(k, o, t + 0.04 + i * 0.045 + Math.random() * 0.03, 0.025, { f: 1500 + Math.random() * 2500, q: 3, g: 0.45 }); hiss(k, o, t, 0.4, { f: 500, q: 0.6, g: 0.14, a: 0.05 }); }
      else if (c === 'G') { hiss(k, o, t + 0.04, 0.3, { f: 3200, to: 1800, q: 0.8, g: 0.14, a: 0.1 }); pluck(k, o, t + 0.04, 62, 0.3, 0.5); pluck(k, o, t + 0.12, 69, 0.25, 0.5); }
      else hiss(k, o, t + 0.02, 0.16, { f: 700, q: 2, g: 0.3 });
    },
    mana(k, o, t, c) { const f = TONE[c] || 440; tone(k, o, t, f * 2, 0.4, { g: 0.12 }); tone(k, o, t, f * 3, 0.2, { g: 0.05 }); },
    // casting: a breath of the spell's color
    cast(k, o, t, c) {
      if (c === 'A') { clang(k, o, t, 0.16, 0.6); [0.12, 0.2, 0.28].forEach(d => hiss(k, o, t + d, 0.025, { f: 2600, q: 6, g: 0.5 })); return; } // metal and cogs
      hiss(k, o, t, 0.3, { f: 350, to: 2400, q: 1.2, g: 0.2, a: 0.12 });
      if (c === 'W') [587, 740, 880].forEach((f, i) => bell(k, o, t + 0.05 + i * 0.07, f, 0.12, 1.1));
      else if (c === 'U') [494, 587, 740, 988].forEach((f, i) => tone(k, o, t + i * 0.06, f, 0.35, { g: 0.13, a: 0.03, to: f * 1.06 }));
      else if (c === 'B') for (const f of [110, 131, 156]) tone(k, o, t, f * 1.5, 0.5, { type: 'sawtooth', g: 0.08, a: 0.25, to: f * 1.3, low: 750 });
      else if (c === 'R') { hiss(k, o, t, 0.5, { f: 380, to: 1100, q: 0.6, g: 0.42, a: 0.14 }); tone(k, o, t, 90, 0.4, { type: 'sawtooth', g: 0.14, a: 0.12, to: 190, low: 700 }); }
      else if (c === 'G') [50, 57, 62, 66].forEach((n, i) => pluck(k, o, t + i * 0.055, n, 0.34, 0.9));
      else bell(k, o, t, 440, 0.12, 0.9);
    },
    // creatures: wings for fliers, a tremor for the big ones
    fly(k, o, t) { [0, 0.15, 0.31].forEach((d, i) => hiss(k, o, t + d, 0.1, { f: 900 - i * 120, to: 300, q: 0.8, g: 0.42 - i * 0.09, a: 0.035 })); boom(k, o, t + 0.42, 0.22, 140, 0.15); },
    big(k, o, t) { boom(k, o, t, 0.6, 95, 0.5); boom(k, o, t + 0.26, 0.45, 80, 0.5); tone(k, o, t + 0.1, 98, 0.6, { type: 'sawtooth', g: 0.2, a: 0.12, to: 62, low: 620 }); },
    foot(k, o, t) { boom(k, o, t, 0.4, 150, 0.16); boom(k, o, t + 0.13, 0.3, 170, 0.14); hiss(k, o, t + 0.05, 0.05, { f: 3400, q: 3, g: 0.14 }); },
    metal(k, o, t) { boom(k, o, t, 0.36, 130, 0.2); clang(k, o, t + 0.02, 0.2, 0.55); },
    set(k, o, t) { boom(k, o, t, 0.24, 180, 0.12); bell(k, o, t + 0.04, 660, 0.09, 1); },
    // the fight
    horn(k, o, t) { for (const [f, d, h] of [[220, 0, 0.12], [330, 0.19, 0.34]]) for (const m of [1, 1.006]) tone(k, o, t + d, f * m, 0.2, { type: 'sawtooth', g: 0.13, a: 0.03, hold: h, low: 1500 }); boom(k, o, t, 0.3, 100, 0.25); },
    shield(k, o, t) { boom(k, o, t, 0.4, 200, 0.12); clang(k, o, t, 0.13, 0.42); },
    swing(k, o, t) { hiss(k, o, t + 0.06, 0.16, { f: 800, to: 3600, q: 1.6, g: 0.34, a: 0.07 }); },
    clash(k, o, t) { clang(k, o, t, 0.34); boom(k, o, t, 0.4, 160, 0.16); clang(k, o, t + 0.11, 0.14, 1.12); },
    blow(k, o, t, n) { const p = Math.min(1, n / 7); boom(k, o, t, 0.42 + 0.3 * p, 165 - 60 * p, 0.2 + 0.25 * p); hiss(k, o, t, 0.07, { f: 1500, q: 0.8, g: 0.3 }); },
    burn(k, o, t, n) { const p = Math.min(1, n / 7); hiss(k, o, t, 0.35 + 0.3 * p, { f: 2200, to: 260, q: 0.5, g: 0.6, a: 0.01 }); boom(k, o, t, 0.4 + 0.2 * p, 120, 0.3); for (let i = 0; i < 5; i++) hiss(k, o, t + 0.15 + i * 0.06, 0.02, { f: 2000 + Math.random() * 2000, q: 4, g: 0.35 }); },
    drain(k, o, t) { tone(k, o, t, 311, 0.5, { type: 'triangle', g: 0.24, a: 0.03, to: 147 }); tone(k, o, t, 330, 0.5, { type: 'triangle', g: 0.14, a: 0.03, to: 139 }); hiss(k, o, t, 0.4, { f: 900, to: 250, q: 1.5, g: 0.2, a: 0.05 }); },
    zap(k, o, t) { tone(k, o, t, 900, 0.18, { type: 'square', g: 0.09, to: 220, low: 2400 }); boom(k, o, t, 0.3, 170, 0.15); },
    die(k, o, t) { hiss(k, o, t, 0.09, { f: 1300, q: 1, g: 0.45 }); tone(k, o, t + 0.02, 294, 0.6, { type: 'triangle', g: 0.26, to: 98 }); hiss(k, o, t + 0.08, 0.5, { f: 1500, to: 300, q: 0.9, g: 0.18, a: 0.08 }); },
    ruin(k, o, t) { boom(k, o, t, 0.8, 90, 0.9); boom(k, o, t + 0.17, 0.5, 70, 0.8); hiss(k, o, t, 1.2, { f: 1400, to: 160, q: 0.4, g: 0.5, a: 0.02 }); for (let i = 0; i < 8; i++) hiss(k, o, t + 0.25 + i * 0.09, 0.03, { f: 600 + Math.random() * 1600, q: 3, g: 0.35 }); },
    shatter(k, o, t) { hiss(k, o, t, 0.12, { f: 3200, q: 0.7, g: 0.4 }); [2093, 2794, 1661, 3322, 2349].forEach((f, i) => tone(k, o, t + i * 0.035, f, 0.16, { type: 'triangle', g: 0.08 })); boom(k, o, t, 0.24, 180, 0.12); },
    // other turns of fate
    fizzle(k, o, t) { tone(k, o, t, 988, 0.4, { g: 0.24, to: 185 }); hiss(k, o, t, 0.45, { f: 3400, to: 400, q: 2, g: 0.26, a: 0.01 }); boom(k, o, t + 0.36, 0.24, 130, 0.14); },
    rip(k, o, t) { for (let i = 0; i < 6; i++) hiss(k, o, t + i * 0.026, 0.025, { f: 2400 + i * 260, q: 1.2, g: 0.34 }); },
    back(k, o, t) { hiss(k, o, t, 0.28, { f: 2600, to: 500, q: 1.3, g: 0.3, a: 0.09 }); tone(k, o, t + 0.05, 740, 0.25, { g: 0.12, to: 370 }); },
    vanish(k, o, t) { [1175, 1480, 1760, 2349].forEach((f, i) => bell(k, o, t + i * 0.055, f, 0.08, 0.8)); hiss(k, o, t, 0.5, { f: 1200, to: 5200, q: 1.5, g: 0.16, a: 0.15 }); },
    steal(k, o, t) { [440, 466, 554, 466].forEach((f, i) => tone(k, o, t + i * 0.1, f, 0.28, { type: 'triangle', g: 0.2, a: 0.02 })); },
    heal(k, o, t) { [587, 740, 880, 1175].forEach((f, i) => tone(k, o, t + i * 0.07, f, 0.5, { g: 0.15, a: 0.01 })); },
    turn(k, o, t) { bell(k, o, t, 587, 0.13, 1.3); bell(k, o, t + 0.13, 880, 0.1, 1.3); },
    heart(k, o, t) { for (const d of [0.3, 0.52, 1.15, 1.37]) boom(k, o, t + d, 0.5, 105, 0.16); },
    win(k, o, t) {
      [[62, 0], [66, 0.16], [69, 0.32], [74, 0.48], [73, 0.8], [74, 0.96]].forEach(([n, d], i) => { for (const m of [1, 1.005]) tone(k, o, t + d, hz(n) * m, i === 5 ? 1.5 : 0.22, { type: 'sawtooth', g: 0.12, a: 0.02, hold: 0.08, low: 2000 }); pluck(k, o, t + d, n - 12, 0.3, 1); });
      [50, 57, 62, 66].forEach(n => pluck(k, o, t + 0.96, n, 0.3)); boom(k, o, t + 0.96, 0.5, 100, 0.6); [1175, 1480, 1760, 2349, 2960].forEach((f, i) => bell(k, o, t + 1.1 + i * 0.08, f, 0.07));
    },
    lose(k, o, t) { [[62, 0], [60, 0.42], [58, 0.84], [57, 1.26]].forEach(([n, d], i) => { for (const m of [0.997, 1.003]) tone(k, o, t + d, hz(n) * m, i === 3 ? 1.9 : 0.3, { type: 'sawtooth', g: 0.1, a: 0.06, hold: 0.2, low: 950 }); }); bell(k, o, t + 1.3, 147, 0.4, 2.6); boom(k, o, t + 1.3, 0.5, 80, 0.9); },
    even(k, o, t) { [587, 659, 587].forEach((f, i) => bell(k, o, t + i * 0.3, f, 0.16)); },
  };
  const TRIM = { draw: 2.4, mana: 1.3, set: 1.5, foot: 1.2, metal: 1.4, shield: 1.7, swing: 1.9, clash: 1.4, zap: 1.6, shatter: 1.6, rip: 2, back: 1.4, big: 0.65, ruin: 0.6, win: 0.55, lose: 0.45, heart: 0.8 }; // evens them out, measured
  const make = (k, name, t, x) => FX[name](k, k.gain(name === 'cast' && x === 'A' ? 2.4 : TRIM[name] || 1, k.fx), t, x);
  const last = {};
  function sfx(name, x, delay = 0) {
    if (S.muted || !K || K.c.state !== 'running' || !FX[name]) return;
    const t = K.c.currentTime + 0.01 + delay; if (Math.abs(t - (last[name] || -1)) < 0.07) return; // the same sound twice at once is only louder
    last[name] = t; make(K, name, t, x);
  }
  const inkOf = d => (d.t === 'land' ? (d.mana || 'C')[0] : d.col ? d.col[0] : 'A');
  const cast = d => sfx('cast', inkOf(d));
  const land = d => sfx('land', inkOf(d));
  const arrive = (d, pow) => sfx(d.t !== 'creature' ? 'set' : pow >= 5 ? 'big' : d.kw.includes('fly') ? 'fly' : inkOf(d) === 'A' ? 'metal' : 'foot');
  // What the engine saw happen, as at most three sounds, one after the other.
  function choose(ev, C) {
    const out = [], sum = a => a.reduce((n, e) => n + e.n, 0), dead = ev.filter(e => e.k === 'left' && e.cr && (e.to === 'gy' || e.to === 'ex')), fell = dead.filter(e => e.to === 'gy');
    const hit = ev.filter(e => e.k === 'dmg' || (e.k === 'life' && e.hit)), blows = hit.filter(e => e.combat), magic = hit.filter(e => !e.combat), paid = ev.some(e => e.k === 'life' && !e.hit);
    const gone = ev.filter(e => e.k === 'left' && !e.cr && !e.aura && e.to === 'gy').length;
    if (blows.some(e => e.k === 'dmg')) out.push(['clash']);
    if (blows.some(e => e.k === 'life')) out.push(['blow', sum(blows.filter(e => e.k === 'life'))]);
    if (magic.length) { const c = C[magic[0].by[0]].col || ''; out.push([c.includes('R') ? 'burn' : c.includes('B') ? 'drain' : 'zap', Math.max(...magic.map(e => e.n))]); }
    if (ev.some(e => e.k === 'counter')) out.push(['fizzle']);
    if (fell.length + gone >= 4) out.push(['ruin']); else if (fell.length) out.push(['die']); else if (gone) out.push(['shatter']);
    if (dead.length > fell.length) out.push(['vanish']);
    if (ev.some(e => e.k === 'left' && (e.to === 'hand' || e.to === 'top'))) out.push(['back']);
    if (ev.some(e => e.k === 'steal')) out.push(['steal']);
    if (ev.some(e => e.k === 'discard' || e.k === 'mill')) out.push(['rip']);
    if (paid && !hit.length) out.push(['drain']);
    return out.slice(0, 3);
  }
  const events = (ev, C) => choose(ev, C).forEach(([n, x], i) => sfx(n, x, i * 0.13));

  /* ---------- music: an original night piece, written in scale steps so each color can have its own key and mood ---------- */
  const THEME = { home: { key: 50, sc: 'dor', bpm: 68 }, W: { key: 50, sc: 'mix', bpm: 76 }, U: { key: 52, sc: 'dor', bpm: 66 }, B: { key: 48, sc: 'aeo', bpm: 62 }, R: { key: 45, sc: 'aeo', bpm: 86 }, G: { key: 53, sc: 'dor', bpm: 78 } };
  const TUNE = { // step:eighths, r = rest
    A: ['4:3 5:1 4:2 2:2', '3:3 2:1 1:4', '3:2 5:2 7:3 5:1', '4:6 r:2', '5:3 4:1 3:2 5:2', '6:2 5:1 4:1 3:4', '4:2 3:1 2:1 1:4', '0:6 r:2'],
    B: ['7:3 8:1 7:2 5:2', '7:2 6:1 5:1 4:4', '6:3 7:1 8:2 6:2', '9:6 r:2', '10:2 9:1 8:1 7:4', '9:6 8:2', '8:3 6:1 4:4', '7:6 r:2'],
    I: ['r:8', 'r:4 11:4', 'r:8', 'r:4 10:4', 'r:8', 'r:4 8:4', 'r:8', 'r:8'] };
  const CHORD = { A: [0, 6, 3, 0, 3, 6, 4, 0], B: [3, 0, 6, 'x', 3, 'x', 4, 0], I: [0, 0, 3, 3, 6, 6, 4, 4] }; // x: the third chord in dorian, the sixth elsewhere
  const FORM = [['I', 'bell'], ['A', 'lute'], ['A', 'flute'], ['B', 'viol'], ['I', 'bell'], ['B', 'flute'], ['A', 'viol'], ['A', 'both']], ROLL = [[0, 4, 7, 9, 11, 9, 7, 4], [0, 4, 7, 4, 9, 4, 7, 4]];
  const barLen = th => 240 / th.bpm;
  function bar(k, out, t, th, n, heat) {
    const [sec, lead] = FORM[Math.floor(n / 8) % FORM.length], i = n % 8, sc = SCALE[th.sc], e8 = barLen(th) / 8, step = d => th.key + 12 * Math.floor(d / 7) + sc[((d % 7) + 7) % 7];
    let ch = CHORD[sec][i]; if (ch === 'x') ch = th.sc === 'dor' ? 2 : 5; const r = ch > 3 ? ch - 7 : ch, near = () => (Math.random() - 0.5) * 0.014;
    ROLL[sec === 'B' ? 1 : 0].forEach((d, j) => pluck(k, out, t + 0.02 + j * e8 + near(), step(r + d), (j ? 0.13 : 0.24) * (0.85 + Math.random() * 0.3), 1.9)); // harp
    for (const d of [0, 2, 4]) tone(k, out, t, hz(step(r + d)) * (1 + near() * 0.2), 0.9, { type: 'sawtooth', g: 0.028, a: 0.7, hold: Math.max(0.1, e8 * 8 - 0.9), low: 640 }); // low strings
    tone(k, out, t, hz(step(r) - 12), 1.2, { type: 'triangle', g: 0.13, a: 0.04, hold: e8 * 4 });
    if (heat) { // the fight is on: a hand drum, then a driving low string
      (heat > 1 ? [[0, 1], [3, 0.6], [4, 0.85], [6, 0.6], [7, 0.45]] : [[0, 0.8], [3, 0.45], [6, 0.55]]).forEach(([j, v]) => boom(k, out, t + 0.02 + j * e8, 0.26 * v, 135, 0.22));
      if (heat > 1) for (let j = 0; j < 8; j++) tone(k, out, t + j * e8, hz(step(r)), 0.16, { type: 'sawtooth', g: j % 4 ? 0.05 : 0.085, a: 0.012, low: 900 });
    }
    let at = t + 0.02;
    for (const w of TUNE[sec][i].split(' ')) {
      const [d, l] = w.split(':'), len = l * e8;
      if (d !== 'r') {
        const m = step(+d) + 12, f = hz(m);
        if (lead === 'bell') bell(k, out, at, f, 0.055, 2.4);
        if (lead === 'lute' || lead === 'both') { pluck(k, out, at, m, 0.34, 1.8); if (l >= 4) pluck(k, out, at + e8 * 2, m, 0.15, 1.2); }
        if (lead === 'flute' || lead === 'both') { const g = lead === 'both' ? 0.075 : 0.12; tone(k, out, at, f, 0.18, { g, a: 0.06, hold: Math.max(0.02, len - 0.14), vib: 0.007 }); tone(k, out, at, f * 2, 0.14, { g: g * 0.22, a: 0.07, hold: Math.max(0.02, len - 0.16) }); hiss(k, out, at, 0.16, { f: f * 2, q: 3, g: 0.035, a: 0.03 }); }
        if (lead === 'viol') for (const x of [0.998, 1.002]) tone(k, out, at, f * x, 0.24, { type: 'sawtooth', g: 0.042, a: 0.09, hold: Math.max(0.02, len - 0.16), low: 1500, vib: 0.006 });
      }
      at += len;
    }
  }
  const LEVEL = 0.38; // under the effects
  function stop(fade = 0.25) { if (!song) return; const s = song; song = null; clearInterval(s.timer); s.bus.gain.setTargetAtTime(0, K.c.currentTime, fade); setTimeout(() => s.bus.disconnect(), fade * 8000); }
  function begin() {
    if (!K || !want || (song && song.name === want)) return;
    stop();
    const s = song = { name: want, bus: K.gain(LEVEL, K.music), n: 0, heat: 0, next: K.c.currentTime + 0.3 }, th = THEME[want];
    const fill = () => {
      if (K.c.state !== 'running') return;
      if (s.next < K.c.currentTime) s.next = K.c.currentTime + 0.1; // the phone was asleep
      while (s.next < K.c.currentTime + 1.6) { bar(K, s.bus, s.next, th, s.n++, s.heat); s.next += barLen(th); }
    };
    s.timer = setInterval(fill, 400); fill();
  }
  // Which theme should play: 'home', a color, or null for silence. Safe to call on every redraw.
  function music(name) { want = name && (THEME[name] ? name : 'home'); if (want) begin(); else stop(); }
  const heat = n => { if (song) song.heat = n; };

  /* ---------- phones only allow sound after a tap ---------- */
  function unlock() {
    try {
      if (!K) { const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return; try { root.navigator.audioSession.type = 'ambient'; } catch { /* older phones */ } K = kit(new AC()); } // ambient: plays along with your own music, silent when the phone is
      if (K.c.state !== 'running') K.c.resume().then(begin).catch(() => {}); else begin();
    } catch { /* no sound on this device */ }
  }
  ['touchend', 'click', 'keydown'].forEach(e => document.addEventListener(e, unlock, { capture: true }));
  document.addEventListener('visibilitychange', () => { if (K) (document.hidden ? K.c.suspend() : K.c.resume()).catch(() => {}); });
  // Draws a sound or a stretch of music into a recording, for checking levels by ear and by meter.
  async function record(what, seconds, x, h = 0) {
    const c = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100), k = kit(c);
    if (what === 'music') { const th = THEME[x], b = k.gain(LEVEL, k.music); for (let n = 0; n * barLen(th) < seconds; n++) bar(k, b, n * barLen(th), th, n, typeof h === 'function' ? h(n) : h); } else make(k, what, 0.02, x);
    return c.startRendering();
  }
  root.DuelAudio = { sfx, cast, land, arrive, events, choose, music, heat, record, names: Object.keys(FX), themes: Object.keys(THEME), get playing() { return song && song.name; }, get level() { return song && song.heat; } };
})(self);
