// Shows what the coach found. Shared by the Play, Training and Review screens.

import { GRADES, scoreText } from '../ai/analysis.js';
import { el, list } from './dom.js';

const lineView = (texts) => (texts.length > 1
  ? el('p', { class: 'line' }, 'Expected: ', texts.join(', ')) : null);

export function suggestionView({ moves, depth }, turn) {
  return el('div', {},
    moves.map((m, i) => el('div', { class: 'suggestion' },
      el('p', {}, el('strong', {}, `${i + 1}. ${m.line[0]}`), el('span', { class: 'score' }, scoreText(m.score, turn))),
      i === 0 ? list(m.reasons) : null,
      i === 0 ? lineView(m.line) : null)),
    el('p', { class: 'muted' }, `Looked ${depth} moves ahead, counting both sides.`));
}

export function verdictView(judged, turn, { hideBest = false } = {}) {
  const wrong = judged.problems.length > 0;
  return el('div', { class: 'verdict' },
    el('p', {}, el('span', { class: `grade ${judged.grade}` }, GRADES[judged.grade]), ' ',
      el('strong', {}, judged.text), el('span', { class: 'score' }, scoreText(judged.score, turn))),
    list(wrong ? judged.problems : judged.reasons),
    wrong && !hideBest ? el('div', {},
      el('p', {}, 'Better was ', el('strong', {}, judged.best.line[0]),
        el('span', { class: 'score' }, scoreText(judged.best.score, turn))),
      list(judged.best.reasons), lineView(judged.best.line)) : null);
}
