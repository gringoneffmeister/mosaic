// Every word the players see, in both languages. `L` is whichever one this phone is using.
const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const POWER_CARDS = { maren: 'W1', finch: 'W2', gage: 'W3', sable: 'W4', tam: 'W5' };
const row = (card, c, name, text) => `<div class="cardrow">${card(c)}<div><b>${name}</b>${text}</div></div>`;
const list = (a, and) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a.at(-1)}`);

const en = {
  code: 'en', self: 'English', title: 'Dead Man’s Tally', logo: ['Dead', 'Man’s', 'Tally'], chant: ['Dead', 'men', 'tell!'],
  tagline: 'Call how many tricks you’ll win. Then live with it. Play the computer, or friends on their own phones.',
  suits: { L: 'lanterns', B: 'bottles', A: 'anchors', C: 'coffins' },
  names: { W1: 'Mad Maren', W2: 'Quick Finch', W3: 'Gage the Gambler', W4: 'Spyglass Sable', W5: 'Turncoat Tam', N: 'Two-Faced Nell', K: 'The Hollow King', S: 'Siren', F: 'Fog', G: 'Plunder', X: 'The Kraken', P: 'The Pale Whale' },
  short: { W1: 'Maren', W2: 'Finch', W3: 'Gage', W4: 'Sable', W5: 'Tam', N: 'Nell', K: 'King', S: 'Siren', F: 'Fog', G: 'Plunder', X: 'Kraken', P: 'Whale' },
  wraith: 'Wraith', fog: 'Fog',
  number: (n, s) => `${n} of ${s}`,
  withCard: (c, name) => (/\d/.test(name[0]) ? `the ${name}` : { S: 'a siren', F: 'fog', G: 'plunder' }[c[0]] ?? name.replace(/^The /, 'the ')),
  you: 'You', youObj: 'you', someone: 'Someone', theHost: 'The host', ghost: 'Old Barnacle', and: 'and', list: (a) => list(a, 'and'),
  tricks: (n) => pl(n, 'trick', 'tricks'), cards: (n) => pl(n, 'card', 'cards'), rounds: (n) => pl(n, 'round', 'rounds'), points: (n) => `${n} points`,
  friends: 'Play with friends', resume: 'Continue your game', allGames: '‹ Games', rivals: 'Your rivals', rivalsLabel: 'Computer players', confirmNew: 'Start over? The game you left will be lost.',
  start: 'Play the computer', join: 'Join', joinGame: 'Join game', codeHint: '4-letter code', codeLabel: 'Game code', howTo: 'How to play', film: 'Watch how to play', filmFail: 'The video didn’t load. Check your connection.', yourName: 'Your name',
  joinTable: (r) => `Join table ${r}`, here: (n) => `Already here: ${n}`, first: 'You’re the first one here, so you’ll be the host.',
  qrLabel: 'QR code to join this game', scan: (h) => `Scan with a phone camera, or enter this code at ${h}`, share: 'Share link', shareText: 'Join my game of Dead Man’s Tally',
  crew: 'Crew', orderHint: 'Put everyone in the order you’re sitting.', passes: 'Play passes down this list.', waitingScan: 'Waiting for others to scan in.',
  isYou: 'you', isHost: 'host', offline: 'offline', up: (n) => `Move ${n} up`, down: (n) => `Move ${n} down`, remove: (n) => `Remove ${n}`,
  house: 'House rules', hostSets: (n) => `${n} sets these.`,
  opts: {
    free: ['Play any suit', 'Play any card you like, even if you have the suit that was led. The suit led still wins, unless a coffin beats it.'],
    powers: ['Wraith powers', 'Win a trick with a wraith to use their special power.'],
    kraken: ['The Kraken', 'Sinks a whole trick. Nobody wins it.'],
    whale: ['The Pale Whale', 'Strips suits and powers. Highest number wins.'],
    loot: ['Plunder', 'Two cards that tie you to whoever takes them. You each score 20 if both bids hold.'],
    cannonball: ['All-in bids', 'Risk it when you bid: 15 a card if exact, nothing if not.'],
    book: ['Newer rulebook', 'After the Kraken, whoever would have won leads, and Turncoat Tam works on the last trick. Leave off to match the reference cards.'],
  },
  scoring: 'Scoring', classic: 'Hit or miss (standard)', rascal: 'Near misses count',
  classicText: '20 a trick for an exact bid. Lose 10 for each trick you’re off. Zero bids win or lose 10 a card.', rascalText: '10 a card for an exact bid, half for one off, nothing beyond that.',
  roundsLabel: 'Rounds',
  schedules: { classic: '1 to 10 cards (10 rounds)', pairs: '2, 2, 4, 4, up to 10 (10 rounds)', brawl: '6 to 10 cards (5 rounds)', fives: '5 cards each time (5 rounds)', tens: '10 cards each time (10 rounds)', whirlpool: '9, 9, 7, 7, down to 1 (10 rounds)', single: 'One card, one round' },
  needMore: 'Need one more player', dealFor: (n) => `Deal for ${n}`, waitDeal: (n) => `Waiting for ${n} to deal.`, leave: 'Leave',
  bidsIn: 'The bids are in', allInTag: 'all in', playRound: 'Play the round',
  wonBid: (w, b) => `won ${w}, bid ${b}`, hasBid: 'has bid',
  led: (chip) => `${chip} led`, noSuitYet: 'No suit yet. The next card can set it.', noSuit: 'No suit to follow',
  leadsFirst: (n, me) => (me ? 'You lead the first trick.' : `${n} leads the first trick.`), leadsNext: (n, me) => (me ? 'You lead next.' : `${n} leads next.`),
  youBid: (n, all) => `You bid ${n}${all ? ', all in' : ''}`, bidding: 'Bids are being made', waitFor: (n) => `Waiting for ${n}.`, changeBid: 'Change my bid',
  howMany: 'How many tricks will you win?', thisRound: (t) => `${t} this round.`, allIn: (p) => `All in: ${p} points if exact, nothing if not`,
  me: 'Me', drew: (c, n) => `You drew ${c}. Tap ${n} below to throw away.`, noBet: 'No bet', bidN: (n) => `Bid ${n}`, keepN: (n) => `Keep ${n}`,
  krakenSinks: '<strong>The Kraken sinks the trick.</strong> Nobody wins it.', whaleEats: '<strong>The Pale Whale swallows the trick.</strong> No numbers to win it.',
  winsWith: (n, me, c) => `${me ? 'You win' : `${n} wins`} with ${c}.`, whaleNote: 'The whale strips suits and powers.', ifHolds: (p) => `+${p} if the bid holds.`, ties: (a, b) => `Plunder ties ${a} to ${b}.`,
  next: 'Next', dropped: (n) => `${n} has dropped out.`, playOn: 'Play on without them', pickNumber: 'Pick a number. Bids stay hidden until everyone is in.', bid: 'Bid',
  chosen: (a, b) => `${a} of ${b} chosen`, throwAway: 'Throw away', outOfPlay: (c) => `${c} out of play`, doneLooking: 'Done looking',
  mustFollow: (s) => `You have ${s}, so you must follow or play a special card.`, playHerAs: 'Play her as', play: 'Play', yourTurn: 'Your turn.', yourLead: 'Your lead.', tapCard: 'Tap a card.',
  trickOf: (a, b) => `Trick ${a} of ${b}`, round: 'Round', ofRounds: (n, c) => `of ${n}, ${c}`, reconnecting: ', reconnecting', menu: 'Menu', yourHand: 'Your hand', betTag: (n) => `bet ${n}, `,
  watching: 'You’re watching this game.', toPlay: (n) => `${n} to play.`, turnTitle: 'Your turn',
  why: { suit14: 'fourteen', trump14: 'fourteen of coffins', king: 'Hollow King taken', pirate: 'wraith taken', siren: 'siren taken', ally: 'plunder', bet: 'Gage’s bet' }, withAlly: (n) => ` with ${n}`,
  resultLine: (b, all, w) => `Bid ${b}${all ? ' all in' : ''}, won ${w}`, again: 'Play again with this crew', canRestart: (n) => `${n} can start another game.`, dealRound: (n) => `Deal round ${n}`, waitRound: (n, r) => `Waiting for ${n} to deal round ${r}.`,
  tie: (n) => `${n} tie`, wins: (n, me) => (me ? 'You win' : `${n} wins`), after: (p, r) => `${p} points after ${r}`, roundDone: (n) => `Round ${n} is done`, fullSheet: 'Full scoresheet',
  noGame: (r) => `No game with the code ${r}`, noGameText: 'Games close after a day without play. Check the code, or start a new one.', connecting: 'Rowing out to the table',
  cardArt: 'Card art', looks: { real: 'Realistic', toon: 'Cartoon' }, goOn: 'Continue', setup: 'Language and art', artIs: (n) => `Card art: ${n.toLowerCase()}`,
  close: 'Close', scoresheet: 'Scoresheet', showQR: 'Show the QR code', bell: (on) => `Turn bell: ${on ? 'on' : 'off'}`, musicIs: (on) => `Music: ${on ? 'on' : 'off'}`, fxIs: (on) => `Sound effects: ${on ? 'on' : 'off'}`, endGame: 'End this game', leaveTable: 'Save and leave', total: 'Total', language: 'Español',
  invite: 'Invite', inviteText: 'Anyone who scans in now can watch. They can play from the next game.', copied: 'Link copied', openFail: 'Couldn’t open a table. Check your connection.', reconnectToast: 'Reconnecting. Try again in a moment.', fourLetters: 'The code is four letters.', nameFirst: 'Enter a name first.',
  confirmEnd: 'End this game? Its scores will be lost.', confirmLeave: 'Leave? The game will play your hand for you. Open the link again to come back.',
  error: (m) => m,
  coffinText: 'Coffins are trump. They beat the other three suits.', suitText: 'Wins if it’s the highest of the suit led and no coffin appears.',
  cardText: {
    W: 'Beats numbers and sirens. Loses to the Hollow King.', K: 'Beats numbers and wraiths. Loses only to a siren.', S: 'Beats numbers and the Hollow King. Loses to wraiths.', N: 'You choose: a wraith or fog.',
    F: 'Loses to everything. Use it to dodge a trick.', G: 'Loses like fog. If you and whoever takes it both hit your bids, you each score 20.', X: 'Sinks the trick. Nobody wins it.', P: 'Strips suits and powers. The highest number wins.',
  },
  powers: {
    maren: { ask: 'Point to whoever leads the next trick.', wait: 'is choosing who leads next.', text: 'Choose who leads the next trick. It can be you.' },
    finch: { ask: 'Two new cards, two to lose.', wait: 'is swapping cards.', text: 'Draw two cards, then throw two away.' },
    gage: { ask: 'Bet on your own bid. Win it if you’re exact, lose it if you’re not.', wait: 'is placing a bet.', text: 'Bet 0, 10 or 20 points that your bid holds.' },
    sable: { ask: 'These cards were not dealt this round.', wait: 'is looking through the spyglass.', text: 'Look at every card that was not dealt.' },
    tam: { ask: 'Change your bid by one, or leave it.', wait: 'is reconsidering a bid.', text: 'Raise or lower your bid by one, or leave it.' },
  },
  notInGame: 'Not in this game',
  ref: (o) => [
    { tab: 'Ranks', title: 'What beats what', rows: [['K', 'The Hollow King', 'Beats every card but the sirens.'], ['W3', 'Wraiths', 'Beat every card but the Hollow King.'], ['S1', 'Sirens', 'Beat all numbers, and the Hollow King.'], ['C9', 'Coffins', 'Trump. Beat the other suits, highest wins.'], ['L9', 'Other suits', 'Highest card of the suit led wins.'], ['F1', 'Fog', 'Loses to everything, even to earlier fog.'], ['N', 'Two-Faced Nell', 'Wraith or fog. Decide as you play her.']] },
    { tab: 'Powers', dark: true, title: 'Wraith powers', rows: Object.entries(POWER_CARDS).map(([k, c]) => [c, en.names[c], en.powers[k].text, !o.powers]), note: o.book ? 'Only Tam works on the last trick. Powers don’t carry over.' : 'No powers on the last trick, and none carry over.' },
    { tab: 'Bonuses', title: 'Bonus points', rows: [['L14', 'Each plain fourteen', 'In a trick you win.', false, 10], ['C14', 'Fourteen of coffins', 'In a trick you win.', false, 20], ['S1', 'Each siren', 'Taken by your wraith.', false, 20], ['W3', 'Each wraith', 'Taken by your Hollow King.', false, 30], ['K', 'The Hollow King', 'Taken by your siren.', false, 40]], note: o.scoring === 'rascal' ? 'Paid in full if your bid is exact, half if you’re one off.' : 'Paid only if your bid is exact.' },
    { tab: 'Beasts', dark: true, title: 'Beasts and plunder', rows: [['X', 'The Kraken', o.book ? 'Sinks the trick. Whoever would have won leads next.' : 'Sinks the trick. The next player after whoever played it leads.', !o.kraken], ['P', 'The Pale Whale', 'Highest number wins. Suits and special cards don’t matter.', !o.whale], ['G1', 'Plunder', 'Ties you to whoever takes it. You each get 20 if both bids are exact.', !o.loot]], note: 'If the Kraken and the whale meet, only the second one counts.' },
  ],
  rules: (card, o) => `<h2>How to play</h2>
<p>Each round you look at your cards and call exactly how many tricks you’ll win. Everyone’s bid is revealed at once. Then you play, and only an exact bid pays in full.</p>
<h3>A trick</h3>
<p>Each player plays one card, in seating order. ${o.free ? 'In this game you can play any card, even if you have the suit that was led. Another suit still can’t beat the suit led, unless it’s a coffin.' : 'You must follow the suit that was led if you have it. Special cards can be played at any time.'} The winner leads the next trick.</p>
<p>If fog is led, the next card sets the suit. If a wraith, siren, the Hollow King, the Kraken or the whale is led, there’s no suit to follow. The same goes if one of them comes right after leading fog.</p>
<h3>The cards</h3>
${row(card, 'L9', 'Lanterns, bottles and anchors, 1 to 14', 'Highest card of the suit led wins.')}${row(card, 'C9', 'Coffins, 1 to 14', 'Trump. Any coffin beats the other three suits.')}${row(card, 'W3', 'Wraiths (5)', en.cardText.W + ' If two are played, the first wins.')}${row(card, 'K', 'The Hollow King (1)', en.cardText.K)}${row(card, 'S1', 'Sirens (2)', en.cardText.S + ' If a wraith, the king and a siren all appear, the siren wins.')}${row(card, 'N', 'Two-Faced Nell (1)', 'Play her as a wraith or as fog. You choose when you play her.')}${row(card, 'F1', 'Fog (5)', en.cardText.F + ' If everyone plays fog, the first one wins.')}
<h3>Scoring</h3>
<p><b>Bid 1 or more:</b> 20 points a trick if you’re exact. If not, lose 10 for every trick you’re over or under.</p>
<p><b>Bid 0:</b> gain 10 for each card dealt that round if you win nothing. Lose the same if you win any.</p>
<h3>Bonuses</h3>
<p>These count only if your bid was exact.</p>
<table><tbody><tr><td>14 of lanterns, bottles or anchors in a trick you won</td><td>10</td></tr><tr><td>14 of coffins in a trick you won</td><td>20</td></tr><tr><td>Siren taken by your wraith</td><td>20</td></tr><tr><td>Wraith taken by your Hollow King</td><td>30</td></tr><tr><td>Hollow King taken by your siren</td><td>40</td></tr></tbody></table>
<h3>Optional cards</h3>
${row(card, 'X', 'The Kraken', o.book ? 'Sinks the trick. Nobody wins it. Whoever would have won leads next.' : 'Sinks the trick. Nobody wins it. The next player after whoever played it leads.')}${row(card, 'P', 'The Pale Whale', 'Every number loses its suit and every special card loses its power, so the highest number wins. On a tie, the first played wins. With no numbers, nobody wins and the whale’s player leads.')}${row(card, 'G1', 'Plunder (2)', en.cardText.G)}
<p>If the Kraken and the whale meet, only the later one counts.</p>
<h3>Wraith powers</h3>
<p>If this rule is on, winning a trick with one of these cards lets you use their power straight away. ${o.book ? 'Only Tam works on the last trick of a round.' : 'They don’t work on the last trick of a round.'}</p>
${Object.entries(POWER_CARDS).map(([k, c]) => row(card, c, en.names[c], en.powers[k].text)).join('')}
<h3>Near misses count</h3>
<p>In this scoring, an exact bid earns 10 points for each card dealt. One off earns half, and anything further earns nothing. Bonuses follow the same split. With all-in bids, you can risk it for 15 a card or nothing.</p>
<h3>Two players</h3>
<p>Old Barnacle, a ghost, is dealt a third hand. He always plays second, flipping his top card without following suit. If he wins a trick he leads the next one. Nell counts as fog for him, and he never scores.</p>
<h3>Eight players</h3>
<p>There are only enough cards for eight each, so longer rounds stop at eight.</p>`,
};

const es = {
  code: 'es', self: 'Español', title: 'La Cuenta del Muerto', logo: ['La Cuenta', 'del', 'Muerto'], chant: ['¡Los', 'muertos', 'hablan!'],
  tagline: 'Di cuántas bazas vas a ganar. Luego, cúmplelo. Juega contra la computadora, o con amigos, cada uno en su teléfono.',
  suits: { L: 'faroles', B: 'botellas', A: 'anclas', C: 'ataúdes' },
  names: { W1: 'Maren la Loca', W2: 'Finch el Rápido', W3: 'Gage el Apostador', W4: 'Sable la Vigía', W5: 'Tam el Traidor', N: 'Nell Dos Caras', K: 'El Rey Hueco', S: 'Sirena', F: 'Niebla', G: 'Botín', X: 'El Kraken', P: 'La Ballena Pálida' },
  short: { W1: 'Maren', W2: 'Finch', W3: 'Gage', W4: 'Sable', W5: 'Tam', N: 'Nell', K: 'Rey', S: 'Sirena', F: 'Niebla', G: 'Botín', X: 'Kraken', P: 'Ballena' },
  wraith: 'Espectro', fog: 'Niebla',
  number: (n, s) => `${n} de ${s}`,
  withCard: (c, name) => (/\d/.test(name[0]) ? `el ${name}` : { S: 'una sirena', F: 'niebla', G: 'botín' }[c[0]] ?? name.replace(/^El /, 'el ').replace(/^La /, 'la ')),
  you: 'Tú', youObj: 'ti', someone: 'Alguien', theHost: 'El anfitrión', ghost: 'Viejo Percebe', and: 'y', list: (a) => list(a, 'y'),
  tricks: (n) => pl(n, 'baza', 'bazas'), cards: (n) => pl(n, 'carta', 'cartas'), rounds: (n) => pl(n, 'ronda', 'rondas'), points: (n) => `${n} puntos`,
  friends: 'Jugar con amigos', resume: 'Seguir tu partida', allGames: '‹ Juegos', rivals: 'Tus rivales', rivalsLabel: 'Jugadores de la computadora', confirmNew: '¿Empezar de nuevo? Se perderá la partida que dejaste.',
  start: 'Contra la computadora', join: 'Entrar', joinGame: 'Entrar a la partida', codeHint: 'Código de 4 letras', codeLabel: 'Código de la partida', howTo: 'Cómo se juega', film: 'Ver cómo se juega', filmFail: 'El video no cargó. Revisa tu conexión.', yourName: 'Tu nombre',
  joinTable: (r) => `Entrar a la mesa ${r}`, here: (n) => `Ya están aquí: ${n}`, first: 'Llegaste primero, así que serás el anfitrión.',
  qrLabel: 'Código QR para entrar a esta partida', scan: (h) => `Escanéalo con la cámara del teléfono, o escribe este código en ${h}`, share: 'Compartir enlace', shareText: 'Entra a mi partida de La Cuenta del Muerto',
  crew: 'Tripulación', orderHint: 'Pon a todos en el orden en que están sentados.', passes: 'El turno sigue el orden de esta lista.', waitingScan: 'Esperando a que otros escaneen el código.',
  isYou: 'tú', isHost: 'anfitrión', offline: 'sin conexión', up: (n) => `Subir a ${n}`, down: (n) => `Bajar a ${n}`, remove: (n) => `Quitar a ${n}`,
  house: 'Reglas de la casa', hostSets: (n) => `Las elige ${n === 'El anfitrión' ? 'el anfitrión' : n}.`,
  opts: {
    free: ['Jugar cualquier palo', 'Juega la carta que quieras, aunque tengas el palo que salió. Ese palo sigue ganando, salvo que un ataúd le gane.'],
    powers: ['Poderes de los espectros', 'Gana una baza con un espectro para usar su poder especial.'],
    kraken: ['El Kraken', 'Hunde toda la baza. Nadie la gana.'],
    whale: ['La Ballena Pálida', 'Anula palos y poderes. Gana el número más alto.'],
    loot: ['Botín', 'Dos cartas que te unen a quien se las lleve. Ganan 20 cada uno si ambos aciertan su apuesta.'],
    cannonball: ['Apostar todo', 'Arriésgate al apostar: 15 por carta si aciertas, nada si fallas.'],
    book: ['Reglamento más nuevo', 'Tras el Kraken empieza quien habría ganado, y Tam el Traidor sirve en la última baza. Déjalo apagado para seguir las tarjetas de referencia.'],
  },
  scoring: 'Puntuación', classic: 'Aciertas o fallas (normal)', rascal: 'Casi acertar también cuenta',
  classicText: '20 por baza si aciertas. Pierdes 10 por cada baza de diferencia. Apostar cero gana o pierde 10 por carta.', rascalText: '10 por carta si aciertas, la mitad si fallas por una y nada si fallas por más.',
  roundsLabel: 'Rondas',
  schedules: { classic: 'De 1 a 10 cartas (10 rondas)', pairs: '2, 2, 4, 4, hasta 10 (10 rondas)', brawl: 'De 6 a 10 cartas (5 rondas)', fives: 'Siempre 5 cartas (5 rondas)', tens: 'Siempre 10 cartas (10 rondas)', whirlpool: '9, 9, 7, 7, hasta 1 (10 rondas)', single: 'Una carta, una ronda' },
  needMore: 'Falta un jugador más', dealFor: (n) => `Repartir para ${n}`, waitDeal: (n) => `Esperando a que ${n} reparta.`, leave: 'Salir',
  bidsIn: 'Las apuestas', allInTag: 'apuesta todo', playRound: 'Jugar la ronda',
  wonBid: (w, b) => `ganadas ${w}, apuesta ${b}`, hasBid: 'ya apostó',
  led: (chip) => `Salió ${chip}`, noSuitYet: 'Aún no hay palo. La próxima carta puede fijarlo.', noSuit: 'No hay palo que seguir',
  leadsFirst: (n, me) => (me ? 'Tú empiezas la primera baza.' : `${n} empieza la primera baza.`), leadsNext: (n, me) => (me ? 'Ahora empiezas tú.' : `Ahora empieza ${n}.`),
  youBid: (n, all) => `Apostaste ${n}${all ? ', todo' : ''}`, bidding: 'Están apostando', waitFor: (n) => `Esperando a ${n}.`, changeBid: 'Cambiar mi apuesta',
  howMany: '¿Cuántas bazas vas a ganar?', thisRound: (t) => `${t} en esta ronda.`, allIn: (p) => `Apostar todo: ${p} puntos si aciertas, nada si fallas`,
  me: 'Yo', drew: (c, n) => `Robaste ${c}. Toca ${n} abajo para descartar.`, noBet: 'Nada', bidN: (n) => `Apostar ${n}`, keepN: (n) => `Dejar ${n}`,
  krakenSinks: '<strong>El Kraken hunde la baza.</strong> Nadie la gana.', whaleEats: '<strong>La Ballena Pálida se traga la baza.</strong> No hay números que la ganen.',
  winsWith: (n, me, c) => `${me ? 'Ganas' : `${n} gana`} con ${c}.`, whaleNote: 'La ballena anula palos y poderes.', ifHolds: (p) => `+${p} si acierta su apuesta.`, ties: (a, b) => `El botín une a ${a} con ${b}.`.replace('con ti', 'contigo'),
  next: 'Seguir', dropped: (n) => `${n} se desconectó.`, playOn: 'Seguir sin esperar', pickNumber: 'Elige un número. Nadie ve las apuestas hasta que estén todas.', bid: 'Apostar',
  chosen: (a, b) => `${a} de ${b} elegidas`, throwAway: 'Descartar', outOfPlay: (c) => `${c} fuera de juego`, doneLooking: 'Ya las vi',
  mustFollow: (s) => `Tienes ${s}: debes seguir el palo o jugar una carta especial.`, playHerAs: 'Juégala como', play: 'Jugar', yourTurn: 'Es tu turno.', yourLead: 'Empiezas tú.', tapCard: 'Toca una carta.',
  trickOf: (a, b) => `Baza ${a} de ${b}`, round: 'Ronda', ofRounds: (n, c) => `de ${n}, ${c}`, reconnecting: ', reconectando', menu: 'Menú', yourHand: 'Tu mano', betTag: (n) => `arriesgas ${n}, `,
  watching: 'Estás viendo esta partida.', toPlay: (n) => `Le toca a ${n}.`, turnTitle: 'Tu turno',
  why: { suit14: 'catorce', trump14: 'catorce de ataúdes', king: 'Rey Hueco capturado', pirate: 'espectro capturado', siren: 'sirena capturada', ally: 'botín', bet: 'riesgo de Gage' }, withAlly: (n) => (n === 'ti' ? ' contigo' : ` con ${n}`),
  resultLine: (b, all, w) => `Apuesta ${b}${all ? ' (todo)' : ''}, ganadas ${w}`, again: 'Otra partida con esta tripulación', canRestart: (n) => `${n} puede empezar otra partida.`, dealRound: (n) => `Repartir la ronda ${n}`, waitRound: (n, r) => `Esperando a que ${n} reparta la ronda ${r}.`,
  tie: (n) => `Empate: ${n}`, wins: (n, me) => (me ? '¡Ganaste!' : `¡Gana ${n}!`), after: (p, r) => `${p} puntos tras ${r}`, roundDone: (n) => `Fin de la ronda ${n}`, fullSheet: 'Ver todos los puntos',
  noGame: (r) => `No hay ninguna partida con el código ${r}`, noGameText: 'Las partidas se cierran tras un día sin jugar. Revisa el código o crea una nueva.', connecting: 'Remando hacia la mesa',
  cardArt: 'Estilo de las cartas', looks: { real: 'Realista', toon: 'Caricatura' }, goOn: 'Continuar', setup: 'Idioma y estilo', artIs: (n) => `Estilo: ${n.toLowerCase()}`,
  close: 'Cerrar', scoresheet: 'Puntuación', showQR: 'Mostrar el código QR', bell: (on) => `Campana de turno: ${on ? 'sí' : 'no'}`, musicIs: (on) => `Música: ${on ? 'sí' : 'no'}`, fxIs: (on) => `Efectos de sonido: ${on ? 'sí' : 'no'}`, endGame: 'Terminar esta partida', leaveTable: 'Guardar y salir', total: 'Total', language: 'English',
  invite: 'Invitar', inviteText: 'Quien entre ahora puede mirar. Podrá jugar en la próxima partida.', copied: 'Enlace copiado', openFail: 'No se pudo abrir la mesa. Revisa tu conexión.', reconnectToast: 'Reconectando. Inténtalo en un momento.', fourLetters: 'El código tiene cuatro letras.', nameFirst: 'Primero escribe un nombre.',
  confirmEnd: '¿Terminar esta partida? Se perderán los puntos.', confirmLeave: '¿Salir? El juego jugará tu mano por ti. Abre el enlace de nuevo para volver.',
  error: (m) => ERR[m] ?? (/ is back at the table\.$/.test(m) ? m.replace(/ is back at the table\.$/, ' volvió a la mesa.') : 'Eso no funcionó. Inténtalo de nuevo.'),
  coffinText: 'Los ataúdes son el triunfo. Ganan a los otros tres palos.', suitText: 'Gana si es la más alta del palo que salió y no aparece ningún ataúd.',
  cardText: {
    W: 'Gana a números y sirenas. Pierde contra el Rey Hueco.', K: 'Gana a números y espectros. Solo pierde contra una sirena.', S: 'Gana a números y al Rey Hueco. Pierde contra los espectros.', N: 'Tú eliges: espectro o niebla.',
    F: 'Pierde contra todo. Úsala para esquivar una baza.', G: 'Pierde como la niebla. Si tú y quien se la lleve aciertan su apuesta, ganan 20 cada uno.', X: 'Hunde la baza. Nadie la gana.', P: 'Anula palos y poderes. Gana el número más alto.',
  },
  powers: {
    maren: { ask: 'Señala quién empieza la próxima baza.', wait: 'elige quién empieza.', text: 'Elige quién empieza la próxima baza. Puedes ser tú.' },
    finch: { ask: 'Entran dos cartas, salen dos.', wait: 'está cambiando cartas.', text: 'Roba dos cartas y descarta dos.' },
    gage: { ask: 'Arriesga puntos por tu apuesta. Los ganas si aciertas, los pierdes si fallas.', wait: 'decide cuánto arriesgar.', text: 'Arriesga 0, 10 o 20 puntos a que aciertas tu apuesta.' },
    sable: { ask: 'Estas cartas no se repartieron en esta ronda.', wait: 'mira por el catalejo.', text: 'Mira todas las cartas que no se repartieron.' },
    tam: { ask: 'Cambia tu apuesta en uno, o déjala igual.', wait: 'está repensando su apuesta.', text: 'Sube o baja tu apuesta en uno, o déjala igual.' },
  },
  notInGame: 'No está en esta partida',
  ref: (o) => [
    { tab: 'Rangos', title: 'Qué gana a qué', rows: [['K', 'El Rey Hueco', 'Gana a todas menos a las sirenas.'], ['W3', 'Espectros', 'Ganan a todas menos al Rey Hueco.'], ['S1', 'Sirenas', 'Ganan a los números y al Rey Hueco.'], ['C9', 'Ataúdes', 'Triunfo. Ganan a los otros palos; gana el más alto.'], ['L9', 'Otros palos', 'Gana la carta más alta del palo que salió.'], ['F1', 'Niebla', 'Pierde contra todo, incluso contra otra niebla anterior.'], ['N', 'Nell Dos Caras', 'Espectro o niebla. Decides al jugarla.']] },
    { tab: 'Poderes', dark: true, title: 'Poderes de los espectros', rows: Object.entries(POWER_CARDS).map(([k, c]) => [c, es.names[c], es.powers[k].text, !o.powers]), note: o.book ? 'Solo Tam sirve en la última baza. Los poderes no se guardan.' : 'No sirven en la última baza ni se guardan para otra ronda.' },
    { tab: 'Extras', title: 'Puntos extra', rows: [['L14', 'Cada catorce normal', 'En una baza que ganes.', false, 10], ['C14', 'Catorce de ataúdes', 'En una baza que ganes.', false, 20], ['S1', 'Cada sirena', 'Capturada por tu espectro.', false, 20], ['W3', 'Cada espectro', 'Capturado por tu Rey Hueco.', false, 30], ['K', 'El Rey Hueco', 'Capturado por tu sirena.', false, 40]], note: o.scoring === 'rascal' ? 'Completos si aciertas tu apuesta, la mitad si fallas por una.' : 'Solo cuentan si aciertas tu apuesta.' },
    { tab: 'Bestias', dark: true, title: 'Bestias y botín', rows: [['X', 'El Kraken', o.book ? 'Hunde la baza. Empieza quien la habría ganado.' : 'Hunde la baza. Empieza el jugador que sigue a quien lo jugó.', !o.kraken], ['P', 'La Ballena Pálida', 'Gana el número más alto. No importan palos ni cartas especiales.', !o.whale], ['G1', 'Botín', 'Te une a quien se lo lleve. Ganan 20 cada uno si ambos aciertan.', !o.loot]], note: 'Si salen el Kraken y la ballena, solo cuenta la segunda bestia.' },
  ],
  rules: (card, o) => `<h2>Cómo se juega</h2>
<p>En cada ronda miras tus cartas y dices exactamente cuántas bazas vas a ganar. Una baza es una vuelta en la que cada jugador pone una carta. Las apuestas se muestran todas a la vez. Luego juegan, y solo acertar paga completo.</p>
<h3>Una baza</h3>
<p>Cada jugador pone una carta, en el orden en que están sentados. ${o.free ? 'En esta partida puedes jugar cualquier carta, aunque tengas el palo que salió. Otro palo no le gana al que salió, salvo que sea un ataúd.' : 'Si tienes cartas del palo que salió, debes seguirlo. Las cartas especiales se pueden jugar siempre.'} Quien gana empieza la siguiente baza.</p>
<p>Si sale niebla, la próxima carta fija el palo. Si sale un espectro, una sirena, el Rey Hueco, el Kraken o la ballena, no hay palo que seguir. Lo mismo pasa si una de ellas viene justo después de la niebla inicial.</p>
<h3>Las cartas</h3>
${row(card, 'L9', 'Faroles, botellas y anclas, del 1 al 14', 'Gana la carta más alta del palo que salió.')}${row(card, 'C9', 'Ataúdes, del 1 al 14', 'Triunfo. Cualquier ataúd gana a los otros tres palos.')}${row(card, 'W3', 'Espectros (5)', es.cardText.W + ' Si salen dos, gana el primero.')}${row(card, 'K', 'El Rey Hueco (1)', es.cardText.K)}${row(card, 'S1', 'Sirenas (2)', es.cardText.S + ' Si aparecen un espectro, el rey y una sirena, gana la sirena.')}${row(card, 'N', 'Nell Dos Caras (1)', 'Juégala como espectro o como niebla. Eliges al jugarla.')}${row(card, 'F1', 'Niebla (5)', es.cardText.F + ' Si todos juegan niebla, gana la primera.')}
<h3>Puntuación</h3>
<p><b>Apostar 1 o más:</b> 20 puntos por baza si aciertas. Si no, pierdes 10 por cada baza de más o de menos.</p>
<p><b>Apostar 0:</b> ganas 10 por cada carta repartida en esa ronda si no ganas ninguna baza. Si ganas alguna, pierdes lo mismo.</p>
<h3>Puntos extra</h3>
<p>Solo cuentan si acertaste tu apuesta.</p>
<table><tbody><tr><td>14 de faroles, botellas o anclas en una baza que ganaste</td><td>10</td></tr><tr><td>14 de ataúdes en una baza que ganaste</td><td>20</td></tr><tr><td>Sirena capturada por tu espectro</td><td>20</td></tr><tr><td>Espectro capturado por tu Rey Hueco</td><td>30</td></tr><tr><td>Rey Hueco capturado por tu sirena</td><td>40</td></tr></tbody></table>
<h3>Cartas opcionales</h3>
${row(card, 'X', 'El Kraken', o.book ? 'Hunde la baza. Nadie la gana. Empieza quien la habría ganado.' : 'Hunde la baza. Nadie la gana. Empieza el jugador que sigue a quien lo jugó.')}${row(card, 'P', 'La Ballena Pálida', 'Los números pierden su palo y las cartas especiales pierden su poder, así que gana el número más alto. Si hay empate, gana el que se jugó primero. Si no hay números, nadie gana y empieza quien jugó la ballena.')}${row(card, 'G1', 'Botín (2)', es.cardText.G)}
<p>Si salen el Kraken y la ballena, solo cuenta la segunda.</p>
<h3>Poderes de los espectros</h3>
<p>Con esta regla, ganar una baza con una de estas cartas te deja usar su poder enseguida. ${o.book ? 'Solo Tam sirve en la última baza de la ronda.' : 'No sirven en la última baza de la ronda.'}</p>
${Object.entries(POWER_CARDS).map(([k, c]) => row(card, c, es.names[c], es.powers[k].text)).join('')}
<h3>Casi acertar también cuenta</h3>
<p>Con esta puntuación, acertar da 10 puntos por cada carta repartida. Fallar por una da la mitad, y fallar por más no da nada. Los puntos extra siguen la misma regla. Si apuestas todo, te juegas 15 por carta o nada.</p>
<h3>Dos jugadores</h3>
<p>Viejo Percebe, un fantasma, recibe una tercera mano. Siempre juega segundo y voltea su primera carta sin seguir el palo. Si gana una baza, empieza la siguiente. Para él, Nell cuenta como niebla, y nunca suma puntos.</p>
<h3>Ocho jugadores</h3>
<p>Las cartas solo alcanzan para ocho por persona, así que las rondas más largas se quedan en ocho.</p>`,
};
// Messages the rules engine can send, by their English text.
const ERR = {
  'The game has already started.': 'La partida ya empezó.', 'This crew is full. Eight players is the limit.': 'La tripulación está completa. El límite es de ocho jugadores.', 'Someone here already uses that name.': 'Ya hay alguien con ese nombre.',
  'Enter a name first.': 'Primero escribe un nombre.', 'Rules are locked once the game starts.': 'Las reglas no se pueden cambiar durante la partida.', 'You need at least two players.': 'Hacen falta al menos dos jugadores.',
  'Bidding is over for this round.': 'Ya terminaron las apuestas de esta ronda.', 'That bid is out of range.': 'Esa apuesta no es válida.', 'It is not your turn yet.': 'Todavía no es tu turno.', 'You do not hold that card.': 'No tienes esa carta.',
  'You must follow the suit that was led.': 'Debes seguir el palo que salió.', 'Choose how to play Two-Faced Nell.': 'Elige cómo jugar a Nell Dos Caras.', 'You have no power to use right now.': 'No tienes ningún poder que usar ahora.',
  'Choose who leads the next trick.': 'Elige quién empieza la próxima baza.', 'Bet 0, 10 or 20.': 'Arriesga 0, 10 o 20.', 'Choose 2 cards to discard.': 'Elige 2 cartas para descartar.', 'Choose 1 card to discard.': 'Elige 1 carta para descartar.',
  'The round is not over yet.': 'La ronda aún no termina.', 'That player is not in this game.': 'Ese jugador no está en esta partida.', 'This table is too crowded.': 'Hay demasiada gente en esta mesa.', 'Reload the page to join.': 'Recarga la página para entrar.',
  'You are watching this game, not playing.': 'Estás mirando esta partida, no jugando.', 'Only the host can do that.': 'Solo el anfitrión puede hacer eso.',
};

export const LANGS = { en, es };
export const POWER_CARD = POWER_CARDS;
export let L = en;
export function setLang(c) { L = LANGS[c] ?? en; document.documentElement.lang = L.code; }
export function cardText(c, powers) {
  if (c[0] === 'C') return L.coffinText;
  if ('LBA'.includes(c[0])) return L.suitText;
  const who = Object.keys(POWER_CARDS).find((k) => POWER_CARDS[k] === c);
  return L.cardText[c[0]] + (powers && who ? ' ' + L.powers[who].text : '');
}
