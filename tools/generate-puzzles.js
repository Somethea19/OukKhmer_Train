// Creates training positions from computer games and verifies each one.
// Usage: node tools/generate-puzzles.js <seed> <seconds> [mates|safety]   (prints JSON)
// With "mates" or "safety", one side plays much better, which produces more king attacks.
//
// A position is kept only when a deep search shows that one move is clearly best.

import { Position } from '../src/game/game-state.js';
import { Searcher, mateIn, isMateScore } from '../src/ai/minimax.js';
import { chooseMove } from '../src/ai/adaptive-ai.js';
import { explainEvaluation } from '../src/ai/evaluation.js';
import { legalMoves, isInCheck } from '../src/game/move-generator.js';
import { getStatus } from '../src/game/rules.js';

let seed = Number(process.argv[2] ?? 1) * 99991 + 1;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const end = performance.now() + Number(process.argv[3] ?? 50) * 1000;
const wantSafety = process.argv[4] === 'safety';
const wantMates = process.argv[4] === 'mates' || wantSafety;
const searcher = new Searcher();
const verifier = new Searcher();
const found = [];

// What could the opponent do if we passed?
function threat(position) {
  if (isInCheck(position)) return null;
  position.makeNull();
  const line = searcher.search(position, { maxDepth: 4, timeMs: 200 }).lines[0];
  position.unmakeNull();
  return line?.score ?? null;
}

function classify(position) {
  const quick = searcher.search(position, { maxDepth: wantMates ? 6 : 4, timeMs: 200, lines: 2 }).lines;
  if (quick.length < 3) return null;
  if (quick[0].score - quick[1].score < 70) return null;

  const mate = mateIn(quick[0].score);
  if (mate > 0) {
    if (mate > 3 || wantSafety) return null;
    // "thorough" disables every shortcut, so this is a proof.
    const proof = verifier.search(position, { maxDepth: mate * 2, timeMs: 4000, lines: 2, thorough: true });
    if (proof.depth < mate * 2 || mateIn(proof.lines[0].score) !== mate) return null;
    const second = mateIn(proof.lines[1].score);
    if (second > 0 && second <= mate) return null;
    return { category: 'mate', mate, solutions: [proof.lines[0].move], level: mate };
  }

  if (wantMates && !isMateScore(quick[1].score)) return null;

  const deep = verifier.search(position, { maxDepth: 8, timeMs: 1500, lines: 2 });
  const [best, second] = deep.lines;
  if (deep.depth < 6 || best.move !== quick[0].move || isMateScore(best.score)) return null;
  const gap = best.score - second.score;
  const material = explainEvaluation(position, position.turn).material;
  const capture = position.board[(best.move >> 6) & 63] !== 0;
  const make = (category, level) => ({ category, solutions: [best.move], level });
  const shown = threat(position);

  if (isMateScore(second.score) && second.score < 0 && best.score > -1400) return make('king-safety', 2);
  if (gap >= 180 && material <= -150 && best.score >= -40) return make('recovery', 3);
  if (gap >= 180 && shown !== null && shown >= 150 - material && shown > -best.score + 200 && !capture) return make('defence', 2);
  if (gap >= 170 && best.score - material >= 150) return make('tactics', capture ? 1 : 2);
  if (gap >= 80 && gap < 180 && !capture && Math.abs(best.score) < 400) return make('best-move', 3);
  return null;
}

while (performance.now() < end) {
  const position = Position.start();
  const strongSide = random() < 0.5 ? 0 : 1;
  for (let ply = 0; ply < 140 && performance.now() < end; ply++) {
    if (getStatus(position).over) break;
    if (ply > 14 && !position.count && legalMoves(position).length > 2) {
      const puzzle = classify(position);
      if (puzzle) {
        found.push({ text: position.toText(), ...puzzle });
        ply += 3;
      }
    }
    if (getStatus(position).over) break;
    position.make(chooseMove(searcher, position, 
      wantMates && position.turn === strongSide ? 1350 : 620 + random() * 350, random).move);
  }
}
console.log(JSON.stringify(found));
