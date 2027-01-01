// One game from start to finish: history, undo, counting decisions and the result.
// The user interface talks to this class and never decides what is legal.

import { Position } from './game-state.js';
import { START_POSITION } from './board.js';
import { legalMoves, moveFrom } from './move-generator.js';
import { getStatus, availableCounts, createCount, isLoneKing, hasTrey } from './rules.js';
import { moveText } from './notation.js';

export class Game {
  constructor(start = START_POSITION, { autoCount = [true, true] } = {}) {
    this.start = start;
    this.position = Position.fromText(start);
    const problem = this.position.problem();
    if (problem) throw new Error(problem);
    this.position.autoCount = [...autoCount];
    this.moves = [];
    this.texts = [];
    this.counts = [null]; // counts[n] is the running count after n moves
    this.ending = null; // resignation or a declared draw
    const { turn } = this.position;
    if (autoCount[turn] && isLoneKing(this.position, turn) && !hasTrey(this.position)) {
      this.startCount(turn, 'piece');
    }
  }

  // Rebuilds a game from saved data, optionally stopping after some moves.
  static load({ start, moves, counts = [], autoCount }, upTo = moves.length) {
    const game = new Game(start, { autoCount });
    for (let i = 0; i <= upTo; i++) {
      if (i > 0) game.play(moves[i - 1], true);
      if (counts[i] !== undefined) game.setCount(counts[i]);
    }
    return game;
  }

  save() {
    return {
      start: this.start, moves: [...this.moves], counts: [...this.counts],
      autoCount: [...this.position.autoCount],
    };
  }

  get turn() { return this.position.turn; }

  get status() { return this.ending ?? getStatus(this.position); }

  legalMoves(from = null) {
    if (this.status.over) return [];
    const moves = legalMoves(this.position);
    return from === null ? moves : moves.filter((move) => moveFrom(move) === from);
  }

  play(move, trusted = false) {
    if (!trusted && !this.legalMoves().includes(move)) throw new Error('Illegal move.');
    this.texts.push(moveText(this.position, move));
    this.position.make(move);
    this.moves.push(move);
    this.counts.push(this.position.count);
  }

  // Takes back the last decision: a resignation or accepted draw if there was
  // one, otherwise the last move.
  undo() {
    if (this.ending) {
      this.ending = null;
      return true;
    }
    if (!this.moves.length) return false;
    this.moves.pop();
    this.texts.pop();
    this.counts.pop();
    this.position.unmake();
    this.position.count = this.counts.at(-1);
    return true;
  }

  setCount(count) {
    this.position.count = count;
    this.counts[this.moves.length] = count;
  }

  // Counts this player could start right now.
  countChoices(side) {
    return this.status.over || this.position.count ? [] : availableCounts(this.position, side);
  }

  startCount(side, kind) {
    if (!this.countChoices(side).includes(kind)) return false;
    this.setCount(createCount(this.position, side, kind));
    return true;
  }

  stopCount(side) {
    if (this.position.count?.side !== side) return false;
    this.setCount(null);
    return true;
  }

  // While the opponent is counting, the chasing player may accept a draw.
  canDeclareDraw(side) {
    return !this.status.over && this.position.count?.side === (side ^ 1);
  }

  declareDraw(side) {
    if (!this.canDeclareDraw(side)) return false;
    this.ending = { over: true, result: 'draw', reason: 'declared', winner: null, inCheck: false };
    return true;
  }

  resign(side) {
    if (this.status.over) return false;
    this.ending = { over: true, result: 'win', reason: 'resignation', winner: side ^ 1, inCheck: false };
    return true;
  }

  // Pieces each side has lost compared with the starting position.
  captured() {
    const before = Position.fromText(this.start).pieceCounts;
    const now = this.position.pieceCounts;
    return [0, 1].map((color) => {
      const c = color << 3;
      const lost = [];
      for (const type of [5, 4, 3, 2]) {
        for (let i = now[type | c]; i < before[type | c]; i++) lost.push(type | c);
      }
      const treys = (counts) => counts[6 | c] + counts[7 | c];
      for (let i = treys(now); i < treys(before); i++) lost.push(6 | c);
      return lost;
    });
  }
}
