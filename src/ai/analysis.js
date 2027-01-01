// The coach. Every sentence here comes from something the engine calculated:
// the line it expects, the pieces captured in that line, or the evaluation terms.

import { KING, TREY, typeOf, colorName, pieceName } from '../game/pieces.js';
import { SES_JUMPS, DIAGONALS, KOUL_STEPS, TREY_CAPTURES, TOUK_RAYS, KING_STEPS, indexToSquare } from '../game/board.js';
import { isAttacked, isInCheck, moveFrom, moveTo, moveFlag, FLAG_PROMOTE, FLAG_JUMP } from '../game/move-generator.js';
import { getStatus } from '../game/rules.js';
import { lineText, moveText } from '../game/notation.js';
import { explainEvaluation, VALUES } from './evaluation.js';
import { mateIn, isMateScore } from './minimax.js';

export const GRADES = {
  best: 'Best move', good: 'Good move', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder',
};
export const MISTAKE_TYPES = {
  missedMate: 'Missed a checkmate',
  allowedMate: 'Allowed a checkmate',
  lostMaterial: 'Lost material',
  missedMaterial: 'Missed winning material',
  positional: 'Weakened the position',
};

// Chance of winning for a given score. 100 points matter a lot in an equal game
// and very little when one side is already winning, so moves are graded with this.
export const winChance = (score) => 1 / (1 + Math.exp(-score / 180));

export function gradeLoss(bestScore, playedScore) {
  const loss = winChance(bestScore) - winChance(playedScore);
  if (loss < 0.02) return 'best';
  if (loss < 0.06) return 'good';
  if (loss < 0.13) return 'inaccuracy';
  if (loss < 0.26) return 'mistake';
  return 'blunder';
}

function attackedSquares(position, square) {
  const piece = position.board[square];
  const color = piece >> 3;
  switch (piece & 7) {
    case 1: return KING_STEPS[square];
    case 3: return KOUL_STEPS[color][square];
    case 4: return SES_JUMPS[square];
    case 5: return TOUK_RAYS[square].map((ray) => ray.find((s) => position.board[s])).filter((s) => s !== undefined);
    case 6: return TREY_CAPTURES[color][square];
    default: return DIAGONALS[square];
  }
}

// Could this piece be taken for free, or by something cheaper?
function isInDanger(position, square) {
  const piece = position.board[square];
  const color = piece >> 3;
  if (!isAttacked(position, square, color ^ 1)) return false;
  if (!isAttacked(position, square, color)) return true;
  for (let s = 0; s < 64; s++) {
    const attacker = position.board[s];
    if (attacker && attacker >> 3 !== color && typeOf(attacker) !== KING
        && VALUES[attacker & 7] < VALUES[piece & 7] && attackedSquares(position, s).includes(square)) return true;
  }
  return false;
}

const joinNames = (pieces) => {
  const counts = new Map();
  for (const piece of pieces) counts.set(pieceName(piece), (counts.get(pieceName(piece)) ?? 0) + 1);
  const parts = [...counts].map(([name, n]) => (n > 1 ? `${n} ${name}` : `a ${name}`));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
};

// Plays out the expected line and reports what changed for the moving side.
function followLine(position, line) {
  const us = position.turn;
  const before = explainEvaluation(position, us);
  const won = [];
  const lost = [];
  let played = 0;
  for (const move of line) {
    const captured = position.board[moveTo(move)];
    if (captured) (position.turn === us ? won : lost).push(captured);
    position.make(move);
    played++;
  }
  const after = explainEvaluation(position, us);
  while (played--) position.unmake();
  const change = Object.fromEntries(Object.keys(before).map((k) => [k, after[k] - before[k]]));
  return { won, lost, change };
}

const TERM_TEXT = {
  position: ['It puts your pieces on stronger squares.', 'Your pieces end up on weaker squares.'],
  mobility: ['It gives your pieces more room to move.', 'Your pieces end up with less room to move.'],
  kingSafety: ['It improves the safety of your king compared with theirs.', 'It leaves your king less safe compared with theirs.'],
  threats: ['It leaves your pieces better protected than theirs.', 'It leaves your pieces less protected.'],
};

// Reasons a move is good, strongest first.
export function reasonsFor(position, { move, score, line }) {
  const us = position.turn;
  const from = moveFrom(move);
  const to = moveTo(move);
  const piece = position.board[from];
  const captured = position.board[to];
  const reasons = [];
  const mate = mateIn(score);
  const wasInDanger = typeOf(piece) !== KING && isInDanger(position, from);
  const wasInCheck = isInCheck(position);

  position.make(move);
  const status = getStatus(position);
  const givesCheck = status.inCheck;
  const nowInDanger = typeOf(piece) !== KING && isInDanger(position, to);
  const targets = nowInDanger ? [] : attackedSquares(position, to).filter((s) => {
    const target = position.board[s];
    return target && target >> 3 !== us
      && (typeOf(target) === KING || VALUES[target & 7] > VALUES[piece & 7] || (typeOf(target) !== TREY && isInDanger(position, s)));
  }).map((s) => position.board[s]);
  position.unmake();

  if (status.reason === 'checkmate') return ['It is checkmate.'];
  if (mate > 0) reasons.push(`It forces checkmate in ${mate} moves.`);
  if (status.over && status.result === 'draw' && score === 0) reasons.push('It ends the game in a draw.');

  const { won, lost, change } = followLine(position, line);
  if (captured && !lost.length) reasons.push(`It captures a ${pieceName(captured)} and gives nothing back.`);
  else if (mate === null && change.material >= 80 && won.length) {
    reasons.push(lost.length
      ? `In the expected line you win ${joinNames(won)} for ${joinNames(lost)}.`
      : `In the expected line you win ${joinNames(won)}.`);
  } else if (captured) reasons.push(`It captures a ${pieceName(captured)}.`);

  if (targets.length >= 2) {
    reasons.push(`It attacks ${targets.length} pieces at once: ${targets.map((t) => (typeOf(t) === KING ? 'the king' : `a ${pieceName(t)}`)).join(' and ')}.`);
  } else if (givesCheck) reasons.push('It gives check (Ouk).');
  if (wasInCheck) reasons.push('It gets your king out of check.');
  if (moveFlag(move) === FLAG_PROMOTE) reasons.push('It promotes the Trey to a Trey Bork.');
  if (moveFlag(move) === FLAG_JUMP) reasons.push(`It uses the ${pieceName(piece)}'s special first move while it is still available.`);
  if (wasInDanger && !nowInDanger && !captured) reasons.push(`It moves your ${pieceName(piece)} out of danger.`);

  if (mate === null && reasons.length < 2) {
    const [term, value] = Object.entries(change).filter(([k]) => k !== 'material')
      .sort((a, b) => b[1] - a[1])[0];
    if (value >= 12) reasons.push(TERM_TEXT[term][0]);
  }
  if (!reasons.length) reasons.push('The engine found nothing better: other moves score the same or lower.');
  return reasons;
}

const packLine = (position, line) => ({
  move: line.move, score: line.score, mate: mateIn(line.score),
  line: lineText(position, line.line), reasons: reasonsFor(position, line),
});

// The top moves with explanations.
export function suggestMoves(searcher, position, { timeMs = 1200, maxDepth = 10, lines = 3 } = {}) {
  const result = searcher.search(position, { timeMs, maxDepth, lines });
  return {
    depth: result.depth,
    moves: result.lines.filter((l) => l.exact).slice(0, lines).map((l) => packLine(position, l)),
  };
}

// Compares the move that was played with the best one.
export function judgeMove(searcher, position, move, { timeMs = 500, maxDepth = 8, thorough = false } = {}) {
  const { lines, depth } = searcher.search(position, { timeMs, maxDepth, thorough, include: move });
  const best = lines[0];
  const played = lines.find((l) => l.move === move);
  const grade = played === best ? 'best' : gradeLoss(best.score, played.score);
  const result = {
    depth, grade, move, score: played.score, mate: mateIn(played.score),
    text: moveText(position, move), line: lineText(position, played.line),
    replies: played.line.slice(1), // move numbers, for playing the line on
    best: packLine(position, best), type: null, problems: [],
  };
  if (grade === 'best' || grade === 'good') {
    result.reasons = reasonsFor(position, played);
    return result;
  }

  const reply = played.line[1];
  const after = followLine(position, played.line);
  const better = followLine(position, best.line);
  let replyText = '';
  if (reply) {
    position.make(move);
    replyText = moveText(position, reply);
    position.unmake();
  }
  if (played.score < 0 && isMateScore(played.score)) {
    result.type = 'allowedMate';
    result.problems.push(`After ${replyText} your opponent can force checkmate in ${Math.abs(mateIn(played.score))}.`);
  } else if (mateIn(best.score) > 0) {
    result.type = 'missedMate';
    result.problems.push(`You had a forced checkmate in ${mateIn(best.score)}, starting with ${result.best.line[0]}.`);
  } else if (after.change.material <= -80) {
    result.type = 'lostMaterial';
    result.problems.push(`${colorName(position.turn ^ 1)} can answer ${replyText}. In the expected line you lose ${joinNames(after.lost) ?? 'material'}${after.won.length ? ` for ${joinNames(after.won)}` : ''}.`);
  } else if (better.change.material >= 80 && better.change.material > after.change.material) {
    result.type = 'missedMaterial';
    result.problems.push(`You missed a chance to win material with ${result.best.line[0]}.`);
  } else {
    result.type = 'positional';
    const [term, value] = Object.entries(after.change)
      .map(([k, v]) => [k, v - better.change[k]]).filter(([k]) => k !== 'material')
      .sort((a, b) => a[1] - b[1])[0];
    result.problems.push(value < -5 ? TERM_TEXT[term][1] : `The best reply, ${replyText}, gives your opponent a better position.`);
  }
  return result;
}

// Short text for a score, always from White's point of view.
export function scoreText(score, turn) {
  const white = turn ? -score : score;
  const mate = mateIn(white);
  if (mate !== null) return mate > 0 ? `White mates in ${mate}` : `Black mates in ${-mate}`;
  const value = (Math.abs(white) / 100).toFixed(1);
  if (value === '0.0') return 'Equal';
  return `${white > 0 ? 'White' : 'Black'} +${value}`;
}

export const squareName = indexToSquare;
