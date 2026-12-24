import { SPRITE, LOOKS, artURL, cardFace, cardName, loadPictures, look, setLook, suitIcon } from './art.js';
import { L, LANGS, POWER_CARD, cardText, setLang } from './lang.js';
import { cardSound, music, sfx, trickSound, unlock } from './sound.js';
import * as table from './table.js';

const $ = (s) => document.querySelector(s);
const app = $('#app'), overlay = $('#overlay'), sheet = $('#sheet'), lamp = $('#lamp');
$('#sprite').innerHTML = SPRITE;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- small helpers ---------- */
const mem = {};
const store = {
  get(k) { try { return localStorage.getItem('dmt.' + k) ?? mem[k] ?? null; } catch { return mem[k] ?? null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem('dmt.' + k, v); } catch { /* private browsing */ } },
};
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
// Redraw a region only when its markup changed, and keep keyboard focus where it was.
const drawn = new WeakMap();
function draw(el, html) {
  if (drawn.get(el) === html) return;
  const f = el.contains(document.activeElement) ? document.activeElement : null;
  const key = f && [f.dataset.a, f.dataset.v].join('|');
  drawn.set(el, html); el.innerHTML = html;
  if (key) for (const b of el.querySelectorAll('[data-a]')) if ([b.dataset.a, b.dataset.v].join('|') === key) { b.focus({ preventScroll: true }); break; }
}
const isOn = (k) => (k === 'bell' ? store.get('sound') === 'on' : store.get(k) !== 'off'); // effects and music start on, the turn bell starts off
const bell = () => { if (isOn('bell')) sfx('bell'); };
let wake;
async function keepAwake() { try { if (document.visibilityState === 'visible' && (!wake || wake.released)) wake = await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ } }

/* ---------- state ---------- */
let playing = false;                 // false on the home screen
let latest = null, v = null;       // newest state of the table, and the one on screen
let hold = null, holdTimer = null; // a finished trick stays on the table for a moment
let seenTrick = null, seenPlays = new Set(), wasMyTurn = false;
let sel = null, picks = [], bidSel = null, editBid = false, allIn = false, selAt = 0;
let ready = false;                // language and card art are asked once each time the game is opened
try { ready = sessionStorage.getItem('dmt.ready') === '1'; } catch { /* private browsing */ }
setLang(LANGS[store.get('lang')] ? store.get('lang') : /^es/i.test(navigator.language) ? 'es' : 'en');
setLook(store.get('look'));

const P = (id) => v.players.find((p) => p.id === id);
const mine = (id) => v.you && v.you.id === id;
const plain = (id) => (id === 'ghost' ? L.ghost : esc(P(id)?.name ?? L.someone));
const nm = (id) => (mine(id) ? L.you : plain(id));
const obj = (id) => (mine(id) ? L.youObj : plain(id));
const crew = () => v.players.filter((p) => !p.ghost);
const num = (n) => (n < 0 ? '−' + -n : String(n));

/* ---------- the table on this phone ---------- */
function send(m) {
  try { table.handle(m); } catch (e) { toast(L.error(e.message)); }
  receive(table.view(L.you));
}
// Computers play one card at a time, and wait while a trick or a sheet is being read.
let botTimer;
const paused = () => !playing || !ready || hold || overlay.innerHTML || sheet.open;
function drive() {
  clearTimeout(botTimer);
  if (paused() || !table.botDue()) return;
  botTimer = setTimeout(() => { if (paused() || !table.botDue()) return; table.botStep(); receive(table.view(L.you)); }, 700);
}
sheet.addEventListener('close', drive);
document.addEventListener('visibilitychange', () => { if (playing) keepAwake(); });

/* ---------- pacing: show each trick before moving on ---------- */
function receive(n) {
  latest = n;
  if (!hold) advance();
}
// Special cards as they land, then how the trick went for you. Only for things that happen while you watch.
let heard = new Set(), deal = '';
function sounds(n, finished, quiet) {
  const now = `${n.gameNo}.${n.round}`;
  if (deal !== now) { deal = now; heard = new Set(); }
  const plays = [...(finished?.plays ?? []), ...(finished ? [] : n.trick?.plays ?? [])].filter((p) => !heard.has(p.card));
  for (const p of [...(n.lastTrick?.plays ?? []), ...(finished ? [] : n.trick?.plays ?? [])]) heard.add(p.card);
  if (quiet || !ready || !isOn('fx')) return;
  let at = 0;
  for (const p of plays) { const c = cardSound(p); if (c) { sfx(c, at); at += 0.6; } }
  const me = finished && n.you && n.players.find((p) => p.id === n.you.id), how = me && trickSound(finished, me, Number(finished.id.split('.')[2]) === n.cards);
  if (how) sfx(how, at ? at + 0.35 : 0.15);
}
function advance() {
  const old = v, n = latest;
  const fresh = !old || !old.lastTrick && !old.trick && old.phase === 'lobby' || old.gameNo !== n.gameNo;
  if (n.phase === 'bidding' && (!old || old.round !== n.round || old.phase !== 'bidding' || fresh)) { sel = null; picks = []; bidSel = null; editBid = false; allIn = false; }
  if (old?.phase === 'bidding' && n.phase !== 'bidding' && n.phase !== 'lobby' && old.gameNo === n.gameNo && old.round === n.round && ready) chant(n);
  v = n;
  const id = n.lastTrick?.id ?? null;
  if (id && id !== seenTrick && old && old.gameNo === n.gameNo) {
    hold = n.lastTrick; sel = null; picks = [];
    clearTimeout(holdTimer); holdTimer = setTimeout(release, overlay.innerHTML ? 6500 : hold.bonuses.length || hold.beast || hold.allies.length ? 4200 : 2600);
  }
  sounds(n, hold, !old || old.gameNo !== n.gameNo);
  seenTrick = id;
  if (sel && !v.you?.hand.includes(sel)) sel = null;
  picks = picks.filter((c) => v.you?.hand.includes(c));
  render();
  const my = !hold && v.you && ((v.phase === 'playing' && v.turn === v.you.id) || (v.phase === 'power' && v.power.pid === v.you.id));
  if (my && !wasMyTurn) { bell(); navigator.vibrate?.(60); }
  wasMyTurn = my;
  document.title = my ? `${L.turnTitle} | ${L.title}` : L.title;
}
function release() { clearTimeout(holdTimer); hold = null; advance(); }

let chantTimers = [];
function chant(n) {
  chantTimers.forEach(clearTimeout); chantTimers = [];
  const bids = () => {
    overlay.innerHTML = `<div><h2>${L.bidsIn}</h2><div class="revealed">${n.players.filter((p) => !p.ghost).map((p) => `<div><span>${esc(p.name)}${p.cannon ? '<br><small class="muted">${L.allInTag}</small>' : ''}</span><b>${p.bid}</b></div>`).join('')}</div><button class="btn" data-a="closeOverlay">${L.playRound}</button></div>`;
    chantTimers.push(setTimeout(closeOverlay, 6000));
  };
  if (calm) return bids();
  L.chant.forEach((w, i) => chantTimers.push(setTimeout(() => { overlay.innerHTML = `<div class="chant" style="--l:${w.length}">${w}</div>`; navigator.vibrate?.(30); }, i * 620)));
  chantTimers.push(setTimeout(bids, 1950));
}
function closeOverlay() { chantTimers.forEach(clearTimeout); overlay.innerHTML = ''; drive(); }

/* ---------- pieces ---------- */
function card(c, as) { return `<span class="card" role="img" aria-label="${esc(cardName(c))}">${cardFace(c, as)}</span>`; }
// The tally itself: due strokes are pale, tricks won are lit, tricks past the bid are red.
function tally(bid, won) {
  const n = Math.max(bid ?? 0, won); let x = 2, out = '';
  for (let i = 0; i < n; i++) {
    const cls = i < won ? (bid !== null && i >= bid ? 't-over' : 't-won') : 't-due';
    if (i % 5 === 4) { out += `<path class="${cls}" d="M${x - 24} 15L${x} 4"/>`; x += 7; } else { out += `<path class="${cls}" d="M${x + 1} 2L${x} 18"/>`; x += 6; }
  }
  return n ? `<svg class="tally" viewBox="0 0 ${x} 20" style="aspect-ratio:${x}/20" aria-hidden="true">${out}</svg>` : '';
}
function count(p, long) {
  if (p.ghost) return `<span class="count">${tally(null, p.won)}<span class="muted">${L.tricks(p.won)}</span></span>`;
  return `<span class="count" aria-label="${L.wonBid(p.won, p.bid)}">${tally(p.bid, p.won)}<span>${long ? L.wonBid(p.won, p.bid) : `${p.won}/${p.bid}`}</span></span>`;
}
/* ---------- screens ---------- */
function scratches() {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let d = '';
  for (let y = 0; y < 13; y++) for (let x = -1; x < 6; x++) {
    const ox = x * 84 + (y % 2) * 40 + r() * 14, oy = y * 62 + r() * 12, k = 1 + Math.floor(r() * 5);
    for (let i = 0; i < k; i++) d += i === 4 ? `M${ox - 6} ${oy + 30}L${ox + 44} ${oy + 10}` : `M${ox + i * 11 + r() * 3} ${oy + r() * 4}L${ox + i * 11 - 2 + r() * 3} ${oy + 36 + r() * 5}`;
  }
  return `<div class="scratches"><svg viewBox="0 0 420 800" preserveAspectRatio="xMidYMid slice"><path d="${d}" stroke="#f2a93b" stroke-opacity=".34" stroke-width="2.200" stroke-linecap="round"/></svg></div>`;
}
const setupScreen = () => `<section class="page home setup">${scratches()}
  <h2 id="h-lang">Language / <span lang="es">Idioma</span></h2>
  <div class="pair" role="group" aria-labelledby="h-lang">${Object.values(LANGS).map((l) => `<button class="choice" data-a="lang" data-v="${l.code}" lang="${l.code}" aria-pressed="${l.code === L.code}">${l.self}</button>`).join('')}</div>
  <h2 id="h-art">${L.cardArt}</h2>
  <div class="pair" role="group" aria-labelledby="h-art">${LOOKS.map((k) => `<button class="choice pic" data-a="look" data-v="${k}" aria-pressed="${k === look}"><img src="${artURL('K', k)}" alt=""><span>${L.looks[k]}</span></button>`).join('')}</div>
  <button class="btn wide" data-a="ready">${L.goOn}</button></section>`;
const homeScreen = () => `<section class="page home ${L.code}">${scratches()}
  <h1>${L.logo.map((w) => `<span>${w}</span>`).join('')}</h1>
  <p class="lede">${L.tagline}</p>
  <div class="fan">${card('W1')}${card('K')}${card('S1')}</div>
  ${table.canResume() ? `<button class="btn wide" data-a="resume">${L.resume}</button><button class="btn plain wide" data-a="new" style="margin-top:12px">${L.start}</button>` : `<button class="btn wide" data-a="new">${L.start}</button>`}
  <a class="btn plain wide friends" href="https://dead-mans-tally.gringo-games.workers.dev/">${L.friends}</a>
  <div class="links"><a class="link" href="../">${L.allGames}</a><button class="link" data-a="film">${L.film}</button><button class="link" data-a="rules">${L.howTo}</button><button class="link" data-a="setup">${L.setup}</button></div></section>`;

function lobbyScreen() {
  const o = v.options, n = v.players.length;
  const tog = (k) => `<label class="opt"><b>${L.opts[k][0]}</b><span>${L.opts[k][1]}</span><input type="checkbox" role="switch" data-opt="${k}" ${o[k] ? 'checked' : ''}></label>`;
  const pick = (k, all) => `<select class="field" data-opt="${k}">${all.map(([val, t]) => `<option value="${val}" ${o[k] === val ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<section class="page">
  <h2>${L.rivals}</h2>
  <label class="opt"><b>${L.rivalsLabel}</b><span>${L.list(v.players.filter((p) => !mine(p.id)).map((p) => esc(p.name)))}</span><select class="field" data-opt="rivals">${[1, 2, 3, 4, 5, 6, 7].map((k) => `<option ${k === n - 1 ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
  <h2 style="margin-top:26px">${L.house}</h2>
  ${['free', 'powers', 'kraken', 'whale', 'loot'].map(tog).join('')}${o.powers || o.kraken ? tog('book') : ''}
  <label class="opt"><b>${L.scoring}</b><span>${o.scoring === 'rascal' ? L.rascalText : L.classicText}</span>${pick('scoring', [['classic', L.classic], ['rascal', L.rascal]])}</label>
  ${o.scoring === 'rascal' ? tog('cannonball') : ''}
  <label class="opt"><b>${L.roundsLabel}</b>${pick('schedule', Object.entries(L.schedules))}</label>
  <div class="stickybar"><button class="btn wide" data-a="start">${L.dealFor(n)}</button></div>
  <div class="links"><button class="link" data-a="film">${L.film}</button><button class="link" data-a="rules">${L.howTo}</button><button class="link" data-a="setup">${L.setup}</button><button class="link" data-a="leave">${L.leave}</button></div>
  <div class="links">${playing ? `<button class="link" data-a="music">${L.musicIs(isOn('music'))}</button>` : ''}<button class="link" data-a="fx">${L.fxIs(isOn('fx'))}</button></div></section>`;
}

/* ---------- the table ---------- */
function order() { // everyone else, clockwise from you
  const i = v.players.findIndex((p) => mine(p.id));
  return i < 0 ? v.players : [...v.players.slice(i + 1), ...v.players.slice(0, i)];
}
const actors = () => (hold ? [] : v.phase === 'bidding' ? crew().filter((p) => !p.hasBid).map((p) => p.id) : v.phase === 'playing' ? [v.turn] : v.phase === 'power' ? [v.power.pid] : []);

// Largest cards that fit the space between the seats and your hand, in one row or two.
function fit(n) {
  const f = $('.felt'), W = f.clientWidth - 20, H = f.clientHeight - 8;
  const gap = (c) => (c > 5 ? 5 : 9);
  const size = (c) => { const rows = Math.ceil(n / c); return Math.min(W > 480 ? 130 : 104, (W - gap(c) * (c - 1)) / c, ((H - 32 - 6 * (rows - 1)) / rows - 20) / 1.4); };
  const two = Math.ceil(n / 2), cols = n > 3 && size(two) > size(n) ? two : n;
  return { cols, g: gap(cols), w: Math.max(30, Math.floor(size(cols))) };
}
function felt() {
  if (hold || v.phase === 'playing') {
    const t = hold ?? v.trick, plays = t.plays, ids = hold ? plays.map((p) => p.pid) : t.order;
    const best = hold ? hold.winner : t.leading, n = ids.length;
    const { cols, w, g } = fit(n);
    const cells = ids.map((id, i) => {
      const p = plays[i];
      if (!p) return `<div class="play slot ${id === v.turn ? 'now' : ''}"><span class="card"></span><small>${nm(id)}</small></div>`;
      const k = `${v.gameNo}.${v.round}.${p.card}`, isNew = !seenPlays.has(k);
      seenPlays.add(k);
      return `<div class="play ${id === best ? 'best' : ''} ${isNew ? 'in' : ''}">${card(p.card, p.as)}<small>${nm(id)}</small></div>`;
    }).join('');
    return `<div class="plays ${hold ? (hold.destroyed ? 'sunk' : 'held') : ''}" style="--c:${cols};--cw:${w}px;--g:${g}px">${cells}</div><p class="lead">${hold || !plays.length ? '' : t.suit ? L.led(`<span class="chip s-${t.suit}">${suitIcon(t.suit)} ${L.suits[t.suit]}</span>`) : plays.every((p) => ['F', 'G'].includes(p.card[0]) || p.as === 'fog') ? L.noSuitYet : L.noSuit}</p>`;
  }
  if (v.phase === 'bidding') {
    const me = v.you && P(v.you.id);
    const start = L.leadsFirst(plain(v.starter), mine(v.starter));
    if (!me || (me.hasBid && !editBid)) {
      const left = crew().filter((p) => !p.hasBid);
      return `${me ? `<h2>${L.youBid(v.you.bid, v.you.cannon)}</h2>` : `<h2>${L.bidding}</h2>`}<p class="muted" style="margin:8px 0">${L.waitFor(left.map((p) => esc(p.name)).join(', '))} ${start}</p>${me ? `<button class="btn plain small" data-a="rebid">${L.changeBid}</button>` : ''}`;
    }
    const nums = Array.from({ length: v.cards + 1 }, (_, i) => i);
    return `<h2>${L.howMany}</h2><p class="muted" style="margin-top:6px">${L.thisRound(L.tricks(v.cards))} ${start}</p>
      <div class="bids" style="--c:${Math.min(6, nums.length)}">${nums.map((n) => `<button data-a="bid" data-v="${n}" class="${bidSel === n ? 'sel' : ''}" aria-pressed="${bidSel === n}">${n}</button>`).join('')}</div>
      ${v.options.scoring === 'rascal' && v.options.cannonball ? `<label class="allin"><input type="checkbox" data-allin ${allIn ? 'checked' : ''}><span>${L.allIn(15 * v.cards)}</span></label>` : ''}`;
  }
  if (v.phase === 'power') {
    const w = v.power, own = mine(w.pid), pw = L.powers[w.who], face = POWER_CARD[w.who], name = cardName(face);
    if (!own) return `<div style="--cw:min(92px,32cqh);display:grid;justify-items:center;gap:8px">${card(face)}<h3>${name}</h3><p>${esc(P(w.pid).name)} ${pw.wait}</p></div>`;
    const body = {
      maren: () => `<div class="pick">${crew().map((p) => `<button data-a="power" data-v="leader:${p.id}">${mine(p.id) ? L.me : esc(p.name)}</button>`).join('')}</div>`,
      finch: () => `<p class="muted">${L.drew(L.list(w.drawn.map(inText)), L.cards(w.drawn.length))}</p>`,
      gage: () => `<div class="pick">${[0, 10, 20].map((n) => `<button data-a="power" data-v="bet:${n}">${n || L.noBet}</button>`).join('')}</div>`,
      sable: () => `<div class="undealt">${w.undealt.map((c) => card(c)).join('')}</div>`,
      tam: () => `<div class="pick">${[-1, 0, 1].filter((d) => v.you.bid + d >= 0 && v.you.bid + d <= v.cards).map((d) => `<button data-a="power" data-v="delta:${d}">${d ? L.bidN(v.you.bid + d) : L.keepN(v.you.bid)}</button>`).join('')}</div>`,
    }[w.who]();
    return `<h2>${name}</h2><p>${pw.ask}</p>${body}`;
  }
  return '';
}
const inText = (c) => L.withCard(c, cardName(c));
function caption() {
  const h = hold, more = v.phase === 'playing' ? L.leadsNext(plain(h.nextLeader), mine(h.nextLeader)) : '';
  if (h.destroyed) return `${h.destroyed === 'kraken' ? L.krakenSinks : L.whaleEats} ${more}`;
  const pts = h.bonuses.reduce((t, b) => t + b.pts, 0);
  return [`<strong>${L.winsWith(plain(h.winner), mine(h.winner), inText(h.winCard))}</strong>`, h.beast === 'whale' && L.whaleNote, pts && h.winner !== 'ghost' && L.ifHolds(pts), h.allies.length && L.ties(L.list(h.allies.map(obj)), obj(h.winner))].filter(Boolean).join(' ');
}
function action() {
  if (hold) return ['turn', `<p>${caption()}</p><button class="btn plain small" data-a="skip">${L.next}</button>`];
  const wait = actors(), me = v.you?.id, my = me && wait.includes(me);
  if (v.phase === 'bidding' && my || v.phase === 'bidding' && editBid) return ['', `<p>${bidSel === null ? L.pickNumber : ''}</p><button class="btn" data-a="lock" ${bidSel === null ? 'disabled' : ''}>${bidSel === null ? L.bid : L.bidN(bidSel)}</button>`];
  if (v.phase === 'power' && my && v.power.who === 'finch') { const n = v.power.drawn.length; return ['', `<p>${L.chosen(picks.length, n)}</p><button class="btn" data-a="discard" ${picks.length === n ? '' : 'disabled'}>${L.throwAway}</button>`]; }
  if (v.phase === 'power' && my && v.power.who === 'sable') return ['', `<p>${L.outOfPlay(L.cards(v.power.undealt.length))}</p><button class="btn" data-a="power" data-v="done:1">${L.doneLooking}</button>`];
  if (sel) {
    const ok = v.phase === 'playing' && my, legal = ok && v.you.legal.includes(sel);
    const text = `<p><strong>${esc(cardName(sel))}</strong><br>${ok && !legal ? L.mustFollow(L.suits[v.trick.suit]) : cardText(sel, v.options.powers)}</p>`;
    if (!legal) return ['turn', text];
    return ['turn', sel === 'N' ? `<p><strong>${L.names.N}</strong><br>${L.playHerAs}</p><button class="btn small" data-a="play" data-v="pirate">${L.wraith}</button><button class="btn small plain" data-a="play" data-v="fog">${L.fog}</button>` : `${text}<button class="btn" data-a="play">${L.play}</button>`];
  }
  if (v.phase === 'playing') return my ? ['turn', `<p><strong>${v.trick.plays.length ? L.yourTurn : L.yourLead}</strong> ${L.tapCard}</p>`] : ['', `<p class="muted">${L.waitFor(plain(v.turn))}</p>`];
  if (v.phase === 'power') return ['', my ? '<p></p>' : `<p class="muted">${L.waitFor(plain(v.power.pid))}</p>`];
  return ['', `<p class="muted">${L.trickOf(Math.min(v.trickNo + 1, v.cards), v.cards)}</p>`];
}
function handHTML() {
  if (!v.you) return '';
  const my = !hold && v.phase === 'playing' && v.turn === v.you.id;
  return v.you.hand.map((c) => `<button data-a="card" data-v="${c}" class="${sel === c || picks.includes(c) ? 'sel' : ''} ${my && !v.you.legal.includes(c) ? 'no' : ''}" aria-pressed="${sel === c || picks.includes(c)}">${card(c)}</button>`).join('');
}
function gameScreen() {
  let g = app.querySelector('.game');
  if (!g) { app.innerHTML = '<section class="game"><div class="top"></div><div class="mid"><div class="mates"></div><div class="felt" data-a="felt"></div></div><div class="me"></div><div class="act"></div><div class="hand"></div></section>'; drawn.delete(app); g = app.firstChild; }
  const q = (s) => g.querySelector(s), me = v.you && P(v.you.id), others = order(), act = actors();
  draw(q('.top'), `<span><b>${L.round} ${v.round + 1}</b> <span class="muted">${L.ofRounds(v.rounds.length, L.cards(v.cards))}</span></span><button class="btn plain small" data-a="menu">${L.menu}</button>`);
  q('.mates').style.setProperty('--n', others.length <= 4 ? Math.max(2, others.length) : 4);
  draw(q('.mates'), others.map((p) => `<div class="mate ${act.includes(p.id) && v.phase !== 'bidding' ? 'on' : ''} ${p.online || p.ghost ? '' : 'off'}" data-seat="${p.id}"><div class="nm"><span>${v.phase === 'bidding' && p.hasBid ? `<i aria-label="${L.hasBid}">✓</i> ` : ''}${plain(p.id)}</span><span>${p.ghost ? '' : num(p.score)}</span></div>${v.phase === 'bidding' ? '' : count(p)}</div>`).join(''));
  q('.me').hidden = !me; if (me) draw(q('.me'), `${v.phase === 'bidding' ? `<span class="muted">${L.yourHand}</span>` : count(me, true)}<span>${me.bet ? `<span class="muted">${L.betTag(me.bet)}</span>` : ''}${L.points(num(me.score))}</span>`);
  const [cls, html] = action(); q('.act').className = 'act ' + cls; draw(q('.act'), html);
  q('.hand').hidden = !v.you; q('.hand').classList.toggle('two', (v.you?.hand.length ?? 0) > 5); draw(q('.hand'), handHTML());
  if (!v.you) draw(q('.act'), hold ? `<p>${caption()}</p>` : `<p class="muted">${L.watching} ${v.phase === 'playing' ? L.toPlay(plain(v.turn)) : ''}</p>`);
  draw(q('.felt'), felt());
  placeRef(g);
  swing(hold ? hold.nextLeader : act.length === 1 ? act[0] : null, g);
}
// The lantern hangs over whoever must act: a seat at the top, or your own hand.
function swing(id, g) {
  let x = innerWidth / 2, y = innerHeight * 0.38;
  const el = id && (mine(id) ? g.querySelector('.hand') : g.querySelector(`[data-seat="${id}"]`));
  if (el) { const r = el.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / (mine(id) ? 3 : 2); }
  lamp.style.transform = `translate(${x}px,${y}px)`;
}

/* ---------- results ---------- */
const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
function resultScreen() {
  const over = v.phase === 'gameOver', ps = crew().sort((a, b) => b.score - a.score), top = ps.filter((p) => p.score === ps[0].score);
  const row = (p) => { const h = p.history.at(-1); return `<li class="${mine(p.id) ? 'me-row' : ''}"><span class="nm">${esc(p.name)}</span><span class="pts ${h.total > 0 ? 'up' : h.total < 0 ? 'dn' : ''}">${signed(h.total)}</span><span class="tot">${num(p.score)}</span><small>${L.resultLine(h.bid, h.cannon, h.won)}: ${signed(h.base)}${h.items.map((i) => `, ${signed(i.pts)} ${L.why[i.code]}${i.with ? L.withAlly(obj(i.with)) : ''}`).join('')}</small></li>`; };
  const big = (a, t) => `<button class="btn wide" data-a="${a}">${t}</button>`;
  const next = over ? big('lobby', L.again) : big('next', L.dealRound(v.round + 2));
  return `<section class="result ${L.code}">${over ? `<div class="crown">${card('K')}<h2>${top.length > 1 ? L.tie(L.list(top.map((p) => esc(p.name)))) : L.wins(plain(top[0].id), mine(top[0].id))}</h2><p class="muted">${L.after(num(ps[0].score), L.rounds(v.rounds.length))}</p></div>` : `<h2>${L.roundDone(v.round + 1)}</h2>`}
  <ol>${ps.map(row).join('')}</ol><div class="stickybar">${next}<div style="display:flex;justify-content:center"><button class="link" data-a="scores">${L.fullSheet}</button></div></div></section>`;
}

/* ---------- render ---------- */
let screen = '';
function show(name, html) {
  if (screen !== name) { screen = name; app.innerHTML = ''; drawn.delete(app); scrollTo(0, 0); if (name !== 'game') lamp.style.transform = ''; }
  if (html !== undefined) draw(app, html);
}
// The host's phone plays the music, so a room full of phones doesn't play it eight times.
const tune = () => music(!!(ready && v && playing && isOn('music') && !sheet.querySelector('video')));
function render() {
  tune();
  refs.hidden = true;
  if (!ready) return show('setup', setupScreen());
  if (!playing || !v) return show('home', homeScreen());
  if (v.phase === 'lobby') { closeOverlay(); return show('lobby', lobbyScreen()); }
  if (!hold && (v.phase === 'roundEnd' || v.phase === 'gameOver')) return show(v.phase + v.round, resultScreen());
  show('game'); gameScreen(); drive();
}
addEventListener('resize', () => { if (screen === 'game') gameScreen(); });

/* ---------- reference tabs: tap one, or drag it out from the edge ---------- */
const refs = $('#ref'), refTabs = refs.querySelector('.tabs'), refPanel = refs.querySelector('.panel'), refScrim = $('#refscrim');
let refOpen = false, refAt = 0, refDragged = false;
function placeRef(g) {
  refs.hidden = false;
  const r = g.querySelector('.mid').getBoundingClientRect(), all = L.ref(v.options);
  refTabs.style.top = r.top + 'px'; refTabs.style.height = r.height + 'px';
  draw(refTabs, all.map((t, i) => `<button class="${t.dark ? 'dark' : ''} ${refOpen && i === refAt ? 'on' : ''}" data-a="ref" data-v="${i}" aria-expanded="${refOpen && i === refAt}">${t.tab}</button>`).join(''));
  const t = all[refAt];
  refPanel.className = 'panel ' + (t.dark ? 'dark' : '');
  draw(refPanel, `<div class="leaf"><h2>${t.title}</h2>${t.rows.map(([c, name, text, off, pts]) => `<div class="refrow ${off ? 'off' : ''}">${card(c)}<div><b>${name}</b>${off ? `<em>${L.notInGame}</em>` : text}</div>${pts ? `<strong>${pts}</strong>` : ''}</div>`).join('')}${t.note ? `<p>${t.note}</p>` : ''}</div>`);
}
function slideRef(open) {
  refOpen = open; refs.style.transform = ''; refs.classList.remove('drag'); refs.classList.toggle('open', open); refScrim.classList.toggle('open', open); refPanel.inert = !open;
  const g = app.querySelector('.game'); if (g) placeRef(g);
}
function tapRef(i) { const same = refOpen && i === refAt; refAt = i; slideRef(!same); }
{
  let from = null;
  refPanel.inert = true;
  refs.addEventListener('pointerdown', (e) => {
    refDragged = false;
    const b = e.target.closest('[data-a=ref]');
    from = { x: e.clientX, y: e.clientY, t: e.timeStamp, w: refs.offsetWidth, on: false, open: refOpen, tab: b ? Number(b.dataset.v) : refAt };
  });
  addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    if (!from.on) {
      if (Math.hypot(dx, dy) < 7) return;
      if (Math.abs(dy) > Math.abs(dx) && from.open) { from = null; return; } // scrolling the card, not sliding it
      from.on = refDragged = true; refAt = from.tab; refs.classList.add('drag');
      const g = app.querySelector('.game'); if (g) placeRef(g);
    }
    from.x2 = Math.min(from.w, Math.max(0, (from.open ? 0 : from.w) + dx));
    refs.style.transform = `translateX(${from.x2}px)`;
  });
  const end = (e) => {
    if (from?.on) {
      const speed = (e.clientX - from.x) / Math.max(1, e.timeStamp - from.t);
      slideRef(Math.abs(speed) > 0.45 ? speed < 0 : from.x2 < from.w * (from.open ? 0.35 : 0.7));
      setTimeout(() => { refDragged = false; }, 60);
    }
    from = null;
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && refOpen) slideRef(false); });
}

/* ---------- sheets ---------- */
function openSheet(html) { const [, title, body] = html.match(/^<h2>(.*?)<\/h2>([^]*)$/); sheet.innerHTML = `<div class="bar"><h2>${title}</h2><button class="btn plain small" data-a="closeSheet">${L.close}</button></div>${body}`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const rulesHTML = () => L.rules(card, v?.options ?? {}).replace('</h2>', `</h2><button class="btn wide" data-a="film" style="margin:16px 0 4px">${L.film}</button>`);
// The how-to-play video, in the language this phone is using.
const FILM = 'video/how-to-play-';
const filmHTML = () => `<h2>${L.howTo}</h2><video class="film" src="${FILM}${L.code}.mp4" poster="${FILM}${L.code}.jpg" controls autoplay playsinline></video>`;
sheet.addEventListener('close', () => { const f = sheet.querySelector('video'); if (f) { f.pause(); f.remove(); tune(); } });
sheet.addEventListener('error', (e) => { if (e.target.matches?.('video')) toast(L.filmFail); }, true);
const menuHTML = () => { const b = (a, t) => `<button class="btn plain" data-a="${a}">${t}</button>`; return `<h2>${L.menu}</h2><div class="menu">${b('film', L.film)}${b('rules', L.howTo)}${b('scores', L.scoresheet)}${b('swapLang', L.language)}${b('swapLook', L.artIs(L.looks[look]))}${playing ? b('music', L.musicIs(isOn('music'))) : ''}${b('fx', L.fxIs(isOn('fx')))}${b('sound', L.bell(isOn('bell')))}${b('end', L.endGame)}${b('leave', L.leaveTable)}</div>`; };
function scoresHTML() {
  const ps = crew();
  return `<h2>${L.scoresheet}</h2><div class="sheetscroll" style="clear:both"><table><thead><tr><th>${L.round}</th>${ps.map((p) => `<th style="max-width:76px">${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${v.rounds.map((c, i) => `<tr><td>${i + 1} <span class="muted">(${c})</span></td>${ps.map((p) => `<td>${p.history[i] ? `${signed(p.history[i].total)}<br><small class="muted">${p.history[i].won}/${p.history[i].bid}</small>` : ''}</td>`).join('')}</tr>`).join('')}<tr><td><b>${L.total}</b></td>${ps.map((p) => `<td><b>${num(p.score)}</b></td>`).join('')}</tr></tbody></table></div>`;
}

/* ---------- input ---------- */
function sit(begin) { begin(); playing = true; v = null; receive(table.view(L.you)); keepAwake(); }
function play(as) { if (!sel) return; const c = sel; sel = null; send({ t: 'play', card: c, as }); render(); }
function chooseLang(c) { setLang(c); store.set('lang', c); document.title = L.title; if (v) for (const n of [v, latest]) n.players.find((p) => p.id === n.you.id).name = L.you; }
function chooseLook(k) { setLook(k); store.set('look', k); }
const ACT = {
  lang: (c) => { chooseLang(c); render(); }, look: (k) => { chooseLook(k); render(); },
  ready: () => { chooseLang(L.code); chooseLook(look); ready = true; try { sessionStorage.setItem('dmt.ready', '1'); } catch { /* private browsing */ } loadPictures(); render(); },
  setup: () => { ready = false; render(); },
  swapLook: () => { chooseLook(look === 'real' ? 'toon' : 'real'); loadPictures(); openSheet(menuHTML()); render(); },
  swapLang: () => { chooseLang(L.code === 'en' ? 'es' : 'en'); if (sheet.open) openSheet(menuHTML()); render(); },
  ref: (i) => { if (!refDragged) tapRef(Number(i)); }, closeRef: () => { if (!refDragged) slideRef(false); },
  new: () => { if (!table.canResume() || confirm(L.confirmNew)) sit(table.open); }, resume: () => sit(table.resume),
  rules: () => openSheet(rulesHTML()), film: () => openSheet(filmHTML()),
  menu: () => openSheet(menuHTML()),
  scores: () => openSheet(scoresHTML()),
  closeSheet: () => sheet.close(),
  sound: () => { store.set('sound', isOn('bell') ? 'off' : 'on'); bell(); openSheet(menuHTML()); },
  music: () => { store.set('music', isOn('music') ? 'off' : 'on'); if (sheet.open) openSheet(menuHTML()); render(); },
  fx: () => { store.set('fx', isOn('fx') ? 'off' : 'on'); if (isOn('fx')) sfx('hit'); if (sheet.open) openSheet(menuHTML()); render(); },
  start: () => send({ t: 'start' }), next: () => send({ t: 'next', round: v.round }), lobby: () => send({ t: 'lobby' }),
  end: () => { if (confirm(L.confirmEnd)) { sheet.close(); send({ t: 'lobby' }); } },
  leave: () => { location.reload(); }, // the game is saved after every card
  bid: (n) => { bidSel = Number(n); render(); }, rebid: () => { editBid = true; bidSel = v.you.bid; allIn = v.you.cannon; render(); },
  lock: () => { if (bidSel === null) return; send({ t: 'bid', n: bidSel, cannon: allIn }); editBid = false; },
  skip: release, felt: () => { if (hold) release(); }, closeOverlay,
  play: (as) => play(as),
  card: (c) => {
    if (!hold && v.phase === 'power' && mine(v.power.pid) && v.power.who === 'finch') { picks = picks.includes(c) ? picks.filter((x) => x !== c) : [...picks, c].slice(-v.power.drawn.length); return render(); }
    // A second, deliberate tap on a raised card plays it.
    if (sel === c) { if (!hold && v.phase === 'playing' && v.turn === v.you.id && v.you.legal.includes(c) && c !== 'N') { if (performance.now() - selAt > 350) play(); return; } sel = null; } else { sel = c; selAt = performance.now(); }
    render();
  },
  discard: () => { send({ t: 'power', a: { discard: picks } }); picks = []; },
  power: (x) => { const [k, val] = x.split(':'); send({ t: 'power', a: { [k]: k === 'leader' ? val : Number(val) } }); },
};
document.addEventListener('click', (e) => {
  if (isOn('fx') || isOn('music') || isOn('bell')) unlock();
  const b = e.target.closest('[data-a]');
  if (b && !b.disabled) ACT[b.dataset.a]?.(b.dataset.v, b);
  tune();
});
document.addEventListener('change', (e) => {
  const o = e.target.dataset?.opt;
  if (o) send({ t: 'opts', patch: { [o]: e.target.type === 'checkbox' ? e.target.checked : e.target.value } });
  if ('allin' in (e.target.dataset ?? {})) allIn = e.target.checked;
});
document.title = L.title;
if (ready) loadPictures();
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
