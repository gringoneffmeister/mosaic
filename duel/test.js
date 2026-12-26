// node test.js — every card's effect, timing and combat rules, then random games with the card count checked after every move.
const E = require('./engine.js');
const assert = require('assert');
let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, ...(m ? [m] : [])); checks++; };
const bad = (f, m) => { assert.throws(f); checks++; };

// An empty table in player 0's first main phase, with plenty of cards to draw.
function table(o = {}) {
  const s = E.newGame({ seed: 5, decks: ['tide', 'ember'], first: 0 });
  s.bf = []; s.stack = []; s.q = []; s.step = o.step || 'main1'; s.active = o.active || 0; s.passes = 0; s.prio = s.active; s.pend = { p: s.active, type: 'act' };
  for (const p of [0, 1]) { const P = s.pl[p]; P.lib.push(...P.hand); P.hand = []; P.life = 20; P.lands = 0; }
  return s;
}
const card = (s, d, p) => { s.cards.push({ d, o: p }); return s.cards.length - 1; };
const put = (s, d, p, more) => E.enter(s, card(s, d, p), p, Object.assign({ sick: false, tapped: false }, more));
const give = (s, d, p) => { const id = card(s, d, p); s.pl[p].hand.push(id); return id; };
const rich = (s, p) => { for (const c of 'WUBRG') s.pl[p].pool[c] = 8; };
const B = m => ({ k: 'bf', i: m.i }), PL = p => ({ k: 'pl', p });
const both = s => { E.act(s, s.pend.p, { a: 'pass' }); if (s.pend && s.pend.type === 'act') E.act(s, s.pend.p, { a: 'pass' }); };
const cast = (s, d, p, tgt, x) => { const id = give(s, d, p); rich(s, p); E.act(s, p, { a: 'cast', id, tgt, x }); both(s); return id; };
const drain = s => { for (const P of s.pl) for (const c in P.pool) P.pool[c] = 0; };
const alive = (s, m) => s.bf.includes(m);
const to = (s, step, p) => { for (let k = 0; k < 60 && s.over === null && !(s.step === step && (p === undefined || s.active === p) && s.pend); k++) { drain(s); const q = s.pend; E.act(s, q.p, q.type === 'attack' ? { a: 'attack', ids: [] } : q.type === 'block' ? { a: 'block', map: {} } : q.type === 'choose' ? { a: 'choose', ids: q.opts.slice(0, q.n) } : q.type === 'pay' ? { a: 'pay', yes: false } : q.type === 'aim' ? { a: 'aim', tgt: q.targets[0] } : { a: 'pass' }); } };
const fight = (s, ids, map) => { drain(s); both(s); E.act(s, s.pend.p, { a: 'attack', ids: ids.map(m => m.i) }); both(s); if (s.pend.type === 'block') E.act(s, s.pend.p, { a: 'block', map: map || {} }); if (s.pend.type === 'order') E.act(s, s.pend.p, { a: 'order', ids: s.pend.opts }); if (s.step === 'block') both(s); };

/* decks */
for (const d of Object.values(E.DECKS)) eq(Object.values(d.list).reduce((a, b) => a + b), 60, d.name);
for (const d of Object.values(E.DECKS)) for (const c in d.list) eq(!!E.C[c], true, c);

/* mana */
{ const s = table(); const l = give(s, 'meadow', 0), l2 = give(s, 'meadow', 0);
  E.act(s, 0, { a: 'land', id: l }); bad(() => E.act(s, 0, { a: 'land', id: l2 }), 'one land a turn');
  E.act(s, 0, { a: 'mana', i: s.bf[0].i }); eq(s.pl[0].pool.W, 1); both(s); eq(s.pl[0].life, 19, 'mana burn'); }
{ const s = table(); put(s, 'saltmeadow', 0); put(s, 'meadow', 0); give(s, 'duneefreet', 0);
  eq(E.payment(s, 0, 'WU', 0).taps.length, 2, 'dual pays the blue'); eq(E.payment(s, 0, 'UU', 0), null); eq(E.payment(s, 0, 'WW', 0).taps.length, 2); }
{ const s = table(); put(s, 'sunloop', 0); eq(E.maxX(s, 0, 'XU'), 0); put(s, 'shoal', 0); eq(E.maxX(s, 0, 'XU'), 2); }
{ const s = table(), o = put(s, 'orchid', 0); eq(E.payment(s, 0, '1', 0), null, 'Orchid is never spent for you'); E.act(s, 0, { a: 'mana', i: o.i, c: 'U' }); eq(s.pl[0].pool.U, 3); eq(alive(s, o), false); }
for (const [c, m] of [['palecharm', 'W'], ['bluecharm', 'U'], ['blackcharm', 'B'], ['redcharm', 'R'], ['meadow', 'W'], ['shoal', 'U'], ['fen', 'B'], ['crag', 'R'], ['quarry', 'C'], ['archive', 'C'], ['forge', 'C']]) { const s = table(), x = put(s, c, 0); E.act(s, 0, { a: 'mana', i: x.i }); eq(s.pl[0].pool[m], 1, c); }
{ const s = table(), x = put(s, 'cinderfen', 0); bad(() => E.act(s, 0, { a: 'mana', i: x.i, c: 'W' })); E.act(s, 0, { a: 'mana', i: x.i, c: 'R' }); eq(s.pl[0].pool.R, 1); }

/* white */
{ const s = table(), t = put(s, 'sandtyrant', 1); cast(s, 'disarm', 0, B(t)); eq([alive(s, t), s.pl[1].life, s.pl[1].ex.length], [false, 25, 1]); }
{ const s = table(), t = put(s, 'pact', 1); cast(s, 'unmake', 0, B(t)); eq(alive(s, t), false); const c = put(s, 'pridecub', 1); give(s, 'unmake', 0); eq(E.options(s, 0).some(o => o.a === 'cast'), false, 'no target'); eq(alive(s, c), true); }
{ const s = table(), a = put(s, 'pridecub', 0), b = put(s, 'emberwyrm', 1), l = put(s, 'fen', 1); cast(s, 'dayofruin', 0); eq([alive(s, a), alive(s, b), alive(s, l)], [false, false, true]); }
{ const s = table(), a = put(s, 'pridecub', 0), l = put(s, 'fen', 1); cast(s, 'scorchedmap', 0); eq([alive(s, a), alive(s, l)], [true, false]); }
{ const s = table(), a = put(s, 'pridecub', 0), b = put(s, 'graveknight', 1); put(s, 'banner', 0); eq([E.pow(s, a), E.tou(s, a), E.pow(s, b)], [3, 2, 2]); }
{ const s = table(); for (let k = 0; k < 3; k++) put(s, 'meadow', 0); put(s, 'fen', 1); const a = put(s, 'pridecub', 1); give(s, 'skyfire', 1); give(s, 'skyfire', 1);
  cast(s, 'scales', 0); eq([s.pend.p, s.pend.n, s.pend.op], [0, 2, 'sacrifice']); E.act(s, 0, { a: 'choose', ids: s.pend.opts.slice(0, 2) });
  eq([s.pend.p, s.pend.op, s.pend.n], [1, 'discard', 2]); E.act(s, 1, { a: 'choose', ids: s.pend.opts }); E.act(s, 1, { a: 'choose', ids: s.pend.opts }); eq([alive(s, a), s.bf.length, s.pl[1].hand.length], [false, 2, 0]); }

/* blue */
{ const s = table(); const f = give(s, 'skyfire', 0); rich(s, 0); E.act(s, 0, { a: 'cast', id: f, tgt: PL(1) }); E.act(s, 0, { a: 'pass' });
  const u = give(s, 'unspeak', 1); rich(s, 1); E.act(s, 1, { a: 'cast', id: u, tgt: { k: 'st', i: s.stack[0].i } }); both(s); eq([s.stack.length, s.pl[1].life], [0, 20], 'countered'); }
{ const s = table(); const f = give(s, 'emberwyrm', 0); rich(s, 0); E.act(s, 0, { a: 'cast', id: f }); drain(s); E.act(s, 0, { a: 'pass' });
  const u = give(s, 'siphon', 1); rich(s, 1); E.act(s, 1, { a: 'cast', id: u, tgt: { k: 'st', i: s.stack[0].i } }); both(s); eq(s.pl[1].siphon, 6); to(s, 'main1', 1); eq(s.pl[1].pool.C, 6); }
{ const s = table(); cast(s, 'eldermemory', 0, PL(0)); eq(s.pl[0].hand.length, 3); cast(s, 'floodthought', 0, PL(1), 4); eq(s.pl[1].hand.length, 4); }
{ const s = table(); cast(s, 'stolenhour', 0); to(s, 'upkeep'); eq([s.active, s.turn], [0, 2]); to(s, 'end'); to(s, 'upkeep', 1); eq(s.turn, 3); }
{ const s = table(); cast(s, 'insight', 0); eq(s.pend.n, 2); const [a, b] = s.pend.opts; E.act(s, 0, { a: 'choose', ids: [a, b] }); eq([s.pl[0].hand.length, s.pl[0].lib[0], s.pl[0].lib[1]], [1, b, a]); }
{ const s = table(), t = put(s, 'sandtyrant', 1); cast(s, 'puppet', 0, B(t)); eq([t.ctl, t.sick], [0, true]); const a = s.bf.find(m => m.d.steals); cast(s, 'unmake', 0, B(a)); eq(t.ctl, 1, 'goes home'); }
{ const s = table(), t = put(s, 'graveknight', 1), r = put(s, 'emberwyrm', 1), u = put(s, 'deepdjinn', 1);
  eq(E.targets(s, 0, 'creature', 'W').some(x => x.i === t.i), false, 'protection from white'); eq(E.targets(s, 0, 'creature', 'U').some(x => x.i === t.i), true);
  cast(s, 'quench', 0, B(r)); eq(alive(s, r), false); bad(() => cast(s, 'quench', 0, B(u))); }
{ const s = table(), u = put(s, 'deepdjinn', 1); cast(s, 'backdraft', 0, B(u)); eq(alive(s, u), false); }
{ const s = table(); cast(s, 'mindspike', 0, PL(1)); eq([s.pl[0].life, s.pl[1].life], [18, 16]); }
{ const s = table(), t = put(s, 'dawnwarden', 1); cast(s, 'mirrortwin', 0); E.act(s, 0, { a: 'choose', ids: [t.i] }); const c = s.bf.find(m => m.ctl === 0); eq([E.pow(s, c), E.has(s, c, 'fly')], [4, true]);
  const id = c.id; E.destroy(s, c.i); eq(s.cards[id].d, 'mirrortwin'); }
{ const s = table(); cast(s, 'mirrortwin', 0); eq(s.bf.length, 0, 'nothing to copy: dies'); }

/* black */
{ const s = table(); cast(s, 'bargain', 0); eq(s.pl[0].pool.B >= 3, true); }
{ const s = table(); for (let k = 0; k < 5; k++) give(s, 'crag', 1); cast(s, 'choir', 0, PL(1)); eq(s.pl[1].hand.length, 3); cast(s, 'emptymind', 0, PL(1), 2); eq(s.pl[1].hand.length, 1); }
{ const s = table(), l = put(s, 'meadow', 1); cast(s, 'swallowed', 0, B(l)); eq(alive(s, l), false); }
{ const s = table(), w = put(s, 'dawnwarden', 1), k = put(s, 'graveknight', 1), r = put(s, 'ironram', 1); eq(E.targets(s, 0, 'dread', 'B').map(t => t.i), [w.i]); cast(s, 'dread', 0, B(w)); eq([alive(s, w), alive(s, k), alive(s, r)], [false, true, true]); }
{ const s = table(); cast(s, 'counsel', 0); const id = s.pend.opts[30]; E.act(s, 0, { a: 'choose', ids: [id] }); eq(s.pl[0].hand, [id]); }
{ const s = table(), m = put(s, 'pact', 0), n = s.pl[0].lib.length; for (let k = 0; k < 3; k++) { E.act(s, 0, { a: 'use', i: m.i, n: 0 }); both(s); } eq([s.pl[0].life, s.pl[0].aside.length, s.pl[0].hand.length], [17, 3, 0]);
  const g = give(s, 'crag', 0); E.discard(s, 0, g); eq(s.pl[0].ex, [g]); to(s, 'end'); eq(s.pl[0].hand.length, 3); to(s, 'main1', 1); to(s, 'main1', 0); eq(s.pl[0].lib.length, n - 3, 'no draw step'); }
{ const s = table(), id = card(s, 'cryptbaron', 1); s.pl[1].gy.push(id); cast(s, 'bones', 0, { k: 'gy', id }); const v = s.bf.find(m => m.d.id === 'cryptbaron'); eq([v.ctl, E.pow(s, v)], [0, 3]);
  E.destroy(s, s.bf.find(m => m.d.bones).i); eq([s.bf.length, s.pl[1].gy.includes(id)], [0, true]); }
{ const s = table(), k = put(s, 'courtknife', 0), t = put(s, 'dawnwarden', 1); eq(E.options(s, 0).some(o => o.a === 'use'), false); t.tapped = true; E.act(s, 0, { a: 'use', i: k.i, n: 0, tgt: B(t) }); both(s); eq([alive(s, t), k.tapped], [false, true]); }
{ const s = table(), t = put(s, 'sandtyrant', 0); put(s, 'duneefreet', 0); to(s, 'main1', 1); eq(s.pl[0].life, 20); to(s, 'main1', 0); eq(s.pl[0].life, 18); eq(alive(s, t), true); }

/* red */
{ const s = table(), w = put(s, 'emberwyrm', 0); s.pl[0].pool.R = 2; E.act(s, 0, { a: 'use', i: w.i, n: 0 }); both(s); eq(E.pow(s, w), 6); to(s, 'main1', 1); eq(E.pow(s, w), 5); }
{ const s = table(); const id = cast(s, 'sparkrunner', 0); const m = s.bf[0]; fight(s, [m]); eq(s.pl[1].life, 14, 'haste'); to(s, 'end'); eq([alive(s, m), s.pl[0].gy.includes(id)], [false, true]); }
{ const s = table(), k = put(s, 'oathknight', 1); cast(s, 'skyfire', 0, B(k)); eq(alive(s, k), false); cast(s, 'skyfire', 0, PL(1)); eq(s.pl[1].life, 17); }
{ const s = table(), k = put(s, 'dawnwarden', 1); cast(s, 'burntoash', 0, B(k), 4); eq([alive(s, k), s.pl[1].ex.length], [false, 1]); }
{ const s = table(); give(s, 'crag', 1); cast(s, 'spinfate', 0); eq([s.pl[0].hand.length, s.pl[1].hand.length], [7, 7]); }

/* artifacts and lands */
{ const s = table(), f = put(s, 'frostengine', 0), t = put(s, 'dawnwarden', 1); s.pl[0].pool.C = 1; E.act(s, 0, { a: 'use', i: f.i, n: 0, tgt: B(t) }); both(s); eq(t.tapped, true); }
{ const s = table(); cast(s, 'doomdial', 0); const d = s.bf[0]; eq(d.tapped, true); d.tapped = false; const l = put(s, 'meadow', 0), c = put(s, 'pridecub', 1); put(s, 'banner', 1); s.pl[0].pool.C = 1; E.act(s, 0, { a: 'use', i: d.i, n: 0 }); both(s); eq(s.bf, [l]); eq(alive(s, c), false); }
{ const s = table(), r = put(s, 'ironram', 0); drain(s); both(s); bad(() => E.act(s, 0, { a: 'attack', ids: [] }), 'must attack'); E.act(s, 0, { a: 'attack', ids: [r.i] }); eq(r.tapped, true); }
{ const s = table({ active: 1 }); put(s, 'thumbscrew', 1); put(s, 'irongrip', 1); for (let k = 0; k < 6; k++) give(s, 'shoal', 0); to(s, 'main1', 0); eq(s.pl[0].life, 18); s.pl[0].hand.length = 1; to(s, 'main1', 1); s.pl[0].hand.length = 1; to(s, 'main1', 0); eq(s.pl[0].life, 16); }
{ const s = table({ active: 1 }), g = put(s, 'irongrip', 1); g.tapped = true; for (let k = 0; k < 7; k++) give(s, 'shoal', 0); to(s, 'main1', 0); eq(s.pl[0].life, 20, 'tapped artifacts do nothing'); }
{ const s = table({ active: 1 }); put(s, 'quiettower', 0); for (let k = 0; k < 6; k++) give(s, 'shoal', 0); to(s, 'main1', 0); eq(s.pl[0].life, 22); }
{ const s = table(), l = put(s, 'ledger', 0); s.pl[0].pool.C = 4; E.act(s, 0, { a: 'use', i: l.i, n: 0 }); both(s); eq(s.pl[0].hand.length, 1); }
{ const s = table(), q = put(s, 'quarry', 0), t = put(s, 'fen', 1); E.act(s, 0, { a: 'use', i: q.i, n: 0, tgt: B(t) }); eq(alive(s, q), false); both(s); eq(alive(s, t), false); }
{ const s = table(), a = put(s, 'archive', 0); for (let k = 0; k < 6; k++) give(s, 'crag', 0); eq(E.options(s, 0).some(o => o.a === 'use'), false); give(s, 'crag', 0); E.act(s, 0, { a: 'use', i: a.i, n: 0 }); both(s); eq(s.pl[0].hand.length, 8); }
{ const s = table(), f = put(s, 'forge', 0), g = put(s, 'forge', 0); s.pl[0].pool.C = 1; E.act(s, 0, { a: 'use', i: f.i, n: 0 }); both(s); eq([E.isCr(f), E.isArt(f), E.pow(s, f)], [true, true, 2]); E.act(s, 0, { a: 'use', i: g.i, n: 1, tgt: B(f) }); both(s); eq([E.pow(s, f), E.tou(s, f)], [3, 3]); to(s, 'main1', 1); eq(E.isCr(f), false); }

/* combat */
{ const s = table(), a = put(s, 'dawnwarden', 0), b = put(s, 'sandtyrant', 1); fight(s, [a]); eq([s.pl[1].life, a.tapped], [16, false], "ground can't block fliers; tireless"); eq(alive(s, b), true); }
{ const s = table(), a = put(s, 'oathknight', 0), b = put(s, 'pridecub', 1); fight(s, [a], { [b.i]: a.i }); eq([alive(s, a), alive(s, b), s.pl[1].life], [true, false, 20], 'first strike'); }
{ const s = table(), a = put(s, 'oathknight', 0), b = put(s, 'sandtyrant', 1); eq(E.canBlock(s, b, a), false, 'protection'); }
{ const s = table(), a = put(s, 'sparkrunner', 0), b = put(s, 'pridecub', 1); fight(s, [a], { [b.i]: a.i }); eq([s.pl[1].life, alive(s, a), alive(s, b)], [15, false, false], 'trample'); }
{ const s = table(), a = put(s, 'mindwraith', 0); give(s, 'crag', 1); give(s, 'crag', 1); fight(s, [a]); eq([s.pl[1].life, s.pl[1].hand.length], [18, 1]); }
{ const s = table(), a = put(s, 'cryptbaron', 0), b = put(s, 'stormkite', 1); fight(s, [a], { [b.i]: a.i }); eq([alive(s, b), a.ctr], [false, 1]); }
{ const s = table(), a = put(s, 'sandtyrant', 0), b = put(s, 'pridecub', 1), c = put(s, 'duneefreet', 1); fight(s, [a], { [b.i]: a.i, [c.i]: a.i }); eq([alive(s, a), alive(s, b), alive(s, c)], [false, false, false], 'double block: 1 + 4 kills both, takes 5'); }
{ const s = table(), a = put(s, 'sandtyrant', 0), b = put(s, 'dawnwarden', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i] }); both(s); E.act(s, 1, { a: 'block', map: { [b.i]: a.i } }); b.tapped = true; both(s); eq([alive(s, a), a.dmg, alive(s, b)], [true, 0, false], 'tapped blockers deal no damage'); }
{ const s = table(), a = put(s, 'sandtyrant', 0), b = put(s, 'pridecub', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i] }); both(s); E.act(s, 1, { a: 'block', map: { [b.i]: a.i } }); E.destroy(s, b.i); both(s); eq(s.pl[1].life, 20, 'still blocked'); }
{ const s = table(), a = put(s, 'pridecub', 0, { sick: true }); eq(E.attackers(s).length, 0); eq(alive(s, a), true); }

/* timing and endings */
{ const s = table(); give(s, 'dayofruin', 1); rich(s, 1); E.act(s, 0, { a: 'pass' }); eq(E.options(s, 1).filter(o => o.a === 'cast').length, 0, 'slow spells only on your own turn'); }
{ const s = table(), k = put(s, 'pridecub', 1); const f = give(s, 'skyfire', 0); rich(s, 0); E.act(s, 0, { a: 'cast', id: f, tgt: B(k) }); E.destroy(s, k.i); both(s); eq(s.pl[0].gy.includes(f), true, 'fizzles'); }
{ const s = table(); s.pl[1].life = 3; cast(s, 'skyfire', 0, PL(1)); eq(s.over, 0); }
{ const s = table(); s.pl[0].life = 2; s.pl[1].life = 4; cast(s, 'mindspike', 0, PL(1)); eq(s.over, 'draw'); }
{ const s = table(); s.pl[1].lib = []; to(s, 'main1', 1); eq(s.over, 0, 'empty library'); }
{ const s = table(); for (let k = 0; k < 9; k++) give(s, 'crag', 0); drain(s); while (s.pend.type !== 'choose') E.act(s, s.pend.p, { a: 'pass' }); eq([s.pend.op, s.pend.n], ['discard', 2]); }
{ const s = table(); put(s, 'mirrortwin', 0); const t = E.unpack(E.pack(s)); eq(E.pack(t), E.pack(s)); eq(t.bf[0].d, E.C.mirrortwin); }

/* ---------- the second set: one check or more for every card ---------- */
const pay = (s, yes) => E.act(s, s.pend.p, { a: 'pay', yes });
const pick = (s, ...ids) => E.act(s, s.pend.p, { a: 'choose', ids });
const use = (s, m, tgt, more) => { E.act(s, m.ctl, Object.assign({ a: 'use', i: m.i, n: 0, tgt }, more)); if (s.pend && s.pend.type === 'act') both(s); };
const cast2 = (s, d, p, more) => { const id = give(s, d, p); rich(s, p); E.act(s, p, Object.assign({ a: 'cast', id }, more)); return id; };
const lib = (s, d, p) => { const id = card(s, d, p); s.pl[p].lib.push(id); return id; };
const turnTo = (s, p) => { to(s, 'main1', 1 - p); drain(s); };
const wait = s => { for (let k = 0; k < 40 && s.pend && s.pend.type === 'act'; k++) { drain(s); E.act(s, s.pend.p, { a: 'pass' }); } };
const names = (s, p) => E.mine(s, p).map(m => m.d.id).sort();

/* lands */
for (const [d, m] of [['grove', 'G'], ['drownedfen', 'UB'], ['smokingisle', 'UR'], ['greenlagoon', 'UG'], ['rotwood', 'BG'], ['burntgrove', 'RG'], ['grassyvale', 'WG'], ['bonemeadow', 'WB'], ['redmesa', 'WR'], ['greencharm', 'G'], ['highcourt', 'W'], ['longsand', 'C'], ['giantspire', 'C']])
  for (const k of m) { const s = table(), x = put(s, d, 0); E.act(s, 0, { a: 'mana', i: x.i, c: k }); eq(s.pl[0].pool[k], 1, d); }
{ const s = table(), f = put(s, 'foundry', 0); give(s, 'claywalker', 0); give(s, 'duneefreet', 0); put(s, 'shoal', 0); eq(E.payment(s, 0, '2U', 0), null, 'Foundry is only for artifacts'); eq(E.payment(s, 0, '4', 0, { art: true }).taps.length, 2); E.act(s, 0, { a: 'mana', i: f.i }); eq([s.pl[0].pool.A, s.pl[0].pool.C], [3, 0]); }
{ const s = table(), m = put(s, 'market', 0); use(s, m); eq(s.pend.n, 2, 'only two cards to discard'); pick(s, ...s.pend.opts); eq(s.pl[0].hand.length, 0); }
{ const s = table(), a = put(s, 'sandtyrant', 0), h = put(s, 'hedgemaze', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i] }); E.act(s, 0, { a: 'pass' }); use(s, h, B(a)); wait(s); eq([s.pl[1].life, a.tapped], [20, false]); }
{ const s = table({ active: 1 }); put(s, 'silentchapel', 1); const a = put(s, 'pridecub', 0), b = put(s, 'oathknight', 0); put(s, 'meadow', 0); while (s.pend.type !== 'pay') E.act(s, s.pend.p, { a: s.pend.type === 'attack' ? 'attack' : 'pass', ids: [] }); pay(s, true); eq([alive(s, a), alive(s, b)], [true, false], 'one land pays for one creature'); }
{ const s = table(), h = put(s, 'highcourt', 0), o = put(s, 'oldking', 1); put(s, 'dawnwarden', 1); eq(E.options(s, 0).find(o => o.a === 'use').targets.length, 1); use(s, h, B(o)); eq([alive(s, o), s.pl[1].hand.length], [false, 1]); }
{ const s = table(), b = put(s, 'brasscity', 0); E.act(s, 0, { a: 'mana', i: b.i, c: 'G' }); eq([s.pl[0].life, s.pl[0].pool.G], [19, 1]); }
{ const s = table(); const t = [1, 2, 3].map(() => put(s, 'giantspire', 0)); E.act(s, 0, { a: 'mana', i: t[0].i }); eq(s.pl[0].pool.C, 3); }
{ const s = table(), t = put(s, 'meltingtrail', 0); s.pl[0].pool.C = 1; use(s, t); const id = s.pend.opts[0]; pick(s, id); eq(s.bf.find(m => m.id === id).tapped, true); to(s, 'end'); eq(alive(s, t), true, 'leaves only at cleanup'); to(s, 'upkeep', 1); eq([alive(s, t), s.pl[0].hand.includes(t.id)], [false, true]); }
{ const s = table(), l = put(s, 'meadow', 0), id = give(s, 'borderfort', 0); E.act(s, 0, { a: 'land', id }); pick(s, l.i); const f = s.bf.find(m => m.id === id); eq([alive(s, l), !!f], [false, true]); s.pl[0].pool.W = 2; use(s, f); eq(names(s, 0), ['borderfort', 'soldier']); }
{ const s = table(), id = give(s, 'blackreservoir', 0); E.act(s, 0, { a: 'land', id }); eq(s.bf.length, 0, 'nothing to sacrifice'); const l = put(s, 'fen', 0), r = put(s, 'blackreservoir', 0); s.pend = null; E.run(s); pick(s, l.i); const k = put(s, 'fen', 0); E.act(s, 0, { a: 'use', i: r.i, n: 0, sac: k.i }); eq([s.pl[0].pool.B, s.stack.length, alive(s, k)], [4, 0, false]); }
{ const s = table(), b = put(s, 'blackspring', 0), c = put(s, 'blackspring', 0); E.act(s, 0, { a: 'mana', i: b.i, c: 'U' }); E.act(s, 0, { a: 'mana', i: c.i, c: 'C' }); eq([s.pl[0].life, s.pl[0].pool.U, s.pl[0].pool.C], [19, 1, 1]); }
{ const s = table(), v = put(s, 'bonevalley', 0), c = put(s, 'dawnwarden', 0); use(s, v, undefined, { sac: c.i }); eq([s.pl[0].life, alive(s, c)], [24, false]); }
{ const s = table(), a = put(s, 'pridecub', 0), l = put(s, 'longsand', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i] }); E.act(s, 0, { a: 'pass' }); eq(E.options(s, 1).some(o => o.a === 'use' && o.i === l.i), false, 'not before damage'); while (s.step !== 'damage') both(s); eq(s.pl[1].life, 18, 'it hits first'); if (s.pend.p === 0) E.act(s, 0, { a: 'pass' }); use(s, l, B(a)); eq(alive(s, a), false); }
{ const s = table(), l = put(s, 'fen', 0), a = put(s, 'pridecub', 0), id = give(s, 'icerift', 0); E.act(s, 0, { a: 'land', id }); pick(s, l.i); eq(E.attackers(s).length, 0); E.hurt(s, a, PL(0), 5); eq(s.pl[0].life, 20); to(s, 'upkeep', 1); wait(s); while (s.pend.type !== 'pay') E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); eq(s.pend.life, 2); pay(s, true); eq([s.pl[0].life, s.bf.some(m => m.d.id === 'icerift')], [18, true]); }
{ const s = table(), r = put(s, 'slowriver', 0); use(s, r); const id = s.pend.opts[0]; pick(s, id); eq([names(s, 0).length, /[UB]/.test(E.def(s, id).lt)], [1, true]); }
{ const s = table(), i = put(s, 'driftingisle', 0), f = put(s, 'deepdjinn', 1); use(s, i, B(f)); eq([E.pow(s, f), E.tou(s, f)], [0, 6]); to(s, 'main1', 1); eq(E.pow(s, f), 5); }

/* white */
{ const s = table(), k = put(s, 'whitehand', 0), b = put(s, 'blackhand', 1); s.pl[0].pool.W = 3; use(s, k); use(s, k, undefined, { n: 1 }); eq([E.has(s, k, 'first'), E.pow(s, k), E.canBlock(s, b, k)], [true, 3, false]); eq(E.canBlock(s, k, b), false); }
{ const s = table(), w = put(s, 'streetpreacher', 0), a = put(s, 'pridecub', 1), b = put(s, 'dawnwarden', 1); use(s, w); eq(s.pend.p, 1); pick(s, a.i); eq([a.ctl, b.ctl], [0, 1]); E.destroy(s, w.i); E.settle(s); eq(a.ctl, 1, 'goes home'); }
{ const s = table(), k = put(s, 'djinnbinder', 0), d = put(s, 'greendjinn', 1); put(s, 'pridecub', 1); eq(E.options(s, 0).find(o => o.a === 'use').targets.length, 1); use(s, k, B(d)); eq(alive(s, d), false); }
{ const s = table(), r = put(s, 'relicdigger', 0), id = card(s, 'ironram', 0); s.pl[0].gy.push(id); s.pl[0].pool.W = 2; use(s, r, { k: 'gy', id }); eq(s.pl[0].hand, [id]); }
{ const s = table(), g = put(s, 'goldenavatar', 0); use(s, g); E.hurt(s, put(s, 'sandtyrant', 1), B(g), 5); eq([g.dmg, s.pl[0].life], [0, 15]); { const z = table(), h = put(z, 'goldenavatar', 0); use(z, h, undefined, { n: 1 }); use(z, h, undefined, { n: 1 }); E.hurt(z, put(z, 'sandtyrant', 1), B(h), 5); eq([h.dmg, z.pl[0].life], [3, 18], 'one point at a time'); } E.destroy(s, g.i); eq(s.pl[0].life, 7, 'half, rounded up'); }
{ const s = table({ active: 1 }); put(s, 'landtithe', 0); put(s, 'fen', 1); lib(s, 'meadow', 0); while (s.pend.type !== 'choose') E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); eq([s.pend.p, s.pend.n], [0, 3]); pick(s, ...s.pend.opts.slice(0, 3)); eq(s.pl[0].hand.length, 3); }
{ // two Land Tithes in one upkeep never hand over the same land twice
  const s = table({ active: 1 }); put(s, 'landtithe', 0); put(s, 'landtithe', 0); for (let k = 0; k < 5; k++) put(s, 'fen', 1); for (let k = 0; k < 4; k++) lib(s, 'meadow', 0);
  const step = () => E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : s.pend.type === 'choose' ? { a: 'choose', ids: s.pend.opts.slice(0, s.pend.n) } : { a: 'pass' });
  let asked = 0, guard = 0; while (asked < 2 && guard++ < 60) { if (s.pend.type === 'choose' && s.pend.op === 'tutor') asked++; step(); }
  const h = s.pl[0].hand; eq([asked, new Set(h).size], [2, h.length], 'two tithes'); }
{ const s = table(), a = put(s, 'sandtyrant', 0); cast(s, 'lifethread', 0, B(a)); fight(s, [a]); eq([s.pl[0].life, s.pl[1].life], [25, 15]); }
{ const s = table(), id = lib(s, 'doomdial', 0); cast(s, 'brightanswer', 0); pick(s, id); eq(s.pl[0].lib[0], id); }
{ const s = table(), a = put(s, 'sandtyrant', 0); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i] }); E.act(s, 0, { a: 'pass' }); cast(s, 'banish', 1, B(a)); eq([alive(s, a), s.pl[1].life], [false, 25]); }
{ const s = table(), a = put(s, 'pridecub', 0), f = put(s, 'graveknight', 1); cast(s, 'greatcrusade', 0); pick(s, 'B'); eq([E.pow(s, a), E.tou(s, a), s.bf.length], [4, 2, 3]); E.destroy(s, f.i); E.settle(s); eq([names(s, 0), E.pow(s, a)], [['pridecub'], 2]); }
{ const s = table(), w = put(s, 'fireward', 0); s.pl[0].pool.C = 1; use(s, w); E.hurt(s, put(s, 'emberwyrm', 1), PL(0), 5); eq(s.pl[0].life, 20); E.hurt(s, put(s, 'emberwyrm', 1), PL(0), 5); eq(s.pl[0].life, 15); }
{ const s = table(), r = put(s, 'ironram', 1); cast(s, 'thankoffering', 0, B(r)); eq([alive(s, r), s.pl[0].life], [false, 24]); }
{ const s = table(); put(s, 'longditch', 1); put(s, 'pridecub', 0); const f = put(s, 'dawnwarden', 0); eq(E.attackers(s), [f]); }

/* blue */
{ const s = table(), l = put(s, 'sunloop', 1); cast(s, 'borrowed', 0); pick(s, l.i); const b = E.mine(s, 0)[0]; E.act(s, 0, { a: 'mana', i: b.i }); eq([b.d.id, s.pl[0].pool.C], ['sunloop', 2]); }
{ const s = table(), a = put(s, 'emberwyrm', 1), b = put(s, 'dawnwarden', 1); cast(s, 'manyfaced', 0); pick(s, a.i); const m = E.mine(s, 0)[0]; eq([m.d.id, E.colOf(m)], ['emberwyrm', 'U']); to(s, 'main1', 1); while (!(s.active === 0 && s.pend.type === 'choose')) E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); pick(s, b.i); eq(m.d.id, 'dawnwarden'); }
{ const s = table({ active: 1 }), h = put(s, 'heldbreath', 0), l = put(s, 'shoal', 0), t = put(s, 'fen', 0, { tapped: true }); while (s.pend.type !== 'pay') E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); pay(s, true); eq([alive(s, h), l.tapped, t.tapped], [true, true, true]); }
{ const s = table(), h = put(s, 'hourwalker', 0), t = put(s, 'fen', 1); rich(s, 0); use(s, h, B(t)); eq(s.pl[1].hand, [t.id]); const z = table(), k = put(z, 'hourwalker', 0); fight(z, [k]); to(z, 'main2'); eq([alive(z, k), z.pl[0].life], [false, 15]); }
{ const s = table(), a = give(s, 'fen', 0), g = card(s, 'emberwyrm', 0); s.pl[0].gy.push(g); const id = cast2(s, 'lookagain', 0, { x: 1 }); both(s); pick(s, a); pick(s, g); eq([s.pl[0].hand, s.pl[0].ex], [[g], [id]]); }
{ const s = table(), a = put(s, 'ironram', 1); put(s, 'sunloop', 0); cast(s, 'metalhome', 0, PL(1)); eq([s.pl[1].hand, names(s, 0)], [[a.id], ['sunloop']]); }
{ const s = table(), l = put(s, 'sunloop', 0), a = lib(s, 'ironram', 0); cast2(s, 'recast', 0, { sac: l.i }); both(s); pick(s, a); eq(s.pend.x, 3); pay(s, true); eq(names(s, 0), ['ironram']); }
{ const s = table(), l = put(s, 'crag', 0); cast2(s, 'skyfire', 0, { tgt: PL(1) }); drain(s); s.pl[0].pool.C = 1; E.act(s, 0, { a: 'pass' }); cast2(s, 'drainwell', 1, { x: 3, tgt: { k: 'st', i: s.stack[0].i } }); both(s); eq([s.stack.length, l.tapped, s.pl[0].pool.C, s.pl[1].life], [0, true, 0, 20]); }
{ const s = table(), id = lib(s, 'skyfire', 0); cast(s, 'quietstudy', 0); pick(s, id); eq(s.pl[0].lib[0], id); }
{ const s = table(), w = give(s, 'dawnwarden', 0), id = give(s, 'ambush', 0); s.pl[0].pool.U = 2; s.pl[0].pool.W = 3; E.act(s, 0, { a: 'cast', id }); both(s); pick(s, w); eq([s.pend.type, s.pend.cost], ['pay', '1WW']); pay(s, true); eq(names(s, 0), ['dawnwarden']); }
{ const s = table(); cast2(s, 'skyfire', 0, { tgt: PL(1) }); drain(s); E.act(s, 0, { a: 'pass' }); cast2(s, 'kindrefusal', 1, { tgt: { k: 'st', i: s.stack[0].i } }); both(s); eq(s.pl[1].life, 20); for (let k = 0; k < 40 && s.pend.type !== 'pay'; k++) { drain(s); E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); } E.act(s, 0, { a: 'pay', yes: true }); E.act(s, 0, { a: 'pay', yes: false }); to(s, 'main1', 1); eq([s.pl[0].hand.length, s.pl[1].hand.length], [1, 2], 'up to two'); }
{ const s = table(), r = put(s, 'emberwyrm', 1); cast(s, 'coldanswer', 0, B(r)); eq(alive(s, r), false); }
{ const s = table(), o = put(s, 'oldman', 0), a = put(s, 'pridecub', 1), b = put(s, 'dawnwarden', 1); eq(E.options(s, 0).find(x => x.a === 'use').targets, [B(a)]); use(s, o, B(a)); eq(a.ctl, 0); a.ep += 3; E.settle(s); eq(a.ctl, 1, 'too strong for him'); eq(b.ctl, 1); }
{ const s = table(), l = put(s, 'shoal', 0); cast(s, 'springtide', 0); drain(s); E.act(s, 0, { a: 'mana', i: l.i }); eq(s.pl[0].pool.U, 2); }
{ const s = table(); cast(s, 'aircastle', 0); eq(s.pl[0].life, 40); const m = s.bf[0]; to(s, 'main1', 1); eq(alive(s, m), true); to(s, 'main1', 0); eq([alive(s, m), s.pl[0].life], [false, 20], 'upkeep not paid'); }
{ const s = table(); give(s, 'fen', 0); s.pl[1].gy.push(card(s, 'fen', 1)); const id = cast(s, 'turnedsky', 0); eq([s.pl[0].hand.length, s.pl[1].hand.length, s.pl[0].gy, s.pl[1].gy], [7, 7, [id], []]); }
{ const s = table(); cast2(s, 'skyfire', 0, { tgt: PL(1) }); drain(s); E.act(s, 0, { a: 'pass' }); const f = give(s, 'ironrefusal', 1), u = give(s, 'insight', 1); E.act(s, 1, { a: 'cast', id: f, pitch: u, tgt: { k: 'st', i: s.stack[0].i } }); both(s); eq([s.pl[1].life, s.pl[1].ex, s.stack.length], [19, [u], 0]); }

/* black */
{ const s = table({ active: 1 }); put(s, 'masterbelow', 0); const c = put(s, 'pridecub', 0); while (s.pend.type !== 'choose') E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); pick(s, c.i); eq(alive(s, c), false); to(s, 'main1', 1); to(s, 'main1', 0); eq(s.pl[0].life, 13); }
{ const s = table(), f = put(s, 'fenstallion', 0); eq(E.pow(s, f), 0); put(s, 'fen', 0); put(s, 'rotwood', 0); eq([E.pow(s, f), E.tou(s, f)], [2, 2]); }
{ const s = table(), q = put(s, 'shrinkqueen', 0), t = put(s, 'emberwyrm', 1); use(s, q, B(t)); eq([E.pow(s, t), E.tou(s, t)], [0, 2]); to(s, 'main1', 1); eq(E.pow(s, t), 5); }
{ const s = table(), g = put(s, 'gravefeeder', 0); for (let k = 0; k < 2; k++) cast(s, 'skyfire', 0, B(put(s, 'pridecub', 1))); to(s, 'end'); eq(g.ctr, 2); }
{ const s = table(), a = put(s, 'pridecub', 1), b = put(s, 'dawnwarden', 1), r = put(s, 'ironram', 1); put(s, 'hungrydark', 0); while (s.pend.type !== 'choose') { drain(s); E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); } eq([s.pend.p, s.pend.opts], [1, [a.i, b.i]]); pick(s, a.i); eq([alive(s, a), alive(s, b), alive(s, r)], [false, true, true]); }
{ const s = table(); put(s, 'muffling', 1); cast2(s, 'skyfire', 0, { tgt: PL(1) }); eq(s.pend.type, 'pay'); pay(s, false); eq(s.stack.length, 0); cast2(s, 'skyfire', 0, { tgt: PL(1) }); pay(s, true); both(s); eq(s.pl[1].life, 17); }
{ const s = table(); put(s, 'miserchains', 0); const f = give(s, 'fen', 0), n = s.pl[0].lib.length; cast(s, 'eldermemory', 0, PL(0)); pick(s, f); pick(s, s.pend.opts[0]); pick(s, s.pend.opts[0]); eq([s.pl[0].hand.length, s.pl[0].lib.length], [1, n - 3]); const z = table(); put(z, 'miserchains', 0); const m = z.pl[1].lib.length; cast(z, 'eldermemory', 0, PL(1)); eq([z.pl[1].hand.length, z.pl[1].lib.length, z.pl[1].gy.length], [0, m - 3, 3]); }
{ const s = table(), a = card(s, 'dawnwarden', 0), b = card(s, 'emberwyrm', 1); s.pl[0].gy.push(a); s.pl[1].gy.push(b); const id = cast(s, 'nightreturn', 0); eq(s.pl[0].ex, [id]); to(s, 'main1', 1); to(s, 'main1', 0); eq(s.bf.length, 0); to(s, 'main1', 1); to(s, 'main1', 0); eq([names(s, 0), names(s, 1), s.pl[0].gy.includes(id)], [['dawnwarden'], ['emberwyrm'], true]); }
{ const s = table(), b = put(s, 'blackhand', 0); s.pl[0].pool.B = 2; use(s, b, undefined, { n: 1 }); eq(E.pow(s, b), 3); }
{ const s = table(), t = put(s, 'pridecub', 1); cast(s, 'drinkdeep', 0, B(t), 4); eq([alive(s, t), s.pl[0].life], [false, 21]); const z = table(); for (let k = 0; k < 6; k++) put(z, 'crag', 0); put(z, 'fen', 0); put(z, 'fen', 0); give(z, 'drinkdeep', 0); eq(E.options(z, 0).find(o => o.a === 'cast').maxX, 1, 'X only from black mana'); }
{ const s = table(), n = s.pl[0].lib.length; cast(s, 'rashbargain', 0); const id = s.pend.opts[0], d = s.cards[id].d; pick(s, id); eq([s.pl[0].hand.length === 0 || s.cards[s.pl[0].hand[0]].d === d, s.pl[0].ex.length >= 6, s.pl[0].lib.length + s.pl[0].ex.length + s.pl[0].hand.length], [true, true, n]); }
{ const s = table(); put(s, 'baddreams', 0); cast(s, 'eldermemory', 0, PL(1)); eq(s.pl[1].life, 17); }
{ const s = table(), h = give(s, 'skyfire', 1), a = put(s, 'pridecub', 1); put(s, 'crag', 1); cast(s, 'borrowedvoice', 0); pick(s, h); eq(s.pend.type, 'aim'); E.act(s, 0, { a: 'aim', tgt: B(a) }); eq(s.stack[0].ctl, 1); both(s); eq(alive(s, a), false); }
{ const s = table(), a = put(s, 'dawnwarden', 1), b = put(s, 'pridecub', 1); cast2(s, 'spreadrot', 0, { tgts: [B(a), B(b)] }); both(s); eq([E.pow(s, a), E.tou(s, a), alive(s, b)], [2, 3, false]); cast2(s, 'spreadrot', 0, { tgts: [B(a)] }); both(s); eq([E.pow(s, a), E.tou(s, a)], [-2, 1]); }
{ const s = table(), id = card(s, 'sandtyrant', 0); s.pl[0].gy.push(id); cast(s, 'onemorenight', 0); const m = s.bf[0]; fight(s, [m]); eq(s.pl[1].life, 15); to(s, 'end'); eq([alive(s, m), s.pl[0].ex], [false, [id]]); }
{ const s = table(), x = put(s, 'sickness', 0), a = put(s, 'pridecub', 1); s.pl[0].pool.B = 1; use(s, x); eq([alive(s, a), s.pl[0].life, s.pl[1].life], [false, 19, 19]); to(s, 'end'); eq(alive(s, x), false); }
{ const s = table(), a = put(s, 'emberwyrm', 1), b = put(s, 'dawnwarden', 1); cast2(s, 'twourns', 0, { tgts: [B(a), B(b)] }); both(s); eq([s.pl[1].ex.length, s.pl[0].life], [2, 15]); put(s, 'pridecub', 1); give(s, 'twourns', 0); rich(s, 0); eq(E.options(s, 0).some(o => o.a === 'cast'), false, 'needs two'); }
{ const s = table(), a = put(s, 'graveknight', 1), b = put(s, 'pridecub', 0); put(s, 'blackmoon', 0); eq([E.pow(s, a), E.pow(s, b)], [3, 2]); }
{ const s = table(), a = put(s, 'graveknight', 0), b = put(s, 'pridecub', 0); cast(s, 'wickedvigor', 0, B(a)); eq([E.pow(s, a), E.tou(s, a), E.pow(s, b), E.tou(s, b)], [4, 3, 2, 1], 'only the creature it is on'); }

/* red */
{ const s = table(); cast(s, 'leapingfire', 0, PL(1)); eq(s.pl[1].life, 17); eq(s.pend.type, 'act', 'no red mana to answer with'); put(s, 'crag', 1); put(s, 'crag', 1); cast(s, 'leapingfire', 0, PL(1)); eq([s.pend.type, s.pend.p], ['pay', 1]); pay(s, true); E.act(s, 1, { a: 'aim', tgt: PL(0) }); both(s); eq([s.pl[0].life, s.pl[1].life], [17, 14]); }
{ const s = table(), q = put(s, 'quarry', 1), b = put(s, 'saltmeadow', 1), m = put(s, 'hedgemaze', 1), f = put(s, 'fen', 1); put(s, 'redmoon', 0); eq([E.manaOf(s, q), E.manaOf(s, b), E.manaOf(s, m), E.manaOf(s, f)], ['R', 'R', 'R', 'B']); eq(E.sources(s, 1).length, 4); }
{ const s = table(), a = put(s, 'groveape', 0); eq(E.pow(s, a), 1); put(s, 'burntgrove', 0); eq([E.pow(s, a), E.tou(s, a)], [2, 3]); }
{ const s = table(); cast(s, 'goblinchief', 0); const g = s.bf.find(m => m.d.id === 'goblin'); eq([names(s, 0), E.pow(s, g)], [['goblin', 'goblin', 'goblinchief'], 2]); const b = put(s, 'dawnwarden', 1); eq(E.canBlock(s, b, g), true); put(s, 'crag', 1); eq(E.canBlock(s, b, g), false); cast2(s, 'throwgoblin', 0, { tgt: PL(1), sac: g.i }); both(s); eq([s.pl[1].life, names(s, 0).length], [15, 2]); }
{ const s = table(), a = put(s, 'oathknight', 1), b = put(s, 'pridecub', 1); cast(s, 'scald', 0, B(a)); eq(alive(s, a), false); cast2(s, 'wildburst', 0, { x: 4, tgts: [B(b), PL(1)] }); eq(E.COL.reduce((n, c) => n + s.pl[0].pool[c], 0), 40 - 2 + 8 - 8 - 6 + 2 - 0, 'XR and one more') ; both(s); eq([alive(s, b), s.pl[1].life], [false, 18]); }
{ const s = table({ active: 1 }), id = card(s, 'forgehammer', 0); s.pl[0].gy.push(id); for (let k = 0; k < 5; k++) put(s, 'crag', 0); while (!(s.active === 0 && s.step === 'upkeep' && s.pend.p === 0)) E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); E.act(s, 0, { a: 'gy', id }); eq(s.pl[0].hand, [id]); const z = table(); cast(z, 'forgehammer', 0, PL(1)); eq(z.pl[1].life, 17); }
{ const s = table(), u = put(s, 'deepdjinn', 1); cast(s, 'hotanswer', 0, B(u)); eq(alive(s, u), false); }
{ const s = table(); cast2(s, 'skyfire', 0, { tgt: PL(1) }); cast2(s, 'splitflame', 0, { tgt: { k: 'st', i: s.stack[0].i } }); both(s); eq(s.pend.type, 'aim'); E.act(s, 0, { a: 'aim', tgt: PL(1) }); both(s); both(s); eq(s.pl[1].life, 14); const z = table(); cast2(z, 'eldermemory', 0, { tgt: PL(0) }); cast2(z, 'splitflame', 0, { tgt: { k: 'st', i: z.stack[0].i } }); both(z); E.act(z, 0, { a: 'aim', tgt: PL(0) }); both(z); both(z); eq(z.pl[0].hand.length, 6); }
{ const s = table(), a = put(s, 'ironram', 1), b = put(s, 'sunloop', 0), c = put(s, 'pridecub', 1); cast(s, 'ruststorm', 0); eq([alive(s, a), alive(s, b), alive(s, c)], [false, false, true]); }
{ const s = table(), l = put(s, 'fen', 1), m = put(s, 'fen', 1), r = put(s, 'ironram', 1); cast(s, 'rockrain', 0, B(l)); cast(s, 'sackcity', 0, B(r)); eq([alive(s, l), alive(s, r)], [false, false]); const e = put(s, 'baddreams', 1); put(s, 'pridecub', 0); cast(s, 'glacierbreak', 0); eq([s.bf, alive(s, m)], [[e], false]); }
{ const s = table(), f = put(s, 'dawnwarden', 1), g = put(s, 'oathknight', 1); cast(s, 'groundshaker', 0, undefined, 3); eq([alive(s, f), f.dmg, alive(s, g), s.pl[0].life, s.pl[1].life], [true, 0, false, 17, 17]); cast(s, 'greatwind', 0, undefined, 4); eq([alive(s, f), s.pl[1].life], [false, 13]); }
{ const s = table(), l = put(s, 'saltmeadow', 1); put(s, 'manaflood', 0); s.pend.p = 1; E.act(s, 1, { a: 'mana', i: l.i, c: 'U' }); eq(s.pl[1].pool.U, 2); }

/* green */
{ const s = table(), f = put(s, 'brightfinch', 0), e = put(s, 'woodelf', 0), y = put(s, 'woodelf', 0, { sick: true }); eq(E.sources(s, 0).length, 2); E.act(s, 0, { a: 'mana', i: f.i, c: 'B' }); E.act(s, 0, { a: 'mana', i: e.i }); eq([s.pl[0].pool.B, s.pl[0].pool.G, y.tapped], [1, 1, false]); }
{ const s = table({ active: 1 }), f = put(s, 'forestheart', 0); to(s, 'main1', 0); eq([s.pl[0].life, alive(s, f)], [12, true]); }
{ const s = table({ active: 1 }); put(s, 'greendjinn', 0); const a = put(s, 'pridecub', 1), b = put(s, 'dawnwarden', 0); put(s, 'grove', 0); while (s.pend.type !== 'choose') E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); pick(s, a.i); eq(E.canBlock(s, b, a), false); to(s, 'main1', 1); eq(E.canBlock(s, b, a), false, 'lasts through their turn'); }
{ const s = table(), g = put(s, 'greatworm', 0), t = put(s, 'stonegazer', 1); eq([E.pow(s, g), E.tou(s, g)], [6, 4]); fight(s, [g], { [t.i]: g.i }); to(s, 'main2'); eq([alive(s, g), alive(s, t)], [false, false]); }
{ const s = table(), r = put(s, 'stonerooster', 0), b = put(s, 'deepdjinn', 1); fight(s, [r], { [b.i]: r.i }); to(s, 'main2'); eq(alive(s, b), false); }
{ const s = table(), w = put(s, 'oldwillow', 0); put(s, 'poisonbeetle', 1); eq(E.targets(s, 1, 'creature', 'R').length + E.targets(s, 0, 'creature', 'R').length, 0); s.pl[0].pool.G = 1; use(s, w); eq([E.targets(s, 0, 'creature', 'G').length, E.targets(s, 1, 'creature', 'G').length], [1, 0]); }
{ const s = table(), id = give(s, 'forestguide', 0); E.act(s, 0, { a: 'guide', id }); eq([s.pl[0].pool.G, s.pl[0].ex], [1, [id]]); }
{ const s = table(), a = put(s, 'sandtyrant', 0), b = put(s, 'pridecub', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i] }); both(s); E.act(s, 1, { a: 'block', map: { [b.i]: a.i } }); cast(s, 'redrage', 0, B(a)); to(s, 'main2'); eq(s.pl[1].life, 11); to(s, 'end'); eq(alive(s, a), false); }
{ const s = table(), id = card(s, 'orchid', 0); s.pl[0].gy.push(id); cast(s, 'secondspring', 0, { k: 'gy', id }); eq(s.pl[0].hand, [id]); }
{ const s = table({ active: 1 }); put(s, 'whisperingshelves', 0); while (s.pend.type !== 'pay') E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); pay(s, true); eq([s.pl[0].hand.length, s.pend.op], [3, 'shelf']); const [a, b] = s.pend.opts; pick(s, a, b); pay(s, true); pay(s, false); eq([s.pl[0].life, s.pl[0].hand.length, s.pl[0].lib[0]], [16, 2, b]); }
{ const s = table(), a = put(s, 'pridecub', 0); cast(s, 'suddengrowth', 0, B(a)); eq([E.pow(s, a), E.tou(s, a)], [5, 4]); }
{ const s = table(), a = give(s, 'emberwyrm', 0), b = give(s, 'fen', 1), c = give(s, 'orchid', 0); give(s, 'skyfire', 0); cast(s, 'everybodyin', 0); eq(s.pend.opts.length, 2); pick(s, a); pick(s, b); pick(s, c); eq([names(s, 0), names(s, 1), s.pend.type], [['emberwyrm', 'orchid'], ['fen'], 'act']); }
{ const s = table(), a = put(s, 'pridecub', 0, { sick: true }); put(s, 'openroad', 1); eq(E.attackers(s), [a]); put(s, 'muffling', 0); E.settle(s); eq(names(s, 1), [], 'one World'); }
{ const s = table(); put(s, 'breakneck', 0); for (let k = 0; k < 3; k++) E.act(s, 0, { a: 'land', id: give(s, 'grove', 0) }); eq([names(s, 0).length, s.pl[0].life], [4, 18]); }
{ const s = table(), id = lib(s, 'greatworm', 0); cast(s, 'beastcall', 0); pick(s, id); eq(s.pl[0].lib[0], id); }
{ const s = table(); cast(s, 'openvein', 0); drain(s); E.act(s, 0, { a: 'bleed', x: 12 }); eq([s.pl[0].life, s.pl[0].pool.C], [8, 12]); bad(() => E.act(s, 0, { a: 'bleed', x: 8 })); }

/* artifacts */
{ const s = table({ active: 1 }), d = put(s, 'debtengine', 0); put(s, 'crag', 0); s.pl[0].pool.C = 0; d.tapped = true; to(s, 'main1', 0); eq([d.tapped, s.pl[0].life], [true, 19]); for (let k = 0; k < 4; k++) put(s, 'crag', 0); to(s, 'main1', 1); while (s.pend.type !== 'pay') E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); pay(s, true); eq([d.tapped, s.pl[0].life], [false, 19]); }
{ const s = table(), m = put(s, 'tumblingmoon', 0), t = [1, 2, 3].map(() => put(s, 'pridecub', 1)); s.pl[0].pool.C = 1; use(s, m, B(t[1])); eq([alive(s, t[1]), alive(s, m)], [false, false]); }
{ const s = table(), o = put(s, 'ashenorb', 0), l = put(s, 'fen', 0); use(s, o, undefined, { sac: l.i }); eq([s.pl[0].life, alive(s, l)], [22, false]); }
{ const s = table(); put(s, 'endlesswell', 0); to(s, 'main1', 1); eq(s.pl[1].hand.length, 2); }
{ const s = table({ active: 1 }); put(s, 'winterstone', 1); const l = [1, 2, 3].map(() => put(s, 'fen', 0, { tapped: true })); while (s.pend.type !== 'choose') E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); pick(s, l[1].i); eq(l.map(m => m.tapped), [true, false, true]); }
{ const s = table(), c = put(s, 'claywalker', 0); E.destroy(s, c.i); eq(s.pl[0].pool.C, 4); }
{ const s = table(), t = put(s, 'tripod', 0); eq(E.pow(s, t), 4); use(s, t, PL(1)); eq([t.ctr, s.pl[1].life], [2, 19]); }
{ const s = table({ active: 1 }), g = put(s, 'sleepinggiant', 0, { tapped: true }); for (let k = 0; k < 9; k++) put(s, 'fen', 0); while (!(s.active === 0 && s.step === 'upkeep' && s.pend.p === 0)) E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); eq(g.tapped, true); use(s, g); eq(g.tapped, false); }
{ const s = table(), r = put(s, 'candlerack', 0), l = [1, 2, 3].map(() => put(s, 'fen', 0, { tapped: true })); s.pl[0].pool.C = 2; eq(E.options(s, 0).find(o => o.a === 'use').multi, [1, 2]); E.act(s, 0, { a: 'use', i: r.i, n: 0, tgts: [B(l[0]), B(l[2])] }); both(s); eq(l.map(m => m.tapped), [false, true, false]); }
{ const s = table(), h = put(s, 'foolshood', 0), n = s.pl[1].lib.length; s.pl[0].pool.C = 2; use(s, h, PL(1)); pick(s, ...s.pend.opts.slice(0, 3)); eq([s.pl[1].lib.length, s.pl[1].ex.length], [n - 3, 3]); }
{ const s = table(), d = put(s, 'crackeddiamond', 0); give(s, 'fen', 0); E.act(s, 0, { a: 'mana', i: d.i, c: 'G' }); eq([s.pl[0].pool.G, s.pl[0].hand.length, alive(s, d)], [3, 0, false]); }
{ const s = table(), q = put(s, 'barbedquiver', 0), t = put(s, 'dawnwarden', 1); use(s, q, B(t)); eq([E.pow(s, t), E.tou(s, t), q.n], [3, 3, 2]); q.n = 0; to(s, 'main1', 1); to(s, 'main1', 0); eq(alive(s, q), false); }
{ const s = table(), m = put(s, 'forgetmill', 0); s.pl[0].pool.C = 2; use(s, m, PL(1)); eq(s.pl[1].gy.length, 2); }
{ const s = table({ active: 1 }), m = put(s, 'lookingglass', 0); s.pl[0].life = 4; while (!(s.active === 0 && s.step === 'upkeep' && s.pend.p === 0)) E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : { a: 'pass' }); use(s, m); eq(s.pl.map(P => P.life), [20, 4]); }
{ const s = table(), k = put(s, 'smokemask', 0), d = give(s, 'dreadengine', 0); s.pl[0].pool.C = 1; use(s, k, undefined, { x: 1 }); pick(s, d); const m = s.bf.find(m => m.id === d); eq([m.d.id, E.pow(s, m)], ['masked', 2]); m.sick = false; fight(s, [m]); eq([s.pl[1].life, m.d.id], [8, 'dreadengine'], 'no price when it turns up'); }
{ const s = table(), a = put(s, 'greatworm', 0), b = put(s, 'greatworm', 0); cast(s, 'dreadengine', 0); pick(s, a.i, b.i); eq(names(s, 0), ['dreadengine']); cast(s, 'dreadengine', 0); pick(s); eq(names(s, 0), ['dreadengine']); }

/* legends */
{ const s = table({ active: 1 }), o = put(s, 'oldking', 0); to(s, 'main1', 0); eq(alive(s, o), false, 'upkeep not paid'); const z = table(), k = put(z, 'oldking', 0); give(z, 'fen', 1); give(z, 'fen', 1); fight(z, [k]); eq([z.pl[1].life, z.pl[1].hand.length], [13, 0]); const x = table(); put(x, 'oldking', 0); put(x, 'oldking', 1); E.settle(x); eq([names(x, 0).length, names(x, 1).length], [1, 0], 'one of each legend'); }
{ const s = table(), r = put(s, 'swampregent', 0), b = put(s, 'dawnwarden', 1); cast(s, 'bargain', 1 - 1); eq(s.pl[0].life, 21); eq(E.canBlock(s, b, r), true); put(s, 'fen', 1); eq(E.canBlock(s, b, r), false); }
{ const s = table(), a = put(s, 'sandtyrant', 0), q = put(s, 'quietabbot', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i] }); E.act(s, 0, { a: 'pass' }); rich(s, 1); use(s, q); drain(s); wait(s); eq(s.pl[1].life, 20); }
{ const s = table(), r = put(s, 'runedragon', 0), b = put(s, 'deepdjinn', 1), c = put(s, 'stormkite', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [r.i] }); both(s); E.act(s, 1, { a: 'block', map: { [b.i]: r.i, [c.i]: r.i } }); eq([E.pow(s, r), E.tou(s, r)], [9, 9]); }
{ const s = table(), d = put(s, 'courtdragon', 0), a = put(s, 'pridecub', 0); eq(E.tou(s, a), 3); a.tapped = true; eq(E.tou(s, a), 1); s.pl[0].pool.W = 1; use(s, d); eq(E.tou(s, d), 10); }
{ const s = table(), d = put(s, 'plainsdragon', 0), f = put(s, 'stormkite', 1); fight(s, [d], { [f.i]: d.i }); eq(s.pl[1].life, 15); }
{ const s = table(), d = put(s, 'fangdragon', 0); s.pl[0].pool.G = 1; s.pl[0].pool.B = 1; use(s, d); use(s, d, undefined, { n: 2 }); eq(E.pow(s, d), 9); }
{ const s = table(), d = put(s, 'blacksword', 0); put(s, 'fen', 0); put(s, 'quarry', 0); eq(E.pow(s, d), 2); }
{ const s = table(), k = put(s, 'dreamkeeper', 0); E.act(s, 0, { a: 'use', i: k.i, n: 0 }); eq([k.n, s.pl[0].pool.C], [6, 1]); use(s, k, undefined, { n: 1 }); E.hurt(s, put(s, 'fen', 1), B(k), 1); eq([k.dmg, k.n], [0, 5]); }
{ const s = table(), r = put(s, 'umberronin', 0), t = put(s, 'dawnwarden', 1, { tapped: true }); eq(E.targets(s, 1, 'creature', { col: 'U', aura: true }).some(x => x.i === r.i), false); rich(s, 0); use(s, r, B(t)); eq(alive(s, t), false); }
{ const s = table(); cast(s, 'twinbrothers', 0); eq(names(s, 0), ['twin', 'twinbrothers']); E.destroy(s, s.bf[0].i); eq(s.bf.length, 0); }
{ const s = table(), q = put(s, 'captivequeen', 0), t = put(s, 'dawnwarden', 1); use(s, q, B(t)); eq(t.ctl, 0); to(s, 'main1', 1); to(s, 'main1', 0); eq([q.tapped, t.ctl], [true, 0]); E.destroy(s, q.i); E.settle(s); eq(alive(s, t), false); }
{ const s = table(), h = put(s, 'kindhippo', 0); rich(s, 0); use(s, h); use(s, h, undefined, { n: 1 }); eq([E.has(s, h, 'fly'), E.has(s, h, 'trample'), s.pl[1].life, names(s, 1)], [true, true, 22, ['smallhippo']]); use(s, h, undefined, { n: 2 }); pay(s, true); eq([alive(s, h), s.pl[1].hand.length, s.pl[0].hand.length], [false, 1, 1]); }
{ const s = table(), b = put(s, 'firstbaron', 0), v = put(s, 'cryptbaron', 0); use(s, b, B(v)); E.destroy(s, v.i); eq([alive(s, v), v.tapped], [true, true]); b.tapped = false; fight(s, [b], {}); eq(s.pl[1].life, 15); const z = table(), w = put(z, 'firstbaron', 0), k = put(z, 'stormkite', 1); fight(z, [w], { [k.i]: w.i }); eq(w.ctr, 2); }
{ const s = table(), j = put(s, 'stormjar', 0); give(s, 'fen', 0); s.pl[0].pool.C = 2; use(s, j, PL(1)); eq([s.pl[1].life, s.pl[0].hand.length], [18, 0]); }
{ const s = table(), l = s.pl[0].lib.slice(5, 10); cast(s, 'deepreading', 0); pay(s, true); eq(s.pend.type, 'pay'); pay(s, false); eq(s.pend.opts, l); pick(s, ...l.slice().reverse()); eq([s.pl[0].lib.slice(0, 5), s.pl[0].life], [l.slice().reverse(), 19]); }

{ const s = table(), a = put(s, 'pridecub', 0), b = put(s, 'dawnwarden', 0); for (let k = 0; k < 2; k++) E.ask(s, { p: 0, zone: 'bf', opts: [a.i, b.i], n: 1, op: 'sacrifice' }); s.pend = null; E.run(s); pick(s, a.i); eq(s.pend.opts, [b.i], 'a queued question drops what has already left'); }

/* building a deck */
const BD = require('./build.js');
for (const [k, d] of Object.entries(E.DECKS)) eq(BD.ready(d.list), true, k + ' is a legal deck');
for (const id of BD.ONE) eq(!!E.C[id], true, id);
eq([BD.limit('skyfire'), BD.limit('orchid'), BD.limit('meadow')], [4, 1, 100]);
for (const cs of [[], ['W'], ['U'], ['B'], ['R'], ['G'], ['R', 'G'], ['W', 'U', 'B'], ['W', 'U', 'B', 'R', 'G']]) { const l = BD.finish({}, cs), a = BD.advice(l); eq([BD.size(l), BD.ready(l), !!a.lands, !!a.c], [60, true, false, false], 'finished ' + cs); }
{ const l = BD.finish({ skyfire: 4, groveape: 3 }); eq([l.skyfire, l.groveape >= 3, BD.ready(l)], [4, true, true]); eq(BD.finish({ meadow: 70 }), { meadow: 70 }); }
{ const nm = id => [E.C[id].name], d = { name: 'Test', list: E.DECKS.patrol.list }, r = BD.fromText(BD.toText(d, id => nm(id)[0]), nm); eq([r.name, r.list, r.bad, r.cut], ['Test', d.list, [], 0]); }
{ const r = BD.fromText('Deck: <b>x\n9 skyfire\n2x Midnight Orchid\nMeadow\n3 Nope\n__proto__\n', id => [E.C[id].name]); eq([r.name, r.list, r.bad, r.cut], ['bx', { skyfire: 4, orchid: 1, meadow: 1 }, ['3 Nope', '__proto__'], 6]); }
eq(BD.clean({ skyfire: 9, constructor: 2, soldier: 1, meadow: -1, fen: 1.5 }), { skyfire: 4 });
const anyDeck = n => { // any legal pile of cards: four of everything can meet anything
  const dice = { rng: n * 31 + 5 }, R = k => E.rand(dice, k), out = {}, spells = BD.POOL.filter(d => d.t !== 'land'), odd = BD.POOL.filter(d => d.t === 'land' && !d.basic); let k = 0;
  while (k < 34) { const d = spells[R(spells.length)], m = Math.min(BD.limit(d.id) - (out[d.id] || 0), 1 + R(4), 34 - k); if (m > 0) { out[d.id] = (out[d.id] || 0) + m; k += m; } }
  while (k < 44) { const d = odd[R(odd.length)], m = Math.min(BD.limit(d.id) - (out[d.id] || 0), 1 + R(3), 44 - k); if (m > 0) { out[d.id] = (out[d.id] || 0) + m; k += m; } }
  const cs = BD.cols(out).slice(0, 3); for (let i = 0; k < 60; i++, k++) { const id = BD.POOL.find(d => d.basic && d.mana === (cs[i % cs.length] || 'W')).id; out[id] = (out[id] || 0) + 1; }
  return { list: out };
};
/* modern rules */
{ const M = (o) => { const s = table(o); s.modern = true; return s; }, blk = (s, atk, bl) => { drain(s); both(s); E.act(s, s.pend.p, { a: 'attack', ids: atk.map(m => m.i) }); both(s); E.act(s, s.pend.p, { a: 'block', map: Object.fromEntries(bl.map(([b, a]) => [b.i, a.i])) }); };
  { const s = M(), l = put(s, 'meadow', 0); E.act(s, 0, { a: 'mana', i: l.i }); both(s); eq([s.pl[0].life, s.pl[0].pool.W], [20, 0], 'no mana burn'); }
  { const s = M(), a = put(s, 'pridecub', 0), b = put(s, 'pridecub', 1); blk(s, [a], [[b, a]]); b.tapped = true; both(s); eq([alive(s, a), alive(s, b)], [false, false], 'tapped blocker hits back'); }
  { const s = table(), a = put(s, 'pridecub', 0), b = put(s, 'pridecub', 1); fight(s, [a], { [b.i]: a.i }); const z = table(), c = put(z, 'pridecub', 0), d = put(z, 'pridecub', 1); blk(z, [c], [[d, c]]); d.tapped = true; both(z); eq([alive(z, c), alive(z, d)], [true, false], 'classic: it does not'); }
  for (const now of [true, false]) { const s = table({ active: 1 }); s.modern = now; put(s, 'thumbscrew', 1); s.pl[0].hand = []; to(s, 'end', 1); const t = s.bf[0]; t.tapped = true; to(s, 'upkeep', 0); eq(s.pl[0].life, now ? 17 : 20, 'tapped artifact'); }
  for (const now of [true, false]) { const s = table({ active: 1 }); s.modern = now; put(s, 'endlesswell', 1, { tapped: true }); const n = s.pl[0].hand.length; to(s, 'main1', 0); eq(s.pl[0].hand.length - n, 1, 'the well says untapped in both'); }
  { const s = M(), a = put(s, 'blacksword', 0), b = put(s, 'blacksword', 1); for (const p of [0, 1]) put(s, 'fen', p); E.act(s, 0, { a: 'pass' }); eq([alive(s, a), alive(s, b)], [true, true], 'one legend each'); }
  { const s = M(), a = put(s, 'swampregent', 0), id = give(s, 'swampregent', 0); rich(s, 0); E.act(s, 0, { a: 'cast', id }); both(s); eq([s.pend.type, s.pend.op, s.pend.p, s.pend.opts.length], ['choose', 'legend', 0, 2]); const n = s.pend.opts.find(i => i !== a.i); E.act(s, 0, { a: 'choose', ids: [n] }); eq([alive(s, a), !!E.perm(s, n), s.pend.type], [false, true, 'act'], 'you choose which legend stays'); }
  { const s = M(), a = put(s, 'greatworm', 0), b = put(s, 'greendjinn', 1), c = put(s, 'pridecub', 1); blk(s, [a], [[b, a], [c, a]]); eq(s.pend.type, 'act', 'no lining up'); both(s); eq([s.pend.type, s.pend.p, s.pend.n], ['split', 0, 6]);
    bad(() => E.act(s, 0, { a: 'split', dmg: { [b.i]: 5 } })); bad(() => E.act(s, 0, { a: 'split', dmg: { [b.i]: 3, [c.i]: 2 } }), 'all of it'); bad(() => E.act(s, 0, { a: 'split', dmg: { [b.i]: 7, [c.i]: -1 } }));
    eq(E.deal(s, s.pend), { [c.i]: 1, [b.i]: 5 }); E.act(s, 0, { a: 'split', dmg: { [b.i]: 4, [c.i]: 2 } }); eq([alive(s, a), alive(s, b), b.dmg, alive(s, c)], [false, true, 4, false], 'free split'); }
  { const s = M(), a = put(s, 'forestheart', 0), b = put(s, 'pridecub', 1), c = put(s, 'whitehand', 1); blk(s, [a], [[b, a], [c, a]]); both(s); bad(() => E.act(s, 0, { a: 'split', dmg: { [b.i]: 0, [c.i]: 1 } }), 'kill all before trampling'); E.act(s, 0, { a: 'split', dmg: { [b.i]: 1, [c.i]: 1 } }); eq([s.pl[1].life, alive(s, b), alive(s, c)], [14, false, false], 'tramples over'); }
  { const s = M(), a = put(s, 'oathknight', 0), b = put(s, 'pridecub', 1), c = put(s, 'pridecub', 1); blk(s, [a], [[b, a], [c, a]]); both(s); eq(s.pend.type, 'split'); E.act(s, 0, { a: 'split', dmg: E.deal(s, s.pend) }); eq([alive(s, a), alive(s, b), alive(s, c)], [true, false, false], 'first strike split lands first'); }
  { const s = E.newGame({ seed: 9, decks: ['tide', 'ember'], first: 1, modern: true }); eq([s.pend.type, s.pend.p, s.step], ['mull', 1, null]); E.act(s, 1, { a: 'mull' }); const h = s.pl[0].hand.slice(); E.act(s, 0, { a: 'mull', again: true }); E.act(s, 0, { a: 'mull', again: true }); eq([s.pl[0].hand.length, String(h) === String(s.pl[0].hand), s.pend.n], [7, false, 2]); E.act(s, 0, { a: 'mull' });
    eq([s.pend.op, s.pend.n], ['bottom', 2]); const two = s.pend.opts.slice(0, 2); E.act(s, 0, { a: 'choose', ids: two }); eq([s.pl[0].hand.length, s.pl[0].lib.slice(-2)], [5, two]); to(s, 'main1'); eq([s.active, s.pl[1].hand.length], [1, 7], 'first player skips the draw'); to(s, 'main1', 0); eq(s.pl[0].hand.length, 6, 'second player draws'); }
  { const s = E.newGame({ seed: 9, decks: ['tide', 'ember'], modern: true }); for (let k = 0; k < 7; k++) E.act(s, 0, { a: 'mull', again: true }); bad(() => E.act(s, 0, { a: 'mull', again: true }), 'seven is the most'); }
  { const s = E.newGame({ seed: 9, decks: ['tide', 'ember'] }); eq([s.pend.type, !!s.modern], ['act', false], 'classic is the default'); }
}
/* wording checked against the official text */
{ for (const [c, x] of [['dread', 0], ['dayofruin', 0], ['scald', 3], ['burntoash', 5]]) { const s = table(), v = put(s, 'pridecub', 1); v.regen = 1; cast(s, c, 0, c === 'dayofruin' ? undefined : B(v), c === 'burntoash' ? x : undefined); eq(alive(s, v), false, c + ' stops regeneration'); } const s = table(), v = put(s, 'pridecub', 1); v.regen = 1; cast(s, 'skyfire', 0, B(v)); eq(alive(s, v), true, 'Skyfire does not'); }
{ for (const tapped of [false, true]) { const s = table({ active: 1 }), k = put(s, 'dreamkeeper', 0, { tapped }); k.n = 3; to(s, 'main1', 0); eq(k.n, tapped ? 3 : 4, 'only if he started the turn untapped'); } }
{ const s = table(), j = put(s, 'greatcrusade', 0), a = put(s, 'pridecub', 1); E.token(s, 'goblin', 1); E.act(s, 0, { a: 'pass' }); eq(s.pend.op, 'color'); E.act(s, 0, { a: 'choose', ids: ['R'] }); eq(alive(s, j), false, 'a token does not keep it'); }
for (const keep of [true, false]) { const s = table(), o = put(s, 'oldman', 0), a = put(s, 'pridecub', 1); use(s, o, B(a)); eq(a.ctl, 0); for (let k = 0; k < 60 && !(s.pend.type === 'pay'); k++) { drain(s); E.act(s, s.pend.p, s.pend.type === 'attack' ? { a: 'attack', ids: [] } : s.pend.type === 'choose' ? { a: 'choose', ids: s.pend.opts.slice(0, s.pend.n) } : { a: 'pass' }); } eq([s.pend.op, s.pend.p], ['letgo', 0]); E.act(s, 0, { a: 'pay', yes: keep }); eq([a.ctl, o.tapped], keep ? [0, true] : [1, false], 'you may let go'); }
{ const s = table(); s.modern = true; const a = put(s, 'pridecub', 0), l = put(s, 'hedgemaze', 0); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i] }); while (s.step !== 'damage') both(s); use(s, l, B(a)); eq([a.tapped, s.pl[1].life], [false, 18], 'modern: untap your own attacker after it hits'); }

/* explaining what hit you */
{ const T = require('./tale.js'), words = t => (t ? t.rows.map(r => r.t) : null);
  const foe = (cards, mine, tgt, x) => { const s = table({ active: 1 }), m = mine.map(c => put(s, c, 0)); const id = give(s, cards, 1); s.pl[1].pool = { W: 9, U: 9, B: 9, R: 9, G: 9, C: 9, A: 0 }; drain(s); to(s, 'main1', 1); s.pl[1].pool = { W: 9, U: 9, B: 9, R: 9, G: 9, C: 9, A: 0 }; const mv = { a: 'cast', id }; if (tgt) mv.tgt = tgt(m); if (x) mv.x = x; T.act(s, 1, mv); T.act(s, 1, { a: 'pass' }); return [words(T.act(s, 0, { a: 'pass' })), s]; };
  eq(foe('dread', ['dawnwarden'], m => B(m[0]))[0], ['Shadow on the Wall destroys your Dawn Warden']);
  eq(foe('skyfire', ['pridecub'], m => B(m[0]))[0], ['Skyfire does 3 damage and kills your Pride Cub']);
  eq(foe('skyfire', ['dawnwarden'], m => B(m[0]))[0], ['Skyfire does 3 damage to your Dawn Warden. It lives']);
  eq(foe('skyfire', [], () => PL(0))[0], ['Skyfire hits you for 3']);
  eq(foe('disarm', ['quietabbot'], m => B(m[0]))[0], ['Sword in the Field removes your Quiet Abbot from the game']);
  eq(foe('pridecub', ['dawnwarden'])[0], null, 'a new creature on the other side needs no stop');
  eq(E.watch, null, 'stops listening');
  for (const [mine, theirs, want] of [[['pridecub'], 'sandtyrant', ['Sand Tyrant (5/5) killed your Pride Cub']], [['greatworm'], 'sandtyrant', ['Sand Tyrant (5/5) killed your Great Green Worm', 'Your Great Green Worm killed Sand Tyrant']], [[], 'sandtyrant', ['Sand Tyrant (5/5) hits you for 5']]]) { const s = table({ active: 1 }), m = mine.map(c => put(s, c, 0)), a = put(s, theirs, 1); let got = null, hit = false; for (let k = 0; k < 40 && s.step !== 'main2'; k++) { const q = s.pend, t = T.act(s, q.p, q.type === 'attack' ? { a: 'attack', ids: [a.i] } : q.type === 'block' ? { a: 'block', map: { [m[0].i]: a.i } } : { a: 'pass' }); if (t && t.kind === 'The fight') got = t; } eq(words(got), want); }
  { const s = table(), w = put(s, 'pridecub', 0), id = give(s, 'dayofruin', 0); drain(s); s.pl[0].pool.W = 9; T.act(s, 0, { a: 'cast', id }); T.act(s, 0, { a: 'pass' }); eq([T.act(s, 1, { a: 'pass' }), alive(s, w)], [null, false], 'your own spell needs no telling'); }
}

/* bands */
for (const now of [false, true]) {
  const T = o => { const s = table(o); s.modern = now; return s; }, war = (s, ids, bands, bl) => { drain(s); both(s); E.act(s, s.pend.p, { a: 'attack', ids: ids.map(m => m.i), bands: bands.map(b => b.map(m => m.i)) }); both(s); if (s.pend.type === 'block') E.act(s, s.pend.p, { a: 'block', map: Object.fromEntries(bl.map(([b, a]) => [b.i, a.i])) }); }, sp = (s, l) => E.act(s, s.pend.p, { a: 'split', dmg: Object.fromEntries(l.map(([m, n]) => [m.i, n])) });
  { const s = T(), a = put(s, 'bannerman', 0), b = put(s, 'pridecub', 0), c = put(s, 'pridecub', 0); drain(s); both(s); const go = bands => E.act(s, 0, { a: 'attack', ids: [a, b, c].map(m => m.i), bands });
    bad(() => go([[b.i, c.i]]), 'nobody bands'); bad(() => go([[a.i, b.i, c.i]]), 'only one without banding'); bad(() => go([[a.i]])); bad(() => go([[a.i, b.i], [a.i, c.i]]), 'one band each'); go([[a.i, b.i]]); eq(s.bands, [[a.i, b.i]]); }
  { const s = T(), a = put(s, 'bannerman', 0), b = put(s, 'greatworm', 0), d = put(s, 'greendjinn', 1); war(s, [a, b], [[a, b]], [[d, a]]); eq(s.blocked.length, 2, 'block one, block all'); both(s); eq([s.pend.type, s.pend.p, s.pend.own, s.pend.n], ['split', 0, true, 4], 'the band decides'); sp(s, [[a, 4], [b, 0]]); eq([alive(s, a), alive(s, b), alive(s, d), s.pl[1].life], [false, true, false, 20], 'both hit the blocker, one soaks it'); }
  { const s = T(), a = put(s, 'mesamare', 0), b = put(s, 'pridecub', 0), d = put(s, 'oathknight', 1); war(s, [a, b], [[a, b]], [[d, b]]); eq(s.blocked.includes(a.i), true, 'a flier in the band is blocked too'); }
  { const s = T(), a = put(s, 'bannerman', 0), b = put(s, 'pridecub', 0); war(s, [a, b], [[a, b]], []); eq([s.pl[1].life], [20]); both(s); eq(s.pl[1].life, 17, 'unblocked band'); eq(s.bands.length === 0 || s.step === 'damage', true); }
  { const s = T(), w = put(s, 'greatworm', 0), a = put(s, 'bannerman', 1), b = put(s, 'greendjinn', 1); war(s, [w], [], [[a, w], [b, w]]); eq(s.pend.type, 'act', 'no lining up against a band'); both(s); eq([s.pend.p, s.pend.own], [1, true], 'defender decides'); sp(s, [[a, 6], [b, 0]]); eq([alive(s, a), alive(s, b), alive(s, w)], [false, true, false]); }
  { const s = T(), w = put(s, 'forestheart', 0), a = put(s, 'bannerman', 1); war(s, [w], [], [[a, w]]); both(s); eq([s.pl[1].life, alive(s, a)], [20, false], 'a banding blocker stops the trample'); }
  { const s = T(), w = put(s, 'siegetusk', 0), a = put(s, 'pridecub', 1); war(s, [w], [], [[a, w]]); both(s); eq(s.pl[1].life, 19, 'but a banding trampler still tramples'); }
  { const s = T(), a = put(s, 'bannerman', 0), k = put(s, 'oathknight', 0), d = put(s, 'graveknight', 1); war(s, [a, k], [[a, k]], [[d, a]]); while (s.pend.type === 'act') both(s); eq(E.deal(s, s.pend), { [a.i]: 0, [k.i]: 2 }, 'the one it cannot hurt takes it'); sp(s, [[a, 0], [k, 2]]); eq([alive(s, a), alive(s, k)], [true, true]); }
  { const s = T(), a = put(s, 'bannerman', 0), c = put(s, 'pinepack', 0), b = put(s, 'pridecub', 0), d = put(s, 'greatworm', 1), e = put(s, 'greendjinn', 1); war(s, [a, b, c], [[a, b, c]], [[d, a], [e, c]]); for (let k = 0; k < 20 && s.pend.type !== 'attack' && s.step !== 'main2'; k++) E.act(s, s.pend.p, s.pend.type === 'split' ? { a: 'split', dmg: E.deal(s, s.pend) } : s.pend.type === 'order' ? { a: 'order', ids: s.pend.opts } : { a: 'pass' }); eq([alive(s, a), alive(s, b), alive(s, c)].filter(x => !x).length, 1, 'two big blockers, one loss'); }
  { const s = T(), a = put(s, 'bannerman', 0), b = put(s, 'pridecub', 0), c = put(s, 'pinepack', 0), d = put(s, 'greatworm', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [a.i, b.i, c.i], bands: [[a.i, b.i, c.i]] }); E.destroy(s, c.i); both(s); E.act(s, 1, { a: 'block', map: { [d.i]: b.i } }); both(s); eq([s.pend.type, s.pend.opts.length], ['split', 2], 'one of the band died before blocks'); E.destroy(s, b.i); sp(s, [[a, 6], [b, 0]]); eq([alive(s, a), d.dmg], [false, 1], 'and one more while striking'); }
  { const s = T(), h = put(s, 'pacthelm', 0), a = put(s, 'pridecub', 0); s.pl[0].pool.C = 1; use(s, h, B(a)); eq(E.has(s, a, 'band'), true); to(s, 'main1', 1); eq(E.has(s, a, 'band'), false, 'one turn'); }
  { const s = T(), k = put(s, 'snowknight', 0); rich(s, 0); use(s, k); use(s, k, undefined, { n: 1 }); eq([E.pow(s, k), E.tou(s, k)], [2, 3]); }
  { const s = T(), g = put(s, 'stonegazer', 1), a = put(s, 'bannerman', 0), b = put(s, 'greatworm', 0); war(s, [a, b], [[a, b]], [[g, a]]); eq(s.stone.slice().sort(), [a.i, b.i].sort(), 'the whole band meets its eyes'); }
}
/* modern: responding between first strikes and regular damage */
{ const s = table(); s.modern = true; const k = put(s, 'oathknight', 0), g = put(s, 'greendjinn', 1); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [k.i] }); both(s); E.act(s, 1, { a: 'block', map: { [g.i]: k.i } }); both(s); eq([s.step, s.gap, g.dmg, k.dmg, s.pend.type], ['damage', true, 2, 0, 'act'], 'a pause'); const f = give(s, 'skyfire', 0); rich(s, 0); E.act(s, 0, { a: 'cast', id: f, tgt: B(g) }); both(s); eq([alive(s, g), s.gap], [false, true]); both(s); eq([alive(s, k), s.gap], [true, false], 'finished off in time'); }
{ const s = table(); s.modern = true; const k = put(s, 'whitehand', 0), g = put(s, 'greatworm', 1), j = put(s, 'stormkite', 0); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [k.i, j.i] }); both(s); E.act(s, 1, { a: 'block', map: { [g.i]: k.i } }); both(s); eq([s.gap, s.pl[1].life], [true, 18]); k.kwt.push('first'); both(s); eq([s.pl[1].life, g.dmg, alive(s, k)], [18, 2, false], 'gaining first strike late still strikes once'); }
{ const s = table(); s.modern = true; const k = put(s, 'pridecub', 0); drain(s); both(s); E.act(s, 0, { a: 'attack', ids: [k.i] }); both(s); both(s); eq([s.pl[1].life, !!s.gap], [18, false], 'no pause without first strike'); }
/* random games over every pair of decks: 120 cards accounted for after every single move */
const games = +process.argv[2] || 150, from = +process.argv[3] || 0, D = Object.keys(E.DECKS);
let ended = 0; const seenCards = new Set();
for (let g = from; g < from + games; g++) {
  const s = E.newGame({ seed: g * 7919 + 1, decks: g % 2 ? [anyDeck(g), anyDeck(g + 1e6)] : [D[g % D.length], D[(g + 1 + (g / D.length | 0)) % D.length]], first: (g >> 1) % 2, modern: (g >> 2) % 2 === 1 }), dice = { rng: g }, R = n => E.rand(dice, n), one = a => a[R(a.length)];
  let last = '';
  try {
    for (let k = 0; s.over === null && k < 8000; k++) {
      const q = s.pend, p = q.p; let mv;
      if (q.type === 'act') { const o = E.options(s, p).filter(o => o.a !== 'mana' || !R(40)); if (!o.length || !R(4)) mv = { a: 'pass' }; else {
        const c = one(o); mv = { a: c.a, id: c.id, i: c.i, n: c.n }; if (c.maxX !== undefined) mv.x = c.minX + R(c.maxX - c.minX + 1); if (c.sacs) mv.sac = one(c.sacs); if (c.pitches) mv.pitch = one(c.pitches);
        if (c.multi) { mv.tgts = E.shuffle(dice, c.targets.slice()).slice(0, c.multi[0] + R(c.multi[1] - c.multi[0] + 1)); if (mv.tgts.length > 1 && mv.x !== undefined) mv.tgts.length = 1; } else if (c.targets) mv.tgt = one(c.targets);
        if (c.a === 'cast') seenCards.add(s.cards[c.id].d); } }
      else if (q.type === 'attack') { mv = { a: 'attack', ids: E.attackers(s).filter(m => m.d.must || R(2)).map(m => m.i) }; const b = mv.ids.filter(i => E.has(s, E.perm(s, i), 'band')), o = mv.ids.filter(i => !b.includes(i)); if (b.length && R(3)) { if (o.length) b.push(one(o)); if (b.length > 1) mv.bands = [b]; } }
      else if (q.type === 'block') { mv = { a: 'block', map: {} }; for (const b of E.blockers(s)) { const a = s.atk.filter(i => E.canBlock(s, b, E.perm(s, i))); if (R(2)) mv.map[b.i] = one(a); } }
      else if (q.type === 'order') mv = { a: 'order', ids: q.opts };
      else if (q.type === 'mull') mv = { a: 'mull', again: q.n < 7 && !R(3) };
      else if (q.type === 'split') { mv = { a: 'split', dmg: E.deal(s, q) }; if (!q.over && R(2)) { q.opts.forEach(i => { mv.dmg[i] = 0; }); for (let k = 0; k < q.n; k++) mv.dmg[one(q.opts)]++; } }
      else if (q.type === 'pay') mv = { a: 'pay', yes: !!R(3) };
      else if (q.type === 'aim') mv = { a: 'aim', tgt: one(q.targets) };
      else { const min = q.min === undefined ? q.n : q.min; mv = { a: 'choose', ids: E.shuffle(dice, q.opts.slice()).slice(0, min + R(q.n - min + 1)) }; }
      last = JSON.stringify(mv) + ' at ' + q.type + ' ' + (q.op || s.step);
      E.act(s, p, mv);
      const all = s.pl.flatMap(P => [...P.lib, ...P.hand, ...P.gy, ...P.ex, ...P.aside]).concat(s.bf.map(m => m.id), s.stack.filter(x => x.sp && x.id !== null).map(x => x.id)).filter(id => !s.cards[id].tok);
      if (all.length !== 120 || new Set(all).size !== 120) throw Error(`${all.length} cards`);
      for (const P of s.pl) for (const c in P.pool) if (!(P.pool[c] >= 0)) throw Error('bad mana');
      if (s.over === null && !s.pend) throw Error('nothing to do');
      const z = s.over === null && s.pend.type === 'choose' && s.pend; if (z && !z.opts.every(o => (z.zone === 'bf' ? E.perm(s, o) : z.zone === 'hand' ? s.pl[z.p].hand.includes(o) : true))) throw Error('question lists something that is gone');
      if (k % 40 === 0) { const j = E.pack(s); if (E.pack(E.unpack(j)) !== j || E.pack(E.clone(s)) !== j) throw Error('save or copy differs'); }
    }
  } catch (e) { e.message = `game ${g} (${last}): ${e.message}`; throw e; }
  if (s.over !== null) ended++; else console.log('unfinished game', g, s.turn, s.pl.map(P => P.life + '/' + P.lib.length));
}
eq(ended, games, 'every random game ends');
const never = Object.values(E.C).filter(d => !d.token && d.t !== 'land' && !seenCards.has(d.id)).map(d => d.id);
console.log(`ok: ${checks} checks, ${games} random games${games >= 200 && never.length ? '; never cast: ' + never.join(' ') : ''}`);
