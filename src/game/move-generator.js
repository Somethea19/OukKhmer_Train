// Where can pieces go? This file knows movement patterns and attacks.
//
// A move is one number: from + to * 64 + flag * 4096.
// Generation has two steps:
//   1. pseudo-legal moves: everything the movement patterns allow
//   2. legal moves: remove those that leave your own king attacked

import { KING, NEANG, KOUL, SES, TOUK, TREY, TREY_BORK } from './pieces.js';
import {
  DIAGONALS, KING_STEPS, SES_JUMPS, KOUL_STEPS, TREY_CAPTURES, KING_JUMPS, TOUK_RAYS,
  PROMOTION_RANK, rankOf,
} from './board.js';

export const FLAG_JUMP = 1;
export const FLAG_PROMOTE = 2;

export const encodeMove = (from, to, flag = 0) => from | (to << 6) | (flag << 12);
export const moveFrom = (move) => move & 63;
export const moveTo = (move) => (move >> 6) & 63;
export const moveFlag = (move) => move >> 12;

// Bits used in position.jumps
export const KING_JUMP_BIT = [1, 4];
export const NEANG_JUMP_BIT = [2, 8];

// Is this square attacked by any piece of the given colour?
// Trick: look outward from the square. If a Ses standing here could reach an
// enemy Ses, then that Ses can reach this square too.
export function isAttacked(position, square, byColor) {
  const board = position.board;
  const c = byColor << 3;
  let list = SES_JUMPS[square];
  for (let i = 0; i < list.length; i++) if (board[list[i]] === (SES | c)) return true;

  list = DIAGONALS[square];
  for (let i = 0; i < list.length; i++) {
    const piece = board[list[i]];
    if (piece === (NEANG | c) || piece === (TREY_BORK | c) || piece === (KOUL | c)) return true;
  }
  // The Koul's straight step and the Trey's capture depend on direction, so look
  // from here in the opposite direction.
  const behind = square + (byColor === 0 ? -8 : 8);
  if (behind >= 0 && behind < 64 && board[behind] === (KOUL | c)) return true;
  list = TREY_CAPTURES[byColor ^ 1][square];
  for (let i = 0; i < list.length; i++) if (board[list[i]] === (TREY | c)) return true;

  list = KING_STEPS[square];
  for (let i = 0; i < list.length; i++) if (board[list[i]] === (KING | c)) return true;

  const rays = TOUK_RAYS[square];
  for (let r = 0; r < rays.length; r++) {
    const ray = rays[r];
    for (let i = 0; i < ray.length; i++) {
      const piece = board[ray[i]];
      if (piece) {
        if (piece === (TOUK | c)) return true;
        break;
      }
    }
  }
  return false;
}

export const isInCheck = (position, color = position.turn) =>
  isAttacked(position, position.kings[color], color ^ 1);

function addSteps(board, from, targets, color, capturesOnly, out) {
  for (let i = 0; i < targets.length; i++) {
    const piece = board[targets[i]];
    if (piece ? piece >> 3 !== color : !capturesOnly) out.push(from | (targets[i] << 6));
  }
}

// With capturesOnly, returns just captures and promotions (used by the AI).
export function pseudoLegalMoves(position, capturesOnly = false, out = []) {
  const { board, turn } = position;
  const step = turn === 0 ? 8 : -8;
  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (!piece || piece >> 3 !== turn) continue;
    switch (piece & 7) {
      case TREY: {
        const flagFor = (to) => (rankOf(to) === PROMOTION_RANK[turn] ? FLAG_PROMOTE : 0);
        const ahead = from + step;
        if (ahead >= 0 && ahead < 64 && !board[ahead]) {
          const flag = flagFor(ahead);
          if (!capturesOnly || flag) out.push(encodeMove(from, ahead, flag));
        }
        for (const to of TREY_CAPTURES[turn][from]) {
          if (board[to] && board[to] >> 3 !== turn) out.push(encodeMove(from, to, flagFor(to)));
        }
        break;
      }
      case SES: addSteps(board, from, SES_JUMPS[from], turn, capturesOnly, out); break;
      case KOUL: addSteps(board, from, KOUL_STEPS[turn][from], turn, capturesOnly, out); break;
      case TREY_BORK: addSteps(board, from, DIAGONALS[from], turn, capturesOnly, out); break;
      case NEANG:
        addSteps(board, from, DIAGONALS[from], turn, capturesOnly, out);
        // First move: two squares forward onto an empty square. A piece in
        // between does not block it.
        if (!capturesOnly && position.jumps & NEANG_JUMP_BIT[turn]
            && !board[from + 2 * step]) {
          out.push(encodeMove(from, from + 2 * step, FLAG_JUMP));
        }
        break;
      case KING:
        addSteps(board, from, KING_STEPS[from], turn, capturesOnly, out);
        // First move: sideways Ses jump into the next row, not while in check.
        if (!capturesOnly && position.jumps & KING_JUMP_BIT[turn] && !isInCheck(position, turn)) {
          for (const to of KING_JUMPS[turn][from]) {
            if (!board[to]) out.push(encodeMove(from, to, FLAG_JUMP));
          }
        }
        break;
      case TOUK: {
        const rays = TOUK_RAYS[from];
        for (let r = 0; r < rays.length; r++) {
          const ray = rays[r];
          for (let i = 0; i < ray.length; i++) {
            const target = board[ray[i]];
            if (!target) {
              if (!capturesOnly) out.push(from | (ray[i] << 6));
              continue;
            }
            if (target >> 3 !== turn) out.push(from | (ray[i] << 6));
            break;
          }
        }
        break;
      }
    }
  }
  return out;
}

// Try each move, keep it if our king is safe afterwards, and take it back.
export function legalMoves(position) {
  const us = position.turn;
  return pseudoLegalMoves(position).filter((move) => {
    position.make(move);
    const safe = !isAttacked(position, position.kings[us], us ^ 1);
    position.unmake();
    return safe;
  });
}

export function hasLegalMove(position) {
  const us = position.turn;
  for (const move of pseudoLegalMoves(position)) {
    position.make(move);
    const safe = !isAttacked(position, position.kings[us], us ^ 1);
    position.unmake();
    if (safe) return true;
  }
  return false;
}
