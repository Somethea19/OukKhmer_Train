// Difficulty levels and the adaptive opponent.
//
// A weaker opponent does two things differently: it looks less far ahead, and it
// sometimes picks a move that is slightly worse than the best one. It never picks
// a move that loses more than "margin", so its moves still make sense.
//
// Ratings here are this app's own scale. They are not official Ouk ratings.

import { isMateScore } from './minimax.js';
import { evaluate } from './evaluation.js';
import { availableCounts } from '../game/rules.js';

export const LEVELS = {
  beginner: { name: 'Beginner', rating: 700 },
  intermediate: { name: 'Intermediate', rating: 1100 },
  advanced: { name: 'Advanced', rating: 1500 },
  expert: { name: 'Expert', rating: 1900 },
};

export const MIN_RATING = 500;
export const MAX_RATING = 2000;
export const START_RATING = 900;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Turns a rating into search settings.
export function settingsForRating(rating) {
  if (rating >= 1850) return { maxDepth: 40, timeMs: 2500, margin: 0 };
  const strength = clamp((rating - 500) / 1350, 0, 1); // 0 = weakest, 1 = nearly expert
  return {
    maxDepth: Math.round(1 + strength * 6),
    timeMs: Math.round(300 + strength * 1200),
    margin: Math.round(160 * (1 - strength) ** 2),
  };
}

export function chooseMove(searcher, position, rating, random = Math.random) {
  const { maxDepth, timeMs, margin } = settingsForRating(rating);
  // A little variety at the start, so games do not all look the same.
  const opening = position.stack.length < 6 && position.totals[0] + position.totals[1] > 28;
  const allowed = opening ? Math.max(margin, 12) : margin;
  const { lines, depth, nodes } = searcher.search(position, {
    maxDepth, timeMs, lines: allowed ? 5 : 1,
  });
  if (!lines.length) return null;
  const best = lines[0];
  let choice = best;
  if (allowed && !isMateScore(best.score)) {
    const candidates = lines.slice(0, 5).filter((l) => l.exact && best.score - l.score <= allowed);
    // Better moves are more likely to be chosen.
    const weights = candidates.map((l) => Math.exp((l.score - best.score) / (allowed / 2)));
    let pick = random() * weights.reduce((a, b) => a + b, 0);
    choice = candidates.find((_, i) => (pick -= weights[i]) <= 0) ?? best;
  }
  return { move: choice.move, score: choice.score, depth, nodes };
}

// Should the computer start or stop counting? Returns 'board', 'piece', 'stop' or null.
export function countDecision(position, side) {
  const score = position.turn === side ? evaluate(position) : -evaluate(position);
  if (position.count?.side === side) return score > 200 ? 'stop' : null;
  if (position.count || score > -150) return null;
  return availableCounts(position, side).at(-1) ?? null;
}

// Elo: compare the result with what the ratings predicted.
export const expectedScore = (own, opponent) => 1 / (1 + 10 ** ((opponent - own) / 400));

export function updateRating(rating, opponentRating, score, gamesPlayed) {
  const speed = gamesPlayed < 10 ? 48 : 24; // learn quickly at first
  const next = rating + speed * (score - expectedScore(rating, opponentRating));
  return Math.round(clamp(next, MIN_RATING, MAX_RATING));
}

// The adaptive opponent plays at your level, and a little above or below it
// after three wins or three losses in a row. "recent" holds scores, newest last.
export function adaptiveRating(playerRating, recent) {
  const last = recent.slice(-3);
  let bonus = 0;
  if (last.length === 3 && last.every((s) => s === 1)) bonus = 75;
  if (last.length === 3 && last.every((s) => s === 0)) bonus = -75;
  return clamp(playerRating + bonus, MIN_RATING, MAX_RATING);
}
