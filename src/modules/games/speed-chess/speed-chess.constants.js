const MARKS = Object.freeze(['w', 'b']);

const TIME_PRESETS = Object.freeze({
  '1+0': { baseMs: 60_000, incrementMs: 0 },
  '3+0': { baseMs: 180_000, incrementMs: 0 },
  '3+2': { baseMs: 180_000, incrementMs: 2_000 },
  '5+0': { baseMs: 300_000, incrementMs: 0 },
});

const DEFAULT_TIME_CONTROL = '3+0';

module.exports = { MARKS, TIME_PRESETS, DEFAULT_TIME_CONTROL };
