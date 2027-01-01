// Minimax search with alpha-beta pruning.
//
// The idea: "I pick my best move, assuming you then pick your best reply."
// We write it in the negamax form: a score good for me is equally bad for you,
// so one function serves both players by flipping the sign.
//
// Alpha is the score I can already force; beta is the score you can already force.
// Once a line is worse for you than something you can avoid, we stop reading it.
//
// Extras that make it faster without changing the idea:
//   iterative deepening  search depth 1, 2, 3... and reuse what was learned
//   move ordering        try promising moves first, so more lines are pruned
//   transposition table  remember positions reached by a different move order
//   quiescence search    finish captures before judging a position

import { pseudoLegalMoves, legalMoves, isAttacked, isInCheck, FLAG_PROMOTE } from '../game/move-generator.js';
import { isCountFinished, onlyKingsLeft } from '../game/rules.js';
import { evaluate, VALUES } from './evaluation.js';

export const INFINITY = 32000;
export const MATE = 30000;
const MATE_ZONE = MATE - 500;
const MAX_PLY = 64;

export const isMateScore = (score) => Math.abs(score) > MATE_ZONE;
// Number of the winner's moves until checkmate (negative: we are being mated).
export function mateIn(score) {
  if (!isMateScore(score)) return null;
  const moves = Math.ceil((MATE - Math.abs(score)) / 2);
  return score > 0 ? moves : -moves;
}

const TABLE_SIZE = 1 << 20;
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;
const TIME_UP = Symbol('time up');

export class Searcher {
  constructor() {
    this.keys = new Int32Array(TABLE_SIZE);
    this.moves = new Int32Array(TABLE_SIZE);
    this.scores = new Int16Array(TABLE_SIZE);
    this.depths = new Int8Array(TABLE_SIZE);
    this.bounds = new Uint8Array(TABLE_SIZE);
    this.killers = Array.from({ length: MAX_PLY + 1 }, () => [0, 0]);
    this.history = new Int32Array(16 * 64);
    this.lines = Array.from({ length: MAX_PLY + 2 }, () => []);
    this.nodes = 0;
  }

  clear() {
    this.bounds.fill(0);
    this.history.fill(0);
  }

  // Finds the best moves. Options:
  //   maxDepth, timeMs  when to stop
  //   lines             how many top moves need an exact score
  //   include           a move that must get an exact score as well
  //   thorough          turn off risky shortcuts (used to verify checkmates)
  // Returns { depth, nodes, lines: [{ move, score, exact, line }] }, best first.
  search(position, {
    maxDepth = 6, timeMs = 1000, lines = 1, include = 0, thorough = false,
  } = {}) {
    this.nodes = 0;
    this.thorough = thorough;
    this.deadline = Infinity;
    this.history.fill(0);
    for (const k of this.killers) { k[0] = 0; k[1] = 0; }
    const stopAt = performance.now() + timeMs;
    const rootSize = position.stack.length;

    let results = legalMoves(position).map((move) => ({ move, score: 0, exact: false, line: [move] }));
    let depthReached = 0;
    if (!results.length) return { depth: 0, nodes: 0, lines: [] };

    for (let depth = 1; depth <= Math.min(maxDepth, MAX_PLY - 20); depth++) {
      const current = [];
      try {
        for (const { move } of results) {
          const exactScores = current.filter((r) => r.exact).map((r) => r.score).sort((a, b) => b - a);
          const alpha = move === include || exactScores.length < lines
            ? -INFINITY : exactScores[lines - 1];
          position.make(move);
          let score;
          if (alpha === -INFINITY) {
            score = -this.negamax(position, depth - 1, -INFINITY, INFINITY, 1, true);
          } else {
            score = -this.negamax(position, depth - 1, -alpha - 1, -alpha, 1, true);
            if (score > alpha) score = -this.negamax(position, depth - 1, -INFINITY, -alpha, 1, true);
          }
          position.unmake();
          current.push({
            move, score, exact: alpha === -INFINITY || score > alpha, line: [move, ...this.lines[1]],
          });
        }
      } catch (error) {
        if (error !== TIME_UP) throw error;
        while (position.stack.length > rootSize) {
          if (position.stack.at(-1).move === 0) position.unmakeNull(); else position.unmake();
        }
        // The best move so far was searched first, so a partial result is still
        // an improvement when we only need one move.
        if (lines === 1 && !include && current.length) {
          const best = current.filter((r) => r.exact).sort((a, b) => b.score - a.score)[0];
          results = [best, ...results.filter((r) => r.move !== best.move)];
        }
        break;
      }
      current.sort((a, b) => (b.exact - a.exact) || b.score - a.score);
      results = current;
      depthReached = depth;
      this.deadline = stopAt; // depth 1 always finishes
      if (performance.now() > stopAt) break;
      const mate = mateIn(results[0].score);
      if (mate !== null && depth >= Math.abs(mate) * 2 + 1 && lines === 1) break;
    }
    return { depth: depthReached, nodes: this.nodes, lines: results };
  }

  slot(position) {
    const count = position.count;
    // The same board with a different count is a different situation.
    return count ? position.lo ^ Math.imul(count.value * 256 + count.limit * 2 + count.side + 1, 0x9e3779b1)
      : position.lo;
  }

  negamax(position, depth, alpha, beta, ply, mayPass) {
    const line = this.lines[ply];
    line.length = 0;
    if ((++this.nodes & 1023) === 0 && performance.now() > this.deadline) throw TIME_UP;

    const us = position.turn;
    const inCheck = isInCheck(position);
    if (isCountFinished(position)) {
      if (!inCheck || position.lastCapture() || legalMoves(position).length) return 0;
      return -MATE + ply;
    }
    if (onlyKingsLeft(position) || position.repetitions() > 1) return 0;
    if (ply >= MAX_PLY) return evaluate(position);

    // A quicker mate elsewhere makes this line irrelevant.
    alpha = Math.max(alpha, -MATE + ply);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    if (inCheck) depth++;
    if (depth <= 0) return this.quiesce(position, alpha, beta, ply, inCheck);

    const isMainLine = beta - alpha > 1;
    const key = this.slot(position);
    const index = (key ^ (key >>> 20)) & (TABLE_SIZE - 1);
    const check = position.hi ^ key;
    let tableMove = 0;
    if (this.bounds[index] && this.keys[index] === check) {
      tableMove = this.moves[index];
      if (!isMainLine && this.depths[index] >= depth) {
        let score = this.scores[index];
        if (score > MATE_ZONE) score -= ply;
        else if (score < -MATE_ZONE) score += ply;
        const bound = this.bounds[index];
        if (bound === EXACT || (bound === LOWER && score >= beta) || (bound === UPPER && score <= alpha)) {
          return score;
        }
      }
    }

    // If passing the turn still leaves us better than beta, a real move will too.
    // Unsafe with few pieces left, where having to move can be a disadvantage.
    if (!this.thorough && mayPass && !isMainLine && !inCheck && depth >= 3 && !position.count
        && position.totals[us] > 4 && beta < MATE_ZONE && beta > -MATE_ZONE
        && evaluate(position) >= beta) {
      position.makeNull();
      const score = -this.negamax(position, depth - 3, -beta, -beta + 1, ply + 1, false);
      position.unmakeNull();
      if (score >= beta) return beta;
    }

    const moves = pseudoLegalMoves(position);
    const order = this.orderScores(position, moves, tableMove, ply);
    const oldAlpha = alpha;
    let best = -INFINITY;
    let bestMove = 0;
    let legal = 0;
    for (let i = 0; i < moves.length; i++) {
      const move = pickNext(moves, order, i);
      const quiet = !position.board[(move >> 6) & 63] && move >> 12 !== FLAG_PROMOTE;
      position.make(move);
      if (isAttacked(position, position.kings[us], us ^ 1)) { position.unmake(); continue; }
      legal++;
      let score;
      if (legal === 1) {
        score = -this.negamax(position, depth - 1, -beta, -alpha, ply + 1, true);
      } else {
        // Later quiet moves are rarely best: look less deeply first.
        const reduce = !this.thorough && quiet && !inCheck && depth >= 3 && legal > 4
          ? (legal > 12 && depth >= 5 ? 2 : 1) : 0;
        score = -this.negamax(position, depth - 1 - reduce, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && reduce) {
          score = -this.negamax(position, depth - 1, -alpha - 1, -alpha, ply + 1, true);
        }
        if (score > alpha && score < beta) {
          score = -this.negamax(position, depth - 1, -beta, -alpha, ply + 1, true);
        }
      }
      position.unmake();
      if (score > best) {
        best = score;
        bestMove = move;
        if (score > alpha) {
          alpha = score;
          const next = this.lines[ply + 1];
          line.length = 0;
          line.push(move);
          for (let k = 0; k < next.length; k++) line.push(next[k]);
          if (alpha >= beta) {
            if (quiet) {
              const killers = this.killers[ply];
              if (killers[0] !== move) { killers[1] = killers[0]; killers[0] = move; }
              this.history[position.board[move & 63] * 64 + ((move >> 6) & 63)] += depth * depth;
            }
            break;
          }
        }
      }
    }
    if (!legal) return inCheck ? -MATE + ply : 0;

    let stored = best;
    if (stored > MATE_ZONE) stored += ply;
    else if (stored < -MATE_ZONE) stored -= ply;
    this.keys[index] = check;
    this.moves[index] = bestMove;
    this.scores[index] = stored;
    this.depths[index] = depth;
    this.bounds[index] = best >= beta ? LOWER : best > oldAlpha ? EXACT : UPPER;
    return best;
  }

  // Keep playing captures until the position is calm.
  quiesce(position, alpha, beta, ply, inCheck) {
    const line = this.lines[ply];
    line.length = 0;
    this.nodes++;
    let best = -INFINITY;
    if (!inCheck) {
      best = evaluate(position);
      if (best >= beta || ply >= MAX_PLY) return best;
      if (best > alpha) alpha = best;
    }
    const us = position.turn;
    const moves = pseudoLegalMoves(position, !inCheck);
    const order = this.orderScores(position, moves, 0, ply);
    for (let i = 0; i < moves.length; i++) {
      const move = pickNext(moves, order, i);
      position.make(move);
      if (isAttacked(position, position.kings[us], us ^ 1)) { position.unmake(); continue; }
      let score;
      if (onlyKingsLeft(position) || isCountFinished(position)) {
        this.lines[ply + 1].length = 0;
        score = 0;
      } else {
        score = -this.quiesce(position, -beta, -alpha, ply + 1, false);
      }
      position.unmake();
      if (score > best) {
        best = score;
        if (score > alpha) {
          alpha = score;
          const next = this.lines[ply + 1];
          line.length = 0;
          line.push(move);
          for (let k = 0; k < next.length; k++) line.push(next[k]);
          if (alpha >= beta) break;
        }
      }
    }
    return best === -INFINITY ? -MATE + ply : best;
  }

  orderScores(position, moves, tableMove, ply) {
    const { board } = position;
    const killers = this.killers[Math.min(ply, MAX_PLY)];
    return moves.map((move) => {
      if (move === tableMove) return 1e9;
      const to = (move >> 6) & 63;
      const victim = board[to];
      // Best captures first: a valuable victim taken by a cheap attacker.
      if (victim) return 1e8 + VALUES[victim & 7] * 1000 - VALUES[board[move & 63] & 7];
      if (move >> 12 === FLAG_PROMOTE) return 9e7;
      if (move === killers[0]) return 8e7;
      if (move === killers[1]) return 7e7;
      return Math.min(this.history[board[move & 63] * 64 + to], 6e7);
    });
  }
}

// Move the best remaining move to position i.
function pickNext(moves, order, i) {
  let best = i;
  for (let j = i + 1; j < moves.length; j++) if (order[j] > order[best]) best = j;
  const move = moves[best];
  moves[best] = moves[i]; moves[i] = move;
  const score = order[best];
  order[best] = order[i]; order[i] = score;
  return move;
}
