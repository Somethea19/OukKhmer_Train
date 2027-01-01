// Counting rules and game endings. See docs/rules-spec.md, sections 6 to 8.

import { KING, NEANG, KOUL, SES, TOUK, TREY, TREY_BORK } from './pieces.js';
import { hasLegalMove, isInCheck } from './move-generator.js';

// Used only to decide who has "less material" when both sides have the same
// number of pieces. The rules do not give values; these are a project choice.
const COUNT_VALUES = {
  [KING]: 0, [TREY]: 1, [NEANG]: 2, [TREY_BORK]: 2, [KOUL]: 3, [SES]: 4, [TOUK]: 6,
};

export const BOARD_LIMIT = 64;
export const REPETITION_LIMIT = 3;

const number = (position, type, color) => position.pieceCounts[type | (color << 3)];
export const hasTrey = (position) =>
  position.pieceCounts[TREY] + position.pieceCounts[TREY | 8] > 0;
export const isLoneKing = (position, color) => position.totals[color] === 1;

function countMaterial(position, color) {
  let sum = 0;
  for (let type = 1; type <= 7; type++) sum += COUNT_VALUES[type] * number(position, type, color);
  return sum;
}

// The piece-count limit, set by the chasing player's army.
export function pieceCountLimit(position, chaser) {
  const touk = number(position, TOUK, chaser);
  const koul = number(position, KOUL, chaser);
  const ses = number(position, SES, chaser);
  if (touk >= 2) return 8;
  if (touk === 1) return 16;
  if (koul >= 2) return 22;
  if (ses >= 2) return 32;
  if (koul === 1) return 44;
  return 64;
}

// Which counts may this player start now? Returns [], ['board'] or ['board', 'piece'].
export function availableCounts(position, side) {
  const own = position.totals[side];
  const other = position.totals[side ^ 1];
  if (own > 3 || own > other || other === 1) return [];
  if (own === other && countMaterial(position, side) >= countMaterial(position, side ^ 1)) return [];
  return own === 1 && !hasTrey(position) ? ['board', 'piece'] : ['board'];
}

// A count is { side, kind, value, limit }. "value" is the last number spoken;
// it goes up by one each time the counting player moves.
export function createCount(position, side, kind) {
  return kind === 'piece'
    ? {
      side, kind, limit: pieceCountLimit(position, side ^ 1),
      value: position.totals[0] + position.totals[1],
    }
    : { side, kind: 'board', value: 0, limit: BOARD_LIMIT };
}

function shortestCount(position, side) {
  const board = createCount(position, side, 'board');
  if (!isLoneKing(position, side) || hasTrey(position)) return board;
  const piece = createCount(position, side, 'piece');
  return piece.limit - piece.value < board.limit - board.value ? piece : board;
}

// Called after every move, once the board has changed.
export function nextCount(position, mover, captured) {
  const count = position.count;
  const other = mover ^ 1;
  if (!count) {
    // A lone king normally starts counting at once.
    return position.autoCount[other] && isLoneKing(position, other) && !isLoneKing(position, mover)
      && !hasTrey(position) ? createCount(position, other, 'piece') : null;
  }
  if (count.side === mover) {
    const value = count.value + 1;
    if (captured && value < count.limit && position.totals[mover] > position.totals[other]) {
      return shortestCount(position, other); // the count passes to the opponent
    }
    return { ...count, value };
  }
  // The chasing player moved. If only the king is left, use whichever count is shorter.
  if (count.kind === 'board' && isLoneKing(position, count.side) && !hasTrey(position)) {
    const piece = createCount(position, count.side, 'piece');
    if (piece.limit - piece.value < count.limit - count.value) return piece;
  }
  return count;
}

// The count has run out, and the counting player has just moved.
export const isCountFinished = (position) =>
  position.count !== null && position.count.side !== position.turn
  && position.count.value >= position.count.limit;

export const onlyKingsLeft = (position) => position.totals[0] === 1 && position.totals[1] === 1;

// Returns { over, result, reason, winner, inCheck }.
export function getStatus(position) {
  const inCheck = isInCheck(position);
  const draw = (reason) => ({ over: true, result: 'draw', reason, winner: null, inCheck });
  const countFinished = isCountFinished(position);

  if (!hasLegalMove(position)) {
    if (!inCheck) return draw('stalemate');
    // A capture on the last count is a draw even when it gives checkmate.
    if (countFinished && position.lastCapture()) return draw('count');
    return { over: true, result: 'win', reason: 'checkmate', winner: position.turn ^ 1, inCheck };
  }
  if (countFinished) return draw('count');
  if (onlyKingsLeft(position)) return draw('bare-kings');
  if (position.repetitions() >= REPETITION_LIMIT) return draw('repetition');
  return { over: false, result: null, reason: null, winner: null, inCheck };
}
