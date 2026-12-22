// node bot-test.js [part 0-3] — computer players: legal, fast enough, levels ranked.
const R = require('./engine.js');
const B = require('./bot.js');
const assert = require('assert');
const rng = s => () => {
  s = (s + 0x6D2B79F5) >>> 0;
  let r = Math.imul(s ^ (s >>> 15), s | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
};
let moves = 0, worst = 0;

// Rotates the seats on each deal so the cards even out.
function match(levels, deals, plan) {
  const n = levels.length, score = {}, hit = {}, wins = {}, seats = {};
  levels.forEach(l => { score[l] = hit[l] = wins[l] = 0; seats[l] = (seats[l] || 0) + 1; });
  let rounds = 0;
  for (let k = 0; k < deals * n; k++) {
    const seat = levels.map((_, i) => levels[(i + k) % n]), rand = rng(k + 99);
    const s = R.initial(R.newGame(seat, 1000 + ((k / n) | 0), k, plan, k % 2 === 1));
    while (!s.over) {
      const p = s.phase === 'bid' ? s.r.bids.findIndex(b => b == null) : s.r.turn, v = R.viewOf(s, p), t0 = performance.now();
      R.step(s, s.phase === 'bid' ? { p, bid: B.bid(v, seat[p], rand) } : { p, play: B.play(v, seat[p], rand) }); // throws if illegal
      worst = Math.max(worst, performance.now() - t0);
      moves++;
    }
    rounds += s.plan.length;
    s.scores.forEach((x, p) => { score[seat[p]] += x; });
    s.history.forEach(h => h.bids.forEach((b, p) => { if (b === h.won[p]) hit[seat[p]]++; }));
    R.winners(s).forEach(p => { wins[seat[p]]++; });
  }
  const out = {};
  for (const l in score) out[l] = { avg: Math.round(score[l] / (deals * n * seats[l])), bidsMade: +(hit[l] / (rounds * seats[l])).toFixed(2), wins: wins[l] };
  console.log(plan, levels.join('/'), JSON.stringify(out));
  return out;
}

// Parts don't depend on each other: run `node bot-test.js 0` … `3` side by side, or all with no argument.
const parts = [
  () => { const r = match(['easy', 'medium', 'easy', 'medium'], 60, 'full'); assert.ok(r.medium.avg > r.easy.avg, 'medium beats easy'); },
  () => { const r = match(['medium', 'hard', 'medium', 'hard'], 10, 'full'); assert.ok(r.hard.avg > r.medium.avg, 'hard beats medium'); },
  () => match(['easy', 'medium', 'hard'], 8, 'full'),
  () => match(['hard', 'hard', 'hard', 'hard', 'hard', 'hard'], 2, 'brawl'),
];
(process.argv[2] ? [parts[+process.argv[2]]] : parts).forEach(f => f());
console.log(`bots: ${moves} legal moves, slowest ${worst.toFixed(0)} ms`);
