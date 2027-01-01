// Starts the app: creates the screens and switches between them.

import { Progress } from './storage/progress.js';
import { PlayScreen } from './ui/game-ui.js';
import { TrainingScreen } from './ui/training-ui.js';
import { ReviewScreen } from './ui/analysis-ui.js';
import { ProgressScreen } from './ui/progress-ui.js';

const $ = (id) => document.getElementById(id);

const app = {
  progress: new Progress(),
  show(tab) {
    for (const button of $('tabs').children) {
      const active = button.dataset.tab === tab;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
      $(button.dataset.tab).hidden = !active;
    }
    screens[tab].open?.();
    history.replaceState(null, '', `#${tab}`);
  },
  // Used by Training to start a practice game on the Play screen.
  playFrom(config) {
    screens.play.newGame(config);
    app.show('play');
  },
  reviewGame(id) {
    app.show('review');
    screens.review.openGame(id);
  },
};

const screens = {
  play: new PlayScreen($('play'), app),
  training: new TrainingScreen($('training'), app),
  review: new ReviewScreen($('review'), app),
  progress: new ProgressScreen($('progress'), app),
};

$('tabs').addEventListener('click', (event) => {
  const tab = event.target.closest('button')?.dataset.tab;
  if (tab) app.show(tab);
});
$('boot').remove();
app.show(screens[location.hash.slice(1)] ? location.hash.slice(1) : 'play');
