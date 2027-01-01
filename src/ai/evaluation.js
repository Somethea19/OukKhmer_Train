// Position evaluation: how good is this position, in hundredths of a Trey?
//
// Values are chosen for Ouk, not copied from international chess. Nearly every
// piece moves one step at a time, so the Touk towers over the rest, and the
// Neang is a minor piece worth less than a Koul.
//
// The score is built from separate terms. The AI uses the total; the coach uses
// the terms to explain a move.

import { KING, NEANG, KOUL, SES, TOUK, TREY, TREY_BORK } from '../game/pieces.js';
import {
  DIAGONALS, KING_STEPS, SES_JUMPS, KOUL_STEPS, TREY_CAPTURES, TOUK_RAYS, fileOf, rankOf,
} from '../game/board.js';

export const VALUES = [0, 0, 170, 260, 320, 600, 100, 170];

export const TERMS = ['material', 'position', 'mobility', 'kingSafety', 'threats'];
const MATERIAL = 0;
const POSITION = 1;
const MOBILITY = 2;
const KING_SAFETY = 3;
const THREATS = 4;

// 0 at the edge to 3 in the centre.
const CENTRE = Array.from({ length: 64 }, (_, s) =>
  Math.min(fileOf(s), 7 - fileOf(s), rankOf(s), 7 - rankOf(s)));
const DISTANCE = (a, b) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
const CENTRE_WEIGHT = [0, 0, 5, 7, 9, 0, 3, 6];
// Trey: steps already taken toward promotion (it needs only three).
const TREY_ADVANCE = [0, 10, 32, 0];
const KING_HOME_RANK = [14, 10, -4, -22, -36, -45, -45, -45];

// Reused between calls to avoid creating garbage millions of times.
const attacks = [new Uint8Array(64), new Uint8Array(64)];
const treyAttacks = [new Uint8Array(64), new Uint8Array(64)];
const terms = new Int32Array(5);

const soldiers = (counts, color) => {
  const c = color << 3;
  return counts[TOUK | c] * 600 + counts[SES | c] * 320 + counts[KOUL | c] * 260;
};

// Chasing a lone king: push it to the edge and bring the pieces close.
function chaseScore(position, chaser) {
  const { board, kings, pieceCounts, count } = position;
  const target = kings[chaser ^ 1];
  const c = chaser << 3;
  let material = 0;
  let closeness = 0;
  for (let square = 0; square < 64; square++) {
    const piece = board[square];
    if (!piece || piece >> 3 !== chaser) continue;
    const type = piece & 7;
    material += VALUES[type];
    if (type === TREY) material += TREY_ADVANCE[chaser ? 5 - rankOf(square) : rankOf(square) - 2] | 0;
    else if (type !== KING) closeness += 7 - DISTANCE(square, target);
  }
  let score = material + (3 - CENTRE[target]) * 30
    + (14 - DISTANCE(kings[chaser], target) * 2) * 6 + closeness * 3;
  const touk = pieceCounts[TOUK | c];
  const minors = pieceCounts[KOUL | c] + pieceCounts[SES | c];
  const weak = pieceCounts[NEANG | c] + pieceCounts[TREY_BORK | c] + pieceCounts[TREY | c];
  if (!touk && minors + weak <= 1) return score >> 4; // cannot force mate
  if (!touk && minors === 0 && weak <= 2) return score >> 2;
  // The closer the count is to its limit, the closer the game is to a draw.
  if (count) {
    const left = Math.max(0, count.limit - count.value);
    score = Math.round(score * Math.min(1, (left + 1) / 16));
  }
  return score;
}

// Fills the terms (White minus Black) and returns their sum.
function computeTerms(position) {
  const { board, kings, pieceCounts } = position;
  terms.fill(0);
  attacks[0].fill(0); attacks[1].fill(0);
  treyAttacks[0].fill(0); treyAttacks[1].fill(0);
  const enemyPower = [soldiers(pieceCounts, 1), soldiers(pieceCounts, 0)];

  for (let square = 0; square < 64; square++) {
    const piece = board[square];
    if (!piece) continue;
    const color = piece >> 3;
    const sign = color ? -1 : 1;
    const type = piece & 7;
    const own = attacks[color];
    terms[MATERIAL] += sign * VALUES[type];
    let targets = null;
    switch (type) {
      case KING: {
        targets = KING_STEPS[square];
        const homeRank = color ? 7 - rankOf(square) : rankOf(square);
        const danger = Math.min(1, enemyPower[color] / 1800);
        terms[POSITION] += sign * Math.round(
          KING_HOME_RANK[homeRank] * danger + CENTRE[square] * 12 * (1 - danger));
        break;
      }
      case TREY: {
        targets = TREY_CAPTURES[color][square];
        for (const t of targets) treyAttacks[color][t] = 1;
        const steps = color ? 5 - rankOf(square) : rankOf(square) - 2;
        terms[POSITION] += sign * (TREY_ADVANCE[steps] + CENTRE[square] * 3);
        break;
      }
      case TOUK: {
        let free = 0;
        for (const ray of TOUK_RAYS[square]) {
          for (let i = 0; i < ray.length; i++) {
            own[ray[i]]++;
            if (board[ray[i]]) break;
            free++;
          }
        }
        terms[MOBILITY] += sign * free * 4;
        break;
      }
      case SES: targets = SES_JUMPS[square]; break;
      case KOUL: targets = KOUL_STEPS[color][square]; break;
      default: targets = DIAGONALS[square];
    }
    if (targets) {
      let free = 0;
      for (let i = 0; i < targets.length; i++) {
        own[targets[i]]++;
        const target = board[targets[i]];
        if (!target || target >> 3 !== color) free++;
      }
      if (type === SES) terms[MOBILITY] += sign * free * 4;
      else if (type === KOUL) terms[MOBILITY] += sign * free * 2;
      if (type !== KING && type !== TREY) {
        terms[POSITION] += sign * CENTRE[square] * CENTRE_WEIGHT[type];
      }
    }
  }

  for (let color = 0; color < 2; color++) {
    const sign = color ? -1 : 1;
    const around = KING_STEPS[kings[color]];
    let pressure = 0;
    let shield = 0;
    for (let i = 0; i < around.length; i++) {
      pressure += attacks[color ^ 1][around[i]];
      const piece = board[around[i]];
      if (piece && piece >> 3 === color) shield++;
    }
    const danger = enemyPower[color] / 1800;
    terms[KING_SAFETY] += sign * Math.round((Math.min(shield, 3) * 6 - pressure * 9) * danger);
  }

  for (let square = 0; square < 64; square++) {
    const piece = board[square];
    const type = piece & 7;
    if (!piece || type === KING) continue;
    const color = piece >> 3;
    const enemy = color ^ 1;
    const sign = color ? -1 : 1;
    if (type !== TREY && treyAttacks[enemy][square]) terms[THREATS] -= sign * 30;
    else if (attacks[enemy][square] && !attacks[color][square]) terms[THREATS] -= sign * 18;
  }
  return terms[0] + terms[1] + terms[2] + terms[3] + terms[4];
}

// Score from the point of view of the side to move.
export function evaluate(position) {
  const { totals, turn } = position;
  let score;
  if (totals[1] === 1) score = chaseScore(position, 0);
  else if (totals[0] === 1) score = -chaseScore(position, 1);
  else {
    score = computeTerms(position);
    const count = position.count;
    if (count) {
      const chasing = count.side ? score > 0 : score < 0;
      if (chasing) score = Math.round(score * Math.min(1, (count.limit - count.value + 4) / 32));
    }
  }
  return turn ? -score : score;
}

// The separate terms from one player's point of view, for the coach.
export function explainEvaluation(position, color) {
  computeTerms(position);
  const sign = color ? -1 : 1;
  return Object.fromEntries(TERMS.map((name, i) => [name, sign * terms[i]]));
}
