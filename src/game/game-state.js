// Position: everything needed to continue a game from this moment.
// make() plays a move and unmake() takes it back. The AI depends on both being fast.

import { KING, NEANG, TOUK, TREY, TREY_BORK, pieceToLetter, letterToPiece } from './pieces.js';
import {
  START_POSITION, KING_HOME, NEANG_HOME, PROMOTION_RANK, fileOf, rankOf,
} from './board.js';
import { KING_JUMP_BIT, NEANG_JUMP_BIT, FLAG_PROMOTE, isInCheck } from './move-generator.js';
import { nextCount } from './rules.js';

// Zobrist hashing: every (piece, square) pair gets a random number. XOR-ing them
// together gives a fingerprint of the position that is cheap to update.
let seed = 0x9e3779b9;
function random32() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (t ^ (t >>> 14)) | 0;
}
const randomTable = (size) => Int32Array.from({ length: size }, random32);
const PIECE_LO = randomTable(16 * 64);
const PIECE_HI = randomTable(16 * 64);
const JUMP_LO = randomTable(16);
const JUMP_HI = randomTable(16);
const TURN_LO = random32();
const TURN_HI = random32();

export class Position {
  constructor() {
    this.board = new Uint8Array(64);
    this.turn = 0;
    this.jumps = 0; // bits: who may still make a first-move jump
    this.kings = [-1, -1];
    this.pieceCounts = new Uint8Array(16);
    this.totals = [0, 0];
    this.count = null; // the running draw count, or null
    this.autoCount = [true, true]; // does a lone king start counting by itself?
    this.lo = 0;
    this.hi = 0;
    this.stack = [];
  }

  static start() {
    return Position.fromText(START_POSITION);
  }

  // Reads text such as "rnbqkbnr/8/.../RNBKQBNR w KQkq". Throws if it is invalid.
  static fromText(text) {
    const position = new Position();
    const [rows, turn = 'w', jumps = '-'] = String(text).trim().split(/\s+/);
    const lines = rows.split('/');
    if (lines.length !== 8) throw new Error('A position needs 8 rows.');
    lines.forEach((line, i) => {
      let file = 0;
      for (const char of line) {
        if (/[1-8]/.test(char)) { file += Number(char); continue; }
        const piece = letterToPiece(char);
        if (!piece || file > 7) throw new Error(`Cannot read row "${line}".`);
        position.place((7 - i) * 8 + file, piece);
        file++;
      }
      if (file !== 8) throw new Error(`Row "${line}" does not have 8 squares.`);
    });
    if (turn !== 'w' && turn !== 'b') throw new Error('The side to move must be w or b.');
    position.turn = turn === 'w' ? 0 : 1;
    // A right only makes sense while the piece stands on its home square.
    for (const color of [0, 1]) {
      const [k, q] = color === 0 ? ['K', 'Q'] : ['k', 'q'];
      if (jumps.includes(k) && position.board[KING_HOME[color]] === (KING | (color << 3))) {
        position.jumps |= KING_JUMP_BIT[color];
      }
      if (jumps.includes(q) && position.board[NEANG_HOME[color]] === (NEANG | (color << 3))) {
        position.jumps |= NEANG_JUMP_BIT[color];
      }
    }
    position.lo ^= JUMP_LO[position.jumps];
    position.hi ^= JUMP_HI[position.jumps];
    if (position.turn) { position.lo ^= TURN_LO; position.hi ^= TURN_HI; }
    return position;
  }

  toText() {
    const rows = [];
    for (let rank = 7; rank >= 0; rank--) {
      let row = '';
      let empty = 0;
      for (let file = 0; file < 8; file++) {
        const piece = this.board[rank * 8 + file];
        if (!piece) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += pieceToLetter(piece);
      }
      rows.push(row + (empty || ''));
    }
    const jumps = ['K', 'Q', 'k', 'q'].filter((_, bit) => this.jumps & (1 << bit)).join('');
    return `${rows.join('/')} ${this.turn ? 'b' : 'w'} ${jumps || '-'}`;
  }

  // Returns a message describing why the position cannot be played, or null.
  problem() {
    for (const color of [0, 1]) {
      const side = color ? 'Black' : 'White';
      if (this.pieceCounts[KING | (color << 3)] !== 1) return `${side} needs exactly one king.`;
      if (this.totals[color] > 16) return `${side} has more than 16 pieces.`;
    }
    for (let square = 0; square < 64; square++) {
      const rank = rankOf(square);
      if (this.board[square] === TREY && (rank < 2 || rank > 4)) {
        return 'A White Trey can only stand on ranks 3 to 5.';
      }
      if (this.board[square] === (TREY | 8) && (rank < 3 || rank > 5)) {
        return 'A Black Trey can only stand on ranks 4 to 6.';
      }
    }
    if (isInCheck(this, this.turn ^ 1)) {
      return `${this.turn ? 'White' : 'Black'} is in check, but it is not their turn.`;
    }
    return null;
  }

  place(square, piece) {
    this.board[square] = piece;
    this.pieceCounts[piece]++;
    this.totals[piece >> 3]++;
    if ((piece & 7) === KING) this.kings[piece >> 3] = square;
    this.lo ^= PIECE_LO[piece * 64 + square];
    this.hi ^= PIECE_HI[piece * 64 + square];
  }

  make(move) {
    const from = move & 63;
    const to = (move >> 6) & 63;
    const { board, turn: us } = this;
    const them = us ^ 1;
    const piece = board[from];
    const captured = board[to];
    const type = piece & 7;
    this.stack.push({
      move, piece, captured, jumps: this.jumps, count: this.count, lo: this.lo, hi: this.hi,
    });

    let lo = this.lo ^ PIECE_LO[piece * 64 + from] ^ TURN_LO;
    let hi = this.hi ^ PIECE_HI[piece * 64 + from] ^ TURN_HI;
    if (captured) {
      this.pieceCounts[captured]--;
      this.totals[them]--;
      lo ^= PIECE_LO[captured * 64 + to];
      hi ^= PIECE_HI[captured * 64 + to];
    }
    let placed = piece;
    if (type === TREY && rankOf(to) === PROMOTION_RANK[us]) {
      placed = TREY_BORK | (us << 3);
      this.pieceCounts[piece]--;
      this.pieceCounts[placed]++;
    }
    board[from] = 0;
    board[to] = placed;
    lo ^= PIECE_LO[placed * 64 + to];
    hi ^= PIECE_HI[placed * 64 + to];
    if (type === KING) this.kings[us] = to;

    if (this.jumps) {
      let jumps = this.jumps;
      if (type === KING) jumps &= ~KING_JUMP_BIT[us];
      if (type === NEANG) jumps &= ~NEANG_JUMP_BIT[us];
      if ((captured & 7) === NEANG) jumps &= ~NEANG_JUMP_BIT[them];
      // A Touk that lines up with the enemy king cancels its jump for good,
      // even if other pieces stand between them.
      if (type === TOUK) {
        const king = this.kings[them];
        if (fileOf(king) === fileOf(to) || rankOf(king) === rankOf(to)) {
          jumps &= ~KING_JUMP_BIT[them];
        }
      }
      if (jumps !== this.jumps) {
        lo ^= JUMP_LO[this.jumps] ^ JUMP_LO[jumps];
        hi ^= JUMP_HI[this.jumps] ^ JUMP_HI[jumps];
        this.jumps = jumps;
      }
    }
    this.lo = lo;
    this.hi = hi;
    if (this.count || this.totals[them] === 1) this.count = nextCount(this, us, captured);
    else if (this.totals[us] === 1) this.count = nextCount(this, us, captured);
    this.turn = them;
  }

  unmake() {
    const undo = this.stack.pop();
    const from = undo.move & 63;
    const to = (undo.move >> 6) & 63;
    const us = this.turn ^ 1;
    if (undo.move >> 12 === FLAG_PROMOTE) {
      this.pieceCounts[this.board[to]]--;
      this.pieceCounts[undo.piece]++;
    }
    this.board[from] = undo.piece;
    this.board[to] = undo.captured;
    if (undo.captured) {
      this.pieceCounts[undo.captured]++;
      this.totals[us ^ 1]++;
    }
    if ((undo.piece & 7) === KING) this.kings[us] = from;
    this.jumps = undo.jumps;
    this.count = undo.count;
    this.lo = undo.lo;
    this.hi = undo.hi;
    this.turn = us;
  }

  // "Pass" the turn. Only the AI search uses this.
  makeNull() {
    this.stack.push({ move: 0, piece: TREY, captured: 0, lo: this.lo, hi: this.hi });
    this.lo ^= TURN_LO;
    this.hi ^= TURN_HI;
    this.turn ^= 1;
  }

  unmakeNull() {
    const undo = this.stack.pop();
    this.lo = undo.lo;
    this.hi = undo.hi;
    this.turn ^= 1;
  }

  lastCapture() {
    return this.stack.length ? this.stack[this.stack.length - 1].captured : 0;
  }

  // How many times has this exact position occurred, including now?
  // Captures and Trey moves cannot be undone, so the search can stop there.
  repetitions() {
    let times = 1;
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const entry = this.stack[i];
      if (entry.captured || (entry.piece & 7) === TREY) break;
      if (entry.lo === this.lo && entry.hi === this.hi) times++;
    }
    return times;
  }
}
