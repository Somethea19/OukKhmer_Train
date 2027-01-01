// Board geometry. Squares are numbered 0-63: a1 = 0, b1 = 1, ... h8 = 63.
// index = rank * 8 + file, both counted from 0.

const FILES = 'abcdefgh';

export const fileOf = (square) => square & 7;
export const rankOf = (square) => square >> 3;

export function squareToIndex(name) {
  return (Number(name[1]) - 1) * 8 + FILES.indexOf(name[0]);
}

export function indexToSquare(index) {
  return FILES[fileOf(index)] + (rankOf(index) + 1);
}

// White moves up the board (+1 rank), Black moves down (-1 rank).
export const forward = (color) => (color === 0 ? 1 : -1);

// The square a given number of files and ranks away, or -1 when off the board.
export function offset(square, files, ranks) {
  const file = fileOf(square) + files;
  const rank = rankOf(square) + ranks;
  return file >= 0 && file < 8 && rank >= 0 && rank < 8 ? rank * 8 + file : -1;
}

// Precomputed target squares, so the engine never repeats this arithmetic.
const table = (steps) =>
  Array.from({ length: 64 }, (_, square) =>
    steps.map(([f, r]) => offset(square, f, r)).filter((target) => target >= 0));

const DIAGONAL_STEPS = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
const STRAIGHT_STEPS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

export const DIAGONALS = table(DIAGONAL_STEPS);
export const KING_STEPS = table([...STRAIGHT_STEPS, ...DIAGONAL_STEPS]);
export const SES_JUMPS = table([
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
]);
// Indexed by colour, then square.
export const KOUL_STEPS = [0, 1].map((color) => table([...DIAGONAL_STEPS, [0, forward(color)]]));
export const TREY_CAPTURES = [0, 1].map((color) =>
  table([[-1, forward(color)], [1, forward(color)]]));
// The sideways jump of an unmoved king into the next row.
export const KING_JUMPS = [0, 1].map((color) =>
  table([[-2, forward(color)], [2, forward(color)]]));

// For each square, four lists of squares a Touk slides over, nearest first.
export const TOUK_RAYS = Array.from({ length: 64 }, (_, square) =>
  STRAIGHT_STEPS.map(([f, r]) => {
    const ray = [];
    let next = offset(square, f, r);
    while (next >= 0) {
      ray.push(next);
      next = offset(next, f, r);
    }
    return ray;
  }).filter((ray) => ray.length));

// Home squares matter only for the first-move jumps.
export const KING_HOME = [squareToIndex('d1'), squareToIndex('e8')];
export const NEANG_HOME = [squareToIndex('e1'), squareToIndex('d8')];

// A Trey promotes on rank 6 (White) or rank 3 (Black).
export const PROMOTION_RANK = [5, 2];

// Position text: board / side to move / jump rights.
// Jump rights: K and Q for White's king and Neang, k and q for Black's.
export const START_POSITION = 'rnbqkbnr/8/pppppppp/8/8/PPPPPPPP/8/RNBKQBNR w KQkq';
