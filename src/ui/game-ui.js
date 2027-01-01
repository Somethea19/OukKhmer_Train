// The Play screen. It asks Game what is legal and AiClient what to play.

import { Game } from '../game/game-manager.js';
import { colorName } from '../game/pieces.js';
import { AiClient } from '../ai/ai-client.js';
import { LEVELS, adaptiveRating, countDecision } from '../ai/adaptive-ai.js';
import { currentGame } from '../storage/progress.js';
import { saveGame, deleteGameFrom } from '../storage/game-history.js';
import { BoardView } from './board-ui.js';
import { pieceSvg } from './pieces-svg.js';
import { suggestionView, verdictView } from './coach-view.js';
import { el, button } from './dom.js';

export const REASONS = {
  checkmate: 'by checkmate',
  resignation: 'by resignation',
  stalemate: 'by stalemate (Aab)',
  count: 'because the count is complete',
  declared: 'accepted during the count',
  'bare-kings': 'because only the kings are left',
  repetition: 'because the position occurred three times',
};

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export class PlayScreen {
  constructor(root, app) {
    this.app = app;
    this.ai = new AiClient();
    this.build(root);
    const saved = currentGame.load();
    try {
      if (!saved) throw new Error('nothing saved');
      this.game = Game.load(saved.game);
      this.game.ending = saved.ending ?? null;
      this.config = saved.config;
      this.assisted = saved.assisted;
      this.recordId = saved.recordId;
      this.resultDate = saved.resultDate ?? null;
      this.afterChange();
    } catch {
      this.newGame();
    }
  }

  build(root) {
    const { settings } = this.app.progress.data;
    const select = (label, name, options) => el('label', { class: 'field' }, el('span', {}, label),
      el('select', { name }, Object.entries(options).map(([value, text]) =>
        el('option', { value, selected: settings[name] === value }, text))));
    const check = (label, name, onchange) => el('label', { class: 'check' },
      el('input', { type: 'checkbox', checked: settings[name], onchange: (e) => { this.app.progress.setSetting(name, e.target.checked); onchange?.(); } }), label);

    this.boardRoot = el('div');
    this.board = new BoardView(this.boardRoot, { onMove: (move) => this.playerMove(move) });
    this.topLost = el('div', { class: 'captured' });
    this.bottomLost = el('div', { class: 'captured' });
    this.statusBox = el('div', { class: 'status', role: 'status' });
    this.countBox = el('div', { class: 'count' });
    this.actions = el('div', { class: 'row' });
    this.coachBox = el('div', { class: 'coach', 'aria-live': 'polite' });
    this.movesBox = el('ol', { class: 'moves' });
    this.form = el('form', { class: 'new-game', onsubmit: (e) => { e.preventDefault(); this.startFromForm(); } },
      select('Opponent', 'level', {
        adaptive: 'Adaptive (matches your level)',
        ...Object.fromEntries(Object.entries(LEVELS).map(([id, l]) => [id, l.name])),
        human: 'Two players on this computer',
      }),
      select('You play', 'side', { white: 'White (moves first)', black: 'Black', random: 'Random' }),
      el('button', { type: 'submit', class: 'btn primary' }, 'Start new game'),
      check('Start my count automatically when I only have my king', 'autoCount', () => {
        if (this.config.opponent === 'ai') this.game.position.autoCount[this.config.side] = settings.autoCount;
      }),
      check('Show where a selected piece can move', 'showMoves', () => this.render()));
    root.append(el('div', { class: 'layout' },
      el('div', { class: 'board-side' }, this.topLost, this.boardRoot, this.bottomLost),
      el('div', { class: 'panel' }, this.statusBox, this.countBox, this.actions, this.coachBox,
        el('h2', {}, 'Moves'), this.movesBox,
        el('details', {}, el('summary', {}, 'New game and options'), this.form))));
  }

  startFromForm() {
    const { progress } = this.app;
    for (const name of ['level', 'side']) progress.setSetting(name, this.form.elements[name].value);
    this.newGame();
  }

  // config may set: start, side, name, want (used by practice positions).
  newGame({ start, side, name, want, level } = {}) {
    const { data } = this.app.progress;
    const chosen = level ?? data.settings.level;
    const sides = { white: 0, black: 1, random: Math.random() < 0.5 ? 0 : 1 };
    const human = chosen === 'human';
    const recent = data.recent.filter((g) => g.rated).map((g) => g.score);
    this.config = {
      opponent: human ? 'human' : 'ai',
      level: chosen,
      name: name ?? null,
      want: want ?? null,
      side: human ? 0 : side ?? sides[data.settings.side],
      rating: chosen === 'adaptive' ? adaptiveRating(data.rating, recent) : LEVELS[chosen]?.rating ?? 0,
    };
    const auto = [true, true];
    if (!human) auto[this.config.side] = data.settings.autoCount;
    this.game = new Game(start, { autoCount: auto });
    this.assisted = Boolean(start); // practice positions never change the rating
    this.recordId = null;
    this.resultDate = null; // identifies this game's saved result
    this.ratingChange = null;
    this.ai.cancel();
    this.coachBox.replaceChildren();
    this.afterChange();
  }

  get opponentName() {
    const { opponent, level, rating } = this.config;
    if (opponent === 'human') return 'Two players';
    return level === 'adaptive' ? `Adaptive computer (${rating})` : `${LEVELS[level].name} computer`;
  }

  // Which side is the person at the keyboard playing right now?
  get me() { return this.config.opponent === 'human' ? this.game.turn : this.config.side; }

  isComputerTurn() { return this.config.opponent === 'ai' && this.game.turn !== this.config.side; }

  playerMove(move) {
    if (this.isComputerTurn() || this.game.status.over) return;
    this.ai.cancel(); // stop an unfinished suggestion
    this.game.play(move);
    this.arrows = [];
    this.coachBox.replaceChildren();
    this.afterChange();
  }

  store() {
    currentGame.save({
      game: this.game.save(), ending: this.game.ending, config: this.config,
      assisted: this.assisted, recordId: this.recordId, resultDate: this.resultDate,
    });
  }

  afterChange() {
    this.store();
    this.render();
    if (this.game.status.over) this.finish();
    else if (this.isComputerTurn()) this.computerTurn();
  }

  async computerTurn() {
    const { game } = this;
    const side = game.turn;
    const decision = countDecision(game.position, side);
    if (decision === 'stop') game.stopCount(side);
    else if (decision) game.startCount(side, decision);
    this.render();
    try {
      const [answer] = await Promise.all([
        this.ai.ask('move', game.save(), { rating: this.config.rating }), pause(350)]);
      if (!answer || game !== this.game || game.turn !== side || game.status.over) return;
      game.play(answer.move);
      this.afterChange();
    } catch (error) {
      this.coachBox.replaceChildren(el('p', { class: 'notice' }, `The computer could not move: ${error.message}`),
        button('Try again', () => { this.coachBox.replaceChildren(); this.computerTurn(); }));
    }
  }

  async finish() {
    const { status } = this.game;
    if (this.recordId || !this.game.moves.length) return;
    this.recordId = 'saving';
    const date = Date.now();
    this.resultDate = date;
    const { side, opponent, rating, name } = this.config;
    const score = status.winner === null ? 0.5 : status.winner === side ? 1 : 0;
    if (opponent === 'ai' && !name) {
      const rated = !this.assisted;
      const change = this.app.progress.recordGame({ score, opponent: this.opponentName, opponentRating: rating, rated, date });
      this.ratingChange = rated ? change : null;
    }
    let id = 'unsaved';
    try {
      this.saving = saveGame({
        date, game: this.game.save(), you: opponent === 'human' ? null : side,
        opponent: name ? `${name}, ${this.opponentName}` : this.opponentName,
        result: status.result, winner: status.winner, reason: status.reason,
      });
      id = await this.saving;
    } catch { /* the game stays unsaved */ }
    if (this.resultDate !== date) return; // undone or replaced in the meantime
    this.recordId = id;
    this.store();
    this.render();
  }

  // Also works after the game has ended: the result is removed and play goes on.
  undo() {
    this.ai.cancel();
    if (this.game.status.over) this.takeBackResult();
    const decision = this.game.ending !== null; // resigned or accepted a draw
    this.game.undo();
    while (!decision && this.isComputerTurn() && this.game.moves.length) this.game.undo();
    if (this.config.opponent === 'ai') this.assisted = true;
    this.arrows = [];
    this.coachBox.replaceChildren();
    this.afterChange();
  }

  takeBackResult() {
    const date = this.resultDate;
    this.recordId = null;
    this.resultDate = null;
    this.ratingChange = null;
    if (!date) return;
    this.app.progress.takeBackGame(date);
    // Wait for an unfinished save, so that there is something to delete.
    Promise.resolve(this.saving).then(() => deleteGameFrom(date)).catch(() => {});
  }

  async suggest() {
    const { game } = this;
    const moves = game.moves.length;
    this.assisted = true;
    this.coachBox.replaceChildren(el('p', { class: 'muted' }, 'Thinking about your position…'));
    this.render();
    const answer = await this.ai.ask('suggest', game.save(), { timeMs: 1500 }).catch(() => null);
    if (!answer || game !== this.game || game.moves.length !== moves) return;
    this.arrows = answer.moves.slice(0, 1).map((m) => ({ move: m.move, kind: 'best' }));
    this.coachBox.replaceChildren(el('h2', {}, 'Suggested moves'), suggestionView(answer, game.turn));
    this.render();
  }

  async checkLastMove() {
    const { game } = this;
    const total = game.moves.length;
    let index = total - 1;
    const first = Game.load(game.save(), 0).turn;
    const moverOf = (i) => (first + i) % 2;
    if (this.config.opponent === 'ai' && moverOf(index) !== this.config.side) index--;
    if (index < 0) return;
    this.coachBox.replaceChildren(el('p', { class: 'muted' }, 'Checking your last move…'));
    const judged = await this.ai.ask('judge', game.save(), { move: game.moves[index], timeMs: 1000 }, index).catch(() => null);
    if (!judged || game !== this.game || game.moves.length !== total) return;
    this.coachBox.replaceChildren(el('h2', {}, 'Your last move'), verdictView(judged, moverOf(index)));
  }

  statusText() {
    const { status } = this.game;
    const { opponent, side, want } = this.config;
    if (!status.over) {
      const check = status.inCheck ? ' Ouk! The king is in check.' : '';
      if (opponent === 'human') return [`${colorName(this.game.turn)} to move`, check];
      return this.isComputerTurn() ? ['The computer is thinking', check] : ['Your move', check];
    }
    const reason = REASONS[status.reason];
    let title = status.winner === null ? 'Draw' : `${colorName(status.winner)} wins`;
    if (opponent === 'ai' && status.winner !== null) title = status.winner === side ? 'You win' : 'You lose';
    let extra = '';
    if (want) {
      const reached = status.winner === side || (want === 'draw' && status.winner === null);
      extra = reached ? ' Goal reached.' : ` The goal was a ${want}. Try it again from Training.`;
    } else if (this.ratingChange !== null && this.ratingChange !== undefined) {
      extra = ` Your estimated strength: ${this.app.progress.data.rating} (${this.ratingChange >= 0 ? '+' : ''}${this.ratingChange}).`;
    }
    return [`${title} ${reason}`, extra];
  }

  renderCount() {
    const { count } = this.game.position;
    const over = this.game.status.over;
    const parts = [];
    const change = (action) => () => { action(); this.arrows = []; this.afterChange(); };
    // In an AI game you decide for your own side, also while the computer thinks.
    if (count && !over) {
      const who = this.config.opponent === 'ai' ? (count.side === this.config.side ? 'You are' : 'The computer is') : `${colorName(count.side)} is`;
      const left = Math.max(0, count.limit - count.value);
      parts.push(el('p', {}, `${who} counting: `, el('strong', {}, `${count.value} of ${count.limit}`),
        `. Draw in ${left} more ${left === 1 ? 'count' : 'counts'}.`));
      if (!over && !this.isComputerTurn()) {
        if (count.side === this.me) parts.push(button('Stop counting', change(() => this.game.stopCount(this.me)), { class: 'btn small' }));
        if (this.game.canDeclareDraw(this.me)) parts.push(button('Accept a draw', change(() => this.game.declareDraw(this.me)), { class: 'btn small' }));
      }
    } else if (!over && !this.isComputerTurn()) {
      const choices = this.game.countChoices(this.me);
      if (choices.length) parts.push(el('p', {}, 'You may start counting for a draw.'));
      for (const kind of choices) {
        parts.push(button(kind === 'board' ? 'Count to 64' : 'Count by pieces', change(() => this.game.startCount(this.me, kind)), { class: 'btn small' }));
      }
    }
    this.countBox.replaceChildren(...parts);
    this.countBox.hidden = !parts.length;
  }

  render() {
    const { game } = this;
    const { status, position } = game;
    const waiting = this.isComputerTurn();
    const bottom = this.config.opponent === 'human' ? 0 : this.config.side;
    this.board.setFlipped(bottom === 1);
    this.board.update({
      board: position.board, legal: waiting ? [] : game.legalMoves(), lastMove: game.moves.at(-1) ?? null,
      check: status.inCheck ? position.kings[game.turn] : null, arrows: this.arrows ?? [],
      showMoves: this.app.progress.data.settings.showMoves,
    });
    const lost = game.captured();
    const show = (box, pieces, label) => {
      box.innerHTML = pieces.map(pieceSvg).join('');
      box.setAttribute('aria-label', `${label}: ${pieces.length} pieces captured`);
    };
    show(this.topLost, lost[bottom], colorName(bottom));
    show(this.bottomLost, lost[bottom ^ 1], colorName(bottom ^ 1));

    const [title, extra] = this.statusText();
    const mode = this.config.opponent === 'human' ? '' : this.config.name ? 'Practice' : this.assisted ? 'Unrated, because you used help' : 'Rated';
    this.statusBox.replaceChildren(el('p', { class: 'big' }, title), extra ? el('p', {}, extra.trim()) : '',
      status.over ? el('p', {}, `Changed your mind? Undo ${game.ending ? 'this decision' : 'your last move'} and keep playing.`) : '',
      el('p', { class: 'muted' }, [this.config.name, this.opponentName, mode].filter(Boolean).join(' · ')));
    this.renderCount();

    const moved = game.moves.length > 0;
    this.actions.replaceChildren(...(status.over
      ? [button('Undo', () => this.undo()),
        typeof this.recordId === 'number' ? button('Review this game', () => this.app.reviewGame(this.recordId), { class: 'btn primary' }) : null,
        button('Play again', () => this.newGame(this.config.name ? { start: game.start, ...this.config } : {}))]
      : [button('Suggest a move', () => this.suggest(), { disabled: waiting }),
        button('Check my last move', () => this.checkLastMove(), { disabled: waiting || !moved }),
        button('Undo', () => this.undo(), { disabled: !moved }),
        button('Resign', () => { if (confirm('Resign this game?')) { this.ai.cancel(); game.resign(this.me); this.afterChange(); } }, { disabled: !moved }),
      ]).filter(Boolean));

    const rows = [];
    const blackFirst = (position.turn + game.moves.length) % 2 === 1;
    const texts = blackFirst ? ['…', ...game.texts] : game.texts;
    for (let i = 0; i < texts.length; i += 2) rows.push(el('li', {}, el('span', {}, texts[i]), el('span', {}, texts[i + 1] ?? '')));
    this.movesBox.replaceChildren(...rows);
    this.movesBox.scrollTop = this.movesBox.scrollHeight;
  }
}
