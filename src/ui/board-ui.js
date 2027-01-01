// Draws a board and reports what the user wants to do. It receives the list of
// legal moves from outside and never works out rules by itself.

import { indexToSquare, fileOf, rankOf } from '../game/board.js';
import { moveFrom, moveTo } from '../game/move-generator.js';
import { PIECE_INFO, colorName, colorOf, typeOf } from '../game/pieces.js';
import { pieceSvg } from './pieces-svg.js';

export class BoardView {
  // onMove(move): a legal move was chosen. onSquare(square): any square was
  // pressed (used by the editor instead of moving).
  constructor(root, { onMove, onSquare } = {}) {
    this.root = root;
    this.onMove = onMove;
    this.onSquare = onSquare;
    this.flipped = false;
    this.selected = null;
    this.legal = [];
    this.shown = [];
    this.focus = 3;
    root.classList.add('board');
    root.setAttribute('role', 'grid');
    root.setAttribute('aria-label', 'Ouk board');
    this.squares = Array.from({ length: 64 }, (_, square) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'square';
      button.dataset.square = square;
      button.addEventListener('click', () => this.press(square));
      button.addEventListener('focus', () => { this.setFocus(square); });
      button.addEventListener('keydown', (event) => this.arrowKeys(event, square));
      button.addEventListener('pointerdown', (event) => this.startDrag(event, square));
      return button;
    });
    this.arrows = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.arrows.setAttribute('viewBox', '0 0 8 8');
    this.arrows.setAttribute('class', 'arrows');
    this.arrows.setAttribute('aria-hidden', 'true');
    this.layout();
  }

  layout() {
    const order = Array.from({ length: 64 }, (_, i) => (this.flipped ? (i >> 3) * 8 + 7 - (i & 7) : (7 - (i >> 3)) * 8 + (i & 7)));
    this.root.replaceChildren(...order.map((s) => this.squares[s]), this.arrows);
    for (const s of order) {
      const button = this.squares[s];
      const bottom = rankOf(s) === (this.flipped ? 7 : 0);
      const left = fileOf(s) === (this.flipped ? 7 : 0);
      button.dataset.file = bottom ? indexToSquare(s)[0] : '';
      button.dataset.rank = left ? indexToSquare(s)[1] : '';
    }
    this.setFocus(this.focus);
  }

  setFlipped(flipped) {
    if (flipped === this.flipped) return;
    this.flipped = flipped;
    this.layout();
    this.drawArrows();
  }

  // state: { board, legal, lastMove, check, arrows: [{ move, kind }], showMoves }
  update({ board, legal = [], lastMove = null, check = null, arrows = [], showMoves = true }) {
    const before = this.shown;
    this.legal = legal;
    this.lastMove = lastMove;
    this.check = check;
    this.showMoves = showMoves;
    this.arrowList = arrows;
    this.selected = null;
    for (let s = 0; s < 64; s++) {
      if (board[s] !== before[s]) this.squares[s].innerHTML = board[s] ? pieceSvg(board[s]) : '';
    }
    this.shown = [...board];
    this.paint();
    this.drawArrows();
    if (lastMove !== null && before.length && before[moveFrom(lastMove)] && !this.dragged
        && !board[moveFrom(lastMove)] && before[moveTo(lastMove)] !== board[moveTo(lastMove)]) this.slide(lastMove);
    this.dragged = false;
  }

  slide(move) {
    const piece = this.squares[moveTo(move)].firstElementChild;
    const a = this.squares[moveFrom(move)].getBoundingClientRect();
    const b = this.squares[moveTo(move)].getBoundingClientRect();
    if (!piece || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    piece.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }],
      { duration: 170, easing: 'ease-out' });
  }

  paint() {
    const targets = new Set(this.selected === null ? []
      : this.legal.filter((m) => moveFrom(m) === this.selected).map(moveTo));
    for (let s = 0; s < 64; s++) {
      const { classList } = this.squares[s];
      const isTarget = targets.has(s) && this.showMoves;
      classList.toggle('selected', s === this.selected);
      classList.toggle('target', isTarget && !this.shown[s]);
      classList.toggle('capture', isTarget && Boolean(this.shown[s]));
      classList.toggle('last', this.lastMove !== null && (moveFrom(this.lastMove) === s || moveTo(this.lastMove) === s));
      classList.toggle('check', s === this.check);
      const piece = this.shown[s];
      const name = piece ? `${colorName(colorOf(piece))} ${PIECE_INFO[typeOf(piece)].name}` : 'empty';
      this.squares[s].setAttribute('aria-label', `${indexToSquare(s)}, ${name}${isTarget ? ', can move here' : ''}`);
    }
  }

  press(square) {
    if (this.ignoreClick) { this.ignoreClick = false; return; }
    if (this.onSquare) { this.onSquare(square); return; }
    const move = this.legal.find((m) => moveFrom(m) === this.selected && moveTo(m) === square);
    if (move !== undefined) { this.onMove?.(move); return; }
    const movable = this.legal.some((m) => moveFrom(m) === square);
    this.selected = movable && square !== this.selected ? square : null;
    this.paint();
  }

  startDrag(event, square) {
    if (event.button !== 0 || this.onSquare || !this.legal.some((m) => moveFrom(m) === square)) return;
    const piece = this.squares[square].firstElementChild;
    const startX = event.clientX;
    const startY = event.clientY;
    let moving = false;
    const move = (e) => {
      if (!moving && Math.hypot(e.clientX - startX, e.clientY - startY) < 6) return;
      if (!moving) { moving = true; this.selected = square; this.paint(); piece.classList.add('dragging'); }
      piece.style.transform = `translate(${e.clientX - startX}px, ${e.clientY - startY}px)`;
    };
    const stop = (e) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      piece.style.transform = '';
      piece.classList.remove('dragging');
      if (!moving || e.type === 'pointercancel') return;
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.square');
      // Releasing on the same square also fires a click, which must not deselect.
      if (target === this.squares[square]) this.ignoreClick = true;
      const to = this.root.contains(target) ? Number(target.dataset.square) : -1;
      const chosen = this.legal.find((m) => moveFrom(m) === square && moveTo(m) === to);
      if (chosen !== undefined) { this.dragged = true; this.onMove?.(chosen); }
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  }

  setFocus(square) {
    this.squares[this.focus].tabIndex = -1;
    this.focus = square;
    this.squares.forEach((b, s) => { b.tabIndex = s === square ? 0 : -1; });
  }

  arrowKeys(event, square) {
    const step = { ArrowUp: 8, ArrowDown: -8, ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = square + (this.flipped ? -step : step);
    if (next < 0 || next > 63 || (Math.abs(step) === 1 && rankOf(next) !== rankOf(square))) return;
    this.squares[next].focus();
  }

  drawArrows() {
    const centre = (s) => (this.flipped ? [7.5 - fileOf(s), rankOf(s) + 0.5] : [fileOf(s) + 0.5, 7.5 - rankOf(s)]);
    this.arrows.innerHTML = (this.arrowList ?? []).map(({ move, kind }) => {
      const [x1, y1] = centre(moveFrom(move));
      const [x2, y2] = centre(moveTo(move));
      const length = Math.hypot(x2 - x1, y2 - y1);
      const ux = (x2 - x1) / length;
      const uy = (y2 - y1) / length;
      const [ex, ey] = [x2 - ux * 0.3, y2 - uy * 0.3];
      const [hx, hy] = [x2 - ux * 0.05, y2 - uy * 0.05];
      return `<g class="arrow ${kind}"><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}"/>`
        + `<polygon points="${hx},${hy} ${ex - uy * 0.2},${ey + ux * 0.2} ${ex + uy * 0.2},${ey - ux * 0.2}"/></g>`;
    }).join('');
  }
}
