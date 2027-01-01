// Settings, statistics and training progress, kept in localStorage.

import { START_RATING, updateRating } from '../ai/adaptive-ai.js';

const KEY = 'ouk.progress';
const emptyProgress = () => ({
  version: 1,
  rating: START_RATING,
  ratedGames: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  recent: [], // last 30 games: { date, score, opponent, rating }
  mistakes: {}, // type -> how often
  reviewedMoves: 0,
  puzzles: {}, // id -> { tries, solved, streak }
  myMistakes: [], // positions from your own games, for practice
  positions: [], // custom positions: { name, text }
  settings: { level: 'adaptive', side: 'white', autoCount: true, showMoves: true },
});

export class Progress {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = emptyProgress();
    try {
      const saved = JSON.parse(storage.getItem(KEY));
      if (saved?.version === 1) this.replace(saved);
    } catch {
      // Unreadable data: keep a copy and start fresh instead of crashing.
      try { storage.setItem(`${KEY}.broken`, storage.getItem(KEY)); } catch { /* storage is off */ }
    }
  }

  replace(saved) {
    const empty = emptyProgress();
    this.data = { ...empty, ...saved, settings: { ...empty.settings, ...saved.settings } };
  }

  save() {
    try {
      this.storage.setItem(KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  setSetting(name, value) {
    this.data.settings[name] = value;
    this.save();
  }

  // score: 1 win, 0.5 draw, 0 loss. Returns the rating change.
  recordGame({ score, opponent, opponentRating, rated, date = Date.now() }) {
    const d = this.data;
    if (score === 1) d.wins++; else if (score === 0) d.losses++; else d.draws++;
    const before = d.rating;
    if (rated) {
      d.rating = updateRating(d.rating, opponentRating, score, d.ratedGames);
      d.ratedGames++;
    }
    d.recent.push({ date, score, opponent, rated, rating: d.rating });
    d.recent = d.recent.slice(-30);
    this.save();
    return d.rating - before;
  }

  // Removes the newest result again, because its game was undone and goes on.
  takeBackGame(date) {
    const d = this.data;
    const last = d.recent.at(-1);
    if (!last || last.date !== date) return false;
    d.recent.pop();
    if (last.score === 1) d.wins--; else if (last.score === 0) d.losses--; else d.draws--;
    if (last.rated) {
      d.rating = d.recent.at(-1)?.rating ?? START_RATING;
      d.ratedGames--;
    }
    this.save();
    return true;
  }

  get totalGames() { return this.data.wins + this.data.losses + this.data.draws; }

  get winRate() { return this.totalGames ? this.data.wins / this.totalGames : 0; }

  recordReview(types, moves, positions) {
    const d = this.data;
    d.reviewedMoves += moves;
    for (const type of types) d.mistakes[type] = (d.mistakes[type] ?? 0) + 1;
    const known = new Set(d.myMistakes.map((m) => m.text));
    d.myMistakes = [...d.myMistakes, ...positions.filter((p) => !known.has(p.text))].slice(-60);
    this.save();
  }

  recordPuzzle(id, solved) {
    const entry = (this.data.puzzles[id] ??= { tries: 0, solved: 0, streak: 0 });
    entry.tries++;
    if (solved) { entry.solved++; entry.streak++; } else entry.streak = 0;
    this.save();
  }

  addPosition(name, text) {
    this.data.positions = [...this.data.positions.filter((p) => p.name !== name), { name, text }];
    return this.save();
  }

  removePosition(name) {
    this.data.positions = this.data.positions.filter((p) => p.name !== name);
    this.save();
  }
}

// The unfinished game, so that closing the page does not lose it.
const CURRENT = 'ouk.current';
export const currentGame = {
  load() {
    try { return JSON.parse(localStorage.getItem(CURRENT)); } catch { return null; }
  },
  save(value) {
    try { localStorage.setItem(CURRENT, JSON.stringify(value)); } catch { /* storage is off */ }
  },
};
