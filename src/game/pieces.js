// Piece representation.
// A piece is one small number: the type (1-7) plus 8 if it is Black.
// Numbers are faster than objects or strings, and the AI looks at millions of them.

export const WHITE = 0;
export const BLACK = 1;

export const EMPTY = 0;
export const KING = 1;
export const NEANG = 2;
export const KOUL = 3;
export const SES = 4;
export const TOUK = 5;
export const TREY = 6;
export const TREY_BORK = 7;

export const makePiece = (type, color) => type | (color << 3);
export const typeOf = (piece) => piece & 7;
export const colorOf = (piece) => piece >> 3;

export const PIECE_INFO = {
  [KING]: { letter: 'K', name: 'Sdach', khmer: 'ស្ដេច', english: 'king' },
  [NEANG]: { letter: 'Q', name: 'Neang', khmer: 'នាង', english: 'queen' },
  [KOUL]: { letter: 'B', name: 'Koul', khmer: 'គោល', english: 'bishop' },
  [SES]: { letter: 'N', name: 'Ses', khmer: 'សេះ', english: 'knight' },
  [TOUK]: { letter: 'R', name: 'Touk', khmer: 'ទូក', english: 'rook' },
  [TREY]: { letter: 'P', name: 'Trey', khmer: 'ត្រី', english: 'pawn' },
  [TREY_BORK]: { letter: 'M', name: 'Trey Bork', khmer: 'ត្រីបក', english: 'promoted pawn' },
};

const LETTER_TO_TYPE = Object.fromEntries(
  Object.entries(PIECE_INFO).map(([type, info]) => [info.letter, Number(type)]),
);

// Uppercase letters are White, lowercase are Black.
export function pieceToLetter(piece) {
  const letter = PIECE_INFO[typeOf(piece)].letter;
  return colorOf(piece) === WHITE ? letter : letter.toLowerCase();
}

export function letterToPiece(letter) {
  const type = LETTER_TO_TYPE[letter.toUpperCase()];
  if (!type) return EMPTY;
  return makePiece(type, letter === letter.toUpperCase() ? WHITE : BLACK);
}

export const pieceName = (piece) => PIECE_INFO[typeOf(piece)].name;
export const colorName = (color) => (color === WHITE ? 'White' : 'Black');
