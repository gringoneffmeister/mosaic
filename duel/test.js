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
  for (const p of [0, 1]) { const P = s.pl[p]; P.lib.push(...P.hand); P.hand = []; P.life = 20; P.landed = false; }
  return s;
}
const card = (s, d, p) => { s.cards.push({ d, o: p }); return s.cards.length - 1; };
const put = (s, d, p, more) => E.enter(s, card(s, d, p), p, Object.assign({ sick: false, tapped: false }, more));
const give = (s, d, p) => { const id = card(s, d, p); s.pl[p].hand.push(id); return id; };
const rich = (s, p) => { for (const c of 'WUBR') s.pl[p].pool[c] = 8; };
const B = m => ({ k: 'bf', i: m.i }), PL = p => ({ k: 'pl', p });
const both = s => { E.act(s, s.pend.p, { a: 'pass' }); if (s.pend && s.pend.type === 'act') E.act(s, s.pend.p, { a: 'pass' }); };
const cast = (s, d, p, tgt, x) => { const id = give(s, d, p); rich(s, p); E.act(s, p, { a: 'cast', id, tgt, x }); both(s); return id; };
const drain = s => { for (const P of s.pl) for (const c in P.pool) P.pool[c] = 0; };
const alive = (s, m) => s.bf.includes(m);
const to = (s, step, p) => { for (let k = 0; k < 60 && s.over === null && !(s.step === step && (p === undefined || s.active === p) && s.pend); k++) { drain(s); const q = s.pend; E.act(s, q.p, q.type === 'attack' ? { a: 'attack', ids: [] } : q.type === 'block' ? { a: 'block', map: {} } : q.type === 'choose' ? { a: 'choose', ids: q.opts.slice(0, q.n) } : { a: 'pass' }); } };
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
{ const s = table(), t = put(s, 'dawnwarden', 1); cast(s, 'mirrortwin', 0); E.act(s, 0, { a: 'choose', ids: [t.i] }); const c = s.bf.find(m => m.ctl === 0); eq([E.pow(s, c), E.has(c, 'fly')], [4, true]);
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

/* random games: 120 cards accounted for after every single move */
const games = +process.argv[2] || 150, from = +process.argv[3] || 0;
let ended = 0;
for (let g = from; g < from + games; g++) {
  const s = E.newGame({ seed: g * 7919 + 1, decks: g % 2 ? ['tide', 'ember'] : ['ember', 'tide'], first: (g >> 1) % 2 }), dice = { rng: g }, R = n => E.rand(dice, n);
  for (let k = 0; s.over === null && k < 6000; k++) {
    const q = s.pend, p = q.p; let mv;
    if (q.type === 'act') { const o = E.options(s, p).filter(o => o.a !== 'mana' || !R(40)); if (!o.length || !R(4)) mv = { a: 'pass' }; else { const c = o[R(o.length)]; mv = Object.assign({}, c); if (c.targets) mv.tgt = c.targets[R(c.targets.length)]; if (c.maxX) mv.x = 1 + R(c.maxX); } }
    else if (q.type === 'attack') mv = { a: 'attack', ids: E.attackers(s).filter(m => m.d.must || R(2)).map(m => m.i) };
    else if (q.type === 'block') { mv = { a: 'block', map: {} }; for (const b of E.blockers(s)) { const a = s.atk.filter(i => E.canBlock(s, b, E.perm(s, i))); if (R(2)) mv.map[b.i] = a[R(a.length)]; } }
    else if (q.type === 'order') mv = { a: 'order', ids: q.opts };
    else mv = { a: 'choose', ids: E.shuffle(dice, q.opts.slice()).slice(0, q.n) };
    E.act(s, p, mv);
    const all = s.pl.flatMap(P => [...P.lib, ...P.hand, ...P.gy, ...P.ex, ...P.aside]).concat(s.bf.map(m => m.id), s.stack.filter(x => x.id !== undefined).map(x => x.id));
    if (all.length !== 120 || new Set(all).size !== 120) throw Error(`game ${g}: ${all.length} cards after ${JSON.stringify(mv)}`);
    for (const P of s.pl) for (const c in P.pool) if (P.pool[c] < 0) throw Error('negative mana');
  }
  if (s.over !== null) ended++;
}
eq(ended, games, 'every random game ends');
console.log(`ok: ${checks} checks, ${games} random games`);
