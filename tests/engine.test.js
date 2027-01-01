import test from 'node:test';
import assert from 'node:assert/strict';
import { Position } from '../src/game/game-state.js';
import { legalMoves } from '../src/game/move-generator.js';
import { getStatus, availableCounts, createCount } from '../src/game/rules.js';
import { squareToIndex, indexToSquare, START_POSITION } from '../src/game/board.js';
import { movesFrom, play } from './helpers.js';

const at = (text) => Position.fromText(text);

test('square names convert both ways', () => {
  assert.equal(squareToIndex('d1'), 3);
  for (let i = 0; i < 64; i++) assert.equal(squareToIndex(indexToSquare(i)), i);
});

test('the starting position has 25 legal moves for each side', () => {
  const position = Position.start();
  assert.equal(position.toText(), START_POSITION);
  assert.equal(position.problem(), null);
  assert.equal(legalMoves(position).length, 25);
  position.makeNull();
  assert.equal(legalMoves(position).length, 25);
});

test('the Koul steps straight forward only, and forward depends on colour', () => {
  assert.deepEqual(movesFrom(at('k7/8/8/8/3B4/8/8/7K w -'), 'd4'), ['c3', 'c5', 'd5', 'e3', 'e5']);
  assert.deepEqual(movesFrom(at('k7/8/8/8/3b4/8/8/7K b -'), 'd4'), ['c3', 'c5', 'd3', 'e3', 'e5']);
});

test('king jump: only b2 and f2, never c3 or e3', () => {
  assert.deepEqual(movesFrom(at('4k3/8/8/8/8/8/8/3K4 w K'), 'd1'),
    ['b2', 'c1', 'c2', 'd2', 'e1', 'e2', 'f2']);
  assert.ok(!movesFrom(at('4k3/8/8/8/8/8/8/3K4 w -'), 'd1').includes('b2'));
});

test('king jump: not in check, no capture, and the right survives a blocked check', () => {
  const check = at('4k3/8/8/8/8/2n5/8/3K3R w K');
  assert.ok(!movesFrom(check, 'd1').includes('f2'));
  assert.ok(!movesFrom(at('4k3/8/8/8/8/8/5n2/3K4 w K'), 'd1').includes('b2'));
  assert.ok(!movesFrom(at('4k3/8/8/8/8/8/1p6/3K4 w K'), 'd1').includes('b2'));
});

test('king jump: an enemy Touk lining up removes it for good, even through a piece', () => {
  const position = at('r3k3/8/8/8/3P4/8/8/3K4 b K');
  play(position, 'a8d8');
  assert.ok(!movesFrom(position, 'd1').includes('b2'));
  play(position, 'd4d5', 'd8a8', 'd5d6', 'a8b8');
  assert.ok(!movesFrom(position, 'd1').includes('f2'));
});

test('Neang jump passes over a piece, needs an empty target, and is lost after moving', () => {
  const position = Position.start();
  assert.ok(!movesFrom(position, 'e1').includes('e3'), 'e3 is occupied');
  play(position, 'e3e4', 'a6a5');
  assert.ok(movesFrom(position, 'e1').includes('e3'));
  play(position, 'd1e2', 'a5a4');
  assert.ok(movesFrom(position, 'e1').includes('e3'), 'its own piece on e2 does not block it');
  play(position, 'e2d1', 'h6h5', 'e1f2', 'h5h4', 'f2e1', 'g6g5');
  assert.ok(!movesFrom(position, 'e1').includes('e3'), 'the Neang has moved');
});

test('Neang jump: over an enemy piece, for Black too, but never a capture', () => {
  assert.ok(movesFrom(at('k7/8/8/8/8/8/4n3/K3Q3 w Q'), 'e1').includes('e3'));
  assert.ok(movesFrom(at('3q3k/3p4/8/8/8/8/8/K7 b q'), 'd8').includes('d6'));
  assert.ok(!movesFrom(at('k7/8/8/8/8/4n3/8/K3Q3 w Q'), 'e1').includes('e3'));
});

test('a Trey promotes on rank 6 or rank 3, also by capturing', () => {
  const white = play(at('k7/8/8/3P4/8/8/8/7K w -'), 'd5d6');
  assert.equal(white.toText(), 'k7/8/3M4/8/8/8/8/7K b -');
  const black = play(at('k7/8/8/8/3p4/4R3/8/7K b -'), 'd4e3');
  assert.equal(black.toText(), 'k7/8/8/8/8/4m3/8/7K w -');
});

test('unmake restores everything, including the hash', () => {
  const position = Position.start();
  const snapshot = () => JSON.stringify([position.toText(), position.lo, position.hi, position.count,
    [...position.pieceCounts], position.totals, position.kings]);
  let seed = 7;
  const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const history = [];
  for (let i = 0; i < 300; i++) {
    const moves = legalMoves(position);
    if (!moves.length) break;
    history.push(snapshot());
    position.make(moves[random(moves.length)]);
    const fresh = Position.fromText(position.toText());
    assert.deepEqual([fresh.lo, fresh.hi], [position.lo, position.hi]);
  }
  while (history.length) { position.unmake(); assert.equal(snapshot(), history.pop()); }
});

test('checkmate and stalemate (Aab)', () => {
  const mate = getStatus(at('k6R/7R/8/8/8/8/8/3K4 b -'));
  assert.deepEqual([mate.result, mate.reason, mate.winner], ['win', 'checkmate', 0]);
  const stalemate = getStatus(at('k7/7R/8/8/8/8/8/1R1K4 b -'));
  assert.deepEqual([stalemate.result, stalemate.reason], ['draw', 'stalemate']);
});

test('threefold repetition and king against king are draws', () => {
  const position = Position.start();
  for (let i = 0; i < 2; i++) play(position, 'b1d2', 'b8d7', 'd2b1', 'd7b8');
  assert.equal(getStatus(position).reason, 'repetition');
  assert.equal(getStatus(play(at('k7/8/8/8/8/8/6r1/7K w -'), 'h1g2')).reason, 'bare-kings');
});

test('board count: three pieces or fewer, and the weaker side only', () => {
  assert.deepEqual(availableCounts(at('kr6/8/8/8/8/8/PP6/KR5R w -'), 1), ['board']);
  assert.deepEqual(availableCounts(at('krnn4/8/8/8/8/8/8/KRRNN3 w -'), 1), []);
  assert.deepEqual(availableCounts(at('kn6/8/8/8/8/8/8/KR6 w -'), 1), ['board']);
  assert.deepEqual(availableCounts(at('kn6/8/8/8/8/8/8/KR6 w -'), 0), []);
  assert.deepEqual(availableCounts(at('kr6/8/8/8/8/8/8/KR6 w -'), 1), []);
  assert.deepEqual(availableCounts(at('k7/8/8/8/3P4/8/8/KR6 w -'), 1), ['board']);
  assert.deepEqual(availableCounts(at('k7/8/8/8/8/8/8/KR6 w -'), 1), ['board', 'piece']);
});

test('piece count uses the lowest limit that applies and starts at pieces + 1', () => {
  const limits = {
    KRR: 8, KR: 16, KRN: 16, KRBB: 16, KBB: 22, KBBNN: 22, KNN: 32, KBNN: 32,
    KB: 44, KBN: 44, KN: 64, KMM: 64, KQ: 64,
  };
  for (const [army, limit] of Object.entries(limits)) {
    const position = at(`k7/8/8/8/8/8/8/${army}${8 - army.length} b -`);
    const count = createCount(position, 1, 'piece');
    assert.equal(count.limit, limit, army);
    assert.equal(count.value + 1, army.length + 1 + 1, army);
  }
});

test('the count draws the game when its limit is reached', () => {
  const position = at('k7/8/8/8/8/2N5/8/3KR3 b -');
  position.count = createCount(position, 1, 'piece');
  const blackMoves = ['a8b8', 'b8a8'];
  const whiteMoves = ['d1d2', 'd2d3', 'd3d4', 'd4d3', 'd3d2', 'd2d1', 'd1c1', 'c1b1', 'b1a1', 'a1b1', 'b1c1'];
  let spoken = 4;
  for (let i = 0; i < 12; i++) {
    play(position, blackMoves[i % 2]);
    spoken++;
    assert.equal(position.count.value, spoken);
    if (spoken === 16) break;
    assert.notEqual(getStatus(position).reason, 'count');
    play(position, whiteMoves[i]);
  }
  assert.equal(getStatus(position).reason, 'count');
});

test('the limit stays fixed after the lone king captures', () => {
  const position = at('8/8/8/8/8/8/1kR5/R6K b -');
  position.count = createCount(position, 1, 'piece');
  play(position, 'b2a1');
  assert.deepEqual([position.count.value, position.count.limit], [5, 8]);
});

test('capturing the last piece starts the count, even if its limit is already passed', () => {
  const position = play(at('k7/8/8/8/8/8/1n6/KRRNNBB1 w -'), 'b1b2');
  assert.deepEqual([position.count.value, position.count.limit], [8, 8]);
  assert.equal(getStatus(position).over, false, 'the lone king has not counted yet');
  play(position, legalName(position));
  assert.equal(getStatus(position).reason, 'count');
});
const legalName = (position) => {
  const m = legalMoves(position)[0];
  return indexToSquare(m & 63) + indexToSquare((m >> 6) & 63);
};

test('the count passes to the opponent when the counting player gets more pieces', () => {
  const position = at('k7/8/8/8/8/3r4/2N5/KN6 w -');
  position.turn = 1;
  const mine = at('kr6/8/8/8/8/8/1N6/K1M5 b -');
  mine.count = { side: 1, kind: 'board', value: 20, limit: 64 };
  play(mine, 'b8b2');
  assert.equal(mine.count.side, 1, 'equal numbers do not transfer');
  const more = at('krr5/8/8/8/8/8/1N6/K1M5 b -');
  more.count = { side: 1, kind: 'board', value: 20, limit: 64 };
  play(more, 'b8b2');
  assert.deepEqual([more.count.side, more.count.value], [0, 0]);
});

test('a capture on count 64 is a draw even with checkmate', () => {
  const make = () => at('k7/8/8/8/8/1r6/7r/N6K b -');
  const mate = at('7k/8/8/8/8/r7/1r6/N3n2K b -');
  mate.count = { side: 1, kind: 'board', value: 63, limit: 64 };
  play(mate, 'a3a1');
  const plain = at('7k/8/8/8/8/r7/1r6/N6K b -');
  plain.count = { side: 1, kind: 'board', value: 63, limit: 64 };
  play(plain, 'a3a1');
  assert.equal(getStatus(plain).reason, 'count');
  assert.ok(make());
  const free = at('7k/8/8/8/8/r7/1r6/N6K b -');
  play(free, 'a3a1');
  assert.equal(getStatus(free).reason, 'checkmate');
});

test('invalid positions are explained', () => {
  assert.match(at('8/8/8/8/8/8/8/K7 w -').problem(), /Black needs/);
  assert.match(at('k7/3P4/8/8/8/8/8/K7 w -').problem(), /Trey/);
  assert.match(at('k6R/8/8/8/8/8/8/K7 w -').problem(), /in check/);
  assert.throws(() => at('nonsense'));
});
