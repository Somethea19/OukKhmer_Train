import test from 'node:test';
import assert from 'node:assert/strict';
import { Position } from '../src/game/game-state.js';
import { legalMoves } from '../src/game/move-generator.js';
import { evaluate } from '../src/ai/evaluation.js';
import { Searcher, mateIn } from '../src/ai/minimax.js';
import {
  LEVELS, chooseMove, settingsForRating, updateRating, adaptiveRating, countDecision,
} from '../src/ai/adaptive-ai.js';
import { judgeMove, suggestMoves, gradeLoss } from '../src/ai/analysis.js';
import { nameOf } from './helpers.js';

const at = (text) => Position.fromText(text);
const searcher = new Searcher();
const find = (position, name) => legalMoves(position).find((m) => nameOf(m) === name);

test('the evaluation treats both colours the same', () => {
  const position = Position.start();
  const white = evaluate(position);
  position.makeNull();
  assert.ok(evaluate(position) === white);
});

// Plain minimax without any pruning. Slow, but simple enough to trust.
function plain(position, depth) {
  const moves = legalMoves(position);
  if (!moves.length) return searcherInCheck(position) ? -30000 : 0;
  if (!depth) return evaluate(position);
  let best = -Infinity;
  for (const move of moves) {
    position.make(move);
    best = Math.max(best, -plain(position, depth - 1));
    position.unmake();
  }
  return best;
}
const searcherInCheck = (position) => {
  position.makeNull();
  const attacked = legalMoves(position).some((m) => ((m >> 6) & 63) === position.kings[position.turn ^ 1]);
  position.unmakeNull();
  return attacked;
};

test('alpha-beta finds the same score as plain minimax', () => {
  const pruned = (position, depth, alpha, beta) => {
    const moves = legalMoves(position);
    if (!moves.length) return searcherInCheck(position) ? -30000 : 0;
    if (!depth) return evaluate(position);
    for (const move of moves) {
      position.make(move);
      alpha = Math.max(alpha, -pruned(position, depth - 1, -beta, -alpha));
      position.unmake();
      if (alpha >= beta) break;
    }
    return alpha;
  };
  for (const text of ['r3k3/8/1p1p4/8/2P1P3/8/8/3KN2R w -', '4k3/3q4/2n5/4p3/3P4/2B5/8/3K4 w -']) {
    assert.equal(pruned(at(text), 3, -99999, 99999), plain(at(text), 3));
  }
});

test('the search finds checkmates and wins free pieces', () => {
  const mate = searcher.search(at('7k/8/8/8/8/5K2/R7/1R6 w -'), { maxDepth: 6, timeMs: 3000 }).lines[0];
  assert.equal(mateIn(mate.score), 2);
  const free = searcher.search(at('4k3/8/8/3r4/8/2N5/8/3K4 w -'), { maxDepth: 3, timeMs: 2000 }).lines[0];
  assert.equal(nameOf(free.move), 'c3d5');
});

test('every level always plays a legal move', () => {
  for (const { rating } of Object.values(LEVELS)) {
    const position = Position.start();
    for (let i = 0; i < 6; i++) {
      const { move } = chooseMove(searcher, position, Math.min(rating, 1500));
      assert.ok(legalMoves(position).includes(move));
      position.make(move);
    }
  }
});

test('the search leaves the position untouched, even when time runs out', () => {
  const position = Position.start();
  searcher.search(position, { maxDepth: 40, timeMs: 30 });
  assert.equal(position.toText(), Position.start().toText());
  assert.deepEqual([position.lo, position.stack.length], [Position.start().lo, 0]);
});

test('a higher rating never means weaker settings', () => {
  let last = settingsForRating(500);
  for (let r = 550; r <= 2000; r += 50) {
    const next = settingsForRating(r);
    assert.ok(next.maxDepth >= last.maxDepth && next.margin <= last.margin);
    last = next;
  }
});

test('the rating follows results', () => {
  assert.ok(updateRating(900, 900, 1, 0) > 900);
  assert.ok(updateRating(900, 900, 0, 0) < 900);
  assert.equal(updateRating(900, 900, 0.5, 0), 900);
  assert.ok(updateRating(900, 1500, 1, 0) > updateRating(900, 900, 1, 0));
  assert.equal(adaptiveRating(900, [0, 1, 1, 1]), 975);
  assert.equal(adaptiveRating(900, [1, 0, 0, 0]), 825);
  assert.equal(adaptiveRating(900, [1, 0, 1]), 900);
});

test('the computer counts when it is losing', () => {
  assert.equal(countDecision(at('kr6/8/8/8/8/8/8/KRRN4 b -'), 1), 'board');
  assert.equal(countDecision(at('kr6/8/8/8/8/8/8/KRRN4 b -'), 0), null);
});

test('the coach explains a blunder with the real reply', () => {
  const position = at('3rk3/8/8/8/8/8/3P4/R2K4 w -'.replace('3P4', '8'));
  position.make(find(position, 'd1e2'));
  position.make(find(position, 'd8d5'));
  const judged = judgeMove(searcher, position, find(position, 'a1a5'), { timeMs: 1500, maxDepth: 6 });
  assert.equal(judged.grade, 'blunder');
  assert.equal(judged.type, 'lostMaterial');
  assert.match(judged.problems[0], /Touk d5xa5/);
});

test('the coach recognises checkmate and grades by loss', () => {
  const { moves } = suggestMoves(searcher, at('3k4/8/3K4/8/8/8/8/7R w -'), { timeMs: 1000 });
  assert.deepEqual(moves[0].reasons, ['It is checkmate.']);
  assert.equal(gradeLoss(100, 100), 'best');
  assert.equal(gradeLoss(0, -600), 'blunder');
  assert.equal(gradeLoss(1500, 1300), 'best', 'still completely winning');
});
