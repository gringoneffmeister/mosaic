import { L } from './lang.js';

// Two full sets of card pictures, in cards/real and cards/toon.
export const LOOKS = ['real', 'toon'];
const PICTURES = ['K', 'S', 'N', 'G', 'W1', 'W2', 'W3', 'W4', 'W5', 'F', 'X', 'P'];
export let look = 'real';
export const artURL = (k, set = look) => `cards/${set}/${k}.webp`;
export function setLook(set) { look = LOOKS.includes(set) ? set : 'real'; document.documentElement.dataset.look = look; }
// Fetched once the player is through the opening screen, so the first deal never shows blank cards.
export function loadPictures() { for (const k of PICTURES) new Image().src = artURL(k); }

// Suit emblems, 60 x 60, painted in currentColor with cut-outs in --cut.
const SYMBOLS = {
  L: `<path d="M22 13A8 8 0 0 1 38 13" fill="none" stroke="currentColor" stroke-width="3"/><path d="M19 14H41L45 21H15Z" fill="currentColor"/><path d="M17 23H43L40 49H20Z" fill="currentColor"/><path d="M22 26H38L35.6 46H24.4Z" fill="var(--cut)"/><path d="M30 28C35 35 36 38 34 42Q30 47 26 42C24 38 28 35 30 28Z" fill="currentColor"/><path d="M15 51H45V56H15Z" fill="currentColor"/>`,
  B: `<path d="M25 4H35V11H25Z" fill="currentColor"/><path d="M24 13H36V21C36 26 45 27 45 36V52Q45 57 40 57H20Q15 57 15 52V36C15 27 24 26 24 21Z" fill="currentColor"/><path d="M19 35H41V50H19Z" fill="var(--cut)"/><path d="M25 38L35 47M35 38L25 47" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>`,
  A: `<circle cx="30" cy="10" r="5.4" fill="none" stroke="currentColor" stroke-width="3.6"/><path d="M27.6 15H32.4V48H27.6Z" fill="currentColor"/><path d="M17 20H43V25H17Z" fill="currentColor"/><path d="M5 33L16 34L12.6 38C15 45 21 49 30 50C39 49 45 45 47.4 38L44 34L55 33L54 44L51.4 41.4C47 52 39 56 30 58C21 56 13 52 8.6 41.4L6 44Z" fill="currentColor"/>`,
  C: `<path d="M22 3H38L48 19L39 57H21L12 19Z" fill="currentColor"/><path d="M24 7.5H36L43 19.6L35.6 53H24.4L17 19.6Z" fill="none" stroke="var(--cut)" stroke-width="2"/><path d="M28 14H32V21H38V25H32V42H28V25H22V21H28Z" fill="var(--cut)"/>`,
};
export const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(SYMBOLS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 60 60">${v}</symbol>`).join('')}</svg>`;

const key = (c) => (c[0] === 'W' ? c : c[0]);
export const isNumber = (c) => 'LBAC'.includes(c[0]);
export const cardName = (c) => (isNumber(c) ? L.number(c.slice(1), L.suits[c[0]]) : L.names[key(c)]);
export const suitIcon = (s) => `<svg class="suit s-${s}" viewBox="0 0 60 60" aria-hidden="true"><use href="#i-${s}"/></svg>`;

// Inner markup of a card face. `as` shows which side Nell was played on.
export function cardFace(c, as) {
  if (isNumber(c)) return `<span class="face num s-${c[0]}"><b>${c.slice(1)}</b><svg viewBox="0 0 60 60" aria-hidden="true"><use href="#i-${c[0]}"/></svg></span>`;
  const k = key(c), flip = c === 'S2' ? ' style="transform:scaleX(-1)"' : '';
  const label = as === 'pirate' ? L.wraith : as === 'fog' ? L.fog : L.short[k];
  const pic = `<img src="${artURL(k)}" alt="" draggable="false"${flip}>`;
  return `<span class="face art a-${k[0]}">${pic}<i>${label}</i></span>`;
}
