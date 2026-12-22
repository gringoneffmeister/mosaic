// Dead Reckoning computer players. Input is Reckoning.viewOf(state, player): own hand and public cards only.
//   easy   — rule of thumb, sloppy bids, sometimes a random card
//   medium — rule of thumb
//   hard   — deals the unseen cards at random many times, plays each round out, picks the best average
(function (root) {
  'use strict';
  const R = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Reckoning;

  // Rough chance that a card takes a trick.
  function strength(c, n) {
    const k = R.kind(c);
    if (k === 'flag') return 0;
    if (k === 'captain') return 0.93;
    if (k === 'pirate') return 0.8;
    if (k === 'siren') return 0.6;
    const v = R.value(c);
    if (R.suit(c) === R.TRUMP) return 0.2 + 0.035 * v;
    return Math.pow(v / 14, n + 1) * 0.5;
  }

  const minBy = (a, f) => a.reduce((b, c) => (f(c) < f(b) ? c : b));
  const maxBy = (a, f) => a.reduce((b, c) => (f(c) > f(b) ? c : b));

  function rulePlay(hand, trick, need, n) {
    const opts = R.legal(hand, trick), st = c => strength(c, n);
    if (opts.length === 1) return opts[0];
    const p = -1, last = trick.length === n - 1;
    const wins = opts.filter(c => R.winning(trick.concat({ p, c })) === trick.length);
    const loses = opts.filter(c => !wins.includes(c));
    if (need <= 0) {
      if (loses.length) return maxBy(loses, st);     // shed the most dangerous card that loses
      return last ? maxBy(wins, st) : minBy(wins, st);
    }
    if (!wins.length) return minBy(loses, st);
    if (last) return minBy(wins, st);                // cheapest card that takes it
    if (need >= hand.length) return maxBy(wins, st);
    const good = wins.filter(c => st(c) >= 0.45);
    if (good.length) return minBy(good, st);
    return minBy(opts, st);
  }

  const ruleBid = (hand, n) => Math.min(hand.length, Math.round(hand.reduce((a, c) => a + strength(c, n), 0)));

  // One random deal of the unseen cards that fits what everyone has shown.
  function sample(v, rand) {
    const known = new Set(v.seen.concat(v.hand)), pool = [];
    for (let c = 0; c < R.DECK; c++) if (!known.has(c)) pool.push(c);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const hands = Array.from({ length: v.n }, () => []);
    hands[v.me] = v.hand.slice();
    // Players known to be out of the most suits choose first.
    const order = hands.map((_, p) => p).filter(p => p !== v.me)
      .sort((a, b) => v.voids[b].filter(Boolean).length - v.voids[a].filter(Boolean).length);
    for (const p of order) {
      for (let i = pool.length - 1; i >= 0 && hands[p].length < v.left[p]; i--) {
        const s = R.suit(pool[i]);
        if (s >= 0 && v.voids[p][s]) continue;
        hands[p].push(pool.splice(i, 1)[0]);
      }
      while (hands[p].length < v.left[p]) hands[p].push(pool.pop()); // no fit left: ignore the voids
    }
    return hands;
  }

  function playOut(r, n) {
    while (r.hands[r.turn].length) R.playInto(r, rulePlay(r.hands[r.turn], r.trick, r.bids[r.turn] - r.won[r.turn], n));
  }

  function simBid(v, rand, sims) {
    const est = ruleBid(v.hand, v.n), lo = Math.max(0, est - 2), hi = Math.min(v.cards, est + 2);
    const total = {};
    for (let b = lo; b <= hi; b++) total[b] = 0;
    for (let k = 0; k < sims; k++) {
      const hands = sample(v, rand);
      for (let b = lo; b <= hi; b++) {
        const r = { hands: hands.map(h => h.slice()), won: Array(v.n).fill(0), bonus: Array(v.n).fill(0),
          bids: hands.map((h, p) => (p === v.me ? b : ruleBid(h, v.n))), trick: [], turn: v.turn };
        playOut(r, v.n);
        total[b] += R.roundScore(v.cards, b, r.won[v.me], r.bonus[v.me]);
      }
    }
    return +maxBy(Object.keys(total), b => total[b]);
  }

  function simPlay(v, rand, sims) {
    const opts = R.legal(v.hand, v.trick);
    if (opts.length === 1) return opts[0];
    const total = opts.map(() => 0);
    for (let k = 0; k < sims; k++) {
      const hands = sample(v, rand);
      opts.forEach((c, i) => {
        const r = { hands: hands.map(h => h.slice()), won: v.won.slice(), bonus: v.bonus.slice(), bids: v.bids, trick: v.trick.slice(), turn: v.me };
        R.playInto(r, c);
        playOut(r, v.n);
        r.won.forEach((w, p) => {
          const pts = R.roundScore(v.cards, v.bids[p], w, r.bonus[p]);
          total[i] += p === v.me ? pts : (-0.3 * pts) / (v.n - 1); // spoiling a rival's bid is worth a little
        });
      });
    }
    return opts[total.indexOf(Math.max(...total))];
  }

  function bid(v, level, rand = Math.random) {
    if (level === 'hard') return simBid(v, rand, 60);
    const b = ruleBid(v.hand, v.n);
    if (level === 'easy' && rand() < 0.35) return Math.max(0, Math.min(v.cards, b + (rand() < 0.5 ? -1 : 1)));
    return b;
  }

  function play(v, level, rand = Math.random) {
    if (level === 'hard') return simPlay(v, rand, 40);
    const opts = R.legal(v.hand, v.trick);
    if (level === 'easy' && rand() < 0.2) return opts[Math.floor(rand() * opts.length)];
    return rulePlay(v.hand, v.trick, v.bids[v.me] - v.won[v.me], v.n);
  }

  const api = { bid, play, sample, strength };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReckoningBot = api;
})(typeof self !== 'undefined' ? self : this);
