// node bot-test.js [games] [first seed] [level A] [level B] — full computer-vs-computer games: legal moves, speed, and who wins.
const E = require('./engine.js'), Bot = require('./bot.js');
const games = +process.argv[2] || 10, from = +process.argv[3] || 0, lv = [process.argv[4] || 'hard', process.argv[5] || 'easy'];
const win = { [lv[0] + '/A']: 0, [lv[1] + '/B']: 0, draw: 0 }, D = Object.keys(E.DECKS), deck = Object.fromEntries(D.map(k => [k, [0, 0]]));
let slow = 0, moves = 0, turns = 0, burn = 0; const t0 = Date.now();
for (let g = from; g < from + games; g++) {
  const dice = { rng: g + 99 }, rand = () => E.rand(dice, 1e6) / 1e6, a = g % 2, r = g >> 1, N = D.length, i = r % N, j = (i + 1 + (r / N | 0) % (N - 1)) % N, decks = [D[i], D[j]];
  const s = E.newGame({ seed: g * 104729 + 3, decks, first: (g >> 2) % 2, modern: !!process.env.MODERN });
  let k = 0;
  while (s.over === null) {
    if (++k > 6000) throw Error('stuck, game ' + g);
    const p = s.pend.p, t = Date.now(), before = E.pack(s), mv = Bot.move(s, p, lv[p === a ? 0 : 1], rand);
    if (E.pack(s) !== before) throw Error('the computer changed the real table');
    slow = Math.max(slow, Date.now() - t); moves++;
    try { E.act(s, p, mv); } catch (e) { throw Error(`game ${g}, ${JSON.stringify(mv)} at ${s.pend && s.pend.type}: ${e.message}`); }
  }
  burn += s.log.filter(l => l.m.includes('mana burn')).length; turns += s.turn;
  if (s.over === 'draw') win.draw++; else { win[s.over === a ? lv[0] + '/A' : lv[1] + '/B']++; deck[decks[s.over]][0]++; }
  for (const d of decks) deck[d][1]++;
}
console.log(JSON.stringify({ games, win, deck, avgTurns: +(turns / games).toFixed(1), burns: burn, slowestMs: slow, msPerMove: +((Date.now() - t0) / moves).toFixed(1) }));
