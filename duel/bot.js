// Computer player. move(state, player, level) → a move for engine.act.
// It tries each choice on a copy of the table, plays it out a little way and scores the result.
// The copy hides what a person couldn't know: your hand and both libraries are reshuffled first.
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Duel;
  const NOISE = { easy: 9, medium: 1.5, hard: 0 };
  const VAL = { palecharm: 8, bluecharm: 8, blackcharm: 8, redcharm: 8, sunloop: 10, orchid: 6, frostengine: 9, doomdial: 7, quiettower: 6.5, thumbscrew: 8, irongrip: 7.5, ledger: 9, pact: 16, banner: 6 };

  function imagine(s, p, rand) {
    const w = E.clone(s, true), O = w.pl[1 - p], n = O.hand.length;
    w.rng = Math.floor(rand() * 2147483647);
    const pool = E.shuffle(w, O.lib.concat(O.hand));
    if (!(w.pend && w.pend.p !== p)) { O.hand = pool.splice(0, n); O.lib = pool; }
    E.shuffle(w, w.pl[p].lib);
    return w;
  }

  /* ---------- how good is this table for p? ---------- */
  function worth(s, m) {
    let v = 0;
    if (m.d.t === 'land') v = m.d.id === 'archive' || m.d.id === 'forge' ? 6 : 4;
    else if (E.isCr(m)) {
      const a = Math.max(0, E.pow(s, m)), t = E.tou(s, m);
      if (m.d.fades) return s.step === 'main1' && s.active === m.ctl && !m.tapped ? 9.5 : 0;
      v = 3 + 2.2 * a + t + (E.has(m, 'fly') ? 0.8 * a : 0) + (E.has(m, 'first') ? 1.5 : 0) + (m.d.ab ? 4 : 0) + (m.d.hits ? 3 : 0) - (m.d.upkeep ? 3 : 0);
    } else if (m.d.t !== 'aura') v = VAL[m.d.id] || 3;
    return v;
  }
  function side(s, p) {
    const P = s.pl[p], cards = P.hand.length + P.aside.length;
    let pool = 0; for (const c in P.pool) pool += P.pool[c];
    let v = 8 * Math.sqrt(Math.max(0, P.life - pool)), lands = 0;
    for (const m of s.bf) if (m.ctl === p) { v += worth(s, m); if (m.d.t === 'land' && ++lands > 6) v -= 2.5; }
    return v + 5 * Math.min(7, cards) + 0.3 * Math.max(0, cards - 7) + Math.min(4, P.siphon) + 14 * s.extra.filter(x => x === p).length;
  }
  function score(s, p) {
    if (s.over !== null) return s.over === p ? 10000 : s.over === 'draw' ? -500 : -10000;
    return side(s, p) - side(s, 1 - p);
  }

  /* ---------- forced choices ---------- */
  function cardWorth(s, p, id) {
    const d = E.def(s, id), lands = E.mine(s, p).filter(m => m.d.t === 'land').length;
    if (d.t === 'land') return lands + s.pl[p].hand.filter(x => E.def(s, x).t === 'land').length > 6 ? 0.5 : 7 - lands * 0.6;
    const c = E.cmc(d), late = Math.max(0, c - lands - 1);
    return (d.t === 'creature' ? 4 + (d.p || 4) + ((d.kw.includes('fly') && 2) || 0) : VAL[d.id] ? VAL[d.id] * 0.7 : { eldermemory: 12, stolenhour: 10, scales: 6, disarm: 8, unspeak: 7, siphon: 7, skyfire: 8, puppet: 9, choir: 8, dread: 7, emptymind: 7, dayofruin: 6 }[d.id] || 5) - 1.5 * late;
  }
  function choose(s, q) {
    const by = f => q.opts.slice().sort((a, b) => f(a) - f(b));
    if (q.op === 'copy') return by(i => -worth(s, E.perm(s, i))).slice(0, q.n);
    if (q.op === 'sacrifice') return by(i => worth(s, E.perm(s, i)) - (E.perm(s, i).tapped ? 0.1 : 0)).slice(0, q.n);
    if (q.op === 'tutor') return by(id => -cardWorth(s, q.p, id)).slice(0, q.n);
    return by(id => cardWorth(s, q.p, id)).slice(0, q.n); // discard, put back
  }

  /* ---------- playing a copy forward ---------- */
  const auto = (w, q) => {
    if (q.type === 'choose') return { a: 'choose', ids: choose(w, q) };
    if (q.type === 'order') return { a: 'order', ids: q.opts.slice().sort((a, b) => E.tou(w, E.perm(w, a)) - E.tou(w, E.perm(w, b))) };
    if (q.type === 'attack') return { a: 'attack', ids: E.attackers(w).filter(m => m.d.must).map(m => m.i) };
    if (q.type === 'block') return { a: 'block', map: blocks(w, q.p, 1) };
    return { a: 'pass' };
  };
  const inFight = s => s.step === 'attack' || s.step === 'block' || s.step === 'damage';
  function ahead(w, fight) { // until spells finish and, in combat, until the fighting is over
    for (let k = 0; k < 80 && w.over === null; k++) {
      const q = w.pend;
      if (q.type === 'act' && !w.stack.length && !(fight && inFight(w))) break;
      E.act(w, q.p, auto(w, q));
    }
    return w;
  }
  // What the other side could hit back with next turn, as lost score.
  function danger(s, p) {
    if (s.over !== null) return 0;
    const foes = E.mine(s, 1 - p).filter(m => E.isCr(m) && !m.d.fades && m.d.t !== 'land').sort((a, b) => E.pow(s, b) - E.pow(s, a));
    const guard = E.mine(s, p).filter(m => E.isCr(m) && !m.anim && (!m.tapped || s.active !== p));
    let hit = 0;
    for (const f of foes) { const k = guard.findIndex(g => E.canBlock(s, Object.assign({}, g, { tapped: false }), f)); if (k >= 0) guard.splice(k, 1); else hit += Math.max(0, E.pow(s, f)); }
    const l = s.pl[p].life;
    return hit >= l ? 60 : 5 * (Math.sqrt(l) - Math.sqrt(l - hit));
  }

  /* ---------- combat ---------- */
  function blocks(s, p, rounds) {
    const bs = E.blockers(s), map = {};
    const val = m => { const w = E.clone(s, true); E.act(w, p, { a: 'block', map: m }); ahead(w, true); return score(w, p); };
    let best = val(map);
    for (let r = 0; r < rounds; r++) for (const b of bs) {
      let pick = map[b.i];
      const was = map[b.i];
      for (const a of [undefined, ...s.atk.filter(i => E.canBlock(s, b, E.perm(s, i)))]) {
        if (a === was) continue;
        if (a === undefined) delete map[b.i]; else map[b.i] = a;
        const v = val(map);
        if (v > best + 0.01) { best = v; pick = a; }
      }
      if (pick === undefined) delete map[b.i]; else map[b.i] = pick;
    }
    return map;
  }
  function attack(s, p, fuzz) {
    const all = E.attackers(s).sort((a, b) => worth(s, b) - worth(s, a)), must = all.filter(m => m.d.must).map(m => m.i);
    const free = all.filter(m => !m.d.must).map(m => m.i), sets = [];
    if (free.length <= 5) for (let k = 0; k < 1 << free.length; k++) sets.push(free.filter((_, j) => k >> j & 1));
    else { sets.push([]); free.forEach((i, k) => sets.push([i], free.slice(0, k + 1), free.slice(k))); }
    let best = must, top = -Infinity;
    const seen = [];
    for (const x of sets) {
      const w = E.clone(s, true), ids = must.concat(x);
      E.act(w, p, { a: 'attack', ids });
      ahead(w, true);
      const v = score(w, p) - danger(w, p) + fuzz();
      if (!Number.isFinite(v)) throw Error('bad score ' + v);
      seen.push({ v, mv: { a: 'attack', ids } });
      if (v > top + 0.01) { top = v; best = ids; }
    }
    return { best, seen };
  }

  /* ---------- spells and abilities ---------- */
  function land(s, p, opts) {
    const want = { W: 0, U: 0, B: 0, R: 0 }, have = { W: 0, U: 0, B: 0, R: 0 };
    for (const id of s.pl[p].hand) for (const c of E.def(s, id).cost) if (c in want) want[c]++;
    for (const m of E.mine(s, p)) for (const c of m.d.mana || '') if (c in have) have[c]++;
    const v = id => [...E.def(s, id).mana].reduce((a, c) => a + (c in want ? want[c] / (1 + have[c]) : -0.5), 0);
    return opts.sort((a, b) => v(b.id) - v(a.id))[0];
  }
  function expand(s, o) { // one option → concrete moves
    const xs = o.maxX ? Array.from({ length: Math.min(o.maxX, 10) }, (_, k) => o.maxX - k) : [undefined];
    const out = [];
    for (const x of xs) for (const tgt of o.targets || [undefined]) { const mv = { a: o.a, id: o.id, i: o.i, n: o.n }; if (x) mv.x = x; if (tgt) mv.tgt = tgt; out.push(mv); }
    return out;
  }
  function tryMove(s, p, mv) { const w = E.clone(s, true); E.act(w, p, mv); return ahead(w, inFight(s)); }
  function bestSpell(s, p, fuzz, deep) {
    const seen = [];
    let best = null, top = -Infinity;
    const opts = E.options(s, p), mainTurn = s.active === p && (s.step === 'main1' || s.step === 'main2') && !s.stack.length;
    const note = (v, mv) => { v += fuzz(); seen.push({ v, mv }); if (v > top) { top = v; best = mv; } };
    for (const o of opts) {
      if (o.a === 'land') continue;
      if (o.a === 'mana') {
        const m = E.perm(s, o.i);
        if (!deep || !m.d.once || !mainTurn) continue;
        for (const c of m.d.mana) { if (!s.pl[p].hand.some(id => E.def(s, id).cost.includes(c))) continue; const w = tryMove(s, p, { a: 'mana', i: o.i, c }), b = bestSpell(w, p, () => 0, false); if (b.mv) note(b.v, { a: 'mana', i: o.i, c }); }
        continue;
      }
      const d = o.a === 'cast' ? E.def(s, o.id) : E.perm(s, o.i).d;
      if (d.id === 'pact' && o.a === 'use' && (s.step !== 'main2' || s.active !== p || s.pl[p].life <= 5)) continue;
      if (o.a === 'use' && d.id === 'forge') continue; // handled in extras()
      if (d.id === 'bargain') { if (deep && mainTurn) { const w = tryMove(s, p, { a: 'cast', id: o.id }), b = bestSpell(w, p, () => 0, false); if (b.mv) note(b.v, { a: 'cast', id: o.id }); } continue; }
      for (const mv of expand(s, o)) { const w = tryMove(s, p, mv); note(score(w, p) + (d.id === 'insight' && s.step === 'main2' ? 2.5 : 0), mv); }
    }
    return { mv: best, v: top, seen };
  }
  function extras(s, p) { // things whose payoff comes later than the search looks
    const use = id => E.options(s, p).filter(o => o.a === 'use' && E.perm(s, o.i).d.id === id);
    if (s.stack.length) return null;
    if (s.active !== p && s.step === 'upkeep') for (const o of use('frostengine')) {
      const t = o.targets.filter(t => { const m = E.perm(s, t.i); return m.ctl !== p && !m.tapped; }).sort((a, b) => worth(s, E.perm(s, b.i)) - worth(s, E.perm(s, a.i)))[0];
      if (t) return { a: 'use', i: o.i, n: o.n, tgt: t };
    }
    if (s.active === p && s.step === 'main1') for (const o of use('forge')) {
      const m = E.perm(s, o.i);
      if (o.n === 0 && !m.anim && !m.sick && !E.mine(s, 1 - p).some(b => E.isCr(b) && !b.tapped)) return { a: 'use', i: o.i, n: 0 };
    }
    return null;
  }

  // Hard: play the best few ideas out to the start of this player's next turn, in several possible worlds, and compare.
  function playOut(s, p, seen, rand) {
    const ideas = seen.sort((a, b) => b.v - a.v).slice(0, 6), sum = ideas.map(() => 0), end = s.turn + 2, t0 = Date.now();
    for (let k = 0; k < 10 && (k < 3 || Date.now() - t0 < 700); k++) {
      const base = imagine(s, p, rand);
      ideas.forEach((o, j) => {
        const w = E.clone(base, true);
        E.act(w, p, o.mv);
        for (let n = 0; n < 400 && w.over === null && w.turn < end; n++) E.act(w, w.pend.p, quick(w, w.pend.p));
        sum[j] += Math.max(-300, Math.min(300, score(w, p)));
      });
    }
    return ideas[sum.indexOf(Math.max(...sum))].mv;
  }
  const none = () => 0;
  // The plain rule-of-thumb player. s must already be a copy.
  function quick(s, p, fuzz = none, level = 'medium', plan) {
    const q = s.pend;
    if (q.type === 'choose' || q.type === 'order') return auto(s, q);
    if (q.type === 'attack') { const r = attack(s, p, fuzz); return plan && r.seen.length > 1 ? plan(r.seen) : { a: 'attack', ids: r.best }; }
    if (q.type === 'block') { const m = blocks(s, p, level === 'hard' ? 2 : 1); return plan && Object.keys(m).length ? plan([{ v: 1, mv: { a: 'block', map: m } }, { v: 0, mv: { a: 'block', map: {} } }]) : { a: 'block', map: m }; }
    if (s.stack.length && s.stack[s.stack.length - 1].ctl === p) return { a: 'pass' };
    const opts = E.options(s, p), lands = opts.filter(o => o.a === 'land');
    if (lands.length) return { a: 'land', id: land(s, p, lands).id };
    if (!opts.some(o => o.a !== 'mana' || E.perm(s, o.i).d.once)) return { a: 'pass' };
    const still = score(ahead(E.clone(s, true), inFight(s)), p), b = bestSpell(s, p, fuzz, true), x = extras(s, p);
    if (plan) { const seen = b.seen.filter(o => o.v > still - 6); if (x) seen.push({ v: still + 1, mv: x }); if (!seen.length) return { a: 'pass' }; return plan(seen.concat({ v: Infinity, mv: { a: 'pass' } })); }
    if (b.mv && b.v > still + 1) return b.mv;
    return x || { a: 'pass' };
  }

  function move(s, p, level = 'medium', rand = Math.random) {
    const w = imagine(s, p, rand), amp = NOISE[level], t = s.pend.type;
    if (level === 'easy' && t === 'block' && rand() < 0.35) return { a: 'block', map: {} };
    if (level === 'easy' && t === 'act' && rand() < (s.stack.length ? 0.7 : 0.25)) return { a: 'pass' };
    return quick(w, p, () => amp * (rand() - 0.5), level, level === 'hard' ? seen => playOut(s, p, seen, rand) : undefined);
  }

  const api = { move, score, blocks, imagine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DuelBot = api;
})(typeof self !== 'undefined' ? self : this);
