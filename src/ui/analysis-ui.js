// The Review screen: finished games, move by move, with the coach's verdicts.

import { Game } from '../game/game-manager.js';
import { colorName } from '../game/pieces.js';
import { AiClient } from '../ai/ai-client.js';
import { GRADES } from '../ai/analysis.js';
import { loadGames, saveGame, deleteGame } from '../storage/game-history.js';
import { BoardView } from './board-ui.js';
import { verdictView } from './coach-view.js';
import { REASONS } from './game-ui.js';
import { el, button } from './dom.js';

export const dateText = (time) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const SERIOUS = ['mistake', 'blunder'];

export class ReviewScreen {
  constructor(root, app) {
    this.app = app;
    this.root = root;
    this.record = null;
  }

  async open() {
    if (this.record) return;
    await this.openList();
  }

  async openList() {
    this.stop();
    this.record = null;
    let games;
    try { games = await loadGames(); } catch {
      this.root.replaceChildren(el('p', { class: 'notice' }, 'The browser would not open the saved games.'));
      return;
    }
    if (this.record) return; // a game was opened while the list was loading
    this.root.replaceChildren(el('h2', {}, 'Your games'),
      games.length ? el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {},
        ['Date', 'Opponent', 'You played', 'Result', 'Moves', 'Review', ''].map((h) => el('th', {}, h)))),
      el('tbody', {}, games.map((g) => el('tr', {},
        el('td', {}, dateText(g.date)), el('td', {}, g.opponent),
        el('td', {}, g.you === null ? 'Both' : colorName(g.you)),
        el('td', {}, `${this.resultText(g)} ${REASONS[g.reason]}`),
        el('td', {}, Math.ceil(g.game.moves.length / 2)),
        el('td', {}, g.review ? 'Done' : 'Not yet'),
        el('td', {}, el('div', { class: 'row' }, button('Open', () => this.show(g), { class: 'btn small' }),
          button('Delete', async () => { if (confirm('Delete this game?')) { await deleteGame(g.id); this.openList(); } }, { class: 'btn small' })))))))) 
        : el('p', {}, 'Finish a game and it will appear here, ready to review.'));
  }

  resultText(g) {
    if (g.winner === null) return 'Draw';
    if (g.you === null) return `${colorName(g.winner)} won`;
    return g.winner === g.you ? 'You won' : 'You lost';
  }

  async openGame(id) {
    const record = (await loadGames().catch(() => [])).find((g) => g.id === id);
    if (record) this.show(record);
  }

  show(record) {
    this.stop();
    this.record = record;
    this.full = Game.load(record.game);
    this.first = Game.load(record.game, 0).turn;
    this.ply = 0; // how many moves are shown
    const boardRoot = el('div');
    this.board = new BoardView(boardRoot);
    this.board.setFlipped(record.you === 1);
    this.summary = el('div', { class: 'status', role: 'status' });
    this.coachBox = el('div', { class: 'coach', 'aria-live': 'polite' });
    this.movesBox = el('ol', { class: 'moves clickable' });
    const step = (to) => () => this.goTo(to());
    this.root.replaceChildren(button('Back to your games', () => this.openList()), el('div', { class: 'layout' },
      el('div', { class: 'board-side' }, boardRoot, el('div', { class: 'row steps' },
        button('Start', step(() => 0)), button('Previous', step(() => this.ply - 1)),
        button('Next', step(() => this.ply + 1)), button('End', step(() => this.full.moves.length)))),
      el('div', { class: 'panel' }, this.summary, this.coachBox, el('h2', {}, 'Moves'), this.movesBox)));
    this.goTo(0);
    this.renderSummary();
  }

  moverOf(index) { return (this.first + index) % 2; }

  goTo(ply) {
    this.ply = Math.max(0, Math.min(this.full.moves.length, ply));
    const game = Game.load(this.record.game, this.ply);
    const verdict = this.record.review?.[this.ply - 1];
    this.board.update({
      board: game.position.board, lastMove: game.moves.at(-1) ?? null,
      check: game.status.inCheck ? game.position.kings[game.turn] : null,
      arrows: verdict && verdict.problems.length ? [{ move: verdict.best.move, kind: 'best' }] : [],
    });
    if (verdict) {
      this.coachBox.replaceChildren(verdictView(verdict, this.moverOf(this.ply - 1)),
        verdict.problems.length ? el('p', { class: 'muted' }, 'The arrow shows the better move.') : '');
    } else this.coachBox.replaceChildren();
    this.renderMoves();
  }

  renderMoves() {
    const cell = (i) => {
      if (i < 0 || i >= this.full.moves.length) return el('span', {}, i < 0 ? '…' : '');
      const grade = this.record.review?.[i]?.grade;
      return el('button', {
        type: 'button', class: `move ${i === this.ply - 1 ? 'active' : ''}`, onclick: () => this.goTo(i + 1),
        'aria-current': i === this.ply - 1 ? 'true' : null,
      }, this.full.texts[i], grade && !['best', 'good'].includes(grade) ? el('span', { class: `grade ${grade}` }, GRADES[grade]) : null);
    };
    const rows = [];
    for (let i = this.first === 1 ? -1 : 0; i < this.full.moves.length; i += 2) rows.push(el('li', {}, cell(i), cell(i + 1)));
    const top = this.movesBox.scrollTop;
    this.movesBox.replaceChildren(...rows);
    this.movesBox.scrollTop = top;
    const active = this.movesBox.querySelector('.active');
    if (active) {
      const row = active.closest('li');
      const y = row.offsetTop - this.movesBox.offsetTop;
      if (y < top || y > top + this.movesBox.clientHeight - row.offsetHeight) this.movesBox.scrollTop = y - 60;
    }
  }

  renderSummary(done = null) {
    const { record } = this;
    const parts = [el('p', { class: 'big' }, `${this.resultText(record)} ${REASONS[record.reason]}`),
      el('p', { class: 'muted' }, `${dateText(record.date)} · ${record.opponent}`)];
    if (done !== null) {
      const [finished, total] = done;
      parts.push(el('p', {}, `Reviewing move ${Math.min(finished + 1, total)} of ${total}`),
        el('progress', { max: String(total), value: String(finished), 'aria-label': 'Review progress' }),
        button('Cancel', () => { this.stop(); this.renderSummary(); }, { class: 'btn small' }));
    } else if (record.review) {
      const verdicts = record.review.filter(Boolean);
      const counts = Object.keys(GRADES).map((g) => [g, verdicts.filter((v) => v.grade === g).length]);
      parts.push(el('ul', { class: 'grades' }, counts.map(([g, n]) => el('li', {}, el('span', { class: `grade ${g}` }, GRADES[g]), ` ${n}`))));
      const wrong = record.review.findIndex((v, i) => i >= this.ply && v && SERIOUS.includes(v.grade));
      if (verdicts.some((v) => SERIOUS.includes(v.grade))) {
        parts.push(button('Go to the next mistake', () => {
          const is = (v) => v && SERIOUS.includes(v.grade);
          let next = this.record.review.findIndex((v, i) => i >= this.ply && is(v));
          if (next < 0) next = this.record.review.findIndex(is);
          this.goTo(next + 1);
        }, { class: 'btn primary' }));
      } else if (wrong < 0) parts.push(el('p', {}, 'No serious mistakes. Well played.'));
    } else {
      parts.push(el('p', {}, record.you === null ? 'The coach will check every move.' : 'The coach will check each of your moves.'),
        button('Review this game', () => this.review(), { class: 'btn primary' }));
    }
    this.summary.replaceChildren(...parts);
  }

  stop() {
    this.job = null;
    this.ai?.cancel();
  }

  async review() {
    const { record } = this;
    this.ai ??= new AiClient(); // its own worker, so a running game is not disturbed
    const job = (this.job = {});
    const indexes = record.game.moves.map((_, i) => i).filter((i) => record.you === null || this.moverOf(i) === record.you);
    const review = record.game.moves.map(() => null);
    for (const [n, i] of indexes.entries()) {
      this.renderSummary([n, indexes.length]);
      let verdict = null;
      try {
        verdict = await this.ai.ask('judge', record.game, { move: record.game.moves[i], timeMs: 500, maxDepth: 8 }, i);
      } catch (error) {
        if (this.job !== job) return;
        this.job = null;
        this.renderSummary();
        this.summary.append(el('p', { class: 'notice' }, `The review stopped: ${error.message}`));
        return;
      }
      if (this.job !== job || !verdict) return;
      review[i] = verdict;
    }
    this.job = null;
    record.review = review;
    await saveGame(record).catch(() => {});
    this.learnFrom(record);
    this.renderSummary();
    this.goTo(this.ply);
  }

  // Serious mistakes feed the statistics and the "My mistakes" puzzles.
  learnFrom(record) {
    if (record.you === null) return;
    const verdicts = record.review.filter(Boolean);
    const types = verdicts.filter((v) => v.problems.length).map((v) => v.type);
    const positions = [];
    record.review.forEach((v, i) => {
      const game = v && SERIOUS.includes(v.grade) ? Game.load(record.game, i) : null;
      if (!game || game.position.count) return;
      const text = game.position.toText();
      positions.push({ id: `mine:${text}`, category: 'mine', text, solutions: [v.best.move], date: record.date });
    });
    this.app.progress.recordReview(types, verdicts.length, positions);
  }
}
