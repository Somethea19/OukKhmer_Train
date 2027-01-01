import { squareToIndex, indexToSquare } from '../src/game/board.js';
import { legalMoves, moveFrom, moveTo } from '../src/game/move-generator.js';

export const nameOf = (move) => indexToSquare(moveFrom(move)) + indexToSquare(moveTo(move));
export const movesFrom = (position, square) =>
  legalMoves(position).filter((m) => moveFrom(m) === squareToIndex(square))
    .map((m) => indexToSquare(moveTo(m))).sort();
export function play(position, ...names) {
  for (const name of names) {
    const move = legalMoves(position).find((m) => nameOf(m) === name);
    if (move === undefined) throw new Error(`${name} is not legal in ${position.toText()}`);
    position.make(move);
  }
  return position;
}
