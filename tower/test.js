// node test.js — engine checks: landing rules, wind, separation, arrivals, long-run stability.
const T = require('./engine.js');
const assert = require('assert');

let checks = 0;
const ok = (c, msg) => { assert.ok(c, msg); checks++; };
const SIZES = [[390, 700], [430, 800], [1000, 650]];

function plane(st, type, x, y, hdg) {
  const pl = { id: ++st.seq, type, x, y, hdg, spd: T.TYPES[type].speed * st.lay.S, path: [], to: null,
    mode: 'fly', entering: false, near: false, born: 0, k: 1, a: 1 };
  st.planes.push(pl);
  return pl;
}
const quiet = st => { st.nextSpawn = Infinity; st.nextShift = Infinity; };
function run(st, secs, dt = 1 / 60) { for (let t = 0; t < secs && !st.over; t += dt) T.step(st, dt); }

// Every aircraft type lands on its open area via autoPath, from all four edges, every field, both wind halves.
for (const field of Object.keys(T.FIELDS)) for (const [w, h] of SIZES) for (const wind of [300, 120, 45, 225]) {
  for (const type of ['jet', 'prop', 'heli']) for (const [fx, fy] of [[0.1, 0.1], [0.9, 0.15], [0.12, 0.9], [0.88, 0.88], [0.5, 0.05]]) {
    const st = T.create(field, w, h, 1); quiet(st); st.wind = wind;
    const pl = plane(st, type, fx * w, fy * h, 90);
    const a = T.autoPath(st, pl);
    ok(type === 'heli' || a.to, `${field} ${w}x${h} wind ${wind} ${type}: path connects`);
    T.setPath(st, pl, a.pts, a.to);
    run(st, 40);
    ok(st.score === 1 && st.landed[type] === 1, `${field} ${w}x${h} wind ${wind} ${type} from ${fx},${fy}: landed (score ${st.score})`);
    ok(st.planes.length === 0, `${field} ${type}: cleared off the field after landing`);
  }
}

// Wrong type over a runway does not land; wrong end (downwind) does not land.
{
  const st = T.create('home', 390, 700, 2); quiet(st);
  const rw = st.lay.runways.find(r => r.type === 'jet'), e = T.activeEnd(rw, st.wind);
  ok(e.num === '27', 'home: wind 300 opens 27');
  ok(T.activeEnd(st.lay.runways[1], st.wind).num === '36', 'home: wind 300 opens 36');
  const before = { x: e.thr.x - e.dir.x * 60, y: e.thr.y - e.dir.y * 60 };
  plane(st, 'prop', before.x, before.y, e.hdg);
  run(st, 3);
  ok(st.score === 0, 'prop does not land on the jet runway');
  const st2 = T.create('home', 390, 700, 2); quiet(st2);
  const other = rw.ends.find(x => x !== e);
  plane(st2, 'jet', other.thr.x - other.dir.x * 50, other.thr.y - other.dir.y * 50, other.hdg);
  run(st2, 4);
  ok(st2.score === 0, 'jet landing downwind (09 with wind 300) does not land');
  const st3 = T.create('home', 390, 700, 2); quiet(st3);
  plane(st3, 'jet', before.x, before.y, e.hdg);
  run(st3, 4);
  ok(st3.score === 1, 'jet lined up on 27 with no path lands');
}

// Snap: a stroke into the funnel in the landing direction connects; against it does not.
{
  const st = T.create('home', 390, 700, 3); quiet(st);
  const rw = st.lay.runways[0], e = T.activeEnd(rw, st.wind);
  const p0 = { x: e.thr.x - e.dir.x * 60, y: e.thr.y - e.dir.y * 60 }, p1 = { x: e.thr.x - e.dir.x * 52, y: e.thr.y - e.dir.y * 52 };
  ok(T.snap(st, 'jet', p0, p1), 'stroke along the approach snaps');
  ok(!T.snap(st, 'jet', p1, p0), 'stroke backwards does not snap');
  ok(!T.snap(st, 'prop', p0, p1), 'prop does not snap to the jet runway');
  ok(T.snap(st, 'heli', null, st.lay.pad), 'heli snaps on the pad');
}

// Wind shift: opens the other ends and un-clears paths to the closed ones.
{
  const st = T.create('gusty', 390, 700, 4); st.nextSpawn = Infinity;
  const pl = plane(st, 'jet', 40, 40, 90);
  const a = T.autoPath(st, pl); T.setPath(st, pl, a.pts, a.to);
  const was = T.openEnds(st).join();
  st.nextShift = st.t + 0.01; T.step(st, 0.02);
  ok(T.openEnds(st).join() !== was, `wind shift changes open runways (${was} → ${T.openEnds(st).join()})`);
  ok(st.events.some(e => e.e === 'shift'), 'shift event');
  const rw = st.lay.runways[a.to.rw];
  if (T.activeEnd(rw, st.wind).hdg !== a.to.end) ok(pl.to === null, 'cleared path to a closed end is un-cleared');
  // Every open end has a headwind component.
  for (let k = 0; k < 40; k++) { st.nextShift = st.t; T.step(st, 0.001);
    for (const r of st.lay.runways) ok(Math.cos((st.wind - T.activeEnd(r, st.wind).hdg) * Math.PI / 180) > 0.2, `headwind on open end, wind ${st.wind}`); }
}

// Separation: near warning, then collision ends the game.
{
  const st = T.create('home', 390, 700, 5); quiet(st);
  plane(st, 'jet', 100, 300, 90); plane(st, 'prop', 300, 300, 270);
  let warned = false;
  for (let i = 0; i < 600 && !st.over; i++) { T.step(st, 1 / 60); if (st.events.some(e => e.e === 'near')) warned = true; }
  ok(warned, 'proximity warning before collision');
  ok(st.over && st.crash, 'head-on collision ends the game');
  const sc = st.t; T.step(st, 1); ok(st.t === sc, 'no steps after game over');
}

// Edge: a plane flying out turns back and stays on screen.
{
  const st = T.create('home', 390, 700, 6); quiet(st);
  const pl = plane(st, 'jet', 200, 100, 0);
  let minY = Infinity;
  for (let i = 0; i < 60 * 30; i++) { T.step(st, 1 / 60); if (st.planes.length) minY = Math.min(minY, pl.y); }
  ok(minY > -0.06 * st.lay.S, `edge turn keeps aircraft in view (min y ${minY.toFixed(1)})`);
}

// Resize mid-game keeps planes proportional.
{
  const st = T.create('home', 390, 700, 7); quiet(st);
  const pl = plane(st, 'jet', 195, 350, 0);
  T.resize(st, 780, 1400);
  ok(Math.abs(pl.x - 390) < 1e-9 && Math.abs(pl.y - 700) < 1e-9, 'resize scales position');
}

// Long run, collisions off by keeping score from crashing: arrivals stay sane, capped, no NaN.
for (const field of Object.keys(T.FIELDS)) for (const seed of [11, 12, 13]) {
  const st = T.create(field, 390, 700, seed);
  let maxN = 0;
  let crashes = 0;
  for (let i = 0; i < 60 * 300; i++) {
    T.step(st, 1 / 60);
    // Spacing is the player's job; here a crash just clears the two aircraft and play goes on.
    if (st.over) { crashes++; st.planes = st.planes.filter(p => !st.crash.ids.includes(p.id)); st.over = false; st.crash = null; }
    // Autopilot: give every new aircraft a path home, like a perfect player who ignores spacing.
    for (const pl of st.planes) if (pl.mode === 'fly' && !pl.to && !pl.path.length && !pl.entering) {
      const a = T.autoPath(st, pl); T.setPath(st, pl, a.pts, a.to);
    }
    maxN = Math.max(maxN, st.planes.length + st.pending.length);
    for (const pl of st.planes) assert.ok(Number.isFinite(pl.x + pl.y + pl.hdg), 'finite');
    st.events.length = 0;
  }
  ok(maxN <= T.cap(st.score) + 1, `${field} seed ${seed}: traffic within cap (${maxN})`);
  ok(st.score > 40, `${field} seed ${seed}: autopilot lands traffic (score ${st.score} in 300 s, ${crashes} crashes)`);
  if (seed === 11) console.log(`  ${field}: autopilot ${st.score} landings, ${crashes} crashes, peak ${maxN} aircraft`);
}

// Arrivals never appear on top of each other.
{
  const st = T.create('home', 390, 700, 21); st.score = 60; st.nextShift = Infinity;
  for (let i = 0; i < 60 * 40; i++) {
    T.step(st, 1 / 60); st.over = false;
    for (const a of st.pending) for (const b of st.pending) if (a !== b) assert.ok(T.dist(a, b) >= 0.3 * st.lay.S - 1e-6, 'pending spaced');
  }
  ok(true, 'arrival spacing');
}

console.log(`tower: ${checks} checks passed`);
