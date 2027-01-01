// Training content: verified puzzles and positions to play out against the computer.

import { PUZZLES } from './puzzle-data.js';

export const CATEGORIES = {
  mate: { name: 'Checkmate', goal: (p) => `Find checkmate in ${p.mate}.` },
  tactics: { name: 'Win material', goal: () => 'Find the move that wins material.' },
  defence: { name: 'Defence', goal: () => 'Your opponent threatens something. Find the move that holds.' },
  'king-safety': { name: 'King safety', goal: () => 'Your king is in danger. Find the move that avoids checkmate.' },
  'best-move': { name: 'Best move', goal: () => 'No quick win here. Find the strongest move.' },
  recovery: { name: 'Recovery', goal: () => 'You are behind. Find the move that saves the game.' },
  mine: { name: 'My mistakes', goal: () => 'You went wrong here in your own game. Find a better move.' },
};

export function puzzlesIn(category, progress) {
  return category === 'mine' ? progress.data.myMistakes : PUZZLES.filter((p) => p.category === category);
}

// Next puzzle: new ones first, then those you failed, then the least practised.
export function nextPuzzle(category, progress, lastId, random = Math.random) {
  const list = puzzlesIn(category, progress);
  const choices = list.filter((p) => p.id !== lastId || list.length === 1);
  const priority = (puzzle) => {
    const entry = progress.data.puzzles[puzzle.id];
    if (!entry) return puzzle.level ?? 0;
    return entry.streak === 0 ? 10 : 20 + entry.streak;
  };
  const scored = choices.map((p) => ({ p, order: priority(p) + random() * 0.5 }));
  return scored.sort((a, b) => a.order - b.order)[0]?.p ?? null;
}

// Was this answer right? "judged" is the coach's verdict on the move.
export function isCorrect(puzzle, judged, matesLeft) {
  if (puzzle.category === 'mate') return judged.mate > 0 && judged.mate <= matesLeft;
  return puzzle.solutions.includes(judged.move) || judged.grade === 'best';
}

// Positions to play to the end. "want" is the result you need.
export const SCENARIOS = [
  {
    id: 'two-touk', name: 'Two Touk against the count', want: 'win', side: 0,
    text: '7k/8/8/8/8/5K2/R7/1R6 b -',
    about: 'The count starts at 5 and ends at 8, so you only get three moves. Every one must count.',
  },
  {
    id: 'one-touk', name: 'King and Touk', want: 'win', side: 0,
    text: '4k3/8/8/8/4K3/8/8/R7 w -',
    about: 'Use your king and Touk together to push the lone king to the edge before the count reaches 16.',
  },
  {
    id: 'two-koul', name: 'Two Koul and a Bork', want: 'win', side: 0,
    text: '8/4k3/8/8/2B1KB2/4M3/8/8 w -',
    about: 'No Touk here. Keep the pieces together and finish before the count reaches 22.',
  },
  {
    id: 'touk-ending', name: 'Touk against Ses', want: 'win', side: 0,
    text: '4k3/4n3/1p3pp1/p7/P2PP3/1P3P2/4K3/R7 w -',
    about: 'Your Touk is the stronger piece. Find a way in, and do not let the Ses become active.',
  },
  {
    id: 'lone-king', name: 'Survive the count', want: 'draw', side: 1,
    text: '8/8/3k4/8/3K4/8/8/7R b -',
    about: 'You only have your king. Stay near the centre until the count reaches 16.',
  },
  {
    id: 'behind', name: 'A Koul behind', want: 'draw', side: 0,
    text: 'r3k2r/3nqb2/1p1p1pp1/p1p1p2p/P1P1P2P/1P1P1PP1/3NQ3/R2K3R w -',
    about: 'You are behind. Keep the position safe, look for chances, and save at least a draw.',
  },
];
