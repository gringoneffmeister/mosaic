// Midnight Orchid: screens and taps. You are player 0, the computer is player 1.
(function () {
  'use strict';
  const E = Duel, { C, DECKS } = E, ME = 0, FOE = 1;
  const $ = q => document.querySelector(q), app = $('#app'), veil = $('#veil');
  const read = k => { try { return JSON.parse(localStorage.getItem('mosaic:duel:' + k)); } catch { return null; } };
  const write = (k, v) => { try { v === null ? localStorage.removeItem('mosaic:duel:' + k) : localStorage.setItem('mosaic:duel:' + k, JSON.stringify(v)); } catch { /* private browsing */ } };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let g = null, opt = Object.assign({ deck: 'tide', level: 'medium' }, read('opt')), rec = Object.assign({ won: 0, lost: 0 }, read('rec'));
  let ui = {}, run = 0, busy = false, lifeWas = [20, 20];
  const fresh = () => ({ aim: null, atk: null, blk: null, sel: null, through: 0, done: 0, burnOk: false, note: '' });

  /* ---------- bits of markup ---------- */
  const COLN = { W: 'white', U: 'blue', B: 'black', R: 'red', C: 'colorless' };
  const pip = (c, t = '') => `<i class="pip ${COLN[c] ? 'p' + c : 'pn'}">${COLN[c] ? t : c}</i>`;
  const cost = d => (d.t === 'land' ? '' : [...d.cost].map(c => pip(c)).join(''));
  const key = d => { const c = d.t === 'land' ? (d.mana.length > 1 ? d.mana[0] : d.mana) : d.col[0] || 'C'; return `--k:var(--${c})`; };
  const pic = d => `<img src="art/${d.id}.jpg" alt="" draggable="false">`;
  const KIND = { land: 'Land', creature: 'Creature', artifact: 'Artifact', enchant: 'Enchantment', aura: 'Enchantment on a creature', instant: 'Instant · any time', sorcery: 'Sorcery · your main phase' };
  const landPip = d => (d.mana.length > 1 ? `<i class="pip split" style="--a:var(--${d.mana[0]});--b:var(--${d.mana[1]})"></i>` : pip(d.mana));
  const cardName = t => (t.k === 'pl' ? (t.p === ME ? 'you' : 'the computer') : t.k === 'gy' ? E.def(g, t.id).name : t.k === 'st' ? (g.stack.find(x => x.i === t.i) || { d: {} }).d.name : (t.i !== undefined && E.perm(g, t.i) ? (E.perm(g, t.i).ctl === ME ? 'your ' : '') + E.perm(g, t.i).d.name : ''));

  /* ---------- home ---------- */
  function home() {
    run++; busy = false; g = null; close();
    const saved = read('game');
    app.innerHTML = `<div class="home"><a href="../">‹ All games</a>
      <img class="hero" src="art/orchid.jpg" alt="">
      <h1>Midnight Orchid</h1><p>A wizards' duel, the old-school way. Play lands, summon creatures, throw fire. Take the computer from 20 life to nothing.</p>
      <h2>Your deck</h2><div class="decks">${Object.entries(DECKS).map(([k, d]) => `<button class="deck ${opt.deck === k ? 'on' : ''}" data-a="deck" data-v="${k}" aria-pressed="${opt.deck === k}">
        <img src="art/${k === 'tide' ? 'dawnwarden' : 'emberwyrm'}.jpg" alt=""><div><b>${d.name}</b><small>${[...d.cols].map(c => pip(c)).join('')} ${d.blurb}</small></div></button>`).join('')}</div>
      <h2>Computer</h2><div class="seg">${['easy', 'medium', 'hard'].map(l => `<button class="${opt.level === l ? 'on' : ''}" data-a="level" data-v="${l}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div>
      <div class="stackb">${saved ? '<button class="btn go" data-a="resume">Continue your duel</button>' : ''}<button class="btn ${saved ? '' : 'go'}" data-a="start">New duel</button><button class="btn" data-a="rules">How to play</button></div>
      ${rec.won + rec.lost ? `<p style="margin-top:16px;text-align:center">Won ${rec.won} · Lost ${rec.lost}</p>` : ''}</div>`;
  }
  function start() {
    run++; busy = false;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0], foe = opt.deck === 'tide' ? 'ember' : 'tide';
    g = E.newGame({ seed, decks: [opt.deck, foe], first: seed & 1 });
    g.level = opt.level; ui = fresh(); lifeWas = [20, 20];
    ui.note = g.active === ME ? 'You go first.' : 'The computer goes first.';
    loop();
  }
  function resume() { try { g = E.unpack(JSON.stringify(read('game'))); } catch { write('game', null); return home(); } run++; busy = false; ui = fresh(); lifeWas = g.pl.map(P => P.life); loop(); }
  const save = () => write('game', g && g.over === null ? JSON.parse(E.pack(g)) : null);

  /* ---------- when do you get asked? ---------- */
  const QUIET = ['pact', 'quarry'];
  function real(o) { // an option worth stopping for
    if (o.a === 'mana' || o.a === 'land') return false;
    const d = o.a === 'cast' ? E.def(g, o.id) : E.perm(g, o.i).d, bad = o.a === 'cast' ? d.bad : d.ab[o.n].bad;
    if (o.a === 'use' && QUIET.includes(d.id)) return false;
    const mine = t => (t.k === 'pl' ? t.p === ME : t.k === 'bf' ? E.perm(g, t.i).ctl === ME : t.k === 'st' ? g.stack.find(x => x.i === t.i).ctl === ME : false);
    return !(bad && !g.stack.length && o.targets.every(mine));
  }
  function skip() { // pass for the player?
    const q = g.pend, my = g.active === ME, top = g.stack[g.stack.length - 1];
    if (q.type === 'attack') return ui.done === g.turn;
    if (q.type !== 'act') return false;
    if (top) return top.ctl === ME || ui.through === g.turn || !E.options(g, ME).some(real);
    if (my && ui.done === g.turn) return true;
    if (my && g.step === 'main1') return false;
    if (my && g.step === 'main2') return !E.options(g, ME).some(o => o.a === 'land' || o.a === 'cast' || o.a === 'use');
    if (ui.through === g.turn) return true;
    if (my ? g.step === 'block' : ['attack', 'block', 'end'].includes(g.step)) return !E.options(g, ME).some(real);
    return true;
  }
  async function loop() {
    if (busy) return;
    busy = true; const me = run;
    draw();
    while (g && g.over === null) {
      const had = g.stack.length;
      if (g.pend.p === FOE) {
        await sleep(30);
        if (me !== run) return;
        const mv = DuelBot.move(g, FOE, g.level), logged = g.logn;
        E.act(g, FOE, mv);
        if (mv.a !== 'pass') note(logged);
        if (mv.a === 'pass' && !had) continue;
        draw();
        await sleep(mv.a === 'pass' ? 350 : mv.a === 'land' ? 550 : mv.a === 'attack' ? 900 : g.stack.length ? 1300 : 700);
      } else if (skip()) {
        const logged = g.logn, turn = g.turn;
        E.act(g, ME, g.pend.type === 'attack' ? { a: 'attack', ids: E.attackers(g).filter(m => m.d.must).map(m => m.i) } : { a: 'pass' });
        if (had) { note(logged); draw(); await sleep(750); } else if (turn !== g.turn) { ui.note = ''; draw(); await sleep(450); }
        else if (g.logn !== logged) { note(logged); draw(); await sleep(600); }
      } else break;
      if (me !== run) return;
    }
    busy = false;
    save(); draw();
    if (g.over !== null) finish();
    else if (g.pend.type === 'choose' || g.pend.type === 'order') chooser();
  }
  function note(since) { const l = g.log.filter(x => x.n > since && !/starts a turn/.test(x.m)).slice(-3).map(x => line(x)); if (l.length) ui.note = l.join('. ') + '.'; }
  const line = l => { const you = l.p === ME; if (/( resolves| dies| grows| is destroyed| is countered| has no target left)$/.test(l.m) || /^Mirror|blocks /.test(l.m)) return l.m;
    return you ? 'You ' + l.m.replace(/^(\w+?)(es|s)\b/, (m, a, b) => ({ goes: 'go', discards: 'discard', uses: 'use', takes: 'take', gives: 'give', has: 'have', had: 'had', loses: 'lose' }[m] || a + (b === 'es' ? 'e' : ''))) : 'Computer ' + l.m; };
  function send(mv) {
    const logged = g.logn;
    try { E.act(g, ME, mv); } catch (e) { toast(e.message[0].toUpperCase() + e.message.slice(1)); return; }
    ui.aim = ui.atk = ui.blk = ui.sel = null; ui.burnOk = false;
    note(logged); close(); loop();
  }

  /* ---------- the table ---------- */
  const lit = t => ui.aim && ui.aim.targets.some(x => E.same(x, t));
  function creature(m) {
    const p = E.pow(g, m), t = E.tou(g, m), b = [m.anim ? 2 : m.d.p, m.anim ? 2 : m.d.th], q = g.pend || {};
    const cls = ['cr'], mine = m.ctl === ME; let tag = '';
    if (m.tapped) cls.push('tap');
    if (lit({ k: 'bf', i: m.i })) cls.push('lit'); else if (ui.aim) cls.push('dimmed');
    if (g.atk.includes(m.i)) { cls.push('atk'); tag = 'attacking'; }
    if (ui.atk && mine && !ui.aim) { if (ui.atk.includes(m.i)) { cls.push('atk'); tag = 'attack!'; } else if (E.canAttack(g, m)) cls.push('lit'); }
    const on = ui.blk ? ui.blk[m.i] : g.blk[m.i];
    if (on !== undefined) { const a = E.perm(g, on); if (a) tag = 'blocks ' + a.d.name.split(' ').pop(); }
    if (ui.blk && ui.sel === m.i) { cls.push('lit'); tag = 'block which?'; }
    if (ui.blk && ui.sel === null && mine && on === undefined && q.type === 'block' && E.blockers(g).includes(m)) cls.push('lit');
    if (ui.blk && ui.sel !== null && g.atk.includes(m.i) && E.canBlock(g, E.perm(g, ui.sel), m)) cls.push('lit');
    if (!tag && m.sick && !E.has(m, 'haste') && mine && g.active === ME) tag = 'just arrived';
    if (!tag && g.bf.some(a => a.on === m.i && a.d.steals)) tag = 'on strings';
    return `<button class="${cls.join(' ')}" style="${key(m.anim ? { t: 'artifact', col: '' } : m.d)}" data-a="perm" data-i="${m.i}">${pic(m.d)}<b>${m.d.name}</b><span class="pt ${m.dmg ? 'hurt' : p > b[0] || t > b[1] ? 'up' : ''}">${p}/${t - m.dmg}</span>${tag ? `<span class="tag">${tag}</span>` : ''}</button>`;
  }
  function strip(p) { // lands counted by kind, everything else as small tiles
    const kinds = {}, rest = [];
    for (const m of E.mine(g, p)) { if (E.isCr(m)) continue; if (m.d.t === 'land' && !(ui.aim && lit({ k: 'bf', i: m.i }))) (kinds[m.d.id] = kinds[m.d.id] || []).push(m); else rest.push(m); }
    const l = Object.values(kinds).map(a => { const up = a.filter(m => !m.tapped), m = up[0] || a[0]; return `<button class="ld ${up.length ? '' : 'out'}" style="${key(m.d)}" data-a="perm" data-i="${m.i}" aria-label="${m.d.name}: ${up.length} of ${a.length} untapped">${landPip(m.d)}${m.d.basic || m.d.mana.length > 1 ? '' : `<small>${m.d.name.split(' ').pop()}</small>`}${up.length}<small>of ${a.length}</small></button>`; });
    const o = rest.map(m => { const h = m.on !== null && E.perm(g, m.on); return `<button class="th ${m.tapped ? 'tap' : ''} ${lit({ k: 'bf', i: m.i }) ? 'lit' : ui.aim ? 'dimmed' : ''}" style="${key(m.d)}" data-a="perm" data-i="${m.i}">${pic(m.d)}${m.d.name}${h ? ' → ' + h.d.name.split(' ').pop() : ''}</button>`; });
    return `<div class="strip">${(ui.aim ? o.concat(l.map(x => x.replace('class="ld', 'class="dimmed ld'))) : l.concat(o)).join('')}</div>`;
  }
  function who(p) {
    const P = g.pl[p], pool = Object.entries(P.pool).flatMap(([c, n]) => Array(n).fill(c));
    return `<div class="who ${g.active === p ? 'turn' : ''} ${lit({ k: 'pl', p }) ? 'lit' : ''}"><button class="life ${P.life !== lifeWas[p] ? 'pop' : ''}" data-a="player" data-p="${p}" aria-label="${p === ME ? 'Your' : "Computer's"} life: ${P.life}">${P.life}</button>
      <button class="nm" data-a="player" data-p="${p}"><b>${p === ME ? 'You' : 'Computer'}</b><small>${p === ME ? `${P.lib.length} cards left` : `${P.hand.length} in hand · ${P.lib.length} left`}${P.aside.length ? ` · ${P.aside.length} set aside` : ''}</small></button>
      <span class="side">${pool.length ? `<span class="pool">${pool.length > 6 ? pool.length + ' ' + [...new Set(pool)].map(c => pip(c)).join('') : pool.map(c => pip(c)).join('')}</span>` : ''}
      <button class="mini" data-a="grave" data-p="${p}">Graveyard ${P.gy.length}</button>${p === FOE ? '<button class="mini" data-a="menu" aria-label="Menu">•••</button>' : ''}</span></div>`;
  }
  function middle() {
    const top = g.stack[g.stack.length - 1];
    if (!top) return `<div class="mid"><span class="say">${ui.note || (g.over !== null ? '' : g.active === ME ? 'Your turn.' : 'The computer is playing.')}</span></div>`;
    const ab = top.id === undefined ? top.d.ab[top.n] : null;
    return `<button class="mid ${top.ctl === FOE ? 'foe' : ''} ${lit({ k: 'st', i: top.i }) ? 'lit' : ''}" data-a="stack">${pic(top.d)}<span><small>${top.ctl === ME ? 'You' : 'Computer'} ${ab ? 'use' : 'cast'}${top.ctl === ME ? '' : 's'}${g.stack.length > 1 ? ` · ${g.stack.length - 1} more waiting` : ''}</small><b>${top.d.name}${top.x ? ` for ${top.x}` : ''}</b>${ab ? ': ' + ab.name : ''}${top.tgt ? ` → ${cardName(top.tgt)}` : ''}</span></button>`;
  }
  function forecast(mv) { // what this fight does if nobody casts anything
    const w = E.clone(g, true), before = w.pl.map(P => P.life);
    E.act(w, ME, mv);
    for (let k = 0; k < 20 && w.over === null && ['attack', 'block', 'damage'].includes(w.step); k++) {
      const q = w.pend;
      if (q.type === 'block' || q.type === 'choose') break;
      E.act(w, q.p, q.type === 'order' ? { a: 'order', ids: q.opts } : { a: 'pass' });
    }
    const dead = p => g.bf.filter(m => m.ctl === p && E.isCr(m) && !w.bf.some(x => x.i === m.i)).map(m => m.d.name), bits = [], a = dead(ME), b = dead(FOE), d = before[ME] - w.pl[ME].life;
    bits.push(d > 0 ? `you take ${d}` : 'you take nothing');
    if (a.length) bits.push(`you lose ${a.join(', ')}`);
    if (b.length) bits.push(`computer loses ${b.join(', ')}`);
    return (w.over === FOE ? 'You would lose! ' : 'As it stands: ') + bits.join('; ') + '.';
  }
  function prompt() { // the line above the buttons, and the buttons
    const q = g.pend, b = (t, a, go, dis) => `<button class="btn ${go ? 'go' : ''}" data-a="${a}" ${dis ? 'disabled' : ''}>${t}</button>`;
    if (g.over !== null) return ['', b('See result', 'result', 1)];
    if (ui.aim) return [`${ui.aim.name}: tap a target.`, b('Cancel', 'cancel')];
    if (busy || q.p === FOE) return [g.active === ME ? '' : "Computer's turn", b('…', '', 0, 1)];
    if (q.type === 'attack') { ui.atk = ui.atk || E.attackers(g).filter(m => m.d.must).map(m => m.i); const n = ui.atk.length, sum = ui.atk.reduce((a, i) => a + E.pow(g, E.perm(g, i)), 0);
      return [n ? `Attacking for ${sum}.` : 'Tap the creatures that attack.', b(n ? `Attack with ${n}` : 'No attack', 'attack', 1) + (n ? '' : b('All of them', 'all'))]; }
    if (q.type === 'block') { ui.blk = ui.blk || {}; return [ui.sel !== null ? `Tap the attacker ${E.perm(g, ui.sel).d.name} should block.` : forecast({ a: 'block', map: ui.blk }), b(Object.keys(ui.blk).length ? 'Confirm blocks' : 'No blocks', 'block', 1) + (Object.keys(ui.blk).length ? b('Clear', 'clear') : '')]; }
    if (q.type !== 'act') return [q.why || '', b('Choose', 'choose', 1)];
    if (g.stack.length) return ['Respond? Gold cards can be played now.', b('Let it happen', 'pass', 1) + b('Let all through this turn', 'through')];
    const pool = Object.values(g.pl[ME].pool).reduce((a, n) => a + n, 0), warn = pool ? `Unused mana burns you for ${pool} when you move on.` : '';
    if (g.active === ME && g.step === 'main1') { const can = E.attackers(g).length; return [warn, can ? b('Go to combat', 'pass', 1) + b('End turn', 'end') : b('End turn', 'end', 1)]; }
    if (g.active === ME && g.step === 'main2') return [warn || 'After combat: anything else to play?', b('End turn', 'end', 1)];
    const when = { attack: 'before blocks', block: 'before damage', end: "end of computer's turn" }[g.step];
    return [`Play anything now? (${when})`, b(g.step === 'end' ? 'Nothing' : 'Carry on', 'pass', 1) + b('Skip the rest of this turn', 'through')];
  }
  function draw() {
    if (!g) return;
    const opts = !busy && g.pend && g.pend.p === ME ? E.options(g, ME) : [], can = new Set(opts.filter(o => o.id !== undefined).map(o => o.id));
    const [say, btns] = prompt(), crs = p => `<div class="strip row">${E.mine(g, p).filter(E.isCr).map(creature).join('')}</div>`;
    const steps = [['Start', ['untap', 'upkeep', 'draw']], ['Main', ['main1']], ['Combat', ['attack', 'block', 'damage']], ['Main 2', ['main2']], ['End', ['end', 'cleanup']]];
    const hand = g.pl[ME].hand.slice().sort((a, b) => (E.def(g, a).t === 'land') - (E.def(g, b).t === 'land') || E.cmc(E.def(g, a)) - E.cmc(E.def(g, b)) || (E.def(g, a).id < E.def(g, b).id ? -1 : 1));
    const keep = [...app.querySelectorAll('.strip, .hand')].map(e => e.scrollLeft);
    app.innerHTML = `<div class="table">${who(FOE)}${strip(FOE)}${crs(FOE)}${middle()}${crs(ME)}${strip(ME)}${who(ME)}
      <div class="steps">${steps.map(([n, s]) => `<span class="${s.includes(g.step) ? 'on' : ''}">${n}</span>`).join('')}</div>
      <div class="hand">${hand.map(id => { const d = E.def(g, id); return `<button class="hc ${can.has(id) ? 'can' : ''}" style="${key(d)}" data-a="hand" data-i="${id}"><b>${d.name}</b>${pic(d)}<span>${d.t === 'land' ? landPip(d) : cost(d)}</span></button>`; }).join('')}</div>
      <div class="ask">${say}</div><div class="btns">${btns}</div></div>`;
    app.querySelectorAll('.strip, .hand').forEach((e, i) => { e.scrollLeft = keep[i] || 0; });
    lifeWas = g.pl.map(P => P.life);
  }

  /* ---------- sheets ---------- */
  function sheet(html) { veil.innerHTML = `<div class="sheet" role="dialog">${html}</div>`; veil.hidden = false; }
  function close() { veil.hidden = true; veil.innerHTML = ''; }
  const face = (d, m) => `<div class="zoom" style="${key(d)}"><div class="zh">${d.name}<span>${d.t === 'land' ? landPip(d) : cost(d)}</span></div>${pic(d)}<div class="zt">${KIND[d.t]}${d.sub ? ' · ' + d.sub : ''}${d.t === 'creature' ? `<span>${m ? E.pow(g, m) + ' / ' + E.tou(g, m) : d.copy ? '' : d.p + ' / ' + d.th}</span>` : ''}</div><div class="zr">${d.text}</div></div>`;
  let sx = 1;
  function handCard(id) {
    const d = E.def(g, id), o = !busy && E.options(g, ME).find(o => o.id === id);
    if (o && o.maxX) sx = Math.min(sx, o.maxX);
    let why = '';
    if (!o && !busy && g.pend && g.pend.p === ME && g.pend.type === 'act') why = d.t === 'land' ? (g.pl[ME].landed ? 'You already played a land this turn.' : 'Lands are played in your main phase.') : d.t !== 'instant' && (g.active !== ME || g.stack.length || !/main/.test(g.step)) ? 'Only in your own main phase.' : !E.payment(g, ME, d.cost, d.cost.includes('X') ? 1 : 0) ? 'Not enough mana.' : 'Nothing to aim it at right now.';
    sheet(face(d) + (o && o.maxX ? `<div class="xrow"><button data-a="x" data-v="-1" data-i="${id}">−</button><span>X = ${sx}</span><button data-a="x" data-v="1" data-i="${id}">+</button></div>` : '') + (why ? `<p class="now">${why}</p>` : '') +
      `<div class="btns">${o ? `<button class="btn go" data-a="playcard" data-i="${id}">${d.t === 'land' ? 'Play this land' : o.targets ? 'Cast: pick a target' : 'Cast'}</button>` : ''}<button class="btn" data-a="close">Close</button></div>`);
  }
  function permCard(i) {
    const m = E.perm(g, i); if (!m) return;
    const opts = busy || !g.pend || g.pend.p !== ME ? [] : E.options(g, ME).filter(o => o.i === i), now = [];
    if (E.isCr(m)) { now.push(m.dmg ? `${m.dmg} damage this turn` : 'undamaged', m.tapped ? 'tapped' : 'untapped'); if (m.ctr) now.push(`${m.ctr} +1/+1 counter${m.ctr > 1 ? 's' : ''}`); if (m.sick && !E.has(m, 'haste')) now.push("can't attack until its controller's next turn"); } else now.push(m.tapped ? 'tapped' : 'untapped');
    if (g.cards[m.id].d !== m.d.id) now.push('really a Mirror Twin');
    const b = opts.flatMap(o => (o.a === 'mana' ? [...m.d.mana].map(c => `<button class="btn" data-a="mana" data-i="${i}" data-c="${c}">${m.d.once ? 'Sacrifice' : 'Tap'} for ${pip(c)}${m.d.amt > 1 ? ' ×' + m.d.amt : ''}</button>`) : [`<button class="btn go" data-a="use" data-i="${i}" data-n="${o.n}">${m.d.ab[o.n].name}</button>`]));
    sheet(face(m.d, m) + `<p class="now">${m.ctl === ME ? 'Yours' : "Computer's"}: ${now.join(', ')}.</p>${b.length ? `<div class="stackb" style="margin:0">${b.join('')}</div>` : ''}<button class="btn" data-a="close">Close</button>`);
  }
  let picks = [];
  function chooser() {
    const q = g.pend, ord = q.type === 'order', n = ord ? q.opts.length : q.n, d = o => (ord || q.zone === 'bf' ? E.perm(g, o).d : E.def(g, o));
    let opts = q.opts.slice();
    if (q.zone === 'lib') { const seen = new Set(); opts = opts.sort((a, b) => (d(a).name < d(b).name ? -1 : 1)).filter(o => !seen.has(d(o).id) && seen.add(d(o).id)); }
    sheet(`<h3>${ord ? `${E.perm(g, q.atk).d.name} is blocked by ${n}. Which takes damage first?` : q.why}</h3><div class="picks">${opts.map(o => { const k = picks.indexOf(o); return `<button class="pk ${k >= 0 ? 'on' : ''}" data-a="pick" data-i="${o}">${pic(d(o))}<b>${d(o).name}</b>${k >= 0 ? `<i>${k + 1}</i>` : ''}</button>`; }).join('')}</div>
      <button class="btn go" data-a="picked" ${picks.length === n ? '' : 'disabled'}>${picks.length === n ? 'Done' : `Pick ${n - picks.length} more`}</button><button class="btn" data-a="close">Look at the table</button>`);
  }
  function graveyard(p) {
    const ids = g.pl[p].gy.slice().reverse(), ex = g.pl[p].ex;
    sheet(`<h3>${p === ME ? 'Your' : "Computer's"} graveyard</h3>${ids.length ? `<div class="picks">${ids.map(id => `<button class="pk" data-a="read" data-i="${id}">${pic(E.def(g, id))}<b>${E.def(g, id).name}</b></button>`).join('')}</div>` : '<p class="now">Empty.</p>'}${ex.length ? `<p class="now">Removed from the game: ${ex.map(id => E.def(g, id).name).join(', ')}.</p>` : ''}<button class="btn" data-a="close">Close</button>`);
  }
  function finish() {
    if (!g.counted) { g.counted = true; if (g.over === ME) rec.won++; else rec.lost++; write('rec', rec); }
    const why = P => (P.life <= 0 ? 'ran out of life' : 'ran out of cards');
    const [h, t, art] = g.over === ME ? ['You win!', `The computer ${why(g.pl[FOE])} on turn ${g.turn}.`, 'dayofruin'] : g.over === 'draw' ? ['A draw', 'You went down together.', 'scales'] : ['The computer wins', `You ${g.gaveUp ? 'conceded' : why(g.pl[ME])} on turn ${g.turn}.`, 'bones'];
    sheet(`<img class="hero" src="art/${art}.jpg" alt=""><h3>${h}</h3><p class="now">${t}</p><button class="btn go" data-a="start">Play again</button><button class="btn" data-a="close">Look at the table</button><button class="btn" data-a="home">Change deck or level</button>`);
  }
  const RULES = `<div class="rules"><h3>How to play</h3>
    <h4>The goal</h4><p>Both start at 20 life. Take the computer to zero. You also win if it has to draw and has no cards left.</p>
    <h4>Your turn</h4><p>Your cards untap and you draw one. Then your main phase: play one land, and cast what you can afford. Then attack. Then a second main phase, if you still have something to play.</p>
    <h4>Mana</h4><p>Lands make mana. The circles on a card are its cost: a colored circle needs that color, a number takes any. Your lands are tapped for you when you cast. To choose yourself, tap the land first.</p><p><b>Mana burn:</b> mana you make and don't spend by the end of the phase costs you that much life.</p>
    <h4>Creatures</h4><p>The numbers are strength / toughness. A creature can't attack the turn it arrives. Attacking taps it, so it can't block on the computer's turn. Damage goes away at the end of the turn.</p>
    <h4>Combat</h4><p>The attacker picks attackers, the defender picks blockers. Unblocked creatures hit the player. Blocked ones fight. Only fliers block fliers. First strike hits first. A tapped blocker deals no damage.</p>
    <h4>Responding</h4><p>Instants can be played at any time, even on top of another spell. The last one played happens first. The game stops and asks whenever you hold something you could use.</p>
    <h4>Gold outline</h4><p>You can play it now. Tap any card to read it.</p></div><button class="btn go" data-a="close">Got it</button>`;
  let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 1900); }

  /* ---------- aiming ---------- */
  function begin(mv, o, name) {
    if (!o.targets) return send(mv);
    close();
    if (o.targets.every(t => t.k === 'gy')) { ui.aim = { mv, targets: o.targets, name }; sheet(`<h3>${name}: bring back which creature?</h3><div class="picks">${o.targets.map(t => `<button class="pk" data-a="gytgt" data-i="${t.id}">${pic(E.def(g, t.id))}<b>${E.def(g, t.id).name}</b></button>`).join('')}</div><button class="btn" data-a="cancel">Cancel</button>`); return; }
    ui.aim = { mv, targets: o.targets, name }; draw();
  }
  function aim(t) { if (!lit(t)) return toast("Can't target that"); const mv = Object.assign({}, ui.aim.mv, { tgt: t }); send(mv); }
  function leavePhase(f) { // one warning before unspent mana burns
    const n = Object.values(g.pl[ME].pool).reduce((a, b) => a + b, 0);
    if (n && !ui.burnOk && !g.stack.length) { ui.burnOk = true; return toast(`${n} unused mana will burn you. Tap again to go on.`); }
    f();
  }

  const DO = {
    deck: v => { opt.deck = v.v; write('opt', opt); home(); }, level: v => { opt.level = v.v; write('opt', opt); home(); },
    start, resume, home, close: () => { close(); if (g) draw(); }, rules: () => sheet(RULES),
    menu: () => sheet(`<h3>Menu</h3><button class="btn" data-a="log">What happened</button><button class="btn" data-a="rules">How to play</button><button class="btn" data-a="home">Leave the table (saved)</button>${g.over === null ? '<button class="btn" data-a="concede">Concede</button>' : ''}<button class="btn go" data-a="close">Back to the duel</button>`),
    concede: () => sheet('<h3>Concede this duel?</h3><p class="now">It counts as a loss.</p><button class="btn" data-a="concede2">Yes, concede</button><button class="btn go" data-a="close">Keep playing</button>'),
    concede2: () => { run++; busy = false; g.over = FOE; g.gaveUp = true; save(); draw(); finish(); },
    log: () => { let t = 0; sheet(`<h3>What happened</h3><div class="logl">${g.log.slice(-90).map(l => (l.turn !== t ? ((t = l.turn), `<b>Turn ${t}</b>`) : '') + `<div>${line(l)}</div>`).join('')}</div><button class="btn go" data-a="close">Close</button>`); veil.firstChild.scrollTop = 1e6; },
    grave: v => graveyard(+v.p), read: v => sheet(face(E.def(g, +v.i)) + '<button class="btn" data-a="close">Close</button>'),
    result: finish, choose: chooser,
    hand: v => { if (ui.aim) return toast('Pick a target, or cancel'); sx = 99; handCard(+v.i); },
    x: v => { const o = E.options(g, ME).find(o => o.id === +v.i); sx = Math.max(1, Math.min(o ? o.maxX : 1, sx + +v.v)); handCard(+v.i); },
    playcard: v => { const id = +v.i, d = E.def(g, id), o = E.options(g, ME).find(o => o.id === id); if (!o) return close(); const mv = { a: o.a, id }; if (o.maxX) mv.x = sx; begin(mv, o, d.name); },
    use: v => { const o = E.options(g, ME).find(o => o.a === 'use' && o.i === +v.i && o.n === +v.n); if (o) begin({ a: 'use', i: o.i, n: o.n }, o, E.perm(g, o.i).d.name); },
    mana: v => send({ a: 'mana', i: +v.i, c: v.c }),
    player: v => { if (ui.aim) aim({ k: 'pl', p: +v.p }); },
    stack: () => { const t = g.stack[g.stack.length - 1]; if (!t) return; if (ui.aim) return aim({ k: 'st', i: t.i }); sheet(face(t.d) + '<button class="btn" data-a="close">Close</button>'); },
    gytgt: v => { const mv = Object.assign({}, ui.aim.mv, { tgt: { k: 'gy', id: +v.i } }); send(mv); },
    cancel: () => { ui.aim = null; close(); draw(); },
    perm: v => {
      const i = +v.i, m = E.perm(g, i), q = g.pend;
      if (!m) return;
      if (ui.aim) return aim({ k: 'bf', i });
      if (!busy && q && q.p === ME && q.type === 'attack' && m.ctl === ME && E.canAttack(g, m)) { if (m.d.must) return toast('Iron Ram must attack'); ui.atk = ui.atk.includes(i) ? ui.atk.filter(x => x !== i) : ui.atk.concat(i); return draw(); }
      if (!busy && q && q.p === ME && q.type === 'block') {
        if (m.ctl === ME && E.isCr(m)) {
          if (ui.blk[i] !== undefined) { delete ui.blk[i]; ui.sel = null; return draw(); }
          if (ui.sel === i) { ui.sel = null; draw(); return permCard(i); }
          const a = g.atk.filter(x => E.canBlock(g, m, E.perm(g, x)));
          if (a.length === 1) { ui.blk[i] = a[0]; ui.sel = null; return draw(); }
          if (a.length) { ui.sel = i; return draw(); }
          toast(`${m.d.name} can't block this`); return;
        }
        if (ui.sel !== null && g.atk.includes(i)) { if (!E.canBlock(g, E.perm(g, ui.sel), m)) return toast("Can't block that one"); ui.blk[ui.sel] = i; ui.sel = null; return draw(); }
      }
      permCard(i);
    },
    all: () => { ui.atk = E.attackers(g).map(m => m.i); draw(); },
    attack: () => send({ a: 'attack', ids: ui.atk }), block: () => send({ a: 'block', map: ui.blk }), clear: () => { ui.blk = {}; ui.sel = null; draw(); },
    pass: () => leavePhase(() => send({ a: 'pass' })), end: () => leavePhase(() => { ui.done = g.turn; loop(); }), through: () => { ui.through = g.turn; send({ a: 'pass' }); },
    pick: v => { const o = +v.i, n = g.pend.type === 'order' ? g.pend.opts.length : g.pend.n; if (picks.includes(o)) picks = picks.filter(x => x !== o); else { if (picks.length === n) { if (n === 1) picks = []; else return; } picks.push(o); } const y = veil.firstChild.scrollTop; chooser(); veil.firstChild.style.animation = 'none'; veil.firstChild.scrollTop = y; },
    picked: () => { const ids = picks; picks = []; send({ a: g.pend.type === 'order' ? 'order' : 'choose', ids }); },
  };
  document.addEventListener('click', e => { if (e.target === veil) { if (ui.aim) DO.cancel(); else close(); return; } const b = e.target.closest('[data-a]'); if (b && !b.disabled && DO[b.dataset.a]) DO[b.dataset.a](b.dataset); });
  home();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js');
  self.DuelApp = { get state() { return g; }, set state(x) { run++; busy = false; g = x; ui = fresh(); loop(); }, get busy() { return busy; } };
})();
