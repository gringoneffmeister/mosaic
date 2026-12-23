// Dead Man's Tally: rules engine. Pure functions over a plain JSON state, no I/O.

export const SUITS = ['L', 'B', 'A', 'C']; // lanterns, bottles, anchors, coffins (trump)
export const TRUMP = 'C';
export const PIRATES = { W1: 'maren', W2: 'finch', W3: 'gage', W4: 'sable', W5: 'tam' };
export const MAX_PLAYERS = 8;
export const GHOST_ID = 'ghost';

export const SCHEDULES = {
  classic: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  pairs: [2, 2, 4, 4, 6, 6, 8, 8, 10, 10],
  brawl: [6, 7, 8, 9, 10],
  fives: [5, 5, 5, 5, 5],
  tens: [10, 10, 10, 10, 10, 10, 10, 10, 10, 10],
  whirlpool: [9, 9, 7, 7, 5, 5, 3, 3, 1, 1],
  single: [1],
};

export const DEFAULT_OPTIONS = {
  kraken: false, whale: false, loot: false, powers: false, free: false, slow: false,
  book: false, scoring: 'classic', cannonball: false, schedule: 'classic',
};

export class RuleError extends Error {}
const fail = (m) => { throw new RuleError(m); };

/* ---------- cards ---------- */
export function kind(card) {
  const c = card[0];
  if (SUITS.includes(c)) return 'number';
  return { W: 'pirate', N: 'nell', K: 'king', S: 'siren', F: 'fog', G: 'loot', X: 'kraken', P: 'whale' }[c];
}
export const suitOf = (card) => (kind(card) === 'number' ? card[0] : null);
export const rankOf = (card) => (kind(card) === 'number' ? Number(card.slice(1)) : 0);
// What a played card counts as, once Nell has picked a side.
export const roleOf = (p) => (kind(p.card) === 'nell' ? (p.as === 'pirate' ? 'pirate' : 'fog') : kind(p.card));
const ESCAPES = ['fog', 'loot'];

export function buildDeck(o) {
  const d = [];
  for (const s of SUITS) for (let i = 1; i <= 14; i++) d.push(s + i);
  d.push('W1', 'W2', 'W3', 'W4', 'W5', 'N', 'K', 'S1', 'S2', 'F1', 'F2', 'F3', 'F4', 'F5');
  if (o.loot) d.push('G1', 'G2');
  if (o.kraken) d.push('X');
  if (o.whale) d.push('P');
  return d;
}

function cryptoRandInt(n) {
  const lim = Math.floor(0x100000000 / n) * n, a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
export function shuffle(arr, rand = cryptoRandInt) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const ORDER = 'LBACFGNSWKPX';
export const sortHand = (h) => h.slice().sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]) || Number(a.slice(1)) - Number(b.slice(1)));

/* ---------- tricks ---------- */
// The suit to follow: escapes defer to the next card; a number sets it; anything else means no suit.
export function leadSuit(plays) {
  for (const p of plays) {
    const r = roleOf(p);
    if (ESCAPES.includes(r)) continue;
    return r === 'number' ? suitOf(p.card) : null;
  }
  return null;
}
// `free` is the house rule that nobody has to follow suit. What wins does not change.
export function legalCards(hand, plays, free = false) {
  const s = leadSuit(plays);
  if (free || !s || !hand.some((c) => suitOf(c) === s)) return hand.slice();
  return hand.filter((c) => suitOf(c) === s || kind(c) !== 'number');
}

// Winner by the ordinary ranking. Ignores any kraken or whale in the list.
function ordinaryWinner(all) {
  const plays = all.filter((p) => !['kraken', 'whale'].includes(roleOf(p)));
  if (!plays.length) return null;
  const first = (r) => plays.find((p) => roleOf(p) === r);
  const king = first('king'), siren = first('siren'), pirate = first('pirate');
  if (king && siren) return siren;
  if (king) return king;
  if (pirate) return pirate;
  if (siren) return siren;
  const nums = plays.filter((p) => roleOf(p) === 'number');
  if (!nums.length) return plays[0];
  const trumps = nums.filter((p) => suitOf(p.card) === TRUMP);
  const lead = suitOf(nums[0].card);
  const pool = trumps.length ? trumps : nums.filter((p) => suitOf(p.card) === lead);
  return pool.reduce((b, p) => (rankOf(p.card) > rankOf(b.card) ? p : b));
}

// => { winner, nextLeader, destroyed, winPlay, bonuses:[{code,pts}], allies:[pid] }
// `book` picks the newer rulebook over the printed reference cards where the two differ.
export function resolveTrick(plays, book = false) {
  const beast = plays.filter((p) => ['kraken', 'whale'].includes(roleOf(p))).pop(); // the later one rules
  const out = { winner: null, nextLeader: null, destroyed: null, beast: beast ? roleOf(beast) : null, winPlay: null, bonuses: [], allies: [] };
  let win;
  if (out.beast === 'kraken') {
    out.destroyed = 'kraken';
    if (book) out.nextLeader = (ordinaryWinner(plays) || beast).pid;
    else { // the next seat to the left, skipping the ghost
      const i = plays.indexOf(beast), after = [...plays.slice(i + 1), ...plays.slice(0, i)];
      out.nextLeader = (after.find((p) => p.pid !== GHOST_ID) || beast).pid;
    }
    return out;
  }
  if (out.beast === 'whale') {
    const nums = plays.filter((p) => roleOf(p) === 'number');
    if (!nums.length) { out.destroyed = 'whale'; out.nextLeader = beast.pid; return out; }
    win = nums.reduce((b, p) => (rankOf(p.card) > rankOf(b.card) ? p : b));
  } else win = ordinaryWinner(plays);

  out.winner = out.nextLeader = win.pid;
  out.winPlay = win;
  for (const p of plays) if (rankOf(p.card) === 14) out.bonuses.push(suitOf(p.card) === TRUMP ? { code: 'trump14', pts: 20 } : { code: 'suit14', pts: 10 });
  if (!out.beast) {
    const n = (r) => plays.filter((p) => roleOf(p) === r).length;
    const w = roleOf(win);
    if (w === 'siren' && n('king')) out.bonuses.push({ code: 'king', pts: 40 });
    if (w === 'king') for (let i = 0; i < n('pirate'); i++) out.bonuses.push({ code: 'pirate', pts: 30 });
    if (w === 'pirate') for (let i = 0; i < n('siren'); i++) out.bonuses.push({ code: 'siren', pts: 20 });
    out.allies = plays.filter((p) => roleOf(p) === 'loot' && p.pid !== win.pid).map((p) => p.pid);
  }
  return out;
}

/* ---------- scoring ---------- */
export function scoreRound(s) {
  const n = s.cards, res = {};
  const exact = (id) => id !== GHOST_ID && s.bids[id] === s.won[id];
  for (const p of humans(s)) {
    const bid = s.bids[p.id], won = s.won[p.id], off = Math.abs(bid - won), hit = off === 0;
    const items = [];
    let base, share;
    if (s.options.scoring === 'rascal') {
      if (s.cannon[p.id]) { share = hit ? 1 : 0; base = hit ? 15 * n : 0; }
      else { share = hit ? 1 : off === 1 ? 0.5 : 0; base = 10 * n * share; }
    } else {
      share = hit ? 1 : 0;
      base = bid === 0 ? (hit ? 10 * n : -10 * n) : hit ? 20 * bid : -10 * off;
    }
    let bonus = 0;
    for (const b of s.bonuses[p.id]) if (share) { const pts = b.pts * share; bonus += pts; items.push({ code: b.code, pts }); }
    for (const a of s.alliances) if ((a.a === p.id || a.b === p.id) && exact(a.a) && exact(a.b)) { bonus += 20; items.push({ code: 'ally', pts: 20, with: a.a === p.id ? a.b : a.a }); }
    const bet = s.bets[p.id] || 0;
    if (bet) { const pts = hit ? bet : -bet; bonus += pts; items.push({ code: 'bet', pts }); }
    res[p.id] = { cards: n, bid, won, base, bonus, items, cannon: !!s.cannon[p.id], total: base + bonus };
  }
  return res;
}

/* ---------- game flow ---------- */
export const humans = (s) => s.players.filter((p) => p.id !== GHOST_ID);
const player = (s, id) => s.players.find((p) => p.id === id) || fail('That player is not in this game.');

export function newGame(code) {
  return { code, phase: 'lobby', options: { ...DEFAULT_OPTIONS }, players: [], hostId: null, gameNo: 0 };
}
export function addPlayer(s, id, name) {
  if (s.phase !== 'lobby') fail('The game has already started.');
  if (humans(s).length >= MAX_PLAYERS) fail('This crew is full. Eight players is the limit.');
  name = cleanName(name);
  if (humans(s).some((p) => p.name.toLowerCase() === name.toLowerCase())) fail('Someone here already uses that name.');
  s.players.push({ id, name, auto: false, score: 0, history: [] });
  s.hostId ??= id;
}
export function cleanName(n) {
  n = String(n ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
  n = Array.from(n).slice(0, 14).join('').trim();
  return n || fail('Enter a name first.');
}
export function setOptions(s, patch) {
  if (s.phase !== 'lobby') fail('Rules are locked once the game starts.');
  const o = s.options;
  for (const k of ['kraken', 'whale', 'loot', 'powers', 'free', 'slow', 'cannonball', 'book']) if (typeof patch[k] === 'boolean') o[k] = patch[k];
  if (['classic', 'rascal'].includes(patch.scoring)) o.scoring = patch.scoring;
  if (Object.hasOwn(SCHEDULES, String(patch.schedule))) o.schedule = patch.schedule;
}
// Eight hands cap at eight cards, as printed in the rulebook.
export const dealSize = (want, hands) => Math.min(want, Math.floor(70 / hands));

export function startGame(s, rand = cryptoRandInt) {
  if (s.phase !== 'lobby') fail('The game has already started.');
  s.players = humans(s);
  if (s.players.length < 2) fail('You need at least two players.');
  for (const p of s.players) { p.score = 0; p.history = []; }
  s.firstDealer = rand(s.players.length);
  if (s.players.length === 2) s.players.push({ id: GHOST_ID, name: 'Old Barnacle', auto: false, score: 0, history: [] });
  s.gameNo++;
  s.log = s.options.slow ? [] : null; // finished tricks, for players who were away
  s.rounds = SCHEDULES[s.options.schedule].map((n) => dealSize(n, s.players.length));
  s.round = -1;
  dealRound(s, rand);
}
export function dealRound(s, rand = cryptoRandInt) {
  s.round++;
  s.cards = s.rounds[s.round];
  const deck = shuffle(buildDeck(s.options), rand);
  const each = (v) => Object.fromEntries(s.players.map((p) => [p.id, v()]));
  s.hands = each(() => []);
  for (let i = 0; i < s.cards; i++) for (const p of s.players) s.hands[p.id].push(deck.pop());
  for (const p of humans(s)) s.hands[p.id] = sortHand(s.hands[p.id]);
  s.deck = deck;
  s.bids = {}; s.cannon = {}; s.bets = {}; s.alliances = [];
  s.won = each(() => 0); s.bonuses = each(() => []);
  const h = humans(s);
  s.dealer = h[(s.firstDealer + s.round) % h.length].id;
  s.starter = h[(s.firstDealer + s.round + 1) % h.length].id;
  s.trickNo = 0; s.trick = null; s.power = null; s.lastTrick = null;
  s.phase = 'bidding';
}
function trickOrder(s, leader) {
  const ids = s.players.map((p) => p.id);
  if (ids.includes(GHOST_ID)) { // the ghost always plays second, unless it leads
    const h = humans(s).map((p) => p.id);
    if (leader === GHOST_ID) return [GHOST_ID, s.starter, h.find((x) => x !== s.starter)];
    return [leader, GHOST_ID, h.find((x) => x !== leader)];
  }
  const i = ids.indexOf(leader);
  return ids.slice(i).concat(ids.slice(0, i));
}
function openTrick(s, leader) {
  s.trickNo++;
  s.trick = { order: trickOrder(s, leader), plays: [] };
  s.phase = 'playing';
  runGhost(s);
}
export const turnOf = (s) => (s.phase === 'playing' ? s.trick.order[s.trick.plays.length] : null);
function runGhost(s) {
  if (turnOf(s) !== GHOST_ID) return;
  const card = s.hands[GHOST_ID].pop();
  commit(s, GHOST_ID, card, kind(card) === 'nell' ? 'fog' : null);
}

export function placeBid(s, id, n, cannon) {
  if (s.phase !== 'bidding') fail('Bidding is over for this round.');
  player(s, id);
  if (!Number.isInteger(n) || n < 0 || n > s.cards) fail('That bid is out of range.');
  s.bids[id] = n;
  s.cannon[id] = s.options.scoring === 'rascal' && s.options.cannonball && cannon === true;
  if (humans(s).every((p) => p.id in s.bids)) openTrick(s, s.starter);
}
export function playCard(s, id, card, as) {
  if (turnOf(s) !== id) fail('It is not your turn yet.');
  const hand = s.hands[id];
  if (!hand.includes(card)) fail('You do not hold that card.');
  if (!legalCards(hand, s.trick.plays, s.options.free).includes(card)) fail('You must follow the suit that was led.');
  if (kind(card) === 'nell') { if (as !== 'pirate' && as !== 'fog') fail('Choose how to play Two-Faced Nell.'); } else as = null;
  hand.splice(hand.indexOf(card), 1);
  commit(s, id, card, as);
}
function commit(s, pid, card, as) {
  s.trick.plays.push(as ? { pid, card, as } : { pid, card });
  if (s.trick.plays.length < s.trick.order.length) return runGhost(s);
  const plays = s.trick.plays, r = resolveTrick(plays, s.options.book);
  s.lastTrick = { id: `${s.gameNo}.${s.round}.${s.trickNo}`, plays, winner: r.winner, nextLeader: r.nextLeader, destroyed: r.destroyed, beast: r.beast, winCard: r.winPlay?.card ?? null, bonuses: r.bonuses, allies: [] };
  if (r.winner) {
    s.won[r.winner]++;
    s.bonuses[r.winner].push(...r.bonuses);
    if (r.winner !== GHOST_ID) for (const a of r.allies) if (a !== GHOST_ID) { s.alliances.push({ a, b: r.winner }); s.lastTrick.allies.push(a); }
  }
  s.log?.push(s.lastTrick);
  s.trick = { order: [], plays: [] };
  s.nextLeader = r.nextLeader;
  const last = s.trickNo === s.cards;
  const who = r.winPlay && PIRATES[r.winPlay.card];
  if (s.options.powers && who && r.winner !== GHOST_ID && (!last || (who === 'tam' && s.options.book))) return openPower(s, r.winner, who);
  afterTrick(s);
}
function afterTrick(s) {
  s.power = null;
  if (s.trickNo === s.cards) return endRound(s);
  openTrick(s, s.nextLeader);
}
function endRound(s) {
  const res = scoreRound(s);
  for (const p of humans(s)) { p.history.push(res[p.id]); p.score += res[p.id].total; }
  s.phase = s.round === s.rounds.length - 1 ? 'gameOver' : 'roundEnd';
}

/* ---------- pirate powers ---------- */
function openPower(s, pid, who) {
  s.phase = 'power';
  s.power = { pid, who };
  if (who === 'finch') {
    const drawn = s.deck.splice(-2);
    if (!drawn.length) return afterTrick(s); // every card was dealt, so there is nothing to draw
    s.hands[pid] = sortHand(s.hands[pid].concat(drawn));
    s.power.drawn = drawn;
  }
  if (who === 'sable' && !s.deck.length) return afterTrick(s);
}
export function usePower(s, id, a = {}) {
  const pw = s.power;
  if (s.phase !== 'power' || pw.pid !== id) fail('You have no power to use right now.');
  if (pw.who === 'maren') {
    if (!humans(s).some((p) => p.id === a.leader)) fail('Choose who leads the next trick.');
    s.nextLeader = a.leader;
  } else if (pw.who === 'finch') {
    const d = Array.isArray(a.discard) ? [...new Set(a.discard)] : [];
    if (d.length !== pw.drawn.length || !d.every((c) => s.hands[id].includes(c))) fail(`Choose ${pw.drawn.length} card${pw.drawn.length > 1 ? 's' : ''} to discard.`);
    s.hands[id] = s.hands[id].filter((c) => !d.includes(c));
  } else if (pw.who === 'gage') {
    if (![0, 10, 20].includes(a.bet)) fail('Bet 0, 10 or 20.');
    s.bets[id] = (s.bets[id] || 0) + a.bet;
  } else if (pw.who === 'tam') {
    const n = s.bids[id] + a.delta;
    if (![-1, 0, 1].includes(a.delta) || n < 0 || n > s.cards) fail('That bid is out of range.');
    s.bids[id] = n;
  }
  afterTrick(s);
}
export function nextRound(s, rand) {
  if (s.phase !== 'roundEnd') fail('The round is not over yet.');
  dealRound(s, rand);
}
export function toLobby(s) {
  s.players = humans(s);
  for (const p of s.players) { p.auto = false; p.score = 0; p.history = []; }
  for (const k of ['hands', 'deck', 'bids', 'cannon', 'bets', 'alliances', 'won', 'bonuses', 'trick', 'power', 'lastTrick', 'rounds', 'round', 'cards', 'log']) delete s[k];
  s.phase = 'lobby';
}

/* ---------- autopilot for a player who dropped out ---------- */
const strength = (c) => ({ king: 95, pirate: 80, nell: 78, siren: 60, whale: 5, kraken: 4, loot: 2, fog: 1 }[kind(c)] ?? rankOf(c) + (suitOf(c) === TRUMP ? 30 : 3));
export function autoAct(s, id) {
  if (s.phase === 'bidding' && !(id in s.bids)) {
    const e = s.hands[id].reduce((t, c) => t + (strength(c) >= 78 ? 0.8 : strength(c) >= 38 ? 0.6 : strength(c) >= 16 ? 0.25 : 0), 0);
    placeBid(s, id, Math.min(s.cards, Math.round(e)), false);
    return true;
  }
  if (s.phase === 'playing' && turnOf(s) === id) {
    const need = s.bids[id] > s.won[id], as = need ? 'pirate' : 'fog';
    const opts = legalCards(s.hands[id], s.trick.plays, s.options.free).sort((a, b) => strength(a) - strength(b));
    const wins = (c) => resolveTrick(s.trick.plays.concat({ pid: id, card: c, as })).winner === id;
    const w = opts.filter(wins), l = opts.filter((c) => !wins(c));
    const pick = need ? (w.at(-1) ?? opts[0]) : (l.at(-1) ?? opts[0]);
    playCard(s, id, pick, kind(pick) === 'nell' ? as : null);
    return true;
  }
  if (s.phase === 'power' && s.power.pid === id) {
    const d = s.won[id] - s.bids[id];
    usePower(s, id, { leader: id, bet: 0, delta: s.trickNo === s.cards ? Math.sign(d) : 0, discard: s.power.drawn });
    return true;
  }
  return false;
}

/* ---------- what one person is allowed to see ---------- */
export function viewFor(s, id, online = () => true) {
  const me = s.players.find((p) => p.id === id && id !== GHOST_ID);
  const revealed = !['lobby', 'bidding'].includes(s.phase);
  const live = s.phase !== 'lobby';
  const v = {
    code: s.code, phase: s.phase, options: s.options, hostId: s.hostId, gameNo: s.gameNo,
    you: me ? { id, hand: live ? s.hands[id] : [], bid: live ? s.bids[id] ?? null : null, cannon: live ? !!s.cannon[id] : false } : null,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, ghost: p.id === GHOST_ID, online: p.id === GHOST_ID || online(p.id), auto: p.auto, score: p.score, history: p.history,
      ...(live && { count: s.hands[p.id].length, won: s.won[p.id], hasBid: p.id in s.bids, bid: revealed ? s.bids[p.id] ?? null : null, cannon: revealed && !!s.cannon[p.id], bet: s.bets[p.id] || 0 }),
    })),
  };
  if (live) {
    Object.assign(v, { round: s.round, rounds: s.rounds, cards: s.cards, dealer: s.dealer, starter: s.starter, trickNo: s.trickNo, trick: s.trick && { ...s.trick, suit: leadSuit(s.trick.plays), leading: s.trick.plays.length ? resolveTrick(s.trick.plays).winner : null }, turn: turnOf(s), lastTrick: s.lastTrick, alliances: s.alliances });
    if (me && s.phase === 'playing' && v.turn === id) v.you.legal = legalCards(s.hands[id], s.trick.plays, s.options.free);
    if (s.power) {
      v.power = { pid: s.power.pid, who: s.power.who };
      if (s.power.pid === id) { v.power.drawn = s.power.drawn; if (s.power.who === 'sable') v.power.undealt = sortHand(s.deck); }
    }
  }
  return v;
}
