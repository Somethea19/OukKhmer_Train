// Turns moves into readable text, such as "Ses b1-d2" or "Touk a1xa6+".

import { PIECE_INFO, typeOf } from './pieces.js';
import { indexToSquare } from './board.js';
import { moveFrom, moveTo, moveFlag, FLAG_PROMOTE, isInCheck, hasLegalMove } from './move-generator.js';

export function moveText(position, move) {
  const from = moveFrom(move);
  const to = moveTo(move);
  const name = PIECE_INFO[typeOf(position.board[from])].name;
  const separator = position.board[to] ? 'x' : '-';
  position.make(move);
  const check = isInCheck(position);
  const suffix = check ? (hasLegalMove(position) ? '+' : '#') : '';
  position.unmake();
  const promotion = moveFlag(move) === FLAG_PROMOTE ? '=Bork' : '';
  return `${name} ${indexToSquare(from)}${separator}${indexToSquare(to)}${promotion}${suffix}`;
}

// Text for a whole line of moves. Leaves the position unchanged.
export function lineText(position, moves, limit = 6) {
  const texts = [];
  const shown = moves.slice(0, limit);
  for (const move of shown) {
    texts.push(moveText(position, move));
    position.make(move);
  }
  shown.forEach(() => position.unmake());
  return texts;
}
