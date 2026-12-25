// Midnight Orchid: build your own deck. The rules of deck building first (no screen needed), then the builder's screens.
(function (root, make) { const api = make(typeof module !== 'undefined' && module.exports ? require('./cards.js') : root.DuelCards); if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DuelBuild = api; })(typeof self !== 'undefined' ? self : this, function (cards) {
  'use strict';
  const { C, DECKS } = cards;
  const SIZE = 60, MOST = 100, HAS = Object.prototype.hasOwnProperty;
  // One copy only: the cards that were too strong (or too annoying) for four.
  const ONE = new Set(['orchid', 'eldermemory', 'stolenhour', 'turnedsky', 'palecharm', 'bluecharm', 'blackcharm', 'redcharm', 'greencharm', 'sunloop', 'archive', 'counsel', 'emptymind', 'scales', 'spinfate', 'floodthought', 'secondspring', 'openvein', 'redrage', 'lookagain', 'borrowed', 'tumblingmoon', 'quarry', 'hedgemaze', 'ashenorb', 'irongrip', 'quiettower', 'splitflame', 'lookingglass']);
  const POOL = Object.values(C).filter(d => !d.token);
  const known = id => HAS.call(C, id) && !C[id].token;
  const limit = id => (C[id].basic ? MOST : ONE.has(id) ? 1 : 4);
  const size = list => Object.values(list).reduce((a, n) => a + n, 0);
  const isLand = id => C[id].t === 'land';
  const lands = list => Object.entries(list).reduce((a, [id, n]) => a + (isLand(id) ? n : 0), 0);
  const letters = d => [...'WUBRG'].filter(c => (d.cost || '').includes(c) || (d.col || '').includes(c));
  const cmc = d => [...(d.cost || '').matchAll(/\d+|[A-Z]/g)].reduce((a, [x]) => a + (x === 'X' ? 0 : +x || (x === '0' ? 0 : 1)), 0);
  function cols(list) { // the colors its spells need, most used first
    const n = {};
    for (const [id, k] of Object.entries(list)) if (!isLand(id)) for (const c of (C[id].cost || '')) if ('WUBRG'.includes(c)) n[c] = (n[c] || 0) + k;
    return Object.keys(n).sort((a, b) => n[b] - n[a]);
  }
  const clean = list => { const out = {}; for (const [id, n] of Object.entries(list || {})) if (known(id) && Number.isInteger(n) && n > 0) out[id] = Math.min(n, limit(id)); return out; };
  const ready = list => { const n = size(list); return n >= SIZE && n <= MOST && Object.entries(list).every(([id, k]) => known(id) && k <= limit(id)); };
  const face = list => { const best = Object.keys(list).filter(id => !isLand(id)).sort((a, b) => (C[b].t === 'creature') - (C[a].t === 'creature') || cmc(C[b]) - cmc(C[a]))[0] || Object.keys(list)[0]; return best ? C[best].pic || best : 'orchid'; };
  const wanted = list => { const s = Object.entries(list).filter(([id]) => !isLand(id)), n = s.reduce((a, [, k]) => a + k, 0), avg = n ? s.reduce((a, [id, k]) => a + k * cmc(C[id]), 0) / n : 3; return Math.round(Math.max(SIZE, size(list)) * (avg < 2.3 ? 0.35 : avg < 3.4 ? 0.385 : 0.41)); };
  function addLands(list, n) { // lands that match the colors, some of both colors first
    const out = Object.assign({}, list), cs = cols(list), basic = c => POOL.find(d => d.basic && d.mana === c).id, need = {}, have = {};
    if (!cs.length) cs.push('W');
    for (const [id, k] of Object.entries(list)) { if (isLand(id)) { for (const c of C[id].mana || '') have[c] = (have[c] || 0) + k; } else for (const c of C[id].cost || '') if (cs.includes(c)) need[c] = (need[c] || 0) + k; }
    const all = cs.reduce((a, c) => a + (need[c] || 1), 0), put = (id, m) => { out[id] = (out[id] || 0) + 1; n--; for (const c of m) have[c] = (have[c] || 0) + 1; };
    if (cs.length > 1) for (const d of POOL.filter(d => d.t === 'land' && d.mana && d.mana.length === 2 && d.lt && [...d.mana].every(c => cs.includes(c)))) while (n > cs.length && (out[d.id] || 0) < (cs.length > 2 ? 3 : 4)) put(d.id, d.mana);
    while (n > 0) { const c = cs.slice().sort((a, b) => (have[a] || 0) / ((need[a] || 1) / all) - (have[b] || 0) / ((need[b] || 1) / all))[0]; put(basic(c), c); }
    return out;
  }
  // What "finish it for me" reaches for, best first: a creature, then a spell, then a creature.
  const GOOD = {
    W: { oathknight: 4, disarm: 4, whitehand: 4, dawnwarden: 3, stormkite: 4, banner: 2, pridecub: 4, unmake: 2 },
    U: { deepdjinn: 3, unspeak: 4, duneefreet: 4, mindspike: 4, mirrortwin: 2, eldermemory: 1, manyfaced: 2, puppet: 2, stolenhour: 1, insight: 3 },
    B: { mindwraith: 4, dread: 4, cryptbaron: 4, drinkdeep: 2, graveknight: 4, sandtyrant: 3, counsel: 1, blackhand: 4, choir: 2 },
    R: { skyfire: 4, sparkrunner: 4, leapingfire: 4, emberwyrm: 3, burntoash: 2, goblinchief: 3, scald: 4 },
    G: { greendjinn: 4, woodelf: 4, suddengrowth: 4, greatworm: 3, forestheart: 2, oldwillow: 3, brightfinch: 4, poisonbeetle: 2, groveape: 0 },
    C: { sunloop: 1, ironram: 4, claywalker: 4, tripod: 3, orchid: 1, frostengine: 2, forge: 0 },
  };
  function finish(list, like) { // fill up to 60 around what is there
    let out = clean(list), cs = cols(out);
    if (!cs.length) cs = like && like.length ? like.slice() : ['R', 'G'];
    let room = SIZE - size(out); if (room <= 0) return out;
    const want = Math.min(room, Math.max(0, 23 - lands(out))); room -= want;
    const from = cs.map(c => Object.entries(GOOD[c])), spare = Object.entries(GOOD.C), take = ([id, k]) => { while (room > 0 && (out[id] || 0) < Math.min(k, limit(id))) { out[id] = (out[id] || 0) + 1; room--; } };
    for (let i = 0; room > 0 && i < 12; i++) for (const l of from) if (l[i]) take(l[i]);
    spare.forEach(take);
    for (const c of cs) for (const [id] of GOOD[c].groveape === 0 ? Object.entries(GOOD[c]).filter(([x]) => x !== 'groveape') : Object.entries(GOOD[c])) take([id, 4]);
    return addLands(out, SIZE - size(out));
  }
  function advice(list) { // the one thing most worth fixing
    const n = size(list), l = lands(list), w = wanted(list), cs = cols(list), made = new Set(Object.keys(list).filter(isLand).flatMap(id => [...C[id].mana || '']));
    if (n > MOST) return { t: `At most ${MOST} cards. Take out ${n - MOST}.` };
    if (n >= 20 && l < w - 3) return { t: `Only ${l} land${l === 1 ? '' : 's'}. A deck like this wants about ${w}.`, lands: Math.max(1, Math.min(w - l, n < SIZE ? SIZE - n : w - l)) };
    const dry = l >= 6 && cs.find(c => !made.has(c)); if (dry) return { t: 'None of your lands make', c: dry };
    if (n >= SIZE && l > w + 5) return { t: `${l} lands is a lot. About ${w} is enough.` };
    if (n >= SIZE && cs.length > 3) return { t: `${cs.length} colors is hard to pay for. Two is steadier.` };
    if (n >= SIZE && !Object.keys(list).some(id => C[id].t === 'creature')) return { t: 'No creatures. How will it win?' };
    return n >= SIZE ? { t: 'Looks good. Ready to play.', ok: true } : null;
  }
  const curve = list => { const b = [0, 0, 0, 0, 0, 0]; for (const [id, k] of Object.entries(list)) if (!isLand(id)) b[Math.min(6, Math.max(1, cmc(C[id]))) - 1] += k; return b; };
  /* ---------- decks as text ---------- */
  const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").toLowerCase().trim();
  const tidy = t => String(t).replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  const toText = (deck, nameOf) => [`Deck: ${deck.name}`].concat(Object.entries(deck.list).sort((a, b) => isLand(a[0]) - isLand(b[0])).map(([id, n]) => `${n} ${nameOf(id)}`)).join('\n');
  function fromText(text, namesOf) { // names: every name a card goes by
    const by = Object.create(null), list = {}, bad = []; let name = '', cut = 0;
    for (const d of POOL) for (const n of namesOf(d.id)) by[plain(n)] = d.id;
    for (const raw of text.slice(0, 20000).split(/\r?\n/)) {
      const l = raw.trim(); if (!l || /^(\/\/|#)/.test(l)) continue;
      const h = l.match(/^deck:\s*(.*)$/i); if (h) { name = tidy(h[1]); continue; }
      const m = l.match(/^(?:(\d{1,3})\s*x?\s+)?(.+)$/i), id = by[plain(m[2])];
      if (!id) { bad.push(tidy(l)); continue; }
      const n = (list[id] || 0) + Math.max(1, +(m[1] || 1)); list[id] = Math.min(n, limit(id)); cut += n - list[id];
    }
    return { name, list, bad, cut };
  }
  const api = { SIZE, MOST, ONE, POOL, limit, size, lands, cols, clean, ready, face, finish, addLands, advice, curve, toText, fromText, tidy, cmc, letters };

  /* ---------- screens ---------- */
  api.ui = function (x) { // x: helpers from app.js
    const { app, read, write, sheet, close, toast, pip, landPip, cost, key, pic, zoom, own, home, S } = x;
    let all = (Array.isArray(read('mine')) ? read('mine') : []).filter(d => d && d.id && d.list).map(d => ({ id: String(d.id).replace(/\W/g, ''), name: tidy(d.name || 'My deck'), list: clean(d.list) }));
    const store = () => write('mine', all), get = id => all.find(d => d.id === id);
    let cur = null, tab = 'cards', want = [], type = 'all', find = '', open = false, at = 0;
    const TYPES = { all: 'All types', creature: 'Creatures', spell: 'Spells', enchant: 'Enchantments', artifact: 'Artifacts', land: 'Lands' };
    const kind = d => (d.t === 'instant' || d.t === 'sorcery' ? 'spell' : d.t === 'aura' ? 'enchant' : d.t);
    const price = d => (d.t === 'land' ? landPip(d) : cost(d));
    const row1 = d => (d.t === 'land' ? 6 : letters(d).length > 1 ? 5 : letters(d).length ? 'WUBRG'.indexOf(letters(d)[0]) : 5.5);
    const sorted = () => POOL.slice().sort((a, b) => row1(a) - row1(b) || (b.basic ? 1 : 0) - (a.basic ? 1 : 0) || cmc(a) - cmc(b) || (a.name < b.name ? -1 : 1));
    function shown() {
      const f = plain(find);
      return sorted().filter(d => {
        if (type !== 'all' && kind(d) !== type) return false;
        if (f && !plain(d.name).includes(f) && !plain(d.text + ' ' + (d.sub || '')).includes(f)) return false;
        if (!want.length) return true;
        const c = d.t === 'land' ? [...(d.mana || '')].filter(c => c !== 'C') : letters(d);
        return c.length ? (c.length === 5 && d.t === 'land') || c.every(q => want.includes(q)) : type === 'artifact' || type === 'land' || !!f;
      });
    }
    const many = id => cur.list[id] || 0;
    const cell = d => { const n = many(d.id); return `<div class="bk ${n ? 'in' : ''}" style="${key(d)}" data-c="${d.id}"><button data-a="badd" data-i="${d.id}" data-hold="${d.id}" aria-label="Add ${d.name}">${pic(d).replace('<img', '<img loading="lazy"')}<b>${d.name}</b><u><span>${price(d)}</span><span>${d.t === 'creature' ? `${d.p}/${d.th}` : ''}</span></u></button>${n ? `<button class="less" data-a="bsub" data-i="${d.id}" aria-label="Take one out">−</button><span class="n">${n}</span>` : ''}</div>`; };
    const line = id => { const d = C[id]; return `<div class="br" style="${key(d)}" data-c="${id}"><button class="bi" data-a="bread" data-i="${id}">${pic(d)}<span>${d.name}<br>${price(d)}</span></button><button class="st" data-a="bsub" data-i="${id}" aria-label="Take one out">−</button><em>${many(id)}</em><button class="st" data-a="badd" data-i="${id}" aria-label="Add one" ${many(id) >= limit(id) ? 'disabled' : ''}>+</button></div>`; };
    function mine() {
      const ids = Object.keys(cur.list).sort((a, b) => cmc(C[a]) - cmc(C[b]) || (C[a].name < C[b].name ? -1 : 1)), group = (h, f) => { const g = ids.filter(id => f(C[id])); return g.length ? `<h5>${h} · ${g.reduce((a, id) => a + many(id), 0)}</h5>${g.map(line).join('')}` : ''; };
      if (!ids.length) return '<p class="none">Nothing here yet. Tap cards to add them, or let me finish it for you.</p>';
      const cv = curve(cur.list), top = Math.max(1, ...cv), a = advice(cur.list);
      return `<div class="cv" aria-label="Cards by cost">${cv.map((n, i) => `<i><small>${n || ''}</small><s style="height:${Math.round(n / top * 46) + 2}px"></s>${i === 5 ? '6+' : i + 1}</i>`).join('')}</div>${a ? `<div class="tip ${a.ok ? 'ok' : ''}"><span>${a.t}${a.c ? ' ' + pip(a.c) : ''}</span>${a.lands ? `<button class="btn go" data-a="blands" data-v="${a.lands}">Add ${a.lands}</button>` : ''}</div>` : ''}${group('Creatures', d => d.t === 'creature')}${group('Spells', d => !['creature', 'land', 'artifact'].includes(d.t))}${group('Artifacts', d => d.t === 'artifact')}${group('Lands', d => d.t === 'land')}`;
    }
    function bar() { const n = size(cur.list), ok = ready(cur.list); return `<div class="big">${n} / ${SIZE}<small>${ok ? 'Ready' : n > MOST ? `${n - MOST} too many` : `${SIZE - n} to go`}</small></div>${ok ? '<button class="btn go" data-a="bplay">Play this deck</button>' : n < SIZE ? '<button class="btn" data-a="bfill">Finish it for me</button>' : ''}`; }
    const grid = () => { const l = shown(); return l.length ? l.map(cell).join('') : '<p class="none">No cards match.</p>'; };
    function screen() {
      app.innerHTML = `<div class="build"><div class="bhead"><div class="btop"><button data-a="bback">‹ Decks</button><b>${cur.name}</b><button data-a="bmenu" aria-label="Deck menu">•••</button></div>
        <div class="seg"><button class="${tab === 'cards' ? 'on' : ''}" data-a="btab" data-v="cards">Cards</button><button class="${tab === 'deck' ? 'on' : ''}" data-a="btab" data-v="deck">My deck · <span id="bn">${size(cur.list)}</span></button></div>
        ${tab === 'cards' ? `<div class="fl">${[...'WUBRG'].map(c => `<button class="fc ${want.includes(c) ? 'on' : ''}" data-a="bcol" data-v="${c}" aria-pressed="${want.includes(c)}" aria-label="${{ W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' }[c]}">${pip(c)}</button>`).join('')}<select id="btype" aria-label="Type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === type ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="fc" data-a="bfind" aria-label="Search"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.500 15.500L21 21"/></svg></button></div>${open ? `<input id="bq" type="search" placeholder="Name or rules text" autocomplete="off" autocorrect="off" value="${find.replace(/[<>&"]/g, '')}">` : ''}` : ''}</div>
        <div class="${tab === 'cards' ? 'bg' : 'bl'}" id="bbody">${tab === 'cards' ? grid() : mine()}</div><div class="bbar">${bar()}</div></div>`;
    }
    function touch(id) { // redraw only what one card changes, so the page doesn't jump
      store();
      app.querySelector('.bbar').innerHTML = bar(); app.querySelector('#bn').textContent = size(cur.list);
      if (tab === 'deck') { app.querySelector('#bbody').innerHTML = mine(); return; }
      const e = app.querySelector(`.bk[data-c="${id}"]`); if (e) { const t = document.createElement('div'); t.innerHTML = cell(C[id]); const pic0 = e.querySelector('img'), pic1 = t.querySelector('img'); if (pic0 && pic1) pic1.replaceWith(pic0); e.replaceWith(t.firstChild); }
    }
    const edit = (d, t = 'cards') => { cur = d; tab = t; find = ''; open = false; type = 'all'; want = cols(d.list).slice(0, 5); at = 0; close(); screen(); scrollTo(0, 0); };
    function make(name, list) { const d = { id: 'd' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name: tidy(name) || 'My deck', list: clean(list) }; all.push(d); store(); return d; }
    const fresh = () => { let k = all.length + 1; while (all.some(d => d.name === 'My deck ' + k)) k++; return 'My deck ' + k; };
    function readCard(id) { const n = many(id); sheet(`${zoom(C[id])}<div class="xrow"><button data-a="bstep" data-i="${id}" data-v="-1" aria-label="Take one out">−</button><span>${n} in your deck</span><button data-a="bstep" data-i="${id}" data-v="1" aria-label="Add one">+</button></div><p class="now">${C[id].basic ? 'As many as you like.' : ONE.has(id) ? 'Only 1 allowed in a deck.' : 'Up to 4 in a deck.'}</p><button class="btn" data-a="bclose">Close</button>`); }
    function add(id, k) {
      const n = many(id) + k;
      if (n > limit(id)) { toast(ONE.has(id) ? 'Only 1 of this card' : 'Up to 4 of each card'); return false; }
      if (k > 0 && size(cur.list) >= MOST) { toast(`At most ${MOST} cards`); return false; }
      if (n < 0) return false;
      if (n) cur.list[id] = n; else delete cur.list[id];
      if (k > 0) S.tock(); touch(id); return true;
    }
    const DO = {
      badd: v => add(v.i, 1), bsub: v => add(v.i, -1), bread: v => readCard(v.i), bclose: close,
      bstep: v => { if (add(v.i, +v.v)) { readCard(v.i); const s = document.querySelector('.sheet'); if (s) s.style.animation = 'none'; } },
      btab: v => { if (tab === 'cards') at = scrollY; tab = v.v; screen(); scrollTo(0, tab === 'cards' ? at : 0); },
      bcol: v => { want = want.includes(v.v) ? want.filter(c => c !== v.v) : want.concat(v.v); screen(); scrollTo(0, 0); },
      bfind: () => { open = !open; if (!open) find = ''; screen(); scrollTo(0, 0); const q = app.querySelector('#bq'); if (q) q.focus(); },
      bfill: () => { const before = JSON.stringify(cur.list); cur.list = finish(cur.list, want); store(); tab = 'deck'; screen(); scrollTo(0, 0); undo = before; sheet(`<h3>Finished: ${size(cur.list)} cards</h3><p class="now">I kept everything you picked and filled the rest with lands and cards in your colors.</p><div class="btns"><button class="btn" data-a="bundo">Take it back</button><button class="btn go" data-a="bclose">Keep it</button></div>`); },
      bundo: () => { if (undo) cur.list = JSON.parse(undo); undo = null; store(); close(); screen(); },
      blands: v => { cur.list = clean(addLands(cur.list, Math.min(+v.v, MOST - size(cur.list)))); store(); screen(); toast('Lands added'); },
      bback: () => { cur = null; home(); const e = app.querySelector('.made'); if (e) e.scrollIntoView({ block: 'center' }); },
      bplay: () => { x.choose(cur.id); cur = null; x.start(); },
      bmenu: () => sheet(`<h3>${cur.name}</h3><button class="btn" data-a="brename">Rename</button><button class="btn" data-a="btext">Copy as text</button><button class="btn" data-a="bcopy" data-v="${cur.id}">Make a copy</button><button class="btn" data-a="bdel">Delete this deck</button><button class="btn go" data-a="bclose">Close</button>`),
      brename: () => { sheet(`<h3>Rename</h3><input id="bname" maxlength="24" value="${cur.name}" autocomplete="off"><button class="btn go" data-a="brenamed">Save</button>`); const e = document.querySelector('#bname'); e.focus(); e.select(); },
      brenamed: () => { const n = tidy(document.querySelector('#bname').value); if (!n) return toast('Give it a name'); cur.name = n; store(); close(); screen(); },
      btext: () => { sheet(`<h3>Copy as text</h3><p class="now">Keep this somewhere safe, like Notes. Paste it back with New deck. It uses the game's built-in card names, so it always works.</p><textarea id="btxt" readonly rows="9">${toText(cur, own)}</textarea><button class="btn go" data-a="bclip">Copy</button><button class="btn" data-a="bclose">Close</button>`); },
      bclip: async () => { const e = document.querySelector('#btxt'); try { await navigator.clipboard.writeText(e.value); toast('Copied'); } catch { e.focus(); e.select(); toast('Press Copy on the selected text'); } },
      bdel: () => sheet(`<h3>Delete ${cur.name}?</h3><p class="now">This can't be undone.</p><button class="btn" data-a="bdel2">Yes, delete it</button><button class="btn go" data-a="bclose">Keep it</button>`),
      bdel2: () => { x.gone(cur.id); all = all.filter(d => d !== cur); store(); cur = null; close(); home(); toast('Deck deleted'); },
      bnew: () => sheet(`<h3>New deck</h3><button class="btn go" data-a="bblank">Start from scratch</button><button class="btn" data-a="bpaste">Paste a deck as text</button><p class="now">Or start from a copy:</p><div class="btns two">${Object.entries(DECKS).map(([k, d]) => `<button class="btn" data-a="bcopy" data-v="${k}">${d.name}</button>`).join('')}${all.map(d => `<button class="btn" data-a="bcopy" data-v="${d.id}">${d.name}</button>`).join('')}</div><button class="btn" data-a="bclose">Cancel</button>`),
      bblank: () => edit(make(fresh(), {})),
      bcopy: v => { const d = HAS.call(DECKS, v.v) ? DECKS[v.v] : get(v.v); if (d) { edit(make(tidy(d.name).slice(0, 18) + ' copy', d.list), 'deck'); toast('This is your copy'); } },
      bpaste: () => { sheet('<h3>Paste a deck</h3><p class="now">One card per line, like <b>4 Skyfire</b>. Your own card names work too, if you loaded them.</p><textarea id="btxt" rows="9" autocomplete="off" autocorrect="off" spellcheck="false"></textarea><button class="btn go" data-a="bpasted">Make the deck</button><button class="btn" data-a="bclose">Cancel</button>'); document.querySelector('#btxt').focus(); },
      bpasted: () => {
        const r = fromText(document.querySelector('#btxt').value, id => [own(id), C[id].name]);
        if (!size(r.list)) return toast('No cards found in that text');
        edit(make(r.name || fresh(), r.list), 'deck');
        if (r.bad.length || r.cut) sheet(`<h3>${size(r.list)} cards added</h3>${r.bad.length ? `<p class="now">Not in this game: ${r.bad.slice(0, 12).join(', ')}${r.bad.length > 12 ? ` and ${r.bad.length - 12} more` : ''}.</p>` : ''}${r.cut ? `<p class="now">${r.cut} extra ${r.cut > 1 ? 'copies' : 'copy'} left out: up to 4 of each card, and only 1 of the strongest.</p>` : ''}<button class="btn go" data-a="bclose">OK</button>`);
      },
      bedit: v => { const d = get(v.v); if (d) edit(d, 'deck'); },
      bpick: v => { const d = get(v.v); if (!d) return; if (!ready(d.list)) return edit(d); x.choose(d.id); home(true); },
    };
    let undo = null;
    // Hold a card to read it.
    let hold = 0, held = false, hx = 0, hy = 0;
    const off = () => { clearTimeout(hold); hold = 0; };
    document.addEventListener('pointerdown', e => { held = false; off(); const b = cur && e.target.closest('[data-hold]'); if (!b) return; hx = e.clientX; hy = e.clientY; hold = setTimeout(() => { held = true; hold = 0; readCard(b.dataset.hold); }, 420); });
    document.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - hx, e.clientY - hy) > 9) off(); });
    ['pointerup', 'pointercancel', 'scroll'].forEach(t => document.addEventListener(t, off, { passive: true }));
    document.addEventListener('click', e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true);
    document.addEventListener('contextmenu', e => { if (e.target.closest('.build .bk')) e.preventDefault(); });
    document.addEventListener('input', e => { if (e.target.id === 'bq') { find = e.target.value; app.querySelector('#bbody').innerHTML = grid(); } });
    document.addEventListener('change', e => { if (e.target.id === 'btype') { type = e.target.value; app.querySelector('#bbody').innerHTML = grid(); scrollTo(0, 0); } });
    const tiles = on => `<h2 class="made">Made by you</h2><div class="decks">${all.map(d => { const n = size(d.list), ok = ready(d.list); return `<div class="deck own ${on === d.id && ok ? 'on' : ''}"><button data-a="bpick" data-v="${d.id}" aria-pressed="${on === d.id}">${x.art(face(d.list))}<div><b>${d.name}</b><small>${cols(d.list).map(c => pip(c)).join('')} ${ok ? `${n} cards` : `${n} of ${SIZE} cards`}</small></div></button><button class="ed" data-a="bedit" data-v="${d.id}">Edit</button></div>`; }).join('')}<button class="newd" data-a="bnew"><b>+ New deck</b>From scratch, or start from a copy of any deck</button></div>`;
    return { DO, tiles, playable: id => { const d = get(id); return d && ready(d.list) ? { name: d.name, cols: cols(d.list).join('') || 'C', face: face(d.list), list: Object.assign({}, d.list) } : null; }, leave: () => { cur = null; } };
  };
  return api;
});
