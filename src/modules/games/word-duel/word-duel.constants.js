const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;
const GRID_SIZE = 4;
const MAX_ROUNDS = 5;
const ROUND_DURATION_MS = 45_000;
const REVEAL_DURATION_MS = 7_000;

const LETTER_POINTS = Object.freeze({
  A: 1, E: 1, I: 1, O: 1, U: 1, L: 1, N: 1, S: 1, T: 1, R: 1,
  D: 2, G: 2,
  B: 3, C: 3, M: 3, P: 3,
  F: 4, H: 4, V: 4, W: 4, Y: 4,
  K: 5,
  J: 8, X: 8,
  QU: 10, Z: 10,
});

const VOWELS = Object.freeze(['A', 'E', 'I', 'O', 'U']);
const COMMON_CONSONANTS = Object.freeze(['R', 'T', 'N', 'S', 'L', 'C', 'D', 'P', 'M', 'H', 'G', 'B']);
const HIGH_CONSONANTS = Object.freeze(['F', 'W', 'Y', 'V', 'K', 'J', 'X', 'QU', 'Z']);

module.exports = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  GRID_SIZE,
  MAX_ROUNDS,
  ROUND_DURATION_MS,
  REVEAL_DURATION_MS,
  LETTER_POINTS,
  VOWELS,
  COMMON_CONSONANTS,
  HIGH_CONSONANTS,
};
