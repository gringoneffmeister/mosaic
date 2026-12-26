// The cards. Original names, wording and pictures. Rules live in engine.js; each card's own effect is `fx` here.
//   t: land creature artifact enchant aura instant sorcery · cost: digits = any mana, letters = W U B R G, X = your choice
//   tgt: what it aims at (see targets() in engine.js) · ab: abilities you pay for · kw: fly first vig trample haste band
(function (root) {
  'use strict';
  const C = {};
  const add = (id, name, t, cost, text, more) => { C[id] = Object.assign({ id, name, t, cost, text, kw: [] }, more); };

  /* ---------- lands ---------- */
  const land = (id, name, mana, text, more) => add(id, name, 'land', '', text, Object.assign({ mana, amt: 1 }, more));
  land('meadow', 'Meadow', 'W', 'Tap: one white mana.', { basic: true, lt: 'W' });
  land('shoal', 'Shoal', 'U', 'Tap: one blue mana.', { basic: true, lt: 'U' });
  land('fen', 'Fen', 'B', 'Tap: one black mana.', { basic: true, lt: 'B' });
  land('crag', 'Crag', 'R', 'Tap: one red mana.', { basic: true, lt: 'R' });
  land('grove', 'Grove', 'G', 'Tap: one green mana.', { basic: true, lt: 'G' });
  const WORD = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };
  const dual = (id, name, m) => land(id, name, m, `Tap: one ${WORD[m[0]]} or one ${WORD[m[1]]} mana.`, { lt: m });
  dual('saltmeadow', 'Salt Meadow', 'WU'); dual('cinderfen', 'Cinder Fen', 'BR'); dual('drownedfen', 'Drowned Fen', 'UB'); dual('smokingisle', 'Smoking Isle', 'UR'); dual('greenlagoon', 'Green Lagoon', 'UG');
  dual('rotwood', 'Rotwood', 'BG'); dual('burntgrove', 'Red Pines', 'RG'); dual('grassyvale', 'Grassy Vale', 'WG'); dual('bonemeadow', 'Bone Meadow', 'WB'); dual('redmesa', 'Red Mesa', 'WR');
  land('forge', 'Wandering Forge', 'C', 'Tap: one colorless mana.\n1: becomes a 2/2 artifact creature until end of turn. It is still a land.\nTap: a Wandering Forge creature gets +1/+1 until end of turn.', {
    ab: [{ name: 'Wake up as a 2/2', cost: '1', fx: (E, s, it) => { const m = E.perm(s, it.src); if (m) m.anim = true; } },
      { name: 'Give a Forge +1/+1', cost: '', tap: true, tgt: 'forge', fx: (E, s, it) => { const m = E.perm(s, it.tgt.i); m.ep++; m.et++; } }] });
  land('quarry', 'Stripped Quarry', 'C', 'Tap: one colorless mana.\nTap, sacrifice: destroy a land.', {
    ab: [{ name: 'Destroy a land', cost: '', tap: true, sac: true, tgt: 'land', fx: (E, s, it) => E.destroy(s, it.tgt.i) }] });
  land('archive', 'Great Archive', 'C', 'Tap: one colorless mana.\nTap: draw a card. Only with exactly seven cards in hand.', {
    ab: [{ name: 'Draw a card', cost: '', tap: true, ok: (s, p) => s.pl[p].hand.length === 7, fx: (E, s, it) => E.draw(s, it.ctl, 1) }] });

  /* ---------- white ---------- */
  const cr = (id, name, cost, p, th, sub, text, more) => add(id, name, 'creature', cost, text, Object.assign({ p, th, sub }, more));
  cr('pridecub', 'Pride Cub', 'W', 2, 1, 'Lion', '');
  cr('oathknight', 'Oath Knight', 'WW', 2, 2, 'Knight', 'First strike.\nProtection from black.', { kw: ['first'], pro: 'B' });
  cr('dawnwarden', 'Dawn Warden', '3WW', 4, 4, 'Angel', "Flying.\nTireless: attacking doesn't tap it.", { kw: ['fly', 'vig'] });
  cr('stormkite', 'Storm Kite', '1WW', 2, 2, 'Spirit', 'Flying. First strike.', { kw: ['fly', 'first'] });
  add('disarm', 'Sword in the Field', 'instant', 'W', 'Remove a creature from the game. Its controller gains life equal to its power.', { tgt: 'creature', bad: true,
    fx: (E, s, it) => { const m = E.perm(s, it.tgt.i), n = Math.max(0, E.pow(s, m)), c = m.ctl; E.leave(s, m, 'ex'); E.gain(s, c, n); } });
  add('unmake', 'Undo the Work', 'instant', '1W', 'Destroy an artifact or enchantment.', { tgt: 'artench', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) });
  add('dayofruin', 'Day of Ruin', 'sorcery', '2WW', "Destroy all creatures. They can't regenerate.", { fx: (E, s) => E.destroyAll(s, m => E.isCr(m), true) });
  add('scorchedmap', 'Scorched Map', 'sorcery', '3W', 'Destroy all lands.', { fx: (E, s) => E.destroyAll(s, m => m.d.t === 'land') });
  add('banner', 'Banner of Dawn', 'enchant', 'WW', 'White creatures get +1/+1, whoever controls them.', { stat: (E, s, x, m) => (E.isCr(m) && E.colOf(m).includes('W') ? [1, 1] : [0, 0]) });
  add('scales', 'The Great Scales', 'sorcery', '1W', 'Whoever has more lands sacrifices down to the other player. Then the same with cards in hand, then creatures.', {
    fx: (E, s) => { E.enq(s, { op: 'even', what: 'land' }, { op: 'even', what: 'hand' }, { op: 'even', what: 'creature' }); } });

  /* ---------- blue ---------- */
  cr('deepdjinn', 'Deep Djinn', '4UU', 5, 6, 'Djinn', 'Flying.', { kw: ['fly'] });
  cr('duneefreet', 'Dune Efreet', '2U', 3, 4, 'Efreet', 'Flying.\nYour upkeep: it deals 1 damage to you.', { kw: ['fly'], upkeep: (E, s, m) => { if (s.active === m.ctl) E.hurt(s, m, { k: 'pl', p: m.ctl }, 1); } });
  cr('mirrortwin', 'Mirror Twin', '3U', 0, 0, 'Shapeshifter', 'Arrives as a copy of any creature in play.', { copy: true });
  add('unspeak', 'Unspeak', 'instant', 'UU', 'Counter a spell.', { tgt: 'spell', bad: true, fx: (E, s, it) => E.counter(s, it.tgt.i) });
  add('siphon', 'Siphon Word', 'instant', 'UU', "Counter a spell. At your next main phase you get colorless mana equal to that spell's cost.", { tgt: 'spell', bad: true,
    fx: (E, s, it) => { const o = s.stack.find(x => x.i === it.tgt.i), n = E.cmc(o.d) + (o.x || 0); if (E.counter(s, it.tgt.i)) s.pl[it.ctl].siphon += n; } });
  add('eldermemory', 'Elder Memory', 'instant', 'U', 'A player draws three cards.', { tgt: 'player', fx: (E, s, it) => E.draw(s, it.tgt.p, 3) });
  add('stolenhour', 'Stolen Hour', 'sorcery', '1U', 'Take another turn after this one.', { fx: (E, s, it) => { s.extra.push(it.ctl); } });
  add('floodthought', 'Flood of Thought', 'sorcery', 'XUU', 'A player draws X cards.', { tgt: 'player', fx: (E, s, it) => E.draw(s, it.tgt.p, it.x) });
  add('insight', 'Storm of Ideas', 'instant', 'U', 'Draw three cards, then put two cards from your hand on top of your library.', {
    fx: (E, s, it) => { E.draw(s, it.ctl, 3); E.ask(s, { p: it.ctl, zone: 'hand', opts: s.pl[it.ctl].hand.slice(), n: Math.min(2, s.pl[it.ctl].hand.length), why: 'Put two cards on top of your library. The last one you pick is drawn first.', op: 'putback' }); } });
  add('puppet', 'Marionette Strings', 'aura', '2UU', 'You control the creature this is on.', { tgt: 'creature', bad: true, steals: true });
  add('quench', 'Drown the Flame', 'instant', 'U', 'Counter a red spell, or destroy a red permanent.', { tgt: 'hate:R', bad: true, fx: (E, s, it) => (it.tgt.k === 'st' ? E.counter(s, it.tgt.i) : E.destroy(s, it.tgt.i)) });
  add('mindspike', 'Thought Lance', 'instant', '2U', '4 damage to any creature or player, and 2 damage to you.', { tgt: 'any', bad: true, fx: (E, s, it) => { E.hurt(s, it, it.tgt, 4); E.hurt(s, it, { k: 'pl', p: it.ctl }, 2); } });

  /* ---------- black ---------- */
  cr('mindwraith', 'Mind Wraith', '1BB', 2, 2, 'Specter', 'Flying.\nWhen it damages your opponent, they discard a card at random.', { kw: ['fly'], hits: (E, s, m, p) => { if (p !== m.ctl) E.discardRandom(s, p, 1); } });
  cr('cryptbaron', 'Crypt Baron', '3BB', 4, 4, 'Vampire', 'Flying.\nWhenever a creature it damaged this turn dies, it gets a +1/+1 counter.', { kw: ['fly'], feeds: true });
  cr('graveknight', 'Grave Knight', 'BB', 2, 2, 'Knight', 'First strike.\nProtection from white.', { kw: ['first'], pro: 'W' });
  cr('sandtyrant', 'Sand Tyrant', '2BB', 5, 5, 'Djinn', 'Your upkeep: it deals 1 damage to you.', { upkeep: (E, s, m) => { if (s.active === m.ctl) E.hurt(s, m, { k: 'pl', p: m.ctl }, 1); } });
  cr('courtknife', 'Court Knife', '1BB', 1, 1, 'Assassin', 'Tap: destroy a tapped creature.', { ab: [{ name: 'Kill a tapped creature', cost: '', tap: true, tgt: 'tapped', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) }] });
  add('bargain', 'Grave Bargain', 'instant', 'B', 'Get three black mana.', { fx: (E, s, it) => { s.pl[it.ctl].pool.B += 3; } });
  add('choir', 'Choir of Loss', 'sorcery', 'BB', 'A player discards two cards at random.', { tgt: 'player', bad: true, fx: (E, s, it) => E.discardRandom(s, it.tgt.p, 2) });
  add('swallowed', 'Swallowed Ground', 'sorcery', 'BB', 'Destroy a land.', { tgt: 'land', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) });
  add('dread', 'Shadow on the Wall', 'instant', '1B', "Destroy a creature that isn't black or an artifact. It can't regenerate.", { tgt: 'dread', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i, true) });
  add('counsel', 'Dark Counsel', 'sorcery', '1B', 'Search your library for any card and put it in your hand. Then shuffle.', {
    fx: (E, s, it) => { const l = s.pl[it.ctl].lib; if (l.length) E.ask(s, { p: it.ctl, zone: 'lib', opts: l.slice(), n: 1, why: 'Take any card from your library.', op: 'tutor' }); } });
  add('emptymind', 'Empty the Mind', 'sorcery', 'XB', 'A player discards X cards at random.', { tgt: 'player', bad: true, fx: (E, s, it) => E.discardRandom(s, it.tgt.p, it.x) });
  add('pact', 'Pact of Want', 'enchant', 'BBB', 'Skip your draw step.\nCards you discard are removed from the game.\nPay 1 life: set aside the top card of your library. It goes to your hand at the end of your turn.', {
    pact: true, ab: [{ name: 'Pay 1 life for a card', cost: '', life: 1, ok: (s, p) => s.pl[p].lib.length > 0, fx: (E, s, it) => { const P = s.pl[it.ctl]; if (P.lib.length) P.aside.push(P.lib.shift()); } }] });
  add('bones', 'Dig Them Up', 'aura', '1B', "Return a creature from any graveyard to play under your control. It gets -1/-0. If this leaves play, the creature dies.", { tgt: 'grave', bones: true });

  /* ---------- red ---------- */
  cr('emberwyrm', 'Ember Wyrm', '4RR', 5, 5, 'Dragon', 'Flying.\nR: +1/+0 until end of turn.', { kw: ['fly'], ab: [{ name: '+1/+0 this turn', cost: 'R', fx: (E, s, it) => { const m = E.perm(s, it.src); if (m) m.ep++; } }] });
  cr('sparkrunner', 'Spark Runner', 'RRR', 6, 1, 'Elemental', 'Tramples: extra damage goes through to the player.\nCan attack the turn it arrives.\nDies at end of turn.', { kw: ['trample', 'haste'], fades: true });
  add('skyfire', 'Skyfire', 'instant', 'R', '3 damage to any creature or player.', { tgt: 'any', bad: true, fx: (E, s, it) => E.hurt(s, it, it.tgt, 3) });
  add('burntoash', 'Burn to Ash', 'sorcery', 'XR', "X damage to any creature or player. A creature hit this way can't regenerate this turn, and if it would die this turn it is removed from the game instead.", { tgt: 'any', bad: true,
    fx: (E, s, it) => { const m = it.tgt.k === 'bf' && E.perm(s, it.tgt.i); if (m) m.ash = true; E.hurt(s, it, it.tgt, it.x); } });
  add('spinfate', 'Spin of Fate', 'sorcery', '2R', 'Both players discard their hands, then draw seven cards.', { fx: (E, s) => { for (const p of [s.active, 1 - s.active]) for (const c of s.pl[p].hand.slice()) E.discard(s, p, c); for (const p of [s.active, 1 - s.active]) E.draw(s, p, 7); } });
  add('backdraft', 'Door of Fire', 'instant', 'R', 'Counter a blue spell, or destroy a blue permanent.', { tgt: 'hate:U', bad: true, fx: (E, s, it) => (it.tgt.k === 'st' ? E.counter(s, it.tgt.i) : E.destroy(s, it.tgt.i)) });

  /* ---------- artifacts ---------- */
  const art = (id, name, cost, text, more) => add(id, name, 'artifact', cost, text, more);
  art('orchid', 'Midnight Orchid', '0', 'Tap, sacrifice: three mana of any one color.', { mana: 'WUBRG', amt: 3, once: true });
  art('palecharm', 'Pale Charm', '0', 'Tap: one white mana.', { mana: 'W', amt: 1 });
  art('bluecharm', 'Blue Charm', '0', 'Tap: one blue mana.', { mana: 'U', amt: 1 });
  art('blackcharm', 'Black Charm', '0', 'Tap: one black mana.', { mana: 'B', amt: 1 });
  art('redcharm', 'Red Charm', '0', 'Tap: one red mana.', { mana: 'R', amt: 1 });
  art('sunloop', 'Sun Loop', '1', 'Tap: two colorless mana.', { mana: 'C', amt: 2 });
  art('frostengine', 'Frost Engine', '4', '1, tap: tap an artifact, creature or land.', { ab: [{ name: 'Tap something', cost: '1', tap: true, tgt: 'tappable', bad: true, fx: (E, s, it) => E.tap(s, E.perm(s, it.tgt.i)) }] });
  art('doomdial', 'Doom Dial', '4', 'Arrives tapped.\n1, tap: destroy all artifacts, creatures and enchantments.', { slow: true, ab: [{ name: 'Destroy everything but lands', cost: '1', tap: true, fx: (E, s) => E.destroyAll(s, m => E.isCr(m) || E.isArt(m) || E.isEnch(m)) }] });
  cr('ironram', 'Iron Ram', '4', 5, 3, 'Machine', 'Artifact creature.\nMust attack every turn if it can.', { art: true, must: true });
  art('quiettower', 'Quiet Tower', '1', 'Your upkeep: gain 1 life for each card in your hand past four.', { upkeep: (E, s, m) => { if (s.active === m.ctl) E.gain(s, m.ctl, Math.max(0, s.pl[m.ctl].hand.length - 4)); } });
  art('thumbscrew', 'The Thumbscrew', '1', "Opponent's upkeep: 1 damage to them for each card short of three in their hand.", { upkeep: (E, s, m) => { if (s.active !== m.ctl) E.hurt(s, m, { k: 'pl', p: s.active }, Math.max(0, 3 - s.pl[s.active].hand.length)); } });
  art('irongrip', 'Iron Grip', '1', "Opponent's upkeep: 1 damage to them for each card past four in their hand.", { upkeep: (E, s, m) => { if (s.active !== m.ctl) E.hurt(s, m, { k: 'pl', p: s.active }, Math.max(0, s.pl[s.active].hand.length - 4)); } });
  art('ledger', 'Endless Ledger', '4', '4, tap: draw a card.', { ab: [{ name: 'Draw a card', cost: '4', tap: true, fx: (E, s, it) => E.draw(s, it.ctl, 1) }] });

  /* ---------- the rest of the lands ---------- */
  const plain = (id, name, text, more) => add(id, name, 'land', '', text, more); // no mana of its own
  const me = (E, s, it) => E.perm(s, it.src);
  const you = m => ({ k: 'pl', p: m.ctl });
  const mineNow = (s, m) => s.active === m.ctl;
  const fromLib = (E, s, p, f, more) => { const opts = s.pl[p].lib.filter(id => f(C[s.cards[id].d])); if (opts.length) E.ask(s, Object.assign({ p, zone: 'lib', opts, n: 1, min: 0 }, more)); else E.shuffle(s, s.pl[p].lib); };
  const regrow = (s, p, id) => { const P = s.pl[p]; P.gy.splice(P.gy.indexOf(id), 1); P.hand.push(id); };
  const kw = (m, k) => { if (!m.kwt.includes(k)) m.kwt.push(k); };
  const orLose = (cost, text) => (E, s, m) => { if (mineNow(s, m)) E.askPay(s, { p: m.ctl, cost, why: `Pay ${text} to keep ${m.d.name}?`, op: 'orlose', arg: m.i, who: m.i }); };
  const toll = (t, what) => (E, s, m) => E.ask(s, { p: m.ctl, zone: 'bf', opts: E.sacrificable(s, m.ctl, t, m.i).map(x => x.i), n: 1, min: 0, why: `Sacrifice a ${what}, or lose ${m.d.name}.`, op: 'toll', arg: m.i });
  const beforeDamage = s => !['damage', 'main2', 'end', 'cleanup'].includes(s.step);

  land('foundry', "Master's Foundry", 'C', 'Tap: three colorless mana. Only for casting artifacts.', { amt: 3, only: true });
  plain('market', 'Crooked Market', 'Tap: draw two cards, then discard three.', { ab: [{ name: 'Draw 2, discard 3', cost: '', tap: true, fx: (E, s, it) => { E.draw(s, it.ctl, 2); E.ask(s, { p: it.ctl, zone: 'hand', late: true, opts: [], n: 3, why: 'Crooked Market: discard three cards.', op: 'discard' }); } }] });
  plain('hedgemaze', 'The Endless Hedge', 'Tap: untap an attacking creature. It deals and takes no combat damage this turn.', { ab: [{ name: 'Lose an attacker', cost: '', tap: true, tgt: 'attacker', bad: true, ok: s => s.modern || beforeDamage(s), fx: (E, s, it) => { const m = E.perm(s, it.tgt.i); m.tapped = false; m.calm = true; } }] });
  plain('silentchapel', 'The Silent Chapel', "Legendary.\nEach player's upkeep: they pay 1 for each creature they control, or it is destroyed.", { legend: true,
    upkeep: (E, s) => { for (const x of E.mine(s, s.active).filter(E.isCr)) E.askPay(s, { p: s.active, cost: '1', why: `The Silent Chapel: pay 1, or ${x.d.name} is destroyed.`, op: 'ordestroy', arg: x.i, who: x.i }); } });
  land('highcourt', 'High Court', 'W', "Legendary.\nTap: one white mana.\nTap: return a legendary creature to its owner's hand.", { legend: true, ab: [{ name: 'Send a legend home', cost: '', tap: true, tgt: 'legcr', bad: true, fx: (E, s, it) => E.leave(s, E.perm(s, it.tgt.i), 'hand') }] });
  land('brasscity', 'City of Bright Brass', 'WUBRG', 'Tap: one mana of any color.\nWhenever it becomes tapped, it deals 1 damage to you.');
  land('giantspire', "Giant's Spire", 'C', "Tap: one colorless mana, or three if you control three Giant's Spires.", { amtf: (E, s, m) => (s.bf.filter(x => x.ctl === m.ctl && x.d.id === 'giantspire').length > 2 ? 3 : 1) });
  plain('meltingtrail', 'Melting Trail', 'Arrives tapped.\n1, tap: put a basic land from your library into play tapped. Melting Trail returns to your hand at the very end of the turn.', { slow: true, sweep: (E, s, m) => { if (m.melt) E.leave(s, m, 'hand'); },
    ab: [{ name: 'Find a basic land', cost: '1', tap: true, fx: (E, s, it) => { const m = me(E, s, it); if (m) m.melt = true; fromLib(E, s, it.ctl, d => d.basic, { why: 'Melting Trail: pick a basic land.', op: 'fetch', arg: true }); } }] });
  land('borderfort', 'Border Fort', 'W', 'Arrives: sacrifice a Meadow-type land, or lose Border Fort.\nTap: one white mana.\n1W, tap: make a 1/1 white Fort Soldier.', { arrive: toll('W', 'white land'), ab: [{ name: 'Make a soldier', cost: '1W', tap: true, fx: (E, s, it) => E.token(s, 'soldier', it.ctl) }] });
  land('blackreservoir', 'Black Reservoir', 'B', 'Arrives: sacrifice a Fen-type land, or lose Black Reservoir.\nTap: one black mana.\nTap, sacrifice a Fen-type land: four black mana.', { arrive: toll('B', 'black land'), ab: [{ name: 'Four black mana', cost: '', tap: true, sacT: 'B', now: true, fx: (E, s, it) => { s.pl[it.ctl].pool.B += 4; } }] });
  land('blackspring', 'Black Spring', 'CUB', 'Tap: one colorless mana.\nTap: one blue or one black mana, and 1 damage to you.', { pain: true });
  plain('bonevalley', 'Diamond Gulch', 'Tap, sacrifice a creature: gain life equal to its toughness.', { ab: [{ name: 'Trade a creature for life', cost: '', tap: true, sacT: 'creature', fx: (E, s, it) => E.gain(s, it.ctl, it.worth) }] });
  land('longsand', 'The Long Sand', 'C', 'Tap: one colorless mana.\nTap: 1 damage to an attacking creature. Only after combat damage.', { ab: [{ name: '1 damage to an attacker', cost: '', tap: true, tgt: 'attacker', bad: true, ok: s => s.step === 'damage' && !s.gap, fx: (E, s, it) => E.hurt(s, it, it.tgt, 1) }] });
  plain('icerift', 'Ice Rift', "Arrives: sacrifice another land, or lose Ice Rift.\nYou take no damage and your creatures can't attack.\nYour upkeep: pay 2 life, and 2 more each turn it stays, or lose it.", { arrive: toll('land', 'land'),
    upkeep: (E, s, m) => { if (mineNow(s, m)) { m.n++; E.askPay(s, { p: m.ctl, cost: '', life: 2 * m.n, why: `Pay ${2 * m.n} life to keep Ice Rift?`, op: 'orlose', arg: m.i, who: m.i }); } } });
  plain('slowriver', 'Slow River', 'Arrives tapped.\nTap, sacrifice: put a Shoal-type or Fen-type land from your library into play.', { slow: true, ab: [{ name: 'Find a blue or black land', cost: '', tap: true, sac: true, fx: (E, s, it) => fromLib(E, s, it.ctl, d => d.t === 'land' && /[UB]/.test(d.lt || ''), { why: 'Slow River: pick a land.', op: 'fetch' }) }] });
  plain('driftingisle', 'Drifting Isle', "Tap: a flier's strength becomes 0 until end of turn.", { ab: [{ name: 'Weaken a flier', cost: '', tap: true, tgt: 'flier', bad: true, fx: (E, s, it) => { E.perm(s, it.tgt.i).p0 = true; } }] });

  /* ---------- more white ---------- */
  const order = (id, name, c, pro, word) => cr(id, name, c + c, 2, 1, 'Knight', `Protection from ${word}.\n${c}: first strike until end of turn.\n${c}${c}: +1/+0 until end of turn.`, { pro,
    ab: [{ name: 'First strike this turn', cost: c, ok: (s, p, m) => !m.kwt.includes('first'), fx: (E, s, it) => { const m = me(E, s, it); if (m) kw(m, 'first'); } }, { name: '+1/+0 this turn', cost: c + c, fx: (E, s, it) => { const m = me(E, s, it); if (m) m.ep++; } }] });
  order('whitehand', 'Order of the White Hand', 'W', 'B', 'black');
  // Bands: attackers that band are blocked together, and their side shares out the damage they take.
  cr('bannerman', 'Young Bannerman', 'W', 1, 1, 'Soldier', 'Bands together.', { kw: ['band'] });
  cr('mesamare', 'Winged Mare', '1W', 1, 1, 'Horse', 'Flying. Bands together.', { kw: ['fly', 'band'] });
  cr('doorshield', 'Door Shield Guard', '1W', 0, 3, 'Soldier', 'Bands together.', { kw: ['band'] });
  cr('snowknight', 'Snow Knight', 'WW', 1, 1, 'Knight', 'Bands together.\n1W: +1/+0 until end of turn.\nWW: +0/+2 until end of turn.', { kw: ['band'],
    ab: [{ name: '+1/+0 this turn', cost: '1W', fx: (E, s, it) => { const m = me(E, s, it); if (m) m.ep++; } }, { name: '+0/+2 this turn', cost: 'WW', fx: (E, s, it) => { const m = me(E, s, it); if (m) m.et += 2; } }] });
  cr('frostrider', 'Frost Wing Rider', '2W', 1, 1, 'Knight', 'Flying. First strike. Bands together.', { kw: ['fly', 'first', 'band'] });
  cr('siegetusk', 'Siege Tusker', '3W', 2, 2, 'Elephant', 'Tramples. Bands together.', { kw: ['trample', 'band'] });
  cr('pikesquare', 'Pike Square', '4W', 2, 4, 'Soldier', 'Bands together.', { kw: ['band'] });
  cr('pinepack', 'Pine Pack', 'G', 1, 1, 'Wolf', 'Bands together.', { kw: ['band'] });
  art('pacthelm', 'Helm of Brothers', '1', '1, tap: a creature bands together until end of turn.', { ab: [{ name: 'Let a creature band', cost: '1', tap: true, tgt: 'creature', fx: (E, s, it) => kw(E.perm(s, it.tgt.i), 'band') }] });
  cr('streetpreacher', 'Wandering Preacher', '1WW', 1, 1, 'Cleric', 'Tap: your opponent picks one of their creatures. You control it for as long as the Preacher stays tapped.', { ab: [{ name: 'Convert a creature', cost: '', tap: true, ok: (s, p, m, E) => s.bf.some(x => x.ctl !== p && E.isCr(x)),
    fx: (E, s, it) => { const f = 1 - it.ctl; E.ask(s, { p: f, zone: 'bf', opts: E.mine(s, f).filter(E.isCr).map(x => x.i), n: 1, why: 'Wandering Preacher: which creature do you give up?', op: 'preach', arg: it.src }); } }] });
  cr('djinnbinder', 'Djinn Binder', '1W', 1, 1, 'Noble', 'Tap: destroy a Djinn or Efreet.', { ab: [{ name: 'Destroy a Djinn or Efreet', cost: '', tap: true, tgt: 'sub:Djinn,Efreet', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) }] });
  cr('relicdigger', 'Relic Digger', '1WW', 1, 1, 'Scholar', 'WW, tap: return an artifact card from your graveyard to your hand.', { ab: [{ name: 'Dig up an artifact', cost: 'WW', tap: true, tgt: 'mygyart', fx: (E, s, it) => regrow(s, it.ctl, it.tgt.id) }] });
  cr('goldenavatar', 'Golden Avatar', '3WWW', 6, 6, 'Avatar', '0: the next 1 damage dealt to it this turn goes to you instead.\n0: the same, for all damage this turn.\nWhen it dies, you lose half your life, rounded up.', { ab: [{ name: 'Take all its damage yourself', cost: '', ok: (s, p, m) => (m.redir || 0) < 100, fx: (E, s, it) => { const m = me(E, s, it); if (m) m.redir = 999; } }, { name: 'Take 1 of its damage yourself', cost: '', ok: (s, p, m) => (m.redir || 0) < 100, fx: (E, s, it) => { const m = me(E, s, it); if (m) m.redir = (m.redir || 0) + 1; } }],
    gone: (E, s, m, died) => { if (died) E.lose(s, m.ctl, Math.ceil(Math.max(0, s.pl[m.ctl].life) / 2)); } });
  add('landtithe', 'Land Tithe', 'enchant', 'W', 'Your upkeep: if your opponent controls more lands, you may take up to three basic lands from your library.', { upkeep: (E, s, m) => { const p = m.ctl; if (mineNow(s, m) && E.landsOf(s, 1 - p) > E.landsOf(s, p)) fromLib(E, s, p, d => d.basic, { n: Math.min(3, s.pl[p].lib.filter(id => C[s.cards[id].d].basic).length), why: 'Land Tithe: take up to three basic lands.', op: 'tutor' }); } });
  add('lifethread', 'Life Thread', 'aura', 'W', 'Whenever the creature this is on deals damage, you gain that much life.', { tgt: 'creature' });
  add('brightanswer', 'Bright Answer', 'instant', 'W', 'Find an artifact or enchantment in your library. Shuffle, then put it on top.', { fx: (E, s, it) => fromLib(E, s, it.ctl, d => d.t === 'artifact' || d.art || d.t === 'enchant' || d.t === 'aura', { why: 'Pick an artifact or enchantment.', op: 'totop' }) });
  add('banish', 'Banish the Raider', 'instant', '2W', "Remove an attacking creature that isn't white from the game. You gain life equal to its toughness.", { tgt: 'raider', bad: true, fx: (E, s, it) => { const m = E.perm(s, it.tgt.i), n = E.tou(s, m); E.leave(s, m, 'ex'); E.gain(s, it.ctl, n); } });
  add('greatcrusade', 'March of the Faithful', 'enchant', 'WWW', "Arrives: choose a color.\nWhite creatures get +2/+1.\nLose this when your opponent has nothing of that color in play. Tokens don't count.", { arrive: (E, s, m) => E.ask(s, { p: m.ctl, zone: 'color', opts: [...'WUBRG'], n: 1, why: 'March of the Faithful: choose a color your opponent has in play.', op: 'color', arg: m.i }),
    stat: (E, s, x, m) => (x.pick && E.isCr(m) && E.colOf(m).includes('W') ? [2, 1] : [0, 0]), keep: (E, s, m) => !m.pick || s.bf.some(x => x.ctl !== m.ctl && !s.cards[x.id].tok && E.colOf(x).includes(m.pick)) });
  add('fireward', 'Ward against Fire', 'enchant', '1W', '1: the next time a red source would damage you this turn, it does nothing.', { ab: [{ name: 'Ward off red damage', cost: '1', fx: (E, s, it) => { s.pl[it.ctl].ward++; } }] });
  add('thankoffering', 'Thankful Offering', 'instant', '1W', 'Destroy an artifact. You gain life equal to its cost.', { tgt: 'artifact', bad: true, fx: (E, s, it) => { const m = E.perm(s, it.tgt.i), n = E.cmc(m.d); E.destroy(s, m.i); E.gain(s, it.ctl, n); } });
  add('longditch', 'The Long Ditch', 'enchant', '2WW', "Creatures without flying can't attack.");

  /* ---------- more blue ---------- */
  add('borrowed', 'Borrowed Design', 'enchant', '1U', 'Arrives as a copy of any artifact in play.', { copy: 'art' });
  cr('manyfaced', 'Many-Faced One', '3UU', 0, 0, 'Shapeshifter', 'Arrives as a copy of any creature in play, but blue.\nYour upkeep: it may become a copy of another creature.', { copy: true });
  add('heldbreath', 'Held Breath', 'enchant', '1U', 'Nothing untaps at the start of a turn.\nYour upkeep: pay U or lose this.', { upkeep: orLose('U', 'U') });
  cr('hourwalker', 'Hourglass Walker', '2U', 0, 2, 'Elemental', "2UU, tap: return anything in play without an aura on it to its owner's hand.\nIf it attacks or blocks, after combat it is sacrificed and deals 5 damage to you.", { ab: [{ name: "Return something to its owner's hand", cost: '2UU', tap: true, tgt: 'loose', bad: true, fx: (E, s, it) => E.leave(s, E.perm(s, it.tgt.i), 'hand') }] });
  add('lookagain', 'Look Again', 'sorcery', 'XXU', 'Discard X cards, then take X cards back from your graveyard. This is removed from the game.', { vanish: true, ok: (s, p) => s.pl[p].hand.length > 1, fx: (E, s, it) => E.ask(s, { p: it.ctl, zone: 'hand', late: true, opts: [], n: it.x, why: 'Look Again: discard this many cards.', op: 'recall' }) });
  add('metalhome', 'Call the Metal Home', 'instant', '1U', 'Return every artifact a player owns to their hand.', { tgt: 'player', bad: true, fx: (E, s, it) => { for (const m of s.bf.filter(m => E.isArt(m) && s.cards[m.id].o === it.tgt.p)) E.leave(s, m, 'hand'); } });
  add('recast', 'Recast', 'sorcery', 'UU', 'Sacrifice an artifact. Find an artifact in your library and put it into play. If it costs more, pay the difference or it goes to your graveyard.', { sacT: 'artifact', fx: (E, s, it) => E.ask(s, { p: it.ctl, zone: 'lib', opts: s.pl[it.ctl].lib.filter(id => { const d = C[s.cards[id].d]; return d.t === 'artifact' || d.art; }), n: 1, min: 0, why: 'Recast: pick an artifact.', op: 'recast', arg: it.worth }) });
  add('drainwell', 'Drink the Well Dry', 'instant', 'XU', 'Counter a spell unless its caster pays X. If they do not, their lands are tapped and they lose their unspent mana.', { tgt: 'spell', bad: true, fx: (E, s, it) => { const o = s.stack.find(x => x.i === it.tgt.i); E.askPay(s, { p: o.ctl, cost: 'X', x: it.x, why: `Pay ${it.x}, or ${o.d.name} is countered.`, op: 'orcounter', arg: o.i, sink: true }); } });
  add('quietstudy', 'Quiet Study', 'instant', 'U', 'Find an instant or sorcery in your library. Shuffle, then put it on top.', { fx: (E, s, it) => fromLib(E, s, it.ctl, d => d.t === 'instant' || d.t === 'sorcery', { why: 'Pick an instant or sorcery.', op: 'totop' }) });
  add('ambush', 'Out of Nowhere', 'instant', '1U', 'Put a creature from your hand into play. Then pay its cost, less 2, or sacrifice it.', { fx: (E, s, it) => E.ask(s, { p: it.ctl, zone: 'hand', opts: s.pl[it.ctl].hand.filter(id => C[s.cards[id].d].t === 'creature'), n: 1, min: 0, why: 'Put a creature into play.', op: 'flash' }) });
  add('kindrefusal', 'Kind Refusal', 'instant', '1U', "Counter a spell. At the next turn's upkeep its caster may draw up to two cards and you draw one.", { tgt: 'spell', bad: true, fx: (E, s, it) => { const o = s.stack.find(x => x.i === it.tgt.i); E.counter(s, o.i); s.later.push({ op: 'draw', p: o.ctl, k: 2, n: 1, any: true, may: true }, { op: 'draw', p: it.ctl, k: 1, n: 1, any: true }); } });
  add('coldanswer', 'Cold Answer', 'instant', 'U', 'Counter a red spell, or destroy a red permanent.', { tgt: 'hate:R', bad: true, fx: C.quench.fx });
  cr('oldman', 'Old Man of the Tide', '1UU', 2, 3, 'Djinn', 'Tap: you control a creature with strength no higher than his, for as long as he stays tapped and that stays true.', { ab: [{ name: 'Charm a creature', cost: '', tap: true, tgt: 'weaker', bad: true, fx: (E, s, it) => { const m = me(E, s, it); if (m && m.tapped) E.hold(s, m, E.perm(s, it.tgt.i), 'old'); } }] });
  add('springtide', 'Spring Tide', 'instant', 'U', 'Until end of turn, every Shoal-type land tapped for mana gives one more blue mana.', { fx: (E, s) => { s.tide++; } });
  add('aircastle', 'Castle in the Air', 'enchant', '3U', 'Arrives: you gain 20 life. When it leaves play, you lose 20 life.\nYour upkeep: pay 2, and 2 more each turn it stays, or lose it.', { arrive: (E, s, m) => E.gain(s, m.ctl, 20), gone: (E, s, m) => E.lose(s, m.ctl, 20),
    upkeep: (E, s, m) => { if (mineNow(s, m)) { m.n++; E.askPay(s, { p: m.ctl, cost: 'X', x: 2 * m.n, why: `Pay ${2 * m.n} to keep Castle in the Air? Losing it costs you 20 life.`, op: 'orlose', arg: m.i, who: m.i }); } } });
  add('turnedsky', 'The Sky Turned Back', 'sorcery', '2U', 'Both players shuffle their hand and graveyard into their library, then draw seven cards. This is not shuffled in.', { fx: (E, s) => { for (const P of s.pl) { P.lib.push(...P.hand, ...P.gy); P.hand = []; P.gy = []; E.shuffle(s, P.lib); } for (const p of [s.active, 1 - s.active]) E.draw(s, p, 7); } });
  add('ironrefusal', 'Iron Refusal', 'instant', '3UU', 'Instead of its cost, you may pay 1 life and remove a blue card in your hand from the game.\nCounter a spell.', { pitch: 'U', tgt: 'spell', bad: true, fx: (E, s, it) => E.counter(s, it.tgt.i) });

  /* ---------- more black ---------- */
  cr('masterbelow', 'Master Below', '4BBB', 7, 7, 'Demon', 'Flying. Tramples.\nYour upkeep: sacrifice another creature. If you have none, it deals 7 damage to you.', { kw: ['fly', 'trample'], upkeep: (E, s, m) => { if (mineNow(s, m)) E.ask(s, { p: m.ctl, zone: 'bf', opts: E.sacrificable(s, m.ctl, 'creature', m.i).map(x => x.i), n: 1, why: 'Master Below demands a creature.', op: 'pit', arg: m.i }); } });
  order('blackhand', 'Order of the Black Hand', 'B', 'W', 'white');
  cr('fenstallion', 'Fen Stallion', '5B', 0, 0, 'Horse', 'Flying.\nIts strength and toughness equal the number of Fen-type lands you control.', { kw: ['fly'], dyn: (E, s, m) => { const n = E.landsOf(s, m.ctl, 'B'); return [n, n]; } });
  cr('shrinkqueen', 'The Belittling Queen', '1BB', 1, 1, 'Wizard', 'Tap: another creature becomes 0/2 until end of turn.', { ab: [{ name: 'Shrink a creature to 0/2', cost: '', tap: true, tgt: 'othercr', bad: true, fx: (E, s, it) => { E.perm(s, it.tgt.i).set = [0, 2]; } }] });
  cr('gravefeeder', 'Grave Feeder', '2B', 1, 1, 'Ghoul', 'End of each turn: it gets a +1/+1 counter for every creature that died that turn.', { end: (E, s, m) => { m.ctr += s.died; } });
  add('hungrydark', 'The Hungry Dark', 'enchant', '3B', "World.\nEach player's upkeep: a creature of theirs that isn't an artifact is destroyed. They choose which.", { world: true, upkeep: (E, s) => E.enq(s, { op: 'vigil', p: s.active }) });
  add('muffling', 'The Muffling', 'enchant', '3B', 'World.\nEvery spell is countered unless its caster pays 3.', { world: true });
  add('miserchains', 'Chains of the Miser', 'enchant', '1B', 'Except for the first card in your own draw step, a player who would draw must discard a card first. With no cards to discard, they lose the top card of their library instead of drawing.');
  add('nightreturn', 'Night of Return', 'sorcery', '2BB', 'Two of your upkeeps from now, every creature in both graveyards returns to play.', { vanish: true, fx: (E, s, it) => { s.later.push({ op: 'night', p: it.ctl, n: 2, id: it.id }); } });
  add('drinkdeep', 'Drink Deep', 'sorcery', 'X1B', "X must be paid with black mana.\nX damage to any creature or player. You gain that much life, but no more than the creature's toughness or the player's life.", { bx: true, tgt: 'any', bad: true, fx: (E, s, it) => { const t = it.tgt, cap = t.k === 'pl' ? s.pl[t.p].life : E.tou(s, E.perm(s, t.i)); E.gain(s, it.ctl, Math.min(cap, E.hurt(s, it, t, it.x))); } });
  add('rashbargain', 'Rash Bargain', 'instant', 'B', 'Name a card. Remove the top six cards of your library from the game, then keep turning cards over until you find it. Take it. The rest are removed too.', { ok: (s, p) => s.pl[p].lib.length > 6,
    fx: (E, s, it) => { const seen = new Set(), opts = s.pl[it.ctl].lib.filter(id => !seen.has(s.cards[id].d) && seen.add(s.cards[id].d)); if (opts.length) E.ask(s, { p: it.ctl, zone: 'lib', opts, n: 1, why: 'Rash Bargain: name a card. The more copies you have, the safer.', op: 'name' }); } });
  add('baddreams', 'Bad Dreams', 'enchant', 'BBB', 'Whenever your opponent draws a card, 1 damage to them.');
  add('borrowedvoice', 'Borrowed Voice', 'instant', 'BB', "Look at your opponent's hand and choose a card they can afford. They must play it now, and you pick its target.", { fx: (E, s, it) => { const f = 1 - it.ctl, F = s.pl[f];
    const opts = F.hand.filter(id => { const d = C[s.cards[id].d]; if (d.t === 'land') return !F.lands && s.active === f; return !d.sacT && (!d.ok || d.ok(s, f)) && (!d.multi || d.multi[0] < 2) && E.payment(s, f, d.cost, d.cost.includes('X') ? 1 : 0, E.how(d)) && (!d.tgt || E.targets(s, f, d.tgt, { col: d.col, aura: d.t === 'aura' }).length); });
    E.ask(s, { p: it.ctl, zone: 'look', opts, show: F.hand.slice(), n: 1, min: 0, why: opts.length ? 'Borrowed Voice: which card must they play?' : '', op: 'voice' }); } });
  add('spreadrot', 'The Grey Rot', 'instant', '3BB', 'Instead of its cost, you may pay 1 life and remove a black card in your hand from the game.\nPut two -2/-1 counters on one creature, or one on each of two.', { pitch: 'B', tgt: 'creature', bad: true, multi: [1, 2], fx: (E, s, it) => { const n = 2 / it.tgts.length; for (const t of it.tgts) { const m = E.perm(s, t.i); m.cp -= 2 * n; m.ct -= n; } } });
  add('onemorenight', 'One More Night', 'instant', '1B', 'Return the top creature of your graveyard to play. It can attack at once. It is removed from the game at end of turn.', { ok: (s, p) => s.pl[p].gy.some(id => C[s.cards[id].d].t === 'creature'), fx: (E, s, it) => { const P = s.pl[it.ctl], id = P.gy.slice().reverse().find(id => C[s.cards[id].d].t === 'creature'); if (id === undefined) return; P.gy.splice(P.gy.indexOf(id), 1); E.enter(s, id, it.ctl, { kwt: ['haste'], brief: true }); } });
  add('sickness', 'The Sickness', 'enchant', '2BB', 'B: 1 damage to every creature and both players.\nEnd of turn: lose this if no creature is in play.', { ab: [{ name: '1 damage to everyone', cost: 'B', fx: (E, s, it) => { for (const m of s.bf.filter(E.isCr)) E.hurt(s, it, { k: 'bf', i: m.i }, 1); for (const p of [0, 1]) E.hurt(s, it, { k: 'pl', p }, 1); } }], end: (E, s, m) => { if (!s.bf.some(E.isCr)) E.leave(s, m, 'gy'); } });
  add('twourns', 'Two Urns', 'sorcery', '1BB', "Remove two creatures that aren't artifacts from the game. 5 damage to you.", { tgt: 'plaincr', bad: true, multi: [2, 2], fx: (E, s, it) => { for (const t of it.tgts) { const m = E.perm(s, t.i); if (m) E.leave(s, m, 'ex'); } E.hurt(s, it, { k: 'pl', p: it.ctl }, 5); } });
  add('blackmoon', 'Black Moon', 'enchant', '1B', 'Black creatures get +1/+1, whoever controls them.', { stat: (E, s, x, m) => (E.isCr(m) && E.colOf(m).includes('B') ? [1, 1] : [0, 0]) });
  add('wickedvigor', 'Wicked Vigor', 'aura', 'B', 'The creature this is on gets +2/+1.', { tgt: 'creature', pic: 'masterbelow', stat: (E, s, x, m) => (x.on === m.i ? [2, 1] : [0, 0]) });

  /* ---------- more red ---------- */
  cr('groveape', 'Grove Ape', 'R', 1, 1, 'Ape', 'Gets +1/+2 while you control a Grove-type land.', { dyn: (E, s, m) => (E.landsOf(s, m.ctl, 'G') ? [2, 3] : [1, 1]) });
  cr('goblinchief', 'Goblin Chief', '1RR', 2, 2, 'Goblin', "Arrives with two 1/1 Goblins.\nOther Goblins get +1/+1 and can't be blocked by a player who controls a Crag-type land.", { arrive: (E, s, m) => { E.token(s, 'goblin', m.ctl); E.token(s, 'goblin', m.ctl); }, stat: (E, s, x, m) => (m !== x && E.isCr(m) && m.d.sub === 'Goblin' ? [1, 1] : [0, 0]) });
  const zap = (id, name, t, cost, n, text, more) => add(id, name, t, cost, text, Object.assign({ tgt: 'any', bad: true, fx: (E, s, it) => E.hurt(s, it, it.tgt, n) }, more));
  zap('leapingfire', 'Leaping Fire', 'sorcery', 'R', 3, '3 damage to any creature or player. Whoever was hit may pay RR to send a copy somewhere else.', { fx: (E, s, it) => { const p = it.tgt.k === 'pl' ? it.tgt.p : E.perm(s, it.tgt.i).ctl; E.hurt(s, it, it.tgt, 3); E.askPay(s, { p, cost: 'RR', why: 'Leaping Fire: pay RR to send a copy at something else?', op: 'leap' }); } });
  zap('throwgoblin', 'Throw the Goblin', 'sorcery', 'R', 5, 'Sacrifice a Goblin. 5 damage to any creature or player.', { sacT: 'goblin' });
  zap('scald', 'Cinder Touch', 'instant', '1R', 3, "3 damage to any creature or player. A creature hit this way can't regenerate this turn.", { fx: (E, s, it) => { const m = it.tgt.k === 'bf' && E.perm(s, it.tgt.i); if (m) m.noregen = true; E.hurt(s, it, it.tgt, 3); } });
  zap('forgehammer', 'Hammer of the Mountain God', 'sorcery', '1RR', 3, '3 damage to any creature or player.\n2RRR in your upkeep: return this from your graveyard to your hand.', { back: '2RRR' });
  zap('wildburst', 'Wildfire Burst', 'sorcery', 'XR', 0, 'X damage split evenly among any number of creatures and players, rounded down. Each target after the first costs 1 more.', { multi: [1, 9], per: 1, fx: (E, s, it) => { const n = Math.floor(it.x / it.tgts.length); for (const t of it.tgts) E.hurt(s, it, t, n); } });
  add('redmoon', 'Red Moon', 'enchant', '2R', 'Every land that is not basic is a Crag: it taps for red and does nothing else.');
  add('hotanswer', 'Hot Answer', 'instant', 'R', 'Counter a blue spell, or destroy a blue permanent.', { tgt: 'hate:U', bad: true, fx: C.backdraft.fx });
  add('splitflame', 'Split Flame', 'instant', 'RR', 'Copy an instant or sorcery that is waiting to happen. You choose a new target for the copy.', { tgt: 'quickslow', fx: (E, s, it) => { const o = s.stack.find(x => x.i === it.tgt.i), d = o.d, arg = { d: d.id, x: o.x, worth: o.worth, tgts: !!o.tgts, id: null };
    if (d.tgt) E.enq(s, { op: 'ask', ask: { type: 'aim', p: it.ctl, targets: E.targets(s, it.ctl, d.tgt, { col: 'R' }).filter(t => !(t.k === 'st' && t.i === it.i)), bad: !!d.bad, why: `Split Flame: aim your copy of ${d.name}.`, op: 'split', arg } });
    else s.stack.push({ i: s.next++, sp: true, id: null, d, ctl: it.ctl, x: o.x, worth: o.worth, tgt: null, col: 'R' }); } });
  add('ruststorm', 'Rust Storm', 'sorcery', '2RR', "Destroy all artifacts. They can't regenerate.", { fx: (E, s) => E.destroyAll(s, E.isArt, true) });
  add('rockrain', 'Rain of Boulders', 'sorcery', '2R', 'Destroy a land.', { tgt: 'land', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) });
  add('glacierbreak', 'Glacier Break', 'sorcery', '4RR', "Destroy all artifacts, creatures and lands. They can't regenerate.", { fx: (E, s) => E.destroyAll(s, m => E.isArt(m) || E.isCr(m) || E.isLand(m), true) });
  add('sackcity', 'Sack the City', 'sorcery', '1RR', "Destroy an artifact or land. It can't regenerate.", { tgt: 'artland', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i, true) });
  const sweep = (id, name, cost, text, f) => add(id, name, 'sorcery', cost, text, { fx: (E, s, it) => { for (const m of s.bf.filter(m => E.isCr(m) && f(E, s, m))) E.hurt(s, it, { k: 'bf', i: m.i }, it.x); for (const p of [0, 1]) E.hurt(s, it, { k: 'pl', p }, it.x); } });
  sweep('groundshaker', 'Ground Shaker', 'XR', 'X damage to every creature without flying and to both players.', (E, s, m) => !E.has(s, m, 'fly'));
  add('manaflood', 'Brimming Lands', 'enchant', '2R', 'Whenever anyone taps a land for mana, it gives one more of the same color.');

  /* ---------- green ---------- */
  cr('brightfinch', 'Bright Finch', 'G', 0, 1, 'Bird', 'Flying.\nTap: one mana of any color.', { kw: ['fly'], mana: 'WUBRG', amt: 1 });
  cr('woodelf', 'Wood Elf', 'G', 1, 1, 'Elf', 'Tap: one green mana.', { mana: 'G', amt: 1 });
  cr('forestheart', 'Heart of the Forest', '2GGGG', 8, 8, 'Elemental', 'Tramples.\nYour upkeep: pay GGGG or it deals 8 damage to you.', { kw: ['trample'], upkeep: (E, s, m) => { if (mineNow(s, m)) E.askPay(s, { p: m.ctl, cost: 'GGGG', why: 'Heart of the Forest: pay GGGG, or take 8 damage.', op: 'orhurt', arg: m.i, n: 8 }); } });
  cr('greendjinn', 'Green Djinn', '3G', 4, 5, 'Djinn', "Your upkeep: one of your opponent's creatures can't be blocked by a player with a Grove-type land until your next upkeep.", { upkeep: (E, s, m) => { if (mineNow(s, m)) E.ask(s, { p: m.ctl, zone: 'bf', opts: E.mine(s, 1 - m.ctl).filter(x => E.isCr(x) && !E.has(s, x, 'shroud')).map(x => x.i), n: 1, why: 'Green Djinn: which enemy creature slips past Groves?', op: 'greenwalk' }); } });
  cr('greatworm', 'Great Green Worm', '4GG', 6, 4, 'Worm', '');
  cr('stonegazer', 'Stone Gazer', '3GG', 2, 4, 'Lizard', 'Anything it fights in combat is destroyed after combat.', { stone: true });
  cr('stonerooster', 'Stone Rooster', '3GG', 2, 4, 'Beast', 'Flying.\nAnything it fights in combat is destroyed after combat.', { kw: ['fly'], stone: true });
  cr('oldwillow', 'Old Mother Willow', '4GG', 4, 4, 'Treefolk', "Legendary.\nCan't be the target of anything.\nG: you may target her until end of turn.", { legend: true, kw: ['shroud'], ab: [{ name: 'Let yourself target her', cost: 'G', ok: (s, p, m) => !m.open, fx: (E, s, it) => { const m = me(E, s, it); if (m) m.open = true; } }] });
  cr('poisonbeetle', 'Poison Beetle', '4G', 6, 1, 'Insect', "Can't be the target of anything.", { kw: ['shroud'] });
  cr('forestguide', 'Forest Guide', '2G', 2, 2, 'Spirit', 'From your hand: remove it from the game for one green mana.', { guide: true });
  add('redrage', 'Red Rage', 'instant', 'G', "Double a creature's strength until end of turn. It tramples. If it attacked, it dies at end of turn. Not after combat damage.", { tgt: 'creature', ok: beforeDamage, fx: (E, s, it) => { const m = E.perm(s, it.tgt.i); m.ep += Math.max(0, E.pow(s, m)); kw(m, 'trample'); m.rage = true; } });
  add('secondspring', 'Second Spring', 'sorcery', '1G', 'Take any card back from your graveyard.', { tgt: 'mygy', fx: (E, s, it) => regrow(s, it.ctl, it.tgt.id) });
  add('whisperingshelves', 'Whispering Shelves', 'enchant', '1G', 'Your draw step: you may draw two extra cards. If you do, put two cards you drew this turn back on top, or pay 4 life for each one you keep.');
  add('suddengrowth', 'Sudden Growth', 'instant', 'G', 'A creature gets +3/+3 until end of turn.', { tgt: 'creature', fx: (E, s, it) => { const m = E.perm(s, it.tgt.i); m.ep += 3; m.et += 3; } });
  add('everybodyin', 'Everybody In', 'sorcery', '2GG', 'Players take turns putting a land, creature, artifact or enchantment from their hand into play for free, until neither wants to.', { fx: (E, s, it) => E.enq(s, { op: 'trail', p: it.ctl, no: 0 }) });
  add('openroad', 'The Open Road', 'enchant', 'G', 'World.\nEvery creature can attack the turn it arrives.', { world: true });
  sweep('greatwind', 'The Great Wind', 'XG', 'X damage to every flier and to both players.', (E, s, m) => E.has(s, m, 'fly'));
  add('breakneck', 'Breakneck Growth', 'enchant', 'G', 'You may play any number of lands each turn. Each one after the first deals 1 damage to you.');
  add('beastcall', 'Calling the Beasts', 'instant', 'G', 'Find a creature in your library. Shuffle, then put it on top.', { fx: (E, s, it) => fromLib(E, s, it.ctl, d => d.t === 'creature', { why: 'Pick a creature.', op: 'totop' }) });
  add('openvein', 'Open Vein', 'sorcery', 'GG', 'Until end of turn you may turn life into colorless mana, one for one.', { fx: (E, s, it) => { s.pl[it.ctl].bleed = true; } });

  /* ---------- more artifacts ---------- */
  art('greencharm', 'Green Charm', '0', 'Tap: one green mana.', { mana: 'G', amt: 1 });
  art('debtengine', 'Debt Engine', '1', "Tap: three colorless mana.\nDoesn't untap by itself. Your upkeep, if tapped: pay 4 to untap it, or it deals 1 damage to you.", { mana: 'C', amt: 3, stay: true, awake: true, upkeep: (E, s, m) => { if (mineNow(s, m) && m.tapped) E.askPay(s, { p: m.ctl, cost: '4', why: 'Debt Engine: pay 4 to untap it? Otherwise it deals 1 damage to you.', op: 'vault', arg: m.i, who: m.i }); } });
  art('tumblingmoon', 'Tumbling Moon', '2', '1, tap: drop it on anything in play. That is destroyed, and whatever sits on each side of it has an even chance of being destroyed too. Then Tumbling Moon is destroyed.', { ab: [{ name: 'Drop the moon', cost: '1', tap: true, tgt: 'anyperm', bad: true, fx: (E, s, it) => {
    const t = E.perm(s, it.tgt.i), row = s.bf.filter(m => m.ctl === t.ctl && E.isLand(m) === E.isLand(t) && m.i !== it.src), k = row.indexOf(t), hit = [t.i];
    for (const n of [row[k - 1], row[k + 1]]) if (n && E.rand(s, 2)) hit.push(n.i);
    for (const i of hit) E.destroy(s, i); E.destroy(s, it.src); } }] });
  art('ashenorb', 'Ashen Orb', '0', 'Sacrifice a land: gain 2 life.', { ab: [{ name: 'Burn a land for 2 life', cost: '', sacT: 'land', fx: (E, s, it) => E.gain(s, it.ctl, 2) }] });
  art('endlesswell', 'Endless Well', '2', 'Everyone draws one extra card in their draw step.');
  art('winterstone', 'Winter Stone', '2', 'Players untap only one land at the start of their turn.');
  cr('claywalker', 'Clay Walker', '4', 4, 4, 'Machine', 'Artifact creature.\nWhen it dies, you get four colorless mana.', { art: true, gone: (E, s, m, died) => { if (died) s.pl[m.ctl].pool.C += 4; } });
  cr('tripod', 'Tripod Engine', '6', 1, 1, 'Machine', 'Artifact creature.\nArrives with three +1/+1 counters.\nRemove a counter: 1 damage to any creature or player.', { art: true, ctr: 3, ab: [{ name: 'Fire a counter', cost: '', use: 'ctr', tgt: 'any', bad: true, fx: (E, s, it) => E.hurt(s, it, it.tgt, 1) }] });
  cr('sleepinggiant', 'Sleeping Giant', '9', 9, 9, 'Machine', "Artifact creature. Tramples.\nDoesn't untap by itself.\n9 in your upkeep: untap it.", { art: true, kw: ['trample'], stay: true, ab: [{ name: 'Wake it up', cost: '9', ok: (s, p, m) => m.tapped && s.step === 'upkeep' && s.active === p, fx: (E, s, it) => { const m = me(E, s, it); if (m) m.tapped = false; } }] });
  art('candlerack', 'Candle Rack', '1', 'X, tap: untap X lands.', { ab: [{ name: 'Untap lands, 1 each', cost: '', tap: true, tgt: 'land', multi: [1, 20], per: 0, fx: (E, s, it) => { for (const t of it.tgts) E.perm(s, t.i).tapped = false; } }] });
  art('foolshood', "Fool's Hood", '4', "2, tap, sacrifice: look through a player's library and remove three cards from the game.", { ab: [{ name: 'Remove three cards from a library', cost: '2', tap: true, sac: true, tgt: 'player', bad: true, fx: (E, s, it) => { const l = s.pl[it.tgt.p].lib; if (l.length) E.ask(s, { p: it.ctl, zone: 'look', opts: l.slice(), n: Math.min(3, l.length), why: "Fool's Hood: pick three cards to remove.", op: 'exlib', arg: it.tgt.p }); } }] });
  art('crackeddiamond', 'Cracked Diamond', '0', 'Sacrifice, discard your hand: three mana of any one color.', { mana: 'WUBRG', amt: 3, once: true, dump: true });
  art('barbedquiver', 'Barbed Quiver', '4', 'Arrives with three arrows. Your upkeep: lose it if none are left.\nTap, use an arrow: put a -1/-1 counter on a creature.', { n: 3, awake: true, upkeep: (E, s, m) => { if (mineNow(s, m) && m.n < 1) E.leave(s, m, 'gy'); }, ab: [{ name: 'Shoot an arrow: -1/-1', cost: '', tap: true, use: 'n', tgt: 'creature', bad: true, fx: (E, s, it) => { E.perm(s, it.tgt.i).ctr--; } }] });
  art('forgetmill', 'Mill of Forgetting', '2', '2, tap: a player loses the top two cards of their library.', { ab: [{ name: 'Grind two cards', cost: '2', tap: true, tgt: 'player', bad: true, fx: (E, s, it) => E.mill(s, it.tgt.p, 2) }] });
  art('lookingglass', 'The Other Side', '6', 'Tap, sacrifice in your upkeep: trade life totals with your opponent.', { ab: [{ name: 'Trade life totals', cost: '', tap: true, sac: true, ok: (s, p) => s.step === 'upkeep' && s.active === p, fx: (E, s) => { const [a, b] = s.pl; [a.life, b.life] = [b.life, a.life]; } }] });
  art('smokemask', 'Mask of Smoke', '2', 'X, in your main phase: put a creature that costs X or less from your hand into play face down as a 2/2. It turns face up when it is tapped, blocks, or takes or deals damage. It does not "arrive" when it turns.', { ab: [{ name: 'Play a creature face down', cost: 'X', ok: (s, p) => s.active === p && !s.stack.length && (s.step === 'main1' || s.step === 'main2') && s.pl[p].hand.some(id => C[s.cards[id].d].t === 'creature'),
    fx: (E, s, it) => E.ask(s, { p: it.ctl, zone: 'hand', opts: s.pl[it.ctl].hand.filter(id => { const d = C[s.cards[id].d]; return d.t === 'creature' && E.cmc(d) <= it.x; }), n: 1, min: 0, why: 'Mask of Smoke: which creature goes face down?', op: 'mask' }) }] });
  cr('dreadengine', 'Dread Engine', '1', 12, 12, 'Machine', 'Artifact creature. Tramples.\nArrives: sacrifice creatures with 12 or more total strength, or lose it.', { art: true, kw: ['trample'], arrive: (E, s, m) => { const o = E.sacrificable(s, m.ctl, 'creature', m.i).map(x => x.i); E.ask(s, { p: m.ctl, zone: 'bf', opts: o, n: o.length, min: 0, why: 'Dread Engine: sacrifice 12 total strength, or lose it.', op: 'feed12', arg: m.i }); } });

  /* ---------- legends and other many-colored cards ---------- */
  const lord = (id, name, cost, p, th, sub, text, more) => cr(id, name, cost, p, th, sub, 'Legendary.\n' + text, Object.assign({ legend: true }, more));
  lord('oldking', 'The Old Serpent King', '2UUBBRR', 7, 7, 'Dragon', 'Flying.\nYour upkeep: pay UBR or lose him.\nWhen he damages your opponent, they discard their hand.', { kw: ['fly'], upkeep: orLose('UBR', 'UBR'), hits: (E, s, m, p) => { if (p !== m.ctl) for (const id of s.pl[p].hand.slice()) E.discard(s, p, id); } });
  lord('swampregent', 'Swamp Regent', '2UBR', 5, 5, 'Demon', "Can't be blocked by a player with a Fen-type land.\nWhenever anyone casts a black spell, you gain 1 life.", { walk: 'B' });
  lord('quietabbot', 'The Quiet Abbot', 'WUG', 2, 2, 'Cleric', 'WUG, tap: no combat damage is dealt this turn.', { ab: [{ name: 'Stop all combat damage', cost: 'WUG', tap: true, ok: s => !s.peace && beforeDamage(s), fx: (E, s) => { s.peace = true; } }] });
  lord('runedragon', 'The Rune Dragon', '2WWUUBB', 7, 7, 'Dragon', 'Flying.\nGets +2/+2 for each blocker after the first.\nYour upkeep: pay WUB or lose it.', { kw: ['fly'], rampage: 2, upkeep: orLose('WUB', 'WUB') });
  lord('courtdragon', 'Dragon of the Court', '2WWUUGG', 7, 7, 'Dragon', "Flying.\nYour untapped creatures that aren't attacking get +0/+2.\nW: +0/+1 until end of turn.\nYour upkeep: pay WUG or lose it.", { kw: ['fly'], upkeep: orLose('WUG', 'WUG'), stat: (E, s, x, m) => (E.isCr(m) && m.ctl === x.ctl && !m.tapped && !s.atk.includes(m.i) ? [0, 2] : [0, 0]), ab: [{ name: '+0/+1 this turn', cost: 'W', fx: (E, s, it) => { const m = me(E, s, it); if (m) m.et++; } }] });
  lord('plainsdragon', 'Dragon of the Plains', '2WWRRGG', 7, 7, 'Dragon', 'Flying. Tramples.\nYour upkeep: pay WRG or lose it.', { kw: ['fly', 'trample'], upkeep: orLose('WRG', 'WRG') });
  const puff = c => ({ name: `+1/+0 (${c})`, cost: c, fx: (E, s, it) => { const m = me(E, s, it); if (m) m.ep++; } });
  lord('fangdragon', 'The Fanged Tyrant', '2BBRRGG', 7, 7, 'Dragon', 'Flying.\nB, R or G: +1/+0 until end of turn.\nYour upkeep: pay BRG or lose it.', { kw: ['fly'], upkeep: orLose('BRG', 'BRG'), ab: [puff('B'), puff('R'), puff('G')] });
  lord('blacksword', 'Black Blade Bearer', '2WUUB', 0, 0, 'Warrior', 'His strength and toughness equal the number of lands you control.', { dyn: (E, s, m) => { const n = E.landsOf(s, m.ctl); return [n, n]; } });
  lord('dreamkeeper', 'Keeper of Seven Dreams', '4WU', 4, 1, 'Monk', 'Arrives with seven dreams. Your upkeep, if he started the turn untapped: gain one back, up to seven.\nSpend a dream: one colorless mana.\nSpend a dream: prevent the next 1 damage to him this turn.', { n: 7, upkeep: (E, s, m) => { if (mineNow(s, m) && m.rested && m.n < 7) m.n++; },
    ab: [{ name: 'Dream of one mana', cost: '', use: 'n', now: true, fx: (E, s, it) => { s.pl[it.ctl].pool.C++; } }, { name: 'Prevent 1 damage to him', cost: '', use: 'n', fx: (E, s, it) => { const m = me(E, s, it); if (m) m.shield = (m.shield || 0) + 1; } }] });
  lord('umberronin', 'The Umber Ronin', 'UBR', 3, 3, 'Warrior', "Auras can't be put on him.\nUBBR, tap: destroy a tapped or blocking creature.", { noaura: true, ab: [{ name: 'Cut down a tapped or blocking creature', cost: 'UBBR', tap: true, tgt: 'tapblock', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) }] });
  lord('twinbrothers', 'The Twin Brother', '4RG', 3, 4, 'Warrior', 'Arrives with his twin, another 3/4. If either leaves play, so does the other.', { arrive: (E, s, m) => { const t = E.token(s, 'twin', m.ctl); t.pair = m.i; m.pair = t.i; } });
  lord('captivequeen', 'The Captive Queen', 'WUB', 1, 1, 'Noble', "Doesn't untap by herself.\nTap: you control another creature for as long as you control her. If she leaves or untaps, it is destroyed.", { stay: true, ab: [{ name: 'Take a creature captive', cost: '', tap: true, tgt: 'othercr', bad: true, fx: (E, s, it) => { const m = me(E, s, it); if (m && m.tapped) E.hold(s, m, E.perm(s, it.tgt.i), 'queen'); } }] });
  lord('kindhippo', 'The Generous Hippo', '1WUG', 4, 4, 'Hippo', "G: tramples this turn, and your opponent gets a 1/1 Small Hippo.\nW: flies this turn, and your opponent gains 2 life.\nU: return it to its owner's hand, and your opponent may draw a card.", { ab: [
    { name: 'Trample', cost: 'G', ok: (s, p, m) => !m.kwt.includes('trample'), fx: (E, s, it) => { const m = me(E, s, it); if (m) kw(m, 'trample'); E.token(s, 'smallhippo', 1 - it.ctl); } },
    { name: 'Fly', cost: 'W', ok: (s, p, m) => !m.kwt.includes('fly'), fx: (E, s, it) => { const m = me(E, s, it); if (m) kw(m, 'fly'); E.gain(s, 1 - it.ctl, 2); } },
    { name: 'Return to hand', cost: 'U', fx: (E, s, it) => { const m = me(E, s, it); if (m) E.leave(s, m, 'hand'); E.askPay(s, { p: 1 - it.ctl, cost: '', why: 'The Generous Hippo: draw a card?', op: 'maydraw' }); } }] });
  lord('firstbaron', 'The First Baron', '5BBB', 5, 5, 'Vampire', 'Flying.\nWhenever a creature it damaged this turn dies, it gets two +1/+1 counters.\nTap: another Vampire survives the next time it would be destroyed this turn.', { kw: ['fly'], feeds: 2, ab: [{ name: 'Shield another Vampire', cost: '', tap: true, tgt: 'sub:Vampire', fx: (E, s, it) => { const m = E.perm(s, it.tgt.i); m.regen = (m.regen || 0) + 1; } }] });
  add('stormjar', 'Storm in a Jar', 'enchant', '1RG', '2, discard a card at random: 2 damage to any creature or player.', { ab: [{ name: '2 damage', cost: '2', dis: true, tgt: 'any', bad: true, fx: (E, s, it) => E.hurt(s, it, it.tgt, 2) }] });
  add('deepreading', 'Deep Reading', 'instant', 'UB', 'Look at your top five cards. Pay 1 life to put them on the bottom and see five more, as often as you like. Then shuffle the rest and put your five on top in any order.', { fx: (E, s, it) => E.enq(s, { op: 'deep', p: it.ctl }) });

  /* ---------- made by other cards; never in a deck ---------- */
  cr('soldier', 'Fort Soldier', '', 1, 1, 'Soldier', '', { token: true, tint: 'W' });
  cr('goblin', 'Junk Goblin', '', 1, 1, 'Goblin', '', { token: true, tint: 'R', pic: 'throwgoblin' });
  cr('smallhippo', 'Small Hippo', '', 1, 1, 'Hippo', '', { token: true, tint: 'G' });
  cr('twin', 'The Other Twin', '', 3, 4, 'Warrior', '', { token: true, tint: 'RG', pic: 'twinbrothers' });
  cr('masked', 'Masked Stranger', '', 2, 2, '', 'A creature hidden by the Mask of Smoke.', { token: true, pic: 'smokemask' });

  for (const d of Object.values(C)) d.col = [...'WUBRG'].filter(c => d.t !== 'land' && d.cost.includes(c)).join('') || d.tint || '';

  const DECKS = {
    tide: { name: 'Dawn & Tide', cols: 'WU', blurb: 'Fliers, answers and card draw', list: {
      meadow: 7, shoal: 7, saltmeadow: 4, forge: 2, archive: 1, quarry: 1,
      pridecub: 1, oathknight: 2, stormkite: 1, duneefreet: 1, dawnwarden: 2, deepdjinn: 2, mirrortwin: 1,
      disarm: 1, unmake: 1, dayofruin: 1, scorchedmap: 1, banner: 1, scales: 1,
      stolenhour: 1, floodthought: 1, insight: 1, puppet: 1, unspeak: 1, siphon: 1, quench: 1, mindspike: 1,
      palecharm: 1, bluecharm: 1, orchid: 1, sunloop: 1, frostengine: 1, ledger: 1, quiettower: 1, fireward: 1, thankoffering: 1, metalhome: 1, endlesswell: 1, aircastle: 1, springtide: 1, coldanswer: 1 } },
    ember: { name: 'Grave & Ember', cols: 'BR', blurb: 'Fast threats, discard and fire', list: {
      fen: 9, crag: 8, cinderfen: 4, quarry: 1, forge: 1,
      mindwraith: 3, cryptbaron: 2, graveknight: 2, sandtyrant: 1, courtknife: 1, emberwyrm: 1, sparkrunner: 2,
      bargain: 2, choir: 1, swallowed: 1, dread: 1, counsel: 1, emptymind: 1, pact: 1, bones: 1,
      skyfire: 2, burntoash: 1, spinfate: 1, backdraft: 1,
      blackcharm: 1, redcharm: 1, sunloop: 1, ironram: 1, thumbscrew: 2, irongrip: 1, doomdial: 1, redmoon: 1, muffling: 1, hungrydark: 1 } },
    wild: { name: 'Fang & Flame', cols: 'RG', blurb: 'Big creatures and burn', list: {
      grove: 8, crag: 8, burntgrove: 4, hedgemaze: 1, longsand: 1,
      woodelf: 3, brightfinch: 1, groveape: 2, greendjinn: 2, forestheart: 1, greatworm: 1, stonegazer: 1, stonerooster: 1, oldwillow: 1, poisonbeetle: 1, forestguide: 1, goblinchief: 2, twinbrothers: 1,
      redrage: 1, suddengrowth: 2, secondspring: 1, leapingfire: 2, wildburst: 1, throwgoblin: 1, scald: 1, whisperingshelves: 1, stormjar: 1, greatwind: 1, beastcall: 1, openroad: 1, openvein: 1,
      greencharm: 1, redcharm: 1, manaflood: 1, icerift: 1, silentchapel: 1 } },
    order: { name: 'Oath & Ash', cols: 'WB', blurb: 'Rival knights and dark bargains', list: {
      meadow: 8, fen: 8, bonemeadow: 4, borderfort: 1, blackreservoir: 1, bonevalley: 1,
      whitehand: 2, blackhand: 2, oathknight: 1, graveknight: 1, streetpreacher: 1, djinnbinder: 1, relicdigger: 1, goldenavatar: 1, masterbelow: 1, fenstallion: 1, shrinkqueen: 1, gravefeeder: 1, firstbaron: 1,
      landtithe: 1, lifethread: 1, brightanswer: 1, banish: 1, greatcrusade: 1, longditch: 1, disarm: 2,
      drinkdeep: 1, spreadrot: 1, onemorenight: 1, sickness: 1, twourns: 1, blackmoon: 1, nightreturn: 1, dread: 1,
      ashenorb: 1, palecharm: 1, blackcharm: 1, dawnwarden: 2, mindwraith: 1 } },
    deep: { name: 'Deep Water', cols: 'UB', blurb: 'Refusals, theft and slow dread', list: {
      shoal: 8, fen: 6, drownedfen: 4, blackspring: 1, slowriver: 1, driftingisle: 1,
      oldman: 1, hourwalker: 1, manyfaced: 1, mindwraith: 3, duneefreet: 2, deepdjinn: 3, cryptbaron: 3,
      heldbreath: 1, miserchains: 1, baddreams: 1, borrowedvoice: 1, rashbargain: 1, lookagain: 1, drainwell: 1, quietstudy: 1, ambush: 1, kindrefusal: 1, deepreading: 1,
      turnedsky: 1, ironrefusal: 1, eldermemory: 1, counsel: 1, dread: 3, forgetmill: 1, blackcharm: 1, sandtyrant: 4, sunloop: 1 } },
    brass: { name: 'Brass & Storm', cols: 'UR', blurb: 'Strange machines and broken ground', list: {
      foundry: 2, shoal: 6, crag: 6, smokingisle: 4, giantspire: 3, market: 1,
      claywalker: 4, tripod: 3, sleepinggiant: 1, dreadengine: 1, ironram: 2,
      smokemask: 1, debtengine: 1, candlerack: 1, foolshood: 1, crackeddiamond: 1, barbedquiver: 1, winterstone: 1, tumblingmoon: 1, sunloop: 1, bluecharm: 1, redcharm: 1, frostengine: 1,
      borrowed: 1, recast: 1, splitflame: 1, hotanswer: 1, ruststorm: 1, rockrain: 1, sackcity: 1, glacierbreak: 1, groundshaker: 1, forgehammer: 1, skyfire: 3, duneefreet: 2 } },
    patrol: { name: 'Dawn Patrol', cols: 'W', blurb: 'Small, fast white creatures under a banner', list: { meadow: 17, borderfort: 1, quarry: 1, forge: 2, pridecub: 4, bannerman: 4, whitehand: 4, oathknight: 4, mesamare: 3, stormkite: 3, dawnwarden: 2, disarm: 4, banner: 4, unmake: 1, landtithe: 2, banish: 1, palecharm: 1, orchid: 1, sunloop: 1 } },
    keep: { name: 'Angel Keep', cols: 'W', blurb: 'Hold the walls, then win from the sky', list: {
      meadow: 20, borderfort: 1, quarry: 1, forge: 2,
      dawnwarden: 4, stormkite: 4, streetpreacher: 3, goldenavatar: 1, relicdigger: 1,
      disarm: 4, banish: 2, dayofruin: 2, longditch: 3, unmake: 2, landtithe: 2, scorchedmap: 1, lifethread: 1, scales: 1, brightanswer: 1, thankoffering: 1,
      palecharm: 1, orchid: 1, sunloop: 1 } },
    tower: { name: 'Glass Tower', cols: 'U', blurb: 'Say no, draw cards, send in the djinns', list: {
      shoal: 21, archive: 1, driftingisle: 1, quarry: 1,
      deepdjinn: 4, duneefreet: 4, oldman: 2, mirrortwin: 2, hourwalker: 1,
      unspeak: 4, siphon: 3, ironrefusal: 1, insight: 3, mindspike: 3, puppet: 2, eldermemory: 1, stolenhour: 1, floodthought: 1, turnedsky: 1,
      bluecharm: 1, orchid: 1, sunloop: 1 } },
    grave: { name: 'Midnight Mass', cols: 'B', blurb: 'Dark bargains, black knights, empty hands', list: {
      fen: 21, quarry: 1, bonevalley: 1,
      blackhand: 4, graveknight: 4, mindwraith: 4, sandtyrant: 3, cryptbaron: 2, courtknife: 1,
      bargain: 4, dread: 4, choir: 2, drinkdeep: 2, blackmoon: 1, swallowed: 1, counsel: 1, emptymind: 1,
      blackcharm: 1, orchid: 1, sunloop: 1 } },
    goblins: { name: 'Goblin Bonfire', cols: 'R', blurb: 'Goblins first, then fire to the face', list: {
      crag: 19, forge: 2, quarry: 1,
      goblinchief: 4, sparkrunner: 4, emberwyrm: 2, ironram: 2,
      skyfire: 4, leapingfire: 4, scald: 4, throwgoblin: 2, burntoash: 3, forgehammer: 2, sackcity: 2, rockrain: 1, spinfate: 1,
      redcharm: 1, orchid: 1, sunloop: 1 } },
    oldwood: { name: 'Old Wood', cols: 'G', blurb: 'Elves for mana, then enormous beasts', list: {
      grove: 20, forge: 1,
      woodelf: 4, brightfinch: 4, forestguide: 4, greendjinn: 4, forestheart: 3, greatworm: 4, stonerooster: 2, oldwillow: 2,
      suddengrowth: 4, redrage: 1, secondspring: 1, whisperingshelves: 2, beastcall: 1,
      greencharm: 1, orchid: 1, sunloop: 1 } },
    company: { name: 'Sworn Company', cols: 'W', blurb: 'Weak alone, hard to stop in a band', list: {
      meadow: 18, borderfort: 1, quarry: 1, forge: 1,
      bannerman: 4, mesamare: 4, snowknight: 4, frostrider: 4, doorshield: 2, siegetusk: 2, pikesquare: 2, dawnwarden: 3,
      banner: 4, disarm: 4, unmake: 1, landtithe: 1, pacthelm: 1, palecharm: 1, orchid: 1, sunloop: 1 } },
    angels: { name: 'Angel Guard', cols: 'W', blurb: 'Knights, lions and four angels under a banner', list: {
      meadow: 18, borderfort: 1, quarry: 1, forge: 2,
      dawnwarden: 4, pridecub: 4, oathknight: 4, stormkite: 4, whitehand: 4, mesamare: 2,
      disarm: 4, unmake: 4, lifethread: 1, banner: 4, palecharm: 1, orchid: 1, sunloop: 1 } },
    nightride: { name: 'Night Ride', cols: 'B', blurb: 'Black knights, vampires and a dark horse', list: {
      fen: 22, quarry: 1,
      graveknight: 4, blackhand: 4, mindwraith: 4, cryptbaron: 4, fenstallion: 2,
      wickedvigor: 4, bargain: 4, dread: 4, drinkdeep: 3, counsel: 1, blackcharm: 1, orchid: 1, sunloop: 1 } },
    dragons: { name: 'Court of Dragons', cols: 'WUBRG', blurb: 'All five colors, all the legends', list: {
      brasscity: 4, greenlagoon: 4, grassyvale: 4, saltmeadow: 2, redmesa: 2, rotwood: 2, burntgrove: 1, drownedfen: 1, grove: 2, meadow: 1, shoal: 1, highcourt: 1, meltingtrail: 1,
      oldking: 1, runedragon: 1, courtdragon: 1, plainsdragon: 1, fangdragon: 1, blacksword: 1, umberronin: 1, captivequeen: 1, quietabbot: 1, kindhippo: 1, dreamkeeper: 1, swampregent: 1,
      brightfinch: 3, woodelf: 1, greendjinn: 2, everybodyin: 1, breakneck: 1, disarm: 2, secondspring: 1, unmake: 1, skyfire: 1, eldermemory: 1, dayofruin: 1, whisperingshelves: 1,
      greencharm: 1, palecharm: 1, bluecharm: 1, orchid: 1, sunloop: 1, lookingglass: 1 } },
  };
  const api = { C, DECKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DuelCards = api;
})(typeof self !== 'undefined' ? self : this);
