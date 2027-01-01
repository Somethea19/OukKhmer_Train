// The data behind the position editor: a board you can change freely,
// and the checks that decide whether the result can be played.

import { Position } from '../game/game-state.js';
import { KING, NEANG, TREY, pieceToLetter } from '../game/pieces.js';
import { KING_HOME, NEANG_HOME, START_POSITION } from '../game/board.js';
import { hasLegalMove } from '../game/move-generator.js';

export class PositionEditor {
  constructor(text = START_POSITION) { this.load(text); }

  load(text) {
    const position = Position.fromText(text);
    this.board = [...position.board];
    this.turn = position.turn;
    this.allowJumps = position.jumps !== 0;
  }

  clear() {
    this.board.fill(0);
    this.allowJumps = false;
  }

  // Placing a king moves the old one, because there is only one.
  set(square, piece) {
    if ((piece & 7) === KING) this.board = this.board.map((p) => (p === piece ? 0 : p));
    this.board[square] = piece;
  }

  toText() {
    const rows = [];
    for (let rank = 7; rank >= 0; rank--) {
      const row = this.board.slice(rank * 8, rank * 8 + 8)
        .map((p) => (p ? pieceToLetter(p) : '1')).join('');
      rows.push(row.replace(/1+/g, (ones) => ones.length));
    }
    let jumps = '';
    if (this.allowJumps) {
      if (this.board[KING_HOME[0]] === KING) jumps += 'K';
      if (this.board[NEANG_HOME[0]] === NEANG) jumps += 'Q';
      if (this.board[KING_HOME[1]] === (KING | 8)) jumps += 'k';
      if (this.board[NEANG_HOME[1]] === (NEANG | 8)) jumps += 'q';
    }
    return `${rows.join('/')} ${this.turn ? 'b' : 'w'} ${jumps || '-'}`;
  }

  // A message explaining what is wrong, or null when the position is playable.
  problem() {
    const position = Position.fromText(this.toText());
    const problem = position.problem();
    if (problem) return problem;
    for (const color of [0, 1]) {
      const c = color << 3;
      if (position.pieceCounts[TREY | c] + position.pieceCounts[7 | c] > 8) {
        return `${color ? 'Black' : 'White'} has more than 8 Trey and Trey Bork.`;
      }
    }
    return hasLegalMove(position) ? null : 'The side to move has no legal move, so the game is already over.';
  }
}
