// Tower engine — top-down approach control. Draw a path from an aircraft to its landing area;
// matching type lands, any two aircraft touching ends the game. No DOM: index.html draws it,
// test.js drives it. World units are CSS pixels of the play area; sizes scale with S = min(w, h).
(function (root) {
  'use strict';

  const TYPES = {
    jet:   { name: 'Jet',        speed: 0.085, size: 0.085, weight: 0.42 },
    prop:  { name: 'Prop',       speed: 0.062, size: 0.074, weight: 0.38 },
    heli:  { name: 'Helicopter', speed: 0.048, size: 0.068, weight: 0.20 },
    // Heavies show up once the field is busy: fastest, biggest, long runway, and a wider
    // separation bubble (wake turbulence).
    heavy: { name: 'Heavy',      speed: 0.095, size: 0.115, weight: 0.16, from: 15, lands: 'jet', wake: 1.35 },
  };
  // Airfields. Positions are fractions of width/height; lengths are fractions of S.
  // Runway ends: hdg = landing heading over that end (27 = fly west, touch down at the east end).
  // Runways: hdg = heading of the lower-numbered end (9-27 → 90, 4-22 → 40); the prop runway is
  // placed by where it crosses the jet runway: cross = [fraction along 9-27 from the 9 end,
  // fraction along 4-22 from the 4 end].
  const FIELDS = {
    home: {
      name: 'Home Field', blurb: 'Steady wind. Learn the pattern.', shifts: false, wind: 250,
      runways: [
        { type: 'jet',  x: 0.50, y: 0.60, hdg: 90, len: 0.52 },
        { type: 'prop', hdg: 40, len: 0.40, cross: [0.62, 0.45] },
      ],
      pad: { x: 0.22, y: 0.30 },
      // Landscape screens (wider than tall) use their own arrangement so every approach fits.
      wide: {
        runways: [
          { type: 'jet',  x: 0.45, y: 0.62, hdg: 90, len: 0.50 },
          { type: 'prop', hdg: 40, len: 0.36, cross: [0.62, 0.45] },
        ],
        pad: { x: 0.20, y: 0.35 },
      },
    },
    gusty: {
      name: 'Crosswind', blurb: 'Wind shifts. Only into-wind runways are open.', shifts: true, wind: 250,
      runways: [
        { type: 'jet',  x: 0.50, y: 0.45, hdg: 90, len: 0.52 },
        { type: 'prop', hdg: 40, len: 0.40, cross: [0.30, 0.60] },
      ],
      pad: { x: 0.75, y: 0.78 },
      wide: {
        runways: [
          { type: 'jet',  x: 0.50, y: 0.50, hdg: 90, len: 0.50 },
          { type: 'prop', hdg: 40, len: 0.36, cross: [0.30, 0.60] },
        ],
        pad: { x: 0.82, y: 0.30 },
      },
    },
  };
  const landsOn = type => TYPES[type].lands || type;
  const wakeOf = type => TYPES[type].wake || 1;
  const isWide = (w, h) => w > h * 1.15;
  // Size unit. Landscape gets a bigger unit (up to 1.15 × height) so a wide screen isn't empty.
  const unit = (w, h) => isWide(w, h) ? Math.min(h * 1.15, w * 0.55) : Math.min(w, h);
  const APPROACH = 0.19;     // capture funnel length beyond the threshold, × S
  const ALIGN = 50;          // max heading error (deg) to be captured without a cleared path
  const CRASH = 0.042;       // separation below which two aircraft collide, × S
  const NEAR = 3.2;          // proximity warning at NEAR × crash distance
  const WARN = 2.6;          // seconds of edge warning before an arrival
  const STEP = 0.012;        // path point spacing, × S

  const rad = d => d * Math.PI / 180;
  const norm = d => ((d % 360) + 360) % 360;
  const angDiff = (a, b) => { const d = norm(a - b); return d > 180 ? 360 - d : d; };
  const dirOf = hdg => ({ x: Math.sin(rad(hdg)), y: -Math.cos(rad(hdg)) });
  const bearing = (a, b) => norm(Math.atan2(b.x - a.x, -(b.y - a.y)) * 180 / Math.PI);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const numOf = hdg => String(Math.round(hdg / 10) || 36); // US style: 9, 27, 4, 22

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Concrete geometry for a field at a given size.
  function layout(fieldId, w, h) {
    const wide = isWide(w, h), F = FIELDS[fieldId], f = wide && F.wide ? F.wide : F, S = unit(w, h);
    const runways = [];
    f.runways.forEach((r, i) => {
      const L = r.len * S, W = (r.type === 'jet' ? 0.05 : 0.042) * S;
      const hdgs = [r.hdg, norm(r.hdg + 180)], d0 = dirOf(r.hdg);
      let c;
      if (r.cross) { // centre so that fraction u of this runway sits on fraction a of runway 0
        const base = runways[0], [a, u] = r.cross;
        const t9 = base.ends[0].thr, bd = base.ends[0].dir;
        const X = { x: t9.x + bd.x * base.L * a, y: t9.y + bd.y * base.L * a };
        c = { x: X.x - d0.x * (u - 0.5) * L, y: X.y - d0.y * (u - 0.5) * L };
      } else c = { x: r.x * w, y: r.y * h };
      const ends = hdgs.map(hdg => {
        const d = dirOf(hdg);
        return { hdg, num: numOf(hdg), dir: d, thr: { x: c.x - d.x * L / 2, y: c.y - d.y * L / 2 } };
      });
      runways.push({ i, type: r.type, c, L, W, hdg: r.hdg, ends });
    });
    const pad = { type: 'heli', x: f.pad.x * w, y: f.pad.y * h, r: 0.055 * S };
    return { w, h, S, wide, runways, pad };
  }

  // Runway end open for landing: the one most into the wind.
  function activeEnd(rw, wind) {
    return rw.ends.reduce((b, e) => (Math.cos(rad(wind - e.hdg)) > Math.cos(rad(wind - b.hdg)) ? e : b));
  }

  // Is point p inside the landing funnel of runway end e? Returns along-track s (neg = before threshold).
  function inFunnel(lay, rw, e, p) {
    const vx = p.x - e.thr.x, vy = p.y - e.thr.y;
    const s = vx * e.dir.x + vy * e.dir.y;
    const c = Math.abs(-vx * e.dir.y + vy * e.dir.x);
    const A = APPROACH * lay.S;
    if (s < -A || s > rw.L * 0.35) return null;
    const half = s >= 0 ? rw.W * 0.75 : rw.W * 0.75 + (-s / A) * 0.07 * lay.S;
    return c <= half ? s : null;
  }

  // Where a path being drawn connects. Returns { kind, rw, end, pts } or null.
  function snap(st, type, prev, p) {
    const lay = st.lay;
    if (type === 'heli') {
      return dist(p, lay.pad) <= lay.pad.r * 1.1 ? { kind: 'pad', pts: [{ x: lay.pad.x, y: lay.pad.y }] } : null;
    }
    for (const rw of lay.runways) {
      if (rw.type !== landsOn(type)) continue;
      const e = activeEnd(rw, st.wind);
      const s = inFunnel(lay, rw, e, p);
      if (s == null || s > rw.L * 0.2) continue;
      if (prev && dist(prev, p) > 0.5 && angDiff(bearing(prev, p), e.hdg) > ALIGN + 15) continue;
      const end = { x: e.thr.x + e.dir.x * rw.L * 0.12, y: e.thr.y + e.dir.y * rw.L * 0.12 };
      const pts = s < 0 ? [{ x: e.thr.x, y: e.thr.y }, end] : [end];
      return { kind: 'rw', rw: rw.i, end: e.hdg, pts };
    }
    return null;
  }

  function create(fieldId, w, h, seed) {
    const f = FIELDS[fieldId];
    const st = {
      field: fieldId, t: 0, score: 0, landed: { jet: 0, prop: 0, heli: 0, heavy: 0 },
      planes: [], pending: [], nextSpawn: 1.2, seq: 0,
      wind: f.wind, windKt: 12, nextShift: f.shifts ? 70 : Infinity, shiftWarned: false,
      over: false, crash: null, events: [], rand: rng(seed == null ? (Math.random() * 2 ** 32) >>> 0 : seed),
      lay: layout(fieldId, w, h),
    };
    return st;
  }

  // Keep the game going on a rotate/resize: everything scales with the play area.
  function resize(st, w, h) {
    const o = st.lay;
    if (o.w === w && o.h === h) return;
    const sx = w / o.w, sy = h / o.h, k = unit(w, h) / o.S;
    const mv = p => { p.x *= sx; p.y *= sy; };
    st.lay = layout(st.field, w, h);
    const flipped = st.lay.wide !== o.wide; // rotated: runways moved, so old paths mean nothing
    for (const pl of st.planes) {
      mv(pl); pl.path.forEach(mv); (pl.lpath || []).forEach(mv);
      pl.spd *= k;
      if (flipped && pl.mode === 'fly') { pl.path = []; pl.to = null; }
    }
    for (const q of st.pending) mv(q);
  }

  function pickType(r, score) {
    const pool = Object.entries(TYPES).filter(([, t]) => !t.from || score >= t.from);
    let x = r() * pool.reduce((a, [, t]) => a + t.weight, 0);
    for (const [k, t] of pool) { if ((x -= t.weight) < 0) return k; }
    return 'jet';
  }

  // Score-driven traffic: more aircraft, sooner, as landings add up.
  const interval = score => Math.max(1.6, 5.2 - score * 0.1);
  const cap = score => Math.min(18, 3 + Math.floor(score / 3));

  function queueArrival(st) {
    const { w, h, S } = st.lay, r = st.rand;
    const type = pickType(r, st.score);
    for (let tries = 0; tries < 12; tries++) {
      const side = Math.floor(r() * 4), u = 0.12 + r() * 0.76;
      const p = side === 0 ? { x: u * w, y: 0 } : side === 1 ? { x: w, y: u * h } : side === 2 ? { x: u * w, y: h } : { x: 0, y: u * h };
      const busy = st.planes.some(pl => dist(pl, p) < 0.3 * S) || st.pending.some(q => dist(q, p) < 0.3 * S);
      if (busy) continue;
      const aim = { x: (0.3 + r() * 0.4) * w, y: (0.3 + r() * 0.4) * h };
      st.pending.push({ type, x: p.x, y: p.y, side, hdg: bearing(p, aim), at: st.t + WARN });
      st.events.push({ e: 'warn', type });
      if (type === 'heavy' && !st.heavySeen) { st.heavySeen = true; st.events.push({ e: 'firstHeavy' }); }
      return true;
    }
    return false;
  }

  function spawn(st, q) {
    const T = TYPES[q.type], S = st.lay.S, d = dirOf(q.hdg), back = T.size * S * 0.6;
    const pl = {
      id: ++st.seq, type: q.type, x: q.x - d.x * back, y: q.y - d.y * back, hdg: q.hdg,
      spd: T.speed * S * (0.92 + st.rand() * 0.16), path: [], to: null,
      mode: 'fly', entering: true, near: false, born: st.t, k: 1, a: 1,
    };
    st.planes.push(pl);
    return pl;
  }

  // Replace a plane's path (from a finger). to = snap result or null.
  function setPath(st, pl, pts, to) { pl.path = pts.map(p => ({ x: p.x, y: p.y })); pl.to = to || null; }

  function startLanding(st, pl, target) {
    const lay = st.lay;
    pl.mode = 'landing'; pl.path = []; pl.to = null; pl.lt = 0;
    if (target.kind === 'pad') {
      pl.lpath = [{ x: lay.pad.x, y: lay.pad.y }];
    } else {
      const rw = lay.runways[target.rw], e = rw.ends.find(x => x.hdg === target.end);
      const s = (pl.x - e.thr.x) * e.dir.x + (pl.y - e.thr.y) * e.dir.y;
      const on = Math.max(s, 0) + rw.W;
      pl.lpath = [
        ...(s < 0 ? [{ x: e.thr.x, y: e.thr.y }] : []),
        { x: e.thr.x + e.dir.x * on, y: e.thr.y + e.dir.y * on },
        { x: e.thr.x + e.dir.x * rw.L * 0.85, y: e.thr.y + e.dir.y * rw.L * 0.85 },
      ];
      pl.rwy = e.num;
    }
    st.score++; st.landed[pl.type]++;
    st.events.push({ e: 'land', type: pl.type, score: st.score, x: pl.x, y: pl.y });
  }

  // Captured if over its landing area, heading in (or on a cleared path), and the end is open.
  function capture(st, pl) {
    const lay = st.lay;
    if (pl.type === 'heli') {
      if (dist(pl, lay.pad) <= lay.pad.r * 0.75) return { kind: 'pad' };
      return null;
    }
    for (const rw of lay.runways) {
      if (rw.type !== landsOn(pl.type)) continue;
      const e = activeEnd(rw, st.wind);
      const s = inFunnel(lay, rw, e, pl);
      if (s == null || s < -rw.W * 0.6) continue;
      const cleared = pl.to && pl.to.kind === 'rw' && pl.to.rw === rw.i && pl.to.end === e.hdg;
      if (cleared || angDiff(pl.hdg, e.hdg) <= ALIGN) return { kind: 'rw', rw: rw.i, end: e.hdg };
    }
    return null;
  }

  function moveAlong(pl, pts, d) {
    while (d > 0 && pts.length) {
      const t = pts[0], g = dist(pl, t);
      if (g < 1e-6) { pts.shift(); continue; }
      pl.hdg = bearing(pl, t);
      if (g <= d) { pl.x = t.x; pl.y = t.y; d -= g; pts.shift(); }
      else { pl.x += (t.x - pl.x) / g * d; pl.y += (t.y - pl.y) / g * d; d = 0; }
    }
    return d;
  }

  function shiftWind(st) {
    // New wind that opens a different pair of ends, each with a real headwind component.
    const r = st.rand, before = openEnds(st).join();
    for (let k = 0; k < 200; k++) {
      const wd = 10 * (1 + Math.floor(r() * 36));
      const good = st.lay.runways.every(rw => Math.cos(rad(wd - activeEnd(rw, wd).hdg)) >= 0.45);
      if (good && openEnds(st, wd).join() !== before) { st.wind = wd; break; }
    }
    st.windKt = 8 + Math.round(r() * 14);
    st.nextShift = st.t + 65 + r() * 35;
    st.shiftWarned = false;
    // Cleared paths to runway ends that just closed are no longer cleared.
    for (const pl of st.planes) {
      if (pl.to && pl.to.kind === 'rw') {
        const rw = st.lay.runways[pl.to.rw];
        if (activeEnd(rw, st.wind).hdg !== pl.to.end) { pl.to = null; pl.path.length = Math.max(0, pl.path.length - 2); }
      }
    }
    st.events.push({ e: 'shift', wind: st.wind });
  }

  // What the next wind will open: for the warning banner. Pure peek, no state change.
  function openEnds(st, wind = st.wind) { return st.lay.runways.map(rw => activeEnd(rw, wind).num); }

  function step(st, dt) {
    if (st.over) return;
    st.t += dt;
    const { w, h, S } = st.lay;

    // Arrivals.
    if (st.t >= st.nextSpawn) {
      if (st.planes.length + st.pending.length < cap(st.score)) queueArrival(st);
      st.nextSpawn = st.t + interval(st.score) * (0.75 + st.rand() * 0.5);
    }
    for (const q of st.pending.slice()) if (st.t >= q.at) { spawn(st, q); st.pending.splice(st.pending.indexOf(q), 1); }

    // Wind.
    if (st.t >= st.nextShift - 10 && !st.shiftWarned) { st.shiftWarned = true; st.events.push({ e: 'shiftWarn' }); }
    if (st.t >= st.nextShift) shiftWind(st);

    // Movement.
    const m = 0.035 * S;
    for (const pl of st.planes) {
      if (pl.mode === 'landing') {
        pl.lt += dt;
        // Touch down, roll out, fade: about 2.5 s whatever the speed.
        const slow = pl.type === 'heli' ? 0.7 : Math.max(0.45, 1 - pl.lt * 0.3);
        moveAlong(pl, pl.lpath, pl.spd * slow * dt);
        pl.k = Math.max(pl.type === 'heli' ? 0.45 : 0.6, 1 - pl.lt * 0.25);
        if (pl.lt > 1.3 || !pl.lpath.length) pl.a -= dt * (pl.lpath.length ? 0.9 : 1.8);
        if (pl.a <= 0) pl.mode = 'gone';
        continue;
      }
      let d = pl.spd * dt;
      if (pl.path.length) d = moveAlong(pl, pl.path, d);
      if (d > 0) {
        if (!pl.entering) {
          const out = (pl.x < m && Math.sin(rad(pl.hdg)) < 0.2) || (pl.x > w - m && Math.sin(rad(pl.hdg)) > -0.2) ||
                      (pl.y < m && -Math.cos(rad(pl.hdg)) < 0.2) || (pl.y > h - m && -Math.cos(rad(pl.hdg)) > -0.2);
          if (out) {
            // Bounce back in: turn toward the middle at a standard-ish rate.
            const want = bearing(pl, { x: w / 2, y: h / 2 }), diff = norm(want - pl.hdg);
            const turn = Math.min(angDiff(want, pl.hdg), 160 * dt);
            pl.hdg = norm(pl.hdg + (diff <= 180 ? turn : -turn));
            pl.to = null;
          }
        }
        const v = dirOf(pl.hdg);
        pl.x += v.x * d; pl.y += v.y * d;
      }
      if (pl.entering && pl.x > m && pl.x < w - m && pl.y > m && pl.y < h - m) pl.entering = false;
      const c = capture(st, pl);
      if (c) startLanding(st, pl, c);
    }
    st.planes = st.planes.filter(pl => pl.mode !== 'gone');

    // Separation.
    const air = st.planes.filter(pl => pl.mode === 'fly');
    const R = CRASH * S;
    let anyNear = false;
    for (const pl of air) { pl.wasNear = pl.near; pl.near = false; }
    for (let i = 0; i < air.length; i++) for (let j = i + 1; j < air.length; j++) {
      const a = air[i], b = air[j], g = dist(a, b), r = R * Math.max(wakeOf(a.type), wakeOf(b.type));
      if (g < r) {
        st.over = true;
        st.crash = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ids: [a.id, b.id] };
        st.events.push({ e: 'crash' });
        return;
      }
      if (g < r * NEAR) { a.near = b.near = true; anyNear = true; }
    }
    if (air.some(pl => pl.near && !pl.wasNear)) st.events.push({ e: 'near' });
    st.anyNear = anyNear;
  }

  // Path from a plane to its open landing area, for tests and the demo: fix → threshold → snap.
  function autoPath(st, pl) {
    const lay = st.lay;
    if (pl.type === 'heli') return { pts: [{ x: lay.pad.x, y: lay.pad.y }], to: { kind: 'pad', pts: [] } };
    const rw = lay.runways.find(r => r.type === landsOn(pl.type)), e = activeEnd(rw, st.wind);
    const A = APPROACH * lay.S * 0.8;
    const fix = { x: e.thr.x - e.dir.x * A, y: e.thr.y - e.dir.y * A };
    const pts = [];
    const add = (a, b) => { const n = Math.max(1, Math.ceil(dist(a, b) / (STEP * lay.S))); for (let i = 1; i <= n; i++) pts.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }); };
    add(pl, fix); add(fix, e.thr);
    const sn = snap(st, pl.type, pts[pts.length - 2], e.thr);
    return { pts: pts.concat(sn ? sn.pts : []), to: sn };
  }

  const api = {
    TYPES, FIELDS, STEP, CRASH, NEAR, WARN, APPROACH,
    rng, layout, activeEnd, inFunnel, snap, create, resize, setPath, step, autoPath, openEnds,
    dist, bearing, dirOf, angDiff, numOf, interval, cap, landsOn, wakeOf, unit, isWide,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tower = api;
})(typeof self !== 'undefined' ? self : this);
