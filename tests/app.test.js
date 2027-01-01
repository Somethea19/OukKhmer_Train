import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game-manager.js';
import { getStatus } from '../src/game/rules.js';
import { legalMoves } from '../src/game/move-generator.js';
import { Position } from '../src/game/game-state.js';
import { Progress } from '../src/storage/progress.js';
import { PositionEditor } from '../src/training/position-editor.js';
import { PUZZLES } from '../src/training/puzzle-data.js';
import { SCENARIOS, CATEGORIES, nextPuzzle } from '../src/training/puzzles.js';
import { nameOf } from './helpers.js';

const play = (game, name) => game.play(game.legalMoves().find((m) => nameOf(m) === name));
const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};

test('a game can be saved, loaded and undone', () => {
  const game = new Game();
  for (const m of ['d3d4', 'e6e5', 'd4e5', 'd6e5']) play(game, m);
  assert.deepEqual(game.texts, ['Trey d3-d4', 'Trey e6-e5', 'Trey d4xe5', 'Trey d6xe5']);
  assert.deepEqual(game.captured().map((x) => x.length), [1, 1]);
  const copy = Game.load(JSON.parse(JSON.stringify(game.save())));
  assert.equal(copy.position.toText(), game.position.toText());
  while (game.undo());
  assert.equal(game.position.toText(), Position.start().toText());
});

test('illegal moves are refused', () => {
  assert.throws(() => new Game().play(0));
});

test('counting: start, stop, restart, undo and accepting a draw', () => {
  const game = new Game('kn6/8/8/8/8/8/8/K5RR b -');
  assert.deepEqual(game.countChoices(1), ['board']);
  assert.ok(game.startCount(1, 'board'));
  play(game, 'b8c6');
  assert.equal(game.position.count.value, 1);
  assert.ok(game.canDeclareDraw(0) && !game.canDeclareDraw(1));
  const copy = Game.load(game.save());
  assert.deepEqual(copy.position.count, game.position.count);
  game.undo();
  assert.equal(game.position.count.value, 0);
  assert.ok(game.stopCount(1));
  game.startCount(1, 'board');
  play(game, 'b8c6');
  assert.ok(game.declareDraw(0));
  assert.equal(game.status.reason, 'declared');
  assert.deepEqual(game.legalMoves(), []);
});

test('undo after the end: a resignation is withdrawn, a checkmate is taken back', () => {
  const game = new Game();
  play(game, 'd3d4');
  game.resign(1);
  assert.ok(game.undo());
  assert.equal(game.status.over, false);
  assert.equal(game.moves.length, 1);
  const mate = new Game('k7/8/1K6/8/8/8/8/7R w -');
  play(mate, 'h1h8');
  assert.equal(mate.status.reason, 'checkmate');
  assert.ok(mate.undo());
  assert.equal(mate.status.over, false);
  assert.ok(mate.legalMoves().length > 0);
});

test('taking back a result restores the statistics', () => {
  const progress = new Progress(memory());
  const start = JSON.stringify(progress.data);
  const game = { opponent: 'x', opponentRating: 900, rated: true };
  progress.recordGame({ ...game, score: 0, date: 1 });
  const first = JSON.stringify(progress.data);
  progress.recordGame({ ...game, score: 1, date: 2 });
  assert.equal(progress.takeBackGame(1), false, 'only the newest result');
  assert.ok(progress.takeBackGame(2));
  assert.equal(JSON.stringify(progress.data), first);
  assert.ok(progress.takeBackGame(1));
  assert.equal(JSON.stringify(progress.data), start);
});

test('a lone king only counts by itself when that option is on', () => {
  assert.equal(new Game('k7/8/8/8/8/8/8/KR6 b -').position.count.value, 3);
  const manual = new Game('k7/8/8/8/8/8/8/KR6 b -', { autoCount: [true, false] });
  assert.equal(manual.position.count, null);
  assert.deepEqual(manual.countChoices(1), ['board', 'piece']);
});

test('progress survives a reload and broken data', () => {
  const storage = memory();
  const progress = new Progress(storage);
  assert.ok(progress.recordGame({ score: 1, opponent: 'x', opponentRating: 900, rated: true }) > 0);
  progress.recordGame({ score: 0.5, opponent: 'x', opponentRating: 900, rated: false });
  progress.recordPuzzle('a', false);
  progress.recordPuzzle('a', true);
  const again = new Progress(storage);
  assert.deepEqual([again.data.wins, again.data.draws, again.data.ratedGames, again.winRate], [1, 1, 1, 0.5]);
  assert.deepEqual(again.data.puzzles.a, { tries: 2, solved: 1, streak: 1 });
  storage.setItem('ouk.progress', '{broken');
  assert.equal(new Progress(storage).totalGames, 0);
  assert.equal(storage.getItem('ouk.progress.broken'), '{broken');
});

test('the position editor round-trips and reports problems', () => {
  const editor = new PositionEditor();
  assert.equal(editor.toText(), Position.start().toText());
  assert.equal(editor.problem(), null);
  editor.set(20, 1); // a second White king replaces the first
  assert.equal(editor.board.filter((p) => p === 1).length, 1);
  editor.clear();
  assert.match(editor.problem(), /king/);
});

// Brute force: can the side to move force checkmate within n moves?
function forcesMate(position, n) {
  return legalMoves(position).some((move) => moveForcesMate(position, move, n));
}
function moveForcesMate(position, move, n) {
  position.make(move);
  const status = getStatus(position);
  let result = status.reason === 'checkmate';
  if (!status.over && n > 1 && (n > 2 || legalMoves(position).length < 30)) {
    result = legalMoves(position).every((reply) => {
      position.make(reply);
      const ok = !getStatus(position).over && forcesMate(position, n - 1);
      position.unmake();
      return ok;
    });
  }
  position.unmake();
  return result;
}

test('every puzzle is legal and its checkmate is proven by brute force', () => {
  const ids = new Set();
  for (const puzzle of PUZZLES) {
    assert.ok(!ids.has(puzzle.id) && CATEGORIES[puzzle.category], puzzle.id);
    ids.add(puzzle.id);
    const { position } = new Game(puzzle.text);
    assert.equal(getStatus(position).over, false);
    for (const move of puzzle.solutions) {
      assert.ok(legalMoves(position).includes(move), puzzle.id);
      if (puzzle.mate) {
        assert.ok(moveForcesMate(position, move, puzzle.mate), `${puzzle.id} is not mate in ${puzzle.mate}`);
        if (puzzle.mate > 1) assert.ok(!moveForcesMate(position, move, puzzle.mate - 1), puzzle.id);
      }
    }
  }
});

test('practice positions are playable and puzzles rotate', () => {
  for (const s of SCENARIOS) assert.equal(new Game(s.text).status.over, false, s.id);
  const progress = new Progress(memory());
  const first = nextPuzzle('mate', progress, null);
  assert.notEqual(nextPuzzle('mate', progress, first.id).id, first.id);
  assert.equal(nextPuzzle('mine', progress, null), null);
});
