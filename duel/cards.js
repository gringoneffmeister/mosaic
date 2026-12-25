// The cards. Original names, wording and pictures. Rules live in engine.js; each card's own effect is `fx` here.
//   t: land creature artifact enchant aura instant sorcery · cost: digits = any mana, letters = W U B R, X = your choice
//   tgt: what it aims at (see targets() in engine.js) · ab: abilities you pay for · kw: fly first vig trample haste
(function (root) {
  'use strict';
  const C = {};
  const add = (id, name, t, cost, text, more) => { C[id] = Object.assign({ id, name, t, cost, text, kw: [] }, more); };

  /* ---------- lands ---------- */
  const land = (id, name, mana, text, more) => add(id, name, 'land', '', text, Object.assign({ mana, amt: 1 }, more));
  land('meadow', 'Meadow', 'W', 'Tap: one white mana.', { basic: true });
  land('shoal', 'Shoal', 'U', 'Tap: one blue mana.', { basic: true });
  land('fen', 'Fen', 'B', 'Tap: one black mana.', { basic: true });
  land('crag', 'Crag', 'R', 'Tap: one red mana.', { basic: true });
  land('saltmeadow', 'Salt Meadow', 'WU', 'Tap: one white or one blue mana.');
  land('cinderfen', 'Cinder Fen', 'BR', 'Tap: one black or one red mana.');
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
  add('disarm', 'Disarm', 'instant', 'W', 'Remove a creature from the game. Its controller gains life equal to its power.', { tgt: 'creature', bad: true,
    fx: (E, s, it) => { const m = E.perm(s, it.tgt.i), n = Math.max(0, E.pow(s, m)), c = m.ctl; E.leave(s, m, 'ex'); E.gain(s, c, n); } });
  add('unmake', 'Unmake', 'instant', '1W', 'Destroy an artifact or enchantment.', { tgt: 'artench', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) });
  add('dayofruin', 'Day of Ruin', 'sorcery', '2WW', 'Destroy all creatures.', { fx: (E, s) => E.destroyAll(s, m => E.isCr(m)) });
  add('scorchedmap', 'Scorched Map', 'sorcery', '3W', 'Destroy all lands.', { fx: (E, s) => E.destroyAll(s, m => m.d.t === 'land') });
  add('banner', 'Banner of Dawn', 'enchant', 'WW', 'White creatures get +1/+1, whoever controls them.');
  add('scales', 'The Great Scales', 'sorcery', '1W', 'Whoever has more lands sacrifices down to the other player. Then the same with cards in hand, then creatures.', {
    fx: (E, s) => { s.q.unshift({ op: 'even', what: 'land' }, { op: 'even', what: 'hand' }, { op: 'even', what: 'creature' }); } });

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
  add('insight', 'Sudden Insight', 'instant', 'U', 'Draw three cards, then put two cards from your hand on top of your library.', {
    fx: (E, s, it) => { E.draw(s, it.ctl, 3); E.ask(s, { p: it.ctl, zone: 'hand', opts: s.pl[it.ctl].hand.slice(), n: Math.min(2, s.pl[it.ctl].hand.length), why: 'Put two cards on top of your library. The last one you pick is drawn first.', op: 'putback' }); } });
  add('puppet', 'Puppet Strings', 'aura', '2UU', 'You control the creature this is on.', { tgt: 'creature', bad: true, steals: true });
  add('quench', 'Quench', 'instant', 'U', 'Counter a red spell, or destroy a red permanent.', { tgt: 'hate:R', bad: true, fx: (E, s, it) => (it.tgt.k === 'st' ? E.counter(s, it.tgt.i) : E.destroy(s, it.tgt.i)) });
  add('mindspike', 'Mind Spike', 'instant', '2U', '4 damage to any creature or player, and 2 damage to you.', { tgt: 'any', bad: true, fx: (E, s, it) => { E.hurt(s, it, it.tgt, 4); E.hurt(s, it, { k: 'pl', p: it.ctl }, 2); } });

  /* ---------- black ---------- */
  cr('mindwraith', 'Mind Wraith', '1BB', 2, 2, 'Specter', 'Flying.\nWhen it damages your opponent, they discard a card at random.', { kw: ['fly'], hits: (E, s, m, p) => { if (p !== m.ctl) E.discardRandom(s, p, 1); } });
  cr('cryptbaron', 'Crypt Baron', '3BB', 4, 4, 'Vampire', 'Flying.\nWhenever a creature it damaged this turn dies, it gets a +1/+1 counter.', { kw: ['fly'], feeds: true });
  cr('graveknight', 'Grave Knight', 'BB', 2, 2, 'Knight', 'First strike.\nProtection from white.', { kw: ['first'], pro: 'W' });
  cr('sandtyrant', 'Sand Tyrant', '2BB', 5, 5, 'Djinn', 'Your upkeep: it deals 1 damage to you.', { upkeep: (E, s, m) => { if (s.active === m.ctl) E.hurt(s, m, { k: 'pl', p: m.ctl }, 1); } });
  cr('courtknife', 'Court Knife', '1BB', 1, 1, 'Assassin', 'Tap: destroy a tapped creature.', { ab: [{ name: 'Kill a tapped creature', cost: '', tap: true, tgt: 'tapped', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) }] });
  add('bargain', 'Grave Bargain', 'instant', 'B', 'Get three black mana.', { fx: (E, s, it) => { s.pl[it.ctl].pool.B += 3; } });
  add('choir', 'Choir of Loss', 'sorcery', 'BB', 'A player discards two cards at random.', { tgt: 'player', bad: true, fx: (E, s, it) => E.discardRandom(s, it.tgt.p, 2) });
  add('swallowed', 'Swallowed Ground', 'sorcery', 'BB', 'Destroy a land.', { tgt: 'land', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) });
  add('dread', 'Dread', 'instant', '1B', "Destroy a creature that isn't black or an artifact.", { tgt: 'dread', bad: true, fx: (E, s, it) => E.destroy(s, it.tgt.i) });
  add('counsel', 'Dark Counsel', 'sorcery', '1B', 'Search your library for any card and put it in your hand. Then shuffle.', {
    fx: (E, s, it) => { const l = s.pl[it.ctl].lib; if (l.length) E.ask(s, { p: it.ctl, zone: 'lib', opts: l.slice(), n: 1, why: 'Take any card from your library.', op: 'tutor' }); } });
  add('emptymind', 'Empty the Mind', 'sorcery', 'XB', 'A player discards X cards at random.', { tgt: 'player', bad: true, fx: (E, s, it) => E.discardRandom(s, it.tgt.p, it.x) });
  add('pact', 'Pact of Want', 'enchant', 'BBB', 'Skip your draw step.\nCards you discard are removed from the game.\nPay 1 life: set aside the top card of your library. It goes to your hand at the end of your turn.', {
    pact: true, ab: [{ name: 'Pay 1 life for a card', cost: '', life: 1, ok: (s, p) => s.pl[p].lib.length > 0, fx: (E, s, it) => { const P = s.pl[it.ctl]; if (P.lib.length) P.aside.push(P.lib.shift()); } }] });
  add('bones', 'Restless Bones', 'aura', '1B', "Return a creature from any graveyard to play under your control. It gets -1/-0. If this leaves play, the creature dies.", { tgt: 'grave', bones: true });

  /* ---------- red ---------- */
  cr('emberwyrm', 'Ember Wyrm', '4RR', 5, 5, 'Dragon', 'Flying.\nR: +1/+0 until end of turn.', { kw: ['fly'], ab: [{ name: '+1/+0 this turn', cost: 'R', fx: (E, s, it) => { const m = E.perm(s, it.src); if (m) m.ep++; } }] });
  cr('sparkrunner', 'Spark Runner', 'RRR', 6, 1, 'Elemental', 'Tramples: extra damage goes through to the player.\nCan attack the turn it arrives.\nDies at end of turn.', { kw: ['trample', 'haste'], fades: true });
  add('skyfire', 'Skyfire', 'instant', 'R', '3 damage to any creature or player.', { tgt: 'any', bad: true, fx: (E, s, it) => E.hurt(s, it, it.tgt, 3) });
  add('burntoash', 'Burn to Ash', 'sorcery', 'XR', 'X damage to any creature or player. If the creature would die this turn, it is removed from the game instead.', { tgt: 'any', bad: true,
    fx: (E, s, it) => { const m = it.tgt.k === 'bf' && E.perm(s, it.tgt.i); if (m) m.ash = true; E.hurt(s, it, it.tgt, it.x); } });
  add('spinfate', 'Spin of Fate', 'sorcery', '2R', 'Both players discard their hands, then draw seven cards.', { fx: (E, s) => { for (const p of [s.active, 1 - s.active]) for (const c of s.pl[p].hand.slice()) E.discard(s, p, c); for (const p of [s.active, 1 - s.active]) E.draw(s, p, 7); } });
  add('backdraft', 'Backdraft', 'instant', 'R', 'Counter a blue spell, or destroy a blue permanent.', { tgt: 'hate:U', bad: true, fx: (E, s, it) => (it.tgt.k === 'st' ? E.counter(s, it.tgt.i) : E.destroy(s, it.tgt.i)) });

  /* ---------- artifacts ---------- */
  const art = (id, name, cost, text, more) => add(id, name, 'artifact', cost, text, more);
  art('orchid', 'Midnight Orchid', '0', 'Tap, sacrifice: three mana of any one color.', { mana: 'WUBR', amt: 3, once: true });
  art('palecharm', 'Pale Charm', '0', 'Tap: one white mana.', { mana: 'W', amt: 1 });
  art('bluecharm', 'Blue Charm', '0', 'Tap: one blue mana.', { mana: 'U', amt: 1 });
  art('blackcharm', 'Black Charm', '0', 'Tap: one black mana.', { mana: 'B', amt: 1 });
  art('redcharm', 'Red Charm', '0', 'Tap: one red mana.', { mana: 'R', amt: 1 });
  art('sunloop', 'Sun Loop', '1', 'Tap: two colorless mana.', { mana: 'C', amt: 2 });
  art('frostengine', 'Frost Engine', '4', '1, tap: tap an artifact, creature or land.', { ab: [{ name: 'Tap something', cost: '1', tap: true, tgt: 'tappable', bad: true, fx: (E, s, it) => { const m = E.perm(s, it.tgt.i); m.tapped = true; } }] });
  art('doomdial', 'Doom Dial', '4', 'Arrives tapped.\n1, tap: destroy all artifacts, creatures and enchantments.', { slow: true, ab: [{ name: 'Destroy everything but lands', cost: '1', tap: true, fx: (E, s) => E.destroyAll(s, m => E.isCr(m) || E.isArt(m) || E.isEnch(m)) }] });
  cr('ironram', 'Iron Ram', '4', 5, 3, 'Machine', 'Artifact creature.\nMust attack every turn if it can.', { art: true, must: true });
  art('quiettower', 'Quiet Tower', '1', 'Your upkeep: gain 1 life for each card in your hand past four.', { upkeep: (E, s, m) => { if (s.active === m.ctl) E.gain(s, m.ctl, Math.max(0, s.pl[m.ctl].hand.length - 4)); } });
  art('thumbscrew', 'The Thumbscrew', '1', "Opponent's upkeep: 1 damage to them for each card short of three in their hand.", { upkeep: (E, s, m) => { if (s.active !== m.ctl) E.hurt(s, m, { k: 'pl', p: s.active }, Math.max(0, 3 - s.pl[s.active].hand.length)); } });
  art('irongrip', 'Iron Grip', '1', "Opponent's upkeep: 1 damage to them for each card past four in their hand.", { upkeep: (E, s, m) => { if (s.active !== m.ctl) E.hurt(s, m, { k: 'pl', p: s.active }, Math.max(0, s.pl[s.active].hand.length - 4)); } });
  art('ledger', 'Endless Ledger', '4', '4, tap: draw a card.', { ab: [{ name: 'Draw a card', cost: '4', tap: true, fx: (E, s, it) => E.draw(s, it.ctl, 1) }] });

  for (const d of Object.values(C)) d.col = [...'WUBR'].filter(c => d.t !== 'land' && d.cost.includes(c)).join('');

  const DECKS = {
    tide: { name: 'Dawn & Tide', cols: 'WU', blurb: 'Fliers, answers and card draw', list: {
      meadow: 7, shoal: 7, saltmeadow: 4, forge: 2, archive: 1, quarry: 1,
      pridecub: 1, oathknight: 2, stormkite: 1, duneefreet: 2, dawnwarden: 3, deepdjinn: 2, mirrortwin: 1,
      disarm: 3, unmake: 2, dayofruin: 1, scorchedmap: 1, banner: 1, scales: 1,
      eldermemory: 1, stolenhour: 1, floodthought: 1, insight: 1, puppet: 1, unspeak: 2, siphon: 1, quench: 1, mindspike: 1,
      palecharm: 1, bluecharm: 1, orchid: 1, sunloop: 1, frostengine: 1, ledger: 1, quiettower: 1 } },
    ember: { name: 'Grave & Ember', cols: 'BR', blurb: 'Fast threats, discard and fire', list: {
      fen: 9, crag: 8, cinderfen: 4, quarry: 1, forge: 1,
      mindwraith: 3, cryptbaron: 2, graveknight: 2, sandtyrant: 3, courtknife: 1, emberwyrm: 2, sparkrunner: 2,
      bargain: 2, choir: 1, swallowed: 1, dread: 1, counsel: 1, emptymind: 1, pact: 1, bones: 1,
      skyfire: 3, burntoash: 1, spinfate: 1, backdraft: 1,
      blackcharm: 1, redcharm: 1, sunloop: 1, ironram: 1, thumbscrew: 1, irongrip: 1, doomdial: 1 } },
  };
  const api = { C, DECKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DuelCards = api;
})(typeof self !== 'undefined' ? self : this);
