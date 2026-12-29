// Midnight Orchid: turns what the engine saw happen into plain sentences about what you lost, and why.
// Used by the screens (Explain moves) and by test.js.
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Duel, C = E.C, ME = 0, FOE = 1;
  const FREE = ['pass', 'attack', 'block', 'split', 'order', 'choose', 'pay', 'aim']; // moves after which other things happen by themselves
  const look = g => Object.fromEntries(E.mine(g, ME).map(m => [m.i, { d: m.d.id, cr: E.isCr(m), pt: E.isCr(m) ? [E.pow(g, m), E.tou(g, m)] : null, tapped: m.tapped }]));
  const list = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]);
  const N = d => C[d].name, Y = d => N(d).replace(/^The /, ''); // your (The) Quiet Abbot

  // Makes a move and tells what it did to you. mine: it was your own move, so what you did to yourself needs no telling.
  function act(g, p, mv) {
    const old = look(g), top = g.stack[g.stack.length - 1]; let ev;
    E.watch = [];
    try { E.act(g, p, mv); ev = E.watch; } finally { T.last = E.watch || []; E.watch = null; } // last: everything that happened, for the sounds
    return tell(g, ev, old, p === ME ? mv : null, top);
  }
  function tell(g, ev, old, mv, top) {
    const cost = mv && !FREE.includes(mv.a), ids = mv && mv.a === 'choose' ? mv.ids : [], asked = mv && ['choose', 'pay', 'aim'].includes(mv.a);
    const mind = by => (cost ? !!by && by[1] === FOE : !(by && by[1] === ME && (by[2] || asked)));
    const rows = [], add = r => rows.push(r), sure = ev.filter(e => mind(e.by)), hurtBy = i => ev.filter(e => e.k === 'dmg' && e.i === i);
    const who = e => N(e.by[0]) + (e.combat && e.pt ? ` (${e.pt[0]}/${e.pt[1]})` : ''), best = a => a.slice().sort((x, y) => y.n - x.n)[0];
    let combat = false;
    const lost = ev.filter(e => e.k === 'left' && e.ctl === ME && !ids.includes(e.i));
    for (const e of lost) {
      if (e.aura && lost.some(x => x.cr)) continue; // it goes with its creature
      const n = Y(e.d), hits = e.cr && e.to !== 'hand' ? hurtBy(e.i) : [], b = hits.length ? best(hits) : null, by = b ? b.by : e.by, S = by && N(by[0]);
      if (!mind(by) || (!by && e.to === 'hand')) continue;
      if (b && b.combat) { combat = true; const l = [...new Set(hits.map(who))]; add({ src: by[0], pt: b.pt, vic: e.d, mark: 'x', t: `${list(l)} killed your ${n}`, combat: true }); }
      else if (b) add({ src: by[0], vic: e.d, mark: 'x', t: `${S} does ${hits.reduce((a, x) => a + x.n, 0)} damage and ${e.to === 'ex' ? 'removes' : 'kills'} your ${n}` });
      else if (e.low) add({ src: by && by[0], vic: e.d, mark: 'x', t: by ? `${S} shrinks your ${n} to nothing` : `Your ${n} has no toughness left and dies` });
      else if (by && by[0] === e.d) { if (by[1] === FOE) add({ src: e.d, vic: e.d, mark: 'x', t: `Only one ${n} can be in play, so yours is lost` }); else if (e.to !== 'hand') add({ src: e.d, vic: e.d, mark: 'x', t: `You lose your ${n}. Its own card says so` }); }
      else if (e.to === 'hand') add({ src: by && by[0], vic: e.d, mark: 'back', t: `${S} sends your ${n} back to your hand` });
      else if (e.to === 'top') add({ src: by && by[0], vic: e.d, mark: 'back', t: by ? `${S} puts your ${n} on top of your library` : `Your ${n} goes on top of your library` });
      else if (e.to === 'ex') add({ src: by && by[0], vic: e.d, mark: 'x', t: by ? `${S} removes your ${n} from the game` : `Your ${n} is removed from the game` });
      else add({ src: by && by[0], vic: e.d, mark: 'x', t: by ? (C[by[0]].world && C[e.d].world ? `${S} replaces your ${n}` : `${S} destroys your ${n}`) : `You lose your ${n}` });
    }
    for (const e of sure) if (e.k === 'steal' && e.from === ME) add({ src: e.by && e.by[0], vic: e.d, mark: 'theirs', t: e.by ? `${N(e.by[0])} takes your ${Y(e.d)}. The computer controls it now` : `The computer takes its ${Y(e.d)} back` });
    for (const e of sure) if (e.k === 'counter' && e.ctl === ME) add({ src: e.by && e.by[0], vic: e.d, mark: 'x', t: `${e.by ? N(e.by[0]) : 'The computer'} stops your ${Y(e.d)}. It never happens` });
    const life = {}; let down = 0;
    for (const e of sure) if (e.k === 'life' && e.p === ME) { const k = (e.by ? e.by.join() : '') + !!e.hit + (e.combat ? e.from : ''), r = life[k] = life[k] || Object.assign({}, e, { n: 0 }); r.n += e.n; down += e.n; if (e.combat) combat = true; }
    const blows = Object.values(life);
    if (blows.length > 3 && blows.every(e => e.combat)) add({ src: best(blows).by[0], vic: 'you', mark: '-' + down, t: `${blows.length} creatures hit you for ${down}`, combat: true });
    else for (const e of blows) add({ src: e.by && e.by[0], pt: e.combat ? e.pt : null, vic: 'you', mark: '-' + e.n, t: e.hit ? `${who(e)} hits you for ${e.n}` : e.by ? `${N(e.by[0])} costs you ${e.n} life` : `You lose ${e.n} life`, combat: e.combat });
    for (const e of sure) if (e.k === 'discard' && e.p === ME && !ids.includes(e.id)) add({ src: e.by && e.by[0], vic: e.d, mark: 'x', t: e.by ? `${N(e.by[0])} makes you throw away ${N(e.d)}` : `You throw away ${N(e.d)}` });
    for (const e of sure) if (e.k === 'mill' && e.p === ME) add({ src: e.by && e.by[0], vic: null, t: `${e.by ? N(e.by[0]) : 'The computer'} throws away the top ${e.n > 1 ? e.n + ' cards' : 'card'} of your library` });
    // creatures of yours that lived, but not unharmed
    const did = ev.find(e => e.k === 'did' && e.by[1] === FOE);
    const taps = [];
    for (const m of E.mine(g, ME)) {
      const o = old[m.i]; if (!o || o.d !== m.d.id) continue;
      const h = hurtBy(m.i).filter(e => !e.combat && mind(e.by));
      if (h.length) { add({ src: h[0].by[0], vic: m.d.id, mark: '-' + h.reduce((a, e) => a + e.n, 0), t: `${N(h[0].by[0])} does ${h.reduce((a, e) => a + e.n, 0)} damage to your ${Y(m.d.id)}. It lives` }); continue; }
      if (!did) continue;
      const pt = E.isCr(m) ? [E.pow(g, m), E.tou(g, m)] : null, S = N(did.by[0]);
      if (!lost.length && o.pt && pt && (pt[0] < o.pt[0] || pt[1] < o.pt[1])) add({ src: did.by[0], vic: m.d.id, mark: pt.join('/'), t: `${S} makes your ${Y(m.d.id)} ${pt.join('/')}. It was ${o.pt.join('/')}` });
      else if (!o.tapped && m.tapped && !(mv && mv.a === 'use')) taps.push(m.d.id);
    }
    if (taps.length) add({ src: did.by[0], vic: taps[0], mark: 'tap', t: taps.length > 1 ? `${N(did.by[0])} taps ${taps.length} of your cards` : `${N(did.by[0])} taps your ${Y(taps[0])}` });
    if (!rows.length) return null;
    if (combat) for (const e of ev) if (e.k === 'left' && e.ctl === FOE && e.cr) { const h = hurtBy(e.i).filter(x => x.combat); if (h.length) add({ src: best(h).by[0], pt: best(h).pt, vic: e.d, mark: 'x', good: true, combat: true, t: `Your ${list([...new Set(h.map(x => Y(x.by[0])))])} killed ${N(e.d)}` }); }
    return { rows, life: down ? g.pl[ME].life : null, kind: combat ? 'The fight' : did ? (did.sp ? 'The computer cast a spell' : 'The computer used a card') : 'A card in play did this' };
  }
  const T = { act };
  if (typeof module !== 'undefined' && module.exports) module.exports = T; else root.DuelTale = T;
})(typeof self !== 'undefined' ? self : this);
