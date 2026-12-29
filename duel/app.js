// Midnight Orchid: screens and taps. You are player 0, the computer is player 1.
(function () {
  'use strict';
  const E = Duel, { C, DECKS } = E, ME = 0, FOE = 1, F = DuelFx, S = F.S, T = DuelTale, A = DuelAudio;
  const $ = q => document.querySelector(q), app = $('#app'), veil = $('#veil');
  const read = k => { try { return JSON.parse(localStorage.getItem('mosaic:duel:' + k)); } catch { return null; } };
  const write = (k, v) => { try { v === null ? localStorage.removeItem('mosaic:duel:' + k) : localStorage.setItem('mosaic:duel:' + k, JSON.stringify(v)); } catch { /* private browsing */ } };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let g = null, opt = Object.assign({ deck: 'tide', level: 'medium', rules: 'classic', tell: true }, read('opt')), rec = Object.assign({ won: 0, lost: 0 }, read('rec'));
  let ui = {}, run = 0, busy = false;
  if (opt.music === undefined) opt.music = !S.muted; // someone who had already muted the game doesn't want a band
  function tune() { // the right music for what is on the screen
    A.music(!opt.music || (g && g.over !== null) ? null : g ? look(ME).cols[0] : 'home');
    if (g) { const low = Math.min(...g.pl.map(P => P.life)); A.heat(low <= 6 ? 2 : low <= 12 || g.atk.length || g.bf.filter(E.isCr).length >= 5 ? 1 : 0); }
  }
  const fresh = () => ({ aim: null, atk: null, blk: null, sel: null, through: 0, done: 0, burnOk: false, note: '', undo: [], fast: false, keep: null, pre: null });

  /* ---------- your own card names, kept on this device only ---------- */
  const OWN = Object.fromEntries(Object.values(C).map(d => [d.id, [d.name, d.text]]));
  let rename = null; // [pattern, map]
  const tr = t => (rename && t ? t.replace(rename[0], m => rename[1][m]) : t);
  function useNames(map) {
    const byName = Object.fromEntries(Object.entries(OWN).map(([id, [n]]) => [n, id])), ok = Object.keys(map || {}).filter(n => byName[n]).sort((a, b) => b.length - a.length);
    rename = ok.length ? [new RegExp('\\b(?:' + ok.map(n => n.replace(/[^\w\s]/g, '\\$&')).join('|') + ')\\b', 'g'), map] : null;
    for (const id in OWN) { C[id].name = tr(OWN[id][0]); C[id].text = tr(OWN[id][1]); }
    return ok.length;
  }
  const parseNames = t => Object.fromEntries(t.split(/\r?\n/).map(l => l.split('=').map(x => x.trim().replace(/[<>&"]/g, '').slice(0, 40))).filter(a => a.length === 2 && a[0] && a[1]));
  useNames(read('names'));

  /* ---------- bits of markup ---------- */
  const COLN = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless', A: 'artifact-only' };
  const pip = (c, t = '') => `<i class="pip ${COLN[c] ? 'p' + c : 'pn'}">${COLN[c] ? t : c}</i>`;
  const TAP = '<svg class="tapi" viewBox="0 0 24 24" role="img" aria-label="tap"><circle cx="12" cy="12" r="11.5"/><path d="M6.4 16.2A6.2 6.2 0 1 1 16.6 8.6"/><path class="hd" d="M20.4 5.6l-.8 8-6.8-4.6z"/></svg>';
  // Mana as circles: color letters, a cost that opens a line, and "pay 3" (but not "pay 3 life", and not X when it is just a number).
  const pips = t => [...t.matchAll(/\d+|[A-Z]/g)].map(m => pip(m[0])).join('');
  const mana = t => t.replace(/\b\d*[WUBRG]+\b|^(?:\d+|X)(?=[,:])|(\bpays? )(\d+|X)\b(?! life)(?:(, and )(\d+)(?= more))?|(\bcosts )(\d+)(?= more)/gm, (m, a, n, b, k, c, x) => (a ? a + pips(n) + (b ? b + pips(k) : '') : c ? c + pips(x) : pips(m)));
  const body = d => mana(d.text.replace(/^((?:[\dXWUBRG]+, )?)tap(?=[^.:\n]*:)/gim, '$1\u0001')).replace(/\u0001/g, TAP); // tap as a cost is a symbol, tap as an effect stays a word
  const cost = d => (d.t === 'land' ? '' : [...d.cost].map(c => pip(c)).join(''));
  const key = d => { const c = d.t === 'land' ? (d.mana || 'C').replace(/^C(?=.)/, '')[0] : d.col[0] || 'C'; return `--k:var(--${c})`; };
  const pic = d => `<img src="art/${d.pic || d.id}.jpg" alt="" draggable="false">`;
  const KIND = { land: 'Land', creature: 'Creature', artifact: 'Artifact', enchant: 'Enchantment', aura: 'Enchantment on a creature', instant: 'Instant · any time', sorcery: 'Sorcery · your main phase' };
  const landPip = d => (!d.mana ? '' : d.mana.length > 2 ? `<i class="pip any" style="--a:var(--${d.mana[0]});--b:var(--${d.mana[1]});--c:var(--${d.mana[2]});--d:var(--${d.mana[3] || d.mana[0]})"></i>` : d.mana.length > 1 ? `<i class="pip split ${d.mana.includes('B') ? 'hasB' : ''}" style="--a:var(--${d.mana[0]});--b:var(--${d.mana[1]});--ia:var(--i${d.mana[0]});--ib:var(--i${d.mana[1]})"></i>` : pip(d.mana));
  const cardName = t => (t.k === 'pl' ? (t.p === ME ? 'you' : 'the computer') : t.k === 'gy' ? E.def(g, t.id).name : t.k === 'st' ? (g.stack.find(x => x.i === t.i) || { d: {} }).d.name : (t.i !== undefined && E.perm(g, t.i) ? (E.perm(g, t.i).ctl === ME ? 'your ' : '') + E.perm(g, t.i).d.name : ''));

  /* ---------- home ---------- */
  const FACE = { tide: 'dawnwarden', patrol: 'oathknight', company: 'pikesquare', keep: 'stormkite', tower: 'deepdjinn', grave: 'mindwraith', goblins: 'goblinchief', oldwood: 'greatworm', ember: 'emberwyrm', wild: 'forestheart', order: 'blackhand', deep: 'oldman', brass: 'tripod', angels: 'pridecub', nightride: 'fenstallion', dragons: 'runedragon' };
  const own = id => OWN[id][0], picked = () => (opt.mine ? MY.playable(opt.mine) : null); // the deck you made and chose, if it can be played
  const MY = DuelBuild.ui({ app, read, write, sheet, close, toast, pip, landPip, cost, key, pic, zoom: d => face(d), own, S, art: id => `<img src="art/${id}.jpg" alt="">`, home: keep => { const y = scrollY; home(); if (keep) scrollTo(0, y); }, start: () => start(), choose: id => { opt.mine = id; write('opt', opt); }, gone: id => { if (opt.mine === id) { opt.mine = null; write('opt', opt); } } });
  function home() {
    MY.leave();
    run++; busy = false; g = null; F.forget(); close(); tune();
    const my = picked();
    let saved = read('game'); if (saved && saved.v !== 2) { write('game', null); saved = null; } // from before the big card set
    app.innerHTML = `<div class="home"><a href="../">‹ All games</a>
      <img class="hero" src="art/orchid.jpg" alt="">
      <h1>Midnight Orchid</h1><p>A wizards' duel, the old-school way. Play lands, summon creatures, throw fire. Take the computer from 20 life to nothing.</p>
      <h2>Your deck</h2>${[['One color', d => d.cols.length === 1], ['More colors', d => d.cols.length > 1]].map(([t, fits]) => `<h3>${t}</h3><div class="decks">${Object.entries(DECKS).filter(([, d]) => fits(d)).map(([k, d]) => `<button class="deck ${!my && opt.deck === k ? 'on' : ''}" data-a="deck" data-v="${k}" aria-pressed="${!my && opt.deck === k}">
        <img src="art/${FACE[k]}.jpg" alt=""><div><b>${d.name}</b><small>${[...d.cols].map(c => pip(c)).join('')} ${d.blurb}</small></div></button>`).join('')}</div>`).join('')}
      ${MY.tiles(my ? opt.mine : null)}
      <h2>Computer</h2><div class="seg">${['easy', 'medium', 'hard'].map(l => `<button class="${opt.level === l ? 'on' : ''}" data-a="level" data-v="${l}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div>
      <h2>Explain moves</h2><div class="seg">${[[1, 'On'], ['', 'Off']].map(([k, t]) => `<button class="${!!opt.tell === !!k ? 'on' : ''}" data-a="explain" data-v="${k}" aria-pressed="${!!opt.tell === !!k}">${t}</button>`).join('')}</div>
      <p class="era">${opt.tell ? 'The game stops and shows you what hit you, and why. The computer plays slower.' : 'The computer plays at full speed.'}</p>
      <h2>Sound</h2><div class="seg">${[['music', 'Music', opt.music], ['effects', 'Effects', !S.muted]].map(([a, t, on]) => `<button class="${on ? 'on' : ''}" data-a="${a}" aria-pressed="${on}">${t}: ${on ? 'on' : 'off'}</button>`).join('')}</div>
      <h2>Rules</h2><div class="seg">${[['classic', 'Classic'], ['modern', 'Modern']].map(([k, t]) => `<button class="${opt.rules === k ? 'on' : ''}" data-a="era" data-v="${k}" aria-pressed="${opt.rules === k}">${t}</button>`).join('')}</div>
      <p class="era">${opt.rules === 'modern' ? "Today's rules: no mana burn, redraw any hand, tapped blockers hit back." : 'The 1990s way: mana burn, tapped blockers deal no damage, one of each legend.'}</p>
      <div class="stackb play">${saved ? '<button class="btn go" data-a="resume">Continue your duel</button>' : ''}<button class="btn ${saved ? '' : 'go'}" data-a="start">New duel</button></div><div class="stackb"><button class="btn" data-a="rules">How to play</button><button class="btn" data-a="names">Card names</button></div>
      ${rec.won + rec.lost ? `<p style="margin-top:16px;text-align:center">Won ${rec.won} · Lost ${rec.lost}</p>` : ''}</div>`;
  }
  function start() {
    run++; busy = false; cut = null; close(); // the last result may still be up
    const seed = crypto.getRandomValues(new Uint32Array(1))[0], my = picked(), others = Object.keys(DECKS).filter(k => my || k !== opt.deck), foe = others[(seed >>> 1) % others.length];
    g = E.newGame({ seed, decks: [my || opt.deck, foe], first: seed & 1, modern: opt.rules === 'modern' });
    g.level = opt.level; g.v = 2; g.decks = [my ? 'mine' : opt.deck, foe]; if (my) g.my = { cols: my.cols, face: my.face }; F.forget(); ui = fresh();
    ui.note = g.active === ME ? 'You go first.' : 'The computer goes first.';
    ui.note = `The computer plays ${DECKS[foe].name}. ` + ui.note;
    loop();
  }
  function resume() { try { const j = read('game'); if (j.v !== 2) throw 0; g = E.unpack(JSON.stringify(j)); } catch { write('game', null); return home(); } run++; busy = false; ui = fresh(); F.forget(); loop(); }
  const save = () => write('game', g && g.over === null ? JSON.parse(E.pack(g)) : null);

  /* ---------- when do you get asked? ---------- */
  // Abilities that are nearly always possible: they wait for you, the game doesn't stop to offer them.
  const QUIET = ['pact', 'quarry', 'ashenorb', 'bonevalley', 'dreamkeeper', 'kindhippo', 'foolshood', 'candlerack', 'blackreservoir', 'smokemask', 'relicdigger', 'market', 'meltingtrail', 'slowriver', 'borderfort', 'tumblingmoon', 'forgetmill', 'oldwillow'];
  const UPKEEP = ['lookingglass', 'sleepinggiant'];
  function real(o) { // an option worth stopping for
    if (['mana', 'land', 'guide', 'bleed'].includes(o.a)) return false;
    if (o.a === 'gy') return true;
    const d = o.a === 'cast' ? E.def(g, o.id) : E.perm(g, o.i).d, bad = o.a === 'cast' ? d.bad : d.ab[o.n].bad;
    if (o.a === 'use' && QUIET.includes(d.id)) return false;
    const top = g.stack[g.stack.length - 1];
    if (d.id === 'pacthelm' && o.a === 'use') return g.step === 'block' && !g.stack.length;
    if (d.id === 'fireward') return top ? top.col.includes('R') : g.atk.some(i => E.colOf(E.perm(g, i)).includes('R'));
    if (d.id === 'goldenavatar' && o.a === 'use') return !!top || g.atk.includes(o.i) || g.blk[o.i] !== undefined;
    const mine = t => (t.k === 'pl' ? t.p === ME : t.k === 'bf' ? E.perm(g, t.i).ctl === ME : t.k === 'st' ? g.stack.find(x => x.i === t.i).ctl === ME : false);
    return !(bad && !g.stack.length && o.targets && o.targets.every(mine));
  }
  function skip() { // pass for the player?
    const q = g.pend, my = g.active === ME, top = g.stack[g.stack.length - 1];
    if (q.type === 'attack') return ui.done === g.turn;
    if (q.type !== 'act') return false;
    if (top) return top.ctl === ME || ui.through === g.turn || !E.options(g, ME).some(real);
    if (my && ui.done === g.turn) return true;
    if (my && g.step === 'main1') return false;
    if (my && g.step === 'main2') return !E.options(g, ME).some(o => o.a === 'land' || o.a === 'cast' || (o.a === 'use' && (real(o) || ['pact', 'quarry'].includes(E.perm(g, o.i).d.id))));
    if (my && g.step === 'upkeep') return !E.options(g, ME).some(o => o.a === 'gy' || (o.a === 'use' && UPKEEP.includes(E.perm(g, o.i).d.id)));
    if (ui.through === g.turn) return true;
    if (g.step === 'damage' && !g.gap && g.atk.length && E.options(g, ME).some(o => o.a === 'use' && E.perm(g, o.i).d.id === 'longsand')) return false;
    if (g.gap && g.step === 'damage') return !g.atk.length || !E.options(g, ME).some(real);
    if (my ? g.step === 'block' : ['attack', 'block', 'end'].includes(g.step)) return !E.options(g, ME).some(real);
    return true;
  }
  const pace = ms => sleep(ui.fast ? ms / 6 : ms);
  async function show() { // redraw, letting creatures strike first when combat damage was just dealt
    const me = run;
    if (F.due(g)) { const ms = F.strike(g, null, ui.lastBlk || {}); if (ms) await pace(ms); if (me !== run) return; }
    while (ui.told && ui.told.length) { await stopAndShow(ui.told.shift()); if (me !== run) return; }
    draw();
  }
  function did(p, mv) { const t = T.act(g, p, mv); F.heard(T.last); if (t && opt.tell) (ui.told = ui.told || []).push(t); }
  let heard = null;
  function stopAndShow(t) { // what just hit you, and why. Nothing moves until you have seen it.
    const fit = innerHeight < 640 ? 4 : 5, more = Math.max(0, t.rows.length - fit), rows = t.rows.slice(0, fit), art = (d, pt) => `<img src="art/${d === 'you' ? look(ME).face : C[d].pic || d}.jpg" alt="">${pt ? `<u>${pt.join('/')}</u>` : ''}`;
    const mark = r => (!r.mark ? '' : `<i class="${/^-/.test(r.mark) || r.mark === 'x' ? '' : 'w'}">${{ x: '✕', back: '↩', theirs: '⇄', tap: '⟳' }[r.mark] || r.mark.replace('-', '−')}</i>`), name = d => (d === 'you' ? 'You' : C[d].name);
    const one = rows.length === 1 && rows[0].vic && rows[0], left = t.life === null ? '' : `<p class="now">${t.life > 0 ? `You have ${t.life} life left.` : 'That was your last life.'}</p>`;
    const src = one && (one.src ? (one.pt ? `<div class="tc">${art(one.src, one.pt)}<b>${name(one.src)}</b></div>` : `<div class="tc card">${big(C[one.src])}</div>`) : '');
    sheet(one ? `<p class="now">${t.kind}</p><h3>${one.t}.</h3><div class="tpair">${src}${src ? '<span>➜</span>' : ''}<div class="tc hit ${/^[x-]/.test(one.mark) && one.vic !== 'you' && one.mark === 'x' ? 'gone' : ''}">${art(one.vic)}${mark(one)}<b>${name(one.vic)}</b></div></div>${left}<button class="btn go" data-a="got">Got it</button>`
      : `<h3>${t.kind}</h3><div class="tl">${rows.map(r => `<div class="${r.good ? 'good' : ''}">${r.src ? `<span class="ti">${art(r.src, r.pt)}</span>` : ''}${r.vic ? `${r.src ? '<s>➜</s>' : ''}<span class="ti hit ${r.mark === 'x' ? 'gone' : ''}">${art(r.vic)}${mark(r)}</span>` : ''}<p>${r.t}.</p></div>`).join('')}</div>${more ? `<p class="now">And ${more} more.</p>` : ''}${left}<button class="btn go" data-a="got">Got it</button>`);
    F.hear(); veil.classList.add('told'); F.layer.querySelectorAll('.reveal').forEach(e => e.remove());
    return new Promise(r => { heard = () => { heard = null; veil.classList.remove('told'); close(); r(); }; });
  }
  function auto() { // answers that never need a question
    const q = g.pend;
    if (q.p !== ME || q.type !== 'pay') return null;
    if (q.op === 'shelves' && g.pl[ME].lib.length > 8 && !g.bf.some(m => ['baddreams', 'miserchains'].includes(m.d.id))) return true; // looking is free: you can put both back
    if (q.op === 'orback' && ui.keep) return ui.keep.includes(q.arg);
    return null;
  }
  async function loop() {
    if (busy) return;
    busy = true; const me = run;
    await show();
    while (g && me === run && g.over === null) {
      const had = g.stack.length, ans = auto();
      if (g.atk.length) ui.lastBlk = Object.assign({}, g.blk);
      if (ans !== null) { did(ME, { a: 'pay', yes: ans }); if (g.pend && g.pend.op !== 'orback') { draw(); await pace(250); } }
      else if (g.pend.p === FOE) {
        await sleep(30);
        if (me !== run) return;
        const mv = DuelBot.move(g, FOE, g.level), logged = g.logn;
        did(FOE, mv);
        if (Object.keys(g.blk).length) ui.lastBlk = Object.assign({}, g.blk);
        if (mv.a !== 'pass') note(logged);
        if (mv.a === 'pass' && !had && !F.due(g) && !(ui.told && ui.told.length)) continue;
        await show();
        await pace(opt.tell ? (mv.a === 'pass' ? 450 : mv.a === 'land' ? 900 : mv.a === 'attack' ? 1200 : g.stack.length ? (g.stack[g.stack.length - 1].sp ? 1500 : 1000) : 500) : mv.a === 'pass' ? 200 : mv.a === 'land' ? 260 : mv.a === 'attack' ? 450 : g.stack.length ? (g.stack[g.stack.length - 1].sp ? 850 : 450) : 280);
      } else if (skip()) {
        const logged = g.logn, turn = g.turn;
        did(ME, g.pend.type === 'attack' ? { a: 'attack', ids: E.attackers(g).filter(m => m.d.must).map(m => m.i) } : { a: 'pass' });
        if (had) { note(logged); await show(); await pace(opt.tell ? 700 : 300); } else if (turn !== g.turn) { ui.note = ''; await show(); await pace(220); }
        else if (g.logn !== logged || F.due(g) || (ui.told && ui.told.length)) { note(logged); await show(); await pace(280); }
      } else break;
      if (me !== run) return;
    }
    if (me !== run || !g) return;
    busy = false; ui.fast = false;
    save(); await show();
    if (me !== run) return;
    if (g.over !== null) finish();
    else ask();
  }
  function note(since) { const l = g.log.filter(x => x.n > since && !/starts a turn/.test(x.m)).slice(-3).map(x => line(x)); if (l.length) ui.note = l.join('. ') + '.'; }
  const line = l => { const you = l.p === ME; if (/( resolves| dies| grows| regenerates| is destroyed| is countered| has no target left|only one can be in play)$/.test(l.m) || / (becomes|blocks) /.test(l.m)) return l.m;
    return you ? 'You ' + l.m.replace(/^(\w+?)(es|s)\b/, (m, a, b) => ({ goes: 'go', discards: 'discard', uses: 'use', takes: 'take', gives: 'give', has: 'have', had: 'had', loses: 'lose', is: 'are', does: 'do' }[m] || a + (b === 'es' ? 'e' : ''))) : 'Computer ' + l.m; };
  function ask() { const t = g.pend.type; if (t === 'choose' || t === 'order') chooser(); else if (t === 'split') splitter(); else if (t === 'mull') opener(); else if (t === 'pay') payer(); else if (t === 'aim') aimer(); }
  function send(mv) {
    const logged = g.logn, before = mv.a === 'mana' || mv.a === 'land' ? E.pack(g) : null, rng = g.rng, libs = g.pl.map(P => P.lib.length).join();
    if (mv.a === 'block') ui.lastBlk = Object.assign({}, mv.map);
    try { did(ME, mv); } catch (e) { toast(e.message[0].toUpperCase() + e.message.slice(1)); return; }
    // Taking back a land is fine as long as nothing new was seen or decided.
    if (before && g.over === null && g.rng === rng && g.pl.map(P => P.lib.length).join() === libs && !g.stack.length && g.pend.p === ME && g.pend.type === 'act') ui.undo.push(before); else ui.undo = [];
    ui.aim = ui.atk = ui.bands = ui.blk = ui.sel = ui.pre = null; ui.burnOk = false;
    note(logged); close(); loop();
  }

  /* ---------- the table ---------- */
  const lit = t => ui.aim && ui.aim.targets.some(x => E.same(x, t));
  function creature(m) {
    const p = E.pow(g, m), t = E.tou(g, m), b = m.anim ? [2, 2] : m.d.dyn ? m.d.dyn(E, g, m) : [m.d.p, m.d.th], q = g.pend || {};
    const cls = ['cr'], mine = m.ctl === ME, aura = g.bf.filter(x => x.on === m.i); let tag = '';
    if (m.tapped) cls.push('tap');
    if (lit({ k: 'bf', i: m.i })) cls.push('lit'); else if (ui.aim) cls.push('dimmed');
    if (g.atk.includes(m.i)) cls.push('atk');
    if (ui.atk && mine && !ui.aim) { if (ui.atk.includes(m.i)) { cls.push('atk'); tag = 'attack!'; } else if (E.canAttack(g, m)) cls.push('lit'); }
    const bs = (ui.atk ? ui.bands : g.bands) || [], bn = bs.findIndex(b => b.includes(m.i)); if (bn >= 0 && !ui.aim) tag = bs.length > 1 ? `band ${bn + 1}` : 'band';
    const on = ui.blk ? ui.blk[m.i] : g.blk[m.i];
        if (ui.blk && ui.sel === m.i) { cls.push('lit'); tag = 'block which?'; }
    if (ui.blk && ui.sel === null && mine && on === undefined && q.type === 'block' && E.blockers(g).includes(m)) cls.push('lit');
    if (ui.blk && ui.sel !== null && g.atk.includes(m.i) && E.canBlock(g, E.perm(g, ui.sel), m)) cls.push('lit');
    if (!tag && m.sick && !E.has(g, m, 'haste') && mine && g.active === ME) tag = 'just arrived';
    if (ui.aim && ui.aim.got && ui.aim.got.some(t => t.i === m.i && t.k === 'bf')) { cls.push('atk'); tag = 'chosen'; }
    if (!tag && g.holds.some(h => h.on === m.i)) tag = mine ? 'under your sway' : 'under its sway';
    if (!tag && m.brief) tag = 'gone at end of turn';
    return `<button class="${cls.join(' ')}" style="${key(m.anim ? { t: 'artifact', col: '' } : m.d)}" data-a="perm" data-i="${m.i}" data-k="c${m.id}" ${mine ? '' : 'data-foe="1"'}>${pic(m.d)}<b>${m.d.name}</b>${aura.map(x => `<span class="aur" style="background-image:url(art/${x.d.pic || x.d.id}.jpg)"></span>`).join('')}<span class="pt ${m.dmg ? 'hurt' : p > b[0] || t > b[1] ? 'up' : ''}">${p}/${t - m.dmg}</span>${tag ? `<span class="tag">${tag}</span>` : ''}</button>`;
  }
  function strip(p) { // lands as dots of mana grouped by kind, everything else as small pictures
    const kinds = {}, rest = [];
    for (const m of E.mine(g, p)) { if (E.isCr(m)) continue; if (m.d.t === 'land' && m.d.mana && (m.d.basic || (m.d.lt && m.d.mana.length > 1)) && !(ui.aim && lit({ k: 'bf', i: m.i }))) (kinds[m.d.id] = kinds[m.d.id] || []).push(m); else rest.push(m); }
    const l = Object.values(kinds).map(a => { const up = a.filter(m => !m.tapped), m = up[0] || a[0]; return `<button class="ld ${ui.aim ? 'dimmed' : ''}" data-a="perm" data-i="${m.i}" data-is="${a.map(x => x.i).join(' ')}" data-ids="${a.map(x => x.id).join(' ')}" aria-label="${m.d.name}: ${up.length} of ${a.length} untapped">${a.slice().sort((x, y) => x.tapped - y.tapped).map(x => `<span class="${x.tapped ? 'out' : ''}">${landPip(x.d)}</span>`).join('')}</button>`; });
    const o = rest.map(m => { const h = m.on !== null && E.perm(g, m.on); return `<button class="th ${m.tapped ? 'tap' : ''} ${lit({ k: 'bf', i: m.i }) ? 'lit' : ui.aim ? 'dimmed' : ''}" style="${key(m.d)}" data-a="perm" data-i="${m.i}" data-k="c${m.id}" ${p === ME ? '' : 'data-foe="1"'} aria-label="${m.d.name}${m.tapped ? ', tapped' : ''}${h ? ' on ' + h.d.name : ''}">${pic(m.d)}</button>`; });
    return `<div class="strip">${(ui.aim ? o.concat(l) : l.concat(o)).join('')}</div>`;
  }
  const look = p => (p === ME && g.my ? g.my : { cols: DECKS[deckOf(p)].cols, face: FACE[deckOf(p)] });
  const deckOf = p => (g.decks && DECKS[g.decks[p]] ? g.decks[p] : p ? 'ember' : 'tide');
  function who(p) {
    const P = g.pl[p], pool = Object.entries(P.pool).flatMap(([c, n]) => Array(n).fill(c)), lk = look(p);
    return `<div class="who ${g.active === p ? 'turn' : ''} ${lit({ k: 'pl', p }) ? 'lit' : ''}" data-p="${p}" style="--k:var(--${lk.cols[0]})"><button class="port" data-a="player" data-p="${p}" style="background-image:url(art/${lk.face}.jpg)" aria-label="${p === ME ? 'You' : 'Computer'}"></button>
      <div class="info"><div class="top"><button class="life ${P.life <= 5 ? 'low' : ''}" data-a="player" data-p="${p}" aria-label="${p === ME ? 'Your' : "Computer's"} life: ${P.life}">${P.life}</button>
      <span class="nm"><b>${p === ME ? 'You' : 'Computer'}</b><small>${p === ME ? '' : `${P.hand.length} in hand · `}${P.lib.length} ${p === ME ? 'cards ' : ''}left${P.aside.length ? ` · ${P.aside.length} aside` : ''}</small></span>
      ${pool.length ? `<span class="pool">${pool.length > 6 ? pool.length + ' ' + [...new Set(pool)].map(c => pip(c)).join('') : pool.map(c => pip(c)).join('')}</span>` : ''}
      <button class="mini" data-a="grave" data-p="${p}" aria-label="Graveyard, ${P.gy.length} cards">Grave ${P.gy.length}</button>${p === FOE ? '<button class="mini" data-a="menu" aria-label="Menu">•••</button>' : ''}</div>${strip(p)}</div></div>`;
  }
  function middle(say) {
    const top = g.stack[g.stack.length - 1], a = say ? `<div class="ask">${say}</div>` : '<div class="ask"></div>';
    if (!top) return `<div class="mid">${ui.note || !say ? `<div class="say">${ui.note || (g.over !== null ? '' : g.active === ME ? 'Your turn.' : 'The computer is playing.')}</div>` : ''}${a}</div>`;
    const ab = !top.sp ? top.d.ab[top.n] : null;
    return `<div class="mid"><button class="spell ${top.ctl === FOE ? 'foe' : ''} ${lit({ k: 'st', i: top.i }) ? 'lit' : ''}" data-a="stack" ${top.sp && top.id !== null && top.id !== undefined ? `data-k="c${top.id}"` : ''} ${top.ctl === FOE ? 'data-foe="1"' : ''}>${pic(top.d)}<span><small>${top.ctl === ME ? 'You' : 'Computer'} ${ab ? 'use' : 'cast'}${top.ctl === ME ? '' : 's'}${g.stack.length > 1 ? ` · ${g.stack.length - 1} more waiting` : ''}</small><b>${top.d.name}${top.x ? ` for ${top.x}` : ''}</b>${ab ? ': ' + tr(ab.name) : ''}${top.tgts ? ` → ${top.tgts.map(cardName).join(', ')}` : top.tgt ? ` → ${cardName(top.tgt)}` : ''}</span></button>${a}</div>`;
  }
  function changes(w, before) { // what differs between the table now and a tried-out copy
    const bits = [], gone = p => g.bf.filter(m => m.ctl === p && !w.bf.some(x => x.i === m.i)), a = gone(FOE), b = gone(ME);
    for (const m of a) bits.push(m.d.name + (!w.pl.some(P => P.gy.includes(m.id)) ? ' leaves play' : E.isCr(m) ? ' dies' : ' is destroyed'));
    if (b.length) bits.push(`you lose ${b.map(m => m.d.name).join(', ')}`);
    for (const m of g.bf) { const x = w.bf.find(x => x.i === m.i); if (!x) continue; if (x.dmg > m.dmg) bits.push(`${x.dmg - m.dmg} damage, ${m.d.name} survives`); if (x.ctl !== m.ctl) bits.push(x.ctl === ME ? `you take ${m.d.name}` : `you give away ${m.d.name}`); if (E.isCr(m) && E.isCr(x) && (E.pow(w, x) !== E.pow(g, m) || E.tou(w, x) !== E.tou(g, m))) bits.push(`${m.d.name} becomes ${E.pow(w, x)}/${E.tou(w, x)}`); }
    if (w.pl[FOE].life !== before[FOE]) bits.push(`computer to ${w.pl[FOE].life}`);
    if (w.pl[ME].life !== before[ME]) bits.push(`you to ${w.pl[ME].life}`);
    return bits.slice(0, 3).join(', ');
  }
  function foretell(mv) { // what a spell does if the computer lets it happen
    try {
      const d = E.def(g, mv.id), m = mv.tgt && mv.tgt.k === 'bf' && E.perm(g, mv.tgt.i);
      if (d.id === 'tumblingmoon' || (m && m.masked && m.ctl === FOE)) return '';
      const w = E.clone(g, true), base = g.pl.map(P => P.life);
      E.act(w, ME, mv);
      for (let k = 0; k < 12 && w.over === null && w.stack.length > g.stack.length; k++) { if (w.pend.type !== 'act') return ''; E.act(w, w.pend.p, { a: 'pass' }); }
      const t = changes(w, base); return w.over === ME ? 'You win!' : t && t[0].toUpperCase() + t.slice(1);
    } catch { return ''; }
  }
  function forecast(mv) { // what this fight does if nobody casts anything
    const w = E.clone(g, true), before = w.pl.map(P => P.life);
    E.act(w, ME, mv);
    for (let k = 0; k < 20 && w.over === null && ['attack', 'block', 'damage'].includes(w.step); k++) {
      const q = w.pend;
      if (!['act', 'order', 'split'].includes(q.type)) break;
      E.act(w, q.p, q.type === 'order' ? { a: 'order', ids: q.opts } : q.type === 'split' ? { a: 'split', dmg: E.deal(w, q) } : { a: 'pass' });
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
    if (ui.aim) { const a = ui.aim, n = a.got ? a.got.length : 0; return [a.got ? `${a.name}: tap ${a.multi[0] === a.multi[1] ? a.multi[0] : `up to ${a.multi[1]}`} target${a.multi[1] > 1 ? 's' : ''}.` : a.forced ? a.name : `${a.name}: tap a target.`, (a.got ? b(`Done (${n})`, 'aimed', 1, n < a.multi[0]) : '') + (a.forced ? '' : b('Cancel', 'cancel'))]; }
    if (busy || q.p === FOE) return ['', b(ui.fast ? 'Speeding up…' : 'Speed up ››', 'fast', 0, ui.fast)];
    if (q.type === 'attack') { ui.atk = ui.atk || E.attackers(g).filter(m => m.d.must).map(m => m.i); const n = ui.atk.length, sum = ui.atk.reduce((a, i) => a + E.pow(g, E.perm(g, i)), 0);
      return [n ? `Attacking for ${sum}.` : 'Tap or drag up the creatures that attack.', (n ? '' : b('All of them', 'all')) + (n > 1 && ui.atk.some(i => E.has(g, E.perm(g, i), 'band')) ? b('Band', 'band') : '') + b(n ? `Attack with ${n}` : 'No attack', 'attack', 1)]; }
    if (q.type === 'block') { ui.blk = ui.blk || {}; return [ui.sel !== null ? `Tap the attacker ${E.perm(g, ui.sel).d.name} should block.` : forecast({ a: 'block', map: ui.blk }), (Object.keys(ui.blk).length ? b('Clear', 'clear') : '') + b(Object.keys(ui.blk).length ? 'Confirm blocks' : 'No blocks', 'block', 1)]; }
    if (q.type !== 'act') return [mana(tr(q.why) || ''), b('Choose', 'choose', 1)];
    if (g.stack.length) return ['Respond? Drag a gold card up, or let it happen.', b('Allow all turn', 'through') + b('Let it happen', 'pass', 1)];
    const undo = ui.undo.length ? '<button class="btn undo" data-a="undo">Undo</button>' : '', pool = Object.values(g.pl[ME].pool).reduce((a, n) => a + n, 0), warn = g.pl[ME].bleed ? 'Tap your life total to turn life into mana.' : pool ? (g.modern ? 'Unused mana is gone when you move on.' : `Unused mana burns you for ${pool} when you move on.`) : '';
    if (g.active === ME && g.step === 'upkeep') return ['Start of your turn: use something before you draw?', b('Go on', 'pass', 1)];
    if (g.active === ME && g.step === 'main1') { const can = E.attackers(g).length; return [warn, undo + (can ? b('End turn', 'end') + b('Attack', 'pass', 1) : b('End turn', 'end', !E.options(g, ME).some(o => ['land', 'cast'].includes(o.a) && real(Object.assign({}, o, o.a === 'land' ? { a: 'gy' } : null)))))]; }
    if (g.active === ME && g.step === 'main2') return [warn || 'After combat: anything else to play?', undo + b('End turn', 'end', 1)];
    const when = { attack: 'before blocks', block: 'before damage', damage: g.gap ? 'first strikes landed, the rest are next' : 'combat damage is done', end: "end of computer's turn" }[g.step];
    return [`Play anything now? (${when})`, b('Skip this turn', 'through') + b(g.step === 'end' ? 'Nothing' : 'Carry on', 'pass', 1)];
  }
  const hcard = (d, more = '', cls = '') => `<button class="hc ${cls}" style="${key(d)}" ${more}><b>${d.name}</b>${pic(d)}<span>${d.t === 'land' ? landPip(d) : cost(d)}</span></button>`;
  const big = d => `<div class="hc can" style="${key(d)}"><b>${d.name}</b>${pic(d)}<p>${body(d)}</p></div>`;
  function draw() {
    if (!g) return;
    const opts = !busy && g.pend && g.pend.p === ME ? E.options(g, ME) : [], can = new Set(opts.filter(o => o.id !== undefined).map(o => o.id));
    const [say, btns] = prompt(), fight = g.atk.length > 0, row = p => `<div class="row" data-p="${p}">${E.mine(g, p).filter(E.isCr).map(creature).join('')}</div>`;
    const hand = g.pl[ME].hand.slice().sort((a, b) => (E.def(g, a).t === 'land') - (E.def(g, b).t === 'land') || E.cmc(E.def(g, a)) - E.cmc(E.def(g, b)) || (E.def(g, a).id < E.def(g, b).id ? -1 : 1));
    F.snap(g);
    app.innerHTML = `<div class="table ${fight ? 'fight' : ''} ${g.active === ME ? 'my' : 'its'}" style="--a:var(--${look(FOE).cols[0]});--b:var(--${look(ME).cols[0]})">${who(FOE)}${row(FOE)}${fight ? row(ME) + middle(say) : middle(say) + row(ME)}${who(ME)}
      <div class="btns">${btns}</div><div class="hand">${hand.map(id => hcard(E.def(g, id), `data-a="hand" data-i="${id}" data-k="c${id}"`, can.has(id) ? 'can' : '')).join('')}</div></div>`;
    fit();
    F.play(g, big, opt.tell && !ui.fast ? 1500 : 0); tune();
  }
  function fit() { // everything gets a place, however many cards there are
    app.querySelectorAll('.strip').forEach(e => { for (const w of [40, 34, 29, 24, 20]) { e.style.setProperty('--tw', w + 'px'); if (e.offsetHeight <= 74) break; } });
    const rows = [...app.querySelectorAll('.row')], W = rows[0].clientWidth, H = Math.min(...rows.map(e => e.clientHeight)), els = p => [...app.querySelectorAll(`.row[data-p="${p}"] .cr`)], id = e => +e.dataset.i;
    const place = (e, k, n, dx = 0, dy = 0) => { const w = Math.min(H * 0.82, 104, Math.max(54, (W - 7 * (n - 1)) / n)), step = n > 1 ? Math.min(w + 9, (W - w) / (n - 1)) : 0; e.style.width = w + 'px'; e.style.height = w / 0.82 + 'px'; e.style.left = (W - w - step * (n - 1)) / 2 + k * step + dx + 'px'; const free = (e.parentNode.clientHeight - w / 0.82) / 2; e.style.top = free + dy * Math.max(0, free - 3) + 'px'; return free; };
    if (!g.atk.length) { for (const p of [0, 1]) els(p).forEach((e, k, a) => place(e, k, a.length)); }
    else { // each attacker gets a lane, its blockers stand in front of it
      const blk = ui.blk || g.blk, A = els(g.active), D = els(1 - g.active), up = g.active === ME ? -1 : 1, lane = g.atk.filter(i => A.some(e => id(e) === i)), ia = A.filter(e => !lane.includes(id(e))), idl = D.filter(e => !lane.includes(blk[id(e)])), met = idl.length < D.length, n = lane.length + (met ? Math.max(ia.length, idl.length) : ia.length), stack = {};
      A.filter(e => lane.includes(id(e))).forEach(e => place(e, lane.indexOf(id(e)), n, 0, up)); ia.forEach((e, k) => place(e, lane.length + k, n)); idl.forEach((e, k) => (met ? place(e, lane.length + k, n) : place(e, k, idl.length)));
      D.filter(e => !idl.includes(e)).forEach(e => { const a = blk[id(e)], k = (stack[a] = (stack[a] || 0) + 1) - 1; place(e, lane.indexOf(a), n, k * 13, -up); e.style.top = parseFloat(e.style.top) - up * k * 9 + 'px'; if (!k) { const c = document.createElement('i'); c.className = 'clash'; c.textContent = '×'; c.style.left = parseFloat(e.style.left) + parseFloat(e.style.width) / 2 + 'px'; c.style[g.active === ME ? 'bottom' : 'top'] = '-14px'; e.parentNode.append(c); } });
    }
    const hd = app.querySelector('.hand'), hc = [...hd.children], n = hc.length, h = hd.clientHeight, w = Math.min(100, h * 0.72), step = n > 1 ? Math.min(w * 0.94, (hd.clientWidth - w - 16) / (n - 1)) : 0, tilt = Math.min(4, 26 / n);
    hc.forEach((e, i) => { const k = i - (n - 1) / 2; e.style.cssText += `;width:${w}px;height:${h - 14}px;left:${(hd.clientWidth - w) / 2 + k * step}px;top:${6 + k * k * tilt * 0.42}px;transform:rotate(${k * tilt}deg);--vis:${i < n - 1 ? Math.min(step, w) - 8 : w - 10}px`; });
  }

  /* ---------- sheets ---------- */
  function sheet(html) { veil.innerHTML = `<div class="sheet" role="dialog">${html}</div>`; veil.hidden = false; veil.classList.remove('low'); }
  function small(html) { sheet(html); veil.classList.add('low'); }
  function close() { veil.hidden = true; veil.innerHTML = ''; }
  const face = (d, m) => `<div class="zoom" style="${key(d)}"><div class="zh">${d.name}<span>${d.t === 'land' ? landPip(d) : cost(d)}</span></div>${pic(d)}<div class="zt">${d.t === 'land' && d.basic ? 'Basic land' : KIND[d.t]}${d.sub ? ' · ' + d.sub : ''}${d.t === 'creature' ? `<span>${m ? E.pow(g, m) + ' / ' + E.tou(g, m) : d.copy ? '' : d.dyn ? '★ / ★' : (d.p + (d.ctr || 0)) + ' / ' + (d.th + (d.ctr || 0))}</span>` : ''}</div><div class="zr">${body(d)}</div></div>`;
  let sx = 1;
  const xrow = o => `<div class="xrow"><button data-a="x" data-v="-1">−</button><span>X = ${sx}</span><button data-a="x" data-v="1">+</button></div>`;
  let redo = null; // redraws the open sheet after X changes
  function setX(o) { sx = Math.max(o.minX, Math.min(sx, o.maxX)); }
  function handCard(id) {
    const d = E.def(g, id), os = busy ? [] : E.options(g, ME).filter(o => o.id === id), xo = os.find(o => o.maxX !== undefined);
    if (xo) setX(xo);
    redo = () => handCard(id);
    let why = '';
    if (!os.length && !busy && g.pend && g.pend.p === ME && g.pend.type === 'act') why = d.t === 'land' ? (g.pl[ME].lands ? 'You already played a land this turn.' : 'Lands are played in your main phase.') : d.t !== 'instant' && (g.active !== ME || g.stack.length || !/main/.test(g.step)) ? 'Only in your own main phase.' : !E.payment(g, ME, d.cost, d.cost.includes('X') ? 1 : 0, E.how(d)) ? 'Not enough mana.' : d.sacT ? 'Nothing to sacrifice or aim at right now.' : 'It would do nothing right now.';
    const label = o => (o.a === 'land' ? 'Play this land' : o.a === 'guide' ? `Remove it for ${pip('G')}` : o.pitches ? 'Pay with 1 life and a card' : o.sacs ? 'Cast: pick a sacrifice' : o.targets ? `Cast: pick ${o.multi && o.multi[1] > 1 ? 'targets' : 'a target'}` : 'Cast');
    sheet(face(d) + (xo ? xrow(xo) : '') + (why ? `<p class="now">${why}</p>` : '') + `<div class="btns">${os.map((o, k) => `<button class="btn ${k ? '' : 'go'}" data-a="playcard" data-i="${id}" data-k="${k}">${label(o)}</button>`).join('')}<button class="btn" data-a="close">Close</button></div>`);
  }
  function permCard(i) {
    redo = () => permCard(i);
    const m = E.perm(g, i); if (!m) return;
    const opts = busy || !g.pend || g.pend.p !== ME ? [] : E.options(g, ME).filter(o => o.i === i), now = [];
    if (E.isCr(m)) { now.push(m.dmg ? `${m.dmg} damage this turn` : 'undamaged', m.tapped ? 'tapped' : 'untapped'); if (m.ctr) now.push(`${Math.abs(m.ctr)} ${m.ctr > 0 ? '+1/+1' : '-1/-1'} counter${Math.abs(m.ctr) > 1 ? 's' : ''}`); if (m.d.id === 'dreamkeeper') now.push(`${m.n} dreams`); if (m.sick && !E.has(g, m, 'haste')) now.push("can't attack until its controller's next turn"); } else now.push(m.tapped ? 'tapped' : 'untapped');
    if (m.d.id === 'barbedquiver') now.push(`${m.n} arrows`);
    if (m.pick) now.push(`against ${COLN[m.pick]}`);
    if (m.on !== null && E.perm(g, m.on)) now.push('on ' + E.perm(g, m.on).d.name);
    if (m.masked && m.ctl === ME) now.push('really ' + C[m.masked].name);
    if (!m.masked && g.cards[m.id].d !== m.d.id) now.push('really a ' + C[g.cards[m.id].d].name);
    const xo = opts.find(o => o.maxX !== undefined); if (xo) setX(xo);
    const b = opts.flatMap(o => (o.a === 'mana' ? [...E.manaOf(g, m)].map(c => `<button class="btn" data-a="mana" data-i="${i}" data-c="${c}">${m.d.once ? 'Sacrifice' : 'Tap'} for ${pip(c)}${E.yields(g, m, c)[m.d.only ? 'A' : c] > 1 ? ' ×' + E.yields(g, m, c)[m.d.only ? 'A' : c] : ''}</button>`) : [`<button class="btn go" data-a="use" data-i="${i}" data-n="${o.n}">${tr(m.d.ab[o.n].name)}${m.d.ab[o.n].cost ? ' · ' + [...m.d.ab[o.n].cost].map(c => pip(c)).join('') : ''}</button>`]));
    sheet(face(m.d, m) + (xo ? xrow(xo) : '') + `<p class="now">${m.ctl === ME ? 'Yours' : "Computer's"}: ${now.join(', ')}.</p>${b.length ? `<div class="stackb" style="margin:0">${b.join('')}</div>` : ''}<button class="btn" data-a="close">Close</button>`);
  }
  let picks = [];
  const cardBtn = (d, a, i, more = '', cls = '') => `<button class="pk ${cls}" data-a="${a}" data-i="${i}">${pic(d)}<b>${d.name}</b>${more}</button>`;
  function chooser() {
    if (g.pend.op === 'shelf') return shelves();
    const q = g.pend, ord = q.type === 'order', n = ord ? q.opts.length : q.n, min = ord ? n : q.min === undefined ? n : q.min, d = o => (ord || q.zone === 'bf' ? E.perm(g, o).d : E.def(g, o));
    let opts = q.opts.slice(), left = picks.length;
    if (q.zone === 'lib') { opts.sort((a, b) => (d(a).name < d(b).name ? -1 : 1)); if (n === 1) { const seen = new Set(); opts = opts.filter(o => !seen.has(d(o).id) && seen.add(d(o).id)); } }
    const num = o => { const k = picks.indexOf(o); return k >= 0 ? `<i>${k + 1}</i>` : ''; };
    const cells = q.zone === 'color' ? opts.map(o => `<button class="pk col ${picks.includes(o) ? 'on' : ''}" data-a="pick" data-i="${o}">${pip(o)}<b>${COLN[o]}</b></button>`) : opts.map(o => cardBtn(d(o), 'pick', o, num(o) + (q.op === 'legend' && E.perm(g, o).tapped ? '<small>tapped</small>' : ''), picks.includes(o) ? 'on' : ''));
    const rest = (q.show || []).filter(o => !opts.includes(o)).map(o => cardBtn(d(o), 'peek', o, '', 'off'));
    sheet(`<h3>${ord ? `${E.perm(g, q.atk).d.name} is blocked by ${n}. Which takes damage first?` : mana(tr(q.why))}</h3><div class="picks">${cells.concat(rest).join('')}</div>
      <button class="btn go" data-a="picked" ${left >= min ? '' : 'disabled'}>${left < min ? `Pick ${min - left} more` : left || !n ? 'Done' : 'None'}</button><button class="btn" data-a="close">Look at the table</button>`);
  }
  function bandUp() { // which attackers march together
    const ok = E.okBands(g, ui.atk, [picks]), odd = picks.filter(i => !E.has(g, E.perm(g, i), 'band')).length;
    sheet(`<h3>Who marches together?</h3><p class="now">If one is blocked, all are. You choose who in the band takes the damage.</p><div class="picks">${ui.atk.map(i => { const m = E.perm(g, i); return cardBtn(m.d, 'inband', i, (picks.includes(i) ? '<i>✓</i>' : '') + (E.has(g, m, 'band') ? '<small>bands</small>' : ''), picks.includes(i) ? 'on' : ''); }).join('')}</div>
      <button class="btn go" data-a="banded" ${ok ? '' : 'disabled'}>${ok ? `Band these ${picks.length}` : odd > 1 ? 'Only one without banding' : 'Pick at least two'}</button>${(ui.bands || []).length ? '<button class="btn" data-a="unband">No bands</button>' : ''}<button class="btn" data-a="close">Close</button>`);
  }
  let cut = null;
  function splitter() { // modern rules and banding: share one creature's damage among several
    const q = g.pend, d = cut || (cut = E.deal(g, q)), left = q.n - q.opts.reduce((a, i) => a + d[i], 0), ok = E.fairSplit(g, q, d);
    small(`<h3>${mana(tr(q.why))}</h3>${q.opts.map(i => { const m = E.perm(g, i), need = E.lethal(g, i); return `<div class="cut"><span><b>${m.d.name}</b><small>${d[i] >= need ? 'dies' : q.own ? 'survives' : `${need} to kill`}</small></span><button data-a="cut" data-i="${i}" data-v="-1" ${d[i] ? '' : 'disabled'} aria-label="Less on ${m.d.name}">−</button><em>${d[i]}</em><button data-a="cut" data-i="${i}" data-v="1" ${left ? '' : 'disabled'} aria-label="More on ${m.d.name}">+</button></div>`; }).join('')}
      <p class="now">${!left ? 'All damage used.' : !q.over ? `${left} left to give.` : ok ? `${left} tramples through to the computer.` : `${left} left. Kill every blocker before any goes through.`}</p><div class="btns"><button class="btn" data-a="close">Look at the table</button><button class="btn go" data-a="cutdone" ${ok ? '' : 'disabled'}>Deal damage</button></div>`);
  }
  function opener() { // modern rules: keep the opening hand or trade it in
    const q = g.pend, n = q.n;
    sheet(`<h3>${n ? `Keep this hand? ${n} card${n > 1 ? 's go' : ' goes'} to the bottom.` : 'Keep this hand?'}</h3><p class="now">${g.active === ME ? "You go first, so you don't draw on turn one." : 'The computer goes first.'} A new hand costs you ${n + 1} card${n ? 's' : ''}.</p><div class="picks">${g.pl[ME].hand.map(id => cardBtn(E.def(g, id), 'peek', id)).join('')}</div><button class="btn go" data-a="mull" data-v="">Keep</button>${n < 7 ? '<button class="btn" data-a="mull" data-v="1">New hand</button>' : ''}`);
  }
  function payer() {
    const q = g.pend, k = q.cost ? (q.cost === 'X' ? pip(String(q.x)) : [...q.cost].filter(c => c !== '0').map(c => pip(c)).join('')) : q.life ? `${q.life} life` : '';
    small(`<h3>${mana(tr(q.why))}</h3>${q.show ? `<div class="picks few">${q.show.map(id => cardBtn(E.def(g, id), 'peek', id)).join('')}</div>` : ''}<div class="btns"><button class="btn" data-a="paid" data-v="">No</button><button class="btn go" data-a="paid" data-v="1">${k ? `Pay ${k}` : 'Yes'}</button></div>`);
  }
  function shelves() { // one question for the whole draw: tap what goes back, the rest is kept
    const q = g.pend, n = q.n, keep = n - picks.length, price = keep * 4, ok = price < g.pl[ME].life;
    small(`<h3>${C.whisperingshelves.name}: tap the cards that go back on top.</h3><div class="picks">${q.opts.map(o => cardBtn(E.def(g, o), 'pick', o, picks.includes(o) ? '<i>↑</i>' : '', picks.includes(o) ? 'on' : '')).join('')}</div>
      <div class="btns"><button class="btn go" data-a="shelf" ${ok ? '' : 'disabled'}>${!keep ? 'Put back, pay nothing' : ok ? `Keep the rest for ${price} life` : 'Not enough life: put more back'}</button></div>`);
  }
  function aimer() { const q = g.pend; startAim({ a: 'aim' }, { targets: q.targets }, tr(q.why), true); }
  let one = null;
  function pickOne(title, cells, f) { one = f; sheet(`<h3>${title}</h3><div class="picks">${cells.join('')}</div><button class="btn" data-a="cancel">Cancel</button>`); }

  function graveyard(p) {
    const back = p === ME && !busy && g.pend && g.pend.p === ME ? E.options(g, ME).filter(o => o.a === 'gy') : [];
    const ids = g.pl[p].gy.slice().reverse(), ex = g.pl[p].ex;
    sheet(`<h3>${p === ME ? 'Your' : "Computer's"} graveyard</h3>${ids.length ? `<div class="picks">${ids.map(id => `${cardBtn(E.def(g, id), 'read', id)}`).join('')}</div>` : '<p class="now">Empty.</p>'}${ex.length ? `<p class="now">Removed from the game: ${ex.map(id => E.def(g, id).name).join(', ')}.</p>` : ''}${back.map(o => `<button class="btn go" data-a="takeback" data-i="${o.id}">Take back ${E.def(g, o.id).name} · ${[...E.def(g, o.id).back].map(c => pip(c)).join('')}</button>`).join('')}<button class="btn" data-a="close">Close</button>`);
  }
  function finish() {
    if (!g.counted) { g.counted = true; if (g.over === ME) rec.won++; else rec.lost++; write('rec', rec); }
    if (!ui.rang) { ui.rang = true; tune(); A.sfx(g.over === ME ? 'win' : g.over === FOE ? 'lose' : 'even', 0, 0.35); }
    const why = P => (P.life <= 0 ? 'ran out of life' : 'ran out of cards');
    const [h, t, art] = g.over === ME ? ['You win!', `The computer ${why(g.pl[FOE])} on turn ${g.turn}.`, 'dayofruin'] : g.over === 'draw' ? ['A draw', 'You went down together.', 'scales'] : ['The computer wins', `You ${g.gaveUp ? 'conceded' : why(g.pl[ME])} on turn ${g.turn}.`, 'bones'];
    sheet(`<img class="hero" src="art/${art}.jpg" alt=""><h3>${h}</h3><p class="now">${t}</p><button class="btn go" data-a="start">Play again</button><button class="btn" data-a="close">Look at the table</button><button class="btn" data-a="home">Change deck or level</button>`);
  }
  const RULES = now => `<div class="rules"><h3>How to play</h3>
    <h4>The goal</h4><p>Both start at 20 life. Take the computer to zero. You also win if it has to draw and has no cards left.</p>
    <h4>Your turn</h4><p>Your cards untap and you draw one. Then your main phase: play one land, and cast what you can afford. Then attack. Then a second main phase, if you still have something to play.</p>
    <h4>Mana</h4><p>Lands make mana. The circles on a card are its cost: a colored circle needs that color, a number takes any. ${[...'WUBRG'].map(c => `${pip(c)} ${COLN[c].toLowerCase()}`).join(', ')}. Your lands are tapped for you when you cast. To choose yourself, tap the land first.</p><p>${TAP} before a colon means: turn this card sideways to use it. It untaps at the start of your next turn.</p><p>${now ? "Mana you don't spend is lost at the end of the step." : "<b>Mana burn:</b> mana you make and don't spend by the end of the phase costs you that much life."}</p>
    <h4>Classic or Modern</h4><p>You are reading the ${now ? 'Modern' : 'Classic'} rules. Pick on the first screen, before a duel. ${now ? 'Whoever goes first skips their first draw. You can trade in any opening hand, but each new one costs a card. Artifacts keep working while tapped, unless the card says otherwise.' : 'Whoever goes first still draws. A hand with no lands or all lands is redrawn once for you. A tapped artifact stops working.'}</p>
    <h4>Your own deck</h4><p>Under Made by you, tap New deck. At least 60 cards, up to 4 of each, and only 1 of the strongest ones. Basic lands have no limit. Decks stay on this device, so copy the good ones out as text.</p>
    <h4>Creatures</h4><p>The numbers are strength / toughness. A creature can't attack the turn it arrives. Attacking taps it, so it can't block on the computer's turn. Damage goes away at the end of the turn.</p>
    <h4>Combat</h4><p>The attacker picks attackers, the defender picks blockers. Unblocked creatures hit the player. Blocked ones fight. Only fliers block fliers. First strike hits first. ${now ? 'If several creatures block one attacker, the attacker splits its damage among them. You can respond between first strikes and regular damage. A tapped blocker still deals damage.' : 'A tapped blocker deals no damage.'}</p>
    <h4>Bands</h4><p>Some creatures band together. When you attack with one, tap Band to march it with others: any number that band, plus one that doesn't. If one of them is blocked, all of them are. You decide which of them takes the damage. It works for blockers too: if one of several blockers bands, the defender decides who takes the damage.</p>
    <h4>Responding</h4><p>Instants can be played at any time, even on top of another spell. The last one played happens first. The game stops and asks whenever you hold something you could use.</p>
    <h4>Explain moves</h4><p>When it is on, the game stops whenever something hits you or your cards, and shows what did it. The computer also plays slower. Turn it off on the first screen or in the ••• menu.</p>
    <h4>Legends and Worlds</h4><p>${now ? 'Each player can have one of each Legendary card. If you get a second, you choose which stays.' : 'Only one of each Legendary card can be in play, whoever owns it: the second one to arrive is lost.'} A new World replaces the old one.</p>
    <h4>Pay or lose it</h4><p>Some cards cost something every turn. The game asks at the start of your turn, before you draw, so it matters which lands are untapped.</p>
    <h4>Playing a card</h4><p>A gold outline means you can play it now. Drag it up to the table, or straight onto its target. Or tap it to read it and cast from there. Undo takes back a land you just played or tapped.</p></div><button class="btn go" data-a="close">Got it</button>`;
  let tt; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 1900); }

  /* ---------- aiming ---------- */
  function begin(mv, o, name) { // sacrifice, then the card you give up, then targets
    if (o.sacs && mv.sac === undefined) return pickOne(`${name}: what do you sacrifice?`, o.sacs.map(i => cardBtn(E.perm(g, i).d, 'one', i, E.perm(g, i).tapped ? '<small>tapped</small>' : '')), i => begin(Object.assign(mv, { sac: i }), o, name));
    if (o.pitches && mv.pitch === undefined) return pickOne(`${name}: which card do you remove from the game?`, o.pitches.map(i => cardBtn(E.def(g, i), 'one', i)), i => begin(Object.assign(mv, { pitch: i }), o, name));
    if (!o.targets) return send(mv);
    startAim(mv, o, name);
  }
  function startAim(mv, o, name, forced) {
    const pre = ui.pre; ui.pre = null; close();
    ui.aim = { mv, targets: o.targets, name, forced, multi: o.multi, got: o.multi ? [] : null };
    if (pre && lit(pre)) return aim(pre);
    const listed = o.targets.filter(t => t.k === 'gy' || t.k === 'st');
    if (listed.length && (listed.length > 1 || listed[0].k === 'gy')) { // things you can't tap on the table
      const other = o.targets.length > listed.length;
      sheet(`<h3>${forced ? name : name + ': pick one.'}</h3><div class="picks">${listed.map(t => cardBtn(t.k === 'gy' ? E.def(g, t.id) : g.stack.find(x => x.i === t.i).d, 'listed', t.k + ':' + (t.k === 'gy' ? t.id : t.i))).join('')}</div>${other ? '<button class="btn" data-a="close">Something on the table</button>' : ''}${forced ? '' : '<button class="btn" data-a="cancel">Cancel</button>'}`);
    }
    draw();
  }
  function aim(t) {
    if (!lit(t)) return toast("Can't target that");
    const a = ui.aim;
    if (!a.got) return send(Object.assign({}, a.mv, { tgt: t }));
    const k = a.got.findIndex(x => E.same(x, t));
    if (k >= 0) a.got.splice(k, 1); else if (a.got.length < a.multi[1]) a.got.push(t); else return toast('No more targets');
    if (a.multi[1] === 1 && a.got.length) return DO.aimed();
    draw();
  }
  function leavePhase(f) { // one warning before unspent mana burns
    const n = Object.values(g.pl[ME].pool).reduce((a, b) => a + b, 0);
    if (n && !ui.burnOk && !g.stack.length) { ui.burnOk = true; return toast(g.modern ? `${n} unused mana will be lost. Tap again to go on.` : `${n} unused mana will burn you. Tap again to go on.`); }
    f();
  }

  const again = () => { if (g) return DO.menu(); const y = scrollY; home(); scrollTo(0, y); }; // the same switches are on the first screen and in the menu
  const DO = {
    deck: v => { opt.deck = v.v; opt.mine = null; write('opt', opt); home(); }, level: v => { opt.level = v.v; write('opt', opt); home(); }, era: v => { const y = scrollY; opt.rules = v.v; write('opt', opt); home(); scrollTo(0, y); },
    explain: v => { const y = scrollY; opt.tell = !!v.v; write('opt', opt); home(); scrollTo(0, y); }, tell: () => { opt.tell = !opt.tell; write('opt', opt); DO.menu(); }, got: () => { if (heard) heard(); },
    start, resume, home, close: () => { ui.pre = null; close(); if (g) draw(); }, rules: () => sheet(RULES(g ? !!g.modern : opt.rules === 'modern')),
    menu: () => sheet(`<h3>Menu</h3><button class="btn" data-a="music">Music: ${opt.music ? 'on' : 'off'}</button><button class="btn" data-a="effects">Sound effects: ${S.muted ? 'off' : 'on'}</button><button class="btn" data-a="tell">Explain moves: ${opt.tell ? 'on' : 'off'}</button><button class="btn" data-a="log">What happened</button><button class="btn" data-a="rules">How to play</button><button class="btn" data-a="home">Leave the table (saved)</button>${g.over === null ? '<button class="btn" data-a="concede">Concede</button>' : ''}<button class="btn go" data-a="close">Back to the duel</button>`),
    concede: () => sheet('<h3>Concede this duel?</h3><p class="now">It counts as a loss.</p><button class="btn" data-a="concede2">Yes, concede</button><button class="btn go" data-a="close">Keep playing</button>'),
    concede2: () => { run++; busy = false; g.over = FOE; g.gaveUp = true; save(); draw(); finish(); },
    log: () => { let t = 0; sheet(`<h3>What happened</h3><div class="logl">${g.log.slice(-90).map(l => (l.turn !== t ? ((t = l.turn), `<b>Turn ${t}</b>`) : '') + `<div>${line(l)}</div>`).join('')}</div><button class="btn go" data-a="close">Close</button>`); veil.firstChild.scrollTop = 1e6; },
    grave: v => graveyard(+v.p), read: v => sheet(face(E.def(g, +v.i)) + '<button class="btn" data-a="close">Close</button>'),
    fast: () => { ui.fast = true; const b = app.querySelector('[data-a=fast]'); if (b) { b.disabled = true; b.textContent = 'Speeding up…'; } },
    undo: () => { const j = ui.undo.pop(); if (!j || busy) return; const left = ui.undo; g = E.unpack(j); ui = Object.assign(fresh(), { undo: left, through: ui.through, done: ui.done, note: 'Taken back.' }); close(); loop(); },
    music: () => { opt.music = !opt.music; write('opt', opt); tune(); again(); }, effects: () => { S.toggle(); if (!S.muted) A.sfx('turn'); again(); },
    shelf: () => { const q = g.pend, back = picks.slice(), rest = q.opts.filter(o => !back.includes(o)).slice(0, q.n - back.length); picks = []; ui.keep = rest; send({ a: 'choose', ids: back.concat(rest) }); },
    result: finish, choose: () => ask(),
    hand: v => { if (ui.aim) return toast('Pick a target, or cancel'); sx = 99; handCard(+v.i); },
    peek: v => { sheet(face(E.def(g, +v.i)) + '<button class="btn go" data-a="choose">Back</button>'); },
    paid: v => send({ a: 'pay', yes: !!v.v }), one: v => one(+v.i), aimed: () => send(Object.assign({}, ui.aim.mv, { tgts: ui.aim.got })),
    listed: v => { const [k, n] = v.i.split(':'); aim(k === 'gy' ? { k, id: +n } : { k, i: +n }); },
    takeback: v => send({ a: 'gy', id: +v.i }), bleed: () => send({ a: 'bleed', x: sx }),
    names: () => { const n = read('names'); sheet(`<h3>Card names</h3><p class="now">Play with your own names for the cards. Load a text file with one card per line, like <b>Skyfire = My Name</b>. It stays on this device.</p><p class="now">${n ? `${Object.keys(n).length} names loaded.` : 'Using the built-in names.'}</p><label class="btn go file">Load a names file<input type="file" accept=".txt,text/plain" id="namefile"></label>${n ? '<button class="btn" data-a="nonames">Back to the built-in names</button>' : ''}<button class="btn" data-a="close">Close</button>`); },
    nonames: () => { write('names', null); useNames(null); home(); toast('Built-in names are back'); },
    x: v => { sx += +v.v; if (redo) redo(); },
    playcard: v => { const id = +v.i, o = E.options(g, ME).filter(o => o.id === id)[+v.k]; if (!o) return close(); const mv = { a: o.a, id }; if (o.maxX !== undefined) mv.x = sx; begin(mv, o, E.def(g, id).name); },
    use: v => { const o = E.options(g, ME).find(o => o.a === 'use' && o.i === +v.i && o.n === +v.n); if (o) begin(Object.assign({ a: 'use', i: o.i, n: o.n }, o.maxX !== undefined ? { x: sx } : null), o, E.perm(g, o.i).d.name); },
    mana: v => send({ a: 'mana', i: +v.i, c: v.c }),
    player: v => { if (ui.aim) return aim({ k: 'pl', p: +v.p }); const o = +v.p === ME && !busy && E.options(g, ME).find(o => o.a === 'bleed'); if (!o) return; setX(o); redo = () => DO.player(v); sheet(`<h3>Turn life into colorless mana</h3>${xrow(o)}<p class="now">You have ${g.pl[ME].life} life. Unspent mana ${g.modern ? 'is lost' : 'burns you'}.</p><button class="btn go" data-a="bleed">Pay ${sx} life</button><button class="btn" data-a="close">Close</button>`); },
    stack: () => { const t = g.stack[g.stack.length - 1]; if (!t) return; if (ui.aim) return aim({ k: 'st', i: t.i }); sheet(face(t.d) + '<button class="btn" data-a="close">Close</button>'); },
    cancel: () => { if (ui.aim && ui.aim.forced) return; ui.aim = ui.pre = null; close(); draw(); },
    perm: v => {
      const i = +v.i, m = E.perm(g, i), q = g.pend;
      if (!m) return;
      if (ui.aim) return aim({ k: 'bf', i });
      if (!busy && q && q.p === ME && q.type === 'attack' && m.ctl === ME && E.canAttack(g, m)) { if (m.d.must) return toast(m.d.name + ' must attack'); ui.atk = ui.atk.includes(i) ? ui.atk.filter(x => x !== i) : ui.atk.concat(i); ui.bands = (ui.bands || []).filter(b => !b.includes(i)); return draw(); }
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
    attack: () => send(Object.assign({ a: 'attack', ids: ui.atk }, ui.bands && ui.bands.length ? { bands: ui.bands } : null)),
    band: () => { const taken = (ui.bands || []).flat(), free = ui.atk.filter(i => !taken.includes(i)), can = free.filter(i => E.has(g, E.perm(g, i), 'band')), lead = free.filter(i => !can.includes(i)).sort((a, b) => E.pow(g, E.perm(g, b)) - E.pow(g, E.perm(g, a)))[0]; picks = can.length ? can.concat(lead === undefined ? [] : lead) : []; bandUp(); },
    inband: v => { const i = +v.i; picks = picks.includes(i) ? picks.filter(x => x !== i) : picks.concat(i); bandUp(); veil.firstChild.style.animation = 'none'; },
    banded: () => { ui.bands = (ui.bands || []).filter(b => !b.some(i => picks.includes(i))).concat([picks]); picks = []; close(); draw(); }, unband: () => { ui.bands = null; picks = []; close(); draw(); }, block: () => send({ a: 'block', map: ui.blk }), clear: () => { ui.blk = {}; ui.sel = null; draw(); },
    pass: () => leavePhase(() => send({ a: 'pass' })), end: () => leavePhase(() => { ui.done = g.turn; loop(); }), through: () => { ui.through = g.turn; send({ a: 'pass' }); },
    pick: v => { const o = g.pend.opts.find(x => String(x) === v.i), n = g.pend.type === 'order' ? g.pend.opts.length : g.pend.n; if (picks.includes(o)) picks = picks.filter(x => x !== o); else { if (picks.length === n) { if (n === 1) picks = []; else return; } picks.push(o); } const y = veil.firstChild.scrollTop; chooser(); veil.firstChild.style.animation = 'none'; veil.firstChild.scrollTop = y; },
    cut: v => { const n = cut[v.i] + +v.v, q = g.pend, sum = q.opts.reduce((a, i) => a + cut[i], 0); if (n < 0 || sum + +v.v > q.n) return; cut = Object.assign({}, cut, { [v.i]: n }); splitter(); veil.firstChild.style.animation = 'none'; },
    cutdone: () => { const dmg = cut; cut = null; send({ a: 'split', dmg }); }, mull: v => send({ a: 'mull', again: !!v.v }),
    picked: () => { const ids = picks; picks = []; send({ a: g.pend.type === 'order' ? 'order' : 'choose', ids }); },
  };
  Object.assign(DO, MY.DO);
  /* ---------- dragging: hand cards onto the table, creatures into the fight ---------- */
  let dr = null, quietUntil = 0;
  const mineToMove = () => !busy && g && g.over === null && g.pend && g.pend.p === ME && !ui.aim && veil.hidden;
  document.addEventListener('pointerdown', e => {
    if (dr || !mineToMove() || (e.button && e.pointerType === 'mouse')) return;
    const h = e.target.closest('.hc[data-a=hand]'), c = e.target.closest('.row[data-p="0"] .cr'), t = g.pend.type;
    if (h) dr = { el: h, id: +h.dataset.i, kind: 'hand' }; else if (c && t === 'block' && E.blockers(g).some(m => m.i === +c.dataset.i)) dr = { el: c, i: +c.dataset.i, kind: 'block' }; else if (c && t === 'attack' && E.canAttack(g, E.perm(g, +c.dataset.i))) dr = { el: c, i: +c.dataset.i, kind: 'attack' }; else return;
    Object.assign(dr, { pid: e.pointerId, x: e.clientX, y: e.clientY, live: false }); if (h) h.classList.add('up');
  });
  function lift() { // the drag has really started
    dr.live = true; dr.b = F.box(dr.el); dr.spots = [];
    const mark = t => { const e = F.spot(t) || (t.k === 'st' && app.querySelector('.spell')); if (e && !dr.spots.some(s => s.e === e)) { const p = e.closest('.who') && t.k === 'pl' ? e.closest('.who') : e; dr.spots.push({ e, p, t }); p.classList.add('lit'); } };
    if (dr.kind === 'hand') {
      dr.o = E.options(g, ME).find(o => o.id === dr.id); dr.list = dr.o && dr.o.targets;
      if (!dr.o) { toast('Can\'t be played right now'); return drop(true); }
      if (dr.list) dr.list.forEach(mark);
      dr.ghost = dr.el.cloneNode(true); dr.ghost.removeAttribute('data-k'); dr.ghost.className = 'hc can ghost'; dr.ghost.style.cssText += `;position:fixed;left:${dr.b.x - dr.b.w / 2}px;top:${dr.b.y - dr.b.h / 2}px;height:${dr.b.h}px;transform:none`; F.layer.append(dr.ghost);
      dr.el.style.opacity = 0.15;
    } else if (dr.kind === 'block') g.atk.filter(a => E.canBlock(g, E.perm(g, dr.i), E.perm(g, a))).forEach(i => mark({ k: 'bf', i }));
    S.clack(0, 1.2, 0.4);
  }
  function hover(x, y) { // the target under, or just next to, the tip of the arrow
    let best = null, d = 44;
    for (const s of dr.spots) { const r = s.p.getBoundingClientRect(), q = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (q < d) { d = q; best = s; } }
    return best;
  }
  const askLine = (t, hot) => { const e = app.querySelector('.ask'); if (e) { e.textContent = t; e.classList.toggle('hot', !!hot); } };
  document.addEventListener('pointermove', e => {
    if (!dr || e.pointerId !== dr.pid) return;
    if (!dr.live) { if (Math.hypot(e.clientX - dr.x, e.clientY - dr.y) < 10) return; lift(); if (!dr) return; }
    const x = e.clientX, y = e.clientY - (e.pointerType === 'mouse' ? 0 : 26), out = y < app.querySelector('.hand').getBoundingClientRect().top;
    dr.out = dr.kind === 'attack' ? e.clientY < dr.y - 28 : out;
    if (dr.kind === 'attack') { dr.el.style.translate = `0 ${Math.max(-60, Math.min(20, e.clientY - dr.y))}px`; return; }
    const arrows = dr.kind === 'block' || (dr.spots.length && out);
    if (dr.ghost) { const gx = arrows ? Math.max(60, Math.min(innerWidth - 60, dr.b.x)) - dr.b.x : x - dr.b.x, gy = arrows ? -dr.b.h * 0.62 : y - 20 - dr.b.y; dr.ghost.style.transform = `translate(${gx}px, ${gy}px) scale(1.12)`; dr.tail = { x: dr.b.x + gx, y: dr.b.y + gy - dr.b.h * 0.5 }; }
    const s = arrows ? hover(x, y) : null;
    if (arrows) F.arrow('drag', dr.ghost ? dr.tail : dr.b, s ? F.box(s.e) : { x, y }, s ? '#f2c14e' : '#cbbb9b'); else F.unarrow('drag');
    if (s !== dr.on || out !== dr.wasOut) {
      if (dr.on) dr.on.p.classList.remove('hot'); if (s) { s.p.classList.add('hot'); S.pop(); }
      dr.on = s; dr.wasOut = out;
      if (dr.kind === 'block') askLine(s ? forecast({ a: 'block', map: Object.assign({}, ui.blk, { [dr.i]: s.t.i }) }) : 'Drop it on an attacker.', s);
      else { const o = dr.o, plain = o.maxX === undefined && !o.sacs && !o.pitches && o.a === 'cast'; askLine(!out ? 'Drop it here to keep it.' : o.a === 'land' ? 'Let go to play it.' : dr.list && !s ? (dr.spots.length ? 'Aim at a gold target.' : 'Let go to choose.') : (plain && foretell(Object.assign({ a: 'cast', id: dr.id }, s ? (o.multi ? { tgts: [s.t] } : { tgt: s.t }) : null))) || (s ? `On ${cardName(s.t)}.` : 'Let go to cast it.'), out); }
    }
  });
  function drop(cancel) {
    const d = dr; dr = null; if (!d) return;
    d.el.classList.remove('up');
    if (!d.live) return;
    quietUntil = performance.now() + 60; F.unarrow('drag'); if (d.ghost) d.ghost.remove();
    d.el.style.opacity = ''; d.el.style.translate = '';
    const go = !cancel && d.out && mineToMove();
    if (d.kind === 'attack') { if (go) return DO.perm({ i: d.i }); return draw(); }
    if (d.kind === 'block') { if (!cancel && d.on && mineToMove()) { ui.blk[d.i] = d.on.t.i; ui.sel = null; S.tock(); } return draw(); }
    if (!go || !d.o) return d.o ? draw() : undefined;
    const o = d.o; ui.pre = d.on ? d.on.t : null;
    if (o.a === 'guide' || o.maxX !== undefined) { draw(); sx = 99; return handCard(d.id); }
    begin({ a: o.a, id: d.id }, o, E.def(g, d.id).name);
  }
  document.addEventListener('pointerup', e => { if (dr && e.pointerId === dr.pid) drop(false); });
  document.addEventListener('pointercancel', e => { if (dr && e.pointerId === dr.pid) drop(true); });
  document.addEventListener('contextmenu', e => { if (e.target.closest('.table')) e.preventDefault(); });
  addEventListener('resize', () => { if (g && !dr && app.querySelector('.table')) fit(); });
  document.addEventListener('click', e => { if (e.isTrusted && performance.now() < quietUntil) return; if (e.target === veil) { if (heard) return; if (ui.aim && !ui.aim.forced) DO.cancel(); else close(); return; } const b = e.target.closest('[data-a]'); if (b && !b.disabled && DO[b.dataset.a]) DO[b.dataset.a](b.dataset); });
  document.addEventListener('change', async e => {
    if (e.target.id !== 'namefile' || !e.target.files[0]) return;
    const map = parseNames((await e.target.files[0].text()).slice(0, 60000)), n = useNames(map);
    if (!n) { useNames(read('names')); return toast('No card names found in that file'); }
    write('names', map); home(); toast(`${n} names loaded`);
  });
  home();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js');
  self.DuelApp = { get state() { return g; }, set state(x) { run++; busy = false; g = x; ui = fresh(); F.forget(); close(); loop(); }, get busy() { return busy; } };
})();
