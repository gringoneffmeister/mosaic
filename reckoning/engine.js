// Dead Reckoning engine — bid the exact number of tricks you will win. No DOM.
// A game is seed + action list; hands, tricks and scores are rebuilt by replaying.
(function (root) {
  'use strict';

  // Cards: 0–55 numbered (suit * 14 + value - 1, suit 3 is trump), then the specials.
  const TRUMP = 3;
  const PIRATE = 56, TURNCOAT = 61, CAPTAIN = 62, SIREN = 63, FLAG = 65, DECK = 70;
  const TURNCOAT_FLAG = 70; // play code: the Turncoat played as a white flag (61 = as a pirate)
  // Sea cards, only in games made with them. Their numbers start after the Turncoat's second play code.
  const KRAKEN = 71, WHALE = 72, LOOT = 73, SEA = [71, 72, 73, 74];
  const deckOf = sea => { const a = Array.from({ length: DECK }, (_, i) => i); return sea ? a.concat(SEA) : a; };
  const PLANS = {
    full: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    brawl: [6, 7, 8, 9, 10],
    quick: [5, 5, 5, 5, 5],
  };

  const isNum = c => c < 56;
  const suit = c => (c < 56 ? (c / 14) | 0 : -1);
  const value = c => (c < 56 ? (c % 14) + 1 : 0);
  const cardOf = code => (code === TURNCOAT_FLAG ? TURNCOAT : code);
  function kind(code) {
    if (code < 56) return 'num';
    if (code <= TURNCOAT) return 'pirate';
    if (code === CAPTAIN) return 'captain';
    if (code < FLAG) return 'siren';
    if (code === KRAKEN) return 'kraken';
    if (code === WHALE) return 'whale';
    return code >= LOOT ? 'loot' : 'flag';
  }

  function shuffled(seed, a) {
    let x = seed >>> 0;
    const rand = () => {
      x = (x + 0x6D2B79F5) >>> 0;
      let r = Math.imul(x ^ (x >>> 15), x | 1);
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---- one trick ----
  // Suit to follow, or -1. Flags and loot pass the choice on; a character or sea monster card means no suit this trick.
  function leadSuit(trick) {
    for (const t of trick) {
      const k = kind(t.c);
      if (k === 'flag' || k === 'loot') continue;
      return k === 'num' ? suit(t.c) : -1;
    }
    return -1;
  }

  function legal(hand, trick) {
    const lead = leadSuit(trick);
    const must = lead >= 0 && hand.some(c => suit(c) === lead);
    const out = [];
    for (const c of hand) {
      if (must && isNum(c) && suit(c) !== lead) continue;
      out.push(c);
      if (c === TURNCOAT) out.push(TURNCOAT_FLAG);
    }
    return out;
  }

  // Index of the winning card with no sea monster in play.
  function plainWinner(trick) {
    let pirate = -1, captain = -1, siren = -1, num = -1, best = -1;
    const lead = leadSuit(trick);
    trick.forEach((t, i) => {
      const k = kind(t.c);
      if (k === 'pirate') { if (pirate < 0) pirate = i; }
      else if (k === 'captain') captain = i;
      else if (k === 'siren') { if (siren < 0) siren = i; }
      else if (k === 'num') {
        const s = suit(t.c), r = s === TRUMP ? 100 + value(t.c) : s === lead ? value(t.c) : 0;
        if (r > best) { best = r; num = i; }
      }
    });
    if (captain >= 0) return siren >= 0 ? siren : captain;
    if (pirate >= 0) return pirate;
    if (siren >= 0) return siren;
    return num >= 0 ? num : 0; // all flags: the first one played
  }

  // Who wins and who leads next, as places in the trick; win is -1 when the trick is destroyed.
  // With both monsters in a trick, the second one played counts.
  function resolve(trick) {
    let beast = null, at = -1;
    trick.forEach((t, i) => { const k = kind(t.c); if (k === 'kraken' || k === 'whale') { beast = k; at = i; } });
    if (!beast) { const w = plainWinner(trick); return { win: w, lead: w, beast }; }
    if (beast === 'kraken') { // destroyed; whoever would have won leads
      const rest = trick.filter(t => !['kraken', 'whale'].includes(kind(t.c)));
      return { win: -1, lead: rest.length ? trick.indexOf(rest[plainWinner(rest)]) : at, beast };
    }
    let win = -1; // White Whale: highest number of any suit, first played on a tie
    trick.forEach((t, i) => { if (value(t.c) > (win < 0 ? 0 : value(trick[win].c))) win = i; });
    return { win, lead: win < 0 ? at : win, beast };
  }
  const winning = trick => resolve(trick).win;

  function trickBonus(trick) {
    const at = winning(trick);
    if (at < 0) return 0;
    const w = kind(trick[at].c);
    let b = 0;
    for (const t of trick) {
      const k = kind(t.c);
      if (value(t.c) === 14) b += suit(t.c) === TRUMP ? 20 : 10;
      if (w === 'pirate' && k === 'siren') b += 20;
      if (w === 'captain' && k === 'pirate') b += 30;
      if (w === 'siren' && k === 'captain') b += 40;
    }
    return b;
  }

  function roundScore(cards, bid, won, bonus) {
    if (bid !== won) return bid === 0 ? -10 * cards : -10 * Math.abs(bid - won);
    return (bid === 0 ? 10 * cards : 20 * bid) + bonus;
  }

  // Everyone's points for a finished round. Loot pays 20 to each side if both made their bids.
  function settle(r, cards) {
    const made = p => r.bids[p] === r.won[p], bonus = r.bonus.slice();
    r.loot.forEach(([a, b]) => { if (made(a) && made(b)) { bonus[a] += 20; bonus[b] += 20; } });
    return { bonus, points: r.won.map((w, p) => roundScore(cards, r.bids[p], w, bonus[p])) };
  }

  // ---- one round (also what the computer players simulate) ----
  // Plays a code for whoever's turn it is. Returns the finished trick, or null.
  function playInto(r, code) {
    const p = r.turn, hand = r.hands[p];
    hand.splice(hand.indexOf(cardOf(code)), 1);
    r.trick.push({ p, c: code });
    if (r.trick.length < r.hands.length) { r.turn = (p + 1) % r.hands.length; return null; }
    const trick = r.trick, { win, lead, beast } = resolve(trick), bonus = trickBonus(trick);
    const winner = win < 0 ? -1 : trick[win].p, next = trick[lead].p, allies = [];
    if (win >= 0) {
      r.won[winner]++;
      r.bonus[winner] += bonus;
      for (const t of trick) if (kind(t.c) === 'loot' && t.p !== winner) allies.push([t.p, winner]);
      r.loot = r.loot.concat(allies);
    }
    r.trick = [];
    r.turn = next;
    return { cards: trick, winner, next, bonus, beast, allies };
  }

  // ---- whole game ----
  function newGame(names, seed, id, plan, sea) {
    if (names.length < 3 || names.length > 6) throw new Error('3–6 players');
    if (!PLANS[plan || 'full']) throw new Error('Unknown game length');
    return { v: 1, id: id >>> 0, seed: seed >>> 0, names: names.slice(), plan: plan || 'full', ...(sea ? { sea: true } : {}), acts: [] };
  }

  function deal(s) {
    const cards = s.plan[s.round], deck = shuffled((s.seed + Math.imul(s.round + 1, 0x9E3779B1)) >>> 0, s.deck.slice());
    const lead = (s.seed + s.round) % s.n; // the deal, and so the first lead, moves left each round
    s.cards = cards;
    s.r = { hands: Array.from({ length: s.n }, (_, p) => deck.slice(p * cards, (p + 1) * cards).sort((a, b) => a - b)),
      won: Array(s.n).fill(0), bonus: Array(s.n).fill(0), bids: Array(s.n).fill(null), loot: [], trick: [], turn: lead };
    s.tricks = [];
    s.phase = 'bid';
  }

  function initial(g) {
    const s = { n: g.names.length, seed: g.seed, deck: deckOf(g.sea), plan: PLANS[g.plan], round: 0, scores: g.names.map(() => 0), history: [], over: false };
    deal(s);
    return s;
  }

  // Actions: { p, bid } or { p, play }.
  function step(s, a) {
    if (s.over) throw new Error('The game is over');
    if (!Number.isInteger(a.p) || a.p < 0 || a.p >= s.n) throw new Error('No such player');
    if (s.phase === 'bid') {
      if (!Number.isInteger(a.bid) || a.bid < 0 || a.bid > s.cards) throw new Error(`Bid 0 to ${s.cards}`);
      if (s.r.bids[a.p] != null) throw new Error('Already bid');
      s.r.bids[a.p] = a.bid;
      if (s.r.bids.every(b => b != null)) s.phase = 'play';
      return null;
    }
    if (a.p !== s.r.turn) throw new Error('Not your turn');
    if (!legal(s.r.hands[a.p], s.r.trick).includes(a.play)) throw new Error('You must follow suit');
    const done = playInto(s.r, a.play);
    if (!done) return null;
    s.tricks.push(done);
    if (s.tricks.length < s.cards) return done;
    const { points, bonus } = settle(s.r, s.cards);
    points.forEach((x, p) => (s.scores[p] += x));
    s.history.push({ cards: s.cards, bids: s.r.bids, won: s.r.won, bonus, points, tricks: s.tricks });
    s.round++;
    if (s.round === s.plan.length) { s.over = true; s.phase = 'over'; } else deal(s);
    return done;
  }

  function replay(g) {
    const s = initial(g);
    g.acts.forEach(a => step(s, a));
    return s;
  }
  // Returns a new game with the action added; throws if it isn't legal.
  function act(g, a) {
    const next = { ...g, acts: g.acts.concat(a) };
    replay(next);
    return next;
  }

  // ---- games by text link ----
  // bots: one entry per seat, null for a person or a level name. Order of play is fixed, so a link only
  // needs the bids and cards, one byte each. Whoever leads bids last: one text covers the bid and the lead.
  const LEVELS = ['easy', 'medium', 'hard'], PLAN_IDS = ['full', 'brawl', 'quick'], VERSION = 0xD1, VERSION_SEA = 0xD2;
  function newTextGame(names, seed, id, plan, bots, sea) {
    if (bots.length !== names.length || bots.filter(b => b == null).length < 2) throw new Error('A text game needs at least 2 people');
    return { ...newGame(names, seed, id, plan, sea), bots: bots.slice() };
  }
  function nextActor(s) {
    if (s.over) return -1;
    if (s.phase === 'play') return s.r.turn;
    for (let i = 1; i <= s.n; i++) { const p = (s.r.turn + i) % s.n; if (s.r.bids[p] == null) return p; }
  }
  // The card a player has no choice about, or null.
  function forced(s) {
    if (s.phase !== 'play') return null;
    const opts = legal(s.r.hands[s.r.turn], s.r.trick);
    return opts.length === 1 ? opts[0] : null;
  }
  function checksum(bytes) {
    let h = 0x811C9DC5;
    for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
    return h & 0xFFFF;
  }
  const u32 = x => [x >>> 24, (x >>> 16) & 255, (x >>> 8) & 255, x & 255];
  function encode(g) {
    const b = [g.sea ? VERSION_SEA : VERSION, ...u32(g.id), ...u32(g.seed), PLAN_IDS.indexOf(g.plan), g.names.length];
    g.names.forEach((n, p) => { const t = [...new TextEncoder().encode(n)]; b.push(LEVELS.indexOf(g.bots[p]) + 1, t.length, ...t); });
    g.acts.forEach(a => b.push(a.bid != null ? a.bid : a.play));
    const c = checksum(b);
    b.push(c >> 8, c & 255);
    return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(code) {
    let b;
    try { b = [...atob(code.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0)); } catch { throw new Error('That link is damaged'); }
    const sum = b.length > 13 ? b.pop() + b.pop() * 256 : -1;
    if ((b[0] !== VERSION && b[0] !== VERSION_SEA) || sum !== checksum(b)) throw new Error('That link is damaged or cut off');
    const num = i => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    let i = 11;
    const names = [], bots = [];
    for (let p = 0; p < b[10]; p++) {
      bots.push(b[i] ? LEVELS[b[i] - 1] || 'medium' : null);
      names.push(new TextDecoder().decode(new Uint8Array(b.slice(i + 2, i + 2 + b[i + 1]))));
      i += 2 + b[i + 1];
    }
    const g = newTextGame(names, num(5), num(1), PLAN_IDS[b[9]], bots, b[0] === VERSION_SEA), s = initial(g);
    for (; i < b.length; i++) {
      const p = nextActor(s), a = s.phase === 'bid' ? { p, bid: b[i] } : { p, play: b[i] };
      step(s, a); // throws on anything illegal
      g.acts.push(a);
    }
    return g;
  }

  // Everything player p is allowed to know. Computer players get this and nothing else.
  function viewOf(s, p) {
    const voids = Array.from({ length: s.n }, () => [false, false, false, false]);
    const seen = [];
    for (const t of s.tricks.map(x => x.cards).concat([s.r.trick])) {
      t.forEach((x, i) => {
        seen.push(cardOf(x.c));
        const lead = leadSuit(t.slice(0, i));
        if (lead >= 0 && isNum(x.c) && suit(x.c) !== lead) voids[x.p][lead] = true;
      });
    }
    return { me: p, n: s.n, cards: s.cards, phase: s.phase, hand: s.r.hands[p].slice(), left: s.r.hands.map(h => h.length),
      bids: s.phase === 'bid' ? null : s.r.bids.slice(), won: s.r.won.slice(), bonus: s.r.bonus.slice(), loot: s.r.loot.slice(), deck: s.deck,
      trick: s.r.trick.map(t => ({ ...t })), turn: s.r.turn, seen, voids };
  }

  const winners = s => s.scores.map((x, i) => (x === Math.max(...s.scores) ? i : -1)).filter(i => i >= 0);

  const api = { TRUMP, PIRATE, TURNCOAT, CAPTAIN, SIREN, FLAG, DECK, TURNCOAT_FLAG, KRAKEN, WHALE, LOOT, PLANS, isNum, suit, value, kind, cardOf,
    leadSuit, legal, winning, resolve, trickBonus, roundScore, settle, playInto, newGame, initial, step, replay, act, viewOf, winners,
    newTextGame, nextActor, forced, encode, decode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Reckoning = api;
})(typeof self !== 'undefined' ? self : this);
