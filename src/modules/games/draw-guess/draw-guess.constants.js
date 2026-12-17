const MIN_PLAYERS = 3;
const MAX_PLAYERS = 8;

const DEFAULT_MAX_ROUNDS = 3;
const DEFAULT_SELECT_DURATION_MS = 15_000;
const DEFAULT_DRAW_DURATION_MS = 80_000;
const DEFAULT_SUMMARY_DURATION_MS = 5_000;

const PHASES = Object.freeze({
  SELECTING_WORD: 'SELECTING_WORD',
  DRAWING: 'DRAWING',
  TURN_SUMMARY: 'TURN_SUMMARY',
  GAME_OVER: 'GAME_OVER',
});

const WORDS = {
  easy: ['apple', 'house', 'train', 'guitar', 'pizza', 'sunflower', 'rocket', 'bridge', 'camera', 'bicycle'],
  medium: ['volcano', 'telescope', 'astronaut', 'lighthouse', 'penguin', 'compass', 'backpack', 'waterfall', 'pyramid', 'submarine'],
  hard: ['photosynthesis', 'constellation', 'kaleidoscope', 'archipelago', 'chameleon', 'microscope', 'rollercoaster', 'silhouette'],
};

module.exports = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  DEFAULT_MAX_ROUNDS,
  DEFAULT_SELECT_DURATION_MS,
  DEFAULT_DRAW_DURATION_MS,
  DEFAULT_SUMMARY_DURATION_MS,
  PHASES,
  WORDS,
};
