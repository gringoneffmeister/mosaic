// Card duel rules. Plain JSON state plus card definitions looked up by name; no I/O, no clock, seeded shuffles.
// The state always waits on one decision, s.pend = { p, type, ... }; act(s, p, move) answers it.
//   'act'    { a:'pass' } { a:'land', id } { a:'cast', id, x, tgt|tgts, sac, pitch } { a:'use', i, n, x, tgt|tgts, sac }
//            { a:'mana', i, c } { a:'guide', id } (mana from hand) { a:'gy', id } (from graveyard) { a:'bleed', x } (life into mana)
//   'attack' { a:'attack', ids, bands? }   'block' { a:'block', map:{ blocker: attacker } }   'order' { a:'order', ids }
//   'mull'   { a:'mull', again } (modern rules)   'split' { a:'split', dmg:{ creature: n } } (modern rules, and banding)
//   'choose' { a:'choose', ids } (q.min..q.n of q.opts)   'pay' { a:'pay', yes }   'aim' { a:'aim', tgt }
// newGame({ modern:true }) plays today's rules for everything in this list. Otherwise the 1990s rules are kept: unspent mana burns you, tapped blockers deal no damage, tapped artifacts stop working,
// the first player draws, one free redraw of an all-land or no-land hand, one World and one of each Legend in play.
(function (root) {
  'use strict';
  const { C, DECKS } = typeof module !== 'undefined' && module.exports ? require('./cards.js') : root.DuelCards;
  const COL = ['W', 'U', 'B', 'R', 'G', 'C', 'A']; // C = colorless, A = colorless that only pays for artifacts
  const empty = () => ({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0, A: 0 });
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
  // For explaining what happened: while E.watch is a list, everything lost goes on it with its cause, s.by = [card, controller, 1 if a spell or ability did it].
  const tell = (s, k, more) => { if (E.watch && s.log) E.watch.push(Object.assign({ k, by: s.by || null }, more)); };
  const as = (s, by, f) => { const old = s.by; s.by = by; f(); s.by = old; };
  const whose = m => [m.d.id, m.ctl];
  const def = (s, id) => C[s.cards[id].d];
  const perm = (s, i) => s.bf.find(m => m.i === i);
  const isCr = m => m.d.t === 'creature' || !!m.anim;
  const isArt = m => m.d.t === 'artifact' || !!m.d.art || !!m.anim;
  const isEnch = m => m.d.t === 'enchant' || m.d.t === 'aura';
  const isLand = m => m.d.t === 'land';
  const colOf = m => (m.col !== undefined ? m.col : m.d.col || '');
  const live = (s, id) => s.bf.some(m => m.d.id === id && !(m.d.t === 'artifact' && m.tapped));
  const count = (s, id) => s.bf.reduce((a, m) => a + (m.d.id === id ? 1 : 0), 0);
  function has(s, m, k) { return m.d.kw.includes(k) || (m.kwt.length > 0 && m.kwt.includes(k)) || (k === 'haste' && isCr(m) && live(s, 'openroad')); }
  const cmc = d => [...d.cost].reduce((a, c) => a + (c === 'X' ? 0 : /\d/.test(c) ? +c : 1), 0);
  const landTypes = (s, m) => (!isLand(m) ? '' : !m.d.basic && live(s, 'redmoon') ? 'R' : m.d.lt || '');
  const landsOf = (s, p, t) => s.bf.reduce((a, m) => a + (m.ctl === p && isLand(m) && (!t || landTypes(s, m).includes(t)) ? 1 : 0), 0);
  const mine = (s, p) => s.bf.filter(m => m.ctl === p);
  function stat(s, m, k) { // k 0 = strength, 1 = toughness
    const d = m.d;
    let v = m.set ? m.set[k] : m.anim ? 2 : d.dyn ? d.dyn(E, s, m)[k] : (k ? d.th : d.p) || 0;
    for (const x of s.bf) if (x.d.stat) v += x.d.stat(E, s, x, m)[k];
    v += m.ctr + (k ? m.ct + m.et : m.cp + m.ep);
    if (!k && m.bones) v -= 1;
    return !k && m.p0 ? 0 : v;
  }
  const pow = (s, m) => stat(s, m, 0), tou = (s, m) => stat(s, m, 1);
  const poolSum = P => COL.reduce((a, c) => a + P.pool[c], 0);

  /* ---------- things waiting to happen, in order ---------- */
  // Everything queued while one thing resolves goes ahead of what was already waiting, in the order it was queued.
  const enq = (s, ...ops) => { if (s.by) for (const o of ops) o.by = s.by; s.q.splice(s.ins, 0, ...ops); s.ins += ops.length; };
  const ask = (s, q) => enq(s, { op: 'ask', ask: q });
  const askPay = (s, q) => enq(s, { op: 'ask', ask: Object.assign({ type: 'pay' }, q) });

  /* ---------- moving things ---------- */
  function draw1(s, p) {
    const P = s.pl[p];
    if (!P.lib.length) { P.decked = true; return; }
    const id = P.lib.shift(); P.hand.push(id); P.drawn.push(id);
    for (const m of s.bf.slice()) if (m.d.id === 'baddreams' && m.ctl !== p) hurt(s, m, { k: 'pl', p }, 1);
  }
  function draw(s, p, n, exempt = 0) { // Chains of the Miser replaces every draw but the draw step's first
    if (n <= 0) return;
    const free = count(s, 'miserchains') ? Math.min(n, exempt) : n;
    for (let k = 0; k < free; k++) draw1(s, p);
    if (free) say(s, p, `draws ${free === 1 ? 'a card' : free + ' cards'}`);
    for (let k = free; k < n; k++) enq(s, { op: 'chain', p });
  }
  function gain(s, p, n) { if (n > 0) { s.pl[p].life += n; say(s, p, `gains ${n} life`); } }
  function lose(s, p, n) { if (n > 0) { s.pl[p].life -= n; tell(s, 'life', { p, n }); say(s, p, `loses ${n} life`); } }
  function discard(s, p, id) {
    const P = s.pl[p], k = P.hand.indexOf(id);
    if (k < 0) return;
    P.hand.splice(k, 1);
    (mine(s, p).some(m => m.d.pact) ? P.ex : P.gy).push(id);
    tell(s, 'discard', { p, id, d: s.cards[id].d });
    say(s, p, `discards ${def(s, id).name}`);
  }
  function discardRandom(s, p, n) { for (; n > 0 && s.pl[p].hand.length; n--) discard(s, p, s.pl[p].hand[rand(s, s.pl[p].hand.length)]); }
  function mill(s, p, n) { const P = s.pl[p]; P.gy.push(...P.lib.splice(0, n)); tell(s, 'mill', { p, n }); say(s, p, `loses the top ${n === 1 ? 'card' : n + ' cards'} of the library`); }
  function hurt(s, src, t, n, combat) { // src: a permanent or a stack item
    if (n <= 0) return 0;
    const col = src.sp !== undefined ? src.col : colOf(src);
    if (combat && s.peace) return 0;
    if (src.masked) reveal(s, src);
    const by = [src.d.id, src.ctl, src.sp !== undefined ? 1 : 0], pt = E.watch && s.log && src.i && src.sp === undefined && isCr(src) ? [pow(s, src), tou(s, src)] : null;
    if (t.k === 'pl') {
      const P = s.pl[t.p];
      if (mine(s, t.p).some(m => m.d.id === 'icerift')) return 0;
      if (col.includes('R') && P.ward > 0) { P.ward--; say(s, t.p, 'wards off the damage'); return 0; }
      P.life -= n; tell(s, 'life', { p: t.p, n, by, from: src.i, combat: !!combat, pt, hit: true });
      say(s, t.p, `takes ${n} from ${src.d.name}`);
      if (src.d.hits && src.d.t === 'creature') as(s, by, () => src.d.hits(E, s, src, t.p));
    } else {
      const m = perm(s, t.i);
      if (!m || (m.d.pro && col.includes(m.d.pro))) return 0;
      if (m.masked) reveal(s, m);
      if (m.shield) { const k = Math.min(n, m.shield); m.shield -= k; n -= k; }
      if (m.redir) { const k = Math.min(n, m.redir); m.redir -= k; n -= k; hurt(s, src, { k: 'pl', p: m.ctl }, k); }
      if (n <= 0) return 0;
      m.dmg += n; tell(s, 'dmg', { i: m.i, d: m.d.id, ctl: m.ctl, n, by, combat: !!combat, pt });
      if (src.d.feeds && src.fed) m.fed.push(src.i);
    }
    if (src.fed) for (const a of s.bf) if (a.d.id === 'lifethread' && a.on === src.i) gain(s, a.ctl, n);
    return n;
  }
  function reveal(s, m) { if (!m.masked) return; m.d = C[m.masked]; m.masked = null; say(s, m.ctl, `unmasks ${m.d.name}`); }
  function tap(s, m) {
    if (m.tapped) return;
    m.tapped = true;
    reveal(s, m);
    if (m.d.id === 'brasscity' && landTypes(s, m) !== 'R') hurt(s, m, { k: 'pl', p: m.ctl }, 1);
  }
  function enter(s, id, ctl, more) {
    const d = def(s, id);
    const m = Object.assign({ i: s.next++, id, d, ctl, base: ctl, tapped: !!d.slow, sick: true, dmg: 0, ctr: d.ctr || 0, cp: 0, ct: 0, n: d.n || 0, ep: 0, et: 0, kwt: [], anim: false, fed: [], on: null, bones: null, ash: false }, more);
    s.bf.push(m);
    if (!m.masked) arrive(s, m);
    return m;
  }
  function arrive(s, m) {
    if (m.d.copy) {
      const art = m.d.copy === 'art', opts = s.bf.filter(x => x !== m && !x.d.copy && !x.masked && (art ? isArt(x) && !x.anim : x.d.t === 'creature')).map(x => x.i);
      if (opts.length) ask(s, { p: m.ctl, zone: 'bf', opts, n: 1, why: `What does ${m.d.name} copy?`, op: 'copy', arg: m.i });
    } else if (m.d.arrive) m.d.arrive(E, s, m);
  }
  function token(s, d, p, more) { s.cards.push({ d, o: p, tok: true }); return enter(s, s.cards.length - 1, p, more); }
  function leave(s, m, to) {
    const k = s.bf.indexOf(m);
    if (k < 0) return;
    if (E.watch && s.log) tell(s, 'left', { i: m.i, id: m.id, d: m.d.id, ctl: m.ctl, to: m.ash && to === 'gy' ? 'ex' : to, cr: isCr(m), low: isCr(m) && tou(s, m) <= 0, aura: m.d.t === 'aura' });
    s.bf.splice(k, 1);
    const card = s.cards[m.id], died = isCr(m) && to === 'gy';
    if (to === 'gy' && m.ash) to = 'ex';
    if (!card.tok) { if (to === 'top') s.pl[card.o].lib.unshift(m.id); else s.pl[card.o][to].push(m.id); }
    s.atk = s.atk.filter(i => i !== m.i);
    delete s.blk[m.i];
    if (died) {
      s.died++;
      say(s, m.ctl, `${m.d.name} dies`);
      for (const f of new Set(m.fed)) { const b = perm(s, f); if (b) { b.ctr += b.d.feeds || 1; say(s, b.ctl, `${b.d.name} grows`); } }
    }
    if (m.d.gone) as(s, whose(m), () => m.d.gone(E, s, m, died));
    if (m.d.bones && m.on !== null) { const h = perm(s, m.on); if (h) leave(s, h, 'gy'); }
    if (m.pair) { const h = perm(s, m.pair); if (h) leave(s, h, 'gy'); }
  }
  function destroy(s, i, bury) {
    const m = perm(s, i);
    if (!m) return;
    if (m.regen && !bury && !m.ash && !m.noregen && isCr(m)) { m.regen--; m.dmg = 0; m.tapped = true; s.atk = s.atk.filter(x => x !== i); delete s.blk[i]; say(s, m.ctl, `${m.d.name} regenerates`); return; }
    if (!isCr(m)) say(s, m.ctl, `${m.d.name} is destroyed`);
    leave(s, m, 'gy');
  }
  function destroyAll(s, f, bury) { for (const m of s.bf.filter(f)) if (s.bf.includes(m)) destroy(s, m.i, bury); }
  const done = (s, it, to = 'gy') => { if (it.id !== null) s.pl[s.cards[it.id].o][to].push(it.id); };
  function counter(s, i) {
    const k = s.stack.findIndex(x => x.i === i);
    if (k < 0) return false;
    const [it] = s.stack.splice(k, 1);
    done(s, it);
    tell(s, 'counter', { d: it.d.id, ctl: it.ctl });
    say(s, it.ctl, `${it.d.name} is countered`);
    return true;
  }
  const hold = (s, src, on, kind) => { s.holds = s.holds.filter(h => !(h.src === src.i && h.on === on.i)); s.holds.push({ src: src.i, on: on.i, kind }); };

  /* ---------- after anything happens: control, deaths, loose auras, legends, win or lose ---------- */
  function control(s) {
    if (!s.holds.length && !s.held.length) return false;
    let moved = false;
    const keep = [];
    for (const h of s.holds) {
      const a = perm(s, h.src), b = perm(s, h.on);
      if (a && b && (h.kind === 'aura' ? a.on === b.i : a.tapped && (h.kind !== 'old' || pow(s, b) <= pow(s, a)) && (h.kind !== 'queen' || a.ctl === h.ctl || h.ctl === undefined))) { if (h.kind === 'queen') h.ctl = a.ctl; keep.push(h); } else if (h.kind === 'queen' && b) { s.holds = s.holds.filter(x => x !== h); as(s, ['captivequeen', h.ctl === undefined ? 1 - b.base : h.ctl], () => destroy(s, b.i, true)); return true; }
    }
    s.holds = keep;
    for (const i of new Set(s.held.concat(keep.map(h => h.on)))) {
      const b = perm(s, i); if (!b) continue;
      const h = keep.filter(h => h.on === i).pop(), c = h ? perm(s, h.src).ctl : b.base;
      if (b.ctl !== c) { tell(s, 'steal', { i, d: b.d.id, from: b.ctl, to: c, by: h ? whose(perm(s, h.src)) : null }); b.ctl = c; b.sick = true; s.atk = s.atk.filter(x => x !== i); delete s.blk[i]; moved = true; }
    }
    s.held = keep.map(h => h.on);
    return moved;
  }
  function settle(s) {
    const copying = s.q.some(q => q.ask && q.ask.op === 'copy') || (s.pend && s.pend.op === 'copy');
    for (let again = true, n = 0; again && n < 50; n++) {
      again = control(s);
      for (const m of s.bf.filter(isCr)) {
        if (copying && m.d.copy) continue;
        const t = tou(s, m);
        if (t <= 0) { leave(s, m, 'gy'); again = true; } else if (m.dmg >= t) { destroy(s, m.i); again = true; }
      }
      for (const a of s.bf.filter(m => m.d.t === 'aura')) {
        const h = a.on === null ? null : perm(s, a.on);
        if (!h || !isCr(h) || (h.d.pro && colOf(a).includes(h.d.pro))) { leave(s, a, 'gy'); again = true; }
      }
      if (s.modern) { // one of each per player, and they choose which stays
        for (const m of s.bf.filter(m => m.d.legend)) {
          const twins = s.bf.filter(x => x.d === m.d && x.ctl === m.ctl);
          if (twins.length > 1 && twins[0] === m && !s.q.some(q => q.ask && q.ask.op === 'legend' && q.ask.p === m.ctl && q.ask.arg === m.d.id)) ask(s, { p: m.ctl, zone: 'bf', opts: twins.map(x => x.i), n: 1, why: `You can only have one ${m.d.name}. Which one stays?`, op: 'legend', arg: m.d.id });
        }
      } else for (const m of s.bf.filter(m => m.d.legend)) if (s.bf.some(x => x.d === m.d && x.i < m.i)) { say(s, m.ctl, `${m.d.name}: only one can be in play`); as(s, whose(s.bf.find(x => x.d === m.d && x.i < m.i)), () => leave(s, m, 'gy')); again = true; }
      const w = s.bf.filter(m => m.d.world);
      for (const m of w.slice(0, -1)) { as(s, whose(w[w.length - 1]), () => leave(s, m, 'gy')); again = true; }
      for (const m of s.bf.filter(m => m.d.keep)) if (!m.d.keep(E, s, m)) { as(s, whose(m), () => leave(s, m, 'gy')); again = true; }
    }
    const out = s.pl.map(P => P.life <= 0 || P.decked);
    if (s.over === null && (out[0] || out[1])) { s.over = out[0] && out[1] ? 'draw' : out[0] ? 1 : 0; s.pend = null; s.q = []; }
  }

  /* ---------- targets ---------- */
  // Every legal target for a card or ability, as { k:'bf'|'st'|'pl'|'gy', i|p|id }. from: { col, aura, src }
  function targets(s, p, spec, from = {}) {
    if (typeof from === 'string') from = { col: from };
    const col = from.col || '';
    const free = m => !(m.d.pro && isCr(m) && col.includes(m.d.pro)) && !(isCr(m) && has(s, m, 'shroud') && !(m.open && m.ctl === p)) && !(from.aura && m.d.noaura);
    const bf = f => s.bf.filter(m => f(m) && free(m)).map(m => ({ k: 'bf', i: m.i }));
    const st = f => s.stack.filter(x => x.sp && f(x)).map(x => ({ k: 'st', i: x.i }));
    const gy = (q, f) => s.pl[q].gy.filter(id => f(def(s, id))).map(id => ({ k: 'gy', id }));
    const pls = [{ k: 'pl', p: 1 - p }, { k: 'pl', p }];
    if (spec.startsWith('hate:')) { const c = spec[5]; return st(x => x.col.includes(c)).concat(bf(m => colOf(m).includes(c))); }
    if (spec.startsWith('sub:')) { const c = spec.slice(4).split(','); return bf(m => isCr(m) && c.includes(m.d.sub) && m.i !== from.src); }
    switch (spec) {
      case 'any': return pls.concat(bf(isCr));
      case 'player': return pls;
      case 'creature': return bf(isCr);
      case 'othercr': return bf(m => isCr(m) && m.i !== from.src);
      case 'commoner': return bf(m => isCr(m) && !m.d.legend);
      case 'weaker': { const me = perm(s, from.src); return bf(m => isCr(m) && m.i !== from.src && pow(s, m) <= (me ? pow(s, me) : 0)); }
      case 'plaincr': return bf(m => isCr(m) && !isArt(m));
      case 'tapped': return bf(m => isCr(m) && m.tapped);
      case 'tapblock': return bf(m => isCr(m) && (m.tapped || s.blk[m.i] !== undefined));
      case 'flier': return bf(m => isCr(m) && has(s, m, 'fly'));
      case 'attacker': return bf(m => s.atk.includes(m.i));
      case 'raider': return bf(m => s.atk.includes(m.i) && !colOf(m).includes('W'));
      case 'dread': return bf(m => isCr(m) && !isArt(m) && !colOf(m).includes('B'));
      case 'land': return bf(isLand);
      case 'artifact': return bf(isArt);
      case 'artland': return bf(m => isArt(m) || isLand(m));
      case 'artench': return bf(m => isArt(m) || isEnch(m));
      case 'tappable': return bf(m => isCr(m) || isArt(m) || isLand(m));
      case 'legcr': return bf(m => isCr(m) && m.d.legend);
      case 'loose': return bf(m => !s.bf.some(a => a.on === m.i));
      case 'anyperm': return s.bf.filter(m => m.i !== from.src).map(m => ({ k: 'bf', i: m.i }));
      case 'forge': return bf(m => m.anim);
      case 'spell': return st(() => true);
      case 'quickslow': return st(x => x.d.t === 'instant' || x.d.t === 'sorcery');
      case 'grave': return gy(0, d => d.t === 'creature').concat(gy(1, d => d.t === 'creature'));
      case 'mygy': return gy(p, () => true);
      case 'mygyart': return gy(p, d => d.t === 'artifact' || d.art);
    }
    return fail('unknown target ' + spec);
  }
  const same = (a, b) => a && b && a.k === b.k && a.i === b.i && a.p === b.p && a.id === b.id;
  const sacrificable = (s, p, what, self) => mine(s, p).filter(m => m.i !== self && (what === 'land' ? isLand(m) : what === 'creature' ? isCr(m) : what === 'artifact' ? isArt(m) : what === 'goblin' ? m.d.sub === 'Goblin' : landTypes(s, m).includes(what)));

  /* ---------- mana ---------- */
  const canTap = (s, m) => !m.tapped && !(isCr(m) && m.sick && !has(s, m, 'haste'));
  const manaOf = (s, m) => (isLand(m) && !m.d.basic && live(s, 'redmoon') ? 'R' : m.d.mana || '');
  function yields(s, m, c) { // what tapping m for color c gives
    const y = empty(), land = isLand(m);
    y[c === 'C' && m.d.only ? 'A' : c] += land && manaOf(s, m) !== m.d.mana ? 1 : m.d.amtf ? m.d.amtf(E, s, m) : m.d.amt || 1;
    if (land) { if (s.tide && landTypes(s, m).includes('U')) y.U += s.tide; const f = count(s, 'manaflood'); if (f) y[c] += f; }
    return y;
  }
  const sources = (s, p) => mine(s, p).filter(m => manaOf(s, m) && canTap(s, m));
  // Which permanents to tap for a cost, spending floating mana first. Never uses one-shot sources on its own. null = can't.
  // o: { skip: not this permanent, art: may use artifact-only mana, bx: X must be black, more: extra colorless }
  function payment(s, p, cost, x = 0, o = {}) {
    const n = empty(); let any = o.more || 0;
    for (const c of cost) if (/\d/.test(c)) any += +c; else if (c === 'X') { if (o.bx) n.B += x; else any += x; } else n[c]++;
    const pool = Object.assign({}, s.pl[p].pool), use = o.art ? COL : COL.slice(0, 6);
    const total = P => use.reduce((a, c) => a + P[c], 0), want = any + 'WUBRG'.split('').reduce((a, c) => a + n[c], 0);
    const short = P => [...'WUBRG'].find(c => P[c] < n[c]);
    let taps = [];
    if (short(pool) || total(pool) < want) {
      const src = sources(s, p).filter(m => !m.d.once && m.i !== o.skip && (o.art || !m.d.only));
      const used = new Set();
      const add = (P, y, k) => { for (const c of COL) P[c] += k * y[c]; };
      let budget = 400;
      const colored = () => { // least flexible source first, backing up if that strands another color
        const c = short(pool);
        if (!c) return true;
        const seen = new Set();
        for (const m of src.filter(m => !used.has(m.i) && manaOf(s, m).includes(c)).sort((a, b) => manaOf(s, a).length - manaOf(s, b).length || (a.anim ? 1 : 0) - (b.anim ? 1 : 0))) {
          if (seen.has(m.d.id) || --budget < 0) continue;
          seen.add(m.d.id);
          const y = yields(s, m, c);
          used.add(m.i); taps.push([m.i, c]); add(pool, y, 1);
          if (colored()) return true;
          used.delete(m.i); taps.pop(); add(pool, y, -1);
        }
        return false;
      };
      if (!colored()) return null;
      while (total(pool) < want) {
        const left = src.filter(m => !used.has(m.i)), gap = want - total(pool);
        if (!left.length) return null;
        const many = c => left.filter(m => manaOf(s, m).includes(c)).length;
        const rate = m => { const k = manaOf(s, m), y = yields(s, m, k[0]), a = COL.reduce((t, c) => t + y[c], 0);
          return (a > gap ? 50 : a > 1 ? -10 : 0) + (k === 'C' ? (m.d.ab ? 8 : 0) : 5 - Math.min(4, many(k[0])) + (k.length > 1 ? 3 : 0)) + (isCr(m) ? 12 : 0) + (m.d.pain || m.d.id === 'brasscity' ? 9 : 0); };
        let best = left[0], r = Infinity;
        for (const m of left) { const v = rate(m); if (v < r) { r = v; best = m; } }
        const c = manaOf(s, best)[0];
        used.add(best.i); taps.push([best.i, c]); add(pool, yields(s, best, c), 1);
      }
    }
    const spend = empty();
    for (const c of 'WUBRG') spend[c] = n[c];
    for (const c of (o.art ? 'ACWUBRG' : 'CWUBRG')) { const k = Math.min(any, pool[c] - spend[c]); any -= k; spend[c] += k; }
    return { taps, spend };
  }
  function tapFor(s, p, m, c) {
    if (!manaOf(s, m).includes(c)) fail('wrong color');
    const y = yields(s, m, c);
    if (m.d.pain && c !== 'C' && manaOf(s, m) === m.d.mana) hurt(s, m, { k: 'pl', p }, 1);
    tap(s, m);
    for (const k of COL) s.pl[p].pool[k] += y[k];
    if (m.d.once) { say(s, p, `uses ${m.d.name}`); if (m.d.dump) for (const id of s.pl[p].hand.slice()) discard(s, p, id); leave(s, m, 'gy'); }
  }
  function pay(s, p, cost, x, o) {
    const r = payment(s, p, cost, x, o) || fail('not enough mana');
    for (const [i, c] of r.taps) tapFor(s, p, perm(s, i), c);
    for (const c of COL) s.pl[p].pool[c] -= r.spend[c];
  }
  function maxX(s, p, cost, o) { const k = (cost.match(/X/g) || []).length; let x = 0; while (x < 40 && payment(s, p, cost, x + 1, o)) x++; return k ? x : 0; }
  function burn(s) { // end of a phase; under modern rules the mana is only lost
    for (const p of [0, 1]) {
      const P = s.pl[p], n = poolSum(P);
      if (n && s.modern) P.pool = empty(); else if (n) { P.pool = empty(); P.life -= n; say(s, p, `takes ${n} mana burn`); }
    }
    settle(s);
  }

  /* ---------- what a player may do right now ---------- */
  const sorceryTime = (s, p) => p === s.active && !s.stack.length && (s.step === 'main1' || s.step === 'main2');
  const how = d => ({ art: d.t === 'artifact' || !!d.art, bx: !!d.bx });
  // Targets, X, multiple targets, sacrifices: shared by spells and abilities. Returns false if it can't be done.
  function shape(s, p, o, d, cost, from, pays) {
    if (d.sacT) { o.sacs = sacrificable(s, p, d.sacT, d.tap ? from.src : undefined).map(m => m.i); if (!o.sacs.length) return false; }
    if (d.tgt) { o.targets = targets(s, p, d.tgt, from); if (o.targets.length < (d.multi ? Math.max(1, d.multi[0]) : 1)) return false; }
    if (d.multi) { o.multi = [Math.max(1, d.multi[0]), Math.min(d.multi[1], o.targets.length)]; if (d.per !== undefined) { let k = 0; while (k < o.multi[1] && payment(s, p, cost, cost.includes('X') ? 1 : 0, Object.assign({ more: Math.max(0, k + 1 - d.per) }, pays))) k++; o.multi[1] = k; if (k < o.multi[0]) return false; } }
    if (cost.includes('X')) { o.maxX = maxX(s, p, cost, pays); if (!o.maxX && !d.zero) return false; o.minX = d.zero ? 0 : 1; }
    return true;
  }
  function options(s, p) {
    const out = [], P = s.pl[p];
    if (s.over !== null || !s.pend || s.pend.p !== p || s.pend.type !== 'act') return out;
    const slow = sorceryTime(s, p), fast = mine(s, p).some(m => m.d.id === 'breakneck');
    for (const id of P.hand) {
      const d = def(s, id);
      if (d.guide) out.push({ a: 'guide', id });
      if (d.t === 'land') { if (slow && (!P.lands || fast)) out.push({ a: 'land', id }); continue; }
      if (d.t !== 'instant' && !slow) continue;
      if (d.ok && !d.ok(s, p)) continue;
      const from = { col: d.col, aura: d.t === 'aura' }, ways = how(d);
      if (payment(s, p, d.cost, 0, ways)) { const o = { a: 'cast', id }; if (shape(s, p, o, d, d.cost, from, ways)) out.push(o); }
      if (d.pitch && P.life > 1) { const pit = P.hand.filter(x => x !== id && def(s, x).col.includes(d.pitch)); if (pit.length) { const o = { a: 'cast', id, pitches: pit }; if (shape(s, p, o, d, '', from, ways)) out.push(o); } }
    }
    for (const m of mine(s, p)) (m.d.ab || []).forEach((ab, n) => {
      if (ab.tap && !canTap(s, m)) return;
      if (isLand(m) && manaOf(s, m) !== (m.d.mana || '')) return; // Red Moon
      if (ab.ok && !ab.ok(s, p, m, E)) return;
      if (ab.life && P.life < ab.life) return;
      if (ab.use && m[ab.use] < 1) return;
      if (ab.dis && !P.hand.length) return;
      const pays = { skip: ab.tap ? m.i : undefined };
      if (!payment(s, p, ab.cost, 0, pays)) return;
      const o = { a: 'use', i: m.i, n };
      if (shape(s, p, o, ab, ab.cost, { col: colOf(m), src: m.i }, pays)) out.push(o);
    });
    for (const id of P.gy) { const d = def(s, id); if (d.back && s.step === 'upkeep' && s.active === p && payment(s, p, d.back, 0)) out.push({ a: 'gy', id }); }
    for (const m of sources(s, p)) out.push({ a: 'mana', i: m.i });
    if (P.bleed && P.life > 1) out.push({ a: 'bleed', maxX: P.life - 1, minX: 1 });
    return out;
  }

  /* ---------- combat ---------- */
  const canAttack = (s, m) => isCr(m) && !m.tapped && (!m.sick || has(s, m, 'haste')) && (has(s, m, 'fly') || !count(s, 'longditch')) && !s.bf.some(x => x.d.id === 'icerift' && x.ctl === m.ctl);
  const attackers = s => mine(s, s.active).filter(m => canAttack(s, m));
  const walks = (s, a) => (a.d.walk || '') + (a.fw ? 'G' : '') + (a.d.sub === 'Goblin' && s.bf.some(x => x.d.id === 'goblinchief' && x !== a) ? 'R' : '');
  function canBlock(s, b, a) {
    if (!isCr(b) || b.tapped || (has(s, a, 'fly') && !has(s, b, 'fly')) || (a.d.pro && colOf(b).includes(a.d.pro))) return false;
    for (const t of walks(s, a)) if (landsOf(s, b.ctl, t)) return false;
    return true;
  }
  const blockers = s => mine(s, 1 - s.active).filter(b => s.atk.some(i => canBlock(s, b, perm(s, i))));
  // Bands: attackers grouped with s.bands are blocked together. Whoever has a banding creature in the fight shares out the damage aimed at their side.
  const bandOf = (s, i) => (s.bands || []).find(b => b.includes(i)) || [i];
  const against = (s, i) => { const b = bandOf(s, i); return Object.keys(s.blk).filter(k => b.includes(s.blk[k])).map(Number); }; // who blocks this attacker
  const facing = (s, k) => bandOf(s, s.blk[k]).filter(i => s.atk.includes(i) && !perm(s, i).calm); // who this blocker fights
  const banding = (s, l) => l.some(i => has(s, perm(s, i), 'band'));
  const okBands = (s, ids, bands) => Array.isArray(bands) && bands.every(b => Array.isArray(b) && b.length > 1 && b.every(i => ids.includes(i)) && b.filter(i => !has(s, perm(s, i), 'band')).length < 2) && new Set(bands.flat()).size === bands.flat().length;
  const lethal = (s, i) => { const b = perm(s, i); return Math.max(0, tou(s, b) - b.dmg); };
  function deal(s, q) { // a sensible split
    const out = {}; let n = q.n, last;
    if (q.own) { // damage to my own creatures: soak it without losing any, or else lose the least
      const src = perm(s, q.atk), safe = q.opts.find(i => { const d = perm(s, i).d; return d.pro && colOf(src).includes(d.pro); }), room = {};
      for (const i of q.opts) { out[i] = 0; room[i] = lethal(s, i) - 1 - Object.values(s.split || {}).reduce((a, d) => a + (d[i] || 0), 0); }
      if (safe !== undefined) { out[safe] = n; return out; }
      const l = q.opts.slice().sort((a, b) => room[b] - room[a]), all = l.reduce((a, i) => a + Math.max(0, room[i]), 0);
      if (all >= n) { for (const i of l) { const g = Math.min(n, Math.max(0, room[i])); out[i] = g; n -= g; } return out; }
      const doomed = l.find(i => room[i] < 0);
      out[doomed !== undefined ? doomed : l.sort((a, b) => cmc(perm(s, a).d) - cmc(perm(s, b).d) || pow(s, perm(s, a)) - pow(s, perm(s, b)))[0]] = n;
      return out;
    }
    for (const i of q.opts.slice().sort((a, b) => lethal(s, a) - lethal(s, b))) { out[i] = Math.min(n, lethal(s, i)); n -= out[i]; last = i; } // kill the easiest first
    if (n && !q.over) out[last] += n;
    return out;
  }
  const fairSplit = (s, q, d) => { const v = q.opts.map(i => d[i]), sum = v.reduce((a, n) => a + n, 0); return Object.keys(d).length === q.opts.length && v.every(n => Number.isInteger(n) && n >= 0) && (sum === q.n || (q.over && sum < q.n && q.opts.every(i => d[i] >= lethal(s, i)))); };
  // Who strikes in the first round. Under modern rules nobody who already struck strikes again, and nobody who didn't is left out.
  const early = s => (s.gap ? m => s.struck.includes(m.i) : m => has(s, m, 'first'));
  function strike(s, first) {
    const hits = [], fs = early(s), cut = s.split || {}, you = { k: 'pl', p: 1 - s.active };
    for (const i of s.atk) {
      const a = perm(s, i), now = against(s, i), ids = (s.order[i] || now).filter(b => now.includes(b)), bl = ids.map(b => perm(s, b)), over = has(s, a, 'trample') && !banding(s, ids);
      if (fs(a) === first && !a.calm) {
        let n = Math.max(0, pow(s, a));
        if (!s.blocked.includes(i)) hits.push([a, you, n]);
        else {
          bl.forEach((b, k) => { const g = cut[i] ? cut[i][b.i] || 0 : k === bl.length - 1 && !over ? n : Math.min(n, lethal(s, b.i)); hits.push([a, { k: 'bf', i: b.i }, g]); n -= g; });
          if (over && n) hits.push([a, you, n]);
        }
      }
      for (const b of bl) {
        const f = facing(s, b.i), n = Math.max(0, pow(s, b));
        if (fs(b) !== first || (b.tapped && !s.modern) || f[0] !== i) continue; // each blocker strikes once, even against a whole band
        for (const x of f) { const g = f.length < 2 ? n : cut[b.i] ? cut[b.i][x] || 0 : x === i ? n : 0; if (g || f.length < 2) hits.push([b, { k: 'bf', i: x }, g]); }
      }
    }
    for (const [src, t, n] of hits) hurt(s, src, t, n, true);
    settle(s);
  }
  function afterFight(s) { // things that happen when combat ends
    for (const i of s.stone) as(s, (s.sby || {})[i] || null, () => destroy(s, i));
    for (const i of s.hour) { const m = perm(s, i); if (m) { const c = m.ctl; as(s, whose(m), () => leave(s, m, 'gy')); hurt(s, m, { k: 'pl', p: c }, 5); } }
    s.atk = []; s.blk = {}; s.order = {}; s.blocked = []; s.bands = []; s.stone = []; s.hour = [];
  }

  /* ---------- the turn ---------- */
  const NEXT = { untap: 'upkeep', upkeep: 'draw', draw: 'main1', main1: 'attack', attack: 'block', block: 'damage', damage: 'main2', main2: 'end', end: 'cleanup' };
  const COMBAT = ['attack', 'block', 'damage'];
  function go(s, step) {
    const was = s.step;
    s.step = step; s.ins = 0; s.by = null;
    if (COMBAT.includes(was) && !COMBAT.includes(step)) afterFight(s);
    if (was && (s.modern || !(COMBAT.includes(was) && COMBAT.includes(step)))) { burn(s); if (s.over !== null) return; }
    s.passes = 0; s.prio = s.active;
    const p = s.active, A = s.pl[p];
    switch (step) {
      case 'untap': {
        const stuck = count(s, 'heldbreath') > 0, stone = live(s, 'winterstone'), wait = [];
        for (const m of mine(s, p)) {
          m.sick = false; m.rested = !m.tapped;
          const h = !stuck && m.tapped && !m.d.stay && s.holds.find(h => h.src === m.i && h.kind !== 'aura');
          if (h) askPay(s, { p, cost: '', why: `Keep ${m.d.name} tapped, and keep ${perm(s, h.on).d.name}?`, op: 'letgo', arg: m.i, who: m.i }); // you may let the captive go
          if (stuck || !m.tapped || m.d.stay || s.holds.some(h => h.src === m.i && h.kind !== 'aura')) continue;
          if (stone && isLand(m)) wait.push(m.i); else m.tapped = false;
        }
        for (const m of s.bf) if (m.fw && m.fwby === p) m.fw = false;
        A.lands = 0;
        if (wait.length === 1) perm(s, wait[0]).tapped = false;
        else if (wait.length) ask(s, { p, zone: 'bf', opts: wait, n: 1, why: 'Winter Stone: untap one land.', op: 'untap' });
        enq(s, { op: 'step', step: 'upkeep' });
        break;
      }
      case 'upkeep':
        for (const l of s.later.slice()) if (l.any || l.p === p) { if (--l.n > 0) continue; s.later.splice(s.later.indexOf(l), 1); as(s, l.by || null, () => LATER[l.op](s, l)); }
        for (const m of s.bf.slice()) if (m.d.upkeep && s.bf.includes(m) && (s.modern || !(m.d.t === 'artifact' && m.tapped && !m.d.awake))) as(s, whose(m), () => m.d.upkeep(E, s, m));
        for (const m of mine(s, p)) if (m.shift) { const opts = s.bf.filter(x => x !== m && x.d.t === 'creature' && !x.masked && x.d !== m.d && !x.d.copy).map(x => x.i); if (opts.length) ask(s, { p, zone: 'bf', opts, n: 1, min: 0, why: 'Many-Faced One: become a copy of something else?', op: 'copy', arg: m.i }); }
        break;
      case 'draw': {
        if (s.modern && s.turn === 1) break; // whoever goes first skips this
        const wells = s.bf.filter(m => m.d.id === 'endlesswell' && !m.tapped).length, pact = mine(s, p).some(m => m.d.pact);
        if (!pact) { draw(s, p, 1 + wells, 1); for (const m of mine(s, p)) if (m.d.id === 'whisperingshelves') askPay(s, { p, cost: '', why: 'Whispering Shelves: draw two extra cards? You then put back two, or pay 4 life for each you keep.', op: 'shelves' }); }
        break;
      }
      case 'main1': case 'main2':
        if (A.siphon) { A.pool.C += A.siphon; say(s, p, `gets ${A.siphon} siphoned mana`); A.siphon = 0; }
        break;
      case 'attack':
        if (!attackers(s).length) return go(s, 'main2');
        s.pend = { p, type: 'attack' };
        return;
      case 'block':
        if (!s.atk.length) return go(s, 'main2');
        if (blockers(s).length) s.pend = { p: 1 - p, type: 'block' };
        break;
      case 'damage':
        s.struck = []; s.gap = false; enq(s, { op: 'hit', first: true }); if (!s.modern) enq(s, { op: 'hit', first: false });
        break;
      case 'end':
        for (const m of s.bf.slice()) if (s.bf.includes(m)) {
          as(s, m.rage && m.fought ? ['redrage', m.ctl] : whose(m), () => { if (m.d.fades || (m.rage && m.fought)) leave(s, m, 'gy'); else if (m.brief) leave(s, m, 'ex'); else if (m.d.end) m.d.end(E, s, m); });
        }
        if (A.aside.length) { say(s, p, `picks up ${A.aside.length} set-aside card${A.aside.length > 1 ? 's' : ''}`); A.hand.push(...A.aside); A.aside = []; }
        break;
      case 'cleanup': {
        for (const m of s.bf.slice()) if (m.d.sweep && s.bf.includes(m)) m.d.sweep(E, s, m);
        const over = A.hand.length - 7;
        if (over > 0) ask(s, { p, zone: 'hand', opts: A.hand.slice(), n: over, why: `Discard down to seven cards.`, op: 'discard' });
        s.q.push({ op: 'newturn' });
        break;
      }
    }
    settle(s);
  }
  function resolve(s) {
    const it = s.stack.pop(), d = it.d, ab = it.sp ? null : d.ab[it.n], spec = it.sp ? d.tgt : ab.tgt;
    s.ins = 0; s.by = [d.id, it.ctl, 1]; tell(s, 'did', { sp: it.sp });
    if (spec) {
      const ok = targets(s, it.ctl, spec, { col: it.col, aura: d.t === 'aura', src: it.src });
      if (it.tgts) { it.tgts = it.tgts.filter(t => ok.some(o => same(o, t))); it.tgt = it.tgts[0]; }
      if (!it.tgt || !ok.some(t => same(t, it.tgt))) { say(s, it.ctl, `${d.name} has no target left`); if (it.sp) done(s, it); return; }
    }
    if (!it.sp) return ab.fx(E, s, it);
    say(s, it.ctl, `${d.name} resolves`);
    if (d.t === 'instant' || d.t === 'sorcery') { d.fx(E, s, it); done(s, it, d.vanish ? 'ex' : 'gy'); return; }
    const m = enter(s, it.id, it.ctl, d.t === 'aura' && !d.bones ? { on: it.tgt.i } : undefined);
    if (d.steals) hold(s, m, perm(s, it.tgt.i), 'aura');
    if (d.bones) {
      const own = s.cards[it.tgt.id].o, gy = s.pl[own].gy;
      gy.splice(gy.indexOf(it.tgt.id), 1);
      m.on = s.next; // the next permanent to arrive
      enter(s, it.tgt.id, it.ctl, { bones: m.i });
    }
  }
  function push(s, it) { // put a spell on the stack and let things react to it
    s.stack.push(it);
    if (it.col.includes('B')) for (const m of s.bf) if (m.d.id === 'swampregent') gain(s, m.ctl, 1);
    if (it.id !== null && count(s, 'muffling')) askPay(s, { p: it.ctl, cost: '3', why: `The Muffling: pay 3, or ${it.d.name} is countered.`, op: 'orcounter', arg: it.i });
  }
  const LATER = {
    draw: (s, l) => { if (!l.may) return draw(s, l.p, l.k); for (let k = 0; k < l.k; k++) askPay(s, { p: l.p, cost: '', why: `Kind Refusal: draw a card? (${k + 1} of ${l.k})`, op: 'maydraw' }); },
    night: (s, l) => { if (l.id !== null) { const P = s.pl[s.cards[l.id].o]; P.ex.splice(P.ex.indexOf(l.id), 1); P.gy.push(l.id); } say(s, l.p, 'Night of Return resolves'); for (const p of [0, 1]) for (const id of s.pl[p].gy.filter(id => def(s, id).t === 'creature')) { s.pl[p].gy.splice(s.pl[p].gy.indexOf(id), 1); enter(s, id, p); } },
  };
  const OPS = {
    ask: (s, q) => {
      const a = q.ask; if (q.by) a.by = q.by;
      if (a.type === 'pay') { if (a.who !== undefined && !perm(s, a.who)) return; if ((a.life && s.pl[a.p].life < a.life) || (a.cost && !payment(s, a.p, a.cost, a.x || 0))) return PAID[a.op](s, a, false); }
      if (a.late) { a.opts = s.pl[a.p].hand.slice(); a.n = Math.min(a.n, a.opts.length); }
      // Things may have moved since the question was queued.
      if (a.zone === 'bf' && a.opts) { a.opts = a.opts.filter(i => perm(s, i)); a.n = Math.min(a.n, a.opts.length); }
      if (a.op === 'legend') { a.opts = a.opts.filter(i => perm(s, i).ctl === a.p && perm(s, i).d.id === a.arg); if (a.opts.length < 2) return; }
      if (a.zone === 'hand') { a.opts = a.opts.filter(id => s.pl[a.p].hand.includes(id)); a.n = Math.min(a.n, a.opts.length); }
      if (['tutor', 'totop', 'fetch'].includes(a.op)) { a.opts = a.opts.filter(id => s.pl[a.p].lib.includes(id)); a.n = Math.min(a.n, a.opts.length); }
      if (a.type === 'aim') { a.targets = a.targets.filter(t => (t.k === 'bf' ? perm(s, t.i) : t.k === 'st' ? s.stack.some(x => x.i === t.i) : true)); if (!a.targets.length) return; } else if (a.type !== 'pay' && !a.opts.length) { if (['toll', 'recast', 'pit', 'feed12'].includes(a.op)) ANSWER[a.op](s, a, []); return; }
      s.pend = Object.assign({ type: 'choose' }, a);
    },
    step: (s, q) => go(s, q.step),
    mull: (s, q) => { s.pend = { p: q.p, type: 'mull', n: q.n, why: 'Keep this hand?' }; },
    nogap: s => { s.gap = false; },
    hit: (s, q) => { // combat damage: ask how to share it out where someone has the choice, then everyone strikes at once
      const fs = early(s);
      for (const i of s.atk) {
        const a = perm(s, i), opts = against(s, i), n = pow(s, a), own = banding(s, opts);
        if (fs(a) !== q.first || a.calm || n < 1 || opts.length < 2 || !(own || s.modern) || (s.split && s.split[i])) continue;
        s.q.unshift(q);
        s.pend = { p: own ? 1 - s.active : s.active, type: 'split', atk: i, opts, n, own, over: !own && has(s, a, 'trample'), why: own ? `${a.d.name} deals ${n} damage. Your band decides who takes it.` : `${a.d.name} deals ${n} damage. Split it as you like.` };
        return;
      }
      for (const k of Object.keys(s.blk).map(Number)) {
        const b = perm(s, k), opts = facing(s, k), n = pow(s, b), own = banding(s, opts);
        if (fs(b) !== q.first || (b.tapped && !s.modern) || n < 1 || opts.length < 2 || (s.split && s.split[k])) continue;
        s.q.unshift(q);
        s.pend = { p: own ? s.active : 1 - s.active, type: 'split', atk: k, opts, n, own, over: false, why: own ? `${b.d.name} deals ${n} damage. Your band decides who takes it.` : `${b.d.name} deals ${n} damage. Split it as you like.` };
        return;
      }
      const quick = q.first ? s.atk.concat(Object.keys(s.blk).map(Number)).filter(i => fs(perm(s, i))) : [];
      if (!q.first || quick.length) strike(s, q.first);
      s.split = null;
      if (q.first && s.modern) { s.struck = quick; if (quick.length) s.gap = true; else enq(s, { op: 'hit', first: false }); } // modern: time to respond between the two
    },
    chain: (s, q) => { const c = s.bf.find(m => m.d.id === 'miserchains'); if (c) s.by = whose(c); const P = s.pl[q.p]; if (!P.hand.length) return mill(s, q.p, 1); ask(s, { p: q.p, zone: 'hand', late: true, n: 1, why: 'Chains of the Miser: discard a card before you draw.', op: 'discard' }); enq(s, { op: 'draw1', p: q.p }); },
    draw1: (s, q) => { draw1(s, q.p); say(s, q.p, 'draws a card'); },
    shelf: (s, q) => { const P = s.pl[q.p], opts = [...new Set(P.drawn)].filter(id => P.hand.includes(id)); ask(s, { p: q.p, zone: 'hand', opts, n: Math.min(2, opts.length), why: 'Whispering Shelves: pick two of the cards you drew. Each goes back, unless you pay 4 life for it.', op: 'shelf' }); },
    trail: (s, q) => { const opts = s.pl[q.p].hand.filter(id => !['instant', 'sorcery', 'aura'].includes(def(s, id).t)); if (!opts.length) { if (q.no < 1) enq(s, { op: 'trail', p: 1 - q.p, no: q.no + 1 }); return; } ask(s, { p: q.p, zone: 'hand', opts, n: 1, min: 0, why: 'Everybody In: put a card into play, or stop.', op: 'evin', no: q.no }); },
    deep: (s, q) => { const P = s.pl[q.p]; askPay(s, { p: q.p, life: 1, cost: '', show: P.lib.slice(0, 5), why: 'Deep Reading: pay 1 life to put these on the bottom and see the next five? Otherwise these go on top.', op: 'deep' }); },
    vigil: (s, q) => { const opts = mine(s, q.p).filter(m => isCr(m) && !isArt(m) && !has(s, m, 'shroud') && !(m.d.pro === 'B')).map(m => m.i); if (opts.length) ask(s, { p: q.p, zone: 'bf', opts, n: 1, why: 'The Hungry Dark: which of your creatures does it take?', op: 'swallow' }); },
    newturn: s => {
      for (const m of s.bf) { m.dmg = 0; m.ep = 0; m.et = 0; m.anim = false; m.fed = []; m.ash = m.noregen = false; m.kwt = []; m.set = null; m.p0 = m.calm = m.rage = m.fought = m.open = false; m.regen = m.shield = m.redir = 0; }
      burn(s);
      if (s.over !== null) return;
      s.active = s.extra.length ? s.extra.pop() : 1 - s.active;
      s.turn++; s.step = null; s.died = 0; s.tide = 0; s.peace = false;
      for (const P of s.pl) { P.drawn = []; P.bleed = false; P.ward = 0; }
      say(s, s.active, 'starts a turn');
      go(s, 'untap');
    },
    even: (s, q) => { // The Great Scales
      const have = p => (q.what === 'hand' ? s.pl[p].hand.slice() : mine(s, p).filter(m => (q.what === 'land' ? isLand(m) : isCr(m))).map(m => m.i));
      const a = have(0), b = have(1), n = Math.abs(a.length - b.length);
      if (!n) return;
      const p = a.length > b.length ? 0 : 1;
      ask(s, { p, zone: q.what === 'hand' ? 'hand' : 'bf', opts: p ? b : a, n, why: q.what === 'hand' ? `The Great Scales: discard ${n}.` : `The Great Scales: sacrifice ${n} ${q.what}${n > 1 ? 's' : ''}.`, op: q.what === 'hand' ? 'discard' : 'sacrifice' });
    },
  };
  const fromLib = (s, p, id) => { const P = s.pl[p]; P.lib.splice(P.lib.indexOf(id), 1); return id; };
  const gone = (s, i) => { const m = perm(s, i); if (m) leave(s, m, 'gy'); };
  // Answers to 'choose'
  const ANSWER = {
    discard: (s, q, ids) => ids.forEach(id => discard(s, q.p, id)),
    sacrifice: (s, q, ids) => ids.forEach(i => gone(s, i)),
    swallow: (s, q, ids) => ids.forEach(i => destroy(s, i, true)),
    bottom: (s, q, ids) => ids.forEach(id => { const P = s.pl[q.p]; P.hand.splice(P.hand.indexOf(id), 1); P.lib.push(id); }),
    legend: (s, q, ids) => { for (const i of q.opts) if (!ids.includes(i)) gone(s, i); },
    putback: (s, q, ids) => ids.forEach(id => { const P = s.pl[q.p]; if (P.hand.includes(id)) { P.hand.splice(P.hand.indexOf(id), 1); P.lib.unshift(id); } }),
    tutor: (s, q, ids) => { ids.forEach(id => s.pl[q.p].hand.push(fromLib(s, q.p, id))); shuffle(s, s.pl[q.p].lib); },
    totop: (s, q, ids) => { const l = ids.map(id => fromLib(s, q.p, id)); shuffle(s, s.pl[q.p].lib); s.pl[q.p].lib.unshift(...l); },
    fetch: (s, q, ids) => { const l = ids.map(id => fromLib(s, q.p, id)); shuffle(s, s.pl[q.p].lib); l.forEach(id => enter(s, id, q.p, { tapped: !!q.arg })); },
    exlib: (s, q, ids) => { ids.forEach(id => s.pl[q.arg].ex.push(fromLib(s, q.arg, id))); shuffle(s, s.pl[q.arg].lib); },
    reorder: (s, q, ids) => { const l = ids.map(id => fromLib(s, q.p, id)); shuffle(s, s.pl[q.p].lib); s.pl[q.p].lib.unshift(...l); },
    copy: (s, q, ids) => { const m = perm(s, q.arg), o = perm(s, ids[0]); if (m && o) { const many = m.d.id === 'manyfaced' || m.shift; say(s, q.p, `${m.d.name} becomes ${o.d.name}`); m.d = o.d; m.ctr = o.d.ctr || 0; m.n = o.d.n || 0; if (many) { m.shift = true; m.col = 'U'; } arrive(s, m); } },
    untap: (s, q, ids) => ids.forEach(i => { const m = perm(s, i); if (m) m.tapped = false; }),
    toll: (s, q, ids) => { if (ids.length) gone(s, ids[0]); else gone(s, q.arg); },
    pit: (s, q, ids) => { const m = perm(s, q.arg); if (ids.length) gone(s, ids[0]); else if (m) hurt(s, m, { k: 'pl', p: q.p }, 7); },
    feed12: (s, q, ids) => { if (ids.reduce((a, i) => a + pow(s, perm(s, i)), 0) >= 12) ids.forEach(i => gone(s, i)); else gone(s, q.arg); },
    color: (s, q, ids) => { const m = perm(s, q.arg); if (m) m.pick = ids[0]; },
    recall: (s, q, ids) => { ids.forEach(id => discard(s, q.p, id)); const opts = s.pl[q.p].gy.slice(); if (ids.length) ask(s, { p: q.p, zone: 'gy', opts, n: Math.min(ids.length, opts.length), why: 'Take back this many cards.', op: 'regrow' }); },
    regrow: (s, q, ids) => ids.forEach(id => { const P = s.pl[q.p]; P.gy.splice(P.gy.indexOf(id), 1); P.hand.push(id); }),
    recast: (s, q, ids) => { shuffle(s, s.pl[q.p].lib); if (!ids.length) return; const gap = cmc(def(s, ids[0])) - q.arg; if (gap > 0) askPay(s, { p: q.p, cost: 'X', x: gap, why: `Pay ${gap} to finish ${def(s, ids[0]).name}?`, op: 'recast', arg: ids[0] }); else enter(s, fromLib(s, q.p, ids[0]), q.p); },
    flash: (s, q, ids) => ids.forEach(id => { const P = s.pl[q.p], c = def(s, id).cost.replace(/\d+/, n => Math.max(0, n - 2)); P.hand.splice(P.hand.indexOf(id), 1); const m = enter(s, id, q.p); askPay(s, { p: q.p, cost: c, why: `Pay ${c.replace(/^0/, '') || '0'} to keep ${m.d.name}?`, op: 'orlose', arg: m.i, who: m.i }); }),
    mask: (s, q, ids) => ids.forEach(id => { const P = s.pl[q.p]; P.hand.splice(P.hand.indexOf(id), 1); enter(s, id, q.p, { d: C.masked, masked: s.cards[id].d }); }),
    evin: (s, q, ids) => { const P = s.pl[q.p]; ids.forEach(id => { P.hand.splice(P.hand.indexOf(id), 1); enter(s, id, q.p); }); const no = ids.length ? 0 : q.no + 1; if (no < 2) enq(s, { op: 'trail', p: 1 - q.p, no }); },
    shelf: (s, q, ids) => ids.forEach(id => askPay(s, { p: q.p, life: 4, cost: '', show: [id], why: `Pay 4 life to keep ${def(s, id).name}? Otherwise it goes back on top.`, op: 'orback', arg: id })),
    preach: (s, q, ids) => { const m = perm(s, q.arg), b = perm(s, ids[0]); if (m && b) hold(s, m, b, 'preach'); },
    greenwalk: (s, q, ids) => { const b = perm(s, ids[0]); if (b) { b.fw = true; b.fwby = q.p; } },
    name: (s, q, ids) => { const P = s.pl[q.p], want = s.cards[ids[0]].d; say(s, q.p, `names ${C[want].name}`); P.ex.push(...P.lib.splice(0, 6)); while (P.lib.length) { const id = P.lib.shift(); if (s.cards[id].d === want) { P.hand.push(id); return; } P.ex.push(id); } },
    voice: (s, q, ids) => { if (!ids.length) return; const f = 1 - q.p, id = ids[0], d = def(s, id); if (d.t === 'land') { const F = s.pl[f]; F.hand.splice(F.hand.indexOf(id), 1); F.lands++; enter(s, id, f); return; }
      if (d.tgt) enq(s, { op: 'ask', ask: { type: 'aim', p: q.p, targets: targets(s, f, d.tgt, { col: d.col, aura: d.t === 'aura' }), why: `Choose the target for ${d.name}.`, op: 'voice', arg: id } }); else AIMED.voice(s, { arg: id, p: q.p }, null); },
  };
  // Answers to 'pay'
  const PAID = {
    orlose: (s, q, ok) => { if (!ok) gone(s, q.arg); },
    ordestroy: (s, q, ok) => { if (!ok) destroy(s, q.arg); },
    orcounter: (s, q, ok) => { if (!ok) { counter(s, q.arg); if (q.sink) { for (const m of mine(s, q.p)) if (isLand(m)) tap(s, m); s.pl[q.p].pool = empty(); } } },
    orhurt: (s, q, ok) => { const m = perm(s, q.arg); if (!ok && m) hurt(s, m, { k: 'pl', p: q.p }, q.n); },
    untap: (s, q, ok) => { const m = perm(s, q.arg); if (ok && m) m.tapped = false; },
    vault: (s, q, ok) => { const m = perm(s, q.arg); if (!m) return; if (ok) m.tapped = false; else hurt(s, m, { k: 'pl', p: q.p }, 1); },
    shelves: (s, q, ok) => { if (ok) { draw(s, q.p, 2); enq(s, { op: 'shelf', p: q.p }); } },
    orback: (s, q, ok) => { if (!ok) ANSWER.putback(s, q, [q.arg]); },
    deep: (s, q, ok) => { const P = s.pl[q.p]; if (ok) { P.lib.push(...P.lib.splice(0, 5)); enq(s, { op: 'deep', p: q.p }); } else ask(s, { p: q.p, zone: 'look', opts: P.lib.slice(0, 5), n: Math.min(5, P.lib.length), why: 'Put them back in the order you want to draw them.', op: 'reorder' }); },
    recast: (s, q, ok) => { const id = fromLib(s, q.p, q.arg); if (ok) enter(s, id, q.p); else s.pl[q.p].gy.push(id); },
    leap: (s, q, ok) => { if (ok) enq(s, { op: 'ask', ask: { type: 'aim', p: q.p, targets: targets(s, q.p, 'any', { col: 'R' }), why: 'Where does the fire leap?', op: 'leap' } }); },
    letgo: (s, q, ok) => { const m = perm(s, q.arg); if (!ok && m) m.tapped = false; },
    maydraw: (s, q, ok) => { if (ok) draw(s, q.p, 1); },
  };
  // Answers to 'aim'
  const AIMED = {
    leap: (s, q, t) => s.stack.push({ i: s.next++, sp: true, id: null, d: C.leapingfire, ctl: q.p, x: 0, tgt: t, col: 'R' }),
    split: (s, q, t) => { const it = Object.assign({}, q.arg, { i: s.next++, sp: true, id: null, d: C[q.arg.d], ctl: q.p, tgt: t, tgts: q.arg.tgts ? [t] : undefined, col: 'R' }); s.stack.push(it); },
    voice: (s, q, t) => { const f = 1 - q.p, d = def(s, q.arg), o = how(d), x = maxX(s, f, d.cost, o); if (!payment(s, f, d.cost, x, o)) return; pay(s, f, d.cost, x, o); const F = s.pl[f]; F.hand.splice(F.hand.indexOf(q.arg), 1); say(s, f, `is made to cast ${d.name}`); push(s, { i: s.next++, sp: true, id: q.arg, d, ctl: f, x, tgt: t, tgts: d.multi && t ? [t] : undefined, col: d.col }); },
  };
  // Runs until someone has to decide something.
  function run(s) {
    while (s.over === null && !s.pend) {
      if (s.q.length) { const q = s.q.shift(); s.ins = 0; s.by = q.by || null; OPS[q.op](s, q); if (!s.pend) settle(s); continue; }
      if (s.step === 'block' && s.passes === 0 && !s.modern) { // two or more blockers on one attacker: choose the damage order
        const i = s.atk.find(i => !s.order[i] && against(s, i).length > 1 && !banding(s, against(s, i)));
        if (i !== undefined) { s.pend = { p: s.active, type: 'order', atk: i, opts: against(s, i) }; continue; }
      }
      if (s.passes < 2) { s.pend = { p: s.prio, type: 'act' }; continue; }
      s.passes = 0; s.prio = s.active;
      if (s.stack.length) { resolve(s); settle(s); } else if (s.gap && s.step === 'damage') { burn(s); enq(s, { op: 'hit', first: false }, { op: 'nogap' }); } else go(s, NEXT[s.step]);
    }
    return s;
  }

  function act(s, p, mv) {
    if (s.over !== null) fail('game over');
    const q = s.pend;
    if (!q || q.p !== p) fail('not your decision');
    s.ins = 0; s.by = q.by || null;
    const uniq = a => Array.isArray(a) && new Set(a).size === a.length;
    if (q.type === 'attack') {
      if (mv.a !== 'attack' || !uniq(mv.ids)) fail('choose attackers');
      const ok = attackers(s);
      if (!mv.ids.every(i => ok.some(m => m.i === i))) fail("that can't attack");
      if (ok.some(m => m.d.must && !mv.ids.includes(m.i))) fail('Iron Ram must attack');
      if (mv.bands && !okBands(s, mv.ids, mv.bands)) fail("those can't form a band");
      s.pend = null; s.atk = mv.ids.slice(); s.bands = (mv.bands || []).map(b => b.slice());
      if (!s.atk.length) { go(s, 'main2'); return run(s); }
      for (const i of s.atk) { const m = perm(s, i); m.fought = true; reveal(s, m); if (!has(s, m, 'vig')) tap(s, m); if (m.d.id === 'hourwalker') s.hour.push(i); }
      say(s, p, 'attacks with ' + s.atk.map(i => perm(s, i).d.name).join(', '));
      for (const b of s.bands) say(s, p, 'forms a band: ' + b.map(i => perm(s, i).d.name).join(', '));
      settle(s);
      return run(s);
    }
    if (q.type === 'block') {
      if (mv.a !== 'block') fail('choose blockers');
      for (const b in mv.map) { const x = perm(s, +b), a = perm(s, mv.map[b]); if (!x || x.ctl !== p || !s.atk.includes(mv.map[b]) || !canBlock(s, x, a)) fail("that can't block"); }
      s.pend = null; s.blk = Object.assign({}, mv.map); s.blocked = s.atk.filter(i => against(s, i).length);
      for (const k in s.blk) {
        const b = perm(s, +k), a = perm(s, s.blk[k]);
        reveal(s, b);
        for (const i of bandOf(s, a.i).filter(i => s.atk.includes(i))) { const x = perm(s, i); if (x.d.stone) { s.stone.push(b.i); s.sby = Object.assign({}, s.sby, { [b.i]: whose(x) }); } if (b.d.stone) { s.stone.push(i); s.sby = Object.assign({}, s.sby, { [i]: whose(b) }); } }
        if (b.d.id === 'hourwalker') s.hour.push(b.i);
        say(s, p, `${b.d.name} blocks ${a.d.name}`);
      }
      for (const i of s.blocked) { const a = perm(s, i), n = against(s, i).length; if (a.d.rampage && n > 1) { a.ep += a.d.rampage * (n - 1); a.et += a.d.rampage * (n - 1); } }
      return run(s);
    }
    if (q.type === 'order') {
      if (mv.a !== 'order' || !uniq(mv.ids) || mv.ids.length !== q.opts.length || !mv.ids.every(i => q.opts.includes(i))) fail('order the blockers');
      s.order[q.atk] = mv.ids.slice(); s.pend = null;
      return run(s);
    }
    if (q.type === 'split') {
      if (mv.a !== 'split' || !mv.dmg || !fairSplit(s, q, mv.dmg)) fail('split all the damage');
      s.split = Object.assign({}, s.split, { [q.atk]: Object.assign({}, mv.dmg) }); s.pend = null;
      return run(s);
    }
    if (q.type === 'mull') {
      if (mv.a !== 'mull' || (mv.again && q.n >= 7)) fail('keep it');
      s.pend = null;
      if (mv.again) { P0(s, p); say(s, p, 'draws a new hand'); enq(s, { op: 'mull', p, n: q.n + 1 }); }
      else if (q.n) ask(s, { p, zone: 'hand', opts: s.pl[p].hand.slice(), n: q.n, why: `Put ${q.n} card${q.n > 1 ? 's' : ''} on the bottom of your library.`, op: 'bottom' });
      return run(s);
    }
    if (q.type === 'choose') {
      const min = q.min === undefined ? q.n : q.min;
      if (mv.a !== 'choose' || !uniq(mv.ids) || mv.ids.length > q.n || mv.ids.length < min || !mv.ids.every(i => q.opts.includes(i))) fail(`choose ${q.n}`);
      s.pend = null;
      ANSWER[q.op](s, q, mv.ids); settle(s);
      return run(s);
    }
    if (q.type === 'pay') {
      if (mv.a !== 'pay') fail('yes or no');
      if (mv.yes) { if (q.cost) pay(s, p, q.cost, q.x || 0); if (q.life) s.pl[p].life -= q.life; }
      s.pend = null; s.ins = 0;
      PAID[q.op](s, q, !!mv.yes); settle(s);
      return run(s);
    }
    if (q.type === 'aim') {
      if (mv.a !== 'aim' || !q.targets.some(t => same(t, mv.tgt))) fail('pick a target');
      s.pend = null;
      AIMED[q.op](s, q, mv.tgt); settle(s);
      return run(s);
    }
    // priority
    const P = s.pl[p];
    if (mv.a === 'pass') { s.pend = null; s.passes++; s.prio = 1 - p; return run(s); }
    if (mv.a === 'mana') {
      const m = perm(s, mv.i);
      if (!m || m.ctl !== p || !manaOf(s, m) || !canTap(s, m)) fail("can't tap that");
      tapFor(s, p, m, mv.c || manaOf(s, m)[0]); settle(s);
      return s.over === null && s.q.length ? (s.pend = null, run(s)) : s;
    }
    const alt = mv.pitch !== undefined;
    const o = options(s, p).find(o => o.a === mv.a && o.id === mv.id && o.i === mv.i && o.n === mv.n && !!o.pitches === alt) || fail("can't do that now");
    if (o.multi) { if (!uniq(mv.tgts) || mv.tgts.length < o.multi[0] || mv.tgts.length > o.multi[1] || !mv.tgts.every((t, k) => o.targets.some(x => same(x, t)) && !mv.tgts.some((u, j) => j < k && same(u, t)))) fail('pick the targets'); }
    else if (o.targets && !o.targets.some(t => same(t, mv.tgt))) fail('pick a target');
    if (o.sacs && !o.sacs.includes(mv.sac)) fail('pick what to sacrifice');
    if (alt && !o.pitches.includes(mv.pitch)) fail('pick a card to give up');
    const x = o.maxX !== undefined ? mv.x : 0;
    if (o.maxX !== undefined && !(Number.isInteger(x) && x >= o.minX && x <= o.maxX)) fail('choose X');
    if (mv.a === 'guide') { P.hand.splice(P.hand.indexOf(mv.id), 1); P.ex.push(mv.id); P.pool.G++; return s; }
    if (mv.a === 'bleed') { P.life -= x; P.pool.C += x; say(s, p, `turns ${x} life into mana`); return s; }
    if (mv.a === 'gy') { pay(s, p, def(s, mv.id).back, 0); P.gy.splice(P.gy.indexOf(mv.id), 1); P.hand.push(mv.id); say(s, p, `takes back ${def(s, mv.id).name}`); return s; }
    if (mv.a === 'land') {
      P.hand.splice(P.hand.indexOf(mv.id), 1);
      const m = enter(s, mv.id, p);
      say(s, p, `plays ${m.d.name}`);
      if (P.lands++) hurt(s, mine(s, p).find(m => m.d.id === 'breakneck'), { k: 'pl', p }, 1);
      settle(s);
      if (s.over === null && s.q.length) { s.pend = null; return run(s); }
      return s;
    }
    const tgts = o.multi ? mv.tgts.slice() : undefined, extra = d => (tgts && d.per !== undefined ? Math.max(0, tgts.length - d.per) : 0);
    { const d = mv.a === 'cast' ? def(s, mv.id) : perm(s, mv.i).d.ab[mv.n], w = mv.a === 'cast' ? how(d) : { skip: d.tap ? mv.i : undefined }; if (!alt && !payment(s, p, d.cost, x, Object.assign({ more: extra(d) }, w))) fail('not enough mana'); }
    const give = i => { const m = perm(s, i); say(s, p, `sacrifices ${m.d.name}`); leave(s, m, 'gy'); return m; };
    s.pend = null; s.passes = 0; s.prio = p;
    if (mv.a === 'cast') {
      const d = def(s, mv.id);
      if (alt) { P.life--; P.hand.splice(P.hand.indexOf(mv.pitch), 1); P.ex.push(mv.pitch); } else pay(s, p, d.cost, x, Object.assign({ more: extra(d) }, how(d)));
      const it = { i: s.next++, sp: true, id: mv.id, d, ctl: p, x, tgt: tgts ? tgts[0] : mv.tgt || null, tgts, col: d.col };
      if (o.sacs) { const m = give(mv.sac); it.worth = cmc(def(s, m.id)); }
      P.hand.splice(P.hand.indexOf(mv.id), 1);
      say(s, p, `casts ${d.name}${x ? ' for ' + x : ''}`);
      push(s, it);
    } else {
      const m = perm(s, mv.i), d = m.d, ab = d.ab[mv.n], col = colOf(m);
      pay(s, p, ab.cost, x, { skip: ab.tap ? m.i : undefined, more: extra(ab) });
      const it = { i: s.next++, sp: false, id: null, src: m.i, d, n: mv.n, ctl: p, x, tgt: tgts ? tgts[0] : mv.tgt || null, tgts, col };
      if (ab.tap) tap(s, m);
      if (ab.life) P.life -= ab.life;
      if (ab.use) m[ab.use]--;
      if (o.sacs) { const g = perm(s, mv.sac); it.worth = isCr(g) ? tou(s, g) : 0; give(mv.sac); }
      if (ab.dis) discardRandom(s, p, 1);
      say(s, p, `uses ${d.name}`);
      if (ab.sac) leave(s, m, 'gy');
      if (ab.now) ab.fx(E, s, it); else s.stack.push(it); // mana abilities don't wait
    }
    settle(s);
    return run(s);
  }

  /* ---------- setup, copying, hiding ---------- */
  function P0(s, p) { const P = s.pl[p]; P.lib.push(...P.hand); shuffle(s, P.lib); P.hand = P.lib.splice(0, 7); }
  function newGame(o) {
    const s = { rng: o.seed | 0, cards: [], pl: [], bf: [], stack: [], q: [], ins: 0, extra: [], later: [], holds: [], held: [], atk: [], blk: {}, order: {}, blocked: [], bands: [], stone: [], hour: [], died: 0, tide: 0, peace: false, next: 1, turn: 1, active: o.first || 0, step: null, prio: 0, passes: 0, pend: null, over: null, log: [], logn: 0 };
    for (const p of [0, 1]) {
      const lib = [];
      for (const [d, n] of Object.entries((typeof o.decks[p] === 'string' ? DECKS[o.decks[p]] : o.decks[p]).list)) for (let k = 0; k < n; k++) { lib.push(s.cards.length); s.cards.push({ d, o: p }); }
      s.pl.push({ life: 20, lib, hand: [], gy: [], ex: [], aside: [], drawn: [], pool: empty(), lands: 0, siphon: 0, ward: 0, bleed: false, decked: false });
      const P = s.pl[p], deal = () => { shuffle(s, P.lib); P.hand = P.lib.splice(0, 7); };
      deal();
      const lands = P.hand.filter(id => def(s, id).t === 'land').length;
      if (!o.modern && (lands === 0 || lands === 7)) { P.lib.push(...P.hand); deal(); say(s, p, `had ${lands ? 'all lands' : 'no lands'} and drew a new hand`); }
    }
    say(s, s.active, 'goes first');
    if (o.modern) { s.modern = true; enq(s, { op: 'mull', p: s.active, n: 0 }, { op: 'mull', p: 1 - s.active, n: 0 }, { op: 'step', step: 'untap' }); return run(s); }
    go(s, 'untap');
    return run(s);
  }
  // Card definitions hold functions, so copies share them and copy everything else.
  function clone(s, quiet) {
    const t = Object.assign({}, s);
    t.pl = s.pl.map(P => Object.assign({}, P, { lib: P.lib.slice(), hand: P.hand.slice(), gy: P.gy.slice(), ex: P.ex.slice(), aside: P.aside.slice(), drawn: P.drawn.slice(), pool: Object.assign({}, P.pool) }));
    t.bf = s.bf.map(m => Object.assign({}, m, { fed: m.fed.slice(), kwt: m.kwt.slice() }));
    t.stack = s.stack.map(x => Object.assign({}, x));
    t.q = s.q.map(q => Object.assign({}, q, q.ask ? { ask: Object.assign({}, q.ask) } : null));
    for (const k of ['extra', 'held', 'atk', 'blocked', 'stone', 'hour', 'cards']) t[k] = s[k].slice();
    t.later = s.later.map(x => Object.assign({}, x)); t.holds = s.holds.map(x => Object.assign({}, x));
    t.blk = Object.assign({}, s.blk); t.order = Object.assign({}, s.order);
    t.pend = s.pend ? Object.assign({}, s.pend) : null;
    t.log = quiet ? null : s.log.slice();
    return t;
  }
  const pack = s => JSON.stringify(s, (k, v) => (k === 'd' && v && v.id && C[v.id] === v ? v.id : v));
  function unpack(j) { const s = JSON.parse(j); for (const m of s.bf) m.d = C[m.d]; for (const x of s.stack) x.d = C[x.d]; return s; }

  const E = { C, DECKS, COL, newGame, act, options, targets, payment, maxX, clone, pack, unpack, attackers, blockers, canBlock, canAttack, how, deal, fairSplit, lethal, bandOf, okBands,
    perm, isCr, isArt, isEnch, isLand, has, pow, tou, cmc, mine, def, sources, canTap, manaOf, yields, same, shuffle, rand, colOf, landTypes, landsOf, count, live, sacrificable,
    watch: null, draw, gain, lose, discard, discardRandom, mill, hurt, leave, destroy, destroyAll, counter, ask, askPay, enq, enter, token, hold, tap, push, settle, run };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.Duel = E;
})(typeof self !== 'undefined' ? self : this);
