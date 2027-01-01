// Piece drawings, modelled on turned wooden Ouk pieces. No image files needed.

import { KING, NEANG, KOUL, SES, TOUK, TREY, TREY_BORK, typeOf, colorOf } from '../game/pieces.js';

const base = (w, y = 88) => `<path d="M${50 - w} ${y}h${w * 2}v-5q0-5-6-5h${-(w * 2 - 12)}q-6 0-6 5z"/>`;
const SHAPES = {
  [KING]: `${base(29)}<path d="M28 78q-3-20 10-29h24q13 9 10 29z"/><path d="M36 49q0-9 6-12h16q6 3 6 12z"/><path d="M42 37q1-9 5-12l3-15 3 15q4 3 5 12z"/><path class="line" d="M30 67h40M37 43h26M45 29h10"/>`,
  [NEANG]: `${base(25)}<path d="M31 78q-3-17 9-25h20q12 8 9 25z"/><path d="M39 53q1-10 7-13l4-11 4 11q6 3 7 13z"/><path class="line" d="M33 68h34M41 47h18"/>`,
  [KOUL]: `${base(27)}<path d="M27 78q-2-30 23-33q25 3 23 33z"/><circle cx="50" cy="38" r="8"/><path class="line" d="M29 66h42M34 56h32"/>`,
  [SES]: `${base(28)}<path d="M30 78q-1-16 9-25l-12 5q-7 2-8-5q0-5 7-8l12-12q2-8 9-13l3 7q22 2 24 29q1 12-4 22z"/><circle class="dot" cx="42" cy="39" r="2.8"/><path class="line" d="M59 33q9 9 6 28M33 70h37"/>`,
  [TOUK]: `<path d="M16 84h68v-9q0-5-5-5h-58q-5 0-5 5z"/><path d="M22 70h56v-13q0-5-5-5h-46q-5 0-5 5z"/><path d="M33 52h34v-5q0-5-5-5h-24q-5 0-5 5z"/><path class="line" d="M22 77h56M28 61h44"/>`,
  [TREY]: `<path d="M23 72h54q5 0 4-6q-6-24-31-24t-31 24q-1 6 4 6z"/><path class="line" d="M33 62q17-11 34 0"/>`,
  [TREY_BORK]: `<ellipse cx="50" cy="58" rx="29" ry="17"/><ellipse class="line" cx="50" cy="58" rx="20" ry="10.5"/><path class="dot" d="M50 49l4 6.5 8 2.5-8 2.5-4 6.5-4-6.5-8-2.5 8-2.5z"/>`,
};

export const pieceSvg = (piece) =>
  `<svg class="piece ${colorOf(piece) ? 'black' : 'white'}" viewBox="0 0 100 100" aria-hidden="true">${SHAPES[typeOf(piece)]}</svg>`;
