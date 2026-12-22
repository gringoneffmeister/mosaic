// node test.js — rules, scoring, replay.
const R = require('./engine.js');
const assert = require('assert');
let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const bad = (f, m) => { assert.throws(f, undefined, m); checks++; };

const n = (s, v) => s * 14 + v - 1; // suit, value
const P = R.PIRATE, T = R.TURNCOAT, TF = R.TURNCOAT_FLAG, C = R.CAPTAIN, M = R.SIREN, F = R.FLAG;
const trick = cs => cs.map((c, p) => ({ p, c }));
const win = (...cs) => R.winning(trick(cs));
const bonus = (...cs) => R.trickBonus(trick(cs));

// Deck: 4 × 14 numbers, 5 pirates, Turncoat, Captain, 2 sirens, 5 flags.
const kinds = {};
for (let c = 0; c < R.DECK; c++) kinds[R.kind(c)] = (kinds[R.kind(c)] || 0) + 1;
eq(kinds, { num: 56, pirate: 6, captain: 1, siren: 2, flag: 5 });

// Winners.
eq(win(n(0, 7), n(0, 12), n(0, 8)), 1, 'highest of the led suit');
eq(win(n(1, 12), n(1, 5), n(2, 14)), 0, 'off-suit loses');
eq(win(n(1, 12), n(1, 5), n(3, 2)), 2, 'trump wins');
eq(win(n(3, 2), n(3, 9), n(0, 14)), 1, 'trump led');
eq(win(F, n(2, 3), n(0, 14)), 1, 'flag led: next card sets the suit');
eq(win(F, F + 1, n(2, 3), n(2, 4)), 3);
eq(win(n(3, 14), M, n(0, 1)), 1, 'siren beats numbers');
eq(win(M, M + 1), 0, 'first siren');
eq(win(M, P), 1, 'pirate beats siren');
eq(win(n(0, 1), P + 2, P), 1, 'first pirate');
eq(win(P, T), 0);
eq(win(T, P), 0, 'Turncoat as pirate');
eq(win(TF, n(0, 1)), 1, 'Turncoat as flag');
eq(win(P, C, P + 1), 1, 'Captain beats pirates');
eq(win(C, M), 1, 'siren beats Captain');
eq(win(P, C, M), 2, 'all three: siren');
eq(win(M, P, C), 0);
eq(win(M, C, M + 1), 0, 'all three with two sirens: first siren');
eq(win(F, F + 1, TF), 0, 'all flags: first');

// Bonuses.
eq(bonus(n(0, 14), n(0, 2)), 10);
eq(bonus(n(3, 14), n(0, 2)), 20);
eq(bonus(P, M, M + 1), 40);
eq(bonus(P, T, C), 60);
eq(bonus(P, TF, C), 30, 'Turncoat as flag is no pirate');
eq(bonus(C, M), 40);
eq(bonus(n(1, 14), P, C, M), 50, 'rulebook example');

// Sea cards.
const K = R.KRAKEN, W = R.WHALE, L = R.LOOT;
const res = (...cs) => { const x = R.resolve(trick(cs)); return [x.win, x.lead]; };
eq(res(n(0, 5), K, n(0, 9)), [-1, 2], 'Kraken: no winner, the would-be winner leads');
eq(res(K, P, C, M), [-1, 3]);
eq(res(K, F, L), [-1, 1]);
eq(res(n(3, 2), P, n(1, 14), C, W), [2, 2], 'White Whale, rulebook example');
eq(res(n(3, 9), n(0, 9), W), [0, 0], 'tie: first played');
eq(res(W, P, F), [-1, 0], 'only specials: destroyed, the whale leads');
eq(res(K, n(0, 5), W, P), [1, 1], 'second monster counts: whale');
eq(res(W, n(0, 5), K, P), [-1, 3], 'second monster counts: Kraken');
eq(win(L, n(1, 3), n(1, 5)), 2, 'loot loses');
eq(win(L, F, L + 1), 0, 'loot counts as a flag when all are flags');
eq(R.legal([n(0, 3), n(1, 9)], trick([L, n(1, 2)])), [n(1, 9)], 'loot led: next card sets the suit');
eq(R.legal([n(0, 3), n(1, 9)], trick([K, n(1, 2)])).length, 2, 'monster led: no suit');
eq(R.legal([n(0, 3), n(1, 9), K, L], trick([n(1, 2)])), [n(1, 9), K, L]);
eq(bonus(n(1, 14), P, C, W), 10, 'whale: 14 pays, characters do not');
eq(bonus(n(1, 14), P, C, K), 0);
const round = (cs, bids) => {
  const r = { hands: cs.map(c => [c]), won: cs.map(() => 0), bonus: cs.map(() => 0), bids, loot: [], trick: [], turn: 0 };
  cs.forEach(c => R.playInto(r, c));
  return R.settle(r, 1).points;
};
eq(round([L, P, F], [0, 1, 0]), [30, 40, 10], 'loot: both made it');
eq(round([L, P, F], [1, 1, 0]), [-10, 20, 10], 'loot: one missed');
eq(round([L, F, F + 1], [1, 0, 0]), [20, 10, 10], 'winning your own loot pays nothing');
eq(round([L, P, K], [0, 0, 0]), [10, 10, 10], 'loot sunk by the Kraken');

// Round scores (rulebook examples).
eq(R.roundScore(5, 3, 3, 0), 60);
eq(R.roundScore(5, 3, 3, 30), 90);
eq(R.roundScore(5, 2, 4, 30), -20, 'missed bid loses the bonus');
eq(R.roundScore(7, 0, 0, 0), 70);
eq(R.roundScore(9, 0, 2, 0), -90);

// Following suit.
const hand = [n(0, 3), n(1, 9), n(3, 4), P, T, F];
eq(R.legal(hand, []), [n(0, 3), n(1, 9), n(3, 4), P, T, TF, F], 'lead anything');
eq(R.legal(hand, trick([n(0, 9)])), [n(0, 3), P, T, TF, F], 'follow, or a special');
eq(R.legal(hand, trick([n(2, 9)])).length, 7, 'void: anything');
eq(R.legal(hand, trick([F, n(1, 2)])), [n(1, 9), P, T, TF, F], 'suit set after a flag');
eq(R.legal(hand, trick([P, n(1, 2)])).length, 7, 'character led: no suit');
eq(R.legal(hand, trick([F, M, n(1, 2)])).length, 7, 'flag, then a character: no suit');

// Whole games with random legal play.
let seed = 1;
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
for (let k = 0; k < 120; k++) {
  const np = 3 + (k % 4), plan = ['full', 'brawl', 'quick'][k % 3], sea = k % 5 < 3;
  const g = R.newGame(Array.from({ length: np }, (_, i) => 'p' + i), k * 7919, k, plan, sea);
  eq(R.initial(g).deck.length, sea ? 74 : 70);
  const s = R.initial(g), leads = [];
  let round = -1;
  while (!s.over) {
    if (s.round !== round) {
      round = s.round;
      const all = s.r.hands.flat();
      eq(new Set(all).size, np * R.PLANS[plan][round], 'every card dealt once');
      leads.push(s.r.turn);
    }
    const p = s.phase === 'bid' ? s.r.bids.findIndex(b => b == null) : s.r.turn;
    const opts = s.phase === 'play' && R.legal(s.r.hands[p], s.r.trick);
    const a = opts ? { p, play: opts[Math.floor(rand() * opts.length)] } : { p, bid: Math.floor(rand() * (s.cards + 1)) };
    g.acts.push(a);
    R.step(s, a);
  }
  leads.forEach((x, i) => i && eq(x, (leads[i - 1] + 1) % np, 'first lead moves left'));
  s.history.forEach(h => eq(h.won.reduce((a, b) => a + b), h.cards - h.tricks.filter(t => t.winner < 0).length, 'every trick won once or sunk'));
  eq(s.scores, s.scores.map((_, p) => s.history.reduce((a, h) => a + h.points[p], 0)));
  eq(R.replay(g).scores, s.scores, 'replay matches');
  bad(() => R.act(g, { p: 0, bid: 0 }), 'over');
}

// Games from before the sea cards still deal the same hands.
eq(R.initial(R.newGame(['a', 'b', 'c'], 12345, 1, 'quick')).r.hands, [[1,3,20,43,46],[9,16,17,28,48],[21,31,38,55,62]]);

// Illegal actions.
const g = R.newGame(['a', 'b', 'c'], 5, 1);
bad(() => R.act(g, { p: 0, bid: 2 }));
bad(() => R.act(g, { p: 0, play: 1 }));
bad(() => R.act(R.act(g, { p: 0, bid: 0 }), { p: 0, bid: 1 }));
bad(() => R.newGame(['a', 'b'], 1, 1));

// A view never holds another player's cards or a bid still being made.
const s = R.replay(R.act(g, { p: 1, bid: 1 })), view = R.viewOf(s, 0);
eq(view.bids, null);
eq(view.hand, s.r.hands[0]);
eq('hands' in view || 'seed' in view, false);

// Text games: every position survives the trip through a link; damaged links are refused.
for (let k = 0; k < 30; k++) {
  const np = 3 + (k % 4), names = ['José', 'B', 'Ana María', 'D', 'E', 'F'].slice(0, np), bots = names.map((_, p) => (p < 2 ? null : 'hard'));
  const g = R.newTextGame(names, k * 104729, k + 4000000000, ['full', 'brawl', 'quick'][k % 3], bots, k % 2 === 0), s = R.initial(g);
  while (!s.over) {
    if (g.acts.length % 9 === 0) eq(R.decode(R.encode(g)), g, 'round trip');
    const p = R.nextActor(s);
    if (s.phase === 'bid' && s.r.bids.filter(b => b == null).length === 1) eq(p, s.r.turn, 'the leader bids last');
    const o = s.phase === 'play' && R.legal(s.r.hands[p], s.r.trick), f = R.forced(s);
    if (o) eq(f, o.length === 1 ? o[0] : null);
    const a = o ? { p, play: o[Math.floor(rand() * o.length)] } : { p, bid: Math.floor(rand() * (s.cards + 1)) };
    R.step(s, a); g.acts.push(a);
  }
  const code = R.encode(g);
  eq(R.decode(code), g);
  eq(/^[\w-]+$/.test(code) && code.length < 600, true, 'short and link-safe');
  bad(() => R.decode(code.slice(0, -3)));
  bad(() => R.decode((code[0] === 'A' ? 'B' : 'A') + code.slice(1)));
}
bad(() => R.decode('hello'));
bad(() => R.newTextGame(['a', 'b', 'c'], 1, 1, 'quick', [null, 'easy', 'easy']));

console.log(`engine: ${checks} checks passed`);
