// Offline support for every game on the site: one copy of all the files, kept on the phone.
// Opening any game online once stores all of them. Online, pages load fresh from the network
// (so a move link never meets old code); with no signal, or a network that stalls, the saved copy is used.
// Bump VERSION when FILES changes.
const VERSION = 'mosaic-v23';
const FILES = [
  './', 'index.html', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-512.png', 'sfx.js', 'theme.js', 'theme.css',
  'mosaic/', 'mosaic/index.html', 'mosaic/engine.js', 'mosaic/bot.js', 'mosaic/manifest.json', 'mosaic/icon.svg', 'mosaic/icon-180.png', 'mosaic/icon-512.png',
  'chess/', 'chess/index.html', 'chess/engine.js', 'chess/pieces.js', 'chess/bot.js', 'chess/manifest.json', 'chess/icon.svg', 'chess/icon-180.png', 'chess/icon-512.png',
  'sixes/', 'sixes/index.html', 'sixes/engine.js', 'sixes/bot.js', 'sixes/manifest.json', 'sixes/icon.svg', 'sixes/icon-180.png', 'sixes/icon-512.png',
  'sudoku/', 'sudoku/index.html', 'sudoku/engine.js', 'sudoku/manifest.json', 'sudoku/icon.svg', 'sudoku/icon-180.png', 'sudoku/icon-512.png',
  'tower/', 'tower/index.html', 'tower/engine.js', 'tower/manifest.json', 'tower/icon.svg', 'tower/icon-180.png', 'tower/icon-512.png',
  'reckoning/', 'reckoning/index.html', 'reckoning/engine.js', 'reckoning/bot.js', 'reckoning/manifest.json', 'reckoning/icon.svg', 'reckoning/icon-180.png', 'reckoning/icon-512.png',
  'reckoning/art/pirate.jpg', 'reckoning/art/turncoat.jpg', 'reckoning/art/captain.jpg', 'reckoning/art/siren.jpg', 'reckoning/art/flag.jpg', 'reckoning/art/hero.jpg',
  'reckoning/art/anchors.jpg', 'reckoning/art/coins.jpg', 'reckoning/art/compasses.jpg', 'reckoning/art/storms.jpg',
  'reckoning/art/kraken.jpg', 'reckoning/art/whale.jpg', 'reckoning/art/loot.jpg',
  'tally/', 'tally/app.js', 'tally/art.js', 'tally/cards/real/F.webp', 'tally/cards/real/G.webp', 'tally/cards/real/K.webp',
  'tally/cards/real/N.webp', 'tally/cards/real/P.webp', 'tally/cards/real/S.webp', 'tally/cards/real/W1.webp', 'tally/cards/real/W2.webp', 'tally/cards/real/W3.webp',
  'tally/cards/real/W4.webp', 'tally/cards/real/W5.webp', 'tally/cards/real/X.webp', 'tally/cards/toon/F.webp', 'tally/cards/toon/G.webp', 'tally/cards/toon/K.webp',
  'tally/cards/toon/N.webp', 'tally/cards/toon/P.webp', 'tally/cards/toon/S.webp', 'tally/cards/toon/W1.webp', 'tally/cards/toon/W2.webp', 'tally/cards/toon/W3.webp',
  'tally/cards/toon/W4.webp', 'tally/cards/toon/W5.webp', 'tally/cards/toon/X.webp', 'tally/engine.js', 'tally/fonts/grenze-gotisch-latin-600-normal.woff2', 'tally/fonts/grenze-gotisch-latin-800-normal.woff2',
  'tally/fonts/grenze-latin-400-italic.woff2', 'tally/fonts/grenze-latin-400-normal.woff2', 'tally/fonts/grenze-latin-600-normal.woff2', 'tally/grain.png', 'tally/icon-180.png', 'tally/icon.svg',
  'tally/index.html', 'tally/lang.js', 'tally/sound.js', 'tally/manifest.json', 'tally/style.css', 'tally/table.js', 'tally/icon-512.png',
  'duel/', 'duel/index.html', 'duel/style.css', 'duel/cards.js', 'duel/engine.js', 'duel/bot.js', 'duel/app.js', 'duel/audio.js', 'duel/fx.js', 'duel/tale.js', 'duel/build.js', 'duel/manifest.json', 'duel/icon-180.png', 'duel/icon-512.png',
  'duel/art/bannerman.jpg', 'duel/art/mesamare.jpg', 'duel/art/pinepack.jpg', 'duel/art/siegetusk.jpg', 'duel/art/pacthelm.jpg', 'duel/art/doorshield.jpg', 'duel/art/snowknight.jpg', 'duel/art/frostrider.jpg', 'duel/art/pikesquare.jpg',
  'duel/art/archive.jpg', 'duel/art/backdraft.jpg', 'duel/art/banner.jpg', 'duel/art/bargain.jpg', 'duel/art/blackcharm.jpg', 'duel/art/bluecharm.jpg', 'duel/art/bones.jpg',
  'duel/art/burntoash.jpg', 'duel/art/choir.jpg', 'duel/art/cinderfen.jpg', 'duel/art/counsel.jpg', 'duel/art/courtknife.jpg', 'duel/art/crag.jpg', 'duel/art/cryptbaron.jpg',
  'duel/art/dawnwarden.jpg', 'duel/art/dayofruin.jpg', 'duel/art/deepdjinn.jpg', 'duel/art/disarm.jpg', 'duel/art/doomdial.jpg', 'duel/art/dread.jpg', 'duel/art/duneefreet.jpg',
  'duel/art/eldermemory.jpg', 'duel/art/emberwyrm.jpg', 'duel/art/emptymind.jpg', 'duel/art/fen.jpg', 'duel/art/floodthought.jpg', 'duel/art/forge.jpg', 'duel/art/frostengine.jpg',
  'duel/art/graveknight.jpg', 'duel/art/insight.jpg', 'duel/art/irongrip.jpg', 'duel/art/ironram.jpg', 'duel/art/ledger.jpg', 'duel/art/meadow.jpg', 'duel/art/mindspike.jpg',
  'duel/art/mindwraith.jpg', 'duel/art/mirrortwin.jpg', 'duel/art/oathknight.jpg', 'duel/art/orchid.jpg', 'duel/art/pact.jpg', 'duel/art/palecharm.jpg', 'duel/art/pridecub.jpg',
  'duel/art/puppet.jpg', 'duel/art/quarry.jpg', 'duel/art/quench.jpg', 'duel/art/quiettower.jpg', 'duel/art/redcharm.jpg', 'duel/art/saltmeadow.jpg', 'duel/art/sandtyrant.jpg',
  'duel/art/scales.jpg', 'duel/art/scorchedmap.jpg', 'duel/art/shoal.jpg', 'duel/art/siphon.jpg', 'duel/art/skyfire.jpg', 'duel/art/sparkrunner.jpg', 'duel/art/spinfate.jpg',
  'duel/art/stolenhour.jpg', 'duel/art/stormkite.jpg', 'duel/art/sunloop.jpg', 'duel/art/swallowed.jpg', 'duel/art/thumbscrew.jpg', 'duel/art/unmake.jpg', 'duel/art/unspeak.jpg',
  'duel/art/aircastle.jpg', 'duel/art/ambush.jpg', 'duel/art/ashenorb.jpg', 'duel/art/baddreams.jpg', 'duel/art/banish.jpg', 'duel/art/barbedquiver.jpg', 'duel/art/beastcall.jpg',
  'duel/art/blackhand.jpg', 'duel/art/blackmoon.jpg', 'duel/art/blackreservoir.jpg', 'duel/art/blackspring.jpg', 'duel/art/blacksword.jpg', 'duel/art/bonemeadow.jpg', 'duel/art/bonevalley.jpg',
  'duel/art/borderfort.jpg', 'duel/art/borrowed.jpg', 'duel/art/borrowedvoice.jpg', 'duel/art/brasscity.jpg', 'duel/art/breakneck.jpg', 'duel/art/brightanswer.jpg', 'duel/art/brightfinch.jpg',
  'duel/art/burntgrove.jpg', 'duel/art/candlerack.jpg', 'duel/art/captivequeen.jpg', 'duel/art/claywalker.jpg', 'duel/art/coldanswer.jpg', 'duel/art/courtdragon.jpg', 'duel/art/crackeddiamond.jpg',
  'duel/art/debtengine.jpg', 'duel/art/deepreading.jpg', 'duel/art/djinnbinder.jpg', 'duel/art/drainwell.jpg', 'duel/art/dreadengine.jpg', 'duel/art/dreamkeeper.jpg', 'duel/art/driftingisle.jpg',
  'duel/art/drinkdeep.jpg', 'duel/art/drownedfen.jpg', 'duel/art/endlesswell.jpg', 'duel/art/everybodyin.jpg', 'duel/art/fangdragon.jpg', 'duel/art/fenstallion.jpg', 'duel/art/fireward.jpg',
  'duel/art/firstbaron.jpg', 'duel/art/foolshood.jpg', 'duel/art/forestguide.jpg', 'duel/art/forestheart.jpg', 'duel/art/forgehammer.jpg', 'duel/art/forgetmill.jpg', 'duel/art/foundry.jpg',
  'duel/art/giantspire.jpg', 'duel/art/glacierbreak.jpg', 'duel/art/goblinchief.jpg', 'duel/art/goldenavatar.jpg', 'duel/art/grassyvale.jpg', 'duel/art/gravefeeder.jpg', 'duel/art/greatcrusade.jpg',
  'duel/art/greatwind.jpg', 'duel/art/greatworm.jpg', 'duel/art/greencharm.jpg', 'duel/art/greendjinn.jpg', 'duel/art/greenlagoon.jpg', 'duel/art/groundshaker.jpg', 'duel/art/grove.jpg',
  'duel/art/groveape.jpg', 'duel/art/hedgemaze.jpg', 'duel/art/heldbreath.jpg', 'duel/art/highcourt.jpg', 'duel/art/hotanswer.jpg', 'duel/art/hourwalker.jpg', 'duel/art/hungrydark.jpg',
  'duel/art/icerift.jpg', 'duel/art/ironrefusal.jpg', 'duel/art/kindhippo.jpg', 'duel/art/kindrefusal.jpg', 'duel/art/landtithe.jpg', 'duel/art/leapingfire.jpg', 'duel/art/lifethread.jpg',
  'duel/art/longditch.jpg', 'duel/art/longsand.jpg', 'duel/art/lookagain.jpg', 'duel/art/lookingglass.jpg', 'duel/art/manaflood.jpg', 'duel/art/manyfaced.jpg', 'duel/art/market.jpg',
  'duel/art/masterbelow.jpg', 'duel/art/meltingtrail.jpg', 'duel/art/metalhome.jpg', 'duel/art/miserchains.jpg', 'duel/art/muffling.jpg', 'duel/art/nightreturn.jpg', 'duel/art/oldking.jpg',
  'duel/art/oldman.jpg', 'duel/art/oldwillow.jpg', 'duel/art/onemorenight.jpg', 'duel/art/openroad.jpg', 'duel/art/openvein.jpg', 'duel/art/plainsdragon.jpg', 'duel/art/poisonbeetle.jpg',
  'duel/art/quietabbot.jpg', 'duel/art/quietstudy.jpg', 'duel/art/rashbargain.jpg', 'duel/art/recast.jpg', 'duel/art/redmesa.jpg', 'duel/art/redmoon.jpg', 'duel/art/redrage.jpg',
  'duel/art/relicdigger.jpg', 'duel/art/rockrain.jpg', 'duel/art/rotwood.jpg', 'duel/art/runedragon.jpg', 'duel/art/ruststorm.jpg', 'duel/art/sackcity.jpg', 'duel/art/scald.jpg',
  'duel/art/secondspring.jpg', 'duel/art/shrinkqueen.jpg', 'duel/art/sickness.jpg', 'duel/art/silentchapel.jpg', 'duel/art/sleepinggiant.jpg', 'duel/art/slowriver.jpg', 'duel/art/smallhippo.jpg',
  'duel/art/smokemask.jpg', 'duel/art/smokingisle.jpg', 'duel/art/soldier.jpg', 'duel/art/splitflame.jpg', 'duel/art/spreadrot.jpg', 'duel/art/springtide.jpg', 'duel/art/stonegazer.jpg',
  'duel/art/stonerooster.jpg', 'duel/art/stormjar.jpg', 'duel/art/streetpreacher.jpg', 'duel/art/suddengrowth.jpg', 'duel/art/swampregent.jpg', 'duel/art/thankoffering.jpg', 'duel/art/throwgoblin.jpg',
  'duel/art/tripod.jpg', 'duel/art/tumblingmoon.jpg', 'duel/art/turnedsky.jpg', 'duel/art/twinbrothers.jpg', 'duel/art/twourns.jpg', 'duel/art/umberronin.jpg', 'duel/art/whisperingshelves.jpg',
  'duel/art/whitehand.jpg', 'duel/art/wickedvigor.jpg', 'duel/art/wildburst.jpg', 'duel/art/winterstone.jpg', 'duel/art/woodelf.jpg',
];
const WAIT = 4000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.url.includes('.mp4')) return; // video streams in pieces and is too big to keep
  e.respondWith(caches.open(VERSION).then(cache => new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    const saved = () => cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    net.then(finish, async () => finish((await saved()) || Response.error()));
    // A network that hangs (airplane Wi-Fi before login) falls back to the saved copy.
    setTimeout(async () => finish(await saved()), WAIT);
    e.waitUntil(net.catch(() => {}));
  })));
});
