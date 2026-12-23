// All sound is made on the phone from oscillators and noise: no files, nothing to download or license.
// The page decides what to play; this file only knows how it sounds.
let ctx = null, fxBus, noiseBuf, song = null;

function build(c) {
  const squash = c.createDynamicsCompressor();
  squash.threshold.value = -14; squash.ratio.value = 6; squash.connect(c.destination);
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return squash;
}
// Phones only allow sound after a tap, so this runs on every tap.
export function unlock() {
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); const out = build(ctx); fxBus = ctx.createGain(); fxBus.gain.value = 1.5; fxBus.connect(out); fxBus.out = out; }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { /* no audio on this device */ }
}
document.addEventListener('visibilitychange', () => { if (!ctx) return; (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });

/* ---------- building blocks ---------- */
function env(c, out, t, dur, g, a) {
  const e = c.createGain();
  e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  e.connect(out); return e;
}
function tone(c, out, t, f, dur, { type = 'sine', g = 0.2, a = 0.008, to, low, vib } = {}) {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  if (vib) { const l = c.createOscillator(), m = c.createGain(); l.frequency.value = vib; m.gain.value = f * 0.018; l.connect(m).connect(o.frequency); l.start(t); l.stop(t + dur); }
  let end = env(c, out, t, dur, g, a);
  if (low) { const q = c.createBiquadFilter(); q.frequency.value = low; q.connect(end); end = q; }
  o.connect(end); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(c, out, t, dur, { f = 1000, to, q = 1, g = 0.2, a = 0.01, type = 'bandpass' } = {}) {
  const n = c.createBufferSource(), b = c.createBiquadFilter(); n.buffer = noiseBuf; n.loop = true;
  b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + dur);
  n.connect(b).connect(env(c, out, t, dur, g, a)); n.start(t, Math.random()); n.stop(t + dur + 0.02);
}

/* ---------- effects ---------- */
const chill = (c, o, t) => hiss(c, o, t, 0.45, { f: 300, to: 1500, q: 5, g: 0.32, a: 0.2 });
export const EFFECTS = {
  // your bid, right on the number
  hit(c, o, t) { [587, 740, 880, 1175].forEach((f, i) => { tone(c, o, t + i * 0.09, f, 0.55, { type: 'triangle', g: 0.26 }); tone(c, o, t + i * 0.09, f * 2, 0.3, { g: 0.07 }); }); tone(c, o, t + 0.36, 1760, 1.1, { g: 0.09 }); },
  // one trick too many
  over(c, o, t) { [[311, 294], [277, 262], [247, 165]].forEach(([f, to], i) => tone(c, o, t + i * 0.24, f, i === 2 ? 0.75 : 0.24, { type: 'sawtooth', g: 0.2, a: 0.03, to, low: 900, vib: i === 2 ? 6 : 0 })); },
  // a trick you still needed goes to someone else
  under(c, o, t) { tone(c, o, t, 210, 0.32, { type: 'triangle', g: 0.45, to: 90 }); hiss(c, o, t, 0.09, { f: 500, g: 0.2 }); tone(c, o, t + 0.13, 330, 0.45, { type: 'triangle', g: 0.22, to: 277 }); },
  // the wraiths: each arrives on a breath of cold air, with something of their own
  maren(c, o, t) { chill(c, o, t); for (const [d, f] of [[0.3, 2093], [0.5, 2637]]) { for (const m of [1, 1.51, 2.1]) tone(c, o, t + d, f * m, 0.5, { type: 'triangle', g: 0.07 }); hiss(c, o, t + d, 0.1, { f: 5000, q: 2, g: 0.3 }); } }, // two blades crossing
  finch(c, o, t) { chill(c, o, t); [0.25, 0.33, 0.41, 0.6, 0.68].forEach((d, i) => tone(c, o, t + d, [2400, 2900, 2500, 3100, 2700][i], 0.09, { g: 0.2, to: [3300, 2300, 3400, 2400, 3600][i] })); }, // a bird's chirp
  gage(c, o, t) { chill(c, o, t); [0.25, 0.31, 0.38, 0.47, 0.58, 0.72].forEach((d, i) => { hiss(c, o, t + d, 0.05, { f: 2200 - i * 180, q: 6, g: 0.9, a: 0.002 }); tone(c, o, t + d, 720 - i * 45, 0.06, { type: 'square', g: 0.09 }); }); }, // dice across a table
  sable(c, o, t) { chill(c, o, t); [0.22, 0.34, 0.46].forEach((d) => hiss(c, o, t + d, 0.04, { f: 3000, q: 8, g: 0.8, a: 0.002 })); tone(c, o, t + 0.58, 1319, 0.9, { g: 0.2, a: 0.02 }); tone(c, o, t + 0.58, 1976, 0.7, { g: 0.1, a: 0.02 }); }, // a spyglass clicks open and glints
  tam(c, o, t) { chill(c, o, t); [[440, 0.2], [523, 0.36], [622, 0.52]].forEach(([f, d]) => tone(c, o, t + d, f, 0.2, { type: 'square', g: 0.11, low: 1800 })); tone(c, o, t + 0.7, 622, 0.65, { type: 'square', g: 0.12, to: 311, low: 1800 }); }, // a tune that turns on you
  nell(c, o, t) { chill(c, o, t); for (const [d, f] of [[0.25, 880], [0.42, 698], [0.59, 988], [0.76, 1175]]) { tone(c, o, t + d, f, 0.6, { g: 0.17 }); tone(c, o, t + d, f * 3, 0.25, { g: 0.05 }); } }, // a crooked music box
  // the king: a great bell over low voices
  king(c, o, t) { for (const [m, g, d] of [[1, 0.3, 1.9], [2, 0.13, 1.4], [2.41, 0.09, 1.1], [3.01, 0.06, 0.8], [4.2, 0.03, 0.5]]) tone(c, o, t, 110 * m, d, { g }); for (const f of [147, 220, 294]) tone(c, o, t + 0.1, f, 1.5, { type: 'sawtooth', g: 0.06, a: 0.35, low: 520 }); },
  siren(c, o, t) { tone(c, o, t, 587, 0.55, { g: 0.2, a: 0.12, to: 988, vib: 5.5 }); tone(c, o, t + 0.42, 988, 0.95, { g: 0.2, a: 0.1, to: 740, vib: 5.5 }); tone(c, o, t + 0.42, 1480, 0.8, { g: 0.05, a: 0.15, vib: 5.5 }); },
  // fog: a far-off horn
  fog(c, o, t) { tone(c, o, t, 116, 1.05, { type: 'sawtooth', g: 0.26, a: 0.14, low: 900 }); tone(c, o, t, 174, 1.05, { type: 'triangle', g: 0.14, a: 0.14, low: 600 }); hiss(c, o, t, 1.1, { f: 700, q: 0.6, g: 0.06, a: 0.3 }); },
  plunder(c, o, t) { [0, 0.07, 0.12, 0.2, 0.26, 0.35].forEach((d, i) => { const f = [2637, 3136, 2349, 3520, 2794, 3951][i]; tone(c, o, t + d, f, 0.28, { type: 'triangle', g: 0.13 }); tone(c, o, t + d, f * 1.51, 0.14, { g: 0.05 }); }); },
  // the kraken: something enormous underneath, then the water closing
  kraken(c, o, t) { tone(c, o, t, 82, 1.3, { type: 'sawtooth', g: 0.4, a: 0.18, to: 41, low: 900, vib: 9 }); tone(c, o, t, 123, 1.2, { type: 'square', g: 0.09, a: 0.2, to: 58, low: 900, vib: 7 }); hiss(c, o, t + 0.55, 1, { f: 1600, to: 260, q: 0.7, g: 0.5, a: 0.12 }); },
  whale(c, o, t) { tone(c, o, t, 220, 0.85, { g: 0.26, a: 0.2, to: 415, vib: 4 }); tone(c, o, t + 0.65, 415, 1.15, { g: 0.26, a: 0.12, to: 155, vib: 4 }); tone(c, o, t + 0.65, 830, 0.9, { type: 'triangle', g: 0.05, a: 0.2, to: 310 }); },
  bell(c, o, t) { for (const [f, g, d] of [[523, 0.21, 1.5], [1308, 0.08, 0.8], [1961, 0.04, 0.45]]) tone(c, o, t, f, d, { g }); },
};
export function sfx(name, delay = 0) { if (ctx?.state === 'running') EFFECTS[name]?.(ctx, fxBus, ctx.currentTime + 0.02 + delay); }

/* ---------- what a table should sound like ---------- */
const WRAITHS = ['maren', 'finch', 'gage', 'sable', 'tam'];
const CARD_SOUNDS = { K: 'king', S: 'siren', F: 'fog', G: 'plunder', X: 'kraken', P: 'whale' };
export const cardSound = (p) => (p.card === 'N' ? (p.as === 'fog' ? 'fog' : 'nell') : p.card[0] === 'W' ? WRAITHS[p.card[1] - 1] : CARD_SOUNDS[p.card[0]] ?? null);
// How a finished trick went for one player. A sunk trick was nobody's, so it only counts toward the end of a bid of zero.
export function trickSound(trick, me, lastOfRound) {
  if (!me || me.bid === null) return null;
  if (trick.winner === me.id) return me.won === me.bid ? 'hit' : me.won > me.bid ? 'over' : null;
  if (lastOfRound && me.bid === 0 && me.won === 0) return 'hit';
  return trick.winner && me.won < me.bid ? 'under' : null;
}

/* ---------- music: a slow original tune in D minor, six eighths to the bar ---------- */
const E8 = 0.3, SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (n) => 440 * 2 ** ((SEMI[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0) + 12 * (Number(n.at(-1)) - 4) - 9) / 12);
const A = ['D4 2 E4 1 F4 2 D4 1', 'A4 3 G4 2 F4 1', 'E4 2 C4 1 E4 2 G4 1', 'F4 3 D4 3', 'D4 2 E4 1 F4 2 G4 1', 'A4 2 Bb4 1 A4 2 F4 1', 'G4 2 E4 1 C#4 2 E4 1', 'D4 5'];
const B = ['D5 3 C5 2 A4 1', 'Bb4 2 A4 1 G4 3', 'C5 3 Bb4 2 G4 1', 'A4 2 G4 1 F4 3', 'G4 2 A4 1 Bb4 2 D5 1', 'A4 3 F4 2 D4 1', 'E4 2 G4 1 E4 2 C#4 1', 'D4 5'];
const CH = { Dm: ['D3', 'A3', 'F4'], C: ['C3', 'G3', 'E4'], Bb: ['Bb2', 'F3', 'D4'], F: ['F3', 'C4', 'A4'], Gm: ['G2', 'D3', 'Bb3'], A: ['A2', 'E3', 'C#4'] };
const CA = ['Dm', 'F', 'C', 'Dm', 'Bb', 'F', 'A', 'Dm'], CB = ['Dm', 'Gm', 'C', 'F', 'Gm', 'Dm', 'A', 'Dm'];
const bars = (tune, chords, how) => chords.map((ch, i) => ({ tune: tune?.[i], ch, how }));
const SONG = [...bars(null, ['Dm', 'Dm', 'Bb', 'A'], ''), ...bars(A, CA, 'pluck'), ...bars(A, CA, 'reed'), ...bars(B, CB, 'reed'), ...bars(null, ['Dm', 'C', 'Bb', 'A'], ''), ...bars(B, CB, 'pluck'), ...bars(A, CA, 'both')];
export const SONG_SECONDS = SONG.length * 6 * E8;

function bar(c, out, t, b) {
  const [low, mid, top] = CH[b.ch].map(hz);
  tone(c, out, t, low, 1.7, { type: 'triangle', g: 0.3, a: 0.02 });
  [mid, top, mid, top].forEach((f, i) => tone(c, out, t + [1, 2, 4, 5][i] * E8, f, 0.75, { type: 'triangle', g: 0.09 }));
  tone(c, out, t, 78, 0.28, { g: 0.32, to: 46 }); hiss(c, out, t + 3 * E8, 0.09, { f: 900, g: 0.09 });
  if (!b.tune) return;
  const n = b.tune.split(' ');
  for (let i = 0, at = t; i < n.length; i += 2) {
    const f = hz(n[i]), len = n[i + 1] * E8;
    if (b.how !== 'reed') { tone(c, out, at, f, 1.1, { type: 'triangle', g: 0.24 }); tone(c, out, at, f * 2, 0.5, { g: 0.05 }); }
    if (b.how !== 'pluck') for (const m of [0.997, 1.004]) tone(c, out, at, f * m, len + 0.12, { type: 'sawtooth', g: b.how === 'both' ? 0.05 : 0.085, a: 0.05, low: 1300 });
    at += len;
  }
}
// Turns the tune on or off. Safe to call on every redraw.
export function music(on) {
  if (!on || !ctx) {
    if (song) { const { bus, timer } = song; song = null; clearInterval(timer); bus.gain.setTargetAtTime(0, ctx.currentTime, 0.12); setTimeout(() => bus.disconnect(), 900); }
    return;
  }
  if (song) return;
  const bus = ctx.createGain(); bus.gain.value = 0.6; bus.connect(fxBus.out);
  const s = song = { bus, i: 0, next: ctx.currentTime + 0.15 };
  const fill = () => {
    if (ctx.state !== 'running') return;
    if (s.next < ctx.currentTime) s.next = ctx.currentTime + 0.1; // the phone fell asleep
    while (s.next < ctx.currentTime + 2.5) { bar(ctx, bus, s.next, SONG[s.i++ % SONG.length]); s.next += 6 * E8; }
  };
  s.timer = setInterval(fill, 500); fill();
}
// The same sounds drawn into a recording, for checking levels.
export async function record(what, seconds) {
  const c = new OfflineAudioContext(1, seconds * 44100, 44100), out = build(c), g = c.createGain(); g.connect(out);
  if (what === 'music') { g.gain.value = 0.6; for (let i = 0; i * 6 * E8 < seconds; i++) bar(c, g, i * 6 * E8, SONG[i % SONG.length]); } else { g.gain.value = 1.5; EFFECTS[what](c, g, 0.02); }
  return (await c.startRendering()).getChannelData(0);
}
