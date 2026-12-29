// Midnight Orchid: movement and sound. Compares the table before and after each redraw and animates the difference.
(function () {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), S = self.Sfx || new Proxy({}, { get: () => () => {} }), A = self.DuelAudio, E = self.Duel;
  const layer = document.querySelector('#fx'), NS = 'http://www.w3.org/2000/svg';
  let was = null, news = []; // news: what the engine saw happen that hasn't been heard yet
  const heard = ev => { news.push(...ev); }, hear = () => { if (news.length) A.events(news, E.C); news = []; };
  const on = () => !calm.matches;
  const box = e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: e.offsetWidth || r.width, h: e.offsetHeight || r.height }; };
  const el = k => document.querySelector(`#app [data-k="${k}"]`);
  const face = p => document.querySelector(`#app .who[data-p="${p}"] .port`);
  function put(node, b, ms, frames, opt) { // show something above the table for a moment
    node.style.cssText += `;position:fixed;left:${b.x - b.w / 2}px;top:${b.y - b.h / 2}px;width:${b.w}px;height:${b.h}px;margin:0;pointer-events:none`;
    layer.append(node);
    if (frames) node.animate(frames, Object.assign({ duration: ms, fill: 'both', easing: 'ease-out' }, opt));
    setTimeout(() => node.remove(), ms + (opt && opt.delay || 0));
    return node;
  }
  function pop(b, text, cls) {
    if (!on() || !b) return;
    const n = document.createElement('div'); n.className = 'popn ' + cls; n.textContent = text;
    put(n, { x: b.x, y: b.y, w: 90, h: 44 }, 1050, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.25)', opacity: 1, offset: 0.18 }, { transform: 'scale(1)', opacity: 1, offset: 0.65 }, { transform: 'translateY(-26px)', opacity: 0 }]);
  }
  function snap(g) { // what is on screen now, and what the game looked like
    const at = {};
    document.querySelectorAll('#app [data-k]').forEach(e => { at[e.dataset.k] = { b: box(e), e }; });
    was = Object.assign(was || {}, { at });
    return was;
  }
  function facts(g) {
    return { blk: Object.keys(g.blk).length, turn: g.turn, step: g.step, atk: g.atk.slice(), life: g.pl.map(P => P.life), hand: g.pl.map(P => P.hand.slice()), stack: g.stack.map(x => x.i), pre: before(g), pool: Object.values(g.pl[0].pool).reduce((a, n) => a + n, 0),
      bf: Object.fromEntries(g.bf.map(m => [m.id, { dmg: m.dmg, ctl: m.ctl, land: m.d.t === 'land' }])) };
  }
  const forget = () => { was = null; news = []; layer.innerHTML = ''; };

  /* called right after the new table is in the page */
  function play(g, cardHtml, hold) {
    const old = was, now = facts(g); was = now; hear();
    if (!old || !old.bf) { // a fresh table: deal the hand
      if (on()) document.querySelectorAll('#app .hc').forEach((e, i) => e.animate([{ translate: '60px 170px', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 330, delay: i * 55, fill: 'backwards', easing: 'cubic-bezier(.2,.9,.3,1.1)' }));
      return;
    }
    const at = old.at || {};
    let sound = null, fresh = null;
    document.querySelectorAll('#app [data-k]').forEach(e => {
      const k = e.dataset.k, n = box(e), id = +k.slice(1);
      let from = at[k] && at[k].b, ms = 260;
      if (!from) {
        if (e.classList.contains('hc')) { from = { x: innerWidth + 50, y: n.y - 60, w: n.w }; ms = 380; sound = sound || 'draw'; }
        else if (k[0] === 'c') { const f = face(e.dataset.foe ? 1 : 0); from = f && box(f); ms = 340; }
      }
      if (!from || !on()) return;
      const dx = from.x - n.x, dy = from.y - n.y, s = from.w / n.w;
      if (Math.abs(dx) + Math.abs(dy) < 2 && Math.abs(s - 1) < 0.03) return;
      e.style.zIndex = 6; setTimeout(() => { e.style.zIndex = ''; }, ms);
      e.animate([{ translate: `${dx}px ${dy}px`, scale: s }, { translate: '0px 0px', scale: 1 }], { duration: ms, easing: 'cubic-bezier(.25,.8,.3,1)' });
    });
    for (const k in at) if (k[0] === 'c' && !el(k)) { // gone from the screen
      const id = +k.slice(1), b = at[k].b, dead = old.bf[id] && !now.bf[id];
      if (now.bf[id]) { // a land that joined its pile
        const pile = [...document.querySelectorAll('#app [data-ids]')].find(e => e.dataset.ids.split(' ').includes(String(id)));
        if (pile && on()) { const n = box(pile); put(at[k].e, b, 280, [{ translate: '0 0', scale: 1, opacity: 1 }, { translate: `${n.x - b.x}px ${n.y - b.y}px`, scale: 0.25, opacity: 0.5 }]); }
        continue;
      }
      if (on() && !(old.stack.length && !dead && !old.hand[0].includes(id))) put(at[k].e, b, dead ? 480 : 260, dead ? [{ scale: 1, opacity: 1, filter: 'brightness(1)' }, { scale: 1.08, opacity: 1, filter: 'brightness(2.2) sepia(1) hue-rotate(-40deg)', offset: 0.3 }, { scale: 0.6, opacity: 0, filter: 'brightness(.4)' }] : [{ opacity: 1 }, { opacity: 0, translate: '0 -24px' }]);
    }
    for (const id in now.bf) {
      const m = now.bf[id], o = old.bf[id], e = el('c' + id);
      if (!o) { if (m.land) sound = sound === 'arrive' ? sound : 'land'; else sound = 'arrive'; if (!m.land || !fresh) fresh = g.bf.find(x => x.id === +id); }
      if (o && m.dmg > o.dmg && e) { pop(box(e), '−' + (m.dmg - o.dmg), 'bad'); if (on()) e.animate([{ filter: 'brightness(2)' }, { filter: 'brightness(1)' }], 300); }
    }
    for (const p of [0, 1]) {
      const d = now.life[p] - old.life[p], f = d && face(p);
      if (!d || !f) continue;
      const b = box(f); pop({ x: b.x + 118, y: b.y - 8 }, (d > 0 ? '+' : '−') + Math.abs(d), d > 0 ? 'good' : 'bad');
      if (d < 0 && on()) { f.animate([{ translate: '0 0' }, { translate: '-6px 2px' }, { translate: '5px -2px' }, { translate: '-3px 0' }, { translate: '0 0' }], 320); if (d <= -4) document.querySelector('.table').animate([{ translate: '0 0' }, { translate: '0 6px' }, { translate: '0 -4px' }, { translate: '0 0' }], 260); }
      if (d > 0) A.sfx('heal', 0, 0.1); else if (p === 0) { S.buzz(30); if (now.life[0] > 0 && now.life[0] <= 5 && old.life[0] > 5) A.sfx('heart'); }
    }
    const top = g.stack[g.stack.length - 1];
    if (top && !old.stack.includes(top.i)) { sound = 'cast'; if (top.ctl === 1 && top.sp && on()) reveal(cardHtml(top.d), hold || 830); }
    if (now.atk.length && !old.atk.length) sound = 'attack'; else if (now.atk.length && now.blk > old.blk) sound = 'block';
    if (now.turn !== old.turn && g.active === 0) A.sfx('turn', 0, 0.05);
    if (!sound && now.pool > old.pool) sound = 'mana';
    const ink = () => { const P = g.pl[0].pool; return Object.keys(P).sort((a, b) => P[b] - P[a])[0]; };
    if (sound) ({ draw: () => A.sfx('draw'), land: () => A.land(fresh.d), arrive: () => A.arrive(fresh.d, E.isCr(fresh) ? E.pow(g, fresh) : 0), cast: () => A.cast(top.d), attack: () => A.sfx('horn'), block: () => A.sfx('shield'), mana: () => A.sfx('mana', ink()) })[sound]();
    aimLines(g);
  }
  function reveal(html, ms) { // the computer's spell, big enough to read
    const n = document.createElement('div'), w = Math.min(190, innerWidth * 0.46), f = face(1), b = box(f); n.className = 'reveal'; n.innerHTML = html;
    const c = { x: innerWidth / 2, y: innerHeight * 0.4, w, h: w * 1.42 };
    put(n, c, ms, [{ translate: `${b.x - c.x}px ${b.y - c.y}px`, scale: 0.2, opacity: 0.4 }, { translate: '0 0', scale: 1, opacity: 1, offset: 200 / ms }, { translate: '0 0', scale: 1, opacity: 1, offset: 0.8 }, { translate: '0 0', scale: 0.7, opacity: 0 }]);
  }

  /* arrows */
  function arrow(id, a, b, color) {
    let s = document.getElementById(id);
    if (!s) { s = document.createElementNS(NS, 'svg'); s.id = id; s.setAttribute('class', 'arrow'); s.innerHTML = '<path class="gl"/><path/><circle r="13"/>'; layer.append(s); }
    const bend = Math.max(-46, Math.min(46, (b.x - a.x) * 0.25)) || -20, d = `M${a.x} ${a.y} Q${(a.x + b.x) / 2 - bend} ${(a.y + b.y) / 2} ${b.x} ${b.y}`;
    s.style.color = color; s.querySelectorAll('path').forEach(p => p.setAttribute('d', d)); const c = s.querySelector('circle'); c.setAttribute('cx', b.x); c.setAttribute('cy', b.y);
  }
  const unarrow = pre => layer.querySelectorAll('.arrow').forEach(e => { if (e.id.startsWith(pre)) e.remove(); });
  function spot(t) { // where a target is on the screen
    if (t.k === 'pl') return face(t.p);
    if (t.k !== 'bf') return null;
    return document.querySelector(`#app [data-a=perm][data-i="${t.i}"]`) || [...document.querySelectorAll('#app [data-is]')].find(e => e.dataset.is.split(' ').includes(String(t.i)));
  }
  function aimLines(g) {
    unarrow('st');
    const top = g.stack[g.stack.length - 1], m = document.querySelector('.mid'); if (!top || !m) return;
    const a = box(m); (top.tgts || (top.tgt ? [top.tgt] : [])).forEach((t, k) => { const e = spot(t); if (e) arrow('st' + k, { x: a.x, y: a.y }, box(e), top.ctl ? '#e8795f' : '#f2c14e'); });
  }

  /* creatures strike before the damage is shown; resolves when the blow lands */
  const before = g => ['attack', 'block'].includes(g.step) || (g.step === 'damage' && !!g.pend && g.pend.type === 'split'); // creatures haven't struck yet
  const due = g => !!(was && was.atk && was.atk.length && was.pre && !before(g));
  function strike(g, idOf, blk) {
    let n = 0;
    for (const i of was.atk) {
      const e = document.querySelector(`#app .cr[data-i="${i}"]`); if (!e) continue;
      const b = Object.keys(blk).find(k => blk[k] === i), foe = !!e.dataset.foe, to = b !== undefined ? document.querySelector(`#app .cr[data-i="${b}"]`) : face(foe ? 0 : 1); if (!to) continue;
      const A = box(e), B = box(to), k = b !== undefined ? 0.35 : 0.8; n++;
      e.style.zIndex = 8;
      if (on()) e.animate([{ translate: '0 0' }, { translate: `0 ${foe ? -14 : 14}px`, offset: 0.35 }, { translate: `${(B.x - A.x) * k}px ${(B.y - A.y) * k}px`, offset: 0.7 }, { translate: '0 0' }], { duration: 400, easing: 'ease-in' });
    }
    if (n) A.sfx('swing');
    return n && on() ? 270 : 0;
  }
  self.DuelFx = { snap, play, forget, due, strike, arrow, unarrow, spot, box, pop, layer, on, S, heard, hear };
})();
