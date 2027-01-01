// The Progress screen: results, estimated strength, common mistakes and backup.

import { MISTAKE_TYPES } from '../ai/analysis.js';
import { CATEGORIES, puzzlesIn } from '../training/puzzles.js';
import { loadGames, replaceGames } from '../storage/game-history.js';
import { dateText } from './analysis-ui.js';
import { el, button } from './dom.js';

const RESULT = { 1: 'Win', 0.5: 'Draw', 0: 'Loss' };
const percent = (value) => `${Math.round(value * 100)}%`;

export class ProgressScreen {
  constructor(root, app) {
    this.root = root;
    this.app = app;
  }

  open() {
    const { progress } = this.app;
    const d = progress.data;
    const fact = (label, value, note) => el('div', { class: 'fact' }, el('dt', {}, label), el('dd', {}, value, note ? el('small', {}, note) : null));
    const last = d.recent.slice(-10);
    const mistakes = Object.entries(d.mistakes).sort((a, b) => b[1] - a[1]);
    this.message = el('p', { role: 'status' });
    const file = el('input', { type: 'file', accept: '.json', hidden: true, onchange: (e) => this.restore(e.target.files[0]) });

    this.root.replaceChildren(
      el('dl', { class: 'facts' },
        fact('Estimated strength', String(d.rating), d.ratedGames < 10 ? `still settling, ${d.ratedGames} rated games` : `after ${d.ratedGames} rated games`),
        fact('Games', String(progress.totalGames), `${d.wins} won, ${d.draws} drawn, ${d.losses} lost`),
        fact('Win rate', progress.totalGames ? percent(progress.winRate) : 'None yet'),
        fact('Last 10 games', last.length ? `${last.reduce((a, g) => a + g.score, 0)} of ${last.length}` : 'None yet', last.length ? 'points, a draw counts half' : null)),
      el('p', { class: 'muted' }, 'Strength is this app\'s own scale: Beginner 700, Intermediate 1100, Advanced 1500, Expert 1900. It is not an official rating.'),
      el('div', { class: 'columns' },
        el('div', {}, el('h2', {}, 'Common mistakes'),
          mistakes.length ? el('table', {}, el('tbody', {}, mistakes.map(([type, n]) => el('tr', {}, el('td', {}, MISTAKE_TYPES[type]), el('td', { class: 'number' }, n)))))
            : el('p', {}, 'Review your games to see which mistakes you make most.'),
          mistakes.length ? el('p', { class: 'muted' }, `Found in ${d.reviewedMoves} reviewed moves.`) : null),
        el('div', {}, el('h2', {}, 'Training'),
          el('table', {}, el('tbody', {}, Object.entries(CATEGORIES).map(([id, { name }]) => {
            const all = puzzlesIn(id, progress);
            const solved = all.filter((p) => d.puzzles[p.id]?.solved).length;
            return el('tr', {}, el('td', {}, name), el('td', { class: 'number' }, `${solved} of ${all.length} solved`));
          }))))),
      el('h2', {}, 'Recent games'),
      d.recent.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Date', 'Opponent', 'Result', 'Strength after'].map((h) => el('th', {}, h)))),
        el('tbody', {}, [...d.recent].reverse().map((g) => el('tr', {}, el('td', {}, dateText(g.date)), el('td', {}, g.opponent),
          el('td', {}, RESULT[g.score]), el('td', {}, g.rated ? g.rating : 'Unrated'))))))
        : el('p', {}, 'Finish a game against the computer to start your record.'),
      el('h2', {}, 'Backup'),
      el('p', {}, 'Your progress is stored only in this browser. Save a copy before clearing browser data or changing computers.'),
      el('div', { class: 'row' }, button('Save a backup', () => this.backup()), button('Restore a backup', () => file.click()), file),
      this.message);
  }

  async backup() {
    try {
      const data = { app: 'ouk-trainer', progress: this.app.progress.data, games: await loadGames() };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      el('a', { href: url, download: `ouk-trainer-${new Date().toISOString().slice(0, 10)}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.message.textContent = 'Backup saved to your downloads folder.';
    } catch (error) {
      this.message.textContent = `The backup failed: ${error.message}`;
    }
  }

  async restore(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'ouk-trainer' || data.progress?.version !== 1 || !Array.isArray(data.games)) throw new Error('this is not an Ouk Trainer backup');
      if (!confirm('Replace your current progress and games with this backup?')) return;
      await replaceGames(data.games);
      this.app.progress.replace(data.progress);
      this.app.progress.save();
      this.open();
      this.message.textContent = 'Backup restored.';
    } catch (error) {
      this.message.textContent = `Nothing was changed: ${error.message}.`;
    }
  }
}
