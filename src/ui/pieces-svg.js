// Piece drawings: turned Khmer urns, ringed discs and a bridled horse.
// Ivory for White, navy lacquer for Black, both trimmed with gold. They are
// drawn in code on a 100 x 100 grid, so they stay sharp at any size.

import { KING, NEANG, KOUL, SES, TOUK, TREY, TREY_BORK, typeOf, colorOf } from '../game/pieces.js';

// Shading shared by every piece. Each part is lit from the upper left.
const stops = (list) => list.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('');
const DEFS = `<defs>
  <linearGradient id="body-white">${stops([[0, '#e3cba2'], [.25, '#fffdf6'], [.55, '#faeed8'], [.85, '#d8b986'], [1, '#e9d3ab']])}</linearGradient>
  <linearGradient id="body-black">${stops([[0, '#22324d'], [.25, '#5d7ba6'], [.55, '#30486d'], [.85, '#15213a'], [1, '#2c4163']])}</linearGradient>
  <radialGradient id="dome-white" cx=".34" cy=".26" r=".85">${stops([[0, '#fffef9'], [.5, '#f8ebd3'], [1, '#cda873']])}</radialGradient>
  <radialGradient id="dome-black" cx=".34" cy=".26" r=".85">${stops([[0, '#6582ad'], [.5, '#30486d'], [1, '#121c32']])}</radialGradient>
  <linearGradient id="gold">${stops([[0, '#a56f1b'], [.28, '#fff0b0'], [.55, '#e3b043'], [.85, '#94611a'], [1, '#c8932f']])}</linearGradient>
  <radialGradient id="ruby" cx=".35" cy=".3" r=".8">${stops([[0, '#ff9a9a'], [.45, '#d3202f'], [1, '#7a0c18']])}</radialGradient>
</defs>`;

function addShading() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  svg.innerHTML = DEFS;
  document.body.append(svg);
}
if (typeof document !== 'undefined') addShading();

// Building blocks. Every piece is centred on x = 50; "w" is half a width.
const part = (shade, d) => `<path fill="${shade}" d="${d}"/>`;
const gold = (d) => `<path class="gold" d="${d}"/>`;
const ring = (y, w, h = 4) => `<rect class="gold" x="${50 - w}" y="${y}" width="${w * 2}" height="${h}" rx="${h / 2}"/>`;
const shine = (d) => `<path class="shine" d="${d}"/>`;
const shadow = (w, y = 92) => `<ellipse class="shadow" cx="54" cy="${y}" rx="${w}" ry="5"/>`;
const gem = (x, y, r) => `<circle class="gem" cx="${x}" cy="${y}" r="${r}"/>`;

// A flared foot under a gold ring. "y" is the top of the ring.
const foot = (body, y, waist, w) => part(body,
  `M${50 - waist} ${y + 3}C${50 - waist} ${y + 8} ${50 - w} ${y + 8} ${50 - w} 90Q${50 - w} 93 ${53 - w} 93H${47 + w}Q${50 + w} 93 ${50 + w} 90C${50 + w} ${y + 8} ${50 + waist} ${y + 8} ${50 + waist} ${y + 3}z`)
  + ring(y, waist + 2.5);

// The round belly of an urn, from its neck at "top" to its waist at "bottom".
function belly(body, { top, bottom, neck, w, waist }) {
  const mid = top + (bottom - top) * 0.4;
  const low = mid + (bottom - mid) * 0.5;
  return part(body, `M${50 - neck} ${top}C${50 - w * 0.8} ${top + 2} ${50 - w} ${mid - 8} ${50 - w} ${mid}C${50 - w} ${low} ${50 - waist} ${bottom - 8} ${50 - waist} ${bottom}`
    + `H${50 + waist}C${50 + waist} ${bottom - 8} ${50 + w} ${low} ${50 + w} ${mid}C${50 + w} ${mid - 8} ${50 + w * 0.8} ${top + 2} ${50 + neck} ${top}z`)
    + shine(`M${50 - w * 0.62} ${mid - 7}C${50 - w * 0.95} ${mid} ${50 - w * 0.75} ${low} ${50 - w * 0.45} ${low + 3}C${50 - w * 0.6} ${low - 4} ${50 - w * 0.62} ${mid + 2} ${50 - w * 0.62} ${mid - 7}z`);
}

// Three temple towers, the King's badge.
const TOWERS = 'M37 65V62H39V58Q39 55 41 52Q43 55 43 58V60H46V54Q46 49 50 44Q54 49 54 54V60H57V58Q57 55 59 52Q61 55 61 58V62H63V65z';

// Petals hanging under the King's gold collar.
const petals = [-17, -8.5, 0, 8.5, 17].map((x) => {
  const y = 42 - (x * x) / 95;
  return gold(`M${46 + x} ${y - 2}Q${46 + x} ${y + 3} ${50 + x} ${y + 5.5}Q${54 + x} ${y + 3} ${54 + x} ${y - 2}z`);
}).join('');

// A disc seen from above, with turned grooves.
const disc = (body, dome) => shadow(36, 57).replace('ry="5"', 'ry="36"')
  + `<circle fill="${body}" cx="50" cy="52" r="36"/><circle class="groove" fill="${dome}" cx="50" cy="52" r="30.5"/>`;

const SHAPES = {
  // The largest urn: gold crown, petal collar and temple badge.
  [KING]: (body) => shadow(28)
    + foot(body, 79, 12, 24)
    + belly(body, { top: 33, bottom: 80, neck: 18, w: 31, waist: 12 })
    + petals
    + gold('M29 37C32 31 40 31 41 24H59C60 31 68 31 71 37Q50 46 29 37z')
    + '<path class="etch" d="M35 34Q50 39.5 65 34"/>'
    + ring(21, 11.5, 4.5) + ring(17.5, 8)
    + gold('M44 18C41 12 48 9 50 0C52 9 59 12 56 18z')
    + `<path class="badge" d="${TOWERS}"/>` + gem(50, 29, 2.6),
  // The smallest urn, with a tall slender gold spire.
  [NEANG]: (body) => shadow(18)
    + foot(body, 80, 8, 16)
    + belly(body, { top: 47, bottom: 81, neck: 9, w: 19, waist: 8 })
    + gold('M36 50C39 45 44 45 45 39H55C56 45 61 45 64 50Q50 54 36 50z')
    + ring(36.5, 8) + ring(32.5, 5.5)
    + gold('M45.5 33C45.5 27 48.5 23 50 10C51.5 23 54.5 27 54.5 33z'),
  // A broad-shouldered urn with a knob in the colour of its side.
  [KOUL]: (body, dome) => shadow(23)
    + foot(body, 79, 10, 20)
    + belly(body, { top: 37, bottom: 80, neck: 12, w: 26, waist: 10 })
    + gold('M33 40C37 35 42 35 43 30H57C58 35 63 35 67 40Q50 45 33 40z')
    + ring(27, 10)
    + part(dome, 'M43 27C38 19 47 17 50 8C53 17 62 19 57 27z')
    + shine('M45.5 24C43 20 47 18 49 14C48.5 19 46.5 20 47 25z'),
  // A horse's head with a flowing mane and a gold bridle.
  [SES]: (body, dome) => shadow(28)
    + part(dome, 'M29 82C25 62 28 44 36 30C42 20 50 15 58 14L64 2C68 7 69 13 68 18C75 22 79 28 82 35C85 41 91 44 92 50C93 57 88 61 83 59C80 62 75 61 73 57C69 57 65 57 61 56C61 63 69 70 72 82z')
    + part(body, 'M61 14C53 7 43 8 36 12C31 10 26 11 21 15C26 15 28 17 29 19C22 22 17 28 15 36C19 33 22 32 24 33C18 40 16 47 17 53C14 59 11 62 7 64C12 66 16 65 18 64C16 71 17 77 20 82C23 77 27 75 31 74C29 62 34 51 42 44C40 34 47 23 61 14z')
    + '<path class="lock" d="M52 15C41 18 33 25 30 35M37 29C28 36 24 46 24 55M36 42C28 50 25 60 25 70"/>'
    + part(body, 'M59 13C67 14 73 19 74 28C68 27 62 23 58 18z')
    + shine('M47 50C40 58 38 66 39 74C43 70 43 60 50 52z')
    + '<path class="strap-edge" d="M60 20C59 32 63 42 76 47M85 40C79 43 76 49 76 58M60 30L77 28"/>'
    + '<path class="strap" d="M60 20C59 32 63 42 76 47M85 40C79 43 76 49 76 58M60 30L77 28"/>'
    + '<circle class="gold" cx="76.5" cy="47" r="3.2"/>'
    + '<path class="eye" d="M68 36Q72 31 77 35Q73 39 68 36z"/>'
    + '<ellipse class="eye" cx="88" cy="50" rx="1.6" ry="2"/><path class="lock" d="M90 56Q85 57 81 54"/>'
    + '<path class="sash" d="M29 72Q50 80 69 72L72 79Q50 87 28 79z"/>' + gem(50, 79.5, 3.6)
    + part(body, 'M27 86H73V90Q73 93 70 93H30Q27 93 27 90z') + ring(83, 25, 5),
  // A wide, heavy jar with a gold lid.
  [TOUK]: (body) => shadow(36)
    + part(body, 'M27 83H73V90Q73 93 70 93H30Q27 93 27 90z')
    + part(body, 'M32 51C18 52 10 59 10 67C10 76 19 81 28 84H72C81 81 90 76 90 67C90 59 82 52 68 51z')
    + shine('M24 57C14 61 13 69 20 75C19 69 20 62 30 57z')
    + ring(82, 25, 4.5)
    + gold('M27 53C30 46 38 47 40 41H60C62 47 70 46 73 53Q50 59 27 53z')
    + '<path class="etch" d="M35 49.500Q50 53 65 49.5"/>'
    + ring(38, 13)
    + gold('M39 39C39 32 47 31 50 23C53 31 61 32 61 39z'),
  // A turned disc.
  [TREY]: (body, dome) => disc(body, dome)
    + `<circle class="groove" fill="${body}" cx="50" cy="52" r="21"/><circle class="groove" fill="${dome}" cx="50" cy="52" r="12.5"/>`
    + `<circle class="groove" fill="${body}" cx="50" cy="52" r="5"/>`
    + shine('M25 41Q31 28 45 25Q33 31 28 43z'),
  // The Trey turned over: the same disc with a gold rim and a gold lotus.
  [TREY_BORK]: (body, dome) => disc('url(#gold)', dome)
    + [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => `<path class="gold" transform="rotate(${angle} 50 52)" d="M50 48C42 40 44 33 50 26C56 33 58 40 50 48z"/>`).join('')
    + `<circle class="gold" cx="50" cy="52" r="7.5"/>` + gem(50, 52, 4),
};

export function pieceSvg(piece) {
  const color = colorOf(piece) ? 'black' : 'white';
  const drawing = SHAPES[typeOf(piece)](`url(#body-${color})`, `url(#dome-${color})`);
  return `<svg class="piece ${color}" viewBox="0 0 100 100" aria-hidden="true">${drawing}</svg>`;
}
