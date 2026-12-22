// The table, run on this phone: you against computer players. It takes the same messages
// the original room server took, so the screens and the rules engine did not have to change.
import * as E from './engine.js';

const ME = 'p1';
const NAMES = ['Salt', 'Rook', 'Juno', 'Brine', 'Wick', 'Marlow', 'Pip'];
const read = (k) => { try { return JSON.parse(localStorage.getItem('dmt.' + k)); } catch { return null; } };
const write = (k, x) => { try { if (x === null) localStorage.removeItem('dmt.' + k); else localStorage.setItem('dmt.' + k, JSON.stringify(x)); } catch { /* private browsing */ } };

let s = null;
const isBot = (id) => id[0] === 'c';
const inPlay = (g) => !!g && ['bidding', 'playing', 'power', 'roundEnd'].includes(g.phase);

export const canResume = () => inPlay(read('game'));
export function resume() { s = read('game'); }
export function open() {
  s = E.newGame('');
  const last = read('house') ?? {};
  if (last.options) E.setOptions(s, last.options);
  seat(last.rivals ?? 3);
}
function seat(n) {
  n = Math.min(NAMES.length, Math.max(1, Math.floor(n) || 3));
  s.players = []; s.hostId = null;
  E.addPlayer(s, ME, 'You');
  for (let i = 0; i < n; i++) E.addPlayer(s, 'c' + (i + 1), NAMES[i]);
}
export function view(myName) {
  const v = structuredClone(E.viewFor(s, ME));
  v.players.find((p) => p.id === ME).name = myName;
  return v;
}

export function handle(m) {
  const before = JSON.stringify(s);
  try {
    switch (m.t) {
      case 'opts':
        E.setOptions(s, m.patch);
        if (m.patch.rivals) seat(Number(m.patch.rivals));
        write('house', { options: s.options, rivals: s.players.length - 1 });
        break;
      case 'start': E.startGame(s); break;
      case 'bid': E.placeBid(s, ME, m.n, m.cannon); break;
      case 'play': E.playCard(s, ME, m.card, m.as); break;
      case 'power': E.usePower(s, ME, m.a); break;
      case 'next': if (m.round === s.round) E.nextRound(s); break;
      case 'lobby': E.toLobby(s); break;
    }
    // Computers bid from their own cards only, before you do. Bids stay hidden until yours is in.
    if (s.phase === 'bidding') for (const p of s.players) if (isBot(p.id)) E.autoAct(s, p.id);
  } catch (e) {
    s = JSON.parse(before); // a refused move must leave no trace
    throw e;
  }
  save();
}
const save = () => write('game', inPlay(s) ? s : null);

const due = () => (s?.phase === 'playing' ? E.turnOf(s) : s?.phase === 'power' ? s.power.pid : null);
export const botDue = () => { const id = due(); return !!id && isBot(id); };
export function botStep() { E.autoAct(s, due()); save(); }
