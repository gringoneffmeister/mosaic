// Computer player. move(state, player, level) → a move for engine.act.
// It tries each choice on a copy of the table, plays it out a little way and scores the result.
// The copy hides what a person couldn't know: your hand and both libraries are reshuffled first.
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Duel;
  const NOISE = { easy: 9, medium: 1.5, hard: 0 };
  const VAL = { palecharm: 8, bluecharm: 8, blackcharm: 8, redcharm: 8, sunloop: 10, orchid: 6, frostengine: 9, doomdial: 7, quiettower: 6.5, thumbscrew: 8, irongrip: 7.5, ledger: 9, pact: 16, banner: 6,
    greencharm: 8, debtengine: 8, candlerack: 3, foolshood: 3, ashenorb: 3, endlesswell: 1, tumblingmoon: 8, smokemask: 4, crackeddiamond: 3, forgetmill: 4,
    borrowed: 0, landtithe: 6, fireward: 3, greatcrusade: 7, baddreams: 10, sickness: 8, miserchains: 6, blackmoon: 6, whisperingshelves: 9, breakneck: 1.5, openroad: 1.5, manaflood: 2, stormjar: 9, aircastle: 1 };
  const LANDV = { archive: 6, forge: 6, borderfort: 9, hedgemaze: 8, foundry: 5, market: 2.5, icerift: 1, longsand: 5, highcourt: 5, blackreservoir: 5, brasscity: 4.5 };
  // Permanents worth more or less depending on the table, from their owner's side.
  const troops = (s, p, f = () => true) => E.mine(s, p).filter(m => E.isCr(m) && f(m));
  const might = (s, p, f) => troops(s, p, f).reduce((a, m) => a + Math.max(0, E.pow(s, m)), 0);
  const DEPENDS = {
    longditch: (s, p, f) => 2 + 1.6 * (might(s, f, m => !E.has(s, m, 'fly')) - might(s, p, m => !E.has(s, m, 'fly'))),
    heldbreath: (s, p, f) => 1.5 * (might(s, p) - might(s, f)) + 2 * (E.sources(s, p).length - E.sources(s, f).length),
    winterstone: (s, p, f) => 2 + might(s, p) - might(s, f),
    muffling: (s, p, f) => 1 + might(s, p) - might(s, f) + s.pl[f].hand.length - s.pl[p].hand.length,
    hungrydark: (s, p, f) => 4 + 5 * (troops(s, f, m => !E.isArt(m)).length - troops(s, p, m => !E.isArt(m)).length),
    redmoon: (s, p, f) => { const n = q => E.mine(s, q).filter(m => E.isLand(m) && !m.d.basic).length; return 1 + 3 * (n(f) - n(p)); },
    lookingglass: (s, p, f) => 4 + Math.max(0, s.pl[f].life - s.pl[p].life),
    barbedquiver: (s, p, f, m) => 1 + 4 * m.n,
    lifethread: (s, p, f, m) => { const h = E.perm(s, m.on); return h ? Math.max(0, E.pow(s, h)) * (h.ctl === p ? 1.2 : 0.9) : 0; },
  };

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
    if (m.d.t === 'land') v = LANDV[m.d.id] || 4;
    else if (DEPENDS[m.d.id]) v = DEPENDS[m.d.id](s, m.ctl, 1 - m.ctl, m);
    else if (E.isCr(m)) {
      // Until-end-of-turn changes don't count: what they win or lose in the fight already does.
      const b = m.ep || m.et || m.p0 || m.set ? Object.assign({}, m, { ep: 0, et: 0, p0: false, set: null }) : m, a = Math.max(0, E.pow(s, b)), t = E.tou(s, b);
      if (m.d.fades) return s.step === 'main1' && s.active === m.ctl && !m.tapped ? 9.5 : 0;
      v = 3 + 2.2 * a + t + (m.d.kw.includes('fly') ? 0.8 * a : 0) + (m.d.kw.includes('first') ? 1.5 : 0) + (m.d.ab ? 4 : 0) + (m.d.hits ? 3 : 0) + (m.d.mana ? 4 : 0) - (m.d.upkeep && !m.d.n ? 3 : 0) - (m.tapped && m.d.stay && !s.holds.some(h => h.src === m.i) ? 6 : 0) - (m.brief ? 100 : 0);
      if (m.brief || (m.rage && m.fought)) return 0;
    } else if (m.d.t !== 'aura') v = VAL[m.d.id] || 3;
    return v;
  }
  function side(s, p) {
    const P = s.pl[p], cards = P.hand.length + P.aside.length;
    let pool = 0; for (const c in P.pool) pool += P.pool[c];
    let v = 8 * Math.sqrt(Math.max(0, P.life - (s.modern ? 0 : pool))), lands = 0;
    for (const l of s.later) if (l.op === 'draw' && l.p === p) v += 5 * l.k; else if (l.op === 'night') v += 0.5 * s.pl[p].gy.reduce((a, id) => a + (E.def(s, id).t === 'creature' ? 6 : 0), 0);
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
  const WORTHC = { greatworm: 11, wildburst: 9, leapingfire: 8, scald: 8, forgehammer: 9, drinkdeep: 8, spreadrot: 8, twourns: 7, ironrefusal: 8, turnedsky: 7, everybodyin: 5, banish: 7, sackcity: 7, rockrain: 5, glacierbreak: 5, suddengrowth: 5, onemorenight: 5, secondspring: 6, kindrefusal: 5, openvein: 1, springtide: 0.5, candlerack: 1, ashenorb: 2, icerift: 1 };
  const card2 = (s, p, id) => { const d = E.def(s, id); return WORTHC[d.id] !== undefined ? WORTHC[d.id] - Math.max(0, E.cmc(d) - E.mine(s, p).filter(E.isLand).length - 1) : cardWorth(s, p, id); };
  function choose(s, q) {
    const by = f => { const v = new Map(q.opts.map(o => [o, f(o)])); return q.opts.slice().sort((a, b) => v.get(a) - v.get(b)); }, P = q.p;
    const w = i => worth(s, E.perm(s, i)), hi = id => -card2(s, P, id), lo = id => card2(s, P, id), cost = id => E.cmc(E.def(s, id));
    switch (q.op) {
      case 'copy': { const b = by(i => -w(i))[0], me = E.perm(s, q.arg); return q.min === 0 && me && w(b) <= worth(s, me) + 1 ? [] : [b]; }
      case 'sacrifice': return by(i => w(i) - (E.perm(s, i).tapped ? 0.1 : 0)).slice(0, q.n);
      case 'toll': case 'pit': case 'swallow': case 'preach': case 'greenwalk': return by(w).slice(0, 1);
      case 'legend': return by(i => (E.perm(s, i).tapped ? 1 : 0) - w(i)).slice(0, 1);
      case 'untap': return by(i => -w(i)).slice(0, q.n);
      case 'feed12': { const out = []; let sum = 0, lost = 0; for (const i of by(i => w(i) / (1 + Math.max(0, E.pow(s, E.perm(s, i)))))) { if (sum >= 12) break; sum += Math.max(0, E.pow(s, E.perm(s, i))); lost += w(i); out.push(i); } return sum >= 12 && lost < 36 ? out : []; }
      case 'tutor': case 'totop': case 'fetch': case 'regrow': case 'reorder': return by(hi).slice(0, q.n);
      case 'exlib': return by(id => -card2(s, 1 - P, id)).slice(0, q.n);
      case 'color': return by(c => -s.bf.filter(m => m.ctl !== P && E.colOf(m).includes(c)).length).slice(0, 1);
      case 'recast': { const c = by(id => -cost(id)).find(id => cost(id) <= q.arg || E.payment(s, P, 'X', cost(id) - q.arg)); return c === undefined ? [] : [c]; }
      case 'flash': { const c = by(id => -cost(id)).find(id => E.payment(s, P, E.def(s, id).cost.replace(/\d+/, n => Math.max(0, n - 2)))); return c === undefined ? [] : [c]; }
      case 'mask': case 'evin': return by(id => -cost(id)).slice(0, 1);
      case 'name': { const n = id => s.pl[P].lib.filter(x => s.cards[x].d === s.cards[id].d).length; return by(id => -card2(s, P, id) * (n(id) > 1 ? 1 : 0.2)).slice(0, 1); }
      case 'voice': return q.opts.filter(id => E.def(s, id).bad && ['any', 'creature', 'land', 'artifact', 'player', 'artland'].includes(E.def(s, id).tgt)).slice(0, 1);
    }
    return by(lo).slice(0, q.n); // discard, put back, trade in
  }
  function agree(s, q) { // pay or not?
    const P = s.pl[q.p], m = q.arg !== undefined && typeof q.arg === 'number' ? E.perm(s, q.arg) : null, lands = E.mine(s, q.p).filter(E.isLand).length;
    switch (q.op) {
      case 'orlose': return q.life ? P.life - q.life > 4 && danger(s, q.p) > 8 : true;
      case 'ordestroy': return !!m && worth(s, m) > 4;
      case 'vault': return lands >= 5;
      case 'shelves': return P.lib.length > 8;
      case 'orback': return P.life > 11;
      case 'deep': return false;
      case 'letgo': return true;
      case 'maydraw': return P.lib.length > 3;
    }
    return true;
  }
  function aimAt(s, q) { // where a copied or forced spell goes
    const d = E.C[q.op === 'leap' ? 'leapingfire' : q.op === 'voice' ? s.cards[q.arg].d : q.arg.d], foe = 1 - q.p, side = d.bad ? foe : q.p;
    const v = t => (t.k === 'pl' ? (t.p === side ? 7 : -7) : t.k === 'bf' ? (E.perm(s, t.i).ctl === side ? 1 : -1) * worth(s, E.perm(s, t.i)) : t.k === 'st' ? (s.stack.find(x => x.i === t.i).ctl === foe ? 6 : -6) : cardWorth(s, q.p, t.id));
    return q.targets.slice().sort((a, b) => v(b) - v(a))[0];
  }

  function redraw(s, q) { // modern rules: is this hand worth trading for one card fewer?
    const h = s.pl[q.p].hand.map(id => E.def(s, id)), lands = h.filter(d => d.t === 'land').length, mana = lands + h.filter(d => d.t !== 'land' && d.mana && E.cmc(d) < 2).length;
    return q.n > 2 ? false : q.n ? !lands || lands === 7 : lands < 1 || mana < 2 || lands > 5;
  }

  /* ---------- playing a copy forward ---------- */
  const auto = (w, q) => {
    if (q.type === 'choose') return { a: 'choose', ids: choose(w, q) };
    if (q.type === 'order') return { a: 'order', ids: q.opts.slice().sort((a, b) => E.tou(w, E.perm(w, a)) - E.tou(w, E.perm(w, b))) };
    if (q.type === 'split') return { a: 'split', dmg: E.deal(w, q) };
    if (q.type === 'mull') return { a: 'mull', again: redraw(w, q) };
    if (q.type === 'pay') return { a: 'pay', yes: agree(w, q) };
    if (q.type === 'aim') return { a: 'aim', tgt: aimAt(w, q) };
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
    let best = { a: 'attack', ids: must }, top = -Infinity;
    const seen = [];
    for (const x of sets) {
      const w = E.clone(s, true), ids = must.concat(x);
      E.act(w, p, { a: 'attack', ids });
      ahead(w, true);
      const v = score(w, p) - danger(w, p) + fuzz();
      if (!Number.isFinite(v)) throw Error('bad score ' + v);
      seen.push({ v, mv: { a: 'attack', ids } });
      if (v > top + 0.01) { top = v; best = seen[seen.length - 1].mv; }
      const can = ids.filter(i => E.has(s, E.perm(s, i), 'band')), rest = ids.filter(i => !can.includes(i)).sort((a, b) => worth(s, E.perm(s, b)) - worth(s, E.perm(s, a)));
      if (can.length) for (const lead of rest.length ? rest.slice(0, 2) : [null]) { // the same attack, marching as a band
        const band = lead === null ? can : can.concat(lead); if (band.length < 2) continue;
        const z = E.clone(s, true), mv = { a: 'attack', ids, bands: [band] };
        E.act(z, p, mv); ahead(z, true);
        const u = score(z, p) - danger(z, p) + fuzz();
        seen.push({ v: u, mv }); if (u > top + 0.01) { top = u; best = mv; }
      }
    }
    return { best, seen };
  }

  /* ---------- spells and abilities ---------- */
  function land(s, p, opts) {
    const want = { W: 0, U: 0, B: 0, R: 0, G: 0 }, have = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    const crs = q => E.mine(s, q).filter(E.isCr).length, spare = t => E.mine(s, p).some(m => E.landTypes(s, m).includes(t));
    const HOLD = { icerift: () => danger(s, p) < 40, borderfort: () => !spare('W'), blackreservoir: () => !spare('B'), silentchapel: () => crs(p) >= crs(1 - p) };
    opts = opts.filter(o => { const h = HOLD[E.def(s, o.id).id]; return !h || !h(); });
    for (const id of s.pl[p].hand) for (const c of E.def(s, id).cost) if (c in want) want[c]++;
    for (const m of E.mine(s, p)) for (const c of m.d.mana || '') if (c in have) have[c]++;
    const v = id => (E.def(s, id).mana ? 0 : -1) + [...E.def(s, id).mana || ''].reduce((a, c) => a + (c in want ? want[c] / (1 + have[c]) : -0.5), 0);
    return opts.sort((a, b) => v(b.id) - v(a.id))[0];
  }
  function expand(s, o) { // one option → concrete moves
    const p = s.pend.p, mk = more => Object.assign({ a: o.a }, o.id !== undefined ? { id: o.id } : null, o.i !== undefined ? { i: o.i, n: o.n } : null, more);
    const xs = o.maxX !== undefined ? Array.from({ length: Math.min(o.maxX - o.minX + 1, 10) }, (_, k) => o.maxX - k) : [undefined], base = {}, out = [];
    if (o.pitches) base.pitch = o.pitches.slice().sort((a, b) => card2(s, p, a) - card2(s, p, b))[0];
    const d = o.id !== undefined ? E.def(s, o.id) : E.perm(s, o.i).d;
    const sacs = o.sacs ? o.sacs.slice().sort((a, b) => worth(s, E.perm(s, a)) - worth(s, E.perm(s, b))).slice(0, d.id === 'recast' ? 3 : 1) : [undefined];
    let aims = [null];
    if (o.multi) {
      const foes = o.targets.filter(t => t.k === 'pl' ? t.p !== p : E.perm(s, t.i).ctl !== p), cr = foes.filter(t => t.k === 'bf').sort((a, b) => E.tou(s, E.perm(s, a.i)) - E.tou(s, E.perm(s, b.i))).slice(0, 5), face = foes.filter(t => t.k === 'pl');
      aims = foes.map(t => [t]);
      for (let k = 2; k <= cr.length; k++) aims.push(cr.slice(0, k), cr.slice(-k));
      if (face.length) for (let k = 1; k <= Math.min(3, cr.length); k++) aims.push(cr.slice(0, k).concat(face));
      aims = aims.filter(a => a.length >= o.multi[0] && a.length <= Math.max(o.multi[1], d.id === 'wildburst' ? 9 : 0)).map(tgts => ({ tgts }));
    } else if (o.targets) aims = o.targets.map(tgt => ({ tgt }));
    for (const x of xs) for (const sac of sacs) for (const t of aims) {
      if (t && t.tgts && x !== undefined && d.per !== undefined && t.tgts.length > 1 && !E.payment(s, p, d.cost, x, { more: t.tgts.length - d.per })) continue;
      out.push(mk(Object.assign({}, base, t, x !== undefined ? { x } : null, sac !== undefined ? { sac } : null)));
    }
    return out;
  }
  function tryMove(s, p, mv) { const w = E.clone(s, true); E.act(w, p, mv); return ahead(w, inFight(s)); }
  const NEVER = { forge: 1, candlerack: 1, blackreservoir: 1 }, LATER = { quietstudy: 7, brightanswer: 7, beastcall: 7, deepreading: 8, lookagain: 2, nightreturn: 2 };
  function bestSpell(s, p, fuzz, deep) {
    const seen = [];
    let best = null, top = -Infinity;
    const opts = E.options(s, p), mainTurn = s.active === p && (s.step === 'main1' || s.step === 'main2') && !s.stack.length;
    const note = (v, mv) => { v += fuzz(); seen.push({ v, mv }); if (v > top) { top = v; best = mv; } };
    for (const o of opts) {
      if (o.a === 'land' || o.a === 'guide') continue;
      if (o.a === 'bleed') { // life into mana, only for a killing blow
        if (!deep) continue;
        const x = o.maxX, w = E.clone(s, true); E.act(w, p, { a: 'bleed', x });
        if (bestSpell(w, p, () => 0, false).v > 5000) note(9000, { a: 'bleed', x });
        continue;
      }
      if (o.a === 'gy') { note(score(tryMove(s, p, { a: 'gy', id: o.id }), p), { a: 'gy', id: o.id }); continue; }
      if (o.a === 'mana') {
        const m = E.perm(s, o.i);
        if (!deep || !m.d.once || !mainTurn) continue;
        for (const c of E.manaOf(s, m)) { if (!s.pl[p].hand.some(id => E.def(s, id).cost.includes(c))) continue; const w = tryMove(s, p, { a: 'mana', i: o.i, c }), b = bestSpell(w, p, () => 0, false); if (b.mv) note(b.v, { a: 'mana', i: o.i, c }); }
        continue;
      }
      const d = o.a === 'cast' ? E.def(s, o.id) : E.perm(s, o.i).d;
      if (d.id === 'pact' && o.a === 'use' && (s.step !== 'main2' || s.active !== p || s.pl[p].life <= 5)) continue;
      if (o.a === 'use' && (NEVER[d.id] || (d.id === 'dreamkeeper' && o.n === 0))) continue; // no use, or handled in extras()
      if (o.a === 'cast' && (d.id === 'springtide' || (LATER[d.id] && !(s.active === p && s.step === 'main2')))) continue;
      if (d.id === 'openvein') { if (deep && mainTurn && s.pl[p].hand.some(id => E.def(s, id).id === 'wildburst')) { const w = tryMove(s, p, { a: 'cast', id: o.id }); const b = w.over === null ? E.options(w, p).find(o => o.a === 'bleed') : null; if (b) { E.act(w, p, { a: 'bleed', x: b.maxX }); if (bestSpell(w, p, () => 0, false).v > 5000) note(9000, { a: 'cast', id: o.id }); } } continue; }
      if (d.id === 'bargain') { if (deep && mainTurn) { const w = tryMove(s, p, { a: 'cast', id: o.id }), b = bestSpell(w, p, () => 0, false); if (b.mv) note(b.v, { a: 'cast', id: o.id }); } continue; }
      for (const mv of expand(s, o)) { const w = tryMove(s, p, mv); note(score(w, p) + (d.id === 'insight' && s.step === 'main2' ? 2.5 : 0) + (o.a === 'cast' && LATER[d.id] || 0), mv); }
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
    const ideas = seen.sort((a, b) => b.v - a.v).slice(0, 6), sum = ideas.map(() => 0), end = s.turn + 2, t0 = Date.now(), budget = s.stack.length || /main|attack|block/.test(s.step) ? 600 : 200;
    for (let k = 0; k < 10 && (k < 1 || Date.now() - t0 < budget); k++) {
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
    if (['choose', 'order', 'split', 'mull', 'pay', 'aim'].includes(q.type)) return auto(s, q);
    if (q.type === 'attack') { const r = attack(s, p, fuzz); return plan && r.seen.length > 1 ? plan(r.seen) : r.best; }
    if (q.type === 'block') { const m = blocks(s, p, level === 'hard' ? 2 : 1); return plan && Object.keys(m).length ? plan([{ v: 1, mv: { a: 'block', map: m } }, { v: 0, mv: { a: 'block', map: {} } }]) : { a: 'block', map: m }; }
    if (s.stack.length && s.stack[s.stack.length - 1].ctl === p) return { a: 'pass' };
    const opts = E.options(s, p), lands = opts.filter(o => o.a === 'land');
    const l = lands.length && (!s.pl[p].lands || s.pl[p].life > 8) ? land(s, p, lands) : null;
    if (l) return { a: 'land', id: l.id };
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
