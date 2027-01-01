// The Training screen: puzzles, practice positions and the position editor.

import { Game } from '../game/game-manager.js';
import { AiClient } from '../ai/ai-client.js';
import { WHITE, colorName, makePiece, pieceName } from '../game/pieces.js';
import { START_POSITION } from '../game/board.js';
import { LEVELS } from '../ai/adaptive-ai.js';
import { CATEGORIES, SCENARIOS, puzzlesIn, nextPuzzle, isCorrect } from '../training/puzzles.js';
import { PositionEditor } from '../training/position-editor.js';
import { BoardView } from './board-ui.js';
import { pieceSvg } from './pieces-svg.js';
import { verdictView } from './coach-view.js';
import { el, button } from './dom.js';

export class TrainingScreen {
  constructor(root, app) {
    this.app = app;
    this.view = 'puzzles';
    this.category = 'tactics';
    this.menu = el('div', { class: 'row subtabs' });
    this.body = el('div');
    root.append(this.menu, this.body);
  }

  open() {
    this.ai ??= new AiClient();
    const views = { puzzles: 'Puzzles', scenarios: 'Practice games', editor: 'Position editor' };
    this.menu.replaceChildren(...Object.entries(views).map(([id, name]) =>
      button(name, () => { this.view = id; this.open(); }, { class: `btn ${id === this.view ? 'active' : ''}` })));
    if (this.view === 'puzzles') this.openPuzzles();
    else if (this.view === 'scenarios') this.openScenarios();
    else this.openEditor();
  }

  // ---- Puzzles ----

  openPuzzles() {
    this.ai.cancel();
    const boardRoot = el('div');
    this.board = new BoardView(boardRoot, { onMove: (move) => this.answer(move) });
    this.categories = el('div', { class: 'categories' });
    this.goal = el('div', { class: 'status', role: 'status' });
    this.feedback = el('div', { class: 'coach', 'aria-live': 'polite' });
    this.buttons = el('div', { class: 'row' });
    this.body.replaceChildren(el('div', { class: 'layout' }, el('div', { class: 'board-side' }, boardRoot),
      el('div', { class: 'panel' }, this.goal, this.buttons, this.feedback, el('h2', {}, 'Choose a theme'), this.categories)));
    this.loadPuzzle(this.category);
  }

  renderCategories() {
    const { progress } = this.app;
    this.categories.replaceChildren(...Object.entries(CATEGORIES).map(([id, { name }]) => {
      const all = puzzlesIn(id, progress);
      const solved = all.filter((p) => progress.data.puzzles[p.id]?.solved).length;
      return button([name, el('span', { class: 'muted' }, `${solved}/${all.length}`)], () => this.loadPuzzle(id),
        { class: `btn category ${id === this.category ? 'active' : ''}` });
    }));
  }

  loadPuzzle(category, puzzle = null) {
    this.category = category;
    this.renderCategories();
    this.feedback.replaceChildren();
    this.puzzle = puzzle ?? nextPuzzle(category, this.app.progress, this.puzzle?.id);
    if (!this.puzzle) {
      this.game = null;
      this.board.update({ board: new Uint8Array(64) });
      this.goal.replaceChildren(el('p', { class: 'big' }, 'Nothing here yet'),
        el('p', {}, 'Review a finished game first. Positions where you made a mistake appear here.'));
      this.buttons.replaceChildren();
      return;
    }
    this.game = new Game(this.puzzle.text);
    this.side = this.game.turn;
    this.matesLeft = this.puzzle.mate;
    this.failed = false;
    this.done = false;
    this.busy = false;
    this.board.setFlipped(this.side === 1);
    this.renderPuzzle();
  }

  renderPuzzle(arrows = []) {
    const { game, puzzle } = this;
    this.board.update({
      board: game.position.board, legal: this.busy || this.done ? [] : game.legalMoves(),
      lastMove: game.moves.at(-1) ?? null, arrows,
      check: game.status.inCheck ? game.position.kings[game.turn] : null,
    });
    this.goal.replaceChildren(el('p', { class: 'big' }, `You are ${colorName(this.side)}`),
      el('p', {}, CATEGORIES[puzzle.category].goal(puzzle)));
    this.buttons.replaceChildren(...(this.done
      ? [button('Next puzzle', () => this.loadPuzzle(this.category), { class: 'btn primary' }),
        button('Try this one again', () => this.loadPuzzle(this.category, puzzle))]
      : [button('Show the answer', () => this.reveal(), { disabled: this.busy }),
        button('Skip', () => this.loadPuzzle(this.category))]));
  }

  ask(move) {
    const mate = this.matesLeft;
    return this.ai.ask('judge', this.game.save(), {
      move, ...(mate ? { maxDepth: mate * 2, timeMs: 5000, thorough: true } : { maxDepth: 8, timeMs: 1200 }),
    });
  }

  record(solved) {
    if (this.failed) return; // only the first attempt counts
    this.app.progress.recordPuzzle(this.puzzle.id, solved);
    if (!solved) this.failed = true;
  }

  async answer(move) {
    const { puzzle, game, side } = this;
    this.busy = true;
    this.feedback.replaceChildren(el('p', { class: 'muted' }, 'Checking…'));
    const judged = await this.ask(move).catch(() => null);
    if (puzzle !== this.puzzle || game !== this.game) return;
    this.busy = false;
    if (!judged) {
      this.feedback.replaceChildren(el('p', {}, 'The engine could not check that move. Try again.'));
      this.renderPuzzle();
      return;
    }
    if (!isCorrect(puzzle, judged, this.matesLeft)) {
      this.record(false);
      this.feedback.replaceChildren(el('p', { class: 'wrong' }, 'Not the best move. Try again.'),
        judged.problems.length ? verdictView(judged, side, { hideBest: true }) : el('p', {}, 'It is playable, but there is something clearly stronger.'));
      this.renderPuzzle();
      return;
    }
    game.play(move);
    if (puzzle.mate && !game.status.over) {
      this.matesLeft = judged.mate - 1;
      const reply = judged.replies[0] ?? game.legalMoves()[0];
      this.feedback.replaceChildren(el('p', { class: 'right' }, `Right. Now checkmate in ${this.matesLeft}.`));
      this.busy = true;
      this.renderPuzzle();
      setTimeout(() => {
        if (game !== this.game) return;
        game.play(reply);
        this.busy = false;
        this.renderPuzzle();
      }, 500);
      return;
    }
    this.record(true);
    this.done = true;
    this.feedback.replaceChildren(el('p', { class: 'right' }, this.failed ? 'That is the move.' : 'Solved.'), verdictView(judged, side));
    this.renderCategories();
    this.renderPuzzle();
  }

  async reveal() {
    this.record(false);
    const { game, puzzle } = this;
    this.busy = true;
    this.renderPuzzle();
    this.feedback.replaceChildren(el('p', { class: 'muted' }, 'Looking…'));
    const start = game.moves.length === 0 ? puzzle.solutions[0] : game.legalMoves()[0];
    const judged = await this.ask(start).catch(() => null);
    if (game !== this.game || puzzle !== this.puzzle) return;
    this.busy = false;
    this.done = true;
    const best = judged ? judged.best : null;
    this.feedback.replaceChildren(best
      ? el('div', {}, el('p', {}, 'The answer is ', el('strong', {}, best.line[0]), '.'),
        el('ul', { class: 'reasons' }, best.reasons.map((r) => el('li', {}, r))), el('p', { class: 'line' }, 'Expected: ', best.line.join(', ')))
      : el('p', {}, 'The engine could not answer.'));
    this.renderPuzzle(best ? [{ move: best.move, kind: 'best' }] : []);
  }

  // ---- Practice games ----

  openScenarios() {
    const { progress } = this.app;
    const play = (s, level) => this.app.playFrom({ start: s.text, side: s.side, name: s.name, want: s.want, level });
    const card = (s, ...extra) => el('article', { class: 'card' }, this.miniBoard(s.text),
      el('div', {}, el('h3', {}, s.name), el('p', {}, s.about), ...extra));
    const own = progress.data.positions;
    this.body.replaceChildren(
      el('p', { class: 'intro' }, 'Play these positions to the end. They never change your rating.'),
      el('div', { class: 'cards' }, SCENARIOS.map((s) => card(s,
        el('p', { class: 'muted' }, `You play ${colorName(s.side)}. Goal: ${s.want === 'win' ? 'win' : 'at least a draw'}.`),
        button('Play against Expert', () => play(s, 'expert'), { class: 'btn primary' })))),
      el('h2', {}, 'Your positions'),
      own.length ? el('div', { class: 'cards' }, own.map((p) => card({ ...p, about: '' },
        el('div', { class: 'row' },
          button('Play White', () => play({ ...p, side: 0 }, this.ownLevel())),
          button('Play Black', () => play({ ...p, side: 1 }, this.ownLevel())),
          button('Edit', () => { this.editor = new PositionEditor(p.text); this.editorName = p.name; this.view = 'editor'; this.open(); }),
          button('Delete', () => { if (confirm(`Delete "${p.name}"?`)) { progress.removePosition(p.name); this.open(); } })))))
        : el('p', { class: 'muted' }, 'Positions you save in the editor appear here.'));
  }

  // Your own positions use the level chosen on the Play screen.
  ownLevel() {
    const { level } = this.app.progress.data.settings;
    return level === 'human' ? 'advanced' : level;
  }

  miniBoard(text) {
    const root = el('div', { class: 'mini', inert: true });
    new BoardView(root).update({ board: Game.load({ start: text, moves: [], autoCount: [true, true] }).position.board });
    return root;
  }

  // ---- Position editor ----

  openEditor() {
    this.editor ??= new PositionEditor();
    const { editor } = this;
    this.tool ??= makePiece(5, WHITE);
    const boardRoot = el('div');
    const board = new BoardView(boardRoot, {
      onSquare: (square) => { editor.set(square, editor.board[square] === this.tool ? 0 : this.tool); refresh(); },
    });
    const palette = el('div', { class: 'palette' });
    const problem = el('p', { class: 'notice', role: 'status' });
    const text = el('input', { type: 'text', 'aria-label': 'Position text', spellcheck: 'false',
      onchange: (e) => {
        try { editor.load(e.target.value); refresh(); } catch (error) { problem.hidden = false; problem.textContent = error.message; }
      } });
    const name = el('input', { type: 'text', value: this.editorName ?? '', maxLength: 60, 'aria-label': 'Position name', placeholder: 'Name, for example "Touk ending"' });
    const turn = el('select', { onchange: (e) => { editor.turn = Number(e.target.value); refresh(); } },
      el('option', { value: '0' }, 'White'), el('option', { value: '1' }, 'Black'));
    const jumps = el('input', { type: 'checkbox', onchange: (e) => { editor.allowJumps = e.target.checked; refresh(); } });
    const playButtons = [0, 1].map((side) => button(`Play as ${colorName(side)}`, () =>
      this.app.playFrom({ start: editor.toText(), side, name: name.value.trim() || 'Custom position', level: this.ownLevel() })));
    const saved = el('p', { class: 'right', role: 'status' });
    const save = button('Save position', () => {
      if (!name.value.trim()) { name.focus(); saved.textContent = 'Give the position a name first.'; return; }
      this.editorName = name.value.trim();
      saved.textContent = this.app.progress.addPosition(this.editorName, editor.toText())
        ? 'Saved. You can find it under Practice games.' : 'The browser could not save it.';
    }, { class: 'btn primary' });
    const refresh = () => {
      board.update({ board: editor.board });
      const tools = [0, 1].flatMap((c) => [1, 2, 3, 4, 5, 6, 7].map((t) => makePiece(t, c)));
      palette.replaceChildren(...[...tools, 0].map((piece) => el('button', {
        type: 'button', class: `tool ${piece === this.tool ? 'active' : ''}`, 'aria-pressed': String(piece === this.tool),
        'aria-label': piece ? `${colorName(piece >> 3)} ${pieceName(piece)}` : 'Erase', title: piece ? pieceName(piece) : 'Erase',
        html: piece ? pieceSvg(piece) : '<span>Erase</span>', onclick: () => { this.tool = piece; refresh(); },
      })));
      const message = editor.problem();
      problem.hidden = !message;
      problem.textContent = message ?? '';
      for (const b of [...playButtons, save]) b.disabled = Boolean(message);
      text.value = editor.toText();
      turn.value = String(editor.turn);
      jumps.checked = editor.allowJumps;
      saved.textContent = '';
    };
    this.body.replaceChildren(el('div', { class: 'layout' }, el('div', { class: 'board-side' }, boardRoot),
      el('div', { class: 'panel' }, el('p', {}, 'Choose a piece, then press squares to place it. Press again to remove it.'),
        palette, problem,
        el('label', { class: 'field' }, el('span', {}, 'Side to move'), turn),
        el('label', { class: 'check' }, jumps, 'King and Neang on their home squares may still jump'),
        el('div', { class: 'row' }, button('Empty board', () => { editor.clear(); refresh(); }),
          button('Starting position', () => { editor.load(START_POSITION); refresh(); })),
        el('div', { class: 'row' }, playButtons),
        el('label', { class: 'field' }, el('span', {}, 'Name'), name), save, saved,
        el('p', { class: 'muted' }, `Games from your positions use the level chosen on the Play screen (${this.ownLevel() === 'adaptive' ? 'Adaptive' : LEVELS[this.ownLevel()].name}).`),
        el('label', { class: 'field' }, el('span', {}, 'Position text (copy or paste)'), text))));
    refresh();
  }
}
