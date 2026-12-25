// Card duel rules. Plain JSON state plus card definitions looked up by name; no I/O, no clock, seeded shuffles.
// The state always waits on one decision, s.pend = { p, type, ... }; act(s, p, move) answers it.
//   type 'act'    { a:'pass' } { a:'land', id } { a:'cast', id, x, tgt } { a:'use', i, n, tgt } { a:'mana', i, c }
//   type 'attack' { a:'attack', ids:[inst] }      type 'block' { a:'block', map:{ blocker: attacker } }
//   type 'order'  { a:'order', ids:[blockers] }   type 'choose' { a:'choose', ids:[...] }
// 1990s rules kept: unspent mana burns you, tapped blockers deal no damage, tapped artifacts stop working,
// the first player draws, one free redraw of an all-land or no-land hand.
(function (root) {
  'use strict';
  const { C, DECKS } = typeof module !== 'undefined' && module.exports ? require('./cards.js') : root.DuelCards;
  const COL = ['W', 'U', 'B', 'R', 'C'];
  const fail = m => { throw new Error(m); };

  /* ---------- basics ---------- */
  function rand(s, n) { // mulberry32
    s.rng = (s.rng + 0x6d2b79f5) | 0;
    let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n);
  }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = rand(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const say = (s, p, m) => { if (s.log) { s.log.push({ n: ++s.logn, turn: s.turn, p, m }); if (s.log.length > 200) s.log.shift(); } };
  const def = (s, id) => C[s.cards[id].d];
  const perm = (s, i) => s.bf.find(m => m.i === i);
  const isCr = m => m.d.t === 'creature' || !!m.anim;
  const isArt = m => m.d.t === 'artifact' || !!m.d.art || !!m.anim;
  const isEnch = m => m.d.t === 'enchant' || m.d.t === 'aura';
  const has = (m, k) => m.d.kw.includes(k);
  const cmc = d => [...d.cost].reduce((a, c) => a + (c === 'X' ? 0 : /\d/.test(c) ? +c : 1), 0);
  const banners = s => s.bf.filter(m => m.d.id === 'banner').length;
  const pow = (s, m) => (m.anim ? 2 : m.d.p || 0) + m.ctr + m.ep + (m.d.col.includes('W') ? banners(s) : 0) - (m.bones ? 1 : 0);
  const tou = (s, m) => (m.anim ? 2 : m.d.th || 0) + m.ctr + m.et + (m.d.col.includes('W') ? banners(s) : 0);
  const mine = (s, p) => s.bf.filter(m => m.ctl === p);
  const poolSum = P => COL.reduce((a, c) => a + P.pool[c], 0);

  /* ---------- moving things ---------- */
  function draw(s, p, n) {
    const P = s.pl[p];
    for (let k = 0; k < n; k++) { if (!P.lib.length) { P.decked = true; return; } P.hand.push(P.lib.shift()); }
    if (n > 0) say(s, p, `draws ${n === 1 ? 'a card' : n + ' cards'}`);
  }
  function gain(s, p, n) { if (n > 0) { s.pl[p].life += n; say(s, p, `gains ${n} life`); } }
  function discard(s, p, id) {
    const P = s.pl[p], k = P.hand.indexOf(id);
    if (k < 0) return;
    P.hand.splice(k, 1);
    (mine(s, p).some(m => m.d.pact) ? P.ex : P.gy).push(id);
    say(s, p, `discards ${def(s, id).name}`);
  }
  function discardRandom(s, p, n) { for (; n > 0 && s.pl[p].hand.length; n--) discard(s, p, s.pl[p].hand[rand(s, s.pl[p].hand.length)]); }
  function hurt(s, src, t, n) { // src: a permanent or a stack item
    if (n <= 0) return 0;
    const col = src.anim ? '' : src.d.col;
    if (t.k === 'pl') {
      s.pl[t.p].life -= n;
      say(s, t.p, `takes ${n} from ${src.d.name}`);
      if (src.d.hits && src.d.t === 'creature') src.d.hits(E, s, src, t.p);
      return n;
    }
    const m = perm(s, t.i);
    if (!m || (m.d.pro && col.includes(m.d.pro))) return 0;
    m.dmg += n;
    if (src.d.feeds && src.ctr !== undefined) m.fed.push(src.i);
    return n;
  }
  function enter(s, id, ctl, more) {
    const d = def(s, id);
    const m = Object.assign({ i: s.next++, id, d, ctl, base: ctl, tapped: !!d.slow, sick: true, dmg: 0, ctr: 0, ep: 0, et: 0, anim: false, fed: [], on: null, bones: null, ash: false }, more);
    s.bf.push(m);
    if (d.copy) {
      const opts = s.bf.filter(x => x !== m && isCr(x) && x.d.t === 'creature' && !x.d.copy).map(x => x.i);
      if (opts.length) ask(s, { p: ctl, zone: 'bf', opts, n: 1, why: 'Which creature does Mirror Twin copy?', op: 'copy', arg: m.i });
    }
    return m;
  }
  function leave(s, m, to) {
    const k = s.bf.indexOf(m);
    if (k < 0) return;
    s.bf.splice(k, 1);
    const owner = s.cards[m.id].o;
    if (to === 'gy' && m.ash) to = 'ex';
    s.pl[owner][to].push(m.id);
    if (isCr(m) && (to === 'gy' || m.ash)) {
      say(s, m.ctl, `${m.d.name} dies`);
      for (const f of new Set(m.fed)) { const b = perm(s, f); if (b) { b.ctr++; say(s, b.ctl, `${b.d.name} grows`); } }
    }
    if (m.d.steals && m.on !== null) {
      const h = perm(s, m.on);
      if (h) { // an older set of strings may still hold it
        const other = s.bf.filter(x => x.d.steals && x.on === h.i).pop(), c = other ? other.ctl : h.base;
        if (h.ctl !== c) { h.ctl = c; h.sick = true; s.atk = s.atk.filter(i => i !== h.i); delete s.blk[h.i]; }
      }
    }
    if (m.d.bones && m.on !== null) { const h = perm(s, m.on); if (h) leave(s, h, 'gy'); }
    s.atk = s.atk.filter(i => i !== m.i);
    delete s.blk[m.i];
  }
  const destroy = (s, i) => { const m = perm(s, i); if (m) { if (!isCr(m)) say(s, m.ctl, `${m.d.name} is destroyed`); leave(s, m, 'gy'); } };
  function destroyAll(s, f) { for (const m of s.bf.filter(f)) if (s.bf.includes(m)) leave(s, m, 'gy'); }
  function counter(s, i) {
    const k = s.stack.findIndex(x => x.i === i);
    if (k < 0) return false;
    const [it] = s.stack.splice(k, 1);
    s.pl[s.cards[it.id].o].gy.push(it.id);
    say(s, it.ctl, `${it.d.name} is countered`);
    return true;
  }
  function ask(s, q) { s.q.unshift(Object.assign({ op: 'ask' }, { ask: q })); }

  /* ---------- after anything happens: deaths, loose auras, win or lose ---------- */
  function settle(s) {
    for (let again = true; again;) {
      again = false;
      const waiting = s.q.some(q => q.ask && q.ask.op === 'copy') || (s.pend && s.pend.op === 'copy');
      const dead = s.bf.filter(m => isCr(m) && !(waiting && m.d.copy) && (tou(s, m) <= 0 || m.dmg >= tou(s, m)));
      for (const m of dead) if (s.bf.includes(m)) { leave(s, m, 'gy'); again = true; }
      for (const a of s.bf.filter(m => m.d.t === 'aura')) {
        const h = a.on === null ? null : perm(s, a.on);
        if (!h || !isCr(h) || (h.d.pro && a.d.col.includes(h.d.pro))) { leave(s, a, 'gy'); again = true; }
      }
    }
    const out = s.pl.map(P => P.life <= 0 || P.decked);
    if (s.over === null && (out[0] || out[1])) { s.over = out[0] && out[1] ? 'draw' : out[0] ? 1 : 0; s.pend = null; s.q = []; }
  }

  /* ---------- targets ---------- */
  // Every legal target for a card or ability, as { k:'bf'|'st'|'pl'|'gy', i|p|id }.
  function targets(s, p, spec, col) {
    const free = m => !(m.d.pro && isCr(m) && (col || '').includes(m.d.pro));
    const bf = f => s.bf.filter(m => free(m) && f(m)).map(m => ({ k: 'bf', i: m.i }));
    const st = f => s.stack.filter(x => x.id !== undefined && f(x)).map(x => ({ k: 'st', i: x.i }));
    const pls = [{ k: 'pl', p: 1 - p }, { k: 'pl', p }];
    if (spec.startsWith('hate:')) { const c = spec[5]; return st(x => x.d.col.includes(c)).concat(bf(m => m.d.col.includes(c))); }
    switch (spec) {
      case 'any': return pls.concat(bf(isCr));
      case 'player': return pls;
      case 'creature': return bf(isCr);
      case 'tapped': return bf(m => isCr(m) && m.tapped);
      case 'dread': return bf(m => isCr(m) && !isArt(m) && !m.d.col.includes('B'));
      case 'land': return bf(m => m.d.t === 'land');
      case 'artench': return bf(m => isArt(m) || isEnch(m));
      case 'tappable': return bf(m => isCr(m) || isArt(m) || m.d.t === 'land');
      case 'forge': return bf(m => m.anim);
      case 'spell': return st(() => true);
      case 'grave': return [0, 1].flatMap(q => s.pl[q].gy.filter(id => def(s, id).t === 'creature').map(id => ({ k: 'gy', id })));
    }
    return fail('unknown target ' + spec);
  }
  const same = (a, b) => a && b && a.k === b.k && a.i === b.i && a.p === b.p && a.id === b.id;

  /* ---------- mana ---------- */
  const canTap = m => !m.tapped && !(isCr(m) && m.sick && !has(m, 'haste'));
  const sources = (s, p) => mine(s, p).filter(m => m.d.mana && canTap(m));
  function need(cost, x) {
    const n = { W: 0, U: 0, B: 0, R: 0, any: x || 0 };
    for (const c of cost) if (/\d/.test(c)) n.any += +c; else if (c !== 'X') n[c]++;
    return n;
  }
  // Which permanents to tap for a cost, spending floating mana first. Never uses the one-shot Orchid on its own. null = can't.
  function payment(s, p, cost, x, skip) {
    const n = need(cost, x), pool = Object.assign({}, s.pl[p].pool), taps = [];
    const src = sources(s, p).filter(m => !m.d.once && m.i !== skip);
    const spend = { W: 0, U: 0, B: 0, R: 0, C: 0 };
    const want = [];
    for (const c of 'WUBR') for (let k = 0; k < n[c]; k++) { if (pool[c]) { pool[c]--; spend[c]++; } else want.push(c); }
    const used = new Set();
    const colored = k => { // least flexible source first, backing up if that strands another color
      if (k === want.length) return true;
      const c = want[k];
      for (const m of src.filter(m => !used.has(m.i) && m.d.mana.includes(c)).sort((a, b) => a.d.mana.length - b.d.mana.length)) {
        used.add(m.i); taps.push([m.i, c]);
        if (colored(k + 1)) return true;
        used.delete(m.i); taps.pop();
      }
      return false;
    };
    if (!colored(0)) return null;
    for (const c of want) spend[c]++;
    let any = n.any;
    for (const c of ['C', 'W', 'U', 'B', 'R']) { const k = Math.min(any, pool[c]); any -= k; spend[c] += k; }
    while (any > 0) {
      const left = src.filter(m => !used.has(m.i));
      if (!left.length) return null;
      const count = c => left.filter(m => m.d.mana.includes(c)).length;
      const cost1 = m => (m.d.amt > any ? 50 : m.d.amt > 1 ? -10 : 0) + (m.d.mana === 'C' ? (m.d.ab ? 8 : 0) : 5 - Math.min(4, count(m.d.mana[0])) + (m.d.mana.length > 1 ? 3 : 0)) + (m.anim ? 20 : 0);
      const m = left.reduce((a, b) => (cost1(b) < cost1(a) ? b : a));
      used.add(m.i); taps.push([m.i, m.d.mana[0]]);
      const k = Math.min(any, m.d.amt); any -= k; spend[m.d.mana[0]] += k;
    }
    return { taps, spend };
  }
  function tapFor(s, p, m, c) {
    if (!m.d.mana.includes(c)) fail('wrong color');
    m.tapped = true;
    s.pl[p].pool[c] += m.d.amt;
    if (m.d.once) { say(s, p, `uses ${m.d.name}`); leave(s, m, 'gy'); }
  }
  function pay(s, p, cost, x, skip) {
    const r = payment(s, p, cost, x, skip) || fail('not enough mana');
    for (const [i, c] of r.taps) tapFor(s, p, perm(s, i), c);
    for (const c of COL) s.pl[p].pool[c] -= r.spend[c];
  }
  function maxX(s, p, cost) { let x = 0; while (payment(s, p, cost, x + 1)) x++; return x; }
  function burn(s) { // end of a phase
    for (const p of [0, 1]) {
      const P = s.pl[p], n = poolSum(P);
      if (n) { P.pool = { W: 0, U: 0, B: 0, R: 0, C: 0 }; P.life -= n; say(s, p, `takes ${n} mana burn`); }
    }
    settle(s);
  }

  /* ---------- what a player may do right now ---------- */
  const sorceryTime = (s, p) => p === s.active && !s.stack.length && (s.step === 'main1' || s.step === 'main2');
  function options(s, p) {
    const out = [], P = s.pl[p];
    if (s.over !== null || !s.pend || s.pend.p !== p || s.pend.type !== 'act') return out;
    const slow = sorceryTime(s, p);
    for (const id of P.hand) {
      const d = def(s, id);
      if (d.t === 'land') { if (slow && !P.landed) out.push({ a: 'land', id }); continue; }
      if (d.t !== 'instant' && !slow) continue;
      if (!payment(s, p, d.cost, 0)) continue;
      const o = { a: 'cast', id };
      if (d.tgt) { o.targets = targets(s, p, d.tgt, d.col); if (!o.targets.length) continue; }
      if (d.cost.includes('X')) { o.maxX = maxX(s, p, d.cost); if (!o.maxX) continue; }
      out.push(o);
    }
    for (const m of mine(s, p)) (m.d.ab || []).forEach((ab, n) => {
      if (ab.tap && !canTap(m)) return;
      if (ab.ok && !ab.ok(s, p)) return;
      if (ab.life && P.life < ab.life) return;
      if (!payment(s, p, ab.cost, 0, ab.tap ? m.i : undefined)) return;
      const o = { a: 'use', i: m.i, n };
      if (ab.tgt) { o.targets = targets(s, p, ab.tgt, m.anim ? '' : m.d.col); if (!o.targets.length) return; }
      out.push(o);
    });
    for (const m of sources(s, p)) out.push({ a: 'mana', i: m.i });
    return out;
  }

  /* ---------- combat ---------- */
  const canAttack = (s, m) => isCr(m) && !m.tapped && (!m.sick || has(m, 'haste'));
  const attackers = s => mine(s, s.active).filter(m => canAttack(s, m));
  const canBlock = (s, b, a) => isCr(b) && !b.tapped && !(has(a, 'fly') && !has(b, 'fly')) && !(a.d.pro && !b.anim && b.d.col.includes(a.d.pro));
  const blockers = s => mine(s, 1 - s.active).filter(b => s.atk.some(i => canBlock(s, b, perm(s, i))));
  function strike(s, first) {
    const hits = [], fs = m => has(m, 'first');
    for (const i of s.atk) {
      const a = perm(s, i);
      const bl = (s.order[i] || Object.keys(s.blk).filter(b => s.blk[b] === i).map(Number)).map(b => perm(s, b)).filter(b => b && s.blk[b.i] === i);
      if (fs(a) === first) {
        let n = Math.max(0, pow(s, a));
        if (!s.blocked.includes(i)) hits.push([a, { k: 'pl', p: 1 - s.active }, n]);
        else {
          bl.forEach((b, k) => { const last = k === bl.length - 1 && !has(a, 'trample'), g = last ? n : Math.min(n, Math.max(0, tou(s, b) - b.dmg)); hits.push([a, { k: 'bf', i: b.i }, g]); n -= g; });
          if (has(a, 'trample') && n) hits.push([a, { k: 'pl', p: 1 - s.active }, n]);
        }
      }
      for (const b of bl) if (fs(b) === first && !b.tapped) hits.push([b, { k: 'bf', i }, Math.max(0, pow(s, b))]);
    }
    for (const [src, t, n] of hits) hurt(s, src, t, n);
    settle(s);
  }

  /* ---------- the turn ---------- */
  const NEXT = { untap: 'upkeep', upkeep: 'draw', draw: 'main1', main1: 'attack', attack: 'block', block: 'damage', damage: 'main2', main2: 'end', end: 'cleanup' };
  const COMBAT = ['attack', 'block', 'damage'];
  function go(s, step) {
    const was = s.step;
    s.step = step;
    if (was && !(COMBAT.includes(was) && COMBAT.includes(step))) { burn(s); if (s.over !== null) return; }
    if (COMBAT.includes(was) && !COMBAT.includes(step)) { s.atk = []; s.blk = {}; s.order = {}; s.blocked = []; }
    s.passes = 0; s.prio = s.active;
    const A = s.pl[s.active];
    switch (step) {
      case 'untap':
        for (const m of mine(s, s.active)) { m.tapped = false; m.sick = false; }
        A.landed = false;
        return go(s, 'upkeep');
      case 'upkeep':
        for (const m of s.bf.slice()) if (m.d.upkeep && s.bf.includes(m) && !(m.d.t === 'artifact' && m.tapped)) m.d.upkeep(E, s, m);
        break;
      case 'draw':
        if (!mine(s, s.active).some(m => m.d.pact)) draw(s, s.active, 1);
        break;
      case 'main1': case 'main2':
        if (A.siphon) { A.pool.C += A.siphon; say(s, s.active, `gets ${A.siphon} siphoned mana`); A.siphon = 0; }
        break;
      case 'attack':
        if (!attackers(s).length) return go(s, 'main2');
        s.pend = { p: s.active, type: 'attack' };
        return;
      case 'block':
        if (!s.atk.length) return go(s, 'main2');
        if (blockers(s).length) s.pend = { p: 1 - s.active, type: 'block' };
        break;
      case 'damage':
        if (s.atk.some(i => has(perm(s, i), 'first')) || Object.keys(s.blk).some(b => has(perm(s, +b), 'first'))) strike(s, true);
        if (s.over === null) strike(s, false);
        break;
      case 'end':
        for (const m of s.bf.filter(m => m.d.fades)) leave(s, m, 'gy');
        if (A.aside.length) { say(s, s.active, `picks up ${A.aside.length} set-aside card${A.aside.length > 1 ? 's' : ''}`); A.hand.push(...A.aside); A.aside = []; }
        break;
      case 'cleanup': {
        const over = A.hand.length - 7;
        if (over > 0) ask(s, { p: s.active, zone: 'hand', opts: A.hand.slice(), n: over, why: `Discard down to seven cards.`, op: 'discard' });
        s.q.push({ op: 'newturn' });
        break;
      }
    }
    settle(s);
  }
  function resolve(s) {
    const it = s.stack.pop(), d = it.d;
    const spell = it.id !== undefined, ab = spell ? null : d.ab[it.n], spec = spell ? d.tgt : ab.tgt;
    if (spec && !targets(s, it.ctl, spec, it.col).some(t => same(t, it.tgt))) {
      say(s, it.ctl, `${d.name} has no target left`);
      if (spell) s.pl[s.cards[it.id].o].gy.push(it.id);
      return;
    }
    if (!spell) return ab.fx(E, s, it);
    say(s, it.ctl, `${d.name} resolves`);
    if (d.t === 'instant' || d.t === 'sorcery') { d.fx(E, s, it); s.pl[s.cards[it.id].o].gy.push(it.id); return; }
    const m = enter(s, it.id, it.ctl);
    if (d.steals) { const h = perm(s, it.tgt.i); m.on = h.i; if (h.ctl !== it.ctl) { h.ctl = it.ctl; h.sick = true; s.atk = s.atk.filter(i => i !== h.i); delete s.blk[h.i]; } }
    if (d.bones) {
      const own = s.cards[it.tgt.id].o, gy = s.pl[own].gy;
      gy.splice(gy.indexOf(it.tgt.id), 1);
      const h = enter(s, it.tgt.id, it.ctl, { bones: m.i });
      m.on = h.i;
    }
  }
  const OPS = {
    ask: (s, q) => { s.pend = Object.assign({ type: 'choose' }, q.ask); },
    newturn: s => {
      for (const m of s.bf) { m.dmg = 0; m.ep = 0; m.et = 0; m.anim = false; m.fed = []; m.ash = false; }
      burn(s);
      if (s.over !== null) return;
      s.active = s.extra.length ? s.extra.pop() : 1 - s.active;
      s.turn++; s.step = null;
      say(s, s.active, 'starts a turn');
      go(s, 'untap');
    },
    even: (s, q) => { // The Great Scales
      const have = p => (q.what === 'hand' ? s.pl[p].hand.slice() : mine(s, p).filter(m => (q.what === 'land' ? m.d.t === 'land' : isCr(m))).map(m => m.i));
      const a = have(0), b = have(1), n = Math.abs(a.length - b.length);
      if (!n) return;
      const p = a.length > b.length ? 0 : 1;
      ask(s, { p, zone: q.what === 'hand' ? 'hand' : 'bf', opts: p ? b : a, n, why: q.what === 'hand' ? `The Great Scales: discard ${n}.` : `The Great Scales: sacrifice ${n} ${q.what}${n > 1 ? 's' : ''}.`, op: q.what === 'hand' ? 'discard' : 'sacrifice' });
    },
  };
  const ANSWER = {
    discard: (s, q, ids) => ids.forEach(id => discard(s, q.p, id)),
    sacrifice: (s, q, ids) => ids.forEach(i => { const m = perm(s, i); if (m) leave(s, m, 'gy'); }),
    putback: (s, q, ids) => ids.forEach(id => { const P = s.pl[q.p]; P.hand.splice(P.hand.indexOf(id), 1); P.lib.unshift(id); }),
    tutor: (s, q, ids) => { const P = s.pl[q.p]; P.lib.splice(P.lib.indexOf(ids[0]), 1); P.hand.push(ids[0]); shuffle(s, P.lib); },
    copy: (s, q, ids) => { const m = perm(s, q.arg), o = perm(s, ids[0]); if (m && o) { m.d = o.d; say(s, q.p, `Mirror Twin becomes ${o.d.name}`); } },
  };
  // Runs until someone has to decide something.
  function run(s) {
    while (s.over === null && !s.pend) {
      if (s.q.length) { const q = s.q.shift(); OPS[q.op](s, q); if (!s.pend) settle(s); continue; }
      if (s.step === 'block' && s.passes === 0) { // two or more blockers on one attacker: choose the damage order
        const i = s.atk.find(i => !s.order[i] && Object.values(s.blk).filter(x => x === i).length > 1);
        if (i !== undefined) { s.pend = { p: s.active, type: 'order', atk: i, opts: Object.keys(s.blk).filter(b => s.blk[b] === i).map(Number) }; continue; }
      }
      if (s.passes < 2) { s.pend = { p: s.prio, type: 'act' }; continue; }
      s.passes = 0; s.prio = s.active;
      if (s.stack.length) { resolve(s); settle(s); } else go(s, NEXT[s.step]);
    }
    return s;
  }

  function act(s, p, mv) {
    if (s.over !== null) fail('game over');
    const q = s.pend;
    if (!q || q.p !== p) fail('not your decision');
    const uniq = a => Array.isArray(a) && new Set(a).size === a.length;
    if (q.type === 'attack') {
      if (mv.a !== 'attack' || !uniq(mv.ids)) fail('choose attackers');
      const ok = attackers(s);
      if (!mv.ids.every(i => ok.some(m => m.i === i))) fail("that can't attack");
      if (ok.some(m => m.d.must && !mv.ids.includes(m.i))) fail('Iron Ram must attack');
      s.pend = null; s.atk = mv.ids.slice();
      if (!s.atk.length) { go(s, 'main2'); return run(s); }
      for (const i of s.atk) { const m = perm(s, i); if (!has(m, 'vig')) m.tapped = true; }
      say(s, p, 'attacks with ' + s.atk.map(i => perm(s, i).d.name).join(', '));
      return run(s);
    }
    if (q.type === 'block') {
      if (mv.a !== 'block') fail('choose blockers');
      for (const b in mv.map) { const x = perm(s, +b), a = perm(s, mv.map[b]); if (!x || x.ctl !== p || !s.atk.includes(mv.map[b]) || !canBlock(s, x, a)) fail("that can't block"); }
      s.pend = null; s.blk = Object.assign({}, mv.map); s.blocked = [...new Set(Object.values(s.blk))];
      for (const b in s.blk) say(s, p, `${perm(s, +b).d.name} blocks ${perm(s, s.blk[b]).d.name}`);
      return run(s);
    }
    if (q.type === 'order') {
      if (mv.a !== 'order' || !uniq(mv.ids) || mv.ids.length !== q.opts.length || !mv.ids.every(i => q.opts.includes(i))) fail('order the blockers');
      s.order[q.atk] = mv.ids.slice(); s.pend = null;
      return run(s);
    }
    if (q.type === 'choose') {
      if (mv.a !== 'choose' || !uniq(mv.ids) || mv.ids.length !== q.n || !mv.ids.every(i => q.opts.includes(i))) fail(`choose ${q.n}`);
      s.pend = null;
      ANSWER[q.op](s, q, mv.ids); settle(s);
      return run(s);
    }
    // priority
    const P = s.pl[p];
    if (mv.a === 'pass') { s.pend = null; s.passes++; s.prio = 1 - p; return run(s); }
    if (mv.a === 'mana') {
      const m = perm(s, mv.i);
      if (!m || m.ctl !== p || !m.d.mana || !canTap(m)) fail("can't tap that");
      tapFor(s, p, m, mv.c || m.d.mana[0]);
      return s;
    }
    const o = options(s, p).find(o => o.a === mv.a && o.id === mv.id && o.i === mv.i && o.n === mv.n) || fail("can't do that now");
    if (o.targets && !o.targets.some(t => same(t, mv.tgt))) fail('pick a target');
    if (mv.a === 'land') {
      P.hand.splice(P.hand.indexOf(mv.id), 1); P.landed = true;
      enter(s, mv.id, p);
      say(s, p, `plays ${def(s, mv.id).name}`);
      return s;
    }
    if (mv.a === 'cast') {
      const d = def(s, mv.id), x = o.maxX ? mv.x : 0;
      if (o.maxX && !(Number.isInteger(x) && x >= 1 && x <= o.maxX)) fail('choose X');
      pay(s, p, d.cost, x);
      P.hand.splice(P.hand.indexOf(mv.id), 1);
      s.stack.push({ i: s.next++, id: mv.id, d, ctl: p, x, tgt: mv.tgt || null, col: d.col });
      say(s, p, `casts ${d.name}${x ? ' for ' + x : ''}`);
    } else {
      const m = perm(s, mv.i), ab = m.d.ab[mv.n], col = m.anim ? '' : m.d.col;
      pay(s, p, ab.cost, 0, ab.tap ? m.i : undefined);
      if (ab.tap) m.tapped = true;
      if (ab.life) P.life -= ab.life;
      s.stack.push({ i: s.next++, src: m.i, d: m.d, n: mv.n, ctl: p, x: 0, tgt: mv.tgt || null, col });
      say(s, p, `uses ${m.d.name}`);
      if (ab.sac) leave(s, m, 'gy');
      settle(s);
      if (s.over !== null) return s;
    }
    s.passes = 0; s.prio = p; s.pend = null;
    return run(s);
  }

  /* ---------- setup, copying, hiding ---------- */
  function newGame(o) {
    const s = { rng: o.seed | 0, cards: [], pl: [], bf: [], stack: [], q: [], extra: [], atk: [], blk: {}, order: {}, blocked: [], next: 1, turn: 1, active: o.first || 0, step: null, prio: 0, passes: 0, pend: null, over: null, log: [], logn: 0 };
    for (const p of [0, 1]) {
      const lib = [];
      for (const [d, n] of Object.entries(DECKS[o.decks[p]].list)) for (let k = 0; k < n; k++) { lib.push(s.cards.length); s.cards.push({ d, o: p }); }
      s.pl.push({ life: 20, lib, hand: [], gy: [], ex: [], aside: [], pool: { W: 0, U: 0, B: 0, R: 0, C: 0 }, landed: false, siphon: 0, decked: false });
      const P = s.pl[p], deal = () => { shuffle(s, P.lib); P.hand = P.lib.splice(0, 7); };
      deal();
      const lands = P.hand.filter(id => def(s, id).t === 'land').length;
      if (lands === 0 || lands === 7) { P.lib.push(...P.hand); deal(); say(s, p, `had ${lands ? 'all lands' : 'no lands'} and drew a new hand`); }
    }
    say(s, s.active, 'goes first');
    go(s, 'untap');
    return run(s);
  }
  // Card definitions hold functions, so copies share them and copy everything else.
  function clone(s, quiet) {
    const t = Object.assign({}, s);
    t.pl = s.pl.map(P => Object.assign({}, P, { lib: P.lib.slice(), hand: P.hand.slice(), gy: P.gy.slice(), ex: P.ex.slice(), aside: P.aside.slice(), pool: Object.assign({}, P.pool) }));
    t.bf = s.bf.map(m => Object.assign({}, m, { fed: m.fed.slice() }));
    t.stack = s.stack.map(x => Object.assign({}, x));
    t.q = s.q.map(q => Object.assign({}, q)); t.extra = s.extra.slice(); t.atk = s.atk.slice(); t.blk = Object.assign({}, s.blk);
    t.order = Object.assign({}, s.order); t.blocked = s.blocked.slice(); t.cards = s.cards.slice();
    t.pend = s.pend ? Object.assign({}, s.pend) : null;
    t.log = quiet ? null : s.log.slice();
    return t;
  }
  const pack = s => JSON.stringify(s, (k, v) => (k === 'd' && v && v.id && C[v.id] === v ? v.id : v));
  function unpack(j) { const s = JSON.parse(j); for (const m of s.bf) m.d = C[m.d]; for (const x of s.stack) x.d = C[x.d]; return s; }

  const E = { C, DECKS, newGame, act, options, targets, payment, maxX, clone, pack, unpack, attackers, blockers, canBlock, canAttack,
    perm, isCr, isArt, isEnch, has, pow, tou, cmc, mine, def, sources, canTap, same, shuffle, rand,
    draw, gain, discard, discardRandom, hurt, leave, destroy, destroyAll, counter, ask, enter, settle, run };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.Duel = E;
})(typeof self !== 'undefined' ? self : this);
