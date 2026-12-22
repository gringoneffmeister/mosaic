import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from './engine.js';

const T = (str) => str.split(' ').map((c, i) => { const [card, as] = c.split(':'); return as ? { pid: 'p' + i, card, as } : { pid: 'p' + i, card }; });
const R = (str) => E.resolveTrick(T(str));
const sum = (r) => r.bonuses.reduce((t, b) => t + b.pts, 0);
const win = (str, who, pts = 0) => test(`${str} -> ${who} +${pts}`, () => { const r = R(str); assert.equal(r.winner, who); assert.equal(sum(r), pts); });

win('L7 L12 L8', 'p1'); win('L3 A14 L5', 'p2', 10); win('L12 C2 L13', 'p1'); win('C5 C14 L14', 'p1', 30);
win('W1 W2 L14', 'p0', 10); win('S1 W3 L2', 'p1', 20); win('S1 S2 W3', 'p2', 40);
win('W1 K W2', 'p1', 60); win('K S1 L4', 'p1', 40); win('W1 K S2', 'p2', 40); win('S1 W1 K', 'p0', 40);
win('N:pirate K L2', 'p1', 30); win('N:pirate S1 L2', 'p0', 20); win('N:fog S1 L2', 'p1');
win('F1 F2 F3', 'p0'); win('F1 G1 N:fog', 'p0'); win('F1 L3 A9', 'p1'); win('S1 S2 C14', 'p0', 20);
win('K P L3 A9', 'p3'); win('L9 P A9 C4', 'p0'); win('L14 P C14', 'p0', 30); win('X P L3', 'p2'); 
const lead = (str, book) => E.resolveTrick(T(str), book).nextLeader;
test('kraken destroys; who leads depends on the rulebook', () => { assert.equal(R('L5 X C2').winner, null); assert.equal(sum(R('L14 X C2')), 0); assert.equal(lead('L5 X A2 C2'), 'p2'); assert.equal(lead('C5 L1 X'), 'p0'); assert.equal(lead('L5 X A2 C2', true), 'p3'); });
test('left of the kraken skips the ghost', () => assert.equal(E.resolveTrick([{ pid: 'a', card: 'X' }, { pid: 'ghost', card: 'K' }, { pid: 'b', card: 'L2' }]).nextLeader, 'b'));
test('whale then kraken: kraken rules', () => { assert.equal(R('L5 P K X').destroyed, 'kraken'); assert.equal(lead('L5 P K X', true), 'p2'); assert.equal(lead('L5 P K X'), 'p0'); });
test('whale with only specials', () => { const r = R('W1 P K'); assert.equal(r.winner, null); assert.equal(r.nextLeader, 'p1'); });
test('kraken and whale with escapes', () => assert.equal(R('X F1 P').nextLeader, 'p2'));
test('loot alliance', () => { assert.deepEqual(R('G1 L4 G2').allies, ['p0', 'p2']); assert.deepEqual(R('G1 F1 F2').allies, []); assert.deepEqual(R('G1 L4 X').allies, []); });

const legal = (h, p) => E.legalCards(h.split(' '), p ? T(p) : []).join(' ');
test('following suit', () => {
  assert.equal(legal('L2 A3 K C4', 'L9'), 'L2 K');
  assert.equal(legal('A3 K C4', 'L9'), 'A3 K C4');
  assert.equal(legal('L2 A3', 'F1 A9'), 'A3');
  assert.equal(legal('L2 A3', 'N:fog G1 L9'), 'L2');
  assert.equal(legal('L2 A3', 'N:pirate L9'), 'L2 A3');
  assert.equal(legal('L2 A3', 'F1 W1 L9'), 'L2 A3');
  assert.equal(legal('L2 A3', 'X L9'), 'L2 A3');
  assert.equal(legal('L2 C3 F1', 'C9'), 'C3 F1');
});

const score = (o) => E.scoreRound({ options: { scoring: 'classic' }, cards: 7, players: [{ id: 'a' }, { id: 'b' }], bids: { a: 0, b: 0 }, won: { a: 0, b: 0 }, cannon: {}, bets: {}, alliances: [], bonuses: { a: [], b: [] }, ...o });
const b30 = { a: [{ code: 'pirate', pts: 30 }], b: [] };
test('classic scoring', () => {
  assert.equal(score({}).a.total, 70);
  assert.equal(score({ won: { a: 2, b: 0 } }).a.total, -70);
  assert.equal(score({ bids: { a: 3, b: 0 }, won: { a: 3, b: 0 }, bonuses: b30 }).a.total, 90);
  assert.equal(score({ bids: { a: 2, b: 0 }, won: { a: 4, b: 0 }, bonuses: b30 }).a.total, -20);
  assert.equal(score({ bids: { a: 4, b: 0 }, won: { a: 1, b: 0 } }).a.total, -30);
});
test('rascal scoring', () => {
  const r = (won, x) => score({ options: { scoring: 'rascal' }, cards: 5, bids: { a: 3, b: 0 }, won: { a: won, b: 0 }, bonuses: b30, ...x }).a.total;
  assert.equal(r(3), 80); assert.equal(r(2), 40); assert.equal(r(1), 0);
  assert.equal(r(3, { cannon: { a: true } }), 105); assert.equal(r(2, { cannon: { a: true } }), 0);
});
test('loot and bets', () => {
  const al = [{ a: 'a', b: 'b' }];
  assert.equal(score({ bids: { a: 0, b: 1 }, won: { a: 0, b: 1 }, alliances: al }).a.total, 90);
  assert.equal(score({ bids: { a: 0, b: 1 }, won: { a: 0, b: 2 }, alliances: al }).a.total, 70);
  assert.equal(score({ bids: { a: 1, b: 0 }, won: { a: 1, b: 0 }, bets: { a: 20 } }).a.total, 40);
  assert.equal(score({ bids: { a: 1, b: 0 }, won: { a: 2, b: 0 }, bets: { a: 20 } }).a.total, -30);
});
test('eight players cap at eight cards, seven reach ten', () => { assert.equal(E.dealSize(10, 8), 8); assert.equal(E.dealSize(10, 7), 10); });

test('simulated games: every size, every option', () => {
  let seed = 7; const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const seen = {}; let games = 0;
  for (let g = 0; g < 1500; g++) {
    const s = E.newGame('T'), n = 2 + (g % 7);
    for (let i = 0; i < n; i++) E.addPlayer(s, 'u' + i, 'P' + i);
    E.setOptions(s, { kraken: !!rand(2), whale: !!rand(2), loot: !!rand(2), powers: !!rand(4), book: !!rand(2), scoring: rand(2) ? 'rascal' : 'classic', cannonball: !!rand(2), schedule: Object.keys(E.SCHEDULES)[rand(7)] });
    E.startGame(s, rand);
    let guard = 0;
    while (s.phase !== 'gameOver') {
      assert.ok(++guard < 5000);
      if (s.phase === 'roundEnd') { E.nextRound(s, rand); continue; }
      // secrecy: nobody's view holds a card that is only in someone else's hand
      if (guard % 40 === 0) {
        const vis = JSON.stringify({ ...E.viewFor(s, 'u0'), lastTrick: 0, trick: 0 });
        for (const c of s.hands.u1) if (!(s.power && s.power.pid === 'u0')) assert.ok(!vis.includes(`"${c}"`), c);
        if (s.phase === 'bidding') assert.ok(E.viewFor(s, 'u0').players.every((p) => p.bid === null));
      }
      if (s.phase === 'playing') {
        const all = [...Object.values(s.hands).flat(), ...s.deck, ...s.trick.plays.map((p) => p.card)];
        assert.equal(new Set(all).size, all.length);
      }
      if (s.phase === 'power') {
        seen[s.power.who] = (seen[s.power.who] || 0) + 1;
        if (s.trickNo === s.cards) { assert.equal(s.power.who, 'tam'); assert.ok(s.options.book); }
        const h = s.hands[s.power.pid];
        const d = [-1, 0, 1].filter((x) => { const b = s.bids[s.power.pid] + x; return b >= 0 && b <= s.cards; });
        E.usePower(s, s.power.pid, { leader: 'u' + rand(n), bet: rand(3) * 10, delta: d[rand(d.length)], discard: E.shuffle(h, rand).slice(0, s.power.drawn?.length ?? 0) });
        continue;
      }
      const who = s.phase === 'bidding' ? E.humans(s).find((p) => !(p.id in s.bids)).id : E.turnOf(s);
      if (rand(2)) E.autoAct(s, who);
      else if (s.phase === 'bidding') E.placeBid(s, who, rand(s.cards + 1), !!rand(2));
      else { const l = E.legalCards(s.hands[who], s.trick.plays); E.playCard(s, who, l[rand(l.length)], rand(2) ? 'pirate' : 'fog'); }
      if (s.phase === 'roundEnd' || s.phase === 'gameOver') {
        assert.ok(Object.values(s.won).reduce((a, b) => a + b) <= s.cards);
        assert.ok(Object.values(s.hands).every((h) => h.length === 0));
      }
    }
    for (const p of E.humans(s)) assert.equal(p.score, p.history.reduce((t, h) => t + h.total, 0));
    games++;
  }
  assert.equal(games, 1500); assert.equal(Object.keys(seen).length, 5);
});

test('any suit rule: every card may be played, and the suit led still wins', () => {
  const plays = [{ pid: 'a', card: 'B12' }], hand = ['B3', 'A13', 'C1', 'F1'];
  assert.deepEqual(E.legalCards(hand, plays), ['B3', 'F1']);
  assert.deepEqual(E.legalCards(hand, plays, true), hand);
  assert.equal(E.resolveTrick([...plays, { pid: 'b', card: 'A13' }]).winner, 'a');
  assert.equal(E.resolveTrick([...plays, { pid: 'b', card: 'C1' }]).winner, 'b');
  const s = E.newGame('');
  E.setOptions(s, { free: true, schedule: 'brawl' });
  for (const id of ['a', 'b', 'c']) E.addPlayer(s, id, id);
  E.startGame(s);
  for (const id of ['a', 'b', 'c']) E.placeBid(s, id, 1);
  const [x, y] = s.trick.order;
  s.hands[x][0] = 'B12'; s.hands[y] = ['B3', 'A13', 'C1', 'F1', 'L2', 'L3'];
  E.playCard(s, x, 'B12');
  assert.deepEqual(E.viewFor(s, y).you.legal, s.hands[y]);
  E.playCard(s, y, 'A13');
  assert.equal(E.viewFor(s, y).trick.leading, x);
});
