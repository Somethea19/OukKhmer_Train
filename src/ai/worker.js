// Runs the AI in a separate thread, so the page never freezes while it thinks.

import { Searcher } from './minimax.js';
import { chooseMove } from './adaptive-ai.js';
import { suggestMoves, judgeMove } from './analysis.js';
import { Game } from '../game/game-manager.js';

const searcher = new Searcher();

const jobs = {
  move: ({ position }, { rating }) => chooseMove(searcher, position, rating),
  suggest: ({ position }, options) => suggestMoves(searcher, position, options),
  judge: ({ position }, { move, ...options }) => judgeMove(searcher, position, move, options),
};

self.onmessage = ({ data: { id, type, game, upTo, options } }) => {
  try {
    self.postMessage({ id, result: jobs[type](Game.load(game, upTo), options ?? {}) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
